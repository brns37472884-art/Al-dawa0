/**
 * كتالوج باقات الكشف المبكر — البنية (الفئات العمرية والمحتوى) ثابتة هنا،
 * أما الأسعار فمن إعدادات النظام (SystemSetting) القابلة للتعديل من لوحة الأدمن — لا أرقام مكتوبة في الواجهة.
 *
 * السعر = سعر التحاليل + أتعاب الطبيب (100) + رسوم المنصة (60).
 * مهم: ملف بلا imports من "@/" كي يعمل داخل scripts/ بـ tsx.
 */

export type PlanKind = "AGE" | "DOCTOR_ONLY" | "FOLLOWUP" | "INTERNAL";
export type ExtraId = "PAP" | "PAP_HPV" | "MAMMO" | "LDCT" | "PSA";

/** إعدادات الأسعار (قيمة افتراضية تقديرية — تُعدَّل من لوحة الأدمن). فارغ = "السعر حسب المركز". */
export const PLAN_SETTING_DEFAULTS = {
  PLAN_PRICE_HEP_PANEL: { value: "400", noteAr: "سعر تحاليل فيروسات الكبد (Anti-HCV + HBsAg + Anti-HBs + Total Anti-HBc) — تقديري", noteEn: "Hepatitis panel price (estimate)" },
  PLAN_PRICE_FPG: { value: "50", noteAr: "سعر سكر صائم FPG — تقديري", noteEn: "Fasting plasma glucose price (estimate)" },
  PLAN_PRICE_FIT: { value: "120", noteAr: "سعر اختبار FIT لكشف القولون — تقديري", noteEn: "FIT test price (estimate)" },
  PLAN_FEE_DOCTOR: { value: "100", noteAr: "أتعاب الطبيب (مراجعة النتيجة وكتابة الرأي) تُضاف على كل باقة", noteEn: "Doctor review fee added to each package" },
  PLAN_FEE_PLATFORM: { value: "60", noteAr: "رسوم المنصة تُضاف على كل باقة", noteEn: "Platform fee added to each package" },
  PLAN_PRICE_PSA: { value: "100", noteAr: "سعر PSA (إضافة للرجال بعد نقاش مع الطبيب)", noteEn: "PSA price (add-on after doctor discussion)" },
  PLAN_PRICE_PAP: { value: "", noteAr: "سعر مسحة عنق الرحم Pap — اتركه فارغًا لتظهر «السعر حسب المركز»", noteEn: "Pap smear price — leave empty for 'price per center'" },
  PLAN_PRICE_PAP_HPV: { value: "", noteAr: "سعر Pap أو HPV — اتركه فارغًا لتظهر «السعر حسب المركز»", noteEn: "Pap or HPV price — leave empty for 'price per center'" },
  PLAN_PRICE_MAMMO: { value: "", noteAr: "سعر الماموجرام — اتركه فارغًا لتظهر «السعر حسب المركز»", noteEn: "Mammogram price — leave empty for 'price per center'" },
  PLAN_PRICE_LDCT: { value: "", noteAr: "سعر أشعة LDCT — اتركه فارغًا لتظهر «السعر حسب المركز»", noteEn: "LDCT price — leave empty for 'price per center'" },
} as const;

export type PlanSettingKey = keyof typeof PLAN_SETTING_DEFAULTS;
export const PLAN_SETTING_KEYS = Object.keys(PLAN_SETTING_DEFAULTS) as PlanSettingKey[];
/** مفاتيح تقبل الفراغ (سعر المركز) */
export const PLAN_CENTER_PRICE_KEYS: PlanSettingKey[] = ["PLAN_PRICE_PAP", "PLAN_PRICE_PAP_HPV", "PLAN_PRICE_MAMMO", "PLAN_PRICE_LDCT"];

export type PlanSettings = Record<PlanSettingKey, string>;

export function settingsFromRows(rows: Array<{ key: string; value: string }>): PlanSettings {
  const map = new Map(rows.map((r) => [r.key, r.value]));
  const out = {} as PlanSettings;
  for (const k of PLAN_SETTING_KEYS) out[k] = map.get(k) ?? PLAN_SETTING_DEFAULTS[k].value;
  return out;
}

function num(v: string): number | null {
  const s = (v ?? "").trim();
  if (s === "") return null;
  const n = Number(s);
  return Number.isFinite(n) && n >= 0 ? n : null;
}

