"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import {
  requestLeadSearch,
  getRecentSearchJobs,
  getMonthlyUsage,
  searchCities,
  searchCategories,
} from "./actions";
import {
  DEFAULT_MAX_RESULTS,
  MAX_RESULTS_MAX,
  MAX_RESULTS_MIN,
  SEARCH_MONTHLY_LIMIT,
  jobStatusLabel,
  normalizeCategoryQuery,
  normalizeCityQuery,
} from "@/lib/lead-hunter/search";
import { Button } from "../components/Button";
import { Labelled, lineClass } from "../components/FormField";
import { PageHeader } from "../components/PageHeader";

const BAR_COLOR = {
  ok: "bg-a-accent",
  warning: "bg-a-amber",
  blocked: "bg-a-red",
};
const SUGGEST_DEBOUNCE_MS = 200;

// Text input with a suggestion list. Free text is still accepted; a picked suggestion sets the value to its label.
function SuggestField({
  id,
  label,
  value,
  onValueChange,
  search,
  normalize,
  labelOf,
  placeholder,
}) {
  const [options, setOptions] = useState([]);
  const [open, setOpen] = useState(false);
  const [index, setIndex] = useState(-1);
  // Label of the suggestion just picked. Its lookup is skipped so the list does not reopen.
  const pickedRef = useRef(null);
  const listId = `${id}-suggestions`;

  const showList = open && options.length > 0 && normalize(value) !== "";

  useEffect(() => {
    if (value === pickedRef.current || normalize(value) === "") return;
    let cancelled = false;
    const timer = setTimeout(async () => {
      const result = await search(value).catch(() => null);
      if (cancelled) return;
      const list = result?.ok ? result.suggestions : [];
      setOptions(list);
      setIndex(-1);
      setOpen(list.length > 0);
    }, SUGGEST_DEBOUNCE_MS);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [value, search, normalize]);

  function change(next) {
    pickedRef.current = null;
    onValueChange(next);
  }

  function pick(option) {
    const text = labelOf(option);
    pickedRef.current = text;
    onValueChange(text);
    setOpen(false);
    setIndex(-1);
  }

  function onKeyDown(event) {
    if (!showList) return;
    const last = options.length - 1;
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setIndex((i) => (i >= last ? 0 : i + 1));
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setIndex((i) => (i <= 0 ? last : i - 1));
    } else if (event.key === "Enter" && index >= 0) {
      event.preventDefault();
      pick(options[index]);
    } else if (event.key === "Escape") {
      event.preventDefault();
      setOpen(false);
    }
  }

  return (
    <div className="relative">
      <label htmlFor={id} className="text-sm text-a-text-muted">
        {label}
      </label>
      <input
        id={id}
        role="combobox"
        autoComplete="off"
        aria-autocomplete="list"
        aria-expanded={showList}
        aria-controls={listId}
        aria-activedescendant={
          showList && index >= 0 ? `${listId}-${index}` : undefined
        }
        value={value}
        onChange={(e) => change(e.target.value)}
        onKeyDown={onKeyDown}
        onBlur={() => setOpen(false)}
        maxLength={80}
        required
        placeholder={placeholder}
        className={lineClass}
      />
      {showList && (
        <ul
          id={listId}
          role="listbox"
          className="absolute left-0 right-0 top-full z-10 mt-2 max-h-72 overflow-auto rounded-[24px] bg-a-overlay p-2 shadow-a-float"
        >
          {options.map((option, i) => (
            <li
              key={`${labelOf(option)}-${i}`}
              id={`${listId}-${i}`}
              role="option"
              aria-selected={i === index}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => pick(option)}
              onMouseEnter={() => setIndex(i)}
              className={`flex min-h-11 cursor-pointer items-center rounded-[16px] px-3.5 ${i === index ? "bg-a-pressed-fill" : ""}`}
            >
              {labelOf(option)}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export default function SearchPageContent({ initialJobs, initialUsage }) {
  const [city, setCity] = useState("");
  const [category, setCategory] = useState("");
  const [maxResults, setMaxResults] = useState(String(DEFAULT_MAX_RESULTS));
  const [forceRefresh, setForceRefresh] = useState(false);
  const [message, setMessage] = useState(null);
  const [jobs, setJobs] = useState(initialJobs ?? []);
  const [usage, setUsage] = useState(initialUsage);
  const [pending, startTransition] = useTransition();

  const blocked = usage?.level === "blocked";

  function submit(event) {
    event.preventDefault();
    setMessage(null);
    startTransition(async () => {
      const result = await requestLeadSearch({
        city,
        category,
        maxResults,
        forceRefresh,
      });
      if (!result.ok) {
        setMessage({ type: "error", text: result.error });
        return;
      }
      setMessage({
        type: "ok",
        text: "Search started. New leads show up in a few minutes.",
      });
      setJobs(await getRecentSearchJobs());
      setUsage(await getMonthlyUsage());
    });
  }

  return (
    <div className="p-5 lg:px-11 lg:py-8">
      <PageHeader
        title="Find leads"
        subtitle="Looks for businesses on Google Maps and keeps them under Found leads. Nobody gets a message."
      />

      <div className="grid gap-x-16 gap-y-12 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
        <form onSubmit={submit} className="space-y-7">
          <SuggestField
            id="lh-category"
            label="Kind of business"
            value={category}
            onValueChange={setCategory}
            search={searchCategories}
            normalize={normalizeCategoryQuery}
            labelOf={(option) => option}
            placeholder="Dental clinic"
          />
          <SuggestField
            id="lh-city"
            label="City"
            value={city}
            onValueChange={setCity}
            search={searchCities}
            normalize={normalizeCityQuery}
            labelOf={(option) => option.label}
            placeholder="Rajkot"
          />
          <Labelled
            label={`How many, from ${MAX_RESULTS_MIN} to ${MAX_RESULTS_MAX}`}
          >
            <input
              type="number"
              min={MAX_RESULTS_MIN}
              max={MAX_RESULTS_MAX}
              step={1}
              value={maxResults}
              onChange={(e) => setMaxResults(e.target.value)}
              className={lineClass}
            />
          </Labelled>
          <label className="flex min-h-11 cursor-pointer items-center gap-3">
            <input
              type="checkbox"
              checked={forceRefresh}
              onChange={(e) => setForceRefresh(e.target.checked)}
              className="h-[18px] w-[18px] shrink-0 accent-[var(--a-accent)]"
            />
            <span>
              Search again, even if we have saved results
              <span className="block text-sm text-a-text-muted">
                This also counts towards the monthly limit.
              </span>
            </span>
          </label>

          <div className="flex flex-wrap items-center gap-4">
            <Button type="submit" loading={pending} disabled={blocked}>
              Find leads
            </Button>
            <p
              role="status"
              className={
                message?.type === "error"
                  ? "text-sm text-a-red-text"
                  : "text-sm text-a-emerald-text"
              }
            >
              {message?.text}
            </p>
          </div>
        </form>

        <div>
          <section>
            <p className="text-sm text-a-text-muted">Searches this month</p>
            <p className="text-[32px] font-light tracking-[-0.045em]">
              {usage?.used ?? 0}{" "}
              <span className="text-a-text-faint">
                of {SEARCH_MONTHLY_LIMIT}
              </span>
            </p>
            <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-a-overlay">
              <div
                className={`h-full rounded-full ${BAR_COLOR[usage?.level ?? "ok"]}`}
                style={{ width: `${usage?.percent ?? 0}%` }}
              />
            </div>
            {usage?.level === "warning" && (
              <p className="mt-2 text-sm text-a-amber-text">
                More than 80% of this month&apos;s searches are used.
              </p>
            )}
            {blocked && (
              <p className="mt-2 text-sm text-a-red-text">
                This month&apos;s searches are used up. They start again next
                month.
              </p>
            )}
          </section>

          <section className="mt-11">
            <h2 className="text-[26px]">Last searches</h2>
            {jobs.length === 0 ? (
              <p className="mt-2 text-a-text-muted">None yet.</p>
            ) : (
              <ul className="mt-2">
                {jobs.map((job) => (
                  <li
                    key={job.id}
                    className="border-b border-a-border py-3.5 last:border-0"
                  >
                    <p className="font-medium">
                      {job.category} in {job.city}
                    </p>
                    <p className="text-sm text-a-text-muted">
                      {[
                        jobStatusLabel(job.status),
                        typeof job.result_count === "number" &&
                          `${job.result_count} found`,
                        job.from_cache && "from saved results",
                        job.error,
                      ]
                        .filter(Boolean)
                        .join(", ")}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
