import { NextRequest, NextResponse } from "next/server";
import { createHostedCheckout, isAllowedCheckoutReturnUrl } from "@/lib/server/whop-checkout";
import { FALLBACK_WHOP_PLAN_ID, getWhopPlanId } from "@/lib/whop-checkout";

/**
 * Dev-server twin of functions/api/checkout-session.ts.
 * Production is a static export; Cloudflare Pages serves the function.
 */
export async function POST(request: NextRequest) {
  const body = (await request.json().catch(() => ({}))) as { returnUrl?: unknown };
  const returnUrl = typeof body.returnUrl === "string" ? body.returnUrl : "";
  if (!isAllowedCheckoutReturnUrl(returnUrl)) {
    return NextResponse.json({ error: "bad_return_url" }, { status: 400 });
  }

  const apiKey = process.env.WHOP_API_KEY;
  if (!apiKey) {
    return NextResponse.json({ error: "missing_key" }, { status: 500 });
  }

  const planId = getWhopPlanId() || FALLBACK_WHOP_PLAN_ID;
  const result = await createHostedCheckout({ apiKey, planId, returnUrl });
  if ("error" in result) {
    return NextResponse.json(result, { status: 502 });
  }
  return NextResponse.json({ url: result.url });
}
