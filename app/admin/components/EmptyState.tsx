import type { ReactNode } from "react";
import { Crest } from "./Crest";

interface EmptyStateProps {
  title: string;
  hint?: string;
  action?: ReactNode;
}

export function EmptyState({ title, hint, action }: EmptyStateProps) {
  return (
    <div className="flex flex-col items-center px-5 py-20 text-center">
      <Crest className="mb-5 w-[86px] text-a-overlay" />
      <p className="text-[26px] font-light leading-tight tracking-[-0.035em]">
        {title}
      </p>
      {hint && (
        <p className="mt-2 max-w-[42ch] text-sm text-a-text-muted">{hint}</p>
      )}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}