interface Extra {
  id: ExtraId;
  labelAr: string;
  labelEn: string;
  /** لمن تنطبق */
  whoAr: string;
  whoEn: string;
}

interface CatalogPlan {
  key: string;
  kind: PlanKind;
  ageMin: number | null;
  ageMax: number | null;
  nameAr: string;
  nameEn: string;
  sortOrder: number;
  /** مكوّنات التحاليل المسعّرة داخل السعر الأساسي */
  base: Array<"HEP" | "FPG" | "FIT">;
  includesAr: string[];
  includesEn: string[];
  extras: Extra[];
}

const HEP_AR = "فيروسات الكبد (Anti-HCV + HBsAg + Anti-HBs + Total Anti-HBc) — مرة واحدة في العمر";
const HEP_EN = "Hepatitis viruses (Anti-HCV + HBsAg + Anti-HBs + Total Anti-HBc) — once in a lifetime";
const FPG_AR = "سكر صائم FPG — كل 3 سنوات";
const FPG_EN = "Fasting plasma glucose (FPG) — every 3 years";
const FIT_AR = "FIT لكشف القولون — كل سنة";
const FIT_EN = "FIT colorectal screening — every year";

const PAP_3Y: Extra = { id: "PAP", labelAr: "مسحة عنق الرحم Pap — كل 3 سنوات", labelEn: "Cervical smear (Pap) — every 3 years", whoAr: "للنساء", whoEn: "Women" };
const MAMMO_2Y: Extra = { id: "MAMMO", labelAr: "ماموجرام — كل سنتين", labelEn: "Mammogram — every 2 years", whoAr: "للنساء", whoEn: "Women" };
const PAP_OR_HPV: Extra = { id: "PAP_HPV", labelAr: "Pap أو HPV", labelEn: "Pap or HPV test", whoAr: "للنساء", whoEn: "Women" };
const MAMMO: Extra = { id: "MAMMO", labelAr: "ماموجرام", labelEn: "Mammogram", whoAr: "للنساء", whoEn: "Women" };

const EARLY_AR = [HEP_AR, FPG_AR, FIT_AR];
const EARLY_EN = [HEP_EN, FPG_EN, FIT_EN];

