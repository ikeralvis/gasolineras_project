import { useEffect, useState } from "react";
import { useTranslation } from 'react-i18next';
import { useAuth } from "../contexts/AuthContext";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { apiFetch } from "../api/http";
import { useRepostajes } from "../hooks/useRepostajes";
import { FUELS, type FuelId } from "../lib/stations";
import type { RefuelPrefill } from "../components/profile/RefuelForm";
import { DEFAULT_COMBUSTIBLE, deriveCarFuelType, fuelIdOfProfile } from "../components/profile/fuelOptions";
import { ProfileCard } from "../components/profile/ProfileCard";
import SpendingSection from "../components/profile/SpendingSection";
import RefuelsSection from "../components/profile/RefuelsSection";
import VehicleSection from "../components/profile/VehicleSection";
import PreferencesSection from "../components/profile/PreferencesSection";
import AccountSection from "../components/profile/AccountSection";

interface Usuario {
  id: number;
  nombre: string;
  email: string;
  is_admin: boolean;
  combustible_favorito?: string;
  modelo_coche?: string;
  tipo_combustible_coche?: 'gasolina' | 'diesel' | 'electrico' | 'hibrido';
}

type TabId = "resumen" | "repostajes" | "vehiculo" | "preferencias" | "cuenta";
const TABS: TabId[] = ["resumen", "repostajes", "vehiculo", "preferencias", "cuenta"];

const TAB_LABEL_KEY: Record<TabId, string> = {
  resumen: "profile.tabs.summary",
  repostajes: "profile.tabs.refuels",
  vehiculo: "profile.tabs.vehicle",
  preferencias: "profile.tabs.preferences",
  cuenta: "profile.tabs.account",
};

