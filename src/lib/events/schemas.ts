import { z } from "zod";
import { productImageInputSchema } from "@/lib/products/schemas";
import { isTicketUrl, MAX_LINEUP, MAX_LINEUP_NAME, parseLineup, parseSriLankaDateTime } from "./rules";

const blank = (v: unknown) => (typeof v === "string" && v.trim() === "" ? undefined : v);
const optionalText = (max: number, label: string) =>
  z.preprocess(blank, z.string().trim().max(max, { error: `${label} must be ${max} characters or fewer.` }).optional()).transform((v) => v ?? null);

const dateTime = (label: string) =>
  z
    .string({ error: `${label} is required.` })
    .transform((v, ctx) => {
      const date = parseSriLankaDateTime(v);
      if (!date) {
        ctx.addIssue({ code: "custom", message: `${label}: enter a valid date and time.` });
        return z.NEVER;
      }
      return date;
    });

/** Admin event form. `poster` = at most one image (kept `{ id }` = the event's own id, or a new signed upload). */
export const eventSchema = z
  .object({
    title: z.string().trim().min(2, { error: "Title is required." }).max(120, { error: "Title must be 120 characters or fewer." }),
    startsAt: dateTime("Start"),
    endsAt: z.preprocess(blank, dateTime("End").optional()).transform((v) => v ?? null),
    venue: z.string().trim().min(2, { error: "Venue is required." }).max(200, { error: "Venue must be 200 characters or fewer." }),
    city: optionalText(80, "City"),
    lineup: z
      .string()
      .optional()
      .transform((v) => parseLineup(v ?? ""))
      .pipe(
        z
          .array(z.string().max(MAX_LINEUP_NAME, { error: `Each lineup name must be ${MAX_LINEUP_NAME} characters or fewer.` }))
          .max(MAX_LINEUP, { error: `List at most ${MAX_LINEUP} names in the lineup.` }),
      ),
    description: optionalText(5000, "Description"),
    ticketUrl: optionalText(500, "Ticket link").refine((v) => v === null || isTicketUrl(v), {
      error: "Ticket link must be a full web address starting with https://",
    }),
    status: z.enum(["DRAFT", "PUBLISHED"], { error: "Choose draft or published." }),
    poster: z.array(productImageInputSchema).max(1, { error: "Add one poster image." }),
  })
  .refine((e) => !e.endsAt || e.endsAt.getTime() > e.startsAt.getTime(), {
    path: ["endsAt"],
    error: "The end must be after the start.",
  });
export type EventInput = z.infer<typeof eventSchema>;

export const eventIdSchema = z.object({ id: z.string().min(1) });
