/**
 * Security headers for every response (T-24), used by `next.config.ts`. HSTS is added by Vercel.
 *
 * The enforced policy holds only rules that can't break a page. The full policy is Report-Only: browsers log what
 * it would block and block nothing. To enforce it, send `fullPolicy` as `Content-Security-Policy` instead. It needs
 * 'unsafe-inline' scripts because a nonce would make every page dynamic (no prerendering).
 */
const ENFORCED = "frame-ancestors 'none'; base-uri 'self'; object-src 'none'";

function fullPolicy(dev: boolean): string {
  return [
    "default-src 'self'",
    `script-src 'self' 'unsafe-inline'${dev ? " 'unsafe-eval'" : ""}`, // React needs eval in development only
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com", // the home page hero loads its fonts from Google
    "font-src 'self' https://fonts.gstatic.com",
    // api.cloudinary.com: private documents shown to admins. cdn.21st.dev: hero pictures, until T-30.
    "img-src 'self' data: blob: https://res.cloudinary.com https://api.cloudinary.com https://cdn.21st.dev",
    `connect-src 'self' https://api.cloudinary.com${dev ? " ws:" : ""}`,
    "form-action 'self' https://sandbox.payhere.lk https://www.payhere.lk https://accounts.google.com",
    "base-uri 'self'",
    "object-src 'none'",
  ].join("; ");
}

export function securityHeaders({ dev, publicSite = true }: { dev: boolean; publicSite?: boolean }): { key: string; value: string }[] {
  return [
    { key: "X-Frame-Options", value: "DENY" },
    { key: "X-Content-Type-Options", value: "nosniff" },
    { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
    { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
    { key: "Content-Security-Policy", value: ENFORCED },
    { key: "Content-Security-Policy-Report-Only", value: fullPolicy(dev) },
    ...(publicSite ? [] : [{ key: "X-Robots-Tag", value: "noindex, nofollow" }]), // Preview copies stay out of search engines
  ];
}
