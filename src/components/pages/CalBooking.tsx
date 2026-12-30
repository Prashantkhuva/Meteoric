"use client";

import { useEffect } from "react";
import Cal, { getCalApi } from "@calcom/embed-react";
import { registerCalBookingSuccess, trackEvent } from "@/lib/analytics/gtag";

/** The Cal.com calendar on the booking page. */
export default function CalBooking() {
  useEffect(() => {
    (async function () {
      const cal = await getCalApi({ namespace: "let-s-build" });
      cal("ui", {
        hideEventTypeDetails: true,
        layout: "month_view",
        theme: "light",
      });
      registerCalBookingSuccess(() => {
        cal("on", {
          action: "bookingSuccessfulV2",
          callback: () =>
            trackEvent("booking_success", {
              page_location: window.location.href,
            }),
        });
      });
    })();
  }, []);

  return (
    <div className="h-[750px] overflow-hidden rounded-[28px] bg-fog">
      <Cal
        namespace="let-s-build"
        calLink="prashantkhuva/let-s-build"
        style={{ width: "100%", height: "100%", overflow: "scroll" }}
        config={{
          theme: "light",
          layout: "month_view",
          useSlotsViewOnSmallScreen: "true",
        }}
      />
    </div>
  );
}
