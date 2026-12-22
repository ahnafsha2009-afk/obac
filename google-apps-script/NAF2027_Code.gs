/**
 * 9th National Adventure Festival 2027 — Google Apps Script Bridge
 * Notre Dame College Adventure Club (NDCAC), Dhaka
 *
 * ONE Google Sheet with automatic per-segment tabs + Drive folder ("NAF Lensation")
 * + status webhook back to your website + one-time congratulations email with ticket link.
 *
 * SETUP (Script Properties -> Project Settings -> Script Properties):
 *   1. WEBHOOK_SECRET   : Exact same secret as APPS_SCRIPT_WEBHOOK_SECRET on your server
 *   2. SITE_WEBHOOK_URL : https://<your-app-domain>/api/naf/webhook/sheet-status
 *   3. DRIVE_FOLDER_NAME: NAF Lensation (optional, defaults to "NAF Lensation")
 *   4. EVENT_TITLE      : 9th National Adventure Festival 2027 (optional)
 *
 * INSTALLABLE TRIGGER (Triggers -> Add Trigger):
 *   - Function: onStatusEdit
 *   - Event source: From spreadsheet
 *   - Event type: On edit
 *
 * WEB APP DEPLOYMENT (Deploy -> New deployment -> Web app):
 *   - Execute as: Me
 *   - Who has access: Anyone
 *   - Copy the /exec URL into APPS_SCRIPT_WEBAPP_URL on your server
 */

var SHEET_HEADERS = [
  'Reg ID',
  'Name',
  'Email',
  'Phone',
  'Institute',
  'Class',
  'Amount',
  'Payment Method',
  'Sender Number',
  'Transaction ID',
  'File link',
  'Status',
  'Rejection Reason',
  'Mail status',
  'Ticket Link',
  'Updated At'
];

var COL_REG_ID = 1;
var COL_NAME = 2;
var COL_EMAIL = 3;
var COL_PHONE = 4;
var COL_INSTITUTE = 5;
var COL_CLASS = 6;
var COL_AMOUNT = 7;
var COL_PAYMENT_METHOD = 8;
var COL_SENDER_NUMBER = 9;
var COL_TXN_ID = 10;
var COL_FILE_LINK = 11;
var COL_STATUS = 12;
var COL_REJECTION_REASON = 13;
var COL_MAIL_STATUS = 14;
var COL_TICKET_LINK = 15;
var COL_UPDATED_AT = 16;

var STATUS_OPTIONS = ['Pending', 'Verified', 'Rejected'];

function getProp_(key, fallback) {
  var val = PropertiesService.getScriptProperties().getProperty(key);
  return val && String(val).trim() ? String(val).trim() : (fallback || '');
}

