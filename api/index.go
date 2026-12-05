package handler

import (
	"bytes"
	"compress/gzip"
	"context"
	"crypto/aes"
	"crypto/cipher"
	"crypto/hmac"
	"crypto/rand"
	"crypto/sha256"
	"crypto/subtle"
	"database/sql"
	"encoding/base64"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"log"
	mrand "math/rand"
	"net"
	"net/http"
	"net/url"
	"os"
	"path/filepath"
	"regexp"
	"sort"
	"strconv"
	"strings"
	"sync"
	"time"

	"github.com/gorilla/websocket"
	_ "github.com/lib/pq"
)

// --- api\index.go ---
var (
	once       sync.Once
	appHandler http.Handler
	initErr    error
)

func Handler(w http.ResponseWriter, r *http.Request) {
	once.Do(func() {
		srv, _, err := NewServer()
		if err != nil {
			initErr = err
			return
		}
		appHandler = srv.Router(false)
	})

	if initErr != nil {
		http.Error(w, "Owlcast initialization error: "+initErr.Error(), http.StatusInternalServerError)
		return
	}
	appHandler.ServeHTTP(w, r)
}

// --- api\crypto.go ---
type CryptoManager struct {
	key []byte // 32 bytes for AES-256-GCM and HMAC-SHA256
}

func NewCryptoManager(dataDir string) (*CryptoManager, error) {
	if envKey := strings.TrimSpace(os.Getenv("OWLCAST_SECRET_KEY")); len(envKey) == 64 {
		if decoded, err := hex.DecodeString(envKey); err == nil && len(decoded) == 32 {
			return &CryptoManager{key: decoded}, nil
		}
	}

	if os.Getenv("VERCEL") == "1" || strings.TrimSpace(os.Getenv("DATABASE_URL")) != "" {
		seed := "owlcast-key:" + getAdminEnvPassword() + ":" + os.Getenv("DATABASE_URL") + ":" + os.Getenv("VERCEL_PROJECT_PRODUCTION_URL")
		sum := sha256.Sum256([]byte(seed))
		return &CryptoManager{key: sum[:]}, nil
	}

	if err := os.MkdirAll(dataDir, 0o700); err != nil {
		return nil, err
	}
	keyPath := filepath.Join(dataDir, "secret.key")
	raw, err := os.ReadFile(keyPath)
	if err == nil && len(raw) >= 64 {
		decoded, decErr := hex.DecodeString(strings.TrimSpace(string(raw)))
		if decErr == nil && len(decoded) == 32 {
			return &CryptoManager{key: decoded}, nil
		}
	}

	key := make([]byte, 32)
	if _, err := rand.Read(key); err != nil {
		return nil, err
	}
	if err := os.WriteFile(keyPath, []byte(hex.EncodeToString(key)), 0o600); err != nil {
		return nil, err
	}
	return &CryptoManager{key: key}, nil
}

func (c *CryptoManager) Encrypt(plaintext string) (string, error) {
	block, err := aes.NewCipher(c.key)
	if err != nil {
		return "", err
	}
	gcm, err := cipher.NewGCM(block)
	if err != nil {
		return "", err
	}
	nonce := make([]byte, gcm.NonceSize())
	if _, err := rand.Read(nonce); err != nil {
		return "", err
	}
	sealed := gcm.Seal(nonce, nonce, []byte(plaintext), nil)
	return base64.StdEncoding.EncodeToString(sealed), nil
}

func (c *CryptoManager) Decrypt(encoded string) (string, error) {
	data, err := base64.StdEncoding.DecodeString(encoded)
	if err != nil {
		return "", err
	}
	block, err := aes.NewCipher(c.key)
	if err != nil {
		return "", err
	}
	gcm, err := cipher.NewGCM(block)
	if err != nil {
		return "", err
	}
	if len(data) < gcm.NonceSize() {
		return "", errors.New("ciphertext too short")
	}
	nonce, ciphertext := data[:gcm.NonceSize()], data[gcm.NonceSize():]
	plain, err := gcm.Open(nil, nonce, ciphertext, nil)
	if err != nil {
		return "", err
	}
	return string(plain), nil
}

func HashPassword(password string) (string, error) {
	salt := make([]byte, 16)
	if _, err := rand.Read(salt); err != nil {
		return "", err
	}
	dk := deriveKey([]byte(password), salt, 100000)
	return fmt.Sprintf("%s:%s", hex.EncodeToString(salt), hex.EncodeToString(dk)), nil
}

func VerifyPassword(password, stored string) bool {
	parts := strings.SplitN(stored, ":", 2)
	if len(parts) != 2 {
		return false
	}
	salt, err := hex.DecodeString(parts[0])
	if err != nil {
		return false
	}
	expected, err := hex.DecodeString(parts[1])
	if err != nil {
		return false
	}
	actual := deriveKey([]byte(password), salt, 100000)
	return subtle.ConstantTimeCompare(actual, expected) == 1
}

func deriveKey(password, salt []byte, iterations int) []byte {
	mac := hmac.New(sha256.New, password)
	mac.Write(salt)
	mac.Write([]byte{0, 0, 0, 1})
	u := mac.Sum(nil)
	res := make([]byte, len(u))
	copy(res, u)
	for i := 1; i < iterations; i++ {
		m := hmac.New(sha256.New, password)
		m.Write(u)
		u = m.Sum(nil)
		for j := range res {
			res[j] ^= u[j]
		}
	}
	return res
}

type SessionClaims struct {
	UserID string `json:"uid"`
	IP     string `json:"ip"`
	Exp    int64  `json:"exp"`
}

func (c *CryptoManager) SignToken(userID, ip string, ttl time.Duration) (string, error) {
	claims := SessionClaims{
		UserID: userID,
		IP:     ip,
		Exp:    time.Now().Add(ttl).Unix(),
	}
	payload, err := json.Marshal(claims)
	if err != nil {
		return "", err
	}
	encPayload := base64.RawURLEncoding.EncodeToString(payload)
	mac := hmac.New(sha256.New, c.key)
	mac.Write([]byte(encPayload))
	sig := base64.RawURLEncoding.EncodeToString(mac.Sum(nil))
	return encPayload + "." + sig, nil
}

func (c *CryptoManager) VerifyToken(token, ip string) (string, error) {
	parts := strings.SplitN(token, ".", 2)
	if len(parts) != 2 {
		return "", errors.New("malformed token")
	}
	mac := hmac.New(sha256.New, c.key)
	mac.Write([]byte(parts[0]))
	expectedSig := mac.Sum(nil)
	actualSig, err := base64.RawURLEncoding.DecodeString(parts[1])
	if err != nil || subtle.ConstantTimeCompare(expectedSig, actualSig) != 1 {
		return "", errors.New("invalid token signature")
	}
	rawPayload, err := base64.RawURLEncoding.DecodeString(parts[0])
	if err != nil {
		return "", err
	}
	var claims SessionClaims
	if err := json.Unmarshal(rawPayload, &claims); err != nil {
		return "", err
	}
	if time.Now().Unix() > claims.Exp {
		return "", errors.New("session expired")
	}
	if os.Getenv("STRICT_IP_BIND") == "1" && claims.IP != "" && ip != "" && claims.IP != ip {
		return "", errors.New("session IP mismatch")
	}
	return claims.UserID, nil
}

func GenerateRandomPassword(length int) (string, error) {
	const charset = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%&*"
	if length < 12 {
		length = 12
	}
	out := make([]byte, length)
	buf := make([]byte, length)
	if _, err := rand.Read(buf); err != nil {
		return "", err
	}
	for i := 0; i < length; i++ {
		out[i] = charset[int(buf[i])%len(charset)]
	}
	return string(out), nil
}

func NewID() string {
	b := make([]byte, 16)
	_, _ = rand.Read(b)
	return hex.EncodeToString(b)
}

// --- api\store.go ---
type User struct {
	ID              string `json:"id"`
	Email           string `json:"email"`
	Name            string `json:"name"`
	Avatar          string `json:"avatar"`
	DiscordID       string `json:"discordId,omitempty"`
	DiscordUsername string `json:"discordUsername,omitempty"`
	PasswordHash    string `json:"passwordHash,omitempty"`
	Role            string `json:"role"`       // "admin" | "user"
	BoundIP         string `json:"boundIp"`    // optional or auto-bound IP lock
	Revoked         bool   `json:"revoked"`    // true if access revoked by admin
	ExpiresAt       string `json:"expiresAt"`  // RFC3339 timestamp or empty for lifetime
	DailyLimit      int    `json:"dailyLimit"` // 0 = unlimited
	InvitedBy       string `json:"invitedBy"`  // admin email
	Provider         string `json:"provider"`
	Plan             string `json:"plan"`
	Language         string `json:"language"`
	ReferralCode     string `json:"referralCode,omitempty"`
	ReferredBy       string `json:"referredBy,omitempty"`
	ReferralPrompted bool   `json:"referralPrompted,omitempty"`
	ReferralCount    int    `json:"referralCount,omitempty"`
	SignupIP         string `json:"signupIp,omitempty"`
	CreatedAt        string `json:"createdAt"`
}

type PublicUser struct {
	ID               string `json:"id"`
	Email            string `json:"email"`
	Name             string `json:"name"`
	Avatar           string `json:"avatar"`
	DiscordID        string `json:"discordId,omitempty"`
	DiscordUsername  string `json:"discordUsername,omitempty"`
	Role             string `json:"role"`
	BoundIP          string `json:"boundIp"`
	Revoked          bool   `json:"revoked"`
	ExpiresAt        string `json:"expiresAt"`
	DailyLimit       int    `json:"dailyLimit"`
	InvitedBy        string `json:"invitedBy"`
	Provider         string `json:"provider"`
	Plan             string `json:"plan"`
	Language         string `json:"language"`
	ReferralCode     string `json:"referralCode,omitempty"`
	ReferredBy       string `json:"referredBy,omitempty"`
	ReferralPrompted bool   `json:"referralPrompted,omitempty"`
	ReferralCount    int    `json:"referralCount,omitempty"`
	CreatedAt        string `json:"createdAt"`
}

func (u User) Public() PublicUser {
	role := u.Role
	if role == "" {
		role = "user"
	}
	return PublicUser{
		ID:               u.ID,
		Email:            u.Email,
		Name:             u.Name,
		Avatar:           u.Avatar,
		DiscordID:        u.DiscordID,
		DiscordUsername:  u.DiscordUsername,
		Role:             role,
		BoundIP:          u.BoundIP,
		Revoked:          u.Revoked,
		ExpiresAt:        u.ExpiresAt,
		DailyLimit:       u.DailyLimit,
		InvitedBy:        u.InvitedBy,
		Provider:         u.Provider,
		Plan:             u.Plan,
		Language:         u.Language,
		ReferralCode:     u.ReferralCode,
		ReferredBy:       u.ReferredBy,
		ReferralPrompted: u.ReferralPrompted,
		ReferralCount:    u.ReferralCount,
		CreatedAt:        u.CreatedAt,
	}
}

type DiscordAccount struct {
	ID                   string `json:"id"`
	UserID               string `json:"userId"`
	DiscordID            string `json:"discordId"`
	Username             string `json:"username"`
	GlobalName           string `json:"globalName"`
	AvatarURL            string `json:"avatarUrl"`
	EncryptedToken       string `json:"encryptedToken"`
	TokenPreview         string `json:"tokenPreview"`
	Status               string `json:"status"`
	AutoReplyEnabled     bool   `json:"autoReplyEnabled"`
	AutoReplyMode        string `json:"autoReplyMode,omitempty"`
	AutoReplyMessage     string `json:"autoReplyMessage,omitempty"`
	AutoReplyAIPrompt    string `json:"autoReplyAiPrompt,omitempty"`
	AutoReplyCooldownMin int    `json:"autoReplyCooldownMin,omitempty"`
	AutoReplyMaxTurns    int    `json:"autoReplyMaxTurns,omitempty"`
	AutoReplyStopOnOwner bool   `json:"autoReplyStopOnOwner,omitempty"`
	AddedAt              string `json:"addedAt"`
}

type PublicDiscordAccount struct {
	ID                   string `json:"id"`
	UserID               string `json:"userId"`
	DiscordID            string `json:"discordId"`
	Username             string `json:"username"`
	GlobalName           string `json:"globalName"`
	AvatarURL            string `json:"avatarUrl"`
	Token                string `json:"token"`
	Status               string `json:"status"`
	AutoReplyEnabled     bool   `json:"autoReplyEnabled"`
	AutoReplyMode        string `json:"autoReplyMode,omitempty"`
	AutoReplyMessage     string `json:"autoReplyMessage,omitempty"`
	AutoReplyAIPrompt    string `json:"autoReplyAiPrompt,omitempty"`
	AutoReplyCooldownMin int    `json:"autoReplyCooldownMin,omitempty"`
	AutoReplyMaxTurns    int    `json:"autoReplyMaxTurns,omitempty"`
	AutoReplyStopOnOwner bool   `json:"autoReplyStopOnOwner,omitempty"`
	AddedAt              string `json:"addedAt"`
}

func (a DiscordAccount) Public() PublicDiscordAccount {
	cd := a.AutoReplyCooldownMin
	if cd < 5 {
		cd = 60
	}
	mode := a.AutoReplyMode
	if mode != "ai" {
		mode = "static"
	}
	maxTurns := a.AutoReplyMaxTurns
	if maxTurns <= 0 {
		maxTurns = 8
	}
	stopOnOwner := a.AutoReplyStopOnOwner
	if mode == "ai" && !a.AutoReplyStopOnOwner && a.AutoReplyMaxTurns == 0 {
		stopOnOwner = true
	}
	return PublicDiscordAccount{
		ID:                   a.ID,
		UserID:               a.UserID,
		DiscordID:            a.DiscordID,
		Username:             a.Username,
		GlobalName:           a.GlobalName,
		AvatarURL:            a.AvatarURL,
		Token:                a.TokenPreview,
		Status:               a.Status,
		AutoReplyEnabled:     a.AutoReplyEnabled,
		AutoReplyMode:        mode,
		AutoReplyMessage:     a.AutoReplyMessage,
		AutoReplyAIPrompt:    a.AutoReplyAIPrompt,
		AutoReplyCooldownMin: cd,
		AutoReplyMaxTurns:    maxTurns,
		AutoReplyStopOnOwner: stopOnOwner,
		AddedAt:              a.AddedAt,
	}
}

type Campaign struct {
	ID                 string   `json:"id"`
	UserID             string   `json:"userId"`
	Name               string   `json:"name"`
	AccountID          string   `json:"accountId"`
	DeliveryMode       string   `json:"deliveryMode"`
	ContentMode        string   `json:"contentMode"`
	Messages           []string `json:"messages"`
	DelayValue         int      `json:"delayValue"`
	DelayUnit          string   `json:"delayUnit"`
	JitterPercent      int      `json:"jitterPercent"`
	TypingSimulation   bool     `json:"typingSimulation"`
	AutoPauseOnError   bool     `json:"autoPauseOnError"`
	DailyWindowEnabled bool     `json:"dailyWindowEnabled"`
	WindowStart        string   `json:"windowStart"`
	WindowEnd          string   `json:"windowEnd"`
	TargetChannels       []string          `json:"targetChannels"`
	ChannelNextRun       map[string]string `json:"channelNextRun,omitempty"`
	DMWebhookURL         string            `json:"dmWebhookUrl,omitempty"`
	AutoReplyEnabled     bool     `json:"autoReplyEnabled,omitempty"`
	AutoReplyMessage     string   `json:"autoReplyMessage,omitempty"`
	AutoReplyCooldownMin int      `json:"autoReplyCooldownMin,omitempty"`
	Status               string   `json:"status"`
	SentCount          int      `json:"sentCount"`
	FailedCount        int      `json:"failedCount"`
	ConsecutiveErrors  int      `json:"consecutiveErrors,omitempty"`
	LastSentAt         *string  `json:"lastSentAt"`
	NextRunAt          *string  `json:"nextRunAt"`
	LastError          *string  `json:"lastError"`
	MessageCursor      int      `json:"messageCursor"`
	CreatedAt          string   `json:"createdAt"`
}

type ActivityLog struct {
	ID              string `json:"id"`
	UserID          string `json:"userId"`
	CampaignID      string `json:"campaignId"`
	CampaignName    string `json:"campaignName"`
	ChannelID       string `json:"channelId"`
	AccountUsername string `json:"accountUsername"`
	Status          string `json:"status"`
	Detail          string `json:"detail"`
	Timestamp       string `json:"timestamp"`
}

type TicketMessage struct {
	ID        string `json:"id"`
	Author    string `json:"author"`
	Avatar    string `json:"avatar,omitempty"`
	Role      string `json:"role"` // "user" | "admin"
	Content   string `json:"content"`
	Timestamp string `json:"timestamp"`
}

type Ticket struct {
	ID              string          `json:"id"`
	UserID          string          `json:"userId,omitempty"`
	DiscordID       string          `json:"discordId,omitempty"`
	Email           string          `json:"email"`
	Subject         string          `json:"subject"`
	Category        string          `json:"category"` // "access" | "support"
	Message         string          `json:"message"`
	Status          string          `json:"status"` // "open" | "replied" | "approved" | "closed"
	AdminReply      string          `json:"adminReply,omitempty"`
	GrantedPassword string          `json:"grantedPassword,omitempty"`
	ApprovedPlan    string          `json:"approvedPlan,omitempty"`
	ApprovedDays    int             `json:"approvedDays,omitempty"`
	ApprovedLimit   int             `json:"approvedLimit,omitempty"`
	UnreadByAdmin   bool            `json:"unreadByAdmin,omitempty"`
	UnreadByUser    bool            `json:"unreadByUser,omitempty"`
	Messages        []TicketMessage `json:"messages,omitempty"`
	CreatedAt       string          `json:"createdAt"`
	UpdatedAt       string          `json:"updatedAt"`
}

type AIConfig struct {
	GroqKeys        string `json:"groqKeys,omitempty"`
	GroqModel       string `json:"groqModel,omitempty"`
	OpenRouterKeys  string `json:"openRouterKeys,omitempty"`
	OpenRouterModel string `json:"openRouterModel,omitempty"`
	GeminiKeys      string `json:"geminiKeys,omitempty"`
	GeminiModel     string `json:"geminiModel,omitempty"`
	AIKeys          string `json:"aiKeys,omitempty"`
	AIBase          string `json:"aiBase,omitempty"`
	AIModel         string `json:"aiModel,omitempty"`
}

type Database struct {
	Users              []User           `json:"users"`
	Accounts           []DiscordAccount `json:"accounts"`
	Campaigns          []Campaign       `json:"campaigns"`
	Logs               []ActivityLog    `json:"logs"`
	Tickets            []Ticket         `json:"tickets"`
	ReferralRewardDays int              `json:"referralRewardDays,omitempty"`
	ReferralMaxCount   int              `json:"referralMaxCount,omitempty"`
	Proxies            []string         `json:"proxies,omitempty"`
	ProxiesInitialized bool             `json:"proxiesInitialized,omitempty"`
	AIConfig           AIConfig         `json:"aiConfig,omitempty"`
}

func getReferralConfig(db Database) (int, int) {
	days := db.ReferralRewardDays
	if days <= 0 {
		days = 2
	}
	maxCount := db.ReferralMaxCount
	if maxCount <= 0 {
		maxCount = 10
	}
	return days, maxCount
}

type Store struct {
	mu          sync.RWMutex
	neonMu      sync.Mutex
	dbPath      string
	pg          *sql.DB
	cached      Database
	hasCache    bool
	writeSeq    uint64
	lastNeonSeq uint64
	writeCh     chan []byte
}

func DefaultDataDir() string {
	if os.Getenv("VERCEL") == "1" {
		return filepath.Join(os.TempDir(), "owlcast-data")
	}
	return filepath.Join(".", "data")
}

func withPgBouncerSafeDSN(dsn string) string {
	u, err := url.Parse(dsn)
	if err != nil {
		return dsn
	}
	q := u.Query()
	if !q.Has("binary_parameters") {
		q.Set("binary_parameters", "yes")
		u.RawQuery = q.Encode()
	}
	return u.String()
}

func NewStore(dataDir string) (*Store, error) {
	if dsn := strings.TrimSpace(os.Getenv("DATABASE_URL")); dsn != "" {
		pg, err := sql.Open("postgres", withPgBouncerSafeDSN(dsn))
		if err != nil {
			return nil, fmt.Errorf("neon open failed: %w", err)
		}
		pg.SetMaxOpenConns(5)
		pg.SetMaxIdleConns(2)
		pg.SetConnMaxLifetime(4 * time.Minute)
		pg.SetConnMaxIdleTime(1 * time.Minute)
		ctx, cancel := context.WithTimeout(context.Background(), 20*time.Second)
		defer cancel()
		if err := pg.PingContext(ctx); err != nil {
			return nil, fmt.Errorf("neon ping failed: %w", err)
		}
		if _, err := pg.ExecContext(ctx, `
			CREATE TABLE IF NOT EXISTS owlcast_state (
				id TEXT PRIMARY KEY,
				data JSONB NOT NULL,
				updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
			)
		`); err != nil {
			return nil, fmt.Errorf("neon schema failed: %w", err)
		}
		empty := Database{
			Users:     []User{},
			Accounts:  []DiscordAccount{},
			Campaigns: []Campaign{},
			Logs:      []ActivityLog{},
		}
		emptyRaw, _ := json.Marshal(empty)
		if _, err := pg.ExecContext(ctx, `
			INSERT INTO owlcast_state (id, data) VALUES ('main', $1::jsonb)
			ON CONFLICT (id) DO NOTHING
		`, string(emptyRaw)); err != nil {
			return nil, fmt.Errorf("neon seed failed: %w", err)
		}

		var raw []byte
		var initial Database
		if err := pg.QueryRowContext(ctx, `SELECT data FROM owlcast_state WHERE id = 'main'`).Scan(&raw); err != nil {
			return nil, fmt.Errorf("neon load failed: %w", err)
		}
		if err := json.Unmarshal(raw, &initial); err != nil {
			return nil, fmt.Errorf("neon decode failed: %w", err)
		}

		s := &Store{
			pg:       pg,
			cached:   initial,
			hasCache: true,
		}
		log.Printf("Owlcast connected to Neon PostgreSQL (%d users, %d accounts, %d campaigns, %d tickets)",
			len(initial.Users), len(initial.Accounts), len(initial.Campaigns), len(initial.Tickets))
		return s, nil
	}

	if err := os.MkdirAll(dataDir, 0o700); err != nil {
		return nil, err
	}
	dbPath := filepath.Join(dataDir, "db.json")
	if _, err := os.Stat(dbPath); os.IsNotExist(err) {
		empty := Database{
			Users:     []User{},
			Accounts:  []DiscordAccount{},
			Campaigns: []Campaign{},
			Logs:      []ActivityLog{},
		}
		raw, _ := json.MarshalIndent(empty, "", "  ")
		if err := os.WriteFile(dbPath, raw, 0o600); err != nil {
			return nil, err
		}
	}
	s := &Store{dbPath: dbPath}
	s.cached = s.readDiskLocked()
	s.hasCache = true
	return s, nil
}

func (s *Store) writeNeonRawSeq(raw []byte, seq uint64) error {
	s.neonMu.Lock()
	defer s.neonMu.Unlock()
	if seq > 0 && seq < s.lastNeonSeq {
		return nil
	}
	var err error
	for attempt := 0; attempt < 2; attempt++ {
		ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
		_, err = s.pg.ExecContext(ctx, `
			INSERT INTO owlcast_state (id, data, updated_at)
			VALUES ('main', $1::jsonb, NOW())
			ON CONFLICT (id) DO UPDATE SET data = EXCLUDED.data, updated_at = NOW()
		`, string(raw))
		cancel()
		if err == nil {
			if seq > s.lastNeonSeq {
				s.lastNeonSeq = seq
			}
			return nil
		}
		time.Sleep(150 * time.Millisecond)
	}
	log.Printf("neon sync error: %v", err)
	return err
}

func (s *Store) Flush() {
	if s.pg == nil {
		return
	}
	s.mu.RLock()
	raw, err := json.Marshal(s.cached)
	seq := s.writeSeq
	s.mu.RUnlock()
	if err == nil {
		_ = s.writeNeonRawSeq(raw, seq)
	}
}

func (s *Store) readDiskLocked() Database {
	raw, err := os.ReadFile(s.dbPath)
	if err != nil {
		return Database{}
	}
	var db Database
	if err := json.Unmarshal(raw, &db); err != nil {
		return Database{}
	}
	return db
}

func (s *Store) readLocked() Database {
	if s.hasCache {
		return s.cached
	}
	if s.pg != nil {
		ctx, cancel := context.WithTimeout(context.Background(), 8*time.Second)
		defer cancel()
		var raw []byte
		if err := s.pg.QueryRowContext(ctx, `SELECT data FROM owlcast_state WHERE id = 'main'`).Scan(&raw); err != nil {
			return Database{}
		}
		var db Database
		if err := json.Unmarshal(raw, &db); err != nil {
			return Database{}
		}
		return db
	}
	return s.readDiskLocked()
}

func (s *Store) writeLocked(db Database) error {
	s.cached = db
	s.hasCache = true
	s.writeSeq++
	seq := s.writeSeq

	if s.pg != nil {
		raw, err := json.Marshal(db)
		if err != nil {
			return err
		}
		return s.writeNeonRawSeq(raw, seq)
	}

	raw, err := json.MarshalIndent(db, "", "  ")
	if err != nil {
		return err
	}
	tmp := s.dbPath + "." + NewID() + ".tmp"
	if err := os.WriteFile(tmp, raw, 0o600); err != nil {
		return err
	}
	return os.Rename(tmp, s.dbPath)
}

func (s *Store) Read(fn func(db Database)) {
	s.mu.RLock()
	defer s.mu.RUnlock()
	fn(s.readLocked())
}

func (s *Store) Update(fn func(db *Database)) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	db := s.readLocked()
	fn(&db)
	return s.writeLocked(db)
}

func MaskToken(token string) string {
	if len(token) < 10 {
		return "••••••••"
	}
	return token[:6] + "••••••••" + token[len(token)-6:]
}

// --- api\discord.go ---
const (
	discordAPIBase = "https://discord.com/api/v10"
	browserUA      = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"
)

var superPropsB64 = base64.StdEncoding.EncodeToString([]byte(
	`{"os":"Windows","browser":"Chrome","device":"","system_locale":"en-US","browser_user_agent":"Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36","browser_version":"131.0.0.0","os_version":"10","referrer":"","referring_domain":"","referrer_current":"","referring_domain_current":"","release_channel":"stable","client_build_number":345678,"client_event_source":null}`,
))

func applyDiscordHeaders(req *http.Request, token string) {
	req.Header.Set("Authorization", token)
	req.Header.Set("User-Agent", browserUA)
	req.Header.Set("X-Super-Properties", superPropsB64)
	req.Header.Set("X-Discord-Locale", "en-US")
	req.Header.Set("X-Discord-Timezone", "America/New_York")
	req.Header.Set("Origin", "https://discord.com")
	req.Header.Set("Referer", "https://discord.com/channels/@me")
}

func discordSnowflakeNonce() string {
	// Discord epoch: 1420070400000 ms
	ms := time.Now().UnixMilli() - 1420070400000
	if ms < 0 {
		ms = 0
	}
	sf := (uint64(ms) << 22) | uint64(mrand.Intn(4096))
	return strconv.FormatUint(sf, 10)
}

type DiscordVerification struct {
	Valid      bool
	Token      string
	DiscordID  string
	Username   string
	GlobalName string
	AvatarURL  string
	Error      string
}

type SendResult struct {
	OK           bool
	MessageID    string
	RateLimited  bool
	Global       bool
	Fatal        bool
	RetryAfterMs int64
	SlowmodeMs   int64
	Error        string
}

type AccountGate struct {
	mu                 sync.Mutex
	nextAllowedAt      time.Time
	channelNextAllowed map[string]time.Time
	channelSlowmode    map[string]time.Duration
	channelFetchedAt   map[string]time.Time
}

var defaultRESTProxies = []string{
	"45.38.107.97:6014:mvfzhoqq:sokqnfo6wqos",
	"198.23.243.226:6361:mvfzhoqq:sokqnfo6wqos",
	"38.154.185.97:6370:mvfzhoqq:sokqnfo6wqos",
	"191.96.254.138:6185:mvfzhoqq:sokqnfo6wqos",
	"198.46.161.42:5092:mvfzhoqq:sokqnfo6wqos",
	"64.137.10.153:5803:mvfzhoqq:sokqnfo6wqos",
	"104.164.49.38:7693:mvfzhoqq:sokqnfo6wqos",
	"23.26.71.145:5628:mvfzhoqq:sokqnfo6wqos",
	"104.239.107.47:5699:mvfzhoqq:sokqnfo6wqos",
	"23.27.208.120:5830:mvfzhoqq:sokqnfo6wqos",
	"45.38.107.97:6014:btwiqrfj:am7p27c8ke12",
	"198.23.243.226:6361:btwiqrfj:am7p27c8ke12",
	"38.154.185.97:6370:btwiqrfj:am7p27c8ke12",
	"191.96.254.138:6185:btwiqrfj:am7p27c8ke12",
	"198.46.161.42:5092:btwiqrfj:am7p27c8ke12",
	"64.137.10.153:5803:btwiqrfj:am7p27c8ke12",
	"104.164.49.38:7693:btwiqrfj:am7p27c8ke12",
	"23.26.71.145:5628:btwiqrfj:am7p27c8ke12",
	"104.239.107.47:5699:btwiqrfj:am7p27c8ke12",
	"23.27.208.120:5830:btwiqrfj:am7p27c8ke12",
	"45.38.107.97:6014:ovzqvsey:dyhj4u6f9lh3",
	"198.23.243.226:6361:ovzqvsey:dyhj4u6f9lh3",
	"38.154.185.97:6370:ovzqvsey:dyhj4u6f9lh3",
	"191.96.254.138:6185:ovzqvsey:dyhj4u6f9lh3",
	"198.46.161.42:5092:ovzqvsey:dyhj4u6f9lh3",
	"64.137.10.153:5803:ovzqvsey:dyhj4u6f9lh3",
	"104.164.49.38:7693:ovzqvsey:dyhj4u6f9lh3",
	"23.26.71.145:5628:ovzqvsey:dyhj4u6f9lh3",
	"104.239.107.47:5699:ovzqvsey:dyhj4u6f9lh3",
	"23.27.208.120:5830:ovzqvsey:dyhj4u6f9lh3",
	"45.38.107.97:6014:rieewaaq:zw1dwmm00dlk",
	"198.23.243.226:6361:rieewaaq:zw1dwmm00dlk",
	"38.154.185.97:6370:rieewaaq:zw1dwmm00dlk",
	"191.96.254.138:6185:rieewaaq:zw1dwmm00dlk",
	"198.46.161.42:5092:rieewaaq:zw1dwmm00dlk",
	"64.137.10.153:5803:rieewaaq:zw1dwmm00dlk",
	"104.164.49.38:7693:rieewaaq:zw1dwmm00dlk",
	"23.26.71.145:5628:rieewaaq:zw1dwmm00dlk",
	"104.239.107.47:5699:rieewaaq:zw1dwmm00dlk",
	"23.27.208.120:5830:rieewaaq:zw1dwmm00dlk",
	"45.38.107.97:6014:xquiojnr:jqxrllwaoovq",
	"198.23.243.226:6361:xquiojnr:jqxrllwaoovq",
	"38.154.185.97:6370:xquiojnr:jqxrllwaoovq",
	"191.96.254.138:6185:xquiojnr:jqxrllwaoovq",
	"198.46.161.42:5092:xquiojnr:jqxrllwaoovq",
	"64.137.10.153:5803:xquiojnr:jqxrllwaoovq",
	"104.164.49.38:7693:xquiojnr:jqxrllwaoovq",
	"23.26.71.145:5628:xquiojnr:jqxrllwaoovq",
	"104.239.107.47:5699:xquiojnr:jqxrllwaoovq",
	"23.27.208.120:5830:xquiojnr:jqxrllwaoovq",
}

