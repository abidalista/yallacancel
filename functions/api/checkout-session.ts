/**
 * Cloudflare Pages Function — start Whop hosted checkout.
 * Keep in sync with src/app/api/checkout-session/route.ts.
 */

import { createHostedCheckout, isAllowedCheckoutReturnUrl } from "../../src/lib/server/whop-checkout";
import { FALLBACK_WHOP_PLAN_ID } from "../../src/lib/whop-checkout";

export async function onRequestPost(context: {
  request: Request;
  env: Record<string, string | undefined>;
}): Promise<Response> {
  try {
    const body = (await context.request.json().catch(() => ({}))) as { returnUrl?: unknown };
    const returnUrl = typeof body.returnUrl === "string" ? body.returnUrl : "";
    if (!isAllowedCheckoutReturnUrl(returnUrl)) {
      return Response.json({ error: "bad_return_url" }, { status: 400 });
    }

    const apiKey = context.env.WHOP_API_KEY;
    if (!apiKey) {
      return Response.json({ error: "missing_key" }, { status: 500 });
    }

    const fromEnv = context.env.NEXT_PUBLIC_WHOP_PLAN_ID?.trim();
    const planId = fromEnv || FALLBACK_WHOP_PLAN_ID;
    const result = await createHostedCheckout({ apiKey, planId, returnUrl });
    if ("error" in result) {
      return Response.json(result, { status: 502 });
    }
    return Response.json({ url: result.url });
  } catch {
    return Response.json({ error: "checkout_config_failed" }, { status: 500 });
  }
}
