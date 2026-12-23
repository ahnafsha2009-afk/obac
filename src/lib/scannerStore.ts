export interface DemoAccessCode {
  code: string;
  label: string;
  status: 'active' | 'revoked';
  createdAt: string;
  revokedAt?: string;
  isDefault?: boolean;
}

export interface DemoTicketSegment {
  name: string;
  category: 'indoor' | 'outdoor';
  fee: number;
}

export interface DemoTicketRecord {
  ticketId: string;
  qrPayload: string;
  name: string;
  institute: string;
  className: string;
  segments: DemoTicketSegment[];
  totalFee: number;
  status: 'verified' | 'pending' | 'rejected';
  day1EnteredAt?: string;
  day1ScannedBy?: string;
  day2EnteredAt?: string;
  day2ScannedBy?: string;
}

export type ScanLogAction =
  | 'confirmed'
  | 'duplicate'
  | 'lookup'
  | 'invalid';

export interface ScanLogEntry {
  id: string;
  timestamp: string;
  ticketId: string;
  participantName: string;
  day: 1 | 2;
  action: ScanLogAction;
  volunteerName: string;
  note?: string;
}

export interface DemoScannerSession {
  code: string;
  volunteerName: string;
  unlockedAt: string;
}

const STORAGE_KEYS = {
  codes: 'obac_gate_demo_codes_v1',
  tickets: 'obac_gate_demo_tickets_v1',
  logs: 'obac_gate_demo_logs_v1',
  session: 'obac_gate_demo_session_v1',
} as const;

export const DEFAULT_DEMO_CODE = 'OBAC-GATE-01';

const SEED_CODES: DemoAccessCode[] = [
  {
    code: DEFAULT_DEMO_CODE,
    label: 'Main Gate — Demo Pass',
    status: 'active',
    createdAt: '2026-12-23T08:00:00.000Z',
    isDefault: true,
  },
];

function createSeedTickets(): DemoTicketRecord[] {
  return [
    {
      ticketId: 'TKT-1001',
      qrPayload: 'TKT-1001:OBAC-DEMO-2027-A1',
      name: 'Ahnaf Rahman Chowdhury',
      institute: 'Notre Dame College, Dhaka',
      className: 'XII · Group A',
      segments: [
        { name: 'Glyph Matrix', category: 'indoor', fee: 200 },
        { name: 'Adventure Quiz', category: 'indoor', fee: 150 },
      ],
      totalFee: 350,
      status: 'verified',
    },
    {
      ticketId: 'TKT-1002',
      qrPayload: 'TKT-1002:OBAC-DEMO-2027-B2',
      name: 'Mahir Shahriar',
      institute: 'St. Joseph Higher Secondary School',
      className: 'XI · Science',
      segments: [
        { name: 'Trail Orienteering', category: 'outdoor', fee: 300 },
      ],
      totalFee: 300,
      status: 'verified',
    },
    {
      ticketId: 'TKT-1003',
      qrPayload: 'TKT-1003:OBAC-DEMO-2027-C3',
      name: 'Sadia Afrin',
      institute: 'Holy Cross College, Dhaka',
      className: 'XII · Science',
      segments: [
        { name: 'Nature Photography', category: 'indoor', fee: 200 },
        { name: 'Camp-Craft Challenge', category: 'outdoor', fee: 250 },
      ],
      totalFee: 450,
      status: 'verified',
      day1EnteredAt: '2026-12-23T09:12:00.000Z',
      day1ScannedBy: 'Gate 1 Volunteer',
    },
  ];
}

function safeReadJson<T>(key: string): T | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return null;
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

function safeWriteJson(key: string, value: unknown): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

function normalizeCode(raw: string): string {
  return raw.trim().toUpperCase();
}

function extractTicketId(rawQuery: string): string {
  const cleaned = rawQuery.trim();
  if (!cleaned) return '';
  // Support both raw Ticket IDs ("TKT-1001") and QR payloads ("TKT-1001:secret")
  const firstSegment = cleaned.split(':')[0]?.trim() || cleaned;
  return firstSegment.toUpperCase();
}

