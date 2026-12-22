import { jsPDF } from 'jspdf';
import QRCode from 'qrcode';
import type { NafPublicTicket } from '../types/naf';

export async function downloadNafTicketPdf(ticket: NafPublicTicket): Promise<void> {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: [210, 105] });

  // Deep maroon-to-crimson layered background bands
  doc.setFillColor(46, 0, 32);
  doc.rect(0, 0, 210, 105, 'F');
  doc.setFillColor(74, 0, 36);
  doc.rect(0, 0, 150, 105, 'F');
  doc.setFillColor(133, 6, 42);
  doc.triangle(0, 105, 165, 105, 115, 0, 'F');

  // Subtle mountain ridge silhouette at bottom
  doc.setFillColor(34, 0, 22);
  doc.triangle(0, 105, 38, 76, 80, 105, 'F');
  doc.triangle(48, 105, 92, 72, 138, 105, 'F');

  // Golden border frame
  doc.setDrawColor(245, 197, 99);
  doc.setLineWidth(0.9);
  doc.roundedRect(5, 5, 200, 95, 5, 5, 'S');
  doc.setLineWidth(0.3);
  doc.roundedRect(7.5, 7.5, 195, 90, 4, 4, 'S');

  // Vertical dashed divider separating QR stub
  doc.setDrawColor(245, 197, 99);
  doc.setLineDashPattern([2, 2], 0);
  doc.line(146, 10, 146, 95);
  doc.setLineDashPattern([], 0);

  // Edition & Festival Title
  doc.setTextColor(245, 197, 99);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.text(ticket.editionLabel.toUpperCase(), 14, 18);

  doc.setTextColor(255, 255, 255);
  doc.setFontSize(17);
  doc.text(ticket.title, 14, 27, { maxWidth: 124 });

  doc.setTextColor(245, 220, 228);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.text(`${ticket.dateLabel}  •  ${ticket.venueLabel}`, 14, 40);

  // Participant Details
  const drawField = (label: string, val: string, x: number, y: number, maxW = 60) => {
    doc.setTextColor(245, 197, 99);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7);
    doc.text(label.toUpperCase(), x, y);
    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.text(val || '—', x, y + 5.5, { maxWidth: maxW });
  };

  drawField('Participant', ticket.name, 14, 51, 72);
  drawField('Ticket ID', ticket.ticketId, 92, 51, 48);
  drawField('Institute', ticket.institute, 14, 66, 72);
  const verifiedList =
    ticket.verifiedSegments && ticket.verifiedSegments.length > 0
      ? ticket.verifiedSegments.map((s) => `${s.name} (BDT ${s.fee})`).join(', ')
      : ticket.segment;
  drawField(
    `Verified Segments (${ticket.verifiedSegments?.length || 1})`,
    verifiedList,
    14,
    80,
    126
  );

  doc.setTextColor(245, 197, 99);
  doc.setFontSize(7);
  doc.setFont('helvetica', 'normal');
  doc.text('UNIFIED OFFICIAL ENTRY PASS • NDCAC (NOTRE DAME COLLEGE ADVENTURE CLUB)', 14, 96);

  // Right QR Stub
  const qrDataUrl = await QRCode.toDataURL(ticket.qrPayload, {
    width: 400,
    margin: 1,
    color: { dark: '#2E0020', light: '#FFFFFF' },
  });
  doc.setFillColor(255, 255, 255);
  doc.roundedRect(156, 20, 40, 40, 3, 3, 'F');
  doc.addImage(qrDataUrl, 'PNG', 158, 22, 36, 36);

  doc.setTextColor(245, 197, 99);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.text('SCAN AT GATE', 176, 68, { align: 'center' });

  doc.setTextColor(255, 255, 255);
  doc.setFont('courier', 'bold');
  doc.setFontSize(9.5);
  doc.text(ticket.ticketId, 176, 75, { align: 'center' });

  doc.setTextColor(245, 220, 228);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6.5);
  doc.text('Valid for Day 1 & Day 2\nNon-transferable pass', 176, 83, { align: 'center' });

  doc.save(`${ticket.ticketId}-NAF2027-Ticket.pdf`);
}
