import {
  Document,
  View,
  Text,
  Image,
  Link,
  StyleSheet,
} from "@react-pdf/renderer";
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

const WISE_BASE = "https://wise.com/pay/business/khuvaprashantdayanandbhai1";
const PAYPAL_ME = "https://paypal.me/Prashantkhuva";

const WISE_LOGO =
  "data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHZpZXdCb3g9IjAgMCAxMDYgMjQiIGZpbGw9Im5vbmUiPjxwYXRoIGZpbGw9IiMxNjMzMDAiIGQ9Ik01OC43Mzc3LjM1ODgwM2g2LjQ5ODJMNjEuOTY2OCAyMy42ODFoLTYuNDk4M0w1OC43Mzc3LjM1ODgwM1ptLTguMTkyMiAwTDQ2LjE2MDIgMTMuNzk0IDQ0LjI0NjUuMzU4ODAzaC00LjU0NDhMMzMuOTYwOCAxMy43NTQxIDMzLjI0MzMuMzU4ODAzaC02LjI5OTFMMjkuMTM2OSAyMy42ODFoNS4yMjI2TDQwLjgxOCA4LjkzMDIyIDQzLjA5MDQgMjMuNjgxaDUuMTQyOEw1Ni43MjQ5LjM1ODgwM2gtNi4xNzk0Wk0xMDUuMTAzIDEzLjkxMzZIODkuNjc0NGMuMDc5OCAzLjAyOTkgMS44OTM3IDUuMDIzMyA0LjU2NDggNS4wMjMzIDIuMDEzMyAwIDMuNjA4LTEuMDc2NSA0Ljg0MzktMy4xMjk2bDUuMjA3OSAyLjM2NzRDMTAyLjUwMSAyMS43MDE3IDk4LjcyOSAyNCA5NC4wNzk4IDI0IDg3Ljc0MSAyNCA4My41MzUgMTkuNzM0MiA4My41MzUgMTIuODc3MSA4My41MzUgNS4zNDIyMSA4OC40Nzg0IDAgOTUuNDU1MiAwYzYuMTM5OCAwIDEwLjAwNjggNC4xNDYxOCAxMC4wMDY4IDEwLjYwNDYgMCAxLjA3NjUtLjEyIDIuMTUyOC0uMzU5IDMuMzA5Wm0tNS43ODA3LTQuNDY1MTJjMC0yLjcxMDk1LTEuNTE1LTQuNDI1MjUtMy45NDY4LTQuNDI1MjUtMi41MTE3IDAtNC41ODQ4IDEuNzk0MDItNS4xNDMgNC40MjUyNWg5LjA4OThaTTYuNjMzMjYgNy4zODY4NSAwIDE1LjEzODloMTEuODQ0bDEuMzMwOS0zLjY1NTNIOC4wOTk2NWwzLjEwMTA1LTMuNTg1NTUuMDEtLjA5NTExTDkuMTk0MjQgNC4zMzE5aDkuMDcxOTZsLTcuMDMyMyAxOS4zNDkyaDQuODEyNEwyNC41MzguMzU4ODIzSDIuNjAwMjFMNi42MzMyNiA3LjM4Njg1Wm02OS4xNjc0NC0yLjM2MzZjMi4yOTIzIDAgNC4zMDEgMS4yMzI3MyA2LjA1NTEgMy4zNDU2NWwuOTIxNi02LjU3NDg4QzgxLjE0MjkuNjg3NzA3IDc4LjkzMDMgMCA3NiAwYy01LjgyMDUgMC05LjA4OTYgMy40MDg2NS05LjA4OTYgNy43MzQyMSAwIDIuOTk5OTkgMS42NzQ0IDQuODMzODkgNC40MjUyIDYuMDE5ODlsMS4zMTU2LjU5OGMyLjQ1MTggMS4wNDY2IDMuMTA5NyAxLjU2NDkgMy4xMDk3IDIuNjcxMiAwIDEuMTQ2MS0xLjEwNjQgMS44NzM3LTIuNzkwNyAxLjg3MzctMi43ODA4LjAxLTUuMDMzMi0xLjQxNTMtNi43Mjc2LTMuODQ3MmwtLjkzOSA2LjY5OUM2Ny4yMzMyIDIzLjIyMDEgNjkuNzA2NyAyNCA3Mi45NzAyIDI0YzUuNTMxNSAwIDguOTMwMi0zLjE4OTQgOC45MzAyLTcuNjE0NyAwLTMuMDA5OS0xLjMzNTUtNC45NDM0LTQuNzA0NC02LjQ1ODRsLTEuNDM1MS0uNjc3NzJjLTEuOTkzNC0uODg3MDgtMi42NzExLTEuMzc1NDMtMi42NzExLTIuMzUyMTYgMC0xLjA1NjQ3LjkyNjktMS44NzM3NyAyLjcxMDktMS44NzM3N1oiLz48L3N2Zz4=";

