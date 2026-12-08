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

const markCache: Record<string, string | null> = {};

// "m" mark for the light document style: ink by default, blue for agreement/welcome.
function getMark(tone: "ink" | "blue" = "ink"): string | null {
  if (!(tone in markCache)) {
    try {
      const b = fs.readFileSync(
        path.join(
          process.cwd(),
          "public",
          "pdf",
          `meteoric-mark-${tone}-sm.png`,
        ),
      );
      markCache[tone] = `data:image/png;base64,${b.toString("base64")}`;
    } catch {
      markCache[tone] = null;
    }
  }
  return markCache[tone];
}

export async function generateProposalPdf(
  proposal: Proposal,
  lead: Lead,
): Promise<Buffer> {
  return renderToBuffer(
    <ProposalPDF proposal={proposal} lead={lead} logo={getMark("blue")} />,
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
    logo: getMark(type === "acceptance" ? "ink" : "blue"),
    project,
    client,
    invoiceNumbers,
  };
  if (type === "agreement") return renderToBuffer(<AgreementPDF {...props} />);
  if (type === "welcome") return renderToBuffer(<WelcomePDF {...props} />);
  return renderToBuffer(<AcceptancePDF {...props} />);
}
