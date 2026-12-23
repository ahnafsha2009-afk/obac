import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express, { type Request, type Response, type NextFunction } from 'express';
import {
  DEFAULT_NAF_SEGMENTS,
  findSegmentByName,
  findSegmentBySlug,
  isValidDriveLink,
  normalizeSegmentItems,
  slugifySegment,
  type NafSegmentCategory,
  type NafSegmentItem,
} from '../src/lib/nafSegments.ts';
import {
  deleteRegistrationFromSupabase,
  isSupabaseServerConfigured,
  syncNafStoreToSupabase,
  verifySupabaseAccessToken,
  type VerifiedAuthUser,
} from './supabaseServer.ts';
import {
  DEFAULT_PAYMENT_NOTE,
  computeVerifiedTotalsBySegment,
  normalizeSenderNumber,
  normalizeTxnId,
  renderEmailTemplate,
} from '../src/lib/payment.ts';
import {
  findDuplicateTransactionId,
  generateTicketQrBase64,
  generateTicketQrBuffer,
  validatePaymentSubmission,
} from './paymentService.ts';

const DATA_DIR = path.resolve(process.cwd(), 'data');
const NAF_STORE_PATH = path.join(DATA_DIR, 'naf-store.json');
const NAF_UPLOAD_DIR = path.join(DATA_DIR, 'naf-uploads');
const APPS_SCRIPT_PATH = path.resolve(process.cwd(), 'google-apps-script', 'NAF2027_Code.gs');
const MAX_UPLOAD_BYTES = 20 * 1024 * 1024; // 20 MB exact limit

interface GoodieEntry {
  givenAt: string;
  givenBy: string;
}

interface StoredFileMeta {
  fileId: string;
  originalName: string;
  storedName: string;
  mimeType: string;
  sizeBytes: number;
  ownerUid: string;
  ownerEmailNorm: string;
  segmentSlug: string;
  driveUrl?: string;
  uploadedAt: string;
}

interface StoredRegistration {
  id: string;
  regId: string;
  ticketId: string;
  qrSecret?: string;
  participantUid?: string;
  name: string;
  email: string;
  emailNorm: string;
  phone: string;
  phoneNorm: string;
  institute: string;
  className: string;
  segment: string;
  segmentSlug: string;
  segmentCategory: NafSegmentCategory;
  fee: number;
  paymentMethod?: 'bkash' | 'nagad' | 'free';
  senderNumber?: string;
  transactionId?: string;
  transactionIdNorm?: string;
  amountPaid?: number;
  rejectionReason?: string;
  fileUrl?: string;
  fileName?: string;
  fileSizeBytes?: number;
  fileSource?: 'upload' | 'drive_link' | 'none';
  fileId?: string;
  driveSynced?: boolean;
  status: 'pending' | 'verified' | 'rejected';
  createdAt: string;
  verifiedAt?: string;
  verifiedBy?: string;
  mailStatus: 'not_sent' | 'sent' | 'mail_pending' | 'failed';
  mailSentAt?: string;
  mailError?: string;
  mailCount: number;
  day1EnteredAt?: string;
  day1ScannedBy?: string;
  day2EnteredAt?: string;
  day2ScannedBy?: string;
  goodies: Record<string, GoodieEntry>;
  sheetRowSyncedAt?: string;
  isTestData?: boolean;
}

interface StoredParticipantTicket {
  ticketId: string;
  qrSecret: string; // Long random token (48 hex chars)
  ownerUid?: string;
  ownerEmailNorm: string;
  name: string;
  email: string;
  institute: string;
  className: string;
  createdAt: string;
  updatedAt: string;
  day1EnteredAt?: string;
  day1ScannedBy?: string;
  day2EnteredAt?: string;
  day2ScannedBy?: string;
  goodies: Record<string, GoodieEntry>;
}

interface StoredScannerPass {
  id: string;
  label: string;
  code1Hash: string;
  code2Hash: string;
  createdAt: string;
  expiresAt: string;
  usedAt?: string;
  revokedAt?: string;
  sessionTokenHash?: string;
  sessionExpiresAt?: string;
  deviceLabel?: string;
  lastSeenAt?: string;
}

const SCANNER_COOKIE_NAME = 'naf_scanner_session';

function parseCookieHeader(header: string | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  if (!header) return out;
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (key) out[key] = decodeURIComponent(val);
  }
  return out;
}

function setScannerCookie(res: Response, token: string, maxAgeSeconds: number): void {
  const safeMaxAge = Math.max(1, Math.floor(maxAgeSeconds));
  res.append(
    'Set-Cookie',
    `${SCANNER_COOKIE_NAME}=${encodeURIComponent(token)}; Path=/api/naf/scanner; Max-Age=${safeMaxAge}; HttpOnly; Secure; SameSite=None; Partitioned`
  );
}

function clearScannerCookie(res: Response): void {
  res.append(
    'Set-Cookie',
    `${SCANNER_COOKIE_NAME}=; Path=/api/naf/scanner; Max-Age=0; HttpOnly; Secure; SameSite=None; Partitioned`
  );
}

function isSameOriginOrCustomHeader(req: Request): boolean {
  const xrw = String(req.headers['x-requested-with'] || '').trim();
  if (xrw === 'naf-scanner') return true;
  const origin = String(req.headers.origin || '').trim();
  if (!origin) return false;
  try {
    const originHost = new URL(origin).host.toLowerCase();
    const forwardedHost = String(req.headers['x-forwarded-host'] || '')
      .split(',')[0]
      .trim()
      .toLowerCase();
    const host = String(req.headers.host || '').trim().toLowerCase();
    return Boolean((forwardedHost && originHost === forwardedHost) || (host && originHost === host));
  } catch {
    return false;
  }
}

