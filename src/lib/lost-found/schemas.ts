import { z } from "zod";
import { parseDateInput } from "@/lib/bookings/rules";
import { sriLankaMobile, uploadedDocumentSchema } from "@/lib/vendors/schemas";
import { CATEGORIES, containsMobile, KINDS } from "./rules";

const NO_NUMBERS = "Leave your mobile number out of the public post. It's shared only after a match.";
const id = z.string().min(1).max(40);
const blankToNull = (v: string | undefined) => (v ? v : null);

/** Public text: mobile numbers are refused so nobody can collect them from posts. */
const publicText = (max: number, label: string) =>
  z
    .string({ error: `${label} is required.` })
    .trim()
    .max(max, { error: `${label} must be ${max} characters or fewer.` })
    .refine((v) => !containsMobile(v), { error: NO_NUMBERS });

const photo = z.array(uploadedDocumentSchema).max(1, { error: "Add one photo only." });
const proofText = z.string().trim().max(300, { error: "The private detail must be 300 characters or fewer." });
const PROOF_NEEDED = "Add a private detail only you would know (at least 5 characters).";

export const lostFoundPostSchema = z
  .object({
    kind: z.enum(KINDS, { error: "Choose lost or found." }),
    category: z.enum(CATEGORIES, { error: "Choose what kind of item it is." }),
    title: publicText(80, "Title").refine((v) => v.length >= 3, { error: "Title must be at least 3 characters." }),
    description: publicText(1000, "Description").refine((v) => v.length >= 5, { error: "Describe the item in a few words." }),
    /** A listed event, or empty when the poster typed the name. */
    eventId: z.string().trim().max(40).optional().transform(blankToNull),
    eventName: publicText(120, "Event name").optional().transform(blankToNull),
    happenedOn: z.string({ error: "Date is required." }).transform((v, ctx) => {
      const date = parseDateInput(v);
      if (!date) {
        ctx.addIssue({ code: "custom", message: "Pick a valid date." });
        return z.NEVER;
      }
      return date;
    }),
    spot: publicText(100, "Spot").optional().transform(blankToNull),
    contactPhone: sriLankaMobile,
    proofDetail: proofText.optional().transform(blankToNull),
    photo,
  })
  .superRefine((p, ctx) => {
    if (!p.eventId && !p.eventName) ctx.addIssue({ code: "custom", path: ["eventName"], message: "Choose the event or type its name." });
    if (p.kind === "LOST" && (p.proofDetail?.length ?? 0) < 5) ctx.addIssue({ code: "custom", path: ["proofDetail"], message: PROOF_NEEDED });
  })
  .transform((p) => (p.kind === "FOUND" ? { ...p, proofDetail: null } : p));
export type LostFoundPostInput = z.infer<typeof lostFoundPostSchema>;

/** "I found it" on a lost post, or "it's mine" with proof on a found post. Private to the two people. */
export const lostFoundReplySchema = z.object({
  postId: id,
  message: z
    .string({ error: "Add some details." })
    .trim()
    .min(10, { error: "Add a few more details (at least 10 characters)." })
    .max(1000, { error: "Details must be 1000 characters or fewer." }),
  contactPhone: sriLankaMobile,
  photo,
});

export const answerSchema = z.object({ id, answer: z.enum(["yes", "no"]) });
export const finishSchema = z.object({ id, outcome: z.enum(["returned", "close", "reopen"]) });
export const proofSchema = z.object({ id, proofDetail: proofText.min(5, { error: PROOF_NEEDED }) });
