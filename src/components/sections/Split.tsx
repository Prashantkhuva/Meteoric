import type { ReactNode } from "react";

/** Heading on the left, text on the right. */
export default function Split({
  title,
  id,
  children,
}: {
  title: string;
  id?: string;
  children: ReactNode;
}) {
  return (
    <section className="wrap-page page-section split">
      <h2 id={id}>{title}</h2>
      <div>{children}</div>
    </section>
  );
}
