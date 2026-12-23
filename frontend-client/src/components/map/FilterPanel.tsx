import { useEffect, useId, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { LuCheck, LuSlidersHorizontal, LuStar } from "react-icons/lu";
import ThemeSelector from "../ThemeSelector";
import { BRANDS } from "../../data/brands";
import { FUELS, getFuel, type FuelId } from "../../lib/stations";

interface FilterPanelProps {
  fuel: FuelId;
  onFuelChange: (fuel: FuelId) => void;
  /** Ids de marca elegidas, o ["mine"]. Vacío = todas. */
  brands: string[];
  onBrandsChange: (brands: string[]) => void;
  maxText: string;
  onMaxChange: (value: string) => void;
  /** Solo se ofrece "Mis marcas" si el usuario tiene alguna guardada. */
  hasMyBrands: boolean;
}

/**
 * Un único botón en la barra de búsqueda (combustible actual + punto si hay marca filtrada)
 * que abre un panel con todos los filtros. Sustituye a las dos filas de chips.
 */
export default function FilterPanel({ fuel, onFuelChange, brands, onBrandsChange, maxText, onMaxChange, hasMyBrands }: Readonly<FilterPanelProps>) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const panelId = useId();
  const brandActive = brands.length > 0 || maxText !== "";
  const mine = brands[0] === "mine";
  const toggle = (id: string) => {
    const current = mine ? [] : brands;
    onBrandsChange(current.includes(id) ? current.filter((b) => b !== id) : [...current, id]);
  };

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div ref={rootRef} className="relative shrink-0">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-controls={panelId}
        aria-label={t("explore.filters")}
        className={`tg-press relative flex h-9 items-center gap-1.5 rounded-full pl-2.5 pr-3 text-[13px] font-extrabold ${
          open || brandActive ? "bg-(--color-primary) text-white" : "bg-surface-3 text-fg"
        }`}
      >
        <LuSlidersHorizontal className="h-4 w-4" aria-hidden="true" />
        {getFuel(fuel).label}
        {brandActive && <span className="absolute -right-0.5 -top-0.5 h-2.5 w-2.5 rounded-full bg-amber-400 ring-2 ring-surface" aria-hidden="true" />}
      </button>

      {open && (
        <div
          id={panelId}
          role="dialog"
          aria-label={t("explore.filters")}
          className="tg-panel absolute right-0 top-[calc(100%+0.75rem)] z-20 w-[min(22rem,calc(100vw-1.5rem))] rounded-3xl p-4"
        >
          <p className="mb-2 text-[11px] font-bold uppercase tracking-[0.08em] text-fg-muted">{t("explore.fuelType")}</p>
          <div role="radiogroup" aria-label={t("explore.fuelType")} className="grid grid-cols-4 gap-1 rounded-2xl bg-surface-3 p-1">
            {FUELS.map((f) => {
              const active = f.id === fuel;
              return (
                <button
                  key={f.id}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => onFuelChange(f.id)}
                  className={`tg-press h-10 rounded-xl text-[13px] font-bold ${active ? "bg-surface text-(--color-primary) shadow-sm" : "text-fg-muted"}`}
                >
                  {f.label}
                </button>
              );
            })}
          </div>

          <p className="mb-2 mt-4 text-[11px] font-bold uppercase tracking-[0.08em] text-fg-muted">{t("explore.brands")}</p>
          <div className="grid max-h-[40dvh] grid-cols-4 gap-2 overflow-y-auto overscroll-contain pb-1">
            <BrandTile label={t("explore.allBrands")} active={brands.length === 0} onClick={() => onBrandsChange([])}>
              <span className="text-[15px] font-extrabold text-fg-2">∗</span>
            </BrandTile>
            {hasMyBrands && (
              <BrandTile label={t("explore.myBrands")} active={mine} onClick={() => onBrandsChange(mine ? [] : ["mine"])} accent>
                <LuStar className="h-5 w-5 fill-amber-400 text-amber-500" aria-hidden="true" />
              </BrandTile>
            )}
            {BRANDS.map((b) => (
              <BrandTile key={b.id} label={b.label} active={brands.includes(b.id)} onClick={() => toggle(b.id)}>
                <img src={b.logo} alt="" className="h-7 w-7 object-contain" draggable={false} />
              </BrandTile>
            ))}
          </div>

          <label className="mt-3 flex items-center justify-between gap-3 text-[13px] font-bold text-fg-2">
            {t("gasStations.maxPrice")}
            <input
              type="text"
              inputMode="decimal"
              value={maxText}
              onChange={(e) => onMaxChange(e.target.value)}
              placeholder={t("gasStations.maxPricePlaceholder")}
              className="h-11 w-28 rounded-xl border border-line bg-surface-2 px-3 text-right text-base tabular-nums text-fg focus-visible:outline-2 focus-visible:outline-(--color-primary)"
            />
          </label>

          <div className="mt-3 md:hidden">
            <ThemeSelector />
          </div>

          <button
            type="button"
            onClick={() => setOpen(false)}
            className="tg-press mt-3 flex h-11 w-full items-center justify-center rounded-2xl bg-(--color-primary) text-sm font-bold text-white"
          >
            {t("explore.done")}
          </button>
        </div>
      )}
    </div>
  );
}

function BrandTile({
  label,
  active,
  accent = false,
  onClick,
  children,
}: Readonly<{ label: string; active: boolean; accent?: boolean; onClick: () => void; children: React.ReactNode }>) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={`tg-press relative flex flex-col items-center gap-1 rounded-2xl px-1 py-2 text-[11px] font-semibold ring-1 ${
        active
          ? accent ? "bg-amber-50 text-amber-900 ring-2 ring-amber-400" : "bg-(--color-primary-soft) text-(--color-primary) ring-2 ring-(--color-primary)"
          : "bg-surface text-fg-2 ring-line"
      }`}
    >
      <span className="grid h-9 w-9 place-items-center rounded-xl bg-surface-2">{children}</span>
      <span className="w-full truncate text-center">{label}</span>
      {active && (
        <LuCheck className="absolute right-1 top-1 h-3.5 w-3.5 rounded-full bg-(--color-primary) p-0.5 text-white" aria-hidden="true" />
      )}
    </button>
  );
}
