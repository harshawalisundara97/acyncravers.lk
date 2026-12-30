"use client";

import Image from "next/image";
import { startTransition, useActionState, useId, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ImageUpload, type UploadedImage } from "@/components/uploads/image-upload";
import { textareaClass } from "@/components/vendors/vendor-application-form";
import { createProduct, updateProduct, type FormState } from "@/lib/products/actions";
import { MAX_PRODUCT_IMAGES, MAX_PRODUCT_VARIANTS } from "@/lib/products/schemas";

const selectClass =
  "h-9 w-full min-w-0 rounded-lg border border-input bg-transparent px-2.5 text-base outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 md:text-sm dark:bg-input/30";

type VariantRow = { key: string; id?: string; size: string; colour: string; sku: string; price: string; stock: string; stockWas?: string };
type ImageItem = { key: string; url: string } & ({ id: string } | { upload: UploadedImage });

export type ProductFormDefaults = {
  id?: string;
  name: string;
  description: string;
  categoryId: string;
  /** LKR as text, e.g. "2500.00". */
  price: string;
  status: "DRAFT" | "ACTIVE" | "ARCHIVED";
  variants: Omit<VariantRow, "key" | "stockWas">[];
  images: { id: string; url: string }[];
};

export const EMPTY_PRODUCT: ProductFormDefaults = {
  name: "",
  description: "",
  categoryId: "",
  price: "",
  status: "DRAFT",
  variants: [{ size: "", colour: "", sku: "", price: "", stock: "0" }],
  images: [],
};

