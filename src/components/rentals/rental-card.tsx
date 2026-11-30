import Image from "next/image";
import Link from "next/link";
import { ImageOff } from "lucide-react";
import { rentalHref } from "@/lib/rentals/rules";
import { formatLkr } from "@/lib/subscriptions/rules";

export type RentalCardRental = {
  id: string;
  name: string;
  slug: string;
  dailyPriceCents: number;
  depositCents: number;
  vendor: { shopName: string; slug: string };
  images: { url: string; alt: string | null }[];
};

export function RentalCard({ rental }: { rental: RentalCardRental }) {
  const cover = rental.images[0];
  return (
    <article className="group relative flex w-full flex-col overflow-hidden rounded-xl border border-border bg-card transition-shadow hover:shadow-glow-cyan">
      <div className="relative aspect-square bg-muted">
        {cover ? (
          <Image
            src={cover.url}
            alt={cover.alt ?? rental.name}
            fill
            sizes="(min-width: 1024px) 25vw, (min-width: 640px) 33vw, 50vw"
            className="object-cover"
          />
        ) : (
          <div className="flex size-full items-center justify-center text-muted-foreground" aria-hidden>
            <ImageOff className="size-8" />
          </div>
        )}
      </div>
      <div className="flex flex-1 flex-col gap-1 p-3">
        <h3 className="line-clamp-2 text-sm font-medium">
          <Link href={rentalHref(rental)} className="after:absolute after:inset-0 group-hover:text-neon-cyan">
            {rental.name}
          </Link>
        </h3>
        <p className="truncate text-xs text-muted-foreground">{rental.vendor.shopName}</p>
        <p className="mt-auto pt-1 font-heading text-sm font-semibold text-neon-lime">
          {formatLkr(rental.dailyPriceCents)} <span className="text-xs font-normal text-muted-foreground">/ day</span>
        </p>
        {rental.depositCents > 0 && <p className="text-xs text-muted-foreground">Deposit {formatLkr(rental.depositCents)}</p>}
      </div>
    </article>
  );
}

export function RentalGrid({ rentals }: { rentals: RentalCardRental[] }) {
  return (
    <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4">
      {rentals.map((r) => (
        <li key={r.id} className="flex">
          <RentalCard rental={r} />
        </li>
      ))}
    </ul>
  );
}
