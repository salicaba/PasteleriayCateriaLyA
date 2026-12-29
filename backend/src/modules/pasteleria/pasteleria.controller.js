// backend/src/modules/pasteleria/pasteleria.controller.js
import { Op } from 'sequelize';
import sequelize from '../../config/database.js'; 
import PasteleriaOrder from './PasteleriaOrder.model.js';
import BusinessConfig from '../settings/BusinessConfig.model.js';
import Transaction from '../cash/Transaction.model.js';
import User from '../users/User.model.js';
import { getIO } from '../../config/socket.js';

// 🔥 1. IMPORTAMOS SUPABASE PARA EL STORAGE
import { createClient } from '@supabase/supabase-js';
import CashShift from '../cash/CashShift.model.js';
import { requireActiveShift } from '../cash/shift.service.js';

// Inicializamos el cliente apuntando a tu proyecto
const supabaseUrl = process.env.SUPABASE_URL;
const supabaseKey = process.env.SUPABASE_KEY;
const supabase = createClient(supabaseUrl, supabaseKey);

// 🔥 HELPER TIEMPO REAL: Emite el pedido ligero (sin imagenesReferencia) a todos los clientes
const emitPasteleriaUpdate = (action, pedidoInstance) => {
  try {
    const io = getIO();
    if (!io || !pedidoInstance) return;
    const raw = typeof pedidoInstance.toJSON === 'function' ? pedidoInstance.toJSON() : { ...pedidoInstance };
    const { imagenesReferencia, ...pedidoLigero } = raw;
    io.emit('pasteleria:updated', { action, pedido: pedidoLigero });
  } catch (err) {
    console.warn('⚠️ Socket.io no está listo para emitir pasteleria:updated:', err.message);
  }
};

// 🔥 HELPER TIEMPO REAL EN LOTE: Evita saturar sockets cuando se crean/cancelan varias etiquetas
const emitPasteleriaBatchUpdate = (action, payload) => {
  try {
    const io = getIO();
    if (!io) return;
    io.emit('pasteleria:updated', { action, ...payload });
  } catch (err) {
    console.warn('⚠️ Socket.io no está listo para emitir batch de pastelería:', err.message);
  }
};

const emitCashUpdated = (action, payload = {}) => {
  try {
    const io = getIO();
    if (io) io.emit('cash:updated', { action, ...payload });
  } catch (err) {
    console.warn('⚠️ Socket.io no está listo para emitir cash:updated:', err.message);
  }
};

/**
 * Cancela transacciones de un pedido de Pastelería respetando la inmutabilidad de cortes cerrados o en conteo (CLOSING):
 * - Si el abono pertenece al turno actual abierto (o histórico sin turno): se marca CANCELLED.
 * - Si el abono pertenece a un turno ya CERRADO o EN CONTEO (CLOSING): NO se toca el corte congelado;
 *   se exige turno abierto actual y se crea un reembolso (EXPENSE / REFUND) en el turno activo.
 */
const handlePasteleriaCancellationTransactions = async (pedido, userId, t) => {
  const activeTxs = await Transaction.findAll({
    where: { referenceId: pedido.id, source: 'PASTELERIA', status: 'ACTIVE' },
    include: [{ model: CashShift, as: 'shift', attributes: ['id', 'folio', 'status'], required: false }],
    transaction: t,
  });

  if (activeTxs.length === 0) return false;

  const closedShiftTxs = activeTxs.filter(
    (tx) => tx.shift && ['CLOSED', 'CLOSING'].includes(tx.shift.status)
  );
  const mutableTxs = activeTxs.filter(
    (tx) => !tx.shift || !['CLOSED', 'CLOSING'].includes(tx.shift.status)
  );
  const localNow = new Date();

  // 1. Abonos de cortes cerrados o en conteo (CLOSING) -> reembolso neto por método en el turno activo actual
  if (closedShiftTxs.length > 0) {
    const netByMethod = {};
    const closedFolios = new Set();

    for (const tx of closedShiftTxs) {
      const method = tx.paymentMethod || 'CASH';
      const signedAmount =
        tx.type === 'EXPENSE' || tx.expenseCategory === 'REFUND'
          ? -Math.abs(Number(tx.amount))
          : Number(tx.amount);
      netByMethod[method] = (netByMethod[method] || 0) + signedAmount;
      if (tx.shift?.folio) closedFolios.add(tx.shift.folio);
    }

    const refundableEntries = Object.entries(netByMethod).filter(([, net]) => net > 0.009);

    if (refundableEntries.length > 0) {
      const activeShift = await requireActiveShift({ transaction: t });
      const folioRef = Array.from(closedFolios).join(', ');
      const onlyClosing = closedShiftTxs.every((tx) => tx.shift?.status === 'CLOSING');
      const shiftLabel = onlyClosing ? 'Corte en conteo' : 'Corte cerrado';

      for (const [method, refundAmt] of refundableEntries) {
        const folioDev = `DEV-${Date.now().toString().slice(-6)}${Math.floor(10 + Math.random() * 90)}`;
        await Transaction.create(
          {
            folio: folioDev,
            type: 'EXPENSE',
            source: 'PASTELERIA',
            expenseCategory: 'REFUND',
            paymentMethod: method,
            amount: Number(refundAmt.toFixed(2)),
            description: `Reembolso por cancelación Pedido: ${pedido.cliente || 'Cliente'} ${pedido.id} [${shiftLabel}: ${folioRef}]`,
            referenceId: pedido.id,
            shiftId: activeShift.id,
            createdBy: userId,
            createdAt: localNow,
          },
          { transaction: t }
        );
      }
    }
  }

  // 2. Abonos del turno abierto actual -> se cancelan directamente sin duplicar
  if (mutableTxs.length > 0) {
    await Transaction.update(
      { status: 'CANCELLED', cancelledBy: userId, cancelledAt: localNow },
      {
        where: { id: { [Op.in]: mutableTxs.map((tx) => tx.id) } },
        transaction: t,
      }
    );
  }

  return true;
};

// =========================================================================
// 🌐 UTILIDADES DE HORARIO ESTRICTO (CHIAPAS / CDMX), CAJERO Y BANCOS
// =========================================================================
const MEXICO_TZ = 'America/Mexico_City';

const formatMexicoDateTime = (dateInput, { short = false } = {}) => {
  if (!dateInput) return '';
  const d = dateInput instanceof Date ? dateInput : new Date(dateInput);
  if (isNaN(d.getTime())) return '';

  if (short) {
    return d.toLocaleString('es-MX', {
      weekday: 'short',
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
      timeZone: MEXICO_TZ,
    });
  }

  const dia = d.toLocaleDateString('es-MX', { weekday: 'long', timeZone: MEXICO_TZ });
  const fecha = d.toLocaleDateString('es-MX', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    timeZone: MEXICO_TZ,
  });
  const hora = d.toLocaleTimeString('es-MX', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
    timeZone: MEXICO_TZ,
  });
  return `${dia.charAt(0).toUpperCase() + dia.slice(1)}, ${fecha} ${hora}`;
};

const getMexicoDayBounds = (dateInput) => {
  const raw = typeof dateInput === 'string' ? dateInput.trim() : dateInput;
  const d =
    typeof raw === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(raw)
      ? new Date(`${raw}T12:00:00.000-06:00`)
      : raw instanceof Date
        ? raw
        : new Date(raw);

  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: MEXICO_TZ,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(d);
  const y = parts.find((p) => p.type === 'year')?.value;
  const m = parts.find((p) => p.type === 'month')?.value;
  const day = parts.find((p) => p.type === 'day')?.value;
  const ymd = `${y}-${m}-${day}`;

  return {
    inicio: new Date(`${ymd}T00:00:00.000-06:00`),
    fin: new Date(`${ymd}T23:59:59.999-06:00`),
  };
};

