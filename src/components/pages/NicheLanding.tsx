import BigRows from "@/components/sections/BigRows";
import ContactButtons from "@/components/sections/ContactButtons";
import PageHead from "@/components/sections/PageHead";
import Questions from "@/components/sections/Questions";
import Steps from "@/components/sections/Steps";
import ProjectPanels from "@/components/sections/home/ProjectPanels";
import type { BreadcrumbItem } from "@/components/layout/Breadcrumbs";
import { homeSteps } from "@/data/home";
import type { NichePage } from "@/data/types";

export default function NicheLanding({
  page,
  crumbs,
}: {
  page: NichePage;
  crumbs: BreadcrumbItem[];
}) {
  return (
    <>
      <PageHead art="rack" crumbs={crumbs} title={page.title} lead={page.lead}>
        <ContactButtons location={page.path} />
      </PageHead>
      <ProjectPanels
        projects={page.projects}
        title={page.proofTitle}
        text={page.proofText}
      />
      <section className="wrap-page page-section">
        <div className="section-head">
          <h2>{page.needsTitle}</h2>
        </div>
        <BigRows items={page.needs} />
      </section>
      <section className="wrap-page page-section">
        <div className="section-head">
          <h2>From first call to launch</h2>
        </div>
        <Steps steps={homeSteps} />
      </section>
      <Questions faqs={page.faqs} />
    </>
  );
}
