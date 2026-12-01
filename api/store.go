package handler

import (
	"encoding/json"
	"os"
	"path/filepath"
	"sync"
)

type User struct {
	ID           string `json:"id"`
	Email        string `json:"email"`
	Name         string `json:"name"`
	Avatar       string `json:"avatar"`
	PasswordHash string `json:"passwordHash,omitempty"`
	Role         string `json:"role"`      // "admin" | "user"
	BoundIP      string `json:"boundIp"`   // optional or auto-bound IP lock
	Revoked      bool   `json:"revoked"`   // true if access revoked by admin
	InvitedBy    string `json:"invitedBy"` // admin email
	Provider     string `json:"provider"`
	Plan         string `json:"plan"`
	Language     string `json:"language"`
	CreatedAt    string `json:"createdAt"`
}

type PublicUser struct {
	ID        string `json:"id"`
	Email     string `json:"email"`
	Name      string `json:"name"`
	Avatar    string `json:"avatar"`
	Role      string `json:"role"`
	BoundIP   string `json:"boundIp"`
	Revoked   bool   `json:"revoked"`
	InvitedBy string `json:"invitedBy"`
	Provider  string `json:"provider"`
	Plan      string `json:"plan"`
	Language  string `json:"language"`
	CreatedAt string `json:"createdAt"`
}

func (u User) Public() PublicUser {
	role := u.Role
	if role == "" {
		role = "user"
	}
	return PublicUser{
		ID:        u.ID,
		Email:     u.Email,
		Name:      u.Name,
		Avatar:    u.Avatar,
		Role:      role,
		BoundIP:   u.BoundIP,
		Revoked:   u.Revoked,
		InvitedBy: u.InvitedBy,
		Provider:  u.Provider,
		Plan:      u.Plan,
		Language:  u.Language,
		CreatedAt: u.CreatedAt,
	}
}

type DiscordAccount struct {
	ID             string `json:"id"`
	UserID         string `json:"userId"`
	DiscordID      string `json:"discordId"`
	Username       string `json:"username"`
	GlobalName     string `json:"globalName"`
	AvatarURL      string `json:"avatarUrl"`
	EncryptedToken string `json:"encryptedToken"`
	TokenPreview   string `json:"tokenPreview"`
	Status         string `json:"status"`
	AddedAt        string `json:"addedAt"`
}

type PublicDiscordAccount struct {
	ID         string `json:"id"`
	UserID     string `json:"userId"`
	DiscordID  string `json:"discordId"`
	Username   string `json:"username"`
	GlobalName string `json:"globalName"`
	AvatarURL  string `json:"avatarUrl"`
	Token      string `json:"token"`
	Status     string `json:"status"`
	AddedAt    string `json:"addedAt"`
}

func (a DiscordAccount) Public() PublicDiscordAccount {
	return PublicDiscordAccount{
		ID:         a.ID,
		UserID:     a.UserID,
		DiscordID:  a.DiscordID,
		Username:   a.Username,
		GlobalName: a.GlobalName,
		AvatarURL:  a.AvatarURL,
		Token:      a.TokenPreview,
		Status:     a.Status,
		AddedAt:    a.AddedAt,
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
	TargetChannels     []string `json:"targetChannels"`
	Status             string   `json:"status"`
	SentCount          int      `json:"sentCount"`
	FailedCount        int      `json:"failedCount"`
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

type Database struct {
	Users     []User           `json:"users"`
	Accounts  []DiscordAccount `json:"accounts"`
	Campaigns []Campaign       `json:"campaigns"`
	Logs      []ActivityLog    `json:"logs"`
}

type Store struct {
	mu     sync.RWMutex
	dbPath string
}

func DefaultDataDir() string {
	if os.Getenv("VERCEL") == "1" {
		return filepath.Join(os.TempDir(), "owlcast-data")
	}
	return filepath.Join(".", "data")
}

func NewStore(dataDir string) (*Store, error) {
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
	return &Store{dbPath: dbPath}, nil
}

func (s *Store) readLocked() Database {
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

func (s *Store) writeLocked(db Database) error {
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
