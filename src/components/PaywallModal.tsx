"use client";

import { useEffect, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { X, FolderOpen, FileDown, Link2, BookOpen, Mail, Zap } from "lucide-react";
import { Checkout, CheckoutElement, WhopElements } from "@whop/elements-react";
import { loadWhop } from "@whop/elements";
import { PRICE_LABEL, PRICE_SAR, PRICE_CURRENCY, normalizeAccessCode, formatHeadlineYearly, subscriptionCountLabel } from "@/lib/format";
import { track as capturePostHog, POSTHOG_EVENTS } from "@/lib/analytics";
import { track } from "@/lib/track";
import {
  getWhopCheckoutEnvironment,
  getWhopCheckoutReturnUrl,
  getWhopHostedCheckoutUrl,
  getWhopPlanId,
} from "@/lib/whop-checkout";
import Ltr from "@/components/Ltr";

interface PaywallModalProps {
  locale: "ar" | "en";
  hiddenCount?: number;
  hiddenYearlySar?: number;
  onClose: () => void;
  onPaymentSuccess: (receiptId: string) => void;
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
  onClose,
  onPaymentSuccess,
}: PaywallModalProps) {
  const ar = locale === "ar";
  const features = ar ? FEATURES_AR : FEATURES_EN;
  const [showCheckout, setShowCheckout] = useState(false);
  const [showCode, setShowCode] = useState(false);
  const [accessCode, setAccessCode] = useState("");
  const [codeError, setCodeError] = useState(false);
  const [receiptMissing, setReceiptMissing] = useState(false);
  const [checkoutError, setCheckoutError] = useState(false);
  const planId = getWhopPlanId();
  const checkoutEnvironment = getWhopCheckoutEnvironment();
  const hasHiddenValue = hiddenCount > 0 && hiddenYearlySar > 0;
  const [whopElements, setWhopElements] = useState<ReturnType<typeof loadWhop> | null>(null);

  useEffect(() => {
    setWhopElements(loadWhop());
  }, []);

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

  function startCheckout() {
    track("checkout_clicked", {
      price: PRICE_SAR,
      currency: PRICE_CURRENCY,
      path: typeof window !== "undefined" ? window.location.pathname : "/",
    });
    capturePostHog(POSTHOG_EVENTS.CHECKOUT_STARTED, { locale, plan_id: planId, method: "whop" });
    capturePostHog(POSTHOG_EVENTS.CHECKOUT_START, { locale, plan_id: planId, method: "whop" });
    setCheckoutError(false);
    setShowCheckout(true);
  }

  function handleClose() {
    capturePostHog(POSTHOG_EVENTS.PAYWALL_DISMISSED, { locale, plan_id: planId, saw_checkout: showCheckout });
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

          {!showCheckout ? (
            <>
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
                  className="btn-primary w-full text-center"
                  onClick={startCheckout}
                >
                  {ar ? (
                    <>ادفع · <Ltr>{PRICE_LABEL}</Ltr></>
                  ) : (
                    <>Pay · <Ltr>{PRICE_LABEL}</Ltr></>
                  )}
                </button>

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
            </>
          ) : (
            <div className="px-4 py-5" dir="ltr">
              <div
                className="flex items-center gap-2 px-3 py-2.5 mb-3 rounded-xl text-xs bg-[#FFF7ED] text-[#92400E]"
                dir={ar ? "rtl" : "ltr"}
              >
                <Mail size={14} strokeWidth={1.5} className="flex-shrink-0" />
                <span>
                  {ar
                    ? "حط ايميلك الصحيح عشان يوصلك التقرير"
                    : "Use your real email so we can send your report"}
                </span>
              </div>
              {whopElements ? (
                <WhopElements
                  elements={whopElements}
                  environment={checkoutEnvironment}
                  appearance={{ theme: { appearance: "light", accentColor: "teal" } }}
                >
                  <Checkout
                    plan={planId}
                    returnUrl={
                      typeof window !== "undefined"
                        ? getWhopCheckoutReturnUrl(window.location.origin, window.location.pathname)
                        : undefined
                    }
                    onComplete={(completion) => {
                      const receiptId =
                        completion.result === "payment" ? completion.paymentId : "";
                      // Never invent a fake id. Reject missing receipts and the whop_paid placeholder.
                      if (!receiptId || receiptId === "whop_paid" || !receiptId.startsWith("pay_")) {
                        capturePostHog(POSTHOG_EVENTS.PAYMENT_FAILED, {
                          locale,
                          plan_id: planId,
                          reason: "missing_receipt",
                        });
                        capturePostHog(POSTHOG_EVENTS.PURCHASE_FAIL, {
                          locale,
                          plan_id: planId,
                          reason: "missing_receipt",
                        });
                        setCheckoutError(true);
                        setReceiptMissing(true);
                        setShowCode(true);
                        return;
                      }
                      setCheckoutError(false);
                      capturePostHog(POSTHOG_EVENTS.PAYMENT_COMPLETED, {
                        locale,
                        plan_id: planId,
                        receipt_prefix: "pay_",
                      });
                      onPaymentSuccess(receiptId);
                    }}
                  >
                    <CheckoutElement />
                  </Checkout>
                </WhopElements>
              ) : (
                <div className="flex items-center justify-center py-16">
                  <span className="text-sm text-slate-400">{ar ? "جاري التحميل" : "Loading"}</span>
                </div>
              )}
              {checkoutError && (
                <p className="text-xs text-red-600 text-center mt-3">
                  {ar
                    ? "الدفع تم بس ما وصلنا رقم الإيصال. تواصل معنا وما تدفع مرة ثانية."
                    : "Payment went through but we did not get a receipt id. Contact support. Do not pay again."}
                </p>
              )}
              <a
                href={getWhopHostedCheckoutUrl(planId, checkoutEnvironment)}
                target="_blank"
                rel="noopener noreferrer"
                className="block w-full text-center text-sm mt-3 py-2 text-slate-500"
              >
                {ar ? "ما فتح؟ ادفع على Whop" : "Did not open? Pay on Whop"}
              </a>
              <button
                onClick={() => setShowCheckout(false)}
                className="w-full text-center text-sm py-2 text-slate-400"
              >
                {ar ? "رجوع" : "Back"}
              </button>
            </div>
          )}
        </motion.div>
      </motion.div>
    </AnimatePresence>
  );
}