const resolvePasteleriaCashierName = async (pedido) => {
  try {
    const tx = await Transaction.findOne({
      where: { referenceId: pedido.id, source: 'PASTELERIA' },
      order: [['createdAt', 'DESC']],
    });
    const userIdToLook = tx?.createdBy || pedido.createdBy;
    if (userIdToLook) {
      const userObj = await User.findByPk(userIdToLook);
      if (userObj) return userObj.fullName?.split(' ')[0] || userObj.username;
    }
  } catch (e) {}
  return 'Caja Pastelería';
};

const parseMaybeJson = (val) => {
  if (typeof val !== 'string') return val;
  try {
    return JSON.parse(val);
  } catch {
    return val;
  }
};

// 🔥 Lee cuentas bancarias y WhatsApp de comprobantes sin importar si BusinessConfig es clave-valor o fila única
const resolveBankTransferConfig = async () => {
  let bankAccounts = [];
  let whatsappNumber = '';

  try {
    const rows = await BusinessConfig.findAll();

    for (const row of rows) {
      const plain = typeof row.toJSON === 'function' ? row.toJSON() : row;

      // Caso 1: Tabla clave-valor ({ key, value })
      if (plain.key) {
        const keyLower = String(plain.key).trim().toLowerCase();
        const parsedVal = parseMaybeJson(plain.value);

        if (keyLower === 'bank_accounts' && Array.isArray(parsedVal)) {
          bankAccounts = parsedVal;
        }
        if (keyLower === 'whatsapp_number' && parsedVal) {
          whatsappNumber = String(parsedVal).trim();
        }
        if (parsedVal && typeof parsedVal === 'object' && !Array.isArray(parsedVal)) {
          if (Array.isArray(parsedVal.bank_accounts) && parsedVal.bank_accounts.length > 0) {
            bankAccounts = parsedVal.bank_accounts;
          }
          if (parsedVal.whatsapp_number) {
            whatsappNumber = String(parsedVal.whatsapp_number).trim();
          }
        }
      }

      // Caso 2: Tabla de fila única con columnas directas
      if (plain.bank_accounts !== undefined && plain.bank_accounts !== null) {
        const parsedAccounts = parseMaybeJson(plain.bank_accounts);
        if (Array.isArray(parsedAccounts) && parsedAccounts.length > 0) {
          bankAccounts = parsedAccounts;
        }
      }
      if (plain.whatsapp_number) {
        whatsappNumber = String(plain.whatsapp_number).trim();
      }
    }
  } catch (e) {
    console.error('Error obteniendo configuración bancaria:', e);
  }

  return { bankAccounts, whatsappNumber };
};

// ==========================================
// 🎂 OBTENCIÓN DE PEDIDOS
// ==========================================

export const getPedidos = async (req, res) => {
  try {
    const pedidos = await PasteleriaOrder.findAll({
      attributes: { exclude: ['imagenesReferencia'] },
      order: [['fechaEntrega', 'ASC']]
    });
    res.json({ data: pedidos });
  } catch (error) {
    console.error("Error al obtener pedidos:", error);
    res.status(500).json({ message: "Error interno del servidor" });
  }
};

export const getPedidoById = async (req, res) => {
  try {
    const rawId = String(req.params.id || '').trim().toUpperCase();
    let pedido = await PasteleriaOrder.findByPk(rawId);

    // 🔥 Tolerancia para escáner o tecleo manual sin el prefijo "PED-"
    if (!pedido && rawId && !rawId.startsWith('PED-')) {
      pedido = await PasteleriaOrder.findByPk(`PED-${rawId}`);
    }
    
    if (!pedido) {
      return res.status(404).json({ message: "Pedido no encontrado" });
    }
    res.json({ data: pedido });
  } catch (error) {
    console.error("Error al obtener el pedido individual:", error);
    res.status(500).json({ message: "Error al obtener el pedido" });
  }
};

// ==========================================
// 🛠️ HELPER: INTERCEPTOR DE IMÁGENES A BUCKET (VERSIÓN DEFINITIVA)
// ==========================================
const uploadImagesToStorage = async (imagenesEntrantes, pedidoId) => {
  let imagenes = imagenesEntrantes;

  if (typeof imagenes === 'string') {
    try {
      imagenes = JSON.parse(imagenes);
    } catch (e) {
      console.error("El frontend mandó un string que no es JSON válido en imágenes:", e);
      return [];
    }
  }

  if (!imagenes || !Array.isArray(imagenes) || imagenes.length === 0) return [];

  const urlsFinales = [];

  for (let i = 0; i < imagenes.length; i++) {
    const img = imagenes[i];

    if (typeof img === 'string' && img.startsWith('http')) {
      urlsFinales.push(img);
      continue;
    }

    if (typeof img === 'string' && img.startsWith('data:image')) {
      try {
        const partes = img.split(',');
        if (partes.length !== 2) continue;

        const mimeType = partes[0].split(';')[0].split(':')[1] || 'image/jpeg';
        const base64Data = partes[1];
        
        const buffer = Buffer.from(base64Data, 'base64');
        const extension = mimeType.split('/')[1] || 'jpg';
        const fileName = `${pedidoId}_${Date.now()}_${i}.${extension}`;

        const { error } = await supabase.storage
          .from('pedidos')
          .upload(fileName, buffer, {
            contentType: mimeType,
            upsert: true
          });

        if (error) {
          console.error(`Error subiendo imagen ${i} al Bucket:`, error.message);
          continue;
        }

        const { data: publicUrlData } = supabase.storage
          .from('pedidos')
          .getPublicUrl(fileName);

        if (publicUrlData && publicUrlData.publicUrl) {
          urlsFinales.push(publicUrlData.publicUrl);
        }
      } catch (err) {
        console.error("Error decodificando imagen Base64 en el servidor:", err);
      }
    }
  }

  return urlsFinales;
};

// ==========================================
// 📝 CREACIÓN Y MODIFICACIÓN
// ==========================================

export const createPedido = async (req, res) => {
  try {
    const userId = req.user?.id || req.userId || req.usuario?.id || null;
    const { abonos, anticipo, metodoPagoAnticipo, metodoPago, metodo, imagenesReferencia, ...pedidoData } = req.body;

    const montoAnticipo = parseFloat(anticipo);
    let activeShift = null;

    // Solo exigimos turno abierto si el pedido trae anticipo mayor a $0
    if (montoAnticipo > 0) {
      activeShift = await requireActiveShift();
    }

    const randomNum = Math.floor(100 + Math.random() * 900);
    const newId = `PED-${Date.now().toString().slice(-6)}${randomNum}`;

    let abonosParaGuardar = [];
    const localNow = new Date();
    let createdTx = null;

    if (montoAnticipo > 0) {
      const metodoReal = metodoPagoAnticipo || metodoPago || metodo || '';
      const metodoSafe = String(metodoReal).toLowerCase();

      let dbMethod = 'CASH';
      if (metodoSafe.includes('transf')) dbMethod = 'TRANSFER';
      else if (metodoSafe.includes('tarj') || metodoSafe.includes('card')) dbMethod = 'CARD';

      createdTx = await Transaction.create({
        source: 'PASTELERIA',
        paymentMethod: dbMethod,
        amount: montoAnticipo,
        description: `Anticipo Pedido: ${pedidoData.cliente || 'Público General'} ${newId}`,
        referenceId: newId,
        createdBy: userId,
        shiftId: activeShift.id,
        createdAt: localNow
      });

      abonosParaGuardar.push({
        id: createdTx.id,
        fecha: localNow.toISOString(),
        monto: montoAnticipo,
        metodo: dbMethod === 'TRANSFER' ? 'transferencia' : dbMethod === 'CARD' ? 'tarjeta' : 'efectivo'
      });
    }

    const imagenesFinales = await uploadImagesToStorage(imagenesReferencia, newId);

    const nuevoPedido = await PasteleriaOrder.create({
      id: newId,
      ...pedidoData,
      tipoPedido: pedidoData.tipoPedido === 'VITRINA' ? 'VITRINA' : 'ENCARGO',
      imagenesReferencia: imagenesFinales,
      abonos: abonosParaGuardar
    });

    emitPasteleriaUpdate('created', nuevoPedido);
    if (createdTx) {
      emitCashUpdated('pasteleria_anticipo', { transactionId: createdTx.id, shiftId: activeShift.id });
    }

    res.status(201).json({ data: nuevoPedido });
  } catch (error) {
    if (error.statusCode) {
      return res.status(error.statusCode).json({
        message: error.message,
        code: error.code || undefined
      });
    }
    console.error('🔥 Error crítico al crear pedido:', error);
    res.status(500).json({ message: 'Error al crear el pedido', details: error.message });
  }
};

