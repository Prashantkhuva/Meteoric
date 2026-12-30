import { pageMetadata } from "@/lib/seo/config";
import LegalPage, { type LegalSection } from "@/components/pages/LegalPage";
import JsonLd from "@/components/seo/JsonLd";
import { buildBreadcrumbJsonLd } from "@/lib/seo/jsonLd";

const pageTitle = "Privacy Policy: How We Handle Your Data";
const pageDesc =
  "How Meteoric collects, uses, and protects your data — plain and simple.";

export const metadata = {
  ...pageMetadata({
    title: pageTitle,
    description: pageDesc,
    path: "/privacy",
    image: undefined,
  }),
  robots: "index, follow",
};

const sections: LegalSection[] = [
  {
    title: "Information We Collect",
    content: `When you use our website or services, we may collect the following types of information:`,
    items: [
      {
        label: "Contact information",
        desc: "name, email address, phone number, and company name when you fill out our contact form or request a consultation.",
      },
      {
        label: "Usage data",
        desc: "pages visited, time spent, browser type, device information, and referral source collected through analytics tools.",
      },
      {
        label: "Communication data",
        desc: "any information you provide when corresponding with us via email, Cal.com, or other channels.",
      },
    ],
  },
  {
    title: "How We Use Your Information",
    content: `We use your information for the following purposes:`,
    items: [
      { desc: "To respond to your inquiries and provide our services" },
      { desc: "To improve our website and service offerings" },
      {
        desc: "To send occasional updates about our services (you can opt out at any time)",
      },
      { desc: "To comply with legal obligations" },
    ],
  },
  {
    title: "Data Sharing",
    content: `We do not sell your personal information. We may share data with trusted third-party service providers who help us operate our business — including Vercel (hosting), Supabase (database), Resend (email), and Google Analytics (analytics). These providers are contractually bound to protect your data.`,
  },
  {
    title: "International Data Transfers",
    content: `Some of our service providers — including Vercel (hosting), Supabase (database), Resend (email), and Google Analytics (analytics) — may process your personal data outside your country of residence, including in the United States. By using our website and services, you consent to the transfer of your data to these jurisdictions, which may have different data protection laws than your own. We take steps to ensure your data receives an adequate level of protection wherever it is processed.`,
  },
  {
    title: "Cookies",
    content: `We use minimal cookies for essential functionality and analytics through Google Analytics. We do not use cookies for third-party advertising tracking. You can control cookie preferences through your browser settings. For more information, refer to Google's Privacy Policy at https://policies.google.com/privacy.`,
  },
  {
    title: "Data Retention",
    content: `We retain your personal data only as long as necessary for the purposes described in this policy, or as required by law. You may request deletion of your data at any time by contacting us.`,
  },
  {
    title: "Children's Privacy",
    content: `Our website and services are not directed to anyone under the age of 18. We do not knowingly collect personal information from children. If we become aware that a child has provided us with personal data, we will take steps to delete it promptly.`,
  },
  {
    title: "Your Rights",
    content: `Depending on your location, you may have rights regarding your personal data, including access, correction, deletion, and portability. To exercise these rights, email us at contact@withmeteoric.com.`,
  },
  {
    title: "Changes to This Policy",
    content: `We may update this Privacy Policy from time to time. The "Last updated" date at the top of this page reflects the most recent revision. Your continued use of our website and services after changes are posted constitutes your acceptance of the revised policy.`,
  },
  {
    title: "Governing Law",
    content: `This Privacy Policy is governed by and construed in accordance with the laws of India.`,
  },
  {
    title: "Privacy Questions and Contact",
    content: `For questions about this privacy policy, contact us at contact@withmeteoric.com.`,
  },
];

const crumbs = [
  { name: "Home", path: "" },
  { name: "Privacy Policy", path: "/privacy" },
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

export default function Privacy() {
  return (
    <>
      <JsonLd data={breadcrumbJsonLd} />
      <JsonLd data={speakableJsonLd} />
      <LegalPage
        title="Privacy Policy"
        updated="July 6, 2026"
        crumbs={crumbs}
        sections={sections}
      />
    </>
  );
}
