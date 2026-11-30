import type { Metadata } from "next";
import { Suspense } from "react";
import { CategoryForm } from "@/components/admin/category-form";
import { requireRole } from "@/lib/auth/guards";
import { db } from "@/lib/db";

export const metadata: Metadata = { title: "Categories" };

export default function AdminCategoriesPage() {
  return (
    <div className="mx-auto max-w-6xl px-4 py-12">
      <h1 className="font-heading text-3xl font-bold tracking-tight">Categories</h1>
      <p className="mt-2 text-sm text-muted-foreground">
        Two levels: top-level categories and their sub-categories. A category with products or sub-categories
        can&apos;t be deleted. Changing a slug changes its public URL.
      </p>
      <Suspense fallback={<p className="mt-8 text-muted-foreground">Loading…</p>}>
        <Categories />
      </Suspense>
    </div>
  );
}

async function Categories() {
  await requireRole(["ADMIN"], "/admin/categories");
  const categories = await db.category.findMany({
    orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
    select: { id: true, name: true, slug: true, parentId: true, sortOrder: true, _count: { select: { products: true } } },
  });
  const topLevel = categories.filter((c) => !c.parentId);
  const parents = topLevel.map(({ id, name }) => ({ id, name }));

  return (
    <>
      <section className="mt-8 rounded-xl border border-border bg-card p-4">
        <h2 className="mb-3 font-heading font-semibold">Add a category</h2>
        <CategoryForm parents={parents} />
      </section>
      <ul className="mt-8 space-y-4">
        {topLevel.map((top) => (
          <li key={top.id} className="rounded-xl border border-border p-4">
            <CategoryRow category={top} parents={parents} />
            <ul className="mt-4 space-y-4 border-l border-border pl-4">
              {categories
                .filter((c) => c.parentId === top.id)
                .map((child) => (
                  <li key={child.id}>
                    <CategoryRow category={child} parents={parents} />
                  </li>
                ))}
            </ul>
          </li>
        ))}
      </ul>
    </>
  );
}

function CategoryRow({
  category,
  parents,
}: {
  category: { id: string; name: string; slug: string; parentId: string | null; sortOrder: number; _count: { products: number } };
  parents: { id: string; name: string }[];
}) {
  const { _count, ...values } = category;
  return (
    <div>
      <p className="mb-2 text-sm text-muted-foreground">
        <span className="font-medium text-foreground">{category.name}</span> · /categories/{category.slug} ·{" "}
        {_count.products} {_count.products === 1 ? "product" : "products"}
      </p>
      <CategoryForm category={values} parents={parents} />
    </div>
  );
}
