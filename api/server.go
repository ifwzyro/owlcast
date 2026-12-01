package handler

import (
	"encoding/json"
	"fmt"
	"io"
	"log"
	"net/http"
	"net/url"
	"os"
	"path/filepath"
	"regexp"
	"strings"
	"time"
)

const AdminEmail = "altzyroop@gmail.com"

var emailRegex = regexp.MustCompile(`^[^\s@]+@[^\s@]+\.[^\s@]+$`)

type Server struct {
	store         *Store
	crypto        *CryptoManager
	engine        *SenderEngine
	globalLimiter *RateLimiter
	authLimiter   *RateLimiter
}

func NewServer() (*Server, *SenderEngine, error) {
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
		globalLimiter: NewRateLimiter(180, 40),
		authLimiter:   NewRateLimiter(12, 6),
	}
	if err := srv.ensureAdmin(); err != nil {
		return nil, nil, err
	}
	return srv, engine, nil
}

func (s *Server) ensureAdmin() error {
	var hasAdmin bool
	var needsPromote bool
	s.store.Read(func(db Database) {
		for _, u := range db.Users {
			if strings.EqualFold(u.Email, AdminEmail) {
				hasAdmin = true
				if u.Role != "admin" {
					needsPromote = true
				}
				break
			}
		}
	})
	if hasAdmin {
		if needsPromote {
			return s.store.Update(func(db *Database) {
				for i := range db.Users {
					if strings.EqualFold(db.Users[i].Email, AdminEmail) {
						db.Users[i].Role = "admin"
						db.Users[i].Plan = "ADMIN"
						break
					}
				}
			})
		}
		return nil
	}

	rawPass := strings.TrimSpace(os.Getenv("OWLCAST_ADMIN_PASSWORD"))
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

	boundIP := strings.TrimSpace(os.Getenv("ADMIN_BOUND_IP"))
	err = s.store.Update(func(db *Database) {
		for _, u := range db.Users {
			if strings.EqualFold(u.Email, AdminEmail) {
				return
			}
		}
		db.Users = append(db.Users, User{
			ID:           NewID(),
			Email:        AdminEmail,
			Name:         "Admin",
			Avatar:       fmt.Sprintf("https://api.dicebear.com/9.x/initials/svg?seed=%s&backgroundColor=4f46e5", url.QueryEscape("Admin")),
			PasswordHash: hash,
			Role:         "admin",
			BoundIP:      boundIP,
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
	if found.BoundIP != "" && found.BoundIP != ip {
		return nil, false
	}
	if strings.EqualFold(found.Email, AdminEmail) && !isIPAllowedByEnv(ip) {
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

func (s *Server) withAdmin(handler func(http.ResponseWriter, *http.Request, *User)) http.HandlerFunc {
	return s.withAuth(func(w http.ResponseWriter, r *http.Request, user *User) {
		ip := ClientIP(r)
		if !strings.EqualFold(user.Email, AdminEmail) || user.Role != "admin" {
			writeError(w, http.StatusForbidden, "Admin access restricted to "+AdminEmail)
			return
		}
		if user.BoundIP != "" && user.BoundIP != ip {
			writeError(w, http.StatusForbidden, "Admin IP binding mismatch.")
			return
		}
		if !isIPAllowedByEnv(ip) {
			writeError(w, http.StatusForbidden, "IP not in ADMIN_ALLOWED_IPS.")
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
	if matched.Revoked {
		writeError(w, http.StatusForbidden, "Your invite has been revoked by the administrator.")
		return
	}
	if strings.EqualFold(matched.Email, AdminEmail) && !isIPAllowedByEnv(ip) {
		writeError(w, http.StatusForbidden, "Admin login blocked from this IP address.")
		return
	}
	if matched.BoundIP != "" && matched.BoundIP != ip {
		writeError(w, http.StatusForbidden, fmt.Sprintf("Account is IP-bound to %s (your IP: %s).", matched.BoundIP, ip))
		return
	}

	// Auto-bind admin IP on first successful login if not already bound
	if strings.EqualFold(matched.Email, AdminEmail) && matched.BoundIP == "" {
		_ = s.store.Update(func(db *Database) {
			for i := range db.Users {
				if db.Users[i].ID == matched.ID {
					db.Users[i].BoundIP = ip
					matched.BoundIP = ip
					break
				}
			}
		})
	}

	tok, err := s.crypto.SignToken(matched.ID, ip, 7*24*time.Hour)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "Failed to create session.")
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{
		"token": tok,
		"user":  matched.Public(),
	})
}

func (s *Server) handleMe(w http.ResponseWriter, _ *http.Request, user *User) {
	writeJSON(w, http.StatusOK, map[string]any{"user": user.Public()})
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

func (s *Server) handleAdminUsers(w http.ResponseWriter, r *http.Request, admin *User) {
	switch r.Method {
	case http.MethodGet:
		var users []PublicUser
		s.store.Read(func(db Database) {
			for _, u := range db.Users {
				users = append(users, u.Public())
			}
		})
		if users == nil {
			users = []PublicUser{}
		}
		writeJSON(w, http.StatusOK, map[string]any{
			"users":   users,
			"adminIp": ClientIP(r),
		})

	case http.MethodPost:
		var body struct {
			Email   string `json:"email"`
			Name    string `json:"name"`
			BoundIP string `json:"boundIp"`
			Plan    string `json:"plan"`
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
			created = User{
				ID:           NewID(),
				Email:        email,
				Name:         name,
				Avatar:       fmt.Sprintf("https://api.dicebear.com/9.x/initials/svg?seed=%s&backgroundColor=4f46e5", url.QueryEscape(name)),
				PasswordHash: hash,
				Role:         "user",
				BoundIP:      strings.TrimSpace(body.BoundIP),
				Revoked:      false,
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
			Action  string  `json:"action"` // reset_password | toggle_revoke | set_ip
			BoundIP *string `json:"boundIp"`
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
		_ = s.store.Update(func(db *Database) {
			for i := range db.Accounts {
				if db.Accounts[i].UserID == user.ID && db.Accounts[i].DiscordID == ver.DiscordID {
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
		writeJSON(w, http.StatusCreated, map[string]any{"account": saved.Public()})

	default:
		writeError(w, http.StatusMethodNotAllowed, "Method not allowed")
	}
}

func (s *Server) handleAccountByID(w http.ResponseWriter, r *http.Request, user *User) {
	if r.Method != http.MethodDelete {
		writeError(w, http.StatusMethodNotAllowed, "Method not allowed")
		return
	}
	id := strings.TrimPrefix(r.URL.Path, "/api/accounts/")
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
			"campaigns": list,
			"totalSent": totalSent,
			"dailySent": dailySent,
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
			TargetChannels     []string `json:"targetChannels"`
			StartImmediately   bool     `json:"startImmediately"`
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
		var cleanChannels []string
		for _, ch := range body.TargetChannels {
			if t := strings.TrimSpace(ch); t != "" {
				cleanChannels = append(cleanChannels, t)
			}
		}
		if len(cleanChannels) == 0 {
			writeError(w, http.StatusBadRequest, "At least one target channel ID is required.")
			return
		}

		accountExists := false
		s.store.Read(func(db Database) {
			for _, a := range db.Accounts {
				if a.ID == body.AccountID && a.UserID == user.ID {
					accountExists = true
					break
				}
			}
		})
		if !accountExists {
			writeError(w, http.StatusBadRequest, "Selected Discord account not found.")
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
			TargetChannels:     cleanChannels,
			Status:             status,
			NextRunAt:          nextRun,
			CreatedAt:          time.Now().UTC().Format(time.RFC3339),
		}
		_ = s.store.Update(func(db *Database) {
			db.Campaigns = append([]Campaign{created}, db.Campaigns...)
		})
		writeJSON(w, http.StatusCreated, map[string]any{"campaign": created})

	default:
		writeError(w, http.StatusMethodNotAllowed, "Method not allowed")
	}
}

func (s *Server) handleCampaignByID(w http.ResponseWriter, r *http.Request, user *User) {
	id := strings.TrimPrefix(r.URL.Path, "/api/campaigns/")
	switch r.Method {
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
		writeJSON(w, http.StatusOK, map[string]any{"campaign": updated})

	case http.MethodDelete:
		_ = s.store.Update(func(db *Database) {
			var kept []Campaign
			for _, c := range db.Campaigns {
				if !(c.ID == id && c.UserID == user.ID) {
					kept = append(kept, c)
				}
			}
			db.Campaigns = kept
		})
		writeJSON(w, http.StatusOK, map[string]bool{"ok": true})

	default:
		writeError(w, http.StatusMethodNotAllowed, "Method not allowed")
	}
}

func (s *Server) handleLogs(w http.ResponseWriter, _ *http.Request, user *User) {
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

func (s *Server) Router(serveStatic bool) http.Handler {
	mux := http.NewServeMux()
	mux.HandleFunc("/api/health", s.handleHealth)
	mux.Handle("/api/auth/login", RateLimitMiddleware(s.authLimiter, http.HandlerFunc(s.handleLogin)))
	mux.HandleFunc("/api/auth/security-config", s.handleSecurityConfig)
	mux.HandleFunc("/api/auth/me", s.withAuth(s.handleMe))
	mux.HandleFunc("/api/auth/preferences", s.withAuth(s.handlePreferences))
	mux.HandleFunc("/api/admin/users", s.withAdmin(s.handleAdminUsers))
	mux.HandleFunc("/api/admin/users/", s.withAdmin(s.handleAdminUserByID))
	mux.HandleFunc("/api/accounts", s.withAuth(s.handleAccounts))
	mux.HandleFunc("/api/accounts/", s.withAuth(s.handleAccountByID))
	mux.HandleFunc("/api/campaigns", s.withAuth(s.handleCampaigns))
	mux.HandleFunc("/api/campaigns/", s.withAuth(s.handleCampaignByID))
	mux.HandleFunc("/api/logs", s.withAuth(s.handleLogs))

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

	return RateLimitMiddleware(s.globalLimiter, SecurityHeadersMiddleware(mux))
}