func parseRESTProxyURL(raw string) (*url.URL, error) {
	clean := strings.TrimSpace(raw)
	if clean == "" {
		return nil, errors.New("empty proxy")
	}
	if strings.Contains(clean, "://") {
		return url.Parse(clean)
	}
	parts := strings.Split(clean, ":")
	if len(parts) == 4 {
		u := &url.URL{
			Scheme: "http",
			User:   url.UserPassword(parts[2], parts[3]),
			Host:   net.JoinHostPort(parts[0], parts[1]),
		}
		return u, nil
	}
	if len(parts) == 2 {
		return &url.URL{
			Scheme: "http",
			Host:   net.JoinHostPort(parts[0], parts[1]),
		}, nil
	}
	return nil, fmt.Errorf("unsupported proxy format")
}

type ProxyHealthResult struct {
	Entry     string `json:"entry"`
	Host      string `json:"host"`
	HasAuth   bool   `json:"hasAuth"`
	OK        bool   `json:"ok"`
	Status    int    `json:"status"`
	LatencyMs int64  `json:"latencyMs"`
	Error     string `json:"error,omitempty"`
}

type ProxyHealthSummary struct {
	Total        int                   `json:"total"`
	Healthy      int                   `json:"healthy"`
	Failed       int                   `json:"failed"`
	AvgLatencyMs int64                 `json:"avgLatencyMs"`
	CheckedAt    string                `json:"checkedAt"`
	Results      []ProxyHealthResult   `json:"results"`
}

func buildProxyClientsFromList(rawList []string) ([]string, []*http.Client) {
	var entries []string
	var clients []*http.Client
	for _, entry := range rawList {
		trimmed := strings.TrimSpace(entry)
		if trimmed == "" {
			continue
		}
		u, err := parseRESTProxyURL(trimmed)
		if err != nil || u == nil {
			continue
		}
		tr := &http.Transport{
			Proxy:               http.ProxyURL(u),
			MaxIdleConns:        10,
			MaxIdleConnsPerHost: 4,
			IdleConnTimeout:     90 * time.Second,
			TLSHandshakeTimeout: 10 * time.Second,
		}
		entries = append(entries, trimmed)
		clients = append(clients, &http.Client{
			Transport: tr,
			Timeout:   15 * time.Second,
		})
	}
	return entries, clients
}

func resolveInitialProxyList(store *Store) []string {
	if env := strings.TrimSpace(os.Getenv("PROXY_POOL")); env != "" {
		var custom []string
		for _, item := range strings.FieldsFunc(env, func(r rune) bool {
			return r == ',' || r == '\n' || r == ';'
		}) {
			if t := strings.TrimSpace(item); t != "" {
				custom = append(custom, t)
			}
		}
		if len(custom) > 0 {
			return custom
		}
	}
	if store != nil {
		var dbProxies []string
		var initialized bool
		store.Read(func(db Database) {
			initialized = db.ProxiesInitialized
			if len(db.Proxies) > 0 {
				dbProxies = append(dbProxies, db.Proxies...)
			}
		})
		if initialized {
			return dbProxies
		}
	}
	out := make([]string, len(defaultRESTProxies))
	copy(out, defaultRESTProxies)
	return out
}

type aiTurnState struct {
	Turns  int
	LastAt time.Time
}

type bfValueEntry struct {
	Text      string
	FetchedAt time.Time
}

type SenderEngine struct {
	store           *Store
	crypto          *CryptoManager
	httpClient      *http.Client
	proxyMu         sync.RWMutex
	proxyEntries    []string
	proxyClients    []*http.Client
	proxyCooldowns  map[int]time.Time
	lastProxyHealth *ProxyHealthSummary

	locksMu          sync.Mutex
	active           map[string]bool
	campaignCancels  map[string]context.CancelFunc
	gatesMu          sync.Mutex
	gates            map[string]*AccountGate
	dmMu             sync.Mutex
	dmListeners      map[string]context.CancelFunc
	autoReplyMu      sync.Mutex
	autoReplyLast    map[string]time.Time
	aiOwnerSteppedIn map[string]time.Time
	aiSendingCount   map[string]int
	aiGenerating     map[string]bool
	aiLastAutoSent   map[string]time.Time
	aiTurns          map[string]aiTurnState
	aiAccountHourly  map[string][]time.Time
	selfSentMsgIDs   map[string]time.Time
	bfCacheMu        sync.RWMutex
	bfCache          map[string]bfValueEntry
	ctxMu            sync.RWMutex
	bgCtx            context.Context
}

func NewSenderEngine(store *Store, crypto *CryptoManager) *SenderEngine {
	entries, proxyClients := buildProxyClientsFromList(resolveInitialProxyList(store))
	if len(proxyClients) > 0 {
		log.Printf("Owlcast REST proxy pool ready (%d pooled proxies, Gateway stays direct)", len(proxyClients))
	}
	return &SenderEngine{
		store:  store,
		crypto: crypto,
		httpClient: &http.Client{
			Timeout: 15 * time.Second,
		},
		proxyEntries:    entries,
		proxyClients:    proxyClients,
		proxyCooldowns:  make(map[int]time.Time),
		active:          make(map[string]bool),
		campaignCancels: make(map[string]context.CancelFunc),
		gates:           make(map[string]*AccountGate),
		dmListeners:      make(map[string]context.CancelFunc),
		autoReplyLast:    make(map[string]time.Time),
		aiOwnerSteppedIn: make(map[string]time.Time),
		aiSendingCount:   make(map[string]int),
		aiGenerating:     make(map[string]bool),
		aiLastAutoSent:   make(map[string]time.Time),
		aiTurns:          make(map[string]aiTurnState),
		aiAccountHourly:  make(map[string][]time.Time),
		selfSentMsgIDs:   make(map[string]time.Time),
		bfCache:          make(map[string]bfValueEntry),
	}
}

func (e *SenderEngine) ReloadProxies(rawList []string) {
	entries, clients := buildProxyClientsFromList(rawList)
	e.proxyMu.Lock()
	e.proxyEntries = entries
	e.proxyClients = clients
	e.proxyCooldowns = make(map[int]time.Time)
	e.lastProxyHealth = nil
	e.proxyMu.Unlock()
}

func (e *SenderEngine) GetProxyEntries() ([]string, *ProxyHealthSummary) {
	e.proxyMu.RLock()
	defer e.proxyMu.RUnlock()
	entries := make([]string, len(e.proxyEntries))
	copy(entries, e.proxyEntries)
	return entries, e.lastProxyHealth
}

func maskProxyEntry(raw string) (host string, hasAuth bool) {
	u, err := parseRESTProxyURL(raw)
	if err != nil || u == nil {
		return raw, false
	}
	return u.Host, u.User != nil
}

func (e *SenderEngine) CheckProxies(ctx context.Context) ProxyHealthSummary {
	e.proxyMu.RLock()
	entries := make([]string, len(e.proxyEntries))
	copy(entries, e.proxyEntries)
	clients := make([]*http.Client, len(e.proxyClients))
	copy(clients, e.proxyClients)
	e.proxyMu.RUnlock()

	results := make([]ProxyHealthResult, len(entries))
	sem := make(chan struct{}, 15)
	var wg sync.WaitGroup

	for i := range entries {
		wg.Add(1)
		go func(idx int) {
			defer wg.Done()
			sem <- struct{}{}
			defer func() { <-sem }()

			host, hasAuth := maskProxyEntry(entries[idx])
			res := ProxyHealthResult{
				Entry:   entries[idx],
				Host:    host,
				HasAuth: hasAuth,
			}
			pCtx, cancel := context.WithTimeout(ctx, 6*time.Second)
			defer cancel()
			req, err := http.NewRequestWithContext(pCtx, http.MethodGet, discordAPIBase+"/gateway", nil)
			if err != nil {
				res.Error = err.Error()
				results[idx] = res
				return
			}
			start := time.Now()
			resp, err := clients[idx].Do(req)
			res.LatencyMs = time.Since(start).Milliseconds()
			if err != nil {
				res.Error = err.Error()
				results[idx] = res
				return
			}
			_ = resp.Body.Close()
			res.Status = resp.StatusCode
			res.OK = resp.StatusCode >= 200 && resp.StatusCode < 500
			if !res.OK {
				res.Error = fmt.Sprintf("HTTP %d", resp.StatusCode)
			}
			results[idx] = res
		}(i)
	}
	wg.Wait()

	var healthy int
	var totalLatency int64
	for _, r := range results {
		if r.OK {
			healthy++
			totalLatency += r.LatencyMs
		}
	}
	var avgLatency int64
	if healthy > 0 {
		avgLatency = totalLatency / int64(healthy)
	}
	summary := ProxyHealthSummary{
		Total:        len(results),
		Healthy:      healthy,
		Failed:       len(results) - healthy,
		AvgLatencyMs: avgLatency,
		CheckedAt:    time.Now().UTC().Format(time.RFC3339),
		Results:      results,
	}
	e.proxyMu.Lock()
	e.lastProxyHealth = &summary
	e.proxyMu.Unlock()
	return summary
}

func (e *SenderEngine) pickProxyForAccount(accountID string, skipIdx int) (*http.Client, int) {
	e.proxyMu.RLock()
	defer e.proxyMu.RUnlock()
	clients := e.proxyClients
	cooldowns := e.proxyCooldowns
	if len(clients) == 0 {
		return e.httpClient, -1
	}
	startIdx := 0
	if accountID != "" {
		var h uint32 = 2166136261
		for i := 0; i < len(accountID); i++ {
			h ^= uint32(accountID[i])
			h *= 16777619
		}
		startIdx = int(h) % len(clients)
	}
	now := time.Now()
	for off := 0; off < len(clients); off++ {
		idx := (startIdx + off) % len(clients)
		if idx == skipIdx {
			continue
		}
		if until, ok := cooldowns[idx]; ok && now.Before(until) {
			continue
		}
		return clients[idx], idx
	}
	// All proxies are on cooldown — pick next different proxy or sticky proxy.
	if skipIdx >= 0 && len(clients) > 1 {
		idx := (skipIdx + 1) % len(clients)
		return clients[idx], idx
	}
	return clients[startIdx], startIdx
}

func (e *SenderEngine) markProxyCooldown(idx int, d time.Duration) {
	if idx < 0 {
		return
	}
	e.proxyMu.Lock()
	if e.proxyCooldowns == nil {
		e.proxyCooldowns = make(map[int]time.Time)
	}
	e.proxyCooldowns[idx] = time.Now().Add(d)
	e.proxyMu.Unlock()
}

func (e *SenderEngine) doDiscordREST(accountID string, req *http.Request) (*http.Response, error) {
	client, idx := e.pickProxyForAccount(accountID, -1)
	resp, err := client.Do(req)
	shouldRotate := err != nil || (resp != nil && (resp.StatusCode == http.StatusTooManyRequests || resp.StatusCode >= 500))
	if shouldRotate && idx >= 0 && req.GetBody != nil && req.Context().Err() == nil {
		cooldown := 25 * time.Second
		if resp != nil && resp.StatusCode == http.StatusTooManyRequests {
			cooldown = 45 * time.Second
		}
		e.markProxyCooldown(idx, cooldown)
		nextClient, nextIdx := e.pickProxyForAccount(accountID, idx)
		if nextIdx != idx {
			if body, bErr := req.GetBody(); bErr == nil {
				if resp != nil {
					_ = resp.Body.Close()
				}
				cloned := req.Clone(req.Context())
				cloned.Body = body
				return nextClient.Do(cloned)
			}
		}
	}
	if err != nil && client != e.httpClient && req.GetBody != nil && req.Context().Err() == nil {
		if body, bErr := req.GetBody(); bErr == nil {
			cloned := req.Clone(req.Context())
			cloned.Body = body
			return e.httpClient.Do(cloned)
		}
	}
	return resp, err
}

func (e *SenderEngine) StopCampaign(campaignID string) {
	e.locksMu.Lock()
	cancel, ok := e.campaignCancels[campaignID]
	e.locksMu.Unlock()
	if ok && cancel != nil {
		cancel()
	}
}

func (e *SenderEngine) getGate(accountID string) *AccountGate {
	e.gatesMu.Lock()
	defer e.gatesMu.Unlock()
	g, ok := e.gates[accountID]
	if !ok {
		g = &AccountGate{}
		e.gates[accountID] = g
	}
	return g
}

func (e *SenderEngine) VerifyToken(ctx context.Context, rawToken string) DiscordVerification {
	clean := strings.Trim(strings.TrimSpace(rawToken), `"'`)
	if clean == "" {
		return DiscordVerification{Valid: false, Error: "Discord token is required."}
	}

	doVerify := func(client *http.Client) (*http.Response, error) {
		attemptCtx, cancel := context.WithTimeout(ctx, 8*time.Second)
		defer cancel()
		req, err := http.NewRequestWithContext(attemptCtx, http.MethodGet, discordAPIBase+"/users/@me", nil)
		if err != nil {
			return nil, err
		}
		applyDiscordHeaders(req, clean)
		return client.Do(req)
	}

	resp, err := doVerify(e.httpClient)
	e.proxyMu.RLock()
	pClients := e.proxyClients
	e.proxyMu.RUnlock()
	if err != nil && len(pClients) > 0 && ctx.Err() == nil {
		// Fallback through a pooled proxy if direct verification timed out or failed.
		idx := int(time.Now().UnixNano()) % len(pClients)
		if idx < 0 {
			idx = -idx
		}
		if proxyResp, proxyErr := doVerify(pClients[idx]); proxyErr == nil {
			resp = proxyResp
			err = nil
		}
	}
	if err != nil {
		return DiscordVerification{Valid: false, Error: fmt.Sprintf("Network error: %v", err)}
	}
	defer resp.Body.Close()

	bodyBytes, _ := io.ReadAll(io.LimitReader(resp.Body, 1<<20))
	if resp.StatusCode < 200 || resp.StatusCode >= 300 {
		var errPayload struct {
			Message string `json:"message"`
		}
		_ = json.Unmarshal(bodyBytes, &errPayload)
		msg := errPayload.Message
		if msg == "" {
			msg = fmt.Sprintf("Discord rejected token (HTTP %d)", resp.StatusCode)
		}
		return DiscordVerification{Valid: false, Error: msg}
	}

	var u struct {
		ID         string `json:"id"`
		Username   string `json:"username"`
		GlobalName string `json:"global_name"`
		Avatar     string `json:"avatar"`
	}
	if err := json.Unmarshal(bodyBytes, &u); err != nil {
		return DiscordVerification{Valid: false, Error: "Invalid response from Discord."}
	}

	globalName := u.GlobalName
	if globalName == "" {
		globalName = u.Username
	}
	avatarURL := ""
	if u.Avatar != "" {
		avatarURL = fmt.Sprintf("https://cdn.discordapp.com/avatars/%s/%s.png?size=128", u.ID, u.Avatar)
	} else {
		idNum, _ := strconv.ParseUint(u.ID, 10, 64)
		avatarURL = fmt.Sprintf("https://cdn.discordapp.com/embed/avatars/%d.png", (idNum>>22)%6)
	}

	return DiscordVerification{
		Valid:      true,
		Token:      clean,
		DiscordID:  u.ID,
		Username:   u.Username,
		GlobalName: globalName,
		AvatarURL:  avatarURL,
	}
}

func (e *SenderEngine) sendChannelMessage(ctx context.Context, accountID, token, channelID, content string, typingSim bool) SendResult {
	gate := e.getGate(accountID)
	gate.mu.Lock()
	defer gate.mu.Unlock()

	cleanCh := strings.TrimSpace(channelID)
	if gate.channelNextAllowed == nil {
		gate.channelNextAllowed = make(map[string]time.Time)
	}
	if gate.channelSlowmode == nil {
		gate.channelSlowmode = make(map[string]time.Duration)
	}
	if gate.channelFetchedAt == nil {
		gate.channelFetchedAt = make(map[string]time.Time)
	}
	if lastFetch, ok := gate.channelFetchedAt[cleanCh]; !ok || time.Since(lastFetch) > 10*time.Minute {
		gate.channelFetchedAt[cleanCh] = time.Now()
		cReq, cErr := http.NewRequestWithContext(ctx, http.MethodGet, fmt.Sprintf("%s/channels/%s", discordAPIBase, cleanCh), nil)
		if cErr == nil {
			applyDiscordHeaders(cReq, token)
			if cResp, dErr := e.doDiscordREST(accountID, cReq); dErr == nil {
				cBody, _ := io.ReadAll(io.LimitReader(cResp.Body, 1<<16))
				_ = cResp.Body.Close()
				if cResp.StatusCode >= 200 && cResp.StatusCode < 300 {
					var chMeta struct {
						RateLimitPerUser int `json:"rate_limit_per_user"`
					}
					if json.Unmarshal(cBody, &chMeta) == nil {
						gate.channelSlowmode[cleanCh] = time.Duration(chMeta.RateLimitPerUser) * time.Second
					}
				}
			}
		}
	}
	learnedSlowmode := gate.channelSlowmode[cleanCh]

	if chUntil, ok := gate.channelNextAllowed[cleanCh]; ok {
		if chWait := time.Until(chUntil); chWait > 3*time.Second {
			return SendResult{
				OK:           false,
				RateLimited:  true,
				RetryAfterMs: chWait.Milliseconds(),
				SlowmodeMs:   learnedSlowmode.Milliseconds(),
				Error:        fmt.Sprintf("Slowmode cooldown — waiting %.1fs", chWait.Seconds()),
			}
		} else if chWait > 0 {
			select {
			case <-time.After(chWait):
			case <-ctx.Done():
				return SendResult{OK: false, Error: "cancelled"}
			}
		}
	}

	if wait := time.Until(gate.nextAllowedAt); wait > 0 {
		select {
		case <-time.After(wait):
		case <-ctx.Done():
			return SendResult{OK: false, Error: "cancelled"}
		}
	}

	if typingSim {
		if ctx.Err() != nil {
			return SendResult{OK: false, Error: "cancelled"}
		}
		tReq, _ := http.NewRequestWithContext(ctx, http.MethodPost, fmt.Sprintf("%s/channels/%s/typing", discordAPIBase, cleanCh), nil)
		applyDiscordHeaders(tReq, token)
		if tResp, err := e.doDiscordREST(accountID, tReq); err == nil {
			_ = tResp.Body.Close()
		}
		typingWait := time.Duration(1200+mrand.Intn(1600)) * time.Millisecond
		select {
		case <-time.After(typingWait):
		case <-ctx.Done():
			return SendResult{OK: false, Error: "cancelled"}
		}
	}

	if ctx.Err() != nil {
		return SendResult{OK: false, Error: "cancelled"}
	}

	payload, _ := json.Marshal(map[string]any{
		"content": content,
		"nonce":   discordSnowflakeNonce(),
		"tts":     false,
		"flags":   0,
	})
	sendOnce := func() (*http.Response, []byte, error) {
		req, err := http.NewRequestWithContext(ctx, http.MethodPost, fmt.Sprintf("%s/channels/%s/messages", discordAPIBase, cleanCh), bytes.NewReader(payload))
		if err != nil {
			return nil, nil, err
		}
		applyDiscordHeaders(req, token)
		req.Header.Set("Content-Type", "application/json")
		resp, err := e.doDiscordREST(accountID, req)
		if err != nil {
			return nil, nil, err
		}
		bodyBytes, _ := io.ReadAll(io.LimitReader(resp.Body, 1<<20))
		_ = resp.Body.Close()
		return resp, bodyBytes, nil
	}

	resp, bodyBytes, err := sendOnce()
	if err != nil {
		return SendResult{OK: false, Error: fmt.Sprintf("Request failed: %v", err)}
	}

	// Auto-retry short rate limits (<= 4s) once before reporting rate_limited.
	if resp.StatusCode == http.StatusTooManyRequests && ctx.Err() == nil {
		var rlPreview struct {
			RetryAfter float64 `json:"retry_after"`
		}
		_ = json.Unmarshal(bodyBytes, &rlPreview)
		if rlPreview.RetryAfter > 0 && rlPreview.RetryAfter <= 4.0 {
			waitDur := time.Duration(rlPreview.RetryAfter*1000+400) * time.Millisecond
			select {
			case <-time.After(waitDur):
				if r2, b2, e2 := sendOnce(); e2 == nil {
					resp = r2
					bodyBytes = b2
				}
			case <-ctx.Done():
				return SendResult{OK: false, Error: "cancelled"}
			}
		}
	}

	if rem := resp.Header.Get("X-RateLimit-Remaining"); rem == "0" {
		if resetAfter, err := strconv.ParseFloat(resp.Header.Get("X-RateLimit-Reset-After"), 64); err == nil && resetAfter > 0 {
			gate.channelNextAllowed[cleanCh] = time.Now().Add(time.Duration(resetAfter*1000+600) * time.Millisecond)
		}
	}
	gate.nextAllowedAt = time.Now().Add(time.Duration(2500+mrand.Intn(1300)) * time.Millisecond)

	if resp.StatusCode >= 200 && resp.StatusCode < 300 {
		if learnedSlowmode > 0 {
			nextCh := time.Now().Add(learnedSlowmode + 1500*time.Millisecond)
			if cur, ok := gate.channelNextAllowed[cleanCh]; !ok || nextCh.After(cur) {
				gate.channelNextAllowed[cleanCh] = nextCh
			}
		}
		var okBody struct {
			ID string `json:"id"`
		}
		_ = json.Unmarshal(bodyBytes, &okBody)
		return SendResult{OK: true, MessageID: okBody.ID, SlowmodeMs: learnedSlowmode.Milliseconds()}
	}

	var errBody struct {
		Message    string   `json:"message"`
		RetryAfter float64  `json:"retry_after"`
		Global     bool     `json:"global"`
		CaptchaKey []string `json:"captcha_key"`
	}
	_ = json.Unmarshal(bodyBytes, &errBody)

	if resp.StatusCode == http.StatusTooManyRequests {
		delete(gate.channelFetchedAt, cleanCh)
		retrySec := errBody.RetryAfter
		if retrySec <= 0 {
			if h, err := strconv.ParseFloat(resp.Header.Get("Retry-After"), 64); err == nil {
				retrySec = h
			}
		}
		if retrySec <= 0 {
			retrySec = 5
		}
		waitMs := int64(retrySec*1000) + 1500
		isGlobal := errBody.Global || strings.EqualFold(resp.Header.Get("X-RateLimit-Global"), "true")
		if isGlobal {
			gate.nextAllowedAt = time.Now().Add(time.Duration(waitMs) * time.Millisecond)
		} else {
			gate.channelNextAllowed[cleanCh] = time.Now().Add(time.Duration(waitMs) * time.Millisecond)
			if d := time.Duration(retrySec*1000) * time.Millisecond; d > gate.channelSlowmode[cleanCh] {
				gate.channelSlowmode[cleanCh] = d
				learnedSlowmode = d
			}
		}
		return SendResult{
			OK:           false,
			RateLimited:  true,
			Global:       isGlobal,
			RetryAfterMs: waitMs,
			SlowmodeMs:   learnedSlowmode.Milliseconds(),
			Error:        fmt.Sprintf("Rate limited — backing off %.1fs", retrySec),
		}
	}

	if resp.StatusCode == http.StatusUnauthorized || len(errBody.CaptchaKey) > 0 {
		msg := "Token invalid or expired (401) — campaign paused."
		if len(errBody.CaptchaKey) > 0 {
			msg = "Captcha challenge detected — campaign paused to protect account."
		}
		return SendResult{OK: false, Fatal: true, Error: msg}
	}

	msg := errBody.Message
	if msg == "" {
		msg = fmt.Sprintf("Discord error (HTTP %d)", resp.StatusCode)
	}
	return SendResult{OK: false, Error: msg}
}

var spintaxInnerRegex = regexp.MustCompile(`\{([^{}]+)\}`)

func expandSpintax(input string) string {
	out := input
	for pass := 0; pass < 8; pass++ {
		next := spintaxInnerRegex.ReplaceAllStringFunc(out, func(match string) string {
			inner := match[1 : len(match)-1]
			if !strings.Contains(inner, "|") {
				return match
			}
			opts := strings.Split(inner, "|")
			return opts[mrand.Intn(len(opts))]
		})
		if next == out {
			break
		}
		out = next
	}
	return out
}

func computeNextDelay(c Campaign) time.Duration {
	val := c.DelayValue
	if val < 1 {
		val = 1
	}
	base := time.Duration(val) * time.Minute
	switch c.DelayUnit {
	case "seconds":
		base = time.Duration(val) * time.Second
	case "hours":
		base = time.Duration(val) * time.Hour
	}
	if base < 10*time.Second {
		base = 10 * time.Second
	}
	jitter := c.JitterPercent
	if jitter < 0 {
		jitter = 0
	}
	if jitter > 50 {
		jitter = 50
	}
	factor := 1.0 + ((mrand.Float64()*2.0 - 1.0) * float64(jitter) / 100.0)
	d := time.Duration(float64(base) * factor)
	if d < 10*time.Second {
		return 10 * time.Second
	}
	return d
}

func isWithinDailyWindow(c Campaign) bool {
	if !c.DailyWindowEnabled || c.WindowStart == "" || c.WindowEnd == "" {
		return true
	}
	hhmm := time.Now().Format("15:04")
	if c.WindowStart <= c.WindowEnd {
		return hhmm >= c.WindowStart && hhmm <= c.WindowEnd
	}
	return hhmm >= c.WindowStart || hhmm <= c.WindowEnd
}

func (e *SenderEngine) Context() context.Context {
	e.ctxMu.RLock()
	defer e.ctxMu.RUnlock()
	if e.bgCtx != nil {
		return e.bgCtx
	}
	return context.Background()
}

func (e *SenderEngine) Start(ctx context.Context) {
	e.ctxMu.Lock()
	e.bgCtx = ctx
	e.ctxMu.Unlock()
	e.syncDMListeners(ctx)
	ticker := time.NewTicker(1 * time.Second)
	go func() {
		defer ticker.Stop()
		for {
			select {
			case <-ctx.Done():
				return
			case <-ticker.C:
				e.Tick(ctx)
			}
		}
	}()
}

func isUserExpired(u User) bool {
	if u.Role == "admin" || strings.EqualFold(u.Email, AdminEmail) || strings.TrimSpace(u.ExpiresAt) == "" {
		return false
	}
	exp, err := time.Parse(time.RFC3339, u.ExpiresAt)
	if err != nil {
		return false
	}
	return time.Now().UTC().After(exp)
}

func revokeExpiredUsers(store *Store) {
	var expiredIDs map[string]bool
	store.Read(func(db Database) {
		for _, u := range db.Users {
			if !u.Revoked && isUserExpired(u) {
				if expiredIDs == nil {
					expiredIDs = make(map[string]bool)
				}
				expiredIDs[u.ID] = true
			}
		}
	})
	if len(expiredIDs) == 0 {
		return
	}
	_ = store.Update(func(db *Database) {
		for i := range db.Users {
			if expiredIDs[db.Users[i].ID] {
				db.Users[i].Revoked = true
			}
		}
		for i := range db.Campaigns {
			if expiredIDs[db.Campaigns[i].UserID] && db.Campaigns[i].Status == "running" {
				msg := "Invite duration expired — campaign paused."
				db.Campaigns[i].Status = "paused"
				db.Campaigns[i].NextRunAt = nil
				db.Campaigns[i].LastError = &msg
			}
		}
	})
}

func isValidDiscordWebhook(u string) bool {
	clean := strings.TrimSpace(u)
	if clean == "" {
		return true
	}
	return strings.HasPrefix(clean, "https://discord.com/api/webhooks/") ||
		strings.HasPrefix(clean, "https://discordapp.com/api/webhooks/") ||
		strings.HasPrefix(clean, "https://canary.discord.com/api/webhooks/") ||
		strings.HasPrefix(clean, "https://ptb.discord.com/api/webhooks/")
}

func (e *SenderEngine) getWebhooksForAccount(accountID string) []string {
	seen := make(map[string]bool)
	var hooks []string
	e.store.Read(func(db Database) {
		for _, c := range db.Campaigns {
			if c.Status == "running" && c.AccountID == accountID && strings.TrimSpace(c.DMWebhookURL) != "" {
				w := strings.TrimSpace(c.DMWebhookURL)
				if !seen[w] {
					seen[w] = true
					hooks = append(hooks, w)
				}
			}
		}
	})
	return hooks
}

