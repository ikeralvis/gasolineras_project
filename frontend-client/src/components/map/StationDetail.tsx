import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router-dom";
import { LuArrowLeft, LuClock, LuExternalLink, LuMapPin, LuNavigation } from "react-icons/lu";
import { MdLocalGasStation } from "react-icons/md";
import { apiFetch } from "../../api/http";
import { normalizeStationKeys } from "../../api/gasolineras";
import HorarioDisplay, { type HorarioParsed } from "../HorarioDisplay";
import { getBrandByRotulo } from "../../data/brands";
import PriceComparison from "../PriceComparison";
import RefuelAdvice from "../station/RefuelAdvice";
import CompareButton from "../station/CompareButton";
import { useTank } from "../../hooks/useTank";
import { FUELS, formatPrice, priceOf, type FuelId } from "../../lib/stations";

interface Detail extends Record<string, unknown> {
  IDEESS: string;
  Latitud: number;
  Longitud: number;
  Municipio?: string;
  Provincia?: string;
  Dirección?: string;
  Horario?: string;
  horario_parsed?: HorarioParsed;
}

export function StationDetailHeader({
  ideess,
  name,
  place,
  onBack,
}: Readonly<{ ideess: string; name: string; place: string; onBack: () => void }>) {
  const { t } = useTranslation();
  const brand = getBrandByRotulo(name);
  return (
    <div className="flex items-center gap-3 px-3 pb-2 pt-2" data-station={ideess}>
      <button
        type="button"
        onClick={onBack}
        aria-label={t("explore.back")}
        className="tg-press grid h-10 w-10 shrink-0 place-items-center rounded-full bg-surface-3 text-fg-2"
      >
        <LuArrowLeft className="h-5 w-5" aria-hidden="true" />
      </button>
      <span className="grid h-11 w-11 shrink-0 place-items-center overflow-hidden rounded-xl bg-surface ring-1 ring-line">
        {brand ? <img src={brand.logo} alt="" className="h-8 w-8 object-contain" draggable={false} /> : <MdLocalGasStation className="h-6 w-6 text-fg-muted" aria-hidden="true" />}
      </span>
      <div className="min-w-0">
        <h2 className="truncate text-base font-extrabold text-fg">{name || t("explore.station")}</h2>
        <p className="truncate text-xs text-fg-muted">{place}</p>
      </div>
    </div>
  );
}

export default function StationDetail({ ideess, fuel }: Readonly<{ ideess: string; fuel: FuelId }>) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { liters } = useTank();
  const [detail, setDetail] = useState<Detail | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");

  useEffect(() => {
    let cancelled = false;
    setState("loading");
    setDetail(null);
    apiFetch(`/api/gasolineras/${encodeURIComponent(ideess)}`)
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error(String(res.status)))))
      .then((data) => {
        if (cancelled) return;
        setDetail(normalizeStationKeys(data) as Detail);
        setState("ready");
      })
      .catch(() => {
        if (!cancelled) setState("error");
      });
    return () => {
      cancelled = true;
    };
  }, [ideess]);

  if (state === "loading") {
    return (
      <div className="space-y-3 pt-2" aria-busy="true">
        <div className="h-20 animate-pulse rounded-2xl bg-line/70" />
        <div className="h-32 animate-pulse rounded-2xl bg-line/70" />
      </div>
    );
  }
  if (state === "error" || !detail) {
    return <p className="py-10 text-center text-sm text-red-600">{t("explore.detailError")}</p>;
  }

  const prices = FUELS.map((f) => ({ fuel: f, price: priceOf(detail, f.id) })).filter((p) => p.price !== null);

  return (
    <div className="space-y-3 pt-1">
      {detail["Dirección"] && (
        <p className="flex items-start gap-2 text-sm text-fg-muted">
          <LuMapPin className="mt-0.5 h-4 w-4 shrink-0 text-fg-muted" aria-hidden="true" />
          {detail["Dirección"]}
        </p>
      )}

      <div className="grid grid-cols-2 gap-2">
        {prices.map(({ fuel: f, price }) => (
          <div
            key={f.id}
            className={`rounded-2xl p-3 ring-1 ${f.id === fuel ? "bg-(--color-primary) text-white ring-(--color-primary)" : "bg-surface/80 ring-line"}`}
          >
            <p className={`text-xs font-semibold ${f.id === fuel ? "text-white/80" : "text-fg-muted"}`}>{f.label}</p>
            <p className="text-2xl font-extrabold tabular-nums leading-tight">
              {formatPrice(price)}
              <span className={`ml-1 text-xs font-semibold ${f.id === fuel ? "text-white/70" : "text-fg-muted"}`}>€/L</span>
            </p>
          </div>
        ))}
      </div>

      <PriceComparison ideess={ideess} fuel={fuel} liters={liters} />
      {priceOf(detail, fuel) !== null && <RefuelAdvice ideess={ideess} fuel={fuel} price={priceOf(detail, fuel)!} liters={liters} />}
      <CompareButton ideess={ideess} />

      {(detail.Horario || detail.horario_parsed) && (
        <div className="rounded-2xl bg-surface/80 p-3 ring-1 ring-line">
          <h3 className="mb-2 flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-fg-muted">
            <LuClock className="h-3.5 w-3.5" aria-hidden="true" />
            {t("detail.schedule")}
          </h3>
          <HorarioDisplay mode="compact" horario={detail.Horario} horario_parsed={detail.horario_parsed} />
        </div>
      )}

      <div className="flex gap-2 pb-2">
        <button
          type="button"
          onClick={() => navigate(`/gasolinera/${detail.IDEESS}`)}
          className="tg-press inline-flex min-h-12 flex-1 items-center justify-center gap-2 rounded-2xl bg-(--color-primary) text-sm font-bold text-white"
        >
          <LuExternalLink className="h-4 w-4" aria-hidden="true" />
          {t("common.viewDetails")}
        </button>
        <a
          href={`https://www.google.com/maps/dir/?api=1&destination=${detail.Latitud},${detail.Longitud}`}
          target="_blank"
          rel="noopener noreferrer"
          className="tg-press inline-flex min-h-12 items-center justify-center gap-2 rounded-2xl px-4 text-sm font-bold text-(--color-primary) ring-2 ring-(--color-primary)"
        >
          <LuNavigation className="h-4 w-4" aria-hidden="true" />
          {t("detail.howToGet")}
        </a>
      </div>
    </div>
  );
}

