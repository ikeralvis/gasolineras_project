import { useState } from "react";
import { useTranslation } from "react-i18next";
import { COMBUSTIBLES } from "./fuelOptions";
import BrandPreferences from "./BrandPreferences";

interface Props {
  combustible: string;
  guardando: boolean;
  onGuardarCombustible: (combustible: string) => Promise<void>;
}

/** Combustible habitual (perfil) y marcas favoritas con descuento de socio. */
export default function PreferencesSection({ combustible, guardando, onGuardarCombustible }: Readonly<Props>) {
  const { t } = useTranslation();
  const [seleccion, setSeleccion] = useState(combustible);
  const cambiado = seleccion !== combustible;

  return (
    <div className="space-y-6">
      <div>
        <p id="combustible-label" className="mb-2 text-sm font-medium text-fg-2">
          {t("profile.fuelType")}
        </p>
        <div role="radiogroup" aria-labelledby="combustible-label" className="grid grid-cols-2 gap-2">
          {COMBUSTIBLES.map((c) => {
            const activo = seleccion === c.value;
            return (
              <button
                key={c.value}
                type="button"
                role="radio"
                aria-checked={activo}
                onClick={() => setSeleccion(c.value)}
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
        <button
          type="button"
          disabled={!cambiado || guardando}
          onClick={() => onGuardarCombustible(seleccion)}
          className="mt-3 flex min-h-11 w-full items-center justify-center rounded-xl bg-(--color-primary) px-4 text-sm font-semibold text-white disabled:bg-line disabled:text-fg-muted"
        >
          {guardando ? t("profile.saving") : t("profile.savePreference")}
        </button>
      </div>

      <div className="border-t border-line pt-5">
        <h3 className="text-sm font-bold text-fg">{t("profile.favoriteBrands")}</h3>
        <p className="mb-3 text-xs text-fg-muted">{t("profile.favoriteBrandsDescription")}</p>
        <BrandPreferences />
      </div>
    </div>
  );
}
