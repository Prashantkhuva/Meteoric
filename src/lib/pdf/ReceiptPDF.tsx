import { Document, View, Text } from "@react-pdf/renderer";
import {
  Body,
  Col,
  Cols3,
  DocPage,
  Section,
  clientLines,
  dmy,
  t,
  money,
} from "./doc-kit";
import type { Client } from "@/lib/types";

export interface ReceiptPayment {
  id: number;
  amount: number | string;
  paid_at?: string | null;
  method?: string | null;
  note?: string | null;
}

export interface ReceiptInvoice {
  invoice_number: string;
  currency?: string | null;
  total: number | string;
}

export function receiptNumber(paymentId: number): string {
  return `RCT-${String(paymentId).padStart(4, "0")}`;
}

export default function ReceiptPDF({
  logo,
  invoice,
  client,
  payment,
  receivedToDate,
  projectName,
}: {
  logo?: string | null;
  invoice: ReceiptInvoice;
  client?: Client | null;
  payment: ReceiptPayment;
  receivedToDate: number;
  projectName?: string | null;
}) {
  const curr = invoice.currency || "USD";
  const total = Number(invoice.total) || 0;
  const amount = Number(payment.amount) || 0;
  const balance = Math.max(0, total - receivedToDate);
  const no = receiptNumber(payment.id);

  return (
    <Document title={`Receipt ${no}`} author="Meteoric">
      <DocPage
        logo={logo}
        display="Receipt"
        number={`No. ${String(payment.id).padStart(4, "0")}`}
      >
        <Cols3>
          <Col label="Received from" lines={clientLines(client)} />
          <Col
            label="Against"
            lines={[
              `Invoice No.: ${invoice.invoice_number}`,
              projectName && `Project: ${projectName}`,
            ]}
          />
          <Col
            label="Receipt"
            lines={[
              `Receipt No.: ${no}`,
              payment.paid_at && `Date: ${dmy(payment.paid_at)}`,
              payment.method && `Method: ${payment.method}`,
            ]}
          />
        </Cols3>

        <View style={[t.headRow, { marginTop: 28 }]}>
          <Text style={[t.th, t.cDesc]}>Payment</Text>
          <Text style={[t.th, t.cAmt]}>Amount</Text>
        </View>
        <View style={t.row}>
          <Text style={[t.td, t.cDesc]}>
            {payment.note || "Payment received"}
          </Text>
          <Text style={[t.td, t.cAmt]}>
            {money(amount, curr)}
          </Text>
        </View>

        <View style={t.sum} wrap={false}>
          <View style={t.sumRow}>
            <Text>Invoice total</Text>
            <Text>{money(total, curr)}</Text>
          </View>
          <View style={t.sumRow}>
            <Text>Received to date</Text>
            <Text>{money(receivedToDate, curr)}</Text>
          </View>
          <View style={t.total}>
            <Text style={t.totalLabel}>
              {balance > 0 ? "Balance remaining" : "Paid in full"}
            </Text>
            <Text style={t.totalValue}>
              {money(balance > 0 ? balance : receivedToDate, curr)}
            </Text>
          </View>
        </View>

        <Section label="Note">
          <Body>
            {balance > 0
              ? "This receipt confirms the payment above. Final files and ownership transfer after the full balance is received."
              : "This receipt confirms the payment above. The invoice is now paid in full. Thank you."}
          </Body>
        </Section>
      </DocPage>
    </Document>
  );
}
