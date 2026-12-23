import { useTranslation } from "react-i18next";

/** Aviso cuando la función aún no tiene su migración: el resto del perfil sigue funcionando. */
export function UnavailableNotice() {
  const { t } = useTranslation();
  return (
    <p role="status" className="rounded-xl border border-line bg-surface-2 px-3 py-2.5 text-sm text-fg-muted">
      {t("profile.unavailable")}
    </p>
  );
}
