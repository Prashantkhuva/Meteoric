"use client";

import { useEffect, useState, useMemo, useRef } from "react";
import { createClient } from "@/lib/supabase/client";
import {
  createProject,
  updateProject,
  deleteProject,
  updateProjectStatus,
  getClients,
  getProjectsPaginated,
  getProjectById,
} from "../actions";
import { useSearchParams } from "next/navigation";
import { Download, Plus } from "lucide-react";
import { formatDate, formatShort } from "@/lib/supabase/admin";
import { useToast } from "../components/ToastContext";
import { ConfirmDialog } from "../components/ConfirmDialog";
import { ListSkeleton } from "../components/Skeleton";
import { Pagination } from "../components/Pagination";
import {
  Toolbar,
  FilterChip,
  SortDropdown,
  ClearFiltersButton,
} from "../components/Toolbar";
import { BulkActionBar } from "../components/BulkActionBar";

import { useOpenOnNew } from "@/hooks/useOpenOnNew";
import { formatMoney } from "@/lib/utils";
import { Button } from "../components/Button";
import { EmptyState } from "../components/EmptyState";
import { PageHeader } from "../components/PageHeader";
import { RecordList } from "../components/RecordList";
import { ClientMark } from "../components/Row";
import { Sheet } from "../components/Sheet";
import { ProjectDetail } from "./ProjectDetail";
import { ProjectForm } from "./ProjectForm";
import { projectStatuses, type ClientRow, type ProjectRow } from "./types";
import { useFilters } from "@/hooks/useFilters";
import { useShortcuts } from "@/hooks/useShortcuts";
import { downloadCSV } from "@/lib/csv-export";
import { sanitizeSearch } from "@/lib/search";

const PAGE_SIZE = 15;

const CSV_COLUMNS = [
  { label: "Name", accessor: (p: ProjectRow) => p.name || "" },
  { label: "Client", accessor: (p: ProjectRow) => p.client?.name || "" },
  { label: "Status", accessor: (p: ProjectRow) => p.status || "" },
  { label: "Budget", accessor: (p: ProjectRow) => p.budget || "" },
  { label: "Deadline", accessor: (p: ProjectRow) => p.deadline || "" },
  { label: "Created", accessor: (p: ProjectRow) => formatDate(p.created_at) },
];

