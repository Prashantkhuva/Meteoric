"use client";

import { useEffect, useRef } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";

/** Runs `open` when the address carries ?new=1, then drops it, so Create works again on the same page. */
export function useOpenOnNew(open: () => void) {
  const params = useSearchParams();
  const pathname = usePathname();
  const router = useRouter();
  const openRef = useRef(open);
  useEffect(() => {
    openRef.current = open;
  });
  useEffect(() => {
    if (params.get("new") !== "1") return;
    openRef.current();
    const rest = new URLSearchParams(params);
    rest.delete("new");
    const query = rest.toString();
    router.replace(query ? `${pathname}?${query}` : pathname, {
      scroll: false,
    });
  }, [params, pathname, router]);
}
