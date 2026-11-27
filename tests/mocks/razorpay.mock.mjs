// Mock of the Razorpay client wrapper. Returns whatever the test put on globalThis.__mock.
export async function fetchRazorpayOrder(orderId) {
  const m = globalThis.__mock;
  m.fetchedOrders.push(orderId);
  if (m.razorpayDown) throw new Error("razorpay unreachable");
  return m.order;
}

export async function fetchRazorpayPayment(paymentId) {
  const m = globalThis.__mock;
  m.fetchedPayments.push(paymentId);
  if (m.razorpayDown) throw new Error("razorpay unreachable");
  return m.payment;
}

export function isRazorpayConfigured() {
  return true;
}
