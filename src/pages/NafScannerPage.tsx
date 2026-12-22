import React, { useEffect, useRef, useState } from 'react';
import { Html5Qrcode } from 'html5-qrcode';
import {
  AlertTriangle,
  ArrowLeft,
  Camera,
  CameraOff,
  CheckCircle2,
  Eye,
  EyeOff,
  Gift,
  Lock,
  LogOut,
  Search,
  ShieldAlert,
  ShieldCheck,
  WifiOff,
} from 'lucide-react';
import type { NafScannerLookupResult } from '../types/naf';

interface NafScannerPageProps {
  onBack: () => void;
}

export function NafScannerPage({ onBack }: NafScannerPageProps) {
  // Persistent server-verified session (HttpOnly cookie) + optional in-memory fallback token
  const [scannerAuthed, setScannerAuthed] = useState(false);
  const [checkingSession, setCheckingSession] = useState(true);
  const [volunteerLabel, setVolunteerLabel] = useState('');
  const [deviceLabel, setDeviceLabel] = useState('');
  const [sessionExpiresAt, setSessionExpiresAt] = useState('');
  const [day1Label, setDay1Label] = useState('Day 1 (26 Mar 2027)');
  const [day2Label, setDay2Label] = useState('Day 2 (27 Mar 2027)');
  const [goodiesList, setGoodiesList] = useState<string[]>([]);

  // Dual-code unlock form
  const [code1, setCode1] = useState('');
  const [code2, setCode2] = useState('');
  const [showCodes, setShowCodes] = useState(false);
  const [unlockBusy, setUnlockBusy] = useState(false);
  const [unlockError, setUnlockError] = useState('');

  // Active scanner state
  const [selectedDay, setSelectedDay] = useState<1 | 2>(1);
  const [manualId, setManualId] = useState('');
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState('');
  const [lookupResult, setLookupResult] = useState<NafScannerLookupResult | null>(null);
  const [actionBanner, setActionBanner] = useState<{ type: 'ok' | 'warn' | 'err'; text: string } | null>(null);
  const [busyAction, setBusyAction] = useState(false);
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );

  const qrRef = useRef<Html5Qrcode | null>(null);
  const scanningLockRef = useRef(false);

  const stopCamera = async () => {
    if (qrRef.current) {
      try {
        await qrRef.current.stop();
        await qrRef.current.clear();
      } catch {
        // Ignore cleanup errors
      }
      qrRef.current = null;
    }
    setCameraActive(false);
  };

  useEffect(() => {
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
      void stopCamera();
    };
  }, []);

  const scannerTokenRef = useRef<string | null>(null);

  const authHeaders = (): Record<string, string> => {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      'X-Requested-With': 'naf-scanner',
    };
    if (scannerTokenRef.current) {
      headers.Authorization = `Bearer ${scannerTokenRef.current}`;
    }
    return headers;
  };

  const resetToLocked = async (message?: string) => {
    await stopCamera();
    scannerTokenRef.current = null;
    setScannerAuthed(false);
    setVolunteerLabel('');
    setDeviceLabel('');
    setSessionExpiresAt('');
    setLookupResult(null);
    setActionBanner(null);
    if (message) setUnlockError(message);
  };

  // Restore active session on page load so device stays signed in until expiry or revocation
  useEffect(() => {
    let active = true;
    fetch('/api/naf/scanner/session', {
      credentials: 'same-origin',
      cache: 'no-store',
    })
      .then(async (res) => {
        if (!active) return;
        if (!res.ok) {
          setScannerAuthed(false);
          return;
        }
        const json = await res.json();
        if (json.authenticated) {
          setScannerAuthed(true);
          setVolunteerLabel(json.label || 'Gate Volunteer');
          setDeviceLabel(json.deviceLabel || '');
          setSessionExpiresAt(json.expiresAt || '');
          if (json.day1Label) setDay1Label(json.day1Label);
          if (json.day2Label) setDay2Label(json.day2Label);
          if (Array.isArray(json.goodiesList)) setGoodiesList(json.goodiesList);
        }
      })
      .catch(() => {
        // Offline or unreachable — keep locked screen until online
      })
      .finally(() => {
        if (active) setCheckingSession(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const handleUnlock = async (e: React.FormEvent) => {
    e.preventDefault();
    setUnlockBusy(true);
    setUnlockError('');
    try {
      const res = await fetch('/api/naf/scanner/unlock', {
        method: 'POST',
        credentials: 'same-origin',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'naf-scanner',
        },
        body: JSON.stringify({ code1, code2 }),
      });
      const json = await res.json();
      if (!res.ok) {
        setUnlockError(json.error || 'Invalid access codes.');
        return;
      }
      scannerTokenRef.current = json.scannerToken || null;
      setScannerAuthed(true);
      setVolunteerLabel(json.label || 'Gate Volunteer');
      setDeviceLabel(json.deviceLabel || '');
      setSessionExpiresAt(json.expiresAt || '');
      setDay1Label(json.day1Label || day1Label);
      setDay2Label(json.day2Label || day2Label);
      setGoodiesList(Array.isArray(json.goodiesList) ? json.goodiesList : []);
      setCode1('');
      setCode2('');
    } catch {
      setUnlockError('Could not reach server. Please try again.');
    } finally {
      setUnlockBusy(false);
    }
  };

  const handleLogout = async () => {
    await stopCamera();
    if (scannerAuthed) {
      await fetch('/api/naf/scanner/logout', {
        method: 'POST',
        credentials: 'same-origin',
        headers: authHeaders(),
      }).catch(() => {});
    }
    await resetToLocked();
  };

  const performLookup = async (query: string) => {
    if (!query.trim() || !scannerAuthed) return;
    if (!navigator.onLine) {
      setIsOnline(false);
      setActionBanner({
        type: 'err',
        text: 'No internet connection. Cannot verify ticket — never admit while offline.',
      });
      return;
    }
    setActionBanner(null);
    setBusyAction(true);
    try {
      const res = await fetch('/api/naf/scanner/lookup', {
        method: 'POST',
        credentials: 'same-origin',
        headers: authHeaders(),
        body: JSON.stringify({ query: query.trim() }),
      });
      const json = await res.json();
      if (res.status === 401) {
        await resetToLocked(json.error || 'Scanner session expired or revoked by admin.');
        return;
      }
      setLookupResult(json as NafScannerLookupResult);
      if (json.fakeWarning) {
        setActionBanner({ type: 'err', text: json.message || 'Fake / invalid ticket detected!' });
      }
    } catch {
      setActionBanner({ type: 'err', text: 'Network error while verifying ticket.' });
    } finally {
      setBusyAction(false);
    }
  };

  const startCamera = async () => {
    setCameraError('');
    try {
      const instance = new Html5Qrcode('naf-qr-reader');
      qrRef.current = instance;
      await instance.start(
        { facingMode: 'environment' },
        { fps: 10, qrbox: { width: 240, height: 240 } },
        (decodedText) => {
          if (scanningLockRef.current) return;
          scanningLockRef.current = true;
          void stopCamera();
          void performLookup(decodedText).finally(() => {
            window.setTimeout(() => {
              scanningLockRef.current = false;
            }, 800);
          });
        },
        () => {}
      );
      setCameraActive(true);
    } catch {
      setCameraError('Could not access camera. Check browser permission or search by Ticket ID below.');
      setCameraActive(false);
    }
  };

  const handleConfirmEntry = async () => {
    if (!lookupResult?.ticketId) return;
    if (!navigator.onLine) {
      setIsOnline(false);
      setActionBanner({
        type: 'err',
        text: 'No internet connection. Entry was NOT approved.',
      });
      return;
    }
    setBusyAction(true);
    setActionBanner(null);
    try {
      const res = await fetch('/api/naf/scanner/confirm-entry', {
        method: 'POST',
        credentials: 'same-origin',
        headers: authHeaders(),
        body: JSON.stringify({ ticketId: lookupResult.ticketId, day: selectedDay }),
      });
      const json = await res.json();
      if (res.status === 401) {
        await resetToLocked(json.error || 'Scanner session expired or revoked by admin.');
        return;
      }
      if (res.status === 409 && json.alreadyEntered) {
        const when = new Date(json.enteredAt).toLocaleString();
        setActionBanner({
          type: 'err',
          text: `ALREADY ENTERED on Day ${json.day} at ${when} (scanned by ${json.scannedBy})`,
        });
        return;
      }
      if (!res.ok) throw new Error(json.error || 'Entry confirmation failed.');
      setLookupResult((prev) =>
        prev
          ? {
              ...prev,
              ...(selectedDay === 1
                ? { day1EnteredAt: json.enteredAt, day1ScannedBy: json.scannedBy }
                : { day2EnteredAt: json.enteredAt, day2ScannedBy: json.scannedBy }),
            }
          : prev
      );
      setActionBanner({
        type: 'ok',
        text: `Done! Day ${selectedDay} entry confirmed at ${new Date(json.enteredAt).toLocaleTimeString()}.`,
      });
    } catch (err) {
      setActionBanner({ type: 'err', text: err instanceof Error ? err.message : 'Action failed.' });
    } finally {
      setBusyAction(false);
    }
  };

  const handleMarkGoodie = async (item: string) => {
    if (!lookupResult?.ticketId) return;
    if (!navigator.onLine) {
      setIsOnline(false);
      setActionBanner({
        type: 'err',
        text: 'No internet connection. Item was NOT marked.',
      });
      return;
    }
    setBusyAction(true);
    setActionBanner(null);
    try {
      const res = await fetch('/api/naf/scanner/mark-goodie', {
        method: 'POST',
        credentials: 'same-origin',
        headers: authHeaders(),
        body: JSON.stringify({ ticketId: lookupResult.ticketId, item }),
      });
      const json = await res.json();
      if (res.status === 401) {
        await resetToLocked(json.error || 'Scanner session expired or revoked by admin.');
        return;
      }
      if (res.status === 409 && json.alreadyGiven) {
        setActionBanner({
          type: 'err',
          text: `${item} already given at ${new Date(json.givenAt).toLocaleTimeString()} by ${json.givenBy}!`,
        });
        return;
      }
      if (!res.ok) throw new Error(json.error || 'Could not mark item.');
      setLookupResult((prev) =>
        prev
          ? { ...prev, goodies: { ...(prev.goodies || {}), [item]: json.entry } }
          : prev
      );
      setActionBanner({ type: 'ok', text: `${item} marked as handed over.` });
    } catch (err) {
      setActionBanner({ type: 'err', text: err instanceof Error ? err.message : 'Action failed.' });
    } finally {
      setBusyAction(false);
    }
  };

  const activeDayEnteredAt =
    selectedDay === 1 ? lookupResult?.day1EnteredAt : lookupResult?.day2EnteredAt;
  const activeDayScannedBy =
    selectedDay === 1 ? lookupResult?.day1ScannedBy : lookupResult?.day2ScannedBy;

  if (checkingSession) {
    return (
      <div
        className="flex min-h-screen items-center justify-center px-4 text-sm text-[#F5DCE4]"
        style={{ background: 'linear-gradient(160deg, #2E0020 0%, #4A0024 60%, #85062A 100%)' }}
      >
        Checking scanner session...
      </div>
    );
  }

  if (!scannerAuthed) {
    return (
      <div
        className="flex min-h-screen items-center justify-center px-4 pt-24 pb-16"
        style={{ background: 'linear-gradient(160deg, #2E0020 0%, #4A0024 60%, #85062A 100%)' }}
      >
        <div className="w-full max-w-md rounded-3xl border border-[#F5C563]/45 bg-[#1F0014]/90 p-6 shadow-2xl sm:p-8">
          <button
            type="button"
            onClick={onBack}
            className="mb-5 inline-flex min-h-[38px] items-center gap-1.5 text-xs font-semibold text-[#F5C563] hover:text-white"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Back to Upcoming NAF</span>
          </button>

          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#F5C563]/20 text-[#F5C563]">
              <Lock className="h-5 w-5" />
            </div>
            <div>
              <h1 className="font-display text-xl font-bold text-white">NAF Gate Scanner</h1>
              <p className="text-xs text-[#F5DCE4]">Enter both one-time access codes from Admin</p>
            </div>
          </div>

          {unlockError && (
            <div className="mt-5 flex items-start gap-2 rounded-xl border border-red-400/50 bg-red-950/70 p-3 text-xs text-red-100">
              <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-red-300" />
              <span>{unlockError}</span>
            </div>
          )}

          <form onSubmit={handleUnlock} className="mt-6 space-y-4">
            <label className="block space-y-1.5">
              <span className="text-xs font-semibold text-[#F5C563]">Access Code 1</span>
              <input
                type={showCodes ? 'text' : 'password'}
                required
                value={code1}
                onChange={(e) => setCode1(e.target.value)}
                placeholder="XXXX-XXXX"
                className="min-h-[48px] w-full rounded-xl border border-[#F5C563]/35 bg-black/40 px-4 font-mono text-sm tracking-widest text-white uppercase focus:border-[#F5C563] focus:outline-none"
              />
            </label>

            <label className="block space-y-1.5">
              <span className="text-xs font-semibold text-[#F5C563]">Access Code 2</span>
              <input
                type={showCodes ? 'text' : 'password'}
                required
                value={code2}
                onChange={(e) => setCode2(e.target.value)}
                placeholder="XXXX-XXXX"
                className="min-h-[48px] w-full rounded-xl border border-[#F5C563]/35 bg-black/40 px-4 font-mono text-sm tracking-widest text-white uppercase focus:border-[#F5C563] focus:outline-none"
              />
            </label>

            <button
              type="button"
              onClick={() => setShowCodes((v) => !v)}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[#F5DCE4] hover:text-[#F5C563]"
            >
              {showCodes ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
              <span>{showCodes ? 'Hide Codes' : 'Show Codes'}</span>
            </button>

            <button
              type="submit"
              disabled={unlockBusy}
              className="min-h-[50px] w-full rounded-xl bg-gradient-to-r from-[#F5C563] to-[#D4912A] px-5 text-sm font-bold text-[#2E0020] shadow-lg transition-transform active:scale-[0.98] disabled:opacity-60"
            >
              {unlockBusy ? 'Verifying Codes...' : 'Unlock Scanner'}
            </button>
          </form>
        </div>
      </div>
    );
  }

  return (
    <div
      className="min-h-screen px-4 pt-24 pb-20 sm:px-6"
      style={{ background: 'linear-gradient(180deg, #2E0020 0%, #4A0024 65%, #2E0020 100%)' }}
    >
      <div className="mx-auto max-w-xl space-y-5">
        {!isOnline && (
          <div className="flex items-start gap-3 rounded-2xl border-2 border-red-400 bg-red-950/95 p-4 text-sm font-bold text-red-100 shadow-lg">
            <WifiOff className="mt-0.5 h-5 w-5 shrink-0 text-red-300" />
            <span>No internet connection! Scanning and entry approvals are paused. Never approve entry offline.</span>
          </div>
        )}

        {/* Scanner Top Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#F5C563]/35 bg-black/35 p-4">
          <div className="flex items-center gap-2.5">
            <ShieldCheck className="h-5 w-5 text-[#F5C563]" />
            <div>
              <p className="font-display text-sm font-bold text-white">Gate Scanner Active</p>
              <p className="text-[11px] text-[#F5DCE4]">
                {volunteerLabel}
                {deviceLabel ? ` · ${deviceLabel}` : ''}
                {sessionExpiresAt ? ` · expires ${new Date(sessionExpiresAt).toLocaleString()}` : ''}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleLogout}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-red-400/40 bg-red-950/50 px-3 text-xs font-semibold text-red-100 hover:bg-red-900/70"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span>Lock</span>
          </button>
        </div>

        {/* Day Selector */}
        <div className="grid grid-cols-2 gap-2 rounded-2xl border border-[#F5C563]/30 bg-black/30 p-1.5">
          {([1, 2] as const).map((day) => (
            <button
              key={day}
              type="button"
              onClick={() => setSelectedDay(day)}
              className={`min-h-[44px] rounded-xl text-xs font-bold transition-colors ${
                selectedDay === day
                  ? 'bg-[#F5C563] text-[#2E0020]'
                  : 'text-[#F5DCE4] hover:bg-white/10'
              }`}
            >
              {day === 1 ? day1Label : day2Label}
            </button>
          ))}
        </div>

        {/* Camera QR Reader */}
        <div className="rounded-3xl border border-[#F5C563]/35 bg-[#1F0014]/85 p-5 space-y-4">
          <div
            id="naf-qr-reader"
            className={`mx-auto w-full overflow-hidden rounded-2xl bg-black/60 ${
              cameraActive ? 'min-h-[260px]' : 'hidden'
            }`}
          />

          {cameraError && (
            <p className="rounded-xl border border-amber-400/40 bg-amber-950/50 p-3 text-xs text-amber-100">
              {cameraError}
            </p>
          )}

          <button
            type="button"
            onClick={() => (cameraActive ? void stopCamera() : void startCamera())}
            className={`flex min-h-[50px] w-full items-center justify-center gap-2 rounded-xl text-sm font-bold transition-colors ${
              cameraActive
                ? 'border border-red-400/50 bg-red-950/60 text-red-100'
                : 'bg-gradient-to-r from-[#F5C563] to-[#D4912A] text-[#2E0020]'
            }`}
          >
            {cameraActive ? <CameraOff className="h-4 w-4" /> : <Camera className="h-4 w-4" />}
            <span>{cameraActive ? 'Stop Camera' : 'Open Camera to Scan QR'}</span>
          </button>

          {/* Manual Ticket ID Search */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void performLookup(manualId);
            }}
            className="flex gap-2"
          >
            <input
              type="text"
              value={manualId}
              onChange={(e) => setManualId(e.target.value)}
              placeholder="Or search Ticket ID (NAF27-...)"
              className="min-h-[46px] flex-1 rounded-xl border border-[#F5C563]/30 bg-black/40 px-3.5 font-mono text-xs text-white uppercase placeholder:font-sans placeholder:text-[#CFA7B5] focus:border-[#F5C563] focus:outline-none"
            />
            <button
              type="submit"
              disabled={busyAction || !manualId.trim()}
              className="inline-flex min-h-[46px] items-center gap-1.5 rounded-xl border border-[#F5C563]/60 bg-[#4A0024] px-4 text-xs font-bold text-[#F5C563] hover:bg-[#6D0428] disabled:opacity-50"
            >
              <Search className="h-4 w-4" />
              <span>Find</span>
            </button>
          </form>
        </div>

        {/* Action Banner */}
        {actionBanner && (
          <div
            className={`flex items-start gap-2.5 rounded-2xl border p-4 text-sm font-semibold ${
              actionBanner.type === 'ok'
                ? 'border-emerald-400/60 bg-emerald-950/75 text-emerald-100'
                : actionBanner.type === 'warn'
                  ? 'border-amber-400/60 bg-amber-950/75 text-amber-100'
                  : 'border-red-400/80 bg-red-950/90 text-red-100'
            }`}
          >
            {actionBanner.type === 'ok' ? (
              <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-300" />
            ) : (
              <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-red-300" />
            )}
            <span>{actionBanner.text}</span>
          </div>
        )}

        {/* Verification Result Card */}
        {lookupResult && (
          <div
            className={`space-y-4 rounded-3xl border-2 p-5 shadow-xl ${
              lookupResult.fakeWarning || !lookupResult.valid || !lookupResult.ticketId
                ? 'border-red-500 bg-red-950/85'
                : activeDayEnteredAt
                  ? 'border-red-500 bg-red-950/80'
                  : 'border-emerald-400 bg-emerald-950/70'
            }`}
          >
            {lookupResult.fakeWarning || !lookupResult.ticketId ? (
              <div className="rounded-2xl border border-red-400/70 bg-red-950/80 p-5 text-center text-red-100">
                <ShieldAlert className="mx-auto h-10 w-10 text-red-300" />
                <p className="mt-2 font-display text-xl font-extrabold">
                  Invalid
                </p>
                <p className="mt-1 text-sm text-red-200">
                  {lookupResult.message || 'Invalid / Fake Ticket'}
                </p>
              </div>
            ) : (
              <>
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-mono text-xs font-bold text-[#F5C563]">
                      {lookupResult.ticketId}
                    </p>
                    <h2 className="mt-0.5 font-display text-xl font-bold text-white">
                      {lookupResult.name}
                    </h2>
                    <p className="text-xs text-[#F5DCE4]">
                      {lookupResult.institute || '—'}
                    </p>
                  </div>
                  <span
                    className={`shrink-0 rounded-full px-3 py-1 text-[11px] font-bold uppercase ${
                      activeDayEnteredAt
                        ? 'border border-red-400/70 bg-red-500/25 text-red-100'
                        : lookupResult.status === 'verified'
                          ? 'border border-emerald-400/70 bg-emerald-500/25 text-emerald-100'
                          : 'border border-amber-400/50 bg-amber-500/25 text-amber-200'
                    }`}
                  >
                    {activeDayEnteredAt ? 'Already Entered' : lookupResult.status === 'verified' ? 'Valid' : lookupResult.status}
                  </span>
                </div>

                {/* All Verified Segments */}
                {lookupResult.verifiedSegments && lookupResult.verifiedSegments.length > 0 ? (
                  <div className="rounded-2xl border border-white/15 bg-black/25 p-3.5">
                    <p className="text-[10px] font-bold tracking-wider uppercase text-[#F5C563]">
                      Verified Segments ({lookupResult.verifiedSegments.length})
                    </p>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {lookupResult.verifiedSegments.map((seg) => (
                        <span
                          key={seg.regId || seg.slug || seg.name}
                          className="rounded-lg border border-emerald-300/35 bg-emerald-900/50 px-2.5 py-1 text-xs font-semibold text-white"
                        >
                          {seg.name}
                        </span>
                      ))}
                    </div>
                  </div>
                ) : (
                  lookupResult.segment && (
                    <p className="text-xs text-white/90">Segment: {lookupResult.segment}</p>
                  )
                )}

                {/* Selected Day Entry Status */}
                {activeDayEnteredAt ? (
                  <div className="rounded-2xl border-2 border-red-500 bg-red-950/90 p-4 text-center">
                    <AlertTriangle className="mx-auto h-7 w-7 text-red-300" />
                    <p className="mt-1 font-display text-base font-extrabold text-red-100">
                      Already Entered — Day {selectedDay}
                    </p>
                    <p className="mt-1 text-xs text-red-200">
                      {new Date(activeDayEnteredAt).toLocaleString()} · by {activeDayScannedBy || 'Scanner'}
                    </p>
                  </div>
                ) : lookupResult.status === 'verified' ? (
                  <button
                    type="button"
                    disabled={busyAction || !isOnline}
                    onClick={handleConfirmEntry}
                    className="flex min-h-[54px] w-full items-center justify-center gap-2 rounded-2xl bg-emerald-500 px-5 text-base font-extrabold text-[#062013] shadow-lg transition-transform hover:bg-emerald-400 active:scale-[0.98] disabled:opacity-50"
                  >
                    <CheckCircle2 className="h-5 w-5" />
                    <span>{isOnline ? `Confirm Entry — Day ${selectedDay}` : 'Offline — Cannot Confirm'}</span>
                  </button>
                ) : (
                  <div className="rounded-2xl border border-amber-400/50 bg-amber-950/60 p-4 text-center text-sm font-semibold text-amber-100">
                    {lookupResult.message || 'Not verified yet — entry blocked.'}
                  </div>
                )}

                {/* Goodies / Handout Tracker */}
                {lookupResult.status === 'verified' && (lookupResult.goodiesList || goodiesList).length > 0 && (
                  <div className="border-t border-white/15 pt-4">
                    <p className="mb-3 flex items-center gap-1.5 text-xs font-bold tracking-wider uppercase text-[#F5C563]">
                      <Gift className="h-4 w-4" />
                      <span>Goodies & Distribution</span>
                    </p>
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      {(lookupResult.goodiesList || goodiesList).map((item) => {
                        const rec = lookupResult.goodies?.[item];
                        return (
                          <button
                            key={item}
                            type="button"
                            disabled={busyAction || !isOnline}
                            onClick={() => handleMarkGoodie(item)}
                            className={`flex min-h-[46px] flex-col items-start justify-center rounded-xl border px-3.5 py-2 text-left transition-colors disabled:opacity-50 ${
                              rec
                                ? 'border-red-400/60 bg-red-950/55 text-red-100'
                                : 'border-[#F5C563]/35 bg-black/30 text-white hover:border-[#F5C563]'
                            }`}
                          >
                            <span className="text-xs font-bold">
                              {rec ? `✓ ${item} (Given)` : `Mark ${item}`}
                            </span>
                            {rec && (
                              <span className="text-[10px] text-red-200">
                                {new Date(rec.givenAt).toLocaleTimeString()} · {rec.givenBy}
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
