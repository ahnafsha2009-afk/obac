import QRCode from 'qrcode';
import type { NafEventConfig, NafRegistration } from '../types/naf';

const SHEETS_BASE = 'https://sheets.googleapis.com/v4/spreadsheets';
const GMAIL_SEND_URL = 'https://gmail.googleapis.com/gmail/v1/users/me/messages/send';

const SHEET_HEADERS = [
  'Ticket ID',
  'Name',
  'Email',
  'Phone',
  'Institute',
  'Class',
  'Segment',
  'Status',
  'Verified',
  'Mail Status',
  'Registered At',
  'Day 1 Entry',
  'Day 2 Entry',
  'Goodies',
];

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function toBase64Url(input: string): string {
  const bytes = new TextEncoder().encode(input);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function sanitizeSheetCell(v: unknown): string {
  const str = String(v ?? '');
  if (/^[=+\-@\t\r]/.test(str)) return `'${str}`;
  return str;
}

export async function getSpreadsheetFirstTab(
  accessToken: string,
  spreadsheetId: string
): Promise<{ tabName: string; sheetId: number; title: string }> {
  const res = await fetch(
    `${SHEETS_BASE}/${encodeURIComponent(spreadsheetId)}?fields=properties.title,sheets.properties(sheetId,title)`,
    { headers: { Authorization: `Bearer ${accessToken}` } }
  );
  if (res.status === 401) throw new Error('AUTH_EXPIRED');
  const json = await res.json();
  if (!res.ok) throw new Error(json?.error?.message || 'Could not access Google Sheet.');
  const first = json?.sheets?.[0]?.properties;
  if (!first?.title) throw new Error('Spreadsheet has no visible tabs.');
  return {
    tabName: String(first.title),
    sheetId: Number(first.sheetId || 0),
    title: String(json?.properties?.title || 'NAF 2027 Sheet'),
  };
}

export async function createNafSpreadsheet(
  accessToken: string,
  title: string
): Promise<{ spreadsheetId: string; tabName: string; spreadsheetUrl: string }> {
  const tabName = 'Registrations';
  const createRes = await fetch(SHEETS_BASE, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      properties: { title },
      sheets: [
        {
          properties: {
            title: tabName,
            gridProperties: { rowCount: 500, columnCount: SHEET_HEADERS.length, frozenRowCount: 1 },
          },
        },
      ],
    }),
  });
  if (createRes.status === 401) throw new Error('AUTH_EXPIRED');
  const created = await createRes.json();
  if (!createRes.ok) {
    throw new Error(created?.error?.message || 'Failed to create Google Sheet.');
  }
  const spreadsheetId = String(created.spreadsheetId);
  const sheetId = Number(created.sheets?.[0]?.properties?.sheetId || 0);

  // Add header row
  await fetch(
    `${SHEETS_BASE}/${encodeURIComponent(spreadsheetId)}/values/${encodeURIComponent(`${tabName}!A1:N1`)}?valueInputOption=RAW`,
    {
      method: 'PUT',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ values: [SHEET_HEADERS] }),
    }
  );

  // Format maroon/gold header row and add real checkbox validation on column I (Verified)
  await fetch(`${SHEETS_BASE}/${encodeURIComponent(spreadsheetId)}:batchUpdate`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      requests: [
        {
          repeatCell: {
            range: { sheetId, startRowIndex: 0, endRowIndex: 1, startColumnIndex: 0, endColumnIndex: SHEET_HEADERS.length },
            cell: {
              userEnteredFormat: {
                backgroundColor: { red: 0.29, green: 0.0, blue: 0.14 },
                textFormat: { bold: true, foregroundColor: { red: 0.96, green: 0.77, blue: 0.39 } },
              },
            },
            fields: 'userEnteredFormat(backgroundColor,textFormat)',
          },
        },
        {
          setDataValidation: {
            range: { sheetId, startRowIndex: 1, endRowIndex: 500, startColumnIndex: 8, endColumnIndex: 9 },
            rule: {
              condition: { type: 'BOOLEAN' },
              strict: false,
              showCustomUi: true,
            },
          },
        },
      ],
    }),
  });

  return {
    spreadsheetId,
    tabName,
    spreadsheetUrl: String(created.spreadsheetUrl || `https://docs.google.com/spreadsheets/d/${spreadsheetId}`),
  };
}

export async function readSheetRows(
  accessToken: string,
  spreadsheetId: string,
  tabName: string
): Promise<string[][]> {
  const range = `${tabName}!A1:N1000`;
  const res = await fetch(
    `${SHEETS_BASE}/${encodeURIComponent(spreadsheetId)}/values/${encodeURIComponent(range)}`,
    { headers: { Authorization: `Bearer ${accessToken}` } }
  );
  if (res.status === 401) throw new Error('AUTH_EXPIRED');
  const json = await res.json();
  if (!res.ok) throw new Error(json?.error?.message || 'Could not read Google Sheet.');
  return Array.isArray(json.values) ? (json.values as string[][]) : [];
}

