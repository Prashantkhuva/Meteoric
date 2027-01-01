import Link from "next/link";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import { clientColor, initials } from "@/lib/client-color";

/** Round mark for people and things; the rounded square in a colour is always a client. */
export function Mark({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "grid h-10 w-10 shrink-0 place-items-center rounded-full bg-a-overlay text-sm font-medium text-a-text",
        className,
      )}
    >
      {children}
    </span>
  );
}

export function ClientMark({
  id,
  name,
  className,
}: {
  id?: number | string | null;
  name?: string | null;
  className?: string;
}) {
  return (
    <span
      aria-hidden="true"
      style={clientColor(id ?? name)}
      className={cn(
        "grid h-10 w-10 shrink-0 place-items-center rounded-a-md bg-[var(--c)] text-sm font-medium text-[var(--ct)]",
        className,
      )}
    >
      {initials(name)}
    </span>
  );
}

/** One line of a list that opens something. */
export function RowLink({
  href,
  mark,
  title,
  note,
  end,
}: {
  href: string;
  mark: ReactNode;
  title: ReactNode;
  note?: ReactNode;
  end?: ReactNode;
}) {
  return (
    <li className="border-b border-a-border last:border-0">
      <Link
        href={href}
        className="group flex min-h-[68px] items-center gap-3.5 py-3"
      >
        {mark}
        <span className="min-w-0 flex-1">
          <span className="block truncate font-medium underline-offset-4 group-hover:underline">
            {title}
          </span>
          {note && (
            <span className="block truncate text-sm text-a-text-muted">
              {note}
            </span>
          )}
        </span>
        {end}
      </Link>
    </li>
  );
}
