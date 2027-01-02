"use client";

import { useActionState, useState } from "react";
import { textareaClass } from "@/components/vendors/vendor-application-form";
import { AgreeLine } from "@/components/policies/policy-links";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { keepInput } from "@/components/ui/keep-input";
import { Label } from "@/components/ui/label";
import { requestBooking, type RequestState } from "@/lib/bookings/actions";
import { MAX_BOOKING_DAYS, daysLabel, estimateCents, parseDateInput, rentalDays } from "@/lib/bookings/rules";
import { formatLkr } from "@/lib/subscriptions/rules";

/** Customer picks dates + quantity on a rental page; the shop replies with a quote. */
export function BookingRequestForm({
  rental,
  minDate,
  maxDate,
  defaults,
  returnTo,
}: {
  rental: { id: string; dailyPriceCents: number; quantity: number };
  minDate: string;
  maxDate: string;
  defaults: { contactName: string };
  returnTo: string;
}) {
  const [state, formAction, pending] = useActionState<RequestState, FormData>(requestBooking, undefined);
  const [fields, setFields] = useState({
    startDate: "",
    endDate: "",
    quantity: "1",
    contactName: defaults.contactName,
    contactPhone: "",
    location: "",
    note: "",
  });
  const set = (key: keyof typeof fields) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
    setFields((f) => ({ ...f, [key]: e.target.value }));

  const start = parseDateInput(fields.startDate);
  const end = parseDateInput(fields.endDate);
  const qty = Number(fields.quantity);
  const days = start && end && end >= start ? rentalDays(start, end) : null;
  const estimate = days && days <= MAX_BOOKING_DAYS && Number.isInteger(qty) && qty >= 1 ? estimateCents(rental.dailyPriceCents, days, qty) : null;

  return (
    <form action={formAction} onReset={keepInput} className="space-y-4" aria-label="Request booking">
      <input type="hidden" name="rentalId" value={rental.id} />
      <input type="hidden" name="returnTo" value={returnTo} />
      <div className="grid gap-4 sm:grid-cols-3">
        <div className="space-y-2">
          <Label htmlFor="startDate">From</Label>
          <Input id="startDate" name="startDate" type="date" min={minDate} max={maxDate} value={fields.startDate} onChange={set("startDate")} required />
        </div>
        <div className="space-y-2">
          <Label htmlFor="endDate">To</Label>
          <Input id="endDate" name="endDate" type="date" min={fields.startDate || minDate} max={maxDate} value={fields.endDate} onChange={set("endDate")} required />
        </div>
        <div className="space-y-2">
          <Label htmlFor="quantity">Quantity</Label>
          <Input id="quantity" name="quantity" type="number" min={1} max={rental.quantity} step={1} value={fields.quantity} onChange={set("quantity")} required />
        </div>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-2">
          <Label htmlFor="contactName">Your name</Label>
          <Input id="contactName" name="contactName" value={fields.contactName} onChange={set("contactName")} required minLength={2} maxLength={80} autoComplete="name" />
        </div>
        <div className="space-y-2">
          <Label htmlFor="contactPhone">Mobile number</Label>
          <Input id="contactPhone" name="contactPhone" type="tel" value={fields.contactPhone} onChange={set("contactPhone")} required placeholder="0771234567" autoComplete="tel" />
        </div>
      </div>
      <div className="space-y-2">
        <Label htmlFor="location">Event location (optional)</Label>
        <Input id="location" name="location" value={fields.location} onChange={set("location")} maxLength={200} placeholder="Venue, city — for delivery or pickup" />
      </div>
      <div className="space-y-2">
        <Label htmlFor="note">Note to the shop (optional)</Label>
        <textarea id="note" name="note" rows={3} maxLength={1000} value={fields.note} onChange={set("note")} className={textareaClass} placeholder="Event type, setup needs, delivery times…" />
      </div>
      <p className="text-sm text-muted-foreground" aria-live="polite">
        {estimate !== null && days
          ? `Estimate at the listed price: ${formatLkr(estimate)} (${daysLabel(days)}). The shop confirms the final price and deposit.`
          : `Pick your dates (up to ${MAX_BOOKING_DAYS} days). The shop confirms the final price and deposit.`}
      </p>
      {state?.error && (
        <p role="alert" className="text-sm text-destructive">
          {state.error}
        </p>
      )}
      <Button type="submit" size="lg" className="px-5 shadow-glow-pink" disabled={pending}>
        {pending ? "Sending…" : "Request booking"}
      </Button>
      <AgreeLine action="sending this request" />
    </form>
  );
}
