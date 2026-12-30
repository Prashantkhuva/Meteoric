import Link from "next/link";
import Logo from "@/components/sections/Logo";
import {
  BookCallButton,
  EnquiryButton,
  WhatsAppLink,
} from "@/components/ui/ContactActions";
import { socialIcons } from "@/components/ui/social-icons";
import { footerColumns } from "@/data/navigation";
import { socialProfiles } from "@/data/social";

export default function Footer() {
  return (
    <footer className="site-footer">
      <div className="px-6 text-center">
        <h2 className="mb-[34px] text-[clamp(46px,7.4vw,116px)] leading-none tracking-[-0.035em]">
          Tell us what you make.
        </h2>
        <div className="flex flex-wrap justify-center gap-2.5">
          <BookCallButton location="/footer" className="btn-brand is-inverse" />
          <EnquiryButton
            location="/footer"
            className="btn-brand bg-on-dark text-paper"
          />
        </div>
        <p className="mt-5 text-base text-line">
          Or message us on{" "}
          <WhatsAppLink
            location="/footer"
            className="footer-link text-paper underline"
          />
        </p>
      </div>

      <div className="wrap-page mt-[clamp(72px,10vw,150px)]">
        <nav
          aria-label="Footer"
          className="grid grid-cols-2 gap-x-6 gap-y-10 border-t border-on-dark pt-10 lg:grid-cols-4 lg:gap-x-8 lg:pt-12"
        >
          {footerColumns.map((column) => (
            <div key={column.heading}>
              <h3 className="mb-3 text-lg leading-snug tracking-[-0.02em]">
                {column.heading}
              </h3>
              <ul>
                {column.links.map((link) => (
                  <li key={link.to}>
                    <Link
                      href={link.to}
                      className="footer-link inline-block py-1.5 text-base leading-snug text-line"
                    >
                      {link.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </nav>

        <div className="mt-14 flex flex-wrap items-center justify-between gap-x-8 gap-y-5">
          <Logo className="h-[38px] w-auto" />
          <ul className="-mx-3 flex">
            {socialProfiles.map((profile) => (
              <li key={profile.id}>
                <a
                  href={profile.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={profile.label}
                  className="flex size-11 items-center justify-center rounded-full text-line transition-colors hover:text-paper"
                >
                  {socialIcons[profile.id]}
                </a>
              </li>
            ))}
          </ul>
          <p className="w-full text-[15px] text-line">
            &copy; Meteoric. All rights reserved.
          </p>
        </div>
      </div>
    </footer>
  );
}
