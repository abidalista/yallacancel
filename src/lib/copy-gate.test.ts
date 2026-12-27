import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { basename, join, relative } from "node:path";
import { describe, it } from "node:test";
import {
  formatCoverageDate,
  formatPriceOnce,
  PRICE_CURRENCY,
  PRICE_LABEL,
  PRICE_SAR,
  statementSpanDays,
} from "./format";
import { PRIVACY_ONE_LINER, translations } from "./i18n";

const ROOT = process.cwd();

function walkFiles(dir: string, ext: Set<string>, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    if (name === "node_modules" || name === ".git" || name === "out" || name === ".next") continue;
    const full = join(dir, name);
    const st = statSync(full);
    if (st.isDirectory()) walkFiles(full, ext, out);
    else if (ext.has(name.slice(name.lastIndexOf(".")))) out.push(full);
  }
  return out;
}

describe("ABI-150 public name", () => {
  it("i18n appName is Yalla Cancel / يلا كانسل", () => {
    assert.equal(translations.ar.appName, "يلا كانسل");
    assert.equal(translations.en.appName, "Yalla Cancel");
  });

  it("customer-facing src has no أبدالستا / Abidalista / عبدالله ليستا", () => {
    const files = walkFiles(join(ROOT, "src"), new Set([".ts", ".tsx", ".js", ".jsx", ".html"]))
      .filter((f) => !f.endsWith(".test.ts"));
    const banned = /أبدالستا|Abidalista|عبدالله ليستا/;
    for (const file of files) {
      const text = readFileSync(file, "utf8");
      assert.equal(banned.test(text), false, relative(ROOT, file));
    }
  });
});

describe("ABI-151 pricing CTA", () => {
  it("pricing card scrolls to upload and does not open the paywall", () => {
    const page = readFileSync(join(ROOT, "src/app/page.tsx"), "utf8");
    const pricingIdx = page.indexOf('id="pricing"');
    assert.ok(pricingIdx > 0);
    const pricingChunk = page.slice(pricingIdx, page.indexOf("{/* FAQ */}", pricingIdx));
    assert.match(pricingChunk, /getElementById\("upload"\)\?\.scrollIntoView/);
    assert.doesNotMatch(pricingChunk, /setShowPaywall\(true\)/);
    assert.match(pricingChunk, /حلل كشف حسابك/);
  });

  it("paywall open stays on the results teaser only", () => {
    const page = readFileSync(join(ROOT, "src/app/page.tsx"), "utf8");
    const opens = page.match(/setShowPaywall\(true\)/g) ?? [];
    assert.equal(opens.length, 1);
    assert.ok(page.indexOf("needsPaywall") < page.indexOf("setShowPaywall(true)"));
  });
});

describe("ABI-152 privacy one-liner", () => {
  it("exports the same AR+EN sentence", () => {
    assert.equal(
      PRIVACY_ONE_LINER.ar,
      "معاينة CSV تبقى في المتصفح. ملف PDF أو الفحص المدفوع يروح للسيرفر للذكاء الاصطناعي ثم ينحذف. ما نخزن شيء بعد التقرير."
    );
    assert.equal(
      PRIVACY_ONE_LINER.en,
      "A CSV preview stays in the browser. A PDF or the paid scan is sent to our server for AI, then deleted. Nothing is stored after the report."
    );
    assert.equal(translations.ar.privacyDesc, PRIVACY_ONE_LINER.ar);
    assert.equal(translations.en.privacyDesc, PRIVACY_ONE_LINER.en);
    assert.doesNotMatch(PRIVACY_ONE_LINER.ar, /[—–]/);
    assert.doesNotMatch(PRIVACY_ONE_LINER.en, /[—–]/);
  });

  it("src UI does not claim on-device analysis", () => {
    const files = walkFiles(join(ROOT, "src"), new Set([".ts", ".tsx"]))
      .filter((f) => !f.endsWith(".test.ts"));
    const banned = /على جهازك|on your device|never leaves the device|on-device/i;
    for (const file of files) {
      const text = readFileSync(file, "utf8");
      assert.equal(banned.test(text), false, relative(ROOT, file));
    }
  });
});

describe("IH feedback coverage", () => {
  it("formats a statement window without ar-SA digits or hyphens", () => {
    assert.equal(formatCoverageDate("2025-11-01"), "1 Nov 2025");
    assert.equal(formatCoverageDate("01/11/2025"), "1 Nov 2025");
    assert.equal(statementSpanDays("2025-11-01", "2025-11-30"), 29);
    assert.equal(statementSpanDays("01/11/2025", "30/11/2025"), 29);
  });

  it("upload asks for 12 months and does not cap the window at 2 to 3", () => {
    const upload = readFileSync(join(ROOT, "src/components/UploadZone.tsx"), "utf8");
    assert.match(upload, /Drop up to 12 months of statements/);
    assert.doesNotMatch(upload, /2 or 3 months max/);
    assert.doesNotMatch(upload, /كحد أقصى/);
    const page = readFileSync(join(ROOT, "src/app/page.tsx"), "utf8");
    assert.match(page, /Not a subscription/);
    assert.match(page, /مو اشتراك/);
    assert.match(page, /recurring charges to review/);
  });
});

describe("ABI-153 product price", () => {
  it("formatPriceOnce is always 49 SAR", () => {
    assert.equal(PRICE_SAR, 49);
    assert.equal(PRICE_CURRENCY, "SAR");
    assert.equal(PRICE_LABEL, "49 SAR");
    assert.equal(formatPriceOnce(), "49 SAR");
    assert.equal(formatPriceOnce(true), "49 SAR");
    assert.equal(formatPriceOnce(false), "49 SAR");
  });

  it("src product copy has no 49 ريال / 49 Riyal", () => {
    const files = walkFiles(join(ROOT, "src"), new Set([".ts", ".tsx"]))
      .filter((f) => !f.endsWith(".test.ts"));
    const banned = /49\s*ريال|٤٩\s*ريال|49\s*Riyal/i;
    for (const file of files) {
      const text = readFileSync(file, "utf8");
      assert.equal(banned.test(text), false, relative(ROOT, file));
    }
  });
});

