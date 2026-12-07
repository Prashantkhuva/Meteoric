import { Document, View, Text, Image, StyleSheet } from "@react-pdf/renderer";
import {
  Cols3,
  Col,
  DocPage,
  Label,
  Section,
  Body,
  doc,
  money,
  dmy,
  clientLines,
  filled,
} from "./doc-kit";
import type { Client, Invoice, InvoiceItem } from "@/lib/types";

const s = StyleSheet.create({
  table: { marginTop: 26 },
  th: { fontFamily: "Doc-Bold", fontSize: 9, textTransform: "uppercase" },
  headRow: {
    flexDirection: "row",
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
  td: { fontSize: 9, lineHeight: 1.5 },
  cDesc: { flex: 1, paddingRight: 12 },
  cQty: { width: 40, textAlign: "center" },
  cRate: { width: 80, textAlign: "right" },
  cAmt: { width: 80, textAlign: "right" },
  sum: { marginTop: 16, marginLeft: "auto", marginRight: 4, width: "46%" },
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
    marginTop: 14,
    textTransform: "uppercase",
  },
  twoCol: { flexDirection: "row", gap: 28 },
  payRow: { flexDirection: "row", gap: 10, marginTop: 6 },
  wise: {
    backgroundColor: "#9FE870",
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 4,
  },
  paypal: {
    backgroundColor: "#0070BA",
    paddingHorizontal: 16,
    paddingVertical: 6,
    borderRadius: 4,
  },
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
  const bank = invoice.bank_account || null;
  const notes = filled(invoice.notes);
  const terms = filled(invoice.terms);

  return (
    <Document title={`Invoice ${invoice.invoice_number}`} author="Meteoric">
      <DocPage
        logo={logo}
        display="Invoice"
        number={`No ${invoice.invoice_number.replace(/^[A-Za-z]+-/, "")}`}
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
            <View style={s.headRow} fixed>
              <Text style={[s.th, s.cDesc]}>Description</Text>
              <Text style={[s.th, s.cQty]}>Qty</Text>
              <Text style={[s.th, s.cRate]}>Rate</Text>
              <Text style={[s.th, s.cAmt]}>Total</Text>
            </View>
            {items.map((item, i) => (
              <View key={i} style={s.row} wrap={false}>
                <Text style={[s.td, s.cDesc]}>{item.description || ""}</Text>
                <Text style={[s.td, s.cQty]}>
                  {String(item.quantity ?? "")}
                </Text>
                <Text style={[s.td, s.cRate]}>
                  {money(Number(item.rate) || 0, curr)}
                </Text>
                <Text style={[s.td, s.cAmt]}>{money(line(item), curr)}</Text>
              </View>
            ))}
          </View>
        )}

        <View style={s.sum} wrap={false}>
          <View style={s.sumRow}>
            <Text>Sub total:</Text>
            <Text>{money(subtotal, curr)}</Text>
          </View>
          {tax > 0 && (
            <View style={s.sumRow}>
              <Text>Tax:</Text>
              <Text>{money(tax, curr)}</Text>
            </View>
          )}
          <View style={s.sumTotal}>
            <Text>{isPaid ? "Total paid:" : "Total due:"}</Text>
            <Text>{money(total, curr)}</Text>
          </View>
        </View>

        {notes ? (
          <Section label="Notes">
            <Body>{notes}</Body>
          </Section>
        ) : null}

        {(terms || (!isPaid && bank)) && (
          <View style={[s.twoCol, { marginTop: 24 }]} wrap={false}>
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
