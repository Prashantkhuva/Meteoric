import Link from "next/link";
import PageHead from "@/components/sections/PageHead";

export default function NotFound() {
  return (
    <PageHead
      title="Page not found"
      lead="This page doesn't exist or has moved. Let's get you back on track."
    >
      <Link href="/" className="btn-brand btn-large">
        Home
      </Link>
      <Link href="/work" className="btn-brand btn-large is-light">
        Work
      </Link>
      <Link href="/services" className="btn-brand btn-large is-light">
        Services
      </Link>
      <Link href="/contact" className="btn-brand btn-large is-light">
        Contact
      </Link>
    </PageHead>
  );
}
