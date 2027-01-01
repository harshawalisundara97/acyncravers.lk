import { isDemoSite } from "@/lib/demo";

/** Says on every page of a demo copy that nothing is real. Renders nothing on any other site. */
export function DemoBanner() {
  if (!isDemoSite()) return null;
  return (
    <p role="note" className="bg-neon-cyan px-4 py-2 text-center text-sm font-medium text-background">
      Demo site: every shop, product, person and order here is made up. Nothing is sold or delivered.
    </p>
  );
}
