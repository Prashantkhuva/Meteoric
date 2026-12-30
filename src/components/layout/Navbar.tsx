"use client";

import { lazy, Suspense, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Menu, X } from "lucide-react";
import Logo from "@/components/sections/Logo";
import { BookCallButton, EnquiryButton } from "@/components/ui/ContactActions";
import { registerRequestModal } from "@/components/ui/request-modal-store";
import { headerNavLinks } from "@/data/navigation";
import { useFocusTrap } from "@/hooks/useFocusTrap";

const RequestModal = lazy(() => import("./NavBar/RequestModal"));

function PhoneMenu({ open, onClose }: { open: boolean; onClose: () => void }) {
  const trapRef = useFocusTrap(open);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    // The menu is hidden on wide screens, so it must not keep the page locked there.
    const wide = window.matchMedia("(min-width: 1024px)");
    document.addEventListener("keydown", onKey);
    wide.addEventListener("change", onClose);
    return () => {
      document.removeEventListener("keydown", onKey);
      wide.removeEventListener("change", onClose);
    };
  }, [open, onClose]);

  return (
    <div
      ref={trapRef}
      id="phone-menu"
      role="dialog"
      aria-modal="true"
      aria-label="Menu"
      data-open={open}
      className="phone-menu fixed inset-0 z-[60] flex flex-col overflow-y-auto overscroll-contain bg-paper lg:hidden"
    >
      <div className="wrap-page flex h-(--header-h) shrink-0 items-center justify-between">
        <Logo light className="site-logo" />
        <button
          type="button"
          aria-label="Close menu"
          onClick={onClose}
          className="-mr-2.5 flex size-11 cursor-pointer items-center justify-center rounded-full"
        >
          <X size={26} strokeWidth={1.75} aria-hidden="true" />
        </button>
      </div>

      {/* Any choice closes the menu. The links' own click handlers have run by then. */}
      <div
        onClick={(e) => {
          if ((e.target as Element).closest("a")) onClose();
        }}
        className="wrap-page flex grow flex-col justify-between gap-10 pt-6 pb-8"
      >
        <nav aria-label="Menu" className="flex flex-col">
          {headerNavLinks.map((item) => (
            <Link
              key={item.to}
              href={item.to}
              className="border-b border-line py-4 text-[40px] leading-[1.1] font-semibold tracking-[-0.035em]"
            >
              {item.label}
            </Link>
          ))}
        </nav>
        <div className="flex flex-col gap-2.5">
          <EnquiryButton
            location="/navbar-mobile"
            className="btn-brand is-light"
          />
          <BookCallButton location="/navbar-mobile" className="btn-brand" />
        </div>
      </div>
    </div>
  );
}

export default function Navbar() {
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const closeMenu = useCallback(() => setIsMenuOpen(false), []);

  // Every "Send an enquiry" button on the site opens the form mounted below.
  useEffect(() => registerRequestModal(() => setIsFormOpen(true)), []);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 0);
    window.addEventListener("scroll", onScroll, { passive: true });
    onScroll();
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  return (
    <>
      <header
        className={`sticky top-0 z-50 h-(--header-h) border-b bg-paper transition-colors duration-200 ${scrolled ? "border-line" : "border-transparent"}`}
      >
        <div className="wrap-page flex h-full items-center justify-between text-[17px]">
          <Link href="/" className="flex min-h-11 items-center">
            <Logo light intro className="site-logo" />
          </Link>

          <div className="flex items-center gap-1.5 lg:gap-[30px]">
            <nav aria-label="Main" className="hidden gap-[30px] lg:flex">
              {headerNavLinks.map((item) => (
                <Link key={item.to} href={item.to} className="nav-link">
                  {item.label}
                </Link>
              ))}
            </nav>
            <EnquiryButton
              location="/navbar"
              className="nav-link hidden! lg:inline-flex!"
            />
            <BookCallButton
              location="/navbar"
              className="btn-brand px-[18px] py-2.5 lg:px-5"
            />
            <button
              type="button"
              aria-label="Open menu"
              aria-haspopup="dialog"
              aria-expanded={isMenuOpen}
              aria-controls="phone-menu"
              onClick={() => setIsMenuOpen(true)}
              className="-mr-2.5 flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-full lg:hidden"
            >
              <Menu size={26} strokeWidth={1.75} aria-hidden="true" />
            </button>
          </div>
        </div>
      </header>

      {/* Order matters: the menu gives focus back before the form takes it. */}
      <PhoneMenu open={isMenuOpen} onClose={closeMenu} />
      <Suspense fallback={null}>
        <RequestModal isOpen={isFormOpen} setIsOpen={setIsFormOpen} />
      </Suspense>
    </>
  );
}
