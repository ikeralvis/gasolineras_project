import { lazy, Suspense, useEffect } from "react";
import type { ReactElement } from "react";
import { Routes, Route, Navigate, useLocation } from "react-router-dom";
import { AuthProvider, useAuth } from "./contexts/AuthContext";
import { LocationProvider } from "./contexts/LocationContext";
import { applyPageMeta } from "./seo";
import Home from "./pages/Home";
import Navbar from "./components/Navbar";
import Gasolineras from "./pages/Gasolineras";
import GasolineraDetalle from "./components/GasolineraDetalle";
import MapaGasolineras from "./pages/MapaGasolineras";
import MapaRecarga from "./pages/MapaRecarga";
import Rutas from "./pages/Rutas";
import Login from "./pages/Login";
import Register from "./pages/Register";
import Profile from "./pages/Profile";
import Favoritos from "./pages/Favoritos";
import Legal from "./pages/Legal";
import Privacy from "./pages/Privacy";
import Accessibility from "./pages/Accessibility";
import Faq from "./pages/Faq";
import VoiceAssistantWidget from "./components/VoiceAssistantWidget";
import Footer from "./components/Footer";

// El panel de administración va en su propio paquete: el resto de usuarios no lo descarga.
const Admin = lazy(() => import("./pages/Admin"));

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
    <div className="flex min-h-screen flex-col">
      {!isAuthPage && <Navbar />}
      <main id="main-content" className={`flex-1${isAuthPage || isMapPage ? "" : " pb-24 md:pb-0"}`}>
        <Routes>
          <Route path="/" element={<MapaGasolineras />} />
          <Route path="/info" element={<Home />} />
          <Route path="/login" element={isAuthenticated ? <Navigate to="/" replace /> : <Login />} />
          <Route path="/register" element={isAuthenticated ? <Navigate to="/" replace /> : <Register />} />

          <Route path="/gasolineras" element={<Gasolineras />} />
          <Route path="/gasolinera/:id" element={<GasolineraDetalle />} />
          <Route path="/mapa" element={<Navigate to="/" replace />} />
          <Route path="/recarga" element={<MapaRecarga />} />
          <Route path="/rutas" element={<RequireAuth><Rutas /></RequireAuth>} />
          <Route path="/profile" element={<RequireAuth><Profile /></RequireAuth>} />
          <Route path="/admin" element={<RequireAuth><Suspense fallback={<div className="min-h-screen" />}><Admin /></Suspense></RequireAuth>} />
          <Route path="/favoritos" element={<RequireAuth><Favoritos /></RequireAuth>} />

          <Route path="/legal" element={<Legal />} />
          <Route path="/privacy" element={<Privacy />} />
          <Route path="/accessibility" element={<Accessibility />} />
          <Route path="/faq" element={<Faq />} />

          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </main>
      {!isAuthPage && !isMapPage && <Footer />}
      {isAuthenticated && !isAuthPage && <VoiceAssistantWidget />}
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
        <AppContent />
      </LocationProvider>
    </AuthProvider>
  );
}

export default App;
