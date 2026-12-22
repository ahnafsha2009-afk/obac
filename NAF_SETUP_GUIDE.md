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

> **How it works:** Each segment gets its own tab automatically with columns: Reg ID, Name, Email, Phone, Institute, Class, File link, Status (dropdown: Pending, Verified, Rejected), Mail status, Ticket Link, Updated At. When you change Status to **Verified**, the website updates immediately, creates ONE unified QR ticket per participant, and emails them the ticket link (never twice). If Gmail hits its daily limit, it marks **Mail pending** so you can send the rest later via **`NAF 2027 → Send pending`**.

## 3. Check Google Sign-In Authorized Domains
In **Firebase Console → Authentication → Settings → Authorized domains**, make sure your app's domain is listed so participants can sign in with Google before registering.

## 4. Test Data Included
Demo registrations are automatically loaded so you can test right away:
- **Tanvir Rahman** (`NAF27-TANVIR`) — Verified in **3 segments** (*Lensation*, *Obstacle Ground*, *Wall Magazine*) sharing **ONE unified QR ticket**.
- **Nusrat Jahan** — Verified and already checked in for Day 1 (test red `"Already Entered"` warning).
- **Arif Hossain** — Pending *Lensation* submission with a Google Drive link.
- **Samira Islam** — Pending *Tetris* registration.
- **Rafiqul Karim** — Rejected *Blitz Ball* registration.

You can restore missing demo rows anytime using **Restore Test Data** inside the Admin Panel.

## 5. Gate Scanner Quick Start
1. Open **Admin Panel → NAF 2027 → Scanner Codes** and generate 2 random single-use codes.
2. On the gate volunteer's phone, open **`/#/naf-scanner`** and enter both codes.
3. Scan a participant's QR code or search by Ticket ID (e.g. `NAF27-TANVIR`):
   - **Green**: Valid — shows Name, Institute, and all verified segments. Tap **Confirm Entry** → **Done**.
   - **Red ("Already Entered")**: Shows exact previous entry time.
   - **Red ("Invalid")**: Unverified or fake ticket.
   - **Offline**: Shows red warning and blocks confirmation (never shows "Done" offline).
4. Revoke any scanner device immediately from the Admin Panel if needed.

## 6. Database Note
Private NAF Firestore collections are locked (`allow read, write: if false;` in `firestore.rules`) so no browser client can ever read participant records directly. All private reads/writes currently go securely through the Node.js server store (`data/naf-store.json`) and verify participants with Google Sign-In tokens. Once you confirm your Firebase project (`naf-2027`) is user-owned with IAM/billing enabled, server-side Firestore storage can be connected directly.
