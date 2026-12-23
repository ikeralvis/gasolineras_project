import { useState } from "react";
import { useTranslation } from "react-i18next";
import { BRANDS } from "../../data/brands";
import { useBrandPreferences } from "../../hooks/useBrandPreferences";

/** Marcas favoritas, socio y descuento o saldo por marca. */
export default function BrandPreferences() {
  const { t } = useTranslation();
  const { marcas: marcasFavoritas, esMarcaFavorita, getSocio, toggleMarca, guardarMarca } = useBrandPreferences();
  const prefOf = (marca: string) => marcasFavoritas.find((m) => m.marca === marca);
  const [marcaGuardando, setMarcaGuardando] = useState<string | null>(null);

  const ejecutar = async (marcaId: string, accion: () => Promise<unknown>, etiqueta: string) => {
    setMarcaGuardando(marcaId);
    try {
      await accion();
    } catch (err) {
      console.error(etiqueta, err);
    } finally {
      setMarcaGuardando(null);
    }
  };

  return (
    <>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        {BRANDS.map((brand) => {
          const isFav = esMarcaFavorita(brand.id);
          const isSocio = getSocio(brand.id);
          const isSaving = marcaGuardando === brand.id;
          return (
            <div key={brand.id} className={`relative rounded-xl border-2 p-2.5 transition-all ${isFav ? "border-(--color-primary) bg-tg-b-f0f2ff" : "border-line bg-surface-2"}`}>
              <button
                type="button"
                aria-pressed={isFav}
                onClick={() => ejecutar(brand.id, () => toggleMarca(brand.id), "Error al actualizar marca favorita:")}
                disabled={isSaving}
                className="flex min-h-11 w-full items-center gap-2 text-left disabled:opacity-50"
              >
                <img src={brand.logo} alt="" className="h-7 w-7 shrink-0 rounded-md bg-surface object-contain p-0.5" />
                <span className="truncate text-xs font-semibold text-fg">{brand.label}</span>
                {isFav && <span className="ml-auto shrink-0 text-xs font-bold text-(--color-primary)">✓<span className="sr-only"> {t("profile.favoriteBrands")}</span></span>}
              </button>

              {isFav && (
                <label className="mt-2 flex min-h-11 cursor-pointer items-center gap-1.5 border-t border-line pt-2">
                  <input
                    type="checkbox"
                    checked={isSocio}
                    disabled={isSaving}
                    onChange={(e) => ejecutar(brand.id, () => guardarMarca(brand.id, e.target.checked), "Error al actualizar socio de marca:")}
                    className="h-4 w-4 accent-(--color-primary)"
                  />
                  <span className="text-[11px] font-medium text-fg-muted">{t("profile.isMember")}</span>
                </label>
              )}

              {isFav && isSocio && (
                <div className="mt-2 grid grid-cols-2 gap-2">
                  <BenefitField
                    label={t("profile.discountCents")}
                    value={prefOf(brand.id)?.descuentoCentLitro ?? 0}
                    disabled={isSaving}
                    onCommit={(v) => ejecutar(brand.id, () => guardarMarca(brand.id, true, { descuentoCentLitro: v }), "Error al guardar el descuento de socio:")}
                  />
                  <BenefitField
                    label={t("profile.cashbackPct")}
                    value={prefOf(brand.id)?.saldoPct ?? 0}
                    disabled={isSaving}
                    onCommit={(v) => ejecutar(brand.id, () => guardarMarca(brand.id, true, { saldoPct: v }), "Error al guardar el descuento de socio:")}
                  />
                </div>
              )}
            </div>
          );
        })}
      </div>

      {marcasFavoritas.length === 0 && (
        <p className="mt-3 text-xs text-fg-muted">{t("profile.noBrandSelected")}</p>
      )}
    </>
  );
}

/** Campo numérico que guarda al salir del campo, con límites de 0 a 30. */
function BenefitField({ label, value, disabled, onCommit }: Readonly<{ label: string; value: number; disabled: boolean; onCommit: (value: number) => void }>) {
  const [draft, setDraft] = useState<string | null>(null);
  const shown = draft ?? String(value).replace(".", ",");

  const commit = () => {
    if (draft === null) return;
    const parsed = Number.parseFloat(draft.replace(",", "."));
    setDraft(null);
    if (!Number.isFinite(parsed)) return;
    const clamped = Math.min(30, Math.max(0, Math.round(parsed * 10) / 10));
    if (clamped !== value) onCommit(clamped);
  };

  return (
    <label className="block">
      <span className="block text-[10px] font-medium text-fg-muted">{label}</span>
      <input
        type="text"
        inputMode="decimal"
        value={shown}
        disabled={disabled}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); }}
        className="mt-0.5 h-11 w-full rounded-lg border border-line bg-surface px-2 text-base font-semibold tabular-nums text-fg"
      />
    </label>
  );
}
