import type { ComponentType } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  LogIn,
  LogOut,
  Map,
  Route,
  User,
  Zap,
  Fuel,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../contexts/AuthContext';
import { useFavorites } from '../hooks/useFavorites';
import LanguageSelector from './LanguageSelector';
import ThemeSelector from './ThemeSelector';
import logo from '../assets/logo.webp';

type DesktopItem = {
  to: string;
  label: string;
  icon: ComponentType<{ className?: string; strokeWidth?: number }>;
  private?: boolean;
};

const NAV_ITEMS: DesktopItem[] = [
  { to: '/', label: 'Mapa', icon: Map },
  { to: '/gasolineras', label: 'Gasolineras', icon: Fuel },
  { to: '/recarga', label: 'Recarga', icon: Zap },
  { to: '/rutas', label: 'Rutas', icon: Route, private: true },
];

type MobileItem = {
  to: string;
  label: string;
  icon: ComponentType<{ className?: string; strokeWidth?: number }>;
};

// Barra inferior: el mapa es la pantalla principal y va primero.
const MOBILE_GUEST: MobileItem[] = [
  { to: '/', label: 'nav.map', icon: Map },
  { to: '/gasolineras', label: 'nav.listShort', icon: Fuel },
  { to: '/recarga', label: 'nav.evShort', icon: Zap },
  { to: '/login', label: 'nav.loginShort', icon: LogIn },
];

const MOBILE_AUTH: MobileItem[] = [
  { to: '/', label: 'nav.map', icon: Map },
  { to: '/gasolineras', label: 'nav.listShort', icon: Fuel },
  { to: '/recarga', label: 'nav.evShort', icon: Zap },
  { to: '/rutas', label: 'nav.routesShort', icon: Route },
  { to: '/profile', label: 'nav.youShort', icon: User },
];

function getTranslatedNavLabel(path: string, t: (key: string) => string) {
  const labelsByPath: Record<string, string> = {
    '/': 'nav.map',
    '/gasolineras': 'nav.gasStations',
    '/mapa': 'nav.map',
    '/recarga': 'nav.evCharging',
    '/rutas': 'nav.routes',
    '/favoritos': 'nav.favorites',
  };
  const key = labelsByPath[path] || 'nav.home';
  return t(key);
}

export default function Navbar() {
  const { t } = useTranslation();
  const { user, logout, isAuthenticated } = useAuth();
  const { favoritos } = useFavorites();
  const location = useLocation();

  const isAuthPage = location.pathname === '/login' || location.pathname === '/register';
  const showDesktopTop = !isAuthPage;
  const showBottomNav = !isAuthPage;
  const mobileItems = isAuthenticated ? MOBILE_AUTH : MOBILE_GUEST;

  const handleLogout = () => {
    logout();
  };

  return (
    <>
      {showDesktopTop && (
        <header className="sticky top-0 z-50 hidden border-b border-(--color-border) bg-surface/70 backdrop-blur-xl md:block">
          <nav className="mx-auto flex h-16 w-full max-w-7xl items-center justify-between px-6">
            <Link to="/" className="flex items-center gap-3">
              <img
                src={logo}
                alt="TankGo"
                width={160}
                height={120}
                loading="eager"
                decoding="async"
                fetchPriority="high"
                className="h-10 w-auto object-contain"
              />
            </Link>

            <div className="flex items-center gap-1 rounded-full bg-surface/75 p-1 ring-1 ring-(--color-border)">
              {NAV_ITEMS.filter((item) => (item.private ? isAuthenticated : true)).map((item) => {
                const Icon = item.icon;
                const translated = getTranslatedNavLabel(item.to, t);

                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    className={({ isActive }) =>
                      `inline-flex items-center gap-2 rounded-full px-3 py-2 text-sm font-medium transition ${
                        isActive
                          ? 'bg-(--color-primary) text-white'
                          : 'text-(--color-text-muted) hover:bg-surface hover:text-(--color-primary)'
                      }`
                    }
                  >
                    <Icon className="h-4 w-4" />
                    <span>{translated}</span>
                    {item.to === '/favoritos' && favoritos.length > 0 && (
                      <span className="ml-1 inline-flex min-w-5 items-center justify-center rounded-full bg-red-500 px-1.5 text-[10px] font-bold text-white">
                        {favoritos.length}
                      </span>
                    )}
                  </NavLink>
                );
              })}
            </div>

            <div className="flex items-center gap-3">
              <ThemeSelector compact />
              <LanguageSelector />
              {isAuthenticated ? (
                <div className="flex items-center gap-2">
                  <Link
                    to="/profile"
                    className="inline-flex items-center gap-2 rounded-full bg-surface px-3 py-2 text-sm font-medium text-(--color-primary) ring-1 ring-(--color-border) transition hover:bg-surface-2"
                  >
                    <User className="h-4 w-4" />
                    {user?.nombre || t('nav.userFallback')}
                  </Link>
                  <button
                    onClick={handleLogout}
                    className="inline-flex items-center gap-2 rounded-full px-3 py-2 text-sm font-medium text-red-600 ring-1 ring-red-200 transition hover:bg-red-50"
                  >
                    <LogOut className="h-4 w-4" />
                    {t('nav.logout')}
                  </button>
                </div>
              ) : (
                <div className="flex items-center gap-2">
                  <Link
                    to="/login"
                    className="rounded-full px-3 py-2 text-sm font-medium text-(--color-primary) transition hover:bg-surface"
                  >
                    {t('nav.login')}
                  </Link>
                  <Link
                    to="/register"
                    className="rounded-full bg-(--color-primary) px-4 py-2 text-sm font-semibold text-white transition hover:bg-(--color-primary-strong)"
                  >
                    {t('nav.register')}
                  </Link>
                </div>
              )}
            </div>
          </nav>
        </header>
      )}

      {showBottomNav && (
        // Barra acoplada al borde: comparte material con la hoja del mapa para que parezcan una sola pieza.
        <nav
          className="tg-dock fixed inset-x-0 bottom-0 z-[900] pb-[env(safe-area-inset-bottom,0px)] md:hidden"
          aria-label={t("nav.mobileLabel")}
        >
          <ul
            className="mx-auto grid max-w-md"
            style={{ gridTemplateColumns: `repeat(${mobileItems.length}, minmax(0, 1fr))` }}
          >
            {mobileItems.map((item) => {
              const Icon = item.icon;
              const isActive =
                item.to === '/'
                  ? location.pathname === '/'
                  : location.pathname.startsWith(item.to);

              return (
                <li key={item.to}>
                  <NavLink
                    to={item.to}
                    aria-current={isActive ? 'page' : undefined}
                    className="tg-press relative flex h-14 flex-col items-center justify-center gap-1 text-[11px] tracking-[0.01em]"
                  >
                    {isActive && (
                      <motion.span
                        layoutId="mobile-nav-active"
                        className="absolute inset-x-5 top-0 h-[3px] rounded-b-full bg-(--color-primary)"
                        transition={{ type: 'spring', duration: 0.4, bounce: 0 }}
                      />
                    )}
                    <Icon
                      className={`h-[22px] w-[22px] transition-colors duration-150 ${isActive ? 'text-(--color-primary)' : 'text-fg-muted'}`}
                      strokeWidth={isActive ? 2.4 : 1.9}
                    />
                    <span className={`leading-none ${isActive ? 'font-extrabold text-(--color-primary)' : 'font-semibold text-fg-muted'}`}>
                      {t(item.label)}
                    </span>
                  </NavLink>
                </li>
              );
            })}
          </ul>
        </nav>
      )}
    </>
  );
}
