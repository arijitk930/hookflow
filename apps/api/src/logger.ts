import { createLogger } from "@hookflow/logger";
import { config } from "./config.js";

export const logger = createLogger({
  service: "api",
  level: config.NODE_ENV === "test" ? "silent" : config.LOG_LEVEL,
});
