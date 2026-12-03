import { test, expect } from "@playwright/test";

test.describe("الصفحات العامة", () => {
  for (const path of ["/", "/login", "/register", "/pricing", "/forgot-password"]) {
    test(`GET ${path} يفتح بلا أخطاء`, async ({ page }) => {
      const errors: string[] = [];
      page.on("pageerror", (e) => errors.push(e.message));
      const res = await page.goto(path);
      expect(res?.status()).toBe(200);
      expect(errors).toEqual([]);
    });
  }

  test("الصفحة الرئيسية: بطاقة الكشف المبكر عن الأورام تظهر مرة واحدة", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("heading", { name: "الكشف المبكر عن الأورام" })).toHaveCount(1);
  });

  test("API العامة: ready وplans وconfig", async ({ request }) => {
    const ready = await request.get("/api/ready");
    expect(ready.status()).toBe(200);
    expect((await ready.json()).db).toBe("up");
    expect((await request.get("/api/health")).status()).toBe(200);
    const plans = await request.get("/api/plans");
    expect(plans.status()).toBe(200);
    for (const p of (await plans.json()).plans) {
      expect(JSON.stringify(p)).not.toMatch(/\bCBC\b|\bALT\b|\bAST\b|فحص شامل/);
    }
    expect((await request.get("/api/config")).status()).toBe(200);
  });
});