// ==========================================
// 🏷️ LOTES DE VITRINA (PEDIDOS ADELANTADOS) Y ETIQUETAS
// ==========================================

export const createLoteVitrina = async (req, res) => {
  const t = await sequelize.transaction();
  try {
    const {
      cantidad,
      prefijoNombre,
      categoria,
      porciones,
      saborPan,
      costoTotal,
      fechaEntrega,
      descripcion,
      marcarImpresas = false,
    } = req.body;

    const cantInt = parseInt(cantidad, 10);
    if (isNaN(cantInt) || cantInt < 1 || cantInt > 100) {
      await t.rollback();
      return res.status(400).json({ message: 'La cantidad debe estar entre 1 y 100 piezas.' });
    }

    const precioNum = parseFloat(costoTotal);
    if (isNaN(precioNum) || precioNum < 0) {
      await t.rollback();
      return res.status(400).json({ message: 'El precio unitario no es válido.' });
    }

    const fechaBase = fechaEntrega ? new Date(fechaEntrega) : new Date();
    if (isNaN(fechaBase.getTime())) {
      await t.rollback();
      return res.status(400).json({ message: 'La fecha de entrega no es válida.' });
    }

    const categoriasArr = Array.isArray(categoria)
      ? categoria.filter(Boolean)
      : categoria
        ? [String(categoria)]
        : ['Rosca'];

    const porcionesArr = Array.isArray(porciones)
      ? porciones.filter(Boolean)
      : porciones
        ? [String(porciones)]
        : [];

    const saboresArr = Array.isArray(saborPan)
      ? saborPan.filter(Boolean)
      : saborPan
        ? [String(saborPan)]
        : [];

    // Prefijo limpio: ej. "Vitrina · Rosca"
    const catPrincipal = categoriasArr[0] || 'Vitrina';
    const prefijoLimpio = (prefijoNombre && String(prefijoNombre).trim())
      ? String(prefijoNombre).trim()
      : `Vitrina · ${catPrincipal}`;

    // Buscamos el consecutivo más alto del mismo día (hora Chiapas) para no repetir #01, #02...
    const { inicio: inicioDia, fin: finDia } = getMexicoDayBounds(fechaBase);

    const existentesHoy = await PasteleriaOrder.findAll({
      where: {
        tipoPedido: 'VITRINA',
        fechaEntrega: { [Op.between]: [inicioDia, finDia] },
      },
      attributes: ['cliente'],
      transaction: t,
    });

    let maxConsecutivo = 0;
    for (const item of existentesHoy) {
      const match = String(item.cliente || '').match(/#(\d+)$/);
      if (match) {
        const num = parseInt(match[1], 10);
        if (!isNaN(num) && num > maxConsecutivo) {
          maxConsecutivo = num;
        }
      }
    }

    const nowMs = Date.now();
    const loteId = `LOTE-${nowMs}`;
    const baseTs = nowMs.toString().slice(-5);

    const registros = [];
    for (let i = 0; i < cantInt; i++) {
      const consecutivo = maxConsecutivo + i + 1;
      const numEtiqueta = String(consecutivo).padStart(2, '0');
      const idx2 = String(i % 100).padStart(2, '0');
      const rand2 = Math.floor(10 + Math.random() * 90);
      const newId = `PED-${baseTs}${idx2}${rand2}`;

      registros.push({
        id: newId,
        cliente: `${prefijoLimpio} #${numEtiqueta}`,
        telefono: '',
        categoria: categoriasArr,
        descripcion: descripcion ? String(descripcion).trim() : '',
        fechaEntrega: fechaBase,
        costoTotal: Number(precioNum.toFixed(2)),
        estado: 'pendiente',
        porciones: porcionesArr,
        saborPan: saboresArr,
        tipoEntrega: 'sucursal',
        direccion: '',
        abonos: [],
        imagenesReferencia: [],
        tipoPedido: 'VITRINA',
        loteId,
        etiquetaImpresa: Boolean(marcarImpresas),
        comprobanteEnviado: false,
      });
    }

    const pedidosCreados = await PasteleriaOrder.bulkCreate(registros, { transaction: t });
    await t.commit();

    const pedidosLigeros = pedidosCreados.map((p) => {
      const raw = p.toJSON();
      const { imagenesReferencia, ...ligero } = raw;
      return ligero;
    });

    emitPasteleriaBatchUpdate('batch_created', { pedidos: pedidosLigeros, loteId });

    res.status(201).json({
      message: `Se generaron ${pedidosLigeros.length} pedidos de vitrina correctamente.`,
      loteId,
      data: pedidosLigeros,
    });
  } catch (error) {
    await t.rollback();
    console.error('🔥 Error al crear lote de vitrina:', error);
    res.status(500).json({ message: 'Error al generar el lote de vitrina', details: error.message });
  }
};

export const cancelarSobrantesVitrina = async (req, res) => {
  const t = await sequelize.transaction();
  try {
    const { ids, loteId, fecha, motivoCancelacion } = req.body || {};

    const where = {
      tipoPedido: 'VITRINA',
      estado: { [Op.notIn]: ['entregado', 'cancelado'] },
    };

    if (Array.isArray(ids) && ids.length > 0) {
      where.id = { [Op.in]: ids };
    } else if (loteId) {
      where.loteId = loteId;
    } else if (fecha) {
      const f = new Date(fecha);
      if (!isNaN(f.getTime())) {
        const { inicio, fin } = getMexicoDayBounds(fecha);
        where.fechaEntrega = { [Op.between]: [inicio, fin] };
      }
    } else {
      await t.rollback();
      return res.status(400).json({
        message: 'Debes indicar ids, loteId o fecha para cancelar sobrantes de vitrina.',
      });
    }

    const candidatos = await PasteleriaOrder.findAll({ where, transaction: t });

    const cancelables = [];
    const omitidosConAbono = [];

    for (const pedido of candidatos) {
      const totalPagado = (pedido.abonos || []).reduce((sum, ab) => sum + (parseFloat(ab.monto) || 0), 0);
      if (totalPagado > 0.009) {
        // Blindaje de caja: si ya recibió dinero, debe cancelarse manualmente uno a uno
        omitidosConAbono.push({
          id: pedido.id,
          cliente: pedido.cliente,
          abonado: Number(totalPagado.toFixed(2)),
        });
      } else {
        cancelables.push(pedido);
      }
    }

    const motivoFinal = (motivoCancelacion && String(motivoCancelacion).trim())
      ? String(motivoCancelacion).trim()
      : 'Sobrante de vitrina no vendido';

    const cancelledIds = cancelables.map((p) => p.id);

    if (cancelledIds.length > 0) {
      await PasteleriaOrder.update(
        { estado: 'cancelado', motivoCancelacion: motivoFinal },
        { where: { id: { [Op.in]: cancelledIds } }, transaction: t }
      );
    }

    await t.commit();

    if (cancelledIds.length > 0) {
      emitPasteleriaBatchUpdate('batch_cancelled', {
        ids: cancelledIds,
        estado: 'cancelado',
        motivoCancelacion: motivoFinal,
      });
    }

    res.json({
      message: cancelledIds.length > 0
        ? `Se cancelaron ${cancelledIds.length} sobrantes de vitrina.`
        : 'No había sobrantes sin abono para cancelar.',
      count: cancelledIds.length,
      cancelledIds,
      omitidosConAbono,
    });
  } catch (error) {
    await t.rollback();
    console.error('🔥 Error al cancelar sobrantes de vitrina:', error);
    res.status(500).json({ message: 'Error al cancelar sobrantes de vitrina', details: error.message });
  }
};

export const marcarEtiquetasImpresas = async (req, res) => {
  try {
    const { ids } = req.body || {};
    if (!Array.isArray(ids) || ids.length === 0) {
      return res.status(400).json({ message: 'Debes enviar una lista de IDs de pedidos.' });
    }

    await PasteleriaOrder.update(
      { etiquetaImpresa: true },
      { where: { id: { [Op.in]: ids } } }
    );

    emitPasteleriaBatchUpdate('labels_printed', { ids });

    res.json({ message: 'Etiquetas marcadas como impresas', ids });
  } catch (error) {
    console.error('Error al marcar etiquetas impresas:', error);
    res.status(500).json({ message: 'Error al actualizar estado de impresión' });
  }
};

export const marcarComprobanteEnviado = async (req, res) => {
  try {
    const { id } = req.params;
    const { telefono } = req.body || {};
    const pedido = await PasteleriaOrder.findByPk(id);
    if (!pedido) {
      return res.status(404).json({ message: 'Pedido no encontrado' });
    }

    let changed = false;

    if (!pedido.comprobanteEnviado) {
      pedido.comprobanteEnviado = true;
      changed = true;
    }

    // Si el pedido no tenía un celular válido de 10 dígitos, guardamos el que se ingresó en el ticket
    const currentDigits = String(pedido.telefono || '').replace(/\D/g, '');
    const incomingDigits = String(telefono || '').replace(/\D/g, '');
    if (currentDigits.length < 10 && incomingDigits.length >= 10) {
      pedido.telefono = incomingDigits.slice(-10);
      changed = true;
    }

    if (changed) {
      await pedido.save();
      emitPasteleriaUpdate('updated', pedido);
    }

    const raw = pedido.toJSON();
    const { imagenesReferencia, ...pedidoLigero } = raw;
    res.json({ message: 'Comprobante marcado como enviado', data: pedidoLigero });
  } catch (error) {
    console.error('Error al marcar comprobante enviado:', error);
    res.status(500).json({ message: 'Error al actualizar estado de envío de WhatsApp' });
  }
};

// 🔥 Actualizar un pedido completo (Con Inteligencia de Reembolsos Blindada)
export const updatePedido = async (req, res) => {
  const t = await sequelize.transaction();
  try {
    const { id } = req.params;
    const userId = req.user?.id || req.userId || req.usuario?.id || null;
    const pedido = await PasteleriaOrder.findByPk(id, { transaction: t });

    if (!pedido) {
      await t.rollback();
      return res.status(404).json({ message: 'Pedido no encontrado' });
    }

    const {
      id: reqId,
      createdAt,
      updatedAt,
      abonos,
      imagenesReferencia,
      anticipo,
      metodoPagoAnticipo,
      metodoReembolso,
      ...updateData
    } = req.body;

    if (imagenesReferencia !== undefined) {
      if (Array.isArray(imagenesReferencia) && imagenesReferencia.length > 0) {
        updateData.imagenesReferencia = await uploadImagesToStorage(imagenesReferencia, pedido.id);
      } else {
        updateData.imagenesReferencia = [];
      }
    }

    const localNow = new Date();
    let refundCreated = false;

    // LÓGICA DE REEMBOLSO AUTOMÁTICO POR AJUSTE DE PRECIO
    const nuevoCosto = parseFloat(updateData.costoTotal);
    const costoAnterior = parseFloat(pedido.costoTotal);

    if (!isNaN(nuevoCosto) && !isNaN(costoAnterior) && nuevoCosto < costoAnterior) {
      const abonosActuales = pedido.abonos || [];
      const totalPagado = abonosActuales.reduce((sum, ab) => sum + parseFloat(ab.monto), 0);

      if (totalPagado > nuevoCosto) {
        const activeShift = await requireActiveShift({ transaction: t });
        const devolucion = totalPagado - nuevoCosto;

        const metodoSafe = String(metodoReembolso || 'efectivo').toLowerCase();
        let dbMethod = 'CASH';
        if (metodoSafe.includes('transf')) dbMethod = 'TRANSFER';
        else if (metodoSafe.includes('tarj') || metodoSafe.includes('card')) dbMethod = 'CARD';

        const tx = await Transaction.create({
          source: 'PASTELERIA',
          paymentMethod: dbMethod,
          amount: -Math.abs(devolucion),
          description: `Devolución de saldo a favor por ajuste de precio. Pedido: ${updateData.cliente || pedido.cliente} ${pedido.id}`,
          referenceId: pedido.id,
          createdBy: userId,
          shiftId: activeShift.id,
          createdAt: localNow
        }, { transaction: t });

        refundCreated = true;

        const abonoReembolso = {
          id: tx.id,
          fecha: localNow.toISOString(),
          monto: -Math.abs(devolucion),
          metodo: metodoSafe === 'transferencia' ? 'transferencia' : 'efectivo',
          nota: 'Devolución automática'
        };

        updateData.abonos = [...abonosActuales, abonoReembolso];
      }
    }

    await pedido.update(updateData, { transaction: t });

    await t.commit();
    emitPasteleriaUpdate('updated', pedido);
    if (refundCreated) {
      emitCashUpdated('pasteleria_refund', { pedidoId: pedido.id });
    }

    res.json({ data: pedido });
  } catch (error) {
    await t.rollback();
    if (error.statusCode) {
      return res.status(error.statusCode).json({
        message: error.message,
        code: error.code || undefined
      });
    }
    console.error('🔥 Error al editar pedido:', error.message, error.sql);
    res.status(500).json({ message: 'Error al actualizar el pedido', details: error.message });
  }
};

// ==========================================
// 💰 FINANZAS Y ABONOS
// ==========================================

export const addAbono = async (req, res) => {
  try {
    const { id } = req.params;
    const { monto, metodo, metodoPago } = req.body;
    const userId = req.user?.id || req.userId || req.usuario?.id || null;

    const montoNum = parseFloat(monto);
    if (isNaN(montoNum) || montoNum <= 0) {
      return res.status(400).json({ message: 'El monto del abono debe ser mayor a $0.00' });
    }

    const pedido = await PasteleriaOrder.findByPk(id);
    if (!pedido) {
      return res.status(404).json({ message: 'Pedido no encontrado' });
    }

    const activeShift = await requireActiveShift();

    const metodoReal = metodo || metodoPago || '';
    const metodoSafe = String(metodoReal).toLowerCase();

    let dbMethod = 'CASH';
    if (metodoSafe.includes('transf')) dbMethod = 'TRANSFER';
    else if (metodoSafe.includes('tarj') || metodoSafe.includes('card')) dbMethod = 'CARD';

    const abonosActuales = pedido.abonos || [];
    const totalPagado = abonosActuales.reduce((sum, ab) => sum + parseFloat(ab.monto), 0) + montoNum;
    const costoTotal = parseFloat(pedido.costoTotal) || 0;
    const isLiquidacion = totalPagado >= costoTotal;
    const tipoMovimiento = isLiquidacion ? 'Liquidación' : 'Abono';

    const localNow = new Date();

    const tx = await Transaction.create({
      source: 'PASTELERIA',
      paymentMethod: dbMethod,
      amount: montoNum,
      description: `${tipoMovimiento} Pedido: ${pedido.cliente} ${pedido.id}`,
      referenceId: pedido.id,
      createdBy: userId,
      shiftId: activeShift.id,
      createdAt: localNow
    });

    const nuevoAbono = {
      id: tx.id,
      fecha: localNow.toISOString(),
      monto: montoNum,
      metodo: dbMethod === 'TRANSFER' ? 'transferencia' : dbMethod === 'CARD' ? 'tarjeta' : 'efectivo'
    };

    pedido.abonos = [...abonosActuales, nuevoAbono];
    await pedido.save();

    emitPasteleriaUpdate('abono', pedido);
    emitCashUpdated('pasteleria_abono', { transactionId: tx.id, shiftId: activeShift.id });

    res.json({ data: pedido });
  } catch (error) {
    if (error.statusCode) {
      return res.status(error.statusCode).json({
        message: error.message,
        code: error.code || undefined
      });
    }
    console.error('Error al registrar abono:', error);
    res.status(500).json({ message: 'Error al registrar el abono' });
  }
};

// ==========================================
// 🔄 CONTROL DE ESTADOS (Manejo de Caja Sincronizado)
// ==========================================

export const updateEstado = async (req, res) => {
  const t = await sequelize.transaction();
  try {
    const { id } = req.params;
    const { estado, motivoCancelacion, cancelReason } = req.body;
    const userId = req.user?.id || req.userId || req.usuario?.id || null;

    const pedido = await PasteleriaOrder.findByPk(id, { transaction: t });
    if (!pedido) {
      await t.rollback();
      return res.status(404).json({ message: 'Pedido no encontrado' });
    }

    let cashChanged = false;

    if (estado === 'cancelado') {
      cashChanged = await handlePasteleriaCancellationTransactions(pedido, userId, t);
    } else if (estado === 'pendiente') {
      const cancelledTxs = await Transaction.findAll({
        where: { referenceId: pedido.id, source: 'PASTELERIA', status: 'CANCELLED' },
        include: [{ model: CashShift, as: 'shift', attributes: ['id', 'status'], required: false }],
        transaction: t
      });
      const restorableIds = cancelledTxs
        .filter((tx) => !tx.shift || !['CLOSED', 'CLOSING'].includes(tx.shift.status))
        .map((tx) => tx.id);

      if (restorableIds.length > 0) {
        await Transaction.update(
          { status: 'ACTIVE', cancelledBy: null, cancelledAt: null },
          { where: { id: { [Op.in]: restorableIds } }, transaction: t }
        );
        cashChanged = true;
      }
    }

    pedido.estado = estado;
    if (motivoCancelacion || cancelReason) {
      pedido.motivoCancelacion = motivoCancelacion || cancelReason;
    }
    await pedido.save({ transaction: t });

    await t.commit();
    emitPasteleriaUpdate('status', pedido);
    if (cashChanged) {
      emitCashUpdated('pasteleria_status_change', { pedidoId: pedido.id, estado });
    }

    res.json({ data: pedido });
  } catch (error) {
    await t.rollback();
    if (error.statusCode) {
      return res.status(error.statusCode).json({
        message: error.message,
        code: error.code || undefined
      });
    }
    console.error('Error al actualizar estado:', error);
    res.status(500).json({ message: 'Error al actualizar el estado del pedido', error: error.message });
  }
};

export const entregarPedido = async (req, res) => {
  try {
    const { id } = req.params;
    const pedido = await PasteleriaOrder.findByPk(id);

    if (!pedido) return res.status(404).json({ message: 'Pedido no encontrado' });

    pedido.estado = 'entregado';
    await pedido.save();

    emitPasteleriaUpdate('delivered', pedido);

    res.json({ message: 'Pedido entregado correctamente', data: pedido });
  } catch (error) {
    console.error('Error al entregar pedido:', error);
    res.status(500).json({ message: 'Error al entregar el pedido' });
  }
};

// 🔥 NUEVO: Cobra el saldo restante (si existe) y entrega en una sola transacción atómica
export const cobrarYEntregarPedido = async (req, res) => {
  const t = await sequelize.transaction();
  try {
    const { id } = req.params;
    const { metodo, metodoPago, cliente, telefono } = req.body || {};
    const userId = req.user?.id || req.userId || req.usuario?.id || null;

    const pedido = await PasteleriaOrder.findByPk(id, { transaction: t });
    if (!pedido) {
      await t.rollback();
      return res.status(404).json({ message: 'Pedido no encontrado' });
    }

    if (pedido.estado === 'cancelado') {
      await t.rollback();
      return res.status(400).json({ message: 'No se puede cobrar ni entregar un pedido cancelado.' });
    }

    if (pedido.estado === 'entregado') {
      await t.rollback();
      return res.status(400).json({ message: 'Este pedido ya fue entregado.' });
    }

    if (cliente && String(cliente).trim()) {
      pedido.cliente = String(cliente).trim();
    }
    if (telefono !== undefined) {
      pedido.telefono = String(telefono).trim();
    }

    const abonosActuales = Array.isArray(pedido.abonos) ? pedido.abonos : [];
    const totalPagado = abonosActuales.reduce((sum, ab) => sum + (parseFloat(ab.monto) || 0), 0);
    const costoTotal = parseFloat(pedido.costoTotal) || 0;
    const restante = Number(Math.max(0, costoTotal - totalPagado).toFixed(2));

    const localNow = new Date();
    let activeShift = null;

    if (restante > 0.009) {
      activeShift = await requireActiveShift({ transaction: t });

      const metodoReal = metodo || metodoPago || 'efectivo';
      const metodoSafe = String(metodoReal).toLowerCase();

      let dbMethod = 'CASH';
      if (metodoSafe.includes('transf')) dbMethod = 'TRANSFER';
      else if (metodoSafe.includes('tarj') || metodoSafe.includes('card')) dbMethod = 'CARD';

      const etiquetaMovimiento = pedido.tipoPedido === 'VITRINA'
        ? 'Venta Vitrina'
        : totalPagado > 0 ? 'Liquidación' : 'Pago Total';

      const tx = await Transaction.create({
        source: 'PASTELERIA',
        paymentMethod: dbMethod,
        amount: restante,
        description: `${etiquetaMovimiento} Pedido: ${pedido.cliente} ${pedido.id}`,
        referenceId: pedido.id,
        createdBy: userId,
        shiftId: activeShift.id,
        createdAt: localNow,
      }, { transaction: t });

      const nuevoAbono = {
        id: tx.id,
        fecha: localNow.toISOString(),
        monto: restante,
        metodo: dbMethod === 'TRANSFER' ? 'transferencia' : dbMethod === 'CARD' ? 'tarjeta' : 'efectivo',
      };

      pedido.abonos = [...abonosActuales, nuevoAbono];
    }

    pedido.estado = 'entregado';
    await pedido.save({ transaction: t });

    await t.commit();
    emitPasteleriaUpdate('delivered', pedido);
    if (activeShift) {
      emitCashUpdated('pasteleria_cobrar_entregar', { pedidoId: pedido.id, shiftId: activeShift.id });
    }

    res.json({
      message: restante > 0.009
        ? `Liquidado ($${restante.toFixed(2)}) y entregado correctamente`
        : 'Pedido entregado correctamente',
      montoCobrado: restante,
      data: pedido,
    });
  } catch (error) {
    await t.rollback();
    if (error.statusCode) {
      return res.status(error.statusCode).json({
        message: error.message,
        code: error.code || undefined
      });
    }
    console.error('🔥 Error en cobrarYEntregarPedido:', error);
    res.status(500).json({ message: 'Error al cobrar y entregar el pedido', details: error.message });
  }
};

export const cancelarPedido = async (req, res) => {
  const t = await sequelize.transaction();
  try {
    const { id } = req.params;
    const { motivoCancelacion, cancelReason } = req.body || {};
    const userId = req.user?.id || req.userId || req.usuario?.id || null;
    const pedido = await PasteleriaOrder.findByPk(id, { transaction: t });

    if (!pedido) {
      await t.rollback();
      return res.status(404).json({ message: 'Pedido no encontrado' });
    }

    const cashChanged = await handlePasteleriaCancellationTransactions(pedido, userId, t);

    pedido.estado = 'cancelado';
    if (motivoCancelacion || cancelReason) {
      pedido.motivoCancelacion = motivoCancelacion || cancelReason;
    }
    await pedido.save({ transaction: t });

    await t.commit();
    emitPasteleriaUpdate('cancelled', pedido);
    if (cashChanged) {
      emitCashUpdated('pasteleria_cancelled', { pedidoId: pedido.id });
    }

    res.json({ message: 'Pedido cancelado y dinero ajustado en caja correctamente', data: pedido });
  } catch (error) {
    await t.rollback();
    if (error.statusCode) {
      return res.status(error.statusCode).json({
        message: error.message,
        code: error.code || undefined
      });
    }
    console.error('Error al cancelar pedido de pastelería:', error);
    res.status(500).json({ message: 'Error interno al cancelar el pedido' });
  }
};

// ==========================================
// 🖨️ IMPRIMIR TICKET (MOCK NATIVO EN CONSOLA + LISTO PARA CODE128 TÉRMICO)
// ==========================================
export const printPedidoTicket = async (req, res) => {
  try {
    const { id } = req.params;
    const pedido = await PasteleriaOrder.findByPk(id);

    if (!pedido) {
      return res.status(404).json({ message: 'Pedido no encontrado para imprimir' });
    }

    const isCancelled = pedido.estado === 'cancelado';
    const totalPagado = pedido.abonos?.reduce((sum, abono) => sum + parseFloat(abono.monto), 0) || 0;
    const costoTotal = parseFloat(pedido.costoTotal) || 0;
    const deuda = Math.max(0, Number((costoTotal - totalPagado).toFixed(2)));

    const fechaExpedicion = formatMexicoDateTime(pedido.createdAt || new Date(), { short: true });
    const fechaEntrega = formatMexicoDateTime(pedido.fechaEntrega, { short: true });
    const cashierName = await resolvePasteleriaCashierName(pedido);

    const tipoEntregaStr = pedido.tipoEntrega || 'sucursal';
    const categoriaSegura = Array.isArray(pedido.categoria)
      ? (pedido.categoria.map((c) => String(c || '').trim()).filter(Boolean).join(' / ') || 'Pastel')
      : (String(pedido.categoria || '').trim() || 'Pastel');
    const porcionesSeguras = Array.isArray(pedido.porciones) ? pedido.porciones.join(' / ') : (pedido.porciones || '');
    const saboresSeguros = Array.isArray(pedido.saborPan) ? pedido.saborPan.join(' / ') : (pedido.saborPan || '');
    const barcodeValue = String(pedido.id || '').trim().toUpperCase();

    console.log(`\n==========================================`);
    console.log(`                  𝓛𝔂𝓪`);
    console.log(`        Pastelería & Cafetería`);
    console.log(`         Pijijiapan, Chiapas`);
    console.log(`------------------------------------------`);
    console.log(isCancelled ? `        COMPROBANTE DE CANCELACIÓN` : `          COMPROBANTE DE PEDIDO`);
    console.log(`------------------------------------------`);
    console.log(`Expedición: ${fechaExpedicion}`);
    console.log(`Entrega:    ${fechaEntrega}`);
    console.log(`Atendido:   ${cashierName}`);
    console.log(`Cliente:    ${pedido.cliente || 'Público General'}`);
    console.log(`Servicio:   ${tipoEntregaStr.toUpperCase()}`);
    if (pedido.tipoEntrega === 'domicilio' && pedido.direccion) {
      console.log(`Dirección:  ${pedido.direccion}`);
    }
    console.log(`Teléfono:   ${pedido.telefono || 'N/A'}`);
    console.log(`------------------------------------------`);
    console.log(`DETALLES DEL PEDIDO:`);
    console.log(`Categoría:  ${categoriaSegura}`);
    if (porcionesSeguras) console.log(`Tamaño:     ${porcionesSeguras}`);
    if (saboresSeguros) console.log(`Sabores:    ${saboresSeguros}`);
    console.log(`Desc:       ${pedido.descripcion || 'Ninguna'}`);
    console.log(`------------------------------------------`);
    console.log(`Costo Total:  $${costoTotal.toFixed(2)}`);
    console.log(`Abonado:      $${totalPagado.toFixed(2)}`);
    console.log(`------------------------------------------`);
    console.log(`RESTA:        $${isCancelled ? '0.00' : deuda.toFixed(2)}`);
    console.log(`------------------------------------------`);
    if (isCancelled) {
      console.log(`          ESTADO: CANCELADO`);
      console.log(`     No requiere pagos ni abonos.`);
    } else if (deuda > 0) {
      console.log(`    El pedido debe estar liquidado al`);
      console.log(`          momento de su entrega.`);
    } else {
      console.log(`          ESTADO: LIQUIDADO`);
    }
    console.log(`------------------------------------------`);
    console.log(`   |||| ||| || |||| ||| || |||| ||| ||||  `);
    console.log(`           [CODE128: ${barcodeValue}]`);
    console.log(isCancelled ? `     Folio de referencia / Auditoría      ` : `  Presenta este código al recoger/abonar  `);
    console.log(`          *** TICKET SIMULADO ***`);
    console.log(`        ¡Gracias por su preferencia!`);
    console.log(`==========================================\n`);

    // Cuando actives node-thermal-printer físico, el bloque ESC/POS equivalente es:
    // printer.alignCenter();
    // printer.code128(barcodeValue, { width: 'LARGE', height: 60, text: 2 });
    // printer.println('Presenta este codigo al recoger/abonar');

    res.json({ message: 'Ticket de pastelería enviado a impresión simulada exitosamente' });
  } catch (error) {
    console.error('❌ Error al intentar simular la impresión del ticket:', error);
    res.status(500).json({ message: 'Error al intentar imprimir el ticket', error: error.message });
  }
};

// ==========================================
// 🔎 ESTADO PÚBLICO DE TRANSFERENCIA (PARA PORTAL /transferencias)
// ==========================================
export const getPublicPedidoTransferStatus = async (req, res) => {
  try {
    const rawId = String(req.params.id || '').trim().toUpperCase().replace(/['´]/g, '-');
    if (!rawId) {
      return res.status(400).json({ message: 'Folio inválido' });
    }

    let pedido = await PasteleriaOrder.findByPk(rawId, {
      attributes: ['id', 'cliente', 'estado', 'costoTotal', 'abonos'],
    });

    if (!pedido && !rawId.startsWith('PED-')) {
      pedido = await PasteleriaOrder.findByPk(`PED-${rawId}`, {
        attributes: ['id', 'cliente', 'estado', 'costoTotal', 'abonos'],
      });
    }

    if (!pedido) {
      return res.status(404).json({ message: 'Pedido no encontrado' });
    }

    const abonosList = Array.isArray(pedido.abonos) ? pedido.abonos : [];
    const totalPagado = abonosList.reduce((sum, ab) => sum + (parseFloat(ab.monto) || 0), 0);
    const costoTotal = parseFloat(pedido.costoTotal) || 0;
    const deuda = Math.max(0, Number((costoTotal - totalPagado).toFixed(2)));
    const isCancelled = pedido.estado === 'cancelado';
    const isDelivered = pedido.estado === 'entregado';
    const estaLiquidado = !isCancelled && deuda <= 0.009;

    return res.json({
      data: {
        id: pedido.id,
        cliente: pedido.cliente || '',
        estado: pedido.estado,
        costoTotal: Number(costoTotal.toFixed(2)),
        totalPagado: Number(Math.max(0, totalPagado).toFixed(2)),
        deuda,
        estaLiquidado,
        isCancelled,
        isDelivered,
        canTransfer: !isCancelled && deuda > 0.009,
      },
    });
  } catch (error) {
    console.error('Error al consultar estado público de transferencia:', error);
    return res.status(500).json({ message: 'Error al consultar el estado del pedido' });
  }
};

// ==========================================
// 📱 GENERAR VISTA DEL TICKET DIGITAL (HTML/WHATSAPP + PDF CON CODE128)
// ==========================================
export const sharePedidoTicket = async (req, res) => {
  try {
    const { id } = req.params;
    const pedido = await PasteleriaOrder.findByPk(id);

    if (!pedido) {
      return res.status(404).send('<h1>Pedido no encontrado o expirado</h1>');
    }

    const isCancelled = pedido.estado === 'cancelado';
    const totalPagado = pedido.abonos?.reduce((sum, abono) => sum + parseFloat(abono.monto), 0) || 0;
    const costoTotal = parseFloat(pedido.costoTotal) || 0;
    const deuda = Math.max(0, Number((costoTotal - totalPagado).toFixed(2)));
    const estadoLiquidacion = isCancelled ? 'CANCELADO' : (deuda <= 0 ? 'LIQUIDADO' : 'PENDIENTE');
    const estadoBadgeClasses = isCancelled
      ? 'border-red-600 text-red-600 bg-red-50'
      : deuda <= 0
        ? 'border-emerald-600 text-emerald-700 bg-emerald-50'
        : 'border-slate-800 text-slate-800';

    const expedicionStr = formatMexicoDateTime(pedido.createdAt || new Date());
    const entregaStr = formatMexicoDateTime(pedido.fechaEntrega);
    const cashierName = await resolvePasteleriaCashierName(pedido);

    const categoriaHtml = Array.isArray(pedido.categoria)
      ? (pedido.categoria.map((c) => String(c || '').trim()).filter(Boolean).join(' / ') || 'Pastel')
      : (String(pedido.categoria || '').trim() || 'Pastel');
    const porcionesHtml = Array.isArray(pedido.porciones) ? pedido.porciones.join(' / ') : (pedido.porciones || '');
    const saboresHtml = Array.isArray(pedido.saborPan) ? pedido.saborPan.join(' / ') : (pedido.saborPan || '');
    const barcodeValue = String(pedido.id || '').trim().toUpperCase();

    const transferQuery = [
      'origen=pasteleria',
      `folio=${encodeURIComponent(barcodeValue)}`,
      ...(pedido.cliente ? [`cliente=${encodeURIComponent(String(pedido.cliente).trim())}`] : []),
      ...(!isCancelled && deuda > 0 ? [`monto=${encodeURIComponent(deuda.toFixed(2))}`] : []),
    ].join('&');
    const transferPortalUrl = `https://menu-lya.vercel.app/transferencias?${transferQuery}`;

    const htmlResponse = `
    <!DOCTYPE html>
    <html lang="es">
    <head>
      <meta charset="UTF-8">
      <meta name="viewport" content="width=device-width, initial-scale=1.0">
      <title>Ticket de Pedido #${barcodeValue} - 𝓛𝔂𝓪</title>

      <link rel="icon" type="image/png" href="https://menu-lya.vercel.app/logo.jpeg" />
      <meta property="og:title" content="Ticket de Pedido - 𝓛𝔂𝓪" />
      <meta property="og:description" content="¡Gracias por tu preferencia! Aquí tienes tu comprobante de pastelería." />
      <meta property="og:image" content="https://menu-lya.vercel.app/logo.jpeg" />
      <meta property="og:type" content="website" />

      <script src="https://cdn.tailwindcss.com"></script>
      <script>
        tailwind.config = { corePlugins: { preflight: true } }
      </script>
      <script src="https://cdn.jsdelivr.net/npm/jsbarcode@3.11.6/dist/JsBarcode.all.min.js"></script>
      <script src="https://cdnjs.cloudflare.com/ajax/libs/html2canvas/1.4.1/html2canvas.min.js"></script>
      <script src="https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js"></script>
      <style>
        @import url('https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;600;800;900&display=swap');
        body { font-family: 'Plus Jakarta Sans', sans-serif; background-color: #f8fafc; margin: 0; padding: 0; }
        #ticket-barcode { width: 100%; max-width: 300px; height: auto; display: block; margin: 0 auto; image-rendering: pixelated; }
        @media print { .no-print, .hide-in-pdf { display: none !important; } }
      </style>
    </head>
    <body class="text-slate-800 antialiased flex flex-col items-center justify-start min-h-screen pt-8 px-2 sm:px-6 select-none bg-slate-50">
      
      <div id="ticket-download-area" class="w-full flex flex-col items-center p-2 bg-transparent overflow-x-auto">
        <div class="w-full flex justify-center">
          <div id="ticket-card" style="width: 380px; min-width: 380px; max-width: 380px;" class="bg-white rounded-[2rem] shadow-xl shadow-slate-200/50 border border-slate-200 p-6 sm:p-8 relative transition-all duration-300">
            
            <div class="flex flex-col items-center mb-6 text-center">
              <div class="text-4xl mb-2 text-slate-800">🎂</div>
              <h1 class="text-6xl font-black text-slate-900 tracking-wider" style="font-family: 'Times New Roman', serif; font-style: italic; line-height: 1.15; padding-bottom: 0.15rem;">𝓛𝔂𝓪</h1>
              <p class="text-[10px] uppercase tracking-widest font-extrabold text-slate-500 mt-2">Pastelería</p>
            </div>

            <div class="space-y-2 text-sm font-medium text-slate-600 mb-6 px-1">
              <div class="flex justify-between items-start gap-4">
                <span class="shrink-0">Expedición:</span>
                <span class="text-slate-900 font-bold text-right">${expedicionStr}</span>
              </div>
              <div class="flex justify-between items-start gap-4">
                <span class="shrink-0">Entrega:</span>
                <span class="text-slate-900 font-bold text-right">${entregaStr}</span>
              </div>
              <div class="flex justify-between items-center gap-4">
                <span class="shrink-0">Atendido por:</span>
                <span class="text-slate-900 font-bold capitalize text-right break-words">${cashierName}</span>
              </div>
              <div class="flex justify-between items-start gap-4">
                <span class="shrink-0">Cliente:</span>
                <span class="text-slate-900 font-bold capitalize text-right break-words">${pedido.cliente || 'Público General'}</span>
              </div>
              <div class="flex justify-between items-center gap-4">
                <span class="shrink-0">Servicio:</span>
                <span class="text-slate-900 font-black uppercase tracking-wide text-right">${pedido.tipoEntrega || 'sucursal'}</span>
              </div>
              
              ${pedido.tipoEntrega === 'domicilio' && pedido.direccion ? `
              <div class="flex flex-col gap-1 mt-4 bg-slate-100/80 p-3 rounded-xl border border-slate-200">
                <span class="text-[10px] font-black uppercase tracking-widest text-slate-400">📍 Dirección de Entrega:</span>
                <span class="text-sm font-bold text-slate-800 leading-snug break-words">${pedido.direccion}</span>
              </div>
              ` : ''}

            </div>

            <div class="border-t border-slate-200 my-5"></div>

            <div class="space-y-3 mb-6">
              <h3 class="text-[10px] uppercase font-black tracking-widest text-slate-400 mb-3 text-center">— Detalles del Producto —</h3>
              <div class="flex justify-between items-start text-sm gap-4">
                <span class="font-bold text-slate-500 shrink-0">Categoría:</span>
                <span class="font-bold text-slate-900 text-right break-words">${categoriaHtml}</span>
              </div>
              ${porcionesHtml ? `
              <div class="flex justify-between items-start text-sm gap-4">
                <span class="font-bold text-slate-500 shrink-0">Tamaño:</span>
                <span class="font-bold text-slate-900 text-right break-words">${porcionesHtml}</span>
              </div>` : ''}
              ${saboresHtml ? `
              <div class="flex justify-between items-start text-sm gap-4">
                <span class="font-bold text-slate-500 shrink-0">Sabores:</span>
                <span class="font-bold text-slate-900 text-right break-words">${saboresHtml}</span>
              </div>` : ''}
              
              ${pedido.descripcion ? `
              <div class="mt-3 bg-slate-50 p-3 rounded-xl border border-slate-100">
                <p class="text-[11px] font-bold text-slate-400 uppercase tracking-wide mb-1">Notas:</p>
                <p class="text-xs text-slate-700 italic font-medium leading-relaxed break-words">"${pedido.descripcion}"</p>
              </div>` : ''}
            </div>

            <div class="border-t border-slate-200 my-5"></div>

            <div class="space-y-2 mb-4 px-1">
              <div class="flex justify-between items-center text-sm gap-4">
                <span class="font-bold text-slate-500 shrink-0">Subtotal:</span>
                <span class="font-bold ${isCancelled ? 'text-slate-400 line-through' : 'text-slate-800'} text-right break-words">$${costoTotal.toFixed(2)}</span>
              </div>
              <div class="flex justify-between items-center text-sm gap-4">
                <span class="font-bold text-slate-500 shrink-0">Anticipo:</span>
                <span class="font-bold ${isCancelled ? 'text-slate-400 line-through' : 'text-slate-800'} text-right break-words">$${totalPagado.toFixed(2)}</span>
              </div>
            </div>

            <div class="flex flex-col gap-2 mb-2">
              <div class="flex justify-between items-baseline pt-3 border-t border-slate-100 gap-4">
                <span class="text-base font-black text-slate-900 uppercase tracking-tight shrink-0">Restante</span>
                <span class="text-3xl font-black ${isCancelled ? 'text-slate-400 line-through' : 'text-slate-900'} tracking-tighter text-right break-all">$${deuda.toFixed(2)}</span>
              </div>
              <div class="flex justify-between items-center mt-2 gap-4">
                <span class="text-xs font-bold text-slate-500 shrink-0">Estado de Cuenta:</span>
                <span class="text-xs font-black uppercase tracking-widest px-2.5 py-1 rounded border-2 ${estadoBadgeClasses} shrink-0 text-center">
                  ${estadoLiquidacion}
                </span>
              </div>
            </div>

            ${isCancelled ? `
              <div class="bg-red-50/90 border border-red-200 p-4 rounded-2xl my-6 text-center">
                <p class="text-[10px] font-black text-red-600 uppercase tracking-widest mb-1">Pedido Cancelado</p>
                <p class="text-[11px] text-red-700 font-semibold leading-relaxed">
                  Este pedido fue cancelado. No realices pagos ni transferencias para este folio.
                </p>
              </div>
            ` : deuda > 0 ? `
              <div class="hide-in-pdf no-print bg-emerald-50/80 border border-emerald-200 p-4 rounded-2xl my-6 text-center">
                <p class="text-[10px] font-black text-emerald-700 uppercase tracking-widest mb-1.5">Pago por Transferencia</p>
                <p class="text-[11px] text-slate-600 font-medium leading-relaxed mb-3">
                  Consulta nuestras cuentas, copia la CLABE en 1 toque y envíanos tu comprobante.
                </p>
                <a href="${transferPortalUrl}" target="_blank" rel="noopener noreferrer" class="inline-flex items-center justify-center gap-2 w-full bg-emerald-600 hover:bg-emerald-700 text-white font-black py-3 px-4 rounded-xl text-xs uppercase tracking-wider shadow-md active:scale-95 transition-all no-underline">
                  💳 Ver Cuentas para Transferir
                </a>
                <p class="text-[10px] text-slate-600 font-bold italic mt-3">
                  Concepto: coloca tu folio <span class="bg-white border border-emerald-200 text-slate-900 px-1.5 py-0.5 rounded font-mono not-italic">${barcodeValue}</span>
                </p>
              </div>
            ` : ''}

            <div class="border-t border-slate-200 my-5"></div>

            <!-- CÓDIGO DE BARRAS ESCANEABLE EN PANTALLA Y PDF -->
            <div class="bg-white border border-slate-200 rounded-2xl p-4 mb-5 text-center">
              <p class="text-[10px] font-black uppercase tracking-widest text-slate-400 mb-2">Código de Recepción / Caja</p>
              <canvas id="ticket-barcode"></canvas>
              <p class="text-[10px] text-slate-500 font-semibold mt-2">
                ${isCancelled ? 'Folio de referencia / Auditoría en caja' : 'Muestra este código al recoger o realizar un abono'}
              </p>
            </div>

            <div class="text-center space-y-2 mb-6 bg-slate-50/80 p-4 rounded-2xl">
              <p class="text-[10px] font-black uppercase text-slate-500 tracking-widest">Ubicación de entrega / Sucursal</p>
              <p class="text-[11px] text-slate-600 font-medium leading-relaxed">
                Segunda Calle Ote. Nte., Nuevo Mexico,<br>30540 Pijijiapan, Chis.
              </p>
              <a href="https://maps.app.goo.gl/hTiGxsjqGc5VEr5A8?g_st=a" target="_blank" class="hide-in-pdf inline-flex items-center justify-center gap-1.5 mt-3 bg-white border border-slate-200 px-4 py-2 rounded-xl text-xs font-bold text-slate-700 shadow-sm active:scale-95 transition-all no-underline no-print">
                📍 Ver en Google Maps
              </a>
            </div>

            <div class="text-center mt-6 space-y-1">
              <p class="font-black text-slate-800 text-sm">${isCancelled ? 'Quedamos a tus órdenes' : '¡Gracias por celebrar con nosotros!'}</p>
              <p class="text-[10px] text-slate-400 font-bold uppercase tracking-widest mt-2">${isCancelled ? 'Comprobante de Cancelación' : 'Comprobante Digital de Pedido'}</p>
            </div>

          </div>
        </div>
      </div>

      <div class="h-32 w-full shrink-0 no-print"></div>

      <div class="fixed bottom-6 left-0 right-0 flex justify-center p-4 no-print z-50">
        <div class="w-full max-w-[380px] px-2 mx-auto">
          <button id="btn-descargar" onclick="descargarPDF()" class="w-full bg-slate-900 hover:bg-slate-800 text-white font-black py-4 rounded-2xl shadow-xl shadow-slate-900/20 active:scale-95 transition-all flex items-center justify-center gap-2 text-sm uppercase tracking-wider">
            📥 Descargar Comprobante PDF
          </button>
        </div>
      </div>

      <script>
        const BARCODE_VALUE = ${JSON.stringify(barcodeValue)};

        function renderTicketBarcode() {
          const canvas = document.getElementById('ticket-barcode');
          if (!canvas || typeof window.JsBarcode !== 'function') return;
          try {
            window.JsBarcode(canvas, BARCODE_VALUE, {
              format: 'CODE128',
              width: 2.4,
              height: 68,
              displayValue: true,
              font: 'monospace',
              fontOptions: 'bold',
              fontSize: 15,
              textMargin: 5,
              margin: 12,
              background: '#FFFFFF',
              lineColor: '#000000'
            });
          } catch (e) {
            console.error('Error pintando código de barras:', e);
          }
        }

        document.addEventListener('DOMContentLoaded', renderTicketBarcode);
        renderTicketBarcode();

        async function descargarPDF() {
          const btn = document.getElementById('btn-descargar');
          const originalText = btn.innerHTML;
          btn.innerHTML = '⏳ Generando...';
          btn.style.opacity = '0.7';
          btn.style.pointerEvents = 'none';

          const element = document.getElementById('ticket-card');

          try {
            renderTicketBarcode();
            window.scrollTo(0, 0);
            await document.fonts.ready;

            const canvas = await html2canvas(element, { 
              scale: 3, 
              useCORS: true, 
              backgroundColor: '#ffffff',
              scrollY: 0,
              scrollX: 0,
              onclone: (clonedDoc) => {
                clonedDoc.querySelectorAll('.hide-in-pdf').forEach((el) => el.remove());
              }
            });

            const imgData = canvas.toDataURL('image/png');

            const pdfWidth = 80; 
            const pdfHeight = (canvas.height * pdfWidth) / canvas.width; 

            const { jsPDF } = window.jspdf;
            const pdf = new jsPDF({
              orientation: 'portrait',
              unit: 'mm',
              format: [pdfWidth, pdfHeight] 
            });

            pdf.addImage(imgData, 'PNG', 0, 0, pdfWidth, pdfHeight);
            pdf.save('Ticket_Lya_Pasteleria_' + BARCODE_VALUE + '.pdf');

          } catch (err) {
            console.error("Error al generar el PDF:", err);
            alert("Hubo un error al generar el comprobante.");
          } finally {
            btn.innerHTML = originalText;
            btn.style.opacity = '1';
            btn.style.pointerEvents = 'auto';
          }
        }
      </script>
    </body>
    </html>
    `;

    res.status(200).send(htmlResponse);
  } catch (error) {
    res.status(500).send('<h3>Error al renderizar el comprobante digital</h3>');
  }
};