import jsPDF from 'jspdf';
import type { CollectionWithDetails } from '@/lib/collections/collections';
import type { CompanySettings } from '@/lib/company-settings/company-settings';
import { formatDateOnly, getLocalDate } from '@/utils/format-date';
import { amountToWordsEs } from '@/utils/number-to-words-es';
import { abbreviateVoucherType } from '@/helpers/shared/abbreviate-voucher-type';
import {
	MARGIN,
	PAGE_RIGHT,
	LOGO_ASPECT,
	GRAY_FILL,
	loadLogoDataUrl,
	sanitizeFilenamePart,
	formatAmount,
} from '@/helpers/payments/generate-payment-order-pdf';

// The sample receipt's box borders render solid black, unlike the payment order's lighter GRAY_LINE.
const BORDER_COLOR = 0;

// CompanySettings doesn't have `email` yet (landing in a parallel change); widen it locally so this
// file can show it once it exists, without touching lib/company-settings.
type CompanySettingsWithEmail = CompanySettings & { email?: string | null };

type CollectionReceiptInvoice = {
	date: string;
	type: string | null;
	number: string | null;
	total: number;
};

type GenerateCollectionReceiptPDFArgs = {
	collection: Pick<
		CollectionWithDetails,
		| 'id'
		| 'date'
		| 'receipt_number'
		| 'amount'
		| 'description'
		| 'payment_method_name'
		| 'bank_account_name'
	>;
	clientName: string | null;
	invoice: CollectionReceiptInvoice | null;
	company: CompanySettingsWithEmail | null;
};

// Money with the "$ " prefix used on the receipt (es-AR separators, e.g. "$ 463.669,87").
function formatMoney(amount: number | null | undefined): string {
	return `$ ${formatAmount(amount)}`;
}

// Fits `text` within `maxWidth` mm: shrinks the current font down to `minFontSize` first, then
// truncates with an ellipsis if it still overflows. Leaves the doc's font size at whatever size
// ended up fitting, so the caller can draw right after calling this.
function fitText(
	doc: jsPDF,
	text: string,
	maxWidth: number,
	startFontSize: number,
	minFontSize: number
): string {
	let fontSize = startFontSize;
	doc.setFontSize(fontSize);
	while (doc.getTextWidth(text) > maxWidth && fontSize > minFontSize) {
		fontSize -= 0.5;
		doc.setFontSize(fontSize);
	}
	if (doc.getTextWidth(text) <= maxWidth) return text;
	let truncated = text;
	while (truncated.length > 1 && doc.getTextWidth(`${truncated}…`) > maxWidth) {
		truncated = truncated.slice(0, -1);
	}
	return `${truncated}…`;
}

