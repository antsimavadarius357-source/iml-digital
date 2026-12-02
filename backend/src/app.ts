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

  // API REST versionnée
  const v1 = express.Router();
  v1.use(csrfGuard);
  v1.use('/health', healthRouter);
  v1.use('/auth', authRouter);
  v1.use('/dashboard', dashboardRouter);
  v1.use('/users', usersRouter);
  v1.use('/beneficiaries', beneficiariesRouter);
  v1.use('/applications', applicationsRouter);
  v1.use('/appointments', appointmentsRouter);
  v1.use('/pathways', pathwaysRouter);
  v1.use('/documents', documentsRouter);
  v1.use('/audit', auditRouter);
  v1.use('/settings', settingsRouter);
  v1.use('/rooms', roomsRouter);
  v1.use('/contacts', contactsRouter);
  v1.use('/visio', visioRouter);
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
