import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { originAllowed } from "../../src/lib/origin";

const h = (o: Record<string, string>) => ({ get: (k: string) => o[k.toLowerCase()] ?? null });
let saved: string | undefined;
beforeEach(() => { saved = process.env.PUBLIC_BASE_URL; });
afterEach(() => { if (saved === undefined) delete process.env.PUBLIC_BASE_URL; else process.env.PUBLIC_BASE_URL = saved; });

describe("CSRF: فحص Origin", () => {
  it("طلب بلا Origin يمر (عميل غير متصفح)", () => expect(originAllowed(h({ host: "x.com" }))).toBe(true));
  it("Origin مطابق لـ PUBLIC_BASE_URL يمر", () => {
    process.env.PUBLIC_BASE_URL = "https://app.example.com";
    expect(originAllowed(h({ origin: "https://app.example.com" }))).toBe(true);
  });
  it("Origin غريب مرفوض", () => {
    process.env.PUBLIC_BASE_URL = "https://app.example.com";
    expect(originAllowed(h({ origin: "https://evil.com" }))).toBe(false);
  });
  it("Origin تالف مرفوض", () => {
    process.env.PUBLIC_BASE_URL = "https://app.example.com";
    expect(originAllowed(h({ origin: "not a url" }))).toBe(false);
  });
  it("بلا PUBLIC_BASE_URL: يقارن بالـ host", () => {
    delete process.env.PUBLIC_BASE_URL;
    expect(originAllowed(h({ origin: "https://a.com", host: "a.com" }))).toBe(true);
    expect(originAllowed(h({ origin: "https://b.com", host: "a.com" }))).toBe(false);
  });
});
