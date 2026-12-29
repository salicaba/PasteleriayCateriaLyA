// backend/src/modules/cash/shift.controller.js
import { Op } from 'sequelize';
import sequelize from '../../config/database.js';
import CashShift from './CashShift.model.js';
import Transaction from './Transaction.model.js';
import User from '../users/User.model.js';
import Order from '../pos/Order.model.js';
import Table from '../pos/Table.model.js';
import PasteleriaOrder from '../pasteleria/PasteleriaOrder.model.js';
import { getIO } from '../../config/socket.js';
import {
  generateShiftFolio,
  getOpenShift,
  getClosingShifts,
  getOperationKey,
  normalizeAndSumDenominations,
  calculateShiftAudit,
  fromCents,
  toCents,
} from './shift.service.js';
import {
  signShiftShare,
  verifyShiftShare,
  buildPublicShiftShareUrl,
  sendShiftClosedEmailToAdmins,
  sendShiftEmailManual,
  renderShiftTicketHtml,
} from './shift.share.js';

const emitSocketSafe = (event, payload) => {
  try {
    const io = getIO();
    if (io) io.emit(event, payload);
  } catch (err) {
    console.warn(`⚠️ Socket.io no está listo para emitir ${event}:`, err.message);
  }
};

const attachShareMeta = (shiftInstance) => {
  if (!shiftInstance) return shiftInstance;
  const plain = typeof shiftInstance.toJSON === 'function' ? shiftInstance.toJSON() : { ...shiftInstance };
  if (plain.status === 'CLOSED' && plain.id) {
    plain.shareSig = signShiftShare(plain.id);
  }
  return plain;
};

const countUniqueShiftMovements = async (shiftId) => {
  const activeShiftTxs = await Transaction.findAll({
    where: {
      shiftId,
      source: { [Op.ne]: 'MANUAL' },
      status: 'ACTIVE',
    },
    attributes: ['id', 'folio'],
  });
  return new Set(activeShiftTxs.map(getOperationKey)).size;
};

const formatShiftForClient = (
  shift,
  currentUser,
  movementCount = 0,
  { hasOpenShift = false } = {}
) => {
  const isAdmin = currentUser?.role === 'Administrador';
  const isOwner = shift.openedBy === currentUser?.id;
  const isClosingStarter = shift.closingStartedBy === currentUser?.id;
  const canManageClosing = isOwner || isClosingStarter || isAdmin;
  const isClosing = shift.status === 'CLOSING';

  const rawDenoms = Array.isArray(shift.denominations) ? shift.denominations : [];
  const draftPieces = rawDenoms.reduce((sum, d) => sum + (Number(d?.count) || 0), 0);
  const hasDraftCount = isClosing && (draftPieces > 0 || Boolean(shift.closingNotes));

  return {
    id: shift.id,
    folio: shift.folio,
    status: shift.status,
    isClosing,
    openedAt: shift.openedAt,
    openingAmount: Number(shift.openingAmount),
    openingNotes: shift.openingNotes,
    openedBy: shift.openedBy,
    opener: shift.opener || null,
    closingStartedBy: shift.closingStartedBy || null,
    closingStartedAt: shift.closingStartedAt || null,
    closingStarter: shift.closingStarter || null,
    movementCount,
    canClose: isOwner || isAdmin,
    canManageClosing,
    canCancelClosing: isClosing && canManageClosing && !hasOpenShift,
    hasDraftCount,
    draftPieces: isClosing && canManageClosing ? draftPieces : 0,
    draftCountedAmount:
      isClosing && canManageClosing && shift.countedAmount !== null && shift.countedAmount !== undefined
        ? Number(shift.countedAmount)
        : null,
    draftDenominations: isClosing && canManageClosing ? shift.denominations || null : null,
    draftClosingNotes: isClosing && canManageClosing ? shift.closingNotes || '' : '',
  };
};

/**
 * GET /api/cash/shifts/current
 * ARQUEO CIEGO: Devuelve el turno OPEN actual (si existe) y los turnos en CLOSING congelados.
 * JAMÁS devuelve efectivo esperado ni transferencias.
 */
