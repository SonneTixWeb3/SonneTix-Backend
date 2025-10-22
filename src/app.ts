import express, { Application, Request, Response, NextFunction } from 'express';
import cors from 'cors';
import helmet from 'helmet';
import config from './config';
import authRoutes from './routes/auth.routes';
import eventsRoutes from './routes/events.routes';
import vaultsRoutes from './routes/vaults.routes';
import ticketsRoutes from './routes/tickets.routes';
import scannerRoutes from './routes/scanner.routes';
import investmentsRoutes from './routes/investments.routes';

const app: Application = express();

// ========== Middleware ==========

// Security
app.use(helmet());

// CORS
app.use(cors({
  origin: process.env.NODE_ENV === 'production'
    ? ['https://your-frontend-domain.com']
    : '*',
  credentials: true,
}));

// Body parsing
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Request logging
app.use((req: Request, _res: Response, next: NextFunction) => {
  console.log(`${new Date().toISOString()} - ${req.method} ${req.path}`);
  next();
});

// ========== Routes ==========

// Health check
app.get('/health', (_req: Request, res: Response) => {
  res.status(200).json({
    status: 'ok',
    timestamp: new Date().toISOString(),
    environment: config.nodeEnv,
  });
});

// API Routes
app.use(`/api/${config.apiVersion}/auth`, authRoutes);
app.use(`/api/${config.apiVersion}/events`, eventsRoutes);
app.use(`/api/${config.apiVersion}/vaults`, vaultsRoutes);
app.use(`/api/${config.apiVersion}/tickets`, ticketsRoutes);
app.use(`/api/${config.apiVersion}/scan`, scannerRoutes);
app.use(`/api/${config.apiVersion}/investments`, investmentsRoutes);

// 404 Handler
app.use((req: Request, res: Response) => {
  res.status(404).json({
    error: 'Not Found',
    message: `Route ${req.method} ${req.path} not found`,
  });
});

// Error Handler
app.use((err: Error, _req: Request, res: Response, _next: NextFunction) => {
  console.error('Error:', err);
  res.status(500).json({
    error: 'Internal Server Error',
    message: config.nodeEnv === 'development' ? err.message : 'Something went wrong',
  });
});

export default app;
