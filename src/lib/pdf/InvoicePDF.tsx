import { Document, View, Text, StyleSheet } from "@react-pdf/renderer";
import {
  Cols3,
  Col,
  DocPage,
  Label,
  Section,
  Body,
  t,
  money,
  dmy,
  clientLines,
  filled,
} from "./doc-kit";
import { invoiceMoney } from "@/lib/invoice-balance";
import type { Client, Invoice, InvoiceItem } from "@/lib/types";

const s = StyleSheet.create({
  table: { marginTop: 28 },
  twoCol: { flexDirection: "row", gap: 28, marginTop: 22 },
});

interface InvoicePDFProps {
  invoice: Invoice;
  client?: Client | null;
  logo?: string | null;
  wiseCurrency?: string;
}

export default function InvoicePDF({
  invoice,
  client,
  logo,
  wiseCurrency,
}: InvoicePDFProps) {
  const items: InvoiceItem[] = invoice.items || [];
  const line = (i: InvoiceItem) =>
    (Number(i.quantity) || 0) * (Number(i.rate) || 0);
  const subtotal = items.reduce((sum, i) => sum + line(i), 0);
  const tax = Number(invoice.tax) || 0;
  const total = Number(invoice.total) || subtotal + tax;
  const curr = wiseCurrency || invoice.currency || "USD";
  const isPaid = invoice.status === "paid";
  const { received, balance } = invoiceMoney({ ...invoice, total });
  const partPaid = !isPaid && received > 0;
  const bank = invoice.bank_account || null;
  const notes = filled(invoice.notes);
  const terms = filled(invoice.terms);

  return (
    <Document title={`Invoice ${invoice.invoice_number}`} author="Meteoric">
      <DocPage
        logo={logo}
        display="Invoice"
        number={`No. ${invoice.invoice_number.replace(/^[A-Za-z]+-/, "")}`}
      >
        <Cols3>
          <Col
            label="From"
            lines={[
              "Meteoric",
              "Email: contact@withmeteoric.com",
              "Web: withmeteoric.com",
            ]}
          />
          <Col label="Billed to" lines={clientLines(client)} />
          <Col
            label="Invoice"
            lines={[
              `Invoice No.: ${invoice.invoice_number}`,
              invoice.created_at && `Invoice Date: ${dmy(invoice.created_at)}`,
              invoice.due_date && `Due Date: ${dmy(invoice.due_date)}`,
              isPaid && `Paid: ${dmy(invoice.paid_at) || "Yes"}`,
            ]}
          />
        </Cols3>

        {items.length > 0 && (
          <View style={s.table}>
            <View style={t.headRow} fixed>
              <Text style={[t.th, t.cDesc]}>Description</Text>
              <Text style={[t.th, t.cQty]}>Qty</Text>
              <Text style={[t.th, t.cRate]}>Rate</Text>
              <Text style={[t.th, t.cAmt]}>Amount</Text>
            </View>
            {items.map((item, i) => (
              <View key={i} style={t.row} wrap={false}>
                <Text style={[t.td, t.cDesc]}>{item.description || ""}</Text>
                <Text style={[t.td, t.cQty]}>
                  {String(item.quantity ?? "")}
                </Text>
                <Text style={[t.td, t.cRate]}>
                  {money(Number(item.rate) || 0, curr)}
                </Text>
                <Text style={[t.td, t.cAmt]}>{money(line(item), curr)}</Text>
              </View>
            ))}
          </View>
        )}

        <View style={t.sum} wrap={false}>
          <View style={t.sumRow}>
            <Text>Subtotal</Text>
            <Text>{money(subtotal, curr)}</Text>
          </View>
          {tax > 0 && (
            <View style={t.sumRow}>
              <Text>Tax</Text>
              <Text>{money(tax, curr)}</Text>
            </View>
          )}
          {partPaid && (
            <>
              <View style={t.sumRow}>
                <Text>Total</Text>
                <Text>{money(total, curr)}</Text>
              </View>
              <View style={t.sumRow}>
                <Text>Received</Text>
                <Text>{money(received, curr)}</Text>
              </View>
            </>
          )}
          <View style={t.total}>
            <Text style={t.totalLabel}>
              {isPaid
                ? "Total paid"
                : partPaid
                  ? "Balance due"
                  : // Public links carry no payment rows.
                    invoice.status === "partial"
                    ? "Total"
                    : "Total due"}
            </Text>
            <Text style={t.totalValue}>
              {money(partPaid ? balance : total, curr)}
            </Text>
          </View>
        </View>

        {notes ? (
          <Section label="Notes">
            <Body>{notes}</Body>
          </Section>
        ) : null}

        {(terms || (!isPaid && bank)) && (
          <View style={s.twoCol} wrap={false}>
            <View style={{ flex: 1.4 }}>
              {terms ? (
                <>
                  <Label>Terms &amp; conditions</Label>
                  <Body>{terms}</Body>
                </>
              ) : null}
            </View>
            <View style={{ flex: 1 }}>
              {!isPaid && bank ? (
                <>
                  <Label>Bank details</Label>
                  {bank.bank_name && <Body>Bank: {bank.bank_name}</Body>}
                  {bank.account_holder && (
                    <Body>Name: {bank.account_holder}</Body>
                  )}
                  {bank.account_number && (
                    <Body>A/C No.: {bank.account_number}</Body>
                  )}
                  {bank.iban && <Body>IBAN: {bank.iban}</Body>}
                  {bank.swift_bic && <Body>SWIFT/BIC: {bank.swift_bic}</Body>}
                  {bank.routing_number && (
                    <Body>Routing: {bank.routing_number}</Body>
                  )}
                  {bank.ifsc && <Body>IFSC: {bank.ifsc}</Body>}
                  {bank.upi_id && <Body>UPI: {bank.upi_id}</Body>}
                </>
              ) : null}
            </View>
          </View>
        )}
      </DocPage>
    </Document>
  );
}
