"use client";

import { useState, useEffect, useCallback } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useUserRole } from "@/lib/hooks/useUserRole";
import { createClient } from "@/lib/supabase/client";
import { onboardUserComplete } from "../actions";
import { ourSignaturePreview } from "../projects/contract-actions";
import { ShieldCheck, Lock, ChevronDown, Pencil, X, ListTodo, BookOpen, GitBranch, MessageSquare, PenLine } from "lucide-react";
import { useToast } from "../components/ToastContext";

export default function PageContent() {
  const toast = useToast();
  const router = useRouter();
  const searchParams = useSearchParams();
  const isOnboarding = searchParams.get("onboarding") === "1";
  const { user, role, onboardingCompleted } = useUserRole();

  const [fullName, setFullName] = useState(user?.user_metadata?.full_name || user?.email?.split("@")[0] || "");
  const [email, setEmail] = useState(user?.email || "");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [saving, setSaving] = useState(false);

  // undefined = still checking, null = nothing saved.
  const [signature, setSignature] = useState<{ image: string; updatedAt: string | null } | null | undefined>(undefined);
  const signatureSaved = signature === undefined ? null : signature !== null;

  useEffect(() => {
    void ourSignaturePreview()
      .then((r) => setSignature(r))
      .catch(() => setSignature(undefined));
  }, []);

  const [editingProfile, setEditingProfile] = useState(false);
  const [editingPassword, setEditingPassword] = useState(false);
  const [linearTest, setLinearTest] = useState<{ testing?: boolean; ok?: boolean; msg?: string } | null>(null);

  const goToDashboard = useCallback(() => {
    router.replace("/admin");
  }, [router]);

  useEffect(() => {
    if (isOnboarding && onboardingCompleted === true) {
      goToDashboard();
    }
  }, [isOnboarding, onboardingCompleted, goToDashboard]);

  async function handleProfileSave(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const supabase = createClient();
    if (!supabase) return;
    try {
      const updates: { data: { full_name: string }; email?: string } = { data: { full_name: fullName } };
      const u = user!;
      if (email !== u.email) {
        updates.email = email;
      }
      const { error } = await supabase.auth.updateUser(updates);
      if (error) throw error;
      setEditingProfile(false);
      toast("Profile updated successfully", "success");
    } catch (err) {
      toast((err as Error).message || "Failed to update profile", "error");
    }
  }

  async function handlePasswordSave(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (newPassword.length < 6) {
      toast("Password must be at least 6 characters", "error");
      return;
    }
    if (newPassword !== confirmPassword) {
      toast("Passwords do not match", "error");
      return;
    }
    setSaving(true);
    const supabase = createClient();
    if (!supabase) { setSaving(false); return; }
    try {
      const { error } = await supabase.auth.updateUser({ password: newPassword });
      if (error) throw error;
      const u = user!;
      if (onboardingCompleted !== true) {
        await onboardUserComplete(u.id);
      }
      setNewPassword("");
      setConfirmPassword("");
      setEditingPassword(false);
      toast("Password updated successfully!", "success");
      if (isOnboarding) {
        goToDashboard();
      }
    } catch (err) {
      toast((err as Error).message || "Failed to update password", "error");
    } finally {
      setSaving(false);
    }
  }

  async function testLinearConnection() {
    setLinearTest({ testing: true });
    try {
      const supabase = createClient();
      if (!supabase) throw new Error("Supabase not configured");
      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (!session) throw new Error("Not signed in");
      const res = await fetch("/api/admin/linear-issues?limit=1", {
        headers: { Authorization: `Bearer ${session.access_token}` },
      });
      const json = await res.json().catch(() => ({}));
      if (res.ok) {
        setLinearTest({ ok: true });
        toast("Linear connection OK", "success");
      } else {
        setLinearTest({ ok: false, msg: json.error || `HTTP ${res.status}` });
        toast(json.error || "Linear connection failed", "error");
      }
    } catch (err) {
      setLinearTest({ ok: false, msg: (err as Error).message || "Test failed" });
      toast((err as Error).message || "Linear connection failed", "error");
    }
  }

  const roleColor = role === "superadmin" ? "var(--a-accent)" : role === "admin" ? "var(--a-emerald)" : "var(--a-text-faint)";
  const displayName = user?.user_metadata?.full_name || user?.email?.split("@")[0] || "";
  const initial = displayName[0]?.toUpperCase() || "?";
  const linearDesc = linearTest?.testing
    ? "Testing connection…"
    : linearTest?.ok
      ? "Connected — API reachable"
      : linearTest
        ? (linearTest.msg || "Connection error")
        : "Issue tracking + mobile crash reports";

  /* ── Onboarding mode: forced password change, no sidebar/nav ── */
  if (isOnboarding && onboardingCompleted === false) {
    return (
      <div className="flex min-h-[80vh] items-center justify-center p-5">
        <div className="w-full max-w-md space-y-8">
          <div className="text-center space-y-3">
            <div className="mx-auto flex h-14 w-14 items-center justify-center border border-a-accent/30 bg-a-accent-soft">
              <ShieldCheck size={24} className="text-a-accent" />
            </div>
            <h1 className="text-[26px] font-semibold tracking-tight text-a-text">Welcome to Meteoric</h1>
            <p className="text-sm text-a-text-muted leading-relaxed">
              This is your first login. Please set a new password to secure your account before continuing.
            </p>
          </div>

          <div className="border border-a-border bg-a-card shadow-a-card p-6 space-y-5 rounded-a-lg">
            <div className="flex items-center gap-2 text-a-text">
              <Lock size={15} />
              <h2 className="text-sm font-medium">Set New Password</h2>
            </div>

            <form onSubmit={handlePasswordSave} className="space-y-4">
              <div>
                <label htmlFor="onb-new-pw" className="block text-xs font-medium tracking-wider text-a-text-muted uppercase mb-1.5">
                  New Password
                </label>
                <div className="relative">
                  <input
                    id="onb-new-pw"
                    type={showPassword ? "text" : "password"}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    className="w-full border border-a-border bg-a-input-fill px-3.5 py-2.5 pr-16 text-sm text-a-text placeholder-a-text-faint transition-all focus:border-a-accent/30 outline-none rounded-a-md"
                    placeholder="Min. 6 characters"
                    minLength={6}
                    autoFocus
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-xs text-a-text-faint hover:text-a-text-muted px-2 py-1"
                  >
                    {showPassword ? "Hide" : "Show"}
                  </button>
                </div>
              </div>

              <div>
                <label htmlFor="onb-confirm-pw" className="block text-xs font-medium tracking-wider text-a-text-muted uppercase mb-1.5">
                  Confirm Password
                </label>
                <input
                  id="onb-confirm-pw"
                  type={showPassword ? "text" : "password"}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  className="w-full border border-a-border bg-a-input-fill px-3.5 py-2.5 text-sm text-a-text placeholder-a-text-faint transition-all focus:border-a-accent/30 outline-none rounded-a-md"
                  placeholder="Repeat new password"
                  minLength={6}
                />
                {newPassword && confirmPassword && newPassword !== confirmPassword && (
                  <p className="mt-1.5 text-xs text-a-red-text">Passwords do not match</p>
                )}
              </div>

              <button
                type="submit"
                disabled={!newPassword || !confirmPassword || saving}
                className="w-full flex items-center justify-center gap-2 bg-a-accent px-4 py-3 text-sm font-semibold text-a-on-accent transition-all hover:bg-a-navy-deep active:scale-[0.97] disabled:opacity-50"
              >
                {saving ? (
                  <div className="h-4 w-4 animate-spin rounded-full border-2 border-a-on-accent border-t-transparent" />
                ) : (
                  "Set Password & Continue"
                )}
              </button>
            </form>
          </div>

          <p className="text-center text-xs text-a-text-muted">
            You&apos;ll be redirected to the dashboard after setting your password.
          </p>
        </div>
      </div>
    );
  }

  /* ── Normal settings view ── */
  return (
    <div className="p-5 lg:p-8 max-w-2xl space-y-6">
      {/* ── Identity card ─────────────────────────────────────── */}
      <div className="flex items-center gap-4 border border-a-border bg-a-card shadow-a-card p-5 rounded-a-lg">
        <div
          className="flex h-12 w-12 shrink-0 items-center justify-center border text-lg font-bold"
          style={{
            color: roleColor,
            backgroundColor: `${roleColor}10`,
            borderColor: `${roleColor}40`,
          }}
        >
          {initial}
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-[15px] font-semibold text-a-text truncate">{displayName}</p>
          <p className="text-xs text-a-text-muted truncate">{user?.email}</p>
        </div>
        {role && (
          <span
            className="shrink-0 border px-2.5 py-1 text-[10px] font-semibold tracking-wider uppercase"
            style={{
              color: roleColor,
              backgroundColor: `${roleColor}10`,
              borderColor: `${roleColor}30`,
            }}
          >
            {role}
          </span>
        )}
      </div>

      {/* ── Account ───────────────────────────────────────────── */}
      <SectionHeader label="ACCOUNT" />
      <div className="border border-a-border bg-a-card shadow-a-card divide-y divide-a-border rounded-a-lg">
        <InfoRow label="Name" value={displayName} />
        <InfoRow label="Email" value={user?.email || ""} />
        <InfoRow label="Role" value={role?.toUpperCase() || "—"} valueColor={roleColor} />
      </div>
      <div className="flex justify-end">
        <button
          onClick={() => {
            setEditingProfile(!editingProfile);
            if (!editingProfile) setEditingPassword(false);
          }}
          className="flex items-center gap-1.5 px-3 py-1.5 text-[11px] font-semibold tracking-wide text-a-accent hover:text-a-text transition-colors"
        >
          {editingProfile ? <X size={13} /> : <Pencil size={13} />}
          {editingProfile ? "CANCEL" : "EDIT PROFILE"}
        </button>
      </div>

      {/* ── Edit profile (expandable) ─────────────────────────── */}
      <div
        className="overflow-hidden transition-all duration-300 ease-in-out"
        style={{ maxHeight: editingProfile ? "400px" : "0px", opacity: editingProfile ? 1 : 0 }}
      >
        <div className="border border-a-border bg-a-card shadow-a-card p-5 space-y-4 rounded-a-lg">
          <form onSubmit={handleProfileSave} className="space-y-4">
            <div>
              <label htmlFor="field-fullname" className="block text-[10px] font-semibold tracking-wider text-a-text-muted uppercase mb-1.5">
                Full Name
              </label>
              <input
                id="field-fullname"
                type="text"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="w-full border border-a-border bg-a-input-fill px-3.5 py-2.5 text-sm text-a-text placeholder-a-text-faint transition-all focus:border-a-accent/30 outline-none rounded-a-md"
                placeholder="Your name"
              />
            </div>
            <div>
              <label htmlFor="field-email" className="block text-[10px] font-semibold tracking-wider text-a-text-muted uppercase mb-1.5">
                Email
              </label>
              <input
                id="field-email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full border border-a-border bg-a-input-fill px-3.5 py-2.5 text-sm text-a-text placeholder-a-text-faint transition-all focus:border-a-accent/30 outline-none rounded-a-md"
                placeholder="you@example.com"
                required
              />
              {email !== user?.email && (
                <p className="mt-1.5 text-xs text-a-amber-text">A confirmation link will be sent to the new email address.</p>
              )}
            </div>
            <button
              type="submit"
              className="inline-flex items-center gap-2 bg-a-accent px-4 py-2.5 text-xs font-semibold text-a-on-accent transition-all hover:bg-a-navy-deep active:scale-[0.97]"
            >
              Save Profile
            </button>
          </form>
        </div>
      </div>

      {/* ── Security ──────────────────────────────────────────── */}
      <SectionHeader label="SECURITY" />
      <div className="border border-a-border bg-a-card shadow-a-card rounded-a-lg">
        <button
          onClick={() => {
            setEditingPassword(!editingPassword);
            if (!editingPassword) setEditingProfile(false);
          }}
          className="flex w-full items-center gap-3.5 p-4 text-left"
        >
          <div className="flex h-9 w-9 shrink-0 items-center justify-center border border-a-border bg-a-tint rounded-a-md">
            <Lock size={15} className="text-a-text-muted" />
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-sm font-medium text-a-text">Password</p>
            <p className="text-[11px] text-a-text-muted">Update your password</p>
          </div>
          <ChevronDown
            size={18}
            className={`shrink-0 text-a-text-faint transition-transform duration-200 ${editingPassword ? "rotate-180" : ""}`}
          />
        </button>

        <div
          className="overflow-hidden transition-all duration-300 ease-in-out"
          style={{ maxHeight: editingPassword ? "400px" : "0px", opacity: editingPassword ? 1 : 0 }}
        >
          <div className="border-t border-a-border px-5 pb-5 pt-4">
            <form onSubmit={handlePasswordSave} className="space-y-4">
              <div>
                <label htmlFor="field-new-password" className="block text-[10px] font-semibold tracking-wider text-a-text-muted uppercase mb-1.5">
                  New Password
                </label>
                <div className="relative">
                  <input
                    id="field-new-password"
                    type={showPassword ? "text" : "password"}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    className="w-full border border-a-border bg-a-input-fill px-3.5 py-2.5 pr-16 text-sm text-a-text placeholder-a-text-faint transition-all focus:border-a-accent/30 outline-none rounded-a-md"
                    placeholder="Min. 6 characters"
                    minLength={6}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-xs text-a-text-faint hover:text-a-text-muted px-2 py-1"
                  >
                    {showPassword ? "Hide" : "Show"}
                  </button>
                </div>
              </div>
              <div>
                <label htmlFor="field-confirm-password" className="block text-[10px] font-semibold tracking-wider text-a-text-muted uppercase mb-1.5">
                  Confirm Password
                </label>
                <input
                  id="field-confirm-password"
                  type={showPassword ? "text" : "password"}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  className="w-full border border-a-border bg-a-input-fill px-3.5 py-2.5 text-sm text-a-text placeholder-a-text-faint transition-all focus:border-a-accent/30 outline-none rounded-a-md"
                  placeholder="Repeat new password"
                  minLength={6}
                />
                {newPassword && confirmPassword && newPassword !== confirmPassword && (
                  <p className="mt-1.5 text-xs text-a-red-text">Passwords do not match</p>
                )}
              </div>
              <button
                type="submit"
                disabled={!newPassword || !confirmPassword || saving}
                className="inline-flex items-center gap-2 bg-a-accent px-4 py-2.5 text-xs font-semibold text-a-on-accent transition-all hover:bg-a-navy-deep active:scale-[0.97] disabled:opacity-50"
              >
                {saving ? (
                  <div className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-a-on-accent border-t-transparent" />
                ) : (
                  "Update Password"
                )}
              </button>
            </form>
          </div>
        </div>
      </div>

      {/* ── Signature ───────────────────────────────────────── */}
      <SectionHeader label="SIGNATURE" />
      <div className="border border-a-border bg-a-card shadow-a-card divide-y divide-a-border rounded-a-lg">
        <IntegrationRow
          icon={PenLine}
          name="Countersignature"
          desc="Stamped on contracts you countersign. Draw it in any project's E-signature panel or in the mobile app (More → My signature)."
          right={
            signatureSaved === null ? null : (
              <StatusPill
                text={signatureSaved ? "Uploaded" : "Not uploaded"}
                color={signatureSaved ? "var(--a-emerald)" : "var(--a-red)"}
              />
            )
          }
        />
        {signature && (
          <div className="flex items-center gap-4 px-5 py-4">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={signature.image}
              alt="Your saved countersignature"
              className="h-20 max-w-[260px] rounded-a-md border border-a-border bg-white object-contain p-2"
            />
            {signature.updatedAt && (
              <span className="text-xs text-a-text-muted">
                Saved {new Date(signature.updatedAt).toLocaleDateString()}
              </span>
            )}
          </div>
        )}
      </div>

      {/* ── Integrations ────────────────────────────────────── */}
      <SectionHeader label="INTEGRATIONS" />
      <div className="border border-a-border bg-a-card shadow-a-card divide-y divide-a-border rounded-a-lg">
        <IntegrationRow
          icon={ListTodo}
          name="Linear"
          desc={linearDesc}
          right={
            <>
              {linearTest?.ok && <StatusPill text="Connected" color="var(--a-emerald)" />}
              {linearTest && !linearTest.ok && !linearTest.testing && (
                <StatusPill text="Failed" color="var(--a-red)" />
              )}
              <button
                onClick={testLinearConnection}
                disabled={linearTest?.testing}
                className="shrink-0 border border-a-border px-3 py-1.5 text-[11px] font-semibold tracking-wide text-a-accent transition-colors hover:bg-a-pressed-fill disabled:opacity-50 rounded-a-md"
              >
                {linearTest?.testing ? "TESTING…" : "TEST CONNECTION"}
              </button>
            </>
          }
        />
        <IntegrationRow
          icon={BookOpen}
          name="Notion"
          desc="Docs & project wiki"
          right={<NotConnectedPill />}
        />
        <IntegrationRow
          icon={GitBranch}
          name="GitHub"
          desc="Repositories & deployments"
          right={<NotConnectedPill />}
        />
        <IntegrationRow
          icon={MessageSquare}
          name="Slack"
          desc="Team notifications"
          right={<NotConnectedPill />}
        />
      </div>

      {/* ── App info ──────────────────────────────────────────── */}
      <SectionHeader label="APP" />
      <div className="border border-a-border bg-a-card shadow-a-card divide-y divide-a-border rounded-a-lg">
        <InfoRow label="Platform" value="Web Admin" />
        <InfoRow label="Stack" value="Next.js + Supabase" />
      </div>
    </div>
  );
}

