/** Placeholder grid while a product listing streams in. */
export function ListingSkeleton({ count = 8 }: { count?: number }) {
  return (
    <div className="mt-8" aria-busy="true" aria-label="Loading products">
      <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4">
        {Array.from({ length: count }, (_, i) => (
          <li key={i} className="aspect-[3/4] animate-pulse rounded-xl border border-border bg-card" />
        ))}
      </ul>
    </div>
  );
}
