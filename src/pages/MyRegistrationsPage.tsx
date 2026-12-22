import React, { useCallback, useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import type { User } from 'firebase/auth';
import {
  AlertCircle,
  ArrowLeft,
  Check,
  CheckCircle2,
  ClipboardList,
  Clock,
  Copy,
  ExternalLink,
  FileDown,
  FileUp,
  Link2,
  Loader2,
  LogOut,
  RefreshCw,
  ShieldCheck,
  Ticket,
  Upload,
  Wallet,
  XCircle,
} from 'lucide-react';
import type { NafMyRegistrationsResponse, NafRegistration } from '../types/naf';
import {
  DEFAULT_PAYMENT_NOTE,
  formatPaymentMethod,
  isValidSenderNumber,
  isValidTxnId,
  normalizeSenderNumber,
  normalizeTxnId,
  type PaymentConfig,
  type PaymentMethod,
} from '../lib/payment';
import { formatBdt, isValidDriveLink, slugifySegment } from '../lib/nafSegments';
import { signInParticipantWithGoogle, signOutFirebase } from '../lib/firebase';
import { NafTicketCard } from '../components/NafTicketCard';
import { TRAIL_EASE } from '../lib/motion';

interface MyRegistrationsPageProps {
  firebaseUser: User | null;
  onNavigate: (route: string) => void;
}

const MAX_UPLOAD_BYTES = 20 * 1024 * 1024;

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function readFileAsBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Could not read the selected file.'));
    reader.readAsDataURL(file);
  });
}

