/**
 * ============================================================================
 * PAGE DE CONNEXION AGENTS & DIRECTION (LoginPage.tsx)
 * ============================================================================
 * - Formulaire e-mail + mot de passe avec validation Zod.
 * - Si un coach saisit son e-mail ici, il est automatiquement redirigé vers `/connexion-coach`.
 * - Pré-réveille le backend Render et précharge le tableau de bord pendant la saisie.
 * - Pour modifier la page d'arrivée après connexion : voir `redirectByRole()`.
 * ============================================================================
 */
import { useState, useEffect, useCallback } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useNavigate, useLocation, Link } from 'react-router-dom';
import { Eye, EyeOff, Loader2, ArrowLeft } from 'lucide-react';
import { useAuth, type User } from './AuthContext';
import Iml3DShowcaseAnimation from './Iml3DShowcaseAnimation';

const schema = z.object({
  email: z.string().trim().email('Adresse e-mail invalide'),
  password: z.string().min(1, 'Mot de passe requis'),
});
type FormValues = z.infer<typeof schema>;

export default function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const prefilledEmail = (location.state as any)?.email || '';

  const [error, setError] = useState<string | null>(null);
  const [showPassword, setShowPassword] = useState(false);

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
    }
  }, [prefilledEmail, setValue]);

  // Pré-réveil du serveur backend et préchargement des modules du tableau de bord pendant la saisie
  useEffect(() => {
    fetch('/api/v1/health', { method: 'GET' }).catch(() => {});
    const t = setTimeout(() => {
      import('../../components/layout/AppLayout').catch(() => {});
      import('../dashboard/DashboardPage').catch(() => {});
    }, 150);
    return () => clearTimeout(t);
  }, []);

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

  const onSubmit = async (v: FormValues) => {
    setError(null);
    try {
      const loggedUser = await login(v.email, v.password);
      redirectByRole(loggedUser);
    } catch (e: any) {
      if (e?.code === 'COACH_OTP_REQUIS' || /connexion-coach/i.test(e?.message || '')) {
        navigate(`/connexion-coach?email=${encodeURIComponent(v.email.trim().toLowerCase())}`);
        return;
      }
      setError(e instanceof Error ? e.message : 'Identifiant ou mot de passe incorrect');
    }
  };

  return (
    <div className="min-h-screen w-full flex flex-col font-sans relative selection:bg-[#f06553] selection:text-white bg-[#1e2a38] overflow-y-auto lg:overflow-hidden lg:h-screen">
      <main className="flex-1 grid lg:grid-cols-12 min-h-screen lg:h-screen overflow-y-auto lg:overflow-hidden">
        {/* GAUCHE : Formulaire de connexion Agent & Direction */}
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

          <div className="max-w-[340px] w-full mx-auto space-y-5 my-auto py-2">
            <div className="text-center space-y-1.5">
              <h1 className="text-2xl font-bold text-white tracking-tight">
                Espace Agents &amp; Direction
              </h1>
              <p className="text-xs text-slate-300 leading-snug max-w-xs mx-auto">
                Connectez-vous avec votre adresse e-mail et votre mot de passe IML Digit.
              </p>
            </div>

            {error && (
              <div className="p-2.5 bg-red-500/15 border border-red-500/30 text-red-200 text-xs rounded-lg text-center leading-relaxed">
                {error}
              </div>
            )}

            <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-200 mb-1">
                  Adresse e-mail <span className="text-[#f06553]">*</span>
                </label>
                <input
                  type="email"
                  autoComplete="username"
                  placeholder="agent@imldigit.com"
                  {...register('email')}
                  className="w-full px-3.5 py-2.5 rounded-lg bg-white text-slate-900 placeholder-slate-400 text-sm focus:outline-none focus:ring-2 focus:ring-[#f06553] transition-all shadow-inner"
                />
                {errors.email && (
                  <p className="mt-1 text-xs text-[#f87d6d]">{errors.email.message}</p>
                )}
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-200 mb-1">
                  Mot de passe <span className="text-[#f06553]">*</span>
                </label>
                <div className="relative">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    placeholder="Mot de passe"
                    {...register('password')}
                    className="w-full px-3.5 py-2.5 pr-10 rounded-lg bg-white text-slate-900 placeholder-slate-400 text-sm focus:outline-none focus:ring-2 focus:ring-[#f06553] transition-all shadow-inner"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-[#f06553] hover:opacity-80 transition-opacity cursor-pointer p-0.5"
                    tabIndex={-1}
                    aria-label="Afficher ou masquer le mot de passe"
                  >
                    {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                  </button>
                </div>
                {errors.password && (
                  <p className="mt-1 text-xs text-[#f87d6d]">{errors.password.message}</p>
                )}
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

            <div className="pt-2 border-t border-slate-700/70 text-center">
              <Link
                to={
                  getValues('email')?.trim()
                    ? `/connexion-coach?email=${encodeURIComponent(getValues('email').trim())}`
                    : '/connexion-coach'
                }
                className="text-xs text-[#23c3b1] hover:underline font-medium"
              >
                Accéder à mon Espace
              </Link>
            </div>
          </div>

          {/* Équilibreur d'alignement vertical */}
          <div className="hidden lg:block h-8" />
        </section>

        {/* DROITE : Grande Vitrine 3D IML animée */}
        <section className="hidden lg:block lg:col-span-7 relative overflow-hidden bg-[#070d14]">
          <Iml3DShowcaseAnimation />
        </section>
      </main>
    </div>
  );
}
