import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import { LuArrowLeft, LuShieldCheck } from "react-icons/lu";
import { apiFetch } from "../api/http";
import { getBrandById } from "../data/brands";
import { getPredictionStatus, getSnapshotStatus, type PredictionStatus, type SnapshotStatus } from "../api/gasolineras";

interface Overview {
  totals: {
    users_total: number;
    users_7d: number;
    users_30d: number;
    users_google: number;
    admins: number;
    favorites: number;
    brand_prefs: number;
    partners: number;
  };
  signups: { day: string; count: number }[];
  brands: { marca: string; users: number; partners: number }[];
  recent: { id: number; nombre: string; email: string; is_admin: boolean; created_at: string }[];
}

type State = { status: "loading" } | { status: "denied" } | { status: "error" } | { status: "ok"; data: Overview };

/**
 * Panel de administración (solo lectura). Esta pantalla es solo comodidad: quien decide
 * si se ve algo es el servidor, que comprueba el permiso contra la base de datos en cada petición.
 */
export default function Admin() {
  const { t } = useTranslation();
  const [state, setState] = useState<State>({ status: "loading" });

  useEffect(() => {
    const controller = new AbortController();
    const load = async () => {
      const response = await apiFetch("/api/usuarios/admin/overview", { signal: controller.signal, cache: "no-store" });
      if (response.status === 401 || response.status === 403) return setState({ status: "denied" });
      if (!response.ok) return setState({ status: "error" });
      setState({ status: "ok", data: (await response.json()) as Overview });
    };
    load().catch((error: unknown) => {
      if ((error as Error).name !== "AbortError") setState({ status: "error" });
    });
    return () => controller.abort();
  }, []);

  return (
    <main id="main-content" className="mx-auto min-h-dvh max-w-5xl px-4 pb-32 pt-6 md:pt-24">
      <Link to="/profile" className="tg-press inline-flex items-center gap-1.5 text-sm font-semibold text-slate-600">
        <LuArrowLeft className="h-4 w-4" aria-hidden="true" />
        {t("admin.back")}
      </Link>
      <h1 className="mt-3 flex items-center gap-2 text-2xl font-extrabold tracking-tight text-slate-900">
        <LuShieldCheck className="h-6 w-6 text-(--color-primary)" aria-hidden="true" />
        {t("admin.title")}
      </h1>
      <p className="mt-1 text-sm text-slate-500">{t("admin.subtitle")}</p>

      {state.status === "loading" && <div className="mt-8 h-40 animate-pulse rounded-3xl bg-slate-200/70" />}
      {state.status === "denied" && <Notice text={t("admin.denied")} />}
      {state.status === "error" && <Notice text={t("admin.error")} />}
      {state.status === "ok" && <Dashboard data={state.data} />}
    </main>
  );
}

function Notice({ text }: Readonly<{ text: string }>) {
  return <p role="alert" className="mt-8 rounded-2xl bg-white p-5 text-sm text-slate-700 ring-1 ring-slate-200">{text}</p>;
}

