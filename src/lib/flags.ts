/**
 * مفاتيح تشغيل بيئية — قراءة متسامحة (مسافات/اقتباس/حالة أحرف).
 * لا يوجد مفتاح لتخفيف حماية الحسابات المهنية: TOTP إلزامي لها ولا يحتاج مزود بريد.
 */
function clean(v: string | undefined): string {
  return (v ?? "").trim().replace(/^["'`]+|["'`]+$/g, "").trim().toLowerCase();
}

export function describeFlags(): string {
  return `TOTP للحسابات المهنية=إلزامي | DEMO_MODE=${clean(process.env.DEMO_MODE) === "true"} | SMTP=${(process.env.SMTP_HOST ?? "").trim() ? "مضبوط" : "غير مضبوط"}`;
}
