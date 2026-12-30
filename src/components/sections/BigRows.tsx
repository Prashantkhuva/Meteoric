import Link from "next/link";

export interface BigRow {
  title: string;
  text: string;
  /** Makes the whole row a link. */
  href?: string;
}

/** Large text rows with thin lines. */
export default function BigRows({ items }: { items: BigRow[] }) {
  return (
    <ul className="big-rows">
      {items.map((item) => (
        <li key={item.title}>
          <h3>
            {item.href ? (
              <Link href={item.href} className="cover-link">
                {item.title}
              </Link>
            ) : (
              item.title
            )}
          </h3>
          <p>{item.text}</p>
        </li>
      ))}
    </ul>
  );
}
