import type { CSSProperties, ReactNode } from "react";
import { Body, Head, Html, Img, Preview } from "react-email";

/** The shared look of every email: black header with the arch, white page, plain rows. */
export const SITE_URL = "https://withmeteoric.com";

const INK = "#111111";
const HEADER = "#0c0c0c";
const FOG = "#f3f3f2";
const SOFT = "#3a3a3a";
const GREY = "#666666";
const FONT = "Bricolage, 'Helvetica Neue', Helvetica, Arial, sans-serif";
const HAIRLINE = "1px solid #d9d9d9";

/** The flat gradient keeps Gmail's dark mode from changing the colour. */
const fill = (color: string): CSSProperties => ({
  backgroundColor: color,
  backgroundImage: `linear-gradient(${color}, ${color})`,
});

// The font sits inside "@media screen" because Outlook shows Times when it reads a font rule.
const css = `
:root { color-scheme: light; supported-color-schemes: light; }
@media screen {
  @font-face { font-family: Bricolage; src: url(${SITE_URL}/fonts/bricolage.woff2) format("woff2"); font-weight: 200 800; }
}
@media (max-width: 480px) {
  .m-head { padding: 26px 24px 22px !important; }
  .m-body { padding: 22px 24px 30px !important; }
  .m-foot { padding: 0 24px 34px !important; }
  .m-title { font-size: 34px !important; margin-top: 40px !important; }
  .m-big { font-size: 42px !important; }
}`;

const table = {
  role: "presentation",
  width: "100%",
  cellPadding: 0,
  cellSpacing: 0,
  border: 0,
} as const;

export interface EmailLayoutProps {
  /** The line that mail apps show next to the subject. */
  preview?: string;
  title?: string;
  /** For an amount or a code: larger letters. */
  big?: boolean;
  /** Ends with the founder's name. Off for codes and team emails. */
  signed?: boolean;
  children: ReactNode;
}

export function EmailLayout({
  preview,
  title,
  big = false,
  signed = false,
  children,
}: EmailLayoutProps) {
  return (
    <Html lang="en">
      <Head>
        <meta name="color-scheme" content="light" />
        <meta name="supported-color-schemes" content="light" />
        <style>{css}</style>
      </Head>
      {preview && <Preview>{preview}</Preview>}
      <Body
        bgcolor={FOG}
        style={{ margin: 0, padding: 0, fontFamily: FONT, ...fill(FOG) }}
      >
        <table {...table}>
          <tbody>
            <tr>
              <td align="center" style={{ padding: "0 0 44px" }}>
                <table
                  {...table}
                  bgcolor="#ffffff"
                  style={{ maxWidth: "600px", ...fill("#ffffff") }}
                >
                  <tbody>
                    <tr>
                      <td
                        className="m-head"
                        align="left"
                        bgcolor={HEADER}
                        style={{
                          padding: `34px 48px ${title ? 28 : 14}px`,
                          ...fill(HEADER),
                        }}
                      >
                        <Img
                          src={`${SITE_URL}/email/logo.png`}
                          alt="Meteoric"
                          width="140"
                          height="32"
                          style={{
                            display: "block",
                            border: 0,
                            color: "#ffffff",
                            fontSize: "20px",
                          }}
                        />
                        {title && (
                          <h1
                            className={big ? "m-title m-big" : "m-title"}
                            style={{
                              margin: `${big ? 44 : 52}px 0 0`,
                              color: "#ffffff",
                              fontFamily: FONT,
                              fontSize: big ? "64px" : "42px",
                              fontWeight: 300,
                              letterSpacing: "-0.04em",
                              lineHeight: 1.04,
                              overflowWrap: "anywhere",
                            }}
                          >
                            {title}
                          </h1>
                        )}
                      </td>
                    </tr>
                    <tr>
                      <td style={{ fontSize: 0, lineHeight: 0 }}>
                        <Img
                          src={`${SITE_URL}/email/arch.png`}
                          alt=""
                          width="600"
                          style={{
                            display: "block",
                            width: "100%",
                            height: "auto",
                            border: 0,
                          }}
                        />
                      </td>
                    </tr>
                    <tr>
                      <td
                        className="m-body"
                        align="left"
                        style={{ padding: "26px 48px 36px" }}
                      >
                        {children}
                        {signed && (
                          <p
                            style={{
                              margin: "6px 0 0",
                              color: INK,
                              fontSize: "17px",
                              lineHeight: 1.5,
                            }}
                          >
                            Prashant
                            <br />
                            <span style={{ color: GREY }}>Meteoric</span>
                          </p>
                        )}
                      </td>
                    </tr>
                    <tr>
                      <td
                        className="m-foot"
                        align="left"
                        style={{ padding: "0 48px 40px" }}
                      >
                        <p
                          style={{
                            margin: 0,
                            paddingTop: "18px",
                            borderTop: HAIRLINE,
                            color: GREY,
                            fontSize: "15px",
                            lineHeight: 1.5,
                          }}
                        >
                          Meteoric. Websites for manufacturers, hotels and small
                          businesses.
                          <br />
                          <a href={SITE_URL} style={{ color: INK }}>
                            withmeteoric.com
                          </a>
                        </p>
                      </td>
                    </tr>
                  </tbody>
                </table>
              </td>
            </tr>
          </tbody>
        </table>
      </Body>
    </Html>
  );
}

