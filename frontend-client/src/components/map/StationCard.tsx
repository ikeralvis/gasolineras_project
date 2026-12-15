import { useTranslation } from "react-i18next";
import { LuChevronRight, LuMapPin, LuStar } from "react-icons/lu";
import { MdLocalGasStation } from "react-icons/md";
import { getBrandByRotulo } from "../../data/brands";
import { formatDistance, formatPrice, type PriceTier } from "../../lib/stations";

export interface StationCardData {
  id: string;
  name: string;
  place: string;
  price: number | null;
  tier: PriceTier;
  distanceKm: number | null;
  cheapest: boolean;
  member: "none" | "favorite" | "partner";
}

const TIER_STYLE: Record<PriceTier, string> = {
  cheap: "bg-(--tg-cheap-soft) text-(--tg-cheap)",
  mid: "bg-(--tg-mid-soft) text-(--tg-mid)",
  high: "bg-(--tg-high-soft) text-(--tg-high)",
};

export default function StationCard({
  data,
  selected,
  onSelect,
}: Readonly<{ data: StationCardData; selected: boolean; onSelect: (id: string) => void }>) {
  const { t } = useTranslation();
  const brand = getBrandByRotulo(data.name);

  return (
    <button
      type="button"
      onClick={() => onSelect(data.id)}
      aria-pressed={selected}
      className={`tg-press flex w-full items-center gap-3 rounded-2xl p-3 text-left ring-1 ${
        selected
          ? "bg-(--color-primary-soft) ring-(--color-primary)"
          : data.member === "none"
            ? "bg-white/80 ring-slate-200/80"
            : "bg-amber-50/90 ring-2 ring-amber-300"
      }`}
    >
      <span className="grid h-12 w-12 shrink-0 place-items-center overflow-hidden rounded-xl bg-slate-100">
        {brand ? (
          <img src={brand.logo} alt="" className="h-9 w-9 object-contain" draggable={false} />
        ) : (
          <MdLocalGasStation className="h-6 w-6 text-slate-500" aria-hidden="true" />
        )}
      </span>

      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-1.5">
          <span className="truncate text-[15px] font-bold text-slate-900">{data.name || "—"}</span>
          {data.member !== "none" && (
            <span
              className={`inline-flex shrink-0 items-center gap-0.5 rounded-full px-1.5 py-0.5 text-[10px] font-bold ${
                data.member === "partner" ? "bg-amber-100 text-amber-800" : "bg-indigo-100 text-indigo-800"
              }`}
            >
              <LuStar className="h-3 w-3" aria-hidden="true" />
              {data.member === "partner" ? t("explore.member") : t("explore.yourBrand")}
            </span>
          )}
        </span>
        <span className="mt-0.5 flex items-center gap-1 text-xs text-slate-500">
          <LuMapPin className="h-3 w-3 shrink-0" aria-hidden="true" />
          <span className="truncate">{data.place}</span>
          {data.distanceKm !== null && <span className="shrink-0 font-semibold text-slate-700">· {formatDistance(data.distanceKm)}</span>}
        </span>
        {data.cheapest && (
          <span className="mt-1 inline-block rounded-full bg-(--tg-cheap) px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-white">
            {t("explore.cheapestHere")}
          </span>
        )}
      </span>

      <span className="flex shrink-0 flex-col items-end gap-1">
        <span className="tg-num text-xl font-extrabold leading-none text-slate-900">
          {formatPrice(data.price)}
          <span className="ml-0.5 text-[10px] font-semibold text-slate-500">€/L</span>
        </span>
        <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${TIER_STYLE[data.tier]}`}>
          {t(`explore.tier.${data.tier}`)}
        </span>
      </span>
      <LuChevronRight className="h-4 w-4 shrink-0 text-slate-300" aria-hidden="true" />
    </button>
  );
}
