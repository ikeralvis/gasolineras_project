import { useTranslation } from "react-i18next";
import { COMBUSTIBLES } from "./fuelOptions";
import BrandPreferences from "./BrandPreferences";
import ThemeSelector from "../ThemeSelector";

interface Props {
  combustible: string;
  guardando: boolean;
  onGuardarCombustible: (combustible: string) => Promise<unknown>;
}

/** Combustible habitual (perfil) y marcas favoritas con descuento de socio. */
export default function PreferencesSection({ combustible, guardando, onGuardarCombustible }: Readonly<Props>) {
  const { t } = useTranslation();

  return (
    <div className="space-y-6">
      <div>
        <p id="combustible-label" className="mb-2 text-sm font-medium text-fg-2">
          {t("profile.fuelType")}
        </p>
        <div role="radiogroup" aria-labelledby="combustible-label" className="grid grid-cols-2 gap-2">
          {COMBUSTIBLES.map((c) => {
            const activo = combustible === c.value;
            return (
              <button
                key={c.value}
                type="button"
                role="radio"
                aria-checked={activo}
                disabled={guardando}
                onClick={() => void onGuardarCombustible(c.value)}
                className={`relative flex min-h-11 items-center gap-2.5 rounded-xl border-2 px-3 py-2.5 text-left transition-all ${
                  activo
                    ? "border-(--color-primary) bg-tg-b-f0f2ff text-(--color-primary)"
                    : "border-line bg-surface-2 text-fg-2 hover:border-line-strong hover:bg-surface"
                }`}
              >
                <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: c.color }} aria-hidden="true" />
                <span className="text-xs font-medium leading-tight">{c.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="border-t border-line pt-5">
        <h3 className="mb-2 text-sm font-bold text-fg">{t("theme.label")}</h3>
        <ThemeSelector />
      </div>

      <div className="border-t border-line pt-5">
        <h3 className="text-sm font-bold text-fg">{t("profile.favoriteBrands")}</h3>
        <p className="mb-3 text-xs text-fg-muted">{t("profile.favoriteBrandsDescription")}</p>
        <BrandPreferences />
      </div>
    </div>
  );
}
