"use client";

import { Button } from "./components/Button";
import { Crest } from "./components/Crest";

interface ErrorProps {
  error: Error & { digest?: string };
  reset: () => void;
}

export default function Error({ error, reset }: ErrorProps) {
  return (
    <div
      role="alert"
      className="flex min-h-[60vh] flex-col items-center justify-center p-8 text-center"
    >
      <Crest className="mb-5 w-[86px] text-[#2a2a2a]" />
      <h1 className="text-[26px]">This page could not load</h1>
      <p className="mt-2 max-w-md break-words text-sm text-a-text-muted">
        {error.message || "An unexpected error occurred"}
      </p>
      {error.digest && (
        <p className="mt-1 text-xs text-a-text-faint">Code {error.digest}</p>
      )}
      <Button onClick={reset} className="mt-5">
        Try again
      </Button>
    </div>
  );
}
