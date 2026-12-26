"use client";

interface ErrorProps {
  error: Error & { digest?: string };
  reset: () => void;
}

export default function Error({ error, reset }: ErrorProps) {
  return (
    <div className="flex flex-col items-center justify-center min-h-[60vh] gap-4 p-8">
      <p className="text-a-red-text text-sm font-mono max-w-xl text-center break-words">
        {error.message || "An unexpected error occurred"}
      </p>
      <p className="text-xs text-a-text-muted font-mono">
        Digest: {error.digest}
      </p>
      <button
        onClick={reset}
        className="rounded-a-md border border-a-border bg-a-card px-4 py-2 text-sm text-a-text-muted shadow-a-card transition-colors hover:text-a-text"
      >
        Try again
      </button>
    </div>
  );
}
