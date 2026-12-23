import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import ThemeSelector from "./ThemeSelector";

const CURRENT_YEAR = new Date().getFullYear();

export default function Footer() {
  const { t } = useTranslation();
  return (
    <footer className="border-t border-line bg-surface/80 mt-10">
      <div className="max-w-7xl mx-auto px-4 py-8">
        <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div>
            <p className="text-sm font-semibold text-tg-t-0f172a">TankGo</p>
            <p className="text-xs text-fg-muted">{t("footer.tagline")}</p>
          </div>

          <div className="flex flex-wrap gap-3 text-sm text-fg-muted">
            <Link to="/legal" className="hover:text-(--color-primary)">{t("footer.legal")}</Link>
            <Link to="/privacy" className="hover:text-(--color-primary)">{t("footer.privacy")}</Link>
            <Link to="/accessibility" className="hover:text-(--color-primary)">{t("footer.accessibility")}</Link>
            <Link to="/faq" className="hover:text-(--color-primary)">FAQ</Link>
          </div>
        </div>

        <div className="mt-6 flex flex-col gap-2 text-xs text-fg-muted md:flex-row md:items-center md:justify-between">
          {/* El móvil no tiene barra superior. */}
          <div className="max-w-xs md:hidden">
            <ThemeSelector />
          </div>
          <span>{t("footer.rights", { year: CURRENT_YEAR })}</span>
          <span>{t("footer.contact")}: iker.a@opendeusto.es</span>
        </div>
      </div>
    </footer>
  );
}