export const PLAN_CATALOG: CatalogPlan[] = [
  {
    key: "START", kind: "AGE", ageMin: 18, ageMax: 34, nameAr: "البداية", nameEn: "Start", sortOrder: 10,
    base: ["HEP"], includesAr: [HEP_AR], includesEn: [HEP_EN],
    extras: [{ ...PAP_3Y, labelAr: "مسحة عنق الرحم Pap — كل 3 سنوات", whoAr: "للنساء من 21 سنة", whoEn: "Women from age 21" }],
  },
  {
    key: "PREVENT", kind: "AGE", ageMin: 35, ageMax: 39, nameAr: "الوقاية", nameEn: "Prevention", sortOrder: 20,
    base: ["HEP", "FPG"], includesAr: [HEP_AR, FPG_AR], includesEn: [HEP_EN, FPG_EN],
    extras: [PAP_3Y],
  },
  {
    key: "PREVENT_PLUS", kind: "AGE", ageMin: 40, ageMax: 44, nameAr: "الوقاية +", nameEn: "Prevention +", sortOrder: 30,
    base: ["HEP", "FPG"], includesAr: [HEP_AR, FPG_AR], includesEn: [HEP_EN, FPG_EN],
    extras: [MAMMO_2Y, PAP_OR_HPV],
  },
  {
    key: "EARLY", kind: "AGE", ageMin: 45, ageMax: 49, nameAr: "الكشف المبكر", nameEn: "Early Detection", sortOrder: 40,
    base: ["HEP", "FPG", "FIT"], includesAr: EARLY_AR, includesEn: EARLY_EN,
    extras: [MAMMO, PAP_OR_HPV],
  },
  {
    key: "EARLY_ADV", kind: "AGE", ageMin: 50, ageMax: 64, nameAr: "الكشف المبكر المتقدمة", nameEn: "Advanced Early Detection", sortOrder: 50,
    base: ["HEP", "FPG", "FIT"], includesAr: EARLY_AR, includesEn: EARLY_EN,
    extras: [
      MAMMO,
      PAP_OR_HPV,
      { id: "PSA", labelAr: "PSA — بعد نقاش مع الطبيب وقرار مشترك", labelEn: "PSA — after discussion with your doctor (shared decision)", whoAr: "للرجال من 55 سنة", whoEn: "Men from age 55" },
      { id: "LDCT", labelAr: "أشعة LDCT — سنويًا", labelEn: "Low-dose CT (LDCT) — yearly", whoAr: "للمدخنين (20 pack-year فأكثر)", whoEn: "Smokers (20+ pack-years)" },
    ],
  },
  {
    key: "MONITOR", kind: "AGE", ageMin: 65, ageMax: 75, nameAr: "المتابعة", nameEn: "Follow-up", sortOrder: 60,
    base: ["HEP", "FPG", "FIT"],
    includesAr: [HEP_AR, FPG_AR, "FIT لكشف القولون — كل سنة (حتى 75 سنة)"],
    includesEn: [HEP_EN, FPG_EN, "FIT colorectal screening — every year (up to age 75)"],
    extras: [
      { ...MAMMO, labelAr: "ماموجرام (حتى 74 سنة)", labelEn: "Mammogram (up to age 74)" },
      PAP_OR_HPV,
      { id: "PSA", labelAr: "PSA (حتى 69 سنة فقط) — بعد نقاش مع الطبيب وقرار مشترك", labelEn: "PSA (up to age 69 only) — after discussion with your doctor", whoAr: "للرجال", whoEn: "Men" },
    ],
  },
  {
    key: "OLDER", kind: "DOCTOR_ONLY", ageMin: 76, ageMax: null, nameAr: "76 سنة فأكثر", nameEn: "76 and over", sortOrder: 70,
    base: [], includesAr: ["بقرار الطبيب فقط — بدون سعر ثابت"], includesEn: ["Doctor's decision only — no fixed price"], extras: [],
  },
  {
    key: "FU_FPG", kind: "FOLLOWUP", ageMin: null, ageMax: null, nameAr: "متابعة السكر (FPG)", nameEn: "Glucose follow-up (FPG)", sortOrder: 110,
    base: ["FPG"], includesAr: ["سكر صائم FPG — كل 3 سنوات"], includesEn: ["Fasting plasma glucose — every 3 years"], extras: [],
  },
  {
    key: "FU_FIT", kind: "FOLLOWUP", ageMin: null, ageMax: null, nameAr: "متابعة القولون (FIT)", nameEn: "Colon follow-up (FIT)", sortOrder: 120,
    base: ["FIT"], includesAr: ["FIT لكشف القولون — كل سنة"], includesEn: ["FIT colorectal screening — every year"], extras: [],
  },
];

/** مفاتيح الباقات القديمة المحذوفة نهائيًا */
export const LEGACY_PLAN_KEYS = ["PLUS", "FAMILY"];

export interface PlanView {
  key: string;
  kind: PlanKind;
  ageMin: number | null;
  ageMax: number | null;
  nameAr: string;
  nameEn: string;
  sortOrder: number;
  /** السعر الأساسي (null = بقرار الطبيب بلا سعر) */
  priceEgp: number | null;
  includesAr: string[];
  includesEn: string[];
  extras: Array<{ id: ExtraId; labelAr: string; labelEn: string; whoAr: string; whoEn: string; priceEgp: number | null }>;
  /** السعر الأساسي + أسعار الإضافات المُدخلة فقط (null لو لا توجد إضافات مسعّرة) */
  totalWithExtrasEgp: number | null;
}

const EXTRA_SETTING: Record<ExtraId, PlanSettingKey> = {
  PAP: "PLAN_PRICE_PAP",
  PAP_HPV: "PLAN_PRICE_PAP_HPV",
  MAMMO: "PLAN_PRICE_MAMMO",
  LDCT: "PLAN_PRICE_LDCT",
  PSA: "PLAN_PRICE_PSA",
};

