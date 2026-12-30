import { homeProjects } from "./home";
import type { NichePage } from "./types";

/** One page per kind of business. Add a page: new entry here plus a small route file. */
export const manufacturersPage: NichePage = {
  path: "/websites-for-manufacturers",
  name: "Websites for manufacturers",
  metadataTitle: "Website Design for Manufacturers and Factories",
  metadataDescription:
    "Websites for manufacturers and factories: product catalogue pages, bulk enquiries, catalogue PDF and WhatsApp. See two manufacturer websites we built in Rajkot.",
  title: "Websites for manufacturers",
  lead: "Show your full range in one place and make it easy for buyers to ask for a price.",
  needsTitle: "What a factory website needs",
  needs: [
    {
      title: "A page for every product",
      text: "Photos, sizes, material and minimum order, sorted into clear categories.",
    },
    {
      title: "One enquiry for many products",
      text: "Buyers collect what they need in a list and send it once. You reply with one quote.",
    },
    {
      title: "Bulk and custom orders",
      text: "Say what you make to order, in which sizes, and how a dealer can start.",
    },
    {
      title: "Your catalogue as a PDF",
      text: "One tap to download, easy to forward to a buyer or a dealer.",
    },
    {
      title: "Proof that you are the maker",
      text: "Your factory, your address, your GST number and how long you have been making it.",
    },
    {
      title: "Easy to update",
      text: "Add a new product or photo from a simple admin panel.",
    },
  ],
  proofTitle: "Two manufacturers we work with",
  proofText: "Both make kitchen products in Rajkot. Open their websites.",
  projects: homeProjects.filter((p) => p.id === "max" || p.id === "zeel"),
  faqs: [
    {
      question: "I only have a printed catalogue. Is that enough?",
      answer:
        "Yes. Send us the catalogue and your product photos. If the text is not ready, we write it for you.",
    },
    {
      question: "I do not want to show prices. Is that possible?",
      answer:
        "Yes. Buyers can send an enquiry instead, and you reply with a quote. You can also show prices on some products only.",
    },
    {
      question: "Can dealers and home buyers use the same website?",
      answer:
        "They can. For Max Kitchenware we made two websites, one for trade and one for home buyers, run from one admin panel.",
    },
    {
      question: "How much does a manufacturer website cost?",
      answer:
        "It depends on the number of products and features. You get the full price in writing before we start. Extra work is priced separately.",
    },
  ],
};
