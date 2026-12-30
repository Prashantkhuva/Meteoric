import { pageMetadata } from "@/lib/seo/config";
import CalBooking from "@/components/pages/CalBooking";
import PageHead from "@/components/sections/PageHead";
import Questions from "@/components/sections/Questions";
import Steps from "@/components/sections/Steps";
import { EnquiryButton } from "@/components/ui/ContactActions";
import JsonLd from "@/components/seo/JsonLd";
import { buildBreadcrumbJsonLd, buildFaqJsonLd } from "@/lib/seo/jsonLd";

const pageTitle = "Book a Free Web Development Strategy Call";
const pageDesc =
  "Book a free video call with Meteoric to talk about your business and your website. No obligation.";

export const metadata = pageMetadata({
  title: pageTitle,
  description: pageDesc,
  path: "/booking",
  image: undefined,
});

const crumbs = [
  { name: "Home", path: "" },
  { name: "Book a Call", path: "/booking" },
];

const breadcrumbJsonLd = buildBreadcrumbJsonLd(crumbs);

const speakableJsonLd = {
  "@context": "https://schema.org",
  "@type": "WebPage",
  name: pageTitle,
  speakable: {
    "@type": "SpeakableSpecification",
    cssSelector: [".sr-only", "h1"],
  },
};

const agenda = [
  {
    title: "Your business",
    text: "What you make or sell, and who buys it.",
  },
  {
    title: "Your website",
    text: "What it should do for you, and what you have today.",
  },
  {
    title: "The right size",
    text: "What to build first and what can wait.",
  },
  {
    title: "Next steps",
    text: "What we need from you, the dates and how the price is set.",
  },
];

const bookingFaqs = [
  {
    question: "What should I prepare?",
    answer:
      "Nothing formal. If you have a website, a catalogue or a website you like, keep the link ready.",
  },
  {
    question: "Who will I speak with?",
    answer:
      "Prashant Khuva, who runs Meteoric and builds the websites. You do not talk to a sales team.",
  },
  {
    question: "Will I get a price?",
    answer:
      "After the call, once we know what you need. You get the full price in writing before we start. Extra work is priced separately.",
  },
  {
    question: "Can I book if I only have an idea?",
    answer:
      "Yes. Many projects start that way. We help you plan the first version.",
  },
];

const faqJsonLd = buildFaqJsonLd(bookingFaqs);

export default function BookingPage() {
  return (
    <>
      <JsonLd data={breadcrumbJsonLd} />
      <JsonLd data={speakableJsonLd} />
      <JsonLd data={faqJsonLd} />
      <PageHead
        crumbs={crumbs}
        title="Book a free call"
        lead="Pick a time that suits you. It is a short video call about your business and your website."
      />
      <div className="wrap-page">
        <CalBooking />
        <p className="project-note">
          No good time?{" "}
          <EnquiryButton location="/booking" className="text-link" /> instead.
        </p>
      </div>
      <section className="wrap-page page-section">
        <div className="section-head">
          <h2>What we talk about</h2>
        </div>
        <Steps steps={agenda} />
      </section>
      <Questions faqs={bookingFaqs} />
    </>
  );
}
