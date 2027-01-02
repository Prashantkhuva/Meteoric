import { useEffect, useRef, useState } from "react";
import type { KeyboardEvent } from "react";
import { Check, ChevronDown, Search } from "lucide-react";
import { COUNTRY_CODES } from "@/lib/phone";

export interface CountryCodeProps {
  value: string;
  onChange: (code: string) => void;
}

/** Countries that match the search. A typed code that is not in the list can be used as it is. */
function search(text: string) {
  const query = text.trim().toLowerCase();
  const digits = query.replace(/\D/g, "");
  const found = COUNTRY_CODES.filter(
    (c) =>
      c.name.toLowerCase().includes(query) ||
      (digits && c.code.slice(1).startsWith(digits)),
  );
  const isNew =
    /^[1-9]\d{0,3}$/.test(digits) &&
    !COUNTRY_CODES.some((c) => c.code === `+${digits}`);
  return isNew
    ? [...found, { code: `+${digits}`, name: "Use this code" }]
    : found;
}

/** The country code in front of the phone number: a list with search, and a bottom sheet on phones. */
export default function CountryCode({ value, onChange }: CountryCodeProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const button = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const rows = search(query);

  function toggle() {
    setQuery("");
    setActive(
      Math.max(
        0,
        COUNTRY_CODES.findIndex((c) => c.code === value),
      ),
    );
    setOpen(!open);
  }

  function choose(code: string | undefined) {
    if (!code) return;
    onChange(code);
    setOpen(false);
  }

  useEffect(() => {
    if (!open) return;
    // On touch screens the keyboard would cover the list, so it opens only on a tap in the search.
    if (!matchMedia("(pointer: coarse)").matches)
      input.current?.focus({ preventScroll: true });
    panel.current?.scrollIntoView({ block: "nearest" });
    const onDown = (e: PointerEvent) => {
      const target = e.target as Node;
      if (!panel.current?.contains(target) && !button.current?.contains(target))
        setOpen(false);
    };
    document.addEventListener("pointerdown", onDown);
    return () => document.removeEventListener("pointerdown", onDown);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const list = panel.current?.querySelector("ul");
    const row = list?.querySelector<HTMLElement>("[data-active]");
    if (!list || !row) return;
    const top = row.offsetTop - 6;
    const bottom = row.offsetTop + row.offsetHeight + 6;
    if (top < list.scrollTop) list.scrollTop = top;
    else if (bottom > list.scrollTop + list.clientHeight)
      list.scrollTop = bottom - list.clientHeight;
  }, [open, active, query]);

  function onKeyDown(e: KeyboardEvent) {
    if (!open) return;
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      const move = e.key === "ArrowDown" ? 1 : -1;
      if (rows.length) setActive((active + move + rows.length) % rows.length);
    } else if (e.key === "Enter") {
      e.preventDefault();
      choose(rows[active]?.code);
    } else if (e.key === "Escape") {
      // Marks the key as used, so the form itself stays open.
      e.preventDefault();
      setOpen(false);
      button.current?.focus({ preventScroll: true });
    } else if (e.key === "Tab") {
      setOpen(false);
    }
  }

  return (
    <div className="enq-cc" onKeyDown={onKeyDown}>
      <button
        ref={button}
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={`Country code, ${value}`}
        onClick={toggle}
        className="enq-cc-button"
      >
        {value}
        <ChevronDown size={18} strokeWidth={1.6} aria-hidden="true" />
      </button>
      {open && (
        <>
          <div className="enq-cc-shade" />
          <div ref={panel} className="enq-cc-panel">
            <label>
              <Search size={19} strokeWidth={1.6} aria-hidden="true" />
              <input
                ref={input}
                role="combobox"
                aria-expanded="true"
                aria-controls="enq-cc-list"
                aria-activedescendant={
                  rows.length ? `enq-cc-${active}` : undefined
                }
                aria-label="Search country or code"
                placeholder="Search country or code"
                autoComplete="off"
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setActive(0);
                }}
              />
            </label>
            <ul id="enq-cc-list" role="listbox" aria-label="Country codes">
              {rows.map((c, i) => (
                <li
                  key={c.code}
                  id={`enq-cc-${i}`}
                  role="option"
                  aria-selected={c.code === value}
                  data-active={i === active || undefined}
                  onClick={() => choose(c.code)}
                >
                  <span>{c.name}</span>
                  <span>{c.code}</span>
                  {c.code === value && <Check size={16} aria-hidden="true" />}
                </li>
              ))}
            </ul>
            {!rows.length && (
              <p role="status">No match. Type the code instead, like +998.</p>
            )}
          </div>
        </>
      )}
    </div>
  );
}
