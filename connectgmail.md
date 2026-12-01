# Connecting Gmail Login to Owlcast

Owlcast supports two real authentication methods in its Go backend:

1. **Gmail + Password** (works immediately out of the box—no Google Cloud setup required)
2. **Continue with Google (OAuth 2.0)** (one-click Google Sign-In)

---

## Option 1: Gmail + Password (Instant)

1. Open Owlcast and click **Create Account**.
2. Enter your **Gmail address**, an optional **Wizard / Display Name**, and a **Password** (minimum 8 characters).
3. Click **Create Owlcast Account**.
   - Passwords are salted and hashed with iterated HMAC-SHA256 (`100,000` rounds).
   - Sessions are signed with HMAC-SHA256 tokens.
   - Discord tokens are encrypted at rest using **AES-256-GCM**.

---

## Option 2: Real "Continue with Google" OAuth 2.0

To enable the **Continue with Google** button for your local machine or Vercel deployment:

### Step 1: Create Google OAuth Credentials
1. Go to [Google Cloud Console](https://console.cloud.google.com/).
2. Create a new project (e.g., `Owlcast`) or select an existing one.
3. Navigate to **APIs & Services → OAuth consent screen**:
   - Choose **External**, fill in App name (`Owlcast`), User support email, and Developer contact email.
   - Add scopes: `openid`, `email`, `profile`.
   - While in Testing mode, add your Gmail address under **Test users** (or publish the app for any Gmail user).
4. Navigate to **APIs & Services → Credentials → Create Credentials → OAuth client ID**:
   - Application type: **Web application**
   - Name: `Owlcast Web`
   - **Authorized JavaScript origins**:
     - Local: `http://localhost:3001` (and `http://localhost:5173` if using Vite dev)
     - Vercel: `https://your-project.vercel.app`
   - **Authorized redirect URIs**:
     - Local: `http://localhost:3001/api/auth/google/callback`
     - Vercel: `https://your-project.vercel.app/api/auth/google/callback`
5. Copy your **Client ID** and **Client Secret**.

---

### Step 2: Set Environment Variables

#### On Local Windows (PowerShell)
```powershell
$env:GOOGLE_CLIENT_ID="your-client-id.apps.googleusercontent.com"
$env:GOOGLE_CLIENT_SECRET="your-client-secret"
$env:OWLCAST_SECRET_KEY="<64-hex-characters>" # optional; auto-generated in data/secret.key locally
.\owlcast.exe
```

#### On Vercel
1. Open your project in the **Vercel Dashboard → Settings → Environment Variables**.
2. Add:
   - `GOOGLE_CLIENT_ID` = your Google OAuth Client ID
   - `GOOGLE_CLIENT_SECRET` = your Google OAuth Client Secret
   - `OWLCAST_SECRET_KEY` = a 64-character hex string (32 random bytes) so sessions & AES-256-GCM encryption stay consistent across serverless cold starts.
     - Generate one in PowerShell:
       ```powershell
       -join ((1..32) | ForEach-Object { "{0:x2}" -f (Get-Random -Maximum 256) })
       ```
3. Redeploy your Vercel project.

Once `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` are set, the **Continue with Google** button automatically redirects through Google OAuth and signs the user into the Owlcast dashboard.

---

## Note on Vercel Serverless vs. 24/7 Continuous Sending
- **Frontend + Go API + Google OAuth** deploy directly to Vercel via `api/index.go` and `vercel.json`.
- Because Vercel serverless functions are stateless and time-limited per request, **24/7 continuous background campaign loops** and persistent local `data/db.json` storage require running the standalone Go binary (`owlcast.exe` or `go run ./cmd/owlcast`) on an always-on machine or VPS.
