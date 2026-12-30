import { pageMetadata } from "@/lib/seo/config";
import LegalPage, { type LegalSection } from "@/components/pages/LegalPage";
import JsonLd from "@/components/seo/JsonLd";
import { buildBreadcrumbJsonLd } from "@/lib/seo/jsonLd";

const pageTitle = "Terms of Service for Web Development Projects";
const pageDesc =
  "The terms that govern Meteoric's website and our software development engagements — fair, clear, and straight to the point.";

export const metadata = {
  ...pageMetadata({
    title: pageTitle,
    description: pageDesc,
    path: "/terms",
    image: undefined,
  }),
  robots: "index, follow",
};

const sections: LegalSection[] = [
  {
    title: "Services",
    content: `Meteoric provides software development services including but not limited to web development, SaaS product development, landing page design, and technical consulting. The specific scope, timeline, and pricing for each engagement will be outlined in a separate proposal or agreement.`,
  },
  {
    title: "Intellectual Property",
    content: `Upon full payment for services, all intellectual property rights to the deliverables (code, designs, and assets) created specifically for your project are transferred to you. Meteoric retains the right to display the work in our portfolio and use the underlying techniques and methodologies in future projects.`,
  },
  {
    title: "Payments",
    content: `Payment terms are specified in the project proposal or agreement. Typical terms include a deposit upfront with the balance due upon completion or milestone-based payments. Late payments may result in project delays or suspension of work.`,
  },
  {
    title: "Revisions and Changes",
    content: `Projects include the revision cycles specified in the proposal. Additional revisions or scope changes beyond the agreed terms will be billed at our standard hourly rate. Scope changes that significantly alter the project timeline will be documented in a change order.`,
  },
  {
    title: "Confidentiality",
    content: `Both parties agree to keep confidential any proprietary information shared during the engagement. This includes business plans, technical specifications, and any non-public data. This obligation survives the termination of the agreement.`,
  },
  {
    title: "Termination",
    content: `Either party may terminate the agreement with written notice as specified in the signed proposal or agreement. Upon termination, the client is responsible for payment for all work completed up to the date of termination. Deliverables for completed work will be released upon receipt of final payment. Sections relating to Intellectual Property, Confidentiality, and Limitation of Liability shall survive termination.`,
  },
  {
    title: "Warranty Disclaimer",
    content: `Our services are provided on an "as-is" and "as-available" basis. To the fullest extent permitted by law, Meteoric disclaims all warranties, whether express or implied, including any implied warranties of merchantability or fitness for a particular purpose. Any warranties specific to your engagement will be outlined in the signed proposal or agreement.`,
  },
  {
    title: "Limitation of Liability",
    content: `Meteoric's liability is limited to the amount paid for the specific project component giving rise to the claim. We are not liable for consequential damages, lost profits, or business interruption, even if advised of the possibility of such damages.`,
  },
  {
    title: "Indemnification",
    content: `You agree to indemnify, defend, and hold harmless Meteoric and its personnel from and against any claims, damages, losses, liabilities, and expenses arising out of or related to your use of the deliverables, content you provide to us, or your violation of these terms or applicable law.`,
  },
  {
    title: "Force Majeure",
    content: `Neither party shall be held liable for delays or failure to perform obligations under these terms due to events beyond their reasonable control, including but not limited to natural disasters, acts of God, hosting outages, government actions, pandemics, or internet disruptions.`,
  },
  {
    title: "Website Use",
    content: `This website is provided for informational purposes. You agree not to use this site for any unlawful purpose or in violation of these terms. We reserve the right to update these terms at any time. This website may contain links to third-party websites or services that are not owned or controlled by Meteoric. We are not responsible for the content, privacy practices, or practices of any third-party websites.`,
  },
  {
    title: "Governing Law and Jurisdiction",
    content: `These Terms of Service are governed by and construed in accordance with the laws of India. Any disputes arising out of or relating to these terms shall be subject to the exclusive jurisdiction of the courts of Gujarat, India, regardless of your country of residence or location.`,
  },
  {
    title: "Questions About These Terms",
    content: `For questions about these terms, contact us at contact@withmeteoric.com.`,
  },
];

const crumbs = [
  { name: "Home", path: "" },
  { name: "Terms of Service", path: "/terms" },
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

export default function Terms() {
  return (
    <>
      <JsonLd data={breadcrumbJsonLd} />
      <JsonLd data={speakableJsonLd} />
      <LegalPage
        title="Terms of Service"
        updated="July 6, 2026"
        crumbs={crumbs}
        sections={sections}
      />
    </>
  );
}
