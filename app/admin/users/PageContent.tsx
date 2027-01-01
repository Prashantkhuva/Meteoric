"use client";

import { useState, useEffect, useCallback, useMemo, useRef } from "react";
import { ChevronRight, RefreshCw, Trash2, UserPlus } from "lucide-react";
import { useUserRole } from "@/lib/hooks/useUserRole";
import { initials } from "@/lib/client-color";
import { formatDate } from "@/lib/supabase/admin";
import { useFilters } from "@/hooks/useFilters";
import { useShortcuts } from "@/hooks/useShortcuts";
import { Button } from "../components/Button";
import { ConfirmDialog } from "../components/ConfirmDialog";
import { EmptyState } from "../components/EmptyState";
import { Labelled, lineClass } from "../components/FormField";
import { Modal } from "../components/Modal";
import { PageHeader } from "../components/PageHeader";
import { Pagination } from "../components/Pagination";
import { Mark } from "../components/Row";
import { Sheet } from "../components/Sheet";
import { ListSkeleton } from "../components/Skeleton";
import { useToast } from "../components/ToastContext";
import {
  Toolbar,
  FilterChip,
  SortDropdown,
  ClearFiltersButton,
} from "../components/Toolbar";
import {
  getUsersWithRoles,
  addUserInvite,
  updateUserRole,
  resendInvitation,
  deleteUser,
} from "../actions";

const PAGE_SIZE = 15;

interface UserRow {
  id: string;
  email?: string;
  full_name: string;
  role: string | null;
  onboarding_completed: boolean;
  created_at: string;
}

const ROLES: Record<string, { label: string; desc: string }> = {
  superadmin: {
    label: "Superadmin",
    desc: "Does everything, and manages the team and settings.",
  },
  admin: {
    label: "Admin",
    desc: "Edits everything and sends proposals and invoices. Cannot manage the team.",
  },
  speaker: {
    label: "Speaker",
    desc: "Sees everything. Cannot edit or send.",
  },
};

const SORT_OPTIONS = [
  { value: "newest", label: "Newest first" },
  { value: "oldest", label: "Oldest first" },
  { value: "name_asc", label: "Name A–Z" },
  { value: "name_desc", label: "Name Z–A" },
];

