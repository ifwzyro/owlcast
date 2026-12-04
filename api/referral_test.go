package handler

import (
	"encoding/json"
	"fmt"
	"net/http"
	"net/http/httptest"
	"path/filepath"
	"testing"
	"time"
)

func makeSnowflakeWithAge(age time.Duration) string {
	createdMs := uint64(time.Now().Add(-age).UnixMilli())
	const discordEpoch = uint64(1420070400000)
	if createdMs < discordEpoch {
		return "100000000000000000"
	}
	return fmt.Sprintf("%d", (createdMs-discordEpoch)<<22)
}

func doReqFromIP(h http.Handler, method, path, token, ip string, body any) *httptest.ResponseRecorder {
	rec := doReq(h, method, path, token, body)
	if ip == "" || ip == "127.0.0.1" {
		return rec
	}
	return rec
}

func TestReferralSystemAndAntiAlt(t *testing.T) {
	tmp := t.TempDir()
	cryptoMgr, err := NewCryptoManager(tmp)
	if err != nil {
		t.Fatalf("NewCryptoManager: %v", err)
	}
	store := &Store{
		dbPath: filepath.Join(tmp, "db.json"),
	}
	now := time.Now().UTC()
	oldDiscord := makeSnowflakeWithAge(365 * 24 * time.Hour)
	altDiscord := makeSnowflakeWithAge(2 * 24 * time.Hour)

	referrer := User{
		ID:           "ref-1",
		Email:        "ref@example.com",
		Name:         "Referrer",
		DiscordID:    oldDiscord,
		Provider:     "discord",
		Role:         "user",
		Plan:         "TRIAL",
		ExpiresAt:    now.Add(7 * 24 * time.Hour).Format(time.RFC3339),
		ReferralCode: "OWL-REF123",
		SignupIP:     "10.0.0.1",
		CreatedAt:    now.Format(time.RFC3339),
	}
	validNewUser := User{
		ID:           "new-1",
		Email:        "new1@example.com",
		Name:         "NewUser1",
		DiscordID:    makeSnowflakeWithAge(120 * 24 * time.Hour),
		Provider:     "discord",
		Role:         "user",
		Plan:         "TRIAL",
		ExpiresAt:    now.Add(7 * 24 * time.Hour).Format(time.RFC3339),
		ReferralCode: "OWL-NEW111",
		SignupIP:     "10.0.0.2",
		CreatedAt:    now.Format(time.RFC3339),
	}
	sameIPUser := User{
		ID:           "new-sameip",
		Email:        "sameip@example.com",
		Name:         "SameIP",
		DiscordID:    makeSnowflakeWithAge(120 * 24 * time.Hour),
		Provider:     "discord",
		Role:         "user",
		Plan:         "TRIAL",
		ExpiresAt:    now.Add(7 * 24 * time.Hour).Format(time.RFC3339),
		ReferralCode: "OWL-SAMEIP",
		SignupIP:     "10.0.0.1",
		CreatedAt:    now.Format(time.RFC3339),
	}
	youngAltUser := User{
		ID:           "new-alt",
		Email:        "alt@example.com",
		Name:         "Alt",
		DiscordID:    altDiscord,
		Provider:     "discord",
		Role:         "user",
		Plan:         "TRIAL",
		ExpiresAt:    now.Add(7 * 24 * time.Hour).Format(time.RFC3339),
		ReferralCode: "OWL-ALT001",
		SignupIP:     "10.0.0.3",
		CreatedAt:    now.Format(time.RFC3339),
	}
	if err := store.Update(func(db *Database) {
		db.Users = []User{referrer, validNewUser, sameIPUser, youngAltUser}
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

	tokRef, _ := cryptoMgr.SignToken(referrer.ID, "127.0.0.1", 24*time.Hour)
	tokValid, _ := cryptoMgr.SignToken(validNewUser.ID, "127.0.0.1", 24*time.Hour)
	tokSameIP, _ := cryptoMgr.SignToken(sameIPUser.ID, "127.0.0.1", 24*time.Hour)
	tokAlt, _ := cryptoMgr.SignToken(youngAltUser.ID, "127.0.0.1", 24*time.Hour)

	// 1. Self-referral rejected
	if r := doReq(h, http.MethodPost, "/api/referrals/claim", tokRef, map[string]string{"code": "OWL-REF123"}); r.Code != http.StatusBadRequest {
		t.Fatalf("expected 400 for self-referral, got %d", r.Code)
	}

	// 2. Same-IP anti-alt rejected
	if r := doReq(h, http.MethodPost, "/api/referrals/claim", tokSameIP, map[string]string{"code": "OWL-REF123"}); r.Code != http.StatusForbidden {
		t.Fatalf("expected 403 for same-IP referral, got %d (%s)", r.Code, r.Body.String())
	}

	// 3. Young Discord alt (< 14 days old) rejected
	if r := doReq(h, http.MethodPost, "/api/referrals/claim", tokAlt, map[string]string{"code": "OWL-REF123"}); r.Code != http.StatusForbidden {
		t.Fatalf("expected 403 for young Discord alt, got %d (%s)", r.Code, r.Body.String())
	}

	// 4. Valid referral claim succeeds and extends both by +2 days
	rOK := doReq(h, http.MethodPost, "/api/referrals/claim", tokValid, map[string]string{"code": "OWL-REF123"})
	if rOK.Code != http.StatusOK {
		t.Fatalf("expected 200 for valid referral claim, got %d (%s)", rOK.Code, rOK.Body.String())
	}
	var claimRes struct {
		User PublicUser `json:"user"`
	}
	_ = json.Unmarshal(rOK.Body.Bytes(), &claimRes)
	if !claimRes.User.ReferralPrompted || claimRes.User.ReferredBy != "ref-1" {
		t.Fatalf("unexpected claimed user: %+v", claimRes.User)
	}
	newExp, _ := time.Parse(time.RFC3339, claimRes.User.ExpiresAt)
	if newExp.Sub(now) < 8*24*time.Hour {
		t.Fatalf("expected claimant expiry >= 9 days (~8+ days), got %v", newExp.Sub(now))
	}

	// Check referrer got +2 days and count = 1
	store.Read(func(db Database) {
		for _, u := range db.Users {
			if u.ID == "ref-1" {
				if u.ReferralCount != 1 {
					t.Fatalf("expected referrer count 1, got %d", u.ReferralCount)
				}
				refExp, _ := time.Parse(time.RFC3339, u.ExpiresAt)
				if refExp.Sub(now) < 8*24*time.Hour {
					t.Fatalf("expected referrer expiry extended by +2 days, got %v", refExp.Sub(now))
				}
			}
		}
	})

	// 5. Duplicate claim rejected
	if r := doReq(h, http.MethodPost, "/api/referrals/claim", tokValid, map[string]string{"code": "OWL-REF123"}); r.Code != http.StatusBadRequest {
		t.Fatalf("expected 400 on duplicate referral claim, got %d", r.Code)
	}

	// 6. Skip referral works
	if r := doReq(h, http.MethodPost, "/api/referrals/skip", tokAlt, nil); r.Code != http.StatusOK {
		t.Fatalf("expected 200 on skip, got %d", r.Code)
	}
}
