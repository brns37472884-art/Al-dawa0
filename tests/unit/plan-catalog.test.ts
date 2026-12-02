import { describe, it, expect } from "vitest";
import { PLAN_CATALOG, buildPlanView, planPrice, settingsFromRows, PLAN_SETTING_KEYS, PLAN_SETTING_DEFAULTS } from "../../src/lib/plan-catalog";

const defaults = settingsFromRows([]);
const view = (key: string, s = defaults) => buildPlanView(PLAN_CATALOG.find((p) => p.key === key)!, s);

describe("plan-catalog: الأسعار", () => {
  it("الأسعار الافتراضية = سعر التحاليل + 160 (100 طبيب + 60 منصة)", () => {
    expect(planPrice("START", defaults)).toBe(560);
    expect(planPrice("PREVENT", defaults)).toBe(610);
    expect(planPrice("PREVENT_PLUS", defaults)).toBe(610);
    expect(planPrice("EARLY", defaults)).toBe(730);
    expect(planPrice("EARLY_ADV", defaults)).toBe(730);
    expect(planPrice("MONITOR", defaults)).toBe(730);
    expect(planPrice("FU_FPG", defaults)).toBe(210);
    expect(planPrice("FU_FIT", defaults)).toBe(280);
  });

  it("باقة بقرار الطبيب بلا سعر ثابت", () => {
    expect(planPrice("OLDER", defaults)).toBeNull();
  });

  it("تغيير سعر التحليل من الإعدادات يغيّر سعر الباقة (لا أرقام ثابتة)", () => {
    const s = settingsFromRows([{ key: "PLAN_PRICE_HEP_PANEL", value: "500" }]);
    expect(planPrice("START", s)).toBe(660);
    const s2 = settingsFromRows([{ key: "PLAN_FEE_PLATFORM", value: "100" }]);
    expect(planPrice("START", s2)).toBe(600);
  });

  it("باقة غير موجودة = null", () => {
    expect(planPrice("PLUS", defaults)).toBeNull();
    expect(planPrice("FAMILY", defaults)).toBeNull();
  });
});

describe("plan-catalog: الإضافات (سعر المركز)", () => {
  it("بلا سعر مُدخل يظهر null (السعر حسب المركز) ولا إجمالي", () => {
    const v = view("EARLY");
    expect(v.extras.every((e) => e.priceEgp === null || e.id === "PSA")).toBe(true);
    expect(v.totalWithExtrasEgp).toBeNull();
  });

  it("عند إدخال سعر الماموجرام وPap/HPV يُجمع في الإجمالي", () => {
    const s = settingsFromRows([
      { key: "PLAN_PRICE_MAMMO", value: "300" },
      { key: "PLAN_PRICE_PAP_HPV", value: "150" },
    ]);
    expect(view("EARLY", s).totalWithExtrasEgp).toBe(730 + 300 + 150);
  });

  it("PSA (+100) للرجال 55+ في المتقدمة، وحتى 69 فقط في المتابعة", () => {
    expect(view("EARLY_ADV").extras.some((e) => e.id === "PSA")).toBe(true);
    const mon = view("MONITOR").extras.find((e) => e.id === "PSA");
    expect(mon?.priceEgp).toBe(100);
    expect(mon?.labelAr).toContain("69");
  });

  it("LDCT للمدخنين في المتقدمة فقط", () => {
    expect(view("EARLY_ADV").extras.some((e) => e.id === "LDCT")).toBe(true);
    expect(view("EARLY").extras.some((e) => e.id === "LDCT")).toBe(false);
  });
});

describe("plan-catalog: الفئات العمرية وعدم التداخل", () => {
  it("فئات AGE متتابعة بلا تداخل ولا فجوات من 18 إلى 75", () => {
    const age = PLAN_CATALOG.filter((p) => p.kind === "AGE").sort((a, b) => a.ageMin! - b.ageMin!);
    expect(age[0].ageMin).toBe(18);
    expect(age[age.length - 1].ageMax).toBe(75);
    for (let i = 1; i < age.length; i++) expect(age[i].ageMin).toBe(age[i - 1].ageMax! + 1);
  });

  it("76+ بقرار الطبيب", () => {
    const o = PLAN_CATALOG.find((p) => p.key === "OLDER")!;
    expect(o.kind).toBe("DOCTOR_ONLY");
    expect(o.ageMin).toBe(76);
  });

  it("مفاتيح الباقات فريدة", () => {
    const keys = PLAN_CATALOG.map((p) => p.key);
    expect(new Set(keys).size).toBe(keys.length);
  });
});

describe("plan-catalog: المحتوى المحظور", () => {
  const text = JSON.stringify(PLAN_CATALOG) + JSON.stringify(PLAN_SETTING_DEFAULTS);
  it("لا CBC ولا ALT ولا AST ولا دلالات أورام ولا 'فحص شامل'", () => {
    // كلمات كاملة (حتى لا تُطابق "Fasting" مثلًا)
    for (const re of [/\bCBC\b/i, /\bALT\b/, /\bAST\b/, /دلالات أورام/, /tumou?r markers?/i, /فحص شامل/, /comprehensive/i]) {
      expect(re.test(text)).toBe(false);
    }
  });
  it("كل مفاتيح الإعدادات تبدأ بـ PLAN_ ولها قيمة افتراضية معرّفة", () => {
    for (const k of PLAN_SETTING_KEYS) {
      expect(k.startsWith("PLAN_")).toBe(true);
      expect(typeof PLAN_SETTING_DEFAULTS[k].value).toBe("string");
    }
  });
});
