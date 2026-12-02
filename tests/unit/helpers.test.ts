import { describe, it, expect } from "vitest";
import { isStrongPassword, isValidEmail, normalizePhone, maskPhone } from "../../src/lib/helpers";

describe("كلمة السر", () => {
  it("تقبل 8+ خانات بحرف ورقم", () => expect(isStrongPassword("abcd1234")).toBe(true));
  it("ترفض القصيرة وأرقام فقط وحروف فقط وحروف عربية بلا لاتيني", () => {
    for (const p of ["a1", "12345678", "abcdefgh", "كلمةسر123"]) expect(isStrongPassword(p)).toBe(false);
  });
});

describe("البريد والهاتف", () => {
  it("بريد صحيح/خاطئ", () => {
    expect(isValidEmail("a@b.co")).toBe(true);
    for (const e of ["", "a@b", "a b@c.com", "@c.com"]) expect(isValidEmail(e)).toBe(false);
  });
  it("تطبيع أرقام مصر", () => {
    for (const p of ["01012345678", "+201012345678", "201012345678", "0101 234 5678"]) expect(normalizePhone(p)).toBe("+201012345678");
    for (const p of ["0131234567", "123", "", null]) expect(normalizePhone(p as string | null)).toBeNull();
  });
  it("إخفاء الهاتف في اللوج", () => {
    expect(maskPhone("+201012345678")).not.toContain("0101234");
    expect(maskPhone("+201012345678").endsWith("5678")).toBe(true);
  });
});
