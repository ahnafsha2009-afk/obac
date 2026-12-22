import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ClipboardCopy,
  Database,
  Download,
  ExternalLink,
  FileCode2,
  FileDown,
  FileSpreadsheet,
  FileUp,
  History,
  KeyRound,
  Loader2,
  Pencil,
  RefreshCw,
  Search,
  Send,
  Settings2,
  Ticket,
  Trash2,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import type {
  NafAdminOverview,
  NafEventConfig,
  NafPublicTicket,
  NafRegistration,
} from '../types/naf';
import {
  formatBdt,
  groupSegmentsByCategory,
  normalizeSegmentItems,
  sanitizeSegmentFee,
  slugifySegment,
  type NafSegmentCategory,
  type NafSegmentItem,
} from '../lib/nafSegments';
import { DEFAULT_PAYMENT_NOTE, formatPaymentMethod, type PaymentMethod } from '../lib/payment';
import { NafTicketCard } from './NafTicketCard';
import { AdminPaymentsPanel } from './AdminPaymentsPanel';
import { AdminScannerAccessPanel } from './AdminScannerAccessPanel';
import { PasswordField } from './AdminInputs';

interface AdminNafTabProps {
  sessionToken: string;
  onToast: (type: 'ok' | 'err', text: string) => void;
}

type NafSubTab = 'registrations' | 'payments' | 'apps-script' | 'scanner' | 'settings' | 'audit';

interface ConfirmState {
  title: string;
  message: string;
  confirmLabel: string;
  onConfirm: () => Promise<void>;
}

