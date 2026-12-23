# NAF 2027 (Phase 1) — Simple Setup Guide

Follow these steps once to connect your Admin passwords, Google Sign-In, Google Sheet, Drive folder (`NAF Lensation`), and automatic congratulations emails.

## 1. Set Server Secrets
Open your project **Secrets** (environment variables) and add:
- `ADMIN_PASS_1` — First Admin Panel password
- `ADMIN_PASS_2` — Second Admin Panel password
- `APPS_SCRIPT_WEBHOOK_SECRET` — A long random secret (for example, 32+ letters/numbers). You will paste the exact same secret into Google Apps Script below.
- `APPS_SCRIPT_WEBAPP_URL` — Leave empty until Step 2 finishes, then paste your Apps Script `/exec` URL here.

> After logging in, you can also change both Admin passwords anytime inside the Admin Panel (stored hashed).

## 2. Set Up Your Google Sheet & Apps Script
1. Create **one** new Google Sheet (e.g. `NAF 2027 Registrations`).
2. In that Sheet, click **Extensions → Apps Script**.
3. Delete any starter code, then copy and paste the full contents of **`google-apps-script/NAF2027_Code.gs`** (also available to copy/download inside **Admin Panel → NAF 2027 → Apps Script & Sheet**).
4. Click **Project Settings** (gear icon on the left) → **Script Properties → Add script property**:
   - `WEBHOOK_SECRET` = exact same secret as `APPS_SCRIPT_WEBHOOK_SECRET`
   - `SITE_WEBHOOK_URL` = `https://<your-app-url>/api/naf/webhook/sheet-status`
   - `DRIVE_FOLDER_NAME` = `NAF Lensation`
5. Click **Deploy → New deployment**:
   - Type: **Web app**
   - Execute as: **Me**
   - Who has access: **Anyone**
   - Authorize when prompted, then copy the **Web app URL** (ends in `/exec`) and save it as `APPS_SCRIPT_WEBAPP_URL` in your server Secrets.
6. Set up the **Installable Trigger** (Triggers icon / clock on the left → **Add Trigger**):
   - Choose function: **`onStatusEdit`**
   - Event source: **From spreadsheet**
   - Event type: **On edit**
   - Save and approve permissions.
7. Reload the Google Sheet. You will see a new **`NAF 2027`** menu with **`Send pending`** and **`Resend selected`**.

> **How it works:** Each segment gets its own tab automatically with columns: Reg ID, Name, Email, Phone, Institute, Class, Amount, Payment Method, Sender Number, Transaction ID, File link, Status (dropdown: Pending, Verified, Rejected), Rejection Reason, Mail status, Ticket Link, Updated At. When you change Status to **Verified** (in either the Sheet or Admin Panel), both stay in sync, ONE unified QR ticket is created per participant, and they receive a congratulations email with the server-generated QR code embedded inline (never emailed twice). If Gmail hits its daily limit, it marks **Mail pending** so you can send the rest later via **`NAF 2027 → Send pending`**.

## 3. Set Up Supabase (Database & Google Sign-In)
1. Open your **Supabase Dashboard → SQL Editor → New Query**, paste the full contents of **`supabase/schema.sql`**, and click **Run**.
2. Go to **Project Settings → API Keys**, copy your **Secret key** (`sb_secret_...`), and add it to **AI Studio → Secrets** (or `.env` in VS Code) as `SUPABASE_SERVICE_ROLE_KEY`. *(Never commit or share this key.)*
3. Go to **Authentication → Providers → Facebook**, enable Facebook Login (add App ID & App Secret from Meta Developers and use callback URL `https://tauotvuiayrabwnyrxig.supabase.co/auth/v1/callback`), then under **Authentication → URL Configuration → Redirect URLs** add your app URLs (`ais-dev-...`, `ais-pre-...`, `http://localhost:3000`).

## 4. Test Data Included
Demo registrations are automatically loaded so you can test right away:
- **Tanvir Rahman** (`NAF27-TANVIR`) — Verified in **3 segments** (*Lensation*, *Obstacle Ground*, *Wall Magazine*) sharing **ONE unified QR ticket**.
- **Nusrat Jahan** — Verified and already checked in for Day 1 (test red `"Already Entered"` warning).
- **Arif Hossain** — Pending *Lensation* submission with a Google Drive link.
- **Samira Islam** — Pending *Tetris* registration.
- **Rafiqul Karim** — Rejected *Blitz Ball* registration.

You can restore missing demo rows anytime using **Restore Test Data** inside the Admin Panel.

## 5. Gate Scanner Quick Start
1. Open **Admin Panel → Scanner Access** (or **NAF 2027 → Scanner Access**), enter the volunteer's name, and generate 2 random single-use codes.
2. On the gate volunteer's phone, open **`/scanner`** and enter both codes. The device stays signed in until the codes expire or you click **Revoke**.
3. Scan a participant's QR code or search by Ticket ID (e.g. `NAF27-TANVIR`):
   - **Green**: Valid — shows Name, Institute, and all verified segments. Tap **Confirm Entry** → **Done**.
   - **Red ("Already Entered")**: Shows exact previous entry time.
   - **Red ("Invalid")**: Unverified or fake ticket.
   - **Offline**: Shows red warning and blocks confirmation (never shows "Done" offline).
4. Revoke any scanner device immediately from the Admin Panel if needed.

## 6. Database & Security Note
All private NAF tables (`naf_settings`, `naf_registrations`, `naf_tickets`, `naf_scanner_passes`, `naf_audit_logs`, `naf_files`) have **Row Level Security (RLS) enabled with zero browser access policies** — only the server (using `SUPABASE_SERVICE_ROLE_KEY`) can read or write them. A partial unique index strictly blocks duplicate Transaction IDs across active registrations. Public club tables (`site_content`, `pages`, `gallery`, `activities`) allow public reads and admin-only writes. When `SUPABASE_SERVICE_ROLE_KEY` is not yet configured, the server safely stores data in `data/naf-store.json` so the app stays online without interruption.