export const getCurrentShift = async (req, res) => {
  try {
    const [openShift, closingShifts] = await Promise.all([
      getOpenShift({ includeOpener: true, includeClosingStarter: true }),
      getClosingShifts({ includeOpener: true, includeClosingStarter: true }),
    ]);

    const hasOpenShift = Boolean(openShift);

    const [openMovementCount, closingCounts] = await Promise.all([
      openShift ? countUniqueShiftMovements(openShift.id) : Promise.resolve(0),
      Promise.all(closingShifts.map((s) => countUniqueShiftMovements(s.id))),
    ]);

    const formattedOpen = openShift
      ? formatShiftForClient(openShift, req.user, openMovementCount, { hasOpenShift })
      : null;

    const formattedClosing = closingShifts.map((s, idx) =>
      formatShiftForClient(s, req.user, closingCounts[idx] || 0, { hasOpenShift })
    );

    return res.json({
      hasOpenShift,
      shift: formattedOpen,
      closingShifts: formattedClosing,
    });
  } catch (error) {
    console.error('❌ ERROR EN getCurrentShift:', error);
    return res.status(500).json({ message: 'Error al consultar turno activo', error: error.message });
  }
};

/**
 * POST /api/cash/shifts/open
 * Permite abrir un turno OPEN inmediatamente aunque haya turnos anteriores en CLOSING (relevo).
 */
export const openShift = async (req, res) => {
  try {
    const { openingAmount, openingNotes } = req.body;
    const parsedAmount = Number(openingAmount);

    if (openingAmount === undefined || openingAmount === null || Number.isNaN(parsedAmount) || parsedAmount < 0) {
      return res.status(400).json({ message: 'El fondo inicial debe ser un número mayor o igual a $0.00.' });
    }

    const existingOpen = await getOpenShift({
      includeOpener: true,
      includeClosingStarter: true,
    });

    if (existingOpen) {
      const movementCount = await countUniqueShiftMovements(existingOpen.id);
      return res.status(409).json({
        code: 'SHIFT_ALREADY_OPEN',
        message: `Ya existe un turno abierto (${existingOpen.folio}) por ${existingOpen.opener?.fullName || 'otro usuario'}.`,
        shift: formatShiftForClient(existingOpen, req.user, movementCount, { hasOpenShift: true }),
      });
    }

    const createdShift = await sequelize.transaction(async (t) => {
      const folio = await generateShiftFolio(t);
      return CashShift.create(
        {
          folio,
          status: 'OPEN',
          openedBy: req.user.id,
          openedAt: new Date(),
          openingAmount: fromCents(toCents(parsedAmount)),
          openingNotes: openingNotes ? String(openingNotes).trim() : null,
        },
        { transaction: t }
      );
    });

    const fullShift = await CashShift.findByPk(createdShift.id, {
      include: [{ model: User, as: 'opener', attributes: ['id', 'fullName', 'username', 'role'] }],
    });

    const payload = {
      id: fullShift.id,
      folio: fullShift.folio,
      status: fullShift.status,
      openedAt: fullShift.openedAt,
      openingAmount: Number(fullShift.openingAmount),
      openedBy: fullShift.openedBy,
      opener: fullShift.opener,
    };

    emitSocketSafe('cash:shift_opened', payload);
    emitSocketSafe('cash:updated', { action: 'shift_opened', shiftId: fullShift.id });

    return res.status(201).json({
      message: 'Turno abierto correctamente.',
      shift: formatShiftForClient(fullShift, req.user, 0, { hasOpenShift: true }),
    });
  } catch (error) {
    if (error.name === 'SequelizeUniqueConstraintError' || error?.original?.code === '23505') {
      const existingOpen = await getOpenShift({
        includeOpener: true,
        includeClosingStarter: true,
      });
      if (existingOpen) {
        const movementCount = await countUniqueShiftMovements(existingOpen.id);
        return res.status(409).json({
          code: 'SHIFT_ALREADY_OPEN',
          message: 'Otro dispositivo acaba de abrir un turno de caja.',
          shift: formatShiftForClient(existingOpen, req.user, movementCount, { hasOpenShift: true }),
        });
      }
      return res.status(409).json({
        message: 'Conflicto de índice único en CashShifts. Verifica que el índice solo aplique a status = OPEN.',
      });
    }
    console.error('❌ ERROR EN openShift:', error);
    return res.status(500).json({ message: 'Error al abrir turno de caja', error: error.message });
  }
};

/**
 * POST /api/cash/shifts/:id/start-close
 * Congela el turno en CLOSING. Desde este instante queda inmutable y otro cajero puede abrir relevo.
 */
