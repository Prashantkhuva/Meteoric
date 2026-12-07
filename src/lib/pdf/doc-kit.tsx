import type { ReactNode } from "react";
import { Image, Page, Text, View, StyleSheet } from "@react-pdf/renderer";
import { contentWidth, oswaldEm } from "./doc-utils";

export * from "./doc-utils";

// Light document style shared by invoice, receipt, agreement, welcome and acceptance PDFs.
// Design source: docs/design/pdf-documents.html. Units are PDF points (A4 = 595 x 842).
export const doc = {
  paper: "#E3E0D9",
  ink: "#0F0F0F",
  rule: "#999793", // 35% ink on paper; react-pdf borders ignore rgba
  blue: "#2B59FF",
  blueRule: "#99AAE8", // 40% blue on paper
  padX: 40,
  padTop: 40,
  padBottom: 30,
};

const s = StyleSheet.create({
  page: {
    backgroundColor: doc.paper,
    paddingTop: doc.padTop,
    paddingBottom: doc.padBottom,
    paddingHorizontal: doc.padX,
    fontFamily: "Doc",
    fontSize: 9.5,
    lineHeight: 1.55,
  },
  logo: { height: 30, alignSelf: "flex-start" },
  label: {
    fontFamily: "Doc-Bold",
    fontSize: 9.5,
    textTransform: "uppercase",
    marginBottom: 4,
  },
  body: { fontSize: 9.5, lineHeight: 1.55 },
  cols3: { flexDirection: "row", marginTop: 30, gap: 20 },
  col: { flex: 1 },
  block: { marginTop: 16 },
  displayRow: {
    marginTop: "auto",
    paddingTop: 16,
    flexDirection: "row",
    alignItems: "flex-end",
  },
});

export type Tone = "ink" | "blue";

export function toneColor(tone: Tone) {
  return tone === "blue" ? doc.blue : doc.ink;
}

export function toneRule(tone: Tone) {
  return tone === "blue" ? doc.blueRule : doc.rule;
}

export function DocPage({
  tone = "ink",
  logo,
  display,
  number,
  children,
}: {
  tone?: Tone;
  logo?: string | null;
  display: string;
  number?: string;
  children: ReactNode;
}) {
  const color = toneColor(tone);
  return (
    <Page size="A4" style={[s.page, { color }]}>
      {logo && <Image style={s.logo} src={logo} />}
      {children}
      <DisplayWord word={display} number={number} color={color} />
    </Page>
  );
}

const NUM_SIZE = 30;

function DisplayWord({
  word,
  number,
  color,
}: {
  word: string;
  number?: string;
  color: string;
}) {
  const numText = number ? number.toUpperCase() : "";
  const numLen = numText ? oswaldEm(numText) * NUM_SIZE : 0;
  const numBox = numText ? NUM_SIZE * 1.1 : 0;
  const gap = numText ? 8 : 0;
  const size = Math.floor(
    ((contentWidth - numBox - gap) / oswaldEm(word)) * 0.995,
  );
  return (
    <View style={s.displayRow} wrap={false}>
      <Text
        style={{
          fontFamily: "Oswald-Bold",
          fontSize: size,
          lineHeight: 1,
          textTransform: "uppercase",
          color,
          // Oswald's ascent is taller than the line box, so caps sit ~0.2em below it; lift them back.
          marginBottom: size * 0.2,
        }}
      >
        {word}
      </Text>
      {numText ? (
        <View
          style={{
            width: numBox,
            height: numLen,
            marginLeft: gap,
            position: "relative",
          }}
        >
          <Text
            style={{
              position: "absolute",
              width: numLen,
              height: numBox,
              left: (numBox - numLen) / 2,
              top: (numLen - numBox) / 2,
              transform: "rotate(-90deg)",
              fontFamily: "Oswald-Bold",
              fontSize: NUM_SIZE,
              lineHeight: 1.1,
              color,
            }}
          >
            {numText}
          </Text>
        </View>
      ) : null}
    </View>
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
        <Text key={i} style={s.body}>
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
          <Text style={[s.body, { width: 12 }]}>•</Text>
          <Text style={[s.body, { flex: 1 }]}>{it}</Text>
        </View>
      ))}
    </View>
  );
}

export function SignLines({
  left,
  right,
  tone = "ink",
}: {
  left: string;
  right: string;
  tone?: Tone;
}) {
  const line = {
    flex: 1,
    borderTopWidth: 1,
    borderTopColor: toneRule(tone),
    paddingTop: 6,
  };
  return (
    <View style={{ flexDirection: "row", gap: 28, marginTop: 22 }} wrap={false}>
      <Text style={[line, { fontSize: 9 }]}>{left}</Text>
      <Text style={[line, { fontSize: 9 }]}>{right}</Text>
    </View>
  );
}
