"use client";

import { useState, useTransition } from "react";
import { requestLeadSearch, getRecentSearchJobs } from "./actions";
import { CATEGORY_SUGGESTIONS, jobStatusLabel } from "@/lib/lead-hunter/search";

export default function SearchPageContent({ initialJobs }) {
  const [city, setCity] = useState("");
  const [category, setCategory] = useState("");
  const [message, setMessage] = useState(null);
  const [jobs, setJobs] = useState(initialJobs ?? []);
  const [pending, startTransition] = useTransition();

  function submit(event) {
    event.preventDefault();
    setMessage(null);
    startTransition(async () => {
      const result = await requestLeadSearch({ city, category });
      if (!result.ok) {
        setMessage({ type: "error", text: result.error });
        return;
      }
      setMessage({ type: "ok", text: "Search requested. The worker will pick it up shortly." });
      setJobs(await getRecentSearchJobs());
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

      <form onSubmit={submit} className="grid max-w-xl gap-4">
        <label className="grid gap-1 text-sm">
          <span className="text-white/60">City</span>
          <input
            value={city}
            onChange={(e) => setCity(e.target.value)}
            maxLength={80}
            required
            placeholder="e.g. Rajkot"
            className="rounded-md border border-white/10 bg-[#0a0a0a] px-3 py-2 text-white/90"
          />
        </label>

        <label className="grid gap-1 text-sm">
          <span className="text-white/60">Business type</span>
          <input
            list="lh-category-suggestions"
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            maxLength={80}
            required
            placeholder="e.g. Dental clinic"
            className="rounded-md border border-white/10 bg-[#0a0a0a] px-3 py-2 text-white/90"
          />
          <datalist id="lh-category-suggestions">
            {CATEGORY_SUGGESTIONS.map((c) => (
              <option key={c} value={c} />
            ))}
          </datalist>
        </label>

        <div className="flex items-center gap-3">
          <button
            type="submit"
            disabled={pending}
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
