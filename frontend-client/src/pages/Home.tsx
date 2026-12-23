import type { ComponentType } from 'react';
import { motion } from 'framer-motion';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  ArrowRight,
  BarChart3,
  Compass,
  MapPin,
  Route,
  ShieldCheck,
  Sparkles,
  Zap,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import logo from '../assets/logo.webp';

type Feature = {
  id: string;
  icon: ComponentType<{ className?: string }>;
};

const features: Feature[] = [
  { id: 'fuel', icon: BarChart3 },
  { id: 'ev', icon: Zap },
  { id: 'routes', icon: Route },
];

const fadeUp = {
  hidden: { opacity: 0, y: 22 },
  visible: { opacity: 1, y: 0 },
};

const FOCUS_RING = 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-(--color-primary)';

export default function Home() {
  const { t } = useTranslation();
  const { isAuthenticated, user } = useAuth();

  const previewItems = [
    { label: t('landing.previewFavFuel'), value: t('landing.previewFavFuelValue') },
    { label: t('landing.previewMode'), value: t('landing.previewModeValue') },
    { label: t('landing.previewDetail'), value: t('landing.previewDetailValue') },
  ];

  return (
    <div className="relative isolate min-h-screen overflow-hidden bg-(--color-bg) text-(--color-text)">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 -z-10"
      >
        <div className="landing-glow-1" />
        <div className="landing-glow-2" />
        <div className="landing-grid" />
      </div>

      <motion.section
        initial="hidden"
        animate="visible"
        variants={fadeUp}
        transition={{ duration: 0.45, ease: 'easeOut' }}
        className="mx-auto w-full max-w-6xl px-4 pb-12 pt-8 sm:px-6 sm:pb-16 sm:pt-12"
      >
        <div className="landing-panel rounded-3xl p-5 sm:p-8">
          <div className="mb-8 flex items-center justify-between gap-3 sm:mb-10">
            <div className="flex items-center gap-3">
              <img
                src={logo}
                alt="TankGo"
                width={160}
                height={120}
                loading="eager"
                decoding="async"
                fetchPriority="high"
                className="h-9 w-auto sm:h-11"
              />
              <span className="text-xs font-semibold tracking-[0.18em] text-(--color-text-muted) uppercase">
                {t('landing.brandTagline')}
              </span>
            </div>

            {isAuthenticated ? (
              <Link
                to="/gasolineras"
                className={`inline-flex min-h-11 items-center rounded-full bg-(--color-primary) px-4 text-sm font-semibold text-white transition hover:bg-(--color-primary-strong) ${FOCUS_RING} focus-visible:ring-offset-2`}
              >
                {t('landing.enter')}
              </Link>
            ) : (
              <div className="flex items-center gap-2">
                <Link
                  to="/login"
                  className={`inline-flex min-h-11 items-center rounded-full px-4 text-sm font-semibold text-(--color-primary) ring-1 ring-(--color-primary-soft) transition hover:bg-surface/70 ${FOCUS_RING}`}
                >
                  {t('landing.login')}
                </Link>
                <Link
                  to="/register"
                  className={`inline-flex min-h-11 items-center rounded-full bg-(--color-primary) px-4 text-sm font-semibold text-white transition hover:bg-(--color-primary-strong) ${FOCUS_RING}`}
                >
                  {t('landing.register')}
                </Link>
              </div>
            )}
          </div>

          <div className="grid gap-8 lg:grid-cols-[1.15fr_0.85fr] lg:items-center">
            <div>
              <p className="mb-3 inline-flex items-center gap-2 rounded-full border border-surface/70 bg-surface/65 px-3 py-1 text-xs font-medium text-(--color-text-muted)">
                <Compass className="h-3.5 w-3.5" aria-hidden="true" />
                {t('landing.badge')}
              </p>

              <h1 className="text-balance text-3xl font-bold leading-tight text-(--color-primary-ink) sm:text-4xl lg:text-5xl">
                {t('landing.heroTitle')}
              </h1>

              <p className="mt-4 max-w-xl text-pretty text-sm leading-relaxed text-(--color-text-muted) sm:text-base">
                {t('landing.heroText')}
              </p>

              <div className="mt-6 flex flex-col gap-3 sm:flex-row">
                {isAuthenticated ? (
                  <>
                    <Link
                      to="/gasolineras"
                      className={`inline-flex min-h-12 items-center justify-center gap-2 rounded-2xl bg-(--color-primary) px-5 text-sm font-semibold text-white transition hover:bg-(--color-primary-strong) ${FOCUS_RING}`}
                    >
                      {t('landing.continueAs', { name: user?.nombre ?? t('landing.userFallback') })}
                      <ArrowRight className="h-4 w-4" aria-hidden="true" />
                    </Link>
                    <Link
                      to="/recarga"
                      className={`inline-flex min-h-12 items-center justify-center gap-2 rounded-2xl bg-surface/80 px-5 text-sm font-semibold text-(--color-primary) ring-1 ring-(--color-primary-soft) transition hover:bg-surface ${FOCUS_RING}`}
                    >
                      {t('landing.viewRecharge')}
                    </Link>
                  </>
                ) : (
                  <>
                    <Link
                      to="/register"
                      className={`inline-flex min-h-12 items-center justify-center gap-2 rounded-2xl bg-(--color-primary) px-5 text-sm font-semibold text-white transition hover:bg-(--color-primary-strong) ${FOCUS_RING}`}
                    >
                      {t('landing.startNow')}
                      <ArrowRight className="h-4 w-4" aria-hidden="true" />
                    </Link>
                    <Link
                      to="/login"
                      className={`inline-flex min-h-12 items-center justify-center rounded-2xl bg-surface/80 px-5 text-sm font-semibold text-(--color-primary) ring-1 ring-(--color-primary-soft) transition hover:bg-surface ${FOCUS_RING}`}
                    >
                      {t('landing.alreadyAccount')}
                    </Link>
                  </>
                )}
              </div>
            </div>

            <motion.aside
              initial={{ opacity: 0, x: 20 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ delay: 0.12, duration: 0.4, ease: 'easeOut' }}
              className="landing-panel-soft rounded-2xl p-4 sm:p-5"
              aria-label={t('landing.previewLabel')}
            >
              <p className="mb-3 text-xs font-semibold uppercase tracking-[0.16em] text-(--color-text-muted)">
                {t('landing.previewTitle')}
              </p>
              <ul className="space-y-3">
                {previewItems.map((item) => (
                  <li key={item.label} className="rounded-xl bg-surface/85 p-3 ring-1 ring-(--color-border)">
                    <p className="text-xs text-(--color-text-muted)">{item.label}</p>
                    <p className="mt-1 text-sm font-semibold text-(--color-text)">{item.value}</p>
                  </li>
                ))}
                <li className="rounded-xl bg-surface/85 p-3 ring-1 ring-(--color-border)">
                  <p className="text-xs text-(--color-text-muted)">{t('landing.previewSecurity')}</p>
                  <p className="mt-1 inline-flex items-center gap-1 text-sm font-semibold text-(--color-text)">
                    <ShieldCheck className="h-4 w-4 text-emerald-600" aria-hidden="true" />
                    {t('landing.previewSecurityValue')}
                  </p>
                </li>
              </ul>
            </motion.aside>
          </div>
        </div>
      </motion.section>

      <motion.section
        initial="hidden"
        whileInView="visible"
        viewport={{ once: true, amount: 0.25 }}
        variants={fadeUp}
        transition={{ duration: 0.45, ease: 'easeOut' }}
        className="mx-auto w-full max-w-6xl px-4 pb-16 sm:px-6"
      >
        <h2 className="mb-4 text-lg font-semibold text-(--color-primary-ink) sm:text-xl">
          {t('landing.capabilitiesTitle')}
        </h2>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {features.map((feature) => {
            const Icon = feature.icon;
            return (
              <motion.article
                key={feature.id}
                whileHover={{ y: -3 }}
                transition={{ duration: 0.2 }}
                className="landing-card rounded-2xl p-4 sm:p-5"
              >
                <div className="mb-3 inline-flex h-10 w-10 items-center justify-center rounded-xl bg-(--color-primary-soft) text-(--color-primary)">
                  <Icon className="h-5 w-5" aria-hidden="true" />
                </div>
                <h3 className="text-base font-semibold text-(--color-text)">{t(`landing.features.${feature.id}.title`)}</h3>
                <p className="mt-2 text-sm leading-relaxed text-(--color-text-muted)">{t(`landing.features.${feature.id}.description`)}</p>
              </motion.article>
            );
          })}
        </div>
      </motion.section>

      <motion.section
        initial="hidden"
        whileInView="visible"
        viewport={{ once: true, amount: 0.2 }}
        variants={fadeUp}
        transition={{ duration: 0.45, ease: 'easeOut' }}
        className="mx-auto w-full max-w-6xl px-4 pb-20 sm:px-6"
      >
        <div className="landing-panel rounded-3xl p-6 sm:p-8">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-xl font-semibold text-(--color-primary-ink) sm:text-2xl">
                {t('landing.closingTitle')}
              </h2>
              <p className="mt-2 text-sm text-(--color-text-muted) sm:text-base">
                {t('landing.closingText')}
              </p>
            </div>
            <Link
              to={isAuthenticated ? '/' : '/register'}
              className={`inline-flex min-h-12 items-center justify-center gap-2 rounded-2xl bg-(--color-primary) px-5 text-sm font-semibold text-white transition hover:bg-(--color-primary-strong) ${FOCUS_RING}`}
            >
              {isAuthenticated ? t('landing.goToMap') : t('landing.createFree')}
              {isAuthenticated ? <MapPin className="h-4 w-4" aria-hidden="true" /> : <Sparkles className="h-4 w-4" aria-hidden="true" />}
            </Link>
          </div>
        </div>
      </motion.section>
    </div>
  );
}
