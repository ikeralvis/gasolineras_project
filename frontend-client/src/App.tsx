import { Suspense, useEffect } from "react";
import { MotionConfig } from "framer-motion";
import type { ReactElement } from "react";
import { Routes, Route, Navigate, useLocation } from "react-router-dom";
import { AuthProvider, useAuth } from "./contexts/AuthContext";
import { LocationProvider } from "./contexts/LocationContext";
import { applyPageMeta } from "./seo";
import { lazyWithRetry } from "./lib/lazyWithRetry";
import ChunkErrorBoundary from "./components/ChunkErrorBoundary";
import Navbar from "./components/Navbar";
import MapaGasolineras from "./pages/MapaGasolineras";
import Footer from "./components/Footer";
import OfflineBanner from "./components/OfflineBanner";

// Mapa de inicio sin lazy: es la pantalla principal. El resto de rutas y widgets van en chunks propios.
const Home = lazyWithRetry(() => import("./pages/Home"));
const Gasolineras = lazyWithRetry(() => import("./pages/Gasolineras"));
const GasolineraDetalle = lazyWithRetry(() => import("./components/GasolineraDetalle"));
const MapaRecarga = lazyWithRetry(() => import("./pages/MapaRecarga"));
const Rutas = lazyWithRetry(() => import("./pages/Rutas"));
const Login = lazyWithRetry(() => import("./pages/Login"));
const Register = lazyWithRetry(() => import("./pages/Register"));
const Profile = lazyWithRetry(() => import("./pages/Profile"));
const Favoritos = lazyWithRetry(() => import("./pages/Favoritos"));
const Comparar = lazyWithRetry(() => import("./pages/Comparar"));
const Legal = lazyWithRetry(() => import("./pages/Legal"));
const Privacy = lazyWithRetry(() => import("./pages/Privacy"));
const Accessibility = lazyWithRetry(() => import("./pages/Accessibility"));
const Faq = lazyWithRetry(() => import("./pages/Faq"));
const VoiceAssistantWidget = lazyWithRetry(() => import("./components/VoiceAssistantWidget"));

// El panel de administración va en su propio paquete: el resto de usuarios no lo descarga.
const Admin = lazyWithRetry(() => import("./pages/Admin"));

// Reserva el espacio de la página para que no salte el layout al llegar el chunk.
function RouteFallback() {
  return <div className="min-h-[60dvh]" aria-busy="true" />;
}

function RequireAuth({ children }: Readonly<{ children: ReactElement }>) {
  const { isAuthenticated, loading } = useAuth();

  if (loading) {
    return <div className="min-h-screen bg-(--color-bg)" />;
  }

  if (!isAuthenticated) {
    return <Navigate to="/" replace />;
  }

  return children;
}

function AppContent() {
  const { isAuthenticated } = useAuth();
  const location = useLocation();
  const isAuthPage = location.pathname === "/login" || location.pathname === "/register";
  const isMapPage = location.pathname === "/" || location.pathname === "/recarga";

  useEffect(() => {
    applyPageMeta(location.pathname);
  }, [location.pathname]);

  return (
    <div className="flex min-h-dvh flex-col">
      {!isAuthPage && <Navbar />}
      <main id="main-content" className={`flex-1${isAuthPage || isMapPage ? "" : " pb-24 md:pb-0"}`}>
        <ChunkErrorBoundary>
        <Suspense fallback={<RouteFallback />}>
        <Routes>
          <Route path="/" element={<MapaGasolineras />} />
          <Route path="/info" element={<Home />} />
          <Route path="/login" element={isAuthenticated ? <Navigate to="/" replace /> : <Login />} />
          <Route path="/register" element={isAuthenticated ? <Navigate to="/" replace /> : <Register />} />

          <Route path="/gasolineras" element={<Gasolineras />} />
          <Route path="/gasolinera/:id" element={<GasolineraDetalle />} />
          <Route path="/comparar" element={<Comparar />} />
          <Route path="/mapa" element={<Navigate to="/" replace />} />
          <Route path="/recarga" element={<MapaRecarga />} />
          <Route path="/rutas" element={<RequireAuth><Rutas /></RequireAuth>} />
          <Route path="/profile" element={<RequireAuth><Profile /></RequireAuth>} />
          <Route path="/admin" element={<RequireAuth><Suspense fallback={<div className="min-h-screen" />}><Admin /></Suspense></RequireAuth>} />
          <Route path="/favoritos" element={<Favoritos />} />

          <Route path="/legal" element={<Legal />} />
          <Route path="/privacy" element={<Privacy />} />
          <Route path="/accessibility" element={<Accessibility />} />
          <Route path="/faq" element={<Faq />} />

          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
        </Suspense>
        </ChunkErrorBoundary>
      </main>
      {!isAuthPage && !isMapPage && <Footer />}
      <OfflineBanner />
      {isAuthenticated && !isAuthPage && (
        <ChunkErrorBoundary silent>
          <Suspense fallback={null}>
            <VoiceAssistantWidget />
          </Suspense>
        </ChunkErrorBoundary>
      )}
    </div>
  );
}

function App() {
  const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL ?? "").replace(/\/$/, "");

  useEffect(() => {
    async function checkAndSync() {
      try {
         // Check count solo para diagnóstico en cliente.
        // La sincronización debe ejecutarse con un job interno (Cloud Scheduler/Cron), no desde frontend.
        const res = await fetch(`${API_BASE_URL}/api/gasolineras/count`);
        const data = await res.json();

        if (data.total === 0) {
          console.warn("⚠️ No hay gasolineras cargadas. Esperando sincronización interna.");
        }
      } catch (err) {
        console.error("Error comprobando gasolineras:", err);
      }
    }

    const runCheck = () => {
      void checkAndSync();
    };

    if ("requestIdleCallback" in window) {
      (window as Window & { requestIdleCallback: (cb: IdleRequestCallback, opts?: IdleRequestOptions) => number })
        .requestIdleCallback(runCheck, { timeout: 1500 });
    } else {
      setTimeout(runCheck, 300);
    }
  }, [API_BASE_URL]);

  return (
    <AuthProvider>
      <LocationProvider>
        {/* framer-motion no respeta "reducir movimiento" si no se le pide. */}
        <MotionConfig reducedMotion="user">
          <AppContent />
        </MotionConfig>
      </LocationProvider>
    </AuthProvider>
  );
}

export default App;
