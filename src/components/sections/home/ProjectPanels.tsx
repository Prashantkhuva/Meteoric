import type { CSSProperties } from "react";
import Image from "next/image";
import Link from "next/link";
import { homeProjects } from "@/data/home";
import type { HomeProject } from "@/data/types";
import PanelStack from "./PanelStack";

export interface ProjectPanelsProps {
  projects?: HomeProject[];
  title?: string;
  text?: string;
  /** Right below a page heading: keeps the title for screen readers only. */
  plain?: boolean;
}

export default function ProjectPanels({
  projects = homeProjects,
  title = "Built for real businesses",
  text = "Open their websites and try them.",
  plain = false,
}: ProjectPanelsProps) {
  return (
    <section id="work" className={`wrap-page ${plain ? "" : "page-section"}`}>
      {plain ? (
        <h2 className="sr-only">{title}</h2>
      ) : (
        <div className="section-head">
          <h2>{title}</h2>
          <p>{text}</p>
        </div>
      )}
      <PanelStack>
        {projects.map((project, i) => (
          <article
            key={project.id}
            className="work-panel"
            style={
              {
                "--panel": project.background,
                "--panel-text": project.color,
                "--n": i,
              } as CSSProperties
            }
          >
            <div className="work-panel-info">
              <p>{project.kind}</p>
              <h3>{project.name}</h3>
              <p className="max-w-[36ch]">{project.text}</p>
              <div className="work-panel-actions">
                <a
                  href={project.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={`Visit website: ${project.name}`}
                  className="btn-brand btn-large"
                >
                  Visit website
                </a>
                <Link href={project.caseHref} className="work-panel-link">
                  See the project
                </Link>
                {project.status !== "Live" && <span>{project.status}</span>}
              </div>
            </div>
            <Image
              src={`/images/clients/${project.id}.jpg`}
              alt={`${project.name} website on a computer`}
              width={1440}
              height={900}
              sizes="(max-width: 860px) 100vw, 760px"
            />
          </article>
        ))}
      </PanelStack>
    </section>
  );
}
