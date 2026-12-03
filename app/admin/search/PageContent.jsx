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
  ok: "bg-[#EAEFFF]",
  warning: "bg-amber-400",
  blocked: "bg-red-500",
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
      <label htmlFor={id} className="text-white/60">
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
        className="rounded-md border border-white/10 bg-[#0a0a0a] px-3 py-2 text-white/90"
      />
      {showList && (
        <ul
          id={listId}
          role="listbox"
          className="absolute left-0 right-0 top-full z-10 mt-1 max-h-64 overflow-auto rounded-md border border-white/10 bg-[#0a0a0a] py-1 shadow-lg"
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
              className={`cursor-pointer px-3 py-2 ${i === index ? "bg-white/10 text-white/95" : "text-white/70"}`}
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
    <div className="p-6 space-y-8 text-white/80">
      <div>
        <h1 className="text-lg font-semibold tracking-tight text-white/90">Run lead search</h1>
        <p className="mt-1 text-sm text-white/40">
          Finds businesses on Google Maps and stores them as new prospects. Nothing is sent to anyone.
        </p>
      </div>

      <section className="max-w-xl">
        <div className="flex items-center justify-between text-sm">
          <span className="text-white/60">
            This month&apos;s SerpAPI searches
          </span>
          <span className="text-white/50">
            {usage?.used ?? 0} / {SEARCH_MONTHLY_LIMIT}
          </span>
        </div>
        <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-white/5">
          <div
            className={`h-full ${BAR_COLOR[usage?.level ?? "ok"]}`}
            style={{ width: `${usage?.percent ?? 0}%` }}
          />
        </div>
        {usage?.level === "warning" && (
          <p className="mt-2 text-sm text-amber-400">
            80% se zyada use ho gaya hai.
          </p>
        )}
        {blocked && (
          <p className="mt-2 text-sm text-red-400">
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
          <span className="text-white/60">
            Max results ({MAX_RESULTS_MIN}–{MAX_RESULTS_MAX})
          </span>
          <input
            type="number"
            min={MAX_RESULTS_MIN}
            max={MAX_RESULTS_MAX}
            step={1}
            value={maxResults}
            onChange={(e) => setMaxResults(e.target.value)}
            className="rounded-md border border-white/10 bg-[#0a0a0a] px-3 py-2 text-white/90"
          />
        </label>

        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={forceRefresh}
            onChange={(e) => setForceRefresh(e.target.checked)}
          />
          <span className="text-white/60">
            Force refresh (cache ignore karein; ye bhi budget mein ginta hai)
          </span>
        </label>

        <div className="flex items-center gap-3">
          <button
            type="submit"
            disabled={pending || blocked}
            className="rounded-md bg-[#EAEFFF] px-4 py-2 text-sm font-medium text-black disabled:opacity-50"
          >
            {pending ? "Requesting..." : "Run search"}
          </button>
          {message && (
            <span className={message.type === "error" ? "text-sm text-red-400" : "text-sm text-emerald-400"}>
              {message.text}
            </span>
          )}
        </div>
      </form>

      <section>
        <h2 className="text-sm font-medium text-white/70">Recent searches</h2>
        {jobs.length === 0 ? (
          <p className="mt-2 text-sm text-white/40">No searches yet.</p>
        ) : (
          <ul className="mt-3 divide-y divide-white/5 rounded-md border border-white/5">
            {jobs.map((job) => (
              <li key={job.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-sm">
                <span className="text-white/80">
                  {job.category} · {job.city}
                </span>
                <span className="text-white/50">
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
