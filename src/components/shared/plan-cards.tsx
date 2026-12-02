"use client";
import { ReactNode } from "react";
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
          </div>
        </div>
      )}
    </div>
  );
}
