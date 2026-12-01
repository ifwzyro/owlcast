# Owlcast

Invite-only Discord channel campaign bench built with a **Go** backend (`internal/owlcast`, `cmd/owlcast`, `api/index.go`) and a **React + Vite** frontend.

---

## Features

- **Invite-Only Access (No Public Registration):** Only `altzyroop@gmail.com` can access the hidden `/banana` admin route to invite users, generate random 14-character passwords, reset passwords, bind IPs, or revoke access.
- **IP-Bound Sessions & Encryption:** HMAC-SHA256 session tokens are bound to the client IP; Discord tokens are encrypted at rest with **AES-256-GCM**.
- **DDoS & Bot Protection:** Per-IP token-bucket rate limiting (`180 req/min` global, `12 req/min` on `/api/auth/login`), strict security/CSP headers, and **Cloudflare Turnstile** CAPTCHA support.
- **Account-Safe Discord Engine:** Per-account Go mutex rate gates, randomized interval jitter (`±20%` default), typing simulation, proactive `X-RateLimit-Reset-After` pacing, automatic `429 Retry-After` backoff, and auto-pause on `401` or captcha challenges.
- **Pages:** Landing (`/`), Docs (`/docs`), FAQ (`/faq`), Login (`/login`), Dashboard (`/dashboard`), and hidden Admin Vault (`/banana`).

---

## 1. Publish to Vercel (Public Web App)

### Step 1: Push to GitHub
1. Create a new repository on GitHub (public or private).
2. In your project folder, run:
   ```powershell
   git init
   git add .
   git commit -m "Initial Owlcast release"
   git branch -M main
   git remote add origin https://github.com/<your-username>/<your-repo>.git
   git push -u origin main
   ```
   *(`.gitignore` already excludes `data/`, `node_modules/`, `dist/`, and `owlcast.exe` so your local secrets and tokens stay private.)*

### Step 2: Import into Vercel
1. Go to [vercel.com/new](https://vercel.com/new) and sign in with GitHub.
2. Select your repository. Vercel will automatically detect `vercel.json`:
   - **Framework:** Vite
   - **Build Command:** `vite build`
   - **Output Directory:** `dist`
   - **Go Serverless API:** `api/index.go`
3. Before clicking **Deploy**, open **Environment Variables** and add:

| Variable | Required | Description |
|---|---|---|
| `OWLCAST_SECRET_KEY` | **Yes (Vercel)** | 64-char hex string (32 random bytes) for AES-256-GCM & session signing. |
| `OWLCAST_ADMIN_PASSWORD` | **Yes (Vercel)** | Initial password for `altzyroop@gmail.com` on cold starts. |
| `ADMIN_BOUND_IP` | Optional | Lock `altzyroop@gmail.com` to a specific IPv4/IPv6 address. |
| `ADMIN_ALLOWED_IPS` | Optional | Comma-separated allowlist of IPs for admin login. |
| `TURNSTILE_SITE_KEY` | Optional | Cloudflare Turnstile Site Key (enables CAPTCHA on `/login`). |
| `TURNSTILE_SECRET_KEY` | Optional | Cloudflare Turnstile Secret Key. |

   Generate `OWLCAST_SECRET_KEY` in PowerShell:
   ```powershell
   -join ((1..32) | ForEach-Object { "{0:x2}" -f (Get-Random -Maximum 256) })
   ```
4. Click **Deploy**. Your site will be live at `https://<your-project>.vercel.app`.
5. To make it public on a custom domain, go to **Project Settings → Domains** and add your domain.

### Step 3: Access the Hidden Admin Panel
- Navigate directly to `https://<your-project>.vercel.app/banana` (or `http://localhost:3001/banana` locally).
- Sign in as `altzyroop@gmail.com` with your `OWLCAST_ADMIN_PASSWORD`.
- No link to `/banana` is shown anywhere in the navigation bar or UI.

---

## 2. Important: Vercel vs. 24/7 Free Hosting Options

Vercel serverless functions are **stateless** and have per-request execution limits:
- Vercel is ideal for hosting the **Landing Page, Docs, FAQ, Login, and API**.
- For **24/7 continuous background campaign sending** and persistent `data/db.json` storage, run the standalone Go binary (`cmd/owlcast`) on an always-on host.

### Free Always-On Hosting Options

| Provider | Free Tier Details | Best For |
|---|---|---|
| **Oracle Cloud Always Free** | Up to 4 ARM Ampere OCPUs + 24 GB RAM (or 2 AMD Micro VMs), persistent disk, no sleep. | **Best 24/7 free VPS** for `owlcast` binary + persistent `data/db.json`. |
| **Render (Free Web Service)** | 750 free hours/month, deploys Go directly from GitHub. | Quick Go deployment (note: free tier sleeps after 15m inactivity & disk is ephemeral). |
| **Fly.io** | Free allowance for small shared-CPU VMs (`fly launch`). | Fast Go container hosting close to Discord's US/EU edge. |
| **Google Cloud Free Tier** | 1 `e2-micro` VM/month in US regions + 30 GB disk. | Always-on Linux VM for `go run ./cmd/owlcast`. |
| **AWS Free Tier (12 months)** | `t2.micro` / `t3.micro` EC2 instance. | Always-on Go server for 12 months. |
| **Your Own PC + Cloudflare Tunnel** | Run `.\owlcast.exe` locally + `cloudflared tunnel --url http://localhost:3001`. | **100% free, zero cold starts, persistent local disk**, public HTTPS URL with Cloudflare DDoS protection. |

---

## 3. Run Locally

```powershell
npm install
npm run build
.\owlcast.exe
```

Open `http://localhost:3001` (or `http://localhost:3001/banana` for the admin vault).
