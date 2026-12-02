import { db } from "@/lib/db";
import { PLAN_CATALOG, buildPlanView, settingsFromRows } from "@/lib/plan-catalog";

/**
 * GET /api/plans — باقات الفئات العمرية المعتمدة فقط.
 * البنية من الكتالوج والأسعار من إعدادات الأدمن (لا أرقام ثابتة في الواجهة).
 * لا تظهر باقة إلا لو: معتمدة من الأدمن + مفعّلة.
 */
export async function GET() {
  const [rows, settingRows] = await Promise.all([
    db.plan.findMany({ where: { isActive: true, isApproved: true, kind: { not: "INTERNAL" } }, select: { key: true } }),
    db.systemSetting.findMany(),
  ]);
  const allowed = new Set(rows.map((r) => r.key));
  const s = settingsFromRows(settingRows);
  const plans = PLAN_CATALOG.filter((p) => allowed.has(p.key)).map((p) => buildPlanView(p, s));
  return Response.json({ plans });
}
