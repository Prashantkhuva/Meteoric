import type { ReactNode } from "react";

/** One part of the drawing. It draws itself when `on` turns true. */
function Part({ on, children }: { on: boolean; children: ReactNode }) {
  return <g data-on={on}>{children}</g>;
}

const Box = (p: {
  x: number;
  y: number;
  w: number;
  h: number;
  r?: number;
  fill?: boolean;
}) => (
  <rect
    pathLength={1}
    x={p.x}
    y={p.y}
    width={p.w}
    height={p.h}
    rx={p.r ?? 8}
    className={p.fill ? "fill" : undefined}
  />
);

const Line = (p: { x: number; y: number; w: number; dark?: boolean }) => (
  <path
    pathLength={1}
    d={`M${p.x} ${p.y}h${p.w}`}
    className={p.dark ? undefined : "light"}
  />
);

/** The first words of the message, on two short lines. */
export function noteLines(details: string): [string, string] {
  const text = details.trim().replace(/\s+/g, " ");
  if (text.length <= 24) return [text, ""];
  const space = text.lastIndexOf(" ", 24);
  const cut = space > 0 ? space : 24;
  const rest = text.slice(cut).trim();
  return [
    text.slice(0, cut),
    rest.length > 23 ? `${rest.slice(0, 22).trim()}…` : rest,
  ];
}

export interface EnquiryArtProps {
  services: string[];
  name: string;
  details: string;
  sent: boolean;
}

/** A website that takes shape from the visitor's own choices. */
export default function EnquiryArt({
  services,
  name,
  details,
  sent,
}: EnquiryArtProps) {
  const has = (service: string) => services.includes(service);
  const [first, second] = noteLines(details);

  return (
    <svg className="enq-win" viewBox="0 0 560 420">
      <Part on>
        <Box x={30} y={30} w={440} h={340} r={14} fill />
        <path pathLength={1} d="M30 72h440" />
        {[50, 65, 80].map((x) => (
          <circle key={x} pathLength={1} cx={x} cy={51} r={4} />
        ))}
      </Part>
      <Part on={!!name}>
        <text x={104} y={56}>
          {name.slice(0, 34)}
        </text>
      </Part>
      <Part on={has("Websites")}>
        <Line x={54} y={108} w={170} dark />
        <Line x={54} y={128} w={130} dark />
        <Line x={54} y={152} w={150} />
        <Line x={54} y={166} w={120} />
        <Box x={290} y={96} w={156} h={92} />
        <path pathLength={1} d="M290 168l44-40 34 30 24-20 54 46" />
        <circle pathLength={1} cx={420} cy={118} r={8} />
      </Part>
      <Part on={has("Landing pages")}>
        <Box x={54} y={182} w={104} h={30} r={15} />
        <Line x={78} y={197} w={56} dark />
      </Part>
      <Part on={has("Product catalogues")}>
        {[54, 188, 322].map((x) => (
          <g key={x}>
            <Box x={x} y={236} w={124} h={108} />
            <path
              pathLength={1}
              d={`M${x + 40} 272l22-14 22 14v24l-22 13-22-13z M${x + 40} 272l22 12 22-12 M${x + 62} 284v25`}
            />
            <Line x={x + 14} y={328} w={60} />
          </g>
        ))}
      </Part>
      <Part on={has("Web apps")}>
        <Box x={372} y={210} w={160} h={120} r={12} fill />
        <path pathLength={1} d="M414 210v120" />
        {[236, 258, 280, 302].map((y) => (
          <g key={y}>
            <Line x={384} y={y} w={18} />
            <Line x={428} y={y} w={86} />
          </g>
        ))}
      </Part>
      <Part on={has("Software products")}>
        <Box x={340} y={296} w={170} h={104} r={12} fill />
        <path pathLength={1} d="M358 380l30-34 26 18 34-44 44 22" />
        <Line x={358} y={384} w={134} />
      </Part>
      <Part on={has("Not sure yet") && services.length === 1}>
        <circle pathLength={1} className="fill" cx={250} cy={215} r={46} />
        <path
          pathLength={1}
          d="M236 203a14 14 0 1 1 20 13c-5 3-6 5-6 11M250 237v.5"
        />
      </Part>
      <Part on={!!first}>
        <path
          className="fill"
          pathLength={1}
          d="M14 246h196a12 12 0 0 1 12 12v44a12 12 0 0 1-12 12H44l-18 16v-16H14a12 12 0 0 1-12-12v-44a12 12 0 0 1 12-12z"
        />
        <text x={18} y={276}>
          {first}
        </text>
        <text x={18} y={296}>
          {second}
        </text>
      </Part>
      <Part on={sent}>
        <circle pathLength={1} className="fill" cx={470} cy={40} r={34} />
        <path pathLength={1} d="M455 41l11 11 20-23" />
      </Part>
    </svg>
  );
}
