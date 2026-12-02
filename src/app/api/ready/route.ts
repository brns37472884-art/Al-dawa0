import { db } from "@/lib/db";
import { redis } from "@/lib/redis";

/**
 * GET /api/ready — Readiness (عام، بلا بيانات حساسة):
 *  - القاعدة معطلة → 503 (التطبيق غير جاهز).
 *  - Redis معطل → 200 مع degraded:true (التطبيق يعمل لكن الطوابير/حدّ المعدل المشترك متدهورة) — يظهر للمراقبة.
 */
export async function GET() {
  try {
    await db.$queryRaw`SELECT 1`;
  } catch {
    return Response.json({ ok: false, db: "down" }, { status: 503 });
  }

  let redisStatus: "up" | "down" | "not_configured" = "not_configured";
  if (process.env.REDIS_URL) {
    try {
      const r = await redis();
      if (!r) redisStatus = "down";
      else {
        const pong = await Promise.race([r.ping(), new Promise<string>((_, rej) => setTimeout(() => rej(new Error("timeout")), 1500))]);
        redisStatus = pong === "PONG" ? "up" : "down";
      }
    } catch {
      redisStatus = "down";
    }
  }

  let pendingEvents: number | null = null;
  try {
    pendingEvents = await db.domainEvent.count({ where: { publishedAt: null } });
  } catch {
    /* غير حرج */
  }
  return Response.json({ ok: true, db: "up", redis: redisStatus, degraded: redisStatus === "down", pendingEvents });
}