function ResubmitPaymentPanel({
  reg,
  paymentConfig,
  firebaseUser,
  onSubmitted,
}: {
  reg: NafRegistration;
  paymentConfig?: PaymentConfig;
  firebaseUser: User;
  onSubmitted: () => Promise<void>;
}) {
  const [method, setMethod] = useState<PaymentMethod>(
    reg.paymentMethod === 'nagad' ? 'nagad' : 'bkash'
  );
  const [senderNumber, setSenderNumber] = useState(reg.senderNumber || '');
  const [transactionId, setTransactionId] = useState('');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [errMsg, setErrMsg] = useState('');
  const [okMsg, setOkMsg] = useState('');

  const bkashNumber = paymentConfig?.bkashNumber?.trim() || '';
  const nagadNumber = paymentConfig?.nagadNumber?.trim() || '';
  const note = paymentConfig?.note?.trim() || DEFAULT_PAYMENT_NOTE;

  const handleCopy = (key: string, val: string) => {
    void navigator.clipboard?.writeText(val);
    setCopiedKey(key);
    window.setTimeout(() => setCopiedKey((c) => (c === key ? null : c)), 1800);
  };

  const handleResubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrMsg('');
    setOkMsg('');

    const cleanSender = normalizeSenderNumber(senderNumber);
    const cleanTxn = normalizeTxnId(transactionId);

    if (!isValidSenderNumber(cleanSender)) {
      setErrMsg('Please enter a valid sender number (e.g. 01XXXXXXXXX).');
      return;
    }
    if (!isValidTxnId(cleanTxn)) {
      setErrMsg('Please enter a valid Transaction ID (6–24 letters or digits).');
      return;
    }

    setBusy(true);
    try {
      const token = await firebaseUser.getIdToken();
      const res = await fetch(
        `/api/naf/my-registrations/${encodeURIComponent(reg.regId)}/resubmit-payment`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            paymentMethod: method,
            senderNumber: cleanSender,
            transactionId: cleanTxn,
          }),
        }
      );
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Could not resubmit payment.');
      setOkMsg('Payment resubmitted! Your registration is now back in Pending review.');
      await onSubmitted();
    } catch (err) {
      setErrMsg(err instanceof Error ? err.message : 'Resubmission failed.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mt-4 space-y-3 rounded-2xl border border-red-400/45 bg-red-950/35 p-4">
      <div className="flex items-start gap-2.5 text-xs text-red-100">
        <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-300" />
        <div>
          <p className="font-bold text-red-200">Payment Rejected</p>
          <p className="mt-0.5 leading-relaxed">
            {reg.rejectionReason || 'Your previous payment could not be verified. Please submit accurate payment details below.'}
          </p>
        </div>
      </div>

      {(reg.fee ?? 0) > 0 && (
        <form onSubmit={handleResubmit} className="space-y-3 border-t border-red-400/25 pt-3">
          <div className="flex items-center gap-2 text-xs font-bold text-[#F5C563]">
            <Wallet className="h-4 w-4" />
            <span>Resubmit Payment ({formatBdt(reg.fee ?? 0)})</span>
          </div>
          <p className="text-[11px] text-[#F5DCE4]">{note}</p>

          {(bkashNumber || nagadNumber) && (
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {bkashNumber && (
                <div className="flex items-center justify-between gap-2 rounded-lg border border-pink-400/35 bg-black/35 px-3 py-2 text-xs">
                  <div className="min-w-0">
                    <span className="text-[10px] font-bold uppercase text-pink-300">bKash: </span>
                    <span className="font-mono font-bold text-white">{bkashNumber}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleCopy('bkash', bkashNumber)}
                    className="inline-flex items-center gap-1 rounded border border-pink-400/35 px-2 py-1 text-[10px] font-semibold text-pink-200"
                  >
                    {copiedKey === 'bkash' ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                    {copiedKey === 'bkash' ? 'Copied' : 'Copy'}
                  </button>
                </div>
              )}
              {nagadNumber && (
                <div className="flex items-center justify-between gap-2 rounded-lg border border-orange-400/35 bg-black/35 px-3 py-2 text-xs">
                  <div className="min-w-0">
                    <span className="text-[10px] font-bold uppercase text-orange-300">Nagad: </span>
                    <span className="font-mono font-bold text-white">{nagadNumber}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleCopy('nagad', nagadNumber)}
                    className="inline-flex items-center gap-1 rounded border border-orange-400/35 px-2 py-1 text-[10px] font-semibold text-orange-200"
                  >
                    {copiedKey === 'nagad' ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                    {copiedKey === 'nagad' ? 'Copied' : 'Copy'}
                  </button>
                </div>
              )}
            </div>
          )}

          {errMsg && (
            <div className="rounded-lg border border-red-400/50 bg-red-950/75 p-2.5 text-xs text-red-100">
              {errMsg}
            </div>
          )}
          {okMsg && (
            <div className="rounded-lg border border-emerald-400/50 bg-emerald-950/75 p-2.5 text-xs text-emerald-100">
              {okMsg}
            </div>
          )}

          <div className="grid grid-cols-2 gap-2">
            {(['bkash', 'nagad'] as PaymentMethod[]).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setMethod(m)}
                className={`min-h-[38px] rounded-lg border text-xs font-bold ${
                  method === m
                    ? m === 'bkash'
                      ? 'border-pink-400 bg-pink-600/30 text-white'
                      : 'border-orange-400 bg-orange-600/30 text-white'
                    : 'border-[#F5C563]/25 bg-black/25 text-[#CFA7B5]'
                }`}
              >
                {formatPaymentMethod(m)}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <input
              type="tel"
              required
              value={senderNumber}
              onChange={(e) => setSenderNumber(e.target.value)}
              placeholder="Sender Number (01XXXXXXXXX)"
              className="min-h-[40px] rounded-xl border border-[#F5C563]/35 bg-black/35 px-3 font-mono text-xs text-white placeholder:text-[#CFA7B5] focus:border-[#F5C563] focus:outline-none"
            />
            <input
              type="text"
              required
              value={transactionId}
              onChange={(e) => setTransactionId(e.target.value.toUpperCase())}
              placeholder="New Transaction ID"
              className="min-h-[40px] rounded-xl border border-[#F5C563]/35 bg-black/35 px-3 font-mono text-xs uppercase text-white placeholder:normal-case placeholder:text-[#CFA7B5] focus:border-[#F5C563] focus:outline-none"
            />
          </div>

          <button
            type="submit"
            disabled={busy}
            className="min-h-[42px] w-full rounded-xl bg-gradient-to-r from-[#F5C563] to-[#D4912A] px-4 text-xs font-bold text-[#2E0020] disabled:opacity-60 sm:w-auto"
          >
            {busy ? 'Resubmitting...' : 'Resubmit Payment for Verification'}
          </button>
        </form>
      )}
    </div>
  );
}

