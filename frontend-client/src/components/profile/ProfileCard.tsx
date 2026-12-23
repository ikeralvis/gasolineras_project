import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";

/** Tarjeta de sección del perfil con icono y título. */
export function ProfileCard({ title, description, children }: Readonly<{ title: string; description?: string; children: ReactNode }>) {
  return (
    <section className="rounded-2xl border border-line bg-surface p-5 shadow-sm">
      <h2 className="text-base font-bold text-fg">{title}</h2>
      {description && <p className="mt-0.5 text-xs text-fg-muted">{description}</p>}
      <div className="mt-4">{children}</div>
    </section>
  );
}

/** Aviso cuando la función aún no tiene su migración: el resto del perfil sigue funcionando. */
export function UnavailableNotice() {
  const { t } = useTranslation();
  return (
    <p role="status" className="rounded-xl border border-line bg-surface-2 px-3 py-2.5 text-sm text-fg-muted">
      {t("profile.unavailable")}
    </p>
  );
}
