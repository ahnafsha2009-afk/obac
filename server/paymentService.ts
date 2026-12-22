import QRCode from 'qrcode';
import {
  isValidSenderNumber,
  isValidTxnId,
  normalizePaymentMethod,
  normalizeSenderNumber,
  normalizeTxnId,
  type PaymentMethod,
} from '../src/lib/payment.ts';

/**
 * Decoupled Payment Service
 *
 * Manual bKash / Nagad "Send Money" verification is active now.
 * Future official bKash / Nagad merchant API adapters can implement
 * PaymentGatewayProvider without changing route contracts or forms.
 */
export interface PaymentGatewayProvider {
  name: 'manual' | 'bkash_merchant' | 'nagad_merchant';
  initiate?(args: { amount: number; regId: string; segment: string }): Promise<{ redirectUrl?: string }>;
  verify?(args: { transactionId: string; expectedAmount: number }): Promise<{ ok: boolean; reason?: string }>;
}

export interface ValidatedPaymentSubmission {
  paymentMethod: PaymentMethod | 'free';
  senderNumber: string;
  transactionId: string;
  transactionIdNorm: string;
  amount: number;
}

export function validatePaymentSubmission(
  fee: number,
  input: {
    paymentMethod?: unknown;
    senderNumber?: unknown;
    transactionId?: unknown;
  }
): { ok: true; data: ValidatedPaymentSubmission } | { ok: false; error: string } {
  const safeFee = Math.max(0, Math.round(Number(fee) || 0));
  if (safeFee <= 0) {
    return {
      ok: true,
      data: {
        paymentMethod: 'free',
        senderNumber: '',
        transactionId: '',
        transactionIdNorm: '',
        amount: 0,
      },
    };
  }

  const method = normalizePaymentMethod(input.paymentMethod);
  if (!method) {
    return { ok: false, error: 'Please select a payment method (bKash or Nagad).' };
  }

  const senderNumber = normalizeSenderNumber(input.senderNumber);
  if (!isValidSenderNumber(senderNumber)) {
    return { ok: false, error: 'Please enter a valid sender mobile number (e.g. 01XXXXXXXXX).' };
  }

  const txnId = normalizeTxnId(input.transactionId);
  if (!isValidTxnId(txnId)) {
    return {
      ok: false,
      error: 'Please enter a valid Transaction ID (at least 6 letters/numbers).',
    };
  }

  return {
    ok: true,
    data: {
      paymentMethod: method,
      senderNumber,
      transactionId: txnId,
      transactionIdNorm: txnId,
      amount: safeFee,
    },
  };
}

export function findDuplicateTransactionId<
  T extends { id: string; regId: string; transactionId?: string; transactionIdNorm?: string; status: string }
>(
  registrations: T[],
  rawTxnId: string,
  excludeRegId?: string
): T | undefined {
  const target = normalizeTxnId(rawTxnId);
  if (!target) return undefined;
  return registrations.find((r) => {
    if (excludeRegId && (r.id === excludeRegId || r.regId === excludeRegId)) return false;
    // Allow re-use only if the previous row was rejected and we're excluding it;
    // otherwise block ANY already-used Transaction ID on pending or verified rows
    // (and even other people's rejected rows? Block across all active pending/verified entries).
    if (r.status === 'rejected') return false;
    const existing = normalizeTxnId(r.transactionIdNorm || r.transactionId || '');
    return existing === target;
  });
}

export async function generateTicketQrBuffer(qrPayload: string): Promise<Buffer> {
  return QRCode.toBuffer(qrPayload, {
    type: 'png',
    width: 420,
    margin: 2,
    errorCorrectionLevel: 'M',
    color: {
      dark: '#1D0014',
      light: '#FFFFFF',
    },
  });
}

export async function generateTicketQrBase64(qrPayload: string): Promise<string> {
  const buf = await generateTicketQrBuffer(qrPayload);
  return buf.toString('base64');
}
