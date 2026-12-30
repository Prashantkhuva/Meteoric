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
    <div className="review-invite">
      <p>Worked with us?</p>
      <button
        type="button"
        className="btn-brand btn-large"
        onClick={() => {
          setLoaded(true);
          setOpen(true);
        }}
      >
        Leave a review
      </button>
      {loaded && <ReviewFormModal open={open} onClose={close} />}
    </div>
  );
}
