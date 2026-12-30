import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { helpContact, publicContactPhone } from "@/lib/vendors/contact";
import { ContactButtons } from "./contact-buttons";

describe("ContactButtons", () => {
  it("opens WhatsApp with the message written, special characters intact, and a call link", () => {
    const message = "Hi Glow & Co #1, about my order ACR-1: ";
    render(<ContactButtons phone="+94771234567" name="Glow & Co" message={message} />);
    const chat = new URL(screen.getByRole("link", { name: "WhatsApp Glow & Co" }).getAttribute("href")!);
    expect(chat.origin + chat.pathname).toBe("https://wa.me/94771234567");
    expect(chat.searchParams.get("text")).toBe(message);
    expect(screen.getByRole("link", { name: "Call Glow & Co on 077 123 4567" })).toHaveAttribute("href", "tel:+94771234567");
  });
});

describe("contact numbers", () => {
  it("never shows a number for a demo shop", () => {
    expect(publicContactPhone({ contactPhone: "+94771234567", isDemo: true })).toBeNull();
    expect(publicContactPhone({ contactPhone: "+94771234567", isDemo: false })).toBe("+94771234567");
    expect(publicContactPhone({ contactPhone: null, isDemo: false })).toBeNull();
  });

  it("reads the platform contact and leaves out missing or bad values", () => {
    expect(helpContact({ HELP_WHATSAPP: "0771234567", HELP_EMAIL: " help@example.com " })).toEqual({ phone: "+94771234567", email: "help@example.com" });
    expect(helpContact({})).toEqual({ phone: null, email: null });
    expect(helpContact({ HELP_WHATSAPP: "abc", HELP_EMAIL: "nope" })).toEqual({ phone: null, email: null });
  });
});