function PostApprovalFilePanel({
  reg,
  firebaseUser,
  onSubmitted,
}: {
  reg: NafRegistration;
  firebaseUser: User;
  onSubmitted: () => Promise<void>;
}) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [mode, setMode] = useState<'upload' | 'drive'>('upload');
  const [driveLink, setDriveLink] = useState('');
  const [busy, setBusy] = useState(false);
  const [errMsg, setErrMsg] = useState('');
  const [okMsg, setOkMsg] = useState('');

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrMsg('');
    setOkMsg('');

    if (file.size > MAX_UPLOAD_BYTES) {
      setErrMsg(
        `This file is ${formatBytes(file.size)} (over the 20 MB limit). Switch to "Google Drive Link" to submit larger files.`
      );
      setMode('drive');
      if (fileInputRef.current) fileInputRef.current.value = '';
      return;
    }

    setBusy(true);
    try {
      const base64Data = await readFileAsBase64(file);
      const token = await firebaseUser.getIdToken();
      const segSlug = reg.segmentSlug || slugifySegment(reg.segment);

      const upRes = await fetch('/api/naf/upload-entry', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          segmentSlug: segSlug,
          fileName: file.name,
          mimeType: file.type || 'application/octet-stream',
          base64Data,
        }),
      });
      const upJson = await upRes.json();
      if (!upRes.ok) throw new Error(upJson.error || 'Could not upload file.');

      const attachRes = await fetch(
        `/api/naf/my-registrations/${encodeURIComponent(reg.regId)}/submit-file`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ fileId: upJson.fileId }),
        }
      );
      const attachJson = await attachRes.json();
      if (!attachRes.ok) throw new Error(attachJson.error || 'Could not attach uploaded file.');

      setOkMsg(
        upJson.driveSynced
          ? 'Entry uploaded and saved to Drive folder "NAF Lensation"!'
          : 'Entry uploaded successfully!'
      );
      await onSubmitted();
    } catch (err) {
      setErrMsg(err instanceof Error ? err.message : 'Upload failed.');
    } finally {
      setBusy(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleDriveSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrMsg('');
    setOkMsg('');
    if (!isValidDriveLink(driveLink)) {
      setErrMsg('Please enter a valid shared Google Drive link (https://drive.google.com/...).');
      return;
    }
    setBusy(true);
    try {
      const token = await firebaseUser.getIdToken();
      const res = await fetch(
        `/api/naf/my-registrations/${encodeURIComponent(reg.regId)}/submit-file`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ driveLink: driveLink.trim() }),
        }
      );
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Could not save Google Drive link.');
      setDriveLink('');
      setOkMsg('Google Drive link saved to your approved registration!');
      await onSubmitted();
    } catch (err) {
      setErrMsg(err instanceof Error ? err.message : 'Could not save Drive link.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mt-4 space-y-3 rounded-2xl border border-emerald-400/35 bg-black/30 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs font-bold tracking-wider uppercase text-[#F5C563]">
          {reg.fileUrl ? 'Entry Submitted — Update File If Needed' : 'Verified! Submit Your Entry'}
        </p>
        <div className="flex gap-1.5">
          <button
            type="button"
            onClick={() => setMode('upload')}
            className={`inline-flex min-h-[32px] items-center gap-1 rounded-lg border px-2.5 text-[11px] font-bold transition-colors ${
              mode === 'upload'
                ? 'border-[#F5C563] bg-[#F5C563] text-[#2E0020]'
                : 'border-[#F5C563]/30 text-[#F5DCE4] hover:border-[#F5C563]'
            }`}
          >
            <FileUp className="h-3.5 w-3.5" />
            <span>Upload (≤20 MB)</span>
          </button>
          <button
            type="button"
            onClick={() => setMode('drive')}
            className={`inline-flex min-h-[32px] items-center gap-1 rounded-lg border px-2.5 text-[11px] font-bold transition-colors ${
              mode === 'drive'
                ? 'border-[#F5C563] bg-[#F5C563] text-[#2E0020]'
                : 'border-[#F5C563]/30 text-[#F5DCE4] hover:border-[#F5C563]'
            }`}
          >
            <Link2 className="h-3.5 w-3.5" />
            <span>Drive Link</span>
          </button>
        </div>
      </div>

      {errMsg && (
        <div className="flex items-start gap-2 rounded-xl border border-red-400/50 bg-red-950/65 p-2.5 text-xs text-red-100">
          <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-red-300" />
          <span>{errMsg}</span>
        </div>
      )}

      {okMsg && (
        <div className="flex items-start gap-2 rounded-xl border border-emerald-400/50 bg-emerald-950/65 p-2.5 text-xs text-emerald-100">
          <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-300" />
          <span>{okMsg}</span>
        </div>
      )}

      {mode === 'upload' ? (
        <div>
          <input
            ref={fileInputRef}
            type="file"
            onChange={handleFileChange}
            className="hidden"
            id={`naf-upload-${reg.regId}`}
          />
          <button
            type="button"
            disabled={busy}
            onClick={() => fileInputRef.current?.click()}
            className="flex min-h-[72px] w-full flex-col items-center justify-center gap-1.5 rounded-xl border-2 border-dashed border-[#F5C563]/45 bg-[#2E0020]/50 px-4 py-3 text-center transition-colors hover:border-[#F5C563] disabled:opacity-60"
          >
            {busy ? (
              <>
                <Loader2 className="h-5 w-5 animate-spin text-[#F5C563]" />
                <span className="text-xs font-semibold text-white">Uploading your entry...</span>
              </>
            ) : (
              <>
                <Upload className="h-5 w-5 text-[#F5C563]" />
                <span className="text-xs font-semibold text-white">
                  {reg.fileUrl ? 'Tap to replace file (any type, max 20 MB)' : 'Tap to choose file (any type, max 20 MB)'}
                </span>
              </>
            )}
          </button>
        </div>
      ) : (
        <form onSubmit={handleDriveSubmit} className="flex flex-col gap-2 sm:flex-row">
          <input
            type="url"
            required
            value={driveLink}
            onChange={(e) => setDriveLink(e.target.value)}
            placeholder="https://drive.google.com/file/d/..."
            className="min-h-[42px] flex-1 rounded-xl border border-[#F5C563]/35 bg-black/35 px-3.5 text-xs text-white placeholder:text-[#CFA7B5] focus:border-[#F5C563] focus:outline-none"
          />
          <button
            type="submit"
            disabled={busy}
            className="min-h-[42px] rounded-xl bg-gradient-to-r from-[#F5C563] to-[#D4912A] px-4 text-xs font-bold text-[#2E0020] disabled:opacity-60"
          >
            {busy ? 'Saving...' : 'Submit Link'}
          </button>
        </form>
      )}
    </div>
  );
}

