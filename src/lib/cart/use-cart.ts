"use client";

import { useSyncExternalStore } from "react";
import { addItem, parseStoredCart, removeItem, setQuantity, type CartItem } from "./cart";

/** Browser cart store (localStorage), shared across components and tabs. */

const STORAGE_KEY = "acr-cart-v1";
const EMPTY: CartItem[] = [];
const listeners = new Set<() => void>();
let cached: { raw: string | null; items: CartItem[] } | null = null;

function readRaw(): string | null {
  try {
    return window.localStorage.getItem(STORAGE_KEY);
  } catch {
    return null;
  }
}

function getSnapshot(): CartItem[] {
  const raw = readRaw();
  if (!cached || cached.raw !== raw) cached = { raw, items: parseStoredCart(raw) };
  return cached.items;
}

function write(items: CartItem[]) {
  try {
    if (items.length === 0) window.localStorage.removeItem(STORAGE_KEY);
    else window.localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
  } catch {
    // Storage unavailable (private mode / quota): the cart just won't persist.
  }
  cached = null;
  listeners.forEach((l) => l());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  const onStorage = (e: StorageEvent) => {
    if (e.key === null || e.key === STORAGE_KEY) listener();
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

export const cartActions = {
  add: (variantId: string, quantity = 1) => write(addItem(getSnapshot(), variantId, quantity)),
  setQuantity: (variantId: string, quantity: number) => write(setQuantity(getSnapshot(), variantId, quantity)),
  remove: (variantId: string) => write(removeItem(getSnapshot(), variantId)),
  clear: () => write([]),
};

const subscribeNoop = () => () => {};

/** Current cart items; `hydrated` is false during SSR and the first client render. */
export function useCart(): { items: CartItem[]; hydrated: boolean } {
  const items = useSyncExternalStore(subscribe, getSnapshot, () => EMPTY);
  const hydrated = useSyncExternalStore(subscribeNoop, () => true, () => false);
  return { items, hydrated };
}
