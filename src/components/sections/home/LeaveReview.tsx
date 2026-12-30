"use client";

import { useCallback, useState } from "react";
import dynamic from "next/dynamic";

const ReviewFormModal = dynamic(
  () => import("@/components/sections/ReviewFormModal"),
  { ssr: false },
);

export default function LeaveReview() {
  const [open, setOpen] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const close = useCallback(() => setOpen(false), []);

  return (
    <p className="home-leave-review">
      Worked with us?{" "}
      <button
        type="button"
        onClick={() => {
          setLoaded(true);
          setOpen(true);
        }}
      >
        Leave a review
      </button>
      {loaded && <ReviewFormModal open={open} onClose={close} />}
    </p>
  );
}
