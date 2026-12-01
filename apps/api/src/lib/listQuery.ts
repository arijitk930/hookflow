import { z } from "zod";

const isoDate = z.string().datetime({ offset: true }).pipe(z.coerce.date());

/** Query parameters shared by the paginated lists. */
export const listQueryShape = {
  from: isoDate.optional(),
  to: isoDate.optional(),
  limit: z.coerce.number().int().min(1).max(100).default(25),
  cursor: z.string().min(1).max(64).optional(),
};

type Range = { from?: Date; to?: Date };

/** Arguments for `.refine()` on a schema that uses `listQueryShape`. */
export const orderedRange: [(q: Range) => boolean, { message: string; path: string[] }] = [
  (q) => !q.from || !q.to || q.from <= q.to,
  { message: "`from` must not be after `to`", path: ["from"] },
];
