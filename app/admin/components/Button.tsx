import { Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";
import type { ComponentPropsWithRef, ComponentType } from "react";

type Variant = "primary" | "secondary" | "ghost" | "danger";

interface ButtonProps extends ComponentPropsWithRef<"button"> {
  variant?: Variant;
  size?: "sm" | "md";
  icon?: ComponentType<{ size?: number | string; className?: string }>;
  loading?: boolean;
}

const variants: Record<Variant, string> = {
  primary: "bg-a-accent text-a-on-accent hover:bg-a-navy-deep",
  secondary:
    "bg-a-overlay text-a-text hover:bg-[color-mix(in_srgb,var(--a-overlay),var(--a-accent)_8%)]",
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
        "inline-flex items-center justify-center gap-2 rounded-full font-medium whitespace-nowrap transition-[background-color,color,opacity,scale] active:scale-[0.97]",
        "disabled:pointer-events-none disabled:opacity-50",
        size === "sm" ? "h-9 px-4 text-sm" : "h-11 px-5 text-[15px]",
        variants[variant],
        className,
      )}
      {...props}
    >
      {loading ? (
        <Loader2 size={16} className="animate-spin" aria-hidden="true" />
      ) : Icon ? (
        <Icon size={17} />
      ) : null}
      {children}
    </button>
  );
}
