/** Database rows for worker tests. */
import { randomUUID } from "node:crypto";
import { prisma, type DeliveryStatus } from "@hookflow/db";
import { encryptSecret } from "@hookflow/security";

export const TEST_KEY = "ab".repeat(32);

export interface DeliveryState {
  status?: DeliveryStatus;
  attemptCount?: number;
  nextAttemptAt?: Date;
  claimedAt?: Date;
}

export interface EndpointState {
  url?: string;
  secret?: string;
  isActive?: boolean;
  deletedAt?: Date;
}

export function createFixtures() {
  const userIds: string[] = [];

  return {
    async delivery(state: DeliveryState = {}, endpointState: EndpointState = {}) {
      const {
        url = "https://hooks.example.com/",
        secret = "whsec_fixture",
        ...flags
      } = endpointState;
      const user = await prisma.user.create({
        data: { email: `worker-${randomUUID()}@example.test`, passwordHash: "x" },
      });
      userIds.push(user.id);
      // The ID comes first because the secret is encrypted for that row
      const endpointId = randomUUID();
      await prisma.endpoint.create({
        data: {
          id: endpointId,
          userId: user.id,
          name: "receiver",
          url,
          eventTypes: ["order.created"],
          signingSecretEncrypted: encryptSecret(secret, endpointId, TEST_KEY),
          ...flags,
        },
      });
      const event = await prisma.event.create({
        data: { userId: user.id, type: "order.created", payload: { note: "payload-marker" } },
      });
      return prisma.delivery.create({
        data: { eventId: event.id, endpointId, nextAttemptAt: new Date(), ...state },
      });
    },

    async cleanup() {
      await prisma.user.deleteMany({ where: { id: { in: userIds } } });
    },
  };
}
