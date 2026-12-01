/**
 * Whop checkout host + plan. Production builds always hit live Whop
 * (`whop.com`). Sandbox (`sandbox.whop.com`) is opt-in for `next dev` only.
 */

export type WhopCheckoutEnvironment = "production" | "sandbox";

/** Fallback live plan. Override with NEXT_PUBLIC_WHOP_PLAN_ID; do not invent IDs. */
export const FALLBACK_WHOP_PLAN_ID = "plan_3E0V8cxU8VYXI";

export function getWhopPlanId(): string {
  const fromEnv = process.env.NEXT_PUBLIC_WHOP_PLAN_ID?.trim();
  return fromEnv || FALLBACK_WHOP_PLAN_ID;
}

/**
 * Hosted checkout host:
 * - production → https://whop.com/checkout/{planId}
 * - sandbox → https://sandbox.whop.com/checkout/{planId} (`next dev` only)
 *
 * `next build` (Cloudflare Pages prod and preview) inlines NODE_ENV=production,
 * so this cannot return sandbox on a shipped site even if
 * NEXT_PUBLIC_WHOP_ENVIRONMENT=sandbox is set in Pages env.
 */
export function getWhopCheckoutEnvironment(): WhopCheckoutEnvironment {
  if (process.env.NODE_ENV === "production") return "production";
  if (process.env.NEXT_PUBLIC_WHOP_ENVIRONMENT === "sandbox") return "sandbox";
  return "production";
}

export function getWhopCheckoutOrigin(
  environment: WhopCheckoutEnvironment = getWhopCheckoutEnvironment(),
): string {
  return environment === "sandbox" ? "https://sandbox.whop.com" : "https://whop.com";
}

/** Live hosted checkout for the pay CTA. Apple Pay / Google Pay live here. */
export function getWhopHostedCheckoutUrl(
  planId: string = getWhopPlanId(),
  environment: WhopCheckoutEnvironment = getWhopCheckoutEnvironment(),
): string {
  return `${getWhopCheckoutOrigin(environment)}/checkout/${planId}`;
}

export function getWhopCheckoutReturnUrl(origin: string, pathname: string): string {
  const path = pathname || "/";
  return `${origin}${path}?whop_return=1`;
}

/**
 * Hosted / Elements return: `payment` + `status=succeeded`.
 * Older embeds used `payment_id` + `status=success`.
 */
export function readWhopCheckoutReturn(search: string): {
  paymentId: string | null;
  ok: boolean;
} {
  const params = new URLSearchParams(search.startsWith("?") ? search.slice(1) : search);
  const raw = params.get("payment") || params.get("payment_id");
  const paymentId = raw && raw.startsWith("pay_") ? raw : null;
  const status = params.get("status");
  const statusOk = !status || status === "success" || status === "succeeded";
  return { paymentId, ok: Boolean(paymentId) && statusOk };
}
