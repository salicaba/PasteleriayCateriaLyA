// backend/src/modules/cash/cash.routes.js
import { Router } from 'express';
import {
  getTransactions,
  cancelTransaction,
  restoreTransaction,
  registerManualTransaction,
  getFinancialSummary
} from './cash.controller.js';
import {
  getCurrentShift,
  openShift,
  startCloseShift,
  saveDraftCount,
  cancelCloseShift,
  closeShift,
  printShiftTicket,
  emailShiftReport,
  getShiftsHistory,
  getShiftAuditDetail,
  shareShiftTicket
} from './shift.controller.js';
import { verifyToken } from '../../middlewares/auth.middleware.js';
import { authorizeRoles } from '../../middlewares/rbac.middleware.js';

const router = Router();

// Comprobante digital oficial del corte (verificación inmutable firmada por HMAC, sin login)
router.get('/shifts/:id/share', shareShiftTicket);

router.use(verifyToken);

// Turnos y Corte de Caja
router.get('/shifts/current', getCurrentShift);
router.post('/shifts/open', openShift);
router.post('/shifts/:id/start-close', startCloseShift);
router.patch('/shifts/:id/draft-count', saveDraftCount);
router.post('/shifts/:id/cancel-close', cancelCloseShift);
router.post('/shifts/:id/close', closeShift);
router.post('/shifts/:id/print', printShiftTicket);
router.post('/shifts/:id/email', emailShiftReport);
router.get('/shifts', authorizeRoles('Administrador'), getShiftsHistory);
router.get('/shifts/:id', authorizeRoles('Administrador'), getShiftAuditDetail);

// Movimientos y Resumen Financiero
router.get('/', getTransactions);
router.get('/summary', getFinancialSummary);
router.post('/manual', registerManualTransaction);
router.post('/:id/cancel', cancelTransaction);
router.post('/:id/restore', restoreTransaction);

export default router;