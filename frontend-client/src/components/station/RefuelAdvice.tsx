import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { LuClock, LuEqual, LuFuel } from "react-icons/lu";
import { getForecast } from "../../api/gasolineras";
import { refuelAdvice, type ForecastPoint } from "../../lib/advice";
import { todayInMadrid } from "../../lib/refuels";
import { getFuel, type FuelId } from "../../lib/stations";

const STYLE = {
  today: { Icon: LuFuel, box: "bg-(--tg-high-soft)", text: "text-(--tg-high)" },
  wait: { Icon: LuClock, box: "bg-(--tg-cheap-soft)", text: "text-(--tg-cheap)" },
  same: { Icon: LuEqual, box: "bg-surface-3", text: "text-fg" },
};

/** "Reposta hoy / Puedes esperar / Sin cambios claros". Sin previsión para esta gasolinera no pinta nada. */
export default function RefuelAdvice({ ideess, fuel, price, liters }: Readonly<{ ideess: string; fuel: FuelId; price: number; liters: number }>) {
  const { t, i18n } = useTranslation();
  const [points, setPoints] = useState<ForecastPoint[]>([]);

  useEffect(() => {
    let cancelled = false;
    setPoints([]);
    getForecast(ideess)
      .then((data) => {
        if (!cancelled) setPoints(data);
      })
      .catch(() => { /* el consejo es opcional */ });
    return () => {
      cancelled = true;
    };
  }, [ideess]);

  const advice = refuelAdvice(points.filter((p) => p.fuel === getFuel(fuel).field), price, todayInMadrid());
  if (!advice) return null;

  const { Icon, box, text } = STYLE[advice.action];
  const date = (iso: string) => new Date(`${iso}T12:00:00Z`).toLocaleDateString(i18n.language, { weekday: "long", day: "numeric", month: "short", timeZone: "UTC" });
  const euros = (advice.perLiter * liters).toLocaleString(i18n.language, { style: "currency", currency: "EUR" });

  return (
    <section aria-label={t("advice.title")} className={`flex gap-3 rounded-2xl p-4 ${box}`}>
      <Icon className={`mt-0.5 h-5 w-5 shrink-0 ${text}`} aria-hidden="true" />
      <div>
        <h3 className={`text-base font-extrabold ${text}`}>{t(`advice.${advice.action}`)}</h3>
        <p className="text-sm text-fg-2">
          {advice.date
            ? t(`advice.${advice.action}Text`, { euros, liters, date: date(advice.date) })
            : t(advice.reliable ? "advice.sameText" : "advice.untrusted")}
        </p>
        <p className="mt-1 text-xs text-fg-muted">{t("advice.computed", { date: date(advice.runDate) })}</p>
      </div>
    </section>
  );
}
