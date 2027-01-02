"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { keepRefusedInput } from "@/components/ui/keep-input";
import { Label } from "@/components/ui/label";
import { createCategory, deleteCategory, updateCategory, type FormState } from "@/lib/admin/actions";

export type CategoryValues = { id: string; name: string; slug: string; parentId: string | null; sortOrder: number };

const selectClass =
  "h-8 w-full rounded-lg border border-input bg-transparent px-2.5 text-base outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 md:text-sm dark:bg-input/30";

/** Create (no `category`) or edit one category; parents are top-level categories only. */
export function CategoryForm({
  category,
  parents,
}: {
  category?: CategoryValues;
  parents: { id: string; name: string }[];
}) {
  const [state, save, saving] = useActionState<FormState, FormData>(category ? updateCategory : createCategory, undefined);
  const [deleteState, remove, deleting] = useActionState<FormState, FormData>(deleteCategory, undefined);
  const key = category?.id ?? "new";
  const busy = saving || deleting;
  const error = state?.error ?? deleteState?.error;

  return (
    <div className="space-y-2">
      <form action={save} onReset={keepRefusedInput(state)} className="grid gap-3 sm:grid-cols-[2fr_2fr_2fr_1fr_auto] sm:items-end">
        {category && <input type="hidden" name="id" value={category.id} />}
        <div className="space-y-1">
          <Label htmlFor={`name-${key}`}>Name</Label>
          <Input id={`name-${key}`} name="name" required minLength={2} maxLength={60} defaultValue={category?.name} />
        </div>
        <div className="space-y-1">
          <Label htmlFor={`slug-${key}`}>Slug</Label>
          <Input
            id={`slug-${key}`}
            name="slug"
            maxLength={60}
            defaultValue={category?.slug}
            placeholder={category ? undefined : "from the name"}
          />
        </div>
        <div className="space-y-1">
          <Label htmlFor={`parent-${key}`}>Parent</Label>
          <select id={`parent-${key}`} name="parentId" defaultValue={category?.parentId ?? ""} className={selectClass}>
            <option value="">— top level —</option>
            {parents
              .filter((p) => p.id !== category?.id)
              .map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
          </select>
        </div>
        <div className="space-y-1">
          <Label htmlFor={`sort-${key}`}>Order</Label>
          <Input id={`sort-${key}`} name="sortOrder" type="number" min={0} max={1000} defaultValue={category?.sortOrder ?? 0} />
        </div>
        <Button type="submit" disabled={busy} variant={category ? "outline" : "default"}>
          {saving ? "Saving…" : category ? "Save" : "Add category"}
        </Button>
      </form>
      {category && (
        <form
          action={remove}
          onSubmit={(e) => {
            if (!confirm(`Delete “${category.name}”?`)) e.preventDefault();
          }}
        >
          <input type="hidden" name="id" value={category.id} />
          <Button type="submit" variant="ghost" size="sm" className="text-destructive" disabled={busy}>
            {deleting ? "Deleting…" : "Delete"}
          </Button>
        </form>
      )}
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      {state?.ok && !category && (
        <p role="status" className="text-sm text-primary">
          Category added.
        </p>
      )}
    </div>
  );
}
