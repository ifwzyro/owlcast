package handler

import (
	"bytes"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"path/filepath"
	"testing"
	"time"
)

func newTestServer(t *testing.T) (*Server, string, string, string) {
	t.Helper()
	tmp := t.TempDir()
	cryptoMgr, err := NewCryptoManager(tmp)
	if err != nil {
		t.Fatalf("NewCryptoManager: %v", err)
	}
	store := &Store{
		dbPath: filepath.Join(tmp, "db.json"),
	}
	admin := User{
		ID:        "admin-1",
		Email:     AdminEmail,
		Name:      "Admin",
		Role:      "admin",
		Plan:      "PREMIUM",
		CreatedAt: time.Now().UTC().Format(time.RFC3339),
	}
	userA := User{
		ID:              "user-a",
		Email:           "alice@example.com",
		Name:            "Alice",
		DiscordID:       "111111111111111111",
		DiscordUsername: "alice_dev",
		Provider:        "discord",
		Role:            "user",
		Plan:            "PENDING",
		CreatedAt:       time.Now().UTC().Format(time.RFC3339),
	}
	userB := User{
		ID:              "user-b",
		Email:           "bob@example.com",
		Name:            "Bob",
		DiscordID:       "222222222222222222",
		DiscordUsername: "bob_dev",
		Provider:        "discord",
		Role:            "user",
		Plan:            "INVITED",
		CreatedAt:       time.Now().UTC().Format(time.RFC3339),
	}
	if err := store.Update(func(db *Database) {
		db.Users = []User{admin, userA, userB}
	}); err != nil {
		t.Fatalf("seed users: %v", err)
	}

	srv := &Server{
		store:         store,
		crypto:        cryptoMgr,
		engine:        NewSenderEngine(store, cryptoMgr),
		globalLimiter: NewRateLimiter(1000, 1000),
		authLimiter:   NewRateLimiter(1000, 1000),
	}
	adminTok, err := cryptoMgr.SignToken(admin.ID, "", 24*time.Hour)
	if err != nil {
		t.Fatalf("sign admin: %v", err)
	}
	tokA, err := cryptoMgr.SignToken(userA.ID, "127.0.0.1", 24*time.Hour)
	if err != nil {
		t.Fatalf("sign userA: %v", err)
	}
	tokB, err := cryptoMgr.SignToken(userB.ID, "127.0.0.1", 24*time.Hour)
	if err != nil {
		t.Fatalf("sign userB: %v", err)
	}
	return srv, adminTok, tokA, tokB
}

func doReq(h http.Handler, method, path, token string, body any) *httptest.ResponseRecorder {
	var buf bytes.Buffer
	if body != nil {
		_ = json.NewEncoder(&buf).Encode(body)
	}
	req := httptest.NewRequest(method, path, &buf)
	req.RemoteAddr = "127.0.0.1:12345"
	if body != nil {
		req.Header.Set("Content-Type", "application/json")
	}
	if token != "" {
		req.Header.Set("Authorization", "Bearer "+token)
	}
	rec := httptest.NewRecorder()
	h.ServeHTTP(rec, req)
	return rec
}

