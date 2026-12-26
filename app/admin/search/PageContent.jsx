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

const BAR_COLOR = {
  ok: "bg-a-accent",
  warning: "bg-a-amber-tint",
  blocked: "bg-a-error-tint",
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
    <div className="relative grid gap-1 text-sm">
      <label htmlFor={id} className="text-a-text-muted">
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
        className="rounded-md border border-a-border bg-a-card px-3 py-2 text-a-text"
      />
      {showList && (
        <ul
          id={listId}
          role="listbox"
          className="absolute left-0 right-0 top-full z-10 mt-1 max-h-64 overflow-auto rounded-md border border-a-border bg-a-card py-1 shadow-a-float"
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
              className={`cursor-pointer px-3 py-2 ${i === index ? "bg-a-overlay text-a-text" : "text-a-text"}`}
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
      setMessage({ type: "ok", text: "Search requested. The worker will pick it up shortly." });
      setJobs(await getRecentSearchJobs());
      setUsage(await getMonthlyUsage());
    });
  }

  return (
    <div className="p-6 space-y-8 text-a-text">
      <div>
        <h1 className="text-lg font-semibold tracking-tight text-a-text">Run lead search</h1>
        <p className="mt-1 text-sm text-a-text-muted">
          Finds businesses on Google Maps and stores them as new prospects. Nothing is sent to anyone.
        </p>
      </div>

      <section className="max-w-xl">
        <div className="flex items-center justify-between text-sm">
          <span className="text-a-text-muted">
            This month&apos;s SerpAPI searches
          </span>
          <span className="text-a-text-muted">
            {usage?.used ?? 0} / {SEARCH_MONTHLY_LIMIT}
          </span>
        </div>
        <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-a-pressed-fill">
          <div
            className={`h-full ${BAR_COLOR[usage?.level ?? "ok"]}`}
            style={{ width: `${usage?.percent ?? 0}%` }}
          />
        </div>
        {usage?.level === "warning" && (
          <p className="mt-2 text-sm text-a-amber-text">
            80% se zyada use ho gaya hai.
          </p>
        )}
        {blocked && (
          <p className="mt-2 text-sm text-a-red-text">
            Is mahine ki limit khatam ho gayi hai. Agle mahine try karein.
          </p>
        )}
      </section>

      <form onSubmit={submit} className="grid max-w-xl gap-4">
        <SuggestField
          id="lh-city"
          label="City"
          value={city}
          onValueChange={setCity}
          search={searchCities}
          normalize={normalizeCityQuery}
          labelOf={(option) => option.label}
          placeholder="e.g. Rajkot"
        />

        <SuggestField
          id="lh-category"
          label="Business type"
          value={category}
          onValueChange={setCategory}
          search={searchCategories}
          normalize={normalizeCategoryQuery}
          labelOf={(option) => option}
          placeholder="e.g. Dental clinic"
        />

        <label className="grid gap-1 text-sm">
          <span className="text-a-text-muted">
            Max results ({MAX_RESULTS_MIN}–{MAX_RESULTS_MAX})
          </span>
          <input
            type="number"
            min={MAX_RESULTS_MIN}
            max={MAX_RESULTS_MAX}
            step={1}
            value={maxResults}
            onChange={(e) => setMaxResults(e.target.value)}
            className="rounded-md border border-a-border bg-a-card px-3 py-2 text-a-text"
          />
        </label>

        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={forceRefresh}
            onChange={(e) => setForceRefresh(e.target.checked)}
          />
          <span className="text-a-text-muted">
            Force refresh (cache ignore karein; ye bhi budget mein ginta hai)
          </span>
        </label>

        <div className="flex items-center gap-3">
          <button
            type="submit"
            disabled={pending || blocked}
            className="rounded-md bg-a-accent px-4 py-2 text-sm font-medium text-a-on-accent disabled:opacity-50"
          >
            {pending ? "Requesting..." : "Run search"}
          </button>
          {message && (
            <span className={message.type === "error" ? "text-sm text-a-red-text" : "text-sm text-a-emerald-text"}>
              {message.text}
            </span>
          )}
        </div>
      </form>

      <section>
        <h2 className="text-sm font-medium text-a-text">Recent searches</h2>
        {jobs.length === 0 ? (
          <p className="mt-2 text-sm text-a-text-muted">No searches yet.</p>
        ) : (
          <ul className="mt-3 divide-y divide-a-border rounded-md border border-a-border">
            {jobs.map((job) => (
              <li key={job.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-sm">
                <span className="text-a-text">
                  {job.category} · {job.city}
                </span>
                <span className="text-a-text-muted">
                  {jobStatusLabel(job.status)}
                  {typeof job.result_count === "number" ? ` · ${job.result_count} results` : ""}
                  {job.from_cache ? " · from cache" : ""}
                  {job.error ? ` · ${job.error}` : ""}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
