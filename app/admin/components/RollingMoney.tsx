"use client";

import { useEffect, useRef, useState } from "react";
import { rollBy } from "@/lib/home-money";

interface RollingMoneyProps {
  value: number;
  format: (value: number) => string;
  /** When this changes, every digit turns once, even if the amount is the same. */
  spin?: string;
}

/** An amount whose digits turn like an odometer. The turning itself is CSS: see .ad-roll in admin.css. */
export function RollingMoney({ value, format, spin }: RollingMoneyProps) {
  const whole = Math.round(value);
  const length = String(whole).length;
  // The most digits shown so far, so a shorter amount folds the extra ones away.
  const [columns, setColumns] = useState(length);
  if (length > columns) setColumns(length);

  // 1000000 written as money: where each digit and comma sits.
  const template = format(10 ** (columns - 1));
  return (
    <span>
      <span className="sr-only">{format(whole)}</span>
      <span aria-hidden="true" className="ad-roll">
        {[...template].map((ch, i) => {
          const right = template.slice(i + 1).replace(/\D/g, "").length;
          if (/\d/.test(ch))
            return (
              <Digit
                key={`d${right}`}
                target={Math.floor(whole / 10 ** right)}
                off={right >= length}
                place={right}
                spin={spin}
              />
            );
          // A comma belongs to the digit on its left.
          const off = ch === "," && right >= length;
          return (
            <span key={`s${right}${ch}`} className="ad-sep" data-off={off}>
              {ch}
            </span>
          );
        })}
      </span>
    </span>
  );
}

interface DigitProps {
  target: number;
  off: boolean;
  place: number;
  spin?: string;
}

function Digit({ target, off, place, spin }: DigitProps) {
  const [at, setAt] = useState(target);
  const last = useRef<number | null>(null);
  useEffect(() => {
    const by = rollBy(last.current, target);
    last.current = target;
    setAt((n) => n + by);
  }, [target, spin]);
  return (
    <span
      className="ad-digit"
      data-off={off}
      style={{ "--n": at, "--d": `${place * 55}ms` } as React.CSSProperties}
    >
      {Array.from({ length: 10 }, (_, i) => (
        <span key={i} style={{ "--i": i } as React.CSSProperties}>
          {i}
        </span>
      ))}
    </span>
  );
}
