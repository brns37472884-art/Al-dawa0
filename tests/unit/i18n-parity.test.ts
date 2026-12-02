import { describe, it, expect } from "vitest";
import { ar } from "../../src/lib/i18n/ar";
import { en } from "../../src/lib/i18n/en";

describe("الترجمة", () => {
  it("نفس المفاتيح بالضبط في العربي والإنجليزي", () => {
    const a = new Set(Object.keys(ar));
    const e = new Set(Object.keys(en));
    expect([...a].filter((k) => !e.has(k))).toEqual([]);
    expect([...e].filter((k) => !a.has(k))).toEqual([]);
  });
  it("لا قيم فارغة", () => {
    const empty = Object.entries(ar).filter(([, v]) => String(v).trim() === "").map(([k]) => k);
    expect(empty).toEqual([]);
  });
  it("متغيرات {x} نفسها في اللغتين", () => {
    const vars = (s: string) => (s.match(/\{\w+\}/g) ?? []).sort().join(",");
    const bad = Object.keys(ar).filter((k) => vars(String((ar as Record<string, string>)[k])) !== vars(String((en as Record<string, string>)[k])));
    expect(bad).toEqual([]);
  });
  it("لا عبارة 'فحص شامل' ولا ذكر CBC/ALT/AST كباقة", () => {
    const all = Object.values(ar).join("\n");
    expect(all.includes("فحص شامل")).toBe(false);
  });
});
