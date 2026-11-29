import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import { env } from './config/env.js';
import { getDbConnectionState } from './config/db.js';
import { errorHandler, notFoundHandler } from './middleware/errorMiddleware.js';
import authRoutes from './routes/authRoutes.js';
import dashboardRoutes from './routes/dashboardRoutes.js';
import employeeRoutes from './routes/employeeRoutes.js';
import brandRoutes from './routes/brandRoutes.js';
import processRoutes from './routes/processRoutes.js';
import podRoutes from './routes/podRoutes.js';
import assignmentRoutes from './routes/assignmentRoutes.js';
import workingRuleRoutes from './routes/workingRuleRoutes.js';
import leaveRoutes from './routes/leaveRoutes.js';
import holidayRoutes from './routes/holidayRoutes.js';
import rosterRoutes from './routes/rosterRoutes.js';
import conflictRoutes from './routes/conflictRoutes.js';
import reportRoutes from './routes/reportRoutes.js';

const app = express();

// Trust Render / reverse-proxy headers (required by express-rate-limit behind proxies)
app.set('trust proxy', 1);

// Security headers
app.use(helmet());

// CORS configuration supporting single or comma-separated allowed origins (ignores trailing slashes)
const allowedOrigins = env.CLIENT_URL.split(',').map((origin) =>
  origin.trim().replace(/\/+$/, '')
);
const corsOptions = {
  origin(origin, callback) {
    const normalized = origin ? origin.replace(/\/+$/, '') : origin;
    if (!normalized || allowedOrigins.includes(normalized)) {
      return callback(null, true);
    }
    return callback(new Error(`Origin ${origin} is not allowed by CORS`));
  },
  credentials: true,
  optionsSuccessStatus: 204,
};
app.use(cors(corsOptions));
app.options('*', cors(corsOptions));

// Rate limiting on API routes
const apiLimiter = rateLimit({
  windowMs: env.RATE_LIMIT_WINDOW_MS,
  max: env.RATE_LIMIT_MAX,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    message: 'Too many requests, please try again later.',
  },
});

app.use('/api', apiLimiter);
app.use(express.json({ limit: '2mb' }));
app.use(express.urlencoded({ extended: true }));

// Health check endpoint
app.get('/api/health', (_req, res) => {
  res.status(200).json({
    success: true,
    message: 'Smart Roster API is running',
    data: {
      environment: env.NODE_ENV,
      database: getDbConnectionState(),
      timestamp: new Date().toISOString(),
    },
  });
});

// API Routes
app.use('/api/auth', authRoutes);
app.use('/api/dashboard', dashboardRoutes);
app.use('/api/employees', employeeRoutes);
app.use('/api/brands', brandRoutes);
app.use('/api/processes', processRoutes);
app.use('/api/pods', podRoutes);
app.use('/api/assignments', assignmentRoutes);
app.use('/api/working-rules', workingRuleRoutes);
app.use('/api/leaves', leaveRoutes);
app.use('/api/holidays', holidayRoutes);
app.use('/api/rosters', rosterRoutes);
app.use('/api/conflicts', conflictRoutes);
app.use('/api/reports', reportRoutes);

// 404 & centralized error handling
app.use(notFoundHandler);
app.use(errorHandler);

export default app;
