import { Suspense } from "react";
import { requireRole } from "@/lib/auth/guards";

/** Server-side guard for every /vendor route (the proxy check is only optimistic). */
export default function VendorLayout({ children }: LayoutProps<"/vendor">) {
  return (
    <Suspense fallback={<p className="px-4 py-16 text-center text-muted-foreground">Loading…</p>}>
      <VendorGate>{children}</VendorGate>
    </Suspense>
  );
}

async function VendorGate({ children }: { children: React.ReactNode }) {
  await requireRole(["VENDOR"], "/vendor");
  return children;
}
