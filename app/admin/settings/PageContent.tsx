"use client";

import { useState, useEffect, useCallback, type ReactNode } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useUserRole } from "@/lib/hooks/useUserRole";
import { createClient } from "@/lib/supabase/client";
import { onboardUserComplete } from "../actions";
import { ourSignaturePreview } from "../projects/contract-actions";
import { formatShort } from "@/lib/supabase/admin";
import { cn } from "@/lib/utils";
import { Button } from "../components/Button";
import { Labelled, lineClass } from "../components/FormField";
import { Modal } from "../components/Modal";
import { PageHeader } from "../components/PageHeader";
import { Crest } from "../components/Crest";
import { useToast } from "../components/ToastContext";

export default function PageContent() {
  const toast = useToast();
  const router = useRouter();
  const searchParams = useSearchParams();
  const isOnboarding = searchParams.get("onboarding") === "1";
  const { user, role, onboardingCompleted } = useUserRole();

  const [fullName, setFullName] = useState(
    user?.user_metadata?.full_name || user?.email?.split("@")[0] || "",
  );
  const [email, setEmail] = useState(user?.email || "");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [saving, setSaving] = useState(false);

  // undefined = still checking, null = nothing saved.
  const [signature, setSignature] = useState<
    { image: string; updatedAt: string | null } | null | undefined
  >(undefined);

  useEffect(() => {
    void ourSignaturePreview()
      .then((r) => setSignature(r))
      .catch(() => setSignature(undefined));
  }, []);

  const [editingProfile, setEditingProfile] = useState(false);
  const [editingPassword, setEditingPassword] = useState(false);
  const [linearTest, setLinearTest] = useState<{
    testing?: boolean;
    ok?: boolean;
    msg?: string;
  } | null>(null);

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
      const updates: { data: { full_name: string }; email?: string } = {
        data: { full_name: fullName },
      };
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
    if (!supabase) {
      setSaving(false);
      return;
    }
    try {
      const { error } = await supabase.auth.updateUser({
        password: newPassword,
      });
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
      setLinearTest({
        ok: false,
        msg: (err as Error).message || "Test failed",
      });
      toast((err as Error).message || "Linear connection failed", "error");
    }
  }

  const displayName =
    user?.user_metadata?.full_name || user?.email?.split("@")[0] || "";
  const mismatch =
    !!newPassword && !!confirmPassword && newPassword !== confirmPassword;

  const passwordFields = (
    <div className="space-y-6">
      <div className="relative">
        <Labelled label="New password">
          <input
            type={showPassword ? "text" : "password"}
            autoComplete="new-password"
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            placeholder="6 letters or more"
            minLength={6}
            className={cn(lineClass, "pr-16")}
          />
        </Labelled>
        <button
          type="button"
          onClick={() => setShowPassword(!showPassword)}
          className="absolute bottom-0 right-0 h-11 px-2 text-sm text-a-text-muted hover:text-a-text"
        >
          {showPassword ? "Hide" : "Show"}
        </button>
      </div>
      <div>
        <Labelled label="The same password again">
          <input
            type={showPassword ? "text" : "password"}
            autoComplete="new-password"
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            minLength={6}
            aria-invalid={mismatch}
            className={lineClass}
          />
        </Labelled>
        {mismatch && (
          <p role="alert" className="mt-2 text-sm text-a-red-text">
            The two passwords are different.
          </p>
        )}
      </div>
    </div>
  );
  const passwordReady = !!newPassword && !!confirmPassword && !mismatch;

  /* First sign-in: a new password before anything else. */
  if (isOnboarding && onboardingCompleted === false) {
    return (
      <div className="grid min-h-[80dvh] place-items-center p-5">
        <form onSubmit={handlePasswordSave} className="w-full max-w-[420px]">
          <Crest className="mb-7 w-14" />
          <h1 className="text-balance text-[42px] leading-none">
            Choose your own password
          </h1>
          <p className="mb-9 mt-3 text-a-text-muted">
            The one in your email works only once.
          </p>
          {passwordFields}
          <Button
            type="submit"
            loading={saving}
            disabled={!passwordReady}
            className="mt-9 w-full"
          >
            Save and continue
          </Button>
        </form>
      </div>
    );
  }

  return (
    <div className="p-5 lg:px-11 lg:py-8">
      <PageHeader title="Settings" />
      <div className="max-w-[760px]">
        <Row
          title={displayName}
          note={[user?.email, role && plainRole(role)]
            .filter(Boolean)
            .join(", ")}
          end={
            <Button variant="secondary" onClick={() => setEditingProfile(true)}>
              Edit
            </Button>
          }
        />
        <Row
          title="Password"
          note="Use one you do not use anywhere else."
          end={
            <Button
              variant="secondary"
              onClick={() => setEditingPassword(true)}
            >
              Change
            </Button>
          }
        />
        <Row
          title="Your signature"
          note={
            signature === undefined
              ? "Checking"
              : signature
                ? `Put on contracts you sign back. Saved ${formatShort(signature.updatedAt)}.`
                : "Not saved yet. Draw it in any project, under Signature."
          }
          end={
            signature && (
              /* eslint-disable-next-line @next/next/no-img-element */
              <img
                src={signature.image}
                alt="Your saved signature"
                className="h-16 max-w-[180px] rounded-a-md bg-a-accent object-contain p-2"
              />
            )
          }
        />
        <Row
          title="Linear"
          note={
            linearTest?.ok
              ? "Connected"
              : linearTest && !linearTest.testing
                ? linearTest.msg || "Not working"
                : "Tasks, and crash reports from the phone app"
          }
          end={
            <Button
              variant="secondary"
              loading={linearTest?.testing}
              onClick={testLinearConnection}
            >
              Test
            </Button>
          }
        />
      </div>

      <Modal
        open={editingProfile}
        onClose={() => setEditingProfile(false)}
        title="Your details"
        footer={
          <Button type="submit" form="profile">
            Save
          </Button>
        }
      >
        <form id="profile" onSubmit={handleProfileSave} className="space-y-6">
          <Labelled label="Name">
            <input
              autoComplete="name"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className={lineClass}
            />
          </Labelled>
          <Labelled label="Email">
            <input
              type="email"
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              className={lineClass}
            />
          </Labelled>
          {email !== user?.email && (
            <p className="text-sm text-a-amber-text">
              We send a link to the new address. It changes when you open it.
            </p>
          )}
        </form>
      </Modal>

      <Modal
        open={editingPassword}
        onClose={() => setEditingPassword(false)}
        title="Change password"
        footer={
          <Button
            type="submit"
            form="password"
            loading={saving}
            disabled={!passwordReady}
          >
            Save password
          </Button>
        }
      >
        <form id="password" onSubmit={handlePasswordSave}>
          {passwordFields}
        </form>
      </Modal>
    </div>
  );
}

const plainRole = (role: string) =>
  role.charAt(0).toUpperCase() + role.slice(1);

function Row({
  title,
  note,
  end,
}: {
  title: string;
  note: string;
  end?: ReactNode;
}) {
  return (
    <section className="flex min-h-[92px] items-center justify-between gap-6 border-b border-a-border py-5 last:border-0">
      <div className="min-w-0">
        <h2 className="truncate text-xl">{title}</h2>
        <p className="mt-0.5 break-words text-a-text-muted">{note}</p>
      </div>
      <div className="shrink-0">{end}</div>
    </section>
  );
}