export function P({ children }: { children: ReactNode }) {
  return (
    <p
      style={{
        margin: "0 0 16px",
        color: SOFT,
        fontSize: "17px",
        lineHeight: 1.6,
      }}
    >
      {children}
    </p>
  );
}

export function Strong({
  late = false,
  children,
}: {
  late?: boolean;
  children: ReactNode;
}) {
  return (
    <strong style={{ color: late ? "#b3261e" : INK, fontWeight: 500 }}>
      {children}
    </strong>
  );
}

export function Subtitle({ children }: { children: ReactNode }) {
  return (
    <h2
      style={{
        margin: "10px 0",
        color: INK,
        fontSize: "22px",
        fontWeight: 400,
        letterSpacing: "-0.02em",
        lineHeight: 1.3,
      }}
    >
      {children}
    </h2>
  );
}

export function Quote({ children }: { children: ReactNode }) {
  return (
    <p
      style={{
        margin: "0 0 26px",
        color: INK,
        fontSize: "24px",
        fontWeight: 300,
        letterSpacing: "-0.02em",
        lineHeight: 1.35,
        overflowWrap: "anywhere",
        whiteSpace: "pre-line",
      }}
    >
      “{children}”
    </p>
  );
}

export function Button({
  href,
  children,
}: {
  href?: string;
  children: ReactNode;
}) {
  return (
    <table
      role="presentation"
      cellPadding={0}
      cellSpacing={0}
      border={0}
      style={{ margin: "8px 0 26px" }}
    >
      <tbody>
        <tr>
          <td bgcolor={INK} style={{ borderRadius: "99px", ...fill(INK) }}>
            <a
              href={href}
              style={{
                display: "inline-block",
                padding: "17px 32px",
                color: "#ffffff",
                fontFamily: FONT,
                fontSize: "17px",
                fontWeight: 500,
                textDecoration: "none",
              }}
            >
              {children}
            </a>
          </td>
        </tr>
      </tbody>
    </table>
  );
}

/** Label and value rows. A row without a value is left out. */
export function Rows({ rows }: { rows: Array<[string, ReactNode]> }) {
  const shown = rows.filter(([, value]) => value);
  if (!shown.length) return null;
  const cell: CSSProperties = {
    borderTop: HAIRLINE,
    fontSize: "16px",
    lineHeight: 1.45,
  };
  return (
    <table
      {...table}
      style={{ margin: "6px 0 26px", borderCollapse: "collapse" }}
    >
      <tbody>
        {shown.map(([label, value]) => (
          <tr key={label}>
            <td
              valign="top"
              width="34%"
              style={{ ...cell, padding: "13px 12px 13px 0", color: GREY }}
            >
              {label}
            </td>
            <td
              valign="top"
              style={{
                ...cell,
                padding: "13px 0",
                color: INK,
                overflowWrap: "anywhere",
                wordBreak: "break-word",
                whiteSpace: "pre-line",
              }}
            >
              {value}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export function Steps({ steps }: { steps: Array<[string, string]> }) {
  const cell: CSSProperties = {
    padding: "14px 0",
    borderTop: HAIRLINE,
    color: INK,
  };
  return (
    <table
      {...table}
      style={{ margin: "6px 0 26px", borderCollapse: "collapse" }}
    >
      <tbody>
        {steps.map(([title, text], i) => (
          <tr key={title}>
            <td
              valign="top"
              width="44"
              style={{
                ...cell,
                fontSize: "24px",
                fontWeight: 300,
                lineHeight: 1.1,
              }}
            >
              {i + 1}
            </td>
            <td style={{ ...cell, fontSize: "17px", lineHeight: 1.45 }}>
              <Strong>{title}</Strong>
              <br />
              <span style={{ color: "#555555" }}>{text}</span>
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export function Attached({ name }: { name: string }) {
  return (
    <p
      style={{
        margin: "0 0 22px",
        padding: "14px 18px",
        borderRadius: "12px",
        color: INK,
        fontSize: "16px",
        overflowWrap: "anywhere",
        ...fill(FOG),
      }}
    >
      Attached: {name}
    </p>
  );
}

export function MailLink({
  href,
  children,
}: {
  href: string;
  children: ReactNode;
}) {
  return (
    <a href={href} style={{ color: INK }}>
      {children}
    </a>
  );
}

/** "Riya" from "Riya Shah", to greet by first name. */
export const firstName = (name?: string | null) =>
  name?.trim().split(/\s+/)[0] || "";
