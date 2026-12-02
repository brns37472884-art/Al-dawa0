/**
 * ensure-plans — يضمن وجود الباقات (باقات الفئات العمرية) في قاعدة البيانات.
 * آمن للتكرار: يُنشئ الناقص فقط ولا يكتب فوق أسعار/إعدادات عدّلتها الإدارة.
 * يعمل تلقائيًا في Pre-deploy (scripts/migrate.sh) — على Railway لا يوجد seed يدوي.
 */
import { PrismaClient } from "@prisma/client";
import { syncPlans } from "../src/lib/plan-catalog";

const db = new PrismaClient();

async function main() {
  await syncPlans(db);
  const n = await db.plan.count();
  console.log(`✅ ensure-plans: ${n} باقة في قاعدة البيانات.`);
}

main()
  .catch((e) => {
    console.error("فشل ensure-plans:", e);
    process.exit(1);
  })
  .finally(() => db.$disconnect());
