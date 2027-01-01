"use client";

import { useState, useEffect, useRef, useCallback, useMemo } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { getRecipients, sendCustomEmailAction } from "../actions";
import { RichEditor } from "../components/RichEditor";
import { useToast } from "../components/ToastContext";
import { useShortcuts } from "@/hooks/useShortcuts";
import { cn } from "@/lib/utils";
import { Button } from "../components/Button";
import { Labelled, lineClass } from "../components/FormField";
import { PageHeader } from "../components/PageHeader";
import { FilterChip } from "../components/Toolbar";
import { EASE } from "../components/motion";
import { Send, Paperclip, X } from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";

const SENDER_OPTIONS = [
  { value: "contact", label: "Contact", email: "contact@withmeteoric.com" },
  { value: "admin", label: "Admin", email: "admin@withmeteoric.com" },
  { value: "billing", label: "Billing", email: "billing@withmeteoric.com" },
  { value: "support", label: "Support", email: "support@withmeteoric.com" },
];

const MAX_FILES = 5;
const MAX_FILE_SIZE = 10 * 1024 * 1024;

interface RecipientRow {
  id: number | string;
  name: string | null;
  email: string;
  type: string;
}

export default function ComposePageContent() {
  const router = useRouter();
  const addToast = useToast();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [from, setFrom] = useState("contact");
  const [to, setTo] = useState<string[]>([]);
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [files, setFiles] = useState<File[]>([]);
  const [sending, setSending] = useState(false);

  const [recipients, setRecipients] = useState<RecipientRow[]>([]);
  const [search, setSearch] = useState("");
  const [showDropdown, setShowDropdown] = useState(false);
  const [dropdownFilter, setDropdownFilter] = useState("all");
  const dropdownRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    getRecipients().then((rawRes) => {
      const res = rawRes as { data?: RecipientRow[] };
      if (res.data) setRecipients(res.data);
    });
  }, []);

  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (
        dropdownRef.current &&
        !dropdownRef.current.contains(e.target as Node)
      ) {
        setShowDropdown(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const filteredRecipients = recipients.filter((r) => {
    if (to.includes(r.email)) return false;
    const matchSearch =
      !search ||
      r.name?.toLowerCase().includes(search.toLowerCase()) ||
      r.email.toLowerCase().includes(search.toLowerCase());
    const matchType = dropdownFilter === "all" || r.type === dropdownFilter;
    return matchSearch && matchType;
  });

  const addRecipient = useCallback((email: string) => {
    setTo((prev) => (prev.includes(email) ? prev : [...prev, email]));
    setSearch("");
    setShowDropdown(false);
  }, []);

  const addCustomEmail = useCallback(() => {
    const trimmed = search.trim();
    if (trimmed && trimmed.includes("@") && !to.includes(trimmed)) {
      setTo((prev) => [...prev, trimmed]);
      setSearch("");
      setShowDropdown(false);
    }
  }, [search, to]);

  const removeRecipient = useCallback((email: string) => {
    setTo((prev) => prev.filter((e) => e !== email));
  }, []);

  const handleFiles = useCallback(
    (newFiles: FileList) => {
      const incoming = Array.from(newFiles);
      setFiles((prev) => {
        const remaining = MAX_FILES - prev.length;
        const tooLarge = incoming.filter((f) => f.size > MAX_FILE_SIZE);
        const allowed = incoming
          .filter((f) => f.size <= MAX_FILE_SIZE)
          .slice(0, remaining);
        if (prev.length >= MAX_FILES) {
          addToast(`Max ${MAX_FILES} files allowed`, "error");
        } else if (tooLarge.length > 0) {
          addToast(
            `${tooLarge[0].name} exceeds the ${Math.round(MAX_FILE_SIZE / (1024 * 1024))}MB limit`,
            "error",
          );
        }
        return [...prev, ...allowed];
      });
    },
    [addToast],
  );

  const removeFile = useCallback((index: number) => {
    setFiles((prev) => prev.filter((_, i) => i !== index));
  }, []);

  const handleSend = useCallback(async () => {
    if (!to.length || !subject.trim() || !body.trim()) return;

    setSending(true);
    const uploadedPaths = [];
    let sendFailed = false;
    try {
      const supabase = createClient()!;
      const uploadedFiles = [];

      for (const f of files) {
        const path = `attachments/${Date.now()}-${f.name}`;
        const { data, error } = await supabase.storage
          .from("email-attachments")
          .upload(path, f, {
            contentType: f.type || "application/octet-stream",
          });
        if (error)
          throw new Error(`${f.name} did not upload, so nothing was sent.`);
        uploadedPaths.push(data.path);
        uploadedFiles.push({ name: f.name, size: f.size, path: data.path });
      }

      const result = await sendCustomEmailAction({
        from,
        to: JSON.stringify(to),
        subject: subject.trim(),
        body,
        files: JSON.stringify(uploadedFiles),
      });

      if (result.error) {
        sendFailed = true;
        addToast(result.error, "error");
      } else {
        addToast("Email sent successfully", "success");
        router.push("/admin/sent-emails");
      }
    } catch (err) {
      sendFailed = true;
      addToast((err as Error).message || "Failed to send", "error");
    } finally {
      if (sendFailed && uploadedPaths.length > 0) {
        try {
          const supabase = createClient()!;
          await supabase.storage
            .from("email-attachments")
            .remove(uploadedPaths);
        } catch {
          /* cleanup is best-effort */
        }
      }
      setSending(false);
    }
  }, [from, to, subject, body, files, addToast, router]);

  const canSend = to.length > 0 && subject.trim() && body.trim() && !sending;

  useShortcuts(
    useMemo(
      () => ({
        "mod+Enter": () => {
          if (canSend) handleSend();
        },
      }),
      [canSend, handleSend],
    ),
  );

  return (
    <div className="p-5 lg:px-11 lg:py-8">
      <PageHeader
        title="Write an email"
        actions={
          <Button
            icon={Send}
            loading={sending}
            disabled={!canSend}
            onClick={handleSend}
          >
            {sending ? "Sending" : "Send email"}
          </Button>
        }
      />
      <div className="max-w-[860px] space-y-7">
        <Labelled label="From">
          <select
            value={from}
            onChange={(e) => setFrom(e.target.value)}
            className={lineClass}
          >
            {SENDER_OPTIONS.map((o) => (
              <option key={o.value} value={o.value}>
                {o.email}
              </option>
            ))}
          </select>
        </Labelled>

        <div className="relative" ref={dropdownRef}>
          <label htmlFor="to" className="text-sm text-a-text-muted">
            To
          </label>
          <div className="flex flex-wrap items-center gap-2 border-b border-a-border py-1.5 transition-colors focus-within:border-a-accent">
            {to.map((email) => (
              <span
                key={email}
                className="inline-flex h-9 max-w-full items-center rounded-full bg-a-overlay pl-3.5 text-sm"
              >
                <span className="truncate">{email}</span>
                <button
                  type="button"
                  onClick={() => removeRecipient(email)}
                  aria-label={`Remove ${email}`}
                  className="grid h-9 w-9 shrink-0 place-items-center rounded-full text-a-text-muted hover:text-a-text"
                >
                  <X size={15} />
                </button>
              </span>
            ))}
            <input
              id="to"
              type="text"
              autoComplete="off"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setShowDropdown(true);
              }}
              onFocus={() => setShowDropdown(true)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  if (filteredRecipients.length > 0) {
                    addRecipient(filteredRecipients[0].email);
                  } else {
                    addCustomEmail();
                  }
                }
                if (e.key === "Escape") setShowDropdown(false);
              }}
              placeholder={to.length ? "Add more" : "A name or an email"}
              className="ad-bare min-h-9 min-w-[160px] flex-1 bg-transparent text-lg outline-none placeholder:text-a-text-faint"
            />
          </div>

          <AnimatePresence>
            {showDropdown && (search || filteredRecipients.length > 0) && (
              <motion.div
                initial={{ opacity: 0, y: -8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                transition={{ duration: 0.25, ease: EASE }}
                className="absolute z-50 mt-2 w-full overflow-hidden rounded-[24px] bg-a-overlay p-2 shadow-a-float"
              >
                <div className="flex gap-1 p-1.5">
                  {(["all", "lead", "client"] as const).map((t) => (
                    <FilterChip
                      key={t}
                      active={dropdownFilter === t}
                      onClick={() => setDropdownFilter(t)}
                    >
                      {{ all: "All", lead: "Leads", client: "Clients" }[t]}
                    </FilterChip>
                  ))}
                </div>
                <div className="max-h-[280px] overflow-y-auto">
                  {filteredRecipients.map((p) => (
                    <button
                      key={`${p.type}-${p.id}`}
                      type="button"
                      onClick={() => addRecipient(p.email)}
                      className="flex min-h-[56px] w-full items-center gap-3.5 rounded-[18px] px-3 text-left hover:bg-a-pressed-fill"
                    >
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-medium">
                          {p.name || p.email}
                        </span>
                        <span className="block truncate text-sm text-a-text-muted">
                          {p.email}
                        </span>
                      </span>
                      <span className="text-sm text-a-text-muted">
                        {p.type === "lead" ? "Lead" : "Client"}
                      </span>
                    </button>
                  ))}
                  {filteredRecipients.length === 0 &&
                    (search.includes("@") ? (
                      <button
                        type="button"
                        onClick={addCustomEmail}
                        className="min-h-[56px] w-full truncate rounded-[18px] px-3 text-left font-medium hover:bg-a-pressed-fill"
                      >
                        Send to {search}
                      </button>
                    ) : (
                      <p className="px-3 py-4 text-sm text-a-text-muted">
                        Nobody by that name. Type a full email to use it.
                      </p>
                    ))}
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        <Labelled label="Subject">
          <input
            type="text"
            value={subject}
            onChange={(e) => setSubject(e.target.value)}
            className={cn(
              lineClass,
              "text-[26px] font-light tracking-[-0.03em]",
            )}
          />
        </Labelled>

        <div>
          <p className="mb-2 text-sm text-a-text-muted">Message</p>
          <RichEditor
            content={body}
            onChange={setBody}
            placeholder="Write your email"
            outputFormat="html"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {files.map((file, i) => (
            <span
              key={`${file.name}-${i}`}
              className="inline-flex h-11 max-w-full items-center gap-2 rounded-full bg-a-card pl-4 text-sm"
            >
              <Paperclip size={15} className="shrink-0 text-a-text-muted" />
              <span className="truncate">{file.name}</span>
              <span className="shrink-0 text-a-text-muted">
                {file.size > 1024 * 1024
                  ? `${(file.size / (1024 * 1024)).toFixed(1)} MB`
                  : `${(file.size / 1024).toFixed(0)} KB`}
              </span>
              <button
                type="button"
                onClick={() => removeFile(i)}
                aria-label={`Remove ${file.name}`}
                className="grid h-11 w-11 shrink-0 place-items-center rounded-full text-a-text-muted hover:text-a-red-text"
              >
                <X size={15} />
              </button>
            </span>
          ))}
          {files.length < MAX_FILES && (
            <Button
              variant="secondary"
              icon={Paperclip}
              onClick={() => fileInputRef.current?.click()}
            >
              Add files
            </Button>
          )}
          <span className="text-sm text-a-text-faint">
            Up to {MAX_FILES} files, 10 MB each
          </span>
          <input
            ref={fileInputRef}
            type="file"
            multiple
            className="hidden"
            onChange={(e) => {
              handleFiles(e.target.files!);
              e.target.value = "";
            }}
          />
        </div>
      </div>
    </div>
  );
}