export function MyRegistrationsPage({ firebaseUser, onNavigate }: MyRegistrationsPageProps) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [data, setData] = useState<NafMyRegistrationsResponse | null>(null);
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState('');
  const [downloadingId, setDownloadingId] = useState<string | null>(null);

  const loadMine = useCallback(async () => {
    if (!firebaseUser) {
      setData(null);
      return;
    }
    setLoading(true);
    setError('');
    try {
      const token = await firebaseUser.getIdToken();
      const res = await fetch('/api/naf/my-registrations', {
        headers: { Authorization: `Bearer ${token}` },
        cache: 'no-store',
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Could not load your registrations.');
      setData(json as NafMyRegistrationsResponse);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to fetch registrations.');
    } finally {
      setLoading(false);
    }
  }, [firebaseUser]);

  useEffect(() => {
    void loadMine();
  }, [loadMine]);

  const handleSignIn = async () => {
    setAuthBusy(true);
    setAuthError('');
    try {
      await signInParticipantWithGoogle();
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Google sign-in cancelled.');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleOpenFile = async (reg: NafRegistration) => {
    if (!reg.fileUrl) return;
    if (reg.fileUrl.startsWith('https://')) {
      window.open(reg.fileUrl, '_blank', 'noopener,noreferrer');
      return;
    }
    if (!firebaseUser) return;
    setDownloadingId(reg.id);
    try {
      const token = await firebaseUser.getIdToken();
      const res = await fetch(reg.fileUrl, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) throw new Error('Could not open submitted file.');
      const blob = await res.blob();
      const blobUrl = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = blobUrl;
      a.download = reg.fileName || 'submission-file';
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.setTimeout(() => URL.revokeObjectURL(blobUrl), 1500);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not download file.');
    } finally {
      setDownloadingId(null);
    }
  };

  return (
    <div
      className="relative min-h-screen overflow-x-hidden pb-20 pt-24 text-white sm:pt-28"
      style={{
        background:
          'radial-gradient(ellipse 80% 45% at 50% 8%, rgba(245,197,99,0.16), transparent 60%), linear-gradient(180deg, #2E0020 0%, #4A0024 45%, #85062A 100%)',
      }}
    >
      <svg
        aria-hidden="true"
        viewBox="0 0 1440 200"
        preserveAspectRatio="none"
        className="pointer-events-none fixed inset-x-0 bottom-0 z-0 h-28 w-full opacity-55 sm:h-36"
      >
        <path
          d="M0 200 L0 130 L170 84 L320 145 L510 66 L690 132 L890 54 L1080 128 L1270 78 L1440 122 L1440 200 Z"
          fill="#1D0014"
        />
      </svg>

      <div className="relative z-10 mx-auto max-w-4xl space-y-6 px-4 sm:px-6 lg:px-8">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => onNavigate('upcoming-naf')}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[#F5C563]/35 bg-[#2E0020]/60 px-3.5 text-xs font-semibold text-[#F5C563] backdrop-blur-sm hover:border-[#F5C563] hover:text-white"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Back to NAF 2027</span>
          </button>

          {firebaseUser && (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => void loadMine()}
                disabled={loading}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[#F5C563]/35 bg-[#2E0020]/60 px-3 text-xs font-semibold text-white hover:border-[#F5C563]"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
                <span>Refresh</span>
              </button>
              <button
                type="button"
                onClick={() => void signOutFirebase()}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[#F5C563]/35 bg-[#2E0020]/60 px-3 text-xs font-semibold text-[#F5DCE4] hover:text-white"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span>Sign Out</span>
              </button>
            </div>
          )}
        </div>

        <motion.div
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, ease: TRAIL_EASE }}
          className="text-center"
        >
          <p className="inline-flex items-center gap-2 text-xs font-bold tracking-[0.2em] uppercase text-[#F5C563]">
            <ClipboardList className="h-4 w-4" />
            <span>Participant Portal</span>
          </p>
          <h1 className="mt-2 font-display text-3xl font-extrabold text-white sm:text-4xl">
            My Registrations
          </h1>
          <p className="mx-auto mt-2 max-w-xl text-sm text-[#F5DCE4]">
            Track payment verification, resubmit if rejected, and access your unified QR ticket.
          </p>
        </motion.div>

        {!firebaseUser ? (
          <div className="rounded-3xl border border-[#F5C563]/35 bg-[#230016]/85 p-8 text-center shadow-2xl backdrop-blur-md">
            <ShieldCheck className="mx-auto h-12 w-12 text-[#F5C563]" />
            <h2 className="mt-3 font-display text-xl font-bold text-white">
              Sign in with Google to View Your Entries
            </h2>
            <p className="mx-auto mt-2 max-w-md text-sm text-[#F5DCE4]">
              Your registrations, payment details, and QR ticket are strictly private. Only you can view them after signing in.
            </p>
            {authError && <p className="mt-3 text-xs text-red-300">{authError}</p>}
            <div className="mt-6 flex justify-center">
              <button
                type="button"
                disabled={authBusy}
                onClick={() => void handleSignIn()}
                className="gsi-material-button"
              >
                <div className="gsi-material-button-state" />
                <div className="gsi-material-button-content-wrapper">
                  <div className="gsi-material-button-icon">
                    <svg viewBox="0 0 48 48" className="block h-5 w-5">
                      <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
                      <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
                      <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
                      <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
                    </svg>
                  </div>
                  <span className="gsi-material-button-contents">
                    {authBusy ? 'Signing in...' : 'Sign in with Google'}
                  </span>
                </div>
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-6">
            <div className="rounded-2xl border border-[#F5C563]/30 bg-black/30 px-4 py-3 text-xs text-[#F5DCE4]">
              Signed in as <strong className="text-white">{firebaseUser.displayName || 'Participant'}</strong> ({firebaseUser.email})
            </div>

            {error && (
              <div className="flex items-start gap-2 rounded-xl border border-red-400/50 bg-red-950/65 p-3.5 text-sm text-red-100">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-300" />
                <span>{error}</span>
              </div>
            )}

            {loading && !data ? (
              <div className="flex items-center justify-center rounded-3xl border border-[#F5C563]/30 bg-[#230016]/80 py-16 text-sm text-[#F5DCE4]">
                <Loader2 className="mr-2 h-5 w-5 animate-spin text-[#F5C563]" />
                Loading your registrations...
              </div>
            ) : !data || data.registrations.length === 0 ? (
              <div className="rounded-3xl border border-[#F5C563]/35 bg-[#230016]/80 p-8 text-center">
                <ClipboardList className="mx-auto h-10 w-10 text-[#F5C563]/75" />
                <h2 className="mt-3 font-display text-xl font-bold text-white">No Registrations Yet</h2>
                <p className="mt-2 text-sm text-[#F5DCE4]">
                  Choose any indoor or outdoor segment on the NAF 2027 page to register and pay.
                </p>
                <button
                  type="button"
                  onClick={() => onNavigate('upcoming-naf')}
                  className="mt-5 min-h-[46px] rounded-xl bg-gradient-to-r from-[#F5C563] to-[#D4912A] px-6 text-sm font-bold text-[#2E0020]"
                >
                  Browse Segments
                </button>
              </div>
            ) : (
              <>
                {/* Unified Ticket (ONE per person listing all verified segments) */}
                {data.ticket && (
                  <section className="space-y-3">
                    <div className="flex items-center gap-2 text-xs font-bold tracking-[0.18em] uppercase text-[#F5C563]">
                      <Ticket className="h-4 w-4" />
                      <span>Your Unified Official QR Ticket</span>
                    </div>
                    <NafTicketCard ticket={data.ticket} />
                  </section>
                )}

                {/* Joined Segments List */}
                <section className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h2 className="font-display text-lg font-bold text-white">
                      Joined Segments ({data.registrations.length})
                    </h2>
                    <button
                      type="button"
                      onClick={() => onNavigate('upcoming-naf')}
                      className="text-xs font-semibold text-[#F5C563] hover:underline"
                    >
                      + Join another segment
                    </button>
                  </div>

                  <div className="space-y-3">
                    {data.registrations.map((reg) => {
                      const amount = typeof reg.amountPaid === 'number' ? reg.amountPaid : (reg.fee ?? 0);
                      return (
                        <div
                          key={reg.id}
                          className="rounded-2xl border border-[#F5C563]/30 bg-[#230016]/85 p-5 shadow-lg backdrop-blur-sm"
                        >
                          <div className="flex flex-wrap items-start justify-between gap-3">
                            <div>
                              <div className="flex flex-wrap items-center gap-2">
                                <h3 className="font-display text-lg font-bold text-white">
                                  {reg.segment}
                                </h3>
                                <span className="rounded-md border border-[#F5C563]/35 bg-black/30 px-2 py-0.5 font-mono text-[11px] font-bold text-[#F5C563]">
                                  {amount > 0 ? formatBdt(amount) : 'Free'}
                                </span>
                              </div>
                              <p className="mt-1 text-xs text-[#F5DCE4]">
                                Reg ID: <span className="font-mono font-semibold text-white">{reg.regId}</span> ·{' '}
                                {reg.segmentCategory === 'outdoor' ? 'Outdoor' : 'Indoor'} · Submitted{' '}
                                {new Date(reg.createdAt).toLocaleDateString()}
                              </p>
                            </div>

                            <span
                              className={`inline-flex items-center gap-1 rounded-full border px-3 py-1 text-[11px] font-bold uppercase ${
                                reg.status === 'verified'
                                  ? 'border-emerald-400/50 bg-emerald-500/20 text-emerald-200'
                                  : reg.status === 'rejected'
                                    ? 'border-red-400/50 bg-red-500/20 text-red-200'
                                    : 'border-amber-400/50 bg-amber-500/20 text-amber-200'
                              }`}
                            >
                              {reg.status === 'verified' ? (
                                <CheckCircle2 className="h-3.5 w-3.5" />
                              ) : reg.status === 'rejected' ? (
                                <XCircle className="h-3.5 w-3.5" />
                              ) : (
                                <Clock className="h-3.5 w-3.5" />
                              )}
                              <span>{reg.status}</span>
                            </span>
                          </div>

                          {/* Payment Summary Row */}
                          {amount > 0 && (
                            <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 rounded-xl border border-[#F5C563]/20 bg-black/25 px-3.5 py-2.5 text-xs text-[#FCE9EE]">
                              <span className="inline-flex items-center gap-1.5 font-semibold text-[#F5C563]">
                                <Wallet className="h-3.5 w-3.5" />
                                {formatPaymentMethod(reg.paymentMethod)}
                              </span>
                              <span>
                                Sender:{' '}
                                <strong className="font-mono text-white">
                                  {reg.senderNumber || '—'}
                                </strong>
                              </span>
                              <span>
                                TrxID:{' '}
                                <strong className="font-mono uppercase text-white">
                                  {reg.transactionId || '—'}
                                </strong>
                              </span>
                            </div>
                          )}

                          <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-[#F5C563]/15 pt-3 text-xs text-[#E8C5D0]">
                            <span>
                              Ticket:{' '}
                              <strong className="font-mono text-white">
                                {reg.status === 'verified' && reg.ticketId ? reg.ticketId : 'Issued after verification'}
                              </strong>
                            </span>
                            <span>
                              Day 1:{' '}
                              <strong className="text-white">
                                {data.ticket?.day1EnteredAt
                                  ? `Entered (${new Date(data.ticket.day1EnteredAt).toLocaleTimeString()})`
                                  : 'Not entered'}
                              </strong>
                            </span>
                            <span>
                              Day 2:{' '}
                              <strong className="text-white">
                                {data.ticket?.day2EnteredAt
                                  ? `Entered (${new Date(data.ticket.day2EnteredAt).toLocaleTimeString()})`
                                  : 'Not entered'}
                              </strong>
                            </span>

                            {reg.fileUrl && (
                              <button
                                type="button"
                                disabled={downloadingId === reg.id}
                                onClick={() => void handleOpenFile(reg)}
                                className="inline-flex items-center gap-1.5 font-semibold text-[#F5C563] hover:underline"
                              >
                                {reg.fileUrl.startsWith('https://') ? (
                                  <ExternalLink className="h-3.5 w-3.5" />
                                ) : (
                                  <FileDown className="h-3.5 w-3.5" />
                                )}
                                <span>
                                  {downloadingId === reg.id
                                    ? 'Opening...'
                                    : reg.fileName || 'View submitted file'}
                                </span>
                              </button>
                            )}
                          </div>

                          {/* Rejected Payment: show reason + inline resubmit form */}
                          {reg.status === 'rejected' && (
                            <ResubmitPaymentPanel
                              reg={reg}
                              paymentConfig={data.config.payment}
                              firebaseUser={firebaseUser}
                              onSubmitted={loadMine}
                            />
                          )}

                          {/* Quietly keep post-approval file upload for verified segments that require a file */}
                          {reg.needsFileUpload && reg.status === 'verified' && (
                            <PostApprovalFilePanel
                              reg={reg}
                              firebaseUser={firebaseUser}
                              onSubmitted={loadMine}
                            />
                          )}
                        </div>
                      );
                    })}
                  </div>
                </section>
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
