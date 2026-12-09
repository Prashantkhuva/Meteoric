import "./fonts";
import { renderToBuffer } from "@react-pdf/renderer";
import fs from "fs";
import path from "path";
import ProposalPDF from "./ProposalPDF";
import InvoicePDF from "./InvoicePDF";
import ReceiptPDF, {
  type ReceiptInvoice,
  type ReceiptPayment,
} from "./ReceiptPDF";
import {
  AcceptancePDF,
  AgreementPDF,
  WelcomePDF,
  type DocProject,
} from "./ProjectDocs";
import type { Client, Invoice, Lead, Proposal } from "@/lib/types";

let logoDataUri: string | null = null;

function getLogo(): string | null {
  if (!logoDataUri) {
    try {
      const logoPath = path.join(
        process.cwd(),
        "public",
        "new-meteoric-lg.svg",
      );
      const buffer = fs.readFileSync(logoPath);
      logoDataUri = `data:image/svg+xml;base64,${buffer.toString("base64")}`;
    } catch {
      logoDataUri = null;
    }
  }
  return logoDataUri;
}

let markDataUri: string | null | undefined;

// Ink "m" mark shown at the top of every document PDF.
function getMark(): string | null {
  if (markDataUri === undefined) {
    try {
      const b = fs.readFileSync(
        path.join(process.cwd(), "public", "pdf", "meteoric-mark-ink-sm.png"),
      );
      markDataUri = `data:image/png;base64,${b.toString("base64")}`;
    } catch {
      markDataUri = null;
    }
  }
  return markDataUri;
}

export async function generateProposalPdf(
  proposal: Proposal,
  lead: Lead,
): Promise<Buffer> {
  return renderToBuffer(
    <ProposalPDF proposal={proposal} lead={lead} logo={getMark()} />,
  );
}

export async function generateInvoicePdf(
  invoice: Invoice,
  client: Client,
  wiseCurrency: string,
): Promise<Buffer> {
  return renderToBuffer(
    <InvoicePDF
      invoice={invoice}
      client={client}
      logo={getMark()}
      wiseCurrency={wiseCurrency}
    />,
  );
}

export async function generateReceiptPdf(args: {
  invoice: ReceiptInvoice;
  client?: Client | null;
  payment: ReceiptPayment;
  receivedToDate: number;
  projectName?: string | null;
}): Promise<Buffer> {
  return renderToBuffer(<ReceiptPDF logo={getMark()} {...args} />);
}

export type ProjectDocType = "agreement" | "welcome" | "acceptance";

export async function generateProjectDocPdf(
  type: ProjectDocType,
  project: DocProject,
  client?: Client | null,
  invoiceNumbers: string[] = [],
  options: { esign?: boolean } = {},
): Promise<Buffer> {
  const props = {
    esign: options.esign,
    logo: getMark(),
    project,
    client,
    invoiceNumbers,
  };
  if (type === "agreement") return renderToBuffer(<AgreementPDF {...props} />);
  if (type === "welcome") return renderToBuffer(<WelcomePDF {...props} />);
  return renderToBuffer(<AcceptancePDF {...props} />);
}