export async function syncRegistrationsToSheet(
  accessToken: string,
  spreadsheetId: string,
  tabName: string,
  registrations: NafRegistration[]
): Promise<{ syncedCount: number }> {
  const existingRows = await readSheetRows(accessToken, spreadsheetId, tabName);
  const existingVerifiedMap = new Map<string, boolean>();
  for (let i = 1; i < existingRows.length; i++) {
    const row = existingRows[i];
    const tid = String(row?.[0] || '').trim().toUpperCase();
    const ver = String(row?.[8] || '').trim().toUpperCase();
    if (tid && (ver === 'TRUE' || ver === 'YES' || ver === 'VERIFIED' || ver === '1')) {
      existingVerifiedMap.set(tid, true);
    }
  }

  const values: (string | boolean)[][] = [
    SHEET_HEADERS,
    ...registrations.map((r) => {
      const goodiesSummary = Object.entries(r.goodies || {})
        .map(([k, v]) => `${k} (${new Date(v.givenAt).toLocaleString()})`)
        .join('; ');
      const verifiedChecked = r.status === 'verified' || Boolean(existingVerifiedMap.get(r.ticketId));
      return [
        sanitizeSheetCell(r.ticketId),
        sanitizeSheetCell(r.name),
        sanitizeSheetCell(r.email),
        sanitizeSheetCell(r.phone),
        sanitizeSheetCell(r.institute),
        sanitizeSheetCell(r.className),
        sanitizeSheetCell(r.segment),
        sanitizeSheetCell(r.status),
        verifiedChecked,
        sanitizeSheetCell(r.mailStatus),
        sanitizeSheetCell(new Date(r.createdAt).toLocaleString()),
        sanitizeSheetCell(r.day1EnteredAt ? `${new Date(r.day1EnteredAt).toLocaleString()} (${r.day1ScannedBy || ''})` : ''),
        sanitizeSheetCell(r.day2EnteredAt ? `${new Date(r.day2EnteredAt).toLocaleString()} (${r.day2ScannedBy || ''})` : ''),
        sanitizeSheetCell(goodiesSummary),
      ];
    }),
  ];

  // Ensure checkbox validation stays applied after update
  const range = `${tabName}!A1:N${Math.max(1, values.length)}`;
  const res = await fetch(
    `${SHEETS_BASE}/${encodeURIComponent(spreadsheetId)}/values/${encodeURIComponent(range)}?valueInputOption=USER_ENTERED`,
    {
      method: 'PUT',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ values }),
    }
  );
  if (res.status === 401) throw new Error('AUTH_EXPIRED');
  const json = await res.json();
  if (!res.ok) throw new Error(json?.error?.message || 'Failed writing to Google Sheet.');
  return { syncedCount: registrations.length };
}

export async function readVerifiedIdsFromSheet(
  accessToken: string,
  spreadsheetId: string,
  tabName: string
): Promise<string[]> {
  const rows = await readSheetRows(accessToken, spreadsheetId, tabName);
  const verified: string[] = [];
  for (let i = 1; i < rows.length; i++) {
    const row = rows[i];
    const tid = String(row?.[0] || '').trim().toUpperCase();
    const ver = String(row?.[8] || '').trim().toUpperCase();
    if (tid && (ver === 'TRUE' || ver === 'YES' || ver === 'VERIFIED' || ver === '1')) {
      verified.push(tid);
    }
  }
  return verified;
}

