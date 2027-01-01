import "server-only";
import { connection } from "next/server";
import { cache } from "react";
import { db } from "@/lib/db";
import { capFeaturedPerShop } from "@/lib/products/rules";
import { PAST_EVENTS_SHOWN, pastEventWhere, upcomingEventWhere, visibleEventWhere } from "@/lib/events/rules";
import {
  RENTAL_PAGE_SIZE,
  SHOP_RENTALS_SHOWN,
  rentalListWhere,
  visibleRentalBySlugWhere,
  visibleRentalWhere,
  type RentalFilters,
} from "@/lib/rentals/rules";
import { PRODUCT_REVIEWS_SHOWN, ratingSummary, visibleReviewWhere, type RatingSummary } from "@/lib/reviews/rules";
import { liveSubscriptionWhere, purchasableProductWhere, visibleProductWhere, visibleVendorWhere } from "@/lib/subscriptions/rules";
import { MAX_WISHLIST_ITEMS, wishlistEntries } from "@/lib/wishlist/rules";
import {
  PAGE_SIZE,
  productListOrderBy,
  productListWhere,
  visibleProductBySlugWhere,
  type StorefrontFilters,
} from "./catalog";

/**
 * Public storefront reads. Every product/vendor query goes through `visibleProductWhere` /
 * `visibleVendorWhere`, so DRAFT/ARCHIVED products and unapproved or lapsed shops never show.
 */

const nowForRequest = cache(() => new Date());

/** One clock reading per request, taken at request time (never while prerendering — Cache Components). */
export async function requestNow(): Promise<Date> {
  await connection();
  return nowForRequest();
}

/** Fields a product card needs. */
const cardSelect = {
  id: true,
  name: true,
  slug: true,
  priceCents: true,
  vendor: { select: { shopName: true, slug: true, isDemo: true } },
  images: { orderBy: { sortOrder: "asc" }, take: 1, select: { url: true, alt: true } },
  variants: { select: { priceCents: true, stock: true } },
} as const;

