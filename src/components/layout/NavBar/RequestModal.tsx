import { useCallback, useEffect, useRef, useState } from "react";
import type { FormEvent, ReactNode } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Check, X } from "lucide-react";
import { CREST_BAND, CREST_TOP } from "@/components/sections/logo-paths";
import { BookCallButton } from "@/components/ui/ContactActions";
import TurnstileWidget, {
  turnstileEnabled,
} from "@/components/ui/TurnstileWidget";
import { useFocusTrap } from "@/hooks/useFocusTrap";
import { createLead } from "@/lib/actions";
import {
  CURRENCIES,
  SERVICES,
  currencyForCode,
  formatAmount,
  minBudget,
  stepErrors,
} from "@/lib/enquiry-form";
import type { EnquiryData, EnquiryErrors } from "@/lib/enquiry-form";
import { joinPhone } from "@/lib/phone";
import CountryCode from "./CountryCode";
import EnquiryArt from "./EnquiryArt";
import "./enquiry.css";

export interface RequestModalProps {
  isOpen: boolean;
  setIsOpen: (open: boolean) => void;
}

const EMPTY: EnquiryData = {
  services: [],
  name: "",
  email: "",
  countryCode: "+91",
  phone: "",
  details: "",
  currency: "INR",
  budget: "",
};
const SENT = 4;

function FieldError({ id, text }: { id: string; text?: string }) {
  return (
    <p id={`enq-${id}-error`} role="alert" className="enq-error">
      {text}
    </p>
  );
}

function Row({
  label,
  onEdit,
  editLabel,
  children,
}: {
  label: string;
  onEdit: () => void;
  editLabel: string;
  children: ReactNode;
}) {
  return (
    <div>
      <dt>{label}</dt>
      <dd>{children}</dd>
      <dd>
        <button type="button" onClick={onEdit} aria-label={editLabel}>
          Edit
        </button>
      </dd>
    </div>
  );
}