func isPremiumUser(u User) bool {
	return u.Role == "admin" || strings.EqualFold(u.Email, AdminEmail) || strings.EqualFold(u.Plan, "PREMIUM") || strings.EqualFold(u.Plan, "ADMIN")
}

type autoReplyConfig struct {
	Mode            string
	Message         string
	AIPrompt        string
	AccountName     string
	CampaignContext string
	CooldownMin     int
	MaxTurns        int
	StopOnOwner     bool
}

var discordEmojiTagRegex = regexp.MustCompile(`<a?:([a-zA-Z0-9_]+):\d+>`)
var discordMentionRegex = regexp.MustCompile(`<@!?\d+>`)

func readableDiscordText(s string) string {
	out := discordEmojiTagRegex.ReplaceAllString(s, ":$1:")
	out = discordMentionRegex.ReplaceAllString(out, "")
	return strings.TrimSpace(out)
}

type aiChatMessage struct {
	Role    string `json:"role"`
	Content string `json:"content"`
}

func (e *SenderEngine) getAutoReplyConfigForAccount(accountID string) (autoReplyConfig, bool) {
	var cfg autoReplyConfig
	var enabled bool
	e.store.Read(func(db Database) {
		var acc *DiscordAccount
		for i := range db.Accounts {
			if db.Accounts[i].ID == accountID {
				a := db.Accounts[i]
				acc = &a
				break
			}
		}
		if acc == nil || !acc.AutoReplyEnabled {
			return
		}
		mode := acc.AutoReplyMode
		if mode != "ai" {
			mode = "static"
		}
		if mode == "static" && strings.TrimSpace(acc.AutoReplyMessage) == "" {
			return
		}
		if mode == "ai" && strings.TrimSpace(acc.AutoReplyAIPrompt) == "" && strings.TrimSpace(acc.AutoReplyMessage) == "" {
			return
		}
		for _, u := range db.Users {
			if u.ID == acc.UserID && isPremiumUser(u) && !u.Revoked {
				cd := acc.AutoReplyCooldownMin
				if cd < 5 {
					cd = 60
				}
				maxTurns := acc.AutoReplyMaxTurns
				if maxTurns <= 0 {
					maxTurns = 8
				}
				stopOnOwner := acc.AutoReplyStopOnOwner
				if mode == "ai" && !acc.AutoReplyStopOnOwner && acc.AutoReplyMaxTurns == 0 {
					stopOnOwner = true
				}
				var runningParts []string
				var otherParts []string
				for _, c := range db.Campaigns {
					if c.AccountID == accountID && len(c.Messages) > 0 {
						var previewMsgs []string
						for idxM, m := range c.Messages {
							if idxM >= 6 {
								break
							}
							trimmed := strings.TrimSpace(readableDiscordText(m))
							if len(trimmed) > 600 {
								trimmed = trimmed[:600] + "…"
							}
							if trimmed != "" {
								previewMsgs = append(previewMsgs, trimmed)
							}
						}
						if len(previewMsgs) > 0 {
							entry := fmt.Sprintf("[%s (%s · %d ch)]: %s", c.Name, c.Status, len(c.TargetChannels), strings.Join(previewMsgs, " | "))
							if c.Status == "running" {
								runningParts = append(runningParts, entry)
							} else {
								otherParts = append(otherParts, entry)
							}
						}
					}
				}
				campParts := append(runningParts, otherParts...)
				campCtx := strings.Join(campParts, "\n")
				if len(campCtx) > 2400 {
					campCtx = campCtx[:2400] + "…"
				}
				accLabel := acc.GlobalName
				if accLabel == "" {
					accLabel = acc.Username
				}
				if acc.Username != "" && accLabel != acc.Username {
					accLabel = fmt.Sprintf("%s (@%s)", accLabel, acc.Username)
				}
				cfg = autoReplyConfig{
					Mode:            mode,
					Message:         strings.TrimSpace(acc.AutoReplyMessage),
					AIPrompt:        strings.TrimSpace(acc.AutoReplyAIPrompt),
					AccountName:     accLabel,
					CampaignContext: campCtx,
					CooldownMin:     cd,
					MaxTurns:        maxTurns,
					StopOnOwner:     stopOnOwner,
				}
				enabled = true
				return
			}
		}
	})
	return cfg, enabled
}

func (e *SenderEngine) fetchDMHistory(ctx context.Context, accountID, token, channelID, selfID string) []aiChatMessage {
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, fmt.Sprintf("%s/channels/%s/messages?limit=20", discordAPIBase, channelID), nil)
	if err != nil {
		return nil
	}
	applyDiscordHeaders(req, token)
	resp, err := e.doDiscordREST(accountID, req)
	if err != nil {
		return nil
	}
	defer resp.Body.Close()
	if resp.StatusCode < 200 || resp.StatusCode >= 300 {
		return nil
	}
	bodyBytes, _ := io.ReadAll(io.LimitReader(resp.Body, 1<<18))
	var rawMsgs []struct {
		Content           string `json:"content"`
		Attachments       []any  `json:"attachments"`
		StickerItems      []any  `json:"sticker_items"`
		ReferencedMessage *struct {
			Content string `json:"content"`
		} `json:"referenced_message"`
		Author struct {
			ID       string `json:"id"`
			Username string `json:"username"`
		} `json:"author"`
	}
	if json.Unmarshal(bodyBytes, &rawMsgs) != nil {
		return nil
	}
	var history []aiChatMessage
	// Discord returns newest first; reverse to chronological order and merge consecutive same-sender lines
	for i := len(rawMsgs) - 1; i >= 0; i-- {
		text := strings.TrimSpace(readableDiscordText(rawMsgs[i].Content))
		if text == "" {
			if len(rawMsgs[i].Attachments) > 0 {
				text = "[sent an image/attachment]"
			} else if len(rawMsgs[i].StickerItems) > 0 {
				text = "[sent a sticker]"
			} else {
				continue
			}
		}
		if rawMsgs[i].ReferencedMessage != nil {
			if refTxt := strings.TrimSpace(rawMsgs[i].ReferencedMessage.Content); refTxt != "" {
				if len(refTxt) > 120 {
					refTxt = refTxt[:120] + "…"
				}
				text = fmt.Sprintf("(replying to \"%s\") %s", refTxt, text)
			}
		}
		if len(text) > 600 {
			text = text[:600]
		}
		role := "user"
		if rawMsgs[i].Author.ID == selfID {
			role = "assistant"
		}
		if n := len(history); n > 0 && history[n-1].Role == role {
			history[n-1].Content += "\n" + text
		} else {
			history = append(history, aiChatMessage{
				Role:    role,
				Content: text,
			})
		}
	}
	return history
}

type aiEndpoint struct {
	Base  string
	Model string
	Key   string
}

func splitEnvKeys(raw string) []string {
	var keys []string
	for _, k := range strings.FieldsFunc(raw, func(r rune) bool {
		return r == ',' || r == ';' || r == '\n'
	}) {
		if t := strings.TrimSpace(k); t != "" {
			keys = append(keys, t)
		}
	}
	return keys
}

func resolveAIEndpoints(store *Store) []aiEndpoint {
	var list []aiEndpoint
	var dbCfg AIConfig
	if store != nil {
		store.Read(func(db Database) {
			dbCfg = db.AIConfig
		})
	}
	appendGroup := func(keysRaw, dbKeysRaw, base, defaultModel, modelEnv, dbModel string) {
		combined := strings.TrimSpace(keysRaw)
		if strings.TrimSpace(dbKeysRaw) != "" {
			if combined != "" {
				combined += "," + strings.TrimSpace(dbKeysRaw)
			} else {
				combined = strings.TrimSpace(dbKeysRaw)
			}
		}
		keys := splitEnvKeys(combined)
		if len(keys) == 0 {
			return
		}
		m := strings.TrimSpace(os.Getenv(modelEnv))
		if m == "" {
			m = strings.TrimSpace(dbModel)
		}
		if m == "" {
			m = defaultModel
		}
		b := strings.TrimRight(strings.TrimSpace(base), "/")
		for _, k := range keys {
			list = append(list, aiEndpoint{Base: b, Model: m, Key: k})
		}
	}

	// Priority order: Groq (fastest 70B) -> OpenRouter (smartest free 27B-72B models before generic router) -> Gemini -> Custom
	appendGroup(os.Getenv("GROQ_API_KEY"), dbCfg.GroqKeys, "https://api.groq.com/openai/v1", "llama-3.3-70b-versatile", "GROQ_MODEL", dbCfg.GroqModel)
	if strings.TrimSpace(os.Getenv("OPENROUTER_MODEL")) != "" {
		appendGroup(os.Getenv("OPENROUTER_API_KEY"), dbCfg.OpenRouterKeys, "https://openrouter.ai/api/v1", "google/gemma-3-27b-it:free", "OPENROUTER_MODEL", dbCfg.OpenRouterModel)
	}
	appendGroup(os.Getenv("OPENROUTER_API_KEY"), dbCfg.OpenRouterKeys, "https://openrouter.ai/api/v1", "google/gemma-3-27b-it:free", "", "")
	appendGroup(os.Getenv("OPENROUTER_API_KEY"), dbCfg.OpenRouterKeys, "https://openrouter.ai/api/v1", "qwen/qwen-2.5-72b-instruct:free", "", "")
	appendGroup(os.Getenv("OPENROUTER_API_KEY"), dbCfg.OpenRouterKeys, "https://openrouter.ai/api/v1", "openrouter/free", "", "")
	appendGroup(os.Getenv("GEMINI_API_KEY"), dbCfg.GeminiKeys, "https://generativelanguage.googleapis.com/v1beta/openai", "gemini-2.5-flash", "GEMINI_MODEL", dbCfg.GeminiModel)
	if strings.TrimSpace(os.Getenv("GEMINI_MODEL")) == "" && dbCfg.GeminiModel == "" {
		appendGroup(os.Getenv("GEMINI_API_KEY"), dbCfg.GeminiKeys, "https://generativelanguage.googleapis.com/v1beta/openai", "gemini-2.0-flash", "", "")
	}

	customBase := strings.TrimSpace(os.Getenv("AI_API_BASE"))
	if customBase == "" {
		customBase = strings.TrimSpace(dbCfg.AIBase)
	}
	if customBase == "" {
		customBase = "https://api.openai.com/v1"
	}
	appendGroup(os.Getenv("AI_API_KEY"), dbCfg.AIKeys, customBase, "gpt-4o-mini", "AI_MODEL", dbCfg.AIModel)
	appendGroup(os.Getenv("OPENAI_API_KEY"), "", "https://api.openai.com/v1", "gpt-4o-mini", "AI_MODEL", "")
	return list
}

var bfMetaDescRegex = regexp.MustCompile(`<meta[^>]+name=["']description["'][^>]+content=["']([^"']+)["']`)

var bfKeywordMap = []struct {
	Match string
	Slugs []string
}{
	{"west dragon", []string{"west-dragon"}},
	{"east dragon", []string{"east-dragon"}},
	{"dragon", []string{"west-dragon", "east-dragon"}},
	{"kitsune", []string{"kitsune"}},
	{"yeti", []string{"yeti"}},
	{"gas", []string{"gas"}},
	{"dough", []string{"dough"}},
	{"t-rex", []string{"t-rex"}},
	{"trex", []string{"t-rex"}},
	{"mammoth", []string{"mammoth"}},
	{"spirit", []string{"spirit"}},
	{"venom", []string{"venom"}},
	{"control", []string{"control"}},
	{"shadow", []string{"shadow"}},
	{"buddha", []string{"buddha"}},
	{"portal", []string{"portal"}},
	{"rumble", []string{"rumble"}},
	{"blizzard", []string{"blizzard"}},
	{"phoenix", []string{"phoenix"}},
	{"sound", []string{"sound"}},
	{"pain", []string{"pain"}},
	{"gravity", []string{"gravity"}},
	{"dark blade", []string{"dark-blade"}},
	{"fruit notifier", []string{"fruit-notifier"}},
	{"2x mastery", []string{"2x-mastery"}},
	{"2x money", []string{"2x-money"}},
	{"fast boats", []string{"fast-boats"}},
}

func hasBloxFruitsContext(text string) bool {
	low := strings.ToLower(text)
	if strings.Contains(low, "bloxfruit") || strings.Contains(low, "blox fruit") {
		return true
	}
	for _, kw := range bfKeywordMap {
		if strings.Contains(low, kw.Match) {
			return true
		}
	}
	return false
}

func extractBloxFruitSlugs(text string) []string {
	low := strings.ToLower(text)
	seen := make(map[string]bool)
	var slugs []string
	for _, kw := range bfKeywordMap {
		if strings.Contains(low, kw.Match) {
			for _, s := range kw.Slugs {
				if !seen[s] {
					seen[s] = true
					slugs = append(slugs, s)
					if len(slugs) >= 6 {
						return slugs
					}
				}
			}
		}
	}
	return slugs
}

func (e *SenderEngine) fetchBloxFruitItem(ctx context.Context, slug string) string {
	e.bfCacheMu.RLock()
	if ent, ok := e.bfCache[slug]; ok && time.Since(ent.FetchedAt) < time.Hour {
		e.bfCacheMu.RUnlock()
		return ent.Text
	}
	e.bfCacheMu.RUnlock()

	fCtx, cancel := context.WithTimeout(ctx, 4*time.Second)
	defer cancel()
	req, err := http.NewRequestWithContext(fCtx, http.MethodGet, "https://bloxfruitsvalues.com/items/"+slug, nil)
	if err != nil {
		return ""
	}
	req.Header.Set("User-Agent", "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36")
	resp, err := e.httpClient.Do(req)
	if err != nil {
		return ""
	}
	defer resp.Body.Close()
	if resp.StatusCode < 200 || resp.StatusCode >= 300 {
		return ""
	}
	bodyBytes, _ := io.ReadAll(io.LimitReader(resp.Body, 1<<18))
	m := bfMetaDescRegex.FindSubmatch(bodyBytes)
	if len(m) < 2 {
		return ""
	}
	desc := strings.TrimSpace(string(m[1]))
	desc = strings.ReplaceAll(desc, "&#x27;", "'")
	desc = strings.ReplaceAll(desc, "&amp;", "&")
	if desc == "" {
		return ""
	}

	e.bfCacheMu.Lock()
	if e.bfCache == nil {
		e.bfCache = make(map[string]bfValueEntry)
	}
	e.bfCache[slug] = bfValueEntry{Text: desc, FetchedAt: time.Now()}
	e.bfCacheMu.Unlock()
	return desc
}

func (e *SenderEngine) fetchBloxFruitValues(ctx context.Context, text string) string {
	if !hasBloxFruitsContext(text) {
		return ""
	}
	slugs := extractBloxFruitSlugs(text)
	if len(slugs) == 0 {
		return ""
	}
	results := make([]string, len(slugs))
	var wg sync.WaitGroup
	for i, slug := range slugs {
		wg.Add(1)
		go func(idx int, s string) {
			defer wg.Done()
			results[idx] = e.fetchBloxFruitItem(ctx, s)
		}(i, slug)
	}
	wg.Wait()

	var lines []string
	for i, txt := range results {
		if txt != "" {
			lines = append(lines, fmt.Sprintf("- %s: %s", slugs[i], txt))
		}
	}
	if len(lines) == 0 {
		return ""
	}
	return "Live Blox Fruits Values (from bloxfruitsvalues.com — ALWAYS trust these numbers over memory, e.g. B = Billion > M = Million):\n" + strings.Join(lines, "\n") + "\n\n"
}

func (e *SenderEngine) generateAIReply(ctx context.Context, cfg autoReplyConfig, buyerName string, history []aiChatMessage, latestMsg string) (string, error) {
	endpoints := resolveAIEndpoints(e.store)
	if len(endpoints) == 0 {
		return "", errors.New("no AI API keys configured")
	}

	persona := cfg.AIPrompt
	if persona == "" {
		persona = "Keep the buyer engaged naturally about the trade/offer until I'm back."
	}

	campInfo := cfg.CampaignContext
	if campInfo == "" {
		campInfo = "No active channel campaign posts found."
	}

	var histJoined strings.Builder
	histJoined.WriteString(cfg.CampaignContext)
	histJoined.WriteByte('\n')
	histJoined.WriteString(cfg.AIPrompt)
	histJoined.WriteByte('\n')
	histJoined.WriteString(latestMsg)
	for _, h := range history {
		histJoined.WriteByte('\n')
		histJoined.WriteString(h.Content)
	}
	bfValuesBlock := e.fetchBloxFruitValues(ctx, histJoined.String())

	systemPrompt := fmt.Sprintf(
		"You are replying in a 1-on-1 Discord DM on behalf of the account owner while they are busy/away. "+
			"Sound 100%% like a sharp, high-IQ, real human Discord trader/user — NEVER robotic, NEVER formal, and NEVER break character.\n\n"+
			"Account's active channel posts / trade offers:\n%s\n\n"+
			"%s"+
			"Master-Level Discord & Trading Intelligence:\n"+
			"1. Exact Value & Trade Math: If live values are shown above, do the real math before replying (1B = 1,000M, so 2.88B = 2,880M vs 480M). Sum both sides of the offer accurately, judge W/F/L honestly, and if they are underpaying, call out the gap casually and ask for real adds.\n"+
			"2. Discord Shorthand IQ: Understand all trading lingo naturally — LF (looking for), NLF (not looking for), MLF (mostly looking for), W/F/L, Perm, GP (gamepass), DB (dark blade), Kit (kitsune), Drag (dragon), West/East, Adds, PS (private server), MM (middleman), NGF.\n"+
			"3. Campaign Awareness: Know exactly what the owner is offering vs requesting in the channel posts above. Never confuse which side the owner has vs wants!\n"+
			"4. Anti-Scam & Phishing IQ: If they send suspicious links (fake Roblox/Steam/middleman links, 'verify here', 'join my ps link'), decline casually ('nah i don't click links, drop ur user') and NEVER agree to shady middlemen or going first.\n"+
			"5. Gen-Z Meme Culture, Banter & Roasts: Have real Discord/Gen-Z meme awareness ('son', 'gng', 'twin', 'bro nah', 'unc', 'cooked', 'pack it up', 'airball', 'let him cook', 'no shot', 'bro is onto nothing', 'deadass', 'taxing', 'icl', 'ts pmo'). Take jokes and light roasts playfully without ever getting defensive or robotic, and shoot witty, funny jokes back—especially on wild lowballs or memes.\n"+
			"6. Adaptive Energy & Zero Repetition: Match their message length and energy ('yo' -> 'yoo wsp gng', detailed offer -> sharp reply). Read the full chat history so you NEVER ask something already answered or repeat phrasing.\n"+
			"7. Language Matching: Automatically detect the language, dialect, or romanized slang (English, Hinglish, Spanish, Arabic, Tagalog, etc.) of their latest message and reply naturally in that exact same language & vibe.\n"+
			"8. Natural Human Texting & Multi-Bubble Split: Keep replies short (1–2 punchy sentences), lowercase/casual punctuation, natural slang (son, gng, bro nah, rn, ngl, fr, tbh, wsp, bet, lowkey), and expressive emojis (😭, 💀, 🥀, 😂, 🔥, 👀, 🤝). You can occasionally split a thought into 2 short Discord messages using ' || ' (e.g. 'bro nah 💀 || u got any adds for that?'). Never wrap your reply in quotes or bullet lists.\n"+
			"9. Discord Emoji Reactions & GIFs: You can react directly to their message with [REACT: 💀] (or 😭, 🔥, 👀, 🤝) at the end when fitting. Only when a reaction GIF genuinely fits the joke/moment (not on every message), append one of these exact tags at the end: [GIF: speed laugh], [GIF: side eye], [GIF: let him cook], [GIF: cat shocked], [GIF: cat nod], [GIF: crying laugh], or a super specific 2-word meme search.\n"+
			"10. Ready-to-Deal Owner Ping: If the buyer is genuinely ready to trade/pay right now or urgently needs the owner, append [PING_OWNER] at the very end (hidden from user) and tell them you're hopping on in a sec.\n"+
			"11. Account Safety: NEVER use slurs, hate speech, threats, or send unsolicited links—keep banter clean so the account stays 100%% safe.\n"+
			"Your Discord identity: %s\n"+
			"Owner custom instructions: %s\n"+
			"Chatting with: @%s",
		campInfo, bfValuesBlock, cfg.AccountName, persona, buyerName,
	)

	messages := []aiChatMessage{{Role: "system", Content: systemPrompt}}
	if len(history) > 0 {
		messages = append(messages, history...)
	} else if strings.TrimSpace(latestMsg) != "" {
		messages = append(messages, aiChatMessage{Role: "user", Content: latestMsg})
	}

	var lastErr error
	for _, ep := range endpoints {
		if ctx.Err() != nil {
			return "", ctx.Err()
		}
		reqBody, _ := json.Marshal(map[string]any{
			"model":       ep.Model,
			"messages":    messages,
			"max_tokens":  450,
			"temperature": 0.65,
		})
		endpointURL := strings.TrimSuffix(strings.TrimRight(ep.Base, "/"), "/chat/completions") + "/chat/completions"
		aiCtx, cancel := context.WithTimeout(ctx, 14*time.Second)
		req, err := http.NewRequestWithContext(aiCtx, http.MethodPost, endpointURL, bytes.NewReader(reqBody))
		if err != nil {
			cancel()
			lastErr = err
			continue
		}
		req.Header.Set("Content-Type", "application/json")
		req.Header.Set("Authorization", "Bearer "+ep.Key)

		resp, err := e.httpClient.Do(req)
		if err != nil {
			cancel()
			lastErr = err
			continue
		}
		bodyBytes, _ := io.ReadAll(io.LimitReader(resp.Body, 1<<18))
		_ = resp.Body.Close()
		cancel()

		if resp.StatusCode < 200 || resp.StatusCode >= 300 {
			var errObj struct {
				Error struct {
					Message string `json:"message"`
				} `json:"error"`
			}
			_ = json.Unmarshal(bodyBytes, &errObj)
			if errObj.Error.Message != "" {
				lastErr = fmt.Errorf("AI HTTP %d (%s): %s", resp.StatusCode, ep.Model, errObj.Error.Message)
			} else {
				lastErr = fmt.Errorf("AI HTTP %d (%s)", resp.StatusCode, ep.Model)
			}
			continue
		}
		var out struct {
			Error *struct {
				Message string `json:"message"`
			} `json:"error"`
			Choices []struct {
				Message struct {
					Content string `json:"content"`
				} `json:"message"`
				Text string `json:"text"`
			} `json:"choices"`
		}
		if err := json.Unmarshal(bodyBytes, &out); err != nil {
			lastErr = fmt.Errorf("invalid AI JSON (%s): %v", ep.Model, err)
			continue
		}
		if out.Error != nil && out.Error.Message != "" {
			lastErr = fmt.Errorf("AI error (%s): %s", ep.Model, out.Error.Message)
			continue
		}
		if len(out.Choices) == 0 {
			lastErr = fmt.Errorf("no AI choices (%s)", ep.Model)
			continue
		}
		reply := strings.TrimSpace(out.Choices[0].Message.Content)
		if reply == "" {
			reply = strings.TrimSpace(out.Choices[0].Text)
		}
		if idxStart := strings.Index(reply, "<think>"); idxStart >= 0 {
			if idxEnd := strings.Index(reply[idxStart:], "</think>"); idxEnd >= 0 {
				reply = strings.TrimSpace(reply[:idxStart] + reply[idxStart+idxEnd+8:])
			}
		}
		if len(reply) >= 2 && ((reply[0] == '"' && reply[len(reply)-1] == '"') || (reply[0] == '\'' && reply[len(reply)-1] == '\'')) {
			reply = strings.TrimSpace(reply[1 : len(reply)-1])
		}
		reply = strings.TrimSpace(discordMentionRegex.ReplaceAllString(reply, ""))
		lowReply := strings.ToLower(reply)
		if strings.Contains(lowReply, "nigg") || strings.Contains(lowReply, " nga") || lowReply == "nga" || strings.Count(reply, "\n") > 3 {
			lastErr = fmt.Errorf("filtered low-quality AI reply (%s)", ep.Model)
			continue
		}
		if reply == "" {
			lastErr = fmt.Errorf("empty AI reply (%s)", ep.Model)
			continue
		}
		if len(reply) > 1900 {
			reply = reply[:1900]
		}
		return reply, nil
	}
	if lastErr != nil {
		return "", lastErr
	}
	return "", errors.New("all AI providers failed")
}

var gifTagRegex = regexp.MustCompile(`(?i)\[GIF:\s*([^\]]+)\]`)
var reactTagRegex = regexp.MustCompile(`(?i)\[REACT:\s*([^\]]+)\]`)

func extractGIFTag(reply string) (string, string) {
	m := gifTagRegex.FindStringSubmatch(reply)
	if len(m) < 2 {
		return strings.TrimSpace(reply), ""
	}
	query := strings.TrimSpace(m[1])
	clean := strings.TrimSpace(gifTagRegex.ReplaceAllString(reply, ""))
	return clean, query
}

func extractReactTag(reply string) (string, string) {
	m := reactTagRegex.FindStringSubmatch(reply)
	if len(m) < 2 {
		return strings.TrimSpace(reply), ""
	}
	emoji := strings.TrimSpace(m[1])
	clean := strings.TrimSpace(reactTagRegex.ReplaceAllString(reply, ""))
	return clean, emoji
}

func (e *SenderEngine) reactToMessage(ctx context.Context, accountID, token, channelID, messageID, emoji string) {
	em := strings.TrimSpace(emoji)
	if em == "" || channelID == "" || messageID == "" {
		return
	}
	rCtx, cancel := context.WithTimeout(ctx, 4*time.Second)
	defer cancel()
	u := fmt.Sprintf("%s/channels/%s/messages/%s/reactions/%s/@me", discordAPIBase, channelID, messageID, url.PathEscape(em))
	req, err := http.NewRequestWithContext(rCtx, http.MethodPut, u, nil)
	if err != nil {
		return
	}
	applyDiscordHeaders(req, token)
	resp, err := e.doDiscordREST(accountID, req)
	if err == nil {
		_ = resp.Body.Close()
	}
}

func curatedReactionGIF(query string) string {
	low := strings.ToLower(query)
	switch {
	case strings.Contains(low, "speed") || strings.Contains(low, "laugh") || strings.Contains(low, "lmao") || strings.Contains(low, "funny"):
		return "https://tenor.com/view/ishowspeed-try-not-to-laugh-gif-12598520105396066942"
	case strings.Contains(low, "side eye") || strings.Contains(low, "stare") || strings.Contains(low, "disappoint") || strings.Contains(low, "help"):
		return "https://tenor.com/view/side-eye-dog-gif-26397166"
	case strings.Contains(low, "cook"):
		return "https://tenor.com/view/let-him-cook-woody-toy-story-gif-13913786411229237364"
	case strings.Contains(low, "shock") || strings.Contains(low, "what") || strings.Contains(low, "bruh") || strings.Contains(low, "wild"):
		return "https://tenor.com/view/cat-shocked-gif-26397165"
	case strings.Contains(low, "cry"):
		return "https://tenor.com/view/crying-laughing-emoji-gif-25614537"
	case strings.Contains(low, "nod") || strings.Contains(low, "bet") || strings.Contains(low, "deal") || strings.Contains(low, "w "):
		return "https://tenor.com/view/cat-nodding-head-gif-25614536"
	default:
		return ""
	}
}

func (e *SenderEngine) searchDiscordGIF(ctx context.Context, accountID, token, query string) string {
	q := strings.TrimSpace(query)
	if q == "" {
		return ""
	}
	if curated := curatedReactionGIF(q); curated != "" {
		return curated
	}
	gCtx, cancel := context.WithTimeout(ctx, 5*time.Second)
	defer cancel()
	u := fmt.Sprintf("%s/gifs/search?q=%s&media_format=gif&provider=tenor&locale=en-US&limit=3", discordAPIBase, url.QueryEscape(q))
	req, err := http.NewRequestWithContext(gCtx, http.MethodGet, u, nil)
	if err != nil {
		return ""
	}
	applyDiscordHeaders(req, token)
	resp, err := e.doDiscordREST(accountID, req)
	if err != nil {
		return ""
	}
	defer resp.Body.Close()
	if resp.StatusCode < 200 || resp.StatusCode >= 300 {
		return ""
	}
	bodyBytes, _ := io.ReadAll(io.LimitReader(resp.Body, 1<<18))
	var results []struct {
		URL string `json:"url"`
		Src string `json:"src"`
	}
	if json.Unmarshal(bodyBytes, &results) != nil || len(results) == 0 {
		return ""
	}
	// Always pick the #1 top relevance match so we never send a random off-topic GIF
	if strings.TrimSpace(results[0].URL) != "" {
		return strings.TrimSpace(results[0].URL)
	}
	return strings.TrimSpace(results[0].Src)
}

func (e *SenderEngine) syncDMListeners(parentCtx context.Context) {
	needed := make(map[string]DiscordAccount)
	e.store.Read(func(db Database) {
		userMap := make(map[string]User, len(db.Users))
		for _, u := range db.Users {
			userMap[u.ID] = u
		}
		accMap := make(map[string]DiscordAccount, len(db.Accounts))
		for _, a := range db.Accounts {
			accMap[a.ID] = a
			hasStatic := strings.TrimSpace(a.AutoReplyMessage) != ""
			hasAI := a.AutoReplyMode == "ai" && (strings.TrimSpace(a.AutoReplyAIPrompt) != "" || hasStatic)
			if a.Status != "invalid" && a.AutoReplyEnabled && (hasStatic || hasAI) {
				if owner, ok := userMap[a.UserID]; ok && isPremiumUser(owner) && !owner.Revoked {
					needed[a.ID] = a
				}
			}
		}
		for _, c := range db.Campaigns {
			if c.Status == "running" && strings.TrimSpace(c.DMWebhookURL) != "" {
				if acc, ok := accMap[c.AccountID]; ok && acc.Status != "invalid" {
					needed[acc.ID] = acc
				}
			}
		}
	})

	e.dmMu.Lock()
	defer e.dmMu.Unlock()

	for accID, cancel := range e.dmListeners {
		if _, ok := needed[accID]; !ok {
			cancel()
			delete(e.dmListeners, accID)
		}
	}

	for accID, acc := range needed {
		if _, running := e.dmListeners[accID]; running {
			continue
		}
		tok, err := e.crypto.Decrypt(acc.EncryptedToken)
		if err != nil {
			continue
		}
		subCtx, cancel := context.WithCancel(parentCtx)
		e.dmListeners[accID] = cancel
		go e.runDMGateway(subCtx, accID, tok, acc.DiscordID)
	}
}

