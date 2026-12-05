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

func TestAdminReferralCustomization(t *testing.T) {
	tmp := t.TempDir()
	cryptoMgr, err := NewCryptoManager(tmp)
	if err != nil {
		t.Fatalf("NewCryptoManager: %v", err)
	}
	store := &Store{
		dbPath: filepath.Join(tmp, "db.json"),
	}
	now := time.Now().UTC()

	adminUser := User{
		ID:        "admin-1",
		Email:     "altzyroop@gmail.com",
		Name:      "Admin",
		Role:      "admin",
		Plan:      "ADMIN",
		CreatedAt: now.Format(time.RFC3339),
	}
	referrer := User{
		ID:           "ref-1",
		Email:        "ref@example.com",
		Name:         "Referrer",
		DiscordID:    makeSnowflakeWithAge(365 * 24 * time.Hour),
		Provider:     "discord",
		Role:         "user",
		Plan:         "TRIAL",
		ExpiresAt:    now.Add(7 * 24 * time.Hour).Format(time.RFC3339),
		ReferralCode: "OWL-OLD111",
		SignupIP:     "10.0.0.1",
		CreatedAt:    now.Format(time.RFC3339),
	}
	claimant := User{
		ID:           "new-2",
		Email:        "new2@example.com",
		Name:         "NewUser2",
		DiscordID:    makeSnowflakeWithAge(90 * 24 * time.Hour),
		Provider:     "discord",
		Role:         "user",
		Plan:         "TRIAL",
		ExpiresAt:    now.Add(7 * 24 * time.Hour).Format(time.RFC3339),
		ReferralCode: "OWL-NEW222",
		SignupIP:     "10.0.0.9",
		CreatedAt:    now.Format(time.RFC3339),
	}
	if err := store.Update(func(db *Database) {
		db.Users = []User{adminUser, referrer, claimant}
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

	tokAdmin, _ := cryptoMgr.SignToken(adminUser.ID, "127.0.0.1", 24*time.Hour)
	tokClaimant, _ := cryptoMgr.SignToken(claimant.ID, "127.0.0.1", 24*time.Hour)

	// 1. Admin sets rewardDays = 5 and maxReferrals = 20
	rCfg := doReq(h, http.MethodPatch, "/api/admin/referrals", tokAdmin, map[string]any{
		"action":       "set_config",
		"rewardDays":   5,
		"maxReferrals": 20,
	})
	if rCfg.Code != http.StatusOK {
		t.Fatalf("expected 200 setting config, got %d (%s)", rCfg.Code, rCfg.Body.String())
	}

	// 2. Admin customizes referrer's code to OWL-VIP5
	rCode := doReq(h, http.MethodPatch, "/api/admin/referrals", tokAdmin, map[string]any{
		"action": "set_user_code",
		"userId": "ref-1",
		"code":   "owl-vip5",
	})
	if rCode.Code != http.StatusOK {
		t.Fatalf("expected 200 setting user code, got %d (%s)", rCode.Code, rCode.Body.String())
	}

	// 3. Claimant claims OWL-VIP5 and gets +5 days
	rClaim := doReq(h, http.MethodPost, "/api/referrals/claim", tokClaimant, map[string]string{
		"code": "OWL-VIP5",
	})
	if rClaim.Code != http.StatusOK {
		t.Fatalf("expected 200 claiming custom code, got %d (%s)", rClaim.Code, rClaim.Body.String())
	}
	var claimBody struct {
		RewardDays int        `json:"rewardDays"`
		User       PublicUser `json:"user"`
	}
	_ = json.Unmarshal(rClaim.Body.Bytes(), &claimBody)
	if claimBody.RewardDays != 5 {
		t.Fatalf("expected rewardDays 5, got %d", claimBody.RewardDays)
	}
	newExp, _ := time.Parse(time.RFC3339, claimBody.User.ExpiresAt)
	if newExp.Sub(now) < 11*24*time.Hour {
		t.Fatalf("expected claimant expiry >= 12 days (~11+ days), got %v", newExp.Sub(now))
	}

	// 4. Admin GET /api/admin/referrals shows who invited whom and updated config
	rGet := doReq(h, http.MethodGet, "/api/admin/referrals", tokAdmin, nil)
	if rGet.Code != http.StatusOK {
		t.Fatalf("expected 200 on GET /api/admin/referrals, got %d (%s)", rGet.Code, rGet.Body.String())
	}
	var adminRefRes struct {
		RewardDays   int `json:"rewardDays"`
		MaxReferrals int `json:"maxReferrals"`
		Referrals    []struct {
			ReferrerID     string `json:"referrerId"`
			ReferrerCode   string `json:"referrerCode"`
			ReferredUserID string `json:"referredUserId"`
		} `json:"referrals"`
	}
	_ = json.Unmarshal(rGet.Body.Bytes(), &adminRefRes)
	if adminRefRes.RewardDays != 5 || adminRefRes.MaxReferrals != 20 {
		t.Fatalf("unexpected admin referral config: %+v", adminRefRes)
	}
	if len(adminRefRes.Referrals) != 1 || adminRefRes.Referrals[0].ReferrerID != "ref-1" || adminRefRes.Referrals[0].ReferredUserID != "new-2" || adminRefRes.Referrals[0].ReferrerCode != "OWL-VIP5" {
		t.Fatalf("unexpected referral edges: %+v", adminRefRes.Referrals)
	}
}

func TestAdminProxiesAndFunnelStats(t *testing.T) {
	tmp := t.TempDir()
	cryptoMgr, err := NewCryptoManager(tmp)
	if err != nil {
		t.Fatalf("NewCryptoManager: %v", err)
	}
	store := &Store{
		dbPath: filepath.Join(tmp, "db.json"),
	}
	now := time.Now().UTC()
	adminUser := User{
		ID:        "admin-1",
		Email:     "altzyroop@gmail.com",
		Name:      "Admin",
		Role:      "admin",
		Plan:      "ADMIN",
		CreatedAt: now.Format(time.RFC3339),
	}
	trialUser := User{
		ID:            "trial-1",
		Email:         "trial1@example.com",
		Name:          "Trial1",
		Role:          "user",
		Plan:          "TRIAL",
		ExpiresAt:     now.Add(5 * 24 * time.Hour).Format(time.RFC3339),
		ReferralCode:  "OWL-TRIAL1",
		ReferralCount: 3,
		CreatedAt:     now.Format(time.RFC3339),
	}
	paidUser := User{
		ID:        "paid-1",
		Email:     "paid1@example.com",
		Name:      "Paid1",
		Role:      "user",
		Plan:      "PREMIUM",
		ExpiresAt: now.Add(14 * 24 * time.Hour).Format(time.RFC3339),
		CreatedAt: now.Add(-48 * time.Hour).Format(time.RFC3339),
	}
	if err := store.Update(func(db *Database) {
		db.Users = []User{adminUser, trialUser, paidUser}
		db.Campaigns = []Campaign{
			{ID: "camp-1", UserID: "trial-1", Name: "Promo", Status: "paused", SentCount: 420},
		}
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

	tokAdmin, _ := cryptoMgr.SignToken(adminUser.ID, "127.0.0.1", 24*time.Hour)
	tokTrial, _ := cryptoMgr.SignToken(trialUser.ID, "127.0.0.1", 24*time.Hour)

	// 1. /api/auth/me includes totalMessagesSent
	rMe := doReq(h, http.MethodGet, "/api/auth/me", tokTrial, nil)
	if rMe.Code != http.StatusOK {
		t.Fatalf("expected 200 on /api/auth/me, got %d", rMe.Code)
	}
	var meRes struct {
		TotalMessagesSent int `json:"totalMessagesSent"`
	}
	_ = json.Unmarshal(rMe.Body.Bytes(), &meRes)
	if meRes.TotalMessagesSent != 420 {
		t.Fatalf("expected totalMessagesSent 420, got %d", meRes.TotalMessagesSent)
	}

	// 2. /api/admin/users includes funnel and topReferrers
	rAdmin := doReq(h, http.MethodGet, "/api/admin/users", tokAdmin, nil)
	if rAdmin.Code != http.StatusOK {
		t.Fatalf("expected 200 on /api/admin/users, got %d", rAdmin.Code)
	}
	var adminRes struct {
		Funnel struct {
			DailyActiveTrials int     `json:"dailyActiveTrials"`
			ActiveTrials      int     `json:"activeTrials"`
			PaidUsers         int     `json:"paidUsers"`
			ConversionRate    float64 `json:"conversionRate"`
		} `json:"funnel"`
		TopReferrers []struct {
			ID            string `json:"id"`
			ReferralCount int    `json:"referralCount"`
		} `json:"topReferrers"`
	}
	_ = json.Unmarshal(rAdmin.Body.Bytes(), &adminRes)
	if adminRes.Funnel.DailyActiveTrials != 1 || adminRes.Funnel.PaidUsers != 1 || adminRes.Funnel.ConversionRate != 50.0 {
		t.Fatalf("unexpected funnel stats: %+v", adminRes.Funnel)
	}
	if len(adminRes.TopReferrers) != 1 || adminRes.TopReferrers[0].ID != "trial-1" {
		t.Fatalf("unexpected topReferrers: %+v", adminRes.TopReferrers)
	}

	// 3. /api/admin/proxies add + remove
	rAdd := doReq(h, http.MethodPost, "/api/admin/proxies", tokAdmin, map[string]string{
		"action":  "add",
		"proxies": "1.2.3.4:8080:u:p",
	})
	if rAdd.Code != http.StatusOK {
		t.Fatalf("expected 200 adding proxy, got %d (%s)", rAdd.Code, rAdd.Body.String())
	}
	var addRes struct {
		Added int `json:"added"`
		Total int `json:"total"`
	}
	_ = json.Unmarshal(rAdd.Body.Bytes(), &addRes)
	if addRes.Added != 1 || addRes.Total != len(defaultRESTProxies)+1 {
		t.Fatalf("unexpected proxy add result: %+v", addRes)
	}

	rRem := doReq(h, http.MethodPost, "/api/admin/proxies", tokAdmin, map[string]string{
		"action": "remove",
		"entry":  "1.2.3.4:8080:u:p",
	})
	if rRem.Code != http.StatusOK {
		t.Fatalf("expected 200 removing proxy, got %d (%s)", rRem.Code, rRem.Body.String())
	}
}

func TestEditCampaignUpdatesMessages(t *testing.T) {
	tmp := t.TempDir()
	cryptoMgr, err := NewCryptoManager(tmp)
	if err != nil {
		t.Fatalf("NewCryptoManager: %v", err)
	}
	store := &Store{
		dbPath: filepath.Join(tmp, "db.json"),
	}
	now := time.Now().UTC()
	u := User{
		ID:        "user-edit-1",
		Email:     "edit@example.com",
		Name:      "Editor",
		Role:      "user",
		Plan:      "TRIAL",
		ExpiresAt: now.Add(7 * 24 * time.Hour).Format(time.RFC3339),
		CreatedAt: now.Format(time.RFC3339),
	}
	camp := Campaign{
		ID:             "camp-edit-1",
		UserID:         u.ID,
		AccountID:      "acc-1",
		Name:           "Trade Walls",
		DeliveryMode:   "message",
		ContentMode:    "rotation",
		Messages:       []string{"OLD TEXT 1", "OLD TEXT 2"},
		MessageCursor:  1,
		DelayValue:     40,
		DelayUnit:      "seconds",
		TargetChannels: []string{"123456789012345678"},
		Status:         "running",
		CreatedAt:      now.Format(time.RFC3339),
	}
	if err := store.Update(func(db *Database) {
		db.Users = []User{u}
		db.Campaigns = []Campaign{camp}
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
	tok, _ := cryptoMgr.SignToken(u.ID, "127.0.0.1", 24*time.Hour)

	rPut := doReq(h, http.MethodPut, "/api/campaigns/camp-edit-1", tok, map[string]any{
		"name":           "Trade Walls",
		"accountId":      "acc-1",
		"deliveryMode":   "message",
		"contentMode":    "rotation",
		"messages":       []string{"NEW TEXT A"},
		"delayValue":     40,
		"delayUnit":      "seconds",
		"targetChannels": []string{"123456789012345678"},
	})
	if rPut.Code != http.StatusOK {
		t.Fatalf("expected 200 on PUT /api/campaigns/camp-edit-1, got %d (%s)", rPut.Code, rPut.Body.String())
	}

	var putRes struct {
		Campaign Campaign `json:"campaign"`
	}
	_ = json.Unmarshal(rPut.Body.Bytes(), &putRes)
	if len(putRes.Campaign.Messages) != 1 || putRes.Campaign.Messages[0] != "NEW TEXT A" {
		t.Fatalf("expected updated messages [NEW TEXT A], got %+v", putRes.Campaign.Messages)
	}
	if putRes.Campaign.MessageCursor != 0 {
		t.Fatalf("expected MessageCursor reset to 0, got %d", putRes.Campaign.MessageCursor)
	}
}

func TestAIModeAutoReplyConfig(t *testing.T) {
	tmp := t.TempDir()
	cryptoMgr, err := NewCryptoManager(tmp)
	if err != nil {
		t.Fatalf("NewCryptoManager: %v", err)
	}
	store := &Store{
		dbPath: filepath.Join(tmp, "db.json"),
	}
	now := time.Now().UTC()
	premUser := User{
		ID:        "prem-1",
		Email:     "prem@example.com",
		Name:      "Prem",
		Role:      "user",
		Plan:      "PREMIUM",
		ExpiresAt: now.Add(14 * 24 * time.Hour).Format(time.RFC3339),
		CreatedAt: now.Format(time.RFC3339),
	}
	acc := DiscordAccount{
		ID:        "acc-ai-1",
		UserID:    premUser.ID,
		DiscordID: "1234567890",
		Username:  "trader",
		Status:    "active",
		AddedAt:   now.Format(time.RFC3339),
	}
	if err := store.Update(func(db *Database) {
		db.Users = []User{premUser}
		db.Accounts = []DiscordAccount{acc}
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
	tok, _ := cryptoMgr.SignToken(premUser.ID, "127.0.0.1", 24*time.Hour)

	stopTrue := true
	rPut := doReq(h, http.MethodPut, "/api/accounts/acc-ai-1/auto-reply", tok, map[string]any{
		"enabled":     true,
		"mode":        "ai",
		"aiPrompt":    "Be chill and take jokes casually until I reply",
		"message":     "be right back!",
		"cooldownMin": 15,
		"maxTurns":    10,
		"stopOnOwner": stopTrue,
	})
	if rPut.Code != http.StatusOK {
		t.Fatalf("expected 200 saving AI auto-reply, got %d (%s)", rPut.Code, rPut.Body.String())
	}

	cfg, ok := srv.engine.getAutoReplyConfigForAccount("acc-ai-1")
	if !ok || cfg.Mode != "ai" || cfg.MaxTurns != 10 || !cfg.StopOnOwner {
		t.Fatalf("unexpected AI config: ok=%v cfg=%+v", ok, cfg)
	}
}
