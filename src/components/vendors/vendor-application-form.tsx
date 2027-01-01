"use client";

import { useActionState, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { AcceptTermsField } from "@/components/policies/accept-terms-field";
import { ImageUpload, type UploadedImage } from "@/components/uploads/image-upload";
import { submitVendorApplication, type FormState } from "@/lib/vendors/actions";
import { MAX_APPLICATION_DOCUMENTS } from "@/lib/vendors/schemas";

export const textareaClass =
  "w-full min-w-0 rounded-lg border border-input bg-transparent px-2.5 py-2 text-base outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 md:text-sm dark:bg-input/30";

export type ApplicationDefaults = Partial<
  Record<
    | "shopName"
    | "description"
    | "phone"
    | "nicNumber"
    | "brNumber"
    | "bankName"
    | "bankBranch"
    | "bankAccountName"
    | "bankAccountNumber",
    string
  >
>;

function Field({
  name,
  label,
  hint,
  defaults,
  ...props
}: { name: keyof ApplicationDefaults; label: string; hint?: string; defaults: ApplicationDefaults } & React.ComponentProps<
  typeof Input
>) {
  return (
    <div className="space-y-2">
      <Label htmlFor={name}>{label}</Label>
      <Input id={name} name={name} defaultValue={defaults[name]} {...props} />
      {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
    </div>
  );
}

/** Vendor application (T-05). Documents upload privately; the server verifies each one. */
export function VendorApplicationForm({ defaults = {} }: { defaults?: ApplicationDefaults }) {
  const [state, formAction, pending] = useActionState<FormState, FormData>(submitVendorApplication, undefined);
  const [slots, setSlots] = useState(2);
  const [documents, setDocuments] = useState<(UploadedImage | null)[]>([]);
  const uploaded = documents.filter((d): d is UploadedImage => d !== null);

  function setDocument(index: number, image: UploadedImage) {
    setDocuments((prev) => {
      const next = [...prev];
      next[index] = image;
      return next;
    });
  }

  return (
    <form
      action={formAction}
      // React resets the form after every action; keep what was typed. Once accepted, the page replaces the form.
      onReset={(e) => e.preventDefault()}
      className="space-y-10"
    >
      <input
        type="hidden"
        name="documents"
        value={JSON.stringify(
          uploaded.map(({ publicId, version, format, signature }) => ({ publicId, version, format, signature })),
        )}
      />

      <fieldset className="space-y-4">
        <legend className="mb-2 font-heading text-lg font-semibold">Shop</legend>
        <Field name="shopName" label="Shop name" defaults={defaults} required maxLength={60} />
        <div className="space-y-2">
          <Label htmlFor="description">What do you sell? (optional)</Label>
          <textarea
            id="description"
            name="description"
            rows={3}
            maxLength={500}
            defaultValue={defaults.description}
            className={textareaClass}
          />
        </div>
        <Field
          name="phone"
          label="Mobile number"
          hint="For order and account SMS, e.g. 0771234567."
          defaults={defaults}
          type="tel"
          autoComplete="tel"
          required
        />
      </fieldset>

      <fieldset className="space-y-4">
        <legend className="mb-2 font-heading text-lg font-semibold">Identity</legend>
        <Field name="nicNumber" label="NIC number" defaults={defaults} required maxLength={12} />
        <Field
          name="brNumber"
          label="Business registration (BR) number (optional)"
          defaults={defaults}
          maxLength={30}
        />
        <div className="space-y-6">
          <p className="text-sm text-muted-foreground">
            Upload a clear photo of your NIC (front and back) and your BR certificate if you have one. Documents are
            stored privately and only our admins can view them.
          </p>
          {Array.from({ length: slots }, (_, i) => (
            <ImageUpload
              key={i}
              folder="vendor-applications"
              label={i === 0 ? "Document 1 (required)" : `Document ${i + 1} (optional)`}
              onUploaded={(image) => setDocument(i, image)}
            />
          ))}
          {slots < MAX_APPLICATION_DOCUMENTS && (
            <Button type="button" variant="ghost" onClick={() => setSlots((n) => n + 1)}>
              + Add another document
            </Button>
          )}
        </div>
      </fieldset>

      <fieldset className="space-y-4">
        <legend className="mb-2 font-heading text-lg font-semibold">Payouts</legend>
        <Field name="bankName" label="Bank" defaults={defaults} required maxLength={80} />
        <Field name="bankBranch" label="Branch" defaults={defaults} required maxLength={80} />
        <Field name="bankAccountName" label="Account holder name" defaults={defaults} required maxLength={100} />
        <Field
          name="bankAccountNumber"
          label="Account number"
          defaults={defaults}
          inputMode="numeric"
          required
          maxLength={24}
        />
      </fieldset>

      <AcceptTermsField />

      {state?.error && (
        <p role="alert" className="text-sm text-destructive">
          {state.error}
        </p>
      )}
      <Button type="submit" size="lg" className="w-full shadow-glow-pink" disabled={pending || uploaded.length === 0}>
        {pending ? "Submitting…" : "Submit application"}
      </Button>
      {uploaded.length === 0 && (
        <p className="text-center text-xs text-muted-foreground">Upload at least one document to submit.</p>
      )}
    </form>
  );
}
