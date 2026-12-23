import { jsPDF } from 'jspdf';
import QRCode from 'qrcode';
import type { NafPublicTicket } from '../types/naf';

const CLUB_EMBLEM_URL = '/assets/aistudio/Untitled_Design__5__d1640177.png';

async function loadEmblemDataUrl(): Promise<{ dataUrl: string; ratio: number } | null> {
  if (typeof window === 'undefined' || typeof document === 'undefined') return null;
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    const timer = window.setTimeout(() => resolve(null), 3000);
    img.onload = () => {
      window.clearTimeout(timer);
      try {
        const w = img.naturalWidth || 256;
        const h = img.naturalHeight || 256;
        const maxSide = 240;
        const scale = Math.min(1, maxSide / Math.max(w, h));
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(w * scale));
        canvas.height = Math.max(1, Math.round(h * scale));
        const ctx = canvas.getContext('2d');
        if (!ctx) return resolve(null);
        // Flatten onto the exact oxblood-burgundy header color so we can embed crisp lightweight JPEG
        ctx.fillStyle = '#4C0B20';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve({ dataUrl: canvas.toDataURL('image/jpeg', 0.92), ratio: w / h });
      } catch {
        resolve(null);
      }
    };
    img.onerror = () => {
      window.clearTimeout(timer);
      resolve(null);
    };
    img.src = CLUB_EMBLEM_URL;
  });
}

function truncateText(doc: jsPDF, text: string, maxWidth: number): string {
  if (!text) return '—';
  if (doc.getTextWidth(text) <= maxWidth) return text;
  let trimmed = text;
  while (trimmed.length > 1 && doc.getTextWidth(`${trimmed}…`) > maxWidth) {
    trimmed = trimmed.slice(0, -1);
  }
  return `${trimmed.trimEnd()}…`;
}