export const startCloseShift = async (req, res) => {
  try {
    const { id } = req.params;

    const updatedShift = await sequelize.transaction(async (t) => {
      const shift = await CashShift.findByPk(id, {
        transaction: t,
        lock: t.LOCK.UPDATE,
      });

      if (!shift) {
        const err = new Error('Turno de caja no encontrado.');
        err.statusCode = 404;
        throw err;
      }

      if (shift.status === 'CLOSED') {
        const err = new Error('Este turno ya fue cerrado y es inmutable.');
        err.statusCode = 409;
        err.code = 'SHIFT_ALREADY_CLOSED';
        throw err;
      }

      const isOwner = shift.openedBy === req.user.id;
      const isClosingStarter = shift.closingStartedBy === req.user.id;
      const isAdmin = req.user.role === 'Administrador';

      if (!isOwner && !isClosingStarter && !isAdmin) {
        const err = new Error('Solo quien abrió el turno o un Administrador pueden gestionar el corte.');
        err.statusCode = 403;
        throw err;
      }

      if (shift.status === 'CLOSING') {
        if (shift.closingStartedBy && shift.closingStartedBy !== req.user.id && !isOwner && !isAdmin) {
          const starter = await User.findByPk(shift.closingStartedBy, {
            attributes: ['fullName', 'username'],
            transaction: t,
          });
          const who = starter?.fullName || starter?.username || 'otro usuario';
          const err = new Error(`El corte ya está siendo realizado por ${who}.`);
          err.statusCode = 409;
          err.code = 'SHIFT_CLOSING_IN_PROGRESS';
          throw err;
        }
        return shift;
      }

      await shift.update(
        {
          status: 'CLOSING',
          closingStartedBy: req.user.id,
          closingStartedAt: new Date(),
        },
        { transaction: t }
      );

      return shift;
    });

    const [fullShift, openShift] = await Promise.all([
      CashShift.findByPk(updatedShift.id, {
        include: [
          { model: User, as: 'opener', attributes: ['id', 'fullName', 'username', 'role'] },
          { model: User, as: 'closingStarter', attributes: ['id', 'fullName', 'username', 'role'] },
        ],
      }),
      getOpenShift(),
    ]);
    const movementCount = await countUniqueShiftMovements(fullShift.id);

    emitSocketSafe('cash:shift_closing', {
      id: fullShift.id,
      folio: fullShift.folio,
      status: fullShift.status,
      closingStartedBy: fullShift.closingStartedBy,
      closingStartedAt: fullShift.closingStartedAt,
      closingStarter: fullShift.closingStarter,
    });
    emitSocketSafe('cash:updated', { action: 'shift_closing', shiftId: fullShift.id });

    return res.json({
      message: 'Turno congelado para conteo. Otro cajero ya puede abrir relevo si necesita cobrar.',
      shift: formatShiftForClient(fullShift, req.user, movementCount, {
        hasOpenShift: Boolean(openShift),
      }),
    });
  } catch (error) {
    if (error.statusCode) {
      return res.status(error.statusCode).json({
        message: error.message,
        code: error.code || undefined,
      });
    }
    console.error('❌ ERROR EN startCloseShift:', error);
    return res.status(500).json({ message: 'Error al iniciar el corte de caja', error: error.message });
  }
};

/**
 * PATCH /api/cash/shifts/:id/draft-count
 * Guarda en BD el avance del conteo ciego sin cerrar el turno (permite pausar o cambiar de dispositivo).
 */
