package handler

import (
	"fmt"
	"net/http"
	"path/filepath"
	"testing"
	"time"
)

func TestFreeTrialLimitsAndExpiry(t *testing.T) {
	tmp := t.TempDir()
	cryptoMgr, err := NewCryptoManager(tmp)
	if err != nil {
		t.Fatalf("NewCryptoManager: %v", err)
	}
	store := &Store{
		dbPath: filepath.Join(tmp, "db.json"),
	}
	now := time.Now().UTC()
	trialUser := User{
		ID:              "trial-1",
		Email:           "trial@example.com",
		Name:            "TrialUser",
		DiscordID:       "333333333333333333",
		DiscordUsername: "trial_dev",
		Provider:        "discord",
		Role:            "user",
		Plan:            "TRIAL",
		ExpiresAt:       now.Add(7 * 24 * time.Hour).Format(time.RFC3339),
		CreatedAt:       now.Format(time.RFC3339),
	}
	expiredUser := User{
		ID:              "trial-expired",
		Email:           "expired@example.com",
		Name:            "ExpiredUser",
		DiscordID:       "444444444444444444",
		DiscordUsername: "expired_dev",
		Provider:        "discord",
		Role:            "user",
		Plan:            "TRIAL",
		ExpiresAt:       now.Add(-1 * time.Hour).Format(time.RFC3339),
		CreatedAt:       now.Add(-8 * 24 * time.Hour).Format(time.RFC3339),
	}
	seedAccount := DiscordAccount{
		ID:       "acc-1",
		UserID:   "trial-1",
		Username: "trial_bot",
		Status:   "active",
	}
	if err := store.Update(func(db *Database) {
		db.Users = []User{trialUser, expiredUser}
		db.Accounts = []DiscordAccount{seedAccount}
	}); err != nil {
		t.Fatalf("seed db: %v", err)
	}

	srv := &Server{
		store:         store,
		crypto:        cryptoMgr,
		engine:        NewSenderEngine(store, cryptoMgr),
		globalLimiter: NewRateLimiter(1000, 1000),
		authLimiter:   NewRateLimiter(1000, 1000),
	}
	h := srv.Router(false)

	tokTrial, err := cryptoMgr.SignToken(trialUser.ID, "127.0.0.1", 24*time.Hour)
	if err != nil {
		t.Fatalf("sign trial: %v", err)
	}
	tokExpired, err := cryptoMgr.SignToken(expiredUser.ID, "127.0.0.1", 24*time.Hour)
	if err != nil {
		t.Fatalf("sign expired: %v", err)
	}

	// 1. Active TRIAL user can access /api/dashboard immediately (no admin approval needed)
	if r := doReq(h, http.MethodGet, "/api/dashboard", tokTrial, nil); r.Code != http.StatusOK {
		t.Fatalf("expected 200 for active trial user on /api/dashboard, got %d (%s)", r.Code, r.Body.String())
	}

	// 2. Active TRIAL user can create up to 5 campaigns, 6th must return 403
	for i := 1; i <= 5; i++ {
		r := doReq(h, http.MethodPost, "/api/campaigns", tokTrial, map[string]any{
			"name":           fmt.Sprintf("Trial Camp %d", i),
			"accountId":      "acc-1",
			"messages":       []string{"hello world"},
			"targetChannels": []string{"123456789012345678"},
			"delayValue":     5,
			"delayUnit":      "minutes",
		})
		if r.Code != http.StatusCreated {
			t.Fatalf("campaign %d: expected 201, got %d (%s)", i, r.Code, r.Body.String())
		}
	}
	r6 := doReq(h, http.MethodPost, "/api/campaigns", tokTrial, map[string]any{
		"name":           "Trial Camp 6",
		"accountId":      "acc-1",
		"messages":       []string{"hello world"},
		"targetChannels": []string{"123456789012345678"},
		"delayValue":     5,
		"delayUnit":      "minutes",
	})
	if r6.Code != http.StatusForbidden {
		t.Fatalf("expected 403 on 6th trial campaign, got %d (%s)", r6.Code, r6.Body.String())
	}

	// 3. Active TRIAL user already has 1 account, adding a 2nd must return 403
	rAcc2 := doReq(h, http.MethodPost, "/api/accounts", tokTrial, map[string]string{
		"token": "fake.discord.token.value",
	})
	if rAcc2.Code != http.StatusForbidden {
		t.Fatalf("expected 403 on 2nd trial account, got %d (%s)", rAcc2.Code, rAcc2.Body.String())
	}

	// 4. Expired TRIAL user is auto-revoked and blocked (401)
	if rExp := doReq(h, http.MethodGet, "/api/dashboard", tokExpired, nil); rExp.Code != http.StatusUnauthorized {
		t.Fatalf("expected 401 for expired trial user, got %d", rExp.Code)
	}
}