function describeDevice(uaHeader: string | string[] | undefined): string {
  const ua = (Array.isArray(uaHeader) ? uaHeader.join(' ') : String(uaHeader || '')).slice(0, 300);
  if (!ua) return 'Gate Device';
  let os = 'Device';
  if (/iPhone/i.test(ua)) os = 'iPhone';
  else if (/iPad/i.test(ua)) os = 'iPad';
  else if (/Android/i.test(ua)) os = 'Android';
  else if (/Windows/i.test(ua)) os = 'Windows';
  else if (/Macintosh|Mac OS X/i.test(ua)) os = 'Mac';
  else if (/Linux/i.test(ua)) os = 'Linux';

  let browser = '';
  if (/Edg\//i.test(ua)) browser = 'Edge';
  else if (/Chrome\//i.test(ua) && !/Edg\//i.test(ua)) browser = 'Chrome';
  else if (/Firefox\//i.test(ua)) browser = 'Firefox';
  else if (/Safari\//i.test(ua) && !/Chrome\//i.test(ua)) browser = 'Safari';

  return browser ? `${os} · ${browser}` : os;
}

interface StoredAuditLog {
  id: string;
  timestamp: string;
  action: string;
  actor: string;
  ticketId?: string;
  detail: string;
}

interface NafStore {
  config: {
    editionLabel: string;
    title: string;
    subtitle: string;
    dateLabel: string;
    venueLabel: string;
    countdownTargetIso: string;
    description: string;
    day1Label: string;
    day2Label: string;
    segments: string[];
    segmentItems: NafSegmentItem[];
    goodiesList: string[];
    formFields: {
      phoneRequired: boolean;
      instituteEnabled: boolean;
      instituteRequired: boolean;
      classEnabled: boolean;
      classRequired: boolean;
    };
    sheetSpreadsheetId: string;
    sheetTabName: string;
    emailSubject: string;
    emailIntro: string;
    ticketNote: string;
    payment: {
      bkashNumber: string;
      nagadNumber: string;
      note: string;
    };
    registrationOpen: boolean;
    updatedAt: string;
  };
  registrations: StoredRegistration[];
  tickets: StoredParticipantTicket[];
  files: Record<string, StoredFileMeta>;
  scannerPasses: StoredScannerPass[];
  auditLogs: StoredAuditLog[];
}

function buildSeedData(): {
  registrations: StoredRegistration[];
  tickets: StoredParticipantTicket[];
  auditLogs: StoredAuditLog[];
} {
  const now = new Date();
  const hoursAgo = (h: number) => new Date(now.getTime() - h * 3600_000).toISOString();
  const t1Id = 'NAF27-TANVIR';
  const t2Id = 'NAF27-NUSRAT';

  const tickets: StoredParticipantTicket[] = [
    {
      ticketId: t1Id,
      qrSecret: crypto.randomBytes(24).toString('hex'),
      ownerEmailNorm: 'tanvir.demo@ndcac.test',
      name: 'Tanvir Rahman',
      email: 'tanvir.demo@ndcac.test',
      institute: 'Notre Dame College, Dhaka',
      className: 'HSC 2027 (XI)',
      createdAt: hoursAgo(26),
      updatedAt: hoursAgo(12),
      goodies: {},
    },
    {
      ticketId: t2Id,
      qrSecret: crypto.randomBytes(24).toString('hex'),
      ownerEmailNorm: 'nusrat.demo@ndcac.test',
      name: 'Nusrat Jahan',
      email: 'nusrat.demo@ndcac.test',
      institute: 'Viqarunnisa Noon School & College',
      className: 'HSC 2027 (XI)',
      createdAt: hoursAgo(30),
      updatedAt: hoursAgo(4),
      day1EnteredAt: hoursAgo(4),
      day1ScannedBy: 'Main Gate (Demo)',
      goodies: {
        'ID Card & Lanyard': { givenAt: hoursAgo(4), givenBy: 'Main Gate (Demo)' },
      },
    },
  ];

  const registrations: StoredRegistration[] = [
    {
      id: 'reg-demo-01',
      regId: 'REG-DEMO01',
      ticketId: t1Id,
      name: 'Tanvir Rahman',
      email: 'tanvir.demo@ndcac.test',
      emailNorm: 'tanvir.demo@ndcac.test',
      phone: '01711000101',
      phoneNorm: '01711000101',
      institute: 'Notre Dame College, Dhaka',
      className: 'HSC 2027 (XI)',
      segment: 'Lensation',
      segmentSlug: 'lensation',
      segmentCategory: 'indoor',
      fee: 200,
      fileUrl: 'https://drive.google.com/file/d/1DemoLensationPhotoEntry/view',
      fileName: 'bandarban_sunrise.jpg',
      fileSource: 'drive_link',
      driveSynced: true,
      status: 'verified',
      createdAt: hoursAgo(28),
      verifiedAt: hoursAgo(26),
      verifiedBy: 'Admin Demo Seed',
      mailStatus: 'sent',
      mailSentAt: hoursAgo(25),
      mailCount: 1,
      goodies: {},
      isTestData: true,
    },
    {
      id: 'reg-demo-02',
      regId: 'REG-DEMO02',
      ticketId: t1Id,
      name: 'Tanvir Rahman',
      email: 'tanvir.demo@ndcac.test',
      emailNorm: 'tanvir.demo@ndcac.test',
      phone: '01711000101',
      phoneNorm: '01711000101',
      institute: 'Notre Dame College, Dhaka',
      className: 'HSC 2027 (XI)',
      segment: 'Obstacle Ground',
      segmentSlug: 'obstacle-ground',
      segmentCategory: 'outdoor',
      fee: 300,
      fileSource: 'none',
      status: 'verified',
      createdAt: hoursAgo(27),
      verifiedAt: hoursAgo(22),
      verifiedBy: 'Admin Demo Seed',
      mailStatus: 'sent',
      mailSentAt: hoursAgo(22),
      mailCount: 1,
      goodies: {},
      isTestData: true,
    },
    {
      id: 'reg-demo-03',
      regId: 'REG-DEMO03',
      ticketId: t1Id,
      name: 'Tanvir Rahman',
      email: 'tanvir.demo@ndcac.test',
      emailNorm: 'tanvir.demo@ndcac.test',
      phone: '01711000101',
      phoneNorm: '01711000101',
      institute: 'Notre Dame College, Dhaka',
      className: 'HSC 2027 (XI)',
      segment: 'Wall Magazine',
      segmentSlug: 'wall-magazine',
      segmentCategory: 'indoor',
      fee: 300,
      fileSource: 'none',
      status: 'verified',
      createdAt: hoursAgo(24),
      verifiedAt: hoursAgo(12),
      verifiedBy: 'Google Sheet',
      mailStatus: 'mail_pending',
      mailCount: 0,
      goodies: {},
      isTestData: true,
    },
    {
      id: 'reg-demo-04',
      regId: 'REG-DEMO04',
      ticketId: t2Id,
      name: 'Nusrat Jahan',
      email: 'nusrat.demo@ndcac.test',
      emailNorm: 'nusrat.demo@ndcac.test',
      phone: '01811000202',
      phoneNorm: '01811000202',
      institute: 'Viqarunnisa Noon School & College',
      className: 'HSC 2027 (XI)',
      segment: 'Pin Point on Map',
      segmentSlug: 'pin-point-on-map',
      segmentCategory: 'indoor',
      fee: 200,
      fileSource: 'none',
      status: 'verified',
      createdAt: hoursAgo(32),
      verifiedAt: hoursAgo(30),
      verifiedBy: 'Admin Demo Seed',
      mailStatus: 'sent',
      mailSentAt: hoursAgo(30),
      mailCount: 1,
      day1EnteredAt: hoursAgo(4),
      day1ScannedBy: 'Main Gate (Demo)',
      goodies: {
        'ID Card & Lanyard': { givenAt: hoursAgo(4), givenBy: 'Main Gate (Demo)' },
      },
      isTestData: true,
    },
    {
      id: 'reg-demo-05',
      regId: 'REG-DEMO05',
      ticketId: '',
      name: 'Arif Hossain',
      email: 'arif.demo@ndcac.test',
      emailNorm: 'arif.demo@ndcac.test',
      phone: '01911000303',
      phoneNorm: '01911000303',
      institute: 'Dhaka College',
      className: 'XII',
      segment: 'Lensation',
      segmentSlug: 'lensation',
      segmentCategory: 'indoor',
      fee: 200,
      fileUrl: 'https://drive.google.com/file/d/1DemoSajekMistPhoto/view',
      fileName: 'sajek_mist_trail.png',
      fileSource: 'drive_link',
      driveSynced: true,
      status: 'pending',
      createdAt: hoursAgo(6),
      mailStatus: 'not_sent',
      mailCount: 0,
      goodies: {},
      isTestData: true,
    },
    {
      id: 'reg-demo-06',
      regId: 'REG-DEMO06',
      ticketId: '',
      name: 'Samira Islam',
      email: 'samira.demo@ndcac.test',
      emailNorm: 'samira.demo@ndcac.test',
      phone: '01611000404',
      phoneNorm: '01611000404',
      institute: 'Holy Cross College',
      className: 'XI',
      segment: 'Tetris',
      segmentSlug: 'tetris',
      segmentCategory: 'indoor',
      fee: 150,
      fileSource: 'none',
      status: 'pending',
      createdAt: hoursAgo(3),
      mailStatus: 'not_sent',
      mailCount: 0,
      goodies: {},
      isTestData: true,
    },
    {
      id: 'reg-demo-07',
      regId: 'REG-DEMO07',
      ticketId: '',
      name: 'Rafiqul Karim',
      email: 'rafiq.demo@ndcac.test',
      emailNorm: 'rafiq.demo@ndcac.test',
      phone: '01511000505',
      phoneNorm: '01511000505',
      institute: 'St. Joseph Higher Secondary School',
      className: 'XII',
      segment: 'Blitz Ball',
      segmentSlug: 'blitz-ball',
      segmentCategory: 'outdoor',
      fee: 300,
      paymentMethod: 'bkash',
      senderNumber: '01511000505',
      transactionId: 'BK9REJECT07',
      transactionIdNorm: 'BK9REJECT07',
      amountPaid: 300,
      rejectionReason: 'Transaction ID did not match our bKash statement. Please double-check and resubmit.',
      fileSource: 'none',
      status: 'rejected',
      createdAt: hoursAgo(14),
      mailStatus: 'not_sent',
      mailCount: 0,
      goodies: {},
      isTestData: true,
    },
  ];

  const auditLogs: StoredAuditLog[] = [
    {
      id: `log-demo-1`,
      timestamp: hoursAgo(4),
      action: 'DAY1_ENTRY_CONFIRMED',
      actor: 'Main Gate (Demo)',
      ticketId: t2Id,
      detail: 'Nusrat Jahan checked in for Day 1 (test data)',
    },
    {
      id: `log-demo-2`,
      timestamp: hoursAgo(12),
      action: 'REGISTRATION_VERIFIED',
      actor: 'Admin Demo Seed',
      ticketId: t1Id,
      detail: 'Tanvir Rahman verified across Lensation, Obstacle Ground & Wall Magazine (unified ticket)',
    },
  ];

  return { registrations, tickets, auditLogs };
}

function defaultNafStore(): NafStore {
  const seed = buildSeedData();
  return {
    config: {
      editionLabel: '9th Edition · 2027',
      title: '9th National Adventure Festival 2027',
      subtitle:
        'Bangladesh’s flagship inter-college celebration of trail spirit, leadership, navigation, and adventure photography—hosted by Notre Dame College Adventure Club (NDCAC).',
      dateLabel: '26–27 March 2027',
      venueLabel: 'Notre Dame College, Dhaka',
      countdownTargetIso: '2027-03-26T09:00:00+06:00',
      description:
        'Two days of high-energy national competitions across 8 Indoor and 4 Outdoor segments, inspiring expedition talks, and brotherhood connecting adventure enthusiasts from schools and colleges across Bangladesh.',
      day1Label: 'Day 1 (26 Mar 2027)',
      day2Label: 'Day 2 (27 Mar 2027)',
      segments: DEFAULT_NAF_SEGMENTS.map((s) => s.name),
      segmentItems: DEFAULT_NAF_SEGMENTS.map((s) => ({ ...s })),
      goodiesList: ['Event T-Shirt', 'ID Card & Lanyard', 'Snack Box', 'Certificate'],
      formFields: {
        phoneRequired: true,
        instituteEnabled: true,
        instituteRequired: true,
        classEnabled: true,
        classRequired: true,
      },
      sheetSpreadsheetId: '',
      sheetTabName: '',
      emailSubject: 'Congratulations! Your Official Ticket — 9th National Adventure Festival 2027',
      emailIntro:
        'Congratulations! Your registration for the 9th National Adventure Festival 2027 has been verified. Present the single QR ticket below at the Notre Dame College gate for entry on both festival days.',
      ticketNote: 'Bring this ticket (printed or on your phone) along with your school/college ID card.',
      payment: {
        bkashNumber: '',
        nagadNumber: '',
        note: DEFAULT_PAYMENT_NOTE,
      },
      registrationOpen: true,
      updatedAt: new Date().toISOString(),
    },
    registrations: seed.registrations,
    tickets: seed.tickets,
    files: {},
    scannerPasses: [],
    auditLogs: seed.auditLogs,
  };
}

function ensureDirs() {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.mkdirSync(NAF_UPLOAD_DIR, { recursive: true });
}

// Simple async mutex so scanner entry/goodies and ticket creation are strictly transactional
let storeLockChain: Promise<void> = Promise.resolve();
async function withStoreLock<T>(fn: () => Promise<T> | T): Promise<T> {
  const prev = storeLockChain;
  let release!: () => void;
  storeLockChain = new Promise<void>((resolve) => {
    release = resolve;
  });
  await prev;
  try {
    return await fn();
  } finally {
    release();
  }
}

function readNafStore(): NafStore {
  ensureDirs();
  if (!fs.existsSync(NAF_STORE_PATH)) {
    const fresh = defaultNafStore();
    writeNafStore(fresh);
    return fresh;
  }
  try {
    const raw = JSON.parse(fs.readFileSync(NAF_STORE_PATH, 'utf8')) as Partial<NafStore>;
    const defaults = defaultNafStore();
    const segmentItems = normalizeSegmentItems(
      raw.config?.segmentItems ?? raw.config?.segments,
      defaults.config.segmentItems
    );

    const registrations: StoredRegistration[] = Array.isArray(raw.registrations)
      ? raw.registrations.map((r: Partial<StoredRegistration>) => {
          const matchedSeg = r.segmentSlug
            ? findSegmentBySlug(segmentItems, r.segmentSlug)
            : r.segment
              ? findSegmentByName(segmentItems, r.segment)
              : undefined;
          return {
            ...(r as StoredRegistration),
            regId: r.regId || r.ticketId || `REG-${String(r.id || '').slice(-6).toUpperCase()}`,
            ticketId: r.ticketId || '',
            segment: r.segment || matchedSeg?.name || '',
            segmentSlug: r.segmentSlug || matchedSeg?.slug || slugifySegment(String(r.segment || '')),
            segmentCategory: r.segmentCategory || matchedSeg?.category || 'indoor',
            fee: typeof r.fee === 'number' ? r.fee : matchedSeg?.fee ?? 0,
            goodies: r.goodies || {},
          };
        })
      : [];

    const tickets: StoredParticipantTicket[] = Array.isArray(raw.tickets) ? raw.tickets : [];

    // Ensure every verified registration in legacy data has a unified ticket entry
    let migrated = false;
    for (const r of registrations) {
      if (r.status === 'verified') {
        const emailNorm = r.emailNorm || String(r.email || '').toLowerCase();
        let existingTicket = tickets.find(
          (t) =>
            (r.ticketId && t.ticketId === r.ticketId) ||
            (r.participantUid && t.ownerUid === r.participantUid) ||
            (emailNorm && t.ownerEmailNorm === emailNorm)
        );
        if (!existingTicket) {
          existingTicket = {
            ticketId: r.ticketId || generateTicketId(new Set(tickets.map((t) => t.ticketId))),
            qrSecret:
              r.qrSecret && r.qrSecret.length >= 32
                ? r.qrSecret
                : crypto.randomBytes(24).toString('hex'),
            ownerUid: r.participantUid,
            ownerEmailNorm: emailNorm,
            name: r.name,
            email: r.email,
            institute: r.institute,
            className: r.className,
            createdAt: r.verifiedAt || r.createdAt,
            updatedAt: new Date().toISOString(),
            day1EnteredAt: r.day1EnteredAt,
            day1ScannedBy: r.day1ScannedBy,
            day2EnteredAt: r.day2EnteredAt,
            day2ScannedBy: r.day2ScannedBy,
            goodies: r.goodies || {},
          };
          tickets.push(existingTicket);
          migrated = true;
        }
        if (r.ticketId !== existingTicket.ticketId) {
          r.ticketId = existingTicket.ticketId;
          migrated = true;
        }
      }
    }

    const store: NafStore = {
      config: {
        ...defaults.config,
        ...(raw.config || {}),
        formFields: {
          ...defaults.config.formFields,
          ...(raw.config?.formFields || {}),
        },
        ticketNote:
          typeof raw.config?.ticketNote === 'string' && raw.config.ticketNote.trim()
            ? raw.config.ticketNote
            : defaults.config.ticketNote,
        payment: {
          bkashNumber:
            typeof raw.config?.payment?.bkashNumber === 'string'
              ? raw.config.payment.bkashNumber
              : defaults.config.payment.bkashNumber,
          nagadNumber:
            typeof raw.config?.payment?.nagadNumber === 'string'
              ? raw.config.payment.nagadNumber
              : defaults.config.payment.nagadNumber,
          note:
            typeof raw.config?.payment?.note === 'string' && raw.config.payment.note.trim()
              ? raw.config.payment.note
              : DEFAULT_PAYMENT_NOTE,
        },
        segments: segmentItems.map((s) => s.name),
        segmentItems,
        goodiesList:
          Array.isArray(raw.config?.goodiesList) && raw.config.goodiesList.length > 0
            ? raw.config.goodiesList
            : defaults.config.goodiesList,
      },
      registrations,
      tickets,
      files: raw.files && typeof raw.files === 'object' ? raw.files : {},
      scannerPasses: Array.isArray(raw.scannerPasses) ? raw.scannerPasses : [],
      auditLogs: Array.isArray(raw.auditLogs) ? raw.auditLogs : [],
    };

    // Seed test data automatically once if the store has zero registrations & zero tickets
    if (store.registrations.length === 0 && store.tickets.length === 0 && !raw.auditLogs?.length) {
      const seed = buildSeedData();
      store.registrations = seed.registrations;
      store.tickets = seed.tickets;
      store.auditLogs = seed.auditLogs;
      writeNafStore(store);
    } else if (migrated) {
      writeNafStore(store);
    }

    return store;
  } catch {
    return defaultNafStore();
  }
}

function writeNafStore(store: NafStore) {
  ensureDirs();
  const tmp = `${NAF_STORE_PATH}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(store, null, 2), 'utf8');
  fs.renameSync(tmp, NAF_STORE_PATH);
  if (isSupabaseServerConfigured()) {
    syncNafStoreToSupabase(store);
  }
}

function pushAudit(
  store: NafStore,
  action: string,
  actor: string,
  detail: string,
  ticketId?: string
) {
  store.auditLogs.unshift({
    id: `log-${crypto.randomUUID().slice(0, 8)}`,
    timestamp: new Date().toISOString(),
    action,
    actor,
    ticketId,
    detail,
  });
  if (store.auditLogs.length > 2000) {
    store.auditLogs = store.auditLogs.slice(0, 2000);
  }
}

function hashSecret(plain: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(plain, salt, 32).toString('hex');
  return `${salt}:${derived}`;
}

function verifySecret(plain: string, stored: string): boolean {
  const parts = stored.split(':');
  if (parts.length !== 2) return false;
  const [salt, expectedHex] = parts;
  if (!salt || !expectedHex) return false;
  const derived = crypto.scryptSync(plain, salt, 32);
  const expected = Buffer.from(expectedHex, 'hex');
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

function sha256Hex(value: string): string {
  return crypto.createHash('sha256').update(value).digest('hex');
}

function safeEqualStrings(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function generateReadableCode(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = crypto.randomBytes(8);
  let out = '';
  for (let i = 0; i < 8; i++) {
    out += alphabet[bytes[i] % alphabet.length];
    if (i === 3) out += '-';
  }
  return out;
}

function generateTicketId(existing: Set<string>): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  for (let attempt = 0; attempt < 25; attempt++) {
    const bytes = crypto.randomBytes(6);
    let suffix = '';
    for (let i = 0; i < 6; i++) suffix += chars[bytes[i] % chars.length];
    const candidate = `NAF27-${suffix}`;
    if (!existing.has(candidate)) return candidate;
  }
  return `NAF27-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
}

function generateRegId(existing: Set<string>): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  for (let attempt = 0; attempt < 25; attempt++) {
    const bytes = crypto.randomBytes(6);
    let suffix = '';
    for (let i = 0; i < 6; i++) suffix += chars[bytes[i] % chars.length];
    const candidate = `REG-${suffix}`;
    if (!existing.has(candidate)) return candidate;
  }
  return `REG-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
}

function normalizePhone(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  if (digits.startsWith('880') && digits.length >= 13) return digits.slice(2);
  return digits;
}

function csvSafeCell(val: unknown): string {
  let str = String(val ?? '');
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  return `"${str.replace(/"/g, '""')}"`;
}

function passStatusOf(pass: StoredScannerPass, nowMs: number) {
  if (pass.revokedAt) return 'revoked' as const;
  if (pass.usedAt) return 'used' as const;
  if (new Date(pass.expiresAt).getTime() <= nowMs) return 'expired' as const;
  return 'active' as const;
}

function parseQrOrTicket(rawInput: string): { ticketId: string; qrSecret?: string; isQrFormat: boolean } {
  const trimmed = rawInput.trim();
  if (trimmed.toUpperCase().startsWith('NAF27:')) {
    const parts = trimmed.split(':');
    if (parts.length === 3) {
      return {
        ticketId: parts[1].trim().toUpperCase(),
        qrSecret: parts[2].trim(),
        isQrFormat: true,
      };
    }
    return { ticketId: '', isQrFormat: true };
  }
  return { ticketId: trimmed.toUpperCase(), isQrFormat: false };
}

function ensureUnifiedTicket(store: NafStore, reg: StoredRegistration): StoredParticipantTicket {
  let ticket = store.tickets.find(
    (t) =>
      (reg.participantUid && t.ownerUid === reg.participantUid) ||
      t.ownerEmailNorm === reg.emailNorm
  );
  const now = new Date().toISOString();
  if (!ticket) {
    const existingIds = new Set(store.tickets.map((t) => t.ticketId));
    ticket = {
      ticketId: generateTicketId(existingIds),
      qrSecret: crypto.randomBytes(24).toString('hex'),
      ownerUid: reg.participantUid,
      ownerEmailNorm: reg.emailNorm,
      name: reg.name,
      email: reg.email,
      institute: reg.institute,
      className: reg.className,
      createdAt: now,
      updatedAt: now,
      goodies: {},
    };
    store.tickets.push(ticket);
  } else {
    ticket.name = reg.name || ticket.name;
    ticket.institute = reg.institute || ticket.institute;
    ticket.className = reg.className || ticket.className;
    if (reg.participantUid && !ticket.ownerUid) ticket.ownerUid = reg.participantUid;
    ticket.updatedAt = now;
  }

  reg.ticketId = ticket.ticketId;
  // Sync all other verified regs for this person to the same unified Ticket ID
  for (const other of store.registrations) {
    if (
      other.status === 'verified' &&
      ((ticket.ownerUid && other.participantUid === ticket.ownerUid) ||
        other.emailNorm === ticket.ownerEmailNorm)
    ) {
      other.ticketId = ticket.ticketId;
    }
  }
  return ticket;
}

function buildPublicTicket(store: NafStore, ticket: StoredParticipantTicket) {
  const verifiedRegs = store.registrations.filter(
    (r) =>
      r.status === 'verified' &&
      (r.ticketId === ticket.ticketId ||
        (ticket.ownerUid && r.participantUid === ticket.ownerUid) ||
        r.emailNorm === ticket.ownerEmailNorm)
  );
  const verifiedSegments = verifiedRegs.map((r) => ({
    name: r.segment,
    slug: r.segmentSlug,
    category: r.segmentCategory,
    fee: r.fee,
    regId: r.regId,
  }));
  const first = verifiedRegs[0];
  return {
    ticketId: ticket.ticketId,
    qrPayload: `NAF27:${ticket.ticketId}:${ticket.qrSecret}`,
    name: ticket.name,
    institute: ticket.institute,
    className: ticket.className,
    segment: verifiedSegments.map((s) => s.name).join(', '),
    segmentCategory: first?.segmentCategory,
    fee: verifiedSegments.reduce((sum, s) => sum + (Number(s.fee) || 0), 0),
    verifiedSegments,
    dateLabel: store.config.dateLabel,
    venueLabel: store.config.venueLabel,
    editionLabel: store.config.editionLabel,
    title: store.config.title,
    verifiedAt: first?.verifiedAt || ticket.createdAt,
    day1EnteredAt: ticket.day1EnteredAt,
    day2EnteredAt: ticket.day2EnteredAt,
  };
}

function getAppsScriptConfig() {
  const url = (process.env.APPS_SCRIPT_WEBAPP_URL || '').trim();
  const secret = (process.env.APPS_SCRIPT_WEBHOOK_SECRET || '').trim();
  let validUrl = '';
  if (url) {
    try {
      const parsed = new URL(url);
      if (parsed.protocol === 'https:' && parsed.hostname.endsWith('script.google.com')) {
        validUrl = url;
      }
    } catch {
      validUrl = '';
    }
  }
  return { url: validUrl, secret };
}

async function postToAppsScript(payload: Record<string, unknown>): Promise<Record<string, unknown> | null> {
  const { url, secret } = getAppsScriptConfig();
  if (!url || !secret) return null;
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 18000);
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...payload, secret }),
      signal: controller.signal,
    });
    clearTimeout(timer);
    if (!res.ok) return null;
    return (await res.json()) as Record<string, unknown>;
  } catch {
    return null;
  }
}

