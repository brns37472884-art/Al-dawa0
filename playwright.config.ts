import { defineConfig } from "@playwright/test";

/**
 * اختبارات E2E — على Staging فقط.
 * التشغيل:  E2E_BASE_URL=https://<staging> E2E_ALLOW_STAGING=yes npx playwright test
 * بيانات تجريبية مولَّدة عشوائيًا (لا بيانات مرضى حقيقية).
 */
const base = process.env.E2E_BASE_URL;
if (!base) throw new Error("E2E_BASE_URL غير مضبوط (رابط Staging)");
if (process.env.E2E_ALLOW_STAGING !== "yes") throw new Error("ضع E2E_ALLOW_STAGING=yes لتأكيد أن الرابط Staging وليس الإنتاج");

export default defineConfig({
  testDir: "tests/e2e",
  timeout: 45_000,
  retries: 1,
  reporter: [["list"], ["html", { open: "never" }]],
  use: { baseURL: base, trace: "retain-on-failure", screenshot: "only-on-failure", locale: "ar-EG" },
});
