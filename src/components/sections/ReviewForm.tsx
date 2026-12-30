"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { Star } from "lucide-react";
import { createReview } from "@/lib/actions";
import TurnstileWidget, {
  turnstileEnabled,
} from "@/components/ui/TurnstileWidget";

const RATINGS = ["Poor", "Fair", "Good", "Great", "Excellent"];

/** The form on /review. Reviews are stored as pending: nothing is public before we approve it. */
export default function ReviewForm() {
  const [rating, setRating] = useState(0);
  const [token, setToken] = useState("");
  const [resetKey, setResetKey] = useState(0);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [thanks, setThanks] = useState<string | null>(null);
  const thanksRef = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    if (thanks) thanksRef.current?.focus();
  }, [thanks]);

  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (sending) return;
    if (turnstileEnabled && !token) {
      setError("Please complete the verification check, then send again.");
      return;
    }
    const data = new FormData(e.currentTarget);
    const text = (name: string) => String(data.get(name) ?? "");
    setSending(true);
    setError(null);
    try {
      const result = await createReview({
        name: text("name"),
        email: text("email"),
        role: text("role"),
        company: text("company"),
        project: "",
        rating,
        content: text("content"),
        hp: text("hp_trap_x7"),
        cf: token,
      });
      if (result.success) {
        setThanks(text("name").trim().split(" ")[0]);
        return;
      }
      setError(result.error || "We could not save your review.");
    } catch {
      setError("We could not reach the server. Your text is still here.");
    } finally {
      setSending(false);
    }
    // The verification works once only.
    setResetKey((n) => n + 1);
  };

  if (thanks)
    return (
      <div className="review-form">
        <h2 ref={thanksRef} tabIndex={-1}>
          Thank you, {thanks}!
        </h2>
        <p>We received your review and will read it.</p>
      </div>
    );

  return (
    <form className="review-form" onSubmit={submit}>
      <input
        type="text"
        name="hp_trap_x7"
        tabIndex={-1}
        autoComplete="off"
        aria-hidden="true"
        className="review-trap"
      />

      <fieldset className="review-rating">
        <legend>Your rating</legend>
        <div>
          {RATINGS.map((word, i) => (
            <label key={word} data-on={i < rating}>
              <input
                type="radio"
                name="rating"
                value={i + 1}
                required
                checked={rating === i + 1}
                onChange={() => setRating(i + 1)}
                aria-label={`${i + 1} out of 5, ${word}`}
              />
              <Star size={34} strokeWidth={1.4} aria-hidden="true" />
            </label>
          ))}
          <span aria-hidden="true">{RATINGS[rating - 1]}</span>
        </div>
      </fieldset>

      <label>
        Your review
        <textarea
          name="content"
          required
          minLength={5}
          maxLength={2000}
          rows={6}
          placeholder="What did we build for you, and how did it go?"
        />
      </label>
      <label>
        Your name
        <input name="name" required maxLength={100} autoComplete="name" />
      </label>
      <label>
        Email
        <input
          name="email"
          type="email"
          required
          maxLength={254}
          autoComplete="email"
        />
      </label>
      <label>
        Company (optional)
        <input name="company" maxLength={100} autoComplete="organization" />
      </label>
      <label>
        Your role (optional)
        <input
          name="role"
          maxLength={100}
          autoComplete="organization-title"
          placeholder="For example, owner"
        />
      </label>

      <TurnstileWidget onToken={setToken} resetKey={resetKey} theme="light" />

      <p>
        We may show your review, name, role and company on our website. We never
        show your email.
      </p>
      {error && (
        <p role="alert" className="review-error">
          {error}
        </p>
      )}
      <button type="submit" className="btn-brand btn-large" disabled={sending}>
        {sending ? "Sending..." : "Send review"}
      </button>
    </form>
  );
}
