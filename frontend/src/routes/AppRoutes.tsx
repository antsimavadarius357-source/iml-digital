/**
 * ============================================================================
 * CARTE DES ROUTES DE L'APPLICATION IML DIGITAL (AppRoutes.tsx)
 * ============================================================================
 * Ce fichier définit toutes les URLs du site et de l'espace connecté :
 * - Pages publiques (vitrine, candidature, suivi, salle, contact) : sous <PublicLayout />
 * - Pages de connexion : /connexion (Agents & Direction) et /connexion-coach (Coachs par OTP)
 * - Espace connecté sécurisé : sous <Protected /> (nécessite une session active)
 *
 * POUR AJOUTER UNE NOUVELLE PAGE :
 * 1. Importer le composant en lazyWithRetry(...) ci-dessous.
 * 2. Ajouter une balise <Route path="..." element={<MaPage />} /> dans la bonne section.
 * ============================================================================
 */
import { Loader2 } from 'lucide-react';
import { Suspense } from 'react';
import { Navigate, Route, Routes, Link, useLocation } from 'react-router-dom';
import type { ReactNode } from 'react';
import PublicLayout from '../components/layout/PublicLayout';
import { useAuth } from '../features/auth/AuthContext';
import LandingPage from '../features/public/LandingPage';
import LoginPage from '../features/auth/LoginPage';
import CoachLoginPage from '../features/auth/CoachLoginPage';
import { lazyWithRetry } from '../lib/chunkRecovery';

// Lazy loading des pages et de l'espace connecté avec récupération automatique en cas de nouveau déploiement
const AppLayout = lazyWithRetry(() => import('../components/layout/AppLayout'));
const ChangePasswordPage = lazyWithRetry(() => import('../features/auth/ChangePasswordPage'));
const DashboardPage = lazyWithRetry(() => import('../features/dashboard/DashboardPage'));
const DirectorDashboardPage = lazyWithRetry(() => import('../features/director/DirectorDashboardPage'));
const BeneficiariesPage = lazyWithRetry(() => import('../features/beneficiaries/BeneficiariesPage'));
const BeneficiaryFormPage = lazyWithRetry(() => import('../features/beneficiaries/BeneficiaryFormPage'));
const BeneficiaryDetailPage = lazyWithRetry(() => import('../features/beneficiaries/BeneficiaryDetailPage'));
const BeneficiaryEditPage = lazyWithRetry(() => import('../features/beneficiaries/BeneficiaryEditPage'));
const ApplicationsPage = lazyWithRetry(() => import('../features/applications/ApplicationsPage'));
const ApplicationDetailPage = lazyWithRetry(() => import('../features/applications/ApplicationDetailPage'));
const AppointmentsPage = lazyWithRetry(() => import('../features/appointments/AppointmentsPage'));
const DocumentsPage = lazyWithRetry(() => import('../features/documents/DocumentsPage'));
const UsersPage = lazyWithRetry(() => import('../features/users/UsersPage'));
const CoachesPage = lazyWithRetry(() => import('../features/coaches/CoachesPage'));
const CoachDetailPage = lazyWithRetry(() => import('../features/coaches/CoachDetailPage'));
const GroupsPage = lazyWithRetry(() => import('../features/groups/GroupsPage'));
const ContactsPage = lazyWithRetry(() => import('../features/contacts/ContactsPage'));
const CoachMessagesPage = lazyWithRetry(() => import('../features/messages/CoachMessagesPage'));
const FollowUpNotesPage = lazyWithRetry(() => import('../features/notes/FollowUpNotesPage'));