export const saveDraftCount = async (req, res) => {
  try {
    const { id } = req.params;
    const { denominations, closingNotes } = req.body || {};

    const { items: normalizedDenoms, countedAmount } =
      normalizeAndSumDenominations(denominations);

    const updatedShift = await sequelize.transaction(async (t) => {
      const shift = await CashShift.findByPk(id, {
        transaction: t,
        lock: t.LOCK.UPDATE,
      });

      if (!shift) {
        const err = new Error('Turno de caja no encontrado.');
        err.statusCode = 404;
        throw err;
      }

      if (shift.status === 'CLOSED') {
        const err = new Error('Este turno ya fue cerrado definitivamente.');
        err.statusCode = 409;
        err.code = 'SHIFT_ALREADY_CLOSED';
        throw err;
      }

      if (shift.status !== 'CLOSING') {
        const err = new Error('El turno debe estar en proceso de corte para guardar borrador.');
        err.statusCode = 409;
        err.code = 'SHIFT_NOT_CLOSING';
        throw err;
      }

      const isAllowed =
        shift.openedBy === req.user.id ||
        shift.closingStartedBy === req.user.id ||
        req.user.role === 'Administrador';

      if (!isAllowed) {
        const err = new Error('No tienes permiso para guardar el conteo de este turno.');
        err.statusCode = 403;
        throw err;
      }

      await shift.update(
        {
          denominations: normalizedDenoms,
          countedAmount,
          closingNotes: closingNotes ? String(closingNotes).trim() : null,
        },
        { transaction: t }
      );

      return shift;
    });

    const [fullShift, openShift] = await Promise.all([
      CashShift.findByPk(updatedShift.id, {
        include: [
          { model: User, as: 'opener', attributes: ['id', 'fullName', 'username', 'role'] },
          { model: User, as: 'closingStarter', attributes: ['id', 'fullName', 'username', 'role'] },
        ],
      }),
      getOpenShift(),
    ]);
    const movementCount = await countUniqueShiftMovements(fullShift.id);

    emitSocketSafe('cash:shift_draft_saved', {
      id: fullShift.id,
      folio: fullShift.folio,
      updatedBy: req.user.id,
    });

    return res.json({
      message: 'Borrador de conteo guardado.',
      shift: formatShiftForClient(fullShift, req.user, movementCount, {
        hasOpenShift: Boolean(openShift),
      }),
    });
  } catch (error) {
    if (error.statusCode) {
      return res.status(error.statusCode).json({
        message: error.message,
        code: error.code || undefined,
      });
    }
    console.error('❌ ERROR EN saveDraftCount:', error);
    return res.status(500).json({ message: 'Error al guardar borrador del conteo', error: error.message });
  }
};

/**
 * POST /api/cash/shifts/:id/cancel-close
 * Regresa un turno de CLOSING a OPEN solo si todavía no se ha abierto un turno de relevo.
 */
export const cancelCloseShift = async (req, res) => {
  try {
    const { id } = req.params;

    const updatedShift = await sequelize.transaction(async (t) => {
      const shift = await CashShift.findByPk(id, {
        transaction: t,
        lock: t.LOCK.UPDATE,
      });

      if (!shift) {
        const err = new Error('Turno de caja no encontrado.');
        err.statusCode = 404;
        throw err;
      }

      if (shift.status === 'CLOSED') {
        const err = new Error('Este turno ya fue cerrado definitivamente y no se puede reabrir.');
        err.statusCode = 409;
        err.code = 'SHIFT_ALREADY_CLOSED';
        throw err;
      }

      const isAllowed =
        shift.openedBy === req.user.id ||
        shift.closingStartedBy === req.user.id ||
        req.user.role === 'Administrador';

      if (!isAllowed) {
        const err = new Error('Solo quien abrió el turno, quien inició el corte o un Administrador pueden cancelarlo.');
        err.statusCode = 403;
        throw err;
      }

      if (shift.status === 'OPEN') {
        return shift;
      }

      // Candado: si ya hay un turno de relevo abierto, no se puede regresar este a OPEN
      const otherOpen = await CashShift.findOne({
        where: {
          status: 'OPEN',
          id: { [Op.ne]: shift.id },
        },
        transaction: t,
      });

      if (otherOpen) {
        const err = new Error(
          `No puedes cancelar este corte porque ya existe un turno de relevo abierto (${otherOpen.folio}). Finaliza el conteo para cerrarlo.`
        );
        err.statusCode = 409;
        err.code = 'REPLACEMENT_SHIFT_ALREADY_OPEN';
        throw err;
      }

      await shift.update(
        {
          status: 'OPEN',
          closingStartedBy: null,
          closingStartedAt: null,
          denominations: null,
          countedAmount: null,
          closingNotes: null,
        },
        { transaction: t }
      );

      return shift;
    });

    const fullShift = await CashShift.findByPk(updatedShift.id, {
      include: [
        { model: User, as: 'opener', attributes: ['id', 'fullName', 'username', 'role'] },
        { model: User, as: 'closingStarter', attributes: ['id', 'fullName', 'username', 'role'] },
      ],
    });
    const movementCount = await countUniqueShiftMovements(fullShift.id);

    emitSocketSafe('cash:shift_closing_cancelled', {
      id: fullShift.id,
      folio: fullShift.folio,
      status: fullShift.status,
    });
    emitSocketSafe('cash:updated', { action: 'shift_closing_cancelled', shiftId: fullShift.id });

    return res.json({
      message: 'Proceso de corte cancelado. Este turno vuelve a aceptar cobros.',
      shift: formatShiftForClient(fullShift, req.user, movementCount, { hasOpenShift: true }),
    });
  } catch (error) {
    if (error.statusCode) {
      return res.status(error.statusCode).json({
        message: error.message,
        code: error.code || undefined,
      });
    }
    console.error('❌ ERROR EN cancelCloseShift:', error);
    return res.status(500).json({ message: 'Error al cancelar el corte de caja', error: error.message });
  }
};

