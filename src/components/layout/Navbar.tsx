"use client";

import {
  useState,
  lazy,
  Suspense,
  useRef,
  useEffect,
  useCallback,
  useSyncExternalStore,
} from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { gsap } from "@/lib/gsap-setup";
import Logo from "@/components/sections/Logo";
import { lockScroll, unlockScroll } from "@/lib/body-scroll-lock";
import { trackEvent } from "@/lib/analytics/gtag";
import { headerNavLinks as navItems } from "@/data/navigation";
import { openCalModal } from "@/components/ui/cal-modal-store";
import {
  openRequestModal,
  registerRequestModal,
} from "@/components/ui/request-modal-store";

const RequestModal = lazy(() => import("./NavBar/RequestModal"));

export interface NavbarProps {
  isHome?: boolean;
}

export default function Navbar({ isHome = false }: NavbarProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [nearFooter, setNearFooter] = useState(false);
  const mounted = useSyncExternalStore(
    () => () => {},
    () => true,
    () => false,
  );
  const overlayRef = useRef<HTMLDivElement>(null);
  const linksRef = useRef<HTMLDivElement>(null);
  const ctaRef = useRef<HTMLDivElement>(null);
  const isAnimating = useRef(false);

  const openCal = useCallback(() => openCalModal(), []);

  // Any "Send an enquiry" CTA (navbar, contact page) opens the enquiry modal mounted below.
  useEffect(() => registerRequestModal(() => setIsOpen(true)), []);

  const trackBookingClick = useCallback((buttonLocation: string) => {
    trackEvent("booking_click", { button_location: buttonLocation });
  }, []);

  // Pill appears after scroll
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 100);
    window.addEventListener("scroll", onScroll, { passive: true });
    onScroll();
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  // Hide pill near footer (testimonials also use <footer> — target site footer, last one)
  useEffect(() => {
    const footers = document.querySelectorAll("footer");
    const footer = footers[footers.length - 1];
    if (!footer) return;
    const observer = new IntersectionObserver(
      ([entry]) => setNearFooter(entry.isIntersecting),
      { threshold: 0 },
    );
    observer.observe(footer);
    return () => observer.disconnect();
  }, []);

  const closeMenu = () => {
    if (isAnimating.current) return;
    isAnimating.current = true;
    const overlay = overlayRef.current;
    if (!overlay) return;

    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      gsap.set(overlay, { display: "none" });
      isAnimating.current = false;
      setIsMenuOpen(false);
      return;
    }

    const tl = gsap.timeline({
      onComplete: () => {
        isAnimating.current = false;
        setIsMenuOpen(false);
        gsap.set(overlay, { display: "none" });
      },
    });

    tl.to(ctaRef.current, {
      y: 20,
      opacity: 0,
      duration: 0.2,
      ease: "power2.in",
    })
      .to(
        Array.from(linksRef.current?.children || []).reverse(),
        {
          y: 20,
          opacity: 0,
          stagger: 0.03,
          duration: 0.2,
          ease: "power2.in",
        },
        "-=0.1",
      )
      .to(
        overlay,
        {
          clipPath: "circle(0% at calc(100% - 28px) 28px)",
          duration: 0.4,
          ease: "power3.inOut",
        },
        "-=0.1",
      );
  };

  useEffect(() => {
    if (isMenuOpen) {
      lockScroll();
      const prev = document.activeElement as HTMLElement | null;
      const overlay = overlayRef.current;
      if (!overlay) return;

      const onKey = (e: KeyboardEvent) => {
        if (e.key === "Escape") closeMenu();
        if (e.key === "Tab") {
          const focusable = overlay.querySelectorAll<HTMLElement>(
            'a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])',
          );
          if (focusable.length === 0) return;
          const first = focusable[0];
          const last = focusable[focusable.length - 1];
          if (e.shiftKey && document.activeElement === first) {
            e.preventDefault();
            last.focus();
          } else if (!e.shiftKey && document.activeElement === last) {
            e.preventDefault();
            first.focus();
          }
        }
      };
      overlay.addEventListener("keydown", onKey);
      const onOverlayClick = (e: MouseEvent) => {
        if (e.target === overlay) closeMenu();
      };
      overlay.addEventListener("click", onOverlayClick);

      overlay.focus({ preventScroll: true });

      if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
        gsap.set(overlay, { display: "flex", clipPath: "none" });
        gsap.set(linksRef.current?.children || [], { y: 0, opacity: 1 });
        gsap.set(ctaRef.current, { y: 0, opacity: 1 });
        isAnimating.current = false;
        return () => {
          overlay.removeEventListener("keydown", onKey);
          overlay.removeEventListener("click", onOverlayClick);
          unlockScroll();
          if (prev && typeof prev.focus === "function") prev.focus();
        };
      }

      const tl = gsap.timeline({
        onComplete: () => {
          isAnimating.current = false;
        },
      });
      isAnimating.current = true;

      tl.set(overlay, { display: "flex" })
        .fromTo(
          overlay,
          { clipPath: "circle(0% at calc(100% - 28px) 28px)" },
          {
            clipPath: "circle(150% at calc(100% - 28px) 28px)",
            duration: 0.5,
            ease: "power3.inOut",
          },
        )
        .fromTo(
          linksRef.current?.children || [],
          { y: 40, opacity: 0 },
          {
            y: 0,
            opacity: 1,
            stagger: 0.06,
            duration: 0.35,
            ease: "power2.out",
          },
          "-=0.2",
        )
        .fromTo(
          ctaRef.current,
          { y: 20, opacity: 0 },
          { y: 0, opacity: 1, duration: 0.3, ease: "power2.out" },
          "-=0.15",
        );

      return () => {
        overlay.removeEventListener("keydown", onKey);
        overlay.removeEventListener("click", onOverlayClick);
        unlockScroll();
        if (prev && typeof prev.focus === "function") prev.focus();
      };
    }
    unlockScroll();
  }, [isMenuOpen]);

  // Home = dark bg, white text. Other pages = light bg, dark text.
  const textColor = isHome ? "var(--hero-text)" : "var(--text-primary)";
  const navBg = isHome ? "var(--hero-bg)" : "var(--bg-primary)";
  const pillVisible = scrolled && !nearFooter;

  return (
    <>
      {/* ═══════ Full nav — visible at top, hides on scroll ═══════ */}
      <header
        className="sticky top-0 left-0 right-0 z-50 shrink-0"
        style={{
          background: navBg,
          opacity: scrolled ? 0 : 1,
          visibility: scrolled ? "hidden" : "visible",
          pointerEvents: scrolled ? "none" : "auto",
          transition: "opacity 0.2s ease",
        }}
      >
        {/* Mobile: logo + hamburger */}
        <div className="lg:hidden mx-auto max-w-6xl flex items-center justify-between px-3 py-3.5 sm:px-8 sm:py-6 md:px-6 xl:px-8">
          <Link
            href="/"
            data-no-magnetic
            className="flex shrink-0 items-center gap-2.5 min-h-6"
          >
            <Logo light={!isHome} />
          </Link>

          <button
            type="button"
            data-no-magnetic
            aria-label={
              isMenuOpen ? "Close navigation menu" : "Open navigation menu"
            }
            aria-expanded={isMenuOpen}
            onClick={() => (isMenuOpen ? closeMenu() : setIsMenuOpen(true))}
            className="flex size-11 shrink-0 items-center justify-center rounded-full outline-none"
          >
            <span className="flex flex-col items-center justify-center gap-[5px]">
              <span
                className="block h-[1.5px] w-5 rounded-full transition-all duration-300 origin-center"
                style={{
                  backgroundColor: textColor,
                  transform: isMenuOpen
                    ? "translateY(3.25px) rotate(45deg)"
                    : "none",
                }}
              />
              <span
                className="block h-[1.5px] w-5 rounded-full transition-all duration-300 origin-center"
                style={{
                  backgroundColor: textColor,
                  transform: isMenuOpen
                    ? "translateY(-3.25px) rotate(-45deg)"
                    : "none",
                }}
              />
            </span>
          </button>
        </div>

        {/* Desktop: logo + links + theme + CTA */}
        <div className="mx-auto max-w-6xl hidden lg:flex items-center justify-between h-20 lg:h-24 px-3 py-3.5 sm:px-8 sm:py-6 md:px-6 xl:px-8">
          <Link
            href="/"
            data-no-magnetic
            className="flex shrink-0 items-center gap-2.5 min-h-6"
          >
            <Logo light={!isHome} />
          </Link>

          <nav className="flex items-center gap-8 text-[13px] font-medium">
            {navItems.map((item) => (
              <Link
                key={item.to}
                href={item.to}
                className="transition-opacity hover:opacity-70"
                style={{ color: textColor }}
              >
                {item.label}
              </Link>
            ))}
          </nav>

          <div className="flex items-center gap-2">
            <button
              data-no-magnetic
              data-nav-enquiry
              onClick={() => {
                trackEvent("enquiry_click", { button_location: "/navbar" });
                openRequestModal();
              }}
              className="hidden sm:inline-flex shrink-0 items-center justify-center whitespace-nowrap rounded-full transition-opacity outline-none cursor-pointer h-8 px-3 text-[13px] font-medium bg-transparent border-0 shadow-none hover:opacity-70"
              style={{
                color: isHome ? "var(--hero-text)" : "var(--text-primary)",
              }}
            >
              Send an enquiry
            </button>
            <button
              data-no-magnetic
              onClick={() => {
                trackBookingClick("/navbar");
                openCal();
              }}
              className="inline-flex shrink-0 items-center justify-center whitespace-nowrap rounded-full transition-all outline-none cursor-pointer h-8 gap-2 border-0 px-3.5 text-[13px] font-medium shadow-none group"
              style={
                isHome
                  ? { background: "var(--hero-text)", color: "var(--hero-bg)" }
                  : {
                      background: "var(--text-primary)",
                      color: "var(--bg-primary)",
                    }
              }
              onMouseEnter={(e) => (e.currentTarget.style.opacity = "0.85")}
              onMouseLeave={(e) => (e.currentTarget.style.opacity = "1")}
            >
              Book a call
              <svg
                xmlns="http://www.w3.org/2000/svg"
                fill="none"
                viewBox="0 0 12 12"
                className="size-2 -rotate-90 transition-transform duration-150 group-hover:translate-x-px"
              >
                <path
                  fill="currentColor"
                  d="M.996 4.248a.75.75 0 0 1 1.281-.53l3.72 3.72 3.72-3.72a.75.75 0 0 1 1.061 1.06l-4.25 4.25a.75.75 0 0 1-1.06 0L.996 4.779a.75.75 0 0 1 0-5.331Z"
                />
              </svg>
            </button>
          </div>
        </div>
      </header>

      {/* ═══════ Mobile pill — fixed, after scroll ═══════ */}
      <div
        className={`fixed top-4 left-0 right-0 z-[60] lg:hidden px-4 pill-nav${pillVisible ? " is-visible" : ""}`}
      >
        <div
          className="flex w-full items-center justify-between gap-4 rounded-full pl-4 pr-1.5 py-1.5"
          style={{
            background: "var(--card-bg)",
            border: "1px solid var(--border-color)",
            backdropFilter: "blur(20px)",
            boxShadow: "0 4px 24px rgba(0,0,0,0.08)",
          }}
        >
          <Link
            href="/"
            data-no-magnetic
            className="flex shrink-0 items-center gap-2 min-h-6"
          >
            <Logo light />
          </Link>
          <button
            data-no-magnetic
            onClick={() => {
              trackBookingClick("/navbar-pill-mobile");
              openCal();
            }}
            className="inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-[13px] font-medium transition-all duration-200 hover:opacity-85"
            style={{
              background: "var(--text-primary)",
              color: "var(--bg-primary)",
            }}
          >
            Book a call
            <svg
              xmlns="http://www.w3.org/2000/svg"
              width="12"
              height="12"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M5 12h14" />
              <path d="m12 5 7 7-7 7" />
            </svg>
          </button>
        </div>
      </div>

      {/* ═══════ Desktop pill — fixed, after scroll ═══════ */}
      <div
        className={`fixed top-5 left-0 right-0 z-50 hidden lg:flex justify-center text-[13px] font-medium pill-nav${pillVisible ? " is-visible" : ""}`}
      >
        <div
          className="flex items-center justify-between gap-6 rounded-full px-5 py-1.5 text-[13px] font-medium w-[50rem]"
          style={{
            background: "var(--card-bg)",
            border: "1px solid var(--border-color)",
            backdropFilter: "blur(20px)",
            boxShadow: "0 4px 24px rgba(0,0,0,0.08)",
          }}
        >
          <Link
            href="/"
            data-no-magnetic
            className="flex shrink-0 items-center pl-3 min-h-6"
          >
            <Logo light />
          </Link>

          <div className="flex items-center gap-5">
            {navItems.map((item) => (
              <Link
                key={item.to}
                href={item.to}
                className="transition-opacity hover:opacity-70 whitespace-nowrap"
                style={{ color: "var(--text-primary)" }}
              >
                {item.label}
              </Link>
            ))}
          </div>

          <div className="flex items-center gap-1.5 pl-1">
            <button
              data-no-magnetic
              onClick={() => {
                trackBookingClick("/navbar-pill");
                openCal();
              }}
              className="inline-flex shrink-0 items-center justify-center whitespace-nowrap rounded-full transition-all outline-none cursor-pointer h-8 gap-2 border-0 px-4 text-[13px] font-semibold shadow-none"
              style={{
                background: "var(--text-primary)",
                color: "var(--bg-primary)",
              }}
              onMouseEnter={(e) => (e.currentTarget.style.opacity = "0.85")}
              onMouseLeave={(e) => (e.currentTarget.style.opacity = "1")}
            >
              Book a call
            </button>
          </div>
        </div>
      </div>

      {/* ═══════ Mobile fullscreen overlay ═══════ */}
      {mounted &&
        createPortal(
          <div
            ref={overlayRef}
            tabIndex={-1}
            className="lg:hidden fixed inset-0 z-[60] flex flex-col items-center justify-center"
            style={{
              display: "none",
              background: isHome ? "var(--hero-bg)" : "var(--bg-primary)",
            }}
          >
            <button
              data-no-magnetic
              onClick={closeMenu}
              className="absolute top-5 right-6 w-11 h-11 flex items-center justify-center rounded-full outline-none"
              aria-label="Close menu"
            >
              <svg width="18" height="18" viewBox="0 0 14 14" fill="none">
                <path
                  d="M1 1L13 13M13 1L1 13"
                  stroke={textColor}
                  strokeWidth="1.5"
                  strokeLinecap="round"
                />
              </svg>
            </button>

            <div ref={linksRef} className="flex flex-col items-center gap-2">
              {navItems.map((item) => (
                <Link
                  key={item.to}
                  href={item.to}
                  onClick={closeMenu}
                  data-no-magnetic
                  className="text-[28px] sm:text-[32px] font-display px-6 py-3 transition-colors duration-200"
                  style={{
                    color: isHome
                      ? "var(--hero-text-secondary)"
                      : "var(--text-muted)",
                  }}
                  onMouseEnter={(e) =>
                    (e.currentTarget.style.color = textColor)
                  }
                  onMouseLeave={(e) =>
                    (e.currentTarget.style.color = isHome
                      ? "var(--hero-text-secondary)"
                      : "var(--text-muted)")
                  }
                >
                  {item.label}
                </Link>
              ))}
            </div>

            <div
              ref={ctaRef}
              className="mt-10 flex flex-wrap items-center gap-3"
            >
              <button
                data-no-magnetic
                onClick={() => {
                  trackEvent("enquiry_click", {
                    button_location: "/navbar-mobile",
                  });
                  closeMenu();
                  openRequestModal();
                }}
                className="inline-flex items-center gap-2 rounded-full px-8 py-3.5 text-sm font-medium transition-all duration-200 hover:opacity-85 active:scale-[0.98]"
                style={{
                  border: `1px solid ${textColor}`,
                  color: textColor,
                  background: "transparent",
                }}
              >
                Send an enquiry
              </button>
              <button
                data-no-magnetic
                onClick={() => {
                  trackBookingClick("/navbar-mobile");
                  closeMenu();
                  openCal();
                }}
                className="inline-flex items-center gap-2 rounded-full px-8 py-3.5 text-sm font-medium transition-all duration-200 hover:opacity-85 active:scale-[0.98]"
                style={{
                  background: textColor,
                  color: navBg,
                }}
              >
                Book a call
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  width="14"
                  height="14"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="M5 12h14" />
                  <path d="m12 5 7 7-7 7" />
                </svg>
              </button>
            </div>
          </div>,
          document.body,
        )}

      <Suspense fallback={null}>
        <RequestModal isOpen={isOpen} setIsOpen={setIsOpen} />
      </Suspense>
    </>
  );
}
