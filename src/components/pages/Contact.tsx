import type { BreadcrumbItem } from "@/components/layout/Breadcrumbs";
import BigRows from "@/components/sections/BigRows";
import ContactButtons from "@/components/sections/ContactButtons";
import PageHead from "@/components/sections/PageHead";
import Questions from "@/components/sections/Questions";
import Steps from "@/components/sections/Steps";
import { WhatsAppLink } from "@/components/ui/ContactActions";
import { serviceRows } from "@/data/services";
import { socialProfiles } from "@/data/social";
import type { Faq } from "@/data/types";

const nextSteps = [
  {
    title: "You write or call",
    text: "Your message goes straight to Prashant, who builds the websites.",
  },
  {
    title: "We talk",
    text: "Tell us what you make and who buys it. The call is free.",
  },
  {
    title: "You get the price",
    text: "You get the full price in writing before we start. Extra work is priced separately.",
  },
];

export interface ContactProps {
  crumbs: BreadcrumbItem[];
  faqs: Faq[];
}

export default function Contact({ crumbs, faqs }: ContactProps) {
  return (
    <>
      <PageHead
        art="phone"
        crumbs={crumbs}
        title="Let's talk about your website"
        lead="Book a free call, or send an enquiry and we reply to you."
      >
        <ContactButtons location="/contact" />
      </PageHead>

      <section className="wrap-page">
        <h2 className="sr-only">Other ways to reach us</h2>
        <dl className="facts">
          <div>
            <dt>Email</dt>
            <dd>
              <a href="mailto:contact@withmeteoric.com" className="text-link">
                contact@withmeteoric.com
              </a>
            </dd>
          </div>
          <div>
            <dt>WhatsApp</dt>
            <dd>
              <WhatsAppLink location="/contact" className="text-link">
                Send a message
              </WhatsAppLink>
            </dd>
          </div>
          <div>
            <dt>Follow us</dt>
            <dd>
              <ul className="inline-links">
                {socialProfiles.map((profile) => (
                  <li key={profile.id}>
                    <a
                      href={profile.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-link"
                    >
                      {profile.label}
                    </a>
                  </li>
                ))}
              </ul>
            </dd>
          </div>
        </dl>
      </section>

      <section className="wrap-page page-section">
        <div className="section-head">
          <h2>What happens next</h2>
        </div>
        <Steps steps={nextSteps} />
      </section>

      <section className="wrap-page page-section">
        <div className="section-head">
          <h2>What we can help with</h2>
        </div>
        <BigRows items={serviceRows} />
      </section>

      <Questions faqs={faqs} />
    </>
  );
}
