"use client";
import { ReactNode } from "react";
import { ShieldCheck, Plus } from "lucide-react";
import { useLang } from "@/lib/i18n";
import { Badge, Card, CardContent } from "@/components/ui/core";
import type { PlanView } from "@/lib/plan-catalog";

export type { PlanView };

/** نص الفئة العمرية: "من 18 إلى 34 سنة" / "76 سنة فأكثر" */
export function ageText(p: Pick<PlanView, "ageMin" | "ageMax">, t: (k: string, v?: Record<string, string | number>) => string): string | null {
  if (p.ageMin !== null && p.ageMax !== null) return t("plans.ageRange", { a: p.ageMin, b: p.ageMax });
  if (p.ageMin !== null) return t("plans.ageFrom", { a: p.ageMin });
  return null;
}

/** بطاقة باقة واحدة — تُستخدم في الصفحة الرئيسية وصفحة الاشتراك */
export function PlanCard({ p, footer, selected, onClick }: { p: PlanView; footer?: ReactNode; selected?: boolean; onClick?: () => void }) {
  const { t, lang } = useLang();
  const ar = lang === "ar";
  const age = ageText(p, t);
  const includes = ar ? p.includesAr : p.includesEn;
  return (
    <Card className={`card-hover h-full ${selected ? "border-medblue ring-2 ring-medblue/30" : ""}`}>
      <div
        role={onClick ? "button" : undefined}
        tabIndex={onClick ? 0 : undefined}
        onClick={onClick}
        onKeyDown={onClick ? (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onClick(); } } : undefined}
        className={`block h-full w-full text-start ${onClick ? "cursor-pointer" : ""}`}
      >
        <CardContent className="flex h-full flex-col p-5">
          <div className="flex items-start justify-between gap-2">
            <h3 className="text-lg font-bold text-navy">{ar ? p.nameAr : p.nameEn}</h3>
            {age && <Badge tone="info">{age}</Badge>}
          </div>

          {p.priceEgp === null ? (
            <div className="mt-2 text-xl font-extrabold text-medblue">{t("plans.doctorOnly")}</div>
          ) : (
            <div className="mt-2">
              <div className="flex items-baseline gap-2">
                <span className="text-3xl font-extrabold text-medblue">{p.priceEgp}</span>
                <span className="text-sm text-muted">{t("packages.currency")}</span>
              </div>
              <div className="text-xs text-muted">{t("plans.estimate")}</div>
            </div>
          )}

          <ul className="mt-4 space-y-2">
            {includes.map((f) => (
              <li key={f} className="flex items-start gap-2 text-sm text-ink">
                <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-success" />
                {f}
              </li>
            ))}
          </ul>

          {p.extras.length > 0 && (
            <div className="mt-4 rounded-xl bg-lightblue/60 p-3">
              <div className="mb-2 text-xs font-bold text-navy">{t("plans.extras")}</div>
              <ul className="space-y-2">
                {p.extras.map((e) => (
                  <li key={e.id} className="flex items-start gap-2 text-sm text-ink">
                    <Plus className="mt-0.5 h-4 w-4 shrink-0 text-medblue" />
                    <span className="flex-1">
                      <span className="text-xs font-bold text-muted">{ar ? e.whoAr : e.whoEn} — </span>
                      {ar ? e.labelAr : e.labelEn}
                    </span>
                    <span className="shrink-0 text-xs font-bold text-medblue-dark">
                      {e.priceEgp === null ? t("plans.centerPrice") : `+${e.priceEgp} ${t("packages.currency")}`}
                    </span>
                  </li>
                ))}
              </ul>
              {p.totalWithExtrasEgp !== null && (
                <div className="mt-3 flex items-center justify-between border-t border-line pt-2 text-sm font-bold text-navy">
                  <span>{t("plans.totalWithExtras")}</span>
                  <span>{p.totalWithExtrasEgp} {t("packages.currency")}</span>
                </div>
              )}
            </div>
          )}

          <div className="mt-auto pt-4">
            {footer}
            <p className="mt-3 border-t border-line pt-3 text-xs text-muted">{t("plans.disclaimer")}</p>
          </div>
        </CardContent>
      </div>
    </Card>
  );
}

/** قسم باقات الفئات العمرية + 76+ + المتابعة */
export function PlanSections({ plans, renderFooter, selectedKey, onSelect }: {
  plans: PlanView[];
  renderFooter?: (p: PlanView) => ReactNode;
  selectedKey?: string;
  onSelect?: (key: string) => void;
}) {
  const { t } = useLang();
  const age = plans.filter((p) => p.kind === "AGE");
  const older = plans.filter((p) => p.kind === "DOCTOR_ONLY");
  const follow = plans.filter((p) => p.kind === "FOLLOWUP");
  const card = (p: PlanView) => (
    <PlanCard key={p.key} p={p} footer={renderFooter?.(p)} selected={selectedKey === p.key} onClick={onSelect && p.priceEgp !== null ? () => onSelect(p.key) : undefined} />
  );
  return (
    <div className="space-y-10">
      {(age.length > 0 || older.length > 0) && (
        <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">{[...age, ...older].map(card)}</div>
      )}
      {follow.length > 0 && (
        <div>
          <h3 className="text-xl font-extrabold text-navy">{t("plans.followTitle")}</h3>
          <p className="mb-4 mt-1 text-sm text-muted">{t("plans.followSub")}</p>
          <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
            {follow.map(card)}
            <Card className="h-full">
              <CardContent className="p-5">
                <h3 className="text-lg font-bold text-navy">{t("plans.hepName")}</h3>
                <p className="mt-2 text-sm text-muted">{t("plans.hepNoRepeat")}</p>
              </CardContent>
            </Card>
          </div>
        </div>
      )}
    </div>
  );
}
