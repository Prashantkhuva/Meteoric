import type { CaseStudy } from "./types";

// Content rules (verified 2026-09-29):
// - liveUrlVerified: all four URLs fetched HTTP 200 with matching titles
//   ("Live site" button renders only when this flag is true).
// - resultsVerified: set ONLY for metrics checked against a public source.
//   Results section stays hidden until each metric is verified.
// - workType set where evidence is clear (lete-em-know=client,
//   mobile-preview-simulator=internal). habit-flow + megablog:
//   TODO(content): classify (client | internal | concept | open-source).

export const caseStudies: CaseStudy[] = [
  {
    slug: "hotel-lee-platinum",
    name: "Hotel Lee Platinum",
    tagline: "A clear, fast website for a hotel in Naroda, Ahmedabad.",
    projectType: "Web Design",
    industry: "Hospitality",
    workType: "client",
    client: "Hotel Lee Platinum — hotel in Naroda, Ahmedabad",
    timeline: "October–November 2026",
    role: "Design, front-end development, and technical SEO",
    metaTitle: "Hotel Lee Platinum — Hotel Website Case Study",
    metaDescription:
      "How Meteoric designed and built the website for Hotel Lee Platinum in Naroda, Ahmedabad, with dedicated pages, hourly rates, call and WhatsApp actions, and structured data.",
    challenge:
      "The hotel needed a website that states the essentials clearly — location, the room, hourly rates, check-in and check-out times, and parking — and makes calling or messaging the front desk a single tap, on a phone first.",
    solution:
      "A multi-page site with one page for each question a guest has: the room, short stays by the hour, amenities, gallery, location, and policies. Call, WhatsApp, and directions actions sit on every page. The visual direction is a warm, paper-like palette with sentence-case type and restrained motion, and the hourly prices are laid out as a simple rate table.",
    whatWasBuilt:
      "A multi-page website with a home page and dedicated pages for the room, short stays, amenities, gallery, location, contact, and policies, plus a sitemap, robots file, web manifest, and llms.txt. It includes an embedded Google map, an hourly rate table, a policy accordion, and a call, WhatsApp, and directions bar that appears on phones after the hero.",
    productDecisions: [
      "One page per guest question instead of one long page, so each topic has its own address and title",
      "Call, WhatsApp, and directions actions repeated across the site, because those are the actions a guest takes to book",
      "Guest reviews summarised as themes from public Google reviews, with no quotes edited or invented",
      "Motion respects the reduced-motion preference",
      "Hotel, WebPage, breadcrumb, and FAQ structured data, with the exact address and map coordinates",
    ],
    technicalImplementation:
      "Built with Next.js (App Router), React, TypeScript, and Tailwind CSS. GSAP and Lenis provide restrained scroll motion. Fonts (Fraunces and Manrope) load through next/font. The site sets security headers and generates its sitemap, robots file, and web manifest from the app router.",
    features: [
      "Dedicated pages for the room, short stays, amenities, gallery, location, contact, and policies",
      "Hourly short-stay rate table",
      "Call, WhatsApp, and directions actions on every page",
      "Mobile action bar that appears after the hero",
      "Embedded Google map and exact address",
      "Hotel, WebPage, breadcrumb, and FAQ structured data",
    ],
    results: [],
    liveUrl: "https://hotelleeplatinum.com",
    liveUrlVerified: true,
    image: "/hotel-lee-platinum.webp",
    imageAlt:
      "Hotel Lee Platinum website home page with the headline 'A clean room on Ring Road, Naroda' and an arch-framed photo of the room",
    gradient: "from-white/[0.04] to-white/[0.01]",
    accent: "#1c1917",
    technology: [
      "Next.js",
      "React",
      "TypeScript",
      "Tailwind CSS",
      "GSAP",
      "Lenis",
    ],
    serviceLink: {
      label: "Website Design & Development",
      href: "/services/startup-web-development",
    },
    relatedProjects: ["lete-em-know", "habit-flow"],
  },
  {
    slug: "letem-know",
    name: "Let'em Know",
    tagline: "Premium agency site with GSAP animations & smooth scroll.",
    projectType: "Web Design",
    industry: "Marketing",
    workType: "concept",
    client: "Concept project by Meteoric (not a client engagement)",
    timeline: "4 weeks",
    role: "Full-stack development, animation engineering",
    metaTitle: "Let'em Know — Agency Website Case Study",
    metaDescription:
      "A concept marketing agency website built by Meteoric with a canvas particle hero, GSAP scroll animations, and a Calendly booking flow.",
    challenge:
      "The project focused on building a modern, responsive marketing website with richer visual interactions and a clearer path from browsing to booking a call.",
    solution:
      "Built a modern agency site with a focus on motion, scroll-driven storytelling, and a booking flow integrated directly into the page.",
    whatWasBuilt:
      "A single-page agency website with a canvas particle system hero animation, GSAP-powered scroll sequences, Lenis smooth scroll integration, infinite-scroll testimonial columns, and a Calendly popup contact flow. The entire site is built with React and Tailwind CSS.",
    productDecisions: [
      "The hero uses a canvas particle system — particles respond to scroll position and mouse movement, creating an interactive first impression",
      "Lenis provides smooth scroll interpolation across the entire page",
      "GSAP ScrollTrigger powers scroll-linked animations — elements reveal and transform as the user scrolls",
      "Infinite-scroll testimonials display social proof without requiring pagination or a separate page",
      "Calendly integration uses their embed API for an in-page modal — no redirect to an external booking page",
    ],
    technicalImplementation:
      "Built with React and styled with Tailwind CSS. The hero uses an HTML5 Canvas element with a custom particle system. GSAP with ScrollTrigger handles scroll-linked animations. Lenis provides smooth scroll interpolation. Framer Motion handles component-level transitions. Calendly integration uses their embed API.",
    features: [
      "Canvas particle system hero with scroll and mouse interaction",
      "GSAP-powered scroll animations with ScrollTrigger",
      "Lenis smooth scroll for cinematic page feel",
      "Infinite-scroll testimonial columns",
      "Calendly popup contact flow — no redirect",
      "Fully responsive across all breakpoints",
    ],
    results: [
      {
        metric: "Mobile",
        value: "Responsive",
        description: "across all breakpoints",
      },
      {
        metric: "Animation",
        value: "Smooth",
        description: "GSAP-powered scroll",
      },
    ],
    liveUrl: "https://agency-v2-theta.vercel.app/",
    liveUrlVerified: true,
    image: "/letem-know.webp",
    imageAlt:
      "Let'em Know agency website preview with the interactive particle hero section",
    gradient: "from-white/[0.04] to-white/[0.01]",
    accent: "#1c1917",
    technology: [
      "React",
      "GSAP",
      "Framer Motion",
      "Lenis",
      "Tailwind CSS",
      "Calendly",
    ],
    serviceLink: {
      label: "Landing Page Design",
      href: "/services/landing-pages",
    },
    relatedProjects: ["habit-flow", "megablog"],
  },
  {
    slug: "habit-flow",
    name: "Habit Flow",
    tagline: "Build habits. Track streaks. Stay consistent.",
    projectType: "SaaS",
    workType: "personal",
    client: "Personal project by Meteoric's founder (in development)",
    timeline: "In development",
    role: "Full-stack development, product strategy",
    metaTitle: "Habit Flow — Full-Stack Habit Tracker Case Study",
    metaDescription:
      "How Meteoric is building Habit Flow, a full-stack habit tracking app with streak tracking, analytics, and reminders, as a web app and a mobile app (in development).",
    challenge:
      "The product needs authentication, persistent data, analytics, and a clean dashboard. Habit tracking is a daily-use product: if checking in takes more than a few seconds on a phone, or a streak resets because of a bug, users stop coming back. The product therefore has to be fast and reliable on mobile from day one, keep streak logic consistent across devices, and give users enough feedback — progress, streaks, and reminders — to make the habit stick.",
    solution:
      "The core loop comes first — create habit, check in, track streak — with analytics, reminders, and polish layered on top. Streak tracking and check-in validation run on the server, so a streak is calculated the same way on every device and cannot drift on the client. Stateless JWT authentication lets users move between phone and desktop without server-side sessions. Weekly analytics are computed from stored habit data when the dashboard loads, which kept the data model simple for the MVP. The dashboard was designed mobile-first, because most check-ins happen on a phone.",
    whatWasBuilt:
      "A full-stack SaaS application with user authentication, habit CRUD, daily check-in flow, streak tracking engine, weekly analytics dashboard, and reminder notifications. The backend is a Node.js/Express API with MongoDB persistence. The frontend is a React single-page application with a responsive dashboard.",
    productDecisions: [
      "Authentication uses JWT tokens — stateless, works across devices without server-side session storage",
      "MongoDB stores application data — document-based persistence for the habit and user data layer",
      "Streak tracking and check-in validation run server-side in the API",
      "Weekly analytics are computed on read from stored habit data",
      "Reminder notifications implemented as a lightweight notification layer",
      "Responsive dashboard designed for mobile use — habit tracking is a daily-use product",
    ],
    technicalImplementation:
      "Backend: Node.js with Express REST API. MongoDB for data persistence. JWT for authentication. Frontend: React single-page application. The API follows RESTful conventions with protected routes requiring valid JWT tokens.",
    features: [
      "Full authentication with JWT — signup, login, token refresh",
      "Habit CRUD — create, edit, delete habits with custom categories",
      "Daily check-in flow with streak tracking",
      "Weekly analytics dashboard with progress charts",
      "Reminder notifications system",
      "Mobile-responsive dashboard — designed for daily mobile use",
    ],
    results: [],
    liveUrl: "https://habitflow.indevs.in/",
    liveUrlVerified: true,
    image: "/habit-flow.webp",
    imageAlt: "Preview of the Habit Flow habit-tracking web app",
    gradient: "from-white/[0.04] to-white/[0.01]",
    accent: "#1c1917",
    technology: ["React", "Node.js", "MongoDB", "Express", "JWT Auth"],
    serviceLink: {
      label: "SaaS Development",
      href: "/services/saas-development",
    },
    relatedProjects: ["megablog", "mobile-preview-simulator"],
  },
  {
    slug: "megablog",
    name: "MegaBlog",
    tagline: "A dark editorial blogging platform.",
    projectType: "Web App",
    workType: "personal",
    client: "Personal project by Meteoric's founder (not a client engagement)",
    timeline: "5 weeks",
    role: "Full-stack development, UI/UX design",
    metaTitle: "MegaBlog — Editorial Blog Platform Case Study",
    metaDescription:
      "How Meteoric built MegaBlog: a React 19 + Appwrite editorial platform with TinyMCE rich text editing, full CRUD, and dark editorial design.",
    challenge:
      "The project required a fast, minimal editorial platform where writers could publish posts quickly — with a rich text editor, image support, and a clean writing environment.",
    solution:
      "Built a purpose-fit editorial platform: rich text editing with TinyMCE, Appwrite backend for auth and storage, Redux Toolkit for state management. The focus was on making the publish flow as fast as possible.",
    whatWasBuilt:
      "A full-stack blog platform with a dark editorial aesthetic. Writers get a rich TinyMCE editor with formatting controls, image upload, and draft management. Posts are stored in Appwrite with file storage for images. The platform supports full CRUD operations — create, edit, delete, and publish posts. A Redux Toolkit store manages global state across the editorial workflow.",
    productDecisions: [
      "TinyMCE provides the rich text editing interface — formatting controls, image embedding, and draft management",
      "Appwrite handles authentication, database, and file storage — posts stored as Appwrite documents, images in Appwrite Storage",
      "Redux Toolkit manages global state — editorial workflows involve cross-component state for drafts, published posts, and editing mode",
      "Framer Motion handles page and component transitions — keeps the reading experience fluid",
      "Dark editorial aesthetic throughout the UI",
    ],
    technicalImplementation:
      "Frontend: React 19. TinyMCE for rich text editing. Redux Toolkit for state management. Framer Motion for page and component transitions. Backend: Appwrite for authentication, database, and file storage. Posts stored as Appwrite documents. Images uploaded to Appwrite Storage buckets.",
    features: [
      "Rich text editor with TinyMCE — formatting, images, drafts",
      "Full CRUD — create, edit, delete, publish posts",
      "Appwrite backend with file storage for images",
      "Redux Toolkit global state management",
      "Dark editorial UI with smooth Framer Motion transitions",
      "Responsive design — readable on all screen sizes",
    ],
    results: [
      {
        metric: "Tech Stack",
        value: "React 19",
        description: "modern, maintainable codebase",
      },
    ],
    liveUrl: "https://megablog.vercel.app/",
    liveUrlVerified: true,
    image: "/megablog.webp",
    imageAlt: "Preview of the MegaBlog editorial publishing platform",
    gradient: "from-white/[0.04] to-white/[0.01]",
    accent: "#1c1917",
    technology: [
      "React",
      "Appwrite",
      "Redux Toolkit",
      "TinyMCE",
      "Framer Motion",
    ],
    serviceLink: {
      label: "Web Application Development",
      href: "/services/web-applications",
    },
    relatedProjects: ["habit-flow", "lete-em-know"],
  },
  {
    slug: "mobile-preview-simulator",
    name: "Mobile Preview Simulator",
    tagline: "Preview responsive mobile screens directly inside VS Code.",
    projectType: "Developer Tools",
    workType: "personal",
    client: "Developer tool — VS Code Marketplace",
    timeline: "1 week",
    role: "VS Code extension development",
    metaTitle: "Mobile Preview Simulator — VS Code Extension",
    metaDescription:
      "How Meteoric built a VS Code extension for previewing responsive mobile layouts directly in the editor — 1,000+ installs on the VS Code Marketplace.",
    challenge:
      "Frontend developers switch between editor and browser to test responsive layouts. This project aimed to bring mobile preview directly into the editor to reduce that context switching.",
    solution:
      "Built a VS Code extension using the Webview API — embed a mobile-sized viewport directly in the editor sidebar. Keep it lightweight and require no configuration.",
    whatWasBuilt:
      "A VS Code extension that renders a mobile device frame inside the editor sidebar. Developers configure viewport dimensions, and the extension displays a live preview of their web content at mobile sizes. The extension uses VS Code's Webview API to create an isolated browser context within the editor.",
    productDecisions: [
      "The extension uses the VS Code Webview API to render the mobile preview inside the editor sidebar",
      "No configuration required — extension works with sensible mobile defaults out of the box",
      "Lightweight architecture with no heavy dependencies",
      "Viewport controls live in the sidebar — developers resize without leaving their code",
      "Published on the VS Code Marketplace for discoverable, one-click installation",
    ],
    technicalImplementation:
      "VS Code Extension API for extension lifecycle and contribution points. Webview API for rendering the mobile preview iframe. JavaScript for extension logic. Package manifest (package.json) defines activation events, commands, and contribution points. Published via vsce to the VS Code Marketplace.",
    features: [
      "Preview mobile layouts directly in VS Code sidebar",
      "Responsive testing without browser switching",
      "Configurable viewport dimensions",
      "Clean embedded mobile simulator UI",
      "Lightweight — no heavy dependencies",
      "One-click install from VS Code Marketplace",
    ],
    results: [
      {
        metric: "Installs",
        value: "1,000+",
        description: "VS Code Marketplace",
      },
    ],
    resultsVerified: true,
    liveUrl:
      "https://marketplace.visualstudio.com/items?itemName=Prashantkhuva.mobile-preview-simulator",
    liveUrlVerified: true,
    image: "/mobile-simulator.webp",
    imageAlt:
      "Mobile Preview Simulator extension showing a phone frame preview inside VS Code",
    gradient: "from-white/[0.04] to-white/[0.01]",
    accent: "#1c1917",
    technology: [
      "VS Code Extension",
      "JavaScript",
      "Webview API",
      "Frontend Tools",
      "Responsive Design",
    ],
    serviceLink: {
      label: "Custom Software Development",
      href: "/services/startup-web-development",
    },
    relatedProjects: ["lete-em-know", "megablog"],
  },
];