/** Create / edit form for one product: details, variants with stock, ordered images. */
export function ProductForm({ categories, defaults }: { categories: { id: string; name: string }[]; defaults: ProductFormDefaults }) {
  const editing = Boolean(defaults.id);
  // Row keys double as input ids: derive them from useId so server and client HTML match.
  const keyPrefix = useId();
  const seq = useRef(0);
  const nextKey = () => `${keyPrefix}n${++seq.current}`; // event handlers only
  const [state, formAction, pending] = useActionState<FormState, FormData>(editing ? updateProduct : createProduct, undefined);
  const [name, setName] = useState(defaults.name);
  const [description, setDescription] = useState(defaults.description);
  const [categoryId, setCategoryId] = useState(defaults.categoryId);
  const [price, setPrice] = useState(defaults.price);
  const [status, setStatus] = useState(defaults.status === "ACTIVE" ? "ACTIVE" : "DRAFT");
  const [variants, setVariants] = useState<VariantRow[]>(() => defaults.variants.map((v, i) => ({ ...v, stockWas: v.stock, key: `${keyPrefix}v${i}` })));
  const [images, setImages] = useState<ImageItem[]>(() => defaults.images.map((img, i) => ({ ...img, key: `${keyPrefix}i${i}` })));
  const [uploadKey, setUploadKey] = useState(0);

  // Stock moved while editing (e.g. a sale): show the current number, and edit from there.
  const [seenState, setSeenState] = useState(state);
  if (state !== seenState) {
    setSeenState(state);
    const current = state?.currentStock;
    if (current) {
      setVariants((rows) =>
        rows.map((r) => (r.id && r.id in current ? { ...r, stock: String(current[r.id]), stockWas: String(current[r.id]) } : r)),
      );
    }
  }

  const setVariant = (key: string, field: keyof Omit<VariantRow, "key" | "id" | "stockWas">, value: string) =>
    setVariants((rows) => rows.map((r) => (r.key === key ? { ...r, [field]: value } : r)));

  function moveImage(index: number) {
    setImages((items) => {
      const next = [...items];
      [next[index - 1], next[index]] = [next[index], next[index - 1]];
      return next;
    });
  }

  const variantsJson = JSON.stringify(
    variants.map(({ id, size, colour, sku, price: p, stock, stockWas }) => ({ ...(id ? { id, stockWas } : {}), size, colour, sku, price: p, stock })),
  );
  const imagesJson = JSON.stringify(
    images.map((img) =>
      "id" in img
        ? { id: img.id }
        : { publicId: img.upload.publicId, version: img.upload.version, format: img.upload.format, signature: img.upload.signature },
    ),
  );

  return (
    <form
      action={formAction}
      onSubmit={(e) => {
        // Submitted here, not by `action` (kept for submits before the page is interactive): React resets
        // the form after an action, so a refusal changed the category and visibility shown.
        e.preventDefault();
        const data = new FormData(e.currentTarget);
        startTransition(() => formAction(data));
      }}
      className="space-y-8"
    >
      {defaults.id && <input type="hidden" name="id" value={defaults.id} />}
      <input type="hidden" name="variants" value={variantsJson} />
      <input type="hidden" name="images" value={imagesJson} />

      <section className="space-y-4">
        <div className="space-y-2">
          <Label htmlFor="name">Name</Label>
          <Input id="name" name="name" value={name} onChange={(e) => setName(e.target.value)} required minLength={2} maxLength={120} />
        </div>
        <div className="space-y-2">
          <Label htmlFor="description">Description</Label>
          <textarea
            id="description"
            name="description"
            rows={5}
            maxLength={5000}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            className={textareaClass}
          />
        </div>
        <div className="grid gap-4 sm:grid-cols-3">
          <div className="space-y-2">
            <Label htmlFor="categoryId">Category</Label>
            <select
              id="categoryId"
              name="categoryId"
              value={categoryId}
              onChange={(e) => setCategoryId(e.target.value)}
              required
              className={selectClass}
            >
              <option value="" disabled>
                Choose…
              </option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-2">
            <Label htmlFor="price">Price (LKR)</Label>
            <Input id="price" name="price" inputMode="decimal" placeholder="2500" value={price} onChange={(e) => setPrice(e.target.value)} required />
          </div>
          <div className="space-y-2">
            <Label htmlFor="status">Visibility</Label>
            {defaults.status === "ARCHIVED" ? (
              <>
                <input type="hidden" name="status" value="DRAFT" />
                <p id="status" className="py-2 text-sm text-muted-foreground">
                  Archived — restore it from the product list.
                </p>
              </>
            ) : (
              <select id="status" name="status" value={status} onChange={(e) => setStatus(e.target.value as "DRAFT" | "ACTIVE")} className={selectClass}>
                <option value="DRAFT">Draft (hidden)</option>
                <option value="ACTIVE">Active (for sale)</option>
              </select>
            )}
          </div>
        </div>
      </section>

      <section className="space-y-3">
        <h2 className="font-heading text-lg font-semibold">Variants &amp; stock</h2>
        <p className="text-sm text-muted-foreground">
          One row per size/colour. Leave size and colour empty for a single-option product. Variant price overrides the product price.
        </p>
        <ul className="space-y-3">
          {variants.map((v, i) => (
            <li key={v.key} className="grid grid-cols-2 gap-2 rounded-xl border border-border p-3 sm:grid-cols-[1fr_1fr_1fr_1fr_6rem_auto] sm:items-end">
              {(
                [
                  ["size", "Size", "M"],
                  ["colour", "Colour", "Black"],
                  ["sku", "SKU", "Optional"],
                  ["price", "Price (LKR)", "Optional"],
                ] as const
              ).map(([field, label, placeholder]) => (
                <div key={field} className="space-y-1">
                  <Label htmlFor={`${v.key}-${field}`} className="text-xs">
                    {label}
                  </Label>
                  <Input
                    id={`${v.key}-${field}`}
                    value={v[field]}
                    placeholder={placeholder}
                    inputMode={field === "price" ? "decimal" : undefined}
                    onChange={(e) => setVariant(v.key, field, e.target.value)}
                  />
                </div>
              ))}
              <div className="space-y-1">
                <Label htmlFor={`${v.key}-stock`} className="text-xs">
                  Stock
                </Label>
                <Input
                  id={`${v.key}-stock`}
                  type="number"
                  min={0}
                  step={1}
                  value={v.stock}
                  onChange={(e) => setVariant(v.key, "stock", e.target.value)}
                  required
                />
              </div>
              <Button
                type="button"
                variant="ghost"
                disabled={variants.length === 1}
                onClick={() => setVariants((rows) => rows.filter((r) => r.key !== v.key))}
                aria-label={`Remove variant ${i + 1}`}
              >
                Remove
              </Button>
            </li>
          ))}
        </ul>
        <Button
          type="button"
          variant="outline"
          disabled={variants.length >= MAX_PRODUCT_VARIANTS}
          onClick={() => setVariants((rows) => [...rows, { key: nextKey(), size: "", colour: "", sku: "", price: "", stock: "0" }])}
        >
          Add variant
        </Button>
      </section>

      <section className="space-y-3">
        <h2 className="font-heading text-lg font-semibold">Images</h2>
        <p className="text-sm text-muted-foreground">The first image is the cover. Up to {MAX_PRODUCT_IMAGES}.</p>
        {images.length > 0 && (
          <ul className="flex flex-wrap gap-3">
            {images.map((img, i) => (
              <li key={img.key} className="w-28 space-y-1">
                <Image src={img.url} alt={`Product image ${i + 1}`} width={112} height={112} className="size-28 rounded-md border border-border object-cover" />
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
        {images.length < MAX_PRODUCT_IMAGES && (
          <ImageUpload
            key={uploadKey}
            folder="products"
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
        {pending ? "Saving…" : editing ? "Save changes" : "Create product"}
      </Button>
    </form>
  );
}
