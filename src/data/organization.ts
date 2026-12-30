import { SITE_NAME } from "@/lib/seo/config";
import type {
  FounderDetails,
  FounderProfile,
  OrganizationDetails,
} from "./types";
import { socialProfiles } from "./social";

/**
 * Organization + founder facts for JSON-LD (Organization in root layout,
 * Person on /about). Values are the exact strings already published —
 * structure of each schema stays with its page, data lives here.
 */

export const organization: OrganizationDetails = {
  name: SITE_NAME,
  logo: "/brand/meteoric-mark-512.png",
  image: "/og-meteoric.jpg",
  description:
    "Meteoric designs and builds websites for manufacturers, hotels and small businesses. Show your products, get found on Google and get enquiries on WhatsApp.",
  foundingDate: "2026",
  areaServed: "Worldwide",
  contactEmail: "contact@withmeteoric.com",
  whatsappNumber: "919426042923",
  wikidataUrl: "https://www.wikidata.org/wiki/Q140453413",
  knowsAbout: [
    "Web Design",
    "Web Development",
    "Landing Page Design",
    "Web Application Development",
    "Startup Web Development",
    "Next.js Development",
    "React Development",
    "Full-Stack Development",
    "SaaS Development",
    "Website and Mobile App Consulting",
  ],
  sameAs: [
    ...socialProfiles.filter((p) => p.id !== "twitter").map((p) => p.url),
    "https://www.wikidata.org/wiki/Q140453413",
    "https://clutch.co/profile/meteoric",
    "https://maps.google.com/?cid=3436911281989927929",
  ],
};

export const founder: FounderDetails = {
  name: "Prashant Khuva",
  jobTitle: "Founder & Full-Stack Developer",
  description:
    "Founder of Meteoric, a web design and development studio. Full-stack developer with expertise in React, Next.js, Node.js, and the MERN stack. Previously built FullStack Craft.",
  githubUrl: "https://github.com/Prashantkhuva",
  knowsAbout: [
    "React",
    "Next.js",
    "Node.js",
    "MERN Stack",
    "SaaS Development",
    "Web Design",
    "Web Development",
    "Landing Page Design",
    "Full-Stack Development",
    "Product Design",
  ],
};

/**
 * Founder profile links shown on /about — hand-maintained, separate from
 * company socials (src/data/social.ts). URLs below verified by Prashant
 * (2026-09-29): founder GitHub + LinkedIn, X, Instagram, Contra all live.
 *
 * PLACEHOLDER (manually verified before display — components skip null):
 * TODO(Prashant): set `url` after verifying the profile exists:
 *   - clutch:   e.g. https://www.clutch.co/profile/<handle> (only if claimed)
 * A `url: null` entry never renders to users.
 */
export const founderProfiles: FounderProfile[] = [
  {
    id: "github",
    label: "GitHub",
    url: "https://github.com/Prashantkhuva",
  },
  {
    id: "linkedin",
    label: "LinkedIn",
    url: "https://linkedin.com/in/prashantkhuva",
  },
  {
    id: "twitter",
    label: "X",
    url: "https://x.com/prashantkhuva_",
  },
  {
    id: "instagram",
    label: "Instagram",
    url: "https://www.instagram.com/officialmeteoric/",
  },
  {
    id: "contra",
    label: "Contra",
    url: "https://contra.com/prashant_khuva_nbilfy3b",
  },
];

/**
 * Person.sameAs — founder's personal profiles only. Company Instagram
 * (officialmeteoric) is excluded; it belongs to Organization.sameAs.
 */
export const founderSameAs: string[] = founderProfiles.flatMap((p) =>
  p.id === "instagram" || !p.url ? [] : [p.url],
);
