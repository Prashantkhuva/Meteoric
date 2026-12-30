"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import type { BigRow } from "./BigRows";

/** Left, top, width and height in % of the screen, then `false` when the block is not used. */
type Box = [x: number, y: number, w: number, h: number, shown?: false];

/** One entry per service, in the order of `serviceRows`: website, catalogue, landing page, web app. */
const BAR: Box[] = [
  [0, 0, 100, 10.4],
  [0, 0, 100, 10.4],
  [0, 0, 100, 10.4],
  [0, 0, 24, 100],
];
const TITLE: Box[] = [
  [5, 19, 46, 30],
  [5, 16, 60, 8],
  [4, 17, 92, 20],
  [29, 9, 42, 8],
];
const BUTTON: Box[] = [
  [5, 52, 25, 9],
  [75, 14.5, 20, 8.5],
  [34, 86, 32, 9.5],
  [75, 7.5, 20, 8.5],
];
const TILES: { name: string; at: Box[]; order: string }[] = [
  {
    name: "Gear",
    order: "200 pcs",
    at: [
      [54, 16, 41, 46],
      [5, 28, 28.6, 32],
      [21, 38, 58, 44],
      [29, 23, 66, 13],
    ],
  },
  {
    name: "Bearing",
    order: "50 pcs",
    at: [
      [5, 67, 28.6, 29],
      [35.7, 28, 28.6, 32],
      [5, 45, 20, 24, false],
      [29, 38, 66, 13],
    ],
  },
  {
    name: "Hex bolt",
    order: "120 pcs",
    at: [
      [35.7, 67, 28.6, 29],
      [66.4, 28, 28.6, 32],
      [75, 45, 20, 24, false],
      [29, 53, 66, 13],
    ],
  },
  {
    name: "Flange",
    order: "80 pcs",
    at: [
      [66.4, 67, 28.6, 29],
      [5, 63, 28.6, 32],
      [5, 62, 20, 24, false],
      [29, 68, 66, 13],
    ],
  },
  {
    name: "Spring",
    order: "30 pcs",
    at: [
      [35.7, 90, 28.6, 29, false],
      [35.7, 63, 28.6, 32],
      [40, 62, 20, 24, false],
      [29, 83, 66, 13],
    ],
  },
  {
    name: "Pipe bend",
    order: "",
    at: [
      [66.4, 90, 28.6, 29, false],
      [66.4, 63, 28.6, 32],
      [75, 62, 20, 24, false],
      [66.4, 90, 28.6, 13, false],
    ],
  },
];
const TITLES = [
  "Machine parts, made to size",
  "All products",
  "Gears cut to your drawing",
  "Orders today",
];
const BUTTONS = ["Contact us", "Enquire", "Get the price", "Add order"];

const place = ([x, y, w, h, shown]: Box) => ({
  left: `${x}%`,
  top: `${y}%`,
  width: `${w}%`,
  height: `${h}%`,
  ...(shown === false && { opacity: 0, transform: "scale(0.6)" }),
});

/** The services beside one screen. Its blocks move into a new layout for the service in view. */
export default function ServiceShapes({
  items,
  drawings,
}: {
  items: BigRow[];
  drawings: ReactNode[];
}) {
  const listRef = useRef<HTMLUListElement>(null);
  const [step, setStep] = useState(0);

  useEffect(() => {
    const rows = [...listRef.current!.children];
    const phone = window.matchMedia("(max-width: 860px)");
    let observer: IntersectionObserver;
    // The service that crosses this line is in view. On phones the screen covers the upper part.
    const watch = () => {
      observer?.disconnect();
      observer = new IntersectionObserver(
        (entries) =>
          entries.forEach((entry) => {
            if (entry.isIntersecting) setStep(rows.indexOf(entry.target));
          }),
        {
          rootMargin: phone.matches ? "-72% 0px -28% 0px" : "-50% 0px -50% 0px",
        },
      );
      rows.forEach((row) => observer.observe(row));
    };
    watch();
    phone.addEventListener("change", watch);
    return () => {
      phone.removeEventListener("change", watch);
      observer.disconnect();
    };
  }, []);

  const only = (i: number) => ({
    "data-for": i,
    "data-on": step === i ? "" : undefined,
  });

  return (
    <div className="shapes">
      <ul className="shapes-list" ref={listRef}>
        {items.map((item, i) => (
          <li key={item.title} data-active={step === i ? "" : undefined}>
            <div>
              <h3>
                <Link href={item.href!} className="cover-link">
                  {item.title}
                </Link>
              </h3>
              <p>{item.text}</p>
              <i aria-hidden="true">
                <ArrowRight size={24} strokeWidth={1.5} />
              </i>
            </div>
          </li>
        ))}
      </ul>

      <div className="shapes-hold">
        {/* A picture of the service named beside it. */}
        <div className="shapes-screen" data-step={step} aria-hidden="true">
          <div className="shapes-bar" style={place(BAR[step])}>
            <span data-for="site" data-on={step < 3 ? "" : undefined}>
              <em>Home</em>
              <em>Products</em>
              <em>Contact</em>
            </span>
            <span className="is-side" {...only(3)}>
              <em>Orders</em>
              <em>Products</em>
              <em>Buyers</em>
            </span>
          </div>
          <p className="shapes-title" style={place(TITLE[step])}>
            {TITLES.map((title, i) => (
              <span key={title} {...only(i)}>
                {title}
              </span>
            ))}
          </p>
          {TILES.map((tile, n) => (
            <div
              key={tile.name}
              className={`shapes-tile ${n === 0 && step % 2 === 0 ? "is-plain" : ""}`}
              style={place(tile.at[step])}
            >
              {drawings[n]}
              <b>{tile.name}</b>
              <span {...only(3)}>{tile.order}</span>
              <span className={n === 0 ? "is-new" : undefined} {...only(3)}>
                {n === 0 ? "New" : n < 3 ? "Packed" : "Sent"}
              </span>
            </div>
          ))}
          <div className="shapes-button" style={place(BUTTON[step])}>
            {BUTTONS.map((label, i) => (
              <span key={label} {...only(i)}>
                {label}
              </span>
            ))}
          </div>
        </div>
        <p className="shapes-note">Example screens</p>
      </div>
    </div>
  );
}
