import PageHead from "@/components/sections/PageHead";
import "@/components/sections/sections.css";

export const metadata = {
  title: "We'll Be Right Back",
  description:
    "Meteoric is currently undergoing scheduled maintenance. We'll be back soon.",
  robots: "noindex, nofollow",
  alternates: {
    canonical: "https://withmeteoric.com/maintenance",
  },
  openGraph: {
    title: "We'll Be Right Back | Meteoric",
    description:
      "Meteoric is currently undergoing scheduled maintenance. We'll be back soon.",
    url: "https://withmeteoric.com/maintenance",
    siteName: "Meteoric",
    locale: "en_US",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "We'll Be Right Back | Meteoric",
    description:
      "Meteoric is currently undergoing scheduled maintenance. We'll be back soon.",
  },
};

export default function MaintenancePage() {
  return (
    <PageHead
      title="We'll be right back"
      lead="We're currently performing scheduled maintenance to improve your experience. We should be back shortly."
    >
      <p>
        For urgent inquiries, email{" "}
        <a href="mailto:contact@withmeteoric.com" className="text-link">
          contact@withmeteoric.com
        </a>
      </p>
    </PageHead>
  );
}
