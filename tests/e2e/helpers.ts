import type { APIRequestContext } from "@playwright/test";

/** مريض تجريبي عشوائي (بيانات وهمية بالكامل) */
export function fakePatient() {
  const n = `${Date.now()}${Math.floor(Math.random() * 1000)}`;
  return {
    fullName: "مريض اختبار آلي",
    email: `e2e-${n}@example.com`,
    phone: `0100${String(Math.floor(1_000_000 + Math.random() * 8_999_999))}`,
    password: "E2eTest1234",
    dob: "1985-05-15",
    gender: "MALE",
    gov: "سوهاج",
    city: "سوهاج",
    emergencyContact: "",
    consents: { data: true, ai: true, doctor: true, labShare: true, notifications: false },
  };
}

export async function registerPatient(request: APIRequestContext, p = fakePatient()) {
  const res = await request.post("/api/auth/register", { data: p });
  return { res, patient: p };
}