/**
 * POST /api/cash/shifts/:id/close
 * Cierre definitivo con Arqueo Ciego + Correo automático a Administradores.
 */
export const closeShift = async (req, res) => {
  try {
    const { id } = req.params;
    const { denominations, closingNotes } = req.body;

    const { items: normalizedDenoms, countedAmount, countedCents } =
      normalizeAndSumDenominations(denominations);

    const closedShift = await sequelize.transaction(async (t) => {
      const shift = await CashShift.findByPk(id, {
        transaction: t,
        lock: t.LOCK.UPDATE,
      });

      if (!shift) {
        const err = new Error('Turno de caja no encontrado.');
        err.statusCode = 404;
        throw err;
      }

      if (shift.status === 'CLOSED') {
        const err = new Error('Este turno ya fue cerrado y es inmutable.');
        err.statusCode = 409;
        err.code = 'SHIFT_ALREADY_CLOSED';
        throw err;
      }

      const isOwner = shift.openedBy === req.user.id;
      const isAdmin = req.user.role === 'Administrador';
      if (!isOwner && !isAdmin) {
        const err = new Error('Solo quien abrió el turno o un Administrador pueden realizar el corte.');
        err.statusCode = 403;
        throw err;
      }

      const transactions = await Transaction.findAll({
        where: { shiftId: shift.id },
        include: [
          { model: User, as: 'creator', attributes: ['id', 'fullName', 'username', 'role'] },
          { model: User, as: 'canceller', attributes: ['id', 'fullName', 'username', 'role'] },
        ],
        order: [['createdAt', 'ASC']],
        transaction: t,
      });

      const audit = calculateShiftAudit(shift, transactions);
      const differenceCents = countedCents - audit.expectedCashCents;
      const difference = fromCents(differenceCents);

      const differenceStatus =
        differenceCents === 0 ? 'BALANCED' : differenceCents < 0 ? 'SHORTAGE' : 'SURPLUS';

      const closedAt = new Date();

      await shift.update(
        {
          status: 'CLOSED',
          closingStartedBy: shift.closingStartedBy || req.user.id,
          closingStartedAt: shift.closingStartedAt || closedAt,
          closedBy: req.user.id,
          closedAt,
          countedAmount,
          denominations: normalizedDenoms,
          closingNotes: closingNotes ? String(closingNotes).trim() : null,

          expectedCash: audit.expectedCash,
          difference,
          cashSalesTotal: audit.cashSalesTotal,
          cashRefundsTotal: audit.cashRefundsTotal,
          cafeteriaCashTotal: audit.cafeteriaCashTotal,
          pasteleriaCashTotal: audit.pasteleriaCashTotal,
          transferTotal: audit.transferTotal,
          transferCafeteriaTotal: audit.transferCafeteriaTotal,
          transferPasteleriaTotal: audit.transferPasteleriaTotal,
          cardTotal: audit.cardTotal,
          cancelledCount: audit.cancelledCount,
          cancelledAmount: audit.cancelledAmount,
          refundsCount: audit.refundsCount,
          refundsAmount: audit.refundsAmount,
          auditSnapshot: {
            differenceStatus,
            activeIncomeCount: audit.activeIncomeCount,
            byUser: audit.byUser,
            closedBySelf: isOwner,
          },
        },
        { transaction: t }
      );

      return shift;
    });

    const fullClosedShift = await CashShift.findByPk(closedShift.id, {
      include: [
        { model: User, as: 'opener', attributes: ['id', 'fullName', 'username', 'role'] },
        { model: User, as: 'closer', attributes: ['id', 'fullName', 'username', 'role'] },
        { model: User, as: 'closingStarter', attributes: ['id', 'fullName', 'username', 'role'] },
      ],
    });

    const shiftWithShare = attachShareMeta(fullClosedShift);
    const publicShareUrl = buildPublicShiftShareUrl(req, fullClosedShift.id);

    emitSocketSafe('cash:shift_closed', {
      id: fullClosedShift.id,
      folio: fullClosedShift.folio,
      closedAt: fullClosedShift.closedAt,
      closedBy: fullClosedShift.closedBy,
      closer: fullClosedShift.closer,
    });
    emitSocketSafe('cash:updated', { action: 'shift_closed', shiftId: fullClosedShift.id });

    sendShiftClosedEmailToAdmins(shiftWithShare, publicShareUrl).catch((err) =>
      console.error('⚠️ Fallo al notificar corte por correo:', err.message)
    );

    return res.json({
      message: 'Corte de turno confirmado y guardado definitivamente.',
      shift: shiftWithShare,
    });
  } catch (error) {
    if (error.statusCode) {
      return res.status(error.statusCode).json({
        message: error.message,
        code: error.code || undefined,
      });
    }
    console.error('❌ ERROR EN closeShift:', error);
    return res.status(500).json({ message: 'Error al cerrar turno de caja', error: error.message });
  }
};