// Pages publiques secondaires
const OffresPage = lazyWithRetry(() => import('../features/public/OffresPage'));
const TarifsPage = lazyWithRetry(() => import('../features/public/TarifsPage'));
const OutilsGratuitsPage = lazyWithRetry(() => import('../features/public/OutilsGratuitsPage'));
const ComparatifsPage = lazyWithRetry(() => import('../features/public/ComparatifsPage'));
const GuidesPage = lazyWithRetry(() => import('../features/public/GuidesPage'));
const ModelesPage = lazyWithRetry(() => import('../features/public/ModelesPage'));
const WebinairesPage = lazyWithRetry(() => import('../features/public/WebinairesPage'));
const SolutionsDetailPage = lazyWithRetry(() => import('../features/public/SolutionsDetailPage'));
const FonctionnalitesPage = lazyWithRetry(() => import('../features/public/FonctionnalitesPage'));
const ContactPage = lazyWithRetry(() => import('../features/public/ContactPage'));
const PublicApplicationPage = lazyWithRetry(() => import('../features/public/PublicApplicationPage'));
const SuiviCandidaturePage = lazyWithRetry(() => import('../features/public/SuiviCandidaturePage'));
const PublicCertificatePage = lazyWithRetry(() => import('../features/public/PublicCertificatePage'));
const SallePage = lazyWithRetry(() => import('../features/public/SallePage'));
const VisioRoomPage = lazyWithRetry(() => import('../features/visio/VisioRoomPage'));

const PageLoader = () => (
  <div className="min-h-[50vh] flex items-center justify-center">
    <Loader2 className="size-8 animate-spin text-[#23c3b1]" />
  </div>
);

/**
 * Garde d'authentification : vérifie si l'utilisateur est connecté avant d'afficher l'espace interne.
 * Si non connecté -> redirection automatique vers /connexion.
 * Si mot de passe provisoire -> redirection vers l'écran de changement de mot de passe.
 */
function Protected() {
  const { user, isLoading } = useAuth();
  if (isLoading) {
    return <div className="min-h-screen grid place-items-center"><Loader2 className="size-6 animate-spin text-iml-500" /></div>;
  }
  if (!user) return <Navigate to="/connexion" replace />;
  if (user.mustChangePassword) return <ChangePasswordPage />;
  return <AppLayout />;
}

/** Garde d'interface uniquement : la sécurité réelle est appliquée par le backend. */
function RequirePermission({ permission, children }: { permission: string; children: ReactNode }) {
  const { can, user } = useAuth();
  if (user?.role === 'DIRECTION' && permission === 'applications:review') {
    return <>{children}</>;
  }
  if (user?.role === 'COACH' && permission === 'applications:review') {
    return <Navigate to="/beneficiaires" replace />;
  }
  if (!can(permission)) {
    return (
      <div className="bg-white rounded-xl border border-slate-200 p-8 max-w-lg mx-auto text-center my-12 shadow-sm">
        <div className="size-12 rounded-full bg-amber-50 text-amber-600 flex items-center justify-center mx-auto mb-3 font-bold text-lg">!</div>
        <h2 className="text-lg font-bold text-slate-800 mb-1">Accès réservé</h2>
        <p className="text-sm text-slate-600 mb-4">Votre rôle actuel n'a pas la permission requise ({permission}) pour consulter ce module.</p>
        <Link to="/tableau-de-bord" className="px-4 py-2 rounded-lg bg-[#23c3b1] text-white text-xs font-semibold hover:bg-[#1fb3a2] transition-colors inline-block">
          Retour au tableau de bord
        </Link>
      </div>
    );
  }
  return <>{children}</>;
}

function DashboardRedirect() {
  const location = useLocation();
  return <Navigate to={`/tableau-de-bord${location.search}`} replace />;
}

