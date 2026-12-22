import React, { useCallback, useEffect, useState } from 'react';
import {
  Check,
  ClipboardCopy,
  Clock,
  KeyRound,
  Link2,
  Loader2,
  RefreshCw,
  ShieldBan,
  Smartphone,
  X,
} from 'lucide-react';
import type { NafAdminOverview, NafScannerPassPublic } from '../types/naf';

interface AdminScannerAccessPanelProps {
  sessionToken: string;
  onToast: (type: 'ok' | 'err', text: string) => void;
  passes?: NafScannerPassPublic[];
  onRefresh?: () => Promise<void>;
}

export function AdminScannerAccessPanel({
  sessionToken,
  onToast,
  passes: externalPasses,
  onRefresh,
}: AdminScannerAccessPanelProps) {
  const [internalPasses, setInternalPasses] = useState<NafScannerPassPublic[]>([]);
  const [loading, setLoading] = useState(!externalPasses);
  const [busy, setBusy] = useState(false);

  const [volunteerName, setVolunteerName] = useState('');
  const [ttlHours, setTtlHours] = useState(12);
  const [generated, setGenerated] = useState<{
    label: string;
    expiresAt: string;
    code1: string;
    code2: string;
  } | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const scannerUrl =
    typeof window !== 'undefined' ? `${window.location.origin}/scanner` : '/scanner';

  const authHeaders = useCallback(
    () => ({
      'Content-Type': 'application/json',
      Authorization: `Bearer ${sessionToken}`,
    }),
    [sessionToken]
  );

  const loadPasses = useCallback(async () => {
    try {
      const res = await fetch('/api/naf/admin/overview', {
        headers: { Authorization: `Bearer ${sessionToken}` },
        cache: 'no-store',
      });
      if (!res.ok) return;
      const json = (await res.json()) as NafAdminOverview;
      setInternalPasses(Array.isArray(json.scannerPasses) ? json.scannerPasses : []);
    } finally {
      setLoading(false);
    }
  }, [sessionToken]);

  useEffect(() => {
    if (!externalPasses) {
      void loadPasses();
    }
  }, [externalPasses, loadPasses]);

  const refreshAll = async () => {
    if (onRefresh) {
      await onRefresh();
    } else {
      await loadPasses();
    }
  };

  const passes = externalPasses ?? internalPasses;
  const activeDevices = passes.filter((p) => p.activeSession);
  const pendingCodes = passes.filter((p) => !p.activeSession && p.status === 'active');
  const pastPasses = passes.filter((p) => !p.activeSession && p.status !== 'active');

  const copyText = async (text: string, key: string, toastMsg: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      onToast('ok', toastMsg);
      window.setTimeout(() => setCopiedKey((prev) => (prev === key ? null : prev)), 2000);
    } catch {
      onToast('err', 'Could not copy automatically. Please select and copy manually.');
    }
  };

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    const label = volunteerName.trim();
    if (!label) {
      onToast('err', 'Enter the volunteer name first.');
      return;
    }
    setBusy(true);
    try {
      const res = await fetch('/api/naf/admin/scanner-codes/generate', {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify({ label, ttlHours }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Could not generate codes.');
      setGenerated({
        label: json.pass.label,
        expiresAt: json.pass.expiresAt,
        code1: json.code1,
        code2: json.code2,
      });
      setVolunteerName('');
      await refreshAll();
      onToast('ok', `Generated 2 scanner codes for ${json.pass.label}.`);
    } catch (err) {
      onToast('err', err instanceof Error ? err.message : 'Code generation failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleRevoke = async (pass: NafScannerPassPublic) => {
    setBusy(true);
    try {
      const res = await fetch(`/api/naf/admin/scanner-codes/${pass.id}/revoke`, {
        method: 'POST',
        headers: authHeaders(),
      });
      if (!res.ok) {
        const json = await res.json().catch(() => ({}));
        throw new Error(json.error || 'Revoke failed.');
      }
      await refreshAll();
      onToast('ok', `Revoked scanner access for ${pass.label}.`);
    } catch (err) {
      onToast('err', err instanceof Error ? err.message : 'Could not revoke access.');
    } finally {
      setBusy(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-14 text-sm text-[#A5BEB1]">
        <Loader2 className="mr-2 h-5 w-5 animate-spin text-[#FB923C]" />
        Loading scanner access...
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header & Scanner URL */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#1C4736] bg-[#081711] p-4">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <KeyRound className="h-4 w-4 text-[#F5C563]" />
            <h2 className="font-display text-base font-bold text-white">Scanner Access</h2>
          </div>
          <p className="mt-1 text-xs text-[#A5BEB1]">
            Volunteers open <span className="font-mono text-[#F5C563]">/scanner</span> and enter both codes. Each device stays signed in until expiry or revoke.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void copyText(scannerUrl, 'url', 'Scanner link copied!')}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[#1C4736] bg-[#0B1F17] px-3 text-xs font-semibold text-[#F5C563] hover:border-[#F5C563]"
          >
            {copiedKey === 'url' ? <Check className="h-3.5 w-3.5" /> : <Link2 className="h-3.5 w-3.5" />}
            <span>Copy /scanner Link</span>
          </button>
          <button
            type="button"
            onClick={() => void refreshAll()}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[#1C4736] bg-[#0B1F17] px-3 text-xs font-semibold text-[#C8DAD0] hover:border-[#F97316]"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {/* Generate Form */}
      <form
        onSubmit={handleGenerate}
        className="grid grid-cols-1 gap-3 rounded-2xl border border-[#1C4736] bg-[#081711] p-5 sm:grid-cols-4 sm:items-end"
      >
        <label className="block space-y-1.5 sm:col-span-2">
          <span className="text-xs font-medium text-[#C8DAD0]">Volunteer Name</span>
          <input
            type="text"
            required
            value={volunteerName}
            onChange={(e) => setVolunteerName(e.target.value)}
            placeholder="e.g. Rahim — Main Gate"
            className="min-h-[44px] w-full rounded-xl border border-[#1C4736] bg-[#0B1F17] px-3.5 text-sm text-white placeholder:text-[#6B887A] focus:border-[#F5C563] focus:outline-none"
          />
        </label>

        <label className="block space-y-1.5">
          <span className="text-xs font-medium text-[#C8DAD0]">Expiry Time</span>
          <select
            value={ttlHours}
            onChange={(e) => setTtlHours(Number(e.target.value))}
            className="min-h-[44px] w-full rounded-xl border border-[#1C4736] bg-[#0B1F17] px-3 text-sm text-white focus:border-[#F5C563] focus:outline-none"
          >
            <option value={1}>1 hour</option>
            <option value={2}>2 hours</option>
            <option value={6}>6 hours</option>
            <option value={12}>12 hours</option>
            <option value={24}>24 hours</option>
            <option value={48}>48 hours</option>
            <option value={72}>72 hours</option>
          </select>
        </label>

        <button
          type="submit"
          disabled={busy || !volunteerName.trim()}
          className="min-h-[44px] rounded-xl bg-gradient-to-r from-[#F5C563] to-[#D4912A] px-4 text-xs font-bold text-[#2E0020] transition-opacity hover:opacity-95 disabled:opacity-50"
        >
          {busy ? 'Working...' : 'Generate'}
        </button>
      </form>

      {/* Newly Generated Codes (Shown Once) */}
      {generated && (
        <div className="space-y-4 rounded-2xl border-2 border-[#F5C563] bg-[#2E0020] p-5">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-[#F5C563]">
                Ready to Share — Shown Only Once
              </p>
              <p className="mt-0.5 text-xs text-[#F5DCE4]">
                Volunteer: <strong className="text-white">{generated.label}</strong> · Expires{' '}
                {new Date(generated.expiresAt).toLocaleString()}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setGenerated(null)}
              className="rounded-lg p-1 text-[#F5DCE4] hover:bg-white/10 hover:text-white"
              aria-label="Dismiss generated codes"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {[
              { id: 'c1', label: 'Code 1', val: generated.code1 },
              { id: 'c2', label: 'Code 2', val: generated.code2 },
            ].map((c) => (
              <div
                key={c.id}
                className="flex items-center justify-between rounded-xl border border-[#F5C563]/25 bg-black/40 px-4 py-3"
              >
                <div>
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-[#F5C563]">
                    {c.label}
                  </p>
                  <p className="font-mono text-lg font-extrabold tracking-widest text-white">
                    {c.val}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void copyText(c.val, c.id, `${c.label} copied!`)}
                  className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-[#F5C563]/40 px-2.5 text-xs font-semibold text-[#F5C563] hover:bg-white/10"
                >
                  {copiedKey === c.id ? (
                    <Check className="h-3.5 w-3.5" />
                  ) : (
                    <ClipboardCopy className="h-3.5 w-3.5" />
                  )}
                  <span>Copy</span>
                </button>
              </div>
            ))}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-[11px] text-[#F5DCE4]">
              Enter both codes on <span className="font-mono text-[#F5C563]">/scanner</span>
            </p>
            <button
              type="button"
              onClick={() =>
                void copyText(
                  `NAF 2027 Gate Scanner\nVolunteer: ${generated.label}\nLink: ${scannerUrl}\nCode 1: ${generated.code1}\nCode 2: ${generated.code2}\nExpires: ${new Date(generated.expiresAt).toLocaleString()}`,
                  'both',
                  'Both codes and link copied!'
                )
              }
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-[#F5C563] px-3.5 text-xs font-bold text-[#2E0020] hover:bg-[#F7D07E]"
            >
              {copiedKey === 'both' ? (
                <Check className="h-3.5 w-3.5" />
              ) : (
                <ClipboardCopy className="h-3.5 w-3.5" />
              )}
              <span>Copy All Details</span>
            </button>
          </div>
        </div>
      )}

      {/* Active Devices */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-emerald-300">
            <Smartphone className="h-4 w-4" />
            <span>Active Devices ({activeDevices.length})</span>
          </h3>
        </div>

        {activeDevices.length === 0 ? (
          <div className="rounded-xl border border-[#1C4736] bg-[#081711] p-4 text-xs text-[#8CA89A]">
            No scanner devices are currently signed in.
          </div>
        ) : (
          <div className="space-y-2.5">
            {activeDevices.map((p) => (
              <div
                key={p.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-500/35 bg-[#081711] p-4 text-xs"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="h-2 w-2 rounded-full bg-emerald-400" />
                    <span className="font-semibold text-white">{p.label}</span>
                    {p.deviceLabel && (
                      <span className="rounded-md bg-emerald-500/15 px-2 py-0.5 text-[10px] font-medium text-emerald-200">
                        {p.deviceLabel}
                      </span>
                    )}
                  </div>
                  <p className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-[#A5BEB1]">
                    <span className="inline-flex items-center gap-1">
                      <Clock className="h-3 w-3 text-[#F5C563]" />
                      Expires {new Date(p.sessionExpiresAt || p.expiresAt).toLocaleString()}
                    </span>
                    {p.lastSeenAt && (
                      <span>Last active {new Date(p.lastSeenAt).toLocaleString()}</span>
                    )}
                  </p>
                </div>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleRevoke(p)}
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-red-500/50 bg-red-950/60 px-3.5 text-xs font-semibold text-red-200 hover:bg-red-900 disabled:opacity-50"
                >
                  <ShieldBan className="h-3.5 w-3.5" />
                  <span>Revoke</span>
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Unused Active Codes */}
      {pendingCodes.length > 0 && (
        <div className="space-y-3">
          <h3 className="text-xs font-bold uppercase tracking-wider text-[#F5C563]">
            Unused Codes ({pendingCodes.length})
          </h3>
          <div className="space-y-2.5">
            {pendingCodes.map((p) => (
              <div
                key={p.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#F5C563]/30 bg-[#081711] p-3.5 text-xs"
              >
                <div>
                  <p className="font-semibold text-white">
                    {p.label}
                    <span className="ml-2 rounded-full bg-[#F5C563]/15 px-2 py-0.5 text-[10px] font-bold uppercase text-[#F5C563]">
                      Waiting
                    </span>
                  </p>
                  <p className="mt-0.5 text-[11px] text-[#8CA89A]">
                    Created {new Date(p.createdAt).toLocaleString()} · Expires{' '}
                    {new Date(p.expiresAt).toLocaleString()}
                  </p>
                </div>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleRevoke(p)}
                  className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-red-500/50 bg-red-950/60 px-3 text-[11px] font-semibold text-red-200 hover:bg-red-900 disabled:opacity-50"
                >
                  <ShieldBan className="h-3.5 w-3.5" />
                  <span>Revoke</span>
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* History (Revoked / Expired) */}
      {pastPasses.length > 0 && (
        <div className="space-y-2.5">
          <h3 className="text-xs font-bold uppercase tracking-wider text-[#8CA89A]">
            Past Passes ({pastPasses.length})
          </h3>
          <div className="space-y-2">
            {pastPasses.slice(0, 12).map((p) => (
              <div
                key={p.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#1C4736]/70 bg-[#081711]/70 px-3.5 py-2.5 text-xs text-[#8CA89A]"
              >
                <div>
                  <span className="font-medium text-[#C8DAD0]">{p.label}</span>
                  <span className="ml-2 rounded-full bg-white/10 px-2 py-0.5 text-[10px] font-bold uppercase text-[#A5BEB1]">
                    {p.status}
                  </span>
                </div>
                <span className="text-[11px]">
                  Expired {new Date(p.expiresAt).toLocaleString()}
                  {p.deviceLabel ? ` · ${p.deviceLabel}` : ''}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