// In-memory rate-limit for scanner code unlocks (5 failed attempts -> 5-min lock per IP)
const scannerLockMap = new Map<string, { attempts: number; lockedUntil: number }>();

function getClientIp(req: Request): string {
  const fwd = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim();
  return fwd || req.socket.remoteAddress || 'unknown';
}

function sanitizeFilename(raw: string): string {
  return raw
    .replace(/[^a-zA-Z0-9._\- ]/g, '_')
    .replace(/\s+/g, '_')
    .slice(0, 100) || 'entry-file';
}

export function createNafRouter(deps: {
  requireAdminSession: (req: Request, res: Response, next: NextFunction) => void;
  verifySecondPassword?: (plain: string) => boolean;
  sanitizeText: (v: unknown, max: number) => string;
  sanitizeId: (v: unknown) => string;
}) {
  const { requireAdminSession, verifySecondPassword, sanitizeText, sanitizeId } = deps;
  const router = express.Router();

  // Middleware verifying Supabase Auth access tokens (Email/Password or Facebook)
  async function requireParticipantAuth(req: Request, res: Response, next: NextFunction) {
    const authHeader = String(req.headers.authorization || '');
    if (!authHeader.startsWith('Bearer ')) {
      res.status(401).json({ error: 'Please sign in first.' });
      return;
    }
    const accessToken = authHeader.slice(7).trim();
    try {
      const user = await verifySupabaseAccessToken(accessToken);
      if (!user) {
        res.status(401).json({ error: 'Invalid or expired sign-in. Please verify your email and sign in again.' });
        return;
      }
      (req as Request & { participantUser?: VerifiedAuthUser }).participantUser = user;
      next();
    } catch {
      res.status(401).json({ error: 'Could not verify your sign-in. Please try again.' });
    }
  }

  // Middleware for isolated Gate Scanner sessions ONLY (supports Bearer token OR HttpOnly cookie)
  function requireScannerSession(req: Request, res: Response, next: NextFunction) {
    const auth = String(req.headers.authorization || '');
    let token = '';
    let viaCookie = false;
    if (auth.startsWith('Bearer ')) {
      token = auth.slice(7).trim();
    } else {
      const cookies = parseCookieHeader(req.headers.cookie);
      if (cookies[SCANNER_COOKIE_NAME]) {
        token = cookies[SCANNER_COOKIE_NAME];
        viaCookie = true;
      }
    }
    if (!token) {
      res.status(401).json({ error: 'Scanner access required.' });
      return;
    }
    if (viaCookie && ['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method.toUpperCase())) {
      if (!isSameOriginOrCustomHeader(req)) {
        res.status(403).json({ error: 'Cross-origin scanner request blocked.' });
        return;
      }
    }
    const tokenHash = sha256Hex(token);
    const store = readNafStore();
    const now = Date.now();
    const pass = store.scannerPasses.find(
      (p) =>
        p.sessionTokenHash &&
        safeEqualStrings(p.sessionTokenHash, tokenHash) &&
        !p.revokedAt &&
        new Date(p.expiresAt).getTime() > now &&
        p.sessionExpiresAt &&
        new Date(p.sessionExpiresAt).getTime() > now
    );
    if (!pass) {
      if (viaCookie) clearScannerCookie(res);
      res.status(401).json({ error: 'Scanner session expired or revoked by admin.' });
      return;
    }
    (req as Request & { scannerPass?: StoredScannerPass }).scannerPass = pass;
    next();
  }

  // --- PUBLIC ROUTES (ZERO PII) ---
  router.get('/public', (_req, res) => {
    const store = readNafStore();
    res.json({
      config: {
        editionLabel: store.config.editionLabel,
        title: store.config.title,
        subtitle: store.config.subtitle,
        dateLabel: store.config.dateLabel,
        venueLabel: store.config.venueLabel,
        countdownTargetIso: store.config.countdownTargetIso,
        description: store.config.description,
        day1Label: store.config.day1Label,
        day2Label: store.config.day2Label,
        segments: store.config.segments,
        segmentItems: store.config.segmentItems,
        formFields: store.config.formFields,
        payment: store.config.payment,
        ticketNote: store.config.ticketNote,
        registrationOpen: store.config.registrationOpen,
      },
    });
  });

  router.get('/segment/:slug', (req, res) => {
    const store = readNafStore();
    const seg = findSegmentBySlug(store.config.segmentItems, String(req.params.slug || ''));
    if (!seg) {
      res.status(404).json({ error: 'Segment not found.' });
      return;
    }
    const seatsTaken = store.registrations.filter(
      (r) => r.segmentSlug === seg.slug && r.status !== 'rejected'
    ).length;
    res.json({
      segment: {
        ...seg,
        seatsTaken,
      },
      event: {
        editionLabel: store.config.editionLabel,
        title: store.config.title,
        dateLabel: store.config.dateLabel,
        venueLabel: store.config.venueLabel,
        registrationOpen: store.config.registrationOpen,
        formFields: store.config.formFields,
        payment: store.config.payment,
      },
    });
  });

  // --- PARTICIPANT AUTHENTICATED ROUTES (CHECK GOOGLE SIGN-IN ID TOKEN) ---
  router.get('/my-registrations', requireParticipantAuth, (req, res) => {
    const user = (req as Request & { participantUser: VerifiedAuthUser }).participantUser;
    const emailNorm = user.email.toLowerCase();
    const store = readNafStore();

    const myRegs = store.registrations
      .filter((r) => r.participantUid === user.uid || r.emailNorm === emailNorm)
      .map(({ emailNorm: _e, phoneNorm: _p, qrSecret: _q, transactionIdNorm: _t, ...rest }) => {
        const seg = findSegmentBySlug(store.config.segmentItems, rest.segmentSlug || rest.segment);
        return {
          ...rest,
          needsFileUpload: Boolean(seg?.needsFileUpload),
        };
      });

    const unifiedTicket = store.tickets.find(
      (t) => t.ownerUid === user.uid || t.ownerEmailNorm === emailNorm
    );
    const hasVerified = myRegs.some((r) => r.status === 'verified');
    const ticket = unifiedTicket && hasVerified ? buildPublicTicket(store, unifiedTicket) : null;

    res.json({
      config: {
        editionLabel: store.config.editionLabel,
        title: store.config.title,
        dateLabel: store.config.dateLabel,
        venueLabel: store.config.venueLabel,
        day1Label: store.config.day1Label,
        day2Label: store.config.day2Label,
        payment: store.config.payment,
      },
      registrations: myRegs,
      ticket,
    });
  });

  // Lensation / file-upload entry (any file type up to 20 MB, saved server-side + forwarded to Drive "NAF Lensation")
  router.post(
    '/upload-entry',
    requireParticipantAuth,
    express.json({ limit: '30mb' }),
    async (req, res) => {
      const user = (req as Request & { participantUser: VerifiedAuthUser }).participantUser;
      const b = req.body || {};
      const segmentSlug = sanitizeText(b.segmentSlug, 80);
      const rawName = sanitizeText(b.fileName, 140);
      const mimeType = sanitizeText(b.mimeType, 120) || 'application/octet-stream';
      const base64Data = typeof b.base64Data === 'string' ? b.base64Data : '';

      const storeCheck = readNafStore();
      const seg = findSegmentBySlug(storeCheck.config.segmentItems, segmentSlug);
      if (!seg || !seg.needsFileUpload) {
        res.status(400).json({ error: 'This segment does not accept file uploads.' });
        return;
      }
      const emailNorm = user.email.toLowerCase();
      const approvedReg = storeCheck.registrations.find(
        (r) =>
          (r.participantUid === user.uid || r.emailNorm === emailNorm) &&
          r.segmentSlug === seg.slug &&
          r.status === 'verified'
      );
      if (!approvedReg) {
        res.status(403).json({
          error: 'Your registration must be approved (Verified) before you can upload your entry.',
        });
        return;
      }
      if (!base64Data) {
        res.status(400).json({ error: 'No file data received.' });
        return;
      }

      const cleanBase64 = base64Data.includes(',') ? base64Data.split(',')[1] : base64Data;
      const buffer = Buffer.from(cleanBase64, 'base64');
      if (buffer.length === 0) {
        res.status(400).json({ error: 'Uploaded file is empty.' });
        return;
      }
      if (buffer.length > MAX_UPLOAD_BYTES) {
        res.status(413).json({
          error: 'File exceeds 20 MB. Please upload it to Google Drive and submit the shared link instead.',
        });
        return;
      }

      const fileId = `file-${crypto.randomUUID().slice(0, 12)}`;
      const safeName = sanitizeFilename(rawName);
      const storedName = `${fileId}-${safeName}`;
      const targetPath = path.resolve(NAF_UPLOAD_DIR, storedName);
      if (!targetPath.startsWith(NAF_UPLOAD_DIR + path.sep)) {
        res.status(400).json({ error: 'Invalid file destination.' });
        return;
      }
      ensureDirs();
      fs.writeFileSync(targetPath, buffer);

      // Forward to Google Apps Script Web App -> Drive folder "NAF Lensation" if configured
      let driveUrl = '';
      const appsRes = await postToAppsScript({
        action: 'uploadFile',
        segment: seg.name,
        fileName: rawName || safeName,
        mimeType,
        base64Data: cleanBase64,
        participantEmail: user.email,
        participantName: user.name,
      });
      if (appsRes && typeof appsRes.fileUrl === 'string' && appsRes.fileUrl.startsWith('https://')) {
        driveUrl = appsRes.fileUrl;
      }

      const finalUrl = driveUrl || `/api/naf/files/${fileId}`;

      await withStoreLock(() => {
        const store = readNafStore();
        store.files[fileId] = {
          fileId,
          originalName: rawName || safeName,
          storedName,
          mimeType,
          sizeBytes: buffer.length,
          ownerUid: user.uid,
          ownerEmailNorm: user.email.toLowerCase(),
          segmentSlug: seg.slug,
          driveUrl: driveUrl || undefined,
          uploadedAt: new Date().toISOString(),
        };
        writeNafStore(store);
      });

      res.status(201).json({
        ok: true,
        fileId,
        fileName: rawName || safeName,
        sizeBytes: buffer.length,
        fileUrl: finalUrl,
        driveSynced: Boolean(driveUrl),
      });
    }
  );

  // Protected file download (owner OR admin session only)
  router.get('/files/:fileId', async (req, res) => {
    const fileId = sanitizeId(req.params.fileId);
    const store = readNafStore();
    const meta = store.files[fileId];
    if (!meta) {
      res.status(404).json({ error: 'File not found.' });
      return;
    }

    // Check either admin session or Supabase owner token
    const authHeader = String(req.headers.authorization || '');
    let allowed = false;
    if (authHeader.startsWith('Bearer ')) {
      const token = authHeader.slice(7).trim();
      const user = await verifySupabaseAccessToken(token).catch(() => null);
      if (user && (user.uid === meta.ownerUid || user.email.toLowerCase() === meta.ownerEmailNorm)) {
        allowed = true;
      }
    }
    if (!allowed) {
      // Fall back to admin session verification via the provided middleware
      let adminOk = false;
      await new Promise<void>((resolve) => {
        const mockRes = {
          status: () => ({ json: () => resolve() }),
        } as unknown as Response;
        requireAdminSession(req, mockRes, () => {
          adminOk = true;
          resolve();
        });
      });
      allowed = adminOk;
    }
    if (!allowed) {
      res.status(403).json({ error: 'You do not have permission to access this file.' });
      return;
    }

    const resolved = path.resolve(NAF_UPLOAD_DIR, meta.storedName);
    if (!resolved.startsWith(NAF_UPLOAD_DIR + path.sep) || !fs.existsSync(resolved)) {
      res.status(404).json({ error: 'Stored file missing on server.' });
      return;
    }
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${sanitizeFilename(meta.originalName)}"`
    );
    res.type(meta.mimeType || 'application/octet-stream');
    res.sendFile(resolved);
  });

  // Participant segment registration (requires Google Sign-In; one person may join MANY segments, each ONLY ONCE)
  router.post('/register', requireParticipantAuth, async (req, res) => {
    const user = (req as Request & { participantUser: VerifiedAuthUser }).participantUser;
    const b = req.body || {};

    const result = await withStoreLock(async () => {
      const store = readNafStore();
      if (!store.config.registrationOpen) {
        return { status: 403, body: { error: 'Registration is currently closed.' } };
      }

      const name = sanitizeText(b.name, 100) || user.name;
      const email = user.email;
      const emailNorm = email.toLowerCase();
      const phone = sanitizeText(b.phone, 32);
      const phoneNorm = normalizePhone(phone);
      const institute = store.config.formFields.instituteEnabled
        ? sanitizeText(b.institute, 140)
        : '';
      const className = store.config.formFields.classEnabled
        ? sanitizeText(b.className, 60)
        : '';

      const selectedSegment =
        (b.segmentSlug && findSegmentBySlug(store.config.segmentItems, String(b.segmentSlug))) ||
        (b.segment && findSegmentByName(store.config.segmentItems, String(b.segment)));

      if (!selectedSegment) {
        return { status: 400, body: { error: 'Please select a valid event segment.' } };
      }
      if (name.length < 2) {
        return { status: 400, body: { error: 'Please enter your full name.' } };
      }
      if (store.config.formFields.phoneRequired && phoneNorm.length < 8) {
        return { status: 400, body: { error: 'Please enter a valid phone number.' } };
      }
      if (
        store.config.formFields.instituteEnabled &&
        store.config.formFields.instituteRequired &&
        institute.length < 2
      ) {
        return { status: 400, body: { error: 'Please enter your school or college name.' } };
      }
      if (
        store.config.formFields.classEnabled &&
        store.config.formFields.classRequired &&
        className.length < 1
      ) {
        return { status: 400, body: { error: 'Please enter your class or grade.' } };
      }

      // Per-segment duplicate prevention: same user CAN join different segments, NOT the same one twice!
      const duplicate = store.registrations.find(
        (r) =>
          (r.participantUid === user.uid || r.emailNorm === emailNorm) &&
          r.segmentSlug === selectedSegment.slug
      );
      if (duplicate) {
        return {
          status: 409,
          body: {
            error: `You have already registered for ${selectedSegment.name} (Reg ID: ${duplicate.regId}). You can view it in My Registrations.`,
            regId: duplicate.regId,
          },
        };
      }

      // Seat limit check (0 = unlimited)
      const seatLimit = Number(selectedSegment.seatLimit) || 0;
      if (seatLimit > 0) {
        const activeSeats = store.registrations.filter(
          (r) => r.segmentSlug === selectedSegment.slug && r.status !== 'rejected'
        ).length;
        if (activeSeats >= seatLimit) {
          return {
            status: 409,
            body: { error: `${selectedSegment.name} is full (${seatLimit} seat limit reached).` },
          };
        }
      }

      // Decoupled payment validation for paid segments (fee > 0)
      const paymentCheck = validatePaymentSubmission(selectedSegment.fee, {
        paymentMethod: b.paymentMethod,
        senderNumber: b.senderNumber,
        transactionId: b.transactionId,
      });
      if (!paymentCheck.ok) {
        return { status: 400, body: { error: paymentCheck.error } };
      }

      // Strictly block already-used Transaction IDs across active registrations
      if (paymentCheck.data.transactionIdNorm) {
        const existingTxn = findDuplicateTransactionId(
          store.registrations,
          paymentCheck.data.transactionIdNorm
        );
        if (existingTxn) {
          return {
            status: 409,
            body: {
              error: `Transaction ID "${paymentCheck.data.transactionId}" has already been used. Please check your payment receipt and enter a unique Transaction ID.`,
            },
          };
        }
      }

      // File upload (when enabled on a segment like Lensation) happens AFTER approval inside My Registrations
      const fileUrl = '';
      const fileName = '';
      const fileSizeBytes: number | undefined = undefined;
      const fileSource: 'upload' | 'drive_link' | 'none' = 'none';
      const fileId = '';
      const driveSynced = false;

      const existingRegIds = new Set(store.registrations.map((r) => r.regId));
      const regId = generateRegId(existingRegIds);
      const now = new Date().toISOString();

      const record: StoredRegistration = {
        id: `reg-${crypto.randomUUID().slice(0, 10)}`,
        regId,
        ticketId: '',
        participantUid: user.uid,
        name,
        email,
        emailNorm,
        phone,
        phoneNorm,
        institute,
        className,
        segment: selectedSegment.name,
        segmentSlug: selectedSegment.slug,
        segmentCategory: selectedSegment.category,
        fee: selectedSegment.fee,
        paymentMethod: paymentCheck.data.paymentMethod,
        senderNumber: paymentCheck.data.senderNumber || undefined,
        transactionId: paymentCheck.data.transactionId || undefined,
        transactionIdNorm: paymentCheck.data.transactionIdNorm || undefined,
        amountPaid: paymentCheck.data.amount,
        fileUrl: fileUrl || undefined,
        fileName: fileName || undefined,
        fileSizeBytes,
        fileSource,
        fileId: fileId || undefined,
        driveSynced,
        status: 'pending',
        createdAt: now,
        mailStatus: 'not_sent',
        mailCount: 0,
        goodies: {},
      };

      store.registrations.unshift(record);
      pushAudit(
        store,
        'REGISTRATION_SUBMITTED',
        user.email,
        `${name} registered for ${selectedSegment.name} (৳${selectedSegment.fee}${
          record.transactionId ? `, ${record.paymentMethod?.toUpperCase()} Txn: ${record.transactionId}` : ', Free'
        })`,
        regId
      );
      writeNafStore(store);

      // Push row to Google Apps Script (separate tab per segment) asynchronously if configured
      const appsRes = await postToAppsScript({
        action: 'register',
        regId: record.regId,
        segment: record.segment,
        segmentSlug: record.segmentSlug,
        category: record.segmentCategory,
        fee: record.fee,
        amount: record.amountPaid ?? record.fee,
        paymentMethod: record.paymentMethod || 'free',
        senderNumber: record.senderNumber || '',
        transactionId: record.transactionId || '',
        rejectionReason: '',
        name: record.name,
        email: record.email,
        phone: record.phone,
        institute: record.institute,
        className: record.className,
        fileUrl: record.fileUrl || '',
        status: 'Pending',
        createdAt: record.createdAt,
      });
      if (appsRes?.ok) {
        record.sheetRowSyncedAt = new Date().toISOString();
        writeNafStore(store);
      }

      return {
        status: 201,
        body: {
          ok: true,
          status: 'pending',
          regId: record.regId,
          referenceId: record.regId,
          segment: selectedSegment.name,
          segmentSlug: selectedSegment.slug,
          segmentCategory: selectedSegment.category,
          fee: selectedSegment.fee,
          paymentMethod: record.paymentMethod,
          transactionId: record.transactionId,
          fileUrl: record.fileUrl,
          driveSynced: record.driveSynced,
          message:
            selectedSegment.fee > 0
              ? 'Payment submitted! Verification is pending. Once our team verifies your payment, your unified QR ticket will appear in My Registrations and be emailed to you.'
              : 'Registration submitted! Verification is pending. Once verified, your unified QR ticket will appear in My Registrations and be emailed to you.',
        },
      };
    });

    res.status(result.status).json(result.body);
  });

  // Allow rejected participants to resubmit payment details (method, sender number, Transaction ID)
  router.post('/my-registrations/:regId/resubmit-payment', requireParticipantAuth, async (req, res) => {
    const user = (req as Request & { participantUser: VerifiedAuthUser }).participantUser;
    const emailNorm = user.email.toLowerCase();
    const targetRegId = sanitizeText(req.params.regId, 40).toUpperCase();
    const b = req.body || {};

    const result = await withStoreLock(async () => {
      const store = readNafStore();
      const reg = store.registrations.find(
        (r) =>
          (r.regId.toUpperCase() === targetRegId || r.id.toUpperCase() === targetRegId) &&
          (r.participantUid === user.uid || r.emailNorm === emailNorm)
      );
      if (!reg) {
        return { status: 404, body: { error: 'Registration not found for your account.' } };
      }
      if (reg.status !== 'rejected') {
        return {
          status: 400,
          body: { error: 'Only rejected registrations can resubmit payment details.' },
        };
      }

      const paymentCheck = validatePaymentSubmission(reg.fee, {
        paymentMethod: b.paymentMethod,
        senderNumber: b.senderNumber,
        transactionId: b.transactionId,
      });
      if (!paymentCheck.ok) {
        return { status: 400, body: { error: paymentCheck.error } };
      }

      const existingTxn = findDuplicateTransactionId(
        store.registrations,
        paymentCheck.data.transactionIdNorm,
        reg.regId
      );
      if (existingTxn) {
        return {
          status: 409,
          body: {
            error: `Transaction ID "${paymentCheck.data.transactionId}" has already been used. Please enter a new unique Transaction ID.`,
          },
        };
      }

      reg.paymentMethod = paymentCheck.data.paymentMethod;
      reg.senderNumber = paymentCheck.data.senderNumber || undefined;
      reg.transactionId = paymentCheck.data.transactionId || undefined;
      reg.transactionIdNorm = paymentCheck.data.transactionIdNorm || undefined;
      reg.amountPaid = paymentCheck.data.amount;
      reg.status = 'pending';
      reg.rejectionReason = undefined;

      pushAudit(
        store,
        'PAYMENT_RESUBMITTED',
        user.email,
        `${reg.name} resubmitted ${reg.paymentMethod?.toUpperCase()} payment for ${reg.segment} (Txn: ${reg.transactionId || 'N/A'})`,
        reg.regId
      );
      writeNafStore(store);

      const appsRes = await postToAppsScript({
        action: 'register',
        regId: reg.regId,
        segment: reg.segment,
        segmentSlug: reg.segmentSlug,
        category: reg.segmentCategory,
        fee: reg.fee,
        amount: reg.amountPaid ?? reg.fee,
        paymentMethod: reg.paymentMethod || 'free',
        senderNumber: reg.senderNumber || '',
        transactionId: reg.transactionId || '',
        rejectionReason: '',
        name: reg.name,
        email: reg.email,
        phone: reg.phone,
        institute: reg.institute,
        className: reg.className,
        fileUrl: reg.fileUrl || '',
        status: 'Pending',
        forceStatusUpdate: true,
        createdAt: reg.createdAt,
      });
      if (appsRes?.ok) {
        reg.sheetRowSyncedAt = new Date().toISOString();
        writeNafStore(store);
      }

      const { emailNorm: _e, phoneNorm: _p, qrSecret: _q, transactionIdNorm: _t, ...clean } = reg;
      return {
        status: 200,
        body: {
          ok: true,
          registration: clean,
          message: 'Payment resubmitted! Status is back to Pending for organizer verification.',
        },
      };
    });

    res.status(result.status).json(result.body);
  });

  // Submit or replace entry file / Google Drive link ONLY AFTER registration is approved (verified)
  router.post('/my-registrations/:regId/submit-file', requireParticipantAuth, async (req, res) => {
    const user = (req as Request & { participantUser: VerifiedAuthUser }).participantUser;
    const emailNorm = user.email.toLowerCase();
    const targetRegId = sanitizeText(req.params.regId, 40).toUpperCase();
    const b = req.body || {};

    const result = await withStoreLock(async () => {
      const store = readNafStore();
      const reg = store.registrations.find(
        (r) =>
          (r.regId.toUpperCase() === targetRegId || r.id.toUpperCase() === targetRegId) &&
          (r.participantUid === user.uid || r.emailNorm === emailNorm)
      );
      if (!reg) {
        return { status: 404, body: { error: 'Registration not found for your account.' } };
      }

      const seg = findSegmentBySlug(store.config.segmentItems, reg.segmentSlug || reg.segment);
      if (!seg || !seg.needsFileUpload) {
        return { status: 400, body: { error: 'This segment does not accept file submissions.' } };
      }

      if (reg.status !== 'verified') {
        return {
          status: 403,
          body: {
            error: 'Your registration must be approved (Verified) before you can submit your entry file.',
          },
        };
      }

      const submittedFileId = sanitizeId(b.fileId);
      const submittedDriveLink = sanitizeText(b.driveLink, 500);

      if (submittedFileId) {
        const meta = store.files[submittedFileId];
        if (!meta || (meta.ownerUid !== user.uid && meta.ownerEmailNorm !== emailNorm)) {
          return {
            status: 400,
            body: { error: 'Uploaded file could not be verified. Please upload again.' },
          };
        }
        reg.fileId = meta.fileId;
        reg.fileUrl = meta.driveUrl || `/api/naf/files/${meta.fileId}`;
        reg.fileName = meta.originalName;
        reg.fileSizeBytes = meta.sizeBytes;
        reg.fileSource = 'upload';
        reg.driveSynced = Boolean(meta.driveUrl);
      } else if (submittedDriveLink) {
        if (!isValidDriveLink(submittedDriveLink)) {
          return {
            status: 400,
            body: {
              error: 'Please provide a valid shared Google Drive link (https://drive.google.com/...).',
            },
          };
        }
        reg.fileId = undefined;
        reg.fileUrl = submittedDriveLink;
        reg.fileName = 'Google Drive Link';
        reg.fileSizeBytes = undefined;
        reg.fileSource = 'drive_link';
        reg.driveSynced = true;
      } else {
        return {
          status: 400,
          body: { error: 'Please upload a file (up to 20 MB) or provide a Google Drive link.' },
        };
      }

      pushAudit(
        store,
        'ENTRY_FILE_SUBMITTED',
        user.email,
        `${reg.name} submitted ${reg.fileName || 'entry file'} for ${reg.segment}`,
        reg.regId
      );
      writeNafStore(store);

      // Update File link column inside the segment tab in Google Sheet (preserving Status & Mail status)
      const appsRes = await postToAppsScript({
        action: 'register',
        regId: reg.regId,
        segment: reg.segment,
        segmentSlug: reg.segmentSlug,
        category: reg.segmentCategory,
        fee: reg.fee,
        name: reg.name,
        email: reg.email,
        phone: reg.phone,
        institute: reg.institute,
        className: reg.className,
        fileUrl: reg.fileUrl || '',
        status: 'Verified',
        createdAt: reg.createdAt,
      });
      if (appsRes?.ok) {
        reg.sheetRowSyncedAt = new Date().toISOString();
        writeNafStore(store);
      }

      const { emailNorm: _e, phoneNorm: _p, qrSecret: _q, ...clean } = reg;
      return {
        status: 200,
        body: {
          ok: true,
          registration: { ...clean, needsFileUpload: true },
          message: 'Your entry has been submitted successfully!',
        },
      };
    });

    res.status(result.status).json(result.body);
  });

  // Verified participant's unified ticket link (requires BOTH ticketId and long random qrSecret)
  router.get('/ticket/:ticketId', (req, res) => {
    const ticketId = sanitizeText(req.params.ticketId, 32).toUpperCase();
    const code = sanitizeText(req.query.code, 96);
    if (!ticketId || !code) {
      res.status(400).json({ error: 'Valid ticket ID and verification token are required.' });
      return;
    }
    const store = readNafStore();
    const ticket = store.tickets.find((t) => t.ticketId === ticketId);
    if (!ticket || !safeEqualStrings(ticket.qrSecret, code)) {
      res.status(404).json({ error: 'Ticket not found or invalid verification token.' });
      return;
    }
    const publicTicket = buildPublicTicket(store, ticket);
    if (publicTicket.verifiedSegments.length === 0) {
      res.status(403).json({ error: 'No verified segments on this ticket yet.' });
      return;
    }
    res.json({ ticket: publicTicket });
  });

  // Server-generated QR PNG image (protected by the long random qrSecret token)
  router.get('/ticket/:ticketId/qr.png', async (req, res) => {
    const ticketId = sanitizeText(req.params.ticketId, 32).toUpperCase();
    const code = sanitizeText(req.query.code, 96);
    if (!ticketId || !code) {
      res.status(400).send('Missing ticket verification token.');
      return;
    }
    const store = readNafStore();
    const ticket = store.tickets.find((t) => t.ticketId === ticketId);
    if (!ticket || !safeEqualStrings(ticket.qrSecret, code)) {
      res.status(404).send('Ticket not found.');
      return;
    }
    try {
      const png = await generateTicketQrBuffer(`NAF27:${ticket.ticketId}:${ticket.qrSecret}`);
      res.setHeader('Content-Type', 'image/png');
      res.setHeader('Cache-Control', 'private, max-age=3600');
      res.send(png);
    } catch {
      res.status(500).send('Failed generating QR code.');
    }
  });

  // --- GOOGLE APPS SCRIPT WEBHOOK (SHARED SECRET PROTECTED) ---
  router.post('/webhook/sheet-status', async (req, res) => {
    const { secret: expectedSecret } = getAppsScriptConfig();
    if (!expectedSecret) {
      res.status(503).json({ error: 'APPS_SCRIPT_WEBHOOK_SECRET is not configured on the server.' });
      return;
    }
    const providedSecret = String(req.body?.secret || req.headers['x-webhook-secret'] || '');
    if (!providedSecret || !safeEqualStrings(providedSecret, expectedSecret)) {
      res.status(401).json({ error: 'Invalid webhook secret.' });
      return;
    }

    const regId = sanitizeText(req.body?.regId, 40).toUpperCase();
    const rawStatus = String(req.body?.status || '').trim().toLowerCase();
    const status =
      rawStatus === 'verified' ? 'verified' : rawStatus === 'rejected' ? 'rejected' : 'pending';
    const rejectionReason = sanitizeText(req.body?.rejectionReason, 320);
    const rawMail = String(req.body?.mailStatus || '').trim().toLowerCase();
    const mailError = sanitizeText(req.body?.mailError, 300);

    const outcome = await withStoreLock(async () => {
      const store = readNafStore();
      const reg = store.registrations.find((r) => r.regId.toUpperCase() === regId || r.id === regId);
      if (!reg) {
        return { status: 404, body: { error: `Registration ${regId} not found.` } };
      }

      const prev = reg.status;
      reg.status = status;
      reg.sheetRowSyncedAt = new Date().toISOString();
      if (status === 'rejected' && rejectionReason) {
        reg.rejectionReason = rejectionReason;
      } else if (status === 'verified') {
        reg.rejectionReason = undefined;
      }

      let publicTicket = null;
      let qrPngBase64 = '';
      let qrImageUrl = '';
      let ticketSecret = '';
      if (status === 'verified') {
        reg.verifiedAt = reg.verifiedAt || new Date().toISOString();
        reg.verifiedBy = 'Google Sheet';
        const ticket = ensureUnifiedTicket(store, reg);
        ticketSecret = ticket.qrSecret;
        publicTicket = buildPublicTicket(store, ticket);
        try {
          qrPngBase64 = await generateTicketQrBase64(publicTicket.qrPayload);
        } catch {
          qrPngBase64 = '';
        }
      }

      if (rawMail === 'sent') {
        reg.mailStatus = 'sent';
        reg.mailSentAt = new Date().toISOString();
        reg.mailError = '';
        reg.mailCount = (reg.mailCount || 0) + 1;
      } else if (rawMail === 'mail pending' || rawMail === 'mail_pending') {
        reg.mailStatus = 'mail_pending';
      } else if (rawMail === 'failed') {
        reg.mailStatus = 'failed';
        reg.mailError = mailError || 'Apps Script email failed';
      }

      pushAudit(
        store,
        'SHEET_WEBHOOK_UPDATE',
        'Apps Script',
        `${reg.name} (${reg.segment}): ${prev} -> ${status}${rawMail ? `, mail=${rawMail}` : ''}${
          status === 'rejected' && rejectionReason ? `, reason=${rejectionReason}` : ''
        }`,
        reg.ticketId || reg.regId
      );
      writeNafStore(store);

      const appBaseUrl = (process.env.APP_URL || '').replace(/\/$/, '');
      const ticketUrl =
        publicTicket && appBaseUrl
          ? `${appBaseUrl}/#/naf-ticket?id=${encodeURIComponent(publicTicket.ticketId)}&code=${encodeURIComponent(ticketSecret)}`
          : '';
      if (publicTicket && appBaseUrl) {
        qrImageUrl = `${appBaseUrl}/api/naf/ticket/${encodeURIComponent(publicTicket.ticketId)}/qr.png?code=${encodeURIComponent(ticketSecret)}`;
      }

      const templateVars = {
        name: reg.name,
        ticketId: publicTicket?.ticketId || '',
        segments: publicTicket?.verifiedSegments.map((s) => s.name).join(', ') || reg.segment,
        date: store.config.dateLabel,
        venue: store.config.venueLabel,
        title: store.config.title,
        ticketLink: ticketUrl,
      };

      return {
        status: 200,
        body: {
          ok: true,
          regId: reg.regId,
          status: reg.status,
          rejectionReason: reg.rejectionReason || '',
          ticketId: publicTicket?.ticketId || '',
          ticketUrl,
          qrImageUrl,
          qrPngBase64,
          verifiedSegments: publicTicket?.verifiedSegments.map((s) => s.name) || [],
          emailSubject: renderEmailTemplate(store.config.emailSubject, templateVars),
          emailIntro: renderEmailTemplate(store.config.emailIntro, templateVars),
          ticketNote: store.config.ticketNote || '',
        },
      };
    });

    res.status(outcome.status).json(outcome.body);
  });

  // --- ADMIN ROUTES (PROTECTED BY ADMIN SESSION) ---
  router.get('/admin/overview', requireAdminSession, (_req, res) => {
    const store = readNafStore();
    const now = Date.now();
    const segmentCounts: Record<string, { total: number; pending: number; verified: number; rejected: number }> = {};
    for (const seg of store.config.segmentItems) {
      segmentCounts[seg.slug] = { total: 0, pending: 0, verified: 0, rejected: 0 };
    }

    const uniqueEmails = new Set<string>();
    const counts = {
      total: store.registrations.length,
      pending: 0,
      verified: 0,
      rejected: 0,
      uniqueParticipants: 0,
      unifiedTickets: store.tickets.length,
      mailSent: 0,
      mailPending: 0,
      mailFailed: 0,
      day1Entered: 0,
      day2Entered: 0,
    };

    for (const r of store.registrations) {
      uniqueEmails.add(r.emailNorm);
      if (r.status === 'pending') counts.pending++;
      else if (r.status === 'verified') counts.verified++;
      else if (r.status === 'rejected') counts.rejected++;
      if (r.mailStatus === 'sent') counts.mailSent++;
      else if (r.mailStatus === 'mail_pending') counts.mailPending++;
      else if (r.mailStatus === 'failed') counts.mailFailed++;

      if (!segmentCounts[r.segmentSlug]) {
        segmentCounts[r.segmentSlug] = { total: 0, pending: 0, verified: 0, rejected: 0 };
      }
      segmentCounts[r.segmentSlug].total++;
      segmentCounts[r.segmentSlug][r.status]++;
    }
    counts.uniqueParticipants = uniqueEmails.size;
    for (const t of store.tickets) {
      if (t.day1EnteredAt) counts.day1Entered++;
      if (t.day2EnteredAt) counts.day2Entered++;
    }

    const scannerPasses = store.scannerPasses.map((p) => {
      const activeSession = Boolean(
        !p.revokedAt &&
          p.sessionTokenHash &&
          new Date(p.expiresAt).getTime() > now &&
          p.sessionExpiresAt &&
          new Date(p.sessionExpiresAt).getTime() > now
      );
      return {
        id: p.id,
        label: p.label,
        status: passStatusOf(p, now),
        createdAt: p.createdAt,
        expiresAt: p.expiresAt,
        usedAt: p.usedAt,
        revokedAt: p.revokedAt,
        activeSession,
        sessionExpiresAt: activeSession ? p.sessionExpiresAt : undefined,
        deviceLabel: activeSession ? p.deviceLabel : p.deviceLabel,
        lastSeenAt: p.lastSeenAt,
      };
    });

    const registrations = store.registrations.map(({ emailNorm: _e, phoneNorm: _p, qrSecret: _q, transactionIdNorm: _t, ...rest }) => {
      const ticket = rest.ticketId ? store.tickets.find((t) => t.ticketId === rest.ticketId) : undefined;
      return {
        ...rest,
        day1EnteredAt: ticket?.day1EnteredAt || rest.day1EnteredAt,
        day1ScannedBy: ticket?.day1ScannedBy || rest.day1ScannedBy,
        day2EnteredAt: ticket?.day2EnteredAt || rest.day2EnteredAt,
        day2ScannedBy: ticket?.day2ScannedBy || rest.day2ScannedBy,
        goodies: ticket?.goodies || rest.goodies || {},
      };
    });

    const paymentTotals = computeVerifiedTotalsBySegment(store.registrations, store.config.segmentItems);
    const appsCfg = getAppsScriptConfig();
    res.json({
      config: store.config,
      registrations,
      segmentCounts,
      paymentTotals,
      counts,
      scannerPasses,
      auditLogs: store.auditLogs.slice(0, 250),
      integrations: {
        appsScriptConfigured: Boolean(appsCfg.url && appsCfg.secret),
        webhookSecretConfigured: Boolean(appsCfg.secret),
        supabaseConfigured: isSupabaseServerConfigured(),
      },
    });
  });

  // Expose the copy-paste Apps Script file strictly to authenticated admins
  router.get('/admin/apps-script', requireAdminSession, (_req, res) => {
    if (!fs.existsSync(APPS_SCRIPT_PATH)) {
      res.status(404).json({ error: 'Apps Script template not found.' });
      return;
    }
    res.json({
      filename: 'NAF2027_Code.gs',
      code: fs.readFileSync(APPS_SCRIPT_PATH, 'utf8'),
    });
  });

  router.get('/admin/ticket/:ticketId', requireAdminSession, (req, res) => {
    const ticketId = sanitizeText(req.params.ticketId, 32).toUpperCase();
    const store = readNafStore();
    const ticket = store.tickets.find((t) => t.ticketId === ticketId);
    if (!ticket) {
      res.status(404).json({ error: 'Ticket not found.' });
      return;
    }
    res.json({ ticket: buildPublicTicket(store, ticket) });
  });

  router.put('/admin/config', requireAdminSession, async (req, res) => {
    const outcome = await withStoreLock(() => {
      const store = readNafStore();
      const b = req.body || {};

      // Security requirement: changing payment numbers (bKash or Nagad) requires ADMIN_PASS_2 again and is audit-logged
      const prevBkash = (store.config.payment?.bkashNumber || '').trim();
      const prevNagad = (store.config.payment?.nagadNumber || '').trim();
      const nextBkash =
        b.payment && typeof b.payment.bkashNumber === 'string'
          ? sanitizeText(b.payment.bkashNumber, 24)
          : prevBkash;
      const nextNagad =
        b.payment && typeof b.payment.nagadNumber === 'string'
          ? sanitizeText(b.payment.nagadNumber, 24)
          : prevNagad;
      const nextPayNote =
        b.payment && typeof b.payment.note === 'string'
          ? sanitizeText(b.payment.note, 400) || DEFAULT_PAYMENT_NOTE
          : store.config.payment?.note || DEFAULT_PAYMENT_NOTE;

      const paymentNumbersChanged = nextBkash !== prevBkash || nextNagad !== prevNagad;
      if (paymentNumbersChanged) {
        const secondPassword = typeof b.secondPassword === 'string' ? b.secondPassword : '';
        if (!verifySecondPassword || !verifySecondPassword(secondPassword)) {
          return {
            status: 403,
            body: {
              error: 'Changing bKash or Nagad payment numbers requires your second admin password.',
              requireSecondPassword: true,
            },
          };
        }
      }

      const segmentItems =
        Array.isArray(b.segmentItems) && b.segmentItems.length > 0
          ? normalizeSegmentItems(b.segmentItems, store.config.segmentItems)
          : Array.isArray(b.segments) && b.segments.length > 0
            ? normalizeSegmentItems(b.segments, store.config.segmentItems)
            : store.config.segmentItems;
      const segments = segmentItems.map((s) => s.name);
      const goodiesList = Array.isArray(b.goodiesList)
        ? b.goodiesList
            .map((s: unknown) => sanitizeText(s, 60))
            .filter(Boolean)
            .slice(0, 20)
        : store.config.goodiesList;

      const rawSheetId = sanitizeText(b.sheetSpreadsheetId, 160);
      const sheetIdMatch = rawSheetId.match(/\/spreadsheets\/d\/([a-zA-Z0-9\-_]+)/);
      const sheetSpreadsheetId = sheetIdMatch
        ? sheetIdMatch[1]
        : rawSheetId.replace(/[^a-zA-Z0-9\-_]/g, '');

      store.config = {
        editionLabel: sanitizeText(b.editionLabel, 60) || store.config.editionLabel,
        title: sanitizeText(b.title, 140) || store.config.title,
        subtitle: sanitizeText(b.subtitle, 450),
        dateLabel: sanitizeText(b.dateLabel, 80) || store.config.dateLabel,
        venueLabel: sanitizeText(b.venueLabel, 140) || store.config.venueLabel,
        countdownTargetIso: sanitizeText(b.countdownTargetIso, 40) || store.config.countdownTargetIso,
        description: sanitizeText(b.description, 2000),
        day1Label: sanitizeText(b.day1Label, 60) || store.config.day1Label,
        day2Label: sanitizeText(b.day2Label, 60) || store.config.day2Label,
        segments,
        segmentItems,
        goodiesList: goodiesList.length > 0 ? goodiesList : store.config.goodiesList,
        formFields: {
          phoneRequired: Boolean(b.formFields?.phoneRequired ?? store.config.formFields.phoneRequired),
          instituteEnabled: Boolean(b.formFields?.instituteEnabled ?? store.config.formFields.instituteEnabled),
          instituteRequired: Boolean(b.formFields?.instituteRequired ?? store.config.formFields.instituteRequired),
          classEnabled: Boolean(b.formFields?.classEnabled ?? store.config.formFields.classEnabled),
          classRequired: Boolean(b.formFields?.classRequired ?? store.config.formFields.classRequired),
        },
        sheetSpreadsheetId,
        sheetTabName: sanitizeText(b.sheetTabName, 80),
        emailSubject: sanitizeText(b.emailSubject, 200) || store.config.emailSubject,
        emailIntro: sanitizeText(b.emailIntro, 1500) || store.config.emailIntro,
        ticketNote: sanitizeText(b.ticketNote, 320) || store.config.ticketNote,
        payment: {
          bkashNumber: nextBkash,
          nagadNumber: nextNagad,
          note: nextPayNote,
        },
        registrationOpen: Boolean(b.registrationOpen ?? store.config.registrationOpen),
        updatedAt: new Date().toISOString(),
      };
      if (paymentNumbersChanged) {
        pushAudit(
          store,
          'PAYMENT_NUMBER_CHANGED',
          'Admin (Re-authenticated)',
          `Updated payment numbers — bKash: "${prevBkash || 'unset'}" -> "${nextBkash || 'unset'}", Nagad: "${prevNagad || 'unset'}" -> "${nextNagad || 'unset'}"`
        );
      } else {
        pushAudit(store, 'CONFIG_UPDATED', 'Admin', 'Updated NAF event details, segments, payment note, or email template');
      }
      writeNafStore(store);
      return { status: 200, body: { ok: true, config: store.config, paymentNumbersChanged } };
    });
    res.status(outcome.status).json(outcome.body);
  });

  // Admin: Edit any participant registration record
  router.put('/admin/registrations/:id', requireAdminSession, async (req, res) => {
    const id = sanitizeId(req.params.id);
    const b = req.body || {};

    const outcome = await withStoreLock(() => {
      const store = readNafStore();
      const reg = store.registrations.find((r) => r.id === id || r.regId === id);
      if (!reg) return { status: 404, body: { error: 'Registration not found.' } };

      const nextTxn =
        typeof b.transactionId === 'string' ? normalizeTxnId(b.transactionId) : reg.transactionId || '';
      if (nextTxn && nextTxn !== (reg.transactionIdNorm || '')) {
        const dup = findDuplicateTransactionId(store.registrations, nextTxn, reg.regId);
        if (dup) {
          return {
            status: 409,
            body: { error: `Transaction ID "${nextTxn}" is already used by ${dup.regId}.` },
          };
        }
      }

      if (typeof b.name === 'string' && b.name.trim()) reg.name = sanitizeText(b.name, 100);
      if (typeof b.phone === 'string') {
        reg.phone = sanitizeText(b.phone, 32);
        reg.phoneNorm = normalizePhone(reg.phone);
      }
      if (typeof b.institute === 'string') reg.institute = sanitizeText(b.institute, 140);
      if (typeof b.className === 'string') reg.className = sanitizeText(b.className, 60);
      if (b.paymentMethod === 'bkash' || b.paymentMethod === 'nagad' || b.paymentMethod === 'free') {
        reg.paymentMethod = b.paymentMethod;
      }
      if (typeof b.senderNumber === 'string') {
        reg.senderNumber = normalizeSenderNumber(b.senderNumber) || undefined;
      }
      if (typeof b.transactionId === 'string') {
        reg.transactionId = nextTxn || undefined;
        reg.transactionIdNorm = nextTxn || undefined;
      }
      if (b.amountPaid !== undefined || b.fee !== undefined) {
        const val = Math.max(0, Math.round(Number(b.amountPaid ?? b.fee) || 0));
        reg.fee = val;
        reg.amountPaid = val;
      }
      if (b.status === 'pending' || b.status === 'verified' || b.status === 'rejected') {
        reg.status = b.status;
        if (b.status === 'verified') {
          reg.verifiedAt = reg.verifiedAt || new Date().toISOString();
          reg.verifiedBy = 'Admin Panel';
          reg.rejectionReason = undefined;
          ensureUnifiedTicket(store, reg);
        } else if (b.status === 'rejected') {
          reg.rejectionReason = sanitizeText(b.rejectionReason, 320) || reg.rejectionReason;
        } else {
          reg.rejectionReason = undefined;
        }
      } else if (typeof b.rejectionReason === 'string') {
        reg.rejectionReason = sanitizeText(b.rejectionReason, 320) || undefined;
      }

      pushAudit(store, 'REGISTRATION_EDITED', 'Admin', `Updated record for ${reg.name} (${reg.segment})`, reg.regId);
      writeNafStore(store);
      const { emailNorm: _e, phoneNorm: _p, qrSecret: _q, transactionIdNorm: _t, ...clean } = reg;
      return { status: 200, body: { ok: true, registration: clean } };
    });

    res.status(outcome.status).json(outcome.body);
  });

  router.post('/admin/registrations/:id/verify', requireAdminSession, async (req, res) => {
    const id = sanitizeId(req.params.id);
    const status = req.body?.status;
    const source = sanitizeText(req.body?.source, 40) || 'Admin Panel';
    const rejectionReason = sanitizeText(req.body?.rejectionReason, 320);
    if (status !== 'verified' && status !== 'rejected' && status !== 'pending') {
      res.status(400).json({ error: 'Invalid status.' });
      return;
    }

    const outcome = await withStoreLock(async () => {
      const store = readNafStore();
      const reg = store.registrations.find((r) => r.id === id || r.regId === id || r.ticketId === id);
      if (!reg) return { status: 404, body: { error: 'Registration not found.' } };

      const prev = reg.status;
      reg.status = status;
      let publicTicket = null;
      let qrPngBase64 = '';
      if (status === 'verified') {
        reg.verifiedAt = new Date().toISOString();
        reg.verifiedBy = source;
        reg.rejectionReason = undefined;
        const ticket = ensureUnifiedTicket(store, reg);
        publicTicket = buildPublicTicket(store, ticket);
        try {
          qrPngBase64 = await generateTicketQrBase64(publicTicket.qrPayload);
        } catch {
          qrPngBase64 = '';
        }
      } else if (status === 'rejected') {
        reg.rejectionReason = rejectionReason || reg.rejectionReason || 'Payment could not be verified.';
      } else {
        reg.rejectionReason = undefined;
      }

      pushAudit(
        store,
        status === 'verified' ? 'REGISTRATION_VERIFIED' : `STATUS_${status.toUpperCase()}`,
        source,
        `${reg.name} (${reg.segment}): ${prev} -> ${status}${
          status === 'rejected' && reg.rejectionReason ? ` (${reg.rejectionReason})` : ''
        }`,
        reg.ticketId || reg.regId
      );
      writeNafStore(store);

      // Keep Google Sheet in sync when admin verifies or rejects (triggers one-time email with QR if configured)
      const appBaseUrl = (process.env.APP_URL || '').replace(/\/$/, '');
      const ticketObj = reg.ticketId ? store.tickets.find((t) => t.ticketId === reg.ticketId) : undefined;
      const ticketUrl =
        publicTicket && appBaseUrl && ticketObj
          ? `${appBaseUrl}/#/naf-ticket?id=${encodeURIComponent(publicTicket.ticketId)}&code=${encodeURIComponent(ticketObj.qrSecret)}`
          : '';
      const templateVars = {
        name: reg.name,
        ticketId: publicTicket?.ticketId || '',
        segments: publicTicket?.verifiedSegments.map((s) => s.name).join(', ') || reg.segment,
        date: store.config.dateLabel,
        venue: store.config.venueLabel,
        title: store.config.title,
        ticketLink: ticketUrl,
      };
      const sheetSync = await postToAppsScript({
        action: 'updateStatus',
        regId: reg.regId,
        segment: reg.segment,
        status: status === 'verified' ? 'Verified' : status === 'rejected' ? 'Rejected' : 'Pending',
        rejectionReason: reg.rejectionReason || '',
        ticketId: publicTicket?.ticketId || '',
        ticketUrl,
        verifiedSegments: publicTicket?.verifiedSegments.map((s) => s.name) || [],
        emailSubject: renderEmailTemplate(store.config.emailSubject, templateVars),
        emailIntro: renderEmailTemplate(store.config.emailIntro, templateVars),
        ticketNote: store.config.ticketNote || '',
        qrPngBase64,
        sendEmail: status === 'verified' && reg.mailStatus !== 'sent',
      });
      if (sheetSync?.ok) {
        reg.sheetRowSyncedAt = new Date().toISOString();
        if (sheetSync.mailStatus === 'Sent' && reg.mailStatus !== 'sent') {
          reg.mailStatus = 'sent';
          reg.mailSentAt = new Date().toISOString();
          reg.mailCount = (reg.mailCount || 0) + 1;
        } else if (sheetSync.mailStatus === 'Mail pending') {
          reg.mailStatus = 'mail_pending';
        }
        writeNafStore(store);
      }

      const { emailNorm: _e, phoneNorm: _p, qrSecret: _q, transactionIdNorm: _t, ...clean } = reg;
      return { status: 200, body: { ok: true, registration: clean, ticket: publicTicket } };
    });

    res.status(outcome.status).json(outcome.body);
  });

  router.post('/admin/registrations/:id/mail-status', requireAdminSession, async (req, res) => {
    const id = sanitizeId(req.params.id);
    const b = req.body || {};
    const status = b.mailStatus;
    const errorMsg = sanitizeText(b.mailError, 300);
    const actor = sanitizeText(b.actor, 40) || 'Admin';
    const isResend = Boolean(b.isResend);
    if (status !== 'sent' && status !== 'failed' && status !== 'mail_pending') {
      res.status(400).json({ error: 'Invalid mail status.' });
      return;
    }

    const outcome = await withStoreLock(() => {
      const store = readNafStore();
      const reg = store.registrations.find((r) => r.id === id || r.regId === id || r.ticketId === id);
      if (!reg) return { status: 404, body: { error: 'Registration not found.' } };

      reg.mailStatus = status;
      if (status === 'sent') {
        reg.mailSentAt = new Date().toISOString();
        reg.mailError = '';
        reg.mailCount = (reg.mailCount || 0) + 1;
        pushAudit(
          store,
          isResend ? 'TICKET_EMAIL_RESENT' : 'TICKET_EMAIL_SENT',
          actor,
          `Ticket emailed to ${reg.email} (send #${reg.mailCount})`,
          reg.ticketId || reg.regId
        );
      } else if (status === 'mail_pending') {
        pushAudit(store, 'TICKET_EMAIL_PENDING', actor, `Marked mail pending for ${reg.email}`, reg.ticketId || reg.regId);
      } else {
        reg.mailError = errorMsg || 'Email sending failed.';
        pushAudit(store, 'TICKET_EMAIL_FAILED', actor, `Failed emailing ${reg.email}: ${reg.mailError}`, reg.ticketId || reg.regId);
      }
      writeNafStore(store);
      const { emailNorm: _e, phoneNorm: _p, qrSecret: _q, transactionIdNorm: _t, ...clean } = reg;
      return { status: 200, body: { ok: true, registration: clean } };
    });

    res.status(outcome.status).json(outcome.body);
  });

  router.post('/admin/registrations/mark-synced', requireAdminSession, async (req, res) => {
    const ids = Array.isArray(req.body?.ids) ? req.body.ids.map((x: unknown) => sanitizeId(x)) : [];
    await withStoreLock(() => {
      const store = readNafStore();
      const now = new Date().toISOString();
      const set = new Set(ids);
      for (const r of store.registrations) {
        if (set.size === 0 || set.has(r.id)) {
          r.sheetRowSyncedAt = now;
        }
      }
      pushAudit(store, 'SHEET_SYNCED', 'Admin', `Synced ${set.size || store.registrations.length} registrations to Google Sheet`);
      writeNafStore(store);
    });
    res.json({ ok: true });
  });

  router.post('/admin/push-all-to-sheet', requireAdminSession, async (_req, res) => {
    const appsCfg = getAppsScriptConfig();
    if (!appsCfg.url || !appsCfg.secret) {
      res.status(400).json({
        error: 'Set APPS_SCRIPT_WEBAPP_URL and APPS_SCRIPT_WEBHOOK_SECRET in server Secrets first.',
      });
      return;
    }
    const store = readNafStore();
    const result = await postToAppsScript({
      action: 'syncAll',
      rows: store.registrations.map((r) => ({
        regId: r.regId,
        ticketId: r.ticketId,
        segment: r.segment,
        segmentSlug: r.segmentSlug,
        category: r.segmentCategory,
        fee: r.fee,
        amount: r.amountPaid ?? r.fee,
        paymentMethod: r.paymentMethod || (r.fee > 0 ? '' : 'free'),
        senderNumber: r.senderNumber || '',
        transactionId: r.transactionId || '',
        rejectionReason: r.rejectionReason || '',
        name: r.name,
        email: r.email,
        phone: r.phone,
        institute: r.institute,
        className: r.className,
        fileUrl: r.fileUrl || '',
        status: r.status === 'verified' ? 'Verified' : r.status === 'rejected' ? 'Rejected' : 'Pending',
        mailStatus:
          r.mailStatus === 'sent'
            ? 'Sent'
            : r.mailStatus === 'mail_pending'
              ? 'Mail pending'
              : r.mailStatus === 'failed'
                ? 'Failed'
                : 'Not sent',
        createdAt: r.createdAt,
      })),
    });
    if (!result?.ok) {
      res.status(502).json({ error: 'Apps Script Web App did not respond successfully.' });
      return;
    }
    res.json({ ok: true, synced: store.registrations.length });
  });

  router.post('/admin/seed-test-data', requireAdminSession, async (_req, res) => {
    const added = await withStoreLock(() => {
      const store = readNafStore();
      const seed = buildSeedData();
      let count = 0;
      for (const t of seed.tickets) {
        if (!store.tickets.some((x) => x.ticketId === t.ticketId)) {
          store.tickets.push(t);
        }
      }
      for (const r of seed.registrations) {
        if (!store.registrations.some((x) => x.regId === r.regId)) {
          store.registrations.push(r);
          count++;
        }
      }
      pushAudit(store, 'TEST_DATA_SEEDED', 'Admin', `Restored ${count} test registration(s)`);
      writeNafStore(store);
      return count;
    });
    res.json({ ok: true, added });
  });

  router.delete('/admin/registrations/:id', requireAdminSession, async (req, res) => {
    const id = sanitizeId(req.params.id);
    const outcome = await withStoreLock(() => {
      const store = readNafStore();
      const found = store.registrations.find((r) => r.id === id);
      if (!found) return { status: 404, body: { error: 'Registration not found.' } };
      store.registrations = store.registrations.filter((r) => r.id !== id);
      pushAudit(store, 'REGISTRATION_DELETED', 'Admin', `Deleted ${found.name} (${found.segment})`, found.regId);
      writeNafStore(store);
      if (isSupabaseServerConfigured()) {
        void deleteRegistrationFromSupabase(id);
      }
      return { status: 200, body: { ok: true } };
    });
    res.status(outcome.status).json(outcome.body);
  });

  // Generate 2 fresh random single-use scanner codes
  router.post('/admin/scanner-codes/generate', requireAdminSession, async (req, res) => {
    const label = sanitizeText(req.body?.label, 60) || 'Gate Scanner';
    const ttlHours = Math.max(1, Math.min(72, Math.round(Number(req.body?.ttlHours) || 12)));
    const code1 = generateReadableCode();
    const code2 = generateReadableCode();
    const now = new Date();
    const expiresAt = new Date(now.getTime() + ttlHours * 60 * 60 * 1000).toISOString();

    const pass: StoredScannerPass = {
      id: `scan-${crypto.randomUUID().slice(0, 8)}`,
      label,
      code1Hash: hashSecret(code1),
      code2Hash: hashSecret(code2),
      createdAt: now.toISOString(),
      expiresAt,
    };

    await withStoreLock(() => {
      const store = readNafStore();
      store.scannerPasses.unshift(pass);
      pushAudit(store, 'SCANNER_CODES_CREATED', 'Admin', `Created 2 single-use codes for "${label}" (expires in ${ttlHours}h)`);
      writeNafStore(store);
    });

    res.status(201).json({
      ok: true,
      pass: { id: pass.id, label: pass.label, expiresAt: pass.expiresAt },
      code1,
      code2,
    });
  });

  router.post('/admin/scanner-codes/:id/revoke', requireAdminSession, async (req, res) => {
    const id = sanitizeId(req.params.id);
    const outcome = await withStoreLock(() => {
      const store = readNafStore();
      const pass = store.scannerPasses.find((p) => p.id === id);
      if (!pass) return { status: 404, body: { error: 'Scanner pass not found.' } };
      pass.revokedAt = new Date().toISOString();
      pass.sessionTokenHash = undefined;
      pass.sessionExpiresAt = undefined;
      pushAudit(store, 'SCANNER_ACCESS_REVOKED', 'Admin', `Revoked scanner access for "${pass.label}"`);
      writeNafStore(store);
      return { status: 200, body: { ok: true } };
    });
    res.status(outcome.status).json(outcome.body);
  });

  // CSV Exports (all OR per-segment via ?segment=<slug>)
  router.get('/admin/export.csv', requireAdminSession, (req, res) => {
    const store = readNafStore();
    const segmentFilter = sanitizeText(req.query.segment, 80);
    const rows =
      segmentFilter && segmentFilter !== 'all'
        ? store.registrations.filter(
            (r) => r.segmentSlug === slugifySegment(segmentFilter) || r.segment === segmentFilter
          )
        : store.registrations;

    const goodies = store.config.goodiesList;
    const headers = [
      'Reg ID',
      'Ticket ID',
      'Name',
      'Email',
      'Phone',
      'Institute',
      'Class',
      'Segment',
      'Category',
      'Fee (BDT)',
      'Payment Method',
      'Sender Number',
      'Transaction ID',
      'File Link',
      'Status',
      'Rejection Reason',
      'Registered At',
      'Verified At',
      'Verified By',
      'Mail Status',
      'Mail Sent At',
      'Mail Count',
      'Mail Error',
      'Day 1 Entry',
      'Day 1 Scanned By',
      'Day 2 Entry',
      'Day 2 Scanned By',
      ...goodies.map((g) => `Goodie: ${g}`),
    ];
    const lines = [headers.map(csvSafeCell).join(',')];
    for (const r of rows) {
      const ticket = r.ticketId ? store.tickets.find((t) => t.ticketId === r.ticketId) : undefined;
      lines.push(
        [
          r.regId,
          r.ticketId || '',
          r.name,
          r.email,
          r.phone,
          r.institute,
          r.className,
          r.segment,
          r.segmentCategory,
          r.amountPaid ?? r.fee,
          r.paymentMethod || (r.fee > 0 ? '' : 'free'),
          r.senderNumber || '',
          r.transactionId || '',
          r.fileUrl || '',
          r.status,
          r.rejectionReason || '',
          r.createdAt,
          r.verifiedAt || '',
          r.verifiedBy || '',
          r.mailStatus,
          r.mailSentAt || '',
          r.mailCount || 0,
          r.mailError || '',
          ticket?.day1EnteredAt || r.day1EnteredAt || '',
          ticket?.day1ScannedBy || r.day1ScannedBy || '',
          ticket?.day2EnteredAt || r.day2EnteredAt || '',
          ticket?.day2ScannedBy || r.day2ScannedBy || '',
          ...goodies.map((g) => {
            const entry = (ticket?.goodies || r.goodies)?.[g];
            return entry ? `${entry.givenAt} (${entry.givenBy})` : '';
          }),
        ]
          .map(csvSafeCell)
          .join(',')
      );
    }
    const safeFileSeg = segmentFilter && segmentFilter !== 'all' ? `-${slugifySegment(segmentFilter)}` : '';
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="naf-2027-registrations${safeFileSeg}.csv"`);
    res.send('\uFEFF' + lines.join('\r\n'));
  });

  router.get('/admin/audit.csv', requireAdminSession, (_req, res) => {
    const store = readNafStore();
    const headers = ['Timestamp', 'Action', 'Actor', 'Ref / Ticket ID', 'Detail'];
    const lines = [headers.map(csvSafeCell).join(',')];
    for (const l of store.auditLogs) {
      lines.push([l.timestamp, l.action, l.actor, l.ticketId || '', l.detail].map(csvSafeCell).join(','));
    }
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="naf-2027-audit-log.csv"');
    res.send('\uFEFF' + lines.join('\r\n'));
  });

  // --- ISOLATED GATE SCANNER ROUTES (TRANSACTIONAL LOCK!) ---
  router.post('/scanner/unlock', async (req, res) => {
    const ip = getClientIp(req);
    const now = Date.now();
    const lock = scannerLockMap.get(ip);
    if (lock && lock.lockedUntil > now) {
      res.status(429).json({
        error: 'Too many failed attempts. Scanner locked temporarily.',
        remainingSeconds: Math.ceil((lock.lockedUntil - now) / 1000),
      });
      return;
    }

    const code1 = sanitizeText(req.body?.code1, 32).toUpperCase().replace(/\s+/g, '');
    const code2 = sanitizeText(req.body?.code2, 32).toUpperCase().replace(/\s+/g, '');
    if (!code1 || !code2) {
      res.status(400).json({ error: 'Both access codes are required.' });
      return;
    }

    const outcome = await withStoreLock(() => {
      const store = readNafStore();
      const matched = store.scannerPasses.find(
        (p) =>
          passStatusOf(p, now) === 'active' &&
          verifySecret(code1, p.code1Hash) &&
          verifySecret(code2, p.code2Hash)
      );

      if (!matched) {
        const prevAttempts = lock && lock.lockedUntil <= now ? lock.attempts : 0;
        const attempts = prevAttempts + 1;
        const lockedUntil = attempts >= 5 ? now + 5 * 60 * 1000 : 0;
        scannerLockMap.set(ip, { attempts: attempts >= 5 ? 0 : attempts, lockedUntil });
        return {
          status: 401,
          body: {
            error:
              attempts >= 5
                ? 'Locked for 5 minutes after 5 failed attempts.'
                : 'Invalid, already used, expired, or revoked access codes.',
          },
        };
      }

      scannerLockMap.delete(ip);
      const rawToken = crypto.randomBytes(24).toString('hex');
      const expiresMs = new Date(matched.expiresAt).getTime();
      const sessionExpiresAt = matched.expiresAt;
      const maxAgeSeconds = Math.max(1, Math.floor((expiresMs - now) / 1000));
      const deviceLabel = describeDevice(req.headers['user-agent']);

      matched.usedAt = new Date(now).toISOString();
      matched.lastSeenAt = new Date(now).toISOString();
      matched.deviceLabel = deviceLabel;
      matched.sessionTokenHash = sha256Hex(rawToken);
      matched.sessionExpiresAt = sessionExpiresAt;
      pushAudit(store, 'SCANNER_UNLOCKED', matched.label, `Device (${deviceLabel}) unlocked scanner using dual pass`);
      writeNafStore(store);

      return {
        status: 200,
        rawToken,
        maxAgeSeconds,
        body: {
          ok: true,
          scannerToken: rawToken,
          label: matched.label,
          deviceLabel,
          expiresAt: sessionExpiresAt,
          day1Label: store.config.day1Label,
          day2Label: store.config.day2Label,
          goodiesList: store.config.goodiesList,
        },
      };
    });

    if (outcome.status === 200 && 'rawToken' in outcome && outcome.rawToken) {
      setScannerCookie(res, outcome.rawToken, outcome.maxAgeSeconds || 3600);
    }
    res.status(outcome.status).json(outcome.body);
  });

  // Check if this device still has an active (non-expired, non-revoked) scanner session cookie
  router.get('/scanner/session', async (req, res) => {
    const auth = String(req.headers.authorization || '');
    let token = '';
    let viaCookie = false;
    if (auth.startsWith('Bearer ')) {
      token = auth.slice(7).trim();
    } else {
      const cookies = parseCookieHeader(req.headers.cookie);
      if (cookies[SCANNER_COOKIE_NAME]) {
        token = cookies[SCANNER_COOKIE_NAME];
        viaCookie = true;
      }
    }
    if (!token) {
      res.json({ authenticated: false });
      return;
    }

    const tokenHash = sha256Hex(token);
    const store = readNafStore();
    const now = Date.now();
    const pass = store.scannerPasses.find(
      (p) =>
        p.sessionTokenHash &&
        safeEqualStrings(p.sessionTokenHash, tokenHash) &&
        !p.revokedAt &&
        new Date(p.expiresAt).getTime() > now &&
        p.sessionExpiresAt &&
        new Date(p.sessionExpiresAt).getTime() > now
    );
    if (!pass) {
      if (viaCookie) clearScannerCookie(res);
      res.json({ authenticated: false });
      return;
    }

    let configSnapshot = {
      day1Label: store.config.day1Label,
      day2Label: store.config.day2Label,
      goodiesList: store.config.goodiesList,
    };
    const nowIso = new Date().toISOString();
    await withStoreLock(() => {
      const latest = readNafStore();
      configSnapshot = {
        day1Label: latest.config.day1Label,
        day2Label: latest.config.day2Label,
        goodiesList: latest.config.goodiesList,
      };
      const target = latest.scannerPasses.find((p) => p.id === pass.id);
      if (target) {
        const lastMs = target.lastSeenAt ? new Date(target.lastSeenAt).getTime() : 0;
        if (Date.now() - lastMs > 30_000) {
          target.lastSeenAt = nowIso;
          writeNafStore(latest);
        }
      }
    });
    res.json({
      authenticated: true,
      label: pass.label,
      deviceLabel: pass.deviceLabel || 'Gate Device',
      expiresAt: pass.expiresAt,
      day1Label: configSnapshot.day1Label,
      day2Label: configSnapshot.day2Label,
      goodiesList: configSnapshot.goodiesList,
    });
  });

  router.post('/scanner/lookup', requireScannerSession, (req, res) => {
    const raw = sanitizeText(req.body?.query, 240);
    if (!raw) {
      res.status(400).json({ error: 'Scan a QR code or enter a Ticket ID.' });
      return;
    }
    const parsed = parseQrOrTicket(raw);
    const store = readNafStore();

    if (parsed.isQrFormat && (!parsed.ticketId || !parsed.qrSecret)) {
      res.json({ valid: false, fakeWarning: true, message: 'Invalid or corrupted QR code format!' });
      return;
    }

    const ticket = store.tickets.find((t) => t.ticketId === parsed.ticketId);
    if (!ticket) {
      // Check if user accidentally entered a pending/rejected Reg ID
      const pendingReg = store.registrations.find((r) => r.regId === parsed.ticketId);
      if (pendingReg) {
        res.json({
          valid: false,
          ticketId: pendingReg.regId,
          name: pendingReg.name,
          institute: pendingReg.institute,
          segment: pendingReg.segment,
          status: pendingReg.status,
          message:
            pendingReg.status === 'pending'
              ? 'Invalid — verification still pending.'
              : 'Invalid — registration rejected.',
        });
        return;
      }
      res.json({
        valid: false,
        fakeWarning: true,
        message: 'Invalid — unrecognized / fake ticket!',
      });
      return;
    }

    if (parsed.isQrFormat && (!parsed.qrSecret || !safeEqualStrings(ticket.qrSecret, parsed.qrSecret))) {
      const pass = (req as Request & { scannerPass?: StoredScannerPass }).scannerPass;
      pushAudit(store, 'FAKE_QR_DETECTED', pass?.label || 'Scanner', 'Mismatched QR token detected', ticket.ticketId);
      writeNafStore(store);
      res.json({
        valid: false,
        fakeWarning: true,
        message: 'Invalid — QR security token mismatch! Possible fake ticket.',
      });
      return;
    }

    const built = buildPublicTicket(store, ticket);
    if (built.verifiedSegments.length === 0) {
      res.json({
        valid: false,
        fakeWarning: true,
        message: 'Invalid — no verified segments on this ticket.',
      });
      return;
    }

    // Minimal gate-only payload — NO email, NO phone, NO QR secret!
    res.json({
      valid: true,
      ticketId: ticket.ticketId,
      name: ticket.name,
      institute: ticket.institute,
      className: ticket.className,
      segment: built.segment,
      verifiedSegments: built.verifiedSegments,
      status: 'verified',
      day1Label: store.config.day1Label,
      day2Label: store.config.day2Label,
      day1EnteredAt: ticket.day1EnteredAt,
      day1ScannedBy: ticket.day1ScannedBy,
      day2EnteredAt: ticket.day2EnteredAt,
      day2ScannedBy: ticket.day2ScannedBy,
      goodiesList: store.config.goodiesList,
      goodies: ticket.goodies || {},
    });
  });

  // Atomic check-in transaction so one ticket can NEVER be approved twice
  router.post('/scanner/confirm-entry', requireScannerSession, async (req, res) => {
    const pass = (req as Request & { scannerPass?: StoredScannerPass }).scannerPass!;
    const ticketId = sanitizeText(req.body?.ticketId, 32).toUpperCase();
    const day = req.body?.day === 2 ? 2 : 1;

    const outcome = await withStoreLock(() => {
      const store = readNafStore();
      const ticket = store.tickets.find((t) => t.ticketId === ticketId);
      if (!ticket) return { status: 404, body: { error: 'Ticket not found.' } };

      const verifiedCount = store.registrations.filter(
        (r) => r.status === 'verified' && r.ticketId === ticket.ticketId
      ).length;
      if (verifiedCount === 0) {
        return { status: 403, body: { error: 'Only verified tickets can be checked in.' } };
      }

      if (day === 1) {
        if (ticket.day1EnteredAt) {
          return {
            status: 409,
            body: {
              alreadyEntered: true,
              day: 1,
              enteredAt: ticket.day1EnteredAt,
              scannedBy: ticket.day1ScannedBy || 'Scanner',
              error: 'Already Entered on Day 1!',
            },
          };
        }
        ticket.day1EnteredAt = new Date().toISOString();
        ticket.day1ScannedBy = pass.label;
      } else {
        if (ticket.day2EnteredAt) {
          return {
            status: 409,
            body: {
              alreadyEntered: true,
              day: 2,
              enteredAt: ticket.day2EnteredAt,
              scannedBy: ticket.day2ScannedBy || 'Scanner',
              error: 'Already Entered on Day 2!',
            },
          };
        }
        ticket.day2EnteredAt = new Date().toISOString();
        ticket.day2ScannedBy = pass.label;
      }
      ticket.updatedAt = new Date().toISOString();

      pushAudit(store, `DAY${day}_ENTRY_CONFIRMED`, pass.label, `${ticket.name} checked in for Day ${day}`, ticket.ticketId);
      writeNafStore(store);

      return {
        status: 200,
        body: {
          ok: true,
          day,
          enteredAt: day === 1 ? ticket.day1EnteredAt : ticket.day2EnteredAt,
          scannedBy: pass.label,
        },
      };
    });

    res.status(outcome.status).json(outcome.body);
  });

  router.post('/scanner/mark-goodie', requireScannerSession, async (req, res) => {
    const pass = (req as Request & { scannerPass?: StoredScannerPass }).scannerPass!;
    const ticketId = sanitizeText(req.body?.ticketId, 32).toUpperCase();
    const item = sanitizeText(req.body?.item, 60);

    const outcome = await withStoreLock(() => {
      const store = readNafStore();
      if (!store.config.goodiesList.includes(item)) {
        return { status: 400, body: { error: 'Unknown goodie item.' } };
      }
      const ticket = store.tickets.find((t) => t.ticketId === ticketId);
      if (!ticket) return { status: 404, body: { error: 'Ticket not found.' } };

      if (!ticket.goodies) ticket.goodies = {};
      if (ticket.goodies[item]) {
        return {
          status: 409,
          body: {
            alreadyGiven: true,
            givenAt: ticket.goodies[item].givenAt,
            givenBy: ticket.goodies[item].givenBy,
            error: `${item} already collected!`,
          },
        };
      }
      ticket.goodies[item] = {
        givenAt: new Date().toISOString(),
        givenBy: pass.label,
      };
      ticket.updatedAt = new Date().toISOString();
      pushAudit(store, 'GOODIE_GIVEN', pass.label, `Gave "${item}" to ${ticket.name}`, ticket.ticketId);
      writeNafStore(store);

      return { status: 200, body: { ok: true, item, entry: ticket.goodies[item] } };
    });

    res.status(outcome.status).json(outcome.body);
  });

  router.post('/scanner/logout', requireScannerSession, async (req, res) => {
    const pass = (req as Request & { scannerPass?: StoredScannerPass }).scannerPass!;
    await withStoreLock(() => {
      const store = readNafStore();
      const target = store.scannerPasses.find((p) => p.id === pass.id);
      if (target) {
        target.sessionTokenHash = undefined;
        target.sessionExpiresAt = undefined;
        writeNafStore(store);
      }
    });
    clearScannerCookie(res);
    res.json({ ok: true });
  });

  return router;
}
