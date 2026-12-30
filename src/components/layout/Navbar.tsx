"use client";

import {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useRef,
  useState,
  type SyntheticEvent,
} from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import Logo from "@/components/sections/Logo";
import { BookCallButton, EnquiryButton } from "@/components/ui/ContactActions";
import { registerRequestModal } from "@/components/ui/request-modal-store";
import { headerNavLinks } from "@/data/navigation";
import { useFocusTrap } from "@/hooks/useFocusTrap";

const RequestModal = lazy(() => import("./NavBar/RequestModal"));

const isCurrent = (pathname: string, to: string) =>
  pathname === to || pathname.startsWith(`${to}/`);

/** The page links. A highlight rests on the current page and slides to the link in use. */
function MainNav() {
  const ref = useRef<HTMLElement>(null);
  const pathname = usePathname();

  const moveTo = useCallback((link: HTMLElement | null) => {
    const nav = ref.current;
    if (!nav) return;
    if (!link) {
      nav.removeAttribute("data-on");
      return;
    }
    nav.style.setProperty("--x", `${link.offsetLeft}px`);
    nav.style.setProperty("--w", `${link.offsetWidth}px`);
    // From hidden, the highlight appears in place: it must not slide in from the old spot.
    void nav.offsetWidth;
    nav.setAttribute("data-on", "");
  }, []);

  const rest = useCallback(
    () =>
      moveTo(ref.current?.querySelector<HTMLElement>("[aria-current]") ?? null),
    [moveTo],
  );

  // Runs once at the start and again when the font changes the widths.
  useEffect(() => {
    const observer = new ResizeObserver(rest);
    observer.observe(ref.current!);
    return () => observer.disconnect();
  }, [rest, pathname]);

  const follow = (e: SyntheticEvent) =>
    moveTo((e.target as Element).closest("a"));

  return (
    <nav
      ref={ref}
      aria-label="Main"
      className="main-nav"
      onPointerOver={follow}
      onFocus={follow}
      onPointerLeave={rest}
      onBlur={rest}
    >
      {headerNavLinks.map((item) => (
        <Link
          key={item.to}
          href={item.to}
          aria-current={isCurrent(pathname, item.to) ? "page" : undefined}
        >
          {item.label}
        </Link>
      ))}
    </nav>
  );
}

function PhoneMenu({ open, onClose }: { open: boolean; onClose: () => void }) {
  const trapRef = useFocusTrap(open);
  const pathname = usePathname();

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
      className="phone-menu fixed inset-0 z-[60] flex flex-col overflow-y-auto overscroll-contain bg-ink text-paper lg:hidden"
    >
      <div className="wrap-page flex h-(--header-h) shrink-0 items-center justify-between">
        <Logo className="site-logo" />
        <button
          type="button"
          aria-label="Close menu"
          onClick={onClose}
          className="-mr-2.5 flex size-11 cursor-pointer items-center justify-center rounded-full"
        >
          <span className="menu-lines is-close" aria-hidden="true" />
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
              aria-current={isCurrent(pathname, item.to) ? "page" : undefined}
              className="phone-link"
            >
              <span>{item.label}</span>
            </Link>
          ))}
        </nav>
        <div className="phone-actions flex flex-col gap-2.5">
          <EnquiryButton
            location="/navbar-mobile"
            className="btn-brand bg-on-dark text-paper"
          />
          <BookCallButton
            location="/navbar-mobile"
            className="btn-brand is-inverse"
          />
        </div>
      </div>
    </div>
  );
}

export default function Navbar() {
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [onDark, setOnDark] = useState(false);
  const headerRef = useRef<HTMLElement>(null);
  const pathname = usePathname();
  const closeMenu = useCallback(() => setIsMenuOpen(false), []);

  // Every "Send an enquiry" button on the site opens the form mounted below.
  useEffect(() => registerRequestModal(() => setIsFormOpen(true)), []);

  useEffect(() => {
    const onScroll = () => {
      setScrolled(window.scrollY > 0);
      // Black sections carry data-dark: how many px of their top edge to skip.
      const middle = headerRef.current!.offsetHeight / 2;
      setOnDark(
        [...document.querySelectorAll<HTMLElement>("[data-dark]")].some(
          (el) => {
            const box = el.getBoundingClientRect();
            return (
              box.top + Number(el.dataset.dark) <= middle && box.bottom > middle
            );
          },
        ),
      );
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    onScroll();
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
    };
  }, [pathname]);

  return (
    <>
      <header
        ref={headerRef}
        data-scrolled={scrolled}
        data-on-dark={onDark}
        className="site-header sticky top-0 z-50 h-(--header-h)"
      >
        <div className="wrap-page flex h-full items-center justify-between text-[17px] lg:grid lg:grid-cols-[1fr_auto_1fr]">
          <Link
            href="/"
            className="flex min-h-11 items-center justify-self-start"
          >
            <Logo light={!onDark} intro className="site-logo" />
          </Link>

          <MainNav />

          <div className="header-actions flex items-center gap-1.5 justify-self-end lg:gap-6">
            <EnquiryButton
              location="/navbar"
              className="nav-link hidden! lg:inline-flex!"
            />
            <BookCallButton
              location="/navbar"
              className="btn-brand hidden! px-5 py-2.5 lg:inline-flex!"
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
              <span className="menu-lines" aria-hidden="true" />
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
