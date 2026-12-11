/**
 * ============================================================================
 * CONTEXTE D'AUTHENTIFICATION GLOBAL (AuthContext.tsx)
 * ============================================================================
 * Fournit à toute l'application via le hook `useAuth()` :
 * - `user` : profil de l'utilisateur connecté (id, nom, rôle, permissions) ou `null`
 * - `login(email, password)` : connexion classique (Agents, Direction, Admin)
 * - `loginWithOtp(email, code)` : connexion par code à 6 chiffres (Coachs)
 * - `logout()` : déconnexion et nettoyage du cache React Query
 * - `can(permission)` : vérifie si le rôle actuel possède une permission donnée
 * ============================================================================
 */
import { createContext, useContext, type ReactNode } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../../lib/api';

export interface User {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  role: string;
  roleLabel: string;
  mustChangePassword: boolean;
  permissions: string[];
}

interface AuthState {
  user: User | null;
  isLoading: boolean;
  login: (email: string, password: string) => Promise<User>;
  loginWithOtp: (email: string, code: string) => Promise<User>;
  logout: () => Promise<void>;
  can: (permission: string) => boolean;
}

const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const qc = useQueryClient();

  // Ne pas déclencher /auth/me sur la page d'accueil ou les pages publiques sauf si l'utilisateur s'est déjà connecté
  // (Évite l'erreur 401 Unauthorized dans la console du navigateur lors des audits de performance/Lighthouse)
  const isPublicLanding = typeof window !== 'undefined' && (
    window.location.pathname === '/' ||
    window.location.pathname === '/candidater' ||
    window.location.pathname === '/suivi-candidature' ||
    window.location.pathname === '/salle' ||
    window.location.pathname === '/contact' ||
    window.location.pathname.startsWith('/solutions/') ||
    window.location.pathname === '/fonctionnalites' ||
    window.location.pathname === '/outils-gratuits' ||
    window.location.pathname === '/modeles' ||
    window.location.pathname === '/guides'
  );
  const hasSavedSession = typeof window !== 'undefined' && localStorage.getItem('iml_logged_in') === 'true';
  const shouldCheckAuth = !isPublicLanding || hasSavedSession;

  const me = useQuery({
    queryKey: ['me'],
    enabled: shouldCheckAuth,
    retry: false,
    staleTime: 60_000,
    queryFn: async () => {
      try {
        return (await api<{ user: User }>('/auth/me')).user;
      } catch {
        // En visite publique ou si session expirée, considérer comme invité
        if (typeof window !== 'undefined') localStorage.removeItem('iml_logged_in');
        return null;
      }
    },
  });

  const loginMutation = useMutation({
    mutationFn: (v: { email: string; password: string }) => api<{ user: User }>('/auth/login', { method: 'POST', body: v }),
    onSuccess: (data) => {
      if (typeof window !== 'undefined') localStorage.setItem('iml_logged_in', 'true');
      qc.setQueryData(['me'], data.user);
    },
  });

  const otpLoginMutation = useMutation({
    mutationFn: (v: { email: string; code: string }) => api<{ user: User }>('/auth/login-otp', { method: 'POST', body: v }),
    onSuccess: (data) => {
      if (typeof window !== 'undefined') localStorage.setItem('iml_logged_in', 'true');
      qc.setQueryData(['me'], data.user);
    },
  });

  const logoutMutation = useMutation({
    mutationFn: () => api<void>('/auth/logout', { method: 'POST' }),
    onSettled: () => {
      if (typeof window !== 'undefined') localStorage.removeItem('iml_logged_in');
      qc.setQueryData(['me'], null);
      qc.removeQueries({ predicate: (q) => q.queryKey[0] !== 'me' });
    },
  });

  const user = me.data ?? null;

  const value: AuthState = {
    user,
    isLoading: me.isLoading,
    login: async (email, password) => {
      const res = await loginMutation.mutateAsync({ email, password });
      return res.user;
    },
    loginWithOtp: async (email, code) => {
      const res = await otpLoginMutation.mutateAsync({ email, code });
      return res.user;
    },
    logout: async () => void (await logoutMutation.mutateAsync()),
    can: (p) => !!user?.permissions.includes(p),
  };
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth doit être utilisé dans AuthProvider');
  return ctx;
}
