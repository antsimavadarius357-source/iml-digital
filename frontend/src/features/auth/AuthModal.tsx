import { useState, useRef, useEffect } from 'react';
import { X, ArrowRight, CheckCircle2, Loader2, ShieldCheck } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { useNavigate } from 'react-router-dom';
import { api } from '../../lib/api';
import { useAuth, type User } from './AuthContext';

export interface AuthModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialTab?: 'inscription' | 'connexion';
}

export function openAuthModal(tab: 'inscription' | 'connexion' = 'inscription') {
  window.dispatchEvent(new CustomEvent('open-auth-modal', { detail: { tab } }));
}

export default function AuthModal({ isOpen, onClose }: AuthModalProps) {
  const navigate = useNavigate();
  const { loginWithOtp } = useAuth();
  const [step, setStep] = useState<'form' | 'verify'>('form');
  const [email, setEmail] = useState('');
  const [otp, setOtp] = useState(['', '', '', '', '', '']);
  const [countdown, setCountdown] = useState(40);
  const [isSending, setIsSending] = useState(false);
  const [isVerifying, setIsVerifying] = useState(false);
  const [isVerified, setIsVerified] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const inputRefs = useRef<(HTMLInputElement | null)[]>([]);

  useEffect(() => {
    if (isOpen) {
      setStep('form');
      setOtp(['', '', '', '', '', '']);
      setIsSending(false);
      setIsVerifying(false);
      setIsVerified(false);
      setErrorMessage(null);
    }
  }, [isOpen]);

  useEffect(() => {
    let timer: ReturnType<typeof setInterval>;
    if (step === 'verify' && countdown > 0) {
      timer = setInterval(() => {
        setCountdown((prev) => prev - 1);
      }, 1000);
    }
    return () => clearInterval(timer);
  }, [step, countdown]);

  const redirectByRole = (loggedUser: User) => {
    if (loggedUser?.role === 'COACH') {
      navigate('/tableau-de-bord?vue=coach');
    } else if (loggedUser?.role === 'AGENT') {
      navigate('/tableau-de-bord?vue=agent');
    } else {
      navigate('/tableau-de-bord?vue=direction');
    }
  };

  const handleSubmitEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    const target = email.trim().toLowerCase();
    if (!target || !target.includes('@')) return;

    if (/@(imldigit\.com|[^@]+\.local)$/i.test(target)) {
      onClose();
      navigate('/connexion', { state: { email: target } });
      return;
    }

    setIsSending(true);
    setErrorMessage(null);

    try {
      await api<{ success: boolean; simulated?: boolean; message?: string }>('/auth/request-login-otp', {
        method: 'POST',
        body: { email: target },
      });
      setCountdown(40);
      setStep('verify');
      setOtp(['', '', '', '', '', '']);
      setTimeout(() => {
        inputRefs.current[0]?.focus();
      }, 200);
    } catch (err: any) {
      setErrorMessage(
        err?.message || "Accès refusé : cette adresse e-mail n'est pas enregistrée sur la plateforme IML Digit."
      );
    } finally {
      setIsSending(false);
    }
  };

  const handleOtpChange = (index: number, value: string) => {
    if (!/^[0-9]?$/.test(value)) return;
    const newOtp = [...otp];
    newOtp[index] = value;
    setOtp(newOtp);

    if (value && index < 5) {
      inputRefs.current[index + 1]?.focus();
    }

    if (newOtp.every((digit) => digit !== '')) {
      handleCompleteVerification(newOtp.join(''));
    }
  };

  const handleOtpKeyDown = (index: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Backspace' && !otp[index] && index > 0) {
      inputRefs.current[index - 1]?.focus();
    }
  };

  const handleOtpPaste = (e: React.ClipboardEvent) => {
    e.preventDefault();
    const pasted = e.clipboardData.getData('text').trim();
    if (/^\d{6}$/.test(pasted)) {
      const digits = pasted.split('');
      setOtp(digits);
      inputRefs.current[5]?.focus();
      handleCompleteVerification(pasted);
    }
  };

  const handleCompleteVerification = async (code: string) => {
    setIsVerifying(true);
    setErrorMessage(null);
    try {
      const loggedUser = await loginWithOtp(email.trim().toLowerCase(), code);
      setIsVerifying(false);
      setIsVerified(true);
      setTimeout(() => {
        onClose();
        redirectByRole(loggedUser);
      }, 600);
    } catch (err: any) {
      setIsVerifying(false);
      setErrorMessage(err?.message || 'Code de vérification incorrect ou expiré.');
    }
  };

  const handleResend = async () => {
    if (countdown === 0) {
      setCountdown(40);
      setOtp(['', '', '', '', '', '']);
      setErrorMessage(null);
      try {
        await api('/auth/request-login-otp', {
          method: 'POST',
          body: { email: email.trim().toLowerCase() },
        });
      } catch (err: any) {
        setErrorMessage(err?.message || "Impossible de renvoyer le code.");
      }
      inputRefs.current[0]?.focus();
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm">
      <div className="fixed inset-0" onClick={onClose} />

      <AnimatePresence mode="wait">
        {step === 'form' ? (
          <motion.div
            key="step-form"
            initial={{ opacity: 0, scale: 0.96, y: 15 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: -15 }}
            transition={{ duration: 0.25 }}
            className="bg-white rounded-3xl p-7 sm:p-10 max-w-[460px] w-full shadow-2xl border border-slate-100 relative z-10 font-sans"
          >
            <button
              onClick={onClose}
              className="absolute top-5 right-5 size-9 rounded-full bg-slate-100 text-slate-400 hover:text-slate-700 hover:bg-slate-200 flex items-center justify-center transition-colors"
              aria-label="Fermer"
            >
              <X className="size-4" />
            </button>

            <div className="text-center mb-6">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-teal-50 text-teal-700 text-[11px] font-bold uppercase tracking-wider mb-2">
                <ShieldCheck className="size-3.5" />
                Accès sécurisé par code e-mail
              </span>
              <h2 className="text-2xl sm:text-[1.75rem] font-black text-slate-900 tracking-tight">
                Connexion Espace Coach
              </h2>
              <p className="text-xs sm:text-sm text-slate-500 mt-1.5 leading-relaxed">
                Réservé uniquement aux coachs enregistrés sur la plateforme.
              </p>
            </div>

            {errorMessage && (
              <div className="mb-4 p-3 bg-red-50 border border-red-200 text-red-700 text-xs rounded-xl text-center leading-relaxed">
                {errorMessage}
              </div>
            )}

            <form onSubmit={handleSubmitEmail} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Adresse e-mail enregistrée <span className="text-[#f06553]">*</span>
                </label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    setErrorMessage(null);
                  }}
                  placeholder="ex: votre.nom@gmail.com"
                  required
                  autoFocus
                  className="w-full px-4 py-3 rounded-xl border border-slate-200 text-slate-900 placeholder-slate-400 text-sm focus:outline-none focus:border-[#23c3b1] focus:ring-1 focus:ring-[#23c3b1] transition-colors shadow-inner"
                />
              </div>

              <button
                type="submit"
                disabled={isSending}
                className="w-full py-3.5 bg-[#23c3b1] hover:bg-[#1fb3a2] text-slate-950 font-bold rounded-xl shadow-lg transition-all flex items-center justify-center gap-2 text-sm mt-2 cursor-pointer disabled:opacity-60"
              >
                {isSending ? (
                  <>
                    <Loader2 className="size-4 animate-spin" />
                    Vérification et envoi du code...
                  </>
                ) : (
                  <>
                    Recevoir mon code à 6 chiffres
                    <ArrowRight className="size-4" />
                  </>
                )}
              </button>

              <div className="pt-2 text-center">
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    navigate('/connexion');
                  }}
                  className="text-xs text-slate-500 hover:text-[#f06553] font-medium underline cursor-pointer"
                >
                  Agent ou Direction ? Connexion avec mot de passe →
                </button>
              </div>
            </form>
          </motion.div>
        ) : (
          <motion.div
            key="step-verify"
            initial={{ opacity: 0, scale: 0.96, y: 15 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: -15 }}
            transition={{ duration: 0.25 }}
            className="bg-[#1c2128] text-white rounded-3xl p-7 sm:p-10 max-w-[480px] w-full shadow-2xl border border-slate-800 relative z-10 font-sans"
          >
            <button
              onClick={onClose}
              className="absolute top-5 right-5 size-9 rounded-full bg-slate-800 text-slate-400 hover:text-white hover:bg-slate-700 flex items-center justify-center transition-colors"
              aria-label="Fermer"
            >
              <X className="size-4" />
            </button>

            <div className="text-center mb-6">
              <h2 className="text-2xl sm:text-[1.85rem] font-bold text-white tracking-tight">
                Vérifiez votre e-mail
              </h2>
              <p className="text-sm text-slate-400 mt-2 leading-relaxed">
                Saisissez le code à 6 chiffres envoyé à votre adresse e-mail enregistrée.
              </p>
            </div>

            <div className="text-center mb-5">
              <span className="text-xs text-slate-400 block mb-0.5">Envoyé à</span>
              <span className="text-sm font-semibold text-white tracking-wide">{email}</span>
            </div>

            <div className="flex items-center justify-center gap-2.5 sm:gap-3 my-6" onPaste={handleOtpPaste}>
              {otp.map((digit, index) => (
                <input
                  key={index}
                  ref={(el) => {
                    inputRefs.current[index] = el;
                  }}
                  type="text"
                  inputMode="numeric"
                  maxLength={1}
                  value={digit}
                  onChange={(e) => handleOtpChange(index, e.target.value)}
                  onKeyDown={(e) => handleOtpKeyDown(index, e)}
                  disabled={isVerifying || isVerified}
                  className="size-11 sm:size-14 rounded-2xl bg-[#282f3a]/80 border border-[#3a4352] text-center text-xl sm:text-2xl font-black text-white focus:outline-none focus:border-[#23c3b1] focus:ring-2 focus:ring-[#23c3b1]/30 transition-all disabled:opacity-50"
                />
              ))}
            </div>

            {isVerifying && (
              <div className="flex items-center justify-center gap-2 text-xs text-[#23c3b1] font-semibold my-2">
                <Loader2 className="size-4 animate-spin" />
                Vérification du code en cours...
              </div>
            )}

            {isVerified && (
              <div className="flex items-center justify-center gap-2 text-xs text-emerald-400 font-semibold my-2">
                <CheckCircle2 className="size-4" />
                Code validé ! Ouverture de votre espace...
              </div>
            )}

            {errorMessage && (
              <div className="p-2.5 bg-red-500/15 border border-red-500/30 text-red-300 text-xs rounded-xl text-center my-2">
                {errorMessage}
              </div>
            )}

            <div className="flex items-center justify-between text-xs sm:text-sm font-medium mt-3 mb-2">
              <button
                type="button"
                onClick={() => {
                  setStep('form');
                  setErrorMessage(null);
                }}
                className="text-[#23c3b1] hover:underline cursor-pointer"
              >
                Modifier l&apos;e-mail
              </button>

              <button
                type="button"
                onClick={handleResend}
                disabled={countdown > 0}
                className={`${
                  countdown > 0
                    ? 'text-slate-400 cursor-default'
                    : 'text-slate-200 hover:text-white underline cursor-pointer'
                }`}
              >
                {countdown > 0 ? `Renvoyer dans ${countdown}s` : 'Renvoyer le code'}
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
