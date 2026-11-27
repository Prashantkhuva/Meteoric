// Mock notifications module: records calls, sends no push and no external message.
export const NOTIFICATION_TYPES = {
  PAYMENT_RECEIVED: "payment_received",
  LEAD_FOLLOW_UP: "lead_follow_up",
};

export async function createNotification(args) {
  globalThis.__mock.notifs.push(args);
  return true;
}
