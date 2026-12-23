import { useTranslation } from "react-i18next";

interface Props {
  nombre: string;
  email: string;
  isAdmin: boolean;
  onLogout: () => void;
  onDelete: () => void;
}

/** Datos de la cuenta, cerrar sesión y eliminar la cuenta. */
export default function AccountSection({ nombre, email, isAdmin, onLogout, onDelete }: Readonly<Props>) {
  const { t } = useTranslation();
  return (
    <div className="space-y-5">
      <dl className="divide-y divide-line">
        <div className="flex items-center justify-between gap-3 py-2.5">
          <dt className="text-sm text-fg-muted">{t("profile.name")}</dt>
          <dd className="truncate text-sm font-medium text-fg">{nombre}</dd>
        </div>
        <div className="flex items-center justify-between gap-3 py-2.5">
          <dt className="text-sm text-fg-muted">{t("profile.email")}</dt>
          <dd className="max-w-[60%] truncate text-sm font-medium text-fg">{email}</dd>
        </div>
        <div className="flex items-center justify-between gap-3 py-2.5">
          <dt className="text-sm text-fg-muted">{t("profile.role")}</dt>
          <dd>
            <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-semibold ${isAdmin ? "bg-amber-100 text-amber-700" : "bg-blue-50 text-blue-700"}`}>
              {isAdmin ? t("profile.admin") : t("profile.user")}
            </span>
          </dd>
        </div>
      </dl>

      <button
        type="button"
        onClick={onLogout}
        className="flex min-h-11 w-full items-center justify-center rounded-xl bg-surface-3 px-4 text-sm font-semibold text-fg-2 hover:bg-line"
      >
        {t("profile.logout")}
      </button>

      <div className="rounded-2xl border border-red-200 bg-red-50/40 p-4">
        <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-red-600">{t("profile.dangerZone")}</p>
        <p className="mb-3 text-sm text-fg-muted">{t("profile.deleteAccountDescription")}</p>
        <button
          type="button"
          onClick={onDelete}
          className="flex min-h-11 items-center rounded-xl border border-red-200 bg-surface px-4 text-sm font-semibold text-red-600 hover:bg-red-50"
        >
          {t("profile.deleteAccount")}
        </button>
      </div>
    </div>
  );
}