func (e *SenderEngine) postWebhookMessage(ctx context.Context, webhookURL, content string) {
	payload, _ := json.Marshal(map[string]any{
		"content":          content,
		"allowed_mentions": map[string]any{"parse": []string{}},
	})
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, webhookURL, bytes.NewReader(payload))
	if err != nil {
		return
	}
	req.Header.Set("Content-Type", "application/json")
	resp, err := e.httpClient.Do(req)
	if err == nil {
		_ = resp.Body.Close()
	}
}

func (e *SenderEngine) runDMGateway(ctx context.Context, accountID, token, selfID string) {
	defer func() {
		if r := recover(); r != nil {
			log.Printf("runDMGateway recovered panic for %s: %v", accountID, r)
		}
	}()
	backoff := 15 * time.Second
	for {
		if ctx.Err() != nil {
			return
		}
		fatal, _ := e.connectGatewayOnce(ctx, accountID, token, selfID)
		if fatal {
			_ = e.store.Update(func(db *Database) {
				for i := range db.Accounts {
					if db.Accounts[i].ID == accountID {
						db.Accounts[i].Status = "invalid"
						break
					}
				}
			})
			return
		}
		select {
		case <-ctx.Done():
			return
		case <-time.After(backoff):
		}
		if backoff < 120*time.Second {
			backoff *= 2
		}
	}
}

func (e *SenderEngine) connectGatewayOnce(ctx context.Context, accountID, token, selfID string) (bool, error) {
	dialer := websocket.Dialer{HandshakeTimeout: 12 * time.Second}
	wsHeaders := http.Header{
		"User-Agent": []string{browserUA},
		"Origin":     []string{"https://discord.com"},
	}
	conn, _, err := dialer.DialContext(ctx, "wss://gateway.discord.gg/?v=10&encoding=json", wsHeaders)
	if err != nil {
		return false, err
	}
	defer conn.Close()

	go func() {
		<-ctx.Done()
		_ = conn.Close()
	}()

	var writeMu sync.Mutex
	sendJSON := func(v any) error {
		writeMu.Lock()
		defer writeMu.Unlock()
		return conn.WriteJSON(v)
	}

	guilds := make(map[string]string)
	privateChannelTypes := make(map[string]int) // channelID -> Discord channel type (1 = DM, 3 = Group DM)
	var lastSeq *int64
	hbCancel := func() {}
	defer func() { hbCancel() }()

	for {
		_, raw, err := conn.ReadMessage()
		if err != nil {
			if closeErr, ok := err.(*websocket.CloseError); ok {
				if closeErr.Code == 4004 || closeErr.Code == 4010 || closeErr.Code == 4011 || closeErr.Code == 4013 || closeErr.Code == 4014 {
					return true, err
				}
			}
			return false, err
		}
		var pkt struct {
			Op int             `json:"op"`
			S  *int64          `json:"s"`
			T  string          `json:"t"`
			D  json.RawMessage `json:"d"`
		}
		if err := json.Unmarshal(raw, &pkt); err != nil {
			continue
		}
		if pkt.S != nil {
			seq := *pkt.S
			lastSeq = &seq
		}

		switch pkt.Op {
		case 10: // Hello
			var hello struct {
				HeartbeatInterval int `json:"heartbeat_interval"`
			}
			_ = json.Unmarshal(pkt.D, &hello)
			interval := time.Duration(hello.HeartbeatInterval) * time.Millisecond
			if interval < 5*time.Second {
				interval = 30 * time.Second
			}

			hbCancel()
			hbCtx, cancel := context.WithCancel(ctx)
			hbCancel = cancel
			go func() {
				ticker := time.NewTicker(interval)
				defer ticker.Stop()
				for {
					select {
					case <-hbCtx.Done():
						return
					case <-ticker.C:
						_ = sendJSON(map[string]any{"op": 1, "d": lastSeq})
					}
				}
			}()

			_ = sendJSON(map[string]any{
				"op": 2,
				"d": map[string]any{
					"token":        token,
					"capabilities": 30717,
					"properties": map[string]any{
						"os":                  "Windows",
						"browser":             "Chrome",
						"device":              "",
						"system_locale":       "en-US",
						"browser_user_agent":  browserUA,
						"browser_version":     "131.0.0.0",
						"os_version":          "10",
						"release_channel":     "stable",
						"client_build_number": 345678,
					},
					"presence": map[string]any{
						"status":     "online",
						"since":      0,
						"activities": []any{},
						"afk":        false,
					},
					"compress": false,
				},
			})

		case 0: // Dispatch
			switch pkt.T {
			case "READY":
				var ready struct {
					User struct {
						ID string `json:"id"`
					} `json:"user"`
					Guilds []struct {
						ID   string `json:"id"`
						Name string `json:"name"`
					} `json:"guilds"`
					PrivateChannels []struct {
						ID   string `json:"id"`
						Type int    `json:"type"`
					} `json:"private_channels"`
				}
				if json.Unmarshal(pkt.D, &ready) == nil {
					if ready.User.ID != "" {
						selfID = ready.User.ID
					}
					for _, g := range ready.Guilds {
						if g.ID != "" && g.Name != "" {
							guilds[g.ID] = g.Name
						}
					}
					for _, pc := range ready.PrivateChannels {
						if pc.ID != "" && pc.Type != 0 {
							privateChannelTypes[pc.ID] = pc.Type
						}
					}
				}
			case "CHANNEL_CREATE", "CHANNEL_UPDATE":
				var ch struct {
					ID   string `json:"id"`
					Type int    `json:"type"`
				}
				if json.Unmarshal(pkt.D, &ch) == nil && ch.ID != "" && ch.Type != 0 {
					privateChannelTypes[ch.ID] = ch.Type
				}
			case "GUILD_CREATE":
				var g struct {
					ID   string `json:"id"`
					Name string `json:"name"`
				}
				if json.Unmarshal(pkt.D, &g) == nil && g.ID != "" && g.Name != "" {
					guilds[g.ID] = g.Name
				}
			case "MESSAGE_CREATE":
				var msg struct {
					ID        string `json:"id"`
					ChannelID string `json:"channel_id"`
					GuildID   string `json:"guild_id"`
					Content   string `json:"content"`
					Author    struct {
						ID       string `json:"id"`
						Username string `json:"username"`
						Bot      bool   `json:"bot"`
					} `json:"author"`
					Mentions []struct {
						ID string `json:"id"`
					} `json:"mentions"`
				}
				if json.Unmarshal(pkt.D, &msg) != nil {
					continue
				}
				if msg.Author.ID == "" || msg.Author.Bot {
					continue
				}
				// If the human account owner manually sends a DM, pause AI for that DM channel so it stops automatically when they step in.
				if msg.Author.ID == selfID {
					if msg.GuildID == "" && msg.ChannelID != "" {
						chanKey := accountID + ":" + msg.ChannelID
						e.autoReplyMu.Lock()
						_, wasAutoSent := e.selfSentMsgIDs[msg.ID]
						inFlight := e.aiSendingCount[chanKey] > 0
						lastAuto, hasAuto := e.aiLastAutoSent[chanKey]
						recentAuto := hasAuto && time.Since(lastAuto) < 8*time.Second
						if wasAutoSent {
							delete(e.selfSentMsgIDs, msg.ID)
						} else if !inFlight && !recentAuto {
							e.aiOwnerSteppedIn[chanKey] = time.Now()
						}
						e.autoReplyMu.Unlock()
					}
					continue
				}

				isDM := msg.GuildID == ""
				isDirectPing := false
				if !isDM {
					for _, m := range msg.Mentions {
						if m.ID == selfID {
							isDirectPing = true
							break
						}
					}
				}
				if !isDM && !isDirectPing {
					continue
				}

				hooks := e.getWebhooksForAccount(accountID)
				if len(hooks) > 0 {
					cleanBody := strings.ReplaceAll(msg.Content, "```", "'''")
					if strings.TrimSpace(cleanBody) == "" {
						cleanBody = "[Attachment / Embed]"
					}
					if len(cleanBody) > 1200 {
						cleanBody = cleanBody[:1200] + "…"
					}
					unixNow := time.Now().Unix()

					var formatted string
					if isDM {
						formatted = fmt.Sprintf(
							"# `📩` **New DM**\n> **Server:** `Direct Message`\n> **Channel:** <#%s>\n> **Author:** <@%s> (`%s` · `%s`)\n> **Message:**\n```\n%s\n```\n> **Time:** <t:%d:F> (<t:%d:R>)\n> **Jump:** [Click Here](https://discord.com/channels/@me/%s/%s)",
							msg.ChannelID, msg.Author.ID, msg.Author.Username, msg.Author.ID,
							cleanBody, unixNow, unixNow, msg.ChannelID, msg.ID,
						)
					} else {
						guildName := guilds[msg.GuildID]
						if guildName == "" {
							guildName = msg.GuildID
						}
						formatted = fmt.Sprintf(
							"# `❄️` **You Were Pinged**\n> **Server:** `%s`\n> **Channel:** <#%s>\n> **Author:** <@%s> (`%s` · `%s`)\n> **Message:**\n```\n%s\n```\n> **Time:** <t:%d:F> (<t:%d:R>)\n> **Jump:** [Click Here](https://discord.com/channels/%s/%s/%s)",
							guildName, msg.ChannelID, msg.Author.ID, msg.Author.Username, msg.Author.ID,
							cleanBody, unixNow, unixNow, msg.GuildID, msg.ChannelID, msg.ID,
						)
					}

					for _, hook := range hooks {
						go e.postWebhookMessage(ctx, hook, formatted)
					}
				}

				// 1-on-1 DM-only Auto-Reply (never auto-replies to Group DMs [type 3] or server pings)
				if isDM {
					chType, known := privateChannelTypes[msg.ChannelID]
					if !known {
						cReq, cErr := http.NewRequestWithContext(ctx, http.MethodGet, fmt.Sprintf("%s/channels/%s", discordAPIBase, msg.ChannelID), nil)
						if cErr == nil {
							applyDiscordHeaders(cReq, token)
							if cResp, dErr := e.doDiscordREST(accountID, cReq); dErr == nil {
								cBody, _ := io.ReadAll(io.LimitReader(cResp.Body, 1<<16))
								_ = cResp.Body.Close()
								var chInfo struct {
									Type int `json:"type"`
								}
								if cResp.StatusCode >= 200 && cResp.StatusCode < 300 && json.Unmarshal(cBody, &chInfo) == nil && chInfo.Type != 0 {
									chType = chInfo.Type
									privateChannelTypes[msg.ChannelID] = chType
									known = true
								}
							}
						}
					}
					if known && chType != 1 {
						continue
					}
					if cfg, ok := e.getAutoReplyConfigForAccount(accountID); ok {
						chID := msg.ChannelID
						authorName := msg.Author.Username
						latestContent := msg.Content
						cooldownKey := accountID + ":" + msg.Author.ID
						chanKey := accountID + ":" + chID
						cooldownDur := time.Duration(cfg.CooldownMin) * time.Minute

						e.autoReplyMu.Lock()
						if len(e.autoReplyLast) > 500 {
							cutoff := time.Now().Add(-24 * time.Hour)
							for k, ts := range e.autoReplyLast {
								if ts.Before(cutoff) {
									delete(e.autoReplyLast, k)
								}
							}
						}
						if len(e.selfSentMsgIDs) > 500 {
							cutoff := time.Now().Add(-30 * time.Minute)
							for k, ts := range e.selfSentMsgIDs {
								if ts.Before(cutoff) {
									delete(e.selfSentMsgIDs, k)
								}
							}
						}

						shouldReply := false
						if cfg.Mode == "ai" {
							ownerPause := cooldownDur
							if ownerPause < 6*time.Hour {
								ownerPause = 6 * time.Hour
							}
							steppedAt, stepped := e.aiOwnerSteppedIn[chanKey]
							if cfg.StopOnOwner && stepped && time.Since(steppedAt) < ownerPause {
								shouldReply = false
							} else if !e.aiGenerating[chanKey] && e.aiSendingCount[chanKey] == 0 {
								st := e.aiTurns[chanKey]
								if time.Since(st.LastAt) >= cooldownDur {
									st.Turns = 0
								}
								if st.Turns < cfg.MaxTurns && (st.LastAt.IsZero() || time.Since(st.LastAt) >= 4*time.Second) {
									// Account-level DM flood guard: max 30 AI replies/hour across all DMs
									cutoff := time.Now().Add(-1 * time.Hour)
									var recent []time.Time
									for _, ts := range e.aiAccountHourly[accountID] {
										if ts.After(cutoff) {
											recent = append(recent, ts)
										}
									}
									if len(recent) < 30 {
										recent = append(recent, time.Now())
										e.aiAccountHourly[accountID] = recent
										st.Turns++
										st.LastAt = time.Now()
										e.aiTurns[chanKey] = st
										e.aiGenerating[chanKey] = true
										shouldReply = true
									} else {
										e.aiAccountHourly[accountID] = recent
									}
								}
							}
						} else {
							lastAt, seen := e.autoReplyLast[cooldownKey]
							shouldReply = !seen || time.Since(lastAt) >= cooldownDur
							if shouldReply {
								e.autoReplyLast[cooldownKey] = time.Now()
							}
						}
						e.autoReplyMu.Unlock()

						if shouldReply {
							incomingMsgID := msg.ID
							go func() {
								defer func() {
									e.autoReplyMu.Lock()
									delete(e.aiGenerating, chanKey)
									e.autoReplyMu.Unlock()
								}()
								humanWait := time.Duration(2500+mrand.Intn(3500)) * time.Millisecond
								if cfg.Mode == "ai" {
									humanWait = time.Duration(1100+mrand.Intn(500)) * time.Millisecond
								}
								select {
								case <-time.After(humanWait):
								case <-ctx.Done():
									return
								}

								finalReply := cfg.Message
								usedAI := false
								if cfg.Mode == "ai" {
									history := e.fetchDMHistory(ctx, accountID, token, chID, selfID)
									if aiText, aiErr := e.generateAIReply(ctx, cfg, authorName, history, latestContent); aiErr == nil && aiText != "" {
										finalReply = aiText
										usedAI = true
									} else {
										_ = e.store.Update(func(db *Database) {
											var ownerID string
											for _, a := range db.Accounts {
												if a.ID == accountID {
													ownerID = a.UserID
													break
												}
											}
											if ownerID == "" {
												return
											}
											db.Logs = append([]ActivityLog{{
												ID:              NewID(),
												UserID:          ownerID,
												CampaignID:      accountID,
												CampaignName:    "DM Auto-Responder",
												ChannelID:       chID,
												AccountUsername: authorName,
												Status:          "error",
												Detail:          fmt.Sprintf("AI reply failed: %v", aiErr),
												Timestamp:       time.Now().UTC().Format(time.RFC3339Nano),
											}}, db.Logs...)
											if len(db.Logs) > 250 {
												db.Logs = db.Logs[:250]
											}
										})
										if finalReply == "" {
											return
										}
									}
								}
								var gifQuery string
								var reactEmoji string
								pingOwner := false
								if usedAI {
									if strings.Contains(finalReply, "[PING_OWNER]") {
										pingOwner = true
										finalReply = strings.TrimSpace(strings.ReplaceAll(finalReply, "[PING_OWNER]", ""))
									}
									finalReply, reactEmoji = extractReactTag(finalReply)
									finalReply, gifQuery = extractGIFTag(finalReply)
								}
								if reactEmoji != "" && incomingMsgID != "" {
									go e.reactToMessage(ctx, accountID, token, chID, incomingMsgID, reactEmoji)
								}
								if pingOwner {
									for _, hook := range e.getWebhooksForAccount(accountID) {
										go e.postWebhookMessage(ctx, hook, fmt.Sprintf("🚨 **AI Handoff Alert**: <@%s> (`@%s`) looks ready to deal in <#%s> — step into DM now!", msg.Author.ID, authorName, chID))
									}
								}
								var gifURL string
								if gifQuery != "" {
									gifURL = e.searchDiscordGIF(ctx, accountID, token, gifQuery)
								}
								if strings.TrimSpace(finalReply) == "" && gifURL == "" {
									return
								}

								e.autoReplyMu.Lock()
								e.aiSendingCount[chanKey]++
								e.aiLastAutoSent[chanKey] = time.Now()
								e.autoReplyMu.Unlock()

								// Split into up to 2 natural Discord chat bubbles if AI used "||"
								var bubbles []string
								if usedAI && strings.Contains(finalReply, "||") {
									for _, part := range strings.Split(finalReply, "||") {
										if p := strings.TrimSpace(part); p != "" {
											bubbles = append(bubbles, p)
											if len(bubbles) >= 2 {
												break
											}
										}
									}
								} else if strings.TrimSpace(finalReply) != "" {
									bubbles = []string{strings.TrimSpace(finalReply)}
								}

								var res SendResult
								for bIdx, bubble := range bubbles {
									if bIdx > 0 {
										select {
										case <-time.After(550 * time.Millisecond):
										case <-ctx.Done():
											e.autoReplyMu.Lock()
											if e.aiSendingCount[chanKey] > 0 {
												e.aiSendingCount[chanKey]--
											}
											e.autoReplyMu.Unlock()
											return
										}
									}
									r := e.sendChannelMessage(ctx, accountID, token, chID, bubble, true)
									if bIdx == 0 {
										res = r
									}
									if r.OK && r.MessageID != "" {
										e.autoReplyMu.Lock()
										e.selfSentMsgIDs[r.MessageID] = time.Now()
										e.autoReplyMu.Unlock()
									}
									if !r.OK {
										if r.Fatal {
											_ = e.store.Update(func(db *Database) {
												var ownerID string
												for i := range db.Accounts {
													if db.Accounts[i].ID == accountID {
														db.Accounts[i].AutoReplyEnabled = false
														if strings.Contains(r.Error, "401") {
															db.Accounts[i].Status = "invalid"
														}
														ownerID = db.Accounts[i].UserID
														break
													}
												}
												if ownerID != "" {
													db.Logs = append([]ActivityLog{{
														ID:              NewID(),
														UserID:          ownerID,
														CampaignID:      accountID,
														CampaignName:    "DM Auto-Responder",
														ChannelID:       chID,
														AccountUsername: authorName,
														Status:          "error",
														Detail:          "Auto-paused DM Responder to protect account: " + r.Error,
														Timestamp:       time.Now().UTC().Format(time.RFC3339Nano),
													}}, db.Logs...)
													if len(db.Logs) > 250 {
														db.Logs = db.Logs[:250]
													}
												}
											})
											go e.syncDMListeners(e.Context())
										}
										break
									}
								}
								if gifURL != "" && (strings.TrimSpace(finalReply) == "" || res.OK) {
									if strings.TrimSpace(finalReply) != "" {
										select {
										case <-time.After(450 * time.Millisecond):
										case <-ctx.Done():
											e.autoReplyMu.Lock()
											if e.aiSendingCount[chanKey] > 0 {
												e.aiSendingCount[chanKey]--
											}
											e.autoReplyMu.Unlock()
											return
										}
									}
									gifRes := e.sendChannelMessage(ctx, accountID, token, chID, gifURL, strings.TrimSpace(finalReply) == "")
									if gifRes.OK && gifRes.MessageID != "" {
										e.autoReplyMu.Lock()
										e.selfSentMsgIDs[gifRes.MessageID] = time.Now()
										e.autoReplyMu.Unlock()
									}
									if strings.TrimSpace(finalReply) == "" {
										res = gifRes
									}
								}
								e.autoReplyMu.Lock()
								if e.aiSendingCount[chanKey] > 0 {
									e.aiSendingCount[chanKey]--
								}
								e.aiLastAutoSent[chanKey] = time.Now()
								e.autoReplyMu.Unlock()
								if res.OK {
									detail := fmt.Sprintf("Auto-replied DM from @%s", authorName)
									if usedAI {
										detail = fmt.Sprintf("AI replied to @%s", authorName)
									}
									_ = e.store.Update(func(db *Database) {
										var ownerID string
										for _, a := range db.Accounts {
											if a.ID == accountID {
												ownerID = a.UserID
												break
											}
										}
										if ownerID == "" {
											return
										}
										db.Logs = append([]ActivityLog{{
											ID:              NewID(),
											UserID:          ownerID,
											CampaignID:      accountID,
											CampaignName:    "DM Auto-Responder",
											ChannelID:       chID,
											AccountUsername: authorName,
											Status:          "sent",
											Detail:          detail,
											Timestamp:       time.Now().UTC().Format(time.RFC3339Nano),
										}}, db.Logs...)
										if len(db.Logs) > 250 {
											db.Logs = db.Logs[:250]
										}
									})
								}
							}()
						}
					}
				}
			}
		}
	}
}

func (e *SenderEngine) Tick(ctx context.Context) {
	revokeExpiredUsers(e.store)
	e.syncDMListeners(ctx)
	var dueIDs []string
	now := time.Now()
	e.store.Read(func(db Database) {
		for _, c := range db.Campaigns {
			if c.Status != "running" {
				continue
			}
			if c.NextRunAt == nil {
				dueIDs = append(dueIDs, c.ID)
				continue
			}
			t, err := time.Parse(time.RFC3339Nano, *c.NextRunAt)
			if err != nil || !now.Before(t) {
				dueIDs = append(dueIDs, c.ID)
			}
		}
	})
	for _, id := range dueIDs {
		go e.processCampaign(ctx, id)
	}
}

func (e *SenderEngine) processCampaign(ctx context.Context, campaignID string) {
	campCtx, cancel := context.WithCancel(ctx)
	e.locksMu.Lock()
	if e.active[campaignID] {
		e.locksMu.Unlock()
		cancel()
		return
	}
	e.active[campaignID] = true
	if e.campaignCancels == nil {
		e.campaignCancels = make(map[string]context.CancelFunc)
	}
	e.campaignCancels[campaignID] = cancel
	e.locksMu.Unlock()

	defer func() {
		if r := recover(); r != nil {
			log.Printf("processCampaign recovered panic for %s: %v", campaignID, r)
		}
		cancel()
		e.locksMu.Lock()
		delete(e.active, campaignID)
		delete(e.campaignCancels, campaignID)
		e.locksMu.Unlock()
	}()

	var camp *Campaign
	var acc *DiscordAccount
	var owner *User
	var todaySent int
	now := time.Now()
	startOfDay := time.Date(now.Year(), now.Month(), now.Day(), 0, 0, 0, 0, now.Location())

	e.store.Read(func(db Database) {
		for i := range db.Campaigns {
			if db.Campaigns[i].ID == campaignID {
				cCopy := db.Campaigns[i]
				camp = &cCopy
				break
			}
		}
		if camp != nil {
			for i := range db.Accounts {
				if db.Accounts[i].ID == camp.AccountID {
					aCopy := db.Accounts[i]
					acc = &aCopy
					break
				}
			}
			for i := range db.Users {
				if db.Users[i].ID == camp.UserID {
					uCopy := db.Users[i]
					owner = &uCopy
					break
				}
			}
			if owner != nil && owner.DailyLimit > 0 {
				for _, l := range db.Logs {
					if l.UserID == owner.ID && l.Status == "sent" {
						if ts, err := time.Parse(time.RFC3339Nano, l.Timestamp); err == nil && !ts.Before(startOfDay) {
							todaySent++
						}
					}
				}
			}
		}
	})

	if camp == nil || camp.Status != "running" {
		return
	}
	if owner == nil || owner.Revoked || isUserExpired(*owner) {
		_ = e.store.Update(func(db *Database) {
			for i := range db.Campaigns {
				if db.Campaigns[i].ID == campaignID {
					db.Campaigns[i].Status = "paused"
					db.Campaigns[i].NextRunAt = nil
				}
			}
		})
		return
	}
	if owner != nil && owner.DailyLimit > 0 && todaySent >= owner.DailyLimit {
		nextMidnight := startOfDay.Add(24 * time.Hour).UTC().Format(time.RFC3339Nano)
		msg := fmt.Sprintf("Daily limit (%d) reached — resumes after midnight reset.", owner.DailyLimit)
		_ = e.store.Update(func(db *Database) {
			for i := range db.Campaigns {
				if db.Campaigns[i].ID == campaignID {
					db.Campaigns[i].NextRunAt = &nextMidnight
					db.Campaigns[i].LastError = &msg
				}
			}
		})
		return
	}
	if acc == nil {
		_ = e.store.Update(func(db *Database) {
			for i := range db.Campaigns {
				if db.Campaigns[i].ID == campaignID {
					msg := "Linked Discord account not found."
					db.Campaigns[i].Status = "paused"
					db.Campaigns[i].LastError = &msg
				}
			}
		})
		return
	}

	if !isWithinDailyWindow(*camp) {
		next := time.Now().Add(30 * time.Second).UTC().Format(time.RFC3339Nano)
		_ = e.store.Update(func(db *Database) {
			for i := range db.Campaigns {
				if db.Campaigns[i].ID == campaignID {
					db.Campaigns[i].NextRunAt = &next
				}
			}
		})
		return
	}

	token, err := e.crypto.Decrypt(acc.EncryptedToken)
	if err != nil {
		_ = e.store.Update(func(db *Database) {
			for i := range db.Campaigns {
				if db.Campaigns[i].ID == campaignID {
					msg := "Failed to decrypt account token."
					db.Campaigns[i].Status = "paused"
					db.Campaigns[i].LastError = &msg
				}
			}
		})
		return
	}

	var msgs []string
	for _, m := range camp.Messages {
		if strings.TrimSpace(m) != "" {
			msgs = append(msgs, m)
		}
	}
	if len(msgs) == 0 || len(camp.TargetChannels) == 0 {
		_ = e.store.Update(func(db *Database) {
			for i := range db.Campaigns {
				if db.Campaigns[i].ID == campaignID {
					msg := "Campaign has no messages or target channels."
					db.Campaigns[i].Status = "paused"
					db.Campaigns[i].LastError = &msg
				}
			}
		})
		return
	}

	msgIdx := 0
	if camp.ContentMode == "rotation" {
		msgIdx = mrand.Intn(len(msgs))
	} else {
		msgIdx = camp.MessageCursor % len(msgs)
	}

	var rateLimitWait time.Duration
	pausedByProtection := false
	sentAnyChannel := false
	nowRun := time.Now()

	for idx, rawCh := range camp.TargetChannels {
		stillRunning := false
		var chMap map[string]string
		e.store.Read(func(db Database) {
			for _, c := range db.Campaigns {
				if c.ID == campaignID && c.Status == "running" {
					stillRunning = true
					if len(c.ChannelNextRun) > 0 {
						chMap = make(map[string]string, len(c.ChannelNextRun))
						for k, v := range c.ChannelNextRun {
							chMap[k] = v
						}
					}
					break
				}
			}
		})
		if !stillRunning {
			break
		}

		channelID := strings.TrimSpace(strings.Split(rawCh, "(")[0])
		channelID = strings.TrimPrefix(channelID, "*")
		if chMap != nil {
			if nextISO, ok := chMap[channelID]; ok && nextISO != "" {
				if nextT, pErr := time.Parse(time.RFC3339Nano, nextISO); pErr == nil && nowRun.Before(nextT) {
					continue
				}
			}
		}

		sentAnyChannel = true
		chContent := expandSpintax(msgs[(msgIdx+idx)%len(msgs)])
		res := e.sendChannelMessage(campCtx, acc.ID, token, channelID, chContent, camp.TypingSimulation)
		if campCtx.Err() != nil || res.Error == "cancelled" {
			break
		}
		ts := time.Now().UTC().Format(time.RFC3339Nano)

		_ = e.store.Update(func(db *Database) {
			var cPtr *Campaign
			var aPtr *DiscordAccount
			for i := range db.Campaigns {
				if db.Campaigns[i].ID == campaignID {
					cPtr = &db.Campaigns[i]
					break
				}
			}
			for i := range db.Accounts {
				if db.Accounts[i].ID == acc.ID {
					aPtr = &db.Accounts[i]
					break
				}
			}
			if cPtr == nil {
				return
			}
			if cPtr.ChannelNextRun == nil {
				cPtr.ChannelNextRun = make(map[string]string)
			}

			chDelay := computeNextDelay(*cPtr) + time.Duration(idx*1500+mrand.Intn(2500))*time.Millisecond
			if res.SlowmodeMs > 0 {
				if smDur := time.Duration(res.SlowmodeMs)*time.Millisecond + 1500*time.Millisecond; smDur > chDelay {
					chDelay = smDur
				}
			}
			if res.RateLimited && res.RetryAfterMs > 0 {
				if rlDur := time.Duration(res.RetryAfterMs) * time.Millisecond; rlDur > chDelay {
					chDelay = rlDur
				}
			}
			cPtr.ChannelNextRun[channelID] = time.Now().Add(chDelay).UTC().Format(time.RFC3339Nano)

			logEntry := ActivityLog{
				ID:              NewID(),
				UserID:          cPtr.UserID,
				CampaignID:      cPtr.ID,
				CampaignName:    cPtr.Name,
				ChannelID:       channelID,
				AccountUsername: acc.Username,
				Timestamp:       ts,
			}

			if res.OK {
				cPtr.SentCount++
				cPtr.ConsecutiveErrors = 0
				cPtr.LastSentAt = &ts
				cPtr.LastError = nil
				if aPtr != nil {
					aPtr.Status = "active"
				}
				preview := chContent
				if len(preview) > 48 {
					preview = preview[:48] + "…"
				}
				logEntry.Status = "sent"
				logEntry.Detail = fmt.Sprintf("Sent (%s)", preview)
			} else if res.RateLimited {
				d := time.Duration(res.RetryAfterMs) * time.Millisecond
				if d > rateLimitWait {
					rateLimitWait = d
				}
				errStr := res.Error
				cPtr.LastError = &errStr
				if aPtr != nil {
					aPtr.Status = "rate_limited"
				}
				logEntry.Status = "rate_limited"
				logEntry.Detail = res.Error
			} else {
				cPtr.FailedCount++
				cPtr.ConsecutiveErrors++
				errStr := res.Error
				cPtr.LastError = &errStr
				if res.Fatal && cPtr.AutoPauseOnError {
					cPtr.Status = "paused"
					cPtr.NextRunAt = nil
					pausedByProtection = true
					if aPtr != nil {
						aPtr.Status = "invalid"
					}
				} else if cPtr.ConsecutiveErrors >= 3 && cPtr.AutoPauseOnError {
					pauseMsg := fmt.Sprintf("Auto-paused after 3 consecutive errors to protect account (%s)", res.Error)
					cPtr.Status = "paused"
					cPtr.NextRunAt = nil
					cPtr.LastError = &pauseMsg
					pausedByProtection = true
				}
				logEntry.Status = "error"
				logEntry.Detail = res.Error
			}

			db.Logs = append([]ActivityLog{logEntry}, db.Logs...)
			if len(db.Logs) > 250 {
				db.Logs = db.Logs[:250]
			}
		})

		if pausedByProtection {
			break
		}
		if res.RateLimited && res.Global {
			select {
			case <-time.After(time.Duration(res.RetryAfterMs) * time.Millisecond):
			case <-ctx.Done():
				return
			}
		} else if idx < len(camp.TargetChannels)-1 {
			stagger := time.Duration(2500+mrand.Intn(2500)) * time.Millisecond
			select {
			case <-time.After(stagger):
			case <-ctx.Done():
				return
			}
		}
	}

	_ = e.store.Update(func(db *Database) {
		for i := range db.Campaigns {
			if db.Campaigns[i].ID == campaignID {
				if sentAnyChannel {
					db.Campaigns[i].MessageCursor = (msgIdx + 1) % len(msgs)
				}
				if db.Campaigns[i].Status == "running" {
					var earliest time.Time
					for _, rawCh := range db.Campaigns[i].TargetChannels {
						chID := strings.TrimPrefix(strings.TrimSpace(strings.Split(rawCh, "(")[0]), "*")
						if iso, ok := db.Campaigns[i].ChannelNextRun[chID]; ok && iso != "" {
							if t, pErr := time.Parse(time.RFC3339Nano, iso); pErr == nil {
								if earliest.IsZero() || t.Before(earliest) {
									earliest = t
								}
							}
						}
					}
					if earliest.IsZero() {
						delay := computeNextDelay(db.Campaigns[i])
						if rateLimitWait > delay {
							delay = rateLimitWait
						}
						earliest = time.Now().Add(delay)
					}
					next := earliest.UTC().Format(time.RFC3339Nano)
					db.Campaigns[i].NextRunAt = &next
				}
				break
			}
		}
	})
}

