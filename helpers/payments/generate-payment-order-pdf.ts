import jsPDF from 'jspdf';
import type { PaymentWithDetails } from '@/lib/payments/payments';
import type { SupplierExpenseListItem } from '@/lib/suppliers/supplier-expenses';
import type { Supplier } from '@/lib/suppliers/suppliers';
import type { CompanySettings } from '@/lib/company-settings/company-settings';
import { getSupplierDisplayName } from '@/lib/suppliers/display-name';
import { formatDateOnly } from '@/utils/format-date';

const MARGIN = 14;
const PAGE_RIGHT = 196; // 210mm A4 width - 14mm right margin
const PAGE_BOTTOM = 283; // 297mm A4 height - 14mm bottom margin
const CONTENT_TOP = 20; // top of content on a page added mid-layout
const LOGO_PATH = '/logo-doce8.png';
const LOGO_ASPECT = 384 / 256; // width / height
const GRAY_LINE = 150;
const GRAY_FILL: [number, number, number] = [225, 225, 225];
const GRAY_FILL_LIGHT: [number, number, number] = [215, 215, 215];

type GeneratePaymentOrderPDFArgs = {
	payment: PaymentWithDetails;
	purchase: SupplierExpenseListItem | null;
	supplier: Supplier;
	company: CompanySettings | null;
};

// Loads the logo as a data URL; works in the browser and falls back to null elsewhere (e.g. tests).
async function loadLogoDataUrl(): Promise<string | null> {
	if (typeof window === 'undefined') return null;
	try {
		const res = await fetch(LOGO_PATH);
		if (!res.ok) return null;
		const blob = await res.blob();
		return await new Promise<string>((resolve, reject) => {
			const reader = new FileReader();
			reader.onloadend = () => resolve(reader.result as string);
			reader.onerror = () => reject(new Error('logo read failed'));
			reader.readAsDataURL(blob);
		});
	} catch {
		return null;
	}
}

// Keeps the filename filesystem-safe: only letters, numbers, dashes and underscores.
function sanitizeFilenamePart(value: string): string {
	return value
		.replace(/[^a-zA-Z0-9-_]+/g, '-')
		.replace(/-+/g, '-')
		.replace(/^-|-$/g, '');
}

// Amount with thousands/decimal separators (es-AR), no currency symbol, always 2 decimals.
function formatAmount(amount: number | null | undefined): string {
	return new Intl.NumberFormat('es-AR', {
		minimumFractionDigits: 2,
		maximumFractionDigits: 2,
	}).format(amount ?? 0);
}

// Address/locality for the PDF: first location (locations is ordered by id asc), falling back to
// the legacy single-location columns when there's no location row.
function getSupplierPdfLocation(supplier: Supplier): { address: string; locality: string } {
	const location = supplier.locations?.[0];
	if (!location) return { address: supplier.address ?? '', locality: supplier.locality ?? '' };
	return {
		address: location.address ?? '',
		locality: [location.locality, location.province].filter((v) => !!v).join(', '),
	};
}

// Like formatDateOnly but with dots (dd.mm.yyyy), used in the Aplicaciones row.
function formatDateDots(value: string | null | undefined): string {
	if (!value) return '';
	const match = value.match(/^(\d{4})-(\d{2})-(\d{2})/);
	if (!match) return '';
	const [, year, month, day] = match;
	return `${day}.${month}.${year}`;
}

// Draws a bordered, light-gray-filled box with a bold value centered inside.
function drawFilledValueBox(doc: jsPDF, x: number, y: number, w: number, h: number, value: string) {
	doc.setFillColor(...GRAY_FILL_LIGHT);
	doc.setDrawColor(GRAY_LINE);
	doc.rect(x, y, w, h, 'FD');
	doc.setFontSize(9);
	doc.setFont('helvetica', 'bold');
	doc.setTextColor(30);
	doc.text(value, x + w / 2, y + h / 2 + 1.5, { align: 'center' });
	doc.setFont('helvetica', 'normal');
}

// Draws "label value" on a single line, value in bold right after the label; returns the line count (for wrap).
function drawLabelValue(
	doc: jsPDF,
	x: number,
	y: number,
	label: string,
	value: string,
	maxValueWidth?: number
): number {
	doc.setFontSize(8);
	doc.setFont('helvetica', 'normal');
	doc.setTextColor(30);
	doc.text(label, x, y);
	const labelW = doc.getTextWidth(label);
	const valueX = x + labelW + 1.5;
	doc.setFont('helvetica', 'bold');
	const lines = maxValueWidth
		? (doc.splitTextToSize(value, maxValueWidth - labelW - 1.5) as string[])
		: [value];
	doc.text(lines, valueX, y);
	doc.setFont('helvetica', 'normal');
	return lines.length;
}

