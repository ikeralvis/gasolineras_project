import { useTranslation } from "react-i18next";
import { LuStar } from "react-icons/lu";
import { BRANDS } from "../../data/brands";
import { FUELS, type FuelId } from "../../lib/stations";

export type BrandFilter = "all" | "mine" | string;

interface FilterBarProps {
  fuel: FuelId;
  onFuelChange: (fuel: FuelId) => void;
  brand: BrandFilter;
  onBrandChange: (brand: BrandFilter) => void;
  /** Solo se ofrece "Mis marcas" si el usuario tiene alguna guardada. */
  hasMyBrands: boolean;
}

// Sin backdrop-filter: dentro de un contenedor con scroll horizontal pinta un rectángulo borroso.
const chip = "tg-press inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full bg-white/95 px-3 text-[13px] font-bold shadow-md ring-1 ring-black/5";

export default function FilterBar({ fuel, onFuelChange, brand, onBrandChange, hasMyBrands }: Readonly<FilterBarProps>) {
  const { t } = useTranslation();

  return (
    <div className="pointer-events-auto -mx-3 flex flex-col gap-2">
      <div
        role="radiogroup"
        aria-label={t("explore.fuelType")}
        className="tg-hide-scrollbar flex gap-2 overflow-x-auto px-3 pb-0.5"
      >
        {FUELS.map((f) => {
          const active = f.id === fuel;
          return (
            <button
              key={f.id}
              type="button"
              role="radio"
              aria-checked={active}
              onClick={() => onFuelChange(f.id)}
              className={`${chip} ${active ? "!bg-(--color-primary) !text-white" : "text-slate-700"}`}
            >
              {f.label}
            </button>
          );
        })}
      </div>

      <div className="tg-hide-scrollbar flex gap-2 overflow-x-auto px-3 pb-0.5" aria-label={t("explore.brands")}>
        <button
          type="button"
          aria-pressed={brand === "all"}
          onClick={() => onBrandChange("all")}
          className={`${chip} ${brand === "all" ? "!bg-slate-900 !text-white" : "text-slate-700"}`}
        >
          {t("explore.allBrands")}
        </button>
        {hasMyBrands && (
          <button
            type="button"
            aria-pressed={brand === "mine"}
            onClick={() => onBrandChange("mine")}
            className={`${chip} ${brand === "mine" ? "!bg-amber-500 !text-white" : "text-amber-800"}`}
          >
            <LuStar className="h-3.5 w-3.5" aria-hidden="true" />
            {t("explore.myBrands")}
          </button>
        )}
        {BRANDS.map((b) => {
          const active = brand === b.id;
          return (
            <button
              key={b.id}
              type="button"
              aria-pressed={active}
              onClick={() => onBrandChange(active ? "all" : b.id)}
              className={`${chip} ${active ? "!bg-slate-900 !text-white" : "text-slate-700"}`}
            >
              <img src={b.logo} alt="" className="h-5 w-5 rounded-full bg-white object-contain p-0.5" draggable={false} />
              {b.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}