// --- api\security.go ---
type ipBucket struct {
	tokens     float64
	lastRefill time.Time
}

type RateLimiter struct {
	mu      sync.Mutex
	buckets map[string]*ipBucket
	rate    float64 // tokens per second
	burst   float64
}

func NewRateLimiter(perMinute int, burst int) *RateLimiter {
	rl := &RateLimiter{
		buckets: make(map[string]*ipBucket),
		rate:    float64(perMinute) / 60.0,
		burst:   float64(burst),
	}
	go rl.cleanupLoop()
	return rl
}

func (rl *RateLimiter) cleanupLoop() {
	ticker := time.NewTicker(5 * time.Minute)
	defer ticker.Stop()
	for range ticker.C {
		rl.mu.Lock()
		cutoff := time.Now().Add(-10 * time.Minute)
		for k, b := range rl.buckets {
			if b.lastRefill.Before(cutoff) {
				delete(rl.buckets, k)
			}
		}
		rl.mu.Unlock()
	}
}

func (rl *RateLimiter) Allow(ip string) bool {
	rl.mu.Lock()
	defer rl.mu.Unlock()

	now := time.Now()
	b, ok := rl.buckets[ip]
	if !ok {
		rl.buckets[ip] = &ipBucket{
			tokens:     rl.burst - 1,
			lastRefill: now,
		}
		return true
	}

	elapsed := now.Sub(b.lastRefill).Seconds()
	b.tokens += elapsed * rl.rate
	if b.tokens > rl.burst {
		b.tokens = rl.burst
	}
	b.lastRefill = now

	if b.tokens < 1 {
		return false
	}
	b.tokens -= 1
	return true
}

func isTrustedProxyRemote(r *http.Request) bool {
	if os.Getenv("VERCEL") == "1" || os.Getenv("TRUST_PROXY") == "1" {
		return true
	}
	if strings.TrimSpace(r.Header.Get("CF-Connecting-IP")) != "" && strings.TrimSpace(r.Header.Get("CF-Ray")) != "" {
		return true
	}
	host, _, err := net.SplitHostPort(r.RemoteAddr)
	if err != nil {
		host = r.RemoteAddr
	}
	ip := net.ParseIP(strings.TrimSpace(host))
	return ip != nil && (ip.IsLoopback() || ip.IsPrivate())
}

func ClientIP(r *http.Request) string {
	if isTrustedProxyRemote(r) {
		if cf := strings.TrimSpace(r.Header.Get("CF-Connecting-IP")); cf != "" {
			return cf
		}
		if xff := strings.TrimSpace(r.Header.Get("X-Forwarded-For")); xff != "" {
			parts := strings.Split(xff, ",")
			if p := strings.TrimSpace(parts[0]); p != "" {
				return p
			}
		}
	}
	host, _, err := net.SplitHostPort(r.RemoteAddr)
	if err == nil && host != "" {
		return host
	}
	return r.RemoteAddr
}

func SecurityHeadersMiddleware(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("X-Content-Type-Options", "nosniff")
		w.Header().Set("X-Frame-Options", "DENY")
		w.Header().Set("Referrer-Policy", "strict-origin-when-cross-origin")
		w.Header().Set("Permissions-Policy", "camera=(), microphone=(), geolocation=()")
		w.Header().Set(
			"Content-Security-Policy",
			"default-src 'self'; script-src 'self' 'unsafe-inline' https://challenges.cloudflare.com; frame-src https://challenges.cloudflare.com; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com; img-src 'self' data: https://cdn.discordapp.com https://api.dicebear.com https://*.googleusercontent.com; connect-src 'self' https://owlcast.bond https://*.owlcast.bond https://challenges.cloudflare.com;",
		)
		next.ServeHTTP(w, r)
	})
}

func CORSMiddleware(next http.Handler) http.Handler {
	allowedOrigins := map[string]bool{
		"https://owlcast.bond":     true,
		"https://www.owlcast.bond": true,
		"http://localhost:5173":    true,
		"http://localhost:3001":    true,
	}
	if extra := strings.TrimSpace(os.Getenv("ALLOWED_ORIGINS")); extra != "" {
		for _, o := range strings.Split(extra, ",") {
			if clean := strings.TrimRight(strings.TrimSpace(o), "/"); clean != "" {
				allowedOrigins[clean] = true
			}
		}
	}

	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		origin := strings.TrimRight(r.Header.Get("Origin"), "/")
		if origin != "" && allowedOrigins[origin] {
			w.Header().Set("Access-Control-Allow-Origin", origin)
			w.Header().Set("Vary", "Origin")
			w.Header().Set("Access-Control-Allow-Methods", "GET, POST, PATCH, DELETE, OPTIONS")
			w.Header().Set("Access-Control-Allow-Headers", "Content-Type, Authorization")
			if r.Method == http.MethodOptions {
				w.WriteHeader(http.StatusNoContent)
				return
			}
		}
		next.ServeHTTP(w, r)
	})
}

func RateLimitMiddleware(rl *RateLimiter, next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		ip := ClientIP(r)
		if !rl.Allow(ip) {
			w.Header().Set("Retry-After", "30")
			writeError(w, http.StatusTooManyRequests, "Too many requests. Please slow down.")
			return
		}
		next.ServeHTTP(w, r)
	})
}

func VerifyTurnstile(ctx context.Context, token, remoteIP string) (bool, string) {
	secret := strings.TrimSpace(os.Getenv("TURNSTILE_SECRET_KEY"))
	siteKey := strings.TrimSpace(os.Getenv("TURNSTILE_SITE_KEY"))
	if secret == "" || siteKey == "" {
		// Turnstile not configured; allow local/unconfigured environments
		return true, ""
	}
	if strings.TrimSpace(token) == "" {
		return false, "Please complete the Cloudflare security check."
	}

	form := url.Values{
		"secret":   {secret},
		"response": {token},
	}
	if remoteIP != "" {
		form.Set("remoteip", remoteIP)
	}

	req, err := http.NewRequestWithContext(ctx, http.MethodPost, "https://challenges.cloudflare.com/turnstile/v0/siteverify", strings.NewReader(form.Encode()))
	if err != nil {
		return false, "Failed to verify security challenge."
	}
	req.Header.Set("Content-Type", "application/x-www-form-urlencoded")

	client := &http.Client{Timeout: 8 * time.Second}
	resp, err := client.Do(req)
	if err != nil {
		return false, "Could not reach Cloudflare Turnstile."
	}
	defer resp.Body.Close()

	var result struct {
		Success bool `json:"success"`
	}
	if err := json.NewDecoder(resp.Body).Decode(&result); err != nil || !result.Success {
		return false, "Cloudflare security check failed. Please retry."
	}
	return true, ""
}

// --- api\server.go ---
const AdminEmail = "altzyroop@gmail.com"

var emailRegex = regexp.MustCompile(`^[^\s@]+@[^\s@]+\.[^\s@]+$`)

type Server struct {
	store         *Store
	crypto        *CryptoManager
	engine        *SenderEngine
	globalLimiter *RateLimiter
	authLimiter   *RateLimiter
}

func (s *Server) Flush() {
	s.store.Flush()
}

type gzipResponseWriter struct {
	http.ResponseWriter
	gw          *gzip.Writer
	wroteHeader bool
}

func (g *gzipResponseWriter) WriteHeader(status int) {
	if !g.wroteHeader {
		g.ResponseWriter.Header().Del("Content-Length")
		g.wroteHeader = true
		g.ResponseWriter.WriteHeader(status)
	}
}

func (g *gzipResponseWriter) Write(b []byte) (int, error) {
	if !g.wroteHeader {
		g.ResponseWriter.Header().Del("Content-Length")
		g.wroteHeader = true
	}
	return g.gw.Write(b)
}

func GzipMiddleware(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if !strings.Contains(r.Header.Get("Accept-Encoding"), "gzip") {
			next.ServeHTTP(w, r)
			return
		}
		w.Header().Set("Content-Encoding", "gzip")
		w.Header().Add("Vary", "Accept-Encoding")
		gw := gzip.NewWriter(w)
		defer gw.Close()
		next.ServeHTTP(&gzipResponseWriter{ResponseWriter: w, gw: gw}, r)
	})
}

func loadDotEnvFile(path string) {
	raw, err := os.ReadFile(path)
	if err != nil {
		return
	}
	for _, line := range strings.Split(string(raw), "\n") {
		ln := strings.TrimSpace(line)
		if ln == "" || strings.HasPrefix(ln, "#") {
			continue
		}
		if strings.HasPrefix(ln, "export ") {
			ln = strings.TrimSpace(strings.TrimPrefix(ln, "export "))
		}
		idx := strings.IndexByte(ln, '=')
		if idx <= 0 {
			continue
		}
		key := strings.TrimSpace(ln[:idx])
		val := strings.TrimSpace(ln[idx+1:])
		if len(val) >= 2 && ((val[0] == '"' && val[len(val)-1] == '"') || (val[0] == '\'' && val[len(val)-1] == '\'')) {
			val = val[1 : len(val)-1]
		}
		if key != "" && os.Getenv(key) == "" {
			_ = os.Setenv(key, val)
		}
	}
}

func NewServer() (*Server, *SenderEngine, error) {
	loadDotEnvFile(".env")
	dataDir := DefaultDataDir()
	cryptoMgr, err := NewCryptoManager(dataDir)
	if err != nil {
		return nil, nil, err
	}
	store, err := NewStore(dataDir)
	if err != nil {
		return nil, nil, err
	}
	engine := NewSenderEngine(store, cryptoMgr)
	srv := &Server{
		store:         store,
		crypto:        cryptoMgr,
		engine:        engine,
		globalLimiter: NewRateLimiter(600, 120),
		authLimiter:   NewRateLimiter(20, 10),
	}
	if err := srv.ensureAdmin(); err != nil {
		return nil, nil, err
	}
	return srv, engine, nil
}

func getAdminEnvPassword() string {
	for _, key := range []string{"OWLCAST_ADMIN_PASSWORD", "ADMIN_PASSWORD", "adminpassword", "ADMIN_PASS"} {
		if v := strings.TrimSpace(os.Getenv(key)); v != "" {
			return v
		}
	}
	return ""
}

func (s *Server) ensureAdmin() error {
	envPass := getAdminEnvPassword()
	var hasAdmin bool
	var needsUpdate bool
	s.store.Read(func(db Database) {
		for _, u := range db.Users {
			if strings.EqualFold(u.Email, AdminEmail) {
				hasAdmin = true
				if u.Role != "admin" {
					needsUpdate = true
				}
				if envPass != "" && !VerifyPassword(envPass, u.PasswordHash) {
					needsUpdate = true
				}
				break
			}
		}
	})
	if hasAdmin {
		if needsUpdate {
			var newHash string
			if envPass != "" {
				h, err := HashPassword(envPass)
				if err != nil {
					return err
				}
				newHash = h
			}
			return s.store.Update(func(db *Database) {
				for i := range db.Users {
					if strings.EqualFold(db.Users[i].Email, AdminEmail) {
						db.Users[i].Role = "admin"
						db.Users[i].Plan = "ADMIN"
						if newHash != "" {
							db.Users[i].PasswordHash = newHash
						}
						break
					}
				}
			})
		}
		return nil
	}

	rawPass := envPass
	generated := false
	if rawPass == "" {
		var err error
		rawPass, err = GenerateRandomPassword(16)
		if err != nil {
			return err
		}
		generated = true
	}

	hash, err := HashPassword(rawPass)
	if err != nil {
		return err
	}

	err = s.store.Update(func(db *Database) {
		for _, u := range db.Users {
			if strings.EqualFold(u.Email, AdminEmail) {
				return
			}
		}
		db.Users = append(db.Users, User{
			ID:           "admin-altzyroop",
			Email:        AdminEmail,
			Name:         "Admin",
			Avatar:       fmt.Sprintf("https://api.dicebear.com/9.x/initials/svg?seed=%s&backgroundColor=4f46e5", url.QueryEscape("Admin")),
			PasswordHash: hash,
			Role:         "admin",
			BoundIP:      "",
			Revoked:      false,
			InvitedBy:    "system",
			Provider:     "invite",
			Plan:         "ADMIN",
			Language:     "en",
			CreatedAt:    time.Now().UTC().Format(time.RFC3339),
		})
	})
	if err != nil {
		return err
	}

	if generated {
		log.Printf("[OWLCAST ADMIN BOOTSTRAP] Email: %s | Initial Password: %s", AdminEmail, rawPass)
	}
	return nil
}

func writeJSON(w http.ResponseWriter, status int, data any) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(data)
}

func writeError(w http.ResponseWriter, status int, msg string) {
	writeJSON(w, status, map[string]string{"error": msg})
}

func isIPAllowedByEnv(ip string) bool {
	allowed := strings.TrimSpace(os.Getenv("ADMIN_ALLOWED_IPS"))
	if allowed == "" {
		return true
	}
	for _, entry := range strings.Split(allowed, ",") {
		if strings.TrimSpace(entry) == ip {
			return true
		}
	}
	return false
}

func (s *Server) authenticate(r *http.Request) (*User, bool) {
	auth := r.Header.Get("Authorization")
	if !strings.HasPrefix(auth, "Bearer ") {
		return nil, false
	}
	token := strings.TrimSpace(strings.TrimPrefix(auth, "Bearer "))
	ip := ClientIP(r)
	uid, err := s.crypto.VerifyToken(token, ip)
	if err != nil {
		return nil, false
	}
	var found *User
	s.store.Read(func(db Database) {
		for i := range db.Users {
			if db.Users[i].ID == uid {
				u := db.Users[i]
				found = &u
				break
			}
		}
	})
	if found == nil || found.Revoked {
		return nil, false
	}
	if isUserExpired(*found) {
		go revokeExpiredUsers(s.store)
		return nil, false
	}
	if !strings.EqualFold(found.Email, AdminEmail) && found.BoundIP != "" && found.BoundIP != ip {
		return nil, false
	}
	return found, true
}

func (s *Server) withAuth(handler func(http.ResponseWriter, *http.Request, *User)) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		user, ok := s.authenticate(r)
		if !ok {
			writeError(w, http.StatusUnauthorized, "Unauthorized or IP mismatch. Please sign in.")
			return
		}
		handler(w, r, user)
	}
}

func (s *Server) withApproved(handler func(http.ResponseWriter, *http.Request, *User)) http.HandlerFunc {
	return s.withAuth(func(w http.ResponseWriter, r *http.Request, user *User) {
		handler(w, r, user)
	})
}

func (s *Server) withAdmin(handler func(http.ResponseWriter, *http.Request, *User)) http.HandlerFunc {
	return s.withAuth(func(w http.ResponseWriter, r *http.Request, user *User) {
		if !strings.EqualFold(user.Email, AdminEmail) || user.Role != "admin" {
			writeError(w, http.StatusForbidden, "Admin access restricted to "+AdminEmail)
			return
		}
		handler(w, r, user)
	})
}

func (s *Server) handleHealth(w http.ResponseWriter, _ *http.Request) {
	writeJSON(w, http.StatusOK, map[string]any{
		"service":    "owlcast-go",
		"status":     "ok",
		"inviteOnly": true,
		"vercel":     os.Getenv("VERCEL") == "1",
	})
}

func (s *Server) handleSecurityConfig(w http.ResponseWriter, _ *http.Request) {
	turnstileSiteKey := strings.TrimSpace(os.Getenv("TURNSTILE_SITE_KEY"))
	if strings.TrimSpace(os.Getenv("TURNSTILE_SECRET_KEY")) == "" {
		turnstileSiteKey = ""
	}
	writeJSON(w, http.StatusOK, map[string]any{
		"inviteOnly":       true,
		"turnstileSiteKey": turnstileSiteKey,
	})
}

func (s *Server) handleLogin(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		writeError(w, http.StatusMethodNotAllowed, "Method not allowed")
		return
	}
	var body struct {
		Email          string `json:"email"`
		Password       string `json:"password"`
		TurnstileToken string `json:"turnstileToken"`
	}
	if err := json.NewDecoder(io.LimitReader(r.Body, 1<<20)).Decode(&body); err != nil {
		writeError(w, http.StatusBadRequest, "Invalid request body")
		return
	}
	ip := ClientIP(r)
	if ok, msg := VerifyTurnstile(r.Context(), body.TurnstileToken, ip); !ok {
		writeError(w, http.StatusForbidden, msg)
		return
	}

	email := strings.ToLower(strings.TrimSpace(body.Email))
	if !emailRegex.MatchString(email) || body.Password == "" {
		writeError(w, http.StatusBadRequest, "Email and password are required.")
		return
	}

	var matched *User
	s.store.Read(func(db Database) {
		for i := range db.Users {
			if db.Users[i].Email == email {
				u := db.Users[i]
				matched = &u
				break
			}
		}
	})

	if matched == nil || matched.PasswordHash == "" || !VerifyPassword(body.Password, matched.PasswordHash) {
		writeError(w, http.StatusUnauthorized, "Invalid email or password.")
		return
	}
	if matched.Revoked || isUserExpired(*matched) {
		if isUserExpired(*matched) {
			go revokeExpiredUsers(s.store)
			writeError(w, http.StatusForbidden, "Your 7-day free trial has ended. If you liked Owlcast and enjoyed its free trial, buy a subscription by creating a ticket in our Discord server.")
			return
		}
		writeError(w, http.StatusForbidden, "Your access has expired or been revoked. Create a ticket in our Discord server to renew your subscription.")
		return
	}
	isAdmin := strings.EqualFold(matched.Email, AdminEmail) || matched.Role == "admin"
	if !isAdmin && matched.BoundIP != "" && matched.BoundIP != ip {
		writeError(w, http.StatusForbidden, fmt.Sprintf("Account is IP-bound to %s (your IP: %s).", matched.BoundIP, ip))
		return
	}

	// Clear any legacy BoundIP on admin so admin can log in from any device/IP
	if isAdmin && matched.BoundIP != "" {
		_ = s.store.Update(func(db *Database) {
			for i := range db.Users {
				if db.Users[i].ID == matched.ID {
					db.Users[i].BoundIP = ""
					matched.BoundIP = ""
					break
				}
			}
		})
	}

	sessionIP := ip
	if isAdmin {
		sessionIP = ""
	}
	tok, err := s.crypto.SignToken(matched.ID, sessionIP, 7*24*time.Hour)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "Failed to create session.")
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{
		"token": tok,
		"user":  matched.Public(),
	})
}

func getDiscordOAuthConfig(r *http.Request) (clientID, clientSecret, redirectURI string) {
	clientID = strings.TrimSpace(os.Getenv("DISCORD_CLIENT_ID"))
	if clientID == "" {
		clientID = "1577935890918146048"
	}
	clientSecret = strings.TrimSpace(os.Getenv("DISCORD_CLIENT_SECRET"))
	if clientSecret == "" {
		clientSecret = "XimQsc4A2bUP2flmbTiMOsklszgyC9ZI"
	}
	redirectURI = strings.TrimSpace(os.Getenv("DISCORD_REDIRECT_URI"))
	if redirectURI == "" {
		if strings.HasPrefix(r.Host, "localhost") || strings.HasPrefix(r.Host, "127.0.0.1") {
			redirectURI = fmt.Sprintf("http://%s/api/auth/discord/callback", r.Host)
		} else {
			pub := strings.TrimRight(strings.TrimSpace(os.Getenv("PUBLIC_URL")), "/")
			if pub == "" {
				pub = "https://owlcast.bond"
			}
			redirectURI = pub + "/api/auth/discord/callback"
		}
	}
	return clientID, clientSecret, redirectURI
}

func (s *Server) handleDiscordOAuthStart(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodGet {
		writeError(w, http.StatusMethodNotAllowed, "Method not allowed")
		return
	}
	clientID, _, redirectURI := getDiscordOAuthConfig(r)
	state, err := s.crypto.SignToken("oauth-state", "", 10*time.Minute)
	if err != nil {
		http.Redirect(w, r, "/login?oauth_error="+url.QueryEscape("Failed to start Discord login"), http.StatusFound)
		return
	}
	q := url.Values{}
	q.Set("client_id", clientID)
	q.Set("response_type", "code")
	q.Set("redirect_uri", redirectURI)
	q.Set("scope", "identify email")
	q.Set("state", state)
	http.Redirect(w, r, "https://discord.com/oauth2/authorize?"+q.Encode(), http.StatusFound)
}

func (s *Server) handleDiscordOAuthCallback(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodGet {
		writeError(w, http.StatusMethodNotAllowed, "Method not allowed")
		return
	}
	if errParam := strings.TrimSpace(r.URL.Query().Get("error")); errParam != "" {
		http.Redirect(w, r, "/login?oauth_error="+url.QueryEscape("Discord authorization cancelled"), http.StatusFound)
		return
	}
	code := strings.TrimSpace(r.URL.Query().Get("code"))
	state := strings.TrimSpace(r.URL.Query().Get("state"))
	if code == "" || state == "" {
		http.Redirect(w, r, "/login?oauth_error="+url.QueryEscape("Missing Discord OAuth code"), http.StatusFound)
		return
	}
	stateUID, err := s.crypto.VerifyToken(state, "")
	if err != nil || stateUID != "oauth-state" {
		http.Redirect(w, r, "/login?oauth_error="+url.QueryEscape("Invalid or expired OAuth state"), http.StatusFound)
		return
	}

	clientID, clientSecret, redirectURI := getDiscordOAuthConfig(r)
	form := url.Values{}
	form.Set("client_id", clientID)
	form.Set("client_secret", clientSecret)
	form.Set("grant_type", "authorization_code")
	form.Set("code", code)
	form.Set("redirect_uri", redirectURI)

	tokReq, _ := http.NewRequestWithContext(r.Context(), http.MethodPost, "https://discord.com/api/oauth2/token", strings.NewReader(form.Encode()))
	tokReq.Header.Set("Content-Type", "application/x-www-form-urlencoded")
	tokResp, err := s.engine.httpClient.Do(tokReq)
	if err != nil {
		http.Redirect(w, r, "/login?oauth_error="+url.QueryEscape("Failed to reach Discord OAuth"), http.StatusFound)
		return
	}
	tokBytes, _ := io.ReadAll(io.LimitReader(tokResp.Body, 1<<18))
	_ = tokResp.Body.Close()

	var tokPayload struct {
		AccessToken string `json:"access_token"`
		Error       string `json:"error"`
	}
	_ = json.Unmarshal(tokBytes, &tokPayload)
	if tokResp.StatusCode < 200 || tokResp.StatusCode >= 300 || tokPayload.AccessToken == "" {
		http.Redirect(w, r, "/login?oauth_error="+url.QueryEscape("Discord token exchange failed"), http.StatusFound)
		return
	}

	meReq, _ := http.NewRequestWithContext(r.Context(), http.MethodGet, "https://discord.com/api/users/@me", nil)
	meReq.Header.Set("Authorization", "Bearer "+tokPayload.AccessToken)
	meResp, err := s.engine.httpClient.Do(meReq)
	if err != nil {
		http.Redirect(w, r, "/login?oauth_error="+url.QueryEscape("Failed to load Discord profile"), http.StatusFound)
		return
	}
	meBytes, _ := io.ReadAll(io.LimitReader(meResp.Body, 1<<18))
	_ = meResp.Body.Close()

	var dUser struct {
		ID         string `json:"id"`
		Username   string `json:"username"`
		GlobalName string `json:"global_name"`
		Avatar     string `json:"avatar"`
		Email      string `json:"email"`
	}
	if meResp.StatusCode < 200 || meResp.StatusCode >= 300 || json.Unmarshal(meBytes, &dUser) != nil || dUser.ID == "" {
		http.Redirect(w, r, "/login?oauth_error="+url.QueryEscape("Unable to read Discord user profile"), http.StatusFound)
		return
	}

	displayName := strings.TrimSpace(dUser.GlobalName)
	if displayName == "" {
		displayName = dUser.Username
	}
	avatarURL := ""
	if dUser.Avatar != "" {
		ext := "png"
		if strings.HasPrefix(dUser.Avatar, "a_") {
			ext = "gif"
		}
		avatarURL = fmt.Sprintf("https://cdn.discordapp.com/avatars/%s/%s.%s?size=128", dUser.ID, dUser.Avatar, ext)
	} else {
		idNum, _ := strconv.ParseUint(dUser.ID, 10, 64)
		avatarURL = fmt.Sprintf("https://cdn.discordapp.com/embed/avatars/%d.png", (idNum>>22)%6)
	}
	cleanEmail := strings.ToLower(strings.TrimSpace(dUser.Email))
	if cleanEmail == "" {
		cleanEmail = fmt.Sprintf("discord_%s@discord.local", dUser.ID)
	}

	var matched User
	_ = s.store.Update(func(db *Database) {
		idx := -1
		for i := range db.Users {
			if (db.Users[i].DiscordID != "" && db.Users[i].DiscordID == dUser.ID) ||
				(dUser.Email != "" && strings.EqualFold(db.Users[i].Email, cleanEmail)) {
				idx = i
				break
			}
		}
		if idx >= 0 {
			db.Users[idx].DiscordID = dUser.ID
			db.Users[idx].DiscordUsername = dUser.Username
			if avatarURL != "" {
				db.Users[idx].Avatar = avatarURL
			}
			if db.Users[idx].Name == "" || db.Users[idx].Provider == "discord" {
				db.Users[idx].Name = displayName
			}
			if strings.EqualFold(db.Users[idx].Plan, "PENDING") {
				db.Users[idx].Plan = "TRIAL"
				if strings.TrimSpace(db.Users[idx].ExpiresAt) == "" {
					db.Users[idx].ExpiresAt = time.Now().UTC().Add(7 * 24 * time.Hour).Format(time.RFC3339)
				}
			}
			if db.Users[idx].ReferralCode == "" {
				db.Users[idx].ReferralCode = "OWL-" + strings.ToUpper(NewID()[:6])
				db.Users[idx].ReferralPrompted = true
			}
			matched = db.Users[idx]
		} else {
			now := time.Now().UTC()
			created := User{
				ID:               NewID(),
				Email:            cleanEmail,
				Name:             displayName,
				Avatar:           avatarURL,
				DiscordID:        dUser.ID,
				DiscordUsername:  dUser.Username,
				Role:             "user",
				Revoked:          false,
				ExpiresAt:        now.Add(7 * 24 * time.Hour).Format(time.RFC3339),
				DailyLimit:       0,
				InvitedBy:        "free-trial",
				Provider:         "discord",
				Plan:             "TRIAL",
				Language:         "en",
				ReferralCode:     "OWL-" + strings.ToUpper(NewID()[:6]),
				ReferralPrompted: false,
				SignupIP:         ClientIP(r),
				CreatedAt:        now.Format(time.RFC3339),
			}
			db.Users = append(db.Users, created)
			matched = created
		}
	})

	ip := ClientIP(r)
	isAdmin := strings.EqualFold(matched.Email, AdminEmail) || matched.Role == "admin"
	if matched.Revoked || isUserExpired(matched) {
		trialSent := 0
		s.store.Read(func(db Database) {
			for _, c := range db.Campaigns {
				if c.UserID == matched.ID {
					trialSent += c.SentCount
				}
			}
		})
		if isUserExpired(matched) {
			go revokeExpiredUsers(s.store)
			http.Redirect(w, r, fmt.Sprintf("/login?oauth_error=%s&trial_sent=%d", url.QueryEscape("trial_expired"), trialSent), http.StatusFound)
			return
		}
		http.Redirect(w, r, fmt.Sprintf("/login?oauth_error=%s&trial_sent=%d", url.QueryEscape("trial_revoked"), trialSent), http.StatusFound)
		return
	}
	if !isAdmin && matched.BoundIP != "" && matched.BoundIP != ip {
		http.Redirect(w, r, "/login?oauth_error="+url.QueryEscape(fmt.Sprintf("Account is IP-bound to %s (your IP: %s).", matched.BoundIP, ip)), http.StatusFound)
		return
	}

	sessionIP := ip
	if isAdmin {
		sessionIP = ""
	}
	tok, err := s.crypto.SignToken(matched.ID, sessionIP, 7*24*time.Hour)
	if err != nil {
		http.Redirect(w, r, "/login?oauth_error="+url.QueryEscape("Failed to create session"), http.StatusFound)
		return
	}
	http.Redirect(w, r, "/#auth_token="+url.QueryEscape(tok), http.StatusFound)
}

