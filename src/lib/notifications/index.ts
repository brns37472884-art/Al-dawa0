import { db } from "@/lib/db";
import { logAudit } from "@/lib/api-utils";
import { maskPhone } from "@/lib/helpers";

/**
 * طبقة الإشعارات — IN_APP (قاعدة البيانات) + SMS/WhatsApp بمزود وهمي.
 * قاعدة صارمة: لا قيمة طبية ولا رقم ولا اسم في أي رسالة صادرة — إشارة لفتح التطبيق فقط.
 */

export type OutChannel = "SMS" | "WHATSAPP";

interface OutboundMessage {
  channel: OutChannel;
  to: string;
  template: "RESULT_READY" | "SCREENING_DUE" | "PENDING_INVITE" | "CRITICAL_ALERT";
  lang?: "ar" | "en";
}

const TEMPLATES: Record<OutboundMessage["template"], Record<"ar" | "en", string>> = {
  RESULT_READY: {
    ar: "الدواء: نتيجتك جاهزة على المنصة. افتح التطبيق للاطلاع.",
    en: "Al Dawa: Your result is ready on the platform. Open the app to view it.",
  },
  SCREENING_DUE: {
    ar: "الدواء: حان موعد فحص وقائي مستحق لك. افتح التطبيق للتفاصيل.",
    en: "Al Dawa: A preventive screening is due. Open the app for details.",
  },
  PENDING_INVITE: {
    ar: "الدواء: لديك نتيجة تحليل بانتظار استلامك. سجّل عبر الرابط مطابقًا رقم موبايلك لاستلامها: {link}",
    en: "Al Dawa: A lab result is waiting for you. Register with the same mobile number to receive it: {link}",
  },
  CRITICAL_ALERT: {
    ar: "الدواء: تنبيه مهم بخصوص نتيجة من نتائجك — افتح التطبيق فورًا. للأعراض الحادة: الإسعاف 123.",
    en: "Al Dawa: An important alert about one of your results — open the app now. For acute symptoms: emergency 123.",
  },
};

/** نتيجة محاولة الإرسال — تفصل بين "غير مربوط" و"فشل" و"قبل المزود الرسالة" */
export type DeliveryStatus = "DELIVERED" | "NOT_CONFIGURED" | "FAILED";

const IS_PROD = process.env.NODE_ENV === "production";

/**
 * طبقة تكامل المزودين. المزودون المدعومون:
 *  - mock: للتطوير فقط (في الإنتاج يُعدّ "غير مربوط" ولا يُسجَّل كأنه أُرسل).
 *  - webhook: POST JSON {channel,to,text} إلى <PREFIX>_WEBHOOK_URL (+ Authorization: Bearer <PREFIX>_WEBHOOK_TOKEN اختياري).
 *    أي مزود حقيقي يُربط عبر بوابة وسيطة بلا تغيير في منطق المنصة.
 * PREFIX = SMS أو WHATSAPP، واختيار المزود من <PREFIX>_PROVIDER.
 */
async function deliver(prefix: "SMS" | "WHATSAPP", to: string, text: string): Promise<DeliveryStatus> {
  const provider = (process.env[`${prefix}_PROVIDER`] || "mock").toLowerCase();
  if (provider === "mock") {
    if (IS_PROD) {
      console.error(`[${prefix}] المزود غير مضبوط في الإنتاج — لم تُرسل الرسالة إلى ${maskPhone(to)}`);
      return "NOT_CONFIGURED";
    }
    console.log(`[${prefix}:mock] to=${maskPhone(to)} :: ${text}`);
    return "DELIVERED";
  }
  if (provider === "webhook") {
    const url = (process.env[`${prefix}_WEBHOOK_URL`] || "").trim();
    if (!url) {
      console.error(`[${prefix}] ${prefix}_WEBHOOK_URL غير مضبوط`);
      return "NOT_CONFIGURED";
    }
    try {
      const token = (process.env[`${prefix}_WEBHOOK_TOKEN`] || "").trim();
      const res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
        body: JSON.stringify({ channel: prefix, to, text }),
        signal: AbortSignal.timeout(10_000),
      });
      if (!res.ok) {
        console.error(`[${prefix}] المزود رفض الطلب HTTP ${res.status} (to=${maskPhone(to)})`);
        return "FAILED";
      }
      return "DELIVERED";
    } catch (e) {
      console.error(`[${prefix}] فشل الاتصال بالمزود (to=${maskPhone(to)}): ${e instanceof Error ? e.message : e}`);
      return "FAILED";
    }
  }
  console.error(`[${prefix}] مزود غير معروف: ${provider}`);
  return "NOT_CONFIGURED";
}

export async function hasNotificationsConsent(userId: string): Promise<boolean> {
  const c = await db.consent.findUnique({ where: { userId_type: { userId, type: "NOTIFICATIONS" } } });
  return !!c?.granted;
}

export async function sendOutbound(msg: OutboundMessage, opts?: { userId?: string; link?: string }): Promise<boolean> {
  const lang = msg.lang ?? "ar";
  if (opts?.userId && !(await hasNotificationsConsent(opts.userId))) {
    await logAudit("NOTIF_SKIPPED_NO_CONSENT", { actorUserId: opts.userId ?? null, meta: { channel: msg.channel, template: msg.template } });
    return false;
  }
  let text = TEMPLATES[msg.template][lang];
  if (opts?.link) text = text.replace("{link}", opts.link);
  const status = await deliver(msg.channel === "SMS" ? "SMS" : "WHATSAPP", msg.to, text);
  const ok = status === "DELIVERED";
  // الحدث يعكس الحقيقة: لا نسجّل "أُرسلت" لو المزود غير مربوط أو فشل
  await logAudit(ok ? "OUTBOUND_DELIVERED" : status === "FAILED" ? "OUTBOUND_FAILED" : "OUTBOUND_NOT_CONFIGURED", {
    actorUserId: opts?.userId ?? null,
    entityType: "Notification",
    meta: { channel: msg.channel, template: msg.template, status, to: maskPhone(msg.to) },
  });
  return ok;
}

/** إشعار داخلي + قناة صادرة معًا */
export async function notifyResultReady(userId: string, link: string, severity: "INFO" | "URGENT" = "INFO"): Promise<void> {
  const { notify } = await import("@/lib/api-utils");
  await notify(userId, {
    type: severity === "URGENT" ? "RESULT_ATTENTION" : "REPORT_UPLOADED",
    titleAr: severity === "URGENT" ? "تنبيه مهم بخصوص نتيجتك" : "نتيجتك جاهزة على الدواء",
    titleEn: severity === "URGENT" ? "Important alert about your result" : "Your result is ready on Al Dawa",
    bodyAr:
      severity === "URGENT"
        ? "توجد نتيجة تحتاج اطلاعك العاجل. للأعراض الحادة: الإسعاف 123."
        : "وصلتك نتيجة جديدة — افتح التقرير لمشاهدة الشرح والمقارنة.",
    bodyEn:
      severity === "URGENT"
        ? "A result needs your urgent attention. For acute symptoms: emergency 123."
        : "A new result arrived — open the report for explanation and comparison.",
    severity,
    link,
  });
  const user = await db.user.findUnique({ where: { id: userId }, select: { phone: true, locale: true } });
  if (user?.phone) {
    await sendOutbound(
      {
        channel: "SMS",
        to: user.phone,
        template: severity === "URGENT" ? "CRITICAL_ALERT" : "RESULT_READY",
        lang: (user.locale as "ar" | "en") || "ar",
      },
      { userId, link }
    );
  }
}
