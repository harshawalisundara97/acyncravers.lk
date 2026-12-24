import Link from "next/link";
import { Suspense } from "react";
import { Speaker, Ticket, Zap } from "lucide-react";
import SculptureHero from "@/components/ui/liquid-sculpture-hero";
import { LostFoundBanner } from "@/components/lost-found/banner";
import { ListingSkeleton } from "@/components/storefront/listing-skeleton";
import { ProductGrid } from "@/components/storefront/product-card";
import { getCategories, getHomeProducts, requestNow } from "@/lib/storefront/queries";

const highlights = [
  { icon: Zap, title: "Glow & LED gear", text: "Wristbands, glow sticks, LED wear and more." },
  { icon: Speaker, title: "Party-gear rentals", text: "Sound, lights and fog machines for your night." },
  { icon: Ticket, title: "Events", text: "Upcoming raves and parties around the island." },
];

export default function Home() {
  return (
    <>
      <SculptureHero
        theme="dark"
        darkBackground="#0e0a18"
        textColor="var(--foreground)"
        accentColor="var(--neon-pink)"
        headingFont="var(--font-display), sans-serif"
        accentFont="var(--font-display), sans-serif"
        bodyFont="var(--font-geist-sans), sans-serif"
        loadFonts={false}
        showNav={false}
        themeToggle={false}
        height="calc(100svh - 4rem - 1px)"
        backdropText="RAVE"
        eyebrow="Sri Lanka's rave marketplace"
        headline={"Everything for\nthe drop."}
        headlineAccent="drop"
        body="Party and event essentials, gear rentals and event listings from local vendors — all in one place."
        primaryCta={{ label: "Shop essentials", href: "/shop" }}
        secondaryCta={{ label: "Become a vendor", href: "/become-a-vendor" }}
        hint="Move across the sculpture"
        hintTouch="Touch the sculpture"
        imageAlt="Abstract metallic sculpture that turns liquid under the cursor"
      />

      <Suspense fallback={null}>
        <CategoryLinks />
      </Suspense>

      <LostFoundBanner />

      <Suspense
        fallback={
          <div className="mx-auto max-w-6xl px-4 py-12">
            <ListingSkeleton count={4} />
          </div>
        }
      >
        <HomeProducts />
      </Suspense>

      <section className="mx-auto grid max-w-6xl gap-4 px-4 py-16 sm:grid-cols-2 lg:grid-cols-3">
        {highlights.map(({ icon: Icon, title, text }) => (
          <article
            key={title}
            className="rounded-xl border border-border bg-card p-6 transition-shadow hover:shadow-glow-cyan"
          >
            <Icon className="size-6 text-neon-lime" />
            <h2 className="mt-4 font-heading text-lg font-semibold">{title}</h2>
            <p className="mt-2 text-sm text-muted-foreground">{text}</p>
          </article>
        ))}
      </section>
    </>
  );
}

async function CategoryLinks() {
  await requestNow();
  const categories = (await getCategories()).filter((c) => !c.parentId);
  if (categories.length === 0) return null;
  return (
    <nav aria-label="Categories" className="mx-auto max-w-6xl px-4 pt-12">
      <ul className="flex flex-wrap gap-2">
        {categories.map((c) => (
          <li key={c.slug}>
            <Link
              href={`/categories/${c.slug}`}
              className="inline-block rounded-full border border-border px-4 py-1.5 text-sm transition-colors hover:border-neon-cyan hover:text-neon-cyan"
            >
              {c.name}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}

async function HomeProducts() {
  const { featured, newest } = await getHomeProducts(await requestNow());
  return (
    <>
      <HomeRow title="Featured" href="/shop">
        {featured.length > 0 ? (
          <ProductGrid products={featured} />
        ) : (
          <p className="rounded-xl border border-dashed border-border p-8 text-center text-sm text-muted-foreground">
            Featured picks from our vendors are coming soon.
          </p>
        )}
      </HomeRow>
      <HomeRow title="New arrivals" href="/shop">
        {newest.length > 0 ? (
          <ProductGrid products={newest} />
        ) : (
          <p className="rounded-xl border border-dashed border-border p-8 text-center text-sm text-muted-foreground">
            No products yet — vendors are setting up their shops.
          </p>
        )}
      </HomeRow>
    </>
  );
}

function HomeRow({ title, href, children }: { title: string; href: string; children: React.ReactNode }) {
  return (
    <section className="mx-auto max-w-6xl px-4 pt-12">
      <div className="mb-4 flex items-baseline justify-between gap-4">
        <h2 className="font-heading text-2xl font-bold tracking-tight">{title}</h2>
        <Link href={href} className="text-sm text-neon-cyan hover:underline">
          View all →
        </Link>
      </div>
      {children}
    </section>
  );
}