function Dashboard({ data }: Readonly<{ data: Overview }>) {
  const { t, i18n } = useTranslation();
  const { totals } = data;
  const max = Math.max(1, ...data.signups.map((s) => s.count));
  const date = new Intl.DateTimeFormat(i18n.language, { dateStyle: "medium", timeZone: "Europe/Madrid" });

  const kpis: [string, number][] = [
    [t("admin.kpi.users"), totals.users_total],
    [t("admin.kpi.last7"), totals.users_7d],
    [t("admin.kpi.last30"), totals.users_30d],
    [t("admin.kpi.google"), totals.users_google],
    [t("admin.kpi.favorites"), totals.favorites],
    [t("admin.kpi.partners"), totals.partners],
  ];

  return (
    <div className="mt-6 space-y-6">
      <DataStatus />

      <section aria-label={t("admin.kpi.title")} className="grid grid-cols-2 gap-3 md:grid-cols-3">
        {kpis.map(([label, value]) => (
          <div key={label} className="rounded-2xl bg-white p-4 ring-1 ring-slate-200">
            <p className="text-xs font-semibold text-slate-500">{label}</p>
            <p className="tg-num mt-1 text-3xl font-extrabold text-slate-900">{value}</p>
          </div>
        ))}
      </section>

      <section className="rounded-2xl bg-white p-4 ring-1 ring-slate-200">
        <h2 className="text-sm font-bold text-slate-900">{t("admin.signups")}</h2>
        <div className="mt-4 flex h-28 items-end gap-1.5" role="img" aria-label={t("admin.signups")}>
          {data.signups.map((s) => (
            <div key={s.day} className="flex flex-1 flex-col items-center justify-end gap-1" title={`${s.day}: ${s.count}`}>
              <span className="tg-num text-[10px] font-bold text-slate-500">{s.count || ""}</span>
              <div className="w-full rounded-t-md bg-(--color-primary)" style={{ height: `${Math.max(4, (s.count / max) * 80)}px`, opacity: s.count ? 1 : 0.18 }} />
            </div>
          ))}
        </div>
      </section>

      <div className="grid gap-6 md:grid-cols-2">
        <section className="rounded-2xl bg-white p-4 ring-1 ring-slate-200">
          <h2 className="text-sm font-bold text-slate-900">{t("admin.brands")}</h2>
          {data.brands.length === 0 ? (
            <p className="mt-3 text-sm text-slate-500">{t("admin.empty")}</p>
          ) : (
            <ul className="mt-3 divide-y divide-slate-100">
              {data.brands.map((b) => (
                <li key={b.marca} className="flex items-center justify-between py-2 text-sm">
                  <span className="font-semibold text-slate-800">{getBrandById(b.marca)?.label ?? b.marca}</span>
                  <span className="tg-num text-slate-500">
                    {b.users} · {t("admin.partnersShort", { count: b.partners })}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="rounded-2xl bg-white p-4 ring-1 ring-slate-200">
          <h2 className="text-sm font-bold text-slate-900">{t("admin.recent")}</h2>
          <ul className="mt-3 divide-y divide-slate-100">
            {data.recent.map((u) => (
              <li key={u.id} className="flex items-center justify-between gap-3 py-2 text-sm">
                <span className="min-w-0">
                  <span className="block truncate font-semibold text-slate-800">{u.nombre}</span>
                  <span className="block truncate text-xs text-slate-500">{u.email}</span>
                </span>
                <span className="shrink-0 text-right text-xs text-slate-500">
                  {u.is_admin && <span className="mr-1 rounded-full bg-amber-100 px-1.5 py-0.5 font-bold text-amber-800">admin</span>}
                  {date.format(new Date(u.created_at))}
                </span>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  );
}

type Loaded<T> = { done: false } | { done: true; value: T | null };

function DataStatus() {
  const { t, i18n } = useTranslation();
  const [snapshot, setSnapshot] = useState<Loaded<SnapshotStatus>>({ done: false });
  const [prediction, setPrediction] = useState<Loaded<PredictionStatus>>({ done: false });

  useEffect(() => {
    getSnapshotStatus().then((value) => setSnapshot({ done: true, value }));
    getPredictionStatus().then((value) => setPrediction({ done: true, value }));
  }, []);

  const when = new Intl.DateTimeFormat(i18n.language, { dateStyle: "medium", timeStyle: "short", timeZone: "Europe/Madrid" });
  const day = new Intl.DateTimeFormat(i18n.language, { dateStyle: "medium", timeZone: "Europe/Madrid" });
  const snap = snapshot.done ? snapshot.value : null;
  const pred = prediction.done ? prediction.value : null;

  return (
    <section aria-label={t("admin.data.title")} className="grid gap-3 md:grid-cols-2">
      <StatusCard
        title={t("admin.data.sync")}
        loading={!snapshot.done}
        ok={snap ? !snap.is_stale : null}
        lines={snap ? [
          snap.last_sync_at ? t("admin.data.lastSync", { date: when.format(new Date(snap.last_sync_at)) }) : t("admin.data.never"),
          snap.age_hours === null ? "" : t("admin.data.ageHours", { count: Math.round(snap.age_hours) }),
          t("admin.data.stations", { count: snap.total }),
        ] : []}
      />
      <StatusCard
        title={t("admin.data.prediction")}
        loading={!prediction.done}
        ok={pred ? !pred.is_stale : null}
        lines={pred ? [
          pred.run_date ? t("admin.data.lastRun", { date: day.format(new Date(`${pred.run_date}T12:00:00`)) }) : t("admin.data.never"),
          pred.age_days === null ? "" : t("admin.data.ageDays", { count: pred.age_days }),
          t("admin.data.coverage", { stations: pred.stations, rows: pred.rows }),
        ] : []}
      />
    </section>
  );
}

function StatusCard({ title, loading, ok, lines }: Readonly<{ title: string; loading: boolean; ok: boolean | null; lines: string[] }>) {
  const { t } = useTranslation();
  const label = ok === null ? t("admin.data.unknown") : ok ? t("admin.data.ok") : t("admin.data.stale");
  const tone = ok === null ? "bg-slate-100 text-slate-700" : ok ? "bg-emerald-100 text-emerald-800" : "bg-amber-100 text-amber-800";
  return (
    <div className="rounded-2xl bg-white p-4 ring-1 ring-slate-200">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-sm font-bold text-slate-900">{title}</h2>
        {!loading && <span role="status" className={`rounded-full px-2 py-0.5 text-xs font-bold ${tone}`}>{label}</span>}
      </div>
      {loading ? (
        <div className="mt-3 h-16 animate-pulse rounded-xl bg-slate-100" />
      ) : (
        <ul className="mt-3 space-y-1 text-sm text-slate-600">
          {lines.filter(Boolean).map((line) => <li key={line}>{line}</li>)}
          {lines.length === 0 && <li>{t("admin.data.unavailable")}</li>}
        </ul>
      )}
    </div>
  );
}
