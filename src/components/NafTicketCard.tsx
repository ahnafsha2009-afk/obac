import { useEffect, useState } from 'react';
import { Calendar, Check, Download, MapPin, Printer } from 'lucide-react';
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
      width: 480,
      margin: 1,
      errorCorrectionLevel: 'M',
      color: { dark: '#000000', light: '#FFFFFF' },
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

  const segments =
    ticket.verifiedSegments && ticket.verifiedSegments.length > 0
      ? ticket.verifiedSegments
      : ticket.segment
        ? [
            {
              name: ticket.segment,
              slug: 'default',
              category: ticket.segmentCategory || 'indoor',
              fee: ticket.fee || 0,
              regId: 'single',
            },
          ]
        : [];
  const totalFee = segments.reduce((sum, seg) => sum + (Number(seg.fee) || 0), 0);

  return (
    <div className="space-y-4">
      <div
        id="naf-printable-ticket"
        className="relative overflow-hidden rounded-xl border border-[#4C0B20] bg-[#FAF7F2] text-[#1F1418] shadow-xl shadow-black/40"
      >
        {/* Top continuous oxblood-burgundy header band with antique gold bottom rule */}
        <div
          className={`grid grid-cols-1 border-b-2 border-[#B89242] bg-[#4C0B20] text-[#F6E0AE] ${
            compact ? '' : 'md:grid-cols-12'
          }`}
        >
          <div
            className={`flex items-center justify-between gap-3 px-5 py-3.5 sm:px-6 ${
              compact ? '' : 'md:col-span-8 md:border-r md:border-dashed md:border-[#B89242]/50'
            }`}
          >
            <div className="flex min-w-0 items-center gap-3">
              <img
                src="/assets/aistudio/Untitled_Design__5__d1640177.png"
                alt="OBAC Emblem"
                className="h-10 w-10 shrink-0 object-contain"
              />
              <div className="min-w-0">
                <p className="truncate text-[11px] font-bold tracking-[0.14em] uppercase text-[#F6E0AE]">
                  Notre Dame College Adventure Club
                </p>
                <p className="text-[10px] tracking-[0.16em] uppercase text-[#DCC6A0]">
                  OBAC · Est. 1966 · Dhaka
                </p>
              </div>
            </div>
            <p className="hidden shrink-0 font-serif text-xs font-bold tracking-[0.12em] uppercase text-[#F6E0AE] sm:block">
              {ticket.editionLabel}
            </p>
          </div>

          <div
            className={`hidden flex-col items-center justify-center px-4 py-3.5 text-center ${
              compact ? '' : 'md:col-span-4 md:flex'
            }`}
          >
            <p className="text-[11px] font-bold tracking-[0.16em] uppercase text-[#F6E0AE]">
              Official Entry Stub
            </p>
            <p className="text-[10px] tracking-[0.14em] uppercase text-[#DCC6A0]">
              Admit One · Day 1 &amp; 2
            </p>
          </div>
        </div>

        {/* Pass Body + Perforated QR Stub */}
        <div className={`relative grid grid-cols-1 ${compact ? '' : 'md:grid-cols-12'}`}>
          {/* Subtle top & bottom punch notches along desktop perforation line */}
          {!compact && (
            <>
              <span
                aria-hidden="true"
                className="pointer-events-none absolute -top-2.5 left-2/3 z-10 hidden h-5 w-5 -translate-x-1/2 rounded-full border border-[#D6CCBE] bg-[#2E0020] md:block print:bg-white"
              />
              <span
                aria-hidden="true"
                className="pointer-events-none absolute -bottom-2.5 left-2/3 z-10 hidden h-5 w-5 -translate-x-1/2 rounded-full border border-[#4C0B20]/40 bg-[#2E0020] md:block print:bg-white"
              />
            </>
          )}

          {/* Main Pass Content */}
          <div
            className={`flex flex-col justify-between p-5 sm:p-6 ${
              compact ? '' : 'md:col-span-8 md:border-r md:border-dashed md:border-[#9C8A7C]'
            }`}
          >
            <div>
              <p className="text-[10px] font-bold tracking-[0.14em] uppercase text-[#7E6248] sm:hidden">
                {ticket.editionLabel}
              </p>
              <h2 className="font-serif text-xl font-bold leading-snug text-[#1F1418] sm:text-2xl">
                {ticket.title}
              </h2>

              {/* Clean horizontal metadata ribbon */}
              <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-1.5 border-y border-[#D6CCBE] py-2.5 text-xs text-[#2A1D22]">
                <span className="inline-flex items-center gap-1.5 font-medium">
                  <Calendar className="h-3.5 w-3.5 text-[#7E6248]" />
                  {ticket.dateLabel}
                </span>
                <span className="inline-flex items-center gap-1.5 font-medium">
                  <MapPin className="h-3.5 w-3.5 text-[#7E6248]" />
                  {ticket.venueLabel}
                </span>
                <span className="text-[#7E6248]">Day 1 &amp; Day 2</span>
              </div>

              {/* Structured Participant Grid */}
              <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-12 sm:items-start">
                <div className="sm:col-span-7">
                  <p className="text-[10px] font-bold tracking-[0.14em] uppercase text-[#7E6248]">
                    Participant Name
                  </p>
                  <p className="mt-0.5 font-serif text-lg font-bold text-[#1A1114]">
                    {ticket.name || '—'}
                  </p>
                </div>

                <div className="rounded-lg border border-[#4C0B20] bg-white px-3 py-2 text-center sm:col-span-5">
                  <p className="text-[9px] font-bold tracking-[0.16em] uppercase text-[#7E6248]">
                    Ticket ID
                  </p>
                  <p className="mt-0.5 font-mono text-base font-bold tracking-wider text-[#4C0B20] tabular-nums">
                    {ticket.ticketId}
                  </p>
                </div>

                <div className="border-t border-[#E4DCD0] pt-3 sm:col-span-7">
                  <p className="text-[10px] font-bold tracking-[0.14em] uppercase text-[#7E6248]">
                    Institution
                  </p>
                  <p className="mt-0.5 text-sm font-semibold text-[#261B1F]">
                    {ticket.institute || '—'}
                  </p>
                </div>

                <div className="border-t border-[#E4DCD0] pt-3 sm:col-span-5">
                  <p className="text-[10px] font-bold tracking-[0.14em] uppercase text-[#7E6248]">
                    Class / Batch
                  </p>
                  <p className="mt-0.5 text-sm font-semibold text-[#261B1F]">
                    {ticket.className || '—'}
                  </p>
                </div>
              </div>

              {/* Verified Segments */}
              <div className="mt-4 border-t border-[#E4DCD0] pt-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-[10px] font-bold tracking-[0.14em] uppercase text-[#4C0B20]">
                    Verified Segments ({segments.length})
                  </p>
                  <p className="text-[10px] font-bold tracking-[0.12em] uppercase text-[#7E6248] tabular-nums">
                    {totalFee > 0 ? `Total Paid: BDT ${totalFee}` : 'Fee: Free Pass'}
                  </p>
                </div>

                <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {segments.map((seg) => (
                    <div
                      key={seg.regId || seg.slug || seg.name}
                      className="flex items-center justify-between gap-3 rounded-md border border-[#D6CCBE] bg-white px-3 py-2 text-xs"
                    >
                      <span className="truncate font-semibold text-[#1F1418]">{seg.name}</span>
                      <span className="shrink-0 text-[11px] text-[#7E6248] tabular-nums">
                        {seg.category === 'outdoor' ? 'Outdoor' : 'Indoor'} ·{' '}
                        {seg.fee > 0 ? `BDT ${seg.fee}` : 'Free'}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-[#D6CCBE] pt-2.5 text-[10px] text-[#6D5F63]">
              <span>
                Present this pass (printed or on phone) with a valid institutional ID card at the gate. Non-transferable.
              </span>
              <span className="font-bold tracking-[0.12em] uppercase text-[#4C0B20]">
                Unified Official Pass
              </span>
            </div>
          </div>

          {/* Right Tear-Off QR Stub */}
          <div
            className={`flex flex-col items-center justify-center border-t border-dashed border-[#9C8A7C] bg-[#F2ECE2] p-5 text-center sm:p-6 ${
              compact ? '' : 'md:col-span-4 md:border-t-0'
            }`}
          >
            <p className="mb-2 text-[10px] font-bold tracking-[0.16em] uppercase text-[#4C0B20] md:hidden">
              Official Entry Stub
            </p>
            <div className="rounded-lg border border-[#4C0B20] bg-white p-2 shadow-sm">
              {qrUrl ? (
                <img src={qrUrl} alt="Ticket QR Code" className="h-36 w-36 object-contain sm:h-40 sm:w-40" />
              ) : (
                <div className="flex h-36 w-36 items-center justify-center text-xs text-[#4C0B20] sm:h-40 sm:w-40">
                  Generating QR...
                </div>
              )}
            </div>

            <p className="mt-3 font-mono text-sm font-bold tracking-wider text-[#1F1418] tabular-nums">
              {ticket.ticketId}
            </p>
            <p className="mt-0.5 text-[10px] font-bold tracking-[0.16em] uppercase text-[#7E6248]">
              Scan QR at Entry Gate
            </p>

            {/* Day 1 / Day 2 Entry Checkboxes */}
            <div className="mt-3.5 flex items-center justify-center gap-4 text-[11px] font-semibold text-[#2A1D22]">
              <span className="inline-flex items-center gap-1.5">
                <span
                  className={`flex h-4 w-4 items-center justify-center rounded border ${
                    ticket.day1EnteredAt
                      ? 'border-emerald-700 bg-emerald-50 text-emerald-700'
                      : 'border-[#7E6248] bg-white'
                  }`}
                >
                  {ticket.day1EnteredAt && <Check className="h-3 w-3 stroke-[3]" />}
                </span>
                DAY 1
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span
                  className={`flex h-4 w-4 items-center justify-center rounded border ${
                    ticket.day2EnteredAt
                      ? 'border-emerald-700 bg-emerald-50 text-emerald-700'
                      : 'border-[#7E6248] bg-white'
                  }`}
                >
                  {ticket.day2EnteredAt && <Check className="h-3 w-3 stroke-[3]" />}
                </span>
                DAY 2
              </span>
            </div>

            <p className="mt-3 text-[9px] tracking-[0.14em] uppercase text-[#6D5F63]">
              Notre Dame College · Dhaka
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