/**
 * GET /api/cash/shifts
 * SOLO ADMINISTRADOR: Historial de cortes.
 */
export const getShiftsHistory = async (req, res) => {
  try {
    const { startDate, endDate, status } = req.query;
    const whereClause = {};

    if (status && ['OPEN', 'CLOSING', 'CLOSED'].includes(status)) {
      whereClause.status = status;
    } else {
      whereClause.status = 'CLOSED';
    }

    if (startDate && endDate) {
      const start = new Date(`${startDate}T00:00:00.000-06:00`);
      const end = new Date(`${endDate}T23:59:59.999-06:00`);
      whereClause.openedAt = { [Op.between]: [start, end] };
    } else if (startDate) {
      const start = new Date(`${startDate}T00:00:00.000-06:00`);
      whereClause.openedAt = { [Op.gte]: start };
    } else if (endDate) {
      const end = new Date(`${endDate}T23:59:59.999-06:00`);
      whereClause.openedAt = { [Op.lte]: end };
    }

    const shifts = await CashShift.findAll({
      where: whereClause,
      include: [
        { model: User, as: 'opener', attributes: ['id', 'fullName', 'username', 'role'] },
        { model: User, as: 'closer', attributes: ['id', 'fullName', 'username', 'role'] },
      ],
      order: [['openedAt', 'DESC']],
    });

    return res.json(shifts.map(attachShareMeta));
  } catch (error) {
    console.error('❌ ERROR EN getShiftsHistory:', error);
    return res.status(500).json({ message: 'Error al obtener historial de cortes', error: error.message });
  }
};

/**
 * GET /api/cash/shifts/:id
 * SOLO ADMINISTRADOR: Auditoría completa de un corte.
 */
export const getShiftAuditDetail = async (req, res) => {
  try {
    const { id } = req.params;

    const shift = await CashShift.findByPk(id, {
      include: [
        { model: User, as: 'opener', attributes: ['id', 'fullName', 'username', 'role'] },
        { model: User, as: 'closer', attributes: ['id', 'fullName', 'username', 'role'] },
      ],
    });

    if (!shift) {
      return res.status(404).json({ message: 'Corte de caja no encontrado.' });
    }

    const transactions = await Transaction.findAll({
      where: {
        shiftId: shift.id,
        source: { [Op.ne]: 'MANUAL' },
      },
      include: [
        { model: User, as: 'creator', attributes: ['id', 'fullName', 'username', 'role'] },
        { model: User, as: 'canceller', attributes: ['id', 'fullName', 'username', 'role'] },
      ],
      order: [['createdAt', 'DESC']],
    });

    const posOrderIds = [
      ...new Set(
        transactions
          .map((t) => t.referenceId)
          .filter((ref) => ref && !String(ref).startsWith('PED-'))
      ),
    ];

    const pasteleriaOrderIds = [
      ...new Set(
        transactions
          .map((t) => t.referenceId)
          .filter((ref) => ref && String(ref).startsWith('PED-'))
      ),
    ];

    const [posOrders, pasteleriaOrders] = await Promise.all([
      posOrderIds.length > 0
        ? Order.findAll({
            where: { id: posOrderIds },
            include: [{ model: Table, as: 'table', required: false }],
          })
        : Promise.resolve([]),
      pasteleriaOrderIds.length > 0
        ? PasteleriaOrder.findAll({
            where: { id: pasteleriaOrderIds },
            attributes: ['id', 'cliente', 'telefono', 'fechaEntrega', 'costoTotal', 'estado'],
          })
        : Promise.resolve([]),
    ]);

    const posOrdersMap = new Map(posOrders.map((o) => [String(o.id), o.toJSON ? o.toJSON() : o]));
    const pasteleriaOrdersMap = new Map(
      pasteleriaOrders.map((p) => [String(p.id), p.toJSON ? p.toJSON() : p])
    );

    const enrichedTransactions = transactions.map((tx) => {
      const txJSON = tx.toJSON ? tx.toJSON() : tx;
      const refId = txJSON.referenceId ? String(txJSON.referenceId) : null;
      if (refId) {
        if (refId.startsWith('PED-')) {
          txJSON.pasteleriaOrder = pasteleriaOrdersMap.get(refId) || null;
        } else {
          txJSON.posOrder = posOrdersMap.get(refId) || null;
        }
      }
      return txJSON;
    });

    return res.json({
      shift: attachShareMeta(shift),
      transactions: enrichedTransactions,
    });
  } catch (error) {
    console.error('❌ ERROR EN getShiftAuditDetail:', error);
    return res.status(500).json({ message: 'Error al obtener auditoría del corte', error: error.message });
  }
};

