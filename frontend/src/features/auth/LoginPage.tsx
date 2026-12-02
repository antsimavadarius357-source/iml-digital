import { useState, useEffect, useCallback } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { Eye, EyeOff, Lock, Loader2, ArrowLeft, Mail, CheckCircle2, ShieldCheck } from 'lucide-react';
import { useAuth, type User } from './AuthContext';
import Iml3DShowcaseAnimation from './Iml3DShowcaseAnimation';
import { api } from '../../lib/api';

function isInternalNoInboxEmail(email: string): boolean {
  return /@(imldigit\.com|[^@]+\.local)$/i.test(email.trim());
}

export default function LoginPage() {
  const { login, loginWithOtp } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const prefilledEmail = (location.state as any)?.email || '';

  const [error, setError] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);

  // État connexion principale par code e-mail à 6 chiffres
  const [otpEmail, setOtpEmail] = useState<string>(prefilledEmail || '');
  const [otpCode, setOtpCode] = useState<string>('');
  const [otpStep, setOtpStep] = useState<'email' | 'code'>('email');
  const [isSendingOtp, setIsSendingOtp] = useState(false);
  const [isVerifyingOtp, setIsVerifyingOtp] = useState(false);

  // Protection anti-blocage réservée uniquement aux comptes internes @imldigit.com (sans boîte e-mail réelle)
  const [internalPassword, setInternalPassword] = useState<string>('');
  const [showInternalPassword, setShowInternalPassword] = useState(false);
  const [isInternalLoggingIn, setIsInternalLoggingIn] = useState(false);

  const isInternalAccount = isInternalNoInboxEmail(otpEmail);

  useEffect(() => {
    if (prefilledEmail) {
      setOtpEmail(prefilledEmail);
    }
  }, [prefilledEmail]);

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
          : `Un code à 6 chiffres vient d'être envoyé à ${target}. Consultez votre boîte de réception.`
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

  const handleInternalLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    const target = otpEmail.trim().toLowerCase();
    if (!internalPassword) {
      setError('Saisissez le mot de passe du compte interne.');
      return;
    }
    setError(null);
    setInfoMsg(null);
    setIsInternalLoggingIn(true);
    try {
      const loggedUser = await login(target, internalPassword);
      redirectByRole(loggedUser);
    } catch (err: any) {
      setError(err?.message || 'Identifiant ou mot de passe interne incorrect.');
    } finally {
      setIsInternalLoggingIn(false);
    }
  };

  return (
    <div className="min-h-screen w-full flex flex-col font-sans relative selection:bg-[#f06553] selection:text-white bg-[#1e2a38] overflow-y-auto lg:overflow-hidden lg:h-screen">
      <main className="flex-1 grid lg:grid-cols-12 min-h-screen lg:h-screen overflow-y-auto lg:overflow-hidden">
        {/* GAUCHE : Formulaire de connexion sombre (Code e-mail uniquement) */}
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
            <div className="text-center space-y-2">
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-teal-500/15 border border-teal-400/30 text-[#23c3b1] text-[11px] font-semibold">
                <ShieldCheck className="size-3.5 shrink-0" />
                <span>Accès réservé aux comptes enregistrés</span>
              </div>
              <h1 className="text-2xl font-bold text-white tracking-tight">
                Espace Pro &amp; Coachs
              </h1>
              <p className="text-xs text-slate-300 leading-snug max-w-xs mx-auto">
                Connexion sécurisée par code unique à 6 chiffres envoyé par e-mail. Seules les adresses enregistrées sur la plateforme sont autorisées.
              </p>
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

            {otpStep === 'email' ? (
              <form
                onSubmit={isInternalAccount ? handleInternalLogin : handleRequestOtp}
                className="space-y-3.5"
              >
                <div>
                  <label className="block text-xs font-medium text-slate-200 mb-1">
                    Adresse e-mail enregistrée <span className="text-[#23c3b1]">*</span>
                  </label>
                  <div className="relative">
                    <input
                      type="email"
                      required
                      autoComplete="email"
                      value={otpEmail}
                      onChange={(e) => {
                        setOtpEmail(e.target.value);
                        setError(null);
                      }}
                      placeholder="ex: votre.nom@gmail.com"
                      className="w-full px-3.5 py-2.5 pr-10 rounded-lg bg-white text-slate-900 placeholder-slate-400 text-sm focus:outline-none focus:ring-2 focus:ring-[#23c3b1] transition-all shadow-inner"
                    />
                    <Mail className="size-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  </div>
                </div>

                {isInternalAccount ? (
                  <>
                    <div className="p-2.5 rounded-lg bg-amber-500/15 border border-amber-400/30 text-amber-100 text-[11px] leading-relaxed">
                      Compte interne <span className="font-semibold">@imldigit.com</span> (sans boîte de réception) : saisissez votre mot de passe interne pour accéder à votre espace.
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-slate-200 mb-1">
                        Mot de passe interne <span className="text-[#f06553]">*</span>
                      </label>
                      <div className="relative">
                        <input
                          type={showInternalPassword ? 'text' : 'password'}
                          required
                          autoComplete="current-password"
                          value={internalPassword}
                          onChange={(e) => setInternalPassword(e.target.value)}
                          placeholder="Mot de passe du compte interne"
                          className="w-full px-3.5 py-2.5 pr-20 rounded-lg bg-white text-slate-900 placeholder-slate-400 text-sm focus:outline-none focus:ring-2 focus:ring-[#f06553] transition-all shadow-inner"
                        />
                        <div className="absolute right-3 top-1/2 -translate-y-1/2 flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => setShowInternalPassword(!showInternalPassword)}
                            className="text-[#f06553] hover:opacity-80 transition-opacity cursor-pointer p-0.5"
                            tabIndex={-1}
                            aria-label="Afficher ou masquer le mot de passe"
                          >
                            {showInternalPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                          </button>
                          <Lock className="size-4 text-slate-400" />
                        </div>
                      </div>
                    </div>

                    <button
                      type="submit"
                      disabled={isInternalLoggingIn}
                      className="w-full py-2.5 px-6 bg-[#f06553] hover:bg-[#e05341] text-white font-bold rounded-full shadow-lg shadow-[#f06553]/30 transition-all text-sm flex items-center justify-center gap-2 disabled:opacity-60 cursor-pointer"
                    >
                      {isInternalLoggingIn ? (
                        <Loader2 className="size-4 animate-spin" />
                      ) : (
                        <span>Accéder à mon espace</span>
                      )}
                    </button>
                  </>
                ) : (
                  <>
                    <p className="text-[11px] text-slate-400 leading-relaxed">
                      Si votre e-mail est autorisé par la coordination IML Digit, vous recevrez immédiatement un code de connexion à 6 chiffres.
                    </p>

                    <button
                      type="submit"
                      disabled={isSendingOtp}
                      className="w-full py-2.5 px-6 bg-[#23c3b1] hover:bg-[#1fb3a2] text-slate-950 font-bold rounded-full shadow-lg transition-all text-sm flex items-center justify-center gap-2 disabled:opacity-60 cursor-pointer"
                    >
                      {isSendingOtp ? (
                        <>
                          <Loader2 className="size-4 animate-spin" />
                          <span>Vérification et envoi...</span>
                        </>
                      ) : (
                        <span>Recevoir mon code à 6 chiffres</span>
                      )}
                    </button>
                  </>
                )}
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
                        setInfoMsg(null);
                      }}
                      className="text-[11px] text-slate-400 hover:text-white cursor-pointer"
                    >
                      Changer d&apos;e-mail
                    </button>
                  </div>
                  <input
                    type="text"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    autoFocus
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
