import "server-only";
import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from "pdf-lib";

export interface PdfTxnRow {
  date: string;
  reference: string;
  status: string;
  voterName: string;
  voterPhone: string;
  voterEmail: string;
  candidate: string;
  category: string;
  votes: string;
  amount: string;
  paidAt: string;
}

export interface TransactionsPdfInput {
  title: string;
  generatedAt: string;
  filtersLabel: string;
  summary: { total: number; paid: number; incomplete: number; grossLabel: string };
  rows: PdfTxnRow[];
}

// Landscape A4.
const PAGE_W = 842;
const PAGE_H = 595;
const MARGIN = 30;
const HEADER_SIZE = 8;
const ROW_SIZE = 7;
const ROW_H = 13;

type Align = "left" | "right";
interface Col {
  key: keyof PdfTxnRow;
  label: string;
  w: number;
  align?: Align;
}

const COLS: Col[] = [
  { key: "date", label: "Date", w: 78 },
  { key: "reference", label: "Reference", w: 92 },
  { key: "status", label: "Status", w: 58 },
  { key: "voterName", label: "Voter", w: 74 },
  { key: "voterPhone", label: "Phone", w: 74 },
  { key: "voterEmail", label: "Email", w: 96 },
  { key: "candidate", label: "Candidate", w: 78 },
  { key: "category", label: "Category", w: 74 },
  { key: "votes", label: "Votes", w: 34, align: "right" },
  { key: "amount", label: "Amount", w: 52, align: "right" },
  { key: "paidAt", label: "Paid at", w: 72 },
];

/** Keep only characters the standard (WinAnsi) fonts can encode. */
function pdfSafe(value: string): string {
  return String(value ?? "").replace(/[^\x20-\x7E\xA0-\xFF]/g, "");
}

/** Truncate to fit a column width, appending ".." when cut. */
function fit(text: string, font: PDFFont, size: number, maxW: number): string {
  const s = pdfSafe(text);
  if (font.widthOfTextAtSize(s, size) <= maxW) return s;
  let cut = s;
  while (cut.length > 1 && font.widthOfTextAtSize(`${cut}..`, size) > maxW) {
    cut = cut.slice(0, -1);
  }
  return `${cut}..`;
}

const INK = rgb(0.06, 0.09, 0.16);
const MUTED = rgb(0.42, 0.45, 0.5);
const RULE = rgb(0.85, 0.87, 0.9);

function drawTableRow(
  page: PDFPage,
  y: number,
  values: Record<string, string>,
  font: PDFFont,
  size: number,
  isHeader: boolean,
) {
  let x = MARGIN;
  const pad = 3;
  for (const col of COLS) {
    const raw = values[col.key] ?? "";
    const text = fit(raw, font, size, col.w - pad * 2);
    const color = isHeader ? INK : INK;
    if (col.align === "right") {
      const tw = font.widthOfTextAtSize(text, size);
      page.drawText(text, { x: x + col.w - pad - tw, y, size, font, color });
    } else {
      page.drawText(text, { x: x + pad, y, size, font, color });
    }
    x += col.w;
  }
}

/** Builds a readable one-file transactions report PDF. */
export async function buildTransactionsPdf(
  input: TransactionsPdfInput,
): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);

  let page = pdf.addPage([PAGE_W, PAGE_H]);
  let y = PAGE_H - MARGIN;

  const headerLabels = Object.fromEntries(COLS.map((c) => [c.key, c.label]));

  const drawColumnHeader = () => {
    drawTableRow(page, y, headerLabels, bold, HEADER_SIZE, true);
    y -= 4;
    page.drawLine({
      start: { x: MARGIN, y },
      end: { x: PAGE_W - MARGIN, y },
      thickness: 0.7,
      color: RULE,
    });
    y -= ROW_H;
  };

  // ── Report header (first page only) ──
  page.drawText(pdfSafe(input.title), {
    x: MARGIN,
    y: y - 12,
    size: 14,
    font: bold,
    color: INK,
  });
  y -= 32;
  page.drawText(pdfSafe(`Generated: ${input.generatedAt}`), {
    x: MARGIN,
    y,
    size: 9,
    font,
    color: MUTED,
  });
  y -= 14;
  page.drawText(pdfSafe(`Filters: ${input.filtersLabel}`), {
    x: MARGIN,
    y,
    size: 9,
    font,
    color: MUTED,
  });
  y -= 16;
  page.drawText(
    pdfSafe(
      `Totals — ${input.summary.total} transactions | Paid: ${input.summary.paid} | Incomplete: ${input.summary.incomplete} | Gross: ${input.summary.grossLabel}`,
    ),
    { x: MARGIN, y, size: 9, font: bold, color: INK },
  );
  y -= 22;

  drawColumnHeader();

  // ── Rows ──
  if (input.rows.length === 0) {
    page.drawText("No transactions match the current filters.", {
      x: MARGIN,
      y,
      size: ROW_SIZE + 1,
      font,
      color: MUTED,
    });
  }

  for (const row of input.rows) {
    if (y < MARGIN + ROW_H) {
      page = pdf.addPage([PAGE_W, PAGE_H]);
      y = PAGE_H - MARGIN;
      drawColumnHeader();
    }
    drawTableRow(page, y, row as unknown as Record<string, string>, font, ROW_SIZE, false);
    y -= ROW_H;
  }

  return pdf.save();
}
