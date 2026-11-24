"use client";

import { useEffect, useRef } from "react";

// Cloudflare Turnstile widget. Inert (renders nothing) until NEXT_PUBLIC_TURNSTILE_SITE_KEY is set, so it can be
// shipped before the key exists. The token is single-use: bump `resetKey` after every submit attempt.
// Server side check: src/lib/turnstile.ts (enforced only when TURNSTILE_SECRET_KEY is set).

interface TurnstileApi {
  render(el: HTMLElement, options: Record<string, unknown>): string;
  reset(id?: string): void;
  remove(id?: string): void;
}
declare global {
  interface Window {
    turnstile?: TurnstileApi;
  }
}

const SITE_KEY = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY;
const SCRIPT = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";

export const turnstileEnabled = Boolean(SITE_KEY);

export default function TurnstileWidget({
  onToken,
  resetKey = 0,
  theme = "dark",
}: {
  onToken: (token: string) => void;
  resetKey?: number;
  theme?: "light" | "dark" | "auto";
}) {
  const box = useRef<HTMLDivElement>(null);
  const widgetId = useRef<string | null>(null);
  const cb = useRef(onToken);
  cb.current = onToken;

  useEffect(() => {
    if (!SITE_KEY) return;
    let cancelled = false;

    const mount = () => {
      if (cancelled || !box.current || !window.turnstile || widgetId.current) return;
      widgetId.current = window.turnstile.render(box.current, {
        sitekey: SITE_KEY,
        theme,
        callback: (t: string) => cb.current(t),
        "expired-callback": () => cb.current(""),
        "error-callback": () => cb.current(""),
      });
    };

    if (window.turnstile) {
      mount();
    } else {
      let script = document.querySelector<HTMLScriptElement>('script[src^="https://challenges.cloudflare.com/turnstile/v0/api.js"]');
      if (!script) {
        script = document.createElement("script");
        script.src = SCRIPT;
        script.async = true;
        document.head.appendChild(script);
      }
      script.addEventListener("load", mount);
    }

    return () => {
      cancelled = true;
      if (widgetId.current && window.turnstile) window.turnstile.remove(widgetId.current);
      widgetId.current = null;
    };
  }, [theme]);

  useEffect(() => {
    if (resetKey && widgetId.current && window.turnstile) {
      window.turnstile.reset(widgetId.current);
      cb.current("");
    }
  }, [resetKey]);

  if (!SITE_KEY) return null;
  return <div ref={box} data-testid="turnstile" className="my-3 min-h-[65px]" />;
}
