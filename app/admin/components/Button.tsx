import { Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";
import type { ButtonHTMLAttributes, ComponentType } from "react";

type Variant = "primary" | "secondary" | "ghost" | "danger";

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  size?: "sm" | "md";
  icon?: ComponentType<{ size?: number | string; className?: string }>;
  loading?: boolean;
}

const variants: Record<Variant, string> = {
  primary: "bg-a-accent text-a-on-accent hover:bg-a-navy-deep",
  secondary: "border border-a-border bg-a-card text-a-text hover:bg-a-pressed-fill",
  ghost: "text-a-text-muted hover:bg-a-pressed-fill hover:text-a-text",
  danger: "bg-a-red text-a-on-accent hover:opacity-90",
};

export function Button({
  variant = "primary",
  size = "md",
  icon: Icon,
  loading,
  disabled,
  className,
  children,
  type = "button",
  ...props
}: ButtonProps) {
  return (
    <button
      type={type}
      disabled={disabled || loading}
      className={cn(
        "inline-flex items-center justify-center gap-2 rounded-a-md font-semibold whitespace-nowrap outline-none transition-colors",
        "focus-visible:ring-2 focus-visible:ring-a-accent/30 disabled:pointer-events-none disabled:opacity-50",
        size === "sm" ? "h-8 px-3 text-xs" : "h-10 px-4 text-sm",
        variants[variant],
        className,
      )}
      {...props}
    >
      {loading ? (
        <Loader2 size={14} className="animate-spin" aria-hidden="true" />
      ) : Icon ? (
        <Icon size={14} />
      ) : null}
      {children}
    </button>
  );
}
