# تقرير التدقيق — AL-DAWA (branch: hardening/audit)

> **الحالة: لا تنشر هذا الـ branch على الإنتاج قبل اختباره على Staging.**
> بيئة العمل التي نُفّذ فيها التدقيق: فحص ثابت للكود فقط — لا `node_modules`، لا شبكة، لا قاعدة بيانات، لا متصفح.
> لذلك لم يُنفَّذ أي build أو اختبار تكامل أو أداء أو أمان ديناميكي. التصنيفات أدناه صادقة: PASS = اختُبر فعليًا ونجح، NOT TESTED = لم يُختبر.

## 1) ما اختُبر فعليًا (PASS)
| الاختبار | الأداة | النتيجة |
|---|---|---|
| 34 اختبار وحدة: أسعار الباقات، الفئات العمرية، المحتوى المحظور، flags، helpers، CSRF origin، تطابق الترجمة | محاكي مؤقت فوق `node:test` (وليس Vitest الحقيقي — غير مثبت هنا) | **PASS 34/34** |
| تطابق مفاتيح الترجمة عربي/إنجليزي (999+ مفتاح) | سكربت + اختبار | PASS |
| صياغة TypeScript للملفات المعدّلة (syntax فقط) | `tsc --noResolve` | PASS |
| وجود الصفحات التي تشير لها الروابط، ومسارات API التي تستدعيها الواجهة | سكربت ثابت | PASS |

**لم يُشغَّل `npm test` الحقيقي ولا `next build` ولا `tsc` كامل** — شغّلهم على Staging/CI قبل أي اعتماد.

## 2) الأخطاء المكتشفة والمُصلحة في هذا الـ branch
| # | الخطورة | الخطأ | الإصلاح | الملف |
|---|---|---|---|---|
| 1 | عالية | SMS/واتساب بمزود `mock` الافتراضي يُسجَّل كـ"أُرسل" (`ok:true`) في الإنتاج دون إرسال فعلي | في الإنتاج `mock` = NOT_CONFIGURED ويُسجَّل `OUTBOUND_NOT_CONFIGURED`/`FAILED`/`DELIVERED` بدل `OUTBOUND_SENT`. أُضيف مزود `webhook` عام (`SMS_WEBHOOK_URL`/`WHATSAPP_WEBHOOK_URL`+Token) لربط أي مزود حقيقي بلا تغيير منطق المنصة | `src/lib/notifications/index.ts` |
| 2 | عالية | البريد بلا SMTP في الإنتاج يرجع `true` (كأنه أُرسل)، وواجهة OTP/MFA تردّ `sent:true` دائمًا | `sendEmail` يرجع `false` في الإنتاج بلا SMTP؛ المسارات ترجع `EMAIL_SEND_FAILED` (502) برسالة واضحة | `email.ts`، `auth/[action]/route.ts`، i18n |
| 3 | متوسطة | `npm test` ينجح بلا أي اختبار (`passWithNoTests: true`) ولا يوجد مجلد tests | `passWithNoTests:false` + 5 ملفات اختبار فعلية | `vitest.config.ts`، `tests/unit/*` |
| 4 | متوسطة | تعطل Redis يُسقط حد المعدل لذاكرة كل نسخة بصمت | سجل خطأ واضح مرة/دقيقة (وضع متدهور) + ظهور `degraded` في `/api/ready` | `rate-limit.ts` |
| 5 | متوسطة | `/api/health` يستورد القاعدة بلا فائدة؛ لا فصل Liveness/Readiness؛ `/api/ready` لا يفحص Redis | `/api/health` = Liveness بلا اعتماديات؛ `/api/ready` = DB (503 لو سقطت) + Redis (`up/down/not_configured` + `degraded`) | `health/route.ts`، `ready/route.ts` |
| 6 | منخفضة | بطاقة "الكشف المبكر عن الأورام" تظهر مرتين في الصفحة الرئيسية | حُذف التكرار | `src/app/page.tsx` |

