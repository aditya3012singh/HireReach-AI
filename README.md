# HireReach AI

Personal job-outreach automation platform for Aditya Singh: AI-powered LaTeX resume tailoring, recruiter email discovery, LinkedIn post/Easy Apply intake via Chrome extension, and 1-click Gmail sending with PDF attachments.

---

## Key Features

- **Outreach Studio**: Tailors [`resume.tex`](./resume.tex) per Job Description, compiles a PDF, matches recruiter/peer emails, and drafts concise cold outreach emails ready to send via Gmail SMTP (`Send via Gmail`) or Gmail web (`Draft in Gmail`).
- **Job Feed & Hiring Post Parser**: Pulls newest jobs from public Greenhouse, Lever, and Remotive feeds (`24h / 3d / 7d` freshness filter) and parses raw LinkedIn/X hiring posts.
- **Chrome / Edge Extension** ([`chrome-extension/`](./chrome-extension)): Auto-detects LinkedIn Easy Apply submissions, extracts the **"Meet the hiring team"** recruiter name, and sends job/post details straight to HireReach AI.
- **Sent Tracker & 4-Day Follow-Ups**: Tracks sent applications and drafts follow-ups in one click.

---

## Local Development

1. Copy `.env.example` to `.env.local` and fill in your keys:
   ```env
   GEMINI_API_KEY=your_gemini_api_key
   GMAIL_USER=aditya3012singh@gmail.com
   GMAIL_APP_PASSWORD=your_16_char_gmail_app_password
   HUNTER_API_KEY=optional_hunter_key
   ```
2. Start the server:
   ```bash
   npm run dev
   ```
3. Open `http://localhost:3000`.

---

## Deployment Guide

### Security First (Required for Public URLs)
Always set `APP_ACCESS_PASSWORD` (and optionally `APP_AUTH_SECRET`) in your hosting provider's Environment Variables before deploying publicly so strangers cannot access your resume or Gmail SMTP:
```env
APP_ACCESS_PASSWORD=your_strong_passcode
APP_AUTH_SECRET=any_random_32_char_string
```

### Option A: Deploy to Vercel (Fastest)
1. Push this repository to a **private GitHub repo** (`.gitignore` already excludes `.env*`, `/data/`, and `/generated-resumes/`).
2. Import the repo in **Vercel**:
   - Build Command: `npm run build`
   - Output Directory: `.next`
3. Add all environment variables (`GEMINI_API_KEY`, `GMAIL_USER`, `GMAIL_APP_PASSWORD`, `HUNTER_API_KEY`, `APP_ACCESS_PASSWORD`, `APP_AUTH_SECRET`, plus `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN` for persistent storage).
4. Deploy!
   - When `UPSTASH_REDIS_REST_URL` + `UPSTASH_REDIS_REST_TOKEN` are set (free at [console.upstash.com](https://console.upstash.com)), `Sent Tracker`, `Saved Queue`, `Master LaTeX` edits, and extension intakes persist permanently across Vercel cold starts and redeploys.
   - Without Upstash Redis, Vercel falls back to `/tmp` (ephemeral per container), while tailored PDFs still attach via base64.

### Option B: Deploy to Railway / Render / VPS (Persistent `Sent Tracker`)
For persistent `data/applications.json` and `data/jobs.json` across restarts, deploy on a Node host with a persistent disk (e.g. **Railway** or **Render**):
- Build Command: `npm run build`
- Start Command: `npm run start`
- Healthcheck Path: `/api/health`
- Add the same environment variables above.

### Connect the Chrome Extension to Your Deployed URL
1. Open the **HireReach AI** extension popup in Chrome/Edge.
2. Click the **⚙** icon in the top-right of the popup.
3. Set **HireReach AI Server URL** to your deployed `https://...` URL and enter your `APP_ACCESS_PASSWORD` if enabled.
4. Click **Save Server Settings**.
