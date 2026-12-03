import { test, expect } from "@playwright/test";
import { registerPatient } from "./helpers";

test("طلب اشتراك بدفع يدوي: صورة إيصال → PENDING، ولا يتكرر أثناء المراجعة", async ({ request }) => {
  const plansRes = await request.get("/api/plans");
  const plans = (await plansRes.json()).plans as Array<{ key: string; kind: string; priceEgp: number | null }>;
  test.skip(plans.length === 0, "لا توجد باقات معتمدة على Staging (اعتمدها من لوحة الأدمن أو PLANS_AUTO_APPROVE)");

  const { res } = await registerPatient(request);
  expect(res.status()).toBeLessThan(300);

  // PNG 1x1
  const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64");
  const age = plans.find((p) => p.kind === "AGE" && p.priceEgp);
  test.skip(!age, "لا توجد باقة عمرية بسعر");
  // قد ترفض AGE_NOT_ELIGIBLE لو عمر المريض التجريبي (1985) خارج فئة الباقة — نجرّب كل الباقات العمرية
  let created = false;
  for (const p of plans.filter((x) => x.kind === "AGE" && x.priceEgp)) {
    const r = await request.post("/api/payments/requests", {
      multipart: { planKey: p.key, method: "INSTAPAY", senderRef: "e2e", file: { name: "p.png", mimeType: "image/png", buffer: png } },
    });
    if (r.status() === 201) { created = true; break; }
    expect(["AGE_NOT_ELIGIBLE"]).toContain((await r.json()).error);
  }
  expect(created).toBe(true);

  const again = await request.post("/api/payments/requests", {
    multipart: { planKey: plans.find((x) => x.kind === "AGE")!.key, method: "CASH", file: { name: "p.png", mimeType: "image/png", buffer: png } },
  });
  expect(again.status()).toBeGreaterThanOrEqual(400); // طلب معلق واحد فقط
});