describe("ABI-156 canonical host", () => {
  it("public HTML and sitemap stay on yallacancel.com", () => {
    const files = [
      ...walkFiles(join(ROOT, "public"), new Set([".html", ".xml"])),
    ];
    assert.ok(files.length > 10);
    for (const file of files) {
      const text = readFileSync(file, "utf8");
      assert.doesNotMatch(text, /yallacancel\.sa/, relative(ROOT, file));
    }
    const sitemap = readFileSync(join(ROOT, "public/sitemap.xml"), "utf8");
    assert.match(sitemap, /https:\/\/yallacancel\.com\//);
  });

  it("every public cancel-*.html has a yallacancel.com canonical", () => {
    const files = walkFiles(join(ROOT, "public"), new Set([".html"]))
      .filter((f) => /\/cancel-[^/]+\.html$/.test(f));
    assert.ok(files.length > 10);
    for (const file of files) {
      const text = readFileSync(file, "utf8");
      const slug = basename(file).replace(/\.html$/, "");
      assert.match(
        text,
        new RegExp(`rel="canonical" href="https://yallacancel\\.com/${slug.replaceAll(".", "\\.")}"`),
        relative(ROOT, file),
      );
    }
  });
});

describe("pretty production URLs", () => {
  it("sitemap locs use the URLs Cloudflare serves", () => {
    const sitemap = readFileSync(join(ROOT, "public/sitemap.xml"), "utf8");
    const locs = [...sitemap.matchAll(/<loc>(.*?)<\/loc>/g)].map((m) => m[1]);
    assert.equal(locs.length, 215);
    assert.ok(locs.includes("https://yallacancel.com/"));
    assert.ok(locs.includes("https://yallacancel.com/guides"));
    assert.ok(locs.includes("https://yallacancel.com/blog/"));
    assert.ok(locs.includes("https://yallacancel.com/cancel-netflix"));
    assert.ok(locs.includes("https://yallacancel.com/privacy"));
    for (const loc of locs) {
      assert.doesNotMatch(loc, /\.html(?:$|[?#])/);
      assert.notEqual(loc, "https://yallacancel.com/guides/");
    }
  });

  it("public HTML canonicals, og:url, and internal links skip .html", () => {
    const files = walkFiles(join(ROOT, "public"), new Set([".html"]))
      .filter((f) => !basename(f).startsWith("google"));
    assert.ok(files.length > 10);
    const htmlHref = /(?:href|content)="([^"]+)"/g;
    for (const file of files) {
      const text = readFileSync(file, "utf8");
      for (const match of text.matchAll(htmlHref)) {
        const value = match[1];
        if (value.startsWith("mailto:") || (value.startsWith("http") && !value.includes("yallacancel.com"))) {
          continue;
        }
        assert.doesNotMatch(value, /\.html(?:$|[?#])/, `${relative(ROOT, file)} -> ${value}`);
      }
      const canonical = text.match(/rel="canonical" href="([^"]+)"/);
      if (canonical) {
        assert.doesNotMatch(canonical[1], /\.html(?:$|[?#])/);
      }
    }
  });

  it("app links use pretty guide, privacy, and blog URLs", () => {
    const guides = readFileSync(join(ROOT, "src/app/guides/page.tsx"), "utf8");
    const card = readFileSync(join(ROOT, "src/components/SubscriptionCard.tsx"), "utf8");
    const home = readFileSync(join(ROOT, "src/app/page.tsx"), "utf8");
    const header = readFileSync(join(ROOT, "src/components/Header.tsx"), "utf8");
    assert.match(guides, /href=\{`\/\$\{g\.slug\}`\}/);
    assert.doesNotMatch(guides, /\.html/);
    assert.match(card, /href=\{`\/\$\{cancelInfo!\.guideSlug\}`\}/);
    assert.doesNotMatch(card, /guideSlug\}\.html/);
    assert.match(home, /href="\/privacy"/);
    assert.doesNotMatch(home, /privacy\.html/);
    assert.match(header, /href="\/blog\/"/);
  });
});

const HIGH_INTENT_GUIDES = [
  "cancel-netflix.html",
  "cancel-shahid.html",
  "cancel-hungerstation-pro.html",
  "cancel-stc.html",
  "cancel-youtube-premium.html",
  "cancel-icloud.html",
  "cancel-chatgpt.html",
  "cancel-jahez-plus.html",
  "cancel-careem-plus.html",
  "cancel-noon-vip.html",
] as const;

describe("ABI-144/145 guide CTAs", () => {
  it("10 high-intent guides have an above-the-fold ارفع كشفك CTA to /?utm_source=seo_guide", () => {
    for (const name of HIGH_INTENT_GUIDES) {
      const text = readFileSync(join(ROOT, "public", name), "utf8");
      const contentIdx = text.indexOf('class="content"');
      assert.ok(contentIdx > 0, name);
      const fold = text.slice(0, contentIdx);
      assert.match(fold, /ارفع كشفك/, name);
      assert.match(fold, /href="\/\?utm_source=seo_guide"/, name);
      assert.match(fold, /49 SAR/, name);
      assert.match(fold, /معاينة CSV تبقى في المتصفح/, name);
      assert.doesNotMatch(fold, /تحليل على جهازك|on-device|never leaves the device/i, name);
      assert.doesNotMatch(fold, /[—–]/, name);
    }
  });
});