func TestTicketSystemEndToEnd(t *testing.T) {
	srv, adminTok, tokA, tokB := newTestServer(t)
	h := srv.Router(false)

	// 1. User A creates an Access Request ticket
	rec := doReq(h, http.MethodPost, "/api/tickets", tokA, map[string]string{
		"email":    "alice@example.com",
		"subject":  "Requesting Access",
		"category": "access",
		"message":  "Please approve my Discord account",
	})
	if rec.Code != http.StatusCreated {
		t.Fatalf("create access ticket: got %d (%s)", rec.Code, rec.Body.String())
	}
	var createRes struct {
		Ticket Ticket `json:"ticket"`
	}
	_ = json.Unmarshal(rec.Body.Bytes(), &createRes)
	accessTicketID := createRes.Ticket.ID
	if accessTicketID == "" || createRes.Ticket.UserID != "user-a" || createRes.Ticket.Status != "open" {
		t.Fatalf("unexpected created ticket: %+v", createRes.Ticket)
	}

	// 2. Duplicate open access ticket by User A must be rejected with 409
	recDup := doReq(h, http.MethodPost, "/api/tickets", tokA, map[string]string{
		"email":    "alice@example.com",
		"subject":  "Second Access Request",
		"category": "access",
		"message":  "Duplicate attempt",
	})
	if recDup.Code != http.StatusConflict {
		t.Fatalf("expected 409 on duplicate open access ticket, got %d", recDup.Code)
	}

	// 3. User A sees their ticket via /api/my/tickets; User B does NOT see User A's ticket
	recMyA := doReq(h, http.MethodGet, "/api/my/tickets", tokA, nil)
	if recMyA.Code != http.StatusOK {
		t.Fatalf("my tickets A: %d", recMyA.Code)
	}
	var myARes struct {
		Tickets []Ticket `json:"tickets"`
	}
	_ = json.Unmarshal(recMyA.Body.Bytes(), &myARes)
	if len(myARes.Tickets) != 1 || myARes.Tickets[0].ID != accessTicketID {
		t.Fatalf("expected 1 ticket for A, got %+v", myARes.Tickets)
	}

	recMyB := doReq(h, http.MethodGet, "/api/my/tickets", tokB, nil)
	var myBRes struct {
		Tickets []Ticket `json:"tickets"`
	}
	_ = json.Unmarshal(recMyB.Body.Bytes(), &myBRes)
	if len(myBRes.Tickets) != 0 {
		t.Fatalf("expected 0 tickets for B, got %+v", myBRes.Tickets)
	}

	// 4. Security: User B cannot query A's email or reply to A's ticket, nor access admin endpoints
	if r := doReq(h, http.MethodGet, "/api/tickets/by-email?email=alice@example.com", tokB, nil); r.Code != http.StatusForbidden {
		t.Fatalf("expected 403 for cross-user by-email, got %d", r.Code)
	}
	if r := doReq(h, http.MethodPost, "/api/my/tickets/"+accessTicketID+"/reply", tokB, map[string]string{"message": "hijack"}); r.Code != http.StatusForbidden {
		t.Fatalf("expected 403 for cross-user reply, got %d", r.Code)
	}
	if r := doReq(h, http.MethodGet, "/api/admin/tickets", tokA, nil); r.Code != http.StatusForbidden {
		t.Fatalf("expected 403 for non-admin /api/admin/tickets, got %d", r.Code)
	}
	if r := doReq(h, http.MethodPatch, "/api/admin/tickets/"+accessTicketID, tokA, map[string]any{"action": "grant_access", "plan": "PREMIUM"}); r.Code != http.StatusForbidden {
		t.Fatalf("expected 403 for non-admin grant_access, got %d", r.Code)
	}

	// 5. Admin lists tickets & checks dynamic stats
	recAdminList := doReq(h, http.MethodGet, "/api/admin/tickets", adminTok, nil)
	if recAdminList.Code != http.StatusOK {
		t.Fatalf("admin list tickets: %d", recAdminList.Code)
	}
	var adminListRes struct {
		Tickets []Ticket       `json:"tickets"`
		Stats   map[string]int `json:"stats"`
	}
	_ = json.Unmarshal(recAdminList.Body.Bytes(), &adminListRes)
	if adminListRes.Stats["open"] != 1 || adminListRes.Stats["total"] != 1 {
		t.Fatalf("unexpected admin ticket stats: %+v", adminListRes.Stats)
	}

	// 6. Admin replies -> Client sees reply
	recReply := doReq(h, http.MethodPatch, "/api/admin/tickets/"+accessTicketID, adminTok, map[string]any{
		"action": "reply",
		"reply":  "Checking your Discord profile now.",
	})
	if recReply.Code != http.StatusOK {
		t.Fatalf("admin reply: %d (%s)", recReply.Code, recReply.Body.String())
	}

	// 7. Admin approves access (PREMIUM, 14 days, 0 limit) -> no password generated, User A unlocked!
	recApprove := doReq(h, http.MethodPatch, "/api/admin/tickets/"+accessTicketID, adminTok, map[string]any{
		"action":       "grant_access",
		"plan":         "PREMIUM",
		"durationDays": 14,
		"dailyLimit":   0,
		"reply":        "Welcome to Premium!",
	})
	if recApprove.Code != http.StatusOK {
		t.Fatalf("admin approve: %d (%s)", recApprove.Code, recApprove.Body.String())
	}
	var approveRes struct {
		Ticket            Ticket     `json:"ticket"`
		User              PublicUser `json:"user"`
		GeneratedPassword string     `json:"generatedPassword"`
	}
	_ = json.Unmarshal(recApprove.Body.Bytes(), &approveRes)
	if approveRes.GeneratedPassword != "" {
		t.Fatalf("expected no generated password for Discord user, got %q", approveRes.GeneratedPassword)
	}
	if approveRes.Ticket.Status != "approved" || approveRes.Ticket.ApprovedPlan != "PREMIUM" || approveRes.Ticket.ApprovedDays != 14 {
		t.Fatalf("unexpected approved ticket: %+v", approveRes.Ticket)
	}
	if approveRes.User.Plan != "PREMIUM" {
		t.Fatalf("expected user A plan PREMIUM, got %q", approveRes.User.Plan)
	}

	// 8. Duplicate approval on same ticket must fail!
	recDupApprove := doReq(h, http.MethodPatch, "/api/admin/tickets/"+accessTicketID, adminTok, map[string]any{
		"action":       "grant_access",
		"plan":         "INVITED",
		"durationDays": 7,
	})
	if recDupApprove.Code != http.StatusBadRequest {
		t.Fatalf("expected 400 on duplicate approval, got %d", recDupApprove.Code)
	}

	// 9. User A can now access approved dashboard endpoint!
	recDash := doReq(h, http.MethodGet, "/api/dashboard", tokA, nil)
	if recDash.Code != http.StatusOK {
		t.Fatalf("expected approved User A to access /api/dashboard, got %d (%s)", recDash.Code, recDash.Body.String())
	}

	// 10. General support workflow: create -> admin reply -> client reply -> close -> block reply -> reopen
	recSup := doReq(h, http.MethodPost, "/api/tickets", tokA, map[string]string{
		"email":    "alice@example.com",
		"subject":  "Webhook question",
		"category": "support",
		"message":  "How do I test DM logging?",
	})
	if recSup.Code != http.StatusCreated {
		t.Fatalf("create support ticket: %d", recSup.Code)
	}
	var supRes struct {
		Ticket Ticket `json:"ticket"`
	}
	_ = json.Unmarshal(recSup.Body.Bytes(), &supRes)
	supID := supRes.Ticket.ID

	if r := doReq(h, http.MethodPatch, "/api/admin/tickets/"+supID, adminTok, map[string]any{"action": "reply", "reply": "Paste your webhook URL in Edit Campaign."}); r.Code != http.StatusOK {
		t.Fatalf("admin reply support: %d", r.Code)
	}
	if r := doReq(h, http.MethodPost, "/api/my/tickets/"+supID+"/reply", tokA, map[string]string{"message": "Got it, thanks!"}); r.Code != http.StatusOK {
		t.Fatalf("client reply support: %d (%s)", r.Code, r.Body.String())
	}
	if r := doReq(h, http.MethodPatch, "/api/admin/tickets/"+supID, adminTok, map[string]any{"action": "close"}); r.Code != http.StatusOK {
		t.Fatalf("admin close support: %d", r.Code)
	}
	if r := doReq(h, http.MethodPost, "/api/my/tickets/"+supID+"/reply", tokA, map[string]string{"message": "Reply after close"}); r.Code != http.StatusBadRequest {
		t.Fatalf("expected 400 when replying to closed ticket, got %d", r.Code)
	}
	if r := doReq(h, http.MethodPatch, "/api/admin/tickets/"+supID, adminTok, map[string]any{"action": "reopen"}); r.Code != http.StatusOK {
		t.Fatalf("admin reopen support: %d", r.Code)
	}
}
