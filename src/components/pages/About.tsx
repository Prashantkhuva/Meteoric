import Image from "next/image";
import Link from "next/link";
import type { BreadcrumbItem } from "@/components/layout/Breadcrumbs";
import BigRows from "@/components/sections/BigRows";
import ContactButtons from "@/components/sections/ContactButtons";
import PageHead from "@/components/sections/PageHead";
import Questions from "@/components/sections/Questions";
import Split from "@/components/sections/Split";
import { founderProfiles } from "@/data/organization";
import type { Faq } from "@/data/types";

const values = [
  {
    title: "One person, start to end",
    text: "You talk to the person who designs and builds your website. No account managers in between.",
  },
  {
    title: "Plain words",
    text: "We explain what you get and what it costs before we start, without technical talk.",
  },
  {
    title: "Made to last",
    text: "Clean, fast websites that you can keep using and adding to.",
  },
];

/** Checked https links only: entries without a URL never show. */
const profiles = founderProfiles.filter((p) => p.url?.startsWith("https://"));

export interface AboutProps {
  crumbs: BreadcrumbItem[];
  faqs: Faq[];
}

export default function About({ crumbs, faqs }: AboutProps) {
  return (
    <>
      <PageHead
        art="crest"
        crumbs={crumbs}
        title="Prashant Khuva, founder of Meteoric"
        lead="Meteoric is a small web studio in India. We build websites for manufacturers, hotels and growing businesses."
      >
        <ContactButtons location="/about" />
      </PageHead>

      <section className="wrap-page founder">
        <Image
          src="/prashant.png"
          alt="Prashant Khuva, founder of Meteoric"
          width={400}
          height={400}
          sizes="(max-width: 860px) 100vw, 480px"
          priority
        />
        <div>
          <h2>You work with the person who builds it</h2>
          <p>
            Prashant is a full-stack developer who previously built FullStack
            Craft and started Meteoric in 2026. From the first call to the day
            your website goes live, you speak with Prashant.
          </p>
          <p>
            Our clients so far are two kitchenware manufacturers in Rajkot, a
            hotel in Ahmedabad and a personal branding agency.{" "}
            <Link href="/work" className="text-link">
              See their websites
            </Link>
          </p>
          <ul className="inline-links">
            {profiles.map((profile) => (
              <li key={profile.id}>
                <a
                  href={profile.url ?? undefined}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-link"
                >
                  {profile.label}
                </a>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section className="wrap-page page-section">
        <div className="section-head">
          <h2>How we work</h2>
        </div>
        <BigRows items={values} />
      </section>

      <Split title="What we build">
        <p>
          Mostly{" "}
          <Link href="/websites-for-manufacturers">
            websites for manufacturers
          </Link>{" "}
          and other small businesses. We also build{" "}
          <Link href="/startup-landing-page-design">landing pages</Link>,{" "}
          <Link href="/web-app-development">web apps</Link> and{" "}
          <Link href="/saas-mvp-development">SaaS MVPs</Link>.
        </p>
        <p>
          The guides on our <Link href="/blog">blog</Link> follow our{" "}
          <Link href="/editorial-policy">editorial policy</Link>.
        </p>
      </Split>

      <Questions faqs={faqs} />
    </>
  );
}
