import { createClient, type SupabaseClient } from '@supabase/supabase-js';

const DEFAULT_SUPABASE_URL = 'https://tauotvuiayrabwnyrxig.supabase.co';
const DEFAULT_SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_a-yMnypk_bno7RxTPbCfhg_hrLUkVEP';

export interface VerifiedAuthUser {
  uid: string;
  email: string;
  emailVerified: boolean;
  name: string;
  picture?: string;
}

function getSupabaseUrl(): string {
  return (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || DEFAULT_SUPABASE_URL).trim().replace(/\/+$/, '');
}

function getSupabaseSecretKey(): string {
  return (process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SECRET_KEY || '').trim();
}

function getSupabaseAuthApiKey(): string {
  return (
    getSupabaseSecretKey() ||
    (process.env.VITE_SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_PUBLISHABLE_KEY || DEFAULT_SUPABASE_PUBLISHABLE_KEY).trim()
  );
}

let cachedAdminClient: SupabaseClient | null = null;
let cachedAdminKey = '';

export function isSupabaseServerConfigured(): boolean {
  return Boolean(getSupabaseUrl() && getSupabaseSecretKey());
}

export function getSupabaseAdmin(): SupabaseClient | null {
  const url = getSupabaseUrl();
  const secretKey = getSupabaseSecretKey();
  if (!url || !secretKey) return null;
  if (cachedAdminClient && cachedAdminKey === `${url}:${secretKey}`) {
    return cachedAdminClient;
  }
  cachedAdminClient = createClient(url, secretKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });
  cachedAdminKey = `${url}:${secretKey}`;
  return cachedAdminClient;
}

