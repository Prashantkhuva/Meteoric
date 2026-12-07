import { Document, View, Text, StyleSheet } from "@react-pdf/renderer";
import {
  Body,
  Col,
  Cols3,
  DocPage,
  Section,
  clientLines,
  doc,
  dmy,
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

const s = StyleSheet.create({
  headRow: {
    flexDirection: "row",
    marginTop: 26,
    paddingHorizontal: 4,
    paddingBottom: 7,
    borderBottomWidth: 1,
    borderBottomColor: doc.rule,
  },
  row: {
    flexDirection: "row",
    paddingHorizontal: 4,
    paddingTop: 9,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: doc.rule,
  },
  th: { fontFamily: "Doc-Bold", fontSize: 9, textTransform: "uppercase" },
  td: { fontSize: 9 },
  sum: { marginTop: 10, marginLeft: "auto", marginRight: 4, width: "46%" },
  sumRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    fontSize: 9,
    paddingVertical: 3,
    textTransform: "uppercase",
  },
  sumTotal: {
    flexDirection: "row",
    justifyContent: "space-between",
    fontFamily: "Doc-Bold",
    fontSize: 10.5,
    marginTop: 10,
    textTransform: "uppercase",
  },
});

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
        number={`No ${String(payment.id).padStart(4, "0")}`}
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

        <View style={s.headRow}>
          <Text style={[s.th, { flex: 1 }]}>Payment</Text>
          <Text style={[s.th, { width: 110, textAlign: "right" }]}>Amount</Text>
        </View>
        <View style={s.row}>
          <Text style={[s.td, { flex: 1 }]}>
            {payment.note || "Payment received"}
          </Text>
          <Text style={[s.td, { width: 110, textAlign: "right" }]}>
            {money(amount, curr)}
          </Text>
        </View>

        <View style={s.sum} wrap={false}>
          <View style={s.sumRow}>
            <Text>Invoice total:</Text>
            <Text>{money(total, curr)}</Text>
          </View>
          <View style={s.sumRow}>
            <Text>Received to date:</Text>
            <Text>{money(receivedToDate, curr)}</Text>
          </View>
          <View style={s.sumTotal}>
            <Text>{balance > 0 ? "Balance remaining:" : "Paid in full"}</Text>
            <Text>{balance > 0 ? money(balance, curr) : ""}</Text>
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
