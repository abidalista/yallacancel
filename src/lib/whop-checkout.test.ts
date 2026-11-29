import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, it } from "node:test";
import { createHostedCheckout, isAllowedCheckoutReturnUrl } from "./server/whop-checkout";
import {
  FALLBACK_WHOP_PLAN_ID,
  checkoutReturnUrl,
  getWhopCheckoutEnvironment,
  getWhopPlanId,
  hostedCheckoutUrl,
  isWhopCheckoutUrl,
  readCheckoutReturn,
  withoutCheckoutParams,
} from "./whop-checkout";

const originalNodeEnv = process.env.NODE_ENV;
const originalWhopEnv = process.env.NEXT_PUBLIC_WHOP_ENVIRONMENT;
const originalPlanId = process.env.NEXT_PUBLIC_WHOP_PLAN_ID;

afterEach(() => {
  process.env.NODE_ENV = originalNodeEnv;
  if (originalWhopEnv === undefined) delete process.env.NEXT_PUBLIC_WHOP_ENVIRONMENT;
  else process.env.NEXT_PUBLIC_WHOP_ENVIRONMENT = originalWhopEnv;
  if (originalPlanId === undefined) delete process.env.NEXT_PUBLIC_WHOP_PLAN_ID;
  else process.env.NEXT_PUBLIC_WHOP_PLAN_ID = originalPlanId;
});

describe("getWhopCheckoutEnvironment", () => {
  it("production NODE_ENV always uses live Whop", () => {
    process.env.NODE_ENV = "production";
    process.env.NEXT_PUBLIC_WHOP_ENVIRONMENT = "sandbox";
    assert.equal(getWhopCheckoutEnvironment(), "production");
  });

  it("sandbox is opt-in for non-production only", () => {
    process.env.NODE_ENV = "development";
    process.env.NEXT_PUBLIC_WHOP_ENVIRONMENT = "sandbox";
    assert.equal(getWhopCheckoutEnvironment(), "sandbox");
  });

  it("defaults to live Whop in development", () => {
    process.env.NODE_ENV = "development";
    delete process.env.NEXT_PUBLIC_WHOP_ENVIRONMENT;
    assert.equal(getWhopCheckoutEnvironment(), "production");
  });
});

describe("getWhopPlanId", () => {
  it("uses the existing fallback when env is empty", () => {
    delete process.env.NEXT_PUBLIC_WHOP_PLAN_ID;
    assert.equal(getWhopPlanId(), FALLBACK_WHOP_PLAN_ID);
    assert.match(FALLBACK_WHOP_PLAN_ID, /^plan_/);
  });
});