export function buildPlanView(p: CatalogPlan, s: PlanSettings): PlanView {
  const parts = { HEP: num(s.PLAN_PRICE_HEP_PANEL), FPG: num(s.PLAN_PRICE_FPG), FIT: num(s.PLAN_PRICE_FIT) };
  const fees = (num(s.PLAN_FEE_DOCTOR) ?? 0) + (num(s.PLAN_FEE_PLATFORM) ?? 0);
  let price: number | null = null;
  if (p.base.length > 0) {
    price = fees + p.base.reduce((sum, c) => sum + (parts[c] ?? 0), 0);
  }
  const extras = p.extras.map((e) => ({ ...e, priceEgp: num(s[EXTRA_SETTING[e.id]]) }));
  const priced = extras.filter((e) => e.priceEgp !== null);
  const total = price !== null && priced.length > 0 ? price + priced.reduce((sum, e) => sum + (e.priceEgp ?? 0), 0) : null;
  return {
    key: p.key, kind: p.kind, ageMin: p.ageMin, ageMax: p.ageMax, nameAr: p.nameAr, nameEn: p.nameEn, sortOrder: p.sortOrder,
    priceEgp: price, includesAr: p.includesAr, includesEn: p.includesEn, extras, totalWithExtrasEgp: total,
  };
}

export function catalogPlan(key: string): CatalogPlan | undefined {
  return PLAN_CATALOG.find((p) => p.key === key);
}

/** سعر الباقة الأساسي من الكتالوج + الإعدادات (null = غير مسعّرة) */
export function planPrice(key: string, s: PlanSettings): number | null {
  const p = catalogPlan(key);
  return p ? buildPlanView(p, s).priceEgp : null;
}

/** عميل Prisma أدنى مطلوب للمزامنة (يعمل مع أي PrismaClient) */
interface SyncClient {
  // صيغة method (وليست property) عمدًا: مقارنة المعاملات bivariant فيقبل PrismaClient الحقيقي
  systemSetting: { findMany(): Promise<Array<{ key: string; value: string }>> };
  plan: {
    upsert(args: { where: { key: string }; create: Record<string, unknown>; update: Record<string, unknown> }): Promise<unknown>;
    deleteMany(args: { where: { key: { in: string[] } } }): Promise<unknown>;
  };
}

/**
 * يضمن وجود صفوف الباقات الجديدة، يحذف القديمة (PLUS/FAMILY)، ويحدّث السعر المخزّن.
 * لا يمسّ isApproved/isActive لباقة موجودة — اعتماد الأدمن يبقى كما هو.
 * الباقات الجديدة تبدأ غير معتمدة (لا تظهر للعملاء حتى يعتمدها الأدمن).
 */
export async function syncPlans(db: SyncClient): Promise<void> {
  const s = settingsFromRows(await db.systemSetting.findMany());
  await db.plan.deleteMany({ where: { key: { in: LEGACY_PLAN_KEYS } } });
  for (const p of PLAN_CATALOG) {
    const v = buildPlanView(p, s);
    const common = {
      nameAr: p.nameAr, nameEn: p.nameEn, kind: p.kind, ageMin: p.ageMin, ageMax: p.ageMax,
      sortOrder: p.sortOrder, priceEgp: v.priceEgp ?? 0, reportsLimit: -1,
      featuresAr: JSON.stringify(p.includesAr), featuresEn: JSON.stringify(p.includesEn),
      includesReview: true,
    };
    // PLANS_AUTO_APPROVE=true (اختياري، يضبطه صاحب المشروع على Railway): يعتمد الباقات تلقائيًا عند النشر.
    // الافتراضي مقفول: الباقة لا تظهر للعملاء إلا باعتماد الأدمن. بعد الاعتماد احذف المتغير ليبقى الاعتماد يدويًا.
    const auto = process.env.PLANS_AUTO_APPROVE === "true";
    await db.plan.upsert({
      where: { key: p.key },
      create: { key: p.key, ...common, isApproved: auto && p.kind !== "INTERNAL", isActive: true },
      update: auto ? { ...common, isApproved: true } : common,
    });
  }
  // الباقة المجانية الداخلية: لازمة لحد التقارير عند التسجيل — لا تُعرض أبدًا
  await db.plan.upsert({
    where: { key: "FREE" },
    create: { key: "FREE", nameAr: "أساسي", nameEn: "Basic", kind: "INTERNAL", priceEgp: 0, reportsLimit: 3, sortOrder: 0, includesReview: false, featuresAr: "[]", featuresEn: "[]", isApproved: false, isActive: true },
    update: { kind: "INTERNAL", isApproved: false },
  });
}
