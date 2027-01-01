"use client";

import type { ComponentType, MouseEventHandler } from "react";

interface IconButtonProps {
  onClick?: MouseEventHandler<HTMLButtonElement>;
  icon: ComponentType<{ size?: number | string }>;
  label?: string;
  className?: string;
  disabled?: boolean;
}

export function IconButton({
  onClick,
  icon: Icon,
  label,
  className,
  disabled,
}: IconButtonProps) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      className={`grid h-10 w-10 place-items-center rounded-full text-a-text-muted transition-colors hover:bg-a-overlay hover:text-a-text disabled:opacity-30 disabled:pointer-events-none ${className || ""}`}
      aria-label={label}
      title={label}
    >
      <Icon size={17} />
    </button>
  );
}