export async function verifySupabaseAccessToken(accessToken: string): Promise<VerifiedAuthUser | null> {
  const token = String(accessToken || '').trim();
  if (!token || token.length < 20) return null;

  const url = getSupabaseUrl();
  const apiKey = getSupabaseAuthApiKey();
  if (!url || !apiKey) return null;

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    const res = await fetch(`${url}/auth/v1/user`, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${token}`,
        apikey: apiKey,
      },
      signal: controller.signal,
    });
    clearTimeout(timer);
    if (!res.ok) return null;

    const user = (await res.json()) as {
      id?: string;
      email?: string;
      email_confirmed_at?: string | null;
      confirmed_at?: string | null;
      user_metadata?: Record<string, unknown>;
    };
    if (!user?.id || !user?.email) return null;

    const meta = user.user_metadata || {};
    const emailVerified = Boolean(
      user.email_confirmed_at || user.confirmed_at || meta.email_verified
    );
    if (!emailVerified) return null;

    const name =
      (typeof meta.full_name === 'string' && meta.full_name.trim()) ||
      (typeof meta.name === 'string' && meta.name.trim()) ||
      user.email.split('@')[0];
    const picture =
      typeof meta.avatar_url === 'string'
        ? meta.avatar_url
        : typeof meta.picture === 'string'
          ? meta.picture
          : undefined;

    return {
      uid: user.id,
      email: user.email,
      emailVerified,
      name,
      picture,
    };
  } catch {
    return null;
  }
}

interface SyncableNafStore {
  config: Record<string, unknown>;
  registrations: Array<{
    id: string;
    regId: string;
    ticketId: string;
    participantUid?: string;
    name: string;
    email: string;
    emailNorm: string;
    phone: string;
    institute: string;
    className: string;
    segment: string;
    segmentSlug: string;
    segmentCategory: string;
    fee: number;
    paymentMethod?: string;
    senderNumber?: string;
    transactionId?: string;
    transactionIdNorm?: string;
    amountPaid?: number;
    rejectionReason?: string;
    fileUrl?: string;
    fileName?: string;
    fileSizeBytes?: number;
    fileSource?: string;
    driveSynced?: boolean;
    status: string;
    createdAt: string;
    verifiedAt?: string;
    verifiedBy?: string;
    mailStatus: string;
    mailSentAt?: string;
    mailError?: string;
    mailCount: number;
    day1EnteredAt?: string;
    day1ScannedBy?: string;
    day2EnteredAt?: string;
    day2ScannedBy?: string;
    goodies: Record<string, unknown>;
    sheetRowSyncedAt?: string;
    isTestData?: boolean;
  }>;
  tickets: Array<{
    ticketId: string;
    qrSecret: string;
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
    goodies: Record<string, unknown>;
  }>;
  scannerPasses: Array<{
    id: string;
    label?: string;
    expiresAt?: string;
    revokedAt?: string;
    createdAt?: string;
  }>;
  auditLogs: Array<{
    id: string;
    timestamp: string;
    action: string;
    actor: string;
    ticketId?: string;
    detail: string;
  }>;
}

let syncInFlight = false;
let pendingStore: SyncableNafStore | null = null;
let lastSyncErrorLogMs = 0;

async function flushStoreToSupabase(store: SyncableNafStore): Promise<void> {
  const sb = getSupabaseAdmin();
  if (!sb) return;

  try {
    await sb.from('naf_settings').upsert({
      id: 'main',
      config: store.config,
      updated_at: new Date().toISOString(),
    });

    if (store.tickets.length > 0) {
      const ticketRows = store.tickets.map((t) => ({
        ticket_id: t.ticketId,
        qr_secret: t.qrSecret,
        owner_uid: t.ownerUid || null,
        owner_email_norm: t.ownerEmailNorm,
        name: t.name,
        email: t.email,
        institute: t.institute,
        class_name: t.className,
        day1_entered_at: t.day1EnteredAt || null,
        day1_scanned_by: t.day1ScannedBy || null,
        day2_entered_at: t.day2EnteredAt || null,
        day2_scanned_by: t.day2ScannedBy || null,
        goodies: t.goodies || {},
        created_at: t.createdAt,
        updated_at: t.updatedAt,
      }));
      await sb.from('naf_tickets').upsert(ticketRows, { onConflict: 'ticket_id' });
    }

    if (store.registrations.length > 0) {
      const regRows = store.registrations.map((r) => ({
        id: r.id,
        reg_id: r.regId,
        ticket_id: r.ticketId || null,
        participant_uid: r.participantUid || null,
        name: r.name,
        email: r.email,
        email_norm: r.emailNorm,
        phone: r.phone,
        institute: r.institute,
        class_name: r.className,
        segment: r.segment,
        segment_slug: r.segmentSlug,
        segment_category: r.segmentCategory,
        fee: r.fee,
        payment_method: r.paymentMethod || null,
        sender_number: r.senderNumber || null,
        transaction_id: r.transactionId || null,
        transaction_id_norm: r.transactionIdNorm || null,
        amount_paid: typeof r.amountPaid === 'number' ? r.amountPaid : r.fee,
        rejection_reason: r.rejectionReason || null,
        file_url: r.fileUrl || null,
        file_name: r.fileName || null,
        file_size_bytes: typeof r.fileSizeBytes === 'number' ? r.fileSizeBytes : null,
        file_source: r.fileSource || 'none',
        drive_synced: Boolean(r.driveSynced),
        status: r.status,
        mail_status: r.mailStatus,
        mail_sent_at: r.mailSentAt || null,
        mail_error: r.mailError || null,
        mail_count: r.mailCount || 0,
        day1_entered_at: r.day1EnteredAt || null,
        day1_scanned_by: r.day1ScannedBy || null,
        day2_entered_at: r.day2EnteredAt || null,
        day2_scanned_by: r.day2ScannedBy || null,
        goodies: r.goodies || {},
        is_test_data: Boolean(r.isTestData),
        created_at: r.createdAt,
        verified_at: r.verifiedAt || null,
        verified_by: r.verifiedBy || null,
        sheet_row_synced_at: r.sheetRowSyncedAt || null,
      }));
      await sb.from('naf_registrations').upsert(regRows, { onConflict: 'id' });
    }

    if (store.scannerPasses.length > 0) {
      const passRows = store.scannerPasses.map((p) => ({
        id: p.id,
        data: p,
        expires_at: p.expiresAt || null,
        revoked_at: p.revokedAt || null,
        created_at: p.createdAt || new Date().toISOString(),
      }));
      await sb.from('naf_scanner_passes').upsert(passRows, { onConflict: 'id' });
    }

    if (store.auditLogs.length > 0) {
      const logRows = store.auditLogs.slice(0, 100).map((l) => ({
        id: l.id,
        timestamp: l.timestamp,
        action: l.action,
        actor: l.actor,
        ticket_id: l.ticketId || null,
        detail: l.detail,
      }));
      await sb.from('naf_audit_logs').upsert(logRows, { onConflict: 'id' });
    }
  } catch (err) {
    const now = Date.now();
    if (now - lastSyncErrorLogMs > 60_000) {
      lastSyncErrorLogMs = now;
      console.warn('[Supabase sync skipped]', err instanceof Error ? err.message : 'Unknown error');
    }
  }
}

export function syncNafStoreToSupabase(store: SyncableNafStore): void {
  if (!isSupabaseServerConfigured()) return;
  pendingStore = store;
  if (syncInFlight) return;
  syncInFlight = true;

  void (async () => {
    try {
      while (pendingStore) {
        const next = pendingStore;
        pendingStore = null;
        await flushStoreToSupabase(next);
      }
    } finally {
      syncInFlight = false;
    }
  })();
}

export async function deleteRegistrationFromSupabase(id: string): Promise<void> {
  const sb = getSupabaseAdmin();
  if (!sb || !id) return;
  try {
    await sb.from('naf_registrations').delete().eq('id', id);
  } catch {
    // Non-blocking fallback when schema or network is unavailable
  }
}

export async function loadPublicContentFromSupabase(): Promise<{
  siteContent?: Record<string, unknown>;
  pages?: Array<Record<string, unknown>>;
  gallery?: Array<Record<string, unknown>>;
  activities?: Array<Record<string, unknown>>;
} | null> {
  const sb = getSupabaseAdmin();
  if (!sb) return null;
  try {
    const [siteRes, pagesRes, galRes, actRes] = await Promise.all([
      sb.from('site_content').select('data').eq('id', 'main').maybeSingle(),
      sb.from('pages').select('id, data, visible, sort_order').eq('visible', true).order('sort_order', { ascending: true }),
      sb.from('gallery').select('id, data, sort_order').order('sort_order', { ascending: true }),
      sb.from('activities').select('id, data, sort_order').order('sort_order', { ascending: true }),
    ]);

    if (siteRes.error && pagesRes.error && galRes.error && actRes.error) {
      return null;
    }

    const out: {
      siteContent?: Record<string, unknown>;
      pages?: Array<Record<string, unknown>>;
      gallery?: Array<Record<string, unknown>>;
      activities?: Array<Record<string, unknown>>;
    } = {};

    if (!siteRes.error && siteRes.data?.data && typeof siteRes.data.data === 'object') {
      out.siteContent = siteRes.data.data as Record<string, unknown>;
    }
    if (!pagesRes.error && Array.isArray(pagesRes.data) && pagesRes.data.length > 0) {
      out.pages = pagesRes.data.map((r) => ({ ...(r.data as Record<string, unknown>), id: String(r.id) }));
    }
    if (!galRes.error && Array.isArray(galRes.data) && galRes.data.length > 0) {
      out.gallery = galRes.data.map((r) => ({ ...(r.data as Record<string, unknown>), id: String(r.id) }));
    }
    if (!actRes.error && Array.isArray(actRes.data) && actRes.data.length > 0) {
      out.activities = actRes.data.map((r) => ({ ...(r.data as Record<string, unknown>), id: String(r.id) }));
    }
    return Object.keys(out).length > 0 ? out : null;
  } catch {
    return null;
  }
}
