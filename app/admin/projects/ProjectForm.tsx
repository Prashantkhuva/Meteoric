"use client";

import { useState } from "react";
import { cn, getCurrencySymbol } from "@/lib/utils";
import { Button } from "../components/Button";
import { Labelled, lineClass } from "../components/FormField";
import { PageHeader } from "../components/PageHeader";
import {
  displayServices,
  projectStatuses,
  type ClientRow,
  type ProjectRow,
} from "./types";

export function ProjectForm({
  onClose,
  onSubmit,
  clients,
  project,
  initialClientId,
}: {
  onClose: () => void;
  onSubmit: (formData: FormData) => void | Promise<void>;
  clients: ClientRow[];
  project?: ProjectRow | null;
  initialClientId?: string;
}) {
  const [submitting, setSubmitting] = useState(false);
  const [clientId, setClientId] = useState(
    String(project?.client_id || initialClientId || ""),
  );

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setSubmitting(true);
    const fd = new FormData(e.currentTarget);
    if (project) fd.set("id", String(project.id));
    await onSubmit(fd);
    setSubmitting(false);
  }

  return (
    <form onSubmit={handleSubmit} className="p-5 lg:px-11 lg:py-8">
      <PageHeader
        title={project ? "Edit project" : "New project"}
        actions={
          <>
            <Button variant="ghost" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" loading={submitting}>
              {project ? "Save changes" : "Create project"}
            </Button>
          </>
        }
      />
      <div className="grid max-w-[860px] gap-x-9 gap-y-7 sm:grid-cols-6">
        <div className="sm:col-span-6">
          <Labelled label="Name">
            <input
              name="name"
              defaultValue={project?.name || ""}
              placeholder="Catalogue website"
              required
              className={cn(
                lineClass,
                "text-[26px] font-light tracking-[-0.03em]",
              )}
            />
          </Labelled>
        </div>
        <div className="sm:col-span-3">
          <Labelled label="Client">
            <select
              name="client_id"
              value={clientId}
              onChange={(e) => setClientId(e.target.value)}
              className={lineClass}
            >
              <option value="">No client</option>
              {clients.map((c) => (
                <option key={c.id} value={c.id}>
                  {[c.company, c.name].filter(Boolean).join(", ")}
                </option>
              ))}
            </select>
          </Labelled>
        </div>
        <div className="sm:col-span-3">
          <Labelled label="Status">
            <select
              name="status"
              defaultValue={project?.status || "planning"}
              className={lineClass}
            >
              {projectStatuses.map((s) => (
                <option key={s.value} value={s.value}>
                  {s.label}
                </option>
              ))}
            </select>
          </Labelled>
        </div>
        <div className="sm:col-span-6">
          <Labelled label="What it covers">
            <textarea
              name="description"
              rows={3}
              defaultValue={project?.description || ""}
              placeholder="Pages, features, and what is not included."
              className={cn(lineClass, "resize-none")}
            />
          </Labelled>
        </div>
        <div className="sm:col-span-3">
          <Labelled label="Start date">
            <input
              name="start_date"
              type="date"
              defaultValue={project?.start_date || ""}
              className={lineClass}
            />
          </Labelled>
        </div>
        <div className="sm:col-span-3">
          <Labelled label="Deadline">
            <input
              name="deadline"
              type="date"
              defaultValue={project?.deadline || ""}
              className={lineClass}
            />
          </Labelled>
        </div>
        <div className="sm:col-span-2">
          <Labelled label="Budget">
            <input
              name="budget"
              type="number"
              defaultValue={project?.budget || ""}
              placeholder="85000"
              className={lineClass}
            />
          </Labelled>
        </div>
        <div className="sm:col-span-1">
          <Labelled label="Currency">
            <select
              name="currency"
              defaultValue={project?.currency || "INR"}
              className={lineClass}
            >
              {["INR", "USD", "EUR", "GBP", "AUD"].map((c) => (
                <option key={c} value={c}>
                  {getCurrencySymbol(c)} {c}
                </option>
              ))}
            </select>
          </Labelled>
        </div>
        <div className="sm:col-span-3">
          <Labelled label="Services, with commas between">
            <input
              name="services"
              defaultValue={displayServices(project?.services)}
              placeholder="Website, design, SEO"
              className={lineClass}
            />
          </Labelled>
        </div>
        <div className="sm:col-span-6">
          <Labelled label="Notes, only you see these">
            <textarea
              name="notes"
              rows={2}
              defaultValue={project?.notes || ""}
              className={cn(lineClass, "resize-none")}
            />
          </Labelled>
        </div>
      </div>
    </form>
  );
}
