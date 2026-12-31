"use client";

import { useEffect, useRef, useState } from "react";
import { ChevronDown } from "lucide-react";

export interface ArticleContentsProps {
  /** Same ids as the section headings. */
  items: { id: string; label: string }[];
}

/** Contents beside the article. The line grows while you read. On phones it is a bar below the navbar that opens. */
export default function ArticleContents({ items }: ArticleContentsProps) {
  const ref = useRef<HTMLElement>(null);
  const [active, setActive] = useState(0);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const nav = ref.current!;
    const list = nav.querySelector("ol")!;
    const headings = items.map(({ id }) => document.getElementById(id)!);
    const body = headings[0].closest<HTMLElement>(".article-body")!;
    let frame = 0;

    const update = () => {
      frame = 0;
      const line = window.innerHeight * 0.4;
      const tops = headings.map((el) => el.getBoundingClientRect().top - line);
      const end = body.getBoundingClientRect().bottom - line;
      const now = Math.max(
        0,
        tops.findLastIndex((top) => top <= 0),
      );
      const next = tops[now + 1] ?? end;
      const part = Math.min(
        1,
        Math.max(0, -tops[now] / Math.max(1, next - tops[now])),
      );
      // The line reaches the dot of the current section, then travels to the next one.
      const dots = [...list.children].map(
        (li) => (li as HTMLElement).offsetTop,
      );
      const to = dots[now + 1] ?? list.offsetHeight;
      list.style.setProperty(
        "--read",
        `${dots[now] + (to - dots[now]) * part}px`,
      );
      nav.style.setProperty("--p", String((now + part) / items.length));
      setActive(now);
    };
    const schedule = () => {
      frame ||= requestAnimationFrame(update);
    };

    update();
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
    };
  }, [items]);

  // A long list keeps the current section in view.
  useEffect(() => {
    const list = ref.current!.querySelector("ol")!;
    const item = list.children[active] as HTMLElement;
    list.parentElement!.scrollTo({
      top: item.offsetTop - list.parentElement!.clientHeight / 2,
      behavior: "smooth",
    });
  }, [active]);

  return (
    <nav
      ref={ref}
      className="article-nav"
      aria-label="In this article"
      data-open={open || undefined}
      onKeyDown={(e) => {
        if (e.key === "Escape") setOpen(false);
      }}
    >
      <button
        type="button"
        aria-expanded={open}
        aria-controls="article-contents"
        onClick={() => setOpen(!open)}
      >
        <span className="truncate">{items[active].label}</span>
        <ChevronDown size={18} aria-hidden="true" />
      </button>
      <div className="article-nav-list" id="article-contents">
        <p aria-hidden="true">In this article</p>
        <ol>
          {items.map((item, i) => (
            <li key={item.id} data-read={i <= active || undefined}>
              <a
                href={`#${item.id}`}
                aria-current={i === active ? "location" : undefined}
                onClick={() => setOpen(false)}
              >
                {item.label}
              </a>
            </li>
          ))}
        </ol>
      </div>
    </nav>
  );
}