describe("PaywallModal checkout wiring", () => {
  it("sends the buyer to hosted checkout and fires checkout_clicked", () => {
    const source = readFileSync(
      join(process.cwd(), "src/components/PaywallModal.tsx"),
      "utf8",
    );
    assert.doesNotMatch(source, /WhopCheckoutEmbed/);
    assert.doesNotMatch(source, /environment=["']sandbox["']/);
    assert.match(source, /resolveHostedCheckoutUrl/);
    assert.match(source, /getWhopCheckoutEnvironment/);
    assert.match(source, /track\("checkout_clicked"/);
    assert.match(source, /price:\s*PRICE_SAR/);
    assert.match(source, /currency:\s*PRICE_CURRENCY/);
    assert.match(source, /path:/);
    assert.match(source, /دفعت وما انفتح؟ الصق رقم الإيصال/);
  });
});

describe("hosted checkout url", () => {
  it("uses the plan page, not the embedded checkout", () => {
    const url = new URL(
      hostedCheckoutUrl(
        FALLBACK_WHOP_PLAN_ID,
        checkoutReturnUrl("https://yallacancel.com", "/"),
      ),
    );
    assert.equal(url.origin, "https://whop.com");
    assert.equal(url.pathname, `/checkout/${FALLBACK_WHOP_PLAN_ID}`);
    assert.equal(url.searchParams.get("redirect_url"), "https://yallacancel.com/?whop_return=1");
    assert.equal(url.pathname.includes("/embedded/"), false);
  });

  it("keeps sandbox on the sandbox host", () => {
    const url = hostedCheckoutUrl("plan_test", "https://yallacancel.com/?whop_return=1", "sandbox");
    assert.match(url, /^https:\/\/sandbox\.whop\.com\/checkout\/plan_test/);
  });
});

describe("readCheckoutReturn", () => {
  it("reads payment_id and the payment alias", () => {
    assert.deepEqual(readCheckoutReturn("?whop_return=1&payment_id=pay_abc&status=success"), {
      kind: "paid",
      paymentId: "pay_abc",
    });
    assert.deepEqual(readCheckoutReturn("?payment=pay_xyz&status=succeeded"), {
      kind: "paid",
      paymentId: "pay_xyz",
    });
  });

  it("does not treat a failed return as paid", () => {
    assert.deepEqual(readCheckoutReturn("?payment_id=pay_abc&status=failed"), { kind: "failed" });
    assert.deepEqual(readCheckoutReturn("?status=canceled"), { kind: "failed" });
  });

  it("asks for the receipt when Whop returns without a payment id", () => {
    assert.deepEqual(readCheckoutReturn("?whop_return=1"), { kind: "missing_id" });
    assert.deepEqual(readCheckoutReturn(""), { kind: "none" });
  });

  it("strips checkout params from the return url", () => {
    assert.equal(
      withoutCheckoutParams("https://yallacancel.com/?whop_return=1&payment_id=pay_abc&status=success"),
      "/",
    );
  });
});

describe("checkout session", () => {
  it("only allows our https hosts", () => {
    assert.equal(isAllowedCheckoutReturnUrl("https://yallacancel.com/?whop_return=1"), true);
    assert.equal(isAllowedCheckoutReturnUrl("https://preview.yallacancel.pages.dev/?whop_return=1"), true);
    assert.equal(isAllowedCheckoutReturnUrl("http://yallacancel.com/"), false);
    assert.equal(isAllowedCheckoutReturnUrl("https://evil.example/?whop_return=1"), false);
  });

  it("turns off adaptive pricing and returns the hosted purchase url", async () => {
    const calls: { url: string; method: string; body: string }[] = [];
    const fetchImpl: typeof fetch = async (input, init) => {
      const body = typeof init?.body === "string" ? init.body : "";
      calls.push({ url: String(input), method: init?.method || "GET", body });
      if (String(input).includes("/variants/")) return new Response("{}", { status: 200 });
      return new Response(
        JSON.stringify({ purchase_url: "https://whop.com/checkout/ch_test/" }),
        { status: 200 },
      );
    };

    const result = await createHostedCheckout(
      {
        apiKey: "test-key",
        planId: FALLBACK_WHOP_PLAN_ID,
        returnUrl: "https://yallacancel.com/?whop_return=1",
      },
      fetchImpl,
    );

    assert.deepEqual(result, { url: "https://whop.com/checkout/ch_test/" });
    assert.equal(calls[0]?.method, "PATCH");
    assert.match(calls[0]?.body || "", /"adaptive_pricing_enabled":false/);
    assert.equal(calls[1]?.method, "POST");
    assert.match(calls[1]?.body || "", /"redirect_url":"https:\/\/yallacancel.com\/\?whop_return=1"/);
    assert.equal(isWhopCheckoutUrl("https://evil.example/checkout/ch_test"), false);
  });

  it("rejects a purchase url that is not Whop", async () => {
    const fetchImpl: typeof fetch = async (input) => {
      if (String(input).includes("/variants/")) return new Response("{}", { status: 200 });
      return new Response(JSON.stringify({ purchase_url: "https://evil.example/checkout/x" }), {
        status: 200,
      });
    };
    const result = await createHostedCheckout(
      { apiKey: "test-key", planId: "plan_x", returnUrl: "https://yallacancel.com/" },
      fetchImpl,
    );
    assert.deepEqual(result, { error: "missing_purchase_url" });
  });
});
