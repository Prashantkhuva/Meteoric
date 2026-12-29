import type { HomeAudience, HomeCard, HomeProject } from "./types";

export const homeProjects: HomeProject[] = [
  {
    id: "max",
    name: "Max Kitchenware",
    kind: "Kitchenware manufacturer, Rajkot",
    text: "Two websites and one admin panel. Buyers pick products and send a single inquiry. The team adds products and follows up on leads without a developer.",
    features: ["Wholesale site", "Retail site", "Inquiry list", "Admin panel"],
    url: "https://max-kitchenware.vercel.app",
    status: "Under development",
    background: "#0f2747",
    color: "#fff",
  },
  {
    id: "zeel",
    name: "Zeel Metal",
    kind: "Steel racks and trolleys, Rajkot",
    text: "A product website for a factory: every category has its own page, the catalogue opens in one tap, and quotes start on WhatsApp.",
    features: ["Product pages", "PDF catalogue", "WhatsApp quotes", "Blog"],
    url: "https://zeelmetal.in",
    status: "Live",
    background: "#dd7a3c",
    color: "#1b1009",
  },
  {
    id: "hotel",
    name: "Hotel Lee Platinum",
    kind: "Hotel, Ahmedabad",
    text: "A calm, clear website for a city hotel. Guests see the rooms, find the place, then call or message.",
    features: ["Rooms and gallery", "Location", "Call and WhatsApp"],
    url: "https://hotelleeplatinum.com",
    status: "Live",
    caseHref: "/work/hotel-lee-platinum",
    background: "#f1e8da",
    color: "#2a1a12",
  },
];

export const homeOffers: HomeCard[] = [
  {
    title: "A product catalogue",
    text: "Every product with photos, sizes and its own page, so buyers find what they need.",
  },
  {
    title: "Enquiries on WhatsApp",
    text: "One tap and the buyer is talking to you.",
  },
  {
    title: "Found on Google",
    text: "Pages built around what your buyers search for.",
  },
  {
    title: "Update it yourself",
    text: "Add products and photos from a simple admin panel.",
  },
];

export const homeAudiences: HomeAudience[] = [
  {
    title: "Manufacturers",
    text: "Show your full range to dealers and wholesale buyers.",
  },
  {
    title: "Hotels",
    text: "Rooms, location and a direct way to call.",
    href: "/work/hotel-lee-platinum",
  },
  {
    title: "Your business",
    text: "Something else? Tell us what you do.",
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