export default function ProjectsPage() {
  const [projects, setProjects] = useState<ProjectRow[]>([]);
  const [total, setTotal] = useState(0);
  const [clients, setClients] = useState<ClientRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [hasLoaded, setHasLoaded] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { filters, setFilters, toggleColSort } = useFilters();
  const { search, status: statusFilter, sort, page, col, dir } = filters;
  const [viewProject, setViewProject] = useState<ProjectRow | null>(null);
  const searchParams = useSearchParams();
  const deepLinkRef = useRef<string | null>(null);

  // Deep-link (?id=123): open the record's drawer directly — used by the
  // global search palette and shared URLs.
  useEffect(() => {
    const id = searchParams.get("id");
    if (!id || deepLinkRef.current === id) return;
    let cancelled = false;
    getProjectById(id).then((row) => {
      if (!cancelled && row) {
        deepLinkRef.current = id;
        setViewProject(row as unknown as ProjectRow);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [searchParams]);
  const [editingProject, setEditingProject] = useState<ProjectRow | null>(null);
  const [showNew, setShowNew] = useState(false);
  const [newClientId, setNewClientId] = useState("");
  // From a client page: ?new=1&clientId= opens the form with the client chosen.
  useOpenOnNew(() => {
    setNewClientId(searchParams.get("clientId") || "");
    setFormResetKey((k) => k + 1);
    setEditingProject(null);
    setShowNew(true);
  });
  const [formResetKey, setFormResetKey] = useState(0);
  const [deleteTarget, setDeleteTarget] = useState<number | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [bulkConfirm, setBulkConfirm] = useState<string | null>(null);
  const [editingStatus, setEditingStatus] = useState<number | null>(null);
  const [exporting, setExporting] = useState(false);
  const [bulkUpdating, setBulkUpdating] = useState(false);
  const [selected, setSelected] = useState(new Set<number>());
  const addToast = useToast();
  const searchRef = useRef<HTMLInputElement | null>(null);
  const fetchIdRef = useRef(0);

  useEffect(() => {
    fetchData();
  }, [search, statusFilter, sort, page, col, dir]); // eslint-disable-line react-hooks/exhaustive-deps

  // What the form offers. Loaded after the list, which people come here for.
  useEffect(() => {
    getClients().then(
      (r) => Array.isArray(r) && setClients(r as unknown as ClientRow[]),
      () => addToast("The client list could not load.", "error"),
    );
  }, [addToast]);

  useShortcuts(
    useMemo(
      () => ({
        n: () => setShowNew(true),
        "/": () => searchRef.current?.focus(),
      }),
      [],
    ),
  );

  async function fetchData() {
    const fetchId = ++fetchIdRef.current;
    setSelected(new Set());
    setLoading(true);
    const result = (await getProjectsPaginated({
      page,
      pageSize: PAGE_SIZE,
      search,
      status: statusFilter,
      col,
      dir,
      sort,
    })) as unknown as { error?: string; data: ProjectRow[]; total: number };
    if (fetchId !== fetchIdRef.current) return;
    if (result.error) {
      setError(result.error);
    } else {
      setProjects(result.data);
      setTotal(result.total);
    }
    setHasLoaded(true);
    setLoading(false);
  }

  function toggleSelect(id: number) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function toggleSelectAll() {
    if (selected.size === projects.length) {
      setSelected(new Set());
    } else {
      setSelected(new Set(projects.map((p) => p.id)));
    }
  }

  async function handleBulkDelete() {
    const ids = [...selected];
    setIsDeleting(true);
    const results = await Promise.all(ids.map((id) => deleteProject(id)));
    const errors = results.filter((r) => r?.error);
    if (errors.length > 0) {
      addToast(errors[0].error!, "error");
      setBulkConfirm(null);
      setIsDeleting(false);
      return;
    }
    setProjects((prev) => prev.filter((p) => !ids.includes(p.id)));
    setTotal((prev) => Math.max(0, prev - ids.length));
    if (viewProject && ids.includes(viewProject.id)) setViewProject(null);
    addToast(
      `${ids.length} project${ids.length > 1 ? "s" : ""} deleted`,
      "success",
    );
    setSelected(new Set());
    setBulkConfirm(null);
    setIsDeleting(false);
  }

  async function handleBulkStatusChange(newStatus: string) {
    setBulkUpdating(true);
    const ids = [...selected];
    const results = await Promise.all(
      ids.map((id) => updateProjectStatus(id, newStatus)),
    );
    const errors = results.filter((r) => r?.error);
    if (errors.length > 0) {
      addToast(errors[0].error!, "error");
      setBulkUpdating(false);
      return;
    }
    setProjects((prev) =>
      prev.map((p) => (ids.includes(p.id) ? { ...p, status: newStatus } : p)),
    );
    addToast(
      `${ids.length} project${ids.length > 1 ? "s" : ""} updated`,
      "success",
    );
    setSelected(new Set());
    setBulkUpdating(false);
  }

  async function handleExportCSV() {
    setExporting(true);
    try {
      const supabase = createClient();
      if (!supabase) return;
      let query = supabase
        .from("projects")
        .select("*, client:clients(name, email, company)");
      if (search) {
        query = query.or(
          `name.ilike.%${sanitizeSearch(search)}%,client.name.ilike.%${sanitizeSearch(search)}%`,
        );
      }
      if (statusFilter !== "all") {
        query = query.eq("status", statusFilter);
      }
      const { data } = await query;
      downloadCSV(
        data || [],
        CSV_COLUMNS,
        `projects-${new Date().toISOString().slice(0, 10)}.csv`,
      );
      addToast("CSV exported", "success");
    } finally {
      setExporting(false);
    }
  }

  function closeForm() {
    setShowNew(false);
    setNewClientId("");
    setFormResetKey((k) => k + 1);
    window.history.replaceState(null, "", "/admin/projects");
  }

  async function reopen(id: number) {
    const row = await getProjectById(id);
    if (row) setViewProject(row as unknown as ProjectRow);
  }

  async function handleCreate(formData: FormData) {
    const result = (await createProject(formData)) as {
      error?: string;
      id?: number;
    };
    if (result?.error) {
      addToast(result.error, "error");
      return;
    }
    closeForm();
    addToast("Project created", "success");
    fetchData();
    if (result.id) await reopen(result.id);
  }

  async function handleUpdate(formData: FormData) {
    const result = await updateProject(formData);
    if (result?.error) {
      addToast(result.error, "error");
      return;
    }
    const id = editingProject?.id;
    setEditingProject(null);
    addToast("Project updated", "success");
    fetchData();
    if (id) await reopen(id);
  }

  async function handleDelete(id: number) {
    setIsDeleting(true);
    const result = await deleteProject(id);
    if (result?.error) {
      addToast(result.error, "error");
      setDeleteTarget(null);
      setIsDeleting(false);
      return;
    }
    setProjects((prev) => prev.filter((p) => p.id !== id));
    setTotal((prev) => Math.max(0, prev - 1));
    if (viewProject?.id === id) setViewProject(null);
    addToast("Project deleted", "success");
    setDeleteTarget(null);
    setIsDeleting(false);
  }

  async function handleStatusChange(id: number, newStatus: string) {
    setEditingStatus(id);
    const result = await updateProjectStatus(id, newStatus);
    if (result?.error) {
      addToast(result.error, "error");
      setEditingStatus(null);
      return;
    }
    setProjects((prev) =>
      prev.map((p) => (p.id === id ? { ...p, status: newStatus } : p)),
    );
    if (viewProject?.id === id) {
      setViewProject((prev) => (prev ? { ...prev, status: newStatus } : null));
    }
    addToast("Status updated", "success");
    setEditingStatus(null);
  }

  if (loading && !hasLoaded) {
    return <ListSkeleton />;
  }

  if (error) {
    return (
      <div className="p-5 lg:px-11 lg:py-8">
        <div className="border border-a-red/30 bg-a-error-tint p-6 text-center">
          <p className="text-sm text-a-red-text">{error}</p>
        </div>
      </div>
    );
  }

  const hasFilters = search || statusFilter !== "all";

  if (showNew || editingProject) {
    return (
      <ProjectForm
        key={editingProject ? `edit-${editingProject.id}` : formResetKey}
        onClose={() => (editingProject ? setEditingProject(null) : closeForm())}
        onSubmit={editingProject ? handleUpdate : handleCreate}
        clients={clients}
        project={editingProject}
        initialClientId={newClientId}
      />
    );
  }

  return (
    <div className="p-5 lg:px-11 lg:py-8">
      <PageHeader
        title="Projects"
        actions={
          <Button icon={Plus} onClick={() => setShowNew(true)}>
            New project
          </Button>
        }
      />
      <div className="space-y-5">
        <Toolbar
          search={search}
          onSearchChange={(v) => setFilters({ search: v, page: 1 })}
          searchRef={searchRef}
        >
          <FilterChip
            active={statusFilter === "all"}
            onClick={() => setFilters({ status: "all", page: 1 })}
          >
            All
          </FilterChip>
          {projectStatuses.map((s) => (
            <FilterChip
              key={s.value}
              active={statusFilter === s.value}
              onClick={() => setFilters({ status: s.value, page: 1 })}
            >
              {s.label}
            </FilterChip>
          ))}
          <SortDropdown
            value={sort}
            onChange={(v) => setFilters({ sort: v, page: 1 })}
            label="Sort projects"
            options={[
              { value: "newest", label: "Newest" },
              { value: "oldest", label: "Oldest" },
              { value: "name", label: "Name" },
              { value: "deadline", label: "Deadline" },
            ]}
          />
          <Button
            size="sm"
            variant="secondary"
            icon={Download}
            loading={exporting}
            onClick={handleExportCSV}
          >
            Export
          </Button>
          <ClearFiltersButton
            onClick={() => setFilters({ search: "", status: "all", page: 1 })}
            visible={!!hasFilters}
          />
        </Toolbar>

        {projects.length === 0 && !loading ? (
          <EmptyState
            title={hasFilters ? "No projects match" : "No projects yet"}
            hint={
              hasFilters
                ? "Try another search, or clear the filters."
                : "A project holds the scope, the dates and the agreement."
            }
            action={
              !hasFilters && (
                <Button icon={Plus} onClick={() => setShowNew(true)}>
                  New project
                </Button>
              )
            }
          />
        ) : (
          <div
            className={`transition-opacity duration-200 ${loading ? "pointer-events-none opacity-40" : ""}`}
          >
            <RecordList
              records={projects.map((p) => {
                const client = p.client?.company || p.client?.name;
                return {
                  id: p.id,
                  mark: <ClientMark id={p.client_id} name={client || p.name} />,
                  title: p.name,
                  note: [
                    client || "No client",
                    p.deadline && `due ${formatShort(p.deadline)}`,
                  ]
                    .filter(Boolean)
                    .join(", "),
                  status: p.status,
                  end: Number(p.budget)
                    ? formatMoney(Number(p.budget), p.currency)
                    : undefined,
                };
              })}
              onView={(id) =>
                setViewProject(projects.find((p) => p.id === id) ?? null)
              }
              onStatusChange={handleStatusChange}
              editingStatus={editingStatus}
              statusOptions={projectStatuses}
              selected={selected}
              onToggleSelect={toggleSelect}
              onToggleSelectAll={toggleSelectAll}
            />
            <Pagination
              current={page}
              total={total}
              pageSize={PAGE_SIZE}
              loading={loading}
              onChange={(p) => setFilters({ page: p })}
            />
          </div>
        )}
      </div>

      <Sheet
        open={!!viewProject}
        onClose={() => setViewProject(null)}
        title={viewProject?.name || "Project"}
      >
        {viewProject && (
          <ProjectDetail
            project={viewProject}
            onEdit={(p) => {
              setViewProject(null);
              setEditingProject(p);
            }}
            onDelete={setDeleteTarget}
            onStatusChange={handleStatusChange}
            busy={editingStatus === viewProject.id}
          />
        )}
      </Sheet>

      <BulkActionBar
        selectedCount={selected.size}
        onClear={() => setSelected(new Set())}
        onDelete={() => setBulkConfirm("delete")}
        onStatusChange={handleBulkStatusChange}
        statusOptions={projectStatuses}
        loading={bulkUpdating}
      />

      <ConfirmDialog
        open={!!deleteTarget}
        title="Delete project"
        message="Are you sure you want to delete this project? This action cannot be undone."
        confirmLabel="Delete"
        destructive
        loading={isDeleting}
        onConfirm={() => handleDelete(deleteTarget!)}
        onCancel={() => {
          if (!isDeleting) setDeleteTarget(null);
        }}
      />
      <ConfirmDialog
        open={bulkConfirm === "delete"}
        title="Delete projects"
        message={`Are you sure you want to delete ${selected.size} project${selected.size !== 1 ? "s" : ""}? This action cannot be undone.`}
        confirmLabel="Delete All"
        destructive
        loading={isDeleting}
        onConfirm={handleBulkDelete}
        onCancel={() => {
          if (!isDeleting) setBulkConfirm(null);
        }}
      />
    </div>
  );
}
