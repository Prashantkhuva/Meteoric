import Link from "next/link";
import BigRows from "@/components/sections/BigRows";
import CheckList from "@/components/sections/CheckList";
import ContactButtons from "@/components/sections/ContactButtons";
import LinkList from "@/components/sections/LinkList";
import PageHead from "@/components/sections/PageHead";
import Questions from "@/components/sections/Questions";
import Split from "@/components/sections/Split";
import Steps from "@/components/sections/Steps";
import type { ServiceIntentPage } from "@/data/types";

export interface IntentProjectCard {
  slug: string;
  name: string;
  tagline: string;
  projectType: string;
  technology: string[];
}

export interface IntentInsightCard {
  slug: string;
  title: string;
}

export interface IntentRelatedService {
  slug: string;
  title: string;
}

export interface ServiceIntentLandingProps {
  page: ServiceIntentPage;
  projects?: IntentProjectCard[];
  insights?: IntentInsightCard[];
  relatedService?: IntentRelatedService | null;
}

export default function ServiceIntentLanding({
  page,
  projects = [],
  insights = [],
  relatedService = null,
}: ServiceIntentLandingProps) {
  const topicTitle = page.topic.charAt(0).toUpperCase() + page.topic.slice(1);

  return (
    <>
      <PageHead
        art="screen"
        crumbs={[
          { name: "Home", path: "" },
          { name: "Services", path: "/services" },
          { name: page.h1, path: page.path },
        ]}
        title={page.h1}
        lead={page.directAnswer}
      >
        <ContactButtons location={page.path} />
      </PageHead>

      <Split title={`Who ${page.topic} is for`}>
        <CheckList items={page.whoFor} />
        {page.relatedLink && (
          <p className="mt-7">
            Need the full capability breakdown?{" "}
            <Link href={page.relatedLink.href}>{page.relatedLink.text}</Link>.
          </p>
        )}
      </Split>

      <Split title={`What ships with ${page.topic}`}>
        <CheckList items={page.deliverables} />
      </Split>

      {page.checklists?.map((list) => (
        <Split key={list.heading} title={list.heading}>
          {list.intro && <p>{list.intro}</p>}
          <CheckList items={list.items} />
        </Split>
      ))}

      <section className="wrap-page page-section">
        <div className="section-head">
          <h2>How {page.topic} works</h2>
        </div>
        <Steps
          steps={page.processSteps.map((step) => ({
            title: step.title,
            text: step.desc,
          }))}
        />
      </section>

      {page.technologies && page.technologies.length > 0 && (
        <Split title={`${topicTitle} tech stack`}>
          <dl className="facts">
            {page.technologies.map((tech) => (
              <div key={tech.name}>
                <dt>{tech.name}</dt>
                <dd>{tech.use}</dd>
              </div>
            ))}
          </dl>
        </Split>
      )}

      <section className="wrap-page page-section">
        <div className="section-head">
          <h2>When {page.topic} fits, and when it doesn&apos;t</h2>
          <p>
            Every project is built directly by the founder. That model works
            well under certain conditions, so read both columns before booking.{" "}
            <Link href="/about" className="text-link">
              About the studio
            </Link>
          </p>
        </div>
        <div className="fit-panels">
          <div>
            <h3>Good fit</h3>
            <CheckList items={page.fits} />
          </div>
          <div>
            <h3>Probably not</h3>
            <CheckList items={page.notFits} />
          </div>
        </div>
      </section>

      {projects.length > 0 && (
        <section className="wrap-page page-section">
          <div className="section-head">
            <h2>{topicTitle} projects</h2>
            <p>
              See everything we have built on{" "}
              <Link href="/work" className="text-link">
                the Work page
              </Link>
              .
            </p>
          </div>
          <BigRows
            items={projects.map((project) => ({
              title: project.name,
              text: project.tagline,
              href: `/work/${project.slug}`,
            }))}
          />
        </section>
      )}

      <Questions faqs={page.faqs} title={`${topicTitle} FAQ`} />

      {insights.length > 0 && (
        <Split title={`${topicTitle} guides`}>
          <LinkList
            items={insights.map((post) => ({
              title: post.title,
              href: `/blog/${post.slug}`,
            }))}
          />
          {relatedService && (
            <p className="mt-7">
              Full service detail:{" "}
              <Link href={`/services/${relatedService.slug}`}>
                {relatedService.title}
              </Link>
            </p>
          )}
        </Split>
      )}

      <Split title={`Start your ${page.topic} project`}>
        <p>{page.ctaLine}</p>
      </Split>
    </>
  );
}
