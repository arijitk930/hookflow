import * as box from "@hookflow/security";
import { config } from "../config.js";

/** The shared secret box, bound to this service's ENCRYPTION_KEY. */
export function encryptSecret(plaintext: string, context: string): string {
  return box.encryptSecret(plaintext, context, config.ENCRYPTION_KEY);
}

export function decryptSecret(stored: string, context: string): string {
  return box.decryptSecret(stored, context, config.ENCRYPTION_KEY);
}
