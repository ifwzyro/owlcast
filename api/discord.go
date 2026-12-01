package handler

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"io"
	"math/rand"
	"net/http"
	"strconv"
	"strings"
	"sync"
	"time"
)

const (
	discordAPIBase = "https://discord.com/api/v10"
	browserUA      = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"
)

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
	Fatal        bool
	RetryAfterMs int64
	Error        string
}

type AccountGate struct {
	mu            sync.Mutex
	nextAllowedAt time.Time
}

type SenderEngine struct {
	store      *Store
	crypto     *CryptoManager
	httpClient *http.Client

	locksMu sync.Mutex
	active  map[string]bool
	gatesMu sync.Mutex
	gates   map[string]*AccountGate
}

func NewSenderEngine(store *Store, crypto *CryptoManager) *SenderEngine {
	return &SenderEngine{
		store:  store,
		crypto: crypto,
		httpClient: &http.Client{
			Timeout: 15 * time.Second,
		},
		active: make(map[string]bool),
		gates:  make(map[string]*AccountGate),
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

	req, err := http.NewRequestWithContext(ctx, http.MethodGet, discordAPIBase+"/users/@me", nil)
	if err != nil {
		return DiscordVerification{Valid: false, Error: err.Error()}
	}
	req.Header.Set("Authorization", clean)
	req.Header.Set("User-Agent", browserUA)

	resp, err := e.httpClient.Do(req)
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

	if wait := time.Until(gate.nextAllowedAt); wait > 0 {
		select {
		case <-time.After(wait):
		case <-ctx.Done():
			return SendResult{OK: false, Error: "cancelled"}
		}
	}

	cleanCh := strings.TrimSpace(channelID)

	if typingSim {
		tReq, _ := http.NewRequestWithContext(ctx, http.MethodPost, fmt.Sprintf("%s/channels/%s/typing", discordAPIBase, cleanCh), nil)
		tReq.Header.Set("Authorization", token)
		tReq.Header.Set("User-Agent", browserUA)
		if tResp, err := e.httpClient.Do(tReq); err == nil {
			_ = tResp.Body.Close()
		}
		typingWait := time.Duration(800+rand.Intn(1000)) * time.Millisecond
		select {
		case <-time.After(typingWait):
		case <-ctx.Done():
			return SendResult{OK: false, Error: "cancelled"}
		}
	}

	payload, _ := json.Marshal(map[string]any{
		"content": content,
		"tts":     false,
		"flags":   0,
	})
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, fmt.Sprintf("%s/channels/%s/messages", discordAPIBase, cleanCh), bytes.NewReader(payload))
	if err != nil {
		return SendResult{OK: false, Error: err.Error()}
	}
	req.Header.Set("Authorization", token)
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("User-Agent", browserUA)

	resp, err := e.httpClient.Do(req)
	if err != nil {
		return SendResult{OK: false, Error: fmt.Sprintf("Request failed: %v", err)}
	}
	defer resp.Body.Close()

	bodyBytes, _ := io.ReadAll(io.LimitReader(resp.Body, 1<<20))

	if rem := resp.Header.Get("X-RateLimit-Remaining"); rem == "0" {
		if resetAfter, err := strconv.ParseFloat(resp.Header.Get("X-RateLimit-Reset-After"), 64); err == nil && resetAfter > 0 {
			gate.nextAllowedAt = time.Now().Add(time.Duration(resetAfter*1000+500) * time.Millisecond)
		}
	} else {
		gate.nextAllowedAt = time.Now().Add(1500 * time.Millisecond)
	}

	if resp.StatusCode >= 200 && resp.StatusCode < 300 {
		var okBody struct {
			ID string `json:"id"`
		}
		_ = json.Unmarshal(bodyBytes, &okBody)
		return SendResult{OK: true, MessageID: okBody.ID}
	}

	var errBody struct {
		Message    string   `json:"message"`
		RetryAfter float64  `json:"retry_after"`
		CaptchaKey []string `json:"captcha_key"`
	}
	_ = json.Unmarshal(bodyBytes, &errBody)

	if resp.StatusCode == http.StatusTooManyRequests {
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
		gate.nextAllowedAt = time.Now().Add(time.Duration(waitMs) * time.Millisecond)
		return SendResult{
			OK:           false,
			RateLimited:  true,
			RetryAfterMs: waitMs,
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
	if base < 5*time.Second {
		base = 5 * time.Second
	}
	jitter := c.JitterPercent
	if jitter < 0 {
		jitter = 0
	}
	if jitter > 50 {
		jitter = 50
	}
	factor := 1.0 + ((rand.Float64()*2.0 - 1.0) * float64(jitter) / 100.0)
	d := time.Duration(float64(base) * factor)
	if d < 5*time.Second {
		return 5 * time.Second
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

func (e *SenderEngine) Start(ctx context.Context) {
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

func (e *SenderEngine) Tick(ctx context.Context) {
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
	e.locksMu.Lock()
	if e.active[campaignID] {
		e.locksMu.Unlock()
		return
	}
	e.active[campaignID] = true
	e.locksMu.Unlock()

	defer func() {
		e.locksMu.Lock()
		delete(e.active, campaignID)
		e.locksMu.Unlock()
	}()

	var camp *Campaign
	var acc *DiscordAccount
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
		}
	})

	if camp == nil || camp.Status != "running" {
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
		msgIdx = rand.Intn(len(msgs))
	} else {
		msgIdx = camp.MessageCursor % len(msgs)
	}
	content := msgs[msgIdx]

	var rateLimitWait time.Duration
	pausedByProtection := false

	for idx, rawCh := range camp.TargetChannels {
		stillRunning := false
		e.store.Read(func(db Database) {
			for _, c := range db.Campaigns {
				if c.ID == campaignID && c.Status == "running" {
					stillRunning = true
					break
				}
			}
		})
		if !stillRunning {
			break
		}

		channelID := strings.TrimSpace(strings.Split(rawCh, "(")[0])
		channelID = strings.TrimPrefix(channelID, "*")
		res := e.sendChannelMessage(ctx, acc.ID, token, channelID, content, camp.TypingSimulation)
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
				cPtr.LastSentAt = &ts
				cPtr.LastError = nil
				if aPtr != nil {
					aPtr.Status = "active"
				}
				preview := content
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
				errStr := res.Error
				cPtr.LastError = &errStr
				if res.Fatal && cPtr.AutoPauseOnError {
					cPtr.Status = "paused"
					pausedByProtection = true
					if aPtr != nil {
						aPtr.Status = "invalid"
					}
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
		if res.RateLimited {
			select {
			case <-time.After(time.Duration(res.RetryAfterMs) * time.Millisecond):
			case <-ctx.Done():
				return
			}
		} else if idx < len(camp.TargetChannels)-1 {
			stagger := time.Duration(1500+rand.Intn(2000)) * time.Millisecond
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
				db.Campaigns[i].MessageCursor = (msgIdx + 1) % len(msgs)
				if db.Campaigns[i].Status == "running" {
					delay := computeNextDelay(db.Campaigns[i])
					if rateLimitWait > delay {
						delay = rateLimitWait
					}
					next := time.Now().Add(delay).UTC().Format(time.RFC3339Nano)
					db.Campaigns[i].NextRunAt = &next
				}
				break
			}
		}
	})
}