## 3) ما لم يُنفَّذ (NOT DONE) ولماذا
| البند المطلوب | الحالة | السبب |
|---|---|---|
| **TOTP** بديل MFA بالبريد + رموز استرداد | **NOT DONE** | يمس مسار دخول الأدمن/الأطباء (مخاطرة قفل حسابات) ويحتاج تغيير schema وواجهة تسجيل جهاز ولا يمكن اختباره بلا بيئة تشغيل. يُنفَّذ على Staging. حاليًا MFA بالبريد معطّل تلقائيًا بلا SMTP (قرار مؤقت موثّق). |
| Playwright E2E (15 سيناريو) | **NOT DONE** | لا متصفح/خادم/قاعدة هنا. لا يوجد `playwright.config`. |
| Integration Tests على قاعدة حقيقية | **NOT DONE** | لا PostgreSQL هنا. |
| Load Testing (k6) 50→1000 مستخدم | **NOT DONE / NOT TESTED** | يتطلب Staging. لا أرقام تحمل مُدّعاة. |
| نسخ احتياطي مجدول + اختبار استعادة | **NOT TESTED** | يُفعَّل من Railway (Backups) ويُجرَّب الاسترجاع على Staging. |
| تنبيهات Monitoring (Sentry/Uptime) | **NOT DONE** | يحتاج حسابات خارجية؛ `/api/health` و`/api/ready` جاهزان للربط. |
| Signed URLs قصيرة الصلاحية للملفات | **NOT DONE (بديل قائم)** | الملفات تُخدَّم عبر API بصلاحيات ملكية + `no-store` (لا رابط مباشر). Signed URLs تلزم فقط لو انتقلنا لـ S3 مباشر. |
| قاعدة البيانات: فهارس/Pooling/EXPLAIN | **NOT TESTED** | الفهارس الحالية موجودة على الجداول الأساسية (2–4 لكل جدول)، لكن بدون قاعدة حقيقية لا يمكن قياس الاستعلامات البطيئة. |

## 4) ملاحظات من الفحص الثابت (لم تُعدَّل — تحتاج قرارًا/اختبارًا)
| الخطورة | الملاحظة |
|---|---|
| متوسطة (أداء) | `admin/[section]` قسما `labs` و`stats` ينفذان 3–5 استعلامات `count` لكل معمل (N+1). مقبول لعشرات المعامل؛ يلزم `groupBy` عند الألوف. |
| متوسطة | `claim` (تنظيف المنتهية) يمر على كل السجلات المنتهية بلا `take` — يُحوَّل لدُفعات. |
| منخفضة | قوائم صغيرة بلا pagination (markaz، labs العامة، plans) — مقبولة لحجمها الحالي. |
| معلومة | 5 مسارات API بلا مصادقة عن قصد: plans/config/ready/health/contact (contact عليه rate limit). كل مسارات `[id]` تتحقق من الملكية/الدور في الكود. |
| معلومة | ملفات التقارير: تحقق magic bytes وحجم 5MB وتشفير `LAB_ENC_KEY` موجودة في الكود — لم تُختبر فعليًا. |
| معلومة | الإنتاج: `local` storage يُحوَّل تلقائيًا إلى `db` (Postgres) — يصمد أمام إعادة النشر ويراه الـ worker؛ S3 اختياري. |

## 5) جاهزية الإطلاق
**غير مُعلنة.** شرط البرومت (وظائف + صلاحيات + تكامل + أمان + أداء + استعادة النسخ) لم يتحقق: لم يُنفَّذ منها إلا اختبارات الوحدة. المطلوب قبل الإطلاق:
1. `npm ci && npm run typecheck && npm run lint && npm test && npm run build` على CI/Staging.
2. تنفيذ Playwright + Integration على Staging، ثم k6 تدريجيًا.
3. تفعيل Backups واختبار استعادة.
4. ربط SMTP ثم تنفيذ TOTP.
5. ربط مزود SMS/واتساب عبر `*_PROVIDER=webhook`.
6. اعتماد الباقات من الأدمن.

