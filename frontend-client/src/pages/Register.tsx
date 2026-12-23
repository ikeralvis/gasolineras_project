import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { GoogleLogin } from '@react-oauth/google';
import { motion } from 'framer-motion';
import {
  ArrowLeft,
  ArrowRight,
  Car,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Mail,
  User,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../contexts/AuthContext';
import logo from '../assets/logo.webp';

const FUEL_VALUES = ['gasolina', 'diesel', 'electrico', 'hibrido'] as const;

const GOOGLE_OAUTH_ENABLED = Boolean((import.meta.env.VITE_GOOGLE_CLIENT_ID || '').trim());
const ERROR_ID = 'register-error';

type FuelType = (typeof FUEL_VALUES)[number];
// Campo al que se refiere el último error, para marcarlo con aria-invalid.
type ErrorTarget = 'password' | 'car' | 'fuel' | null;

function needsOnboarding(user: { modelo_coche?: string; tipo_combustible_coche?: string }) {
  return !user.modelo_coche || !user.tipo_combustible_coche;
}

export default function Register() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { register, loginWithGoogleCredential } = useAuth();

  const [step, setStep] = useState<1 | 2>(1);
  const [nombre, setNombre] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [modeloCoche, setModeloCoche] = useState('');
  const [tipoCombustible, setTipoCombustible] = useState<FuelType | ''>('');
  const [error, setError] = useState('');
  const [errorTarget, setErrorTarget] = useState<ErrorTarget>(null);
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const googleOAuthMissing = !GOOGLE_OAUTH_ENABLED;

  const fail = (message: string, target: ErrorTarget = null) => {
    setError(message);
    setErrorTarget(target);
  };
  const clearError = () => fail('');
  const invalid = (field: ErrorTarget) => (errorTarget === field ? true : undefined);
  const describedBy = (field: ErrorTarget) => (errorTarget === field && error ? ERROR_ID : undefined);

  const passwordRules = useMemo(
    () => ({
      length: password.length >= 8,
      uppercase: /[A-Z]/.test(password),
      lowercase: /[a-z]/.test(password),
      number: /\d/.test(password),
      special: /[!@#$%^&*(),.?":{}|<>_\-+=[\]\\/'`~]/.test(password),
    }),
    [password]
  );

  const passwordIsValid = Object.values(passwordRules).every(Boolean);
  let submitLabel = t('register.submit');
  if (loading) {
    submitLabel = t('register.submitting');
  } else if (step === 1) {
    submitLabel = t('register.continue');
  }

  const validateStepOne = () => {
    if (!passwordIsValid) {
      fail(t('register.errors.passwordRules'), 'password');
      return false;
    }
    if (password !== confirmPassword) {
      fail(t('register.errors.passwordMismatch'), 'password');
      return false;
    }
    return true;
  };

  const validateStepTwo = () => {
    if (!modeloCoche.trim()) {
      fail(t('register.errors.carRequired'), 'car');
      return false;
    }
    if (!tipoCombustible) {
      fail(t('register.errors.fuelRequired'), 'fuel');
      return false;
    }
    return true;
  };

  const goToStepTwo = () => {
    clearError();
    if (!validateStepOne()) return;
    setStep(2);
  };

  const handleSubmit = async (e: React.SyntheticEvent<HTMLFormElement>) => {
    e.preventDefault();
    clearError();

    if (step === 1) {
      goToStepTwo();
      return;
    }

    if (!validateStepTwo()) {
      return;
    }

    const selectedFuel = tipoCombustible as FuelType;

    setLoading(true);
    try {
      await register({
        nombre,
        email,
        password,
        modelo_coche: modeloCoche.trim(),
        tipo_combustible_coche: selectedFuel,
      });
      navigate('/gasolineras');
    } catch (err: unknown) {
      fail(err instanceof Error ? err.message : t('register.errors.createFailed'));
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleSuccess = async (credentialResponse: { credential?: string }) => {
    if (!credentialResponse.credential) {
      fail(t('register.errors.googleCredentialMissing'));
      return;
    }

    setGoogleLoading(true);
    clearError();

    try {
      const user = await loginWithGoogleCredential(credentialResponse.credential);
      if (needsOnboarding(user)) {
        navigate('/profile?onboarding=1');
        return;
      }
      navigate('/gasolineras');
    } catch (err: unknown) {
      fail(err instanceof Error ? err.message : t('register.errors.googleError'));
    } finally {
      setGoogleLoading(false);
    }
  };

  let googleAuthContent = (
    <GoogleLogin
      onSuccess={handleGoogleSuccess}
      onError={() => fail(t('register.errors.googleError'))}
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
        <span>{t('register.googleRegistering')}</span>
      </div>
    );
  }

  if (googleOAuthMissing) {
    googleAuthContent = (
      <div className="inline-flex items-center gap-2 rounded-xl bg-surface px-4 py-3 text-sm text-(--color-text-muted) ring-1 ring-(--color-border)">
        {t('register.googleNotConfigured')}
      </div>
    );
  }

  const ruleKeys = Object.keys(passwordRules) as (keyof typeof passwordRules)[];

  return (
    <div className="relative isolate min-h-screen overflow-hidden bg-(--color-bg) px-4 py-8 sm:px-6 sm:py-10">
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

          <div className="mb-4">
            <div className="mb-3 flex items-center justify-between text-xs font-semibold uppercase tracking-[0.13em] text-(--color-text-muted)">
              <span>{t('register.step', { step })}</span>
              <span>{step === 1 ? t('register.stepAccount') : t('register.stepVehicle')}</span>
            </div>
            <div className="h-2 overflow-hidden rounded-full bg-surface/70 ring-1 ring-(--color-border)">
              <motion.div
                className="h-full bg-(--color-primary)"
                animate={{ width: step === 1 ? '50%' : '100%' }}
                transition={{ duration: 0.22 }}
              />
            </div>
          </div>

          <h1 className="mb-2 text-2xl font-bold text-(--color-primary-ink)">
            {step === 1 ? t('register.titleAccount') : t('register.titleVehicle')}
          </h1>
          <p className="mb-5 text-sm text-(--color-text-muted)">
            {step === 1 ? t('register.subtitleAccount') : t('register.subtitleVehicle')}
          </p>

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
            {step === 1 && (
              <>
                <label className="block">
                  <span className="mb-1.5 block text-sm font-medium text-(--color-text)">{t('register.name')}</span>
                  <span className="relative block">
                    <User className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-(--color-text-muted)" />
                    <input
                      type="text"
                      required
                      value={nombre}
                      onChange={(e) => setNombre(e.target.value)}
                      placeholder={t('register.namePlaceholder')}
                      className="w-full rounded-xl border border-(--color-border) bg-surface/80 py-3 pl-10 pr-4 text-sm outline-none transition focus:border-(--color-primary) focus:ring-2 focus:ring-(--color-primary-soft)"
                    />
                  </span>
                </label>

                <label className="block">
                  <span className="mb-1.5 block text-sm font-medium text-(--color-text)">{t('register.email')}</span>
                  <span className="relative block">
                    <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-(--color-text-muted)" />
                    <input
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="tu@email.com"
                      className="w-full rounded-xl border border-(--color-border) bg-surface/80 py-3 pl-10 pr-4 text-sm outline-none transition focus:border-(--color-primary) focus:ring-2 focus:ring-(--color-primary-soft)"
                    />
                  </span>
                </label>

                <label className="block">
                  <span className="mb-1.5 block text-sm font-medium text-(--color-text)">{t('register.password')}</span>
                  <span className="relative block">
                    <KeyRound className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-(--color-text-muted)" />
                    <input
                      type={showPassword ? 'text' : 'password'}
                      required
                      minLength={8}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="••••••••"
                      aria-invalid={invalid('password')}
                      aria-describedby={describedBy('password')}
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

                <label className="block">
                  <span className="mb-1.5 block text-sm font-medium text-(--color-text)">{t('register.confirmPassword')}</span>
                  <span className="relative block">
                    <KeyRound className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-(--color-text-muted)" />
                    <input
                      type={showConfirmPassword ? 'text' : 'password'}
                      required
                      minLength={8}
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="••••••••"
                      aria-invalid={invalid('password')}
                      aria-describedby={describedBy('password')}
                      className="w-full rounded-xl border border-(--color-border) bg-surface/80 py-3 pl-10 pr-12 text-sm outline-none transition focus:border-(--color-primary) focus:ring-2 focus:ring-(--color-primary-soft)"
                    />
                    <button
                      type="button"
                      onClick={() => setShowConfirmPassword((prev) => !prev)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-(--color-text-muted) transition hover:text-(--color-primary)"
                      aria-label={showConfirmPassword ? t('common.hidePassword') : t('common.showPassword')}
                    >
                      {showConfirmPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </span>
                </label>

                <div className="rounded-xl border border-(--color-border) bg-surface/70 p-3 text-xs text-(--color-text-muted)">
                  <p className="mb-2 font-semibold">{t('register.passwordRequirements')}</p>
                  <ul className="space-y-1">
                    {ruleKeys.map((key) => (
                      <li key={key} className="flex items-start gap-2">
                        <CheckCircle2
                          aria-hidden="true"
                          className={`mt-0.5 h-3.5 w-3.5 shrink-0 ${passwordRules[key] ? 'text-emerald-600' : 'text-fg-muted'}`}
                        />
                        {t(`register.rules.${key}`)}
                      </li>
                    ))}
                  </ul>
                </div>
              </>
            )}

            {step === 2 && (
              <>
                <label className="block">
                  <span className="mb-1.5 block text-sm font-medium text-(--color-text)">{t('register.car')}</span>
                  <span className="relative block">
                    <Car className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-(--color-text-muted)" />
                    <input
                      type="text"
                      required
                      value={modeloCoche}
                      onChange={(e) => setModeloCoche(e.target.value)}
                      placeholder={t('register.carPlaceholder')}
                      aria-invalid={invalid('car')}
                      aria-describedby={describedBy('car')}
                      className="w-full rounded-xl border border-(--color-border) bg-surface/80 py-3 pl-10 pr-4 text-sm outline-none transition focus:border-(--color-primary) focus:ring-2 focus:ring-(--color-primary-soft)"
                    />
                  </span>
                </label>

                <fieldset>
                  <legend className="mb-2 text-sm font-medium text-(--color-text)">{t('register.fuel')}</legend>
                  <div className="grid gap-2">
                    {FUEL_VALUES.map((value) => {
                      const checked = tipoCombustible === value;
                      return (
                        <label
                          key={value}
                          className={`cursor-pointer rounded-xl border px-3 py-2.5 transition ${
                            checked
                              ? 'border-(--color-primary) bg-(--color-primary-soft)'
                              : 'border-(--color-border) bg-surface/80 hover:border-(--color-primary-soft)'
                          }`}
                        >
                          <input
                            type="radio"
                            name="fuel"
                            value={value}
                            checked={checked}
                            onChange={() => setTipoCombustible(value)}
                            aria-invalid={invalid('fuel')}
                            aria-describedby={describedBy('fuel')}
                            className="sr-only"
                          />
                          <p className="text-sm font-semibold text-(--color-text)">{t(`register.fuelLabels.${value}`)}</p>
                          <p className="text-xs text-(--color-text-muted)">{t(`register.fuelHints.${value}`)}</p>
                        </label>
                      );
                    })}
                  </div>
                </fieldset>
              </>
            )}

            <div className="flex items-center gap-2 pt-1">
              {step === 2 && (
                <button
                  type="button"
                  onClick={() => {
                    clearError();
                    setStep(1);
                  }}
                  className="inline-flex min-h-11 items-center justify-center gap-1 rounded-xl border border-(--color-border) bg-surface px-4 text-sm font-semibold text-(--color-text) transition hover:bg-surface-2"
                >
                  <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                  {t('register.back')}
                </button>
              )}

              <button
                type="submit"
                disabled={loading}
                className="inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-xl bg-(--color-primary) px-4 text-sm font-semibold text-white transition hover:bg-(--color-primary-strong) disabled:cursor-not-allowed disabled:opacity-60"
              >
                {submitLabel}
                {!loading && <ArrowRight className="h-4 w-4" aria-hidden="true" />}
              </button>
            </div>
          </form>

          <div className="my-5 flex items-center gap-3">
            <div className="h-px flex-1 bg-(--color-border)" />
            <span className="text-xs uppercase tracking-[0.12em] text-(--color-text-muted)">{t('common.or')}</span>
            <div className="h-px flex-1 bg-(--color-border)" />
          </div>

          <div className="flex justify-center">
            {googleAuthContent}
          </div>

          <p className="mt-6 text-center text-sm text-(--color-text-muted)">
            {t('register.alreadyHaveAccount')}{' '}
            <Link to="/login" className="font-semibold text-(--color-primary) hover:underline">
              {t('register.loginLink')}
            </Link>
          </p>
        </div>
      </motion.div>
    </div>
  );
}
