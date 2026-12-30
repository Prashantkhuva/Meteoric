import type { HomeCard, HomeProject } from "./types";

export const homeProjects: HomeProject[] = [
  {
    id: "max",
    name: "Max Kitchenware",
    kind: "Kitchenware manufacturer, Rajkot",
    text: "Two websites and one admin panel. Buyers pick products and send a single inquiry. The team adds products and follows up on leads without a developer.",
    url: "https://max-kitchenware.vercel.app",
    status: "Under development",
    caseHref: "/work/max-kitchenware",
    background: "#0f2747",
    color: "#fff",
  },
  {
    id: "zeel",
    name: "Zeel Metal",
    kind: "Steel racks and trolleys, Rajkot",
    text: "A product website for a factory: every category has its own page, the catalogue opens in one tap, and quotes start on WhatsApp.",
    url: "https://zeelmetal.in",
    status: "Live",
    caseHref: "/work/zeel-metal",
    background: "#dd7a3c",
    color: "#1b1009",
  },
  {
    id: "hotel",
    name: "Hotel Lee Platinum",
    kind: "Hotel, Ahmedabad",
    text: "A calm, clear website for a city hotel. Guests see the rooms, find the place, then call or message.",
    url: "https://hotelleeplatinum.com",
    status: "Live",
    caseHref: "/work/hotel-lee-platinum",
    background: "#f1e8da",
    color: "#2a1a12",
  },
];

/** All client projects, for the Work page. */
export const clientProjects: HomeProject[] = [
  ...homeProjects,
  {
    id: "letem",
    name: "Let'em Know",
    kind: "Personal branding agency",
    text: "Our first client. A bold one-page website that says what they do and leads visitors to book a call.",
    url: "https://agency-v2-theta.vercel.app/",
    status: "Live",
    caseHref: "/work/lete-em-know",
    background: "#14161c",
    color: "#fff",
  },
];

/** How an enquiry reaches a client, step by step. */
export const buyerJourney: HomeCard[] = [
  {
    title: "They search",
    text: "A buyer looks on Google for what you make.",
  },
  {
    title: "They find your product",
    text: "Photos, sizes and details, all on one clear page.",
  },
  {
    title: "They message you",
    text: "One tap opens WhatsApp with the message ready to send.",
  },
  {
    title: "You get the enquiry",
    text: "It arrives on your phone, ready for your reply.",
  },
];

export const homeSteps: HomeCard[] = [
  { title: "Talk", text: "Tell us what you make and who buys it." },
  {
    title: "Build",
    text: "We build it and test it on phones and computers.",
  },
  {
    title: "Review",
    text: "You see a working preview and ask for changes before it goes live.",
  },
  {
    title: "Launch",
    text: "Your site goes live, and we show you how to use it.",
  },
];