/**
 * GET /api/cash/shifts/:id/share?sig=...
 */
export const shareShiftTicket = async (req, res) => {
  try {
    const { id } = req.params;
    const { sig } = req.query;

    if (!verifyShiftShare(id, sig)) {
      return res
        .status(403)
        .send('<h2 style="font-family:sans-serif;text-align:center;margin-top:40px;">Enlace de corte inválido o no autorizado.</h2>');
    }

    const shift = await CashShift.findByPk(id, {
      include: [
        { model: User, as: 'opener', attributes: ['id', 'fullName', 'username', 'role'] },
        { model: User, as: 'closer', attributes: ['id', 'fullName', 'username', 'role'] },
      ],
    });

    if (!shift) {
      return res
        .status(404)
        .send('<h2 style="font-family:sans-serif;text-align:center;margin-top:40px;">Corte de caja no encontrado.</h2>');
    }

    if (shift.status !== 'CLOSED') {
      return res
        .status(403)
        .send('<h2 style="font-family:sans-serif;text-align:center;margin-top:40px;">Este turno aún no ha sido cerrado definitivamente.</h2>');
    }

    res.status(200).send(renderShiftTicketHtml(shift));
  } catch (error) {
    console.error('❌ ERROR EN shareShiftTicket:', error);
    res
      .status(500)
      .send('<h3 style="font-family:sans-serif;text-align:center;margin-top:40px;">Error al renderizar el comprobante del corte.</h3>');
  }
};

/**
 * POST /api/cash/shifts/:id/print
 */