// Starts a new page when the next block wouldn't fit above the bottom margin.
function ensureSpace(doc: jsPDF, y: number, neededHeight: number): number {
	if (y + neededHeight > PAGE_BOTTOM) {
		doc.addPage();
		return CONTENT_TOP;
	}
	return y;
}

// Builds the payment order document (sync, logo already resolved) so it can be unit-rendered outside the browser.
export function buildPaymentOrderDoc(
	{ payment, purchase, supplier, company }: GeneratePaymentOrderPDFArgs,
	logoDataUrl: string | null
): jsPDF {
	const doc = new jsPDF({ unit: 'mm', format: 'a4', orientation: 'portrait' });

	// Logo, top-left.
	if (logoDataUrl) {
		const logoW = 34;
		const logoH = logoW / LOGO_ASPECT;
		// The PNG has transparent padding (41px left/top of 384x256): offset it so the visible mark lines up with the text.
		const padX = (41 / 384) * logoW;
		const padY = (41 / 256) * logoH;
		doc.addImage(logoDataUrl, 'PNG', MARGIN - padX, 16 - padY, logoW, logoH);
	}

	// "Orden de Pago" and "Fecha Emisión" boxes, top-right.
	const labelX = 150;
	const boxX = 154;
	const boxW = PAGE_RIGHT - boxX;
	doc.setFontSize(9);
	doc.setTextColor(30);
	doc.text('Orden de Pago', labelX, 19, { align: 'right' });
	drawFilledValueBox(doc, boxX, 14, boxW, 7, payment.receipt_number || 'S/N');
	doc.text('Fecha Emisión', labelX, 28.5, { align: 'right' });
	drawFilledValueBox(doc, boxX, 23.5, boxW, 7, formatDateOnly(payment.date));

	// Issuer block (left): company name, address, locality, phone.
	const companyName = company?.business_name?.trim() || 'Doceocho';
	doc.setFontSize(13);
	doc.setFont('helvetica', 'bold');
	doc.setTextColor(30);
	doc.text(companyName, MARGIN, 42);
	doc.setFont('helvetica', 'normal');
	doc.setFontSize(9);
	doc.setTextColor(80);
	const issuerLines = [
		company?.address ?? '',
		company?.locality ?? '',
		company?.phone ? `Tel:${company.phone}` : '',
	].filter((line) => line !== '');
	let issuerY = 47;
	for (const line of issuerLines) {
		doc.text(line, MARGIN, issuerY);
		issuerY += 4.5;
	}

	// C.U.I.T. / N° de ingresos brutos / IVA box (right).
	const taxBoxX = 110;
	const taxBoxW = PAGE_RIGHT - taxBoxX;
	doc.setDrawColor(GRAY_LINE);
	doc.rect(taxBoxX, 40, taxBoxW, 20);
	const taxCol1 = taxBoxX + 2;
	const taxCol2 = taxBoxX + taxBoxW / 2 + 2;
	doc.setFontSize(7);
	doc.setTextColor(100);
	doc.text('C.U.I.T.', taxCol1, 45);
	doc.text('Nº de ingresos brutos', taxCol2, 45);
	doc.setFontSize(8);
	doc.setFont('helvetica', 'bold');
	doc.setTextColor(30);
	doc.text(company?.tax_id ?? '', taxCol1, 50);
	doc.text(company?.gross_income_number ?? '', taxCol2, 50);
	doc.setFont('helvetica', 'normal');
	drawLabelValue(doc, taxCol1, 56, 'IVA:', company?.vat_condition ?? '');

	// Proveedor box.
	const supplierName = getSupplierDisplayName(supplier);
	doc.setDrawColor(GRAY_LINE);
	const leftColX = MARGIN + 2;
	const rightColX = 112;
	const rightColMax = PAGE_RIGHT - rightColX - 2;
	const razonSocialLines = drawLabelValue(doc, leftColX, 74, 'Razón Social:', supplierName, 92);
	const rowShift = Math.max(0, razonSocialLines - 1) * 4.5;
	// Box height grows with the wrapped Razón Social so "Teléfonos" and the border stay aligned.
	doc.rect(MARGIN, 68, PAGE_RIGHT - MARGIN, 25 + rowShift);
	const { address: supplierAddress, locality: supplierLocality } = getSupplierPdfLocation(supplier);
	drawLabelValue(doc, leftColX, 79 + rowShift, 'Dirección:', supplierAddress);
	drawLabelValue(doc, leftColX, 84 + rowShift, 'Localidad:', supplierLocality);
	drawLabelValue(doc, leftColX, 89 + rowShift, 'Teléfonos:', supplier.whatsapp ?? '');
	drawLabelValue(doc, rightColX, 74, 'Proveedor Número:', String(supplier.id), rightColMax);
	drawLabelValue(
		doc,
		rightColX,
		79,
		'Condición Fte. Impuesto:',
		supplier.vat_condition ?? '',
		rightColMax
	);
	drawLabelValue(doc, rightColX, 84, 'CUIT:', supplier.tax_id ?? '', rightColMax);
	drawLabelValue(doc, rightColX, 89, 'IIBB:', supplier.gross_income_number ?? '', rightColMax);

	let y = 101 + rowShift;

	// Column x-positions used by the Aplicaciones and Valores Entregados tables.
	const colDoc = MARGIN + 2;
	const colClase = 58;
	const colFecha = 80;
	const colRef = 108;
	const colImporte = 178;
	const colMoneda = 182;

	// The reference (purchase description, or payment description when there's no linked purchase) can be
	// long; measure its wrap now, with the same font it's drawn with below, to size the page-break check.
	const referencia = purchase ? (purchase.description ?? '') : (payment.description ?? '');
	doc.setFontSize(8);
	doc.setFont('helvetica', 'normal');
	// Reserve the right-aligned amount's real width so the reference never runs under it.
	const refWidth = colImporte - colRef - doc.getTextWidth(formatAmount(payment.amount)) - 3;
	const refLines = doc.splitTextToSize(referencia, refWidth) as string[];
	// Actual rendered line height (mm) of the 8pt reference text.
	const refLineH = (8 * doc.getLineHeightFactor()) / doc.internal.scaleFactor;

	// Fixed height of the Aplicaciones block (label through "Total Aplicaciones:") plus the reference's extra lines.
	const aplicacionesHeight = 41 + Math.max(0, refLines.length - 1) * refLineH;
	y = ensureSpace(doc, y, aplicacionesHeight);

	// Aplicaciones: label, gray header band, one row, total.
	doc.setFontSize(9);
	doc.setFont('helvetica', 'bold');
	doc.setTextColor(30);
	doc.text('Aplicaciones:', MARGIN, y);
	y += 3;
	doc.setFillColor(...GRAY_FILL);
	doc.rect(MARGIN, y, PAGE_RIGHT - MARGIN, 6, 'F');
	doc.setFontSize(7.5);
	doc.setFont('helvetica', 'bold');
	y += 4;
	doc.text('Nº Documento', colDoc, y);
	doc.text('Clase', colClase, y);
	doc.text('Fecha', colFecha, y);
	doc.text('Nº Referencia', colRef, y);
	doc.text('Importe', colImporte, y, { align: 'right' });
	doc.text('Moneda', colMoneda, y);

	y += 8;
	doc.setFontSize(8);
	doc.setFont('helvetica', 'normal');
	doc.setTextColor(30);
	doc.text(purchase?.voucher_number ?? '', colDoc, y);
	doc.text(purchase?.voucher_type_name ?? '', colClase, y);
	doc.text(formatDateDots(purchase?.date ?? payment.date), colFecha, y);
	doc.text(refLines, colRef, y);
	doc.text(formatAmount(payment.amount), colImporte, y, { align: 'right' });
	doc.text('ARS', colMoneda, y);
	y += Math.max(0, refLines.length - 1) * refLineH;

	y += 4;
	doc.setDrawColor(GRAY_LINE);
	doc.line(MARGIN, y, PAGE_RIGHT, y);

	y += 5;
	doc.setFont('helvetica', 'bold');
	doc.text('Total:', MARGIN, y);
	doc.text(formatAmount(payment.amount), colImporte, y, { align: 'right' });
	doc.text('ARS', colMoneda, y);
	doc.setFont('helvetica', 'normal');

	y += 10;
	doc.text('Otras Aplicaciones:', MARGIN, y);
	doc.text('0,00', colImporte, y, { align: 'right' });

	y += 7;
	doc.setFont('helvetica', 'bold');
	doc.setFontSize(9);
	doc.text('Total Aplicaciones:', MARGIN, y);
	doc.text(formatAmount(payment.amount), colImporte, y, { align: 'right' });
	doc.setFont('helvetica', 'normal');
	doc.setFontSize(8);

	// Note: only shown when it isn't already the Nº Referencia above (i.e. there's a linked purchase).
	if (purchase && payment.description) {
		doc.setFontSize(7);
		const noteLines = doc.splitTextToSize(payment.description, PAGE_RIGHT - MARGIN) as string[];
		const noteHeight = 6 + Math.max(0, noteLines.length - 1) * 3.5;
		y = ensureSpace(doc, y, noteHeight);
		y += 6;
		doc.setTextColor(100);
		doc.text(noteLines, MARGIN, y);
		y += Math.max(0, noteLines.length - 1) * 3.5;
		doc.setTextColor(30);
	}

	// Valores Entregados, further down the page like the reference; break to a new page instead of
	// overflowing when the content above pushed this section (and the signature) past the bottom margin.
	const valoresEntregadosGap = 50;
	const valoresEntregadosHeight = 66; // title through the signature line + its caption, fixed layout
	if (y + valoresEntregadosGap + valoresEntregadosHeight > PAGE_BOTTOM) {
		doc.addPage();
		y = CONTENT_TOP;
	} else {
		y += valoresEntregadosGap;
	}
	doc.setFontSize(11);
	doc.setFont('helvetica', 'bold');
	doc.text('Valores Entregados:', MARGIN, y);

	const vColValor = MARGIN + 2;
	const vColFecha = 70;
	const vColBanco = 105;
	y += 4;
	doc.setDrawColor(GRAY_LINE);
	doc.line(MARGIN, y, PAGE_RIGHT, y);
	y += 5;
	doc.setFontSize(7.5);
	doc.text('Valor - Número', vColValor, y);
	doc.text('Fecha Vto', vColFecha, y);
	doc.text('Banco', vColBanco, y);
	doc.text('Importe', colImporte, y, { align: 'right' });
	doc.text('Moneda', colMoneda, y);
	doc.setFont('helvetica', 'normal');
	y += 3;
	doc.line(MARGIN, y, PAGE_RIGHT, y);

	y += 6;
	doc.setFontSize(8);
	doc.text(payment.payment_method_name ?? '', vColValor, y);
	doc.text(formatDateOnly(payment.date), vColFecha, y);
	doc.text(payment.bank_account_name ?? '', vColBanco, y);
	doc.text(formatAmount(payment.amount), colImporte, y, { align: 'right' });
	doc.text('ARS', colMoneda, y);

	y += 4;
	doc.line(MARGIN, y, PAGE_RIGHT, y);
	y += 5;
	doc.setFont('helvetica', 'bold');
	doc.text('Total:', MARGIN, y);
	doc.text(formatAmount(payment.amount), colImporte, y, { align: 'right' });
	doc.setFont('helvetica', 'normal');

	// Receipt acknowledgment + signature line.
	y += 15;
	doc.setFontSize(9);
	doc.text('Recibí los valores detallados en el presente documento', MARGIN, y);

	y += 25;
	const signX = 130;
	doc.setDrawColor(100);
	doc.line(signX, y, PAGE_RIGHT, y);
	doc.setFontSize(8);
	doc.setTextColor(100);
	doc.text('Firma y aclaración', PAGE_RIGHT, y + 4, { align: 'right' });

	// Page indicator, printed on every page once the final page count is known.
	const totalPages = doc.getNumberOfPages();
	for (let page = 1; page <= totalPages; page++) {
		doc.setPage(page);
		doc.setFontSize(7);
		doc.setTextColor(120);
		doc.text(`Pág. ${page} de ${totalPages}`, PAGE_RIGHT, 10, { align: 'right' });
	}

	return doc;
}

export async function generatePaymentOrderPDF(args: GeneratePaymentOrderPDFArgs): Promise<void> {
	const logoDataUrl = await loadLogoDataUrl();
	const doc = buildPaymentOrderDoc(args, logoDataUrl);
	const orderNumber = args.payment.receipt_number || String(args.payment.id);
	doc.save(`orden-de-pago-${sanitizeFilenamePart(orderNumber)}.pdf`);
}
