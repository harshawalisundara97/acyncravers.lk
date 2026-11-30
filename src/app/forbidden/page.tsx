import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = { title: "Access denied" };

export default function ForbiddenPage() {
  return (
    <div className="mx-auto max-w-xl px-4 py-24 text-center">
      <h1 className="font-heading text-3xl font-bold tracking-tight">Access denied</h1>
      <p className="mt-4 text-muted-foreground">Your account can&apos;t open this page.</p>
      <Link href="/" className="mt-8 inline-block text-neon-cyan hover:underline">
        Back to home
      </Link>
    </div>
  );
}