func (s *Server) handleMe(w http.ResponseWriter, _ *http.Request, user *User) {
	u := *user
	if u.ReferralCode == "" || strings.EqualFold(u.Plan, "PENDING") {
		_ = s.store.Update(func(db *Database) {
			for i := range db.Users {
				if db.Users[i].ID == u.ID {
					if strings.EqualFold(db.Users[i].Plan, "PENDING") {
						db.Users[i].Plan = "TRIAL"
						if strings.TrimSpace(db.Users[i].ExpiresAt) == "" {
							db.Users[i].ExpiresAt = time.Now().UTC().Add(7 * 24 * time.Hour).Format(time.RFC3339)
						}
					}
					if db.Users[i].ReferralCode == "" {
						db.Users[i].ReferralCode = "OWL-" + strings.ToUpper(NewID()[:6])
						if ts, err := time.Parse(time.RFC3339, db.Users[i].CreatedAt); err == nil && time.Since(ts) > 48*time.Hour {
							db.Users[i].ReferralPrompted = true
						}
					}
					u = db.Users[i]
					break
				}
			}
		})
	}
	rewardDays := 2
	totalMessagesSent := 0
	s.store.Read(func(db Database) {
		rewardDays, _ = getReferralConfig(db)
		for _, c := range db.Campaigns {
			if c.UserID == u.ID {
				totalMessagesSent += c.SentCount
			}
		}
	})
	writeJSON(w, http.StatusOK, map[string]any{
		"user":               u.Public(),
		"referralRewardDays": rewardDays,
		"totalMessagesSent":  totalMessagesSent,
	})
}

func discordAccountAge(discordID string) (time.Duration, bool) {
	id, err := strconv.ParseUint(strings.TrimSpace(discordID), 10, 64)
	if err != nil || id == 0 {
		return 0, false
	}
	createdMs := (id >> 22) + 1420070400000
	return time.Since(time.UnixMilli(int64(createdMs))), true
}

func extendExpiresByDays(currentExpires string, days int, now time.Time) string {
	add := time.Duration(days) * 24 * time.Hour
	if strings.TrimSpace(currentExpires) == "" {
		return ""
	}
	if exp, err := time.Parse(time.RFC3339, currentExpires); err == nil && exp.After(now) {
		return exp.Add(add).Format(time.RFC3339)
	}
	return now.Add(add).Format(time.RFC3339)
}

func (s *Server) handleReferralSkip(w http.ResponseWriter, r *http.Request, user *User) {
	if r.Method != http.MethodPost {
		writeError(w, http.StatusMethodNotAllowed, "Method not allowed")
		return
	}
	var updated User
	_ = s.store.Update(func(db *Database) {
		for i := range db.Users {
			if db.Users[i].ID == user.ID {
				db.Users[i].ReferralPrompted = true
				if db.Users[i].ReferralCode == "" {
					db.Users[i].ReferralCode = "OWL-" + strings.ToUpper(NewID()[:6])
				}
				updated = db.Users[i]
				break
			}
		}
	})
	writeJSON(w, http.StatusOK, map[string]any{"user": updated.Public()})
}

func (s *Server) handleReferralClaim(w http.ResponseWriter, r *http.Request, user *User) {
	if r.Method != http.MethodPost {
		writeError(w, http.StatusMethodNotAllowed, "Method not allowed")
		return
	}
	var body struct {
		Code string `json:"code"`
	}
	if err := json.NewDecoder(io.LimitReader(r.Body, 1<<14)).Decode(&body); err != nil {
		writeError(w, http.StatusBadRequest, "Invalid request body")
		return
	}
	code := strings.ToUpper(strings.TrimSpace(body.Code))
	if code == "" {
		writeError(w, http.StatusBadRequest, "Please enter a referral code.")
		return
	}

	reqIP := ClientIP(r)
	now := time.Now().UTC()
	var updated User
	var grantedDays int
	var statusCode int
	var errMsg string

	_ = s.store.Update(func(db *Database) {
		uIdx := -1
		refIdx := -1
		for i := range db.Users {
			if db.Users[i].ID == user.ID {
				uIdx = i
			}
			if db.Users[i].ReferralCode != "" && strings.EqualFold(db.Users[i].ReferralCode, code) {
				refIdx = i
			}
		}
		if uIdx == -1 {
			statusCode = http.StatusNotFound
			errMsg = "User not found."
			return
		}
		u := &db.Users[uIdx]
		if u.ReferredBy != "" || u.ReferralPrompted {
			statusCode = http.StatusBadRequest
			errMsg = "Referral code has already been applied or skipped."
			return
		}
		if ts, err := time.Parse(time.RFC3339, u.CreatedAt); err == nil && now.Sub(ts) > 48*time.Hour {
			statusCode = http.StatusBadRequest
			errMsg = "Referral codes can only be applied within 48 hours of joining."
			return
		}
		if u.DiscordID != "" {
			if age, ok := discordAccountAge(u.DiscordID); ok && age < 14*24*time.Hour {
				statusCode = http.StatusForbidden
				errMsg = "Your Discord account must be at least 14 days old to claim a referral."
				return
			}
		}
		if refIdx == -1 {
			statusCode = http.StatusNotFound
			errMsg = "Invalid referral code."
			return
		}
		ref := &db.Users[refIdx]
		if ref.ID == u.ID || (u.DiscordID != "" && ref.DiscordID != "" && ref.DiscordID == u.DiscordID) {
			statusCode = http.StatusBadRequest
			errMsg = "You cannot use your own referral code."
			return
		}
		if (u.SignupIP != "" && ref.SignupIP != "" && u.SignupIP == ref.SignupIP) ||
			(reqIP != "" && ref.SignupIP != "" && reqIP == ref.SignupIP) {
			statusCode = http.StatusForbidden
			errMsg = "Referral cannot be claimed from the same network or IP."
			return
		}
		if reqIP != "" {
			for i := range db.Users {
				if i != uIdx && db.Users[i].ReferredBy == ref.ID && db.Users[i].SignupIP == reqIP {
					statusCode = http.StatusForbidden
					errMsg = "A referral from this network has already been claimed."
					return
				}
			}
		}
		rewardDays, maxCount := getReferralConfig(*db)
		if ref.ReferralCount >= maxCount {
			statusCode = http.StatusBadRequest
			errMsg = "This referral code has reached its maximum free bonus limit."
			return
		}

		u.ReferredBy = ref.ID
		u.ReferralPrompted = true
		if u.ExpiresAt != "" {
			u.ExpiresAt = extendExpiresByDays(u.ExpiresAt, rewardDays, now)
		}

		ref.ReferralCount++
		ref.Revoked = false
		if ref.ExpiresAt != "" {
			ref.ExpiresAt = extendExpiresByDays(ref.ExpiresAt, rewardDays, now)
		} else if strings.EqualFold(ref.Plan, "TRIAL") || strings.EqualFold(ref.Plan, "FREE") {
			ref.ExpiresAt = now.Add(time.Duration(rewardDays) * 24 * time.Hour).Format(time.RFC3339)
		}

		updated = *u
		grantedDays = rewardDays
	})

	if errMsg != "" {
		if statusCode == 0 {
			statusCode = http.StatusBadRequest
		}
		writeError(w, statusCode, errMsg)
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{
		"user":       updated.Public(),
		"rewardDays": grantedDays,
		"message":    fmt.Sprintf("+%d days added to your trial and your referrer's access!", grantedDays),
	})
}

func (s *Server) handleAdminReferrals(w http.ResponseWriter, r *http.Request, _ *User) {
	switch r.Method {
	case http.MethodGet:
		type referralEdge struct {
			ReferrerID      string `json:"referrerId"`
			ReferrerEmail   string `json:"referrerEmail"`
			ReferrerName    string `json:"referrerName"`
			ReferrerDiscord string `json:"referrerDiscord,omitempty"`
			ReferrerCode    string `json:"referrerCode"`
			ReferredUserID  string `json:"referredUserId"`
			ReferredEmail   string `json:"referredEmail"`
			ReferredName    string `json:"referredName"`
			ReferredDiscord string `json:"referredDiscord,omitempty"`
			ReferredPlan    string `json:"referredPlan"`
			ReferredAt      string `json:"referredAt"`
		}
		var rewardDays, maxCount int
		var edges []referralEdge
		var usersSummary []PublicUser

		s.store.Read(func(db Database) {
			rewardDays, maxCount = getReferralConfig(db)
			byID := make(map[string]User, len(db.Users))
			for _, u := range db.Users {
				byID[u.ID] = u
				usersSummary = append(usersSummary, u.Public())
			}
			for _, u := range db.Users {
				if u.ReferredBy == "" {
					continue
				}
				ref, ok := byID[u.ReferredBy]
				edge := referralEdge{
					ReferrerID:      u.ReferredBy,
					ReferredUserID:  u.ID,
					ReferredEmail:   u.Email,
					ReferredName:    u.Name,
					ReferredDiscord: u.DiscordUsername,
					ReferredPlan:    u.Plan,
					ReferredAt:      u.CreatedAt,
				}
				if ok {
					edge.ReferrerEmail = ref.Email
					edge.ReferrerName = ref.Name
					edge.ReferrerDiscord = ref.DiscordUsername
					edge.ReferrerCode = ref.ReferralCode
				}
				edges = append(edges, edge)
			}
		})
		if edges == nil {
			edges = []referralEdge{}
		}
		if usersSummary == nil {
			usersSummary = []PublicUser{}
		}
		writeJSON(w, http.StatusOK, map[string]any{
			"rewardDays":   rewardDays,
			"maxReferrals": maxCount,
			"referrals":    edges,
			"users":        usersSummary,
		})

	case http.MethodPatch:
		var body struct {
			Action       string `json:"action"` // set_config | set_user_code
			RewardDays   int    `json:"rewardDays"`
			MaxReferrals int    `json:"maxReferrals"`
			UserID       string `json:"userId"`
			Code         string `json:"code"`
		}
		if err := json.NewDecoder(io.LimitReader(r.Body, 1<<16)).Decode(&body); err != nil {
			writeError(w, http.StatusBadRequest, "Invalid request body")
			return
		}

		var errMsg string
		var rewardDays, maxCount int
		_ = s.store.Update(func(db *Database) {
			switch body.Action {
			case "set_config":
				if body.RewardDays < 1 || body.RewardDays > 365 {
					errMsg = "Reward days must be between 1 and 365."
					return
				}
				if body.MaxReferrals < 1 || body.MaxReferrals > 1000 {
					errMsg = "Max referrals per user must be between 1 and 1000."
					return
				}
				db.ReferralRewardDays = body.RewardDays
				db.ReferralMaxCount = body.MaxReferrals
				rewardDays, maxCount = getReferralConfig(*db)

			case "set_user_code":
				clean := strings.ToUpper(strings.TrimSpace(body.Code))
				if len(clean) < 3 || len(clean) > 24 {
					errMsg = "Referral code must be 3–24 characters."
					return
				}
				for _, ch := range clean {
					if !((ch >= 'A' && ch <= 'Z') || (ch >= '0' && ch <= '9') || ch == '-' || ch == '_') {
						errMsg = "Referral code can only contain letters, numbers, - and _."
						return
					}
				}
				targetIdx := -1
				for i := range db.Users {
					if db.Users[i].ID == body.UserID {
						targetIdx = i
					} else if strings.EqualFold(db.Users[i].ReferralCode, clean) {
						errMsg = "That referral code is already assigned to another user."
						return
					}
				}
				if targetIdx == -1 {
					errMsg = "User not found."
					return
				}
				db.Users[targetIdx].ReferralCode = clean
				rewardDays, maxCount = getReferralConfig(*db)

			default:
				errMsg = "Unknown referral action."
			}
		})
		if errMsg != "" {
			writeError(w, http.StatusBadRequest, errMsg)
			return
		}
		writeJSON(w, http.StatusOK, map[string]any{
			"ok":           true,
			"rewardDays":   rewardDays,
			"maxReferrals": maxCount,
		})

	default:
		writeError(w, http.StatusMethodNotAllowed, "Method not allowed")
	}
}

func (s *Server) handlePreferences(w http.ResponseWriter, r *http.Request, user *User) {
	if r.Method != http.MethodPatch {
		writeError(w, http.StatusMethodNotAllowed, "Method not allowed")
		return
	}
	var body struct {
		Language string `json:"language"`
	}
	if err := json.NewDecoder(io.LimitReader(r.Body, 1<<16)).Decode(&body); err != nil {
		writeError(w, http.StatusBadRequest, "Invalid request")
		return
	}
	var updated User
	_ = s.store.Update(func(db *Database) {
		for i := range db.Users {
			if db.Users[i].ID == user.ID {
				if body.Language != "" {
					db.Users[i].Language = body.Language
				}
				updated = db.Users[i]
				break
			}
		}
	})
	writeJSON(w, http.StatusOK, map[string]any{"user": updated.Public()})
}

func (s *Server) handleAdminProxies(w http.ResponseWriter, r *http.Request, admin *User) {
	type proxyItem struct {
		Entry   string `json:"entry"`
		Host    string `json:"host"`
		HasAuth bool   `json:"hasAuth"`
	}
	buildProxyView := func(entries []string) []proxyItem {
		out := make([]proxyItem, 0, len(entries))
		for _, e := range entries {
			host, hasAuth := maskProxyEntry(e)
			out = append(out, proxyItem{Entry: e, Host: host, HasAuth: hasAuth})
		}
		return out
	}

	switch r.Method {
	case http.MethodGet:
		entries, summary := s.engine.GetProxyEntries()
		writeJSON(w, http.StatusOK, map[string]any{
			"total":       len(entries),
			"proxies":     buildProxyView(entries),
			"lastHealth":  summary,
		})

	case http.MethodPost:
		var body struct {
			Action  string `json:"action"`
			Proxies string `json:"proxies"`
			Entry   string `json:"entry"`
		}
		if err := json.NewDecoder(io.LimitReader(r.Body, 1<<18)).Decode(&body); err != nil {
			writeError(w, http.StatusBadRequest, "Invalid request body")
			return
		}
		switch body.Action {
		case "check":
			summary := s.engine.CheckProxies(r.Context())
			entries, _ := s.engine.GetProxyEntries()
			writeJSON(w, http.StatusOK, map[string]any{
				"total":      len(entries),
				"proxies":    buildProxyView(entries),
				"lastHealth": summary,
			})

		case "add":
			lines := strings.FieldsFunc(body.Proxies, func(rn rune) bool {
				return rn == '\n' || rn == '\r' || rn == ',' || rn == ';'
			})
			var validNew []string
			var invalidCount int
			for _, ln := range lines {
				t := strings.TrimSpace(ln)
				if t == "" {
					continue
				}
				if u, err := parseRESTProxyURL(t); err != nil || u == nil {
					invalidCount++
					continue
				}
				validNew = append(validNew, t)
			}
			if len(validNew) == 0 {
				writeError(w, http.StatusBadRequest, "No valid proxies found. Use ip:port:user:pass, ip:port, or http://user:pass@ip:port.")
				return
			}
			var updatedList []string
			added := 0
			_ = s.store.Update(func(db *Database) {
				if !db.ProxiesInitialized {
					db.Proxies = append([]string{}, defaultRESTProxies...)
					db.ProxiesInitialized = true
				}
				seen := make(map[string]bool, len(db.Proxies))
				for _, p := range db.Proxies {
					seen[strings.TrimSpace(p)] = true
				}
				for _, p := range validNew {
					if !seen[p] {
						db.Proxies = append(db.Proxies, p)
						seen[p] = true
						added++
					}
				}
				updatedList = append([]string{}, db.Proxies...)
			})
			s.engine.ReloadProxies(updatedList)
			entries, summary := s.engine.GetProxyEntries()
			writeJSON(w, http.StatusOK, map[string]any{
				"added":      added,
				"invalid":    invalidCount,
				"total":      len(entries),
				"proxies":    buildProxyView(entries),
				"lastHealth": summary,
			})

		case "remove":
			target := strings.TrimSpace(body.Entry)
			if target == "" {
				writeError(w, http.StatusBadRequest, "Proxy entry is required")
				return
			}
			var updatedList []string
			removed := false
			_ = s.store.Update(func(db *Database) {
				if !db.ProxiesInitialized {
					db.Proxies = append([]string{}, defaultRESTProxies...)
					db.ProxiesInitialized = true
				}
				filtered := make([]string, 0, len(db.Proxies))
				for _, p := range db.Proxies {
					if strings.TrimSpace(p) == target {
						removed = true
						continue
					}
					filtered = append(filtered, p)
				}
				db.Proxies = filtered
				updatedList = append([]string{}, db.Proxies...)
			})
			if !removed {
				writeError(w, http.StatusNotFound, "Proxy not found in pool")
				return
			}
			s.engine.ReloadProxies(updatedList)
			entries, summary := s.engine.GetProxyEntries()
			writeJSON(w, http.StatusOK, map[string]any{
				"total":      len(entries),
				"proxies":    buildProxyView(entries),
				"lastHealth": summary,
			})

		case "reset":
			var updatedList []string
			_ = s.store.Update(func(db *Database) {
				db.Proxies = append([]string{}, defaultRESTProxies...)
				db.ProxiesInitialized = true
				updatedList = append([]string{}, db.Proxies...)
			})
			s.engine.ReloadProxies(updatedList)
			entries, summary := s.engine.GetProxyEntries()
			writeJSON(w, http.StatusOK, map[string]any{
				"total":      len(entries),
				"proxies":    buildProxyView(entries),
				"lastHealth": summary,
			})

		default:
			writeError(w, http.StatusBadRequest, "Unsupported proxy action")
		}

	default:
		writeError(w, http.StatusMethodNotAllowed, "Method not allowed")
	}
}

func (s *Server) handleAdminUsers(w http.ResponseWriter, r *http.Request, admin *User) {
	switch r.Method {
	case http.MethodGet:
		type adminCampaignSummary struct {
			ID              string  `json:"id"`
			Name            string  `json:"name"`
			UserID          string  `json:"userId"`
			UserEmail       string  `json:"userEmail"`
			AccountUsername string  `json:"accountUsername"`
			Status          string  `json:"status"`
			SentCount       int     `json:"sentCount"`
			FailedCount     int     `json:"failedCount"`
			LastError       *string `json:"lastError,omitempty"`
		}
		var users []PublicUser
		var campaigns []adminCampaignSummary
		var recentLogs []ActivityLog
		stats := map[string]int{
			"totalUsers":        0,
			"premiumUsers":      0,
			"activeUsers":       0,
			"revokedUsers":      0,
			"totalAccounts":     0,
			"activeCampaigns":   0,
			"totalCampaigns":    0,
			"totalMessagesSent": 0,
			"openTickets":       0,
		}
		type topReferrerSummary struct {
			ID              string `json:"id"`
			Name            string `json:"name"`
			Email           string `json:"email"`
			DiscordUsername string `json:"discordUsername,omitempty"`
			ReferralCode    string `json:"referralCode"`
			ReferralCount   int    `json:"referralCount"`
			BonusDays       int    `json:"bonusDays"`
		}
		var topReferrers []topReferrerSummary
		funnel := map[string]any{
			"dailyActiveTrials": 0,
			"activeTrials":      0,
			"expiredTrials":     0,
			"totalTrials":       0,
			"paidUsers":         0,
			"conversionRate":    0.0,
		}
		now := time.Now().UTC()
		dailyActiveTrials := 0
		activeTrials := 0
		expiredTrials := 0
		paidUsers := 0
		s.store.Read(func(db Database) {
			rewardDays, _ := getReferralConfig(db)
			emailByID := make(map[string]string, len(db.Users))
			accNameByID := make(map[string]string, len(db.Accounts))
			for _, u := range db.Users {
				emailByID[u.ID] = u.Email
				users = append(users, u.Public())
				if u.Role != "admin" {
					stats["totalUsers"]++
					if u.Revoked {
						stats["revokedUsers"]++
					} else {
						stats["activeUsers"]++
					}
					if strings.EqualFold(u.Plan, "PREMIUM") {
						stats["premiumUsers"]++
					}
					if strings.EqualFold(u.Plan, "PREMIUM") || strings.EqualFold(u.Plan, "INVITED") {
						if !u.Revoked && !isUserExpired(u) {
							paidUsers++
						}
					} else if strings.EqualFold(u.Plan, "TRIAL") || strings.EqualFold(u.Plan, "FREE") {
						if u.Revoked || isUserExpired(u) {
							expiredTrials++
						} else {
							activeTrials++
							if ts, err := time.Parse(time.RFC3339, u.CreatedAt); err == nil && now.Sub(ts) <= 24*time.Hour {
								dailyActiveTrials++
							}
						}
					}
				}
				if u.ReferralCount > 0 {
					topReferrers = append(topReferrers, topReferrerSummary{
						ID:              u.ID,
						Name:            u.Name,
						Email:           u.Email,
						DiscordUsername: u.DiscordUsername,
						ReferralCode:    u.ReferralCode,
						ReferralCount:   u.ReferralCount,
						BonusDays:       u.ReferralCount * rewardDays,
					})
				}
			}
			for _, a := range db.Accounts {
				accNameByID[a.ID] = a.Username
				stats["totalAccounts"]++
			}
			for _, c := range db.Campaigns {
				stats["totalCampaigns"]++
				stats["totalMessagesSent"] += c.SentCount
				if c.Status == "running" {
					stats["activeCampaigns"]++
				}
				campaigns = append(campaigns, adminCampaignSummary{
					ID:              c.ID,
					Name:            c.Name,
					UserID:          c.UserID,
					UserEmail:       emailByID[c.UserID],
					AccountUsername: accNameByID[c.AccountID],
					Status:          c.Status,
					SentCount:       c.SentCount,
					FailedCount:     c.FailedCount,
					LastError:       c.LastError,
				})
			}
			for _, t := range db.Tickets {
				if t.Status == "open" || t.Status == "replied" {
					stats["openTickets"]++
				}
			}
			limit := len(db.Logs)
			if limit > 40 {
				limit = 40
			}
			if limit > 0 {
				recentLogs = append(recentLogs, db.Logs[:limit]...)
			}
		})
		if users == nil {
			users = []PublicUser{}
		}
		if campaigns == nil {
			campaigns = []adminCampaignSummary{}
		}
		if recentLogs == nil {
			recentLogs = []ActivityLog{}
		}
		sort.Slice(topReferrers, func(i, j int) bool {
			if topReferrers[i].ReferralCount != topReferrers[j].ReferralCount {
				return topReferrers[i].ReferralCount > topReferrers[j].ReferralCount
			}
			return topReferrers[i].BonusDays > topReferrers[j].BonusDays
		})
		if len(topReferrers) > 10 {
			topReferrers = topReferrers[:10]
		}
		if topReferrers == nil {
			topReferrers = []topReferrerSummary{}
		}
		totalTrials := activeTrials + expiredTrials
		denom := totalTrials + paidUsers
		convRate := 0.0
		if denom > 0 {
			convRate = float64(int(float64(paidUsers)*1000.0/float64(denom)+0.5)) / 10.0
		}
		funnel["dailyActiveTrials"] = dailyActiveTrials
		funnel["activeTrials"] = activeTrials
		funnel["expiredTrials"] = expiredTrials
		funnel["totalTrials"] = totalTrials
		funnel["paidUsers"] = paidUsers
		funnel["conversionRate"] = convRate

		writeJSON(w, http.StatusOK, map[string]any{
			"users":        users,
			"adminIp":      ClientIP(r),
			"stats":        stats,
			"funnel":       funnel,
			"topReferrers": topReferrers,
			"campaigns":    campaigns,
			"recentLogs":   recentLogs,
		})

	case http.MethodPost:
		var body struct {
			Email        string `json:"email"`
			Name         string `json:"name"`
			BoundIP      string `json:"boundIp"`
			Plan         string `json:"plan"`
			DurationDays int    `json:"durationDays"`
			DailyLimit   int    `json:"dailyLimit"`
		}
		if err := json.NewDecoder(io.LimitReader(r.Body, 1<<16)).Decode(&body); err != nil {
			writeError(w, http.StatusBadRequest, "Invalid request body")
			return
		}
		email := strings.ToLower(strings.TrimSpace(body.Email))
		if !emailRegex.MatchString(email) {
			writeError(w, http.StatusBadRequest, "Please enter a valid email address.")
			return
		}
		if strings.EqualFold(email, AdminEmail) {
			writeError(w, http.StatusBadRequest, "Cannot invite the admin email.")
			return
		}

		rawPass, err := GenerateRandomPassword(14)
		if err != nil {
			writeError(w, http.StatusInternalServerError, "Failed to generate password.")
			return
		}
		hash, err := HashPassword(rawPass)
		if err != nil {
			writeError(w, http.StatusInternalServerError, "Failed to hash password.")
			return
		}

		name := strings.TrimSpace(body.Name)
		if name == "" {
			local := strings.Split(email, "@")[0]
			local = strings.NewReplacer(".", " ", "_", " ", "-", " ").Replace(local)
			name = strings.Title(local) //nolint:staticcheck
		}
		plan := strings.TrimSpace(body.Plan)
		if plan == "" {
			plan = "INVITED"
		}

		var exists bool
		var created User
		_ = s.store.Update(func(db *Database) {
			for _, u := range db.Users {
				if u.Email == email {
					exists = true
					return
				}
			}
			expiresAt := ""
			if body.DurationDays > 0 {
				expiresAt = time.Now().UTC().Add(time.Duration(body.DurationDays) * 24 * time.Hour).Format(time.RFC3339)
			}
			dailyLimit := body.DailyLimit
			if dailyLimit < 0 {
				dailyLimit = 0
			}
			created = User{
				ID:           NewID(),
				Email:        email,
				Name:         name,
				Avatar:       fmt.Sprintf("https://api.dicebear.com/9.x/initials/svg?seed=%s&backgroundColor=4f46e5", url.QueryEscape(name)),
				PasswordHash: hash,
				Role:         "user",
				BoundIP:      strings.TrimSpace(body.BoundIP),
				Revoked:      false,
				ExpiresAt:    expiresAt,
				DailyLimit:   dailyLimit,
				InvitedBy:    admin.Email,
				Provider:     "invite",
				Plan:         plan,
				Language:     "en",
				CreatedAt:    time.Now().UTC().Format(time.RFC3339),
			}
			db.Users = append(db.Users, created)
		})
		if exists {
			writeError(w, http.StatusConflict, "This email is already invited.")
			return
		}

		writeJSON(w, http.StatusCreated, map[string]any{
			"user":              created.Public(),
			"generatedPassword": rawPass,
		})

	default:
		writeError(w, http.StatusMethodNotAllowed, "Method not allowed")
	}
}

func (s *Server) handleAdminUserByID(w http.ResponseWriter, r *http.Request, _ *User) {
	id := strings.TrimPrefix(r.URL.Path, "/api/admin/users/")
	switch r.Method {
	case http.MethodPatch:
		var body struct {
			Action       string  `json:"action"` // reset_password | toggle_revoke | set_ip | set_duration | set_daily_limit | set_plan
			BoundIP      *string `json:"boundIp"`
			DurationDays int     `json:"durationDays"`
			DailyLimit   int     `json:"dailyLimit"`
			Plan         string  `json:"plan"`
		}
		if err := json.NewDecoder(io.LimitReader(r.Body, 1<<16)).Decode(&body); err != nil {
			writeError(w, http.StatusBadRequest, "Invalid request")
			return
		}

		var newPassword string
		var updated *User
		var errMsg string

		_ = s.store.Update(func(db *Database) {
			for i := range db.Users {
				if db.Users[i].ID != id {
					continue
				}
				if strings.EqualFold(db.Users[i].Email, AdminEmail) && body.Action == "toggle_revoke" {
					errMsg = "Cannot revoke the primary admin account."
					return
				}
				switch body.Action {
				case "reset_password":
					pw, err := GenerateRandomPassword(14)
					if err != nil {
						errMsg = "Failed to generate password."
						return
					}
					hash, err := HashPassword(pw)
					if err != nil {
						errMsg = "Failed to hash password."
						return
					}
					db.Users[i].PasswordHash = hash
					newPassword = pw
				case "toggle_revoke":
					db.Users[i].Revoked = !db.Users[i].Revoked
				case "set_ip":
					if body.BoundIP != nil {
						db.Users[i].BoundIP = strings.TrimSpace(*body.BoundIP)
					}
				case "set_duration":
					if body.DurationDays <= 0 {
						db.Users[i].ExpiresAt = ""
					} else {
						db.Users[i].ExpiresAt = time.Now().UTC().Add(time.Duration(body.DurationDays) * 24 * time.Hour).Format(time.RFC3339)
					}
					db.Users[i].Revoked = false
				case "set_daily_limit":
					if body.DailyLimit <= 0 {
						db.Users[i].DailyLimit = 0
					} else {
						db.Users[i].DailyLimit = body.DailyLimit
					}
				case "set_plan":
					p := strings.ToUpper(strings.TrimSpace(body.Plan))
					if p != "PREMIUM" {
						p = "INVITED"
					}
					db.Users[i].Plan = p
				default:
					errMsg = "Unknown action."
					return
				}
				uCopy := db.Users[i]
				updated = &uCopy
				return
			}
		})

		if errMsg != "" {
			writeError(w, http.StatusBadRequest, errMsg)
			return
		}
		if updated == nil {
			writeError(w, http.StatusNotFound, "User not found.")
			return
		}
		resp := map[string]any{"user": updated.Public()}
		if newPassword != "" {
			resp["generatedPassword"] = newPassword
		}
		writeJSON(w, http.StatusOK, resp)

	case http.MethodDelete:
		var errMsg string
		_ = s.store.Update(func(db *Database) {
			var kept []User
			for _, u := range db.Users {
				if u.ID == id {
					if strings.EqualFold(u.Email, AdminEmail) {
						errMsg = "Cannot delete the primary admin account."
						kept = append(kept, u)
						continue
					}
					continue
				}
				kept = append(kept, u)
			}
			db.Users = kept
		})
		if errMsg != "" {
			writeError(w, http.StatusBadRequest, errMsg)
			return
		}
		writeJSON(w, http.StatusOK, map[string]bool{"ok": true})

	default:
		writeError(w, http.StatusMethodNotAllowed, "Method not allowed")
	}
}

