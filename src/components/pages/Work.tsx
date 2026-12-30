import BigRows from "@/components/sections/BigRows";
import PageHead from "@/components/sections/PageHead";
import Questions from "@/components/sections/Questions";
import ProjectPanels from "@/components/sections/home/ProjectPanels";
import type { BreadcrumbItem } from "@/components/layout/Breadcrumbs";
import { workFaqs } from "@/data/faqs";
import { clientProjects } from "@/data/home";
import { projects } from "@/data/projects";

const ownProjects = projects
  .filter((project) => project.workType !== "client" && project.draft !== true)
  .map((project) => ({
    title: project.name,
    text: project.tagline,
    href: `/work/${project.slug}`,
  }));

export default function Work({ crumbs }: { crumbs: BreadcrumbItem[] }) {
  return (
    <>
      <PageHead
        art="windows"
        crumbs={crumbs}
        title="Websites we built for real businesses"
        lead="Factories, a hotel and an agency. Open each website and try it, or see how we built it."
      />
      <ProjectPanels projects={clientProjects} title="Client projects" plain />
      <section className="wrap-page page-section">
        <div className="section-head">
          <h2>Our own projects</h2>
          <p>Not client work. We built these for ourselves.</p>
        </div>
        <BigRows items={ownProjects} />
      </section>
      <Questions faqs={workFaqs} />
    </>
  );
}
