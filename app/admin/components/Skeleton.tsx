import { cn } from "@/lib/utils";

export function Skeleton({ className }: { className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={cn(
        "animate-pulse rounded-a-sm bg-gradient-to-r from-a-shimmer-base via-a-shimmer-highlight to-a-shimmer-base",
        className,
      )}
    />
  );
}