function jsonOut_(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

function safeEqual_(a, b) {
  var sa = String(a || '');
  var sb = String(b || '');
  if (!sa || !sb || sa.length !== sb.length) return false;
  var diff = 0;
  for (var i = 0; i < sa.length; i++) {
    diff |= sa.charCodeAt(i) ^ sb.charCodeAt(i);
  }
  return diff === 0;
}

function sanitizeSheetName_(raw) {
  var cleaned = String(raw || 'Segment')
    .replace(/[:\\\/\?\*\[\]]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return cleaned.slice(0, 95) || 'Segment';
}

function sanitizeCell_(val) {
  var s = String(val == null ? '' : val);
  // Protect Sheet from formula injection when writing user-supplied strings
  if (/^[=+\-@\t\r]/.test(s)) {
    return "'" + s;
  }
  return s;
}

/**
 * Custom menu inside Google Sheets.
 */
function onOpen() {
  SpreadsheetApp.getUi()
    .createMenu('NAF 2027')
    .addItem('Send pending', 'sendPendingEmails')
    .addItem('Resend selected', 'resendSelectedRow')
    .addSeparator()
    .addItem('Verify Setup Properties', 'checkSetupProperties')
    .addToUi();
}

function checkSetupProperties() {
  var ui = SpreadsheetApp.getUi();
  var secret = getProp_('WEBHOOK_SECRET');
  var siteUrl = getProp_('SITE_WEBHOOK_URL');
  var folderName = getProp_('DRIVE_FOLDER_NAME', 'NAF Lensation');
  var remaining = MailApp.getRemainingDailyQuota();
  ui.alert(
    'NAF 2027 Setup Check',
    'WEBHOOK_SECRET: ' + (secret ? 'Configured' : 'MISSING') + '\n' +
    'SITE_WEBHOOK_URL: ' + (siteUrl || 'MISSING') + '\n' +
    'DRIVE_FOLDER_NAME: ' + folderName + '\n' +
    'Daily email quota remaining: ' + remaining,
    ui.ButtonSet.OK
  );
}

/**
 * Ensure a segment tab exists with headers, Status dropdown, and styling.
 */
function getOrCreateSegmentSheet_(segmentName) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var tabName = sanitizeSheetName_(segmentName);
  var sheet = ss.getSheetByName(tabName);
  if (!sheet) {
    sheet = ss.insertSheet(tabName);
    sheet.getRange(1, 1, 1, SHEET_HEADERS.length).setValues([SHEET_HEADERS]);
    sheet.setFrozenRows(1);
    var headerRange = sheet.getRange(1, 1, 1, SHEET_HEADERS.length);
    headerRange
      .setBackground('#4A0024')
      .setFontColor('#F5C563')
      .setFontWeight('bold');
    // Pre-apply Status dropdown validation for first 1000 rows
    var rule = SpreadsheetApp.newDataValidation()
      .requireValueInList(STATUS_OPTIONS, true)
      .setAllowInvalid(false)
      .build();
    sheet.getRange(2, COL_STATUS, 1000, 1).setDataValidation(rule);
    sheet.autoResizeColumns(1, SHEET_HEADERS.length);
  }
  return sheet;
}

/**
 * Find or create the target Google Drive folder (default: "NAF Lensation").
 */
function getOrCreateUploadFolder_(folderName) {
  var name = folderName || getProp_('DRIVE_FOLDER_NAME', 'NAF Lensation');
  var iter = DriveApp.getFoldersByName(name);
  if (iter.hasNext()) {
    return iter.next();
  }
  return DriveApp.createFolder(name);
}

/**
 * Upsert one registration row into its segment tab. Never overwrites Status or Mail status
 * if the row already exists and has already been touched by an organizer.
 */
function upsertRegistrationRow_(row) {
  var sheet = getOrCreateSegmentSheet_(row.segment || 'General');
  var regId = String(row.regId || '').trim().toUpperCase();
  if (!regId) return false;

  var lastRow = sheet.getLastRow();
  var existingRowIdx = -1;
  if (lastRow >= 2) {
    var ids = sheet.getRange(2, COL_REG_ID, lastRow - 1, 1).getValues();
    for (var i = 0; i < ids.length; i++) {
      if (String(ids[i][0] || '').trim().toUpperCase() === regId) {
        existingRowIdx = i + 2;
        break;
      }
    }
  }

  var nowIso = new Date().toISOString();
  var normalizedStatus = row.status && STATUS_OPTIONS.indexOf(row.status) !== -1 ? row.status : 'Pending';
  var amountVal = row.amountPaid != null ? row.amountPaid : (row.fee != null ? row.fee : '');
  if (existingRowIdx === -1) {
    var newRow = [
      sanitizeCell_(regId),
      sanitizeCell_(row.name),
      sanitizeCell_(row.email),
      sanitizeCell_(row.phone),
      sanitizeCell_(row.institute),
      sanitizeCell_(row.className),
      sanitizeCell_(amountVal),
      sanitizeCell_(row.paymentMethod || ''),
      sanitizeCell_(row.senderNumber || ''),
      sanitizeCell_(row.transactionId || ''),
      sanitizeCell_(row.fileUrl || ''),
      normalizedStatus,
      sanitizeCell_(row.rejectionReason || ''),
      sanitizeCell_(row.mailStatus || 'Not sent'),
      sanitizeCell_(row.ticketUrl || ''),
      nowIso
    ];
    sheet.appendRow(newRow);
  } else {
    // Preserve organizer's Status and Mail status unless forceStatusUpdate is explicitly requested (e.g. participant resubmitted payment)
    var currentStatus = sheet.getRange(existingRowIdx, COL_STATUS).getValue();
    var currentMail = sheet.getRange(existingRowIdx, COL_MAIL_STATUS).getValue();
    var currentReason = sheet.getRange(existingRowIdx, COL_REJECTION_REASON).getValue();
    var currentTicket = sheet.getRange(existingRowIdx, COL_TICKET_LINK).getValue();
    var finalStatus = row.forceStatusUpdate ? normalizedStatus : (currentStatus || normalizedStatus);
    var finalReason = row.forceStatusUpdate ? (row.rejectionReason || '') : (currentReason || row.rejectionReason || '');
    sheet.getRange(existingRowIdx, 1, 1, SHEET_HEADERS.length).setValues([[
      sanitizeCell_(regId),
      sanitizeCell_(row.name),
      sanitizeCell_(row.email),
      sanitizeCell_(row.phone),
      sanitizeCell_(row.institute),
      sanitizeCell_(row.className),
      sanitizeCell_(amountVal),
      sanitizeCell_(row.paymentMethod || ''),
      sanitizeCell_(row.senderNumber || ''),
      sanitizeCell_(row.transactionId || ''),
      sanitizeCell_(row.fileUrl || ''),
      finalStatus,
      sanitizeCell_(finalReason),
      currentMail || row.mailStatus || 'Not sent',
      sanitizeCell_(row.ticketUrl || currentTicket),
      nowIso
    ]]);
  }
  return true;
}

/**
 * Web App POST handler called by your Node.js server with the shared WEBHOOK_SECRET.
 */
function doPost(e) {
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(25000)) {
    return jsonOut_({ ok: false, error: 'Sheet is busy. Please retry.' });
  }
  try {
    var expectedSecret = getProp_('WEBHOOK_SECRET');
    if (!expectedSecret) {
      return jsonOut_({ ok: false, error: 'WEBHOOK_SECRET not set in Script Properties.' });
    }
    var payload = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    if (!safeEqual_(payload.secret, expectedSecret)) {
      return jsonOut_({ ok: false, error: 'Unauthorized request.' });
    }

    var action = String(payload.action || '');

    if (action === 'uploadFile') {
      var folder = getOrCreateUploadFolder_(getProp_('DRIVE_FOLDER_NAME', 'NAF Lensation'));
      var rawBase64 = String(payload.base64Data || '');
      if (!rawBase64) {
        return jsonOut_({ ok: false, error: 'Missing file bytes.' });
      }
      var bytes = Utilities.base64Decode(rawBase64);
      var mimeType = String(payload.mimeType || 'application/octet-stream');
      var safePrefix = String(payload.participantName || 'entry').replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 30);
      var fileName = safePrefix + '_' + String(payload.fileName || 'submission');
      var blob = Utilities.newBlob(bytes, mimeType, fileName);
      var file = folder.createFile(blob);
      // Accessible to anyone with the link so organizers reviewing the Sheet can view entries
      file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
      return jsonOut_({
        ok: true,
        fileId: file.getId(),
        fileUrl: file.getUrl()
      });
    }

    if (action === 'register') {
      upsertRegistrationRow_(payload);
      return jsonOut_({ ok: true, regId: payload.regId });
    }

    if (action === 'updateStatus') {
      var targetSheet = getOrCreateSegmentSheet_(payload.segment || 'General');
      var targetRegId = String(payload.regId || '').trim().toUpperCase();
      var foundIdx = -1;
      var last = targetSheet.getLastRow();
      if (last >= 2) {
        var idVals = targetSheet.getRange(2, COL_REG_ID, last - 1, 1).getValues();
        for (var k = 0; k < idVals.length; k++) {
          if (String(idVals[k][0] || '').trim().toUpperCase() === targetRegId) {
            foundIdx = k + 2;
            break;
          }
        }
      }
      if (foundIdx === -1) {
        return jsonOut_({ ok: false, error: 'Registration row not found in Sheet.' });
      }
      var nextStatus = STATUS_OPTIONS.indexOf(payload.status) !== -1 ? payload.status : 'Pending';
      targetSheet.getRange(foundIdx, COL_STATUS).setValue(nextStatus);
      if (payload.rejectionReason != null) {
        targetSheet.getRange(foundIdx, COL_REJECTION_REASON).setValue(sanitizeCell_(payload.rejectionReason));
      }
      if (payload.ticketUrl) {
        targetSheet.getRange(foundIdx, COL_TICKET_LINK).setValue(sanitizeCell_(payload.ticketUrl));
      }
      targetSheet.getRange(foundIdx, COL_UPDATED_AT).setValue(new Date().toISOString());

      var mailOutcome = '';
      if (nextStatus === 'Verified' && payload.sendEmail) {
        mailOutcome = sendTicketEmailForRow_(
          targetSheet,
          foundIdx,
          payload.ticketUrl || '',
          payload.ticketId || '',
          payload.verifiedSegments || [],
          false,
          {
            qrPngBase64: payload.qrPngBase64 || '',
            emailSubject: payload.emailSubject || '',
            emailIntro: payload.emailIntro || '',
            ticketNote: payload.ticketNote || ''
          }
        );
      }
      return jsonOut_({ ok: true, regId: targetRegId, status: nextStatus, mailStatus: mailOutcome });
    }

    if (action === 'syncAll') {
      var rows = Array.isArray(payload.rows) ? payload.rows : [];
      var synced = 0;
      for (var i = 0; i < rows.length; i++) {
        if (upsertRegistrationRow_(rows[i])) synced++;
      }
      return jsonOut_({ ok: true, synced: synced });
    }

    return jsonOut_({ ok: false, error: 'Unknown action: ' + action });
  } catch (err) {
    return jsonOut_({ ok: false, error: String(err && err.message ? err.message : err) });
  } finally {
    lock.releaseLock();
  }
}

