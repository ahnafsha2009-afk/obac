import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Html5Qrcode } from 'html5-qrcode';
import {
  AlertTriangle,
  ArrowLeft,
  Camera,
  CameraOff,
  CheckCircle2,
  Clock,
  Eye,
  EyeOff,
  Gift,
  History,
  KeyRound,
  Lock,
  LogOut,
  Search,
  ShieldAlert,
  Ticket,
  Trash2,
  UserCheck,
  WifiOff,
} from 'lucide-react';
import type { NafScannerLookupResult } from '../types/naf';
import {
  appendScanLog,
  clearDemoSession,
  clearScanLogs,
  computeDemoStats,
  confirmDemoEntry,
  DEFAULT_DEMO_CODE,
  generateDemoAccessCode,
  loadDemoCodes,
  loadDemoSession,
  loadDemoTickets,
  loadScanLogs,
  lookupDemoTicket,
  resetDemoTicketsAndLogs,
  restoreDemoAccessCode,
  revokeDemoAccessCode,
  saveDemoSession,
  verifyDemoAccessCode,
  type DemoAccessCode,
  type DemoTicketRecord,
  type ScanLogEntry,
} from '../lib/scannerStore';
import { ScannerAdminDrawer } from '../components/ScannerAdminDrawer';

interface NafScannerPageProps {
  onBack: () => void;
}

type ScannerMode = 'demo' | 'live';

interface NormalizedTicketView {
  ticketId: string;
  name: string;
  institute: string;
  className: string;
  status: 'verified' | 'pending' | 'rejected' | 'invalid';
  message?: string;
  segments: Array<{
    name: string;
    category: 'indoor' | 'outdoor';
    fee: number;
  }>;
  totalFee: number;
  day1EnteredAt?: string;
  day1ScannedBy?: string;
  day2EnteredAt?: string;
  day2ScannedBy?: string;
  goodies?: NafScannerLookupResult['goodies'];
  goodiesList?: string[];
}

function formatClock(iso?: string): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
}

