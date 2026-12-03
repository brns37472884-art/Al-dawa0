// اختبار حمل — Staging فقط. التشغيل:
//   k6 run -e BASE_URL=https://<staging> -e I_CONFIRM_STAGING=yes tests/load/k6-staging.js
// يرفع الحمل تدريجيًا: 50 → 100 → 250 → 500 → 1000 مستخدم متزامن، ويقيس P50/P95/P99 ومعدل الخطأ والإنتاجية.
// ملاحظة: يقيس القراءة العامة فقط (لا يسجّل مستخدمين ولا يكتب بيانات). راقب CPU/RAM/اتصالات القاعدة/طول الطابور من لوحة Railway أثناء كل مرحلة.
import http from "k6/http";
import { check, sleep } from "k6";

const BASE = __ENV.BASE_URL;
if (!BASE) throw new Error("BASE_URL مطلوب");
if (__ENV.I_CONFIRM_STAGING !== "yes") throw new Error("ضع I_CONFIRM_STAGING=yes — ممنوع على الإنتاج");

const step = (target) => ({ duration: "3m", target });
export const options = {
  scenarios: {
    ramp: {
      executor: "ramping-vus",
      startVUs: 0,
      stages: [step(50), { duration: "2m", target: 50 }, step(100), { duration: "2m", target: 100 }, step(250), { duration: "2m", target: 250 }, step(500), { duration: "2m", target: 500 }, step(1000), { duration: "3m", target: 1000 }, { duration: "1m", target: 0 }],
      gracefulRampDown: "30s",
    },
  },
  summaryTrendStats: ["avg", "min", "med", "p(90)", "p(95)", "p(99)", "max"],
  thresholds: {
    // حدود إرشادية للمراقبة — عدّلها بعد قياس خط الأساس؛ ليست أرقام تحمل مضمونة
    http_req_failed: ["rate<0.02"],
    http_req_duration: ["p(95)<1500"],
  },
};

export default function () {
  const r1 = http.get(`${BASE}/api/ready`, { tags: { name: "ready" } });
  check(r1, { "ready 200": (r) => r.status === 200 });
  const r2 = http.get(`${BASE}/api/plans`, { tags: { name: "plans" } });
  check(r2, { "plans 200": (r) => r.status === 200 });
  const r3 = http.get(`${BASE}/`, { tags: { name: "home" } });
  check(r3, { "home 200": (r) => r.status === 200 });
  const r4 = http.get(`${BASE}/login`, { tags: { name: "login" } });
  check(r4, { "login 200": (r) => r.status === 200 });
  sleep(1 + Math.random() * 2);
}