const PAYPAL_LOGO =
  "data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIGZpbGw9Im5vbmUiIHZpZXdCb3g9IjAgMCA0OCA0OCI+DQogIDxwYXRoIGZpbGw9IiNmZmYiIGZpbGwtb3BhY2l0eT0iLjQ1IiBkPSJNMTYuMTMgMzkuMTE1SDguMzY3YTEuMDQxIDEuMDQxIDAgMCAxLTEuMDI2LTEuMmw1LjIzNC0zMy4xNzZhMS4yNzkgMS4yNzkgMCAwIDEgMS4yNjEtMS4wNzloMTMuMzM1YzYuMzE1IDAgMTAuOTA5IDQuNTkyIDEwLjggMTAuMTU3IDMuNzM1IDEuOTUgNS45MTUgNS45MSA1LjIzNCAxMC4yNDdhMTIuNTQ4IDEyLjU0OCAwIDAgMS0xMi4zOSAxMC42MkgyNi44OWExLjI3NSAxLjI3NSAwIDAgMC0xLjI2MSAxLjA4TDIzLjg3IDQ2LjlhMS4yNzYgMS4yNzYgMCAwIDEtMS4yNjIgMS4wNzlIMTUuOTRhMS4wNCAxLjA0IDAgMCAxLTEuMDI2LTEuMTk5bDEuMjE1LTcuNjY0di0uMDAyWiIvPg0KICA8cGF0aCBmaWxsPSIjZmZmIiBmaWwsLW9wYWNpdHk9Ii40NSIgZD0iTTM3Ljk3MyAxMy44MTdhMTEuNjY4IDExLjY2OCAwIDAgMC01LjQ0MS0xLjI5NEgyMS40MTRhMS4yNzcgMS4yNzcgMCAwIDAtMS4yNjEgMS4wOGwtMi4wOTggMTMuMjkzLjAwNi0uMDM1YTEuMjggMS4yOCAwIDAgMSAxLjI1Ni0xLjA0Mmg2LjE0NGExMi41NTMgMTIuNTUzIDAgMCAwIDEyLjM5LTEwLjYyYy4wNzEtLjQ1Ny4xMTMtLjkyLjEyMi0xLjM4MloiLz4NCiAgPHBhdGggZmlsbD0iI2ZmZiIgZD0iTTE2LjEzMyAzOS4xMTVIOC4zNjhhMS4wNDEgMS4wNDEgMCAwIDEtMS4wMjYtMS4ybDUuMjM0LTMzLjE3NmExLjI3OSAxLjI3OSAwIDAgMSAxLjI2MS0xLjA3OWgxMy4zMzVjNi4zMTUgMCAxMC45MDkgNC41OTIgMTAuODAxIDEwLjE1N2ExMS42NyAxMS42NyAwIDAgMC01LjQ0MS0xLjI5NEgyMS40MTRhMS4yNzcgMS4yNzcgMCAwIDAtMS4yNjEgMS4wOGwtMi4wOTggMTMuMjkzLjAwNi0uMDM1LTEuOTI4IDEyLjI1NFoiLz4NCjwvc3ZnPg==";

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
  upi: {
    borderWidth: 1,
    borderColor: doc.ink,
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 4,
  },
});

interface InvoicePDFProps {
  invoice: Invoice;
  client?: Client | null;
  logo?: string | null;
  upiLogo?: string | null;
  wiseCurrency?: string;
  previewUrl?: string;
}

export default function InvoicePDF({
  invoice,
  client,
  logo,
  upiLogo,
  wiseCurrency,
  previewUrl,
}: InvoicePDFProps) {
  const items: InvoiceItem[] = invoice.items || [];
  const line = (i: InvoiceItem) =>
    (Number(i.quantity) || 0) * (Number(i.rate) || 0);
  const subtotal = items.reduce((sum, i) => sum + line(i), 0);
  const tax = Number(invoice.tax) || 0;
  const total = Number(invoice.total) || subtotal + tax;
  const curr = wiseCurrency || invoice.currency || "USD";
  const wiseUrl = `${WISE_BASE}?currency=${curr}&amount=${total.toFixed(2)}`;
  const paypalUrl = `${PAYPAL_ME}/${total.toFixed(2)}${curr}`;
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
          <View style={[s.twoCol, { marginTop: 16 }]} wrap={false}>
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

        {!isPaid && (curr !== "INR" || previewUrl) && (
          <Section label="Pay online">
            <View style={s.payRow}>
              {curr !== "INR" ? (
                <>
                  <Link src={wiseUrl} style={s.wise}>
                    <Image src={WISE_LOGO} style={{ width: 44, height: 10 }} />
                  </Link>
                  <Link src={paypalUrl} style={s.paypal}>
                    <Image
                      src={PAYPAL_LOGO}
                      style={{ width: 14, height: 14 }}
                    />
                  </Link>
                </>
              ) : (
                <Link src={previewUrl + "&rp=1"} style={s.upi}>
                  {upiLogo ? (
                    <Image src={upiLogo} style={{ width: 44, height: 16 }} />
                  ) : (
                    <Text>Pay via UPI</Text>
                  )}
                </Link>
              )}
            </View>
          </Section>
        )}
      </DocPage>
    </Document>
  );
}