function formatDateTime(iso?: string): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString([], {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function fromDemoTicket(ticket: DemoTicketRecord): NormalizedTicketView {
  return {
    ticketId: ticket.ticketId,
    name: ticket.name,
    institute: ticket.institute,
    className: ticket.className,
    status: ticket.status,
    segments: ticket.segments,
    totalFee: ticket.totalFee,
    day1EnteredAt: ticket.day1EnteredAt,
    day1ScannedBy: ticket.day1ScannedBy,
    day2EnteredAt: ticket.day2EnteredAt,
    day2ScannedBy: ticket.day2ScannedBy,
  };
}

function fromLiveResult(res: NafScannerLookupResult): NormalizedTicketView {
  const segs =
    res.verifiedSegments && res.verifiedSegments.length > 0
      ? res.verifiedSegments.map((s) => ({
          name: s.name,
          category: s.category,
          fee: Number(s.fee) || 0,
        }))
      : res.segment
        ? [{ name: res.segment, category: res.segmentCategory || 'indoor', fee: Number(res.fee) || 0 }]
        : [];
  const totalFee = segs.reduce((sum, s) => sum + s.fee, 0);
  if (res.fakeWarning || !res.valid || !res.ticketId) {
    return {
      ticketId: res.ticketId || 'UNKNOWN',
      name: 'Invalid Pass',
      institute: '—',
      className: '—',
      status: 'invalid',
      message: res.message || 'No valid registration matched this QR code or Ticket ID.',
      segments: [],
      totalFee: 0,
    };
  }
  return {
    ticketId: res.ticketId,
    name: res.name || 'Unnamed Participant',
    institute: res.institute || '—',
    className: res.className || '—',
    status: res.status || 'pending',
    message: res.message,
    segments: segs,
    totalFee,
    day1EnteredAt: res.day1EnteredAt,
    day1ScannedBy: res.day1ScannedBy,
    day2EnteredAt: res.day2EnteredAt,
    day2ScannedBy: res.day2ScannedBy,
    goodies: res.goodies,
    goodiesList: res.goodiesList,
  };
}

export function NafScannerPage({ onBack }: NafScannerPageProps) {
  // Active auth mode ('demo' localStorage prototype OR 'live' server 2-code session)
  const [mode, setMode] = useState<ScannerMode>('demo');
  const [checkingSession, setCheckingSession] = useState(true);
  const [unlocked, setUnlocked] = useState(false);

  // Active volunteer metadata
  const [activeCode, setActiveCode] = useState('');
  const [volunteerLabel, setVolunteerLabel] = useState('');
  const [deviceLabel, setDeviceLabel] = useState('');
  const [sessionExpiresAt, setSessionExpiresAt] = useState('');
  const [day1Label, setDay1Label] = useState('Day 1');
  const [day2Label, setDay2Label] = useState('Day 2');
  const [goodiesList, setGoodiesList] = useState<string[]>([]);

  // Demo localStorage state
  const [demoCodes, setDemoCodes] = useState<DemoAccessCode[]>([]);
  const [demoTickets, setDemoTickets] = useState<DemoTicketRecord[]>([]);
  const [scanLogs, setScanLogs] = useState<ScanLogEntry[]>([]);
  const [adminDrawerOpen, setAdminDrawerOpen] = useState(false);

  // Unlock form fields
  const [singleCode, setSingleCode] = useState('');
  const [volunteerInput, setVolunteerInput] = useState('');
  const [liveCode1, setLiveCode1] = useState('');
  const [liveCode2, setLiveCode2] = useState('');
  const [showCodes, setShowCodes] = useState(false);
  const [unlockBusy, setUnlockBusy] = useState(false);
  const [unlockError, setUnlockError] = useState('');

  // Active scanner workspace state
  const [selectedDay, setSelectedDay] = useState<1 | 2>(1);
  const [manualId, setManualId] = useState('');
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState('');
  const [activeResult, setActiveResult] = useState<NormalizedTicketView | null>(null);
  const [actionBanner, setActionBanner] = useState<{
    type: 'ok' | 'warn' | 'err';
    text: string;
  } | null>(null);
  const [busyAction, setBusyAction] = useState(false);
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );

  const qrRef = useRef<Html5Qrcode | null>(null);
  const scanningLockRef = useRef(false);
  const scannerTokenRef = useRef<string | null>(null);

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

  // Restore saved session on mount (checks live server cookie first, then localStorage demo session)
  useEffect(() => {
    let active = true;
    const codes = loadDemoCodes();
    const tickets = loadDemoTickets();
    const logs = loadScanLogs();
    setDemoCodes(codes);
    setDemoTickets(tickets);
    setScanLogs(logs);

    const savedDemo = loadDemoSession();
    if (savedDemo) {
      setMode('demo');
      setUnlocked(true);
      setActiveCode(savedDemo.code);
      setVolunteerLabel(savedDemo.volunteerName);
      setCheckingSession(false);
      return () => {
        active = false;
      };
    }

    fetch('/api/naf/scanner/session', {
      credentials: 'same-origin',
      cache: 'no-store',
    })
      .then(async (res) => {
        if (!active) return;
        if (!res.ok) return;
        const json = await res.json();
        if (json.authenticated) {
          setMode('live');
          setUnlocked(true);
          setActiveCode('LIVE-SERVER');
          setVolunteerLabel(json.label || 'Gate Volunteer');
          setDeviceLabel(json.deviceLabel || '');
          setSessionExpiresAt(json.expiresAt || '');
          if (json.day1Label) setDay1Label(json.day1Label);
          if (json.day2Label) setDay2Label(json.day2Label);
          if (Array.isArray(json.goodiesList)) setGoodiesList(json.goodiesList);
        }
      })
      .catch(() => {
        // Offline or unreachable — keep demo unlock screen ready
      })
      .finally(() => {
        if (active) setCheckingSession(false);
      });

    return () => {
      active = false;
    };
  }, []);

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
    clearDemoSession();
    setUnlocked(false);
    setActiveCode('');
    setVolunteerLabel('');
    setDeviceLabel('');
    setSessionExpiresAt('');
    setActiveResult(null);
    setActionBanner(null);
    if (message) setUnlockError(message);
  };

  // Unlock in Demo / Local Mode
  const handleDemoUnlock = (e: React.FormEvent) => {
    e.preventDefault();
    setUnlockError('');
    const result = verifyDemoAccessCode(singleCode);
    if (!result.valid) {
      setUnlockError(result.error || 'Invalid access code.');
      return;
    }
    const name = volunteerInput.trim() || result.record?.label || 'Gate Volunteer';
    const session = saveDemoSession(singleCode, name);
    setMode('demo');
    setUnlocked(true);
    setActiveCode(session.code);
    setVolunteerLabel(session.volunteerName);
    setSingleCode('');
    setAdminDrawerOpen(false);
  };

  // Unlock in Live Server Mode (dual one-time codes from Admin Panel)
  const handleLiveUnlock = async (e: React.FormEvent) => {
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
        body: JSON.stringify({ code1: liveCode1, code2: liveCode2 }),
      });
      const json = await res.json();
      if (!res.ok) {
        setUnlockError(json.error || 'Invalid server access codes.');
        return;
      }
      scannerTokenRef.current = json.scannerToken || null;
      setMode('live');
      setUnlocked(true);
      setActiveCode('LIVE-SERVER');
      setVolunteerLabel(json.label || 'Gate Volunteer');
      setDeviceLabel(json.deviceLabel || '');
      setSessionExpiresAt(json.expiresAt || '');
      setDay1Label(json.day1Label || 'Day 1');
      setDay2Label(json.day2Label || 'Day 2');
      setGoodiesList(Array.isArray(json.goodiesList) ? json.goodiesList : []);
      setLiveCode1('');
      setLiveCode2('');
    } catch {
      setUnlockError('Could not reach live server. Try Demo Mode or check your connection.');
    } finally {
      setUnlockBusy(false);
    }
  };

  const handleLogout = async () => {
    if (mode === 'live' && unlocked) {
      await fetch('/api/naf/scanner/logout', {
        method: 'POST',
        credentials: 'same-origin',
        headers: authHeaders(),
      }).catch(() => {});
    }
    await resetToLocked();
  };

  // Admin / Demo drawer actions
  const handleGenerateCode = (label: string) => {
    generateDemoAccessCode(label);
    setDemoCodes(loadDemoCodes());
  };

  const handleRevokeCode = (code: string) => {
    const updated = revokeDemoAccessCode(code);
    setDemoCodes(updated);
    if (mode === 'demo' && unlocked && activeCode.toUpperCase() === code.toUpperCase()) {
      void resetToLocked(`Your active access code (${code}) was revoked.`);
    }
  };

  const handleRestoreCode = (code: string) => {
    setDemoCodes(restoreDemoAccessCode(code));
  };

  const handleResetDemoData = () => {
    const fresh = resetDemoTicketsAndLogs();
    setDemoTickets(fresh.tickets);
    setScanLogs(fresh.logs);
    setActiveResult(null);
    setActionBanner({
      type: 'ok',
      text: 'Sample tickets (TKT-1001, TKT-1002, TKT-1003) and scan log have been reset.',
    });
  };

  // Lookup handler (works seamlessly across both Demo & Live Server layers)
  const performLookup = async (rawQuery: string) => {
    const query = rawQuery.trim();
    if (!query || !unlocked) return;

    setActionBanner(null);

    if (mode === 'demo') {
      const check = lookupDemoTicket(query);
      if (!check.found || !check.ticket) {
        setActiveResult({
          ticketId: query.split(':')[0].toUpperCase(),
          name: 'Unrecognized Pass',
          institute: '—',
          className: '—',
          status: 'invalid',
          message: check.message || 'No valid ticket matched this scan.',
          segments: [],
          totalFee: 0,
        });
        setActionBanner({ type: 'err', text: check.message || 'Invalid ticket — do not admit.' });
        setScanLogs(
          appendScanLog({
            ticketId: query.split(':')[0].toUpperCase(),
            participantName: 'Unknown',
            day: selectedDay,
            action: 'invalid',
            volunteerName: volunteerLabel || 'Gate Volunteer',
          })
        );
        return;
      }

      const view = fromDemoTicket(check.ticket);
      setActiveResult(view);

      const enteredAt = selectedDay === 1 ? view.day1EnteredAt : view.day2EnteredAt;
      const enteredBy = selectedDay === 1 ? view.day1ScannedBy : view.day2ScannedBy;

      if (enteredAt) {
        setActionBanner({
          type: 'err',
          text: `Entry Confirmed — Already Entered (Day ${selectedDay}) at ${formatDateTime(enteredAt)} by ${enteredBy || 'Gate Volunteer'}.`,
        });
        setScanLogs(
          appendScanLog({
            ticketId: view.ticketId,
            participantName: view.name,
            day: selectedDay,
            action: 'duplicate',
            volunteerName: volunteerLabel || 'Gate Volunteer',
            note: `Already entered at ${formatClock(enteredAt)}`,
          })
        );
      } else {
        setScanLogs(
          appendScanLog({
            ticketId: view.ticketId,
            participantName: view.name,
            day: selectedDay,
            action: 'lookup',
            volunteerName: volunteerLabel || 'Gate Volunteer',
          })
        );
      }
      return;
    }

    // Live server lookup
    if (!navigator.onLine) {
      setIsOnline(false);
      setActionBanner({
        type: 'err',
        text: 'No internet connection. Live verification paused — never admit while offline.',
      });
      return;
    }

    setBusyAction(true);
    try {
      const res = await fetch('/api/naf/scanner/lookup', {
        method: 'POST',
        credentials: 'same-origin',
        headers: authHeaders(),
        body: JSON.stringify({ query }),
      });
      const json = await res.json();
      if (res.status === 401) {
        await resetToLocked(json.error || 'Scanner session expired or revoked by admin.');
        return;
      }
      const view = fromLiveResult(json as NafScannerLookupResult);
      setActiveResult(view);
      if (view.status === 'invalid') {
        setActionBanner({ type: 'err', text: view.message || 'Fake or invalid ticket detected.' });
      }
    } catch {
      setActionBanner({ type: 'err', text: 'Network error while verifying ticket.' });
    } finally {
      setBusyAction(false);
    }
  };

  // Camera controls (html5-qrcode)
  const startCamera = async () => {
    setCameraError('');
    try {
      const instance = new Html5Qrcode('naf-qr-reader');
      qrRef.current = instance;
      await instance.start(
        { facingMode: 'environment' },
        { fps: 10, qrbox: { width: 220, height: 220 } },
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
      setCameraError(
        'Camera permission denied or unavailable on this device. Allow camera access in browser settings or use Ticket ID search below.'
      );
      setCameraActive(false);
    }
  };

  // Confirm entry (Day 1 or Day 2) with strict duplicate protection
  const handleConfirmEntry = async () => {
    if (!activeResult || activeResult.status !== 'verified') return;

    if (mode === 'demo') {
      const res = confirmDemoEntry(
        activeResult.ticketId,
        selectedDay,
        volunteerLabel || 'Gate Volunteer'
      );
      if (res.alreadyEntered && res.ticket) {
        const view = fromDemoTicket(res.ticket);
        setActiveResult(view);
        setActionBanner({
          type: 'err',
          text: `Entry Confirmed — Already Entered (Day ${selectedDay}) at ${formatDateTime(res.enteredAt)} by ${res.scannedBy}.`,
        });
        setScanLogs(
          appendScanLog({
            ticketId: view.ticketId,
            participantName: view.name,
            day: selectedDay,
            action: 'duplicate',
            volunteerName: volunteerLabel || 'Gate Volunteer',
          })
        );
        return;
      }
      if (res.ok && res.ticket) {
        setDemoTickets(loadDemoTickets());
        const view = fromDemoTicket(res.ticket);
        setActiveResult(view);
        setActionBanner({
          type: 'ok',
          text: `Day ${selectedDay} entry confirmed for ${view.name} at ${formatClock(res.enteredAt)}.`,
        });
        setScanLogs(
          appendScanLog({
            ticketId: view.ticketId,
            participantName: view.name,
            day: selectedDay,
            action: 'confirmed',
            volunteerName: res.scannedBy || 'Gate Volunteer',
          })
        );
      }
      return;
    }

    // Live server confirmation
    if (!navigator.onLine) {
      setIsOnline(false);
      setActionBanner({ type: 'err', text: 'No internet connection. Entry was NOT saved.' });
      return;
    }
    setBusyAction(true);
    setActionBanner(null);
    try {
      const res = await fetch('/api/naf/scanner/confirm-entry', {
        method: 'POST',
        credentials: 'same-origin',
        headers: authHeaders(),
        body: JSON.stringify({ ticketId: activeResult.ticketId, day: selectedDay }),
      });
      const json = await res.json();
      if (res.status === 401) {
        await resetToLocked(json.error || 'Scanner session expired or revoked by admin.');
        return;
      }
      if (res.status === 409 && json.alreadyEntered) {
        setActiveResult((prev) =>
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
          type: 'err',
          text: `Entry Confirmed — Already Entered (Day ${json.day}) at ${formatDateTime(json.enteredAt)} by ${json.scannedBy}.`,
        });
        return;
      }
      if (!res.ok) throw new Error(json.error || 'Entry confirmation failed.');
      setActiveResult((prev) =>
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
        text: `Day ${selectedDay} entry confirmed at ${formatClock(json.enteredAt)}.`,
      });
    } catch (err) {
      setActionBanner({
        type: 'err',
        text: err instanceof Error ? err.message : 'Action failed.',
      });
    } finally {
      setBusyAction(false);
    }
  };

  // Live Server Goodies tracker
  const handleMarkGoodie = async (item: string) => {
    if (!activeResult || mode !== 'live') return;
    if (!navigator.onLine) {
      setIsOnline(false);
      setActionBanner({ type: 'err', text: 'No internet connection. Item was NOT marked.' });
      return;
    }
    setBusyAction(true);
    setActionBanner(null);
    try {
      const res = await fetch('/api/naf/scanner/mark-goodie', {
        method: 'POST',
        credentials: 'same-origin',
        headers: authHeaders(),
        body: JSON.stringify({ ticketId: activeResult.ticketId, item }),
      });
      const json = await res.json();
      if (res.status === 401) {
        await resetToLocked(json.error || 'Scanner session expired or revoked by admin.');
        return;
      }
      if (res.status === 409 && json.alreadyGiven) {
        setActionBanner({
          type: 'err',
          text: `${item} already given at ${formatClock(json.givenAt)} by ${json.givenBy}.`,
        });
        return;
      }
      if (!res.ok) throw new Error(json.error || 'Could not mark item.');
      setActiveResult((prev) =>
        prev ? { ...prev, goodies: { ...(prev.goodies || {}), [item]: json.entry } } : prev
      );
      setActionBanner({ type: 'ok', text: `${item} marked as handed over.` });
    } catch (err) {
      setActionBanner({
        type: 'err',
        text: err instanceof Error ? err.message : 'Action failed.',
      });
    } finally {
      setBusyAction(false);
    }
  };

  const stats = useMemo(() => computeDemoStats(demoTickets), [demoTickets]);
  const activeDayEnteredAt =
    selectedDay === 1 ? activeResult?.day1EnteredAt : activeResult?.day2EnteredAt;
  const activeDayScannedBy =
    selectedDay === 1 ? activeResult?.day1ScannedBy : activeResult?.day2ScannedBy;

  if (checkingSession) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#f3ece0] px-4 text-sm font-medium text-[#581824]">
        Loading gate scanner...
      </div>
    );
  }

  // === SHARED COMPACT FESTIVAL HEADER ===
  const headerBar = (
    <header className="sticky top-0 z-30 border-b-2 border-[#c9a25f] bg-[#581824] text-[#fffaf2] shadow-sm">
      <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-3 px-4 sm:px-6">
        <div className="flex min-w-0 items-center gap-2.5">
          <img
            src="/assets/aistudio/Untitled_Design__5__d1640177.png"
            alt="OBAC Crest"
            className="h-8 w-8 shrink-0 object-contain"
          />
          <span className="truncate font-serif text-base font-bold tracking-tight text-[#fffaf2] whitespace-nowrap">
            NAF Gate Scanner
          </span>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          {unlocked ? (
            <>
              {mode === 'demo' && (
                <button
                  type="button"
                  onClick={() => setAdminDrawerOpen((v) => !v)}
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-[#c9a25f]/70 bg-[#43111a] px-3 text-xs font-semibold text-[#f3dca8] transition-colors hover:bg-[#350d14] whitespace-nowrap"
                >
                  <KeyRound className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Codes</span>
                </button>
              )}
              <button
                type="button"
                onClick={handleLogout}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-[#fffaf2]/30 bg-transparent px-3 text-xs font-semibold text-[#fffaf2] transition-colors hover:bg-white/10 whitespace-nowrap"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span>Log Out</span>
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={onBack}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-[#c9a25f]/60 px-3 text-xs font-semibold text-[#f3dca8] transition-colors hover:bg-white/10 whitespace-nowrap"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Festival Page</span>
            </button>
          )}
        </div>
      </div>
    </header>
  );

  // === LOCKED SCREEN: SCANNER ACCESS ===
  if (!unlocked) {
    return (
      <div className="min-h-screen bg-[#f3ece0] text-[#1f1a1b]">
        {headerBar}

        <main className="mx-auto flex max-w-xl flex-col gap-5 px-4 py-8 sm:py-12">
          <div className="overflow-hidden rounded-2xl border border-[#581824] bg-[#fffaf2] shadow-lg shadow-[#581824]/10">
            {/* Print-style burgundy card cap */}
            <div className="border-b-2 border-[#c9a25f] bg-[#581824] px-6 py-5 text-[#fffaf2]">
              <p className="text-[11px] font-semibold tracking-[0.16em] uppercase text-[#e6c989]">
                Notre Dame College Adventure Club
              </p>
              <h1 className="mt-1 font-serif text-2xl font-bold leading-tight">
                Scanner Access
              </h1>
              <p className="mt-1 text-xs text-[#ecdcd9]">
                Enter your gate access code to verify participant passes directly in your browser.
              </p>
            </div>

            <div className="space-y-5 p-6">
              {/* Interactive Mode Switcher */}
              <div className="grid grid-cols-2 gap-1 rounded-xl border border-[#dfd2bc] bg-[#f3ece0] p-1">
                <button
                  type="button"
                  onClick={() => {
                    setMode('demo');
                    setUnlockError('');
                  }}
                  className={`min-h-[40px] rounded-lg text-xs font-bold transition-colors whitespace-nowrap ${
                    mode === 'demo'
                      ? 'bg-[#fffaf2] text-[#581824] shadow-sm'
                      : 'text-[#695a5c] hover:text-[#1f1a1b]'
                  }`}
                >
                  Single Code (Demo)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMode('live');
                    setUnlockError('');
                  }}
                  className={`min-h-[40px] rounded-lg text-xs font-bold transition-colors whitespace-nowrap ${
                    mode === 'live'
                      ? 'bg-[#fffaf2] text-[#581824] shadow-sm'
                      : 'text-[#695a5c] hover:text-[#1f1a1b]'
                  }`}
                >
                  Live Server (2-Code)
                </button>
              </div>

              {unlockError && (
                <div className="flex items-start gap-2.5 rounded-xl border border-[#a31d2d]/45 bg-[#fdf2f3] p-3.5 text-xs font-medium text-[#7f1d1d]">
                  <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-[#a31d2d]" />
                  <span>{unlockError}</span>
                </div>
              )}

              {mode === 'demo' ? (
                <form onSubmit={handleDemoUnlock} className="space-y-4">
                  <label className="block space-y-1.5">
                    <span className="text-xs font-bold tracking-wide text-[#581824]">
                      Access Code
                    </span>
                    <input
                      type={showCodes ? 'text' : 'password'}
                      required
                      value={singleCode}
                      onChange={(e) => setSingleCode(e.target.value)}
                      placeholder={DEFAULT_DEMO_CODE}
                      autoComplete="off"
                      className="min-h-[48px] w-full rounded-xl border border-[#cbb99b] bg-white px-4 font-mono text-sm font-bold tracking-widest text-[#1f1a1b] uppercase placeholder:text-[#9c8c82] focus:border-[#581824] focus:outline-none"
                    />
                  </label>

                  <label className="block space-y-1.5">
                    <span className="text-xs font-bold tracking-wide text-[#581824]">
                      Volunteer Name <span className="font-normal text-[#756256]">(optional)</span>
                    </span>
                    <input
                      type="text"
                      value={volunteerInput}
                      onChange={(e) => setVolunteerInput(e.target.value)}
                      placeholder="e.g., Rafi — Main Gate"
                      className="min-h-[48px] w-full rounded-xl border border-[#cbb99b] bg-white px-4 text-sm text-[#1f1a1b] placeholder:text-[#9c8c82] focus:border-[#581824] focus:outline-none"
                    />
                  </label>

                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <button
                      type="button"
                      onClick={() => setShowCodes((v) => !v)}
                      className="inline-flex min-h-[36px] items-center gap-1.5 font-semibold text-[#581824] hover:underline"
                    >
                      {showCodes ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                      <span>{showCodes ? 'Hide Code' : 'Show Code'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setSingleCode(DEFAULT_DEMO_CODE)}
                      className="min-h-[36px] font-mono font-bold text-[#756256] underline-offset-2 hover:text-[#581824] hover:underline"
                    >
                      Fill demo: {DEFAULT_DEMO_CODE}
                    </button>
                  </div>

                  <button
                    type="submit"
                    className="flex min-h-[52px] w-full items-center justify-center gap-2 rounded-xl bg-[#581824] px-5 text-sm font-bold text-[#fffaf2] shadow-sm transition-colors hover:bg-[#43111a] active:scale-[0.99]"
                  >
                    <Lock className="h-4 w-4 text-[#c9a25f]" />
                    <span>Unlock Scanner</span>
                  </button>
                </form>
              ) : (
                <form onSubmit={handleLiveUnlock} className="space-y-4">
                  <p className="text-xs leading-relaxed text-[#57494b]">
                    Use the two one-time codes generated by the festival admin in{' '}
                    <span className="font-semibold text-[#581824]">Admin Panel → Scanner Access</span>.
                  </p>
                  <label className="block space-y-1.5">
                    <span className="text-xs font-bold text-[#581824]">Access Code 1</span>
                    <input
                      type={showCodes ? 'text' : 'password'}
                      required
                      value={liveCode1}
                      onChange={(e) => setLiveCode1(e.target.value)}
                      placeholder="XXXX-XXXX"
                      className="min-h-[48px] w-full rounded-xl border border-[#cbb99b] bg-white px-4 font-mono text-sm tracking-widest text-[#1f1a1b] uppercase focus:border-[#581824] focus:outline-none"
                    />
                  </label>
                  <label className="block space-y-1.5">
                    <span className="text-xs font-bold text-[#581824]">Access Code 2</span>
                    <input
                      type={showCodes ? 'text' : 'password'}
                      required
                      value={liveCode2}
                      onChange={(e) => setLiveCode2(e.target.value)}
                      placeholder="XXXX-XXXX"
                      className="min-h-[48px] w-full rounded-xl border border-[#cbb99b] bg-white px-4 font-mono text-sm tracking-widest text-[#1f1a1b] uppercase focus:border-[#581824] focus:outline-none"
                    />
                  </label>
                  <button
                    type="button"
                    onClick={() => setShowCodes((v) => !v)}
                    className="inline-flex min-h-[36px] items-center gap-1.5 text-xs font-semibold text-[#581824] hover:underline"
                  >
                    {showCodes ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                    <span>{showCodes ? 'Hide Codes' : 'Show Codes'}</span>
                  </button>
                  <button
                    type="submit"
                    disabled={unlockBusy}
                    className="flex min-h-[52px] w-full items-center justify-center gap-2 rounded-xl bg-[#581824] px-5 text-sm font-bold text-[#fffaf2] shadow-sm transition-colors hover:bg-[#43111a] disabled:opacity-60"
                  >
                    <Lock className="h-4 w-4 text-[#c9a25f]" />
                    <span>{unlockBusy ? 'Verifying Server Codes...' : 'Unlock Live Scanner'}</span>
                  </button>
                </form>
              )}

              {/* Subtle Admin / Demo Mode toggle */}
              <div className="border-t border-[#e5d9c5] pt-4 text-center">
                <button
                  type="button"
                  onClick={() => setAdminDrawerOpen((v) => !v)}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg px-3 text-xs font-semibold text-[#581824] transition-colors hover:bg-[#f3ece0]"
                >
                  <KeyRound className="h-3.5 w-3.5 text-[#c9a25f]" />
                  <span>
                    {adminDrawerOpen ? 'Hide Admin / Demo Mode' : 'Admin / Demo Mode (Manage Codes)'}
                  </span>
                </button>
              </div>
            </div>
          </div>

          <ScannerAdminDrawer
            open={adminDrawerOpen}
            onClose={() => setAdminDrawerOpen(false)}
            codes={demoCodes}
            onGenerateCode={handleGenerateCode}
            onRevokeCode={handleRevokeCode}
            onRestoreCode={handleRestoreCode}
            onResetDemoData={handleResetDemoData}
            onQuickUseCode={(code) => {
              setMode('demo');
              setSingleCode(code);
              setAdminDrawerOpen(false);
            }}
          />
        </main>
      </div>
    );
  }

  // === UNLOCKED SCANNER DASHBOARD ===
  return (
    <div className="min-h-screen bg-[#f3ece0] pb-12 text-[#1f1a1b]">
      {headerBar}

      <main className="mx-auto max-w-6xl space-y-5 px-4 pt-5 sm:px-6">
        {/* Offline Warning (Live Server mode only) */}
        {mode === 'live' && !isOnline && (
          <div className="flex items-start gap-3 rounded-2xl border border-[#a31d2d] bg-[#fdf2f3] p-4 text-sm font-bold text-[#7f1d1d]">
            <WifiOff className="mt-0.5 h-5 w-5 shrink-0 text-[#a31d2d]" />
            <span>No internet connection. Live ticket verification is paused — never admit offline.</span>
          </div>
        )}

        {/* Admin / Demo Code Manager Drawer */}
        {mode === 'demo' && (
          <ScannerAdminDrawer
            open={adminDrawerOpen}
            onClose={() => setAdminDrawerOpen(false)}
            codes={demoCodes}
            activeCode={activeCode}
            onGenerateCode={handleGenerateCode}
            onRevokeCode={handleRevokeCode}
            onRestoreCode={handleRestoreCode}
            onResetDemoData={handleResetDemoData}
          />
        )}

        {/* Volunteer Session Bar + Day Selector */}
        <section className="flex flex-col gap-4 rounded-2xl border border-[#dfd2bc] bg-[#fffaf2] p-4 shadow-sm sm:flex-row sm:items-center sm:justify-between sm:px-5">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-sm font-bold text-[#1f1a1b]">
              <UserCheck className="h-4 w-4 shrink-0 text-[#581824]" />
              <span className="truncate">{volunteerLabel || 'Gate Volunteer'}</span>
              <span className="font-mono text-xs font-semibold text-[#756256]">
                · {mode === 'demo' ? activeCode : 'Live Server'}
              </span>
            </div>
            <p className="mt-0.5 text-xs text-[#695a5c] tabular-nums">
              {mode === 'demo'
                ? `Sample stats — Day 1 entered: ${stats.day1Count}/${stats.total} · Day 2 entered: ${stats.day2Count}/${stats.total}`
                : `${deviceLabel || 'Authorized Gate Device'}${
                    sessionExpiresAt ? ` · Expires ${formatDateTime(sessionExpiresAt)}` : ''
                  }`}
            </p>
          </div>

          <div className="grid shrink-0 grid-cols-2 gap-1 rounded-xl border border-[#d6c7ae] bg-[#f3ece0] p-1 sm:w-64">
            {([1, 2] as const).map((day) => (
              <button
                key={day}
                type="button"
                onClick={() => {
                  setSelectedDay(day);
                  setActionBanner(null);
                }}
                className={`min-h-[42px] rounded-lg px-3 text-xs font-bold transition-colors whitespace-nowrap ${
                  selectedDay === day
                    ? 'bg-[#581824] text-[#fffaf2] shadow-sm'
                    : 'text-[#581824] hover:bg-[#e9dfd0]'
                }`}
              >
                {day === 1 ? day1Label : day2Label}
              </button>
            ))}
          </div>
        </section>

        {/* Action Banner */}
        {actionBanner && (
          <div
            role="status"
            className={`flex items-start gap-2.5 rounded-2xl border p-4 text-sm font-semibold ${
              actionBanner.type === 'ok'
                ? 'border-[#156f42] bg-[#eef8f2] text-[#0f4f2f]'
                : actionBanner.type === 'warn'
                  ? 'border-[#b45309] bg-[#fffbeb] text-[#78350f]'
                  : 'border-[#a31d2d] bg-[#fdf2f3] text-[#7f1d1d]'
            }`}
          >
            {actionBanner.type === 'ok' ? (
              <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-[#156f42]" />
            ) : (
              <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-[#a31d2d]" />
            )}
            <span>{actionBanner.text}</span>
          </div>
        )}

        {/* Main 2-Column Responsive Workspace (stacks cleanly on phone!) */}
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12 lg:items-start">
          {/* Left Column: Camera QR Scanner + Manual Search + Sample Pass Simulator */}
          <div className="space-y-5 lg:col-span-6">
            <section className="overflow-hidden rounded-2xl border border-[#dfd2bc] bg-[#fffaf2] shadow-sm">
              <div className="flex items-center justify-between border-b border-[#e5d9c5] px-5 py-3.5">
                <h2 className="font-serif text-base font-bold text-[#581824]">
                  QR Camera &amp; Lookup
                </h2>
                <span className="text-[11px] font-bold tracking-wider uppercase text-[#756256]">
                  Checking Day {selectedDay}
                </span>
              </div>

              <div className="space-y-4 p-5">
                {/* Live html5-qrcode container */}
                <div
                  id="naf-qr-reader"
                  className={`mx-auto w-full overflow-hidden rounded-xl border border-[#d6c7ae] bg-[#1f1a1b] ${
                    cameraActive ? 'min-h-[250px]' : 'hidden'
                  }`}
                />

                {cameraError && (
                  <div className="flex items-start gap-2.5 rounded-xl border border-[#b45309]/40 bg-[#fffbeb] p-3.5 text-xs font-medium text-[#78350f]">
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#b45309]" />
                    <span>{cameraError}</span>
                  </div>
                )}

                <button
                  type="button"
                  onClick={() => (cameraActive ? void stopCamera() : void startCamera())}
                  className={`flex min-h-[52px] w-full items-center justify-center gap-2 rounded-xl text-sm font-bold transition-colors active:scale-[0.99] ${
                    cameraActive
                      ? 'bg-[#a31d2d] text-white hover:bg-[#821523]'
                      : 'bg-[#581824] text-[#fffaf2] hover:bg-[#43111a]'
                  }`}
                >
                  {cameraActive ? <CameraOff className="h-4 w-4" /> : <Camera className="h-4 w-4 text-[#c9a25f]" />}
                  <span>{cameraActive ? 'Stop Camera' : 'Start Camera to Scan QR'}</span>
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
                    placeholder={
                      mode === 'demo'
                        ? 'Enter Ticket ID (e.g., TKT-1001)'
                        : 'Enter Ticket ID (e.g., NAF27-...)'
                    }
                    className="min-h-[48px] flex-1 rounded-xl border border-[#cbb99b] bg-white px-3.5 font-mono text-sm font-semibold text-[#1f1a1b] uppercase placeholder:font-sans placeholder:font-normal placeholder:text-[#9c8c82] focus:border-[#581824] focus:outline-none"
                  />
                  <button
                    type="submit"
                    disabled={busyAction || !manualId.trim()}
                    className="inline-flex min-h-[48px] shrink-0 items-center justify-center gap-1.5 rounded-xl border border-[#581824] bg-white px-4 text-sm font-bold text-[#581824] transition-colors hover:bg-[#f3ece0] disabled:opacity-50 whitespace-nowrap"
                  >
                    <Search className="h-4 w-4" />
                    <span>Find</span>
                  </button>
                </form>

                {/* Sample Pass Simulator (Demo mode only) */}
                {mode === 'demo' && (
                  <div className="border-t border-[#e5d9c5] pt-4">
                    <p className="text-[11px] font-bold tracking-[0.12em] uppercase text-[#756256]">
                      Simulate Scan (Sample Passes)
                    </p>
                    <div className="mt-2.5 grid grid-cols-1 gap-2 sm:grid-cols-3">
                      {demoTickets.map((sample) => {
                        const enteredSelected =
                          selectedDay === 1 ? sample.day1EnteredAt : sample.day2EnteredAt;
                        return (
                          <button
                            key={sample.ticketId}
                            type="button"
                            onClick={() => {
                              setManualId(sample.ticketId);
                              void performLookup(sample.qrPayload);
                            }}
                            className={`flex min-h-[56px] flex-col items-start justify-center rounded-xl border px-3 py-2 text-left transition-colors ${
                              enteredSelected
                                ? 'border-[#a31d2d]/40 bg-[#fdf2f3] hover:bg-[#fae3e6]'
                                : 'border-[#d6c7ae] bg-white hover:border-[#581824] hover:bg-[#f8f3ea]'
                            }`}
                          >
                            <span className="font-mono text-xs font-bold text-[#581824] tabular-nums">
                              {sample.ticketId}
                            </span>
                            <span className="w-full truncate text-[11px] text-[#57494b]">
                              {enteredSelected
                                ? `Day ${selectedDay} Entered`
                                : sample.name.split(' ')[0]}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            </section>

            {/* Recent Scan Log (Desktop left / Mobile bottom via order) */}
            {mode === 'demo' && (
              <section className="hidden overflow-hidden rounded-2xl border border-[#dfd2bc] bg-[#fffaf2] shadow-sm lg:block">
                <div className="flex items-center justify-between gap-2 border-b border-[#e5d9c5] px-5 py-3.5">
                  <div className="flex items-center gap-2">
                    <History className="h-4 w-4 text-[#581824]" />
                    <h2 className="font-serif text-base font-bold text-[#581824]">
                      Recent Scan Log
                    </h2>
                  </div>
                  {scanLogs.length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        clearScanLogs();
                        setScanLogs([]);
                      }}
                      className="inline-flex min-h-[34px] items-center gap-1 rounded-lg px-2.5 text-xs font-semibold text-[#756256] transition-colors hover:bg-[#f3ece0] hover:text-[#a31d2d]"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>Clear</span>
                    </button>
                  )}
                </div>
                <ScanLogList logs={scanLogs} />
              </section>
            )}
          </div>

          {/* Right Column: Festival-Pass Scan Result & Duplicate Entry Protection */}
          <div className="space-y-5 lg:col-span-6">
            {!activeResult ? (
              <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-[#c9a25f] bg-[#fffaf2] px-6 py-14 text-center">
                <div className="flex h-12 w-12 items-center justify-center rounded-full border border-[#d6c7ae] bg-[#f3ece0] text-[#581824]">
                  <Ticket className="h-6 w-6" />
                </div>
                <h2 className="mt-3 font-serif text-lg font-bold text-[#581824]">
                  Ready to Verify Pass
                </h2>
                <p className="mt-1 max-w-xs text-xs leading-relaxed text-[#695a5c]">
                  Scan a participant&apos;s QR code, search by Ticket ID
                  {mode === 'demo' ? ', or tap TKT-1001 / TKT-1002 / TKT-1003 to test Day 1 and Day 2 check-in.' : '.'}
                </p>
              </div>
            ) : activeResult.status === 'invalid' ? (
              <section className="overflow-hidden rounded-2xl border-2 border-[#a31d2d] bg-[#fffaf2] shadow-md">
                <div className="bg-[#a31d2d] px-5 py-3 text-white">
                  <p className="text-xs font-bold tracking-[0.14em] uppercase">Invalid Pass</p>
                </div>
                <div className="p-6 text-center">
                  <ShieldAlert className="mx-auto h-10 w-10 text-[#a31d2d]" />
                  <h2 className="mt-2 font-serif text-xl font-bold text-[#7f1d1d]">
                    Entry Blocked — Not Found
                  </h2>
                  <p className="mt-1 font-mono text-xs font-bold text-[#581824]">
                    {activeResult.ticketId}
                  </p>
                  <p className="mt-2 text-sm text-[#57494b]">
                    {activeResult.message || 'No valid registration matched this code.'}
                  </p>
                </div>
              </section>
            ) : (
              <section
                className={`overflow-hidden rounded-2xl border-2 bg-[#fffaf2] shadow-md ${
                  activeDayEnteredAt
                    ? 'border-[#a31d2d]'
                    : activeResult.status === 'verified'
                      ? 'border-[#156f42]'
                      : 'border-[#b45309]'
                }`}
              >
                {/* Pass Verification Top Band */}
                <div
                  className={`flex items-center justify-between gap-3 border-b-2 border-[#c9a25f] px-5 py-3.5 text-white ${
                    activeDayEnteredAt
                      ? 'bg-[#a31d2d]'
                      : activeResult.status === 'verified'
                        ? 'bg-[#581824]'
                        : 'bg-[#92400e]'
                  }`}
                >
                  <p className="text-[11px] font-bold tracking-[0.14em] uppercase text-[#f6e0ae]">
                    Pass Verification · Day {selectedDay}
                  </p>
                  <span
                    className={`rounded-md px-2.5 py-1 text-[11px] font-bold uppercase whitespace-nowrap ${
                      activeDayEnteredAt
                        ? 'bg-white text-[#a31d2d]'
                        : activeResult.status === 'verified'
                          ? 'bg-[#156f42] text-white'
                          : 'bg-[#fffbeb] text-[#92400e]'
                    }`}
                  >
                    {activeDayEnteredAt
                      ? 'Confirmed / Entered'
                      : activeResult.status === 'verified'
                        ? 'Valid Pass'
                        : activeResult.status}
                  </span>
                </div>

                {/* Participant Details Body (Festival-Pass Typography) */}
                <div className="space-y-4 p-5 sm:p-6">
                  <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#e5d9c5] pb-4">
                    <div className="min-w-0">
                      <p className="text-[10px] font-bold tracking-[0.14em] uppercase text-[#756256]">
                        Participant Name
                      </p>
                      <h2 className="mt-0.5 font-serif text-2xl font-bold leading-snug text-[#1f1a1b]">
                        {activeResult.name}
                      </h2>
                    </div>
                    <div className="shrink-0 rounded-lg border border-[#581824] bg-white px-3 py-1.5 text-center">
                      <p className="text-[9px] font-bold tracking-[0.14em] uppercase text-[#756256]">
                        Ticket ID
                      </p>
                      <p className="font-mono text-sm font-bold tracking-wider text-[#581824] tabular-nums">
                        {activeResult.ticketId}
                      </p>
                    </div>
                  </div>

                  {/* Institution & Class/Batch */}
                  <div className="grid grid-cols-1 gap-3 border-b border-[#e5d9c5] pb-4 sm:grid-cols-2">
                    <div>
                      <p className="text-[10px] font-bold tracking-[0.14em] uppercase text-[#756256]">
                        Institution
                      </p>
                      <p className="mt-0.5 text-sm font-semibold text-[#1f1a1b]">
                        {activeResult.institute || '—'}
                      </p>
                    </div>
                    <div>
                      <p className="text-[10px] font-bold tracking-[0.14em] uppercase text-[#756256]">
                        Class / Batch
                      </p>
                      <p className="mt-0.5 text-sm font-semibold text-[#1f1a1b]">
                        {activeResult.className || '—'}
                      </p>
                    </div>
                  </div>

                  {/* Verified Segments + Total Fee */}
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-[10px] font-bold tracking-[0.14em] uppercase text-[#581824]">
                        Verified Segments ({activeResult.segments.length})
                      </p>
                      <p className="text-xs font-bold text-[#1f1a1b] tabular-nums">
                        Total Fee: {activeResult.totalFee > 0 ? `BDT ${activeResult.totalFee}` : 'Free'}
                      </p>
                    </div>
                    <div className="mt-2 divide-y divide-[#ebe1d1] overflow-hidden rounded-xl border border-[#dfd2bc] bg-white">
                      {activeResult.segments.length > 0 ? (
                        activeResult.segments.map((seg, idx) => (
                          <div
                            key={`${seg.name}-${idx}`}
                            className="flex items-center justify-between gap-3 px-3.5 py-2.5 text-xs"
                          >
                            <span className="font-semibold text-[#1f1a1b]">{seg.name}</span>
                            <span className="shrink-0 text-[#756256] tabular-nums">
                              {seg.category === 'outdoor' ? 'Outdoor' : 'Indoor'} ·{' '}
                              {seg.fee > 0 ? `BDT ${seg.fee}` : 'Free'}
                            </span>
                          </div>
                        ))
                      ) : (
                        <p className="px-3.5 py-2.5 text-xs text-[#695a5c]">No verified segments listed.</p>
                      )}
                    </div>
                  </div>

                  {/* Day 1 & Day 2 Status Summary */}
                  <div className="grid grid-cols-2 gap-2 text-xs">
                    {([1, 2] as const).map((day) => {
                      const dAt = day === 1 ? activeResult.day1EnteredAt : activeResult.day2EnteredAt;
                      const dBy = day === 1 ? activeResult.day1ScannedBy : activeResult.day2ScannedBy;
                      return (
                        <button
                          key={day}
                          type="button"
                          onClick={() => setSelectedDay(day)}
                          className={`rounded-xl border px-3 py-2 text-left transition-colors ${
                            selectedDay === day
                              ? dAt
                                ? 'border-[#a31d2d] bg-[#fdf2f3]'
                                : 'border-[#156f42] bg-[#eef8f2]'
                              : 'border-[#dfd2bc] bg-white hover:bg-[#f8f3ea]'
                          }`}
                        >
                          <p className="font-bold text-[#1f1a1b]">
                            Day {day}: {dAt ? 'Entered' : 'Not Entered'}
                          </p>
                          <p className="mt-0.5 truncate text-[10px] text-[#695a5c] tabular-nums">
                            {dAt ? `${formatClock(dAt)} · ${dBy || 'Volunteer'}` : 'Tap to check Day ' + day}
                          </p>
                        </button>
                      );
                    })}
                  </div>

                  {/* === PRIMARY CONFIRMATION / DUPLICATE WARNING BLOCK === */}
                  {activeDayEnteredAt ? (
                    <div className="space-y-3">
                      <div className="rounded-xl border-2 border-[#a31d2d] bg-[#fdf2f3] p-4 text-center">
                        <AlertTriangle className="mx-auto h-7 w-7 text-[#a31d2d]" />
                        <p className="mt-1 font-serif text-lg font-bold text-[#7f1d1d]">
                          Entry Confirmed — Already Entered (Day {selectedDay})
                        </p>
                        <p className="mt-1 text-xs font-semibold text-[#581824] tabular-nums">
                          {formatDateTime(activeDayEnteredAt)} · by {activeDayScannedBy || 'Gate Volunteer'}
                        </p>
                        <p className="mt-1 text-[11px] text-[#7f1d1d]">
                          Duplicate check-in blocked for Day {selectedDay}. Do not admit twice.
                        </p>
                      </div>

                      <button
                        type="button"
                        disabled
                        className="flex min-h-[50px] w-full cursor-not-allowed items-center justify-center gap-2 rounded-xl border border-[#a31d2d]/30 bg-[#e9dedf] px-4 text-sm font-bold text-[#7f1d1d]"
                      >
                        <AlertTriangle className="h-4 w-4" />
                        <span>Day {selectedDay} Already Confirmed</span>
                      </button>
                    </div>
                  ) : activeResult.status === 'verified' ? (
                    <button
                      type="button"
                      disabled={busyAction || (mode === 'live' && !isOnline)}
                      onClick={handleConfirmEntry}
                      className="flex min-h-[54px] w-full items-center justify-center gap-2 rounded-xl bg-[#156f42] px-5 text-base font-bold text-white shadow-sm transition-colors hover:bg-[#115a35] active:scale-[0.99] disabled:opacity-50"
                    >
                      <CheckCircle2 className="h-5 w-5" />
                      <span>
                        {mode === 'live' && !isOnline
                          ? 'Offline — Cannot Confirm'
                          : `Confirm Entry — Day ${selectedDay}`}
                      </span>
                    </button>
                  ) : (
                    <div className="rounded-xl border border-[#b45309]/50 bg-[#fffbeb] p-4 text-center text-sm font-semibold text-[#92400e]">
                      {activeResult.message || 'Pass not verified yet — entry blocked.'}
                    </div>
                  )}

                  {/* Goodies / Handout Tracker (Live Server Mode) */}
                  {mode === 'live' &&
                    activeResult.status === 'verified' &&
                    (activeResult.goodiesList || goodiesList).length > 0 && (
                      <div className="border-t border-[#e5d9c5] pt-4">
                        <p className="mb-2.5 flex items-center gap-1.5 text-xs font-bold tracking-wider uppercase text-[#581824]">
                          <Gift className="h-4 w-4 text-[#c9a25f]" />
                          <span>Goodies &amp; Distribution</span>
                        </p>
                        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                          {(activeResult.goodiesList || goodiesList).map((item) => {
                            const rec = activeResult.goodies?.[item];
                            return (
                              <button
                                key={item}
                                type="button"
                                disabled={busyAction || !isOnline}
                                onClick={() => handleMarkGoodie(item)}
                                className={`flex min-h-[46px] flex-col items-start justify-center rounded-xl border px-3.5 py-2 text-left transition-colors disabled:opacity-50 ${
                                  rec
                                    ? 'border-[#a31d2d]/45 bg-[#fdf2f3] text-[#7f1d1d]'
                                    : 'border-[#d6c7ae] bg-white text-[#1f1a1b] hover:border-[#581824]'
                                }`}
                              >
                                <span className="text-xs font-bold">
                                  {rec ? `Given: ${item}` : `Mark ${item}`}
                                </span>
                                {rec && (
                                  <span className="text-[10px] text-[#756256] tabular-nums">
                                    {formatClock(rec.givenAt)} · {rec.givenBy}
                                  </span>
                                )}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}
                </div>
              </section>
            )}

            {/* Recent Scan Log (Mobile view right below scan card) */}
            {mode === 'demo' && (
              <section className="overflow-hidden rounded-2xl border border-[#dfd2bc] bg-[#fffaf2] shadow-sm lg:hidden">
                <div className="flex items-center justify-between gap-2 border-b border-[#e5d9c5] px-5 py-3.5">
                  <div className="flex items-center gap-2">
                    <History className="h-4 w-4 text-[#581824]" />
                    <h2 className="font-serif text-base font-bold text-[#581824]">
                      Recent Scan Log
                    </h2>
                  </div>
                  {scanLogs.length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        clearScanLogs();
                        setScanLogs([]);
                      }}
                      className="inline-flex min-h-[34px] items-center gap-1 rounded-lg px-2.5 text-xs font-semibold text-[#756256] transition-colors hover:bg-[#f3ece0] hover:text-[#a31d2d]"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>Clear</span>
                    </button>
                  )}
                </div>
                <ScanLogList logs={scanLogs} />
              </section>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}

function ScanLogList({ logs }: { logs: ScanLogEntry[] }) {
  if (logs.length === 0) {
    return (
      <div className="px-5 py-6 text-center text-xs text-[#695a5c]">
        No scans recorded yet. Confirmed entries and duplicate attempts will appear here.
      </div>
    );
  }

  return (
    <div className="max-h-72 divide-y divide-[#ebe1d1] overflow-y-auto bg-white">
      {logs.map((entry) => {
        const label =
          entry.action === 'confirmed'
            ? 'Confirmed'
            : entry.action === 'duplicate'
              ? 'Duplicate Blocked'
              : entry.action === 'invalid'
                ? 'Invalid'
                : 'Scanned';
        const tone =
          entry.action === 'confirmed'
            ? 'text-[#156f42]'
            : entry.action === 'duplicate' || entry.action === 'invalid'
              ? 'text-[#a31d2d]'
              : 'text-[#756256]';

        return (
          <div key={entry.id} className="flex items-start justify-between gap-3 px-4 py-2.5 text-xs">
            <div className="min-w-0">
              <p className="truncate font-semibold text-[#1f1a1b]">
                <span className="font-mono font-bold text-[#581824]">{entry.ticketId}</span>
                {' · '}
                {entry.participantName}
              </p>
              <p className="mt-0.5 text-[11px] text-[#695a5c]">
                Day {entry.day} · {entry.volunteerName}
              </p>
            </div>
            <div className="shrink-0 text-right">
              <p className={`text-[11px] font-bold ${tone}`}>{label}</p>
              <p className="mt-0.5 inline-flex items-center gap-1 text-[10px] text-[#756256] tabular-nums">
                <Clock className="h-3 w-3" />
                {formatClock(entry.timestamp)}
              </p>
            </div>
          </div>
        );
      })}
    </div>
  );
}
