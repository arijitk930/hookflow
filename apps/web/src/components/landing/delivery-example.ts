export const example = {
  eventId: "evt_demo_1042",
  type: "order.created",
  orderId: "ord_1042",
  amount: 4900,
  endpoints: ["Orders", "Billing", "Notifications"],
} as const;

export type DeliveryPhase = "accepted" | "sending" | "retrying" | "delivered";
