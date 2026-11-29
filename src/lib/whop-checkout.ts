/**
 * Whop hosted checkout. Production builds always hit live Whop (`whop.com`).
 * Sandbox (`sandbox.whop.com`) is opt-in for `next dev` only.
 *
 * Embedded checkout is not used: a hidden product returns
 * "This checkout is no longer available" inside the iframe, while
 * `whop.com/checkout/{plan}` still renders the card form.
 */

export type WhopCheckoutEnvironment = "production" | "sandbox";

/** Fallback live plan. Override with NEXT_PUBLIC_WHOP_PLAN_ID; do not invent IDs. */
export const FALLBACK_WHOP_PLAN_ID = "plan_3E0V8cxU8VYXI";

export function getWhopPlanId(): string {
  const fromEnv = process.env.NEXT_PUBLIC_WHOP_PLAN_ID?.trim();
  return fromEnv || FALLBACK_WHOP_PLAN_ID;
}

/**
 * `next build` (Cloudflare Pages prod and preview) inlines NODE_ENV=production,
 * so this cannot return sandbox on a shipped site even if
 * NEXT_PUBLIC_WHOP_ENVIRONMENT=sandbox is set in Pages env.
 */
export function getWhopCheckoutEnvironment(): WhopCheckoutEnvironment {
  if (process.env.NODE_ENV === "production") return "production";
  if (process.env.NEXT_PUBLIC_WHOP_ENVIRONMENT === "sandbox") return "sandbox";
  return "production";
}

export function whopCheckoutOrigin(environment: WhopCheckoutEnvironment = "production"): string {
  return environment === "sandbox" ? "https://sandbox.whop.com" : "https://whop.com";
}

/** Page we send the buyer back to. Whop appends payment_id and status. */
export function checkoutReturnUrl(origin: string, pathname: string): string {
  const url = new URL(pathname || "/", origin);
  url.searchParams.set("whop_return", "1");
  return url.toString();
}

/** Direct plan link. Works while the product is hidden. Used when the session API is down. */
export function hostedCheckoutUrl(
  planId: string,
  returnUrl: string,
  environment: WhopCheckoutEnvironment = "production",
): string {
  const url = new URL(`${whopCheckoutOrigin(environment)}/checkout/${planId}`);
  url.searchParams.set("redirect_url", returnUrl);
  return url.toString();
}

export function isWhopCheckoutUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return (
      url.protocol === "https:" &&
      (url.hostname === "whop.com" || url.hostname === "sandbox.whop.com") &&
      url.pathname.startsWith("/checkout/")
    );
  } catch {
    return false;
  }
}

const FAILED_STATUS = new Set(["failed", "canceled", "cancelled", "error"]);

export type CheckoutReturn =
  | { kind: "paid"; paymentId: string }
  | { kind: "failed" }
  | { kind: "missing_id" }
  | { kind: "none" };

/** Read the buyer landing on our site after hosted checkout. */
export function readCheckoutReturn(search: string): CheckoutReturn {
  const rawSearch = search.startsWith("?") ? search.slice(1) : search;
  const params = new URLSearchParams(rawSearch);
  const paymentId = params.get("payment_id") || params.get("payment") || "";
  const status = (params.get("status") || "").toLowerCase();
  const markedReturn = params.get("whop_return") === "1";

  if (FAILED_STATUS.has(status)) return { kind: "failed" };
  if (paymentId.startsWith("pay_")) return { kind: "paid", paymentId };
  if (markedReturn || status === "success" || status === "succeeded") {
    return { kind: "missing_id" };
  }
  return { kind: "none" };
}

const CHECKOUT_QUERY_KEYS = ["payment_id", "payment", "status", "state_id", "whop_return"];

export function withoutCheckoutParams(href: string): string {
  const url = new URL(href);
  for (const key of CHECKOUT_QUERY_KEYS) url.searchParams.delete(key);
  return url.pathname + url.search;
}

/**
 * Prefer a checkout configuration (Whop appends payment_id to its redirect_url).
 * Fall back to the plan link, which already renders the card form.
 */
export async function resolveHostedCheckoutUrl(
  planId: string,
  returnUrl: string,
  environment: WhopCheckoutEnvironment = getWhopCheckoutEnvironment(),
): Promise<string> {
  const fallback = hostedCheckoutUrl(planId, returnUrl, environment);
  if (!returnUrl.startsWith("https://")) return fallback;

  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 8000);
  try {
    const res = await fetch("/api/checkout-session", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ returnUrl }),
      signal: ctrl.signal,
    });
    if (!res.ok) return fallback;
    const data = (await res.json()) as { url?: unknown };
    if (typeof data.url === "string" && isWhopCheckoutUrl(data.url)) return data.url;
    return fallback;
  } catch {
    return fallback;
  } finally {
    clearTimeout(timer);
  }
}