// Builds the collection receipt document (sync, logo already resolved) so it can be unit-rendered outside the browser.
export function buildCollectionReceiptDoc(
	{ collection, clientName, invoice, company }: GenerateCollectionReceiptPDFArgs,
	logoDataUrl: string | null
): jsPDF {
	const doc = new jsPDF({ unit: 'mm', format: 'a4', orientation: 'portrait' });
	const fullWidth = PAGE_RIGHT - MARGIN;

	// Header box: logo + issuer (left), "no es factura" stamp (center), RECIBO/Nº/Fecha (right).
	// Height grows with the issuer's wrapped address/phone/email so long values never overflow it.
	const headerY = 12;
	const issuerX = MARGIN + 24;
	const issuerMaxW = 58;

	const companyName = company?.business_name?.trim() || 'Doceocho';
	doc.setFont('helvetica', 'bolditalic');
	doc.setTextColor(30);
	const fittedCompanyName = fitText(doc, companyName, issuerMaxW, 10, 6);
	const companyNameFontSize = doc.getFontSize();

	doc.setFont('helvetica', 'normal');
	doc.setFontSize(8);
	const issuerRawLines = [
		company?.address ? `Dirección: ${company.address}` : '',
		company?.phone ? `Teléfono: ${company.phone}` : '',
		company?.email ? `Email: ${company.email}` : '',
	].filter((line) => line !== '');
	const issuerLineH = 4.5;
	// Measured with the same font/size used to draw them below, so the wrap count is accurate.
	const issuerWrapped = issuerRawLines.map(
		(line) => doc.splitTextToSize(line, issuerMaxW) as string[]
	);
	const issuerContentH = issuerWrapped.reduce((sum, lines) => sum + lines.length * issuerLineH, 0);
	const headerH = Math.max(32, 11 + issuerContentH + 2);

	doc.setDrawColor(BORDER_COLOR);
	doc.rect(MARGIN, headerY, fullWidth, headerH);

	if (logoDataUrl) {
		const logoW = 20;
		const logoH = logoW / LOGO_ASPECT;
		const logoX = MARGIN + 2;
		const logoY = headerY + 3;
		// The PNG has transparent padding (41px left/top of 384x256): offset it so the visible mark lines up with the text.
		const padX = (41 / 384) * logoW;
		const padY = (41 / 256) * logoH;
		doc.addImage(logoDataUrl, 'PNG', logoX - padX, logoY - padY, logoW, logoH);
	}

	doc.setFont('helvetica', 'bolditalic');
	doc.setFontSize(companyNameFontSize);
	doc.text(fittedCompanyName, issuerX, headerY + 6);

	doc.setFont('helvetica', 'normal');
	doc.setFontSize(8);
	let issuerY = headerY + 11;
	for (const lines of issuerWrapped) {
		doc.text(lines, issuerX, issuerY);
		issuerY += lines.length * issuerLineH;
	}

	// "Documento No Válido como Factura" stamp box, centered column.
	const stampSize = 13;
	const stampX = 97;
	const stampY = headerY + 5;
	doc.setDrawColor(BORDER_COLOR);
	doc.rect(stampX, stampY, stampSize, stampSize);
	doc.setFontSize(13);
	doc.setFont('helvetica', 'bold');
	doc.setTextColor(30);
	doc.text('X', stampX + stampSize / 2, stampY + stampSize / 2 + 2, { align: 'center' });
	doc.setFont('helvetica', 'normal');
	doc.setFontSize(6.5);
	doc.setTextColor(80);
	const stampLines = ['Documento', 'No Válido', 'como Factura'];
	let stampLineY = stampY + stampSize + 3;
	for (const line of stampLines) {
		doc.text(line, stampX + stampSize / 2, stampLineY, { align: 'center' });
		stampLineY += 3;
	}

	// RECIBO / Nº / Fecha, right column.
	doc.setTextColor(30);
	doc.setFontSize(20);
	doc.setFont('helvetica', 'bolditalic');
	doc.text('RECIBO', PAGE_RIGHT - 2, headerY + 11, { align: 'right' });
	doc.setFont('helvetica', 'normal');
	doc.setFontSize(10);
	doc.text(`Nº: ${collection.receipt_number || 'S/N'}`, PAGE_RIGHT - 2, headerY + 19, {
		align: 'right',
	});
	doc.text(`Fecha: ${formatDateOnly(collection.date)}`, PAGE_RIGHT - 2, headerY + 25, {
		align: 'right',
	});

	let y = headerY + headerH + 6;

	// Cliente box; grows if the name wraps.
	doc.setFontSize(9);
	doc.setFont('helvetica', 'bolditalic');
	doc.setTextColor(30);
	const clienteLabel = 'Cliente:';
	const clienteLabelW = doc.getTextWidth(clienteLabel);
	doc.setFont('helvetica', 'normal');
	const clienteValueX = MARGIN + 2 + clienteLabelW + 1.5;
	const clienteMaxW = PAGE_RIGHT - 2 - clienteValueX;
	const clienteLines = clientName ? (doc.splitTextToSize(clientName, clienteMaxW) as string[]) : [];
	const clienteH = 7 + Math.max(0, clienteLines.length - 1) * 4.5;
	doc.setDrawColor(BORDER_COLOR);
	doc.rect(MARGIN, y, fullWidth, clienteH);
	doc.setFont('helvetica', 'bolditalic');
	doc.text(clienteLabel, MARGIN + 2, y + 4.5);
	doc.setFont('helvetica', 'normal');
	if (clienteLines.length > 0) doc.text(clienteLines, clienteValueX, y + 4.5);

	// Small gap, as in the sample, instead of sharing a border with the Cliente box.
	const tableY = y + clienteH + 1.5;

	// Comprobantes table: Fecha | Tipo | Número | Imp. Total Comprobante | Monto pago.
	const col0 = MARGIN;
	const col1 = col0 + 26;
	const col2 = col1 + 16;
	const col3 = col2 + 38;
	const col4 = col3 + 62;
	const col5 = PAGE_RIGHT;
	const headerRowH = 7;
	const dataRowH = 7;
	const totalRowH = 7;
	const tableH = headerRowH + dataRowH + totalRowH;

	doc.setDrawColor(BORDER_COLOR);
	doc.rect(MARGIN, tableY, fullWidth, tableH);
	doc.line(MARGIN, tableY + headerRowH, PAGE_RIGHT, tableY + headerRowH);
	doc.line(MARGIN, tableY + headerRowH + dataRowH, PAGE_RIGHT, tableY + headerRowH + dataRowH);
	for (const x of [col1, col2, col3, col4]) {
		doc.line(x, tableY, x, tableY + headerRowH + dataRowH);
	}

	const centerIn = (from: number, to: number) => (from + to) / 2;
	doc.setFontSize(7.5);
	doc.setFont('helvetica', 'bold');
	doc.setTextColor(30);
	const headerTextY = tableY + 4.5;
	doc.text('Fecha', centerIn(col0, col1), headerTextY, { align: 'center' });
	doc.text('Tipo', centerIn(col1, col2), headerTextY, { align: 'center' });
	doc.text('Número', centerIn(col2, col3), headerTextY, { align: 'center' });
	doc.text('Imp. Total Comprobante', centerIn(col3, col4), headerTextY, { align: 'center' });
	doc.text('Monto pago', centerIn(col4, col5), headerTextY, { align: 'center' });

	const row = invoice
		? {
				fecha: formatDateOnly(invoice.date),
				tipo: abbreviateVoucherType(invoice.type),
				numero: invoice.number ?? '',
				impTotal: invoice.total,
			}
		: {
				fecha: formatDateOnly(collection.date),
				tipo: '',
				numero: '',
				impTotal: collection.amount,
			};
	doc.setFontSize(8);
	doc.setFont('helvetica', 'normal');
	const dataTextY = tableY + headerRowH + 4.5;
	doc.text(row.fecha, centerIn(col0, col1), dataTextY, { align: 'center' });
	// Tipo/Número: shrink to fit their column width, then ellipsis, so they never cross cell borders.
	const cellPadding = 2;
	const fittedTipo = fitText(doc, row.tipo, col2 - col1 - cellPadding, 8, 6);
	doc.text(fittedTipo, centerIn(col1, col2), dataTextY, { align: 'center' });
	doc.setFontSize(8);
	const fittedNumero = fitText(doc, row.numero, col3 - col2 - cellPadding, 8, 6);
	doc.text(fittedNumero, centerIn(col2, col3), dataTextY, { align: 'center' });
	doc.setFontSize(8);
	doc.text(formatMoney(row.impTotal), centerIn(col3, col4), dataTextY, { align: 'center' });
	doc.text(formatMoney(collection.amount), centerIn(col4, col5), dataTextY, { align: 'center' });

	const totalBandY = tableY + headerRowH + dataRowH;
	doc.setFillColor(...GRAY_FILL);
	doc.rect(MARGIN, totalBandY, fullWidth, totalRowH, 'F');
	doc.setDrawColor(BORDER_COLOR);
	doc.rect(MARGIN, totalBandY, fullWidth, totalRowH);
	doc.setFont('helvetica', 'bold');
	doc.setFontSize(8.5);
	doc.text('TOTAL:', col4 - 2, totalBandY + 4.5, { align: 'right' });
	doc.text(formatMoney(collection.amount), col5 - 2, totalBandY + 4.5, { align: 'right' });
	doc.setFont('helvetica', 'normal');

	y = tableY + tableH + 6;

	// Medios de Pago box: payment-method row, TOTAL line, "Recibimos..." in words, signature.
	doc.setFontSize(9);
	doc.setFont('helvetica', 'bolditalic');
	doc.setTextColor(30);
	doc.text('Medios de Pago:', MARGIN, y);
	doc.setFont('helvetica', 'normal');

	const mediosBoxY = y + 3;
	// Payment-method line: wraps instead of overlapping the right-aligned amount when it's long.
	doc.setFontSize(9);
	const amountStr = formatMoney(collection.amount);
	const amountW = doc.getTextWidth(amountStr);
	const paymentMethodLabel = (collection.payment_method_name ?? '').toUpperCase();
	const bankLabel = collection.bank_account_name
		? `   BANCO: ${collection.bank_account_name.toUpperCase()}`
		: '';
	const paymentMaxW = PAGE_RIGHT - 2 - amountW - 3 - (MARGIN + 2);
	const paymentLines = doc.splitTextToSize(
		`${paymentMethodLabel}${bankLabel}`,
		paymentMaxW
	) as string[];
	const paymentLineH = 4;
	const paymentExtra = Math.max(0, paymentLines.length - 1) * paymentLineH;

	// No divider between the payment row and TOTAL in the sample; just vertical spacing.
	const row1Y = mediosBoxY + 5;
	const totalLineY = row1Y + paymentExtra + 9.5;
	const recibimosLabelY = totalLineY + 6.5;

	doc.setFont('helvetica', 'bold');
	doc.setFontSize(9);
	doc.text('Recibimos el importe total de:', MARGIN + 2, recibimosLabelY);
	const recibimosLabelW = doc.getTextWidth('Recibimos el importe total de:');
	doc.setFont('helvetica', 'normal');
	// Words always start right after the label, same x as the sample; the column is wide enough
	// (to the box's right edge) to avoid the sample's narrow-wrap defect, only wrapping if truly needed.
	const wordsText = amountToWordsEs(collection.amount);
	const wordsX = MARGIN + 2 + recibimosLabelW + 1.5;
	const wordsMaxW = PAGE_RIGHT - 2 - wordsX;
	const wordsLines = doc.splitTextToSize(wordsText, wordsMaxW) as string[];
	doc.text(wordsLines, wordsX, recibimosLabelY);
	const wordsBottom = recibimosLabelY + Math.max(0, wordsLines.length - 1) * 4.5;

	const signY = Math.max(wordsBottom + 14, mediosBoxY + 44);
	const signX1 = 125;
	const signX2 = PAGE_RIGHT - 2;
	const mediosBoxBottom = signY + 14;
	const mediosBoxH = mediosBoxBottom - mediosBoxY;

	doc.setDrawColor(BORDER_COLOR);
	doc.rect(MARGIN, mediosBoxY, fullWidth, mediosBoxH);

	doc.setFontSize(9);
	doc.setTextColor(30);
	doc.text(paymentLines, MARGIN + 2, row1Y);
	doc.text(amountStr, PAGE_RIGHT - 2, row1Y, { align: 'right' });

	doc.setFont('helvetica', 'bold');
	doc.text(`TOTAL: ${formatMoney(collection.amount)}`, PAGE_RIGHT - 2, totalLineY, {
		align: 'right',
	});
	doc.setFont('helvetica', 'normal');

	doc.setDrawColor(100);
	doc.line(signX1, signY, signX2, signY);
	doc.setFontSize(8);
	doc.setTextColor(100);
	doc.text('Firma Autorizada', (signX1 + signX2) / 2, signY + 4, { align: 'center' });

	// Footer: print date, bottom-left, with a full-width bold rule below it, as in the sample.
	const footerDateY = 288;
	doc.setFontSize(8);
	doc.setTextColor(100);
	doc.text(formatDateOnly(getLocalDate()), MARGIN, footerDateY);
	doc.setDrawColor(BORDER_COLOR);
	doc.setLineWidth(0.5);
	doc.line(MARGIN, footerDateY + 2, PAGE_RIGHT, footerDateY + 2);
	doc.setLineWidth(0.2);

	return doc;
}

export async function generateCollectionReceiptPDF(
	args: GenerateCollectionReceiptPDFArgs
): Promise<void> {
	const logoDataUrl = await loadLogoDataUrl();
	const doc = buildCollectionReceiptDoc(args, logoDataUrl);
	const receiptNumber = args.collection.receipt_number || String(args.collection.id);
	doc.save(`recibo-${sanitizeFilenamePart(receiptNumber)}.pdf`);
}
