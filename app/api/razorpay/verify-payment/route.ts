import { NextResponse } from "next/server";
import { verifyRazorpayPayment, isRazorpayConfigured } from "@/lib/razorpay";
import { settleRazorpayPayment } from "@/lib/razorpay-settle";
import type { NextRequest } from "next/server";

export async function POST(request: NextRequest): Promise<Response> {
  if (!isRazorpayConfigured()) {
    return NextResponse.json({ error: "Payment not configured" }, { status: 500 });
  }

  let body;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }

  const { razorpay_order_id, razorpay_payment_id, razorpay_signature } = body || {};

  if (
    typeof razorpay_order_id !== "string" ||
    typeof razorpay_payment_id !== "string" ||
    typeof razorpay_signature !== "string" ||
    !razorpay_order_id ||
    !razorpay_payment_id ||
    !razorpay_signature
  ) {
    return NextResponse.json({ error: "Missing payment details" }, { status: 400 });
  }

  const isValid = verifyRazorpayPayment({
    order_id: razorpay_order_id,
    payment_id: razorpay_payment_id,
    signature: razorpay_signature,
  });

  if (!isValid) {
    return NextResponse.json({ error: "Payment verification failed" }, { status: 400 });
  }

  // Any `invoice_id` in the body is ignored on purpose: the invoice comes from
  // the Razorpay order our server created, never from the caller.
  try {
    const outcome = await settleRazorpayPayment(razorpay_order_id, razorpay_payment_id);
    if (outcome === "needs_review") {
      return NextResponse.json(
        { success: false, error: "Payment received but could not be matched automatically. We will confirm shortly." },
        { status: 409 },
      );
    }
    // "not_captured": signature is valid, the webhook finishes it once captured.
    return NextResponse.json({ success: true, settled: outcome === "paid" || outcome === "already_paid" });
  } catch (err) {
    console.error("[razorpay:verify] settle failed:", (err as Error).message);
    return NextResponse.json({ error: "Could not confirm payment yet. The webhook will retry." }, { status: 500 });
  }
}