export function AdminNafTab({ sessionToken, onToast }: AdminNafTabProps) {
  const [subTab, setSubTab] = useState<NafSubTab>('registrations');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [overview, setOverview] = useState<NafAdminOverview | null>(null);
  const [configDraft, setConfigDraft] = useState<NafEventConfig | null>(null);

  // Add new segment controls
  const [newSegment, setNewSegment] = useState('');
  const [newSegmentCategory, setNewSegmentCategory] = useState<NafSegmentCategory>('indoor');
  const [newSegmentFee, setNewSegmentFee] = useState('200');
  const [newSegmentSeatLimit, setNewSegmentSeatLimit] = useState('0');
  const [newSegmentUpload, setNewSegmentUpload] = useState(false);
  const [newGoodie, setNewGoodie] = useState('');

  // Filters
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'pending' | 'verified' | 'rejected'>('all');
  const [segmentFilter, setSegmentFilter] = useState<string>('all'); // 'all' or segment slug

  // Ticket modal
  const [previewTicket, setPreviewTicket] = useState<NafPublicTicket | null>(null);

  // Confirm modal
  const [confirmDialog, setConfirmDialog] = useState<ConfirmState | null>(null);

  // Reject-with-reason modal
  const [rejectTarget, setRejectTarget] = useState<NafRegistration | null>(null);
  const [rejectReason, setRejectReason] = useState('');

  // Edit participant modal
  const [editDraft, setEditDraft] = useState<{
    id: string;
    name: string;
    phone: string;
    institute: string;
    className: string;
    amountPaid: string;
    paymentMethod: PaymentMethod | 'none';
    senderNumber: string;
    transactionId: string;
    status: 'pending' | 'verified' | 'rejected';
    rejectionReason: string;
  } | null>(null);

  // Second-password re-auth modal for changing payment numbers
  const [secondPassModalOpen, setSecondPassModalOpen] = useState(false);
  const [secondPassword, setSecondPassword] = useState('');
  const [secondPassError, setSecondPassError] = useState('');

  // Apps Script code preview
  const [scriptCode, setScriptCode] = useState('');
  const [scriptLoading, setScriptLoading] = useState(false);

  const authHeaders = useCallback(
    () => ({
      'Content-Type': 'application/json',
      Authorization: `Bearer ${sessionToken}`,
    }),
    [sessionToken]
  );

  const loadOverview = useCallback(async () => {
    try {
      const res = await fetch('/api/naf/admin/overview', {
        headers: { Authorization: `Bearer ${sessionToken}` },
        cache: 'no-store',
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Could not load NAF data.');
      setOverview(json as NafAdminOverview);
      setConfigDraft(json.config);
    } catch (err) {
      onToast('err', err instanceof Error ? err.message : 'Failed loading NAF data.');
    } finally {
      setLoading(false);
    }
  }, [sessionToken, onToast]);

  useEffect(() => {
    void loadOverview();
  }, [loadOverview]);

  const loadAppsScriptCode = useCallback(async () => {
    if (scriptCode) return;
    setScriptLoading(true);
    try {
      const res = await fetch('/api/naf/admin/apps-script', {
        headers: { Authorization: `Bearer ${sessionToken}` },
        cache: 'no-store',
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Could not load Apps Script code.');
      setScriptCode(String(json.code || ''));
    } catch (err) {
      onToast('err', err instanceof Error ? err.message : 'Could not load Apps Script.');
    } finally {
      setScriptLoading(false);
    }
  }, [sessionToken, scriptCode, onToast]);

  useEffect(() => {
    if (subTab === 'apps-script') {
      void loadAppsScriptCode();
    }
  }, [subTab, loadAppsScriptCode]);

  const segmentItems = useMemo(
    () => normalizeSegmentItems(overview?.config.segmentItems ?? overview?.config.segments),
    [overview]
  );

  const filteredRegs = useMemo(() => {
    const list = overview?.registrations || [];
    const q = search.trim().toLowerCase();
    return list.filter((r) => {
      if (statusFilter !== 'all' && r.status !== statusFilter) return false;
      if (segmentFilter !== 'all') {
        const regSlug = r.segmentSlug || slugifySegment(r.segment);
        if (regSlug !== segmentFilter) return false;
      }
      if (!q) return true;
      return (
        (r.regId || '').toLowerCase().includes(q) ||
        (r.ticketId || '').toLowerCase().includes(q) ||
        r.name.toLowerCase().includes(q) ||
        r.email.toLowerCase().includes(q) ||
        r.phone.toLowerCase().includes(q) ||
        r.institute.toLowerCase().includes(q) ||
        r.segment.toLowerCase().includes(q)
      );
    });
  }, [overview, search, statusFilter, segmentFilter]);

  const paymentNumbersChanged = () => {
    if (!overview || !configDraft) return false;
    const prevBkash = (overview.config.payment?.bkashNumber || '').trim();
    const prevNagad = (overview.config.payment?.nagadNumber || '').trim();
    const nextBkash = (configDraft.payment?.bkashNumber || '').trim();
    const nextNagad = (configDraft.payment?.nagadNumber || '').trim();
    return prevBkash !== nextBkash || prevNagad !== nextNagad;
  };

  const handleSaveConfig = async (override?: Partial<NafEventConfig>, providedSecondPass?: string) => {
    if (!configDraft) return;
    if (paymentNumbersChanged() && !providedSecondPass) {
      setSecondPassError('');
      setSecondPassword('');
      setSecondPassModalOpen(true);
      return;
    }
    setBusy(true);
    try {
      const normalized = normalizeSegmentItems(configDraft.segmentItems ?? configDraft.segments);
      const payload = {
        ...configDraft,
        segmentItems: normalized,
        segments: normalized.map((s) => s.name),
        ...(override || {}),
        ...(providedSecondPass ? { secondPassword: providedSecondPass } : {}),
      };
      const res = await fetch('/api/naf/admin/config', {
        method: 'PUT',
        headers: authHeaders(),
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok) {
        if (json.requireSecondPassword) {
          setSecondPassError(json.error || 'Second password required to change payment numbers.');
          setSecondPassModalOpen(true);
          return;
        }
        throw new Error(json.error || 'Failed to save configuration.');
      }
      setSecondPassModalOpen(false);
      setSecondPassword('');
      setSecondPassError('');
      setConfigDraft(json.config);
      await loadOverview();
      onToast('ok', 'NAF settings saved.');
    } catch (err) {
      onToast('err', err instanceof Error ? err.message : 'Save failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleVerify = async (
    reg: NafRegistration,
    status: 'verified' | 'rejected' | 'pending',
    rejectionReason?: string
  ) => {
    setBusy(true);
    try {
      const res = await fetch(`/api/naf/admin/registrations/${reg.id}/verify`, {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify({
          status,
          source: 'Admin Panel',
          ...(rejectionReason ? { rejectionReason } : {}),
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Update failed.');
      await loadOverview();
      onToast(
        'ok',
        `${reg.name} (${reg.segment}) marked as ${status}${
          json.ticket?.ticketId ? ` · Unified Ticket: ${json.ticket.ticketId}` : ''
        }.`
      );
    } catch (err) {
      onToast('err', err instanceof Error ? err.message : 'Action failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editDraft) return;
    setBusy(true);
    try {
      const res = await fetch(`/api/naf/admin/registrations/${editDraft.id}`, {
        method: 'PUT',
        headers: authHeaders(),
        body: JSON.stringify({
          name: editDraft.name.trim(),
          phone: editDraft.phone.trim(),
          institute: editDraft.institute.trim(),
          className: editDraft.className.trim(),
          amountPaid: Number(editDraft.amountPaid) || 0,
          paymentMethod: editDraft.paymentMethod === 'none' ? undefined : editDraft.paymentMethod,
          senderNumber: editDraft.senderNumber.trim(),
          transactionId: editDraft.transactionId.trim().toUpperCase(),
          status: editDraft.status,
          rejectionReason: editDraft.status === 'rejected' ? editDraft.rejectionReason.trim() : '',
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Could not update participant.');
      setEditDraft(null);
      await loadOverview();
      onToast('ok', 'Participant record updated.');
    } catch (err) {
      onToast('err', err instanceof Error ? err.message : 'Update failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteReg = async (reg: NafRegistration) => {
    setBusy(true);
    try {
      const res = await fetch(`/api/naf/admin/registrations/${reg.id}`, {
        method: 'DELETE',
        headers: authHeaders(),
      });
      if (!res.ok) throw new Error('Delete failed.');
      await loadOverview();
      onToast('ok', `Removed ${reg.name} (${reg.segment}).`);
    } catch (err) {
      onToast('err', err instanceof Error ? err.message : 'Delete failed.');
    } finally {
      setBusy(false);
    }
  };

  const openTicketPreview = async (reg: NafRegistration) => {
    if (!reg.ticketId) {
      onToast('err', 'Verify this registration first to generate a unified QR ticket.');
      return;
    }
    setBusy(true);
    try {
      const res = await fetch(`/api/naf/admin/ticket/${encodeURIComponent(reg.ticketId)}`, {
        headers: { Authorization: `Bearer ${sessionToken}` },
        cache: 'no-store',
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Could not load ticket preview.');
      setPreviewTicket(json.ticket as NafPublicTicket);
    } catch (err) {
      onToast('err', err instanceof Error ? err.message : 'Failed loading ticket.');
    } finally {
      setBusy(false);
    }
  };

  const handleOpenFile = async (reg: NafRegistration) => {
    if (!reg.fileUrl) return;
    if (reg.fileUrl.startsWith('https://')) {
      window.open(reg.fileUrl, '_blank', 'noopener,noreferrer');
      return;
    }
    try {
      const res = await fetch(reg.fileUrl, {
        headers: { Authorization: `Bearer ${sessionToken}` },
      });
      if (!res.ok) throw new Error('Could not download file.');
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = reg.fileName || 'entry-file';
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1500);
    } catch (err) {
      onToast('err', err instanceof Error ? err.message : 'Could not open file.');
    }
  };

  const handleDownloadCsv = async (kind: 'export' | 'audit', segSlug?: string) => {
    try {
      const qs = kind === 'export' && segSlug && segSlug !== 'all'
        ? `?segment=${encodeURIComponent(segSlug)}`
        : '';
      const res = await fetch(`/api/naf/admin/${kind}.csv${qs}`, {
        headers: { Authorization: `Bearer ${sessionToken}` },
      });
      if (!res.ok) throw new Error('Download failed.');
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download =
        kind === 'audit'
          ? 'naf-2027-audit-log.csv'
          : segSlug && segSlug !== 'all'
            ? `naf-2027-${segSlug}.csv`
            : 'naf-2027-registrations-all.csv';
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      onToast('err', err instanceof Error ? err.message : 'CSV export failed.');
    }
  };

  const handleRestoreTestData = async () => {
    setBusy(true);
    try {
      const res = await fetch('/api/naf/admin/seed-test-data', {
        method: 'POST',
        headers: authHeaders(),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Failed restoring test data.');
      await loadOverview();
      onToast('ok', `Restored ${json.added || 0} demo registration(s).`);
    } catch (err) {
      onToast('err', err instanceof Error ? err.message : 'Failed restoring test data.');
    } finally {
      setBusy(false);
    }
  };

  const handlePushAllToAppsScript = async () => {
    setBusy(true);
    try {
      const res = await fetch('/api/naf/admin/push-all-to-sheet', {
        method: 'POST',
        headers: authHeaders(),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Could not push to Apps Script.');
      onToast('ok', `Pushed ${json.synced} registration(s) to Google Sheet tabs.`);
      await loadOverview();
    } catch (err) {
      onToast('err', err instanceof Error ? err.message : 'Push to Sheet failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleDownloadAppsScript = () => {
    if (!scriptCode) return;
    const blob = new Blob([scriptCode], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'NAF2027_Code.gs';
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  if (loading || !overview || !configDraft) {
    return (
      <div className="flex items-center justify-center py-20 text-sm text-[#A5BEB1]">
        <Loader2 className="mr-2 h-5 w-5 animate-spin text-[#FB923C]" />
        Loading NAF 2027 dashboard...
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Sub-navigation */}
      <div className="flex flex-wrap gap-2">
        {(
          [
            { id: 'registrations', label: `Registrations (${overview.counts.total})`, icon: Users },
            { id: 'payments', label: 'Payments', icon: Wallet },
            { id: 'apps-script', label: 'Apps Script & Sheet', icon: FileSpreadsheet },
            { id: 'scanner', label: 'Scanner Access', icon: KeyRound },
            { id: 'settings', label: 'Event & Segments', icon: Settings2 },
            { id: 'audit', label: 'Audit Log', icon: History },
          ] as Array<{ id: NafSubTab; label: string; icon: typeof Users }>
        ).map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            type="button"
            onClick={() => setSubTab(id)}
            className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border px-3.5 text-xs font-semibold transition-colors ${
              subTab === id
                ? 'border-[#F5C563] bg-[#4A0024] text-[#F5C563]'
                : 'border-[#1C4736] bg-[#081711] text-[#C8DAD0] hover:border-[#F97316]'
            }`}
          >
            <Icon className="h-3.5 w-3.5" />
            <span>{label}</span>
          </button>
        ))}
      </div>

      {/* KPI Summary Strip */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
        {[
          { label: 'Total Entries', val: overview.counts.total, color: 'text-white' },
          { label: 'Participants', val: overview.counts.uniqueParticipants, color: 'text-[#F5C563]' },
          { label: 'Pending', val: overview.counts.pending, color: 'text-amber-300' },
          { label: 'Verified', val: overview.counts.verified, color: 'text-emerald-300' },
          { label: 'Rejected', val: overview.counts.rejected, color: 'text-red-300' },
          { label: 'Unified Tickets', val: overview.counts.unifiedTickets, color: 'text-[#F5C563]' },
          { label: 'Mail Sent', val: overview.counts.mailSent, color: 'text-sky-300' },
          { label: 'Mail Pending', val: overview.counts.mailPending, color: 'text-amber-200' },
          { label: 'Day 1 In', val: overview.counts.day1Entered, color: 'text-emerald-200' },
          { label: 'Day 2 In', val: overview.counts.day2Entered, color: 'text-emerald-200' },
        ].map((k) => (
          <div key={k.label} className="rounded-xl border border-[#1C4736] bg-[#081711] p-3">
            <p className="text-[10px] font-medium uppercase tracking-wider text-[#8CA89A]">{k.label}</p>
            <p className={`mt-1 font-display text-xl font-bold tabular-nums ${k.color}`}>{k.val}</p>
          </div>
        ))}
      </div>

      {/* 1. REGISTRATIONS (separate view per segment) */}
      {subTab === 'registrations' && (
        <div className="space-y-4">
          {/* Per-segment tab strip */}
          <div className="flex flex-wrap gap-1.5 rounded-2xl border border-[#1C4736] bg-[#081711] p-2">
            <button
              type="button"
              onClick={() => setSegmentFilter('all')}
              className={`min-h-[34px] rounded-lg px-3 text-xs font-semibold transition-colors ${
                segmentFilter === 'all'
                  ? 'bg-[#F5C563] text-[#2E0020]'
                  : 'text-[#C8DAD0] hover:bg-[#102B20]'
              }`}
            >
              All ({overview.counts.total})
            </button>
            {segmentItems.map((seg) => {
              const sc = overview.segmentCounts?.[seg.slug] || { total: 0, pending: 0 };
              const active = segmentFilter === seg.slug;
              return (
                <button
                  key={seg.slug}
                  type="button"
                  onClick={() => setSegmentFilter(seg.slug)}
                  className={`min-h-[34px] rounded-lg px-3 text-xs font-semibold transition-colors ${
                    active
                      ? 'bg-[#F5C563] text-[#2E0020]'
                      : 'text-[#C8DAD0] hover:bg-[#102B20]'
                  }`}
                >
                  {seg.name} ({sc.total})
                  {sc.pending > 0 && !active && (
                    <span className="ml-1 text-[10px] text-amber-300">· {sc.pending}p</span>
                  )}
                </button>
              );
            })}
          </div>

          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-1 flex-wrap gap-2">
              <div className="relative min-w-[200px] flex-1">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#8CA89A]" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search Reg ID, Ticket ID, name, email, phone, institute..."
                  className="min-h-[42px] w-full rounded-xl border border-[#1C4736] bg-[#081711] pl-9 pr-3 text-xs text-white focus:border-[#F97316] focus:outline-none"
                />
              </div>
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as typeof statusFilter)}
                className="min-h-[42px] rounded-xl border border-[#1C4736] bg-[#081711] px-3 text-xs text-white"
              >
                <option value="all">All Status</option>
                <option value="pending">Pending</option>
                <option value="verified">Verified</option>
                <option value="rejected">Rejected</option>
              </select>
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleRestoreTestData()}
                className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-[#295E49] px-3 text-xs font-semibold text-[#C8DAD0] hover:text-white"
              >
                <Database className="h-3.5 w-3.5" />
                <span>Restore Test Data</span>
              </button>
              <button
                type="button"
                onClick={() => void loadOverview()}
                className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-[#295E49] px-3 text-xs font-semibold text-[#C8DAD0] hover:text-white"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                <span>Refresh</span>
              </button>
              <button
                type="button"
                onClick={() => void handleDownloadCsv('export', segmentFilter)}
                className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-[#F97316] px-3.5 text-xs font-semibold text-[#06120D] hover:bg-[#FB923C]"
              >
                <Download className="h-3.5 w-3.5" />
                <span>{segmentFilter === 'all' ? 'Export All CSV' : 'Export Segment CSV'}</span>
              </button>
            </div>
          </div>

          {filteredRegs.length === 0 ? (
            <div className="rounded-2xl border border-[#1C4736] bg-[#081711] py-12 text-center text-sm text-[#8CA89A]">
              No matching registrations in this view.
            </div>
          ) : (
            <div className="overflow-x-auto rounded-2xl border border-[#1C4736]">
              <table className="w-full min-w-[900px] divide-y divide-[#1C4736] text-left text-xs">
                <thead className="bg-[#081711] text-[11px] uppercase tracking-wider text-[#A5BEB1]">
                  <tr>
                    <th className="px-3.5 py-3">Reg / Ticket ID</th>
                    <th className="px-3.5 py-3">Participant &amp; Contact</th>
                    <th className="px-3.5 py-3">Institute &amp; Segment</th>
                    <th className="px-3.5 py-3">Submitted File</th>
                    <th className="px-3.5 py-3">Status &amp; Mail</th>
                    <th className="px-3.5 py-3">Gate / Goodies</th>
                    <th className="px-3.5 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#1C4736]/70 bg-[#0B1F17]">
                  {filteredRegs.map((r) => (
                    <tr key={r.id} className="hover:bg-[#102B20]">
                      <td className="px-3.5 py-3">
                        <p className="font-mono text-[11px] font-bold text-[#F5C563]">{r.regId}</p>
                        <p className="font-mono text-[10px] text-[#A5BEB1]">
                          {r.ticketId ? `Ticket: ${r.ticketId}` : 'No ticket yet'}
                        </p>
                        <p className="text-[10px] text-[#8CA89A]">
                          {new Date(r.createdAt).toLocaleString()}
                        </p>
                        {r.isTestData && (
                          <span className="mt-1 inline-block rounded bg-white/10 px-1.5 py-0.5 text-[9px] uppercase text-[#C8DAD0]">
                            Demo
                          </span>
                        )}
                      </td>
                      <td className="px-3.5 py-3 text-[#C8DAD0]">
                        <p className="font-semibold text-white">{r.name}</p>
                        <p>{r.email}</p>
                        <p className="font-mono text-[11px] text-[#8CA89A]">{r.phone}</p>
                      </td>
                      <td className="px-3.5 py-3 text-[#C8DAD0]">
                        <p>
                          {r.institute || '—'} {r.className ? `(${r.className})` : ''}
                        </p>
                        <p className="text-[11px] text-[#FB923C]">
                          {r.segment}
                          {r.segmentCategory ? ` · ${r.segmentCategory === 'outdoor' ? 'Outdoor' : 'Indoor'}` : ''}
                          {typeof r.fee === 'number' ? ` · ${formatBdt(r.fee)}` : ''}
                        </p>
                        {r.paymentMethod && (
                          <p className="mt-0.5 font-mono text-[10px] text-[#F5C563]">
                            {formatPaymentMethod(r.paymentMethod)} · {r.senderNumber || '—'} · {r.transactionId || '—'}
                          </p>
                        )}
                        {r.status === 'rejected' && r.rejectionReason && (
                          <p className="mt-0.5 text-[10px] text-red-300">
                            Reason: {r.rejectionReason}
                          </p>
                        )}
                      </td>
                      <td className="px-3.5 py-3">
                        {r.fileUrl ? (
                          <button
                            type="button"
                            onClick={() => void handleOpenFile(r)}
                            className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#F5C563] hover:underline"
                          >
                            {r.fileUrl.startsWith('https://') ? (
                              <ExternalLink className="h-3.5 w-3.5 shrink-0" />
                            ) : (
                              <FileDown className="h-3.5 w-3.5 shrink-0" />
                            )}
                            <span className="max-w-[140px] truncate">{r.fileName || 'Open file'}</span>
                          </button>
                        ) : (
                          <span className="text-[#8CA89A]">—</span>
                        )}
                      </td>
                      <td className="space-y-1 px-3.5 py-3">
                        <span
                          className={`inline-block rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                            r.status === 'verified'
                              ? 'bg-emerald-500/20 text-emerald-300'
                              : r.status === 'rejected'
                                ? 'bg-red-500/20 text-red-300'
                                : 'bg-amber-500/20 text-amber-300'
                          }`}
                        >
                          {r.status}
                        </span>
                        <p className="text-[10px]">
                          Mail:{' '}
                          <span
                            className={
                              r.mailStatus === 'sent'
                                ? 'text-sky-300'
                                : r.mailStatus === 'mail_pending'
                                  ? 'text-amber-300 font-semibold'
                                  : r.mailStatus === 'failed'
                                    ? 'text-rose-400 font-semibold'
                                    : 'text-[#8CA89A]'
                            }
                          >
                            {r.mailStatus === 'mail_pending' ? 'Mail pending' : r.mailStatus}
                            {r.mailCount ? ` (${r.mailCount})` : ''}
                          </span>
                        </p>
                      </td>
                      <td className="space-y-0.5 px-3.5 py-3 text-[10px] text-[#C8DAD0]">
                        <p>D1: {r.day1EnteredAt ? new Date(r.day1EnteredAt).toLocaleTimeString() : '—'}</p>
                        <p>D2: {r.day2EnteredAt ? new Date(r.day2EnteredAt).toLocaleTimeString() : '—'}</p>
                        <p>Goodies: {Object.keys(r.goodies || {}).length}</p>
                      </td>
                      <td className="px-3.5 py-3">
                        <div className="flex flex-wrap justify-end gap-1.5">
                          {r.status !== 'verified' && (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => void handleVerify(r, 'verified')}
                              className="rounded-lg bg-emerald-600/90 px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-emerald-500"
                            >
                              Verify
                            </button>
                          )}
                          {r.status !== 'rejected' && (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => {
                                setRejectTarget(r);
                                setRejectReason(r.rejectionReason || '');
                              }}
                              className="rounded-lg border border-red-800/70 bg-red-950/50 px-2 py-1.5 text-[11px] font-semibold text-red-200 hover:bg-red-900"
                            >
                              Reject
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() =>
                              setEditDraft({
                                id: r.id,
                                name: r.name,
                                phone: r.phone,
                                institute: r.institute,
                                className: r.className,
                                amountPaid: String(typeof r.amountPaid === 'number' ? r.amountPaid : r.fee),
                                paymentMethod:
                                  r.paymentMethod === 'bkash' || r.paymentMethod === 'nagad'
                                    ? r.paymentMethod
                                    : 'none',
                                senderNumber: r.senderNumber || '',
                                transactionId: r.transactionId || '',
                                status: r.status,
                                rejectionReason: r.rejectionReason || '',
                              })
                            }
                            className="rounded-lg border border-[#295E49] p-1.5 text-[#C8DAD0] hover:border-[#F97316] hover:text-white"
                            aria-label={`Edit ${r.name}`}
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                          {r.status === 'verified' && r.ticketId && (
                            <button
                              type="button"
                              onClick={() => void openTicketPreview(r)}
                              className="inline-flex items-center gap-1 rounded-lg border border-[#F5C563]/50 bg-[#4A0024]/70 px-2 py-1.5 text-[11px] font-semibold text-[#F5C563]"
                            >
                              <Ticket className="h-3 w-3" />
                              <span>Ticket</span>
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() =>
                              setConfirmDialog({
                                title: 'Delete Registration?',
                                message: `Permanently delete ${r.name} (${r.segment} · ${r.regId})?`,
                                confirmLabel: 'Delete',
                                onConfirm: () => handleDeleteReg(r),
                              })
                            }
                            className="rounded-lg border border-red-900/70 p-1.5 text-red-300 hover:bg-red-950/70"
                            aria-label="Delete registration"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* 1B. PAYMENTS */}
      {subTab === 'payments' && (
        <AdminPaymentsPanel
          sessionToken={sessionToken}
          onToast={onToast}
          externalOverview={overview}
          onRefresh={loadOverview}
        />
      )}

      {/* 2. GOOGLE APPS SCRIPT & SINGLE-SHEET SETUP (No participant OAuth needed) */}
      {subTab === 'apps-script' && (
        <div className="space-y-5 rounded-2xl border border-[#1C4736] bg-[#081711] p-5">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <h3 className="font-display text-lg font-bold text-white">
                Google Sheet &amp; Apps Script Integration
              </h3>
              <p className="mt-1 max-w-2xl text-xs leading-relaxed text-[#A5BEB1]">
                Uses <strong>one Google Sheet</strong> with an automatic tab per segment, Drive folder{' '}
                <strong>&ldquo;NAF Lensation&rdquo;</strong> for uploads, and automatic congratulations emails when you change Status to <strong>Verified</strong>. No participant OAuth is ever used.
              </p>
            </div>
            <div className="flex flex-wrap gap-2 text-xs">
              <span
                className={`rounded-lg border px-2.5 py-1 font-semibold ${
                  overview.integrations?.webhookSecretConfigured
                    ? 'border-emerald-500/40 bg-emerald-950/40 text-emerald-300'
                    : 'border-amber-500/40 bg-amber-950/40 text-amber-200'
                }`}
              >
                Webhook Secret: {overview.integrations?.webhookSecretConfigured ? 'Set' : 'Missing'}
              </span>
              <span
                className={`rounded-lg border px-2.5 py-1 font-semibold ${
                  overview.integrations?.appsScriptConfigured
                    ? 'border-emerald-500/40 bg-emerald-950/40 text-emerald-300'
                    : 'border-amber-500/40 bg-amber-950/40 text-amber-200'
                }`}
              >
                Apps Script URL: {overview.integrations?.appsScriptConfigured ? 'Connected' : 'Pending'}
              </span>
            </div>
          </div>

          <div className="flex flex-wrap gap-2.5">
            <button
              type="button"
              disabled={busy || !overview.integrations?.appsScriptConfigured}
              onClick={() =>
                setConfirmDialog({
                  title: 'Push All Registrations to Google Sheet?',
                  message: `Send all ${overview.counts.total} registrations to your Apps Script Web App? It will automatically create a separate tab for each segment while preserving any Status already edited in the Sheet.`,
                  confirmLabel: 'Push All to Sheet',
                  onConfirm: handlePushAllToAppsScript,
                })
              }
              className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-[#F97316] px-4 text-xs font-bold text-[#06120D] hover:bg-[#FB923C] disabled:opacity-45"
            >
              <Send className="h-4 w-4" />
              <span>Push All to Sheet</span>
            </button>

            <button
              type="button"
              disabled={!scriptCode}
              onClick={() => {
                void navigator.clipboard?.writeText(scriptCode);
                onToast('ok', 'Copied NAF2027_Code.gs to clipboard!');
              }}
              className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-[#F5C563]/45 bg-[#4A0024] px-4 text-xs font-bold text-[#F5C563] hover:bg-[#6D0428] disabled:opacity-50"
            >
              <ClipboardCopy className="h-4 w-4" />
              <span>Copy Script</span>
            </button>

            <button
              type="button"
              disabled={!scriptCode}
              onClick={handleDownloadAppsScript}
              className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-[#295E49] px-4 text-xs font-semibold text-white hover:border-[#F97316] disabled:opacity-50"
            >
              <FileCode2 className="h-4 w-4" />
              <span>Download NAF2027_Code.gs</span>
            </button>
          </div>

          <div className="rounded-xl border border-[#1C4736] bg-[#0B1F17] p-4 text-xs leading-relaxed text-[#C8DAD0]">
            <p className="font-bold text-[#F5C563]">Quick Setup Checklist (full steps in NAF_SETUP_GUIDE.md)</p>
            <ol className="mt-2 list-decimal space-y-1 pl-5">
              <li>Add <code className="text-white">APPS_SCRIPT_WEBHOOK_SECRET</code> to your server Secrets.</li>
              <li>Open one Google Sheet → <strong>Extensions → Apps Script</strong>, paste <strong>NAF2027_Code.gs</strong>.</li>
              <li>In Apps Script <strong>Project Settings → Script Properties</strong>, set <code className="text-white">WEBHOOK_SECRET</code>, <code className="text-white">SITE_WEBHOOK_URL</code> (<code className="text-[#F5C563]">/api/naf/webhook/sheet-status</code>), and <code className="text-white">DRIVE_FOLDER_NAME</code> = <code className="text-white">NAF Lensation</code>.</li>
              <li>Deploy as a <strong>Web app</strong> (Execute as: Me, Access: Anyone), then save the <code className="text-white">/exec</code> URL into server Secret <code className="text-white">APPS_SCRIPT_WEBAPP_URL</code>.</li>
              <li>Add an installable trigger: Function <strong>onStatusEdit</strong> → From spreadsheet → <strong>On edit</strong>. Reload the Sheet to see the <strong>NAF 2027</strong> menu (<em>Send pending</em>, <em>Resend selected</em>).</li>
            </ol>
          </div>

          <div className="space-y-2">
            <p className="text-xs font-semibold text-[#A5BEB1]">NAF2027_Code.gs Preview</p>
            {scriptLoading ? (
              <div className="flex items-center gap-2 py-6 text-xs text-[#8CA89A]">
                <Loader2 className="h-4 w-4 animate-spin" />
                Loading script...
              </div>
            ) : (
              <pre className="max-h-72 overflow-auto rounded-xl border border-[#1C4736] bg-black/50 p-3 font-mono text-[11px] leading-relaxed text-[#DCE9E1]">
                {scriptCode || 'Script unavailable.'}
              </pre>
            )}
          </div>
        </div>
      )}

      {/* 3. SCANNER ACCESS */}
      {subTab === 'scanner' && (
        <AdminScannerAccessPanel
          sessionToken={sessionToken}
          onToast={onToast}
          passes={overview.scannerPasses}
          onRefresh={loadOverview}
        />
      )}

      {/* 4. EVENT & SEGMENTS SETTINGS (with "Needs file upload" toggle) */}
      {subTab === 'settings' && (
        <div className="space-y-5 rounded-2xl border border-[#1C4736] bg-[#081711] p-5">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <label className="space-y-1.5">
              <span className="text-xs text-[#C8DAD0]">Festival Title</span>
              <input value={configDraft.title} onChange={(e) => setConfigDraft({ ...configDraft, title: e.target.value })} className="min-h-[42px] w-full rounded-xl border border-[#1C4736] bg-[#0B1F17] px-3 text-sm text-white" />
            </label>
            <label className="space-y-1.5">
              <span className="text-xs text-[#C8DAD0]">Edition Label</span>
              <input value={configDraft.editionLabel} onChange={(e) => setConfigDraft({ ...configDraft, editionLabel: e.target.value })} className="min-h-[42px] w-full rounded-xl border border-[#1C4736] bg-[#0B1F17] px-3 text-sm text-white" />
            </label>
            <label className="space-y-1.5">
              <span className="text-xs text-[#C8DAD0]">Date Label</span>
              <input value={configDraft.dateLabel} onChange={(e) => setConfigDraft({ ...configDraft, dateLabel: e.target.value })} className="min-h-[42px] w-full rounded-xl border border-[#1C4736] bg-[#0B1F17] px-3 text-sm text-white" />
            </label>
            <label className="space-y-1.5">
              <span className="text-xs text-[#C8DAD0]">Venue</span>
              <input value={configDraft.venueLabel} onChange={(e) => setConfigDraft({ ...configDraft, venueLabel: e.target.value })} className="min-h-[42px] w-full rounded-xl border border-[#1C4736] bg-[#0B1F17] px-3 text-sm text-white" />
            </label>
            <label className="space-y-1.5">
              <span className="text-xs text-[#C8DAD0]">Countdown Target (ISO)</span>
              <input value={configDraft.countdownTargetIso} onChange={(e) => setConfigDraft({ ...configDraft, countdownTargetIso: e.target.value })} className="min-h-[42px] w-full rounded-xl border border-[#1C4736] bg-[#0B1F17] px-3 font-mono text-xs text-white" />
            </label>
            <label className="flex items-center gap-2 pt-6 text-xs text-white">
              <input type="checkbox" checked={configDraft.registrationOpen} onChange={(e) => setConfigDraft({ ...configDraft, registrationOpen: e.target.checked })} className="h-4 w-4 accent-[#F97316]" />
              <span>Registration Open</span>
            </label>
          </div>

          {/* Segments Editor with Needs File Upload Switch */}
          <div className="space-y-3 border-t border-[#1C4736] pt-4">
            <span className="text-xs font-semibold text-[#F5C563]">
              Event Segments (Fee in ৳ &amp; &ldquo;Needs file upload&rdquo; switch)
            </span>
            {(() => {
              const items = normalizeSegmentItems(configDraft.segmentItems ?? configDraft.segments);
              const grouped = groupSegmentsByCategory(items);
              const updateItems = (next: NafSegmentItem[]) => {
                setConfigDraft({
                  ...configDraft,
                  segmentItems: next,
                  segments: next.map((x) => x.name),
                });
              };
              const updateFee = (slug: string, feeVal: string) => {
                const fee = sanitizeSegmentFee(feeVal);
                updateItems(items.map((x) => (x.slug === slug ? { ...x, fee } : x)));
              };
              const toggleUpload = (slug: string) => {
                updateItems(
                  items.map((x) =>
                    x.slug === slug ? { ...x, needsFileUpload: !x.needsFileUpload } : x
                  )
                );
              };
              const removeItem = (slug: string) => {
                updateItems(items.filter((x) => x.slug !== slug));
              };
              return (
                <div className="space-y-3">
                  {(
                    [
                      { key: 'indoor', label: 'Indoor Segments', list: grouped.indoor },
                      { key: 'outdoor', label: 'Outdoor Segments', list: grouped.outdoor },
                    ] as const
                  ).map((group) => (
                    <div
                      key={group.key}
                      className="space-y-2 rounded-xl border border-[#1C4736] bg-[#0B1F17] p-3.5"
                    >
                      <p className="text-[11px] font-bold uppercase tracking-wider text-[#F5C563]">
                        {group.label} ({group.list.length})
                      </p>
                      <div className="grid grid-cols-1 gap-2">
                        {group.list.map((s) => (
                          <div
                            key={s.slug}
                            className="flex flex-wrap items-center gap-2.5 rounded-lg border border-[#F5C563]/25 bg-[#081711] px-3 py-2 text-xs"
                          >
                            <div className="min-w-[140px] flex-1">
                              <p className="font-medium text-white">{s.name}</p>
                              <p className="font-mono text-[10px] text-[#8CA89A]">
                                /#/naf/segment/{s.slug}
                              </p>
                            </div>
                            <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-[#1C4736] bg-[#0B1F17] px-2 py-1 text-[11px] text-[#C8DAD0]">
                              <input
                                type="checkbox"
                                checked={s.needsFileUpload}
                                onChange={() => toggleUpload(s.slug)}
                                className="h-3.5 w-3.5 accent-[#F5C563]"
                              />
                              <FileUp className="h-3 w-3 text-[#F5C563]" />
                              <span>Needs file upload</span>
                            </label>
                            <label className="flex items-center gap-1 text-[11px] text-[#F5C563]">
                              <span>৳</span>
                              <input
                                type="number"
                                min={0}
                                max={50000}
                                value={s.fee}
                                aria-label={`${s.name} fee`}
                                onChange={(e) => updateFee(s.slug, e.target.value)}
                                className="w-16 rounded-md border border-[#1C4736] bg-[#0B1F17] px-1.5 py-1 font-mono text-xs text-white"
                              />
                            </label>
                            <label className="flex items-center gap-1 text-[11px] text-[#A5BEB1]" title="0 = Unlimited seats">
                              <span>Seats</span>
                              <input
                                type="number"
                                min={0}
                                max={10000}
                                value={s.seatLimit || 0}
                                aria-label={`${s.name} seat limit`}
                                onChange={(e) => {
                                  const seatLimit = Math.max(0, Math.min(10000, Math.floor(Number(e.target.value) || 0)));
                                  updateItems(items.map((x) => (x.slug === s.slug ? { ...x, seatLimit } : x)));
                                }}
                                className="w-14 rounded-md border border-[#1C4736] bg-[#0B1F17] px-1.5 py-1 font-mono text-xs text-white"
                              />
                            </label>
                            <button
                              type="button"
                              aria-label={`Remove ${s.name}`}
                              onClick={() => removeItem(s.slug)}
                              className="rounded p-1 text-[#F5C563] hover:bg-red-950/60 hover:text-red-300"
                            >
                              <X className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        ))}
                      </div>
                    </div>
                  ))}
                  <div className="grid grid-cols-1 gap-2 rounded-xl border border-[#1C4736] bg-[#0B1F17] p-3 sm:grid-cols-12 sm:items-center">
                    <input
                      value={newSegment}
                      onChange={(e) => setNewSegment(e.target.value)}
                      placeholder="New segment name..."
                      className="min-h-[40px] rounded-xl border border-[#1C4736] bg-[#081711] px-3 text-xs text-white sm:col-span-3"
                    />
                    <select
                      value={newSegmentCategory}
                      onChange={(e) => setNewSegmentCategory(e.target.value as NafSegmentCategory)}
                      className="min-h-[40px] rounded-xl border border-[#1C4736] bg-[#081711] px-3 text-xs text-white sm:col-span-2"
                    >
                      <option value="indoor">Indoor</option>
                      <option value="outdoor">Outdoor</option>
                    </select>
                    <input
                      type="number"
                      min={0}
                      max={50000}
                      value={newSegmentFee}
                      onChange={(e) => setNewSegmentFee(e.target.value)}
                      placeholder="Fee ৳"
                      className="min-h-[40px] rounded-xl border border-[#1C4736] bg-[#081711] px-3 font-mono text-xs text-white sm:col-span-2"
                    />
                    <input
                      type="number"
                      min={0}
                      max={10000}
                      value={newSegmentSeatLimit}
                      onChange={(e) => setNewSegmentSeatLimit(e.target.value)}
                      placeholder="Seats (0=∞)"
                      title="Seat limit (0 = unlimited)"
                      className="min-h-[40px] rounded-xl border border-[#1C4736] bg-[#081711] px-3 font-mono text-xs text-white sm:col-span-2"
                    />
                    <label className="flex items-center gap-1.5 text-[11px] text-[#C8DAD0] sm:col-span-1">
                      <input
                        type="checkbox"
                        checked={newSegmentUpload}
                        onChange={(e) => setNewSegmentUpload(e.target.checked)}
                        className="h-3.5 w-3.5 accent-[#F5C563]"
                      />
                      <span>File</span>
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        const cleanName = newSegment.trim();
                        if (!cleanName) return;
                        if (items.some((x) => x.name.toLowerCase() === cleanName.toLowerCase())) {
                          onToast('err', 'A segment with that name already exists.');
                          return;
                        }
                        updateItems([
                          ...items,
                          {
                            slug: slugifySegment(cleanName),
                            name: cleanName,
                            category: newSegmentCategory,
                            fee: sanitizeSegmentFee(newSegmentFee),
                            seatLimit: Math.max(0, Math.min(10000, Math.floor(Number(newSegmentSeatLimit) || 0))),
                            needsFileUpload: newSegmentUpload,
                            description: '',
                          },
                        ]);
                        setNewSegment('');
                        setNewSegmentSeatLimit('0');
                        setNewSegmentUpload(false);
                      }}
                      className="min-h-[40px] rounded-xl bg-[#F97316] px-4 text-xs font-semibold text-[#06120D] sm:col-span-2"
                    >
                      Add
                    </button>
                  </div>
                </div>
              );
            })()}
          </div>

          {/* Goodies Editor */}
          <div className="space-y-2 border-t border-[#1C4736] pt-4">
            <span className="text-xs font-semibold text-[#F5C563]">Goodies &amp; Distribution Items</span>
            <div className="flex flex-wrap gap-2">
              {configDraft.goodiesList.map((g) => (
                <span key={g} className="inline-flex items-center gap-1.5 rounded-full border border-[#295E49] bg-[#0B1F17] px-3 py-1 text-xs text-white">
                  {g}
                  <button
                    type="button"
                    onClick={() =>
                      setConfigDraft({
                        ...configDraft,
                        goodiesList: configDraft.goodiesList.filter((x) => x !== g),
                      })
                    }
                    className="text-[#FB923C] hover:text-white"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </span>
              ))}
            </div>
            <div className="flex gap-2">
              <input value={newGoodie} onChange={(e) => setNewGoodie(e.target.value)} placeholder="Add goodie item..." className="min-h-[40px] flex-1 rounded-xl border border-[#1C4736] bg-[#0B1F17] px-3 text-xs text-white" />
              <button
                type="button"
                onClick={() => {
                  if (newGoodie.trim()) {
                    setConfigDraft({
                      ...configDraft,
                      goodiesList: [...configDraft.goodiesList, newGoodie.trim()],
                    });
                    setNewGoodie('');
                  }
                }}
                className="rounded-xl bg-[#F97316] px-4 text-xs font-semibold text-[#06120D]"
              >
                Add
              </button>
            </div>
          </div>

          {/* Registration Form Fields */}
          <div className="space-y-2 border-t border-[#1C4736] pt-4">
            <span className="text-xs font-semibold text-[#F5C563]">Registration Form Fields</span>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-3 text-xs text-[#C8DAD0]">
              <label className="flex items-center gap-2 rounded-xl border border-[#1C4736] bg-[#0B1F17] p-2.5">
                <input
                  type="checkbox"
                  checked={configDraft.formFields.phoneRequired}
                  onChange={(e) =>
                    setConfigDraft({
                      ...configDraft,
                      formFields: { ...configDraft.formFields, phoneRequired: e.target.checked },
                    })
                  }
                  className="h-4 w-4 accent-[#F5C563]"
                />
                <span>Phone Required</span>
              </label>
              <label className="flex items-center gap-2 rounded-xl border border-[#1C4736] bg-[#0B1F17] p-2.5">
                <input
                  type="checkbox"
                  checked={configDraft.formFields.instituteEnabled}
                  onChange={(e) =>
                    setConfigDraft({
                      ...configDraft,
                      formFields: { ...configDraft.formFields, instituteEnabled: e.target.checked },
                    })
                  }
                  className="h-4 w-4 accent-[#F5C563]"
                />
                <span>Institute Enabled</span>
              </label>
              <label className="flex items-center gap-2 rounded-xl border border-[#1C4736] bg-[#0B1F17] p-2.5">
                <input
                  type="checkbox"
                  checked={configDraft.formFields.instituteRequired}
                  onChange={(e) =>
                    setConfigDraft({
                      ...configDraft,
                      formFields: { ...configDraft.formFields, instituteRequired: e.target.checked },
                    })
                  }
                  className="h-4 w-4 accent-[#F5C563]"
                />
                <span>Institute Required</span>
              </label>
              <label className="flex items-center gap-2 rounded-xl border border-[#1C4736] bg-[#0B1F17] p-2.5">
                <input
                  type="checkbox"
                  checked={configDraft.formFields.classEnabled}
                  onChange={(e) =>
                    setConfigDraft({
                      ...configDraft,
                      formFields: { ...configDraft.formFields, classEnabled: e.target.checked },
                    })
                  }
                  className="h-4 w-4 accent-[#F5C563]"
                />
                <span>Class Enabled</span>
              </label>
              <label className="flex items-center gap-2 rounded-xl border border-[#1C4736] bg-[#0B1F17] p-2.5">
                <input
                  type="checkbox"
                  checked={configDraft.formFields.classRequired}
                  onChange={(e) =>
                    setConfigDraft({
                      ...configDraft,
                      formFields: { ...configDraft.formFields, classRequired: e.target.checked },
                    })
                  }
                  className="h-4 w-4 accent-[#F5C563]"
                />
                <span>Class Required</span>
              </label>
            </div>
          </div>

          {/* Payment Settings (bKash / Nagad Send Money) */}
          <div className="space-y-3 border-t border-[#1C4736] pt-4">
            <div>
              <span className="text-xs font-semibold text-[#F5C563]">
                Payment Numbers &amp; Instructions (bKash / Nagad Send Money)
              </span>
              <p className="mt-0.5 text-[11px] text-[#8CA89A]">
                Changing the bKash or Nagad number asks for your second admin password again and is audit-logged.
              </p>
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <label className="space-y-1">
                <span className="text-xs text-[#C8DAD0]">bKash Number</span>
                <input
                  value={configDraft.payment?.bkashNumber || ''}
                  onChange={(e) =>
                    setConfigDraft({
                      ...configDraft,
                      payment: {
                        bkashNumber: e.target.value,
                        nagadNumber: configDraft.payment?.nagadNumber || '',
                        note: configDraft.payment?.note || DEFAULT_PAYMENT_NOTE,
                      },
                    })
                  }
                  placeholder="01XXXXXXXXX"
                  className="min-h-[42px] w-full rounded-xl border border-[#1C4736] bg-[#0B1F17] px-3 font-mono text-sm text-white"
                />
              </label>
              <label className="space-y-1">
                <span className="text-xs text-[#C8DAD0]">Nagad Number</span>
                <input
                  value={configDraft.payment?.nagadNumber || ''}
                  onChange={(e) =>
                    setConfigDraft({
                      ...configDraft,
                      payment: {
                        bkashNumber: configDraft.payment?.bkashNumber || '',
                        nagadNumber: e.target.value,
                        note: configDraft.payment?.note || DEFAULT_PAYMENT_NOTE,
                      },
                    })
                  }
                  placeholder="01XXXXXXXXX"
                  className="min-h-[42px] w-full rounded-xl border border-[#1C4736] bg-[#0B1F17] px-3 font-mono text-sm text-white"
                />
              </label>
              <label className="space-y-1 sm:col-span-2">
                <span className="text-xs text-[#C8DAD0]">Payment Note</span>
                <textarea
                  rows={2}
                  value={configDraft.payment?.note ?? DEFAULT_PAYMENT_NOTE}
                  onChange={(e) =>
                    setConfigDraft({
                      ...configDraft,
                      payment: {
                        bkashNumber: configDraft.payment?.bkashNumber || '',
                        nagadNumber: configDraft.payment?.nagadNumber || '',
                        note: e.target.value,
                      },
                    })
                  }
                  className="w-full rounded-xl border border-[#1C4736] bg-[#0B1F17] p-3 text-xs text-white"
                />
              </label>
            </div>
          </div>

          {/* Ticket & Confirmation Email Template */}
          <div className="space-y-3 border-t border-[#1C4736] pt-4">
            <span className="text-xs font-semibold text-[#F5C563]">
              Ticket Text &amp; Confirmation Email Template
            </span>
            <p className="text-[11px] text-[#8CA89A]">
              Placeholders supported:{' '}
              <code className="text-[#F5C563]">{'{{name}} {{ticketId}} {{segments}} {{date}} {{venue}} {{ticketLink}}'}</code>
            </p>
            <div className="grid grid-cols-1 gap-3">
              <label className="space-y-1">
                <span className="text-xs text-[#C8DAD0]">Ticket Footer / Entry Note</span>
                <input
                  value={configDraft.ticketNote || ''}
                  onChange={(e) => setConfigDraft({ ...configDraft, ticketNote: e.target.value })}
                  placeholder="Please bring this QR ticket (printed or on your phone) for Day 1 and Day 2 entry."
                  className="min-h-[42px] w-full rounded-xl border border-[#1C4736] bg-[#0B1F17] px-3 text-xs text-white"
                />
              </label>
              <label className="space-y-1">
                <span className="text-xs text-[#C8DAD0]">Email Subject</span>
                <input
                  value={configDraft.emailSubject || ''}
                  onChange={(e) =>
                    setConfigDraft({
                      ...configDraft,
                      emailSubject: e.target.value,
                    })
                  }
                  placeholder="Congratulations! Your 9th National Adventure Festival 2027 Ticket is Verified ({{ticketId}})"
                  className="min-h-[42px] w-full rounded-xl border border-[#1C4736] bg-[#0B1F17] px-3 text-xs text-white"
                />
              </label>
              <label className="space-y-1">
                <span className="text-xs text-[#C8DAD0]">Email Body / Intro (QR code is embedded automatically)</span>
                <textarea
                  rows={3}
                  value={configDraft.emailIntro || ''}
                  onChange={(e) =>
                    setConfigDraft({
                      ...configDraft,
                      emailIntro: e.target.value,
                    })
                  }
                  placeholder="Congratulations {{name}}! Your registration for {{segments}} has been verified."
                  className="w-full rounded-xl border border-[#1C4736] bg-[#0B1F17] p-3 text-xs text-white"
                />
              </label>
            </div>
          </div>

          <button
            type="button"
            disabled={busy}
            onClick={() => void handleSaveConfig()}
            className="min-h-[46px] rounded-xl bg-[#F97316] px-6 text-sm font-bold text-[#06120D] hover:bg-[#FB923C]"
          >
            Save NAF Configuration
          </button>
        </div>
      )}

      {/* 5. AUDIT LOG */}
      {subTab === 'audit' && (
        <div className="space-y-3">
          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => void handleDownloadCsv('audit')}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[#F97316] px-3.5 text-xs font-semibold text-[#06120D]"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Export Audit CSV</span>
            </button>
          </div>
          <div className="max-h-[480px] divide-y divide-[#1C4736]/60 overflow-y-auto rounded-2xl border border-[#1C4736] bg-[#081711]">
            {overview.auditLogs.length === 0 ? (
              <p className="p-6 text-center text-xs text-[#8CA89A]">No activity recorded yet.</p>
            ) : (
              overview.auditLogs.map((l) => (
                <div key={l.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-xs">
                  <div>
                    <span className="font-mono text-[10px] font-bold text-[#F5C563]">{l.action}</span>
                    {l.ticketId && <span className="ml-2 font-mono text-[10px] text-[#FB923C]">{l.ticketId}</span>}
                    <p className="text-[#DCE9E1]">{l.detail}</p>
                  </div>
                  <div className="text-right text-[10px] text-[#8CA89A]">
                    <p>{l.actor}</p>
                    <p>{new Date(l.timestamp).toLocaleString()}</p>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* Ticket Preview Modal */}
      {previewTicket && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
          <div className="relative max-h-[92vh] w-full max-w-3xl overflow-y-auto rounded-3xl border border-[#F5C563]/40 bg-[#1A0012] p-5">
            <button
              type="button"
              onClick={() => setPreviewTicket(null)}
              className="naf-no-print absolute right-4 top-4 z-20 rounded-full bg-black/50 p-2 text-white hover:bg-black"
              aria-label="Close ticket preview"
            >
              <X className="h-5 w-5" />
            </button>
            <NafTicketCard ticket={previewTicket} />
          </div>
        </div>
      )}

      {/* Explicit Confirmation Modal */}
      {confirmDialog && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md space-y-4 rounded-2xl border border-[#F5C563]/40 bg-[#0B1F17] p-6 shadow-2xl">
            <div className="flex items-start gap-3">
              <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-[#F5C563]" />
              <div>
                <h3 className="font-display text-base font-bold text-white">{confirmDialog.title}</h3>
                <p className="mt-1 text-xs leading-relaxed text-[#C8DAD0]">{confirmDialog.message}</p>
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setConfirmDialog(null)}
                className="min-h-[40px] rounded-xl border border-[#295E49] px-4 text-xs font-semibold text-[#C8DAD0] hover:text-white"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={async () => {
                  const fn = confirmDialog.onConfirm;
                  setConfirmDialog(null);
                  await fn();
                }}
                className="min-h-[40px] rounded-xl bg-[#F97316] px-4 text-xs font-bold text-[#06120D] hover:bg-[#FB923C]"
              >
                {confirmDialog.confirmLabel}
              </button>
            </div>
          </div>
        </div>
      )}
      {/* Reject With Reason Modal */}
      {rejectTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md space-y-4 rounded-2xl border border-red-500/40 bg-[#0B1F17] p-6 shadow-2xl">
            <div className="flex items-start justify-between">
              <h3 className="font-display text-base font-bold text-white">
                Reject {rejectTarget.name} ({rejectTarget.segment})
              </h3>
              <button type="button" onClick={() => setRejectTarget(null)} className="text-[#8CA89A] hover:text-white">
                <X className="h-4 w-4" />
              </button>
            </div>
            <textarea
              rows={3}
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              placeholder="Reason shown to participant (e.g. Transaction ID mismatch)..."
              className="w-full rounded-xl border border-[#1C4736] bg-[#081711] p-3 text-xs text-white focus:border-red-400 focus:outline-none"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setRejectTarget(null)}
                className="min-h-[40px] rounded-xl border border-[#295E49] px-4 text-xs font-semibold text-[#C8DAD0]"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={async () => {
                  const target = rejectTarget;
                  const reason = rejectReason.trim() || 'Payment could not be verified.';
                  setRejectTarget(null);
                  setRejectReason('');
                  await handleVerify(target, 'rejected', reason);
                }}
                className="min-h-[40px] rounded-xl bg-red-600 px-4 text-xs font-bold text-white hover:bg-red-500"
              >
                Confirm Rejection
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Edit Participant Record Modal */}
      {editDraft && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <form
            onSubmit={handleSaveEdit}
            className="max-h-[90vh] w-full max-w-lg space-y-4 overflow-y-auto rounded-2xl border border-[#F5C563]/40 bg-[#0B1F17] p-6 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-base font-bold text-white">Edit Participant Record</h3>
              <button type="button" onClick={() => setEditDraft(null)} className="text-[#8CA89A] hover:text-white">
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <label className="space-y-1 text-xs sm:col-span-2">
                <span className="text-[#C8DAD0]">Full Name</span>
                <input required value={editDraft.name} onChange={(e) => setEditDraft({ ...editDraft, name: e.target.value })} className="min-h-[40px] w-full rounded-xl border border-[#1C4736] bg-[#081711] px-3 text-white" />
              </label>
              <label className="space-y-1 text-xs">
                <span className="text-[#C8DAD0]">Phone</span>
                <input value={editDraft.phone} onChange={(e) => setEditDraft({ ...editDraft, phone: e.target.value })} className="min-h-[40px] w-full rounded-xl border border-[#1C4736] bg-[#081711] px-3 font-mono text-white" />
              </label>
              <label className="space-y-1 text-xs">
                <span className="text-[#C8DAD0]">Class / Batch</span>
                <input value={editDraft.className} onChange={(e) => setEditDraft({ ...editDraft, className: e.target.value })} className="min-h-[40px] w-full rounded-xl border border-[#1C4736] bg-[#081711] px-3 text-white" />
              </label>
              <label className="space-y-1 text-xs sm:col-span-2">
                <span className="text-[#C8DAD0]">Institute</span>
                <input value={editDraft.institute} onChange={(e) => setEditDraft({ ...editDraft, institute: e.target.value })} className="min-h-[40px] w-full rounded-xl border border-[#1C4736] bg-[#081711] px-3 text-white" />
              </label>
              <label className="space-y-1 text-xs">
                <span className="text-[#C8DAD0]">Amount (৳)</span>
                <input type="number" min={0} value={editDraft.amountPaid} onChange={(e) => setEditDraft({ ...editDraft, amountPaid: e.target.value })} className="min-h-[40px] w-full rounded-xl border border-[#1C4736] bg-[#081711] px-3 font-mono text-white" />
              </label>
              <label className="space-y-1 text-xs">
                <span className="text-[#C8DAD0]">Payment Method</span>
                <select value={editDraft.paymentMethod} onChange={(e) => setEditDraft({ ...editDraft, paymentMethod: e.target.value as 'bkash' | 'nagad' | 'none' })} className="min-h-[40px] w-full rounded-xl border border-[#1C4736] bg-[#081711] px-3 text-white">
                  <option value="none">None / Free</option>
                  <option value="bkash">bKash</option>
                  <option value="nagad">Nagad</option>
                </select>
              </label>
              <label className="space-y-1 text-xs">
                <span className="text-[#C8DAD0]">Sender Number</span>
                <input value={editDraft.senderNumber} onChange={(e) => setEditDraft({ ...editDraft, senderNumber: e.target.value })} className="min-h-[40px] w-full rounded-xl border border-[#1C4736] bg-[#081711] px-3 font-mono text-white" />
              </label>
              <label className="space-y-1 text-xs">
                <span className="text-[#C8DAD0]">Transaction ID</span>
                <input value={editDraft.transactionId} onChange={(e) => setEditDraft({ ...editDraft, transactionId: e.target.value.toUpperCase() })} className="min-h-[40px] w-full rounded-xl border border-[#1C4736] bg-[#081711] px-3 font-mono uppercase text-white" />
              </label>
              <label className="space-y-1 text-xs sm:col-span-2">
                <span className="text-[#C8DAD0]">Status</span>
                <select value={editDraft.status} onChange={(e) => setEditDraft({ ...editDraft, status: e.target.value as 'pending' | 'verified' | 'rejected' })} className="min-h-[40px] w-full rounded-xl border border-[#1C4736] bg-[#081711] px-3 text-white">
                  <option value="pending">Pending</option>
                  <option value="verified">Verified</option>
                  <option value="rejected">Rejected</option>
                </select>
              </label>
              {editDraft.status === 'rejected' && (
                <label className="space-y-1 text-xs sm:col-span-2">
                  <span className="text-red-200">Rejection Reason</span>
                  <textarea rows={2} value={editDraft.rejectionReason} onChange={(e) => setEditDraft({ ...editDraft, rejectionReason: e.target.value })} className="w-full rounded-xl border border-red-500/40 bg-[#081711] p-2.5 text-white" />
                </label>
              )}
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setEditDraft(null)} className="min-h-[40px] rounded-xl border border-[#295E49] px-4 text-xs font-semibold text-[#C8DAD0]">
                Cancel
              </button>
              <button type="submit" disabled={busy} className="min-h-[40px] rounded-xl bg-[#F97316] px-5 text-xs font-bold text-[#06120D] hover:bg-[#FB923C]">
                Save Changes
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Second Admin Password Prompt when changing payment numbers */}
      {secondPassModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void handleSaveConfig(undefined, secondPassword);
            }}
            className="w-full max-w-md space-y-4 rounded-2xl border border-[#F5C563]/45 bg-[#0B1F17] p-6 shadow-2xl"
          >
            <div>
              <h3 className="font-display text-base font-bold text-[#F5C563]">
                Confirm Payment Number Change
              </h3>
              <p className="mt-1 text-xs text-[#C8DAD0]">
                You changed a bKash or Nagad number. Enter your second admin password again to authorize and log this change.
              </p>
            </div>
            {secondPassError && (
              <div className="rounded-xl border border-red-500/40 bg-red-950/50 p-2.5 text-xs text-red-200">
                {secondPassError}
              </div>
            )}
            <PasswordField
              id="confirm-payment-pass2"
              label="Second Admin Password"
              value={secondPassword}
              onChange={setSecondPassword}
              placeholder="Enter second passcode"
              autoFocus
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setSecondPassModalOpen(false);
                  setSecondPassword('');
                  setSecondPassError('');
                }}
                className="min-h-[40px] rounded-xl border border-[#295E49] px-4 text-xs font-semibold text-[#C8DAD0]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busy || !secondPassword.trim()}
                className="min-h-[40px] rounded-xl bg-[#F97316] px-5 text-xs font-bold text-[#06120D] hover:bg-[#FB923C] disabled:opacity-50"
              >
                {busy ? 'Verifying...' : 'Authorize & Save'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