export function loadDemoCodes(): DemoAccessCode[] {
  const existing = safeReadJson<DemoAccessCode[]>(STORAGE_KEYS.codes);
  if (Array.isArray(existing) && existing.length > 0) return existing;
  safeWriteJson(STORAGE_KEYS.codes, SEED_CODES);
  return SEED_CODES;
}

export function saveDemoCodes(codes: DemoAccessCode[]): void {
  safeWriteJson(STORAGE_KEYS.codes, codes);
}

export function generateDemoAccessCode(label = 'Gate Volunteer'): DemoAccessCode {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let suffix = '';
  const bytes = new Uint8Array(6);
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    crypto.getRandomValues(bytes);
    for (let i = 0; i < bytes.length; i += 1) {
      suffix += alphabet[bytes[i] % alphabet.length];
    }
  } else {
    for (let i = 0; i < 6; i += 1) {
      suffix += alphabet[Math.floor(Math.random() * alphabet.length)];
    }
  }
  const code: DemoAccessCode = {
    code: `OBAC-${suffix.slice(0, 3)}-${suffix.slice(3, 6)}`,
    label: label.trim() || 'Gate Volunteer',
    status: 'active',
    createdAt: new Date().toISOString(),
  };
  const next = [code, ...loadDemoCodes()];
  saveDemoCodes(next);
  return code;
}

export function revokeDemoAccessCode(codeToRevoke: string): DemoAccessCode[] {
  const target = normalizeCode(codeToRevoke);
  const next = loadDemoCodes().map((item) =>
    normalizeCode(item.code) === target
      ? { ...item, status: 'revoked' as const, revokedAt: new Date().toISOString() }
      : item
  );
  saveDemoCodes(next);

  const activeSession = loadDemoSession();
  if (activeSession && normalizeCode(activeSession.code) === target) {
    clearDemoSession();
  }
  return next;
}

export function restoreDemoAccessCode(codeToRestore: string): DemoAccessCode[] {
  const target = normalizeCode(codeToRestore);
  const next = loadDemoCodes().map((item) =>
    normalizeCode(item.code) === target
      ? { ...item, status: 'active' as const, revokedAt: undefined }
      : item
  );
  saveDemoCodes(next);
  return next;
}

export function verifyDemoAccessCode(rawCode: string): {
  valid: boolean;
  record?: DemoAccessCode;
  error?: string;
} {
  const target = normalizeCode(rawCode);
  if (!target) {
    return { valid: false, error: 'Please enter a valid access code.' };
  }
  const codes = loadDemoCodes();
  const match = codes.find((item) => normalizeCode(item.code) === target);
  if (!match) {
    return { valid: false, error: `Code "${target}" not found. Try ${DEFAULT_DEMO_CODE} or generate one in Admin / Demo Mode.` };
  }
  if (match.status === 'revoked') {
    return { valid: false, error: `Code "${target}" has been revoked by Admin.` };
  }
  return { valid: true, record: match };
}

export function loadDemoSession(): DemoScannerSession | null {
  const session = safeReadJson<DemoScannerSession>(STORAGE_KEYS.session);
  if (!session?.code) return null;
  const check = verifyDemoAccessCode(session.code);
  if (!check.valid) {
    clearDemoSession();
    return null;
  }
  return session;
}

export function saveDemoSession(code: string, volunteerName: string): DemoScannerSession {
  const session: DemoScannerSession = {
    code: normalizeCode(code),
    volunteerName: volunteerName.trim() || 'Gate Volunteer',
    unlockedAt: new Date().toISOString(),
  };
  safeWriteJson(STORAGE_KEYS.session, session);
  return session;
}

export function clearDemoSession(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(STORAGE_KEYS.session);
  } catch {
    // Ignore
  }
}