export default function AppRoutes() {
  return (
    <Suspense fallback={<PageLoader />}>
      <Routes>
        <Route path="/dashboard" element={<DashboardRedirect />} />
        <Route element={<PublicLayout />}>
          <Route path="/" element={<LandingPage />} />
          <Route path="/candidater" element={<PublicApplicationPage />} />
          <Route path="/suivi-candidature" element={<SuiviCandidaturePage />} />
          <Route path="/suivi" element={<SuiviCandidaturePage />} />
          <Route path="/certificat/:id?" element={<PublicCertificatePage />} />
          <Route path="/attestation/:id?" element={<PublicCertificatePage />} />
          <Route path="/offres" element={<OffresPage />} />
          <Route path="/tarifs" element={<TarifsPage />} />
          <Route path="/ressources/outils" element={<OutilsGratuitsPage />} />
          <Route path="/ressources/comparatifs" element={<ComparatifsPage />} />
          <Route path="/ressources/guides" element={<GuidesPage />} />
          <Route path="/ressources/modeles" element={<ModelesPage />} />
          <Route path="/ressources/webinaires" element={<WebinairesPage />} />
          <Route path="/solutions/:slug" element={<SolutionsDetailPage />} />
          <Route path="/fonctionnalites" element={<FonctionnalitesPage />} />
          <Route path="/salle" element={<SallePage />} />
          <Route path="/espaces" element={<SallePage />} />
          <Route path="/contact" element={<ContactPage />} />
        </Route>
        <Route path="/connexion" element={<LoginPage />} />
        <Route path="/connexion-coach" element={<CoachLoginPage />} />
        <Route path="/visio/:roomId" element={<VisioRoomPage />} />
        
        <Route element={<Protected />}>
          <Route path="tableau-de-bord" element={<DashboardPage />} />
          <Route path="dashboard" element={<DashboardRedirect />} />
          
          {/* Cockpit Direction & Statistiques Stratégiques */}
          <Route path="direction" element={<DirectorDashboardPage />} />
          <Route path="pilotage" element={<DirectorDashboardPage />} />
          <Route path="statistiques" element={<DirectorDashboardPage />} />

          {/* Organisation */}
          <Route path="beneficiaires">
            <Route index element={<RequirePermission permission="beneficiaries:read"><BeneficiariesPage /></RequirePermission>} />
            <Route path="nouveau" element={<RequirePermission permission="beneficiaries:write"><BeneficiaryFormPage /></RequirePermission>} />
            <Route path=":id" element={<RequirePermission permission="beneficiaries:read"><BeneficiaryDetailPage /></RequirePermission>} />
            <Route path=":id/modifier" element={<RequirePermission permission="beneficiaries:write"><BeneficiaryEditPage /></RequirePermission>} />
          </Route>
          <Route path="groupes" element={<RequirePermission permission="beneficiaries:read"><GroupsPage /></RequirePermission>} />
          <Route path="contacts" element={<RequirePermission permission="beneficiaries:read"><ContactsPage /></RequirePermission>} />
          <Route path="equipe" element={<UsersPage />} />
          <Route path="equipe/:id" element={<CoachDetailPage />} />
          <Route path="coachs" element={<CoachesPage />} />
          <Route path="coachs/:id" element={<CoachDetailPage />} />
          <Route path="messages" element={<CoachMessagesPage />} />
          <Route path="organisation" element={<Navigate to="/beneficiaires" replace />} />
          <Route path="organisations" element={<Navigate to="/beneficiaires" replace />} />

          {/* Candidatures */}
          <Route path="candidatures">
            <Route index element={<RequirePermission permission="applications:review"><ApplicationsPage /></RequirePermission>} />
            <Route path=":id" element={<RequirePermission permission="applications:review"><ApplicationDetailPage /></RequirePermission>} />
          </Route>

          {/* Accompagnement & Rendez-vous & Prestations */}
          <Route path="agendas" element={<RequirePermission permission="appointments:manage"><AppointmentsPage /></RequirePermission>} />
          <Route path="rendez-vous" element={<RequirePermission permission="appointments:manage"><AppointmentsPage /></RequirePermission>} />
          <Route path="prestations" element={<Navigate to="/rendez-vous" replace />} />
          <Route path="notes-suivi" element={<FollowUpNotesPage />} />

          {/* Redirection parcours & jalons */}
          <Route path="parcours" element={<Navigate to="/candidatures" replace />} />
          <Route path="parcours/*" element={<Navigate to="/candidatures" replace />} />
          <Route path="validation-etapes" element={<Navigate to="/beneficiaires" replace />} />

          {/* Documents */}
          <Route path="documents" element={<DocumentsPage />} />
          <Route path="audit" element={<Navigate to="/tableau-de-bord" replace />} />
          <Route path="parametres" element={<Navigate to="/tableau-de-bord" replace />} />
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Suspense>
  );
}