export default function Profile() {
  const { t } = useTranslation();
  const [searchParams] = useSearchParams();
  const { isAuthenticated, logout, refreshUser } = useAuth();
  const [perfil, setPerfil] = useState<Usuario | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string>("");
  const [combustible, setCombustible] = useState<string>(DEFAULT_COMBUSTIBLE);
  const [modelo, setModelo] = useState<string>("");
  const [guardando, setGuardando] = useState(false);
  const [saveOkMessage, setSaveOkMessage] = useState<string>("");
  const navigate = useNavigate();
  const onboardingMode = searchParams.get('onboarding') === '1';
  const prefill = readPrefill(searchParams);
  const [tab, setTab] = useState<TabId>(() => (prefill ? "repostajes" : onboardingMode ? "vehiculo" : "resumen"));
  const repos = useRepostajes();

  useEffect(() => {
    if (!isAuthenticated) {
      navigate("/login");
      return;
    }
    setLoading(true);
    apiFetch('/api/usuarios/me')
      .then((r) => r.json())
      .then((perfilData) => {
        if (perfilData.error) setError(perfilData.error);
        else {
          setPerfil(perfilData);
          setCombustible(perfilData.combustible_favorito || DEFAULT_COMBUSTIBLE);
          setModelo(perfilData.modelo_coche || "");
        }
      })
      .catch(() => setError(t('profile.errorLoadingUserData')))
      .finally(() => setLoading(false));
  }, [isAuthenticated, navigate, t]);

  const handleLogout = () => {
    logout();
    navigate("/login");
  };

  const handleDelete = async () => {
    if (!globalThis.confirm(t('profile.deleteConfirm'))) return;
    setLoading(true);
    try {
      const res = await apiFetch('/api/usuarios/me', { method: "DELETE" });
      if (res.ok) {
        logout();
        navigate("/register");
      } else {
        const data = await res.json();
        setError(data.error || t('profile.errorDeletingAccount'));
      }
    } catch {
      setError(t('profile.networkErrorDeletingAccount'));
    } finally {
      setLoading(false);
    }
  };

  /** Guarda combustible y modelo juntos (el backend los recibe en el mismo PATCH). */
  const guardarPerfil = async (cambios: { combustible?: string; modelo?: string }) => {
    if (!perfil) return;
    const combustibleNuevo = cambios.combustible ?? combustible;
    const modeloNuevo = (cambios.modelo ?? modelo).trim();
    if (!modeloNuevo) {
      setError(t('profile.vehicleModelRequired'));
      return;
    }
    const tipo = deriveCarFuelType(combustibleNuevo);
    const sinCambios =
      combustibleNuevo === perfil.combustible_favorito &&
      modeloNuevo === (perfil.modelo_coche || "") &&
      tipo === (perfil.tipo_combustible_coche || '');
    if (sinCambios) return;

    setGuardando(true);
    setSaveOkMessage("");
    setError("");
    try {
      const res = await apiFetch('/api/usuarios/me', {
        method: "PATCH",
        body: JSON.stringify({
          combustible_favorito: combustibleNuevo,
          modelo_coche: modeloNuevo,
          tipo_combustible_coche: tipo,
        }),
      });
      if (!res.ok) {
        const data = await res.json();
        setError(data.error || t('profile.errorSavingPreference'));
        return;
      }
      const patchedPerfil = await res.json();
      if (patchedPerfil?.error) { setError(patchedPerfil.error); return; }
      const updatedPerfil = await (await apiFetch('/api/usuarios/me')).json();
      if (!updatedPerfil.error) {
        setPerfil(updatedPerfil);
        setCombustible(updatedPerfil.combustible_favorito || DEFAULT_COMBUSTIBLE);
        setModelo(updatedPerfil.modelo_coche || "");
        await refreshUser();
        setSaveOkMessage(t('profile.updateSuccess'));
      }
      if (onboardingMode) navigate('/gasolineras', { replace: true });
    } catch {
      setError(t('profile.networkErrorSavingPreference'));
    } finally {
      setGuardando(false);
    }
  };

  const initials = perfil?.nombre
    ? perfil.nombre.split(' ').map(w => w[0]).join('').slice(0, 2).toUpperCase()
    : '?';

  if (loading) {
    return (
      <div className="min-h-screen bg-surface flex items-center justify-center">
        <div className="w-12 h-12 border-4 border-(--color-primary) border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  if (!perfil) {
    return (
      <div className="min-h-screen bg-surface flex items-center justify-center px-4">
        <div className="bg-red-50 border-l-4 border-red-500 p-6 rounded-r-xl max-w-md">
          <p className="text-red-700 font-medium">{error || t('profile.errorLoadingProfile')}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-surface">
      <div className="bg-linear-to-br from-(--color-primary) to-[#2A36B8] px-4 pt-10 pb-24">
        <div className="max-w-md md:max-w-2xl mx-auto text-center text-white">
          <div className="w-20 h-20 rounded-full bg-surface/20 backdrop-blur-sm border-2 border-surface/30 flex items-center justify-center mx-auto mb-4 text-2xl font-bold">
            {initials}
          </div>
          <h1 className="text-2xl font-bold">{perfil.nombre}</h1>
          <p className="text-white/70 text-sm mt-1 break-all">{perfil.email}</p>
          {perfil.is_admin && (
            <Link to="/admin" className="inline-flex items-center gap-1 mt-3 px-3 py-1 bg-amber-400/20 text-amber-200 border border-amber-400/30 rounded-full text-xs font-semibold">
              Admin
            </Link>
          )}
        </div>
      </div>

      <div className="max-w-md md:max-w-2xl mx-auto px-4 -mt-16 pb-12 space-y-4">
        {onboardingMode && (
          <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-amber-800 text-sm">
            {t('profile.onboardingBanner')}
          </div>
        )}

        {error && (
          <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-red-700 text-sm flex items-start gap-2">
            <span className="flex-1">{error}</span>
            <button type="button" onClick={() => setError("")} className="min-h-11 min-w-11 -my-2 -mr-2 text-red-600 hover:text-red-800">
              ×<span className="sr-only">{t('profile.dismiss')}</span>
            </button>
          </div>
        )}

        <nav aria-label={t('profile.sectionsNav')} className="sticky top-0 z-10 -mx-4 overflow-x-auto [scrollbar-width:none] bg-surface/95 px-4 py-2 backdrop-blur">
          <div role="tablist" className="flex gap-1.5">
            {TABS.map((id) => (
              <button
                key={id}
                type="button"
                role="tab"
                id={`tab-${id}`}
                aria-selected={tab === id}
                aria-controls={`panel-${id}`}
                onClick={() => setTab(id)}
                className={`min-h-11 shrink-0 rounded-full border px-4 text-sm font-semibold transition-colors ${
                  tab === id
                    ? "border-(--color-primary) bg-(--color-primary) text-white"
                    : "border-line bg-surface text-fg-2 hover:bg-surface-2"
                }`}
              >
                {t(TAB_LABEL_KEY[id])}
              </button>
            ))}
          </div>
        </nav>

        <div role="tabpanel" id={`panel-${tab}`} aria-labelledby={`tab-${tab}`} className="space-y-4">
          {tab === "resumen" && (
            <ProfileCard title={t('profile.spending.title')} description={t('profile.spending.description')}>
              <SpendingSection repostajes={repos.repostajes} estado={repos.estado} />
            </ProfileCard>
          )}

          {tab === "repostajes" && (
            <ProfileCard title={t('profile.refuel.title')} description={t('profile.refuel.description')}>
              <RefuelsSection
                repostajes={repos.repostajes}
                estado={repos.estado}
                defaultFuel={fuelIdOfProfile(perfil.combustible_favorito)}
                prefill={prefill}
                anadir={repos.anadir}
                borrar={repos.borrar}
              />
            </ProfileCard>
          )}

          {tab === "vehiculo" && (
            <ProfileCard title={t('profile.vehicleTitle')} description={t('profile.vehicleDescription')}>
              <VehicleSection
                modelo={perfil.modelo_coche || ""}
                guardando={guardando}
                onGuardarModelo={(m) => guardarPerfil({ modelo: m })}
              />
            </ProfileCard>
          )}

          {tab === "preferencias" && (
            <ProfileCard title={t('profile.preferencesTitle')} description={t('profile.preferencesDescription')}>
              <PreferencesSection
                combustible={perfil.combustible_favorito || DEFAULT_COMBUSTIBLE}
                guardando={guardando}
                onGuardarCombustible={(c) => guardarPerfil({ combustible: c })}
              />
            </ProfileCard>
          )}

          {tab === "cuenta" && (
            <ProfileCard title={t('profile.accountInfo')}>
              <AccountSection
                nombre={perfil.nombre}
                email={perfil.email}
                isAdmin={perfil.is_admin}
                onLogout={handleLogout}
                onDelete={handleDelete}
              />
            </ProfileCard>
          )}
        </div>

        {saveOkMessage && (
          <p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2.5 text-sm text-emerald-700">
            {saveOkMessage}
          </p>
        )}
      </div>
    </div>
  );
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
