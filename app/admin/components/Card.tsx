import { cn } from "@/lib/utils";
import type { HTMLAttributes } from "react";

interface CardProps extends HTMLAttributes<HTMLDivElement> {
  padded?: boolean;
}

export function Card({ padded = true, className, ...props }: CardProps) {
  return (
    <div
      className={cn(
        "rounded-a-lg border border-a-border bg-a-card shadow-a-card",
        padded && "p-5",
        className,
      )}
      {...props}
    />
  );
}
