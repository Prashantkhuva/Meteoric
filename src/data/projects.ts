import type { Project } from "./types";

// Content rules (verified 2026-09-29):
// - liveUrlVerified: every URL opened and checked.
// - Order: client projects first (newest first), then our own projects.
// - No invented metrics. mobile-preview-simulator numbers match the live
//   VS Code Marketplace listing (1,191 installs at verification).

export const projects: Project[] = [
  {
    id: 6,
    slug: "max-kitchenware",
    name: "Max Kitchenware",
    tagline: "Two websites and one admin panel for a kitchenware manufacturer.",
    metaTitle: "Max Kitchenware | Manufacturer Website Project",
    metaDescription:
      "How Meteoric is building a wholesale website, a retail website and one admin panel for Max Kitchenware, a kitchenware manufacturer in Rajkot. Under development.",
    description:
      "A wholesale website, a retail website and one admin panel for Max Kitchenware, a manufacturer in Rajkot. Trade buyers collect products in one list and send a single inquiry. Home buyers see prices and go to the store they like.",
    liveUrl: "https://max-kitchenware.vercel.app",
    liveUrlVerified: true,
    secondLink: {
      label: "Visit retail website",
      href: "https://max-kitchenware-shop.vercel.app",
    },
    status: "Under development",
    image: "/images/clients/max.jpg",
    imageAlt: "Max Kitchenware wholesale website home page",
    projectType: "Web Design",
    caseStudySlug: "max-kitchenware",
    workType: "client",
    technology: ["Next.js", "React", "Tailwind CSS", "GSAP", "PostgreSQL"],
    features: [
      "Product catalogue with categories, search and a page for every product",
      "Inquiry list: many products, one message, no payment",
      "Minimum order and specifications on the product page",
      "Retail website with prices and links to online stores",
      "Catalogue PDF ready to download",
      "Admin panel for products, categories, blog posts and inquiries",
    ],
  },
  {
    id: 7,
    slug: "zeel-metal",
    name: "Zeel Metal",
    tagline: "A product website for a stainless steel rack maker in Rajkot.",
    metaTitle: "Zeel Metal | Factory Website Project",
    metaDescription:
      "The website Meteoric designed and built for Zeel Metal Kitchenware in Rajkot: a page for every product category, a catalogue PDF and enquiries on WhatsApp.",
    description:
      "A product website for Zeel Metal Kitchenware, which makes stainless steel racks, stands, trolleys and wire products in Rajkot. Buyers browse by category, open the catalogue and ask for a quote on WhatsApp.",
    liveUrl: "https://zeelmetal.in",
    liveUrlVerified: true,
    image: "/images/clients/zeel.jpg",
    imageAlt: "Zeel Metal website home page",
    projectType: "Web Design",
    caseStudySlug: "zeel-metal",
    workType: "client",
    technology: ["Next.js", "React", "Tailwind CSS", "GSAP"],
    features: [
      "A page for every product category",
      "Enquire button on every product",
      "WhatsApp button that opens with a ready message",
      "Catalogue PDF ready to download",
      "Contact page with a form, map, phone numbers and opening times",
      "Business details that Google can read",
    ],
  },
  {
    id: 5,
    slug: "hotel-lee-platinum",
    name: "Hotel Lee Platinum",
    tagline: "A clear, fast website for a hotel in Naroda, Ahmedabad.",
    metaTitle: "Hotel Lee Platinum | Hotel Website Case Study",
    metaDescription:
      "How Meteoric designed and built the website for Hotel Lee Platinum in Naroda, Ahmedabad: a multi-page Next.js site with rooms, hourly rates, location, and local search structured data.",
    description:
      "A multi-page website for Hotel Lee Platinum, a hotel in Naroda, Ahmedabad. It covers the room, hourly short-stay rates, amenities, a gallery, the location with an embedded map, and policies, with call, WhatsApp, and directions actions on every page and structured data for search.",
    liveUrl: "https://hotelleeplatinum.com",
    liveUrlVerified: true,
    image: "/hotel-lee-platinum.webp",
    imageAlt:
      "Hotel Lee Platinum website home page with the headline 'A clean room on Ring Road, Naroda' and an arch-framed photo of the room",
    projectType: "Web Design",
    caseStudySlug: "hotel-lee-platinum",
    workType: "client",
    technology: [
      "Next.js",
      "React",
      "TypeScript",
      "Tailwind CSS",
      "GSAP",
      "Lenis",
    ],
    features: [
      "Dedicated pages for the room, short stays, amenities, gallery, location, contact, and policies",
      "Hourly short-stay rate table",
      "Call, WhatsApp, and directions actions, with a mobile bar that appears after the hero",
      "Embedded Google map and exact address",
      "Hotel, WebPage, breadcrumb, and FAQ structured data",
    ],
  },
  {
    id: 1,
    slug: "lete-em-know",
    name: "Let'em Know",
    tagline: "A one-page website for a personal branding agency.",
    metaTitle: "Let'em Know | Agency Website Project",
    metaDescription:
      "The website Meteoric designed and built for Let'em Know, a personal branding agency: one page with bold type, smooth motion and a Book a call button that stays close.",
    description:
      "A one-page website for Let'em Know, a personal branding agency for founders. It shows what the agency does, its work and its packages, and leads visitors to book a call.",
    liveUrl: "https://agency-v2-theta.vercel.app/",
    liveUrlVerified: true,
    image: "/images/clients/letem.jpg",
    imageAlt:
      "Let'em Know website home page with the headline 'We make founders impossible to ignore'",
    projectType: "Web Design",
    caseStudySlug: "letem-know",
    workType: "client",
    technology: [
      "React",
      "GSAP",
      "Framer Motion",
      "Lenis",
      "Tailwind CSS",
      "Calendly",
    ],
    features: [
      "One page that covers services, work, packages and questions",
      "Book a call button in the header and at the top",
      "Large type and smooth scroll motion",
      "Works on phones, tablets and computers",
    ],
  },
  {
    id: 2,
    slug: "habit-flow",
    name: "Habit Flow",
    tagline: "Build habits. Track streaks. Stay consistent.",
    metaTitle: "Habit Flow | Habit Tracker Web App Case Study",
    metaDescription:
      "Explore how Meteoric is building Habit Flow, a full-stack habit tracking application (in development) with authentication, habit management, streaks, analytics, and a modern dashboard.",
    description:
      "A full-stack habit tracking application for people who want to build better daily routines, currently in development as a web app and a mobile app. Features include streak tracking, weekly analytics, reminder notifications, and a clean dashboard to visualize progress over time.",
    liveUrl: "https://habitflow.indevs.in/",
    liveUrlVerified: true,
    image: "/habit-flow.webp",
    imageAlt: "Preview of the Habit Flow habit-tracking web app",
    projectType: "SaaS",
    caseStudySlug: "habit-flow",
    workType: "personal",
    technology: ["React", "Node.js", "MongoDB", "Express", "JWT Auth"],
    features: [
      "Streak tracking with daily check-ins",
      "Weekly analytics and progress charts",
      "Reminder notifications system",
      "Full authentication with JWT",
      "Mobile-responsive dashboard",
    ],
  },
  {
    id: 3,
    slug: "megablog",
    name: "MegaBlog",
    tagline: "A dark editorial blogging platform.",
    metaTitle: "MegaBlog Case Study — React + Appwrite",
    metaDescription:
      "How Meteoric built MegaBlog: a full-stack blogging platform with React, Appwrite, and TinyMCE, from auth to editorial UX.",
    description:
      "A premium blog platform built with React 19 and Appwrite backend. Features a rich TinyMCE editor, full CRUD for posts, Redux Toolkit state management, and a dark editorial aesthetic with Framer Motion animations throughout. A personal project, not a client engagement.",
    liveUrl: "https://megablog.vercel.app/",
    liveUrlVerified: true,
    image: "/megablog.webp",
    imageAlt: "Preview of the MegaBlog editorial publishing platform",
    projectType: "Web App",
    caseStudySlug: "megablog",
    workType: "personal",
    technology: [
      "React",
      "Appwrite",
      "Redux Toolkit",
      "TinyMCE",
      "Framer Motion",
    ],
    features: [
      "Rich text editor with TinyMCE",
      "Full CRUD — create, edit, delete posts",
      "Appwrite backend with file storage",
      "Redux Toolkit global state management",
      "Dark editorial UI with smooth animations",
    ],
  },
  {
    id: 4,
    slug: "mobile-preview-simulator",
    name: "Mobile Preview Simulator",
    tagline: "Preview responsive mobile screens directly inside VS Code.",
    metaTitle: "Mobile Preview Simulator | VS Code Extension",
    metaDescription:
      "Explore Meteoric's Mobile Preview Simulator, a VS Code extension for previewing responsive web interfaces during development.",
    description:
      "A VS Code extension that helps developers preview responsive mobile layouts without leaving the editor. Built for frontend developers who want faster UI testing workflows with a clean in-editor mobile simulation experience. Verified on the VS Code Marketplace (Sept 2026): 1,000+ installs.",
    liveUrl:
      "https://marketplace.visualstudio.com/items?itemName=Prashantkhuva.mobile-preview-simulator",
    liveUrlVerified: true,
    image: "/mobile-simulator.webp",
    imageAlt:
      "Mobile Preview Simulator extension showing a phone frame preview inside VS Code",
    projectType: "Developer Tools",
    caseStudySlug: "mobile-preview-simulator",
    workType: "personal",
    technology: [
      "VS Code Extension",
      "JavaScript",
      "Webview API",
      "Frontend Tools",
      "Responsive Design",
    ],
    features: [
      "Preview mobile layouts directly in VS Code",
      "Responsive testing without browser switching",
      "Clean embedded mobile simulator UI",
      "Fast workflow for frontend developers",
      "Lightweight and developer-focused experience",
    ],
  },
];