export const printShiftTicket = async (req, res) => {
  try {
    const { id } = req.params;
    const shift = await CashShift.findByPk(id, {
      include: [
        { model: User, as: 'opener', attributes: ['id', 'fullName', 'username', 'role'] },
        { model: User, as: 'closer', attributes: ['id', 'fullName', 'username', 'role'] },
      ],
    });

    if (!shift) {
      return res.status(404).json({ message: 'Corte de caja no encontrado.' });
    }

    if (shift.status !== 'CLOSED') {
      return res.status(400).json({
        message: 'Solo se pueden imprimir cortes ya cerrados.',
      });
    }

    const isAuthorized =
      req.user.role === 'Administrador' ||
      shift.openedBy === req.user.id ||
      shift.closedBy === req.user.id;

    if (!isAuthorized) {
      return res.status(403).json({ message: 'No tienes permiso para imprimir este corte.' });
    }

    const fmtDate = (d) =>
      d
        ? new Date(d).toLocaleString('es-MX', {
            timeZone: 'America/Mexico_City',
            day: '2-digit',
            month: '2-digit',
            year: 'numeric',
            hour: '2-digit',
            minute: '2-digit',
            hour12: true,
          })
        : 'N/A';

    const money = (v) => `$${Number(v || 0).toFixed(2)}`;
    const diff = Number(shift.difference || 0);
    const diffLabel =
      Math.abs(diff) < 0.009
        ? 'CUADRADO ($0.00)'
        : diff < 0
        ? `FALTANTE (-${money(Math.abs(diff))})`
        : `SOBRANTE (+${money(diff)})`;

    const denomsUsed = Array.isArray(shift.denominations)
      ? shift.denominations.filter((d) => Number(d.count) > 0)
      : [];

    console.log('\n==========================================');
    console.log('                  𝓛𝔂𝓪');
    console.log('        Pastelería & Cafetería');
    console.log('            CORTE DE CAJA');
    console.log('------------------------------------------');
    console.log(`Folio:      ${shift.folio}`);
    console.log(`Apertura:   ${fmtDate(shift.openedAt)}`);
    console.log(`Abrió:      ${shift.opener?.fullName || shift.opener?.username || 'N/A'}`);
    console.log(`Cierre:     ${fmtDate(shift.closedAt)}`);
    console.log(`Cerró:      ${shift.closer?.fullName || shift.closer?.username || 'N/A'}`);
    console.log('------------------------------------------');
    console.log('CAJÓN FÍSICO (EFECTIVO):');
    console.log(`Fondo Inicial:    ${money(shift.openingAmount)}`);
    console.log(`+ Cobros Efect.:  ${money(shift.cashSalesTotal)}`);
    console.log(`- Devol. Efect.:  ${money(shift.cashRefundsTotal)}`);
    console.log(`= Esperado:       ${money(shift.expectedCash)}`);
    console.log(`Contado Físico:   ${money(shift.countedAmount)}`);
    console.log(`Resultado:        ${diffLabel}`);
    console.log('------------------------------------------');
    console.log('EFECTIVO POR MÓDULO (NETO):');
    console.log(`Cafetería:        ${money(shift.cafeteriaCashTotal)}`);
    console.log(`Pastelería:       ${money(shift.pasteleriaCashTotal)}`);
    console.log('------------------------------------------');
    console.log('TRANSFERENCIAS (VERIFICAR EN BANCO):');
    console.log(`Cafetería:        ${money(shift.transferCafeteriaTotal)}`);
    console.log(`Pastelería:       ${money(shift.transferPasteleriaTotal)}`);
    console.log(`Total Transf.:    ${money(shift.transferTotal)}`);
    console.log('------------------------------------------');
    console.log('AUDITORÍA DE CANCELACIONES:');
    console.log(`Cancelaciones:    ${shift.cancelledCount} (${money(shift.cancelledAmount)})`);
    console.log(`Devoluciones:     ${shift.refundsCount} (${money(shift.refundsAmount)})`);
    if (denomsUsed.length > 0) {
      console.log('------------------------------------------');
      console.log('DENOMINACIONES DECLARADAS:');
      denomsUsed.forEach((d) => {
        console.log(`${String(d.count).padStart(3, ' ')} x $${Number(d.denom).toFixed(d.denom < 1 ? 2 : 0).padEnd(6, ' ')} = ${money(d.subtotal)}`);
      });
    }
    if (shift.closingNotes) {
      console.log('------------------------------------------');
      console.log(`Notas: ${shift.closingNotes}`);
    }
    console.log('------------------------------------------');
    console.log('        *** CORTE INMUTABLE ***');
    console.log('==========================================\n');

    return res.json({ message: 'Ticket de corte enviado a impresión correctamente.' });
  } catch (error) {
    console.error('❌ ERROR EN printShiftTicket:', error);
    return res.status(500).json({ message: 'Error al imprimir ticket de corte', error: error.message });
  }
};

/**
 * POST /api/cash/shifts/:id/email
 */
export const emailShiftReport = async (req, res) => {
  try {
    const { id } = req.params;
    const { targetEmail } = req.body || {};

    const shift = await CashShift.findByPk(id, {
      include: [
        { model: User, as: 'opener', attributes: ['id', 'fullName', 'username', 'role'] },
        { model: User, as: 'closer', attributes: ['id', 'fullName', 'username', 'role'] },
      ],
    });

    if (!shift) {
      return res.status(404).json({ message: 'Corte de caja no encontrado.' });
    }

    if (shift.status !== 'CLOSED') {
      return res.status(400).json({ message: 'Solo se pueden enviar por correo cortes ya cerrados.' });
    }

    const isAuthorized =
      req.user.role === 'Administrador' ||
      shift.openedBy === req.user.id ||
      shift.closedBy === req.user.id;

    if (!isAuthorized) {
      return res.status(403).json({ message: 'No tienes permiso para enviar este corte por correo.' });
    }

    const shareUrl = buildPublicShiftShareUrl(req, shift.id);
    const result = await sendShiftEmailManual({ shift, shareUrl, targetEmail });

    return res.json({
      message: targetEmail
        ? `Corte enviado correctamente a ${String(targetEmail).trim()}`
        : `Corte enviado correctamente a ${result.sentCount} administrador(es)`,
      ...result,
    });
  } catch (error) {
    if (error.statusCode) {
      return res.status(error.statusCode).json({ message: error.message });
    }
    console.error('❌ ERROR EN emailShiftReport:', error);
    return res.status(500).json({ message: 'Error al enviar el corte por correo', error: error.message });
  }
};