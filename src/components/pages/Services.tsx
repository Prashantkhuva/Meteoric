import type { BreadcrumbItem } from "@/components/layout/Breadcrumbs";
import ContactButtons from "@/components/sections/ContactButtons";
import LinkList from "@/components/sections/LinkList";
import PageHead from "@/components/sections/PageHead";
import Questions from "@/components/sections/Questions";
import ServiceShapes from "@/components/sections/ServiceShapes";
import Split from "@/components/sections/Split";
import StepFlow from "@/components/sections/StepFlow";
import LineArt from "@/components/ui/LineArt";
import { serviceFaqs } from "@/data/faqs";
import { serviceRows, softwareLinks } from "@/data/services";

export default function Services({ crumbs }: { crumbs: BreadcrumbItem[] }) {
  return (
    <>
      <PageHead
        art="screen"
        crumbs={crumbs}
        title="What we can build for you"
        lead="Pick what is closest to your need. Not sure? Tell us about your business and we suggest the simplest option."
      >
        <ContactButtons location="/services" />
      </PageHead>
      <section className="wrap-page">
        <h2 className="sr-only">Services</h2>
        <ServiceShapes
          items={serviceRows}
          // Drawn on the server, so the paths stay out of the browser code.
          drawings={[
            <LineArt key="gear" name="gear" />,
            <LineArt key="bearing" name="bearing" />,
            <LineArt key="bolt" name="bolt" />,
            <LineArt key="flange" name="flange" />,
            <LineArt key="spring" name="spring" />,
            <LineArt key="pipe" name="pipe" />,
          ]}
        />
      </section>
      <StepFlow title="How it works" />
      <Split title="Building a software product?">
        <p>We also work with startups and software teams.</p>
        <LinkList items={softwareLinks} />
      </Split>
      <Questions faqs={serviceFaqs} />
    </>
  );
}