export async function sendNafTicketEmail(
  accessToken: string,
  reg: NafRegistration & { qrSecret?: string },
  config: NafEventConfig
): Promise<void> {
  const secret = reg.qrSecret || '';
  const qrPayload = `NAF27:${reg.ticketId}:${secret}`;
  const qrDataUrl = await QRCode.toDataURL(qrPayload, {
    width: 320,
    margin: 2,
    color: { dark: '#2E0020', light: '#FFFFFF' },
  });
  const qrBase64 = qrDataUrl.split(',')[1] || '';

  const ticketUrl = `${window.location.origin}/#/naf-ticket?id=${encodeURIComponent(reg.ticketId)}&code=${encodeURIComponent(secret)}`;
  const subject = config.emailSubject || `Your Ticket — ${config.title}`;

  const html = `
<!doctype html>
<html>
<body style="margin:0;padding:24px;background:#1A0012;font-family:Poppins,Arial,sans-serif;color:#FFFFFF;">
  <div style="max-width:560px;margin:0 auto;border-radius:20px;overflow:hidden;border:2px solid #D9A441;background:linear-gradient(155deg,#2E0020 0%,#4A0024 55%,#85062A 100%);">
    <div style="padding:28px 28px 18px;text-align:center;border-bottom:1px solid rgba(245,197,99,0.28);">
      <div style="font-size:11px;letter-spacing:2px;text-transform:uppercase;color:#F5C563;font-weight:700;">${escapeHtml(config.editionLabel)}</div>
      <h1 style="margin:8px 0 6px;font-size:24px;line-height:1.2;color:#FFFFFF;">${escapeHtml(config.title)}</h1>
      <p style="margin:0;font-size:13px;color:#F5DCE4;">${escapeHtml(config.dateLabel)} &bull; ${escapeHtml(config.venueLabel)}</p>
    </div>
    <div style="padding:24px 28px;">
      <p style="margin:0 0 16px;font-size:14px;line-height:1.65;color:#FBEAF0;">
        Dear <strong style="color:#F5C563;">${escapeHtml(reg.name)}</strong>,<br/><br/>
        ${escapeHtml(config.emailIntro)}
      </p>
      <table style="width:100%;border-collapse:collapse;margin:18px 0;background:rgba(0,0,0,0.28);border-radius:12px;">
        <tr><td style="padding:10px 14px;font-size:12px;color:#F5C563;">Ticket ID</td><td style="padding:10px 14px;font-size:13px;font-weight:700;color:#FFFFFF;font-family:monospace;">${escapeHtml(reg.ticketId)}</td></tr>
        <tr><td style="padding:10px 14px;font-size:12px;color:#F5C563;">Institute</td><td style="padding:10px 14px;font-size:13px;color:#FFFFFF;">${escapeHtml(reg.institute || '—')}</td></tr>
        <tr><td style="padding:10px 14px;font-size:12px;color:#F5C563;">Segment</td><td style="padding:10px 14px;font-size:13px;color:#FFFFFF;">${escapeHtml(reg.segment)}${reg.segmentCategory ? ` (${reg.segmentCategory === 'outdoor' ? 'Outdoor' : 'Indoor'})` : ''}</td></tr>
        ${typeof reg.fee === 'number' ? `<tr><td style="padding:10px 14px;font-size:12px;color:#F5C563;">Registration Fee</td><td style="padding:10px 14px;font-size:13px;font-weight:700;color:#FDE68A;">${reg.fee > 0 ? `&#2547;${reg.fee}` : 'Free'}</td></tr>` : ''}
      </table>
      <div style="text-align:center;margin:22px 0;">
        <div style="display:inline-block;padding:12px;background:#FFFFFF;border-radius:14px;border:2px solid #F5C563;">
          <img src="cid:nafqrcode" alt="Ticket QR Code" width="180" height="180" style="display:block;"/>
        </div>
        <p style="margin:10px 0 0;font-size:11px;color:#F5DCE4;">Show this QR code at the Notre Dame College entry gate.</p>
      </div>
      <div style="text-align:center;margin:24px 0 8px;">
        <a href="${escapeHtml(ticketUrl)}" style="display:inline-block;padding:12px 24px;border-radius:10px;background:#F5C563;color:#2E0020;font-weight:700;text-decoration:none;font-size:13px;">Open Printable Ticket &amp; PDF</a>
      </div>
    </div>
    <div style="padding:14px 28px;background:rgba(0,0,0,0.3);text-align:center;font-size:11px;color:#E5BAC8;">
      OBAC &bull; Notre Dame College Adventure Club, Dhaka
    </div>
  </div>
</body>
</html>`.trim();

  const boundary = `naf_boundary_${Date.now().toString(36)}`;
  const rawMime = [
    `To: ${reg.email}`,
    `Subject: =?UTF-8?B?${btoa(unescape(encodeURIComponent(subject)))}?=`,
    'MIME-Version: 1.0',
    `Content-Type: multipart/related; boundary="${boundary}"`,
    '',
    `--${boundary}`,
    'Content-Type: text/html; charset="UTF-8"',
    'Content-Transfer-Encoding: 7bit',
    '',
    html,
    '',
    `--${boundary}`,
    'Content-Type: image/png; name="naf-ticket-qr.png"',
    'Content-Transfer-Encoding: base64',
    'Content-ID: <nafqrcode>',
    'Content-Disposition: inline; filename="naf-ticket-qr.png"',
    '',
    qrBase64,
    '',
    `--${boundary}--`,
  ].join('\r\n');

  const res = await fetch(GMAIL_SEND_URL, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ raw: toBase64Url(rawMime) }),
  });
  if (res.status === 401) throw new Error('AUTH_EXPIRED');
  const json = await res.json();
  if (!res.ok) throw new Error(json?.error?.message || 'Gmail API failed to send email.');
}
