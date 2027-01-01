import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ImageUpload } from "@/components/uploads/image-upload";
import { requireUser } from "@/lib/auth/guards";

export const metadata: Metadata = { title: "Upload test", robots: { index: false } };

/** Dev-only page to exercise the image upload component (T-04). 404 in production. */
export default function DevUploadPage() {
  if (process.env.NODE_ENV === "production") notFound();
  return (
    <div className="mx-auto max-w-xl px-4 py-16">
      <h1 className="font-heading text-2xl font-bold tracking-tight">Image upload test</h1>
      <Suspense fallback={<p className="mt-4 text-muted-foreground">Loading…</p>}>
        <SignedInUpload />
      </Suspense>
    </div>
  );
}

async function SignedInUpload() {
  await requireUser("/dev/upload");
  return (
    <div className="mt-8">
      <ImageUpload folder="lost-found" label="Test image" />
    </div>
  );
}
