import type { CSSProperties } from "react";
import Image from "next/image";
import Link from "next/link";
import type { BreadcrumbItem } from "@/components/layout/Breadcrumbs";
import CheckList from "@/components/sections/CheckList";
import PageHead from "@/components/sections/PageHead";
import Split from "@/components/sections/Split";
import { clientProjects } from "@/data/home";
import { projects } from "@/data/projects";
import type { CaseStudy as CaseStudyData, Project } from "@/data/types";
import { workTypeDisclosure } from "@/lib/work-type";

export interface CaseStudyProps {
  project: Project;
  caseStudy?: CaseStudyData | null;
  crumbs: BreadcrumbItem[];
}

const visibleProjects = projects.filter((p) => p.slug && p.draft !== true);

/** One project page. Results and quotes show only when they are verified. */
export default function CaseStudy({
  project,
  caseStudy: cs,
  crumbs,
}: CaseStudyProps) {
  const panel = clientProjects.find(
    (p) => p.caseHref === `/work/${project.slug}`,
  );
  const next =
    visibleProjects[
      (visibleProjects.indexOf(project) + 1) % visibleProjects.length
    ];
  const disclosure = workTypeDisclosure(project.workType);
  const live = project.liveUrlVerified ? project.liveUrl : undefined;
  const built = cs?.whatWasBuilt ?? project.description;
  const quote =
    cs?.testimonial?.verified && cs.testimonial.permitted
      ? cs.testimonial
      : undefined;
  const facts = [
    ["Client", project.workType === "client" ? cs?.client : undefined],
    ["Industry", cs?.industry],
    ["Timeline", cs?.timeline],
    ["Our work", cs?.role],
    ["Built with", project.technology.join(", ")],
  ].filter((fact): fact is [string, string] => Boolean(fact[1]));

  return (
    <>
      <PageHead crumbs={crumbs} title={project.name} lead={project.tagline}>
        {live && (
          <a
            href={live}
            target="_blank"
            rel="noopener noreferrer"
            className="btn-brand btn-large"
          >
            Visit website
          </a>
        )}
        {project.secondLink && (
          <a
            href={project.secondLink.href}
            target="_blank"
            rel="noopener noreferrer"
            className="btn-brand btn-large is-light"
          >
            {project.secondLink.label}
          </a>
        )}
        {project.status && <span>{project.status}</span>}
      </PageHead>

      <div className="wrap-page">
        <div
          className="project-cover"
          style={panel && ({ "--panel": panel.background } as CSSProperties)}
        >
          <Image
            src={panel ? `/images/clients/${panel.id}.jpg` : project.image}
            alt={project.imageAlt}
            width={1440}
            height={900}
            sizes="(max-width: 860px) 100vw, 1100px"
            priority
          />
          {panel && (
            <Image
              className="project-cover-phone"
              src={`/images/clients/${panel.id}-phone.jpg`}
              alt={`${project.name} website on a phone`}
              width={780}
              height={1688}
              sizes="(max-width: 860px) 30vw, 260px"
            />
          )}
        </div>
        {disclosure && (
          <p role="note" className="project-note">
            {disclosure}
          </p>
        )}
      </div>

      {cs?.challenge && (
        <Split
          title={
            project.workType === "client" ? "What they needed" : "The problem"
          }
        >
          <p>{cs.challenge}</p>
        </Split>
      )}

      <Split title="What we built">
        <p>{built}</p>
        <CheckList items={project.features} />
      </Split>

      {cs?.screenshots && cs.screenshots.length > 0 && (
        <section className="wrap-page page-section" aria-label="Screens">
          <div className="screens">
            {cs.screenshots.map((shot) => (
              <Image
                key={shot.src}
                src={shot.src}
                alt={shot.alt}
                width={1440}
                height={900}
                sizes="(max-width: 860px) 100vw, 1300px"
              />
            ))}
          </div>
        </section>
      )}

      {cs?.productDecisions && cs.productDecisions.length > 0 && (
        <Split title="How we built it">
          <CheckList items={cs.productDecisions} />
        </Split>
      )}

      {cs?.resultsVerified && cs.results.length > 0 && (
        <Split title="Results">
          {cs.results.map((result) => (
            <p key={result.metric}>
              <strong className="big-number">{result.value}</strong>
              {result.metric}, {result.description}
            </p>
          ))}
        </Split>
      )}

      {quote && (
        <section className="wrap-page page-section reviews">
          <figure>
            <blockquote>{quote.quote}</blockquote>
            <figcaption>
              <strong>{quote.author}</strong>
              <span>
                {[quote.role, quote.company].filter(Boolean).join(", ")}
              </span>
            </figcaption>
          </figure>
        </section>
      )}

      <Split title="Project details">
        <dl className="facts">
          {facts.map(([label, value]) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
        {cs?.serviceLink && (
          <p>
            Need something like this?{" "}
            <Link href={cs.serviceLink.href}>{cs.serviceLink.label}</Link>
          </p>
        )}
      </Split>

      <section className="wrap-page page-section">
        <Link href={`/work/${next.slug}`} className="next-project">
          <span>Next project</span>
          <strong>{next.name}</strong>
        </Link>
      </section>
    </>
  );
}
