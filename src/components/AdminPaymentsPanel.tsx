import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Loader2,
  Pencil,
  RefreshCw,
  Search,
  Trash2,
  Wallet,
  X,
  XCircle,
} from 'lucide-react';
import type { NafAdminOverview, NafRegistration } from '../types/naf';
import {
  formatPaymentMethod,
  type PaymentMethod,
} from '../lib/payment';
import { formatBdt, normalizeSegmentItems, slugifySegment } from '../lib/nafSegments';

interface AdminPaymentsPanelProps {
  sessionToken: string;
  onToast: (type: 'ok' | 'err', text: string) => void;
  externalOverview?: NafAdminOverview | null;
  onRefresh?: () => Promise<void>;
}

interface EditDraft {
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
}

export function AdminPaymentsPanel({
  sessionToken,
  onToast,
  externalOverview,
  onRefresh,
}: AdminPaymentsPanelProps) {
  const [localOverview, setLocalOverview] = useState<NafAdminOverview | null>(null);
  const [loading, setLoading] = useState(!externalOverview);
  const [busy, setBusy] = useState(false);

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'pending' | 'verified' | 'rejected'>('all');
  const [segmentFilter, setSegmentFilter] = useState('all');

  const [rejectTarget, setRejectTarget] = useState<NafRegistration | null>(null);
  const [rejectReason, setRejectReason] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<NafRegistration | null>(null);
  const [editDraft, setEditDraft] = useState<EditDraft | null>(null);

  const overview = externalOverview ?? localOverview;

  const authHeaders = useCallback(
    () => ({
      'Content-Type': 'application/json',
      Authorization: `Bearer ${sessionToken}`,
    }),
    [sessionToken]
  );

  const refreshData = useCallback(async () => {
    if (onRefresh) {
      await onRefresh();
      return;
    }
    setLoading(true);
    try {
      const res = await fetch('/api/naf/admin/overview', {
        headers: { Authorization: `Bearer ${sessionToken}` },
        cache: 'no-store',
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Could not load payments.');
      setLocalOverview(json as NafAdminOverview);
    } catch (err) {
      onToast('err', err instanceof Error ? err.message : 'Failed loading payments.');
    } finally {
      setLoading(false);
    }
  }, [onRefresh, sessionToken, onToast]);

  useEffect(() => {
    if (!externalOverview) {
      void refreshData();
    }
  }, [externalOverview, refreshData]);

  const segmentItems = useMemo(
    () => normalizeSegmentItems(overview?.config.segmentItems ?? overview?.config.segments),
    [overview]
  );

  const paymentTotals = useMemo(() => {
    return (
      overview?.paymentTotals || {
        perSegment: {},
        grandTotalVerified: 0,
        totalVerifiedCount: 0,
      }
    );
  }, [overview]);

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
        r.name.toLowerCase().includes(q) ||
        r.email.toLowerCase().includes(q) ||
        r.phone.toLowerCase().includes(q) ||
        r.segment.toLowerCase().includes(q) ||
        (r.regId || '').toLowerCase().includes(q) ||
        (r.transactionId || '').toLowerCase().includes(q) ||
        (r.senderNumber || '').toLowerCase().includes(q)
      );
    });
  }, [overview, search, statusFilter, segmentFilter]);

  const handleVerify = async (reg: NafRegistration) => {
    setBusy(true);
    try {
      const res = await fetch(`/api/naf/admin/registrations/${reg.id}/verify`, {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify({ status: 'verified', source: 'Admin Payments' }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Could not verify payment.');
      await refreshData();
      onToast(
        'ok',
        `Verified ${reg.name} (${reg.segment})${
          json.ticket?.ticketId ? ` · Ticket: ${json.ticket.ticketId}` : ''
        }.`
      );
    } catch (err) {
      onToast('err', err instanceof Error ? err.message : 'Verification failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleRejectConfirm = async () => {
    if (!rejectTarget) return;
    setBusy(true);
    try {
      const res = await fetch(`/api/naf/admin/registrations/${rejectTarget.id}/verify`, {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify({
          status: 'rejected',
          rejectionReason: rejectReason.trim() || 'Transaction ID could not be verified.',
          source: 'Admin Payments',
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Could not reject payment.');
      setRejectTarget(null);
      setRejectReason('');
      await refreshData();
      onToast('ok', `Rejected ${rejectTarget.name} (${rejectTarget.segment}).`);
    } catch (err) {
      onToast('err', err instanceof Error ? err.message : 'Rejection failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteConfirm = async () => {
    if (!deleteTarget) return;
    setBusy(true);
    try {
      const res = await fetch(`/api/naf/admin/registrations/${deleteTarget.id}`, {
        method: 'DELETE',
        headers: authHeaders(),
      });
      if (!res.ok) throw new Error('Delete failed.');
      setDeleteTarget(null);
      await refreshData();
      onToast('ok', `Deleted ${deleteTarget.name} (${deleteTarget.segment}).`);
    } catch (err) {
      onToast('err', err instanceof Error ? err.message : 'Delete failed.');
    } finally {
      setBusy(false);
    }
  };

  const openEditModal = (r: NafRegistration) => {
    setEditDraft({
      id: r.id,
      name: r.name,
      phone: r.phone,
      institute: r.institute,
      className: r.className,
      amountPaid: String(typeof r.amountPaid === 'number' ? r.amountPaid : r.fee),
      paymentMethod: r.paymentMethod === 'bkash' || r.paymentMethod === 'nagad' ? r.paymentMethod : 'none',
      senderNumber: r.senderNumber || '',
      transactionId: r.transactionId || '',
      status: r.status,
      rejectionReason: r.rejectionReason || '',
    });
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
      if (!res.ok) throw new Error(json.error || 'Could not update record.');
      setEditDraft(null);
      await refreshData();
      onToast('ok', 'Participant & payment record updated.');
    } catch (err) {
      onToast('err', err instanceof Error ? err.message : 'Update failed.');
    } finally {
      setBusy(false);
    }
  };

  if (loading || !overview) {
    return (
      <div className="flex items-center justify-center py-16 text-sm text-[#A5BEB1]">
        <Loader2 className="mr-2 h-5 w-5 animate-spin text-[#FB923C]" />
        Loading payments...
      </div>
    );
  }

  const bySegmentEntries = Object.entries(paymentTotals.perSegment || {}).sort(
    (a, b) => b[1].verifiedAmount - a[1].verifiedAmount
  );

  return (
    <div className="space-y-6">
      {/* Verified Totals Header */}
      <div className="rounded-2xl border border-[#F5C563]/35 bg-[#081711] p-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#F5C563]/15 text-[#F5C563]">
              <Wallet className="h-5 w-5" />
            </div>
            <div>
              <h2 className="font-display text-lg font-bold text-white">Verified Payments</h2>
              <p className="text-xs text-[#A5BEB1]">
                {paymentTotals.totalVerifiedCount} verified registration(s) · Synced with Google Sheet
              </p>
            </div>
          </div>
          <div className="text-left sm:text-right">
            <p className="text-[10px] font-semibold uppercase tracking-wider text-[#F5C563]">
              Grand Total Verified
            </p>
            <p className="font-mono text-2xl font-extrabold text-white tabular-nums">
              {formatBdt(paymentTotals.grandTotalVerified)}
            </p>
          </div>
        </div>

        {/* Verified Total per Segment */}
        {bySegmentEntries.length > 0 && (
          <div className="mt-4 grid grid-cols-2 gap-2.5 border-t border-[#1C4736] pt-4 sm:grid-cols-3 lg:grid-cols-4">
            {bySegmentEntries.map(([slug, info]) => (
              <div
                key={slug}
                className="rounded-xl border border-[#1C4736] bg-[#0B1F17] px-3 py-2.5 text-xs"
              >
                <p className="truncate font-semibold text-[#C8DAD0]">{info.name}</p>
                <div className="mt-1 flex items-baseline justify-between gap-2">
                  <span className="font-mono text-sm font-bold text-[#F5C563] tabular-nums">
                    {formatBdt(info.verifiedAmount)}
                  </span>
                  <span className="text-[10px] text-[#8CA89A]">{info.verifiedCount} paid</span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Filters */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#8CA89A]" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search name, segment, Transaction ID, sender number..."
            className="min-h-[42px] w-full rounded-xl border border-[#1C4736] bg-[#081711] pl-9 pr-3 text-xs text-white focus:border-[#F97316] focus:outline-none"
          />
        </div>
        <select
          value={segmentFilter}
          onChange={(e) => setSegmentFilter(e.target.value)}
          className="min-h-[42px] rounded-xl border border-[#1C4736] bg-[#081711] px-3 text-xs text-white"
        >
          <option value="all">All Segments</option>
          {segmentItems.map((s) => (
            <option key={s.slug} value={s.slug}>
              {s.name}
            </option>
          ))}
        </select>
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
        <button
          type="button"
          onClick={() => void refreshData()}
          className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl border border-[#295E49] px-3.5 text-xs font-semibold text-[#C8DAD0] hover:text-white"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          <span>Refresh</span>
        </button>
      </div>

      {/* Payments Table */}
      {filteredRegs.length === 0 ? (
        <div className="rounded-2xl border border-[#1C4736] bg-[#081711] py-12 text-center text-sm text-[#8CA89A]">
          No payment submissions match your filter.
        </div>
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-[#1C4736]">
          <table className="w-full min-w-[920px] divide-y divide-[#1C4736] text-left text-xs">
            <thead className="bg-[#081711] text-[11px] uppercase tracking-wider text-[#A5BEB1]">
              <tr>
                <th className="px-3.5 py-3">Name</th>
                <th className="px-3.5 py-3">Segment</th>
                <th className="px-3.5 py-3">Amount</th>
                <th className="px-3.5 py-3">Method</th>
                <th className="px-3.5 py-3">Sender Number</th>
                <th className="px-3.5 py-3">Transaction ID</th>
                <th className="px-3.5 py-3">Time</th>
                <th className="px-3.5 py-3">Status</th>
                <th className="px-3.5 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1C4736]/70 bg-[#0B1F17]">
              {filteredRegs.map((r) => {
                const amount = typeof r.amountPaid === 'number' ? r.amountPaid : (r.fee ?? 0);
                return (
                  <tr key={r.id} className="hover:bg-[#102B20]">
                    <td className="px-3.5 py-3">
                      <p className="font-semibold text-white">{r.name}</p>
                      <p className="font-mono text-[10px] text-[#8CA89A]">{r.regId}</p>
                    </td>
                    <td className="px-3.5 py-3 text-[#FB923C]">{r.segment}</td>
                    <td className="px-3.5 py-3 font-mono font-bold text-white tabular-nums">
                      {amount > 0 ? formatBdt(amount) : 'Free'}
                    </td>
                    <td className="px-3.5 py-3">
                      {r.paymentMethod ? (
                        <span
                          className={`rounded-md px-2 py-0.5 text-[11px] font-bold ${
                            r.paymentMethod === 'bkash'
                              ? 'bg-pink-500/20 text-pink-200'
                              : 'bg-orange-500/20 text-orange-200'
                          }`}
                        >
                          {formatPaymentMethod(r.paymentMethod)}
                        </span>
                      ) : (
                        <span className="text-[#8CA89A]">—</span>
                      )}
                    </td>
                    <td className="px-3.5 py-3 font-mono text-[#DCE9E1]">
                      {r.senderNumber || '—'}
                    </td>
                    <td className="px-3.5 py-3 font-mono font-bold uppercase text-[#F5C563]">
                      {r.transactionId || '—'}
                    </td>
                    <td className="px-3.5 py-3 text-[11px] text-[#A5BEB1]">
                      {new Date(r.createdAt).toLocaleString()}
                    </td>
                    <td className="px-3.5 py-3">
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
                      {r.status === 'rejected' && r.rejectionReason && (
                        <p className="mt-1 max-w-[160px] text-[10px] text-red-200">
                          {r.rejectionReason}
                        </p>
                      )}
                    </td>
                    <td className="px-3.5 py-3">
                      <div className="flex flex-wrap justify-end gap-1.5">
                        {r.status !== 'verified' && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void handleVerify(r)}
                            className="inline-flex items-center gap-1 rounded-lg bg-emerald-600/90 px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-emerald-500"
                          >
                            <CheckCircle2 className="h-3 w-3" />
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
                            className="inline-flex items-center gap-1 rounded-lg border border-red-800/70 bg-red-950/50 px-2 py-1.5 text-[11px] font-semibold text-red-200 hover:bg-red-900"
                          >
                            <XCircle className="h-3 w-3" />
                            Reject
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => openEditModal(r)}
                          className="rounded-lg border border-[#295E49] p-1.5 text-[#C8DAD0] hover:border-[#F97316] hover:text-white"
                          aria-label={`Edit ${r.name}`}
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(r)}
                          className="rounded-lg border border-red-900/70 p-1.5 text-red-300 hover:bg-red-950/70"
                          aria-label={`Delete ${r.name}`}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Reject With Reason Modal */}
      {rejectTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md space-y-4 rounded-2xl border border-red-500/40 bg-[#0B1F17] p-6 shadow-2xl">
            <div className="flex items-start justify-between gap-2">
              <h3 className="font-display text-base font-bold text-white">
                Reject Payment — {rejectTarget.name}
              </h3>
              <button
                type="button"
                onClick={() => setRejectTarget(null)}
                className="text-[#8CA89A] hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="text-xs text-[#C8DAD0]">
              {rejectTarget.segment} · TrxID:{' '}
              <span className="font-mono font-bold text-[#F5C563]">
                {rejectTarget.transactionId || 'None'}
              </span>
            </p>
            <label className="block space-y-1.5">
              <span className="text-xs font-semibold text-red-200">
                Reason shown to participant *
              </span>
              <textarea
                rows={3}
                value={rejectReason}
                onChange={(e) => setRejectReason(e.target.value)}
                placeholder="e.g. Transaction ID not found in bKash statement. Please double-check and resubmit."
                className="w-full rounded-xl border border-[#1C4736] bg-[#081711] p-3 text-xs text-white focus:border-red-400 focus:outline-none"
              />
            </label>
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
                onClick={() => void handleRejectConfirm()}
                className="min-h-[40px] rounded-xl bg-red-600 px-4 text-xs font-bold text-white hover:bg-red-500 disabled:opacity-50"
              >
                Confirm Rejection
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Edit Participant & Payment Record Modal */}
      {editDraft && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <form
            onSubmit={handleSaveEdit}
            className="max-h-[90vh] w-full max-w-lg space-y-4 overflow-y-auto rounded-2xl border border-[#F5C563]/40 bg-[#0B1F17] p-6 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-base font-bold text-white">
                Edit Participant &amp; Payment Record
              </h3>
              <button
                type="button"
                onClick={() => setEditDraft(null)}
                className="text-[#8CA89A] hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <label className="space-y-1 text-xs sm:col-span-2">
                <span className="text-[#C8DAD0]">Full Name</span>
                <input
                  required
                  value={editDraft.name}
                  onChange={(e) => setEditDraft({ ...editDraft, name: e.target.value })}
                  className="min-h-[40px] w-full rounded-xl border border-[#1C4736] bg-[#081711] px-3 text-white"
                />
              </label>
              <label className="space-y-1 text-xs">
                <span className="text-[#C8DAD0]">Phone</span>
                <input
                  value={editDraft.phone}
                  onChange={(e) => setEditDraft({ ...editDraft, phone: e.target.value })}
                  className="min-h-[40px] w-full rounded-xl border border-[#1C4736] bg-[#081711] px-3 font-mono text-white"
                />
              </label>
              <label className="space-y-1 text-xs">
                <span className="text-[#C8DAD0]">Class / Batch</span>
                <input
                  value={editDraft.className}
                  onChange={(e) => setEditDraft({ ...editDraft, className: e.target.value })}
                  className="min-h-[40px] w-full rounded-xl border border-[#1C4736] bg-[#081711] px-3 text-white"
                />
              </label>
              <label className="space-y-1 text-xs sm:col-span-2">
                <span className="text-[#C8DAD0]">Institute</span>
                <input
                  value={editDraft.institute}
                  onChange={(e) => setEditDraft({ ...editDraft, institute: e.target.value })}
                  className="min-h-[40px] w-full rounded-xl border border-[#1C4736] bg-[#081711] px-3 text-white"
                />
              </label>
              <label className="space-y-1 text-xs">
                <span className="text-[#C8DAD0]">Amount (৳)</span>
                <input
                  type="number"
                  min={0}
                  value={editDraft.amountPaid}
                  onChange={(e) => setEditDraft({ ...editDraft, amountPaid: e.target.value })}
                  className="min-h-[40px] w-full rounded-xl border border-[#1C4736] bg-[#081711] px-3 font-mono text-white"
                />
              </label>
              <label className="space-y-1 text-xs">
                <span className="text-[#C8DAD0]">Payment Method</span>
                <select
                  value={editDraft.paymentMethod}
                  onChange={(e) =>
                    setEditDraft({
                      ...editDraft,
                      paymentMethod: e.target.value as EditDraft['paymentMethod'],
                    })
                  }
                  className="min-h-[40px] w-full rounded-xl border border-[#1C4736] bg-[#081711] px-3 text-white"
                >
                  <option value="none">None / Free</option>
                  <option value="bkash">bKash</option>
                  <option value="nagad">Nagad</option>
                </select>
              </label>
              <label className="space-y-1 text-xs">
                <span className="text-[#C8DAD0]">Sender Number</span>
                <input
                  value={editDraft.senderNumber}
                  onChange={(e) => setEditDraft({ ...editDraft, senderNumber: e.target.value })}
                  className="min-h-[40px] w-full rounded-xl border border-[#1C4736] bg-[#081711] px-3 font-mono text-white"
                />
              </label>
              <label className="space-y-1 text-xs">
                <span className="text-[#C8DAD0]">Transaction ID</span>
                <input
                  value={editDraft.transactionId}
                  onChange={(e) =>
                    setEditDraft({ ...editDraft, transactionId: e.target.value.toUpperCase() })
                  }
                  className="min-h-[40px] w-full rounded-xl border border-[#1C4736] bg-[#081711] px-3 font-mono uppercase text-white"
                />
              </label>
              <label className="space-y-1 text-xs sm:col-span-2">
                <span className="text-[#C8DAD0]">Status</span>
                <select
                  value={editDraft.status}
                  onChange={(e) =>
                    setEditDraft({
                      ...editDraft,
                      status: e.target.value as EditDraft['status'],
                    })
                  }
                  className="min-h-[40px] w-full rounded-xl border border-[#1C4736] bg-[#081711] px-3 text-white"
                >
                  <option value="pending">Pending</option>
                  <option value="verified">Verified</option>
                  <option value="rejected">Rejected</option>
                </select>
              </label>
              {editDraft.status === 'rejected' && (
                <label className="space-y-1 text-xs sm:col-span-2">
                  <span className="text-red-200">Rejection Reason</span>
                  <textarea
                    rows={2}
                    value={editDraft.rejectionReason}
                    onChange={(e) => setEditDraft({ ...editDraft, rejectionReason: e.target.value })}
                    className="w-full rounded-xl border border-red-500/40 bg-[#081711] p-2.5 text-white"
                  />
                </label>
              )}
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditDraft(null)}
                className="min-h-[40px] rounded-xl border border-[#295E49] px-4 text-xs font-semibold text-[#C8DAD0]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busy}
                className="min-h-[40px] rounded-xl bg-[#F97316] px-5 text-xs font-bold text-[#06120D] hover:bg-[#FB923C] disabled:opacity-50"
              >
                {busy ? 'Saving...' : 'Save Changes'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md space-y-4 rounded-2xl border border-red-500/40 bg-[#0B1F17] p-6 shadow-2xl">
            <div className="flex items-start gap-3">
              <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-red-400" />
              <div>
                <h3 className="font-display text-base font-bold text-white">
                  Delete Participant Record?
                </h3>
                <p className="mt-1 text-xs text-[#C8DAD0]">
                  Permanently delete <strong>{deleteTarget.name}</strong> ({deleteTarget.segment} ·{' '}
                  {deleteTarget.regId})? This action cannot be undone.
                </p>
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="min-h-[40px] rounded-xl border border-[#295E49] px-4 text-xs font-semibold text-[#C8DAD0]"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleDeleteConfirm()}
                className="min-h-[40px] rounded-xl bg-red-600 px-4 text-xs font-bold text-white hover:bg-red-500"
              >
                Delete
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
