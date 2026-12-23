import { useEffect, useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { LuCar, LuChartColumn, LuChevronLeft, LuChevronRight, LuFuel, LuPlus, LuSettings2, LuUser } from "react-icons/lu";
import { useAuth } from "../contexts/AuthContext";
import { apiFetch } from "../api/http";
import { useRepostajes } from "../hooks/useRepostajes";
import { FUELS, type FuelId } from "../lib/stations";
import { todayInMadrid, ultimosMeses } from "../lib/refuels";
import RefuelForm, { type RefuelPrefill } from "../components/profile/RefuelForm";
import { COMBUSTIBLES, DEFAULT_COMBUSTIBLE, deriveCarFuelType, fuelIdOfProfile } from "../components/profile/fuelOptions";
import SpendingSection from "../components/profile/SpendingSection";
import RefuelsSection from "../components/profile/RefuelsSection";
import VehicleSection from "../components/profile/VehicleSection";
import PreferencesSection from "../components/profile/PreferencesSection";
import AccountSection from "../components/profile/AccountSection";
import { UnavailableNotice } from "../components/profile/ProfileCard";

interface Usuario {
  nombre: string;
  email: string;
  is_admin: boolean;
  combustible_favorito?: string;
  modelo_coche?: string;
}

const SECTIONS = [
  { id: "gasto", label: "profile.tabs.spending", Icon: LuChartColumn },
  { id: "repostajes", label: "profile.tabs.refuels", Icon: LuFuel },
  { id: "vehiculo", label: "profile.tabs.vehicle", Icon: LuCar },
  { id: "preferencias", label: "profile.tabs.preferences", Icon: LuSettings2 },
  { id: "cuenta", label: "profile.tabs.account", Icon: LuUser },
] as const;

type SectionId = (typeof SECTIONS)[number]["id"] | "nuevo";

export default function Profile() {
  const { t, i18n } = useTranslation();
  const [params, setParams] = useSearchParams();
  const { isAuthenticated, logout, refreshUser } = useAuth();
  const [perfil, setPerfil] = useState<Usuario | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [guardando, setGuardando] = useState(false);
  const [saveOk, setSaveOk] = useState("");
  const navigate = useNavigate();
  const onboarding = params.get("onboarding") === "1";
  const prefill = readPrefill(params);
  const repos = useRepostajes();

  // La sección va en la URL: "atrás" del móvil vuelve al inicio del perfil.
  const requested = params.get("s");
  const section: SectionId | null =
    requested === "nuevo" || SECTIONS.some((s) => s.id === requested)
      ? (requested as SectionId)
      : prefill ? "nuevo" : onboarding ? "vehiculo" : null;
  // En escritorio siempre hay contenido a la derecha.
  const shown: SectionId = section ?? "gasto";

  const go = (next: SectionId | null) => {
    setSaveOk("");
    setError("");
    setParams(next ? { s: next } : {});
  };

  useEffect(() => {
    if (!isAuthenticated) {
      navigate("/login");
      return;
    }
    apiFetch("/api/usuarios/me")
      .then((r) => r.json())
      .then((data) => (data.error ? setError(data.error) : setPerfil(data)))
      .catch(() => setError(t("profile.errorLoadingUserData")))
      .finally(() => setLoading(false));
  }, [isAuthenticated, navigate, t]);

  const handleLogout = () => {
    logout();
    navigate("/login");
  };

  const handleDelete = async () => {
    if (!globalThis.confirm(t("profile.deleteConfirm"))) return;
    try {
      const res = await apiFetch("/api/usuarios/me", { method: "DELETE" });
      if (res.ok) {
        logout();
        navigate("/register");
      } else {
        setError((await res.json()).error || t("profile.errorDeletingAccount"));
      }
    } catch {
      setError(t("profile.networkErrorDeletingAccount"));
    }
  };

  /** Combustible y modelo van en el mismo PATCH; el modelo solo se envía si lo hay. Devuelve false si no se guardó. */
  const guardarPerfil = async (cambios: { combustible?: string; modelo?: string }) => {
    if (!perfil) return false;
    const combustible = cambios.combustible ?? perfil.combustible_favorito ?? DEFAULT_COMBUSTIBLE;
    const modelo = (cambios.modelo ?? perfil.modelo_coche ?? "").trim();
    if (combustible === perfil.combustible_favorito && modelo === (perfil.modelo_coche ?? "")) return true;

    setGuardando(true);
    setSaveOk("");
    setError("");
    try {
      const res = await apiFetch("/api/usuarios/me", {
        method: "PATCH",
        body: JSON.stringify({
          combustible_favorito: combustible,
          tipo_combustible_coche: deriveCarFuelType(combustible),
          ...(modelo && { modelo_coche: modelo }),
        }),
      });
      const data = await res.json();
      if (!res.ok || data?.error) {
        setError(data?.error || t("profile.errorSavingPreference"));
        return false;
      }
      setPerfil({ ...perfil, combustible_favorito: combustible, modelo_coche: modelo });
      await refreshUser();
      // El coche confirma en su propio formulario; este aviso es solo del combustible.
      if (cambios.combustible !== undefined) setSaveOk(t("profile.updateSuccess"));
      if (onboarding) navigate("/gasolineras", { replace: true });
      return true;
    } catch {
      setError(t("profile.networkErrorSavingPreference"));
      return false;
    } finally {
      setGuardando(false);
    }
  };

  if (loading) {
    return (
      <div className="grid min-h-[60dvh] place-items-center" aria-busy="true">
        <div className="h-10 w-10 animate-spin rounded-full border-4 border-(--color-primary) border-t-transparent" />
      </div>
    );
  }

  if (!perfil) {
    return <p role="alert" className="mx-auto max-w-md p-6 text-center text-red-700">{error || t("profile.errorLoadingProfile")}</p>;
  }

  const mes = ultimosMeses(repos.repostajes, todayInMadrid(), 1)[0];
  const euros = (n: number) => n.toLocaleString(i18n.language, { style: "currency", currency: "EUR" });
  const initials = perfil.nombre.split(" ").map((w) => w[0]).join("").slice(0, 2).toUpperCase();
  const detail: Partial<Record<SectionId, string>> = {
    repostajes: repos.estado === "ready" ? String(repos.repostajes.length) : "",
    vehiculo: perfil.modelo_coche,
    preferencias: COMBUSTIBLES.find((c) => c.value === perfil.combustible_favorito)?.label,
  };
  const title = shown === "nuevo" ? t("profile.refuel.add") : t(SECTIONS.find((s) => s.id === shown)!.label);

  return (
    <div className="mx-auto w-full max-w-5xl px-4 py-5 md:grid md:grid-cols-[18rem_minmax(0,1fr)] md:items-start md:gap-8 md:py-8">
      <aside className={`${section ? "hidden md:block" : ""} space-y-4 md:sticky md:top-20`}>
        <header className="flex items-center gap-3">
          <span className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-(--color-primary) text-base font-bold text-white" aria-hidden="true">
            {initials}
          </span>
          <div className="min-w-0">
            <h1 className="truncate text-lg font-bold text-fg">{perfil.nombre}</h1>
            <p className="truncate text-sm text-fg-muted">{perfil.email}</p>
          </div>
        </header>

        {repos.estado === "ready" && (
          <button type="button" onClick={() => go("gasto")} className="tg-press block w-full rounded-2xl bg-surface p-4 text-left ring-1 ring-line md:hidden">
            <span className="text-sm text-fg-muted">{t("profile.spending.thisMonth")}</span>
            <span className="mt-0.5 block text-3xl font-extrabold tracking-tight text-fg tg-num">{euros(mes.euros)}</span>
            <span className="text-sm text-fg-muted tg-num">
              {mes.litros.toLocaleString(i18n.language)} L · {mes.repostajes} {t("profile.spending.refuels").toLowerCase()}
            </span>
          </button>
        )}

        <button type="button" onClick={() => go("nuevo")} className="tg-press flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl bg-(--color-primary) text-[15px] font-bold text-white">
          <LuPlus className="h-5 w-5" aria-hidden="true" />
          {t("profile.refuel.add")}
        </button>

        <nav aria-label={t("profile.sectionsNav")}>
          <ul className="list-none divide-y divide-line overflow-hidden rounded-2xl bg-surface p-0 ring-1 ring-line">
            {SECTIONS.map(({ id, label, Icon }) => {
              const active = shown === id;
              return (
                <li key={id}>
                  <button
                    type="button"
                    onClick={() => go(id)}
                    aria-current={active ? "page" : undefined}
                    className={`flex min-h-13 w-full items-center gap-3 px-4 text-left transition-[background-color] duration-150 hover:bg-surface-2 ${active ? "md:bg-surface-3" : ""}`}
                  >
                    <Icon className="h-5 w-5 shrink-0 text-(--color-primary)" aria-hidden="true" />
                    <span className="flex-1 text-[15px] font-semibold text-fg">{t(label)}</span>
                    <span className="max-w-[40%] truncate text-sm text-fg-muted">{detail[id]}</span>
                    <LuChevronRight className="h-4 w-4 shrink-0 text-fg-muted md:hidden" aria-hidden="true" />
                  </button>
                </li>
              );
            })}
          </ul>
        </nav>

        {perfil.is_admin && (
          <Link to="/admin" className="flex min-h-11 items-center justify-center text-sm font-semibold text-(--color-primary)">
            Admin
          </Link>
        )}
      </aside>

      <section aria-label={title} className={`${section ? "" : "hidden md:block"} min-w-0 space-y-3`}>
        <div className="flex items-center gap-1">
          <button type="button" onClick={() => go(null)} aria-label={t("profile.back")} className="tg-press -ml-3 grid h-11 w-11 place-items-center rounded-full text-(--color-primary) md:hidden">
            <LuChevronLeft className="h-6 w-6" aria-hidden="true" />
          </button>
          <h2 className="text-xl font-bold tracking-tight text-fg">{title}</h2>
        </div>

        {onboarding && <p className="rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-800">{t("profile.onboardingBanner")}</p>}
        {error && <p role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>}
        {saveOk && <p role="status" className="rounded-xl bg-emerald-50 px-4 py-3 text-sm text-emerald-700">{saveOk}</p>}

        <Panel>
          {shown === "gasto" && <SpendingSection repostajes={repos.repostajes} estado={repos.estado} />}
          {shown === "repostajes" && <RefuelsSection repostajes={repos.repostajes} estado={repos.estado} borrar={repos.borrar} />}
          {shown === "nuevo" &&
            (repos.estado === "unavailable" ? (
              <UnavailableNotice />
            ) : (
              <RefuelForm
                key={prefill ? `${prefill.ideess}-${prefill.precio}` : "manual"}
                prefill={prefill ?? {}}
                defaultFuel={fuelIdOfProfile(perfil.combustible_favorito)}
                onSave={async (repostaje) => {
                  await repos.anadir(repostaje);
                  go("repostajes");
                }}
              />
            ))}
          {shown === "vehiculo" && (
            <VehicleSection modelo={perfil.modelo_coche || ""} guardando={guardando} onGuardarModelo={(m) => guardarPerfil({ modelo: m })} />
          )}
          {shown === "preferencias" && (
            <PreferencesSection
              combustible={perfil.combustible_favorito || DEFAULT_COMBUSTIBLE}
              guardando={guardando}
              onGuardarCombustible={(c) => guardarPerfil({ combustible: c })}
            />
          )}
          {shown === "cuenta" && (
            <AccountSection nombre={perfil.nombre} email={perfil.email} isAdmin={perfil.is_admin} onLogout={handleLogout} onDelete={handleDelete} />
          )}
        </Panel>
      </section>
    </div>
  );
}

function Panel({ children }: Readonly<{ children: ReactNode }>) {
  return <div className="rounded-2xl bg-surface p-4 ring-1 ring-line md:p-6">{children}</div>;
}

/** ?repostar=<ideess>&estacion=&fuel=&precio= abre el formulario de repostaje ya rellenado. */
function readPrefill(params: URLSearchParams): RefuelPrefill | null {
  const ideess = params.get("repostar");
  if (!ideess) return null;
  const fuel = params.get("fuel");
  return {
    ideess,
    estacion: params.get("estacion") ?? undefined,
    fuel: FUELS.some((f) => f.id === fuel) ? (fuel as FuelId) : undefined,
    precio: params.get("precio") ?? undefined,
  };
}
