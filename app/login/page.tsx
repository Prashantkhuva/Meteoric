"use client";

import { Suspense, useState, useCallback } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { z } from "zod";
import { Button } from "../admin/components/Button";
import { Labelled, lineClass } from "../admin/components/FormField";
import { Crest } from "../admin/components/Crest";
import "../admin/admin.css";

const loginSchema = z.object({
  email: z
    .string()
    .min(1, "Email is required")
    .email("Enter a valid email address")
    .max(320, "Email too long")
    .transform((v) => v.toLowerCase().trim()),
  password: z
    .string()
    .min(1, "Password is required")
    .max(128, "Password too long"),
});

const MAX_ATTEMPTS = 5;
const LOCKOUT_MS = 60_000;

function isSafeRedirect(path: string) {
  if (!path) return false;
  if (!path.startsWith("/")) return false;
  if (path.startsWith("//")) return false;
  if (path.includes("\\") || path.includes("\r") || path.includes("\n"))
    return false;
  try {
    new URL(path, window.location.origin);
  } catch {
    return false;
  }
  return true;
}

function getFriendlyError(msg: string) {
  const lower = (msg || "").toLowerCase();
  if (
    lower.includes("invalid login") ||
    lower.includes("invalid") ||
    lower.includes("credentials")
  )
    return "Invalid email or password.";
  if (lower.includes("email not confirmed"))
    return "Please confirm your email first.";
  if (lower.includes("rate limit"))
    return "Too many attempts. Please try again later.";
  if (lower.includes("network") || lower.includes("fetch"))
    return "Network error. Check your connection.";
  return "Something went wrong. Please try again.";
}

function LoginForm() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string | null>>(
    {},
  );
  const [loading, setLoading] = useState(false);
  const [attempts, setAttempts] = useState(0);
  const router = useRouter();
  const searchParams = useSearchParams();
  const rawRedirect = searchParams.get("redirect") || "/admin";
  const redirect = isSafeRedirect(rawRedirect) ? rawRedirect : "/admin";

  const [isLocked, setIsLocked] = useState(false);

  const handleSubmit = useCallback(
    async (e: React.FormEvent<HTMLFormElement>) => {
      e.preventDefault();
      if (isLocked) return;

      setError(null);
      setFieldErrors({});

      const parsed = loginSchema.safeParse({ email, password });
      if (!parsed.success) {
        const errs: Record<string, string> = {};
        parsed.error.issues.forEach((issue) => {
          const key = issue.path[0];
          if (typeof key === "string") errs[key] = issue.message;
        });
        setFieldErrors(errs);
        return;
      }

      setLoading(true);

      const supabase = createClient();
      if (!supabase) {
        setError("Service temporarily unavailable.");
        setLoading(false);
        return;
      }

      const { error: authError } = await supabase.auth.signInWithPassword({
        email: parsed.data.email,
        password: parsed.data.password,
      });

      if (authError) {
        const nextAttempts = attempts + 1;
        setAttempts(nextAttempts);

        if (nextAttempts >= MAX_ATTEMPTS) {
          setIsLocked(true);
          setTimeout(() => {
            setIsLocked(false);
            setError(null);
          }, LOCKOUT_MS);
          setAttempts(0);
          setError("Too many failed attempts. Locked for 60 seconds.");
        } else {
          setError(getFriendlyError(authError.message));
        }
        setLoading(false);
        return;
      }

      // Check if user needs to change password (onboarding)
      const supabaseClient = createClient();
      if (supabaseClient) {
        const {
          data: { user },
        } = await supabaseClient.auth.getUser();
        if (user) {
          if (user.user_metadata?.onboarding_completed === false) {
            router.push("/admin/settings?onboarding=1");
            router.refresh();
            return;
          }
        }
      }

      router.push(redirect);
      router.refresh();
    },
    [email, password, attempts, isLocked, redirect, router],
  );

  return (
    <div
      data-admin
      className="grid min-h-dvh bg-a-background font-a-body text-a-text lg:grid-cols-2"
    >
      <div className="hidden place-items-center rounded-r-[50%] bg-a-accent text-a-on-accent lg:grid">
        <Crest className="ad-crest w-[44%]" />
      </div>

      <main className="grid place-items-center px-6 py-10">
        <form
          onSubmit={handleSubmit}
          className="w-full max-w-[380px]"
          noValidate
        >
          <Crest className="ad-crest mb-8 w-16 lg:hidden" />
          <h1 className="text-balance text-[46px] leading-none">
            Sign in to Meteoric
          </h1>
          <p className="mb-9 mt-3.5 text-a-text-muted">
            Leads, proposals and invoices in one place.
          </p>

          <div className="space-y-6">
            <div>
              <Labelled label="Email">
                <input
                  type="email"
                  required
                  autoComplete="email"
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck={false}
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    if (fieldErrors.email)
                      setFieldErrors((p) => ({ ...p, email: null }));
                  }}
                  aria-invalid={!!fieldErrors.email}
                  aria-describedby="email-error"
                  className={lineClass}
                />
              </Labelled>
              <p
                id="email-error"
                role="alert"
                className="mt-2 text-sm text-a-red-text empty:hidden"
              >
                {fieldErrors.email}
              </p>
            </div>
            <div>
              <Labelled label="Password">
                <input
                  type="password"
                  required
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    if (fieldErrors.password)
                      setFieldErrors((p) => ({ ...p, password: null }));
                  }}
                  aria-invalid={!!fieldErrors.password}
                  aria-describedby="password-error"
                  className={lineClass}
                />
              </Labelled>
              <p
                id="password-error"
                role="alert"
                className="mt-2 text-sm text-a-red-text empty:hidden"
              >
                {fieldErrors.password}
              </p>
            </div>
          </div>

          <p role="alert" className="mt-6 text-sm text-a-red-text empty:hidden">
            {error}
          </p>

          <Button
            type="submit"
            loading={loading}
            disabled={isLocked}
            className="mt-9 h-[52px] w-full"
          >
            {isLocked
              ? "Locked, try again shortly"
              : loading
                ? "Signing in"
                : "Sign in"}
          </Button>
        </form>
      </main>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={null}>
      <LoginForm />
    </Suspense>
  );
}
