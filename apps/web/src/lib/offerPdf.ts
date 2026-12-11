import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import type { Offer } from '../types';
import { dateOnly, INSTALLMENT_KIND, money, number, OFFER_STATUS } from './format';

const PROJECT_NAME = import.meta.env.VITE_PROJECT_NAME ?? 'Proyecto Realand';
const COMPANY_NAME = import.meta.env.VITE_COMPANY_NAME ?? 'Realand CRM Lite';

// jsPDF core fonts only cover WinAnsi; keep PDF text to plain Latin-1 characters.
function alignHeadRight(column: number) {
  return (d: { section: string; column: { index: number }; cell: { styles: { halign: string } } }) => {
    if (d.section === 'head' && d.column.index === column) d.cell.styles.halign = 'right';
  };
}

/** Builds the commercial offer PDF (offer summary + payment schedule + generic terms). */
export function buildOfferPdf(offer: Offer): jsPDF {
  const doc = new jsPDF({ unit: 'pt', format: 'letter' });
  const W = doc.internal.pageSize.getWidth();
  const M = 48;

  doc.setFillColor(31, 111, 92);
  doc.rect(0, 0, W, 70, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold').setFontSize(18).text('Oferta comercial', M, 42);
  doc.setFont('helvetica', 'normal').setFontSize(10).text(`${COMPANY_NAME} · ${PROJECT_NAME}`, W - M, 42, { align: 'right' });

  doc.setTextColor(30, 30, 30);
  let y = 100;
  doc.setFont('helvetica', 'bold').setFontSize(12).text(`Oferta N.º ${offer.offerNumber}`, M, y);
  doc.setFont('helvetica', 'normal').setFontSize(10);
  doc.text(`Fecha: ${dateOnly(offer.createdAt)}   ·   Estado: ${OFFER_STATUS[offer.status]}`, W - M, y, { align: 'right' });

  y += 16;
  autoTable(doc, {
    startY: y,
    theme: 'plain',
    styles: { fontSize: 10, cellPadding: 3 },
    columnStyles: { 0: { fontStyle: 'bold', cellWidth: 140 }, 2: { fontStyle: 'bold', cellWidth: 110 } },
    body: [
      ['Cliente', offer.clientName, 'Lote', `Manzana ${offer.lotBlock} · Lote ${offer.lotNumber}`],
      ['Documento', offer.clientDocument, 'Área', offer.lotAreaM2 ? `${number(offer.lotAreaM2)} m2` : '-'],
      ['Correo', offer.clientEmail ?? '-', 'Teléfono', offer.clientPhone ?? '-'],
      ['Asesor', offer.createdByName ?? '-', 'Inicio del plan', dateOnly(offer.startDate)],
    ],
  });

  const discount = offer.listPrice - offer.finalPrice;
  const initialTotal = Math.round((offer.finalPrice * offer.initialPercent) / 100);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  y = (doc as any).lastAutoTable.finalY + 14;
  autoTable(doc, {
    startY: y,
    head: [['Concepto', 'Valor']],
    theme: 'striped',
    headStyles: { fillColor: [31, 111, 92] },
    styles: { fontSize: 10 },
    columnStyles: { 1: { halign: 'right' } },
    didParseCell: alignHeadRight(1),
    body: [
      ['Precio de lista', money(offer.listPrice)],
      ['Descuento', discount ? `- ${money(discount)}` : money(0)],
      ['Precio final', money(offer.finalPrice)],
      [`Cuota inicial (${number(offer.initialPercent)} %, incluye separación)`, money(initialTotal)],
      ['Separación', money(offer.separationAmount)],
      ['Saldo financiado', money(offer.finalPrice - initialTotal)],
    ],
  });

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  y = (doc as any).lastAutoTable.finalY + 20;
  doc.setFont('helvetica', 'bold').setFontSize(12).text('Plan de pagos', M, y);
  autoTable(doc, {
    startY: y + 8,
    head: [['#', 'Concepto', 'Fecha', 'Valor', 'Estado']],
    headStyles: { fillColor: [31, 111, 92] },
    styles: { fontSize: 9 },
    columnStyles: { 0: { cellWidth: 30 }, 3: { halign: 'right' } },
    didParseCell: alignHeadRight(3),
    body: (offer.installments ?? []).map((i) => [
      String(i.seq),
      INSTALLMENT_KIND[i.kind],
      dateOnly(i.dueDate),
      money(i.amount),
      i.paid ? 'Pagada' : 'Pendiente',
    ]),
  });

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  y = (doc as any).lastAutoTable.finalY + 24;
  if (y > doc.internal.pageSize.getHeight() - 160) {
    doc.addPage();
    y = 60;
  }
  doc.setFont('helvetica', 'bold').setFontSize(11).text('Condiciones generales', M, y);
  doc.setFont('helvetica', 'normal').setFontSize(9);
  const terms = [
    '1. Esta oferta tiene una vigencia de 15 días calendario desde su fecha de expedición.',
    '2. El lote queda separado únicamente cuando la oferta es aceptada y se recibe el valor de la separación.',
    '3. Los pagos se realizan en las fechas indicadas; el incumplimiento puede dar lugar a la terminación de la oferta.',
    '4. Este documento es una oferta comercial y no reemplaza la promesa de compraventa ni la escritura pública.',
  ];
  doc.text(terms, M, y + 16, { maxWidth: W - 2 * M, lineHeightFactor: 1.5 });

  const pages = doc.getNumberOfPages();
  for (let p = 1; p <= pages; p++) {
    doc.setPage(p);
    doc.setFontSize(8).setTextColor(120);
    doc.text(`Generado con Realand CRM Lite · Página ${p} de ${pages}`, W / 2, doc.internal.pageSize.getHeight() - 24, { align: 'center' });
  }
  return doc;
}

export function downloadOfferPdf(offer: Offer): void {
  buildOfferPdf(offer).save(`oferta-${offer.offerNumber}.pdf`);
}