export async function downloadNafTicketPdf(ticket: NafPublicTicket): Promise<void> {
  // Archival landscape festival pass: 220 x 98 mm (prints crisply on A4 / Letter)
  const PAGE_W = 220;
  const PAGE_H = 98;
  const M = 4;
  const CARD_X = M;
  const CARD_Y = M;
  const CARD_W = PAGE_W - M * 2; // 212
  const CARD_H = PAGE_H - M * 2; // 90
  const STUB_X = 154;
  const STUB_W = CARD_X + CARD_W - STUB_X; // 62
  const MAIN_W = STUB_X - CARD_X; // 150
  const HEADER_H = 18;
  const NOTCH_R = 3.2;

  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: [PAGE_W, PAGE_H] });

  // Clean white printable sheet outer margin
  doc.setFillColor(255, 255, 255);
  doc.rect(0, 0, PAGE_W, PAGE_H, 'F');

  // Subtle dashed outer trim guide for scissors (light warm gray)
  doc.setDrawColor(214, 206, 196);
  doc.setLineWidth(0.18);
  doc.setLineDashPattern([1.2, 1.5], 0);
  doc.rect(1.5, 1.5, PAGE_W - 3, PAGE_H - 3, 'S');
  doc.setLineDashPattern([], 0);

  // Main pass ivory paper body
  doc.setFillColor(250, 247, 242);
  doc.roundedRect(CARD_X, CARD_Y, CARD_W, CARD_H, 2.5, 2.5, 'F');

  // Slightly deeper linen-cream background on the tear-off QR stub
  doc.setFillColor(242, 236, 226);
  doc.roundedRect(STUB_X, CARD_Y, STUB_W, CARD_H, 2.5, 2.5, 'F');
  doc.rect(STUB_X, CARD_Y, 4, CARD_H, 'F'); // square off left edge of stub

  // Continuous deep oxblood-burgundy top header band across main pass & stub
  doc.setFillColor(76, 11, 32);
  doc.roundedRect(CARD_X, CARD_Y, CARD_W, HEADER_H, 2.5, 2.5, 'F');
  doc.rect(CARD_X, CARD_Y + HEADER_H - 4, CARD_W, 4, 'F'); // square bottom edge of header

  // Antique gold rule under header band
  doc.setDrawColor(184, 146, 66);
  doc.setLineWidth(0.65);
  doc.line(CARD_X, CARD_Y + HEADER_H, CARD_X + CARD_W, CARD_Y + HEADER_H);

  // Outer burgundy frame + subtle inner gold hairline
  doc.setDrawColor(76, 11, 32);
  doc.setLineWidth(0.55);
  doc.roundedRect(CARD_X, CARD_Y, CARD_W, CARD_H, 2.5, 2.5, 'S');

  doc.setDrawColor(184, 146, 66);
  doc.setLineWidth(0.2);
  doc.roundedRect(CARD_X + 1.4, CARD_Y + 1.4, CARD_W - 2.8, CARD_H - 2.8, 1.6, 1.6, 'S');

  // Perforated tear-off divider line between pass and QR stub
  doc.setDrawColor(156, 138, 124);
  doc.setLineWidth(0.32);
  doc.setLineDashPattern([1.5, 1.5], 0);
  doc.line(STUB_X, CARD_Y + HEADER_H + 3.2, STUB_X, CARD_Y + CARD_H - 3.2);
  doc.setLineDashPattern([], 0);

  // Header content: Main pass side
  const [emblem, qrDataUrl] = await Promise.all([
    loadEmblemDataUrl(),
    QRCode.toDataURL(ticket.qrPayload, {
      width: 600,
      margin: 1,
      errorCorrectionLevel: 'M',
      color: { dark: '#000000', light: '#FFFFFF' },
    }),
  ]);

  let brandTextX = CARD_X + 7;
  if (emblem) {
    const embH = 12;
    const embW = embH * emblem.ratio;
    const embY = CARD_Y + (HEADER_H - embH) / 2;
    doc.addImage(emblem.dataUrl, 'JPEG', CARD_X + 6.5, embY, embW, embH, undefined, 'FAST');
    brandTextX = CARD_X + 6.5 + embW + 3.2;
  }

  doc.setTextColor(246, 224, 174);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.4);
  doc.text('NOTRE DAME COLLEGE ADVENTURE CLUB', brandTextX, CARD_Y + 8.3);

  doc.setTextColor(220, 198, 160);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(5.9);
  doc.text('OBAC  ·  EST. 1966  ·  DHAKA, BANGLADESH', brandTextX, CARD_Y + 12.1);

  // Edition label right-aligned on header (clean editorial typography, no pill)
  doc.setTextColor(246, 224, 174);
  doc.setFont('times', 'bold');
  doc.setFontSize(8.2);
  doc.text(ticket.editionLabel.toUpperCase(), STUB_X - 6.5, CARD_Y + 10.6, { align: 'right' });

  // Stub header text
  doc.setTextColor(246, 224, 174);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.8);
  doc.text('OFFICIAL ENTRY STUB', STUB_X + STUB_W / 2, CARD_Y + 8.3, { align: 'center' });

  doc.setTextColor(220, 198, 160);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(5.6);
  doc.text('ADMIT ONE  ·  DAY 1 & 2', STUB_X + STUB_W / 2, CARD_Y + 12.1, { align: 'center' });

  // Main Pass Title (Editorial Serif)
  const CONTENT_X = CARD_X + 7;
  const CONTENT_R = STUB_X - 6.5;
  const CONTENT_W = CONTENT_R - CONTENT_X;

  doc.setTextColor(31, 20, 24);
  doc.setFont('times', 'bold');
  doc.setFontSize(17.5);
  const titleLines = doc.splitTextToSize(ticket.title || 'National Adventure Festival', CONTENT_W);
  const shownTitle = titleLines.slice(0, 2);
  doc.text(shownTitle, CONTENT_X, 30.8);

  const titleBottomY = shownTitle.length > 1 ? 37.5 : 33.8;

  // Clean Horizontal Metadata Ribbon (Dates / Venue / Admission)
  const ribbonTop = Math.max(36.5, titleBottomY + 1.5);
  const ribbonH = 9.2;
  doc.setDrawColor(214, 204, 190);
  doc.setLineWidth(0.25);
  doc.line(CONTENT_X, ribbonTop, CONTENT_R, ribbonTop);
  doc.line(CONTENT_X, ribbonTop + ribbonH, CONTENT_R, ribbonTop + ribbonH);

  const metaCols = [
    { label: 'DATES', value: ticket.dateLabel || 'TBA', x: CONTENT_X, w: 41 },
    { label: 'VENUE', value: ticket.venueLabel || 'Notre Dame College, Dhaka', x: CONTENT_X + 44, w: 62 },
    { label: 'ADMISSION', value: 'Day 1 & Day 2', x: CONTENT_X + 109, w: 28 },
  ];

  metaCols.forEach((col, i) => {
    if (i > 0) {
      doc.setDrawColor(222, 212, 198);
      doc.setLineWidth(0.2);
      doc.line(col.x - 2.2, ribbonTop + 1.8, col.x - 2.2, ribbonTop + ribbonH - 1.8);
    }
    doc.setTextColor(126, 98, 72);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(5.3);
    doc.text(col.label, col.x, ribbonTop + 3.4);

    doc.setTextColor(42, 29, 34);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.6);
    doc.text(truncateText(doc, col.value, col.w), col.x, ribbonTop + 7.2);
  });

  // Participant Details Grid (Structured accession layout)
  const gridTop = ribbonTop + ribbonH + 3.6;
  const colRightX = CONTENT_X + 82;

  // Row 1: Participant Name + Ticket ID badge box
  doc.setTextColor(126, 98, 72);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(5.5);
  doc.text('PARTICIPANT NAME', CONTENT_X, gridTop + 2);

  doc.setTextColor(26, 17, 20);
  doc.setFont('times', 'bold');
  doc.setFontSize(12.2);
  doc.text(truncateText(doc, ticket.name || '—', 77), CONTENT_X, gridTop + 7.2);

  // Crisp bordered Ticket ID box (clean institutional numbering)
  const idBoxW = CONTENT_R - colRightX;
  doc.setFillColor(255, 255, 255);
  doc.setDrawColor(76, 11, 32);
  doc.setLineWidth(0.32);
  doc.roundedRect(colRightX, gridTop + 0.4, idBoxW, 9.2, 1.2, 1.2, 'FD');

  doc.setTextColor(126, 98, 72);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(4.9);
  doc.text('TICKET ID', colRightX + idBoxW / 2, gridTop + 3.1, { align: 'center' });

  doc.setTextColor(76, 11, 32);
  doc.setFont('courier', 'bold');
  doc.setFontSize(10.2);
  doc.text(ticket.ticketId, colRightX + idBoxW / 2, gridTop + 7.7, { align: 'center' });

  // Row 2: Institute + Class / Batch
  const row2Y = gridTop + 12.2;
  doc.setDrawColor(228, 220, 208);
  doc.setLineWidth(0.2);
  doc.line(CONTENT_X, row2Y - 1.2, CONTENT_R, row2Y - 1.2);

  doc.setTextColor(126, 98, 72);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(5.4);
  doc.text('INSTITUTION', CONTENT_X, row2Y + 1.8);

  doc.setTextColor(38, 27, 31);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.8);
  doc.text(truncateText(doc, ticket.institute || '—', 77), CONTENT_X, row2Y + 6.1);

  doc.setTextColor(126, 98, 72);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(5.4);
  doc.text('CLASS / BATCH', colRightX, row2Y + 1.8);

  doc.setTextColor(38, 27, 31);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.8);
  doc.text(truncateText(doc, ticket.className || '—', idBoxW), colRightX, row2Y + 6.1);

  // Verified Segments Block
  const segList =
    ticket.verifiedSegments && ticket.verifiedSegments.length > 0
      ? ticket.verifiedSegments
      : ticket.segment
        ? [{ name: ticket.segment, slug: 'default', category: ticket.segmentCategory || 'indoor', fee: ticket.fee || 0, regId: '' }]
        : [];
  const totalFee = segList.reduce((acc, s) => acc + (Number(s.fee) || 0), 0);

  const segTop = row2Y + 8.6;
  doc.setDrawColor(228, 220, 208);
  doc.setLineWidth(0.2);
  doc.line(CONTENT_X, segTop, CONTENT_R, segTop);

  doc.setTextColor(76, 11, 32);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(5.4);
  doc.text(`VERIFIED SEGMENTS (${segList.length})`, CONTENT_X, segTop + 3.4);

  doc.setTextColor(126, 98, 72);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(5.4);
  doc.text(
    totalFee > 0 ? `TOTAL PAID: BDT ${totalFee}` : 'FEE: FREE PASS',
    CONTENT_R,
    segTop + 3.4,
    { align: 'right' }
  );

  // Render clean bordered segment cards (adapts cleanly from 1 to 6+ segments)
  const segAreaY = segTop + 5.0;
  const maxFooterClearY = CARD_Y + CARD_H - 9.2;
  const availH = Math.max(7, maxFooterClearY - segAreaY);

  if (segList.length <= 2) {
    const gap = 3;
    const cardW = segList.length === 2 ? (CONTENT_W - gap) / 2 : CONTENT_W;
    const boxH = Math.min(8.2, availH);
    segList.forEach((seg, idx) => {
      const bx = CONTENT_X + idx * (cardW + gap);
      doc.setFillColor(255, 255, 255);
      doc.setDrawColor(214, 204, 190);
      doc.setLineWidth(0.25);
      doc.roundedRect(bx, segAreaY, cardW, boxH, 1.0, 1.0, 'FD');

      doc.setTextColor(31, 20, 24);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.8);
      const rightLabel = `${seg.category === 'outdoor' ? 'Outdoor' : 'Indoor'} · ${seg.fee > 0 ? `BDT ${seg.fee}` : 'Free'}`;
      doc.setFontSize(6.2);
      const rightW = doc.getTextWidth(rightLabel);
      doc.setFontSize(7.8);
      doc.text(truncateText(doc, seg.name, cardW - rightW - 8), bx + 2.8, segAreaY + boxH * 0.63);

      doc.setTextColor(126, 98, 72);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(6.2);
      doc.text(rightLabel, bx + cardW - 2.8, segAreaY + boxH * 0.63, { align: 'right' });
    });
  } else {
    const summaryText = segList
      .map((s) => `${s.name} (${s.fee > 0 ? `BDT ${s.fee}` : 'Free'})`)
      .join('   ·   ');
    doc.setFillColor(255, 255, 255);
    doc.setDrawColor(214, 204, 190);
    doc.setLineWidth(0.25);
    doc.roundedRect(CONTENT_X, segAreaY, CONTENT_W, availH, 1.0, 1.0, 'FD');
    doc.setTextColor(31, 20, 24);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.8);
    doc.text(summaryText, CONTENT_X + 2.6, segAreaY + 4.0, { maxWidth: CONTENT_W - 5.2 });
  }

  // Bottom fine-print strip on main pass
  const footerLineY = CARD_Y + CARD_H - 7.0;
  doc.setDrawColor(214, 204, 190);
  doc.setLineWidth(0.22);
  doc.line(CONTENT_X, footerLineY, CONTENT_R, footerLineY);

  doc.setTextColor(109, 95, 99);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(5.3);
  doc.text(
    'Present this pass (printed or on phone) with a valid institutional ID card at the gate. Non-transferable.',
    CONTENT_X,
    footerLineY + 3.6
  );

  doc.setTextColor(76, 11, 32);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(5.2);
  doc.text('UNIFIED OFFICIAL PASS', CONTENT_R, footerLineY + 3.6, { align: 'right' });

  // === RIGHT TEAR-OFF QR STUB ===
  const stubCenterX = STUB_X + STUB_W / 2;

  // High-contrast pure black-on-white QR frame (optimal for phone camera scanning)
  const qrFrameSize = 42;
  const qrFrameX = stubCenterX - qrFrameSize / 2;
  const qrFrameY = CARD_Y + HEADER_H + 5.2;

  doc.setFillColor(255, 255, 255);
  doc.setDrawColor(76, 11, 32);
  doc.setLineWidth(0.35);
  doc.roundedRect(qrFrameX, qrFrameY, qrFrameSize, qrFrameSize, 1.5, 1.5, 'FD');

  doc.addImage(
    qrDataUrl,
    'PNG',
    qrFrameX + 2.0,
    qrFrameY + 2.0,
    qrFrameSize - 4.0,
    qrFrameSize - 4.0,
    undefined,
    'FAST'
  );

  // Ticket ID directly underneath QR
  const stubIdY = qrFrameY + qrFrameSize + 5.2;
  doc.setTextColor(31, 20, 24);
  doc.setFont('courier', 'bold');
  doc.setFontSize(9.5);
  doc.text(ticket.ticketId, stubCenterX, stubIdY, { align: 'center' });

  doc.setTextColor(126, 98, 72);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(5.2);
  doc.text('SCAN QR AT ENTRY GATE', stubCenterX, stubIdY + 3.6, { align: 'center' });

  // Manual Day 1 / Day 2 check-in boxes (reflects confirmed status if re-downloaded)
  const boxRowY = stubIdY + 6.4;
  const drawCheckBox = (label: string, checked: boolean, x: number) => {
    doc.setFillColor(checked ? 236 : 255, checked ? 250 : 255, checked ? 242 : 255);
    doc.setDrawColor(checked ? 22 : 126, checked ? 115 : 98, checked ? 71 : 72);
    doc.setLineWidth(0.28);
    doc.roundedRect(x, boxRowY, 3.6, 3.6, 0.5, 0.5, 'FD');
    if (checked) {
      doc.setDrawColor(22, 115, 71);
      doc.setLineWidth(0.5);
      doc.line(x + 0.8, boxRowY + 1.9, x + 1.5, boxRowY + 2.7);
      doc.line(x + 1.5, boxRowY + 2.7, x + 2.9, boxRowY + 0.9);
    }
    doc.setTextColor(42, 29, 34);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.2);
    doc.text(label, x + 4.9, boxRowY + 2.7);
  };

  drawCheckBox('DAY 1', Boolean(ticket.day1EnteredAt), stubCenterX - 18.5);
  drawCheckBox('DAY 2', Boolean(ticket.day2EnteredAt), stubCenterX + 3.0);

  // Subtle club footer line on stub
  doc.setTextColor(109, 95, 99);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(5.0);
  doc.text('NOTRE DAME COLLEGE · DHAKA', stubCenterX, CARD_Y + CARD_H - 3.4, { align: 'center' });

  // Die-cut semi-circular punch notches at top & bottom of perforation (drawn last so they stay crisp white)
  doc.setFillColor(255, 255, 255);
  doc.setDrawColor(76, 11, 32);
  doc.setLineWidth(0.45);
  // Top notch
  doc.circle(STUB_X, CARD_Y, NOTCH_R, 'FD');
  // Bottom notch
  doc.circle(STUB_X, CARD_Y + CARD_H, NOTCH_R, 'FD');

  // Clean outer white mask over the exterior halves of the punch notches so only the inner semicircle cuts into the ticket
  doc.setFillColor(255, 255, 255);
  doc.rect(STUB_X - NOTCH_R - 0.6, 0, NOTCH_R * 2 + 1.2, CARD_Y - 0.1, 'F');
  doc.rect(STUB_X - NOTCH_R - 0.6, CARD_Y + CARD_H + 0.1, NOTCH_R * 2 + 1.2, PAGE_H - (CARD_Y + CARD_H), 'F');

  // Restore scissor trim guide line across notch mask if overlapped
  doc.setDrawColor(214, 206, 196);
  doc.setLineWidth(0.18);
  doc.setLineDashPattern([1.2, 1.5], 0);
  doc.line(STUB_X - NOTCH_R - 1, 1.5, STUB_X + NOTCH_R + 1, 1.5);
  doc.line(STUB_X - NOTCH_R - 1, PAGE_H - 1.5, STUB_X + NOTCH_R + 1, PAGE_H - 1.5);
  doc.setLineDashPattern([], 0);

  doc.save(`${ticket.ticketId}-NAF2027-Ticket.pdf`);
}