function RolePicker({
  name,
  value,
  onChange,
  disabled,
}: {
  name: string;
  value: string | null;
  onChange: (role: string) => void;
  disabled?: boolean;
}) {
  return (
    <fieldset disabled={disabled} className="disabled:opacity-60">
      <legend className="mb-2 text-sm text-a-text-muted">Role</legend>
      <div className="space-y-1.5">
        {Object.entries(ROLES).map(([key, r]) => (
          <label
            key={key}
            className="flex cursor-pointer items-start gap-3.5 rounded-[20px] border border-a-border p-4 transition-colors has-[:checked]:border-a-accent has-[:disabled]:cursor-default has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-a-accent"
          >
            <input
              type="radio"
              name={name}
              value={key}
              checked={value === key}
              onChange={() => onChange(key)}
              className="mt-1 h-4 w-4 shrink-0 accent-[var(--a-accent)] outline-none"
            />
            <span>
              <span className="block font-medium">{r.label}</span>
              <span className="block text-sm text-a-text-muted">{r.desc}</span>
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

export default function PageContent() {
  const toast = useToast();
  const {
    user,
    canManageUsers,
    isSuperadmin,
    loading: roleLoading,
  } = useUserRole();

  const [users, setUsers] = useState<UserRow[]>([]);
  const [loading, setLoading] = useState(true);
  const { filters, setFilters } = useFilters();
  const { search, sort, page } = filters;
  const searchRef = useRef<HTMLInputElement | null>(null);

  // invite modal
  const [showInvite, setShowInvite] = useState(false);
  const [inviteName, setInviteName] = useState("");
  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteRole, setInviteRole] = useState("admin");
  const [inviting, setInviting] = useState(false);

  // role filter (client-side)
  const [roleFilter, setRoleFilter] = useState("all");

  // role change
  const [changingRole, setChangingRole] = useState<string | null>(null);

  // delete
  const [deleteTarget, setDeleteTarget] = useState<UserRow | null>(null);
  const [deleting, setDeleting] = useState(false);

  // detail drawer
  const [viewId, setViewId] = useState<string | null>(null);
  const viewUser = users.find((u) => u.id === viewId);

  // fetch users
  const fetchUsers = useCallback(async () => {
    const res = (await getUsersWithRoles()) as unknown as {
      error?: string;
      users?: UserRow[];
    };
    if (res.error) {
      toast(res.error, "error");
    } else {
      setUsers(res.users || []);
    }
  }, [toast]);

  useEffect(() => {
    if (!canManageUsers) return;
    let active = true;
    (async () => {
      setLoading(true);
      const res = (await getUsersWithRoles()) as unknown as {
        error?: string;
        users?: UserRow[];
      };
      if (active) {
        if (res.error) toast(res.error, "error");
        else setUsers(res.users || []);
        setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [canManageUsers, toast]);

  // keyboard shortcuts
  useShortcuts(
    useMemo(
      () => ({
        n: () => setShowInvite(true),
        "/": () => searchRef.current?.focus(),
      }),
      [],
    ),
  );

  // client-side filtered + sorted
  const filteredUsers = useMemo(() => {
    let result = [...users];

    // search
    if (search) {
      const q = search.toLowerCase();
      result = result.filter(
        (u) =>
          (u.full_name || "").toLowerCase().includes(q) ||
          (u.email || "").toLowerCase().includes(q),
      );
    }

    // role filter
    if (roleFilter !== "all") {
      result = result.filter((u) => u.role === roleFilter);
    }

    // sort
    const time = (u: UserRow) => new Date(u.created_at || 0).getTime();
    const label = (u: UserRow) => u.full_name || u.email || "";
    result.sort((a, b) => {
      if (sort === "name_asc") return label(a).localeCompare(label(b));
      if (sort === "name_desc") return label(b).localeCompare(label(a));
      return sort === "oldest" ? time(a) - time(b) : time(b) - time(a);
    });

    return result;
  }, [users, search, roleFilter, sort]);

  const totalFiltered = filteredUsers.length;
  const paginatedUsers = useMemo(() => {
    const start = (page - 1) * PAGE_SIZE;
    return filteredUsers.slice(start, start + PAGE_SIZE);
  }, [filteredUsers, page]);

  // handlers
  async function handleInvite(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!inviteName.trim() || !inviteEmail.trim()) {
      toast("Name and email are required", "error");
      return;
    }
    setInviting(true);
    const fd = new FormData();
    fd.append("name", inviteName.trim());
    fd.append("email", inviteEmail.trim());
    fd.append("role", inviteRole);
    const res = await addUserInvite(fd);
    setInviting(false);
    if (res.error) {
      toast(res.error, "error");
    } else {
      toast(`Invitation sent to ${inviteEmail}`, "success");
      setInviteName("");
      setInviteEmail("");
      setInviteRole("admin");
      setShowInvite(false);
      fetchUsers();
    }
  }

  async function handleChangeRole(userId: string, newRole: string) {
    setChangingRole(userId);
    const res = await updateUserRole(userId, newRole);
    setChangingRole(null);
    if (res.error) {
      toast(res.error, "error");
    } else {
      toast("Role updated", "success");
      fetchUsers();
    }
  }

  async function handleResend(userId: string, email?: string) {
    const res = await resendInvitation(userId);
    if (res.error) {
      toast(res.error, "error");
    } else {
      toast(`Invitation resent to ${email}`, "success");
    }
  }

  async function handleDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    const res = await deleteUser(deleteTarget.id);
    setDeleting(false);
    if (res.error) {
      toast(res.error, "error");
    } else {
      toast(`${deleteTarget.email} has been removed`, "success");
      setDeleteTarget(null);
      setViewId(null);
      fetchUsers();
    }
  }

  const clearFilters = () => {
    setRoleFilter("all");
    setFilters({ search: "", page: 1 });
  };
  const inviteButton = (
    <Button icon={UserPlus} onClick={() => setShowInvite(true)}>
      Invite a member
    </Button>
  );

  if (!roleLoading && !canManageUsers)
    return (
      <div className="p-5 lg:px-11 lg:py-8">
        <PageHeader title="Team" />
        <EmptyState
          title="Only a superadmin sees the team"
          hint="Ask them to change your role if you need this page."
        />
      </div>
    );
  if (roleLoading || loading) return <ListSkeleton />;

  return (
    <div className="p-5 lg:px-11 lg:py-8">
      <PageHeader title="Team" actions={inviteButton} />

      {users.length === 0 ? (
        <EmptyState title="Nobody here yet" action={inviteButton} />
      ) : (
        <>
          <Toolbar
            search={search}
            onSearchChange={(val) => setFilters({ search: val, page: 1 })}
            searchRef={searchRef}
            resultCount={totalFiltered}
          >
            {["all", ...Object.keys(ROLES)].map((key) => (
              <FilterChip
                key={key}
                active={roleFilter === key}
                onClick={() => {
                  setRoleFilter(key);
                  setFilters({ page: 1 });
                }}
              >
                {ROLES[key]?.label || "All"}
              </FilterChip>
            ))}
            <SortDropdown
              value={sort}
              onChange={(val) => setFilters({ sort: val, page: 1 })}
              options={SORT_OPTIONS}
              label="Sort by"
            />
            {(search || roleFilter !== "all") && (
              <ClearFiltersButton onClick={clearFilters} />
            )}
          </Toolbar>

          {totalFiltered === 0 ? (
            <EmptyState
              title="Nobody matches"
              action={
                <Button variant="secondary" onClick={clearFilters}>
                  Clear filters
                </Button>
              }
            />
          ) : (
            <ul className="mt-5">
              {paginatedUsers.map((u) => (
                <li
                  key={u.id}
                  className="border-b border-a-border last:border-0"
                >
                  <button
                    type="button"
                    onClick={() => setViewId(u.id)}
                    className="group flex min-h-[72px] w-full items-center gap-3.5 py-3 text-left"
                  >
                    <Mark>{initials(u.full_name || u.email)}</Mark>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-medium underline-offset-4 group-hover:underline">
                        {u.full_name || "No name"}
                        {u.id === user?.id && (
                          <span className="font-normal text-a-text-muted">
                            {" "}
                            (you)
                          </span>
                        )}
                      </span>
                      <span className="block truncate text-sm text-a-text-muted">
                        {u.email}
                      </span>
                    </span>
                    <span className="shrink-0 text-right text-sm sm:w-[150px] sm:text-left">
                      {ROLES[u.role || ""]?.label || "No role"}
                      {!u.onboarding_completed && (
                        <span className="block text-a-amber-text">Invited</span>
                      )}
                    </span>
                    <ChevronRight
                      size={18}
                      className="shrink-0 text-a-text-faint"
                    />
                  </button>
                </li>
              ))}
            </ul>
          )}

          <Pagination
            current={page}
            total={totalFiltered}
            pageSize={PAGE_SIZE}
            loading={loading}
            onChange={(p) => setFilters({ page: p })}
          />
        </>
      )}

      <Modal
        open={showInvite}
        onClose={() => setShowInvite(false)}
        title="Invite a member"
        footer={
          <Button type="submit" form="invite" loading={inviting}>
            Send invite
          </Button>
        }
      >
        <form id="invite" onSubmit={handleInvite} className="space-y-6">
          <Labelled label="Full name">
            <input
              value={inviteName}
              onChange={(e) => setInviteName(e.target.value)}
              required
              className={lineClass}
            />
          </Labelled>
          <Labelled label="Email">
            <input
              type="email"
              value={inviteEmail}
              onChange={(e) => setInviteEmail(e.target.value)}
              required
              className={lineClass}
            />
          </Labelled>
          <RolePicker
            name="invite-role"
            value={inviteRole}
            onChange={setInviteRole}
          />
          <p className="text-sm text-a-text-muted">
            We email them a password. They choose their own the first time they
            sign in.
          </p>
        </form>
      </Modal>

      <Sheet
        open={!!viewUser}
        onClose={() => setViewId(null)}
        title={viewUser?.full_name || viewUser?.email || "Member"}
        footer={
          viewUser && (
            <>
              {!viewUser.onboarding_completed && (
                <Button
                  variant="secondary"
                  icon={RefreshCw}
                  onClick={() => handleResend(viewUser.id, viewUser.email)}
                >
                  Send the invite again
                </Button>
              )}
              {isSuperadmin && viewUser.id !== user?.id && (
                <Button
                  variant="ghost"
                  icon={Trash2}
                  className="text-a-red-text hover:text-a-red-text"
                  onClick={() => setDeleteTarget(viewUser)}
                >
                  Remove
                </Button>
              )}
            </>
          )
        }
      >
        {viewUser && (
          <div className="space-y-7">
            <p className="text-a-text-muted">
              {viewUser.email}
              <br />
              {viewUser.onboarding_completed
                ? "Has signed in"
                : "Has not signed in yet"}
              {viewUser.created_at &&
                `, added ${formatDate(viewUser.created_at)}`}
            </p>
            <RolePicker
              name="member-role"
              value={viewUser.role}
              onChange={(role) => handleChangeRole(viewUser.id, role)}
              disabled={!isSuperadmin || changingRole === viewUser.id}
            />
          </div>
        )}
      </Sheet>

      <ConfirmDialog
        open={!!deleteTarget}
        title="Remove this member?"
        message={`${deleteTarget?.email} loses access and their account is deleted. You cannot undo this.`}
        confirmLabel="Remove"
        destructive
        loading={deleting}
        onConfirm={handleDelete}
        onCancel={() => {
          if (!deleting) setDeleteTarget(null);
        }}
      />
    </div>
  );
}