export default function RequestModal({ isOpen, setIsOpen }: RequestModalProps) {
  const [step, setStep] = useState(1);
  const [isBack, setIsBack] = useState(false);
  const [data, setData] = useState(EMPTY);
  const [errors, setErrors] = useState<EnquiryErrors>({});
  const [pickedCurrency, setPickedCurrency] = useState(false);
  const [rates, setRates] = useState<Record<string, number> | null>(null);
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState("");
  const [cfToken, setCfToken] = useState("");
  const [cfReset, setCfReset] = useState(0);
  const honeypotRef = useRef<HTMLInputElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const shownStep = useRef(1);
  const trapRef = useFocusTrap(isOpen);

  const { symbol } = CURRENCIES[data.currency];
  const min = minBudget(data.currency, rates);
  const phone = joinPhone(data.countryCode, data.phone);

  const close = useCallback(() => {
    setIsOpen(false);
    setErrors({});
    setSendError("");
    setIsBack(false);
    // The fade out still shows the last step, so start again only after it.
    setTimeout(() => {
      shownStep.current = 1;
      setStep(1);
      if (step === SENT) {
        setData(EMPTY);
        setPickedCurrency(false);
      }
    }, 300);
  }, [setIsOpen, step]);

  useEffect(() => {
    if (!isOpen) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape" && !e.defaultPrevented) close();
    }
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [isOpen, close]);

  useEffect(() => {
    if (!isOpen || rates) return;
    let cancelled = false;
    fetch("https://open.er-api.com/v6/latest/USD")
      .then((r) => r.json())
      .then((result) => {
        if (!cancelled && result.rates) setRates(result.rates);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [isOpen, rates]);

  // A new step starts at its top, and screen readers hear its heading.
  useEffect(() => {
    if (shownStep.current === step) return;
    shownStep.current = step;
    bodyRef.current?.scrollTo(0, 0);
    headingRef.current?.focus({ preventScroll: true });
  }, [step]);

  function goTo(next: number) {
    setIsBack(next < step);
    setErrors({});
    setSendError("");
    setStep(next);
  }

  function set(change: Partial<EnquiryData>) {
    setData((prev) => ({ ...prev, ...change }));
    const left = { ...errors };
    for (const key of Object.keys(change))
      delete left[key as keyof EnquiryData];
    setErrors(left);
  }

  async function send() {
    if (turnstileEnabled && !cfToken) {
      setSendError(
        "Please complete the verification check above, then send again.",
      );
      return;
    }
    setSending(true);
    setSendError("");
    const result = await createLead({
      name: data.name,
      email: data.email,
      phone,
      services: data.services.join(", "),
      details: data.details,
      budget: `${data.currency} ${data.budget}`,
      hp: honeypotRef.current?.value || "",
      cf: cfToken,
    }).catch(() => null);
    setSending(false);

    // Never show the success screen unless the server confirmed the enquiry was received.
    if (!result?.success) {
      setSendError(
        result?.error ||
          "We could not send your enquiry. Please try again or book a call.",
      );
      setCfReset((n) => n + 1); // Turnstile tokens are single-use
      return;
    }
    goTo(SENT);
  }

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (sending) return;
    const found = stepErrors(step, data, min);
    setErrors(found);
    const firstBad = Object.keys(found)[0];
    if (firstBad) document.getElementById(`enq-${firstBad}`)?.focus();
    else if (step < 3) goTo(step + 1);
    else send();
  }

  /** What a text field needs to show its own message. */
  const field = (key: "name" | "email" | "phone" | "details") => ({
    id: `enq-${key}`,
    name: key,
    value: data[key],
    "aria-invalid": !!errors[key],
    "aria-describedby": `enq-${key}-error`,
  });

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          ref={trapRef}
          role="dialog"
          aria-modal="true"
          aria-labelledby="enq-title"
          data-theme="light"
          data-lenis-prevent
          data-step={step}
          exit={{ opacity: 0, transition: { duration: 0.25 } }}
          className="enq"
        >
          <div className="enq-art" aria-hidden="true">
            <svg
              width="44"
              viewBox="0 20 256 200"
              fill="currentColor"
              className="enq-crest"
            >
              <path d={CREST_TOP} />
              <path d={CREST_BAND} />
            </svg>
            <EnquiryArt
              services={data.services}
              name={data.name.trim()}
              details={step > 1 ? data.details : ""}
              sent={step === SENT}
            />
            <p>
              {step === SENT
                ? "Your enquiry goes straight to Prashant, who builds the websites."
                : data.services.length
                  ? "This is how yours starts to take shape."
                  : "Pick what you need and watch it take shape."}
            </p>
          </div>

          <form className="enq-main" onSubmit={onSubmit} noValidate>
            <div className="enq-top">
              <div
                className="enq-bar"
                role="img"
                aria-label={
                  step === SENT ? "Enquiry sent" : `Step ${step} of 3`
                }
              >
                {[1, 2, 3].map((s) => (
                  <i key={s} data-on={s <= step} />
                ))}
              </div>
              <button
                type="button"
                onClick={close}
                aria-label="Close"
                className="enq-close"
              >
                <X size={20} strokeWidth={1.8} aria-hidden="true" />
              </button>
            </div>
            <input
              ref={honeypotRef}
              type="text"
              name="hp_trap_x7"
              tabIndex={-1}
              autoComplete="off"
              aria-hidden="true"
              style={{
                position: "absolute",
                left: "-9999px",
                width: 1,
                height: 1,
                opacity: 0,
              }}
            />

            <div ref={bodyRef} className="enq-body">
              <div key={step} className="enq-step" data-back={isBack}>
                <h2 id="enq-title" ref={headingRef} tabIndex={-1}>
                  {step === 1 && "What do you need?"}
                  {step === 2 && "Tell us about you"}
                  {step === 3 && "What is your budget?"}
                  {step === SENT &&
                    `We have your enquiry, ${data.name.trim().split(" ")[0]}.`}
                </h2>

                {step === 1 && (
                  <>
                    <p className="enq-sub">Choose one or more.</p>
                    <div
                      role="group"
                      aria-labelledby="enq-title"
                      aria-describedby="enq-services-error"
                    >
                      {SERVICES.map((service, i) => {
                        const on = data.services.includes(service);
                        return (
                          <button
                            key={service}
                            id={i === 0 ? "enq-services" : undefined}
                            type="button"
                            role="checkbox"
                            aria-checked={on}
                            onClick={() =>
                              set({
                                services: on
                                  ? data.services.filter((s) => s !== service)
                                  : [...data.services, service],
                              })
                            }
                            className="enq-option"
                          >
                            {service}
                            <span aria-hidden="true">
                              <Check size={15} strokeWidth={3} color="#fff" />
                            </span>
                          </button>
                        );
                      })}
                    </div>
                    <FieldError id="services" text={errors.services} />
                  </>
                )}

                {step === 2 && (
                  <>
                    <p className="enq-sub">
                      We reply to this email or phone number.
                    </p>
                    <div className="enq-fields">
                      <div>
                        <label className="enq-field">
                          <span>Your name</span>
                          <input
                            {...field("name")}
                            autoComplete="name"
                            onChange={(e) => set({ name: e.target.value })}
                          />
                        </label>
                        <FieldError id="name" text={errors.name} />
                      </div>
                      <div>
                        <label className="enq-field">
                          <span>Email</span>
                          <input
                            {...field("email")}
                            type="email"
                            autoComplete="email"
                            onChange={(e) => set({ email: e.target.value })}
                          />
                        </label>
                        <FieldError id="email" text={errors.email} />
                      </div>
                      <div className="enq-wide">
                        <div className="enq-field">
                          <label htmlFor="enq-phone">Phone</label>
                          <div className="enq-phone">
                            <CountryCode
                              value={data.countryCode}
                              onChange={(countryCode) => {
                                set(
                                  pickedCurrency
                                    ? { countryCode }
                                    : {
                                        countryCode,
                                        currency: currencyForCode(countryCode),
                                      },
                                );
                                document.getElementById("enq-phone")?.focus();
                              }}
                            />
                            <input
                              {...field("phone")}
                              type="tel"
                              inputMode="tel"
                              autoComplete="tel-national"
                              onChange={(e) => set({ phone: e.target.value })}
                            />
                          </div>
                        </div>
                        <FieldError id="phone" text={errors.phone} />
                      </div>
                      <div className="enq-wide">
                        <label className="enq-field">
                          <span>
                            What do you make or sell, and what should the
                            website do?
                          </span>
                          <textarea
                            {...field("details")}
                            rows={3}
                            onChange={(e) => set({ details: e.target.value })}
                          />
                        </label>
                        <FieldError id="details" text={errors.details} />
                      </div>
                    </div>
                  </>
                )}

                {step === 3 && (
                  <>
                    <p className="enq-sub">
                      A rough number is fine. You get the full price in writing
                      before we start.
                    </p>
                    <div
                      role="group"
                      aria-label="Currency"
                      className="enq-currency"
                    >
                      {Object.entries(CURRENCIES).map(([currency, c]) => (
                        <button
                          key={currency}
                          type="button"
                          aria-pressed={currency === data.currency}
                          onClick={() => {
                            setPickedCurrency(true);
                            setErrors({});
                            setData((prev) => ({ ...prev, currency }));
                          }}
                        >
                          {c.symbol} {currency}
                        </button>
                      ))}
                    </div>
                    <label className="enq-money">
                      <span aria-hidden="true">{symbol}</span>
                      <input
                        id="enq-budget"
                        inputMode="numeric"
                        placeholder="0"
                        aria-label={`Budget in ${data.currency}`}
                        aria-invalid={!!errors.budget}
                        aria-describedby="enq-min enq-budget-error"
                        value={formatAmount(data.budget, data.currency)}
                        onChange={(e) =>
                          set({
                            budget: e.target.value
                              .replace(/\D/g, "")
                              .slice(0, 10),
                          })
                        }
                      />
                    </label>
                    <p id="enq-min" className="enq-note">
                      Projects start at {symbol}
                      {formatAmount(min, data.currency)}.
                    </p>
                    <FieldError id="budget" text={errors.budget} />
                    <dl className="enq-review">
                      <Row
                        label="You need"
                        editLabel="Edit what you need"
                        onEdit={() => goTo(1)}
                      >
                        {data.services.join(", ")}
                      </Row>
                      <Row
                        label="You"
                        editLabel="Edit your details"
                        onEdit={() => goTo(2)}
                      >
                        {data.name}
                        <br />
                        {data.email}
                        <br />
                        {phone}
                      </Row>
                    </dl>
                    <TurnstileWidget
                      theme="light"
                      onToken={setCfToken}
                      resetKey={cfReset}
                    />
                    <p role="alert" className="enq-error">
                      {sendError}
                    </p>
                  </>
                )}

                {step === SENT && (
                  <>
                    <p className="enq-sub">
                      We usually reply within one working day, to{" "}
                      {data.email.trim()} or by phone.
                    </p>
                    <div className="enq-done">
                      <span onClick={close}>
                        <BookCallButton
                          location="/enquiry-sent"
                          className="btn-brand"
                        >
                          Book a call now
                        </BookCallButton>
                      </span>
                      <button
                        type="button"
                        onClick={close}
                        className="btn-brand is-light"
                      >
                        Close
                      </button>
                    </div>
                  </>
                )}
              </div>
            </div>

            {step !== SENT && (
              <div className="enq-foot">
                {step > 1 && (
                  <button
                    type="button"
                    disabled={sending}
                    onClick={() => goTo(step - 1)}
                    className="btn-brand is-light"
                  >
                    Back
                  </button>
                )}
                <button
                  type="submit"
                  aria-disabled={sending}
                  className="btn-brand enq-next"
                >
                  {sending && <span className="enq-spin" aria-hidden="true" />}
                  {sending ? "Sending" : step === 3 ? "Send enquiry" : "Next"}
                </button>
              </div>
            )}
          </form>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
