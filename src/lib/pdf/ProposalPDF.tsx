import { Document, View, Text, Link, StyleSheet } from "@react-pdf/renderer";
import type { ReactNode } from "react";
import {
  Body,
  Col,
  Cols3,
  DocPage,
  Label,
  Section,
  clientLines,
  dmy,
  doc,
  filled,
  money,
} from "./doc-kit";
import type {
  ContentNode,
  Lead,
  PricingRow,
  Proposal,
  ProposalContent,
} from "@/lib/types";

const BLUE = doc.blue;

const s = StyleSheet.create({
  content: { marginTop: 22 },
  paragraph: { fontSize: 9.5, lineHeight: 1.55, marginBottom: 8 },
  h1: {
    fontFamily: "Doc-Bold",
    fontSize: 13,
    marginTop: 12,
    marginBottom: 6,
  },
  h2: {
    fontFamily: "Doc-Bold",
    fontSize: 9.5,
    textTransform: "uppercase",
    marginTop: 12,
    marginBottom: 4,
  },
  listItem: { flexDirection: "row", marginBottom: 3 },
  bullet: { width: 14, fontSize: 9.5 },
  link: { color: BLUE, textDecoration: "underline" },
  table: { marginTop: 6 },
  headRow: {
    flexDirection: "row",
    paddingHorizontal: 4,
    paddingBottom: 7,
    borderBottomWidth: 1,
    borderBottomColor: doc.blueRule,
  },
  row: {
    flexDirection: "row",
    paddingHorizontal: 4,
    paddingTop: 9,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: doc.blueRule,
  },
  th: { fontFamily: "Doc-Bold", fontSize: 9, textTransform: "uppercase" },
  td: { fontSize: 9, lineHeight: 1.5 },
  cDesc: { flex: 1, paddingRight: 12 },
  cQty: { width: 40, textAlign: "center" },
  cRate: { width: 80, textAlign: "right" },
  cAmt: { width: 80, textAlign: "right" },
  total: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginTop: 10,
    marginLeft: "auto",
    marginRight: 4,
    width: "46%",
    fontFamily: "Doc-Bold",
    fontSize: 10.5,
    textTransform: "uppercase",
  },
});

function ProposalContentNode({ node }: { node: ContentNode }) {
  if (!node) return null;
  switch (node.type) {
    case "paragraph":
      return (
        <Text style={s.paragraph}>
          <InlineContent content={node.content} />
        </Text>
      );
    case "heading":
      return (
        <Text style={(node.attrs?.level || 2) === 1 ? s.h1 : s.h2}>
          <InlineContent content={node.content} />
        </Text>
      );
    case "bulletList":
    case "orderedList":
      return (node.content || []).map((item, i) => (
        <View key={i} style={s.listItem}>
          <Text style={s.bullet}>
            {node.type === "orderedList" ? `${i + 1}.` : "•"}
          </Text>
          <Text style={[s.paragraph, { flex: 1, marginBottom: 0 }]}>
            <InlineContent content={item.content} />
          </Text>
        </View>
      ));
    default:
      return Array.isArray(node.content)
        ? node.content.map((child, i) => (
            <ProposalContentNode key={i} node={child} />
          ))
        : null;
  }
}

function InlineContent({ content }: { content?: ContentNode[] }) {
  if (!Array.isArray(content)) return null;
  return content.map((node, i) => {
    if (node.type === "hardBreak") return "\n";
    // List items wrap their text in a paragraph node; render its inline children.
    if (node.type === "paragraph")
      return <InlineContent key={i} content={node.content} />;
    if (node.type !== "text") return null;
    let text: ReactNode = typeof node.text === "string" ? node.text : "";
    for (const mark of node.marks || []) {
      if (mark.type === "bold")
        text = (
          <Text key={i} style={{ fontFamily: "Doc-Bold" }}>
            {text}
          </Text>
        );
      else if (mark.type === "italic")
        text = (
          <Text key={i} style={{ fontFamily: "Inter-Italic" }}>
            {text}
          </Text>
        );
      else if (mark.type === "underline")
        text = (
          <Text key={i} style={{ textDecoration: "underline" }}>
            {text}
          </Text>
        );
      else if (mark.type === "link") {
        const href = mark.attrs?.href || "";
        const safe = /^(https?:|mailto:)/.test(href) ? href : "";
        text = (
          <Link key={i} src={safe} style={s.link}>
            {text}
          </Link>
        );
      }
    }
    return <Text key={i}>{text}</Text>;
  });
}

