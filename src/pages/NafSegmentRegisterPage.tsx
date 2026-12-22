import React, { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import type { User } from 'firebase/auth';
import {
  AlertCircle,
  ArrowLeft,
  Calendar,
  Check,
  CheckCircle2,
  ClipboardList,
  Copy,
  Loader2,
  LogOut,
  MapPin,
  Send,
  ShieldCheck,
  Users,
  Wallet,
  XCircle,
} from 'lucide-react';
import type { NafFormFieldConfig, NafRegistration, NafSegmentItem } from '../types/naf';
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
import { formatBdt } from '../lib/nafSegments';
import { signInParticipantWithGoogle, signOutFirebase } from '../lib/firebase';
import { TRAIL_EASE } from '../lib/motion';

interface NafSegmentRegisterPageProps {
  slug: string;
  firebaseUser: User | null;
  onNavigate: (route: string) => void;
}

interface SegmentPageData {
  segment: NafSegmentItem & { seatsTaken?: number };
  event: {
    editionLabel: string;
    title: string;
    dateLabel: string;
    venueLabel: string;
    registrationOpen: boolean;
    formFields: NafFormFieldConfig;
    payment?: PaymentConfig;
  };
}

export function NafSegmentRegisterPage({
  slug,
  firebaseUser,
  onNavigate,
}: NafSegmentRegisterPageProps) {
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [data, setData] = useState<SegmentPageData | null>(null);
  const [existingReg, setExistingReg] = useState<NafRegistration | null>(null);

  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState('');

  // Form fields
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [institute, setInstitute] = useState('');
  const [className, setClassName] = useState('');

  // Payment fields (required for paid segments)
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('bkash');
  const [senderNumber, setSenderNumber] = useState('');
  const [transactionId, setTransactionId] = useState('');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState('');
  const [submittedRef, setSubmittedRef] = useState<{
    regId: string;
    message: string;
  } | null>(null);

  // Load segment details
  useEffect(() => {
    let active = true;
    setLoading(true);
    setLoadError('');
    setSubmittedRef(null);
    setFormError('');

    fetch(`/api/naf/segment/${encodeURIComponent(slug)}`, { cache: 'no-store' })
      .then(async (res) => {
        const json = await res.json();
        if (!res.ok) throw new Error(json.error || 'Segment not found.');
        return json as SegmentPageData;
      })
      .then((json) => {
        if (active) setData(json);
      })
      .catch((err) => {
        if (active) setLoadError(err instanceof Error ? err.message : 'Could not load segment.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [slug]);

  // Prefill name from Google account when signed in
  useEffect(() => {
    if (firebaseUser?.displayName && !name) {
      setName(firebaseUser.displayName);
    }
  }, [firebaseUser, name]);

  // Check if user is already registered for THIS segment
  useEffect(() => {
    let active = true;
    if (!firebaseUser || !data?.segment) {
      setExistingReg(null);
      return;
    }
    firebaseUser
      .getIdToken()
      .then((token) =>
        fetch('/api/naf/my-registrations', {
          headers: { Authorization: `Bearer ${token}` },
          cache: 'no-store',
        })
      )
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => {
        if (!active || !json?.registrations) return;
        const found = (json.registrations as NafRegistration[]).find(
          (r) =>
            r.segmentSlug === data.segment.slug ||
            r.segment.toLowerCase() === data.segment.name.toLowerCase()
        );
        setExistingReg(found || null);
      })
      .catch(() => {});

    return () => {
      active = false;
    };
  }, [firebaseUser, data?.segment]);

  const handleCopyNumber = (key: string, value: string) => {
    if (!value) return;
    void navigator.clipboard?.writeText(value);
    setCopiedKey(key);
    window.setTimeout(() => {
      setCopiedKey((curr) => (curr === key ? null : curr));
    }, 1800);
  };

  const handleGoogleSignIn = async () => {
    setAuthBusy(true);
    setAuthError('');
    try {
      await signInParticipantWithGoogle();
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Google sign-in was cancelled.');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUser || !data) return;
    setFormError('');

    const isPaid = data.segment.fee > 0;
    const cleanSender = normalizeSenderNumber(senderNumber);
    const cleanTxn = normalizeTxnId(transactionId);

    if (isPaid) {
      if (!isValidSenderNumber(cleanSender)) {
        setFormError('Please enter a valid sender mobile number (e.g. 01XXXXXXXXX).');
        return;
      }
      if (!isValidTxnId(cleanTxn)) {
        setFormError('Please enter a valid Transaction ID (6–24 letters or digits).');
        return;
      }
    }

    setSubmitting(true);
    try {
      const token = await firebaseUser.getIdToken();
      const res = await fetch('/api/naf/register', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          segmentSlug: data.segment.slug,
          segment: data.segment.name,
          name: name.trim(),
          phone: phone.trim(),
          institute: institute.trim(),
          className: className.trim(),
          ...(isPaid
            ? {
                paymentMethod,
                senderNumber: cleanSender,
                transactionId: cleanTxn,
              }
            : {}),
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setFormError(json.error || 'Could not submit registration. Please check your details.');
        return;
      }
      setSubmittedRef({
        regId: json.regId || json.referenceId,
        message:
          json.message ||
          'Registration and payment submitted! Once our team verifies your payment, your unified QR ticket will appear in My Registrations and be emailed to you.',
      });
    } catch {
      setFormError('Network error while submitting registration. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const seatLimit = data?.segment.seatLimit || 0;
  const seatsTaken = data?.segment.seatsTaken || 0;
  const isFull = seatLimit > 0 && seatsTaken >= seatLimit;
  const isPaid = (data?.segment.fee || 0) > 0;
  const bkashNumber = data?.event.payment?.bkashNumber?.trim() || '';
  const nagadNumber = data?.event.payment?.nagadNumber?.trim() || '';
  const paymentNote = data?.event.payment?.note?.trim() || DEFAULT_PAYMENT_NOTE;

  return (
    <div
      className="relative min-h-screen overflow-x-hidden pb-20 pt-24 text-white sm:pt-28"
      style={{
        background:
          'radial-gradient(ellipse 80% 45% at 50% 8%, rgba(245,197,99,0.18), transparent 60%), linear-gradient(180deg, #2E0020 0%, #4A0024 45%, #85062A 100%)',
      }}
    >
      {/* Subtle bottom mountain silhouette */}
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

      <div className="relative z-10 mx-auto max-w-3xl px-4 sm:px-6 lg:px-8">
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => onNavigate('upcoming-naf')}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[#F5C563]/35 bg-[#2E0020]/60 px-3.5 text-xs font-semibold text-[#F5C563] backdrop-blur-sm transition-colors hover:border-[#F5C563] hover:text-white"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>All Segments</span>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('my-registrations')}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[#F5C563]/35 bg-[#2E0020]/60 px-3.5 text-xs font-semibold text-white backdrop-blur-sm transition-colors hover:border-[#F5C563] hover:text-[#F5C563]"
          >
            <ClipboardList className="h-4 w-4 text-[#F5C563]" />
            <span>My Registrations</span>
          </button>
        </div>

        {loading ? (
          <div className="flex flex-col items-center justify-center rounded-3xl border border-[#F5C563]/30 bg-[#230016]/80 py-20 text-sm text-[#F5DCE4]">
            <Loader2 className="mb-3 h-7 w-7 animate-spin text-[#F5C563]" />
            Loading segment details...
          </div>
        ) : loadError || !data ? (
          <div className="rounded-3xl border border-red-400/50 bg-[#230016]/85 p-8 text-center">
            <AlertCircle className="mx-auto h-10 w-10 text-red-300" />
            <h1 className="mt-3 font-display text-2xl font-bold text-white">Segment Not Found</h1>
            <p className="mt-2 text-sm text-[#F5DCE4]">{loadError || 'This segment does not exist.'}</p>
            <button
              type="button"
              onClick={() => onNavigate('upcoming-naf')}
              className="mt-6 min-h-[44px] rounded-xl bg-[#F5C563] px-5 text-sm font-bold text-[#2E0020]"
            >
              Back to NAF 2027
            </button>
          </div>
        ) : (
          <motion.div
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45, ease: TRAIL_EASE }}
            className="space-y-6"
          >
            {/* Segment Hero Card */}
            <div className="rounded-3xl border border-[#F5C563]/45 bg-[#230016]/80 p-6 shadow-2xl shadow-black/45 backdrop-blur-md sm:p-8">
              <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold tracking-[0.16em] uppercase">
                    <span className="text-[#F5C563]">
                      {data.segment.category === 'outdoor' ? 'Outdoor Segment' : 'Indoor Segment'}
                    </span>
                    {seatLimit > 0 && (
                      <span
                        className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[10px] ${
                          isFull
                            ? 'border-red-400/50 bg-red-500/20 text-red-200'
                            : 'border-[#F5C563]/45 bg-[#F5C563]/15 text-[#F5C563]'
                        }`}
                      >
                        <Users className="h-3 w-3" />
                        {isFull ? 'Seats Full' : `${seatsTaken} / ${seatLimit} Seats`}
                      </span>
                    )}
                  </div>
                  <h1 className="mt-2 font-display text-3xl font-extrabold text-white sm:text-4xl">
                    {data.segment.name}
                  </h1>
                  {data.segment.description && (
                    <p className="mt-3 text-sm leading-relaxed text-[#F5DCE4]">
                      {data.segment.description}
                    </p>
                  )}
                </div>

                <div className="self-start shrink-0 rounded-2xl border border-[#F5C563]/45 bg-black/35 px-4 py-3 text-left sm:text-right">
                  <p className="text-[10px] font-semibold tracking-widest uppercase text-[#F5C563]">
                    Registration Fee
                  </p>
                  <p className="mt-0.5 font-mono text-2xl font-extrabold text-white tabular-nums">
                    {isPaid ? formatBdt(data.segment.fee) : 'Free'}
                  </p>
                </div>
              </div>

              <div className="mt-5 flex flex-wrap gap-x-5 gap-y-2 border-t border-[#F5C563]/20 pt-4 text-xs text-[#FCE9EE] sm:text-sm">
                <span className="inline-flex items-center gap-1.5">
                  <Calendar className="h-4 w-4 text-[#F5C563]" />
                  {data.event.dateLabel}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <MapPin className="h-4 w-4 text-[#F5C563]" />
                  {data.event.venueLabel}
                </span>
              </div>
            </div>

            {/* Step 1: Google Sign-In Gate OR Step 2: Registration & Payment Form */}
            <div className="rounded-3xl border border-[#F5C563]/35 bg-[#230016]/85 p-6 shadow-2xl shadow-black/50 backdrop-blur-md sm:p-8">
              {submittedRef ? (
                <div className="space-y-4 py-6 text-center">
                  <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full border-2 border-[#F5C563] bg-[#F5C563]/15 text-[#F5C563]">
                    <CheckCircle2 className="h-8 w-8" />
                  </div>
                  <h2 className="font-display text-2xl font-bold text-white">
                    Registration Submitted
                  </h2>
                  <p className="mx-auto max-w-md text-sm leading-relaxed text-[#F5DCE4]">
                    {submittedRef.message}
                  </p>
                  <div className="mx-auto inline-block rounded-2xl border border-[#F5C563]/40 bg-black/35 px-6 py-3.5">
                    <p className="text-[10px] font-semibold tracking-widest uppercase text-[#F5C563]">
                      Registration ID
                    </p>
                    <p className="mt-1 font-mono text-xl font-extrabold tracking-wider text-white">
                      {submittedRef.regId}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center justify-center gap-3 pt-4">
                    <button
                      type="button"
                      onClick={() => onNavigate('my-registrations')}
                      className="min-h-[46px] rounded-xl bg-gradient-to-r from-[#F5C563] to-[#D4912A] px-6 text-sm font-bold text-[#2E0020]"
                    >
                      View My Registrations
                    </button>
                    <button
                      type="button"
                      onClick={() => onNavigate('upcoming-naf')}
                      className="min-h-[46px] rounded-xl border border-[#F5C563]/45 px-5 text-sm font-semibold text-white hover:bg-[#4A0024]"
                    >
                      Join Another Segment
                    </button>
                  </div>
                </div>
              ) : !data.event.registrationOpen ? (
                <div className="py-10 text-center">
                  <AlertCircle className="mx-auto h-10 w-10 text-[#F5C563]" />
                  <h2 className="mt-3 font-display text-xl font-bold text-white">
                    Registration is Currently Closed
                  </h2>
                  <p className="mt-2 text-sm text-[#F5DCE4]">
                    Please check back soon for updates from Notre Dame College Adventure Club.
                  </p>
                </div>
              ) : !firebaseUser ? (
                <div className="space-y-5 py-6 text-center">
                  <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border border-[#F5C563]/45 bg-[#F5C563]/15 text-[#F5C563]">
                    <ShieldCheck className="h-7 w-7" />
                  </div>
                  <div>
                    <h2 className="font-display text-2xl font-bold text-white">
                      Sign in to Register
                    </h2>
                    <p className="mx-auto mt-2 max-w-md text-sm text-[#F5DCE4]">
                      Sign in with your Google account first so your registrations, payment status, and unified QR ticket stay private and linked to you.
                    </p>
                  </div>

                  {authError && (
                    <div className="mx-auto max-w-md rounded-xl border border-red-400/50 bg-red-950/60 p-3 text-xs text-red-100">
                      {authError}
                    </div>
                  )}

                  <button
                    type="button"
                    disabled={authBusy}
                    onClick={() => void handleGoogleSignIn()}
                    className="gsi-material-button mx-auto"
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
              ) : existingReg ? (
                <div className="space-y-4 py-6 text-center">
                  <div
                    className={`mx-auto flex h-14 w-14 items-center justify-center rounded-full border-2 ${
                      existingReg.status === 'rejected'
                        ? 'border-red-400 bg-red-500/15 text-red-300'
                        : 'border-[#F5C563] bg-[#F5C563]/15 text-[#F5C563]'
                    }`}
                  >
                    {existingReg.status === 'rejected' ? (
                      <XCircle className="h-7 w-7" />
                    ) : (
                      <CheckCircle2 className="h-7 w-7" />
                    )}
                  </div>
                  <h2 className="font-display text-2xl font-bold text-white">
                    {existingReg.status === 'rejected'
                      ? `Payment Rejected for ${data.segment.name}`
                      : `Already Registered for ${data.segment.name}`}
                  </h2>
                  <p className="text-sm text-[#F5DCE4]">
                    Reg ID: <span className="font-mono font-bold text-[#F5C563]">{existingReg.regId}</span> · Status:{' '}
                    <span className="font-bold uppercase text-white">{existingReg.status}</span>
                  </p>
                  {existingReg.status === 'rejected' && (
                    <div className="mx-auto max-w-md rounded-xl border border-red-400/50 bg-red-950/55 p-3.5 text-left text-xs text-red-100">
                      <p className="font-bold text-red-200">Reason:</p>
                      <p className="mt-1">
                        {existingReg.rejectionReason || 'Payment could not be verified. Please resubmit with the correct Transaction ID.'}
                      </p>
                    </div>
                  )}
                  <div className="flex flex-wrap justify-center gap-3 pt-2">
                    <button
                      type="button"
                      onClick={() => onNavigate('my-registrations')}
                      className="min-h-[46px] rounded-xl bg-gradient-to-r from-[#F5C563] to-[#D4912A] px-6 text-sm font-bold text-[#2E0020]"
                    >
                      {existingReg.status === 'rejected'
                        ? 'Resubmit Payment in My Registrations'
                        : 'Open My Registrations'}
                    </button>
                    <button
                      type="button"
                      onClick={() => onNavigate('upcoming-naf')}
                      className="min-h-[46px] rounded-xl border border-[#F5C563]/45 px-5 text-sm font-semibold text-white hover:bg-[#4A0024]"
                    >
                      Browse Other Segments
                    </button>
                  </div>
                </div>
              ) : isFull ? (
                <div className="py-10 text-center">
                  <Users className="mx-auto h-10 w-10 text-red-300" />
                  <h2 className="mt-3 font-display text-xl font-bold text-white">
                    This Segment is Full
                  </h2>
                  <p className="mt-2 text-sm text-[#F5DCE4]">
                    All {seatLimit} seats for {data.segment.name} have been filled. Please explore our other segments.
                  </p>
                  <button
                    type="button"
                    onClick={() => onNavigate('upcoming-naf')}
                    className="mt-5 min-h-[46px] rounded-xl bg-gradient-to-r from-[#F5C563] to-[#D4912A] px-6 text-sm font-bold text-[#2E0020]"
                  >
                    Browse Other Segments
                  </button>
                </div>
              ) : (
                <form onSubmit={handleSubmit} className="space-y-5">
                  {/* Signed-in Banner */}
                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#F5C563]/30 bg-black/30 px-4 py-3 text-xs">
                    <div className="min-w-0">
                      <p className="text-[10px] font-bold tracking-wider uppercase text-[#F5C563]">
                        Signed in with Google
                      </p>
                      <p className="truncate font-semibold text-white">
                        {firebaseUser.displayName || 'Participant'} · {firebaseUser.email}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => void signOutFirebase()}
                      className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-[#F5C563]/35 px-2.5 text-[11px] font-semibold text-[#F5DCE4] hover:text-white"
                    >
                      <LogOut className="h-3.5 w-3.5" />
                      <span>Sign Out</span>
                    </button>
                  </div>

                  {formError && (
                    <div className="flex items-start gap-2.5 rounded-xl border border-red-400/50 bg-red-950/65 p-3.5 text-sm text-red-100">
                      <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-300" />
                      <span>{formError}</span>
                    </div>
                  )}

                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <label className="block space-y-1.5 sm:col-span-2">
                      <span className="text-xs font-semibold text-[#F5C563]">Full Name *</span>
                      <input
                        type="text"
                        required
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        placeholder="Enter your full name"
                        className="min-h-[48px] w-full rounded-xl border border-[#F5C563]/30 bg-black/30 px-4 text-sm text-white placeholder:text-[#CFA7B5] focus:border-[#F5C563] focus:outline-none focus:ring-2 focus:ring-[#F5C563]/30"
                      />
                    </label>

                    <label className="block space-y-1.5">
                      <span className="text-xs font-semibold text-[#F5C563]">Verified Google Email</span>
                      <input
                        type="email"
                        readOnly
                        value={firebaseUser.email || ''}
                        className="min-h-[48px] w-full cursor-not-allowed rounded-xl border border-[#F5C563]/20 bg-black/20 px-4 text-sm text-[#E8C5D0]"
                      />
                    </label>

                    <label className="block space-y-1.5">
                      <span className="text-xs font-semibold text-[#F5C563]">
                        Phone Number {data.event.formFields.phoneRequired ? '*' : ''}
                      </span>
                      <input
                        type="tel"
                        required={data.event.formFields.phoneRequired}
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        placeholder="01XXXXXXXXX"
                        className="min-h-[48px] w-full rounded-xl border border-[#F5C563]/30 bg-black/30 px-4 text-sm text-white placeholder:text-[#CFA7B5] focus:border-[#F5C563] focus:outline-none focus:ring-2 focus:ring-[#F5C563]/30"
                      />
                    </label>

                    {data.event.formFields.instituteEnabled && (
                      <label className="block space-y-1.5">
                        <span className="text-xs font-semibold text-[#F5C563]">
                          Institute {data.event.formFields.instituteRequired ? '*' : ''}
                        </span>
                        <input
                          type="text"
                          required={data.event.formFields.instituteRequired}
                          value={institute}
                          onChange={(e) => setInstitute(e.target.value)}
                          placeholder="School / College name"
                          className="min-h-[48px] w-full rounded-xl border border-[#F5C563]/30 bg-black/30 px-4 text-sm text-white placeholder:text-[#CFA7B5] focus:border-[#F5C563] focus:outline-none focus:ring-2 focus:ring-[#F5C563]/30"
                        />
                      </label>
                    )}

                    {data.event.formFields.classEnabled && (
                      <label className="block space-y-1.5">
                        <span className="text-xs font-semibold text-[#F5C563]">
                          Class / Batch {data.event.formFields.classRequired ? '*' : ''}
                        </span>
                        <input
                          type="text"
                          required={data.event.formFields.classRequired}
                          value={className}
                          onChange={(e) => setClassName(e.target.value)}
                          placeholder="e.g. XI / HSC 2027"
                          className="min-h-[48px] w-full rounded-xl border border-[#F5C563]/30 bg-black/30 px-4 text-sm text-white placeholder:text-[#CFA7B5] focus:border-[#F5C563] focus:outline-none focus:ring-2 focus:ring-[#F5C563]/30"
                        />
                      </label>
                    )}
                  </div>

                  {/* Make Payment Section */}
                  {isPaid ? (
                    <div className="space-y-4 rounded-2xl border border-[#F5C563]/45 bg-black/35 p-4 sm:p-5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <Wallet className="h-5 w-5 text-[#F5C563]" />
                          <h3 className="font-display text-base font-bold text-[#F5C563]">
                            Make Payment ({formatBdt(data.segment.fee)})
                          </h3>
                        </div>
                        <span className="text-[11px] font-semibold uppercase tracking-wider text-[#F5DCE4]">
                          Send Money
                        </span>
                      </div>

                      <p className="text-xs leading-relaxed text-[#F5DCE4]">{paymentNote}</p>

                      {/* bKash & Nagad receiver numbers */}
                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                        <div className="flex items-center justify-between gap-2 rounded-xl border border-pink-400/35 bg-[#2E0020]/70 px-3.5 py-2.5">
                          <div className="min-w-0">
                            <p className="text-[10px] font-bold uppercase tracking-wider text-pink-300">
                              bKash (Send Money)
                            </p>
                            <p className="truncate font-mono text-sm font-bold text-white">
                              {bkashNumber || 'Not configured yet'}
                            </p>
                          </div>
                          {bkashNumber && (
                            <button
                              type="button"
                              onClick={() => handleCopyNumber('bkash', bkashNumber)}
                              className="inline-flex min-h-[34px] shrink-0 items-center gap-1 rounded-lg border border-pink-400/40 bg-black/35 px-2.5 text-[11px] font-semibold text-pink-200 hover:bg-pink-500/20"
                            >
                              {copiedKey === 'bkash' ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                              <span>{copiedKey === 'bkash' ? 'Copied' : 'Copy'}</span>
                            </button>
                          )}
                        </div>

                        <div className="flex items-center justify-between gap-2 rounded-xl border border-orange-400/35 bg-[#2E0020]/70 px-3.5 py-2.5">
                          <div className="min-w-0">
                            <p className="text-[10px] font-bold uppercase tracking-wider text-orange-300">
                              Nagad (Send Money)
                            </p>
                            <p className="truncate font-mono text-sm font-bold text-white">
                              {nagadNumber || 'Not configured yet'}
                            </p>
                          </div>
                          {nagadNumber && (
                            <button
                              type="button"
                              onClick={() => handleCopyNumber('nagad', nagadNumber)}
                              className="inline-flex min-h-[34px] shrink-0 items-center gap-1 rounded-lg border border-orange-400/40 bg-black/35 px-2.5 text-[11px] font-semibold text-orange-200 hover:bg-orange-500/20"
                            >
                              {copiedKey === 'nagad' ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                              <span>{copiedKey === 'nagad' ? 'Copied' : 'Copy'}</span>
                            </button>
                          )}
                        </div>
                      </div>

                      {!bkashNumber && !nagadNumber && (
                        <p className="text-[11px] text-amber-200">
                          Payment numbers will appear here once configured by the organizer in Admin Panel → Event &amp; Segments.
                        </p>
                      )}

                      {/* Payment Method Picker */}
                      <div className="space-y-1.5">
                        <span className="text-xs font-semibold text-[#F5C563]">Payment Method *</span>
                        <div className="grid grid-cols-2 gap-2.5">
                          {(['bkash', 'nagad'] as PaymentMethod[]).map((method) => {
                            const active = paymentMethod === method;
                            return (
                              <button
                                key={method}
                                type="button"
                                onClick={() => setPaymentMethod(method)}
                                className={`min-h-[44px] rounded-xl border text-sm font-bold transition-colors ${
                                  active
                                    ? method === 'bkash'
                                      ? 'border-pink-400 bg-pink-600/30 text-white'
                                      : 'border-orange-400 bg-orange-600/30 text-white'
                                    : 'border-[#F5C563]/25 bg-black/25 text-[#CFA7B5] hover:border-[#F5C563]/60 hover:text-white'
                                }`}
                              >
                                {formatPaymentMethod(method)}
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                        <label className="block space-y-1.5">
                          <span className="text-xs font-semibold text-[#F5C563]">
                            Sender {formatPaymentMethod(paymentMethod)} Number *
                          </span>
                          <input
                            type="tel"
                            required
                            value={senderNumber}
                            onChange={(e) => setSenderNumber(e.target.value)}
                            placeholder="01XXXXXXXXX"
                            className="min-h-[48px] w-full rounded-xl border border-[#F5C563]/30 bg-black/30 px-4 font-mono text-sm text-white placeholder:text-[#CFA7B5] focus:border-[#F5C563] focus:outline-none focus:ring-2 focus:ring-[#F5C563]/30"
                          />
                        </label>

                        <label className="block space-y-1.5">
                          <span className="text-xs font-semibold text-[#F5C563]">
                            Transaction ID (TrxID) *
                          </span>
                          <input
                            type="text"
                            required
                            value={transactionId}
                            onChange={(e) => setTransactionId(e.target.value.toUpperCase())}
                            placeholder="e.g. BL9K3M7P2Q"
                            className="min-h-[48px] w-full rounded-xl border border-[#F5C563]/30 bg-black/30 px-4 font-mono text-sm uppercase tracking-wider text-white placeholder:normal-case placeholder:tracking-normal placeholder:text-[#CFA7B5] focus:border-[#F5C563] focus:outline-none focus:ring-2 focus:ring-[#F5C563]/30"
                          />
                        </label>
                      </div>
                    </div>
                  ) : (
                    <div className="flex items-center gap-3 rounded-2xl border border-emerald-400/35 bg-emerald-950/30 p-4 text-xs text-emerald-100">
                      <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-300" />
                      <span>
                        <strong>Free Segment</strong> — No payment required. Submit your details below to register.
                      </span>
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={submitting}
                    className="inline-flex min-h-[52px] w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#F5C563] via-[#E9B042] to-[#D4912A] px-6 text-sm font-bold text-[#2E0020] shadow-lg shadow-black/40 transition-transform hover:scale-[1.01] active:scale-[0.98] disabled:opacity-60"
                  >
                    <Send className="h-4 w-4" />
                    <span>
                      {submitting
                        ? 'Submitting...'
                        : isPaid
                          ? `Submit ${data.segment.name} Registration & Payment`
                          : `Submit ${data.segment.name} Registration`}
                    </span>
                  </button>
                </form>
              )}
            </div>
          </motion.div>
        )}
      </div>
    </div>
  );
}
