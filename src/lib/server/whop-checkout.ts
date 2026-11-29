/**
 * Create a Whop hosted checkout and pin the plan price to SAR.
 * Keep the Cloudflare copy in sync: functions/api/checkout-session.ts imports this file.
 */

import { isWhopCheckoutUrl } from "../whop-checkout";

const WHOP_API = "https://api.whop.com/api/v1";

const ALLOWED_RETURN_HOSTS = new Set([
  "yallacancel.com",
  "www.yallacancel.com",
  "yallacancel.pages.dev",
]);

export function isAllowedCheckoutReturnUrl(returnUrl: string): boolean {
  try {
    const url = new URL(returnUrl);
    if (url.protocol !== "https:") return false;
    const host = url.hostname.toLowerCase();
    if (ALLOWED_RETURN_HOSTS.has(host)) return true;
    return host.endsWith(".yallacancel.pages.dev");
  } catch {
    return false;
  }
}

type FetchLike = typeof fetch;

async function disableAdaptivePricing(
  fetchImpl: FetchLike,
  apiKey: string,
  planId: string,
): Promise<void> {
  const headers = {
    Authorization: `Bearer ${apiKey}`,
    "Content-Type": "application/json",
  };
  const body = JSON.stringify({ adaptive_pricing_enabled: false });
  try {
    const variants = await fetchImpl(`${WHOP_API}/variants/${encodeURIComponent(planId)}`, {
      method: "PATCH",
      headers,
      body,
    });
    if (variants.ok) return;
    await fetchImpl(`${WHOP_API}/plans/${encodeURIComponent(planId)}`, {
      method: "PATCH",
      headers,
      body,
    });
  } catch {
    /* Price lock is best-effort. Checkout still opens. */
  }
}

export async function createHostedCheckout(
  input: { apiKey: string; planId: string; returnUrl: string },
  fetchImpl: FetchLike = fetch,
): Promise<{ url: string } | { error: string }> {
  await disableAdaptivePricing(fetchImpl, input.apiKey, input.planId);

  let res: Response;
  try {
    res = await fetchImpl(`${WHOP_API}/checkout_configurations`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${input.apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        variant_id: input.planId,
        mode: "payment",
        redirect_url: input.returnUrl,
      }),
    });
  } catch {
    return { error: "checkout_config_failed" };
  }

  if (!res.ok) return { error: "checkout_config_failed" };

  const data = (await res.json().catch(() => null)) as {
    purchase_url?: unknown;
    purchaseUrl?: unknown;
  } | null;
  const url = data?.purchase_url || data?.purchaseUrl;
  if (typeof url !== "string" || !isWhopCheckoutUrl(url)) {
    return { error: "missing_purchase_url" };
  }
  return { url };
}
