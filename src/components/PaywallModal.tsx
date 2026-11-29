"use client";

import { useEffect, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { X, FolderOpen, FileDown, Link2, BookOpen, Zap } from "lucide-react";
import { PRICE_LABEL, PRICE_SAR, PRICE_CURRENCY, normalizeAccessCode, formatHeadlineYearly, subscriptionCountLabel } from "@/lib/format";
import { track as capturePostHog, POSTHOG_EVENTS } from "@/lib/analytics";
import { track } from "@/lib/track";
import {
  checkoutReturnUrl,
  getWhopCheckoutEnvironment,
  getWhopPlanId,
  resolveHostedCheckoutUrl,
} from "@/lib/whop-checkout";
import Ltr from "@/components/Ltr";

interface PaywallModalProps {
  locale: "ar" | "en";
  hiddenCount?: number;
  hiddenYearlySar?: number;
  receiptPrompt?: boolean;
  onClose: () => void;
  onPaymentSuccess: (receiptId: string) => void;
  onBeforeCheckout?: () => Promise<void> | void;
}

const FEATURES_AR = [
  { icon: Link2, text: "روابط إلغاء للخدمات المعروفة. إذا ما فيه رابط نكتب ذلك" },
  { icon: FolderOpen, text: "أسماء كل الاشتراكات بدون تمويه" },
  { icon: FileDown, text: "المبلغ السنوي الكامل واضح" },
  { icon: BookOpen, text: "صفحة إلغاء مباشرة بدل البحث العشوائي" },
];

const FEATURES_EN = [
  { icon: Link2, text: "Cancel links for services we recognize. No link? We say so" },
  { icon: FolderOpen, text: "Unblur every subscription name" },
  { icon: FileDown, text: "Full yearly spend, clearly listed" },
  { icon: BookOpen, text: "A cancel page instead of hunting for it" },
];

const DEV_UNLOCK = process.env.NEXT_PUBLIC_DEV_UNLOCK === "true";

export default function PaywallModal({
  locale,
  hiddenCount = 0,
  hiddenYearlySar = 0,
  receiptPrompt = false,
  onClose,
  onPaymentSuccess,
  onBeforeCheckout,
}: PaywallModalProps) {
  const ar = locale === "ar";
  const features = ar ? FEATURES_AR : FEATURES_EN;
  const [showCode, setShowCode] = useState(receiptPrompt);
  const [accessCode, setAccessCode] = useState("");
  const [codeError, setCodeError] = useState(false);
  const [receiptMissing, setReceiptMissing] = useState(receiptPrompt);
  const [checkoutError, setCheckoutError] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const planId = getWhopPlanId();
  const checkoutEnvironment = getWhopCheckoutEnvironment();
  const hasHiddenValue = hiddenCount > 0 && hiddenYearlySar > 0;

  useEffect(() => {
    const props = {
      locale,
      plan_id: planId,
      hidden_count: hiddenCount,
      hidden_yearly_sar: Math.round(hiddenYearlySar),
    };
    capturePostHog(POSTHOG_EVENTS.PAYWALL_VIEWED, props);
    capturePostHog(POSTHOG_EVENTS.PAYWALL_VIEW, props);
  }, [locale, planId, hiddenCount, hiddenYearlySar]);

  function submitAccessCode() {
    const raw = accessCode.trim();
    // Recovery: paste Whop receipt id (pay_…) from dashboard email / support
    if (/^pay_[A-Za-z0-9]+$/.test(raw)) {
      setCodeError(false);
      capturePostHog(POSTHOG_EVENTS.CHECKOUT_STARTED, { locale, plan_id: planId, method: "pay_receipt" });
      capturePostHog(POSTHOG_EVENTS.CHECKOUT_START, { locale, plan_id: planId, method: "pay_receipt" });
      onPaymentSuccess(raw);
      return;
    }
    const code = normalizeAccessCode(raw);
    if (!code) {
      setCodeError(true);
      return;
    }
    setCodeError(false);
    capturePostHog(POSTHOG_EVENTS.CHECKOUT_STARTED, { locale, plan_id: planId, method: "access_code" });
    capturePostHog(POSTHOG_EVENTS.CHECKOUT_START, { locale, plan_id: planId, method: "access_code" });
    onPaymentSuccess(`founder_${code}`);
  }

  async function startCheckout() {
    if (leaving) return;
    track("checkout_clicked", {
      price: PRICE_SAR,
      currency: PRICE_CURRENCY,
      path: typeof window !== "undefined" ? window.location.pathname : "/",
    });
    capturePostHog(POSTHOG_EVENTS.CHECKOUT_STARTED, { locale, plan_id: planId, method: "whop_hosted" });
    capturePostHog(POSTHOG_EVENTS.CHECKOUT_START, { locale, plan_id: planId, method: "whop_hosted" });
    setCheckoutError(false);
    setLeaving(true);
    try {
      await onBeforeCheckout?.();
      const returnUrl = checkoutReturnUrl(window.location.origin, window.location.pathname || "/");
      const url = await resolveHostedCheckoutUrl(planId, returnUrl, checkoutEnvironment);
      window.location.assign(url);
    } catch {
      setLeaving(false);
      setCheckoutError(true);
    }
  }

  function handleClose() {
    capturePostHog(POSTHOG_EVENTS.PAYWALL_DISMISSED, { locale, plan_id: planId, saw_checkout: leaving });
    onClose();
  }

  return (
    <AnimatePresence>
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-sm"
        onClick={(e) => e.target === e.currentTarget && handleClose()}
      >
        <motion.div
          initial={{ opacity: 0, scale: 0.95, y: 20 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.95, y: 20 }}
          transition={{ duration: 0.3 }}
          className="bg-white rounded-[24px] shadow-2xl w-full max-w-md overflow-hidden max-h-[90vh] overflow-y-auto"
          dir={ar ? "rtl" : "ltr"}
        >
          <div className="bg-gradient-to-br from-[#1A3A35] to-[#0F2A26] px-6 py-6 text-white text-center relative">
            <button
              onClick={handleClose}
              className="absolute top-4 left-4 text-white/70 hover:text-white p-1 rounded-full transition-colors"
              aria-label={ar ? "إغلاق" : "Close"}
            >
              <X size={18} strokeWidth={1.5} />
            </button>
            <Zap size={28} strokeWidth={1.5} className="mx-auto mb-2" />
            <h2 className="text-xl font-extrabold">
              {ar ? "افتح باقي الاشتراكات" : "Unlock the rest"}
            </h2>
            <p className="text-white/70 text-sm mt-1">
              {hasHiddenValue ? (
                ar ? (
                  <>
                    باقي {subscriptionCountLabel(hiddenCount, true)} ·{" "}
                    <Ltr className="text-white">{formatHeadlineYearly(hiddenYearlySar, true)}</Ltr>
                  </>
                ) : (
                  <>
                    {subscriptionCountLabel(hiddenCount, false)} still hidden ·{" "}
                    <Ltr className="text-white">{formatHeadlineYearly(hiddenYearlySar, false)}</Ltr>
                  </>
                )
              ) : ar ? (
                "أسماء كاملة وروابط إلغاء مباشرة"
              ) : (
                "Unblur every sub + direct cancel links"
              )}
            </p>
          </div>

          <div className="px-6 py-5 space-y-3">
            {features.map((f, i) => {
              const Icon = f.icon;
              return (
                <div key={i} className="flex items-start gap-3">
                  <div className="w-8 h-8 rounded-xl bg-[#E8F7EE] flex items-center justify-center flex-shrink-0">
                    <Icon size={16} strokeWidth={1.5} className="text-[#00A651]" />
                  </div>
                  <span className="text-sm text-slate-700 leading-snug pt-1">
                    {f.text}
                  </span>
                </div>
              );
            })}
          </div>

          <div className="px-6 pb-6 space-y-3">
            <div className="bg-[#E8F7EE] border border-[#E5EFED] rounded-2xl p-4 text-center">
              <div className="text-3xl font-extrabold text-[#00A651] tracking-tight">
                <Ltr>{PRICE_LABEL}</Ltr>
              </div>
              <div className="text-sm text-slate-500">
                {ar ? "دفعة واحدة · بدون اشتراك شهري" : "One time payment · no monthly fee"}
              </div>
            </div>

            <button
              type="button"
              className="btn-primary w-full text-center disabled:opacity-60"
              onClick={() => void startCheckout()}
              disabled={leaving}
            >
              {leaving ? (
                ar ? "نحوّلك للدفع..." : "Opening checkout..."
              ) : ar ? (
                <>ادفع · <Ltr>{PRICE_LABEL}</Ltr></>
              ) : (
                <>Pay · <Ltr>{PRICE_LABEL}</Ltr></>
              )}
            </button>

            {checkoutError && (
              <p className="text-xs text-red-600 text-center">
                {ar
                  ? "ما قدرنا نفتح صفحة الدفع. جرب مرة ثانية."
                  : "Could not open checkout. Try again."}
              </p>
            )}

            {DEV_UNLOCK && (
              <button
                type="button"
                className="w-full text-center text-xs text-slate-400 py-2 hover:text-slate-600"
                onClick={() => onPaymentSuccess("dev_unlock")}
              >
                Dev unlock (no payment)
              </button>
            )}

            {!showCode ? (
              <button
                type="button"
                className="w-full text-center text-xs text-slate-400 py-1 hover:text-slate-600"
                onClick={() => setShowCode(true)}
              >
                {ar ? "دفعت وما انفتح؟ الصق رقم الإيصال" : "Paid but locked? Paste your receipt"}
              </button>
            ) : (
              <div className="space-y-2 pt-1">
                {receiptMissing && (
                  <p className="text-xs text-amber-700 text-center bg-amber-50 rounded-lg px-2 py-2">
                    {ar
                      ? "الدفع تم · الصق رقم الإيصال pay_ من إيميل Whop"
                      : "Payment went through · paste your pay_ receipt from Whop email"}
                  </p>
                )}
                <input
                  type="text"
                  value={accessCode}
                  onChange={(e) => {
                    setAccessCode(e.target.value);
                    setCodeError(false);
                  }}
                  onKeyDown={(e) => e.key === "Enter" && submitAccessCode()}
                  placeholder={ar ? "كود أو pay_" : "Code or pay_ receipt"}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm text-slate-800 focus:outline-none focus:border-[#00A651]"
                  dir="ltr"
                  autoComplete="off"
                  autoCapitalize="off"
                />
                {codeError && (
                  <p className="text-xs text-red-500 text-center">
                    {ar ? "الكود غلط أو فاضي" : "Code is empty or invalid"}
                  </p>
                )}
                <button
                  type="button"
                  className="btn-ghost w-full text-sm"
                  onClick={submitAccessCode}
                >
                  {ar ? "فتح بالكود" : "Unlock with code"}
                </button>
              </div>
            )}

            <p className="text-xs text-center text-slate-400">
              {ar
                ? "دفع آمن · يقبل مدى وفيزا وماستر و Apple Pay"
                : "Secure payment · mada, Visa, Mastercard, Apple Pay"}
            </p>
          </div>
        </motion.div>
      </motion.div>
    </AnimatePresence>
  );
}