export async function listProducts(filters: StorefrontFilters, now: Date) {
  const where = productListWhere(filters, now);
  const [total, products] = await Promise.all([
    db.product.count({ where }),
    db.product.findMany({
      where,
      orderBy: productListOrderBy(filters.sort),
      skip: (filters.page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
      select: cardSelect,
    }),
  ]);
  return { total, products };
}

export type ProductCardData = Awaited<ReturnType<typeof listProducts>>["products"][number];

/** Products in the home "Featured" row, and how many featured candidates are read to fill it. */
export const HOME_FEATURED = 8;
const FEATURED_CANDIDATES = 200;

/**
 * Home page rows. Featured = products vendors put in their plan's featured slots (T-19), newest
 * featured first, at most each shop's live `featuredSlots` (earliest featured keep their place).
 */
export async function getHomeProducts(now: Date) {
  const where = visibleProductWhere(now);
  const liveSubscription = liveSubscriptionWhere(now);
  const [candidates, newest] = await Promise.all([
    db.product.findMany({
      where: { ...where, isFeatured: true },
      orderBy: [{ featuredAt: { sort: "desc", nulls: "last" } }, { id: "asc" }],
      take: FEATURED_CANDIDATES,
      select: {
        ...cardSelect,
        vendorId: true,
        featuredAt: true,
        vendor: {
          select: {
            ...cardSelect.vendor.select,
            subscriptions: {
              where: liveSubscription,
              orderBy: { currentPeriodEnd: "desc" },
              take: 1,
              select: { plan: { select: { featuredSlots: true } } },
            },
          },
        },
      },
    }),
    db.product.findMany({ where, orderBy: [{ createdAt: "desc" }, { id: "asc" }], take: 8, select: cardSelect }),
  ]);
  const featured = capFeaturedPerShop(
    candidates.map((p) => ({ ...p, slots: p.vendor.subscriptions[0]?.plan.featuredSlots ?? 0 })),
  )
    .slice(0, HOME_FEATURED)
    .map((p) => ({
      id: p.id,
      name: p.name,
      slug: p.slug,
      priceCents: p.priceCents,
      vendor: { shopName: p.vendor.shopName, slug: p.vendor.slug, isDemo: p.vendor.isDemo },
      images: p.images,
      variants: p.variants,
    }));
  return { featured, newest };
}

/** Options for the filter form: all categories and the shops that are public right now. */
export async function getFilterOptions(now: Date) {
  const [categories, vendors] = await Promise.all([
    getCategories(),
    db.vendor.findMany({
      where: visibleVendorWhere(now),
      orderBy: { shopName: "asc" },
      select: { slug: true, shopName: true },
    }),
  ]);
  return { categories, vendors };
}

export function getCategories() {
  return db.category.findMany({
    orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
    select: { slug: true, name: true, parentId: true },
  });
}

/** Category by slug (categories are always public), deduped per request. */
export const getCategory = cache((slug: string) =>
  db.category.findUnique({
    where: { slug },
    select: { name: true, slug: true, parent: { select: { name: true, slug: true } } },
  }),
);

/** A public shop (approved, live subscription), deduped per request for metadata + page. */
export const getVisibleVendor = cache(async (slug: string) =>
  db.vendor.findFirst({
    where: { ...visibleVendorWhere(await requestNow()), slug },
    select: { id: true, shopName: true, slug: true, description: true, isDemo: true, contactPhone: true },
  }),
);

/** A public product with everything the product page shows, deduped per request. */
export const getVisibleProduct = cache(async (vendorSlug: string, productSlug: string) =>
  db.product.findFirst({
    where: visibleProductBySlugWhere(vendorSlug, productSlug, await requestNow()),
    select: {
      id: true,
      name: true,
      slug: true,
      description: true,
      priceCents: true,
      vendor: {
        select: {
          shopName: true,
          slug: true,
          isDemo: true,
          deliveryFeeCents: true,
          freeDeliveryOverCents: true,
          deliveryRates: { select: { feeCents: true } },
        },
      },
      category: { select: { name: true, slug: true } },
      images: { orderBy: { sortOrder: "asc" }, select: { id: true, url: true, alt: true } },
      variants: {
        orderBy: { createdAt: "asc" },
        select: { id: true, size: true, colour: true, priceCents: true, stock: true },
      },
    },
  }),
);

export type ProductPageData = NonNullable<Awaited<ReturnType<typeof getVisibleProduct>>>;

/** Sitemap entries per kind; the format allows 50,000 addresses in all. */
const SITEMAP_MAX = 10_000;

/** Every public page with its own address, except demo shops: they sell nothing (T-31). */
export async function listSitemapPaths(now: Date): Promise<{ path: string; updatedAt?: Date }[]> {
  const shop = { ...visibleVendorWhere(now), isDemo: false };
  const rental = visibleRentalWhere(now);
  const [categories, vendors, products, rentals, events] = await Promise.all([
    getCategories(),
    db.vendor.findMany({ where: shop, take: SITEMAP_MAX, select: { slug: true } }),
    db.product.findMany({
      where: purchasableProductWhere(now),
      orderBy: { updatedAt: "desc" },
      take: SITEMAP_MAX,
      select: { slug: true, updatedAt: true, vendor: { select: { slug: true } } },
    }),
    db.rentalItem.findMany({
      where: { ...rental, vendor: { ...rental.vendor, isDemo: false } },
      orderBy: { updatedAt: "desc" },
      take: SITEMAP_MAX,
      select: { slug: true, updatedAt: true, vendor: { select: { slug: true } } },
    }),
    db.event.findMany({ where: visibleEventWhere(), orderBy: { startsAt: "desc" }, take: SITEMAP_MAX, select: { slug: true } }),
  ]);
  return [
    ...categories.map((c) => ({ path: `/categories/${c.slug}` })),
    ...vendors.map((v) => ({ path: `/shop/${v.slug}` })),
    ...products.map((p) => ({ path: `/shop/${p.vendor.slug}/${p.slug}`, updatedAt: p.updatedAt })),
    ...rentals.map((r) => ({ path: `/rentals/${r.vendor.slug}/${r.slug}`, updatedAt: r.updatedAt })),
    ...events.map((e) => ({ path: `/events/${e.slug}` })),
  ];
}

// ---------- Reviews (T-16) ----------
// Callers pass ids of a product/vendor already loaded through the visibility filters above;
// admin-hidden reviews are never returned or counted.

async function summarize(where: { productId: string } | { vendorId: string }): Promise<RatingSummary> {
  const aggregate = await db.review.aggregate({
    where: { ...where, ...visibleReviewWhere },
    _avg: { rating: true },
    _count: { _all: true },
  });
  return ratingSummary(aggregate);
}

/** Average stars + review count for a product, deduped per request (page + JSON-LD). */
export const getProductRating = cache((productId: string) => summarize({ productId }));

/** A shop's average over all its visible reviews. */
export const getVendorRating = cache((vendorId: string) => summarize({ vendorId }));

/** Newest visible reviews of a product, with the reviewer's name only. */
export function getProductReviews(productId: string) {
  return db.review.findMany({
    where: { productId, ...visibleReviewWhere },
    orderBy: [{ createdAt: "desc" }, { id: "asc" }],
    take: PRODUCT_REVIEWS_SHOWN,
    select: { id: true, rating: true, comment: true, createdAt: true, customer: { select: { name: true } } },
  });
}

// ---------- Wishlist (T-17) ----------

/**
 * The user's saved products, newest first. Only products that pass `visibleProductWhere` come
 * back with card data (link, price); the rest are "no longer available" with their name only.
 */
export async function getWishlist(userId: string, now: Date) {
  const items = await db.wishlistItem.findMany({
    where: { userId },
    orderBy: [{ createdAt: "desc" }, { id: "asc" }],
    take: MAX_WISHLIST_ITEMS,
    select: { productId: true, createdAt: true, product: { select: { name: true } } },
  });
  if (items.length === 0) return [];
  const visible = await db.product.findMany({
    where: { ...visibleProductWhere(now), id: { in: items.map((i) => i.productId) } },
    select: cardSelect,
  });
  return wishlistEntries(items, visible);
}

// ---------- Rentals (T-20) ----------
// Always through `visibleRentalWhere`: ACTIVE rentals of approved shops with a live subscription.

const rentalCardSelect = {
  id: true,
  name: true,
  slug: true,
  dailyPriceCents: true,
  depositCents: true,
  vendor: { select: { shopName: true, slug: true } },
  images: { orderBy: { sortOrder: "asc" }, take: 1, select: { url: true, alt: true } },
} as const;

/** One page of public rentals, newest first, optionally searched. */
export async function listRentals(filters: RentalFilters, now: Date) {
  const where = rentalListWhere(filters, now);
  const [total, rentals] = await Promise.all([
    db.rentalItem.count({ where }),
    db.rentalItem.findMany({
      where,
      orderBy: [{ createdAt: "desc" }, { id: "asc" }],
      skip: (filters.page - 1) * RENTAL_PAGE_SIZE,
      take: RENTAL_PAGE_SIZE,
      select: rentalCardSelect,
    }),
  ]);
  return { total, rentals };
}

export type RentalCardData = Awaited<ReturnType<typeof listRentals>>["rentals"][number];

/** Newest public rentals of one shop (for its shop page). */
export function getShopRentals(vendorId: string, now: Date) {
  return db.rentalItem.findMany({
    where: { ...visibleRentalWhere(now), vendorId },
    orderBy: [{ createdAt: "desc" }, { id: "asc" }],
    take: SHOP_RENTALS_SHOWN,
    select: rentalCardSelect,
  });
}

/** A public rental with everything its page shows, deduped per request (metadata + page). */
export const getVisibleRental = cache(async (vendorSlug: string, rentalSlug: string) =>
  db.rentalItem.findFirst({
    where: visibleRentalBySlugWhere(vendorSlug, rentalSlug, await requestNow()),
    select: {
      id: true,
      name: true,
      slug: true,
      description: true,
      dailyPriceCents: true,
      depositCents: true,
      quantity: true,
      vendor: { select: { shopName: true, slug: true } },
      images: { orderBy: { sortOrder: "asc" }, select: { id: true, url: true, alt: true } },
    },
  }),
);

// ---------- Events (T-22) ----------
// Always through `visibleEventWhere`: PUBLISHED events only.

const eventCardSelect = {
  id: true,
  title: true,
  slug: true,
  startsAt: true,
  endsAt: true,
  venue: true,
  city: true,
  posterUrl: true,
} as const;

/** Upcoming public events (soonest first) and the most recent past ones (newest first). */
export async function listEvents(now: Date) {
  const [upcoming, past] = await Promise.all([
    db.event.findMany({ where: upcomingEventWhere(now), orderBy: [{ startsAt: "asc" }, { id: "asc" }], take: 100, select: eventCardSelect }),
    db.event.findMany({ where: pastEventWhere(now), orderBy: [{ startsAt: "desc" }, { id: "asc" }], take: PAST_EVENTS_SHOWN, select: eventCardSelect }),
  ]);
  return { upcoming, past };
}

export type EventCardData = Awaited<ReturnType<typeof listEvents>>["upcoming"][number];

/** A public event by slug, deduped per request (metadata + page). */
export const getVisibleEvent = cache((slug: string) =>
  db.event.findFirst({
    where: { ...visibleEventWhere(), slug },
    select: { ...eventCardSelect, lineup: true, description: true, ticketUrl: true },
  }),
);
