export type PaymentMethod = 'bkash' | 'nagad';

export interface PaymentConfig {
  bkashNumber: string;
  nagadNumber: string;
  note: string;
}

export const DEFAULT_PAYMENT_NOTE =
  'Send the fee to the number above using Send Money, then write your Transaction ID below.';

export const DEFAULT_PAYMENT_CONFIG: PaymentConfig = {
  bkashNumber: '',
  nagadNumber: '',
  note: DEFAULT_PAYMENT_NOTE,
};

export function normalizeTxnId(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return raw
    .trim()
    .toUpperCase()
    .replace(/\s+/g, '')
    .replace(/[^A-Z0-9\-_]/g, '')
    .slice(0, 40);
}

export function isValidTxnId(raw: unknown): boolean {
  const norm = normalizeTxnId(raw);
  return norm.length >= 6 && norm.length <= 40;
}

export function normalizeSenderNumber(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const digits = raw.replace(/\D/g, '');
  if (digits.startsWith('8801') && digits.length === 13) {
    return digits.slice(2);
  }
  return digits.slice(0, 15);
}

export function isValidSenderNumber(raw: unknown): boolean {
  const digits = normalizeSenderNumber(raw);
  return digits.length >= 10 && digits.length <= 15;
}

export function normalizePaymentMethod(raw: unknown): PaymentMethod | '' {
  const s = String(raw || '').trim().toLowerCase();
  if (s === 'bkash') return 'bkash';
  if (s === 'nagad') return 'nagad';
  return '';
}

export function formatPaymentMethod(method?: string, fee?: number): string {
  if (typeof fee === 'number' && fee <= 0) return 'Free';
  const norm = normalizePaymentMethod(method);
  if (norm === 'bkash') return 'bKash';
  if (norm === 'nagad') return 'Nagad';
  return '—';
}

export interface SegmentPaymentTotal {
  slug: string;
  name: string;
  verifiedCount: number;
  verifiedAmount: number;
  pendingCount: number;
  rejectedCount: number;
}

export function computeVerifiedTotalsBySegment(
  registrations: Array<{
    segment?: string;
    segmentSlug?: string;
    fee?: number;
    amountPaid?: number;
    status: string;
  }>,
  segments: Array<{ slug: string; name: string; fee?: number }>
): {
  perSegment: Record<string, SegmentPaymentTotal>;
  grandTotalVerified: number;
  totalVerifiedCount: number;
} {
  const perSegment: Record<string, SegmentPaymentTotal> = {};
  for (const s of segments) {
    perSegment[s.slug] = {
      slug: s.slug,
      name: s.name,
      verifiedCount: 0,
      verifiedAmount: 0,
      pendingCount: 0,
      rejectedCount: 0,
    };
  }

  let grandTotalVerified = 0;
  let totalVerifiedCount = 0;

  for (const r of registrations) {
    const slug = r.segmentSlug || '';
    if (!perSegment[slug]) {
      perSegment[slug] = {
        slug: slug || 'other',
        name: r.segment || 'Other',
        verifiedCount: 0,
        verifiedAmount: 0,
        pendingCount: 0,
        rejectedCount: 0,
      };
    }
    const bucket = perSegment[slug];
    const amt = Math.max(0, Number(r.amountPaid ?? r.fee ?? 0) || 0);
    if (r.status === 'verified') {
      bucket.verifiedCount += 1;
      bucket.verifiedAmount += amt;
      grandTotalVerified += amt;
      totalVerifiedCount += 1;
    } else if (r.status === 'rejected') {
      bucket.rejectedCount += 1;
    } else {
      bucket.pendingCount += 1;
    }
  }

  return { perSegment, grandTotalVerified, totalVerifiedCount };
}

export function renderEmailTemplate(
  template: string,
  vars: Record<string, string>
): string {
  return String(template || '').replace(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g, (_m, key) => {
    return Object.prototype.hasOwnProperty.call(vars, key) ? vars[key] : '';
  });
}
