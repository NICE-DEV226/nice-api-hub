import "server-only";

import { NextResponse } from "next/server";

/**
 * Abuse guard for the public route handlers.
 *
 * Every visitor shares ONE gateway key, so one noisy client could use up the quota of the whole site.
 * This is a best-effort brake in front of it:
 *  - browsers must call us from our own pages (cross-site requests are refused);
 *  - each address gets a small budget per minute.
 *
 * The counters live in the memory of one serverless instance, so the real limit is "per instance".
 * It stops loops and casual abuse; a hard, global limit belongs in a Vercel Firewall rate-limit rule.
 */

const WINDOW_MS = 60_000;
const buckets = new Map<string, { count: number; resetAt: number }>();

/** Vercel sets x-forwarded-for itself, the first entry is the client. */
function clientIp(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  return forwarded || request.headers.get("x-real-ip") || "unknown";
}

function sameOrigin(request: Request): boolean {
  // Browsers send Sec-Fetch-Site on every request; "none" is a direct navigation, never a fetch to an API.
  const site = request.headers.get("sec-fetch-site");
  if (site && site !== "same-origin") return false;
  const origin = request.headers.get("origin");
  if (origin) {
    try {
      return new URL(origin).host === request.headers.get("host");
    } catch {
      return false;
    }
  }
  return true;
}

/** Returns an error response when the request must be refused, or null to carry on. */
export function guard(request: Request, name: string, maxPerMinute: number): NextResponse | null {
  if (!sameOrigin(request)) {
    return NextResponse.json({ code: "forbidden", detail: "This endpoint is only for this site." }, { status: 403 });
  }

  const now = Date.now();
  if (buckets.size > 5000) for (const [key, b] of buckets) if (b.resetAt <= now) buckets.delete(key);

  const key = `${name}:${clientIp(request)}`;
  const bucket = buckets.get(key);
  if (!bucket || bucket.resetAt <= now) {
    buckets.set(key, { count: 1, resetAt: now + WINDOW_MS });
    return null;
  }
  bucket.count++;
  if (bucket.count > maxPerMinute) {
    const retryAfter = Math.max(1, Math.ceil((bucket.resetAt - now) / 1000));
    return NextResponse.json(
      { code: "rate_limited", detail: `Too many requests. Try again in ${retryAfter} seconds.` },
      { status: 429, headers: { "retry-after": String(retryAfter) } },
    );
  }
  return null;
}
