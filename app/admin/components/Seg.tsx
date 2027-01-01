"use client";

/** A switch between a few views. */
export function Seg<T extends string>({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: readonly T[];
  value: T;
  onChange: (value: T) => void;
}) {
  return (
    <div
      role="group"
      aria-label={label}
      className="inline-flex rounded-full bg-a-card p-1"
    >
      {options.map((o) => (
        <button
          key={o}
          type="button"
          aria-pressed={o === value}
          onClick={() => onChange(o)}
          className="h-[38px] rounded-full px-4 text-sm font-medium whitespace-nowrap text-a-text-muted transition-colors hover:text-a-text aria-pressed:bg-a-accent aria-pressed:text-a-on-accent"
        >
          {o}
        </button>
      ))}
    </div>
  );
}
