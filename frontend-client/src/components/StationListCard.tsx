import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import { LuChevronRight, LuMapPin, LuStar } from "react-icons/lu";
import { MdLocalGasStation } from "react-icons/md";
import { getBrandByRotulo } from "../data/brands";
import { formatDistance, formatPrice, type PriceTier } from "../lib/stations";
import type { StationCardData } from "./map/StationCard";
import FavoritoButton from "./FavoritoButton";

// Mismos colores que map/StationCard (cheap/mid/high).
const TIER_STYLE: Record<PriceTier, string> = {
  cheap: "bg-(--tg-cheap-soft) text-(--tg-cheap)",
  mid: "bg-(--tg-mid-soft) text-(--tg-mid)",
  high: "bg-(--tg-high-soft) text-(--tg-high)",
};

/** Cambio de precio desde ayer en €/L (negativo = bajó). null o 0 = no se muestra. */
export type StationListItem = StationCardData & { cambioAyer?: number | null };

/**
 * Tarjeta de la lista. Todo el área es un enlace (un único <a> que cubre la tarjeta);
 * el corazón va por encima y no lo activa, así no hay controles anidados.
 */
export default function StationListCard({ data }: Readonly<{ data: StationListItem }>) {
  const { t, i18n } = useTranslation();
  const brand = getBrandByRotulo(data.name);
  const place = data.place || t("gasStations.stationFallback");
  const cambio = data.cambioAyer ?? 0;
  const cents = Math.round(Math.abs(cambio) * 1000) / 10;
  const cambioTexto = cents === 0
    ? null
    : t(cambio < 0 ? "favorites.changeDown" : "favorites.changeUp", {
        value: cents.toLocaleString(i18n?.language, { maximumFractionDigits: 1 }),
      });

  return (
    <article
      className={`group relative flex items-center gap-3 rounded-2xl p-3 ring-1 transition-[transform,background-color,box-shadow] duration-150 ease-(--tg-ease) has-[a:active]:scale-[0.97] ${
        data.member === "none"
          ? "bg-surface/80 ring-line/80 hover:bg-surface hover:shadow-sm"
          : "bg-amber-50/90 ring-2 ring-amber-300 hover:shadow-sm"
      }`}
    >
      <Link
        to={`/gasolinera/${data.id}`}
        aria-label={t("gasStations.openStation", { name: data.name || t("gasStations.stationFallback"), place })}
        className="absolute inset-0 rounded-2xl focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--color-primary)"
      />

      <span className="grid h-12 w-12 shrink-0 place-items-center overflow-hidden rounded-xl bg-surface-3 max-[359px]:hidden">
        {brand ? (
          <img src={brand.logo} alt="" className="h-9 w-9 object-contain" draggable={false} />
        ) : (
          <MdLocalGasStation className="h-6 w-6 text-fg-muted" aria-hidden="true" />
        )}
      </span>

      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-1.5">
          <span className="truncate text-[15px] font-bold text-fg">{data.name || "—"}</span>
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
        <span className="mt-0.5 flex items-center gap-1 text-xs text-fg-muted">
          <LuMapPin className="h-3 w-3 shrink-0" aria-hidden="true" />
          <span className="truncate">{place}</span>
          {data.distanceKm !== null && <span className="shrink-0 font-semibold text-fg-2">· {formatDistance(data.distanceKm)}</span>}
        </span>
        {data.cheapest && (
          <span className="mt-1 inline-block rounded-full bg-(--tg-cheap) px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-white">
            {t("explore.cheapestHere")}
          </span>
        )}
      </span>

      <span className="flex shrink-0 flex-col items-end gap-1">
        <span className="tg-num text-xl font-extrabold leading-none text-fg">
          {formatPrice(data.price)}
          <span className="ml-0.5 text-[10px] font-semibold text-fg-muted">€/L</span>
        </span>
        {cambioTexto && (
          <span className="text-[10px] font-semibold text-fg-muted">{cambioTexto}</span>
        )}
        <span className="flex items-center gap-1">
          <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${TIER_STYLE[data.tier]}`}>
            {t(`explore.tier.${data.tier}`)}
          </span>
          <span className="relative z-10">
            <FavoritoButton ideess={data.id} size="sm" />
          </span>
        </span>
      </span>
      <LuChevronRight className="max-[359px]:hidden h-4 w-4 shrink-0 text-fg-subtle" aria-hidden="true" />
    </article>
  );
}
