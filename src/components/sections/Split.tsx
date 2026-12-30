import type { ReactNode } from "react";

/** Heading on the left, text on the right. */
export default function Split({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <section className="wrap-page page-section split">
      <h2>{title}</h2>
      <div>{children}</div>
    </section>
  );
}