interface ProposalPDFProps {
  proposal: Proposal;
  lead?: Lead | null;
  logo?: string | null;
}

export default function ProposalPDF({
  proposal,
  lead,
  logo,
}: ProposalPDFProps) {
  const content: ProposalContent | string | null | undefined =
    proposal.content;

  let pricingRows: string | PricingRow[] | null | undefined = proposal.pricing;
  if (typeof pricingRows === "string") {
    try {
      pricingRows = JSON.parse(pricingRows);
    } catch {
      pricingRows = null;
    }
  }
  const pricing = Array.isArray(pricingRows)
    ? pricingRows.filter(
        (r) => r && (r.description || Number(r.rate || r.amount) > 0),
      )
    : [];
  const curr = proposal.currency || "USD";
  const rowQty = (r: PricingRow) => Number(r.quantity) || 1;
  const rowRate = (r: PricingRow) => Number(r.rate || r.amount) || 0;
  const subtotal = pricing.reduce((sum, r) => sum + rowQty(r) * rowRate(r), 0);
  const timeline = filled(proposal.timeline);
  const terms = filled(proposal.terms);

  return (
    <Document title={`Proposal: ${proposal.title}`} author="Meteoric">
      <DocPage tone="blue" logo={logo} display="Proposal">
        <Cols3>
          <Col
            label="Prepared by"
            lines={[
              "Meteoric",
              "Email: contact@withmeteoric.com",
              "Web: withmeteoric.com",
            ]}
          />
          <Col label="Prepared for" lines={clientLines(lead)} />
          <Col
            label="Proposal"
            lines={[
              proposal.title,
              (proposal.sent_at || proposal.created_at) &&
                `Date: ${dmy(proposal.sent_at || proposal.created_at)}`,
            ]}
          />
        </Cols3>

        <View style={s.content}>
          {content &&
          typeof content === "object" &&
          content.type === "doc" &&
          content.content
            ? content.content.map((node, i) => (
                <ProposalContentNode key={i} node={node} />
              ))
            : typeof content === "string" && filled(content) ? (
                <Text style={s.paragraph}>{content}</Text>
              ) : null}
        </View>

        {pricing.length > 0 && (
          <View style={{ marginTop: 16 }}>
            <Label>Pricing</Label>
            <View style={s.table}>
              <View style={s.headRow} fixed>
                <Text style={[s.th, s.cDesc]}>Description</Text>
                <Text style={[s.th, s.cQty]}>Qty</Text>
                <Text style={[s.th, s.cRate]}>Rate</Text>
                <Text style={[s.th, s.cAmt]}>Amount</Text>
              </View>
              {pricing.map((row, i) => (
                <View key={i} style={s.row} wrap={false}>
                  <Text style={[s.td, s.cDesc]}>{row.description || ""}</Text>
                  <Text style={[s.td, s.cQty]}>{rowQty(row)}</Text>
                  <Text style={[s.td, s.cRate]}>
                    {money(rowRate(row), curr)}
                  </Text>
                  <Text style={[s.td, s.cAmt]}>
                    {money(rowQty(row) * rowRate(row), curr)}
                  </Text>
                </View>
              ))}
            </View>
            <View style={s.total} wrap={false}>
              <Text>Total:</Text>
              <Text>{money(subtotal, curr)}</Text>
            </View>
          </View>
        )}

        {timeline ? (
          <Section label="Timeline">
            <Body>{timeline}</Body>
          </Section>
        ) : null}
        {terms ? (
          <Section label="Terms & conditions">
            <Body>{terms}</Body>
          </Section>
        ) : null}
      </DocPage>
    </Document>
  );
}