func (s *Server) handleAccounts(w http.ResponseWriter, r *http.Request, user *User) {
	switch r.Method {
	case http.MethodGet:
		var list []PublicDiscordAccount
		s.store.Read(func(db Database) {
			for _, a := range db.Accounts {
				if a.UserID == user.ID {
					list = append(list, a.Public())
				}
			}
		})
		if list == nil {
			list = []PublicDiscordAccount{}
		}
		writeJSON(w, http.StatusOK, map[string]any{"accounts": list})

	case http.MethodPost:
		var body struct {
			Token string `json:"token"`
		}
		if err := json.NewDecoder(io.LimitReader(r.Body, 1<<16)).Decode(&body); err != nil {
			writeError(w, http.StatusBadRequest, "Invalid body")
			return
		}
		isAdminPre := user.Role == "admin" || strings.EqualFold(user.Email, AdminEmail)
		if !isAdminPre {
			maxAccounts := 2
			if isPremiumUser(*user) {
				maxAccounts = 10
			} else if strings.EqualFold(user.Plan, "TRIAL") || strings.EqualFold(user.Plan, "FREE") {
				maxAccounts = 1
			}
			userAccCount := 0
			s.store.Read(func(db Database) {
				for i := range db.Accounts {
					if db.Accounts[i].UserID == user.ID {
						userAccCount++
					}
				}
			})
			if userAccCount >= maxAccounts {
				if isPremiumUser(*user) {
					writeError(w, http.StatusForbidden, "Premium plan includes up to 10 Discord accounts.")
				} else if strings.EqualFold(user.Plan, "TRIAL") || strings.EqualFold(user.Plan, "FREE") {
					writeError(w, http.StatusForbidden, "7-day Free Trial includes 1 Discord account. Buy a subscription in our Discord server for up to 10 accounts.")
				} else {
					writeError(w, http.StatusForbidden, "Standard plan includes up to 2 Discord accounts. Upgrade to Premium ($4.99 / 2w) for up to 10 accounts.")
				}
				return
			}
		}
		ver := s.engine.VerifyToken(r.Context(), body.Token)
		if !ver.Valid {
			writeError(w, http.StatusBadRequest, ver.Error)
			return
		}
		encToken, err := s.crypto.Encrypt(ver.Token)
		if err != nil {
			writeError(w, http.StatusInternalServerError, "Encryption error")
			return
		}

		var saved DiscordAccount
		var limitErr string
		_ = s.store.Update(func(db *Database) {
			userAccCount := 0
			for i := range db.Accounts {
				if db.Accounts[i].UserID == user.ID {
					userAccCount++
					if db.Accounts[i].DiscordID == ver.DiscordID {
						db.Accounts[i].EncryptedToken = encToken
						db.Accounts[i].TokenPreview = MaskToken(ver.Token)
						db.Accounts[i].Username = ver.Username
						db.Accounts[i].GlobalName = ver.GlobalName
						db.Accounts[i].AvatarURL = ver.AvatarURL
						db.Accounts[i].Status = "active"
						saved = db.Accounts[i]
						return
					}
				}
			}
			isAdmin := user.Role == "admin" || strings.EqualFold(user.Email, AdminEmail)
			if !isAdmin {
				maxAccounts := 2
				if isPremiumUser(*user) {
					maxAccounts = 10
				} else if strings.EqualFold(user.Plan, "TRIAL") || strings.EqualFold(user.Plan, "FREE") {
					maxAccounts = 1
				}
				if userAccCount >= maxAccounts {
					if isPremiumUser(*user) {
						limitErr = "Premium plan includes up to 10 Discord accounts."
					} else if strings.EqualFold(user.Plan, "TRIAL") || strings.EqualFold(user.Plan, "FREE") {
						limitErr = "7-day Free Trial includes 1 Discord account. Buy a subscription in our Discord server for up to 10 accounts."
					} else {
						limitErr = "Standard plan includes up to 2 Discord accounts. Upgrade to Premium ($4.99 / 2w) for up to 10 accounts."
					}
					return
				}
			}
			saved = DiscordAccount{
				ID:             NewID(),
				UserID:         user.ID,
				DiscordID:      ver.DiscordID,
				Username:       ver.Username,
				GlobalName:     ver.GlobalName,
				AvatarURL:      ver.AvatarURL,
				EncryptedToken: encToken,
				TokenPreview:   MaskToken(ver.Token),
				Status:         "active",
				AddedAt:        time.Now().UTC().Format(time.RFC3339),
			}
			db.Accounts = append(db.Accounts, saved)
		})
		if limitErr != "" {
			writeError(w, http.StatusForbidden, limitErr)
			return
		}
		writeJSON(w, http.StatusCreated, map[string]any{"account": saved.Public()})

	default:
		writeError(w, http.StatusMethodNotAllowed, "Method not allowed")
	}
}

func (s *Server) handleAccountByID(w http.ResponseWriter, r *http.Request, user *User) {
	path := strings.TrimPrefix(r.URL.Path, "/api/accounts/")
	if strings.HasSuffix(path, "/auto-reply") && r.Method == http.MethodPut {
		id := strings.TrimSuffix(path, "/auto-reply")
		var body struct {
			Enabled     bool   `json:"enabled"`
			Mode        string `json:"mode"`
			Message     string `json:"message"`
			AIPrompt    string `json:"aiPrompt"`
			CooldownMin int    `json:"cooldownMin"`
			MaxTurns    int    `json:"maxTurns"`
			StopOnOwner *bool  `json:"stopOnOwner"`
		}
		if err := json.NewDecoder(io.LimitReader(r.Body, 1<<16)).Decode(&body); err != nil {
			writeError(w, http.StatusBadRequest, "Invalid request body")
			return
		}
		mode := strings.ToLower(strings.TrimSpace(body.Mode))
		if mode != "ai" {
			mode = "static"
		}
		if body.Enabled {
			if !isPremiumUser(*user) {
				writeError(w, http.StatusForbidden, "DM Auto-Responder is a Premium feature ($4.99 / 2 weeks). Open a ticket to upgrade.")
				return
			}
			if mode == "static" && strings.TrimSpace(body.Message) == "" {
				writeError(w, http.StatusBadRequest, "Auto-reply message cannot be empty.")
				return
			}
			if mode == "ai" && strings.TrimSpace(body.AIPrompt) == "" && strings.TrimSpace(body.Message) == "" {
				writeError(w, http.StatusBadRequest, "Please enter AI instructions or a fallback message.")
				return
			}
		}
		cd := body.CooldownMin
		if cd < 5 {
			cd = 60
		}
		maxTurns := body.MaxTurns
		if maxTurns <= 0 {
			maxTurns = 8
		} else if maxTurns > 30 {
			maxTurns = 30
		}
		stopOnOwner := true
		if body.StopOnOwner != nil {
			stopOnOwner = *body.StopOnOwner
		}
		var updated *PublicDiscordAccount
		_ = s.store.Update(func(db *Database) {
			for i := range db.Accounts {
				if db.Accounts[i].ID == id && db.Accounts[i].UserID == user.ID {
					db.Accounts[i].AutoReplyEnabled = body.Enabled
					db.Accounts[i].AutoReplyMode = mode
					db.Accounts[i].AutoReplyMessage = strings.TrimSpace(body.Message)
					db.Accounts[i].AutoReplyAIPrompt = strings.TrimSpace(body.AIPrompt)
					db.Accounts[i].AutoReplyCooldownMin = cd
					db.Accounts[i].AutoReplyMaxTurns = maxTurns
					db.Accounts[i].AutoReplyStopOnOwner = stopOnOwner
					pub := db.Accounts[i].Public()
					updated = &pub
					break
				}
			}
		})
		if updated == nil {
			writeError(w, http.StatusNotFound, "Account not found.")
			return
		}
		s.engine.autoReplyMu.Lock()
		prefix := id + ":"
		for k := range s.engine.aiOwnerSteppedIn {
			if strings.HasPrefix(k, prefix) {
				delete(s.engine.aiOwnerSteppedIn, k)
			}
		}
		for k := range s.engine.aiTurns {
			if strings.HasPrefix(k, prefix) {
				delete(s.engine.aiTurns, k)
			}
		}
		s.engine.autoReplyMu.Unlock()
		s.store.Flush()
		s.engine.syncDMListeners(s.engine.Context())
		writeJSON(w, http.StatusOK, map[string]any{"account": updated})
		return
	}

	if strings.HasSuffix(path, "/verify") && r.Method == http.MethodPost {
		id := strings.TrimSuffix(path, "/verify")
		var target *DiscordAccount
		s.store.Read(func(db Database) {
			for i := range db.Accounts {
				if db.Accounts[i].ID == id && db.Accounts[i].UserID == user.ID {
					a := db.Accounts[i]
					target = &a
					break
				}
			}
		})
		if target == nil {
			writeError(w, http.StatusNotFound, "Account not found.")
			return
		}
		tok, err := s.crypto.Decrypt(target.EncryptedToken)
		if err != nil {
			writeError(w, http.StatusInternalServerError, "Failed to decrypt token.")
			return
		}
		ver := s.engine.VerifyToken(r.Context(), tok)
		var updated PublicDiscordAccount
		_ = s.store.Update(func(db *Database) {
			for i := range db.Accounts {
				if db.Accounts[i].ID == id && db.Accounts[i].UserID == user.ID {
					if ver.Valid {
						db.Accounts[i].Username = ver.Username
						db.Accounts[i].GlobalName = ver.GlobalName
						db.Accounts[i].AvatarURL = ver.AvatarURL
						db.Accounts[i].Status = "active"
					} else {
						db.Accounts[i].Status = "invalid"
					}
					updated = db.Accounts[i].Public()
					break
				}
			}
		})
		if !ver.Valid {
			writeJSON(w, http.StatusOK, map[string]any{"account": updated, "error": ver.Error})
			return
		}
		writeJSON(w, http.StatusOK, map[string]any{"account": updated})
		return
	}

	if r.Method != http.MethodDelete {
		writeError(w, http.StatusMethodNotAllowed, "Method not allowed")
		return
	}
	id := path
	_ = s.store.Update(func(db *Database) {
		var kept []DiscordAccount
		for _, a := range db.Accounts {
			if !(a.ID == id && a.UserID == user.ID) {
				kept = append(kept, a)
			}
		}
		db.Accounts = kept
		for i := range db.Campaigns {
			if db.Campaigns[i].UserID == user.ID && db.Campaigns[i].AccountID == id && db.Campaigns[i].Status == "running" {
				msg := "Linked Discord account was removed."
				db.Campaigns[i].Status = "paused"
				db.Campaigns[i].LastError = &msg
			}
		}
	})
	writeJSON(w, http.StatusOK, map[string]bool{"ok": true})
}

func dedupeStrings(items []string) []string {
	seen := make(map[string]bool, len(items))
	var out []string
	for _, item := range items {
		t := strings.TrimSpace(item)
		if t != "" && !seen[t] {
			seen[t] = true
			out = append(out, t)
		}
	}
	return out
}

func (s *Server) handleCampaigns(w http.ResponseWriter, r *http.Request, user *User) {
	switch r.Method {
	case http.MethodGet:
		var list []Campaign
		totalSent := 0
		dailySent := 0
		now := time.Now()
		startOfDay := time.Date(now.Year(), now.Month(), now.Day(), 0, 0, 0, 0, now.Location())

		s.store.Read(func(db Database) {
			for _, c := range db.Campaigns {
				if c.UserID == user.ID {
					list = append(list, c)
					totalSent += c.SentCount
				}
			}
			for _, l := range db.Logs {
				if l.UserID == user.ID && l.Status == "sent" {
					if ts, err := time.Parse(time.RFC3339Nano, l.Timestamp); err == nil && !ts.Before(startOfDay) {
						dailySent++
					}
				}
			}
		})
		if list == nil {
			list = []Campaign{}
		}
		writeJSON(w, http.StatusOK, map[string]any{
			"campaigns":  list,
			"totalSent":  totalSent,
			"dailySent":  dailySent,
			"dailyLimit": user.DailyLimit,
		})

	case http.MethodPost:
		var body struct {
			Name               string   `json:"name"`
			AccountID          string   `json:"accountId"`
			DeliveryMode       string   `json:"deliveryMode"`
			ContentMode        string   `json:"contentMode"`
			Messages           []string `json:"messages"`
			DelayValue         int      `json:"delayValue"`
			DelayUnit          string   `json:"delayUnit"`
			JitterPercent      int      `json:"jitterPercent"`
			TypingSimulation   bool     `json:"typingSimulation"`
			AutoPauseOnError   bool     `json:"autoPauseOnError"`
			DailyWindowEnabled bool     `json:"dailyWindowEnabled"`
			WindowStart        string   `json:"windowStart"`
			WindowEnd          string   `json:"windowEnd"`
			TargetChannels       []string `json:"targetChannels"`
			DMWebhookURL         string   `json:"dmWebhookUrl"`
			AutoReplyEnabled     bool     `json:"autoReplyEnabled"`
			AutoReplyMessage     string   `json:"autoReplyMessage"`
			AutoReplyCooldownMin int      `json:"autoReplyCooldownMin"`
			StartImmediately     bool     `json:"startImmediately"`
		}
		if err := json.NewDecoder(io.LimitReader(r.Body, 1<<20)).Decode(&body); err != nil {
			writeError(w, http.StatusBadRequest, "Invalid request body")
			return
		}
		if strings.TrimSpace(body.Name) == "" {
			writeError(w, http.StatusBadRequest, "Campaign name is required.")
			return
		}
		if body.AccountID == "" {
			writeError(w, http.StatusBadRequest, "Please select a Discord account.")
			return
		}
		var cleanMsgs []string
		for _, m := range body.Messages {
			if t := strings.TrimSpace(m); t != "" {
				cleanMsgs = append(cleanMsgs, t)
			}
		}
		if len(cleanMsgs) == 0 {
			writeError(w, http.StatusBadRequest, "At least one message is required.")
			return
		}
		cleanChannels := dedupeStrings(body.TargetChannels)
		if len(cleanChannels) == 0 {
			writeError(w, http.StatusBadRequest, "At least one target channel ID is required.")
			return
		}
		if !isValidDiscordWebhook(body.DMWebhookURL) {
			writeError(w, http.StatusBadRequest, "DM Logging webhook must be a valid Discord webhook URL.")
			return
		}
		if body.AutoReplyEnabled {
			if !isPremiumUser(*user) {
				writeError(w, http.StatusForbidden, "Auto-Responder is a Premium feature ($4.99 / 2 weeks). Open a ticket to upgrade.")
				return
			}
			if strings.TrimSpace(body.AutoReplyMessage) == "" {
				writeError(w, http.StatusBadRequest, "Auto-Responder message is required when enabled.")
				return
			}
		}
		cooldownMin := body.AutoReplyCooldownMin
		if cooldownMin < 5 {
			cooldownMin = 60
		}

		accountExists := false
		userCampCount := 0
		s.store.Read(func(db Database) {
			for _, a := range db.Accounts {
				if a.ID == body.AccountID && a.UserID == user.ID {
					accountExists = true
					break
				}
			}
			for _, c := range db.Campaigns {
				if c.UserID == user.ID {
					userCampCount++
				}
			}
		})
		if !accountExists {
			writeError(w, http.StatusBadRequest, "Selected Discord account not found.")
			return
		}
		isAdmin := strings.EqualFold(user.Email, AdminEmail) || user.Role == "admin"
		if !isAdmin && !isPremiumUser(*user) && (strings.EqualFold(user.Plan, "TRIAL") || strings.EqualFold(user.Plan, "FREE")) && userCampCount >= 5 {
			writeError(w, http.StatusForbidden, "7-day Free Trial includes up to 5 campaigns max. Buy a subscription by creating a ticket in our Discord server.")
			return
		}

		delayVal := body.DelayValue
		if delayVal < 1 {
			delayVal = 1
		}
		status := "idle"
		var nextRun *string
		if body.StartImmediately {
			status = "running"
			nowStr := time.Now().UTC().Format(time.RFC3339Nano)
			nextRun = &nowStr
		}
		if body.DeliveryMode == "" {
			body.DeliveryMode = "message"
		}
		if body.ContentMode == "" {
			body.ContentMode = "rotation"
		}
		if body.DelayUnit == "" {
			body.DelayUnit = "minutes"
		}

		created := Campaign{
			ID:                 NewID(),
			UserID:             user.ID,
			Name:               strings.TrimSpace(body.Name),
			AccountID:          body.AccountID,
			DeliveryMode:       body.DeliveryMode,
			ContentMode:        body.ContentMode,
			Messages:           cleanMsgs,
			DelayValue:         delayVal,
			DelayUnit:          body.DelayUnit,
			JitterPercent:      body.JitterPercent,
			TypingSimulation:   body.TypingSimulation,
			AutoPauseOnError:   body.AutoPauseOnError,
			DailyWindowEnabled: body.DailyWindowEnabled,
			WindowStart:        body.WindowStart,
			WindowEnd:          body.WindowEnd,
			TargetChannels:       cleanChannels,
			DMWebhookURL:         strings.TrimSpace(body.DMWebhookURL),
			AutoReplyEnabled:     body.AutoReplyEnabled,
			AutoReplyMessage:     strings.TrimSpace(body.AutoReplyMessage),
			AutoReplyCooldownMin: cooldownMin,
			Status:               status,
			NextRunAt:          nextRun,
			CreatedAt:          time.Now().UTC().Format(time.RFC3339),
		}
		_ = s.store.Update(func(db *Database) {
			db.Campaigns = append([]Campaign{created}, db.Campaigns...)
		})
		s.store.Flush()
		s.engine.syncDMListeners(s.engine.Context())
		writeJSON(w, http.StatusCreated, map[string]any{"campaign": created})

	default:
		writeError(w, http.StatusMethodNotAllowed, "Method not allowed")
	}
}

func (s *Server) handleCampaignByID(w http.ResponseWriter, r *http.Request, user *User) {
	path := strings.TrimPrefix(r.URL.Path, "/api/campaigns/")
	if strings.HasSuffix(path, "/channels") && r.Method == http.MethodGet {
		id := strings.TrimSuffix(path, "/channels")
		var camp *Campaign
		var acc *DiscordAccount
		s.store.Read(func(db Database) {
			for i := range db.Campaigns {
				if db.Campaigns[i].ID == id && db.Campaigns[i].UserID == user.ID {
					cCopy := db.Campaigns[i]
					camp = &cCopy
					break
				}
			}
			if camp != nil {
				for i := range db.Accounts {
					if db.Accounts[i].ID == camp.AccountID {
						aCopy := db.Accounts[i]
						acc = &aCopy
						break
					}
				}
			}
		})
		if camp == nil {
			writeError(w, http.StatusNotFound, "Campaign not found.")
			return
		}
		if acc == nil {
			writeError(w, http.StatusBadRequest, "Linked Discord account not found.")
			return
		}
		tok, err := s.crypto.Decrypt(acc.EncryptedToken)
		if err != nil {
			writeError(w, http.StatusInternalServerError, "Failed to decrypt account token.")
			return
		}

		type channelDetail struct {
			ID        string `json:"id"`
			Name      string `json:"name"`
			GuildID   string `json:"guildId,omitempty"`
			GuildName string `json:"guildName,omitempty"`
			Slowmode  int    `json:"slowmode"`
			Error     string `json:"error,omitempty"`
		}
		guildNames := make(map[string]string)
		var out []channelDetail
		for _, rawCh := range camp.TargetChannels {
			chID := strings.TrimPrefix(strings.TrimSpace(strings.Split(rawCh, "(")[0]), "*")
			if chID == "" {
				continue
			}
			item := channelDetail{ID: chID}
			req, rErr := http.NewRequestWithContext(r.Context(), http.MethodGet, fmt.Sprintf("%s/channels/%s", discordAPIBase, chID), nil)
			if rErr != nil {
				item.Error = rErr.Error()
				out = append(out, item)
				continue
			}
			applyDiscordHeaders(req, tok)
			resp, dErr := s.engine.doDiscordREST(acc.ID, req)
			if dErr != nil {
				item.Error = "Network error"
				out = append(out, item)
				continue
			}
			bodyBytes, _ := io.ReadAll(io.LimitReader(resp.Body, 1<<16))
			_ = resp.Body.Close()
			if resp.StatusCode < 200 || resp.StatusCode >= 300 {
				item.Error = fmt.Sprintf("HTTP %d", resp.StatusCode)
				out = append(out, item)
				continue
			}
			var chInfo struct {
				Name             string `json:"name"`
				GuildID          string `json:"guild_id"`
				RateLimitPerUser int    `json:"rate_limit_per_user"`
			}
			if json.Unmarshal(bodyBytes, &chInfo) == nil {
				item.Name = chInfo.Name
				item.GuildID = chInfo.GuildID
				item.Slowmode = chInfo.RateLimitPerUser
			}
			if item.GuildID != "" {
				if gn, ok := guildNames[item.GuildID]; ok {
					item.GuildName = gn
				} else {
					gReq, gErr := http.NewRequestWithContext(r.Context(), http.MethodGet, fmt.Sprintf("%s/guilds/%s", discordAPIBase, item.GuildID), nil)
					if gErr == nil {
						applyDiscordHeaders(gReq, tok)
						if gResp, gdErr := s.engine.doDiscordREST(acc.ID, gReq); gdErr == nil {
							gBytes, _ := io.ReadAll(io.LimitReader(gResp.Body, 1<<16))
							_ = gResp.Body.Close()
							var gInfo struct {
								Name string `json:"name"`
							}
							if gResp.StatusCode >= 200 && gResp.StatusCode < 300 && json.Unmarshal(gBytes, &gInfo) == nil && gInfo.Name != "" {
								guildNames[item.GuildID] = gInfo.Name
								item.GuildName = gInfo.Name
							}
						}
					}
				}
			}
			out = append(out, item)
		}
		if out == nil {
			out = []channelDetail{}
		}
		writeJSON(w, http.StatusOK, map[string]any{"channels": out})
		return
	}
	if strings.HasSuffix(path, "/run-now") && r.Method == http.MethodPost {
		id := strings.TrimSuffix(path, "/run-now")
		var found bool
		_ = s.store.Update(func(db *Database) {
			for i := range db.Campaigns {
				if db.Campaigns[i].ID == id && db.Campaigns[i].UserID == user.ID {
					found = true
					db.Campaigns[i].Status = "running"
					db.Campaigns[i].LastError = nil
					db.Campaigns[i].ChannelNextRun = nil
					nowStr := time.Now().UTC().Format(time.RFC3339Nano)
					db.Campaigns[i].NextRunAt = &nowStr
					break
				}
			}
		})
		if !found {
			writeError(w, http.StatusNotFound, "Campaign not found.")
			return
		}
		go s.engine.processCampaign(s.engine.Context(), id)
		writeJSON(w, http.StatusOK, map[string]bool{"ok": true})
		return
	}

	id := path
	switch r.Method {
	case http.MethodPut:
		var body struct {
			Name               string   `json:"name"`
			AccountID          string   `json:"accountId"`
			DeliveryMode       string   `json:"deliveryMode"`
			ContentMode        string   `json:"contentMode"`
			Messages           []string `json:"messages"`
			DelayValue         int      `json:"delayValue"`
			DelayUnit          string   `json:"delayUnit"`
			JitterPercent      int      `json:"jitterPercent"`
			TypingSimulation   bool     `json:"typingSimulation"`
			AutoPauseOnError   bool     `json:"autoPauseOnError"`
			DailyWindowEnabled bool     `json:"dailyWindowEnabled"`
			WindowStart        string   `json:"windowStart"`
			WindowEnd          string   `json:"windowEnd"`
			TargetChannels       []string `json:"targetChannels"`
			DMWebhookURL         string   `json:"dmWebhookUrl"`
			AutoReplyEnabled     bool     `json:"autoReplyEnabled"`
			AutoReplyMessage     string   `json:"autoReplyMessage"`
			AutoReplyCooldownMin int      `json:"autoReplyCooldownMin"`
		}
		if err := json.NewDecoder(io.LimitReader(r.Body, 1<<20)).Decode(&body); err != nil {
			writeError(w, http.StatusBadRequest, "Invalid request body")
			return
		}
		var cleanMsgs []string
		for _, m := range body.Messages {
			if t := strings.TrimSpace(m); t != "" {
				cleanMsgs = append(cleanMsgs, t)
			}
		}
		cleanChannels := dedupeStrings(body.TargetChannels)
		if strings.TrimSpace(body.Name) == "" || len(cleanMsgs) == 0 || len(cleanChannels) == 0 {
			writeError(w, http.StatusBadRequest, "Name, messages, and target channels are required.")
			return
		}
		if !isValidDiscordWebhook(body.DMWebhookURL) {
			writeError(w, http.StatusBadRequest, "DM Logging webhook must be a valid Discord webhook URL.")
			return
		}
		if body.AutoReplyEnabled {
			if !isPremiumUser(*user) {
				writeError(w, http.StatusForbidden, "Auto-Responder is a Premium feature ($4.99 / 2 weeks). Open a ticket to upgrade.")
				return
			}
			if strings.TrimSpace(body.AutoReplyMessage) == "" {
				writeError(w, http.StatusBadRequest, "Auto-Responder message is required when enabled.")
				return
			}
		}
		cooldownMin := body.AutoReplyCooldownMin
		if cooldownMin < 5 {
			cooldownMin = 60
		}
		delayVal := body.DelayValue
		if delayVal < 1 {
			delayVal = 1
		}
		var updated *Campaign
		if err := s.store.Update(func(db *Database) {
			for i := range db.Campaigns {
				if db.Campaigns[i].ID == id && db.Campaigns[i].UserID == user.ID {
					db.Campaigns[i].Name = strings.TrimSpace(body.Name)
					if body.AccountID != "" {
						db.Campaigns[i].AccountID = body.AccountID
					}
					if body.DeliveryMode != "" {
						db.Campaigns[i].DeliveryMode = body.DeliveryMode
					}
					if body.ContentMode != "" {
						db.Campaigns[i].ContentMode = body.ContentMode
					}
					db.Campaigns[i].Messages = cleanMsgs
					db.Campaigns[i].MessageCursor = 0
					db.Campaigns[i].DelayValue = delayVal
					if body.DelayUnit != "" {
						db.Campaigns[i].DelayUnit = body.DelayUnit
					}
					db.Campaigns[i].JitterPercent = body.JitterPercent
					db.Campaigns[i].TypingSimulation = body.TypingSimulation
					db.Campaigns[i].AutoPauseOnError = body.AutoPauseOnError
					db.Campaigns[i].DailyWindowEnabled = body.DailyWindowEnabled
					db.Campaigns[i].WindowStart = body.WindowStart
					db.Campaigns[i].WindowEnd = body.WindowEnd
					db.Campaigns[i].TargetChannels = cleanChannels
					db.Campaigns[i].DMWebhookURL = strings.TrimSpace(body.DMWebhookURL)
					db.Campaigns[i].AutoReplyEnabled = body.AutoReplyEnabled
					db.Campaigns[i].AutoReplyMessage = strings.TrimSpace(body.AutoReplyMessage)
					db.Campaigns[i].AutoReplyCooldownMin = cooldownMin
					cCopy := db.Campaigns[i]
					updated = &cCopy
					break
				}
			}
		}); err != nil {
			writeError(w, http.StatusInternalServerError, "Failed to save campaign changes.")
			return
		}
		if updated == nil {
			writeError(w, http.StatusNotFound, "Campaign not found.")
			return
		}
		go s.engine.syncDMListeners(s.engine.Context())
		writeJSON(w, http.StatusOK, map[string]any{"campaign": updated})
	case http.MethodPatch:
		var body struct {
			Status string `json:"status"`
		}
		if err := json.NewDecoder(io.LimitReader(r.Body, 1<<16)).Decode(&body); err != nil {
			writeError(w, http.StatusBadRequest, "Invalid request")
			return
		}
		if body.Status != "running" && body.Status != "paused" && body.Status != "idle" {
			writeError(w, http.StatusBadRequest, "Invalid status.")
			return
		}
		var updated *Campaign
		_ = s.store.Update(func(db *Database) {
			for i := range db.Campaigns {
				if db.Campaigns[i].ID == id && db.Campaigns[i].UserID == user.ID {
					db.Campaigns[i].Status = body.Status
					if body.Status == "running" {
						db.Campaigns[i].LastError = nil
						nowStr := time.Now().UTC().Format(time.RFC3339Nano)
						db.Campaigns[i].NextRunAt = &nowStr
					} else {
						db.Campaigns[i].NextRunAt = nil
					}
					cCopy := db.Campaigns[i]
					updated = &cCopy
					break
				}
			}
		})
		if updated == nil {
			writeError(w, http.StatusNotFound, "Campaign not found.")
			return
		}
		if body.Status != "running" {
			s.engine.StopCampaign(id)
		}
		go func() {
			s.store.Flush()
			s.engine.syncDMListeners(s.engine.Context())
		}()
		writeJSON(w, http.StatusOK, map[string]any{"campaign": updated})

	case http.MethodDelete:
		s.engine.StopCampaign(id)
		_ = s.store.Update(func(db *Database) {
			var kept []Campaign
			for _, c := range db.Campaigns {
				if !(c.ID == id && c.UserID == user.ID) {
					kept = append(kept, c)
				}
			}
			db.Campaigns = kept
		})
		s.engine.autoReplyMu.Lock()
		prefix := id + ":"
		for k := range s.engine.aiOwnerSteppedIn {
			if strings.HasPrefix(k, prefix) {
				delete(s.engine.aiOwnerSteppedIn, k)
			}
		}
		for k := range s.engine.aiTurns {
			if strings.HasPrefix(k, prefix) {
				delete(s.engine.aiTurns, k)
			}
		}
		s.engine.autoReplyMu.Unlock()
		s.store.Flush()
		s.engine.syncDMListeners(s.engine.Context())
		writeJSON(w, http.StatusOK, map[string]bool{"ok": true})

	default:
		writeError(w, http.StatusMethodNotAllowed, "Method not allowed")
	}
}

