import Link from "next/link";

export interface BreadcrumbItem {
  name: string;
  /** Root-relative path, "" = home ("/"). Matches buildBreadcrumbJsonLd trail. */
  path: string;
}

/**
 * Visible breadcrumb trail. Server-rendered.
 * Names and URLs must match the page's BreadcrumbList JSON-LD exactly —
 * pass the same trail array to both.
 */
export default function Breadcrumbs({
  items,
  containerClassName = "wrap-page",
}: {
  items: BreadcrumbItem[];
  containerClassName?: string;
}) {
  if (items.length === 0) return null;

  return (
    <nav aria-label="Breadcrumb" className={`${containerClassName}`}>
      <ol className="flex flex-wrap items-center gap-x-2 pt-6 text-[15px] text-ink-soft">
        {items.map((item, i) => {
          const isLast = i === items.length - 1;
          const href = item.path === "" ? "/" : item.path;
          return (
            <li key={item.path || "home"} className="flex items-center gap-x-2">
              {i > 0 && <span aria-hidden="true">/</span>}
              {isLast ? (
                <span
                  aria-current="page"
                  className="text-ink max-w-[30ch] truncate"
                >
                  {item.name}
                </span>
              ) : (
                <Link
                  href={href}
                  className="inline-flex min-h-6 items-center hover:text-ink hover:underline"
                >
                  {item.name}
                </Link>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
