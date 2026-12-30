import NicheLanding from "@/components/pages/NicheLanding";
import JsonLd from "@/components/seo/JsonLd";
import { manufacturersPage as page } from "@/data/niches";
import { pageMetadata } from "@/lib/seo/config";
import {
  buildBreadcrumbJsonLd,
  buildFaqJsonLd,
  buildServiceJsonLd,
} from "@/lib/seo/jsonLd";

export const metadata = pageMetadata({
  title: page.metadataTitle,
  description: page.metadataDescription,
  path: page.path,
});

const crumbs = [
  { name: "Home", path: "" },
  { name: "Services", path: "/services" },
  { name: page.name, path: page.path },
];

const breadcrumbJsonLd = buildBreadcrumbJsonLd(crumbs);
const faqJsonLd = buildFaqJsonLd(page.faqs);
const serviceJsonLd = buildServiceJsonLd({
  name: page.name,
  description: page.metadataDescription,
  path: page.path,
  serviceType: "Website design and development",
});

export default function ManufacturersPage() {
  return (
    <>
      <JsonLd data={breadcrumbJsonLd} />
      <JsonLd data={faqJsonLd} />
      <JsonLd data={serviceJsonLd} />
      <NicheLanding page={page} crumbs={crumbs} />
    </>
  );
}
