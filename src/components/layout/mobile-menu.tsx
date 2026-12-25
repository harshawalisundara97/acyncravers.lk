"use client";

import type { ReactNode } from "react";

/** The phone menu's <details>. Closes on a link tap: the header stays mounted between pages, so it would stay open. */
export function MobileMenu({ children }: { children: ReactNode }) {
  return (
    <details
      className="group relative lg:hidden"
      onClick={(e) => {
        if ((e.target as Element).closest("a")) e.currentTarget.open = false;
      }}
    >
      {children}
    </details>
  );
}
