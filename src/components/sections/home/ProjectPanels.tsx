import type { CSSProperties } from "react";
import Image from "next/image";
import Link from "next/link";
import { homeProjects } from "@/data/home";
import PanelStack from "./PanelStack";

export default function ProjectPanels() {
  return (
    <section id="work" className="wrap-page home-section">
      <div className="home-head">
        <h2>Built for real businesses</h2>
        <p>Open their websites and try them.</p>
      </div>
      <PanelStack>
        {homeProjects.map((project, i) => (
          <article
            key={project.id}
            className="home-panel"
            style={
              {
                "--panel": project.background,
                "--panel-text": project.color,
                "--n": i,
              } as CSSProperties
            }
          >
            <div className="home-panel-info">
              <p>{project.kind}</p>
              <h3>{project.name}</h3>
              <p className="max-w-[36ch]">{project.text}</p>
              <div className="home-panel-actions">
                <a
                  href={project.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={`Visit website: ${project.name}`}
                  className="btn-brand home-button"
                >
                  Visit website
                </a>
                {project.caseHref && (
                  <Link href={project.caseHref} className="home-panel-link">
                    See the project
                  </Link>
                )}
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
