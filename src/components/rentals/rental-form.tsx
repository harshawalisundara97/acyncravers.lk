"use client";

import Image from "next/image";
import { useActionState, useId, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { keepInput } from "@/components/ui/keep-input";
import { Label } from "@/components/ui/label";
import { ImageUpload, type UploadedImage } from "@/components/uploads/image-upload";
import { textareaClass } from "@/components/vendors/vendor-application-form";
import { createRental, updateRental, type FormState } from "@/lib/rentals/actions";
import { MAX_RENTAL_IMAGES, MAX_RENTAL_QUANTITY } from "@/lib/rentals/schemas";

const selectClass =
  "h-9 w-full min-w-0 rounded-lg border border-input bg-transparent px-2.5 text-base outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 md:text-sm dark:bg-input/30";

type ImageItem = { key: string; url: string } & ({ id: string } | { upload: UploadedImage });

export type RentalFormDefaults = {
  id?: string;
  name: string;
  description: string;
  /** LKR as text, e.g. "2500.00". */
  dailyPrice: string;
  deposit: string;
  quantity: string;
  status: "DRAFT" | "ACTIVE" | "ARCHIVED";
  images: { id: string; url: string }[];
};

export const EMPTY_RENTAL: RentalFormDefaults = {
  name: "",
  description: "",
  dailyPrice: "",
  deposit: "",
  quantity: "1",
  status: "DRAFT",
  images: [],
};

/** Create / edit form for one rental: details, daily price, deposit, quantity, ordered images. */
export function RentalForm({ defaults }: { defaults: RentalFormDefaults }) {
  const editing = Boolean(defaults.id);
  const keyPrefix = useId();
  const seq = useRef(0);
  const nextKey = () => `${keyPrefix}n${++seq.current}`; // event handlers only
  const [state, formAction, pending] = useActionState<FormState, FormData>(editing ? updateRental : createRental, undefined);
  const [fields, setFields] = useState({
    name: defaults.name,
    description: defaults.description,
    dailyPrice: defaults.dailyPrice,
    deposit: defaults.deposit,
    quantity: defaults.quantity,
    status: defaults.status === "ACTIVE" ? "ACTIVE" : "DRAFT",
  });
  const [images, setImages] = useState<ImageItem[]>(() => defaults.images.map((img, i) => ({ ...img, key: `${keyPrefix}i${i}` })));
  const [uploadKey, setUploadKey] = useState(0);
  const set = (field: keyof typeof fields) => (e: { target: { value: string } }) =>
    setFields((f) => ({ ...f, [field]: e.target.value }));

  function moveImage(index: number) {
    setImages((items) => {
      const next = [...items];
      [next[index - 1], next[index]] = [next[index], next[index - 1]];
      return next;
    });
  }

  const imagesJson = JSON.stringify(
    images.map((img) =>
      "id" in img
        ? { id: img.id }
        : { publicId: img.upload.publicId, version: img.upload.version, format: img.upload.format, signature: img.upload.signature },
    ),
  );

  return (
    <form action={formAction} onReset={keepInput} className="space-y-8">
      {defaults.id && <input type="hidden" name="id" value={defaults.id} />}
      <input type="hidden" name="images" value={imagesJson} />

      <section className="space-y-4">
        <div className="space-y-2">
          <Label htmlFor="name">Name</Label>
          <Input id="name" name="name" value={fields.name} onChange={set("name")} required minLength={2} maxLength={120} placeholder="LED par light set" />
        </div>
        <div className="space-y-2">
          <Label htmlFor="description">Description</Label>
          <textarea
            id="description"
            name="description"
            rows={5}
            maxLength={5000}
            value={fields.description}
            onChange={set("description")}
            className={textareaClass}
            placeholder="What's included, power needs, delivery or pickup area…"
          />
        </div>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="space-y-2">
            <Label htmlFor="dailyPrice">Daily price (LKR)</Label>
            <Input id="dailyPrice" name="dailyPrice" inputMode="decimal" placeholder="5000" value={fields.dailyPrice} onChange={set("dailyPrice")} required />
          </div>
          <div className="space-y-2">
            <Label htmlFor="deposit">Deposit (LKR)</Label>
            <Input id="deposit" name="deposit" inputMode="decimal" placeholder="0 = none" value={fields.deposit} onChange={set("deposit")} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="quantity">Quantity</Label>
            <Input id="quantity" name="quantity" type="number" min={1} max={MAX_RENTAL_QUANTITY} step={1} value={fields.quantity} onChange={set("quantity")} required />
          </div>
          <div className="space-y-2">
            <Label htmlFor="status">Visibility</Label>
            {defaults.status === "ARCHIVED" ? (
              <>
                <input type="hidden" name="status" value="DRAFT" />
                <p id="status" className="py-2 text-sm text-muted-foreground">
                  Archived — restore it from the rentals list.
                </p>
              </>
            ) : (
              <select id="status" name="status" value={fields.status} onChange={set("status")} className={selectClass}>
                <option value="DRAFT">Draft (hidden)</option>
                <option value="ACTIVE">Active (listed)</option>
              </select>
            )}
          </div>
        </div>
      </section>

      <section className="space-y-3">
        <h2 className="font-heading text-lg font-semibold">Images</h2>
        <p className="text-sm text-muted-foreground">The first image is the cover. Up to {MAX_RENTAL_IMAGES}.</p>
        {images.length > 0 && (
          <ul className="flex flex-wrap gap-3">
            {images.map((img, i) => (
              <li key={img.key} className="w-28 space-y-1">
                <Image src={img.url} alt={`Rental image ${i + 1}`} width={112} height={112} className="size-28 rounded-md border border-border object-cover" />
                <div className="flex gap-1">
                  <Button type="button" size="sm" variant="ghost" disabled={i === 0} onClick={() => moveImage(i)} aria-label={`Move image ${i + 1} earlier`}>
                    ←
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    onClick={() => setImages((items) => items.filter((it) => it.key !== img.key))}
                    aria-label={`Remove image ${i + 1}`}
                  >
                    Remove
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        )}
        {images.length < MAX_RENTAL_IMAGES && (
          <ImageUpload
            key={uploadKey}
            folder="rentals"
            label="Add image"
            onUploaded={(upload) => {
              setImages((items) => [...items, { key: nextKey(), url: upload.url, upload }]);
              setUploadKey((k) => k + 1);
            }}
          />
        )}
      </section>

      {state?.error && (
        <p role="alert" className="text-sm text-destructive">
          {state.error}
        </p>
      )}
      <Button type="submit" size="lg" className="w-full shadow-glow-pink" disabled={pending}>
        {pending ? "Saving…" : editing ? "Save changes" : "Create rental"}
      </Button>
    </form>
  );
}
