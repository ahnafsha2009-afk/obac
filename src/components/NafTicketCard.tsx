import { useEffect, useState } from 'react';
import { Calendar, Download, MapPin, Printer, ShieldCheck } from 'lucide-react';
import QRCode from 'qrcode';
import type { NafPublicTicket } from '../types/naf';
import { downloadNafTicketPdf } from '../lib/nafTicketPdf';

interface NafTicketCardProps {
  ticket: NafPublicTicket;
  compact?: boolean;
}

export function NafTicketCard({ ticket, compact = false }: NafTicketCardProps) {
  const [qrUrl, setQrUrl] = useState('');
  const [busyPdf, setBusyPdf] = useState(false);

  useEffect(() => {
    let active = true;
    QRCode.toDataURL(ticket.qrPayload, {
      width: 360,
      margin: 1,
      color: { dark: '#2E0020', light: '#FFFFFF' },
    })
      .then((url) => {
        if (active) setQrUrl(url);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [ticket.qrPayload]);

  const handleDownload = async () => {
    setBusyPdf(true);
    try {
      await downloadNafTicketPdf(ticket);
    } finally {
      setBusyPdf(false);
    }
  };

  return (
    <div className="space-y-4">
      <div
        id="naf-printable-ticket"
        className="relative overflow-hidden rounded-3xl border-2 border-[#F5C563]/80 shadow-2xl shadow-black/60"
        style={{
          background: 'linear-gradient(135deg, #2E0020 0%, #4A0024 48%, #85062A 100%)',
        }}
      >
        {/* Subtle mountain ridge silhouette watermark */}
        <svg
          aria-hidden="true"
          viewBox="0 0 800 180"
          preserveAspectRatio="none"
          className="pointer-events-none absolute inset-x-0 bottom-0 h-32 w-full opacity-25"
        >
          <path d="M0 180 L0 120 L110 58 L210 112 L340 36 L470 110 L610 48 L720 105 L800 72 L800 180 Z" fill="#180010" />
        </svg>

        <div className={`relative z-10 grid grid-cols-1 ${compact ? '' : 'md:grid-cols-12'}`}>
          {/* Main Pass Area */}
          <div className={`p-6 sm:p-8 ${compact ? '' : 'md:col-span-8 md:border-r md:border-dashed md:border-[#F5C563]/50'}`}>
            <div className="flex items-center gap-3">
              <img
                src="/assets/aistudio/Untitled_Design__5__d1640177.png"
                alt="OBAC / NAF Emblem"
                className="h-11 w-11 shrink-0 object-contain drop-shadow-[0_0_12px_rgba(245,197,99,0.45)]"
              />
              <div>
                <p className="text-[11px] font-bold tracking-[0.2em] uppercase text-[#F5C563]">
                  {ticket.editionLabel}
                </p>
                <h2 className="font-display text-lg font-extrabold leading-tight text-white sm:text-2xl">
                  {ticket.title}
                </h2>
              </div>
            </div>

            <div className="mt-4 flex flex-wrap gap-x-5 gap-y-2 text-xs text-[#F5DCE4] sm:text-sm">
              <span className="inline-flex items-center gap-1.5">
                <Calendar className="h-4 w-4 text-[#F5C563]" />
                {ticket.dateLabel}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <MapPin className="h-4 w-4 text-[#F5C563]" />
                {ticket.venueLabel}
              </span>
            </div>

            <div className="mt-6 grid grid-cols-1 gap-4 rounded-2xl border border-[#F5C563]/25 bg-black/25 p-4 sm:grid-cols-2 sm:p-5">
              <div>
                <p className="text-[10px] font-semibold tracking-widest uppercase text-[#F5C563]">
                  Participant
                </p>
                <p className="mt-0.5 font-display text-base font-bold text-white sm:text-lg">
                  {ticket.name}
                </p>
              </div>
              <div>
                <p className="text-[10px] font-semibold tracking-widest uppercase text-[#F5C563]">
                  Ticket ID
                </p>
                <p className="mt-0.5 font-mono text-base font-bold tracking-wider text-[#FDE68A] tabular-nums sm:text-lg">
                  {ticket.ticketId}
                </p>
              </div>
              <div>
                <p className="text-[10px] font-semibold tracking-widest uppercase text-[#F5C563]">
                  Institute
                </p>
                <p className="mt-0.5 text-sm font-medium text-white">
                  {ticket.institute || '—'}
                </p>
              </div>
              <div className="sm:col-span-2">
                <p className="text-[10px] font-semibold tracking-widest uppercase text-[#F5C563]">
                  Verified Segments ({ticket.verifiedSegments?.length || 1})
                </p>
                {ticket.verifiedSegments && ticket.verifiedSegments.length > 0 ? (
                  <div className="mt-2 flex flex-wrap gap-2">
                    {ticket.verifiedSegments.map((seg) => (
                      <div
                        key={seg.regId || seg.slug || seg.name}
                        className="rounded-xl border border-[#F5C563]/35 bg-[#2E0020]/70 px-3 py-1.5 text-xs"
                      >
                        <span className="font-semibold text-white">{seg.name}</span>
                        <span className="ml-1.5 text-[11px] text-[#F5C563]">
                          {seg.category === 'outdoor' ? 'Outdoor' : 'Indoor'} ·{' '}
                          {seg.fee > 0 ? `৳${seg.fee}` : 'Free'}
                        </span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="mt-0.5 text-sm font-medium text-white">
                    {ticket.segment}
                  </p>
                )}
              </div>
            </div>

            <p className="mt-4 inline-flex items-center gap-1.5 text-[11px] font-medium text-[#F5C563]/90">
              <ShieldCheck className="h-3.5 w-3.5" />
              <span>Verified Unified Entry Pass · One Ticket for All Verified Segments (Day 1 &amp; Day 2)</span>
            </p>
          </div>

          {/* QR Stub Area */}
          <div
            className={`flex flex-col items-center justify-center border-t border-dashed border-[#F5C563]/50 bg-black/20 p-6 ${
              compact ? '' : 'md:col-span-4 md:border-t-0'
            }`}
          >
            <div className="rounded-2xl border-2 border-[#F5C563] bg-white p-2.5 shadow-lg">
              {qrUrl ? (
                <img src={qrUrl} alt="Ticket QR Code" className="h-40 w-40 object-contain" />
              ) : (
                <div className="flex h-40 w-40 items-center justify-center text-xs text-[#2E0020]">
                  Generating QR...
                </div>
              )}
            </div>
            <p className="mt-3 text-[11px] font-bold tracking-[0.18em] uppercase text-[#F5C563]">
              Scan At Gate
            </p>
            <p className="mt-1 font-mono text-xs font-semibold text-white tabular-nums">
              {ticket.ticketId}
            </p>
            <p className="mt-1 text-center text-[10px] text-[#F5DCE4]/80">
              Unique encrypted secret verified at entry
            </p>
          </div>
        </div>
      </div>

      {/* Action Buttons (hidden when printing) */}
      <div className="naf-no-print flex flex-wrap gap-3">
        <button
          type="button"
          disabled={busyPdf}
          onClick={handleDownload}
          className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#F5C563] via-[#E5A93C] to-[#D4912A] px-5 text-sm font-bold text-[#2E0020] shadow-lg shadow-black/40 transition-transform hover:scale-[1.02] active:scale-[0.98] disabled:opacity-60"
        >
          <Download className="h-4 w-4" />
          <span>{busyPdf ? 'Preparing PDF...' : 'Download PDF Ticket'}</span>
        </button>

        <button
          type="button"
          onClick={() => window.print()}
          className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-xl border border-[#F5C563]/60 bg-[#2E0020]/70 px-5 text-sm font-semibold text-white transition-colors hover:bg-[#4A0024]"
        >
          <Printer className="h-4 w-4 text-[#F5C563]" />
          <span>Print Ticket</span>
        </button>
      </div>
    </div>
  );
}
