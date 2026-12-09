// Appends a signature certificate page to the exact PDF bytes the client was sent. Earlier pages are not changed.
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";

export interface Certificate {
  title: string;
  signerName: string;
  signerEmail: string;
  signedAt: Date;
  ip: string | null;
  userAgent: string | null;
  documentSha256: string;
  consent: string;
  events: { event: string; at: string }[];
}

const INK = rgb(0.09, 0.082, 0.059); // #17150F, matches the document PDFs
const PAPER = rgb(0.965, 0.949, 0.918); // #F6F2EA

// The built-in PDF font only encodes Latin-1; anything else would throw.
const latin = (s: string) => s.replace(/[^\x20-\x7e\xa0-\xff]/g, "?");

const utc = (d: Date | string) =>
  new Date(d).toISOString().replace("T", " ").slice(0, 19) + " UTC";

export async function stampSignature(
  original: Uint8Array,
  signaturePng: Uint8Array,
  cert: Certificate,
): Promise<Uint8Array> {
  const pdf = await PDFDocument.load(original);
  const page = pdf.addPage([595, 842]);
  const regular = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  page.drawRectangle({ x: 0, y: 0, width: 595, height: 842, color: PAPER });

  let y = 790;
  const write = (
    text: string,
    { size = 9.5, font = regular, gap = 15 } = {},
  ) => {
    // Wrap to the content width.
    let line = "";
    for (const word of latin(text).split(" ")) {
      const next = line ? `${line} ${word}` : word;
      if (font.widthOfTextAtSize(next, size) > 515 && line) {
        page.drawText(line, { x: 40, y, size, font, color: INK });
        y -= gap;
        line = word;
      } else line = next;
    }
    page.drawText(line, { x: 40, y, size, font, color: INK });
    y -= gap;
  };
  const section = (label: string) => {
    y -= 16;
    write(label.toUpperCase(), { font: bold, gap: 18 });
  };

  write("SIGNATURE CERTIFICATE", { size: 22, font: bold, gap: 26 });
  write(cert.title);

  section("Signed by");
  write(`${cert.signerName} <${cert.signerEmail}>`);
  write(`Signed at ${utc(cert.signedAt)}`);
  write("Email ownership confirmed with a one-time code");

  const image = await pdf.embedPng(signaturePng);
  const scale = Math.min(220 / image.width, 90 / image.height, 1);
  y -= 12;
  page.drawImage(image, {
    x: 40,
    y: y - image.height * scale,
    width: image.width * scale,
    height: image.height * scale,
  });
  y -= image.height * scale + 8;
  page.drawLine({
    start: { x: 40, y },
    end: { x: 260, y },
    thickness: 0.8,
    color: INK,
  });
  y -= 14;

  section("Consent given");
  write(cert.consent);

  section("Record");
  write(`SHA-256 of the agreement as sent:`);
  write(cert.documentSha256, { size: 8.5 });
  write(`IP address: ${cert.ip || "not recorded"}`);
  write(`Browser: ${(cert.userAgent || "not recorded").slice(0, 90)}`);

  section("History");
  for (const e of cert.events.slice(-12)) write(`${utc(e.at)}  ${e.event}`);

  return pdf.save();
}

/** Appends the Meteoric countersignature page to the signed copy. The signed bytes are not changed. */
export async function countersignPdf(
  signed: Uint8Array,
  adminPng: Uint8Array,
  info: {
    signerName: string;
    countersignedAt: Date;
    signedSha256: string;
    by: string;
  },
): Promise<Uint8Array> {
  const pdf = await PDFDocument.load(signed);
  const page = pdf.addPage([595, 842]);
  const regular = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  page.drawRectangle({ x: 0, y: 0, width: 595, height: 842, color: PAPER });
  const write = (text: string, y: number, size = 9.5, font = regular) =>
    page.drawText(latin(text), { x: 40, y, size, font, color: INK });
  write("COUNTERSIGNATURE", 790, 22, bold);
  write(
    `Agreement signed by ${info.signerName} is countersigned by Meteoric.`,
    760,
  );
  write(`Countersigned at ${utc(info.countersignedAt)} by ${info.by}`, 740);
  write("Signed copy SHA-256 (the document before this page):", 700);
  write(info.signedSha256, 684, 8.5);
  const image = await pdf.embedPng(adminPng);
  const scale = Math.min(220 / image.width, 90 / image.height, 1);
  page.drawImage(image, {
    x: 40,
    y: 560,
    width: image.width * scale,
    height: image.height * scale,
  });
  page.drawLine({
    start: { x: 40, y: 556 },
    end: { x: 260, y: 556 },
    thickness: 0.8,
    color: INK,
  });
  write("Meteoric", 540, 9.5, bold);
  return pdf.save();
}
