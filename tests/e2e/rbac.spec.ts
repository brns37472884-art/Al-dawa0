import { test, expect } from "@playwright/test";
import { registerPatient } from "./helpers";

test.describe("الصلاحيات (RBAC)", () => {
  test("بلا تسجيل دخول: المسارات الخاصة 401", async ({ request }) => {
    for (const p of ["/api/notifications", "/api/profile", "/api/reports", "/api/admin/users", "/api/doctor", "/api/lab", "/api/officer", "/api/payments/requests"]) {
      const r = await request.get(p);
      expect([401, 403], `${p} → ${r.status()}`).toContain(r.status());
    }
  });

  test("المريض: يسجّل ويدخل ويرى حسابه، ولا يصل للوحات الأدوار الأخرى", async ({ request }) => {
    const { res, patient } = await registerPatient(request);
    expect(res.status(), await res.text()).toBeLessThan(300);
    const me = await request.get("/api/auth/me");
    expect(me.status()).toBe(200);
    expect((await me.json()).user.email).toBe(patient.email);

    for (const p of ["/api/admin/users", "/api/admin/plans", "/api/doctor", "/api/lab", "/api/officer"]) {
      const r = await request.get(p);
      expect(r.status(), p).toBe(403);
    }
    // تقرير غير موجود/غير مملوك: 404 وليس بيانات
    expect((await request.get("/api/reports/clxxxxxxxxxxxxxxxxxxxxxxx")).status()).toBe(404);
    expect((await request.get("/api/reports/clxxxxxxxxxxxxxxxxxxxxxxx/file")).status()).toBe(404);
    expect((await request.get("/api/payments/requests/clxxxxxxxxxxxxxxxxxxxxxxx/proof")).status()).toBe(404);
  });

  test("المريض: لا يتخطى الـ CSRF بـ Origin غريب", async ({ request }) => {
    const { patient } = await registerPatient(request);
    const r = await request.post("/api/profile", { headers: { Origin: "https://evil.example" }, data: { fullName: patient.fullName } });
    expect([403, 405]).toContain(r.status());
  });

  test("الدخول بكلمة سر خاطئة يُرفض ولا يكشف وجود الحساب", async ({ request }) => {
    const { patient } = await registerPatient(request);
    await request.post("/api/auth/logout");
    const bad = await request.post("/api/auth/login", { data: { email: patient.email, password: "Wrong1234x" } });
    expect(bad.status()).toBe(401);
    const none = await request.post("/api/auth/login", { data: { email: "nobody-xyz@example.com", password: "Wrong1234x" } });
    expect(none.status()).toBe(401);
    expect((await bad.json()).error).toBe((await none.json()).error);
  });
});

test.describe("حراسة اللوحات في الواجهة", () => {
  test("زائر يفتح /app أو /admin → يُحوَّل لتسجيل الدخول", async ({ page }) => {
    for (const p of ["/app", "/admin", "/doctor", "/lab", "/officer"]) {
      await page.goto(p);
      await page.waitForURL(/\/login/, { timeout: 15_000 });
    }
  });
});
