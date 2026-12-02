import { useState, useEffect, useRef, useCallback } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useNavigate, useLocation } from 'react-router-dom';
import { Eye, EyeOff, Lock, Loader2, ArrowLeft, Mail, KeyRound, CheckCircle2 } from 'lucide-react';
import { useAuth, type User } from './AuthContext';
import AuthModal from './AuthModal';
import Iml3DShowcaseAnimation from './Iml3DShowcaseAnimation';
import { api } from '../../lib/api';

const schema = z.object({
  email: z.string().trim().email('Adresse e-mail invalide'),
  password: z.string().min(1, 'Mot de passe requis'),
});
type FormValues = z.infer<typeof schema>;

export default function LoginPage() {
  const { login, loginWithOtp, loginWithGoogle } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const prefilledEmail = (location.state as any)?.email || '';

  const [authMode, setAuthMode] = useState<'password' | 'otp'>('password');
  const [error, setError] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);
  const [showPassword, setShowPassword] = useState(false);
  const [authModalOpen, setAuthModalOpen] = useState(false);

  // État connexion par code e-mail (sans mot de passe)
  const [otpEmail, setOtpEmail] = useState<string>(prefilledEmail || '');
  const [otpCode, setOtpCode] = useState<string>('');
  const [otpStep, setOtpStep] = useState<'email' | 'code'>('email');
  const [isSendingOtp, setIsSendingOtp] = useState(false);
  const [isVerifyingOtp, setIsVerifyingOtp] = useState(false);

  // État Google Sign-In OAuth
  const [googleClientId, setGoogleClientId] = useState<string | null>(
    (import.meta as any)?.env?.VITE_GOOGLE_CLIENT_ID || null
  );
  const [isGoogleLoading, setIsGoogleLoading] = useState(false);
  const googleBtnRef = useRef<HTMLDivElement>(null);

  const {
    register,
    handleSubmit,
    getValues,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: { email: prefilledEmail || '', password: '' },
  });

  useEffect(() => {
    if (prefilledEmail) {
      setValue('email', prefilledEmail);
      setOtpEmail(prefilledEmail);
    }
  }, [prefilledEmail, setValue]);

  const redirectByRole = useCallback(
    (loggedUser: User) => {
      if (loggedUser?.role === 'COACH') {
        navigate('/tableau-de-bord?vue=coach');
      } else if (loggedUser?.role === 'AGENT') {
        navigate('/tableau-de-bord?vue=agent');
      } else {
        navigate('/tableau-de-bord?vue=direction');
      }
    },
    [navigate]
  );

  // Charger les fournisseurs de connexion disponibles (Google Client ID)
  useEffect(() => {
    let active = true;
    api<{ googleEnabled: boolean; googleClientId: string | null }>('/auth/providers')
      .then((res) => {
        if (active && res?.googleClientId) {
          setGoogleClientId(res.googleClientId);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  // Initialiser le bouton Google officiel lorsque GOOGLE_CLIENT_ID est configuré sur Render
  useEffect(() => {
    if (!googleClientId || !googleBtnRef.current) return;

    const initGoogleButton = () => {
      const g = (window as any).google;
      if (!g?.accounts?.id || !googleBtnRef.current) return;
      g.accounts.id.initialize({
        client_id: googleClientId,
        callback: async (response: { credential?: string }) => {
          if (!response?.credential) return;
          setError(null);
          setInfoMsg(null);
          setIsGoogleLoading(true);
          try {
            const loggedUser = await loginWithGoogle(response.credential);
            redirectByRole(loggedUser);
          } catch (e: any) {
            setError(e?.message || 'Échec de la connexion avec Google.');
          } finally {
            setIsGoogleLoading(false);
          }
        },
      });
      googleBtnRef.current.innerHTML = '';
      g.accounts.id.renderButton(googleBtnRef.current, {
        theme: 'outline',
        size: 'large',
        width: 340,
        text: 'continue_with',
        shape: 'pill',
        locale: 'fr',
      });
    };

    if ((window as any).google?.accounts?.id) {
      initGoogleButton();
      return;
    }

    const existingScript = document.querySelector('script[src="https://accounts.google.com/gsi/client"]');
    if (existingScript) {
      existingScript.addEventListener('load', initGoogleButton);
      return () => existingScript.removeEventListener('load', initGoogleButton);
    }

    const script = document.createElement('script');
    script.src = 'https://accounts.google.com/gsi/client';
    script.async = true;
    script.defer = true;
    script.onload = initGoogleButton;
    document.head.appendChild(script);
  }, [googleClientId, loginWithGoogle, redirectByRole]);

  const onSubmit = async (v: FormValues) => {
    setError(null);
    setInfoMsg(null);
    try {
      const loggedUser = await login(v.email, v.password);
      redirectByRole(loggedUser);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Identifiant ou mot de passe incorrect');
    }
  };

  const handleSwitchToOtp = (prefillFromPassword = false) => {
    setError(null);
    if (prefillFromPassword) {
      const typed = getValues('email')?.trim();
      if (typed) setOtpEmail(typed);
    }
    setAuthMode('otp');
  };

  const handleRequestOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    const target = otpEmail.trim().toLowerCase();
    if (!target || !target.includes('@')) {
      setError('Veuillez saisir une adresse e-mail valide.');
      return;
    }
    setError(null);
    setInfoMsg(null);
    setIsSendingOtp(true);
    try {
      const res = await api<{ success: boolean; simulated?: boolean; message?: string }>('/auth/request-login-otp', {
        method: 'POST',
        body: { email: target },
      });
      setOtpStep('code');
      setOtpCode('');
      setInfoMsg(
        res?.simulated
          ? "Mode simulation SMTP actif sur le serveur : l'e-mail n'a pas pu être expédié."
          : `Un code à 6 chiffres vient d'être envoyé à ${target}. Consultez votre boîte Gmail (et vérifiez les spams au cas où).`
      );
    } catch (err: any) {
      setError(err?.message || "Impossible d'envoyer le code à cette adresse e-mail.");
    } finally {
      setIsSendingOtp(false);
    }
  };

  const handleVerifyOtpLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanCode = otpCode.replace(/\D/g, '').trim();
    if (cleanCode.length !== 6) {
      setError('Entrez le code à 6 chiffres reçu par e-mail.');
      return;
    }
    setError(null);
    setIsVerifyingOtp(true);
    try {
      const loggedUser = await loginWithOtp(otpEmail.trim().toLowerCase(), cleanCode);
      redirectByRole(loggedUser);
    } catch (err: any) {
      setError(err?.message || 'Code incorrect ou expiré.');
    } finally {
      setIsVerifyingOtp(false);
    }
  };

  const handleGoogleFallbackClick = () => {
    setError(null);
    const typed = getValues('email')?.trim();
    if (typed) setOtpEmail(typed);
    setAuthMode('otp');
    setOtpStep('email');
    setInfoMsg(
      'Pour des raisons de sécurité, n’entrez jamais votre mot de passe Gmail ici : saisissez simplement votre adresse Gmail ci-dessous pour recevoir votre code de connexion instantané.'
    );
  };

  return (
    <div className="min-h-screen w-full flex flex-col font-sans relative selection:bg-[#f06553] selection:text-white bg-[#1e2a38] overflow-y-auto lg:overflow-hidden lg:h-screen">
      <main className="flex-1 grid lg:grid-cols-12 min-h-screen lg:h-screen overflow-y-auto lg:overflow-hidden">
        {/* GAUCHE : Formulaire de connexion sombre */}
        <section className="lg:col-span-5 bg-[#1a2533] text-white px-6 sm:px-12 py-6 flex flex-col justify-between relative z-10 overflow-y-auto h-full">
          {/* Bouton Retour sur le site */}
          <div className="w-full flex items-center justify-start pb-2">
            <button
              type="button"
              onClick={() => navigate('/')}
              className="inline-flex items-center gap-2 text-xs font-semibold text-slate-300 hover:text-white bg-slate-800/90 hover:bg-slate-750 px-3.5 py-1.5 rounded-full border border-slate-700/80 transition-all cursor-pointer shadow-sm group"
            >
              <ArrowLeft className="size-3.5 text-slate-400 group-hover:-translate-x-0.5 group-hover:text-white transition-transform" />
              <span>Retour sur le site</span>
            </button>
          </div>

          <div className="max-w-[360px] w-full mx-auto space-y-4 my-auto py-2">
            {/* Titre épuré */}
            <div className="text-center space-y-1.5">
              <h1 className="text-2xl font-bold text-white tracking-tight">
                Espace Pro &amp; Coachs
              </h1>
              <p className="text-xs text-slate-300 leading-snug max-w-xs mx-auto">
                Connectez-vous avec votre mot de passe IML Digit ou directement par code envoyé sur votre adresse Gmail.
              </p>
            </div>

            {/* Sélecteur de mode de connexion */}
            <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-slate-900/80 border border-slate-700/70 text-xs font-semibold">
              <button
                type="button"
                onClick={() => {
                  setAuthMode('password');
                  setError(null);
                  setInfoMsg(null);
                }}
                className={`py-2 px-3 rounded-lg flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                  authMode === 'password'
                    ? 'bg-[#f06553] text-white shadow-sm'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                <KeyRound className="size-3.5" />
                <span>Mot de passe</span>
              </button>
              <button
                type="button"
                onClick={() => handleSwitchToOtp(true)}
                className={`py-2 px-3 rounded-lg flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                  authMode === 'otp'
                    ? 'bg-[#23c3b1] text-slate-950 font-bold shadow-sm'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                <Mail className="size-3.5" />
                <span>Code e-mail</span>
              </button>
            </div>

            {infoMsg && (
              <div className="p-2.5 bg-teal-500/15 border border-teal-400/30 text-teal-100 text-xs rounded-lg flex items-start gap-2 leading-relaxed">
                <CheckCircle2 className="size-4 text-[#23c3b1] shrink-0 mt-0.5" />
                <span>{infoMsg}</span>
              </div>
            )}

            {error && (
              <div className="p-2.5 bg-red-500/15 border border-red-500/30 text-red-200 text-xs rounded-lg text-center leading-relaxed">
                {error}
              </div>
            )}

            {authMode === 'password' ? (
              <form onSubmit={handleSubmit(onSubmit)} className="space-y-3.5">
                {/* Champ Identifiant */}
                <div>
                  <label className="block text-xs font-medium text-slate-200 mb-1">
                    Adresse e-mail <span className="text-[#f06553]">*</span>
                  </label>
                  <input
                    type="email"
                    autoComplete="username"
                    placeholder="votre.email@gmail.com"
                    {...register('email')}
                    className="w-full px-3.5 py-2.5 rounded-lg bg-white text-slate-900 placeholder-slate-400 text-sm focus:outline-none focus:ring-2 focus:ring-[#f06553] transition-all shadow-inner"
                  />
                  {errors.email && (
                    <p className="mt-1 text-xs text-[#f87d6d]">{errors.email.message}</p>
                  )}
                </div>

                {/* Champ Mot de passe */}
                <div>
                  <label className="block text-xs font-medium text-slate-200 mb-1">
                    Mot de passe IML Digit <span className="text-[#f06553]">*</span>
                  </label>
                  <div className="relative">
                    <input
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="current-password"
                      placeholder="Mot de passe reçu par e-mail"
                      {...register('password')}
                      className="w-full px-3.5 py-2.5 pr-20 rounded-lg bg-white text-slate-900 placeholder-slate-400 text-sm focus:outline-none focus:ring-2 focus:ring-[#f06553] transition-all shadow-inner"
                    />
                    <div className="absolute right-3 top-1/2 -translate-y-1/2 flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setShowPassword(!showPassword)}
                        className="text-[#f06553] hover:opacity-80 transition-opacity cursor-pointer p-0.5"
                        tabIndex={-1}
                        aria-label="Afficher ou masquer le mot de passe"
                      >
                        {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                      </button>
                      <Lock className="size-4 text-slate-400" />
                    </div>
                  </div>
                  {errors.password && (
                    <p className="mt-1 text-xs text-[#f87d6d]">{errors.password.message}</p>
                  )}
                  <div className="mt-1.5 text-right">
                    <button
                      type="button"
                      onClick={() => handleSwitchToOtp(true)}
                      className="text-[11px] text-[#23c3b1] hover:underline cursor-pointer"
                    >
                      Mot de passe oublié ? Se connecter par code e-mail
                    </button>
                  </div>
                </div>

                <div className="flex justify-center pt-1">
                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="w-full py-2.5 px-6 bg-[#f06553] hover:bg-[#e05341] text-white font-bold rounded-full shadow-lg shadow-[#f06553]/30 transition-all text-sm flex items-center justify-center gap-2 disabled:opacity-60 cursor-pointer"
                  >
                    {isSubmitting ? (
                      <Loader2 className="size-4 animate-spin" />
                    ) : (
                      <span>Accéder à mon espace</span>
                    )}
                  </button>
                </div>
              </form>
            ) : otpStep === 'email' ? (
              <form onSubmit={handleRequestOtp} className="space-y-3.5">
                <div>
                  <label className="block text-xs font-medium text-slate-200 mb-1">
                    Votre adresse e-mail (Gmail, Yahoo, etc.) <span className="text-[#23c3b1]">*</span>
                  </label>
                  <input
                    type="email"
                    required
                    value={otpEmail}
                    onChange={(e) => setOtpEmail(e.target.value)}
                    placeholder="ex: stephylendaketch@gmail.com"
                    className="w-full px-3.5 py-2.5 rounded-lg bg-white text-slate-900 placeholder-slate-400 text-sm focus:outline-none focus:ring-2 focus:ring-[#23c3b1] transition-all shadow-inner"
                  />
                  <p className="mt-1.5 text-[11px] text-slate-400">
                    Nous vous envoyons un code unique à 6 chiffres pour ouvrir votre espace Coach sans mot de passe.
                  </p>
                </div>

                <button
                  type="submit"
                  disabled={isSendingOtp}
                  className="w-full py-2.5 px-6 bg-[#23c3b1] hover:bg-[#1fb3a2] text-slate-950 font-bold rounded-full shadow-lg transition-all text-sm flex items-center justify-center gap-2 disabled:opacity-60 cursor-pointer"
                >
                  {isSendingOtp ? (
                    <>
                      <Loader2 className="size-4 animate-spin" />
                      <span>Envoi du code...</span>
                    </>
                  ) : (
                    <span>Recevoir mon code à 6 chiffres</span>
                  )}
                </button>
              </form>
            ) : (
              <form onSubmit={handleVerifyOtpLogin} className="space-y-3.5">
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="block text-xs font-medium text-slate-200">
                      Code à 6 chiffres <span className="text-[#23c3b1]">*</span>
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        setOtpStep('email');
                        setError(null);
                      }}
                      className="text-[11px] text-slate-400 hover:text-white cursor-pointer"
                    >
                      Changer d&apos;e-mail
                    </button>
                  </div>
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    required
                    value={otpCode}
                    onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                    placeholder="000000"
                    className="w-full px-3.5 py-2.5 rounded-lg bg-white text-slate-900 placeholder-slate-400 text-center font-mono text-lg font-bold tracking-[0.4em] focus:outline-none focus:ring-2 focus:ring-[#23c3b1] transition-all shadow-inner"
                  />
                </div>

                <button
                  type="submit"
                  disabled={isVerifyingOtp}
                  className="w-full py-2.5 px-6 bg-[#23c3b1] hover:bg-[#1fb3a2] text-slate-950 font-bold rounded-full shadow-lg transition-all text-sm flex items-center justify-center gap-2 disabled:opacity-60 cursor-pointer"
                >
                  {isVerifyingOtp ? (
                    <Loader2 className="size-4 animate-spin" />
                  ) : (
                    <span>Valider et me connecter</span>
                  )}
                </button>

                <div className="text-center">
                  <button
                    type="button"
                    disabled={isSendingOtp}
                    onClick={handleRequestOtp}
                    className="text-[11px] text-slate-300 hover:text-white underline cursor-pointer disabled:opacity-50"
                  >
                    {isSendingOtp ? 'Renvoi en cours...' : 'Renvoyer un nouveau code'}
                  </button>
                </div>
              </form>
            )}

            {/* Séparateur + Connexion Google */}
            <div className="flex items-center gap-3 pt-1">
              <div className="h-px flex-1 bg-slate-700/80" />
              <span className="text-[11px] uppercase tracking-wider text-slate-400 font-semibold">ou</span>
              <div className="h-px flex-1 bg-slate-700/80" />
            </div>

            {googleClientId ? (
              <div className="flex flex-col items-center gap-2">
                {isGoogleLoading && (
                  <div className="text-xs text-slate-300 flex items-center gap-1.5">
                    <Loader2 className="size-3.5 animate-spin text-[#23c3b1]" />
                    <span>Connexion avec Google en cours...</span>
                  </div>
                )}
                <div ref={googleBtnRef} className="w-full flex justify-center min-h-[42px]" />
              </div>
            ) : (
              <button
                type="button"
                onClick={handleGoogleFallbackClick}
                className="w-full py-2.5 px-4 rounded-full bg-white hover:bg-slate-100 text-slate-800 font-semibold text-xs sm:text-sm flex items-center justify-center gap-2.5 shadow-sm transition-colors cursor-pointer"
              >
                <svg className="size-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                  <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
                  <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
                  <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" />
                  <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" />
                </svg>
                <span>Continuer avec Google (Code Gmail)</span>
              </button>
            )}
          </div>

          {/* Équilibreur d'alignement vertical */}
          <div className="hidden lg:block h-8" />
        </section>

        {/* DROITE : Grande Vitrine 3D IML animée */}
        <section className="hidden lg:block lg:col-span-7 relative overflow-hidden bg-[#070d14]">
          <Iml3DShowcaseAnimation />
        </section>
      </main>

      {/* Modal d'authentification e-mail / Inscription */}
      <AuthModal
        isOpen={authModalOpen}
        onClose={() => setAuthModalOpen(false)}
        initialTab="inscription"
      />
    </div>
  );
}