/* ── Sub-components ─────────────────────────────────────────── */

function SectionHeader({ label }: { label: string }) {
  return (
    <p className="text-[10px] font-semibold tracking-[0.12em] text-a-text-muted uppercase">
      {label}
    </p>
  );
}

function InfoRow({ label, value, valueColor }: { label: string; value: string; valueColor?: string }) {
  return (
    <div className="flex items-center justify-between px-5 py-3.5">
      <span className="text-[13px] text-a-text-muted">{label}</span>
      <span
        className="text-[13px] font-medium"
        style={{ color: valueColor || "var(--a-text)" }}
      >
        {value}
      </span>
    </div>
  );
}

function IntegrationRow({ icon: Icon, name, desc, right }: { icon: React.ComponentType<{ size?: number; className?: string }>; name: string; desc: string; right: React.ReactNode }) {
  return (
    <div className="flex items-center gap-3.5 p-4">
      <div className="flex h-9 w-9 shrink-0 items-center justify-center border border-a-border bg-a-tint rounded-a-md">
        <Icon size={15} className="text-a-text-muted" />
      </div>
      <div className="min-w-0 flex-1">
        <p className="text-sm font-medium text-a-text">{name}</p>
        <p className="text-[11px] text-a-text-muted truncate">{desc}</p>
      </div>
      <div className="flex shrink-0 items-center gap-2.5">{right}</div>
    </div>
  );
}

function StatusPill({ text, color }: { text: string; color: string }) {
  return (
    <span
      className="border px-2 py-1 text-[10px] font-semibold tracking-wider uppercase"
      style={{ color, backgroundColor: `${color}10`, borderColor: `${color}30` }}
    >
      {text}
    </span>
  );
}

function NotConnectedPill() {
  return (
    <span className="border border-a-border px-2 py-1 text-[10px] font-semibold tracking-wider text-a-text-muted uppercase rounded-a-md">
      Not connected
    </span>
  );
}
