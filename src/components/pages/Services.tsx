import type { BreadcrumbItem } from "@/components/layout/Breadcrumbs";
import BigRows from "@/components/sections/BigRows";
import ContactButtons from "@/components/sections/ContactButtons";
import LinkList from "@/components/sections/LinkList";
import PageHead from "@/components/sections/PageHead";
import Questions from "@/components/sections/Questions";
import Split from "@/components/sections/Split";
import Steps from "@/components/sections/Steps";
import { serviceFaqs } from "@/data/faqs";
import { homeSteps } from "@/data/home";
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
        <BigRows items={serviceRows} />
      </section>
      <section className="wrap-page page-section">
        <div className="section-head">
          <h2>How it works</h2>
        </div>
        <Steps steps={homeSteps} />
      </section>
      <Split title="Building a software product?">
        <p>We also work with startups and software teams.</p>
        <LinkList items={softwareLinks} />
      </Split>
      <Questions faqs={serviceFaqs} />
    </>
  );
}
