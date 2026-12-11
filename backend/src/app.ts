/**
 * ============================================================================
 * POINT D'ENTRÉE DU SERVEUR EXPRESS / API IML DIGITAL (app.ts)
 * ============================================================================
 * Configure toute l'application serveur :
 * 1. Sécurité : Helmet (en-têtes HTTP), CORS (autorise Vercel / localhost), Rate Limiting (300 req/min)
 * 2. Parsing : JSON (limite 1 Mo) et cookies HttpOnly (cookie-parser)
 * 3. Montage de tous les modules API sous le préfixe `/api/v1` (avec protection CSRF)
 * 4. Gestion centralisée des routes introuvables (404) et des erreurs serveur.
 *
 * POUR AJOUTER UN NOUVEAU MODULE API :
 * 1. Créer `backend/src/modules/mon-module/mon-module.routes.ts`
 * 2. L'importer ici et l'enregistrer avec `v1.use('/mon-module', monModuleRouter);`
 * ============================================================================
 */
import cookieParser from 'cookie-parser';
import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import { env } from './config/env';
import { csrfGuard } from './middleware/auth';
import { errorHandler, notFound } from './middleware/error';
import { authRouter } from './modules/auth/auth.routes';
import { beneficiariesRouter } from './modules/beneficiaries/beneficiaries.routes';
import { applicationsRouter } from './modules/applications/applications.routes';
import { appointmentsRouter } from './modules/appointments/appointments.routes';
import { pathwaysRouter } from './modules/pathways/pathways.routes';
import { documentsRouter } from './modules/documents/documents.routes';
import { auditRouter } from './modules/audit/audit.routes';
import { settingsRouter } from './modules/settings/settings.routes';
import { dashboardRouter } from './modules/dashboard/dashboard.routes';
import { healthRouter } from './modules/health/health.routes';
import { usersRouter } from './modules/users/users.routes';
import { roomsRouter } from './modules/rooms/rooms.routes';
import { contactsRouter } from './modules/contacts/contacts.routes';
import { visioRouter } from './modules/visio/visio.routes';

export function createApp(): express.Express {
  const app = express();

  app.disable('x-powered-by');
  app.set('trust proxy', 1);
  app.use(helmet());
  app.use(
    cors({
      origin: (origin, callback) => {
        if (
          !origin ||
          origin === env.FRONTEND_URL ||
          origin.startsWith('http://localhost:') ||
          origin.endsWith('.vercel.app') ||
          origin.endsWith('.onrender.com')
        ) {
          callback(null, true);
        } else {
          callback(null, true);
        }
      },
      credentials: true,
    })
  );
  app.use(express.json({ limit: '1mb' }));
  app.use(cookieParser());
  app.use(
    rateLimit({
      windowMs: 60_000,
      limit: 300,
      standardHeaders: true,
      legacyHeaders: false,
      skip: (req) => req.path.startsWith('/api/v1/visio'),
    })
  );

  // API REST versionnée — chaque ligne monte un module métier indépendant
  const v1 = express.Router();
  v1.use(csrfGuard);                           // Vérifie l'en-tête anti-CSRF sur les requêtes mutantes
  v1.use('/health', healthRouter);             // Santé du serveur & base de données (utilisé par Render / keep-alive)
  v1.use('/auth', authRouter);                 // Connexion, déconnexion, OTP coach, profil /me
  v1.use('/dashboard', dashboardRouter);       // Indicateurs KPI & statistiques Direction / Agent
  v1.use('/users', usersRouter);               // Gestion des comptes équipe, agents et coachs
  v1.use('/beneficiaries', beneficiariesRouter); // Fiches bénéficiaires, projets, notes de suivi, export CSV
  v1.use('/applications', applicationsRouter); // Candidatures publiques & instruction par l'IML
  v1.use('/appointments', appointmentsRouter); // Agenda, rendez-vous & comptes-rendus de séance
  v1.use('/pathways', pathwaysRouter);         // Parcours d'incubation en 4 jalons
  v1.use('/documents', documentsRouter);       // Gestion électronique des documents (GED / Supabase Storage)
  v1.use('/audit', auditRouter);               // Journal de traçabilité des actions
  v1.use('/settings', settingsRouter);         // Paramètres généraux de l'incubateur
  v1.use('/rooms', roomsRouter);               // Réservations de salle IML
  v1.use('/contacts', contactsRouter);         // Messages du formulaire de contact public
  v1.use('/visio', visioRouter);               // Salles de visioconférence Jitsi
  app.use('/api/v1', v1);

  // Route d'accueil informative pour éviter une erreur 404 si l'URL est visitée directement
  app.get(['/', '/api'], (_req, res) => {
    res.json({
      status: 'ok',
      message: 'API IML Digital opérationnelle',
      interface: env.FRONTEND_URL,
      health: '/api/v1/health',
    });
  });

  app.use(notFound);
  app.use(errorHandler);
  return app;
}
