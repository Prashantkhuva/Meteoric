import Link from "next/link";

export interface LinkListItem {
  title: string;
  href: string;
  note?: string;
}

/** Plain list of links with thin lines, for articles and related pages. */
export default function LinkList({ items }: { items: LinkListItem[] }) {
  return (
    <ul className="link-list">
      {items.map((item) => (
        <li key={item.href}>
          <Link href={item.href}>
            {item.title}
            {item.note && <span>{item.note}</span>}
          </Link>
        </li>
      ))}
    </ul>
  );
}