/**
 * Notify the website backend about Status / Mail status changes.
 */
function notifyWebsite_(regId, status, mailStatus, mailError, rejectionReason) {
  var url = getProp_('SITE_WEBHOOK_URL');
  var secret = getProp_('WEBHOOK_SECRET');
  if (!url || !secret) {
    return { ok: false, error: 'SITE_WEBHOOK_URL or WEBHOOK_SECRET missing.' };
  }
  try {
    var response = UrlFetchApp.fetch(url, {
      method: 'post',
      contentType: 'application/json',
      muteHttpExceptions: true,
      payload: JSON.stringify({
        secret: secret,
        regId: regId,
        status: status,
        mailStatus: mailStatus || '',
        mailError: mailError || '',
        rejectionReason: rejectionReason || ''
      })
    });
    var code = response.getResponseCode();
    var text = response.getContentText() || '{}';
    var data = JSON.parse(text);
    if (code >= 200 && code < 300 && data.ok) {
      return data;
    }
    return { ok: false, error: data.error || ('HTTP ' + code) };
  } catch (err) {
    return { ok: false, error: String(err && err.message ? err.message : err) };
  }
}

/**
 * Send congratulations email with the unified ticket link. Respects daily quota.
 */
function escapeHtml_(s) {
  return String(s == null ? '' : s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/**
 * Send congratulations email with the unified ticket link AND inline server-generated QR code.
 * Respects daily quota and strictly never emails twice unless forceResend is true.
 */
function sendTicketEmailForRow_(sheet, rowIndex, ticketUrl, ticketId, verifiedSegments, forceResend, emailOptions) {
  var vals = sheet.getRange(rowIndex, 1, 1, SHEET_HEADERS.length).getValues()[0];
  var regId = String(vals[COL_REG_ID - 1] || '').trim();
  var name = String(vals[COL_NAME - 1] || '').trim();
  var email = String(vals[COL_EMAIL - 1] || '').trim();
  var currentMail = String(vals[COL_MAIL_STATUS - 1] || '').trim();
  var opts = emailOptions || {};

  if (!email) return 'Failed';
  // Strictly NEVER send twice unless organizer explicitly picks "Resend selected"
  if (!forceResend && currentMail.toLowerCase() === 'sent') {
    return 'Sent';
  }

  if (MailApp.getRemainingDailyQuota() <= 0) {
    sheet.getRange(rowIndex, COL_MAIL_STATUS).setValue('Mail pending');
    notifyWebsite_(regId, 'Verified', 'Mail pending', 'Daily Gmail quota reached');
    return 'Mail pending';
  }

  var eventTitle = getProp_('EVENT_TITLE', '9th National Adventure Festival 2027');
  var segList = Array.isArray(verifiedSegments) && verifiedSegments.length > 0
    ? verifiedSegments.join(', ')
    : sheet.getName();

  var subject = opts.emailSubject || ('Congratulations! Your ' + eventTitle + ' Ticket is Verified' + (ticketId ? ' (' + ticketId + ')' : ''));
  var intro = opts.emailIntro || ('Congratulations! Your registration for ' + eventTitle + ' (26–27 March 2027, Notre Dame College, Dhaka) has been VERIFIED.');
  var ticketNote = opts.ticketNote || 'Please bring your QR ticket (printed or on your phone) for entry on Day 1 and Day 2.';

  var bodyLines = [
    'Dear ' + (name || 'Participant') + ',',
    '',
    intro,
    '',
    'Verified Segments: ' + segList,
    ticketId ? 'Unified Ticket ID: ' + ticketId : '',
    ticketUrl ? 'View & Download Your QR Ticket: ' + ticketUrl : 'Please sign in to My Registrations on the website to view your QR ticket.',
    '',
    ticketNote,
    '',
    'See you on the trail!',
    'Notre Dame College Adventure Club (NDCAC), Dhaka'
  ];

  var inlineImages = {};
  var hasInlineQr = false;
  if (opts.qrPngBase64) {
    try {
      var qrBytes = Utilities.base64Decode(String(opts.qrPngBase64));
      inlineImages.ticketqr = Utilities.newBlob(qrBytes, 'image/png', 'naf-ticket-qr.png');
      hasInlineQr = true;
    } catch (qrErr) {
      hasInlineQr = false;
    }
  }

  var qrHtml = hasInlineQr
    ? '<div style="margin:20px 0;text-align:center;"><img src="cid:ticketqr" alt="Ticket QR Code" width="220" height="220" style="border:4px solid #F5C563;border-radius:12px;background:#fff;padding:8px;" /></div>'
    : '';

  var htmlBody =
    '<div style="font-family:Arial,sans-serif;max-width:560px;margin:0 auto;background:#2E0020;color:#ffffff;padding:28px;border-radius:16px;border:2px solid #F5C563;">' +
    '<h2 style="margin:0 0 8px;color:#F5C563;">' + escapeHtml_(eventTitle) + '</h2>' +
    '<p style="margin:0 0 16px;color:#FCE9EE;">Dear ' + escapeHtml_(name || 'Participant') + ',</p>' +
    '<p style="margin:0 0 16px;line-height:1.6;">' + escapeHtml_(intro) + '</p>' +
    '<div style="background:rgba(0,0,0,0.3);padding:14px 16px;border-radius:12px;border:1px solid rgba(245,197,99,0.4);">' +
    '<p style="margin:4px 0;"><strong>Verified Segments:</strong> ' + escapeHtml_(segList) + '</p>' +
    (ticketId ? '<p style="margin:4px 0;"><strong>Ticket ID:</strong> ' + escapeHtml_(ticketId) + '</p>' : '') +
    '</div>' +
    qrHtml +
    (ticketUrl ? '<p style="text-align:center;margin:18px 0;"><a href="' + escapeHtml_(ticketUrl) + '" style="display:inline-block;background:#F5C563;color:#2E0020;text-decoration:none;font-weight:bold;padding:12px 22px;border-radius:10px;">View &amp; Download QR Ticket</a></p>' : '') +
    '<p style="margin:16px 0 0;font-size:13px;color:#F5DCE4;">' + escapeHtml_(ticketNote) + '</p>' +
    '<p style="margin:16px 0 0;font-size:12px;color:#F5C563;">Notre Dame College Adventure Club (NDCAC), Dhaka</p>' +
    '</div>';

  try {
    var mailOpts = {
      to: email,
      subject: subject,
      body: bodyLines.join('\n'),
      htmlBody: htmlBody
    };
    if (hasInlineQr) {
      mailOpts.inlineImages = inlineImages;
    }
    MailApp.sendEmail(mailOpts);
    sheet.getRange(rowIndex, COL_MAIL_STATUS).setValue('Sent');
    if (ticketUrl) {
      sheet.getRange(rowIndex, COL_TICKET_LINK).setValue(ticketUrl);
    }
    sheet.getRange(rowIndex, COL_UPDATED_AT).setValue(new Date().toISOString());
    notifyWebsite_(regId, 'Verified', 'Sent', '');
    return 'Sent';
  } catch (err) {
    var msg = String(err && err.message ? err.message : err);
    if (/limit|quota/i.test(msg)) {
      sheet.getRange(rowIndex, COL_MAIL_STATUS).setValue('Mail pending');
      notifyWebsite_(regId, 'Verified', 'Mail pending', msg);
      return 'Mail pending';
    }
    sheet.getRange(rowIndex, COL_MAIL_STATUS).setValue('Failed');
    notifyWebsite_(regId, 'Verified', 'Failed', msg);
    return 'Failed';
  }
}

/**
 * INSTALLABLE ON-EDIT TRIGGER (NOT simple onEdit, because UrlFetchApp + MailApp need auth).
 * Handles single-cell and multi-row paste edits to the Status column.
 */
function onStatusEdit(e) {
  if (!e || !e.range) return;
  var sheet = e.range.getSheet();
  var headerVal = String(sheet.getRange(1, COL_STATUS).getValue() || '').trim().toLowerCase();
  if (headerVal !== 'status') return;

  var startCol = e.range.getColumn();
  var endCol = startCol + e.range.getNumColumns() - 1;
  if (COL_STATUS < startCol || COL_STATUS > endCol) return;

  var startRow = Math.max(2, e.range.getRow());
  var endRow = e.range.getRow() + e.range.getNumRows() - 1;

  var lock = LockService.getScriptLock();
  if (!lock.tryLock(25000)) return;
  try {
    for (var r = startRow; r <= endRow; r++) {
      var vals = sheet.getRange(r, 1, 1, SHEET_HEADERS.length).getValues()[0];
      var regId = String(vals[COL_REG_ID - 1] || '').trim();
      var status = String(vals[COL_STATUS - 1] || '').trim();
      var mailStatus = String(vals[COL_MAIL_STATUS - 1] || '').trim();
      if (!regId || STATUS_OPTIONS.indexOf(status) === -1) continue;

      var reason = String(vals[COL_REJECTION_REASON - 1] || '').trim();
      sheet.getRange(r, COL_UPDATED_AT).setValue(new Date().toISOString());
      var res = notifyWebsite_(regId, status, '', '', reason);

      if (status === 'Verified' && mailStatus.toLowerCase() !== 'sent') {
        sendTicketEmailForRow_(
          sheet,
          r,
          res && res.ticketUrl ? res.ticketUrl : '',
          res && res.ticketId ? res.ticketId : '',
          res && res.verifiedSegments ? res.verifiedSegments : [],
          false,
          res ? {
            qrPngBase64: res.qrPngBase64 || '',
            emailSubject: res.emailSubject || '',
            emailIntro: res.emailIntro || '',
            ticketNote: res.ticketNote || ''
          } : undefined
        );
      }
    }
  } finally {
    lock.releaseLock();
  }
}

/**
 * Menu Action: Send pending emails across ALL segment tabs.
 */
function sendPendingEmails() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheets = ss.getSheets();
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(25000)) {
    SpreadsheetApp.getUi().alert('Another sync is running. Please try again in a moment.');
    return;
  }
  var sent = 0;
  var pending = 0;
  var failed = 0;
  try {
    for (var s = 0; s < sheets.length; s++) {
      var sheet = sheets[s];
      if (String(sheet.getRange(1, COL_STATUS).getValue() || '').trim().toLowerCase() !== 'status') {
        continue;
      }
      var lastRow = sheet.getLastRow();
      if (lastRow < 2) continue;
      var data = sheet.getRange(2, 1, lastRow - 1, SHEET_HEADERS.length).getValues();
      for (var i = 0; i < data.length; i++) {
        var regId = String(data[i][COL_REG_ID - 1] || '').trim();
        var status = String(data[i][COL_STATUS - 1] || '').trim();
        var mailStatus = String(data[i][COL_MAIL_STATUS - 1] || '').trim().toLowerCase();
        if (!regId || status !== 'Verified') continue;
        if (mailStatus === 'sent') continue;

        var res = notifyWebsite_(regId, 'Verified', '', '');
        var outcome = sendTicketEmailForRow_(
          sheet,
          i + 2,
          res && res.ticketUrl ? res.ticketUrl : '',
          res && res.ticketId ? res.ticketId : '',
          res && res.verifiedSegments ? res.verifiedSegments : [],
          false,
          res ? {
            qrPngBase64: res.qrPngBase64 || '',
            emailSubject: res.emailSubject || '',
            emailIntro: res.emailIntro || '',
            ticketNote: res.ticketNote || ''
          } : undefined
        );
        if (outcome === 'Sent') sent++;
        else if (outcome === 'Mail pending') pending++;
        else failed++;
      }
    }
  } finally {
    lock.releaseLock();
  }
  SpreadsheetApp.getUi().alert(
    'Send Pending Finished',
    'Sent: ' + sent + '\nMail pending (quota reached): ' + pending + '\nFailed: ' + failed,
    SpreadsheetApp.getUi().ButtonSet.OK
  );
}

