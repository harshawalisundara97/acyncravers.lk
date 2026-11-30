import { Suspense } from "react";
import { AdminNav } from "@/components/admin/admin-nav";
import { requireRole } from "@/lib/auth/guards";

/** Server-side guard for every /admin route (the proxy check is only optimistic). */
export default function AdminLayout({ children }: LayoutProps<"/admin">) {
  return (
    <Suspense fallback={<p className="px-4 py-16 text-center text-muted-foreground">Loading…</p>}>
      <AdminGate>{children}</AdminGate>
    </Suspense>
  );
}

async function AdminGate({ children }: { children: React.ReactNode }) {
  await requireRole(["ADMIN"], "/admin");
  return (
    <>
      <AdminNav />
      {children}
    </>
  );
}
