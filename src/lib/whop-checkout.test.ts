import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, it } from "node:test";
import {
  FALLBACK_WHOP_PLAN_ID,
  getWhopCheckoutEnvironment,
  getWhopCheckoutReturnUrl,
  getWhopHostedCheckoutUrl,
  getWhopPlanId,
  readWhopCheckoutReturn,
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

describe("getWhopHostedCheckoutUrl", () => {
  it("points live builds at whop.com/checkout/{plan}", () => {
    process.env.NODE_ENV = "production";
    assert.equal(
      getWhopHostedCheckoutUrl("plan_3E0V8cxU8VYXI"),
      "https://whop.com/checkout/plan_3E0V8cxU8VYXI",
    );
  });
});

describe("getWhopCheckoutReturnUrl", () => {
  it("keeps whop_return on the current path", () => {
    assert.equal(
      getWhopCheckoutReturnUrl("https://yallacancel.com", "/"),
      "https://yallacancel.com/?whop_return=1",
    );
  });
});

describe("readWhopCheckoutReturn", () => {
  it("accepts Elements payment + succeeded", () => {
    const got = readWhopCheckoutReturn("?payment=pay_abc&status=succeeded&whop_return=1");
    assert.equal(got.ok, true);
    assert.equal(got.paymentId, "pay_abc");
  });

  it("accepts older payment_id + success", () => {
    const got = readWhopCheckoutReturn("payment_id=pay_old&status=success");
    assert.equal(got.ok, true);
    assert.equal(got.paymentId, "pay_old");
  });

  it("rejects a missing or fake receipt", () => {
    assert.equal(readWhopCheckoutReturn("?status=succeeded").ok, false);
    assert.equal(readWhopCheckoutReturn("?payment=whop_paid&status=succeeded").ok, false);
    assert.equal(readWhopCheckoutReturn("?payment=pay_abc&status=failed").ok, false);
  });
});

describe("PaywallModal checkout wiring", () => {
  it("uses Whop Elements, live environment helper, hosted fallback, and checkout_clicked", () => {
    const source = readFileSync(
      join(process.cwd(), "src/components/PaywallModal.tsx"),
      "utf8",
    );
    assert.match(source, /from "@whop\/elements-react"/);
    assert.match(source, /<CheckoutElement/);
    assert.match(source, /plan=\{planId\}/);
    assert.match(source, /environment=\{checkoutEnvironment\}/);
    assert.doesNotMatch(source, /environment=["']sandbox["']/);
    assert.doesNotMatch(source, /WhopCheckoutEmbed/);
    assert.match(source, /getWhopHostedCheckoutUrl/);
    assert.match(source, /track\("checkout_clicked"/);
    assert.match(source, /price:\s*PRICE_SAR/);
    assert.match(source, /currency:\s*PRICE_CURRENCY/);
    assert.match(source, /path:/);
  });
});
