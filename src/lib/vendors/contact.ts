import { z } from "zod";
import { sriLankaMobile } from "./schemas";

/** The shop's public business number; empty takes it off the site. */
export const contactPhoneSchema = z
  .string()
  .trim()
  .transform((v) => (v === "" ? null : v))
  .pipe(sriLankaMobile.nullable());

/**
 * WhatsApp chat link with the message already written (wa.me needs the number as digits only). Nothing is sent until
 * the customer presses send in WhatsApp.
 */
export function whatsappHref(phone: string, message: string): string {
  return `https://wa.me/${phone.replace(/\D/g, "")}?text=${encodeURIComponent(message)}`;
}

/** `+94771234567` → `077 123 4567`. */
export function formatMobile(phone: string): string {
  return phone.replace(/^\+94(\d{2})(\d{3})(\d{4})$/, "0$1 $2 $3");
}

/** The number customers may see: only the one the shop chose for this, and never for a demo shop. */
export function publicContactPhone(shop: { contactPhone: string | null; isDemo: boolean }): string | null {
  return shop.isDemo ? null : shop.contactPhone;
}

/** How to reach acyncravers.lk (`HELP_WHATSAPP`, `HELP_EMAIL`); a missing or badly written value is left out. */
export function helpContact(env: Record<string, string | undefined> = process.env): { phone: string | null; email: string | null } {
  const phone = contactPhoneSchema.safeParse(env.HELP_WHATSAPP ?? "");
  const email = z.email().safeParse(env.HELP_EMAIL?.trim());
  return { phone: phone.success ? phone.data : null, email: email.success ? email.data : null };
}
