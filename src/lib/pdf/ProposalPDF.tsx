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
  t,
} from "./doc-kit";
import type {
  ContentNode,
  Lead,
  PricingRow,
  Proposal,
  ProposalContent,
} from "@/lib/types";

const s = StyleSheet.create({
  content: { marginTop: 24 },
  paragraph: { fontSize: 9.5, lineHeight: 1.6, marginBottom: 8 },
  h1: {
    fontFamily: "Display",
    fontSize: 18,
    lineHeight: 1.2,
    marginTop: 12,
    marginBottom: 6,
  },
  h2: {
    fontFamily: "Doc-Bold",
    fontSize: 7.5,
    letterSpacing: 1.3,
    textTransform: "uppercase",
    color: doc.accent,
    marginTop: 12,
    marginBottom: 5,
  },
  listItem: { flexDirection: "row", marginBottom: 3 },
  bullet: { width: 14, fontSize: 9.5, color: doc.accent },
  link: { color: doc.ink, textDecoration: "underline" },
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
            {node.type === "orderedList" ? `${i + 1}.` : "—"}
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
      <DocPage logo={logo} display="Proposal">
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
            <View style={{ marginTop: 4 }}>
              <View style={t.headRow} fixed>
                <Text style={[t.th, t.cDesc]}>Description</Text>
                <Text style={[t.th, t.cQty]}>Qty</Text>
                <Text style={[t.th, t.cRate]}>Rate</Text>
                <Text style={[t.th, t.cAmt]}>Amount</Text>
              </View>
              {pricing.map((row, i) => (
                <View key={i} style={t.row} wrap={false}>
                  <Text style={[t.td, t.cDesc]}>{row.description || ""}</Text>
                  <Text style={[t.td, t.cQty]}>{rowQty(row)}</Text>
                  <Text style={[t.td, t.cRate]}>
                    {money(rowRate(row), curr)}
                  </Text>
                  <Text style={[t.td, t.cAmt]}>
                    {money(rowQty(row) * rowRate(row), curr)}
                  </Text>
                </View>
              ))}
            </View>
            <View style={[t.sum, { marginTop: 10 }]} wrap={false}>
              <View style={[t.total, { marginTop: 0 }]}>
                <Text style={t.totalLabel}>Total</Text>
                <Text style={t.totalValue}>{money(subtotal, curr)}</Text>
              </View>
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
