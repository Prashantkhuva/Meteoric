"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { useGSAP } from "@gsap/react";
import { gsap, SplitText } from "@/lib/gsap-setup";
import { ArrowUpRight } from "lucide-react";
import Image from "next/image";
import StaggerText from "@/components/layout/StaggerText";
import { projects } from "@/data/projects";
import { workFaqs } from "@/data/faqs";
import { workTypeLabel } from "@/lib/work-type";
import ScrollReveal from "@/components/ui/ScrollReveal";
import FaqAccordion from "@/components/sections/FaqAccordion";
import { trackEvent } from "@/lib/analytics/gtag";
import type { Project } from "@/data/types";

const visibleProjects = projects.filter((p) => p.draft !== true);

const categories = [
  "All",
  ...new Set(visibleProjects.map((p) => p.projectType)),
];

function ProjectCard({ project, index }: { project: Project; index: number }) {
  return (
    <ScrollReveal direction="up" delay={0.06 * (index % 2)}>
      <Link
        href={`/work/${project.slug}`}
        className="group relative flex flex-col h-full rounded-2xl overflow-hidden ring-1 ring-[var(--border-color)] hover:ring-[var(--border-hover)] transition-all duration-500 hover:-translate-y-1 hover:shadow-[0_8px_30px_var(--accent-glow)]"
        style={{ background: "var(--card-bg)" }}
      >
        <div className="relative overflow-hidden aspect-[16/10]">
          <Image
            src={project.image}
            alt={project.imageAlt}
            fill
            priority={index < 2}
            className="object-cover transition-transform duration-700 ease-out group-hover:scale-[1.04]"
            sizes="(max-width: 768px) 100vw, (max-width: 1200px) 50vw, 33vw"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-black/20 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-500" />
        </div>

        <div className="flex flex-col flex-1 p-5 sm:p-6">
          <div className="flex flex-wrap items-center gap-2 mb-3">
            <span className="text-[11px] font-mono tracking-widest uppercase text-[var(--text-muted)]">
              {project.projectType}
            </span>
            {workTypeLabel(project.workType) && (
              <span className="text-[10px] font-mono tracking-widest uppercase px-2 py-0.5 rounded-full ring-1 ring-[var(--border-color)] text-[var(--text-muted)]">
                {workTypeLabel(project.workType)}
              </span>
            )}
          </div>

          <h3 className="text-xl sm:text-2xl font-display text-[var(--text-primary)] mb-2 tracking-tight leading-snug">
            {project.name}
          </h3>

          <p className="text-sm text-[var(--text-secondary)] leading-relaxed mb-5 line-clamp-2">
            {project.tagline}
          </p>

          <div className="mt-auto flex items-center gap-2 text-sm font-medium text-[var(--text-primary)] opacity-0 group-hover:opacity-100 translate-y-2 group-hover:translate-y-0 transition-all duration-300">
            <StaggerText>
              {project.caseStudySlug ? "View Case Study" : "View Project"}
            </StaggerText>
            <ArrowUpRight
              size={14}
              className="transition-transform duration-300 group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
            />
          </div>
        </div>
      </Link>
    </ScrollReveal>
  );
}

export default function WorkPage() {
  trackEvent("case_study_view", {
    case_study_name: "Portfolio — SaaS & Web Development Projects",
  });

  const [activeCategory, setActiveCategory] = useState("All");
  const sectionRef = useRef<HTMLElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);

  const filteredProjects =
    activeCategory === "All"
      ? visibleProjects
      : visibleProjects.filter((p) => p.projectType === activeCategory);

  useGSAP(
    () => {
      if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
        headingRef.current
          ?.querySelectorAll<HTMLElement>(".split-line")
          .forEach((el) => {
            el.style.opacity = "1";
            el.style.transform = "none";
          });
        return;
      }

      const split = new SplitText(headingRef.current, {
        type: "lines",
        linesClass: "split-line",
        aria: "manual" as "auto",
      });
      gsap.fromTo(
        split.lines,
        { y: 40, opacity: 0 },
        {
          y: 0,
          opacity: 1,
          stagger: 0.1,
          ease: "power2.out",
          scrollTrigger: {
            trigger: headingRef.current,
            start: "top bottom",
            toggleActions: "play reset play reset",
          },
        },
      );
    },
    { scope: sectionRef },
  );

  return (
    <div
      className="min-h-screen text-[var(--text-primary)] overflow-x-hidden"
      style={{ background: "var(--bg-primary)" }}
    >
      <section
        ref={sectionRef}
        className="relative max-w-7xl mx-auto px-6 md:px-12 pt-8 pb-24"
      >
        {/* Header — Atomik style: left title, right description */}
        <div className="flex flex-col md:flex-row md:items-start md:justify-between gap-4 md:gap-6 mb-12">
          <h1
            ref={headingRef}
            className="text-3xl md:text-4xl font-semibold tracking-tight leading-[1.1] text-[var(--text-primary)]"
          >
            Our Work
          </h1>
          <p
            className="text-[15px] max-w-[260px] leading-[1.4] md:text-right"
            style={{ color: "#171717" }}
          >
            Selected projects, each labelled as client work, an internal
            product, a concept, or open source.
          </p>
        </div>

        {/* Category Filter */}
        <div className="flex flex-wrap gap-2 mb-12">
          {categories.map((cat) => (
            <button
              key={cat}
              onClick={() => setActiveCategory(cat)}
              className={`px-4 py-2 rounded-full text-sm font-medium transition-all duration-300 ring-1 ${
                activeCategory === cat
                  ? "bg-[var(--text-primary)] text-[var(--bg-primary)] ring-transparent"
                  : "text-[var(--text-secondary)] ring-[var(--border-color)] hover:ring-[var(--border-hover)] hover:text-[var(--text-primary)]"
              }`}
            >
              {cat}
            </button>
          ))}
        </div>

        {/* Project Grid */}
        <h2 className="sr-only">Web and SaaS projects by Meteoric</h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 md:gap-8">
          {filteredProjects.map((project, i) => (
            <ProjectCard key={project.id} project={project} index={i} />
          ))}
        </div>
      </section>

      {/* FAQ */}
      <section
        className="border-t border-[var(--border-color)] py-16 md:py-20"
        aria-labelledby="work-faq-heading"
      >
        <div className="max-w-4xl mx-auto px-6 md:px-12">
          <ScrollReveal direction="down" delay={0}>
            <span className="text-[var(--accent)]/40 uppercase tracking-[0.2em] text-xs font-bold block mb-5">
              FAQ
            </span>
          </ScrollReveal>
          <ScrollReveal direction="down" delay={0.1}>
            <h2
              id="work-faq-heading"
              className="text-3xl md:text-5xl font-secondary-italic mb-14 text-[var(--text-primary)]"
            >
              Questions before you hire.
            </h2>
          </ScrollReveal>
          <FaqAccordion items={workFaqs} />
        </div>
      </section>
    </div>
  );
}
