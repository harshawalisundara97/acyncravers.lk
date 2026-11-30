import { z } from "zod";
import { sriLankaMobile } from "@/lib/vendors/schemas";
import { parseDateInput } from "./rules";

const dateInput = (label: string) =>
  z
    .string({ error: `${label} is required.` })
    .trim()
    .transform((v, ctx) => {
      const date = parseDateInput(v);
      if (!date) {
        ctx.addIssue({ code: "custom", message: `${label}: pick a valid date.` });
        return z.NEVER;
      }
      return date;
    });

const optionalText = (max: number, label: string) =>
  z
    .string()
    .trim()
    .max(max, { error: `${label} must be ${max} characters or fewer.` })
    .optional()
    .transform((v) => (v ? v : null));

/** LKR amount entered as text (up to 2 decimals) → integer cents. */
const lkr = (label: string, allowZero: boolean) =>
  z
    .string({ error: `${label} is required.` })
    .trim()
    .regex(/^\d{1,8}(\.\d{1,2})?$/, { error: `${label}: enter an amount in LKR, e.g. 25000 or 25000.50.` })
    .transform((v) => Math.round(Number(v) * 100))
    .refine((cents) => allowZero || cents > 0, { error: `${label} must be more than zero.` });

/** Customer's booking request (dates are Sri Lanka calendar days; checked against "now" in the action). */
export const bookingRequestSchema = z.object({
  rentalId: z.string().min(1).max(40),
  startDate: dateInput("Start date"),
  endDate: dateInput("End date"),
  quantity: z.coerce
    .number({ error: "Quantity must be a number." })
    .int({ error: "Quantity must be a whole number." })
    .min(1, { error: "Quantity must be at least 1." })
    .max(1000, { error: "Quantity is too large." }),
  contactName: z.string().trim().min(2, { error: "Your name is required." }).max(80, { error: "Name must be 80 characters or fewer." }),
  contactPhone: sriLankaMobile,
  location: optionalText(200, "Event location"),
  note: optionalText(1000, "Note"),
});
export type BookingRequestInput = z.infer<typeof bookingRequestSchema>;

/** Shop's quote: final rental price (> 0) and deposit (0 = none). */
export const bookingQuoteSchema = z.object({
  id: z.string().min(1).max(40),
  finalPrice: lkr("Final price", false),
  deposit: z
    .string()
    .trim()
    .optional()
    .transform((v) => (v ? v : "0"))
    .pipe(lkr("Deposit", true)),
  vendorNote: optionalText(500, "Note to the customer"),
});

export const bookingDeclineSchema = z.object({
  id: z.string().min(1).max(40),
  reason: z.string().trim().min(2, { error: "Give the customer a short reason." }).max(300, { error: "Reason must be 300 characters or fewer." }),
});

/** Customer accepts the quote they saw (`quotedAt` guards against a re-quote meanwhile). */
export const bookingAcceptSchema = z.object({
  bookingNumber: z.string().min(1).max(40),
  quotedAt: z.coerce.number().int().positive(),
  depositMethod: z.enum(["PAYHERE", "ON_DELIVERY"], { error: "Choose how to pay the deposit." }),
});

export const bookingIdSchema = z.object({ id: z.string().min(1).max(40) });
export const bookingNumberSchema = z.object({ bookingNumber: z.string().min(1).max(40) });
