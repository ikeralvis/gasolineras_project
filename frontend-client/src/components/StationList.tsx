import { useState } from "react";
import { useTranslation } from "react-i18next";
import { LuChevronDown } from "react-icons/lu";
import { useEstadisticas } from "../hooks/useEstadisticas";
import type { StationCardData } from "./map/StationCard";
import StationListCard from "./StationListCard";

const PAGE_SIZE = 12;

/** Gasolinas 95 y gasóleo A tienen estadística propia; el resto usa gasóleo A (como antes). */
const statsKeyOf = (fuelField: string) => (fuelField.includes("Gasolina 95") ? "gasolina_95" : "gasoleo_a");

export default function StationList({ cards, fuelField }: Readonly<{ cards: StationCardData[]; fuelField: string }>) {
  const { t } = useTranslation();
  const [page, setPage] = useState(1);
  const { estadisticas, loading: loadingStats } = useEstadisticas({ autoLoad: true });
  const [statsOpen, setStatsOpen] = useState(false);

  const totalPages = Math.max(1, Math.ceil(cards.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const pageCards = cards.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);
  const stats = estadisticas && !loadingStats ? estadisticas.combustibles?.[statsKeyOf(fuelField)] : null;

  return (
    <div>
      {estadisticas && !loadingStats && (
        <div className="mb-3 rounded-xl border border-[#E5E7F9] bg-[#FCFCFF] px-3 py-2">
          <button
            type="button"
            onClick={() => setStatsOpen((open) => !open)}
            aria-expanded={statsOpen}
            aria-controls="station-price-stats"
            className="flex min-h-11 w-full items-center justify-between gap-2 text-left text-xs font-semibold text-(--color-primary) transition-[background-color] duration-150 ease-(--tg-ease) focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--color-primary)"
          >
            <span>
              {t("gasStations.statistics")}
              <span className="ml-1 font-normal text-slate-600">
                ({estadisticas.total_gasolineras?.toLocaleString()} {t("nav.gasStations").toLowerCase()})
              </span>
            </span>
            <LuChevronDown
              className={`h-4 w-4 shrink-0 transition-transform duration-150 ease-(--tg-ease) ${statsOpen ? "rotate-180" : ""}`}
              aria-hidden="true"
            />
          </button>
          {statsOpen && (
            <dl id="station-price-stats" className="mt-1 grid grid-cols-3 gap-2 pb-1">
              {stats ? (
                [
                  { label: t("gasStations.minimum"), value: stats.min, tone: "text-(--tg-cheap) bg-(--tg-cheap-soft)" },
                  { label: t("gasStations.average"), value: stats.media, tone: "text-(--color-primary) bg-[#F7F8FF]" },
                  { label: t("gasStations.maximum"), value: stats.max, tone: "text-(--tg-high) bg-(--tg-high-soft)" },
                ].map((pill) => (
                  <div key={pill.label} className={`rounded-lg px-2 py-1.5 ${pill.tone}`}>
                    <dt className="block text-[11px] opacity-80">{pill.label}</dt>
                    <dd className="m-0 text-sm font-bold tg-num">{pill.value.toFixed(3).replace(".", ",")} €</dd>
                  </div>
                ))
              ) : (
                <p className="col-span-3 text-xs text-slate-500">{t("common.noResults")}</p>
              )}
            </dl>
          )}
        </div>
      )}

      <ul className="grid list-none grid-cols-1 gap-2.5 p-0 md:grid-cols-2 lg:grid-cols-3">
        {pageCards.map((card) => (
          <li key={card.id}>
            <StationListCard data={card} />
          </li>
        ))}
      </ul>

      {totalPages > 1 && (
        <nav className="mt-6 flex flex-col items-center justify-between gap-3 border-t border-slate-200 pt-5 sm:flex-row">
          <p className="text-sm text-slate-600">
            {t("common.showing")} <span className="font-semibold">{(currentPage - 1) * PAGE_SIZE + 1}</span>–
            <span className="font-semibold">{Math.min(currentPage * PAGE_SIZE, cards.length)}</span> {t("common.of")}{" "}
            <span className="font-semibold">{cards.length}</span> {t("nav.gasStations").toLowerCase()}
          </p>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setPage(Math.max(currentPage - 1, 1))}
              disabled={currentPage === 1}
              className="min-h-11 rounded-xl border border-[#C8CAEE] px-4 text-sm font-medium text-(--color-primary) transition-[background-color,opacity] duration-150 ease-(--tg-ease) hover:bg-[#F8F9FF] disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--color-primary)"
            >
              {t("common.previous")}
            </button>
            <span className="rounded-lg bg-[#E4E6FF] px-4 py-2 text-sm font-semibold text-(--color-primary)">
              {currentPage} / {totalPages}
            </span>
            <button
              type="button"
              onClick={() => setPage(Math.min(currentPage + 1, totalPages))}
              disabled={currentPage === totalPages}
              className="min-h-11 rounded-xl border border-[#C8CAEE] px-4 text-sm font-medium text-(--color-primary) transition-[background-color,opacity] duration-150 ease-(--tg-ease) hover:bg-[#F8F9FF] disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--color-primary)"
            >
              {t("common.next")}
            </button>
          </div>
        </nav>
      )}
    </div>
  );
}
