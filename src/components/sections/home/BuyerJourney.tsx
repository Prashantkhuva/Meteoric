"use client";

import { useEffect, useRef } from "react";
import Image from "next/image";
import { ArrowUp, MessageCircle, Search } from "lucide-react";
import { gsap } from "@/lib/gsap-setup";
import { buyerJourney } from "@/data/home";

/** Must match the sticky rule in sections.css. */
const HOLDS = "(min-height: 620px) and (prefers-reduced-motion: no-preference)";

/** The first message is the one the real button on zeelmetal.in opens. */
const MESSAGES = [
  "Hello, I would like to enquire about Plate Racks.",
  "I need 200 pieces. Please send the price.",
];

/**
 * How an enquiry reaches a client: search, product page, message, and the owner's phone.
 * Without motion it shows all four steps next to the sent message and the enquiry.
 */
export default function BuyerJourney() {
  const ref = useRef<HTMLElement>(null);

  useEffect(() => {
    const root = ref.current!;
    const q = gsap.utils.selector(root);
    const steps = q(".journey-steps li") as HTMLElement[];
    const bars = q(".journey-bars i") as HTMLElement[];
    const stage = q(".journey-stage")[0] as HTMLElement;
    const buyer = q(".journey-buyer")[0] as HTMLElement;
    const mm = gsap.matchMedia();

    mm.add(HOLDS, () => {
      const show = (time: number) => {
        const active = Math.min(steps.length - 1, Math.floor(time));
        steps.forEach((step, i) =>
          step.toggleAttribute("data-active", i === active),
        );
        bars.forEach((bar, i) =>
          bar.style.setProperty(
            "--p",
            String(gsap.utils.clamp(0, 1, time - i)),
          ),
        );
      };
      /** Moves the buyer's phone to the middle: the owner's phone waits outside. */
      const centre = () =>
        (stage.clientWidth - buyer.offsetWidth) / 2 - buyer.offsetLeft;
      const side = () =>
        stage.clientWidth >= buyer.offsetWidth * 2.1
          ? 0
          : -buyer.offsetLeft - buyer.offsetWidth - window.innerWidth * 0.2;
      const ownerIn = () => {
        const owner = q(".journey-owner")[0] as HTMLElement;
        return side() === 0
          ? 0
          : (stage.clientWidth - owner.offsetWidth) / 2 - owner.offsetLeft;
      };

      // Staggered parts would show until their own turn.
      gsap.set(q(".journey-result, .journey-blank, .journey-bubbles p"), {
        opacity: 0,
      });
      const tl = gsap.timeline({
        defaults: { ease: "power2.out" },
        onUpdate: () => show(tl.time()),
        scrollTrigger: {
          trigger: root,
          start: "top 40%",
          end: "bottom bottom",
          scrub: 0.5,
          invalidateOnRefresh: true,
        },
      });
      const tap = (at: number, left: string, top: string) =>
        tl
          .set(q(".journey-tap"), { left, top }, at - 0.01)
          .fromTo(
            q(".journey-tap"),
            { opacity: 0, scale: 1.7 },
            { opacity: 1, scale: 0.8, duration: 0.1, immediateRender: false },
            at,
          )
          .to(
            q(".journey-tap"),
            { opacity: 0, scale: 1.5, duration: 0.08 },
            at + 0.11,
          );

      // They search: the words appear, then the client's page.
      tl.fromTo(
        q(".journey-query span"),
        { clipPath: "inset(0 100% 0 0)" },
        { clipPath: "inset(0 0% 0 0)", duration: 0.3, ease: "steps(20)" },
        0.12,
      ).fromTo(
        q(".journey-result, .journey-blank"),
        { opacity: 0, yPercent: 30 },
        { opacity: 1, yPercent: 0, duration: 0.18, stagger: 0.05 },
        0.46,
      );
      tap(0.8, "45%", "38%");

      // They find the product: the real page scrolls to its enquiry button.
      tl.fromTo(
        q(".journey-page"),
        { yPercent: 100 },
        { yPercent: 0, duration: 0.2 },
        0.98,
      ).fromTo(
        q(".journey-page img"),
        { yPercent: 0 },
        { yPercent: -42.6, duration: 0.5, ease: "power1.inOut" },
        1.26,
      );
      tap(1.8, "40%", "61.5%");

      // They message: the ready text goes first, then the buyer adds the details.
      tl.fromTo(
        q(".journey-chat"),
        { xPercent: 100 },
        { xPercent: 0, duration: 0.2 },
        1.98,
      ).fromTo(
        q(".journey-bubbles p"),
        { opacity: 0, scale: 0.6 },
        {
          opacity: 1,
          scale: 1,
          duration: 0.14,
          stagger: 0.28,
          ease: "back.out(1.4)",
        },
        2.28,
      );

      // You get it: the second phone comes in and the enquiry drops down.
      tl.fromTo(
        buyer,
        { x: centre },
        { x: side, duration: 0.32, ease: "power2.inOut" },
        2.92,
      )
        .fromTo(
          q(".journey-owner"),
          { x: () => window.innerWidth },
          { x: ownerIn, duration: 0.34, ease: "power2.inOut" },
          2.96,
        )
        .fromTo(
          q(".journey-alert"),
          { opacity: 0, yPercent: -60, scale: 0.8 },
          {
            opacity: 1,
            yPercent: 0,
            scale: 1,
            duration: 0.2,
            ease: "back.out(1.6)",
          },
          3.36,
        )
        .set({}, {}, 4);
      show(0);

      return () => steps.forEach((step) => step.removeAttribute("data-active"));
    });

    return () => mm.revert();
  }, []);

  return (
    <section id="services" className="journey" data-dark="0" ref={ref}>
      <div className="journey-stick wrap-page">
        <div className="journey-words">
          <h2>How a buyer finds you</h2>
          <div>
            <div className="journey-bars" aria-hidden="true">
              {buyerJourney.map((step) => (
                <i key={step.title} />
              ))}
            </div>
            <ol className="journey-steps">
              {buyerJourney.map((step) => (
                <li key={step.title}>
                  <h3>{step.title}</h3>
                  <p>{step.text}</p>
                </li>
              ))}
            </ol>
          </div>
        </div>

        {/* A picture of the steps: the words beside it say the same. */}
        <div className="journey-stage" aria-hidden="true">
          <div className="journey-phone journey-buyer">
            <div className="journey-screen">
              <div className="journey-search">
                <p className="journey-query">
                  <Search />
                  <span>plate rack manufacturer</span>
                </p>
                <div className="journey-result">
                  <span>zeelmetal.in</span>
                  <b>Plate Racks Manufacturer Rajkot</b>
                  <span>Plate racks for 6, 9 and 12 plates.</span>
                </div>
                <div className="journey-blank" />
                <div className="journey-blank" />
              </div>
              <div className="journey-page">
                <Image
                  src="/images/clients/zeel-plate-racks.jpg"
                  alt=""
                  width={780}
                  height={3520}
                  sizes="340px"
                />
              </div>
              <div className="journey-chat">
                <header>
                  <i>Z</i>
                  Zeel Metal
                </header>
                <div className="journey-bubbles">
                  {MESSAGES.map((message) => (
                    <p key={message}>{message}</p>
                  ))}
                </div>
                <span className="journey-send">
                  <ArrowUp />
                </span>
              </div>
              <span className="journey-tap" />
            </div>
          </div>
          <div className="journey-phone journey-owner">
            <div className="journey-screen">
              <div>
                <time>10:24</time>
                <div className="journey-alert">
                  <b>
                    <MessageCircle />
                    New enquiry
                  </b>
                  {MESSAGES.map((message) => (
                    <p key={message}>{message}</p>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
        <p className="journey-note">
          Example search and chat. The website is real: zeelmetal.in, built by
          us.
        </p>
      </div>
    </section>
  );
}