## 6) المتغيرات المطلوبة (بلا قيم)
`DATABASE_URL`, `REDIS_URL`, `JWT_SECRET`, `LAB_ENC_KEY`, `NODE_ENV=production`, `PUBLIC_BASE_URL`, `TRUSTED_PROXY`, `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `EMAIL_VERIFICATION_REQUIRED`.
اختيارية: `SMTP_*`, `SMS_PROVIDER`/`SMS_WEBHOOK_URL`/`SMS_WEBHOOK_TOKEN`, `WHATSAPP_PROVIDER`/`WHATSAPP_WEBHOOK_URL`/`WHATSAPP_WEBHOOK_TOKEN`, `STORAGE_PROVIDER` (`db` افتراضي في الإنتاج | `s3`), `S3_*`, `PLANS_AUTO_APPROVE` (مؤقت).

---
# الجولة الثانية (branch: hardening/full-audit — مبني فوق PR #2 + الجولة الأولى)
> لا يزال فحصًا ثابتًا + اختبارات وحدة. لم يُبنَ المشروع ولم تُشغَّل E2E/Load هنا (لا بيئة تشغيل). السكربتات جاهزة للتشغيل على Staging.

## إصلاحات
| الخطورة | الخطأ | الإصلاح |
|---|---|---|
| **عالية (عطل وظيفي)** | لوحة الدكتور تنادي `GET /api/reports/[id]` و`/file` لكنهما يطلبان `patient:self` والدكتور لا يملكها → 403: الطبيب لا يفتح الحالة ولا الملف الأصلي | `requireAnyCapability(["patient:self","doctor:review"])` للـGET فقط؛ فحص الإسناد/الملكية داخل `canAccess` كما هو؛ الكتابة (PATCH) للمريض فقط |
| متوسطة (أداء) | N+1 في أقسام الأدمن `labs` و`network` (3–5 استعلامات لكل معمل) | `groupBy` (3 استعلامات تجميع) + استعلام خام واحد للقيم الحرجة |
| متوسطة | تنظيف النتائج المعلقة (claim + worker) بلا `take` | دفعات 200 |
| متوسطة | مهام BullMQ: محاولة ثانية فورية بلا backoff؛ لا تسجيل للمهام الفاشلة؛ أخطاء Redis بالعامل صامتة | `attempts:3` + exponential backoff، `removeOnFail:1000`، مستمعو `failed`/`error` في العامل |
| متوسطة | بديل الإشعار المباشر عند فشل الطابور كان يرسل `to:""` | يجلب رقم المستخدم؛ وفشل الطابور يُسجَّل بوضوح (وضع متدهور) |

## تحقق ثابت: تطابق الصلاحيات بين الواجهة والـ API
سكربت يقارن كل استدعاء `/api/...` في كل لوحة (مريض/دكتور/معمل/مسؤول طبي/أدمن) بصلاحية المسار: **0 عدم تطابق** بعد الإصلاح.

## ملفات اختبار جديدة (لم تُشغَّل هنا)
`playwright.config.ts`، `tests/e2e/{public,rbac,subscription}.spec.ts`، `tests/load/k6-staging.js` — تشترط `E2E_ALLOW_STAGING=yes` / `I_CONFIRM_STAGING=yes` لمنع تشغيلها على الإنتاج.

## ما زال NOT TESTED / مفتوح
- `next build` و`tsc` الكاملان، `npm test` الحقيقي، اختبارات التكامل (PR #2) — على CI/Staging.
- E2E وk6 وقياس P50/P95/P99 والاختناق الفعلي، النسخ الاحتياطي واستعادته.
- **CSP كاملة (`script-src`)**: غير موجودة (يوجد `frame-ancestors` وnosniff وHSTS وReferrer/Permissions). تحتاج nonces مع Next — تُجرَّب على Staging.
- العامل لا يُشغِّل صيانة مرة واحدة عند تعدد النسخ (تعمل في كل نسخة؛ العمليات متكررة الأمان لكن مهدرة) — الأفضل Repeatable Job في BullMQ.
- حالة "لوحة الأدمن ترى بيانات اتصال المرضى (إيميل/هاتف)" قرار منتج وليس خطأ.