export function loadDemoTickets(): DemoTicketRecord[] {
  const existing = safeReadJson<DemoTicketRecord[]>(STORAGE_KEYS.tickets);
  if (Array.isArray(existing) && existing.length > 0) return existing;
  const seeded = createSeedTickets();
  safeWriteJson(STORAGE_KEYS.tickets, seeded);
  return seeded;
}

export function saveDemoTickets(tickets: DemoTicketRecord[]): void {
  safeWriteJson(STORAGE_KEYS.tickets, tickets);
}

export function loadScanLogs(): ScanLogEntry[] {
  const logs = safeReadJson<ScanLogEntry[]>(STORAGE_KEYS.logs);
  return Array.isArray(logs) ? logs : [];
}

export function appendScanLog(entry: Omit<ScanLogEntry, 'id' | 'timestamp'>): ScanLogEntry[] {
  const nextEntry: ScanLogEntry = {
    id: `LOG-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    timestamp: new Date().toISOString(),
    ...entry,
  };
  const next = [nextEntry, ...loadScanLogs()].slice(0, 60);
  safeWriteJson(STORAGE_KEYS.logs, next);
  return next;
}

export function clearScanLogs(): void {
  safeWriteJson(STORAGE_KEYS.logs, []);
}

export function lookupDemoTicket(rawQuery: string): {
  found: boolean;
  ticket?: DemoTicketRecord;
  message?: string;
} {
  const id = extractTicketId(rawQuery);
  if (!id) {
    return { found: false, message: 'Enter a Ticket ID or scan a valid QR code.' };
  }
  const tickets = loadDemoTickets();
  const match = tickets.find(
    (t) =>
      t.ticketId.toUpperCase() === id ||
      t.qrPayload.toUpperCase() === rawQuery.trim().toUpperCase()
  );
  if (!match) {
    return {
      found: false,
      message: `No matching pass found for "${id}". Do not admit.`,
    };
  }
  return { found: true, ticket: match };
}

export function confirmDemoEntry(
  ticketId: string,
  day: 1 | 2,
  volunteerName: string
): {
  ok: boolean;
  alreadyEntered?: boolean;
  ticket?: DemoTicketRecord;
  enteredAt?: string;
  scannedBy?: string;
} {
  const tickets = loadDemoTickets();
  const idx = tickets.findIndex((t) => t.ticketId.toUpperCase() === ticketId.toUpperCase());
  if (idx === -1) return { ok: false };

  const current = tickets[idx];
  const existingTime = day === 1 ? current.day1EnteredAt : current.day2EnteredAt;
  const existingBy = day === 1 ? current.day1ScannedBy : current.day2ScannedBy;

  if (existingTime) {
    return {
      ok: false,
      alreadyEntered: true,
      ticket: current,
      enteredAt: existingTime,
      scannedBy: existingBy || 'Gate Volunteer',
    };
  }

  const now = new Date().toISOString();
  const by = volunteerName.trim() || 'Gate Volunteer';
  const updated: DemoTicketRecord =
    day === 1
      ? { ...current, day1EnteredAt: now, day1ScannedBy: by }
      : { ...current, day2EnteredAt: now, day2ScannedBy: by };

  const nextTickets = [...tickets];
  nextTickets[idx] = updated;
  saveDemoTickets(nextTickets);

  return {
    ok: true,
    ticket: updated,
    enteredAt: now,
    scannedBy: by,
  };
}

export function resetDemoTicketsAndLogs(): {
  tickets: DemoTicketRecord[];
  logs: ScanLogEntry[];
} {
  const freshTickets = createSeedTickets();
  saveDemoTickets(freshTickets);
  clearScanLogs();
  return { tickets: freshTickets, logs: [] };
}

export function computeDemoStats(tickets: DemoTicketRecord[]): {
  total: number;
  day1Count: number;
  day2Count: number;
} {
  let day1Count = 0;
  let day2Count = 0;
  for (const t of tickets) {
    if (t.day1EnteredAt) day1Count += 1;
    if (t.day2EnteredAt) day2Count += 1;
  }
  return {
    total: tickets.length,
    day1Count,
    day2Count,
  };
}
