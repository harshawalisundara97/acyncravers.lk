"use client";

import { ErrorNotice } from "@/components/layout/error-notice";

/** Unexpected errors on any page; the header and footer stay. */
export default function ErrorPage(props: { error: unknown; retry: () => void }) {
  return <ErrorNotice {...props} />;
}
