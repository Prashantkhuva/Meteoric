"use client";

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import { gsap, ScrollTrigger } from "@/lib/gsap-setup";

type Point = [x: number, y: number];

/** Right-angle line with round corners, plus the length travelled at every point. */
function roundedPath(points: Point[], radius: number) {
  let d = `M${points[0].join(" ")}`;
  let length = 0;
  let cut = 0;
  const at = [0];
  for (let i = 1; i < points.length; i++) {
    const [px, py] = points[i - 1];
    const [x, y] = points[i];
    const side = Math.hypot(x - px, y - py);
    const next = points[i + 1];
    const r = next
      ? Math.min(radius, side / 2, Math.hypot(next[0] - x, next[1] - y) / 2)
      : 0;
    const back = (ax: number, ay: number, reach: number) => {
      const full = Math.hypot(ax - x, ay - y);
      return `${x + ((ax - x) / full) * reach} ${y + ((ay - y) / full) * reach}`;
    };
    length += side - cut - r;
    d += `L${back(px, py, r)}`;
    if (next && r) {
      const [ax, ay] = points[i - 1];
      const turn = (x - ax) * (next[1] - y) - (y - ay) * (next[0] - x);
      d += `A${r} ${r} 0 0 ${turn > 0 ? 1 : 0} ${back(next[0], next[1], r)}`;
      at.push(length + (Math.PI * r) / 4);
      length += (Math.PI * r) / 2;
    } else {
      at.push(length);
    }
    cut = r;
  }
  return { d, length, at };
}

/** One line from the top of the page (on the homepage: from below the hero) to the footer. It crosses over between sections and follows the scroll. */
export default function FlowLine() {
  const ref = useRef<SVGSVGElement>(null);
  const pathname = usePathname();

  useEffect(() => {
    const svg = ref.current!;
    const main = svg.parentElement!;
    const [base, drawn] = svg.querySelectorAll("path");
    const stops = svg.querySelector<SVGGElement>(".flow-line-stops")!;
    const tip = svg.querySelector<SVGGElement>(".flow-line-tip")!;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)");

    let knots: Point[] = [];
    let marks: number[] = [];
    let total = 0;
    const state = { length: 0 };

    const topOf = (el: HTMLElement) => {
      let y = 0;
      let node: HTMLElement | null = el;
      while (node && node !== main) {
        y += node.offsetTop;
        node = node.offsetParent as HTMLElement | null;
      }
      return y;
    };

    const render = () => {
      if (!total) return;
      const length = Math.min(state.length, total);
      drawn.style.strokeDasharray = `${length} ${total + 1}`;
      const { x, y } = drawn.getPointAtLength(length);
      tip.style.opacity = length > 0 ? "1" : "0";
      tip.setAttribute("transform", `translate(${x} ${y})`);
      marks.forEach((mark, i) =>
        stops.children[i].classList.toggle("is-on", length >= mark),
      );
    };

    const follow = (jump = false) => {
      if (!total) return;
      const y = window.innerHeight * 0.6 - main.getBoundingClientRect().top;
      const i = knots.findIndex((knot) => knot[0] >= y);
      const [y1, l1] = knots[i < 0 ? knots.length - 1 : Math.max(0, i - 1)];
      const [y2, l2] = knots[i < 0 ? knots.length - 1 : i];
      const length = still.matches
        ? total
        : y2 > y1
          ? l1 + ((l2 - l1) * (y - y1)) / (y2 - y1)
          : l2;
      if (jump || still.matches) {
        gsap.killTweensOf(state);
        state.length = length;
        render();
      } else {
        gsap.to(state, {
          length,
          duration: 0.6,
          ease: "power2.out",
          overwrite: true,
          onUpdate: render,
        });
      }
    };

    const build = () => {
      const sections = main.querySelector(".prose-text")
        ? []
        : [...main.querySelectorAll<HTMLElement>(".page-section")];
      total = 0;
      svg.toggleAttribute("data-ready", sections.length > 0);
      if (!sections.length) return;

      const width = main.clientWidth;
      const phone = width <= 860;
      const edge = phone ? 18 : Math.max(32, (width - 1360) / 2 + 32);
      const gutter = phone ? 9 : 20;
      const sides = [width - edge + gutter, edge - gutter];
      const inner = width - edge * 2;
      const end = main.offsetHeight;
      const footer = document.querySelector<HTMLElement>(".site-footer");
      const gap = footer ? parseFloat(getComputedStyle(footer).marginTop) : 0;

      const hero = main.querySelector<HTMLElement>(".home-top");
      const start = hero ? topOf(hero) + hero.offsetHeight : 0;

      const points: Point[] = [[sides[0], start]];
      const turns: { y: number; step: number; first: number }[] = [];
      const dots: { x: number; y: number; first: number }[] = [];
      let side = 0;
      for (const section of sections) {
        const room = parseFloat(getComputedStyle(section).paddingTop);
        const y = topOf(section) + room / 2;
        const last = turns[turns.length - 1]?.y ?? 0;
        if (y - last < 200) continue;
        const step = Math.min(64, room * 0.34);
        const x = edge + (inner * [2, 1, 3][turns.length % 3]) / 4;
        turns.push({ y, step, first: points.length });
        dots.push({ x, y, first: points.length });
        points.push(
          [sides[side], y - step / 2],
          [x, y - step / 2],
          [x, y + step / 2],
          [sides[1 - side], y + step / 2],
        );
        side = 1 - side;
      }
      points.push(
        [sides[side], end + gap * 0.45],
        [width / 2, end + gap * 0.45],
        [width / 2, end + gap + 4],
      );

      const line = roundedPath(points, phone ? 12 : 22);
      total = line.length;
      base.setAttribute("d", line.d);
      drawn.setAttribute("d", line.d);

      // Straight parts follow the scroll exactly. Around a crossing the line gets extra scroll to travel sideways.
      knots = [[start, 0]];
      turns.forEach(({ y, step, first }, i) => {
        const before = y - (turns[i - 1]?.y ?? start);
        const after = (turns[i + 1]?.y ?? end) - y;
        const reach = Math.max(
          step / 2,
          Math.min(170, before * 0.45, after * 0.45),
        );
        knots.push(
          [y - reach, line.at[first] - (reach - step / 2)],
          [y + reach, line.at[first + 3] + (reach - step / 2)],
        );
      });
      const lastTurn = line.at[line.at.length - 3];
      knots.push([end, lastTurn - gap * 0.45], [end + gap + 40, total]);

      marks = dots.map(
        (dot) => (line.at[dot.first + 1] + line.at[dot.first + 2]) / 2,
      );
      stops.replaceChildren(
        ...dots.map(({ x, y }) => {
          const dot = document.createElementNS(svg.namespaceURI, "circle");
          dot.setAttribute("cx", String(x));
          dot.setAttribute("cy", String(y));
          dot.setAttribute("r", phone ? "5" : "7");
          return dot;
        }),
      );
      follow(true);
    };

    build();
    const size = new ResizeObserver(build);
    size.observe(main);
    const trigger = ScrollTrigger.create({
      start: 0,
      end: "max",
      onUpdate: () => follow(),
    });
    return () => {
      size.disconnect();
      trigger.kill();
      gsap.killTweensOf(state);
    };
  }, [pathname]);

  return (
    <svg ref={ref} className="flow-line" aria-hidden="true">
      <path className="flow-line-base" />
      <path />
      <g className="flow-line-stops" />
      <g className="flow-line-tip">
        <circle r="11" />
        <circle r="4" />
      </g>
    </svg>
  );
}
