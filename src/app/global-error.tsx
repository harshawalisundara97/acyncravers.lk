"use client";

import { ErrorNotice } from "@/components/layout/error-notice";
import "./globals.css";

/** Errors in the root layout itself (header, footer): replaces the whole document, so it brings its own styles. */
export default function GlobalError(props: { error: unknown; retry: () => void }) {
  return (
    <html lang="en" className="dark h-full antialiased">
      <body className="min-h-full">
        <title>Something went wrong · acyncravers.lk</title>
        <ErrorNotice {...props} />
      </body>
    </html>
  );
}