func (s *Server) handleBulkCampaignStatus(w http.ResponseWriter, r *http.Request, user *User) {
	if r.Method != http.MethodPost {
		writeError(w, http.StatusMethodNotAllowed, "Method not allowed")
		return
	}
	var body struct {
		Status string `json:"status"`
	}
	if err := json.NewDecoder(io.LimitReader(r.Body, 1<<16)).Decode(&body); err != nil {
		writeError(w, http.StatusBadRequest, "Invalid request")
		return
	}
	if body.Status != "running" && body.Status != "paused" {
		writeError(w, http.StatusBadRequest, "Status must be running or paused.")
		return
	}
	updatedCount := 0
	nowStr := time.Now().UTC().Format(time.RFC3339Nano)
	var stoppedIDs []string
	_ = s.store.Update(func(db *Database) {
		for i := range db.Campaigns {
			if db.Campaigns[i].UserID != user.ID {
				continue
			}
			db.Campaigns[i].Status = body.Status
			if body.Status == "running" {
				db.Campaigns[i].LastError = nil
				db.Campaigns[i].NextRunAt = &nowStr
			} else {
				db.Campaigns[i].NextRunAt = nil
				stoppedIDs = append(stoppedIDs, db.Campaigns[i].ID)
			}
			updatedCount++
		}
	})
	for _, cid := range stoppedIDs {
		s.engine.StopCampaign(cid)
	}
	go func() {
		s.store.Flush()
		s.engine.syncDMListeners(s.engine.Context())
	}()
	writeJSON(w, http.StatusOK, map[string]any{"updated": updatedCount, "status": body.Status})
}

func (s *Server) handleDashboard(w http.ResponseWriter, _ *http.Request, user *User) {
	var accounts []PublicDiscordAccount
	var campaigns []Campaign
	var logs []ActivityLog
	totalSent := 0
	dailySent := 0
	now := time.Now()
	startOfDay := time.Date(now.Year(), now.Month(), now.Day(), 0, 0, 0, 0, now.Location())

	s.store.Read(func(db Database) {
		for _, a := range db.Accounts {
			if a.UserID == user.ID {
				accounts = append(accounts, a.Public())
			}
		}
		for _, c := range db.Campaigns {
			if c.UserID == user.ID {
				campaigns = append(campaigns, c)
				totalSent += c.SentCount
			}
		}
		for _, l := range db.Logs {
			if l.UserID == user.ID {
				if len(logs) < 60 {
					logs = append(logs, l)
				}
				if l.Status == "sent" {
					if ts, err := time.Parse(time.RFC3339Nano, l.Timestamp); err == nil && !ts.Before(startOfDay) {
						dailySent++
					}
				}
			}
		}
	})
	if accounts == nil {
		accounts = []PublicDiscordAccount{}
	}
	if campaigns == nil {
		campaigns = []Campaign{}
	}
	if logs == nil {
		logs = []ActivityLog{}
	}
	writeJSON(w, http.StatusOK, map[string]any{
		"accounts":   accounts,
		"campaigns":  campaigns,
		"totalSent":  totalSent,
		"dailySent":  dailySent,
		"dailyLimit": user.DailyLimit,
		"logs":       logs,
	})
}

func ticketBelongsToUser(t Ticket, user *User) bool {
	if user == nil {
		return false
	}
	if t.UserID != "" && t.UserID == user.ID {
		return true
	}
	if user.DiscordID != "" && t.DiscordID != "" && t.DiscordID == user.DiscordID {
		return true
	}
	return t.Email != "" && strings.EqualFold(t.Email, user.Email)
}

func redactTicketForClient(t Ticket) Ticket {
	redacted := t
	redacted.GrantedPassword = ""
	if strings.Contains(redacted.AdminReply, "Password:") {
		var cleanLines []string
		for _, line := range strings.Split(redacted.AdminReply, "\n") {
			if strings.HasPrefix(strings.TrimSpace(line), "Password:") {
				cleanLines = append(cleanLines, "Password: [Legacy credential hidden]")
			} else {
				cleanLines = append(cleanLines, line)
			}
		}
		redacted.AdminReply = strings.Join(cleanLines, "\n")
	}
	return redacted
}

func (s *Server) handleCreateTicket(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		writeError(w, http.StatusMethodNotAllowed, "Method not allowed")
		return
	}
	var body struct {
		Email    string `json:"email"`
		Subject  string `json:"subject"`
		Category string `json:"category"`
		Message  string `json:"message"`
	}
	if err := json.NewDecoder(io.LimitReader(r.Body, 1<<16)).Decode(&body); err != nil {
		writeError(w, http.StatusBadRequest, "Invalid request body")
		return
	}

	authUser, isAuthed := s.authenticate(r)
	email := strings.ToLower(strings.TrimSpace(body.Email))
	if isAuthed && authUser != nil {
		email = strings.ToLower(strings.TrimSpace(authUser.Email))
	}
	subject := strings.TrimSpace(body.Subject)
	message := strings.TrimSpace(body.Message)
	category := strings.TrimSpace(body.Category)
	if category != "support" {
		category = "access"
	}
	if !isAuthed && !emailRegex.MatchString(email) {
		writeError(w, http.StatusBadRequest, "Please enter a valid email address.")
		return
	}
	if subject == "" || len(subject) > 160 {
		writeError(w, http.StatusBadRequest, "Subject is required (max 160 characters).")
		return
	}
	if message == "" || len(message) > 2500 {
		writeError(w, http.StatusBadRequest, "Please enter a message (max 2500 characters).")
		return
	}

	now := time.Now().UTC()
	nowStr := now.Format(time.RFC3339)
	ticket := Ticket{
		ID:            "TCK-" + strings.ToUpper(NewID()[:6]),
		Email:         email,
		Subject:       subject,
		Category:      category,
		Message:       message,
		Status:        "open",
		UnreadByAdmin: true,
		CreatedAt:     nowStr,
		UpdatedAt:     nowStr,
	}
	if isAuthed && authUser != nil {
		ticket.UserID = authUser.ID
		ticket.DiscordID = authUser.DiscordID
	}

	var dupErr string
	_ = s.store.Update(func(db *Database) {
		author := email
		avatar := ""
		if isAuthed && authUser != nil {
			if authUser.DiscordUsername != "" {
				author = "@" + authUser.DiscordUsername
			} else if authUser.Name != "" {
				author = authUser.Name
			}
			avatar = authUser.Avatar
		} else {
			for i := range db.Users {
				if strings.EqualFold(db.Users[i].Email, email) {
					ticket.UserID = db.Users[i].ID
					ticket.DiscordID = db.Users[i].DiscordID
					if db.Users[i].DiscordUsername != "" {
						author = "@" + db.Users[i].DiscordUsername
					} else if db.Users[i].Name != "" {
						author = db.Users[i].Name
					}
					avatar = db.Users[i].Avatar
					break
				}
			}
		}

		for _, existing := range db.Tickets {
			sameOwner := (isAuthed && authUser != nil && ticketBelongsToUser(existing, authUser)) ||
				(email != "" && strings.EqualFold(existing.Email, email))
			if !sameOwner {
				continue
			}
			if category == "access" && existing.Category == "access" && existing.Status == "open" {
				dupErr = "You already have an open Access Request ticket (" + existing.ID + "). Open it in My Tickets to add details."
				return
			}
			if strings.EqualFold(existing.Subject, subject) && strings.EqualFold(existing.Message, message) {
				if ts, err := time.Parse(time.RFC3339, existing.CreatedAt); err == nil && now.Sub(ts) < 60*time.Second {
					dupErr = "Duplicate ticket submission detected. Please check My Tickets."
					return
				}
			}
		}

		ticket.Messages = []TicketMessage{
			{
				ID:        NewID(),
				Author:    author,
				Avatar:    avatar,
				Role:      "user",
				Content:   message,
				Timestamp: nowStr,
			},
		}
		db.Tickets = append([]Ticket{ticket}, db.Tickets...)
	})
	if dupErr != "" {
		writeError(w, http.StatusConflict, dupErr)
		return
	}
	writeJSON(w, http.StatusCreated, map[string]any{"ticket": redactTicketForClient(ticket)})
}

func (s *Server) handleMyTickets(w http.ResponseWriter, r *http.Request, user *User) {
	if r.Method != http.MethodGet {
		writeError(w, http.StatusMethodNotAllowed, "Method not allowed")
		return
	}
	var list []Ticket
	s.store.Read(func(db Database) {
		for _, t := range db.Tickets {
			if ticketBelongsToUser(t, user) {
				list = append(list, redactTicketForClient(t))
			}
		}
	})
	if list == nil {
		list = []Ticket{}
	}
	writeJSON(w, http.StatusOK, map[string]any{"tickets": list})
}

func (s *Server) handleMyTicketByID(w http.ResponseWriter, r *http.Request, user *User) {
	rest := strings.TrimPrefix(r.URL.Path, "/api/my/tickets/")
	if !strings.HasSuffix(rest, "/reply") || r.Method != http.MethodPost {
		writeError(w, http.StatusNotFound, "Not found")
		return
	}
	id := strings.TrimSuffix(rest, "/reply")
	var body struct {
		Message string `json:"message"`
	}
	if err := json.NewDecoder(io.LimitReader(r.Body, 1<<16)).Decode(&body); err != nil {
		writeError(w, http.StatusBadRequest, "Invalid request body")
		return
	}
	msg := strings.TrimSpace(body.Message)
	if msg == "" || len(msg) > 2500 {
		writeError(w, http.StatusBadRequest, "Reply message is required (max 2500 characters).")
		return
	}

	var updated *Ticket
	var statusCode int
	var errMsg string

	_ = s.store.Update(func(db *Database) {
		tIdx := -1
		for i := range db.Tickets {
			if db.Tickets[i].ID == id {
				tIdx = i
				break
			}
		}
		if tIdx == -1 {
			statusCode = http.StatusNotFound
			errMsg = "Ticket not found."
			return
		}
		t := &db.Tickets[tIdx]
		if !ticketBelongsToUser(*t, user) {
			statusCode = http.StatusForbidden
			errMsg = "You do not have permission to access this ticket."
			return
		}
		if t.Status == "closed" {
			statusCode = http.StatusBadRequest
			errMsg = "This ticket is closed and cannot receive new replies."
			return
		}

		nowStr := time.Now().UTC().Format(time.RFC3339)
		author := user.Email
		if user.DiscordUsername != "" {
			author = "@" + user.DiscordUsername
		} else if user.Name != "" {
			author = user.Name
		}
		if len(t.Messages) == 0 && t.Message != "" {
			t.Messages = append(t.Messages, TicketMessage{
				ID:        NewID(),
				Author:    author,
				Avatar:    user.Avatar,
				Role:      "user",
				Content:   t.Message,
				Timestamp: t.CreatedAt,
			})
			if t.AdminReply != "" {
				t.Messages = append(t.Messages, TicketMessage{
					ID:        NewID(),
					Author:    "Owlcast Admin",
					Role:      "admin",
					Content:   t.AdminReply,
					Timestamp: t.UpdatedAt,
				})
			}
		}
		t.Messages = append(t.Messages, TicketMessage{
			ID:        NewID(),
			Author:    author,
			Avatar:    user.Avatar,
			Role:      "user",
			Content:   msg,
			Timestamp: nowStr,
		})
		if t.UserID == "" {
			t.UserID = user.ID
		}
		if t.DiscordID == "" && user.DiscordID != "" {
			t.DiscordID = user.DiscordID
		}
		if t.Status == "replied" {
			t.Status = "open"
		}
		t.UnreadByAdmin = true
		t.UnreadByUser = false
		t.UpdatedAt = nowStr

		tCopy := redactTicketForClient(*t)
		updated = &tCopy
	})

	if errMsg != "" {
		if statusCode == 0 {
			statusCode = http.StatusBadRequest
		}
		writeError(w, statusCode, errMsg)
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"ticket": updated})
}

func (s *Server) handleLookupTicket(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodGet {
		writeError(w, http.StatusMethodNotAllowed, "Method not allowed")
		return
	}
	id := strings.ToUpper(strings.TrimSpace(r.URL.Query().Get("id")))
	email := strings.ToLower(strings.TrimSpace(r.URL.Query().Get("email")))
	if id == "" || email == "" {
		writeError(w, http.StatusBadRequest, "Ticket ID and email are required.")
		return
	}
	var found *Ticket
	s.store.Read(func(db Database) {
		for i := range db.Tickets {
			if db.Tickets[i].ID == id && strings.EqualFold(db.Tickets[i].Email, email) {
				tCopy := redactTicketForClient(db.Tickets[i])
				found = &tCopy
				break
			}
		}
	})
	if found == nil {
		writeError(w, http.StatusNotFound, "Ticket not found for that ID and email.")
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"ticket": found})
}

func (s *Server) handleListTicketsByEmail(w http.ResponseWriter, r *http.Request, user *User) {
	if r.Method != http.MethodGet {
		writeError(w, http.StatusMethodNotAllowed, "Method not allowed")
		return
	}
	email := strings.ToLower(strings.TrimSpace(r.URL.Query().Get("email")))
	if email == "" {
		email = strings.ToLower(strings.TrimSpace(user.Email))
	}
	if user.Role != "admin" && !strings.EqualFold(email, user.Email) {
		writeError(w, http.StatusForbidden, "You can only view your own tickets.")
		return
	}
	var list []Ticket
	s.store.Read(func(db Database) {
		for _, t := range db.Tickets {
			if ticketBelongsToUser(t, user) || (user.Role == "admin" && strings.EqualFold(t.Email, email)) {
				list = append(list, redactTicketForClient(t))
			}
		}
	})
	if list == nil {
		list = []Ticket{}
	}
	writeJSON(w, http.StatusOK, map[string]any{"tickets": list})
}

func (s *Server) handleAdminTickets(w http.ResponseWriter, r *http.Request, _ *User) {
	if r.Method != http.MethodGet {
		writeError(w, http.StatusMethodNotAllowed, "Method not allowed")
		return
	}
	var list []Ticket
	stats := map[string]int{
		"total":    0,
		"open":     0,
		"replied":  0,
		"approved": 0,
		"closed":   0,
		"unread":   0,
	}
	s.store.Read(func(db Database) {
		list = append(list, db.Tickets...)
		for _, t := range db.Tickets {
			stats["total"]++
			switch t.Status {
			case "open":
				stats["open"]++
			case "replied":
				stats["replied"]++
			case "approved":
				stats["approved"]++
			case "closed":
				stats["closed"]++
			}
			if t.UnreadByAdmin {
				stats["unread"]++
			}
		}
	})
	if list == nil {
		list = []Ticket{}
	}
	writeJSON(w, http.StatusOK, map[string]any{"tickets": list, "stats": stats})
}

func (s *Server) handleAdminTicketByID(w http.ResponseWriter, r *http.Request, admin *User) {
	id := strings.TrimPrefix(r.URL.Path, "/api/admin/tickets/")
	switch r.Method {
	case http.MethodPatch:
		var body struct {
			Action       string `json:"action"` // reply | grant_access | close
			Reply        string `json:"reply"`
			DurationDays int    `json:"durationDays"`
			DailyLimit   int    `json:"dailyLimit"`
			Plan         string `json:"plan"`
		}
		if err := json.NewDecoder(io.LimitReader(r.Body, 1<<16)).Decode(&body); err != nil {
			writeError(w, http.StatusBadRequest, "Invalid request")
			return
		}

		var updatedTicket *Ticket
		var invitedUser *PublicUser
		var generatedPassword string
		var errMsg string

		_ = s.store.Update(func(db *Database) {
			var tIdx = -1
			for i := range db.Tickets {
				if db.Tickets[i].ID == id {
					tIdx = i
					break
				}
			}
			if tIdx == -1 {
				return
			}

			nowStr := time.Now().UTC().Format(time.RFC3339)
			t := &db.Tickets[tIdx]
			adminName := strings.TrimSpace(admin.Name)
			if adminName == "" {
				adminName = "Owlcast Admin"
			}

			switch body.Action {
			case "mark_read":
				t.UnreadByAdmin = false

			case "reply":
				replyMsg := strings.TrimSpace(body.Reply)
				if replyMsg == "" || len(replyMsg) > 2500 {
					errMsg = "Reply message is required (max 2500 characters)."
					return
				}
				t.AdminReply = replyMsg
				t.Messages = append(t.Messages, TicketMessage{
					ID:        NewID(),
					Author:    adminName,
					Avatar:    admin.Avatar,
					Role:      "admin",
					Content:   replyMsg,
					Timestamp: nowStr,
				})
				if t.Status != "approved" {
					t.Status = "replied"
				}
				t.UnreadByUser = true
				t.UnreadByAdmin = false
				t.UpdatedAt = nowStr

			case "close":
				replyMsg := strings.TrimSpace(body.Reply)
				if replyMsg != "" {
					t.AdminReply = replyMsg
					t.Messages = append(t.Messages, TicketMessage{
						ID:        NewID(),
						Author:    adminName,
						Avatar:    admin.Avatar,
						Role:      "admin",
						Content:   replyMsg,
						Timestamp: nowStr,
					})
				}
				t.Status = "closed"
				t.UnreadByAdmin = false
				t.UpdatedAt = nowStr

			case "reopen":
				replyMsg := strings.TrimSpace(body.Reply)
				if replyMsg != "" {
					t.AdminReply = replyMsg
					t.Messages = append(t.Messages, TicketMessage{
						ID:        NewID(),
						Author:    adminName,
						Avatar:    admin.Avatar,
						Role:      "admin",
						Content:   replyMsg,
						Timestamp: nowStr,
					})
					t.UnreadByUser = true
				}
				t.Status = "open"
				t.UpdatedAt = nowStr

			case "grant_access":
				if t.Status == "approved" {
					errMsg = "This ticket has already been approved. Manage user plan changes in Users & Invites."
					return
				}
				if body.DurationDays < 0 || body.DurationDays > 3650 {
					errMsg = "Duration must be between 0 (Lifetime) and 3650 days."
					return
				}
				if body.DailyLimit < 0 || body.DailyLimit > 1000000 {
					errMsg = "Daily limit must be between 0 (Unlimited) and 1,000,000."
					return
				}
				email := strings.ToLower(strings.TrimSpace(t.Email))
				expiresAt := ""
				if body.DurationDays > 0 {
					expiresAt = time.Now().UTC().Add(time.Duration(body.DurationDays) * 24 * time.Hour).Format(time.RFC3339)
				}
				dailyLimit := body.DailyLimit

				plan := strings.ToUpper(strings.TrimSpace(body.Plan))
				if plan != "PREMIUM" {
					plan = "INVITED"
				}
				existingIdx := -1
				for i := range db.Users {
					if (t.UserID != "" && db.Users[i].ID == t.UserID) ||
						(t.DiscordID != "" && db.Users[i].DiscordID == t.DiscordID) ||
						(email != "" && strings.EqualFold(db.Users[i].Email, email)) {
						existingIdx = i
						break
					}
				}
				if existingIdx >= 0 {
					db.Users[existingIdx].Revoked = false
					db.Users[existingIdx].ExpiresAt = expiresAt
					db.Users[existingIdx].DailyLimit = dailyLimit
					db.Users[existingIdx].Plan = plan
					if t.UserID == "" {
						t.UserID = db.Users[existingIdx].ID
					}
					if t.DiscordID == "" && db.Users[existingIdx].DiscordID != "" {
						t.DiscordID = db.Users[existingIdx].DiscordID
					}
					pub := db.Users[existingIdx].Public()
					invitedUser = &pub
				} else {
					if !emailRegex.MatchString(email) {
						errMsg = "Ticket does not have a valid user email or Discord account."
						return
					}
					local := strings.Split(email, "@")[0]
					local = strings.NewReplacer(".", " ", "_", " ", "-", " ").Replace(local)
					name := strings.Title(local) //nolint:staticcheck
					created := User{
						ID:         NewID(),
						Email:      email,
						Name:       name,
						Avatar:     fmt.Sprintf("https://api.dicebear.com/9.x/initials/svg?seed=%s&backgroundColor=5865F2", url.QueryEscape(name)),
						Role:       "user",
						Revoked:    false,
						ExpiresAt:  expiresAt,
						DailyLimit: dailyLimit,
						InvitedBy:  admin.Email,
						Provider:   "discord",
						Plan:       plan,
						Language:   "en",
						CreatedAt:  nowStr,
					}
					db.Users = append(db.Users, created)
					t.UserID = created.ID
					pub := created.Public()
					invitedUser = &pub
				}

				t.GrantedPassword = ""
				t.ApprovedPlan = plan
				t.ApprovedDays = body.DurationDays
				t.ApprovedLimit = dailyLimit
				note := strings.TrimSpace(body.Reply)
				if note == "" {
					note = "Access approved! Refresh or open your Dashboard using Login with Discord."
				}
				planLabel := "Standard"
				if plan == "PREMIUM" {
					planLabel = "Premium"
				}
				durLabel := "Lifetime"
				if body.DurationDays > 0 {
					durLabel = fmt.Sprintf("%d days", body.DurationDays)
				}
				approvalMsg := fmt.Sprintf("%s\nPlan: %s (%s)", note, planLabel, durLabel)
				t.AdminReply = approvalMsg
				t.Messages = append(t.Messages, TicketMessage{
					ID:        NewID(),
					Author:    adminName,
					Avatar:    admin.Avatar,
					Role:      "admin",
					Content:   approvalMsg,
					Timestamp: nowStr,
				})
				t.Status = "approved"
				t.UnreadByUser = true
				t.UnreadByAdmin = false
				t.UpdatedAt = nowStr

			default:
				errMsg = "Unknown ticket action."
				return
			}

			tCopy := *t
			updatedTicket = &tCopy
		})

		if errMsg != "" {
			writeError(w, http.StatusBadRequest, errMsg)
			return
		}
		if updatedTicket == nil {
			writeError(w, http.StatusNotFound, "Ticket not found.")
			return
		}
		resp := map[string]any{"ticket": updatedTicket}
		if invitedUser != nil {
			resp["user"] = invitedUser
			resp["generatedPassword"] = generatedPassword
		}
		writeJSON(w, http.StatusOK, resp)

	case http.MethodDelete:
		_ = s.store.Update(func(db *Database) {
			var kept []Ticket
			for _, t := range db.Tickets {
				if t.ID != id {
					kept = append(kept, t)
				}
			}
			db.Tickets = kept
		})
		writeJSON(w, http.StatusOK, map[string]bool{"ok": true})

	default:
		writeError(w, http.StatusMethodNotAllowed, "Method not allowed")
	}
}

func (s *Server) handleLogs(w http.ResponseWriter, r *http.Request, user *User) {
	if r.Method == http.MethodDelete {
		_ = s.store.Update(func(db *Database) {
			var kept []ActivityLog
			for _, l := range db.Logs {
				if l.UserID != user.ID {
					kept = append(kept, l)
				}
			}
			db.Logs = kept
		})
		writeJSON(w, http.StatusOK, map[string]bool{"ok": true})
		return
	}

	var logs []ActivityLog
	s.store.Read(func(db Database) {
		for _, l := range db.Logs {
			if l.UserID == user.ID {
				logs = append(logs, l)
				if len(logs) >= 60 {
					break
				}
			}
		}
	})
	if logs == nil {
		logs = []ActivityLog{}
	}
	writeJSON(w, http.StatusOK, map[string]any{"logs": logs})
}

func (s *Server) handleAdminCampaignByID(w http.ResponseWriter, r *http.Request, _ *User) {
	if r.Method != http.MethodPatch {
		writeError(w, http.StatusMethodNotAllowed, "Method not allowed")
		return
	}
	id := strings.TrimPrefix(r.URL.Path, "/api/admin/campaigns/")
	var body struct {
		Status string `json:"status"`
	}
	if err := json.NewDecoder(io.LimitReader(r.Body, 1<<16)).Decode(&body); err != nil {
		writeError(w, http.StatusBadRequest, "Invalid request")
		return
	}
	if body.Status != "running" && body.Status != "paused" {
		writeError(w, http.StatusBadRequest, "Status must be running or paused.")
		return
	}
	var updated *Campaign
	nowStr := time.Now().UTC().Format(time.RFC3339Nano)
	_ = s.store.Update(func(db *Database) {
		for i := range db.Campaigns {
			if db.Campaigns[i].ID == id {
				db.Campaigns[i].Status = body.Status
				if body.Status == "running" {
					db.Campaigns[i].LastError = nil
					db.Campaigns[i].NextRunAt = &nowStr
				} else {
					db.Campaigns[i].NextRunAt = nil
				}
				cCopy := db.Campaigns[i]
				updated = &cCopy
				break
			}
		}
	})
	if updated == nil {
		writeError(w, http.StatusNotFound, "Campaign not found.")
		return
	}
	s.engine.syncDMListeners(s.engine.Context())
	writeJSON(w, http.StatusOK, map[string]any{"campaign": updated})
}

func (s *Server) Router(serveStatic bool) http.Handler {
	mux := http.NewServeMux()
	mux.HandleFunc("/.well-known/discord", func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "text/plain; charset=utf-8")
		w.WriteHeader(http.StatusOK)
		_, _ = w.Write([]byte("dh=a079ca3472a55a69746acd480076241eb8dbaa8c"))
	})
	mux.HandleFunc("/api/health", s.handleHealth)
	mux.Handle("/api/auth/login", RateLimitMiddleware(s.authLimiter, http.HandlerFunc(s.handleLogin)))
	mux.HandleFunc("/api/auth/discord", s.handleDiscordOAuthStart)
	mux.HandleFunc("/api/auth/discord/callback", s.handleDiscordOAuthCallback)
	mux.HandleFunc("/api/auth/security-config", s.handleSecurityConfig)
	mux.HandleFunc("/api/auth/me", s.withAuth(s.handleMe))
	mux.HandleFunc("/api/auth/preferences", s.withAuth(s.handlePreferences))
	mux.HandleFunc("/api/referrals/claim", RateLimitMiddleware(s.authLimiter, s.withAuth(s.handleReferralClaim)).ServeHTTP)
	mux.HandleFunc("/api/referrals/skip", s.withAuth(s.handleReferralSkip))
	mux.HandleFunc("/api/admin/users", s.withAdmin(s.handleAdminUsers))
	mux.HandleFunc("/api/admin/users/", s.withAdmin(s.handleAdminUserByID))
	mux.HandleFunc("/api/admin/referrals", s.withAdmin(s.handleAdminReferrals))
	mux.HandleFunc("/api/admin/proxies", s.withAdmin(s.handleAdminProxies))
	mux.HandleFunc("/api/admin/campaigns/", s.withAdmin(s.handleAdminCampaignByID))
	mux.HandleFunc("/api/admin/tickets", s.withAdmin(s.handleAdminTickets))
	mux.HandleFunc("/api/admin/tickets/", s.withAdmin(s.handleAdminTicketByID))
	mux.Handle("/api/tickets", RateLimitMiddleware(s.authLimiter, http.HandlerFunc(s.handleCreateTicket)))
	mux.HandleFunc("/api/my/tickets", s.withAuth(s.handleMyTickets))
	mux.HandleFunc("/api/my/tickets/", s.withAuth(s.handleMyTicketByID))
	mux.HandleFunc("/api/tickets/lookup", func(w http.ResponseWriter, r *http.Request) {
		RateLimitMiddleware(s.authLimiter, http.HandlerFunc(s.handleLookupTicket)).ServeHTTP(w, r)
	})
	mux.Handle("/api/tickets/by-email", RateLimitMiddleware(s.authLimiter, s.withAuth(s.handleListTicketsByEmail)))
	mux.HandleFunc("/api/accounts", s.withApproved(s.handleAccounts))
	mux.HandleFunc("/api/accounts/", s.withApproved(s.handleAccountByID))
	mux.HandleFunc("/api/campaigns", s.withApproved(s.handleCampaigns))
	mux.HandleFunc("/api/campaigns/bulk", s.withApproved(s.handleBulkCampaignStatus))
	mux.HandleFunc("/api/campaigns/", s.withApproved(s.handleCampaignByID))
	mux.HandleFunc("/api/dashboard", s.withApproved(s.handleDashboard))
	mux.HandleFunc("/api/logs", s.withApproved(s.handleLogs))

	if serveStatic {
		distDir := filepath.Join(".", "dist")
		fileServer := http.FileServer(http.Dir(distDir))
		mux.HandleFunc("/", func(w http.ResponseWriter, r *http.Request) {
			if strings.HasPrefix(r.URL.Path, "/api/") {
				writeError(w, http.StatusNotFound, "API route not found")
				return
			}
			target := filepath.Join(distDir, filepath.Clean(r.URL.Path))
			if info, err := os.Stat(target); err == nil && !info.IsDir() {
				fileServer.ServeHTTP(w, r)
				return
			}
			indexFile := filepath.Join(distDir, "index.html")
			if _, err := os.Stat(indexFile); err == nil {
				http.ServeFile(w, r, indexFile)
				return
			}
			writeJSON(w, http.StatusOK, map[string]string{"service": "owlcast-go", "status": "running"})
		})
	}

	return GzipMiddleware(CORSMiddleware(RateLimitMiddleware(s.globalLimiter, SecurityHeadersMiddleware(mux))))
}
