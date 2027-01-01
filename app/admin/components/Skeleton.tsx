import { cn } from "@/lib/utils";

export function Skeleton({
  className,
  style,
}: {
  className?: string;
  style?: React.CSSProperties;
}) {
  return (
    <div
      aria-hidden="true"
      className={cn("ad-shimmer rounded-a-md", className)}
      style={style}
    />
  );
}

/** A list page while it loads: title, filters, rows. */
export function ListSkeleton({ label = "Loading" }: { label?: string }) {
  return (
    <div className="p-5 lg:px-11 lg:py-8" role="status" aria-label={label}>
      <div className="mb-8 flex items-center justify-between gap-4">
        <Skeleton className="h-11 w-52" />
        <Skeleton className="h-11 w-32 rounded-full" />
      </div>
      <div className="mb-7 flex gap-2">
        {[64, 92, 104, 88].map((w) => (
          <Skeleton
            key={w}
            className="h-10 rounded-full"
            style={{ width: w }}
          />
        ))}
      </div>
      {[0, 1, 2, 3, 4, 5].map((i) => (
        <div
          key={i}
          className="flex items-center gap-4 border-t border-a-border py-4"
        >
          <Skeleton className="h-10 w-10 shrink-0" />
          <Skeleton className="h-5 w-2/5" />
          <Skeleton className="ml-auto h-5 w-20" />
        </div>
      ))}
    </div>
  );
}

export function HomeSkeleton() {
  return (
    <div role="status" aria-label="Loading">
      <Skeleton className="mb-8 h-12 w-72 max-w-full" />
      <div className="grid gap-10 lg:grid-cols-[1.22fr_.78fr] lg:gap-16">
        <Skeleton className="aspect-[2/1] w-full max-w-[600px] justify-self-center rounded-[300px_300px_24px_24px]" />
        <div className="grid gap-2.5">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-24 rounded-[26px]" />
          ))}
        </div>
      </div>
      <div className="mt-12 grid gap-10 lg:grid-cols-3">
        {[0, 1, 2].map((i) => (
          <div key={i} className="grid gap-3.5">
            <Skeleton className="h-5 w-28" />
            <Skeleton className="h-12" />
            <Skeleton className="h-12" />
          </div>
        ))}
      </div>
    </div>
  );
}
