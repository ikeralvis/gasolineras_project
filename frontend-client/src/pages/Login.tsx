import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { GoogleLogin } from '@react-oauth/google';
import { motion } from 'framer-motion';
import { Eye, EyeOff, KeyRound, Mail, ShieldCheck } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../contexts/AuthContext';
import logo from '../assets/logo.webp';

function needsOnboarding(user: { modelo_coche?: string; tipo_combustible_coche?: string }) {
  return !user.modelo_coche || !user.tipo_combustible_coche;
}

const GOOGLE_OAUTH_ENABLED = Boolean((import.meta.env.VITE_GOOGLE_CLIENT_ID || '').trim());
const ERROR_ID = 'login-error';

export default function Login() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { login, loginWithGoogleCredential } = useAuth();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState(searchParams.get('error') ? t('login.sessionError') : '');
  // El error de credenciales afecta a email y contraseña; el de Google no es de ningún campo.
  const [credentialsInvalid, setCredentialsInvalid] = useState(false);
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const googleOAuthMissing = !GOOGLE_OAUTH_ENABLED;
  const describedBy = credentialsInvalid && error ? ERROR_ID : undefined;

  const handleSubmit = async (e: React.SyntheticEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError('');
    setCredentialsInvalid(false);
    setLoading(true);

    try {
      const user = await login(email, password);
      if (needsOnboarding(user)) {
        navigate('/profile?onboarding=1');
        return;
      }
      navigate('/gasolineras');
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : t('login.loginError'));
      setCredentialsInvalid(true);
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleSuccess = async (credentialResponse: { credential?: string }) => {
    if (!credentialResponse.credential) {
      setError(t('login.googleCredentialMissing'));
      return;
    }

    setGoogleLoading(true);
    setError('');
    setCredentialsInvalid(false);

    try {
      const user = await loginWithGoogleCredential(credentialResponse.credential);
      if (needsOnboarding(user)) {
        navigate('/profile?onboarding=1');
        return;
      }
      navigate('/gasolineras');
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : t('login.googleError'));
    } finally {
      setGoogleLoading(false);
    }
  };

  let googleAuthContent = (
    <GoogleLogin
      onSuccess={handleGoogleSuccess}
      onError={() => setError(t('login.googleError'))}
      useOneTap={false}
      theme="outline"
      size="large"
      text="continue_with"
      shape="pill"
      ux_mode="popup"
    />
  );

  if (googleLoading) {
    googleAuthContent = (
      <div className="inline-flex items-center gap-2 rounded-xl bg-surface px-4 py-3 text-sm text-(--color-text-muted) ring-1 ring-(--color-border)">
        <span aria-hidden="true" className="h-4 w-4 animate-spin rounded-full border-2 border-(--color-primary) border-t-transparent" />
        <span>{t('login.googleValidating')}</span>
      </div>
    );
  }

  if (googleOAuthMissing) {
    googleAuthContent = (
      <div className="inline-flex items-center gap-2 rounded-xl bg-surface px-4 py-3 text-sm text-(--color-text-muted) ring-1 ring-(--color-border)">
        {t('login.googleNotConfigured')}
      </div>
    );
  }

  return (
    <div className="relative isolate min-h-screen overflow-hidden bg-(--color-bg) px-4 py-10 sm:px-6">
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10">
        <div className="landing-glow-1" />
        <div className="landing-glow-2" />
        <div className="landing-grid" />
      </div>

      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35, ease: 'easeOut' }}
        className="mx-auto w-full max-w-md"
      >
        <div className="landing-panel rounded-3xl p-5 sm:p-7">
          <div className="mb-6 flex items-center justify-center">
            <img
              src={logo}
              alt="TankGo"
              width={160}
              height={160}
              loading="eager"
              decoding="async"
              className="h-14 w-auto"
            />
          </div>

          <div className="mb-6 text-center">
            <h1 className="text-2xl font-bold text-(--color-primary-ink)">{t('login.title')}</h1>
            <p className="mt-2 text-sm text-(--color-text-muted)">{t('login.subtitle')}</p>
          </div>

          {error && (
            <div
              id={ERROR_ID}
              role="alert"
              className="mb-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-700"
            >
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <label className="block">
              <span className="mb-1.5 block text-sm font-medium text-(--color-text)">{t('login.email')}</span>
              <span className="relative block">
                <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-(--color-text-muted)" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="tu@email.com"
                  aria-invalid={credentialsInvalid || undefined}
                  aria-describedby={describedBy}
                  className="w-full rounded-xl border border-(--color-border) bg-surface/80 py-3 pl-10 pr-4 text-sm outline-none transition focus:border-(--color-primary) focus:ring-2 focus:ring-(--color-primary-soft)"
                />
              </span>
            </label>

            <label className="block">
              <span className="mb-1.5 block text-sm font-medium text-(--color-text)">{t('login.password')}</span>
              <span className="relative block">
                <KeyRound className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-(--color-text-muted)" />
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  minLength={8}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  aria-invalid={credentialsInvalid || undefined}
                  aria-describedby={describedBy}
                  className="w-full rounded-xl border border-(--color-border) bg-surface/80 py-3 pl-10 pr-12 text-sm outline-none transition focus:border-(--color-primary) focus:ring-2 focus:ring-(--color-primary-soft)"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-(--color-text-muted) transition hover:text-(--color-primary)"
                  aria-label={showPassword ? t('common.hidePassword') : t('common.showPassword')}
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </span>
            </label>

            <button
              type="submit"
              disabled={loading}
              className="inline-flex min-h-12 w-full items-center justify-center rounded-xl bg-(--color-primary) px-4 text-sm font-semibold text-white transition hover:bg-(--color-primary-strong) disabled:cursor-not-allowed disabled:opacity-60"
            >
              {loading ? t('login.submitting') : t('login.submit')}
            </button>
          </form>

          <div className="my-5 flex items-center gap-3">
            <div className="h-px flex-1 bg-(--color-border)" />
            <span className="text-xs uppercase tracking-[0.12em] text-(--color-text-muted)">{t('common.or')}</span>
            <div className="h-px flex-1 bg-(--color-border)" />
          </div>

          <div className="flex justify-center">
            {googleAuthContent}
          </div>

          <div className="mt-5 flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-700">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            {t('login.jwtNotice')}
          </div>

          <p className="mt-6 text-center text-sm text-(--color-text-muted)">
            {t('login.noAccount')}{' '}
            <Link to="/register" className="font-semibold text-(--color-primary) hover:underline">
              {t('login.createAccount')}
            </Link>
          </p>
        </div>
      </motion.div>
    </div>
  );
}
