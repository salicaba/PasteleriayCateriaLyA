// backend/src/modules/reports/reports.routes.js
import { Router } from 'express';
import { getDashboardData, getProductStats } from './reports.controller.js';
import {
  getSavedReports,
  createSavedReport,
  getSavedReportById,
  emailSavedReport,
  deleteSavedReport,
  shareSavedReport,
} from './savedReports.controller.js';
import { verifyToken } from '../../middlewares/auth.middleware.js';
import { authorizeRoles } from '../../middlewares/rbac.middleware.js';

const router = Router();

// Vista pública oficial del reporte guardado (validada por firma HMAC, sin login)
router.get('/saved/:id/share', shareSavedReport);

// Rutas protegidas (solo Administradores)
router.get('/dashboard', verifyToken, authorizeRoles('Administrador'), getDashboardData);
router.get('/product/:productId/stats', verifyToken, authorizeRoles('Administrador'), getProductStats);

// Historial de Reportes Guardados (Cierres)
router.get('/saved', verifyToken, authorizeRoles('Administrador'), getSavedReports);
router.post('/saved', verifyToken, authorizeRoles('Administrador'), createSavedReport);
router.get('/saved/:id', verifyToken, authorizeRoles('Administrador'), getSavedReportById);
router.post('/saved/:id/email', verifyToken, authorizeRoles('Administrador'), emailSavedReport);
router.delete('/saved/:id', verifyToken, authorizeRoles('Administrador'), deleteSavedReport);

export default router;