/**
 * Menu Action: Resend email for the currently selected row(s).
 */
function resendSelectedRow() {
  var sheet = SpreadsheetApp.getActiveSheet();
  var range = sheet.getActiveRange();
  if (!range) return;
  if (String(sheet.getRange(1, COL_STATUS).getValue() || '').trim().toLowerCase() !== 'status') {
    SpreadsheetApp.getUi().alert('Please select rows inside a NAF segment tab.');
    return;
  }
  var startRow = Math.max(2, range.getRow());
  var endRow = range.getRow() + range.getNumRows() - 1;
  var sent = 0;
  var pending = 0;
  var failed = 0;
  for (var r = startRow; r <= endRow; r++) {
    var regId = String(sheet.getRange(r, COL_REG_ID).getValue() || '').trim();
    var status = String(sheet.getRange(r, COL_STATUS).getValue() || '').trim();
    if (!regId || status !== 'Verified') continue;
    var res = notifyWebsite_(regId, 'Verified', '', '');
    var outcome = sendTicketEmailForRow_(
      sheet,
      r,
      res && res.ticketUrl ? res.ticketUrl : '',
      res && res.ticketId ? res.ticketId : '',
      res && res.verifiedSegments ? res.verifiedSegments : [],
      true,
      res ? {
        qrPngBase64: res.qrPngBase64 || '',
        emailSubject: res.emailSubject || '',
        emailIntro: res.emailIntro || '',
        ticketNote: res.ticketNote || ''
      } : undefined
    );
    if (outcome === 'Sent') sent++;
    else if (outcome === 'Mail pending') pending++;
    else failed++;
  }
  SpreadsheetApp.getUi().alert(
    'Resend Finished',
    'Sent: ' + sent + '\nMail pending: ' + pending + '\nFailed: ' + failed,
    SpreadsheetApp.getUi().ButtonSet.OK
  );
}
