import { CREST_BAND, CREST_TOP } from "@/components/sections/logo-paths";

export function Crest({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 20 256 200"
      fill="currentColor"
      aria-hidden="true"
      className={className}
    >
      <path d={CREST_TOP} />
      <path d={CREST_BAND} />
    </svg>
  );
}
