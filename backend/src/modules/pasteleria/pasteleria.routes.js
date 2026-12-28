// backend/src/modules/pasteleria/pasteleria.routes.js
import { Router } from 'express';
import { 
  getPedidos, 
  getPedidoById,
  createPedido, 
  createLoteVitrina,          // 🔥 NUEVO: Crear lote de pedidos adelantados (Vitrina)
  cancelarSobrantesVitrina,   // 🔥 NUEVO: Cancelación en bloque de sobrantes sin abono
  marcarEtiquetasImpresas,    // 🔥 NUEVO: Marcar etiquetas como impresas
  marcarComprobanteEnviado,   // 🔥 NUEVO: Marcar primer envío de comprobante por WhatsApp
  addAbono, 
  updateEstado, 
  updatePedido,
  printPedidoTicket,   
  sharePedidoTicket,
  getPublicPedidoTransferStatus,
  entregarPedido,
  cobrarYEntregarPedido,      // 🔥 NUEVO: Liquida restante y entrega en una sola transacción
  cancelarPedido
} from './pasteleria.controller.js';
import { verifyToken } from '../../middlewares/auth.middleware.js';

const router = Router();

// ==========================================
// 🌍 RUTAS PÚBLICAS (No requieren sesión)
// ==========================================
router.get('/ticket/:id/status', getPublicPedidoTransferStatus);
router.get('/ticket/:id', sharePedidoTicket);
router.get('/pedidos/:id/share', sharePedidoTicket);

// ==========================================
// 🛡️ BARRERA DE SEGURIDAD 
// ==========================================
router.use(verifyToken);

// ==========================================
// 🔒 RUTAS PRIVADAS (Solo Empleados / Admins)
// ==========================================

// 🔥 RUTAS ESTÁTICAS DE VITRINA Y ETIQUETAS (SIEMPRE ANTES DE /pedidos/:id)
router.post('/pedidos/vitrina-lote', createLoteVitrina);
router.put('/pedidos/vitrina-cancelar-sobrantes', cancelarSobrantesVitrina);
router.put('/pedidos/etiquetas-impresas', marcarEtiquetasImpresas);

// CRUD y operaciones por pedido
router.get('/pedidos', getPedidos);
router.get('/pedidos/:id', getPedidoById);
router.post('/pedidos', createPedido);
router.post('/pedidos/:id/abonos', addAbono);
router.put('/pedidos/:id', updatePedido); 
router.post('/pedidos/:id/print', printPedidoTicket);
router.put('/pedidos/:id/comprobante-enviado', marcarComprobanteEnviado);

// Ruta global de estados (Mantenida por retrocompatibilidad)
router.put('/pedidos/:id/estado', updateEstado);

// Rutas de estados específicos (Con sincronización de caja y transacciones)
router.put('/pedidos/:id/entregar', entregarPedido);
router.put('/pedidos/:id/cobrar-entregar', cobrarYEntregarPedido);
router.put('/pedidos/:id/cancelar', cancelarPedido);

export default router;