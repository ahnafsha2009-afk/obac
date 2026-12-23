import { useState } from 'react';
import {
  Check,
  Copy,
  KeyRound,
  Plus,
  RotateCcw,
  ShieldOff,
  X,
} from 'lucide-react';
import type { DemoAccessCode } from '../lib/scannerStore';

interface ScannerAdminDrawerProps {
  open: boolean;
  onClose: () => void;
  codes: DemoAccessCode[];
  activeCode?: string;
  onGenerateCode: (label: string) => void;
  onRevokeCode: (code: string) => void;
  onRestoreCode: (code: string) => void;
  onResetDemoData: () => void;
  onQuickUseCode?: (code: string) => void;
}

export function ScannerAdminDrawer({
  open,
  onClose,
  codes,
  activeCode,
  onGenerateCode,
  onRevokeCode,
  onRestoreCode,
  onResetDemoData,
  onQuickUseCode,
}: ScannerAdminDrawerProps) {
  const [newLabel, setNewLabel] = useState('');
  const [copiedCode, setCopiedCode] = useState<string | null>(null);
  const [resetDone, setResetDone] = useState(false);

  if (!open) return null;

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    onGenerateCode(newLabel.trim() || 'Gate Volunteer');
    setNewLabel('');
  };

  const handleCopy = async (code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedCode(code);
      window.setTimeout(() => setCopiedCode((prev) => (prev === code ? null : prev)), 1800);
    } catch {
      setCopiedCode(null);
    }
  };

  const handleReset = () => {
    onResetDemoData();
    setResetDone(true);
    window.setTimeout(() => setResetDone(false), 2000);
  };

  return (
    <div className="rounded-2xl border border-[#c9a25f] bg-[#fffaf2] text-[#1f1a1b] shadow-lg shadow-[#581824]/10">
      <div className="flex items-center justify-between gap-3 border-b border-[#e5d9c5] px-5 py-3.5">
        <div className="flex items-center gap-2.5 min-w-0">
          <KeyRound className="h-4 w-4 shrink-0 text-[#581824]" />
          <h3 className="truncate font-serif text-base font-bold text-[#581824]">
            Admin &amp; Demo Code Manager
          </h3>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close Admin Panel"
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-[#dfd2bc] text-[#581824] transition-colors hover:bg-[#f3ece0]"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="space-y-4 p-5">
        <p className="text-xs leading-relaxed text-[#57494b]">
          Generate local access codes for testing, copy them for volunteers, or revoke them immediately.
          All demo codes and scan records are saved in this browser&apos;s storage.
        </p>

        {/* Generate New Code Form */}
        <form onSubmit={handleCreate} className="flex flex-col gap-2 sm:flex-row">
          <input
            type="text"
            value={newLabel}
            onChange={(e) => setNewLabel(e.target.value)}
            placeholder="Label (e.g., East Gate Desk)"
            className="min-h-[44px] flex-1 rounded-xl border border-[#d6c7ae] bg-white px-3.5 text-sm text-[#1f1a1b] placeholder:text-[#8c7d78] focus:border-[#581824] focus:outline-none"
          />
          <button
            type="submit"
            className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-1.5 rounded-xl bg-[#581824] px-4 text-sm font-semibold text-[#fffaf2] transition-colors hover:bg-[#43111a] whitespace-nowrap"
          >
            <Plus className="h-4 w-4 text-[#c9a25f]" />
            <span>Generate Code</span>
          </button>
        </form>

        {/* Codes List */}
        <div className="divide-y divide-[#ebe1d1] overflow-hidden rounded-xl border border-[#dfd2bc] bg-white">
          {codes.map((item) => {
            const isRevoked = item.status === 'revoked';
            const isCurrent = activeCode && activeCode.toUpperCase() === item.code.toUpperCase();
            return (
              <div
                key={item.code}
                className="flex flex-wrap items-center justify-between gap-3 px-3.5 py-3"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                    <span
                      className={`font-mono text-sm font-bold tracking-wider tabular-nums ${
                        isRevoked ? 'text-[#8c7d78] line-through' : 'text-[#581824]'
                      }`}
                    >
                      {item.code}
                    </span>
                    <span className="text-[11px] font-medium text-[#756256]">
                      · {isRevoked ? 'Revoked' : isCurrent ? 'Active Session' : item.isDefault ? 'Default Demo' : 'Active'}
                    </span>
                  </div>
                  <p className="truncate text-xs text-[#695a5c]">{item.label}</p>
                </div>

                <div className="flex shrink-0 items-center gap-1.5">
                  {onQuickUseCode && !isRevoked && (
                    <button
                      type="button"
                      onClick={() => onQuickUseCode(item.code)}
                      className="min-h-[38px] rounded-lg border border-[#c9a25f] bg-[#fffaf2] px-2.5 text-xs font-semibold text-[#581824] transition-colors hover:bg-[#f3ece0] whitespace-nowrap"
                    >
                      Use
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => void handleCopy(item.code)}
                    aria-label={`Copy ${item.code}`}
                    className="inline-flex min-h-[38px] items-center gap-1 rounded-lg border border-[#dfd2bc] bg-white px-2.5 text-xs font-semibold text-[#1f1a1b] transition-colors hover:bg-[#f3ece0] whitespace-nowrap"
                  >
                    {copiedCode === item.code ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-[#156f42]" />
                        <span>Copied</span>
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5 text-[#756256]" />
                        <span>Copy</span>
                      </>
                    )}
                  </button>

                  {isRevoked ? (
                    <button
                      type="button"
                      onClick={() => onRestoreCode(item.code)}
                      className="inline-flex min-h-[38px] items-center gap-1 rounded-lg border border-[#156f42]/40 bg-[#eef8f2] px-2.5 text-xs font-semibold text-[#156f42] transition-colors hover:bg-[#dff2e6] whitespace-nowrap"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      <span>Restore</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => onRevokeCode(item.code)}
                      className="inline-flex min-h-[38px] items-center gap-1 rounded-lg border border-[#a31d2d]/35 bg-[#fdf2f3] px-2.5 text-xs font-semibold text-[#a31d2d] transition-colors hover:bg-[#fae3e6] whitespace-nowrap"
                    >
                      <ShieldOff className="h-3.5 w-3.5" />
                      <span>Revoke</span>
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {/* Reset Demo Data */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#e5d9c5] pt-3">
          <span className="text-xs text-[#695a5c]">
            Reset TKT-1001, TKT-1002, TKT-1003 &amp; scan history
          </span>
          <button
            type="button"
            onClick={handleReset}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-[#d6c7ae] bg-white px-3 text-xs font-semibold text-[#581824] transition-colors hover:bg-[#f3ece0] whitespace-nowrap"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>{resetDone ? 'Demo Data Reset' : 'Reset Demo Data'}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
