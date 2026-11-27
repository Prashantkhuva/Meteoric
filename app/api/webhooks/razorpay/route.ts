import { NextResponse } from "next/server";
import { verifyRazorpayWebhook, isRazorpayConfigured } from "@/lib/razorpay";
import { settleRazorpayPayment } from "@/lib/razorpay-settle";
import type { NextRequest } from "next/server";

function ack() {
  return NextResponse.json({ received: true });
}

export async function POST(request: NextRequest): Promise<Response> {
  if (!isRazorpayConfigured()) {
    return NextResponse.json({ error: "Payment not configured" }, { status: 500 });
  }

  const raw = await request.text();
  const signature = request.headers.get("x-razorpay-signature");

  if (!verifyRazorpayWebhook(raw, signature)) {
    return NextResponse.json({ error: "Invalid signature" }, { status: 401 });
  }

  let event;
  try {
    event = JSON.parse(raw);
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  if (event?.event !== "payment.captured") {
    return ack();
  }

  const payment = event?.payload?.payment?.entity;
  const orderId = payment?.order_id;
  if (!orderId || !payment?.id) return ack();

  try {
    // Order/payment/invoice/amount are re-fetched and checked server-side;
    // the event body only tells us which ids to look up. Duplicates are no-ops.
    await settleRazorpayPayment(orderId, payment.id);
    return ack();
  } catch (err) {
    // 5xx makes Razorpay retry — transient failures get a second chance.
    console.error("[razorpay:webhook] processing failed:", (err as Error).message);
    return NextResponse.json({ error: "Processing failed" }, { status: 500 });
  }
}
