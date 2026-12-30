import type { ReactNode } from "react";
import { Image, Page, Text, View, StyleSheet } from "@react-pdf/renderer";

export * from "./doc-utils";

// Document style shared by invoice, receipt, proposal, agreement, welcome and acceptance PDFs:
// white paper, black text, black accents for labels, Bricolage Grotesque titles.
// Units are PDF points (A4 = 595 x 842).
export const doc = {
  paper: "#FFFFFF",
  ink: "#000000",
  muted: "#555555",
  accent: "#000000", // black; labels and the title rule only
  rule: "#D4D4D4", // hairlines; react-pdf borders ignore rgba
  band: "#F2F2F2", // total row background
  padX: 48,
  padTop: 44,
  padBottom: 72, // room for the fixed footer
};

const s = StyleSheet.create({
  page: {
    backgroundColor: doc.paper,
    color: doc.ink,
    paddingTop: doc.padTop,
    paddingBottom: doc.padBottom,
    paddingHorizontal: doc.padX,
    fontFamily: "Doc",
    // No page-level lineHeight: it stops the absolute footer from rendering (react-pdf 4).
    fontSize: 9.5,
  },
  top: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  logo: { height: 26 },
  site: { fontSize: 7.5, letterSpacing: 1.4, color: doc.muted },
  titleRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-end",
    marginTop: 30,
    paddingBottom: 12,
    borderBottomWidth: 0.8,
    borderBottomColor: doc.ink,
  },
  title: {
    fontFamily: "Display",
    fontSize: 46,
    lineHeight: 1,
    letterSpacing: -1.8,
  },
  number: { fontSize: 10, color: doc.muted, marginBottom: 6 },
  accent: { width: 36, height: 2, backgroundColor: doc.accent },
  label: {
    fontFamily: "Doc-Bold",
    fontSize: 7,
    letterSpacing: 1.4,
    textTransform: "uppercase",
    color: doc.accent,
    marginBottom: 7,
  },
  body: { fontSize: 9.5, lineHeight: 1.6 },
  cols3: { flexDirection: "row", marginTop: 26, gap: 24 },
  col: { flex: 1 },
  colLine: { fontSize: 9, lineHeight: 1.6, color: doc.muted },
  colLead: { fontFamily: "Doc-Bold", fontSize: 9.5, lineHeight: 1.6 },
  block: { marginTop: 22 },
  footer: {
    position: "absolute",
    left: doc.padX,
    right: doc.padX,
    bottom: 30,
    flexDirection: "row",
    justifyContent: "space-between",
    paddingTop: 9,
    borderTopWidth: 0.5,
    borderTopColor: doc.rule,
    fontSize: 7.5,
    color: doc.muted,
  },
});

// Table and totals styles shared by the invoice, receipt and proposal pricing tables.
export const t = StyleSheet.create({
  headRow: {
    flexDirection: "row",
    paddingBottom: 7,
    borderBottomWidth: 0.8,
    borderBottomColor: doc.ink,
  },
  row: {
    flexDirection: "row",
    paddingTop: 10,
    paddingBottom: 10,
    borderBottomWidth: 0.5,
    borderBottomColor: doc.rule,
  },
  th: {
    fontFamily: "Doc-Bold",
    fontSize: 7,
    letterSpacing: 1.2,
    textTransform: "uppercase",
    color: doc.muted,
  },
  td: { fontSize: 9.5, lineHeight: 1.5 },
  cDesc: { flex: 1, paddingRight: 12 },
  cQty: { width: 40, textAlign: "center" },
  cRate: { width: 84, textAlign: "right" },
  cAmt: { width: 84, textAlign: "right" },
  sum: { marginTop: 14, marginLeft: "auto", width: "48%" },
  sumRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    fontSize: 9,
    paddingVertical: 3,
    paddingHorizontal: 10,
    color: doc.muted,
  },
  total: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginTop: 8,
    paddingVertical: 10,
    paddingHorizontal: 10,
    backgroundColor: doc.band,
  },
  totalLabel: {
    fontFamily: "Doc-Bold",
    fontSize: 7.5,
    letterSpacing: 1.2,
    textTransform: "uppercase",
    lineHeight: 1,
  },
  totalValue: { fontFamily: "Doc-Bold", fontSize: 13, lineHeight: 1 },
});

export function DocPage({
  logo,
  display,
  number,
  children,
}: {
  logo?: string | null;
  display: string;
  number?: string;
  children: ReactNode;
}) {
  return (
    <Page size="A4" style={s.page}>
      <View style={s.top}>
        {logo ? <Image style={s.logo} src={logo} /> : <View />}
        <Text style={s.site}>WITHMETEORIC.COM</Text>
      </View>
      <View style={s.titleRow} wrap={false}>
        <Text style={s.title}>{display}</Text>
        {number ? <Text style={s.number}>{number}</Text> : null}
      </View>
      <View style={s.accent} />
      {children}
      <View style={s.footer} fixed>
        <Text>Meteoric · contact@withmeteoric.com</Text>
        <Text
          render={({ pageNumber, totalPages }) =>
            `${display} · ${pageNumber} / ${totalPages}`
          }
        />
      </View>
    </Page>
  );
}

export function Label({ children }: { children: ReactNode }) {
  return <Text style={s.label}>{children}</Text>;
}

export function Body({
  children,
  bold,
}: {
  children: ReactNode;
  bold?: boolean;
}) {
  return (
    <Text style={[s.body, bold ? { fontFamily: "Doc-Bold" } : {}]}>
      {children}
    </Text>
  );
}

export function Section({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}) {
  return (
    <View style={s.block} wrap={false}>
      <Label>{label}</Label>
      {children}
    </View>
  );
}

export function Cols3({ children }: { children: ReactNode }) {
  return <View style={s.cols3}>{children}</View>;
}

// First line (a name or number) is the lead; the rest are quieter detail lines.
export function Col({
  label,
  lines,
}: {
  label: string;
  lines: (string | null | undefined | false)[];
}) {
  return (
    <View style={s.col}>
      <Label>{label}</Label>
      {lines.filter(Boolean).map((l, i) => (
        <Text key={i} style={i === 0 ? s.colLead : s.colLine}>
          {l}
        </Text>
      ))}
    </View>
  );
}

export function Bullets({ items }: { items: string[] }) {
  return (
    <View>
      {items.map((it, i) => (
        <View key={i} style={{ flexDirection: "row" }}>
          <Text style={[s.body, { width: 14, color: doc.accent }]}>—</Text>
          <Text style={[s.body, { flex: 1 }]}>{it}</Text>
        </View>
      ))}
    </View>
  );
}

export function SignLines({ left, right }: { left: string; right: string }) {
  const line = {
    flex: 1,
    borderTopWidth: 0.8,
    borderTopColor: doc.ink,
    paddingTop: 6,
    fontSize: 7.5,
    letterSpacing: 1,
    textTransform: "uppercase" as const,
    color: doc.muted,
  };
  return (
    <View style={{ flexDirection: "row", gap: 32, marginTop: 44 }} wrap={false}>
      <Text style={line}>{left}</Text>
      <Text style={line}>{right}</Text>
    </View>
  );
}
