// backend/src/modules/cash/shift.service.js
import { Op } from 'sequelize';
import CashShift from './CashShift.model.js';
import User from '../users/User.model.js';

export const MXN_DENOMINATIONS = [1000, 500, 200, 100, 50, 20, 10, 5, 2, 1, 0.5];

export const toCents = (value) => Math.round((Number(value) || 0) * 100);
export const fromCents = (cents) => Number((cents / 100).toFixed(2));

export const getLocalParts = (date = new Date()) => {
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Mexico_City',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  });

  const parts = Object.fromEntries(
    formatter.formatToParts(date).map((p) => [p.type, p.value])
  );

  return {
    year: parts.year,
    month: parts.month,
    day: parts.day,
    hour: parts.hour,
    minute: parts.minute,
    second: parts.second,
    dateStr: `${parts.year}-${parts.month}-${parts.day}`,
  };
};

export const generateShiftFolio = async (transaction = null) => {
  const { year, month, day, dateStr } = getLocalParts();
  const startOfDay = new Date(`${dateStr}T00:00:00.000-06:00`);
  const endOfDay = new Date(`${dateStr}T23:59:59.999-06:00`);

  const todayCount = await CashShift.count({
    where: {
      openedAt: { [Op.between]: [startOfDay, endOfDay] },
    },
    transaction,
  });

  const seq = String(todayCount + 1).padStart(2, '0');
  const suffix = Date.now().toString().slice(-3);
  return `CRT-${year.slice(-2)}${month}${day}-${seq}-${suffix}`;
};

export const getOperationKey = (tx) => {
  const rawFolio = String(tx.folio || '').trim().toUpperCase();
  if (rawFolio.startsWith('CAF-') || rawFolio.startsWith('PAS-')) {
    return `POS_${rawFolio.replace(/^(CAF-|PAS-)/, '')}`;
  }
  return `TX_${tx.id}`;
};

const buildShiftIncludes = ({
  includeOpener = false,
  includeClosingStarter = false,
} = {}) => {
  const include = [];
  if (includeOpener) {
    include.push({ model: User, as: 'opener', attributes: ['id', 'fullName', 'username', 'role'] });
  }
  if (includeClosingStarter) {
    include.push({ model: User, as: 'closingStarter', attributes: ['id', 'fullName', 'username', 'role'] });
  }
  return include.length > 0 ? include : undefined;
};

/**
 * Obtiene el único turno OPEN habilitado para recibir cobros, abonos o reembolsos.
 */
export const getOpenShift = async ({
  transaction = null,
  includeOpener = false,
  includeClosingStarter = false,
} = {}) => {
  return CashShift.findOne({
    where: { status: 'OPEN' },
    include: buildShiftIncludes({ includeOpener, includeClosingStarter }),
    transaction,
  });
};

/**
 * Obtiene los turnos congelados en proceso de conteo ciego (CLOSING).
 */
export const getClosingShifts = async ({
  transaction = null,
  includeOpener = false,
  includeClosingStarter = false,
} = {}) => {
  return CashShift.findAll({
    where: { status: 'CLOSING' },
    include: buildShiftIncludes({ includeOpener, includeClosingStarter }),
    order: [
      ['closingStartedAt', 'ASC'],
      ['openedAt', 'ASC'],
    ],
    transaction,
  });
};

/**
 * Alias de compatibilidad: devuelve el turno operativo OPEN actual.
 */
export const getActiveShift = (options = {}) => getOpenShift(options);

/**
 * Exige un turno en estado OPEN para registrar cobros, abonos o devoluciones.
 * Si no hay turno OPEN (aunque exista uno anterior en CLOSING), devuelve 409 NO_OPEN_SHIFT
 * para que el frontend dispare el Modal Rápido de Apertura de relevo y reintente sin perder el cobro.
 */
export const requireActiveShift = async ({ transaction = null } = {}) => {
  const openShift = await getOpenShift({
    transaction,
    includeOpener: true,
  });

  if (openShift) {
    return openShift;
  }

  const pendingClosing = await CashShift.findOne({
    where: { status: 'CLOSING' },
    include: buildShiftIncludes({ includeOpener: true, includeClosingStarter: true }),
    order: [['closingStartedAt', 'DESC']],
    transaction,
  });

  if (pendingClosing) {
    const who =
      pendingClosing.closingStarter?.fullName ||
      pendingClosing.closingStarter?.username ||
      pendingClosing.opener?.fullName ||
      'el cajero anterior';
    const err = new Error(
      `El turno anterior (${pendingClosing.folio}) está en conteo por ${who} y ya quedó congelado. Abre tu nuevo turno con tu fondo inicial para registrar este cobro.`
    );
    err.statusCode = 409;
    err.code = 'NO_OPEN_SHIFT';
    throw err;
  }

  const err = new Error('No hay un turno de caja abierto. Abre caja para registrar este cobro o devolución.');
  err.statusCode = 409;
  err.code = 'NO_OPEN_SHIFT';
  throw err;
};

export const normalizeAndSumDenominations = (rawDenominations) => {
  if (!rawDenominations || typeof rawDenominations !== 'object') {
    const err = new Error('Debes capturar el conteo de billetes y monedas para cerrar el turno.');
    err.statusCode = 400;
    throw err;
  }

  const countMap = new Map();

  if (Array.isArray(rawDenominations)) {
    for (const entry of rawDenominations) {
      const denom = Number(entry?.denom);
      const count = Number(entry?.count ?? 0);
      if (!MXN_DENOMINATIONS.includes(denom)) {
        const err = new Error(`Denominación no válida: ${entry?.denom}`);
        err.statusCode = 400;
        throw err;
      }
      if (!Number.isInteger(count) || count < 0) {
        const err = new Error(`La cantidad de piezas para $${denom} debe ser un entero mayor o igual a 0.`);
        err.statusCode = 400;
        throw err;
      }
      countMap.set(denom, count);
    }
  } else {
    for (const [key, val] of Object.entries(rawDenominations)) {
      const denom = Number(key);
      const count = Number(val === '' || val === null || val === undefined ? 0 : val);
      if (!MXN_DENOMINATIONS.includes(denom)) {
        const err = new Error(`Denominación no válida: ${key}`);
        err.statusCode = 400;
        throw err;
      }
      if (!Number.isInteger(count) || count < 0) {
        const err = new Error(`La cantidad de piezas para $${denom} debe ser un entero mayor o igual a 0.`);
        err.statusCode = 400;
        throw err;
      }
      countMap.set(denom, count);
    }
  }

  let totalCents = 0;
  const items = MXN_DENOMINATIONS.map((denom) => {
    const count = countMap.get(denom) || 0;
    const subtotalCents = toCents(denom) * count;
    totalCents += subtotalCents;
    return {
      denom,
      type: denom >= 20 ? 'BILL' : 'COIN',
      count,
      subtotal: fromCents(subtotalCents),
    };
  });

  return {
    items,
    countedAmount: fromCents(totalCents),
    countedCents: totalCents,
  };
};

const extractPosCancelledCentsFromDesc = (desc = '') => {
  let subtracted = 0;
  let restored = 0;
  let subCount = 0;

  const subMatches = String(desc).matchAll(/📉\s*-\$([0-9]+(?:\.[0-9]+)?)/g);
  for (const m of subMatches) {
    subtracted += toCents(m[1]);
    subCount += 1;
  }

  const addMatches = String(desc).matchAll(/📈\s*\+\$([0-9]+(?:\.[0-9]+)?)/g);
  for (const m of addMatches) {
    restored += toCents(m[1]);
  }

  return {
    netCancelledCents: Math.max(0, subtracted - restored),
    subCount,
  };
};

export const calculateShiftAudit = (shift, transactions = []) => {
  const openingCents = toCents(shift.openingAmount);

  let cashSalesCents = 0;
  let cashRefundsCents = 0;
  let cafeteriaCashNetCents = 0;
  let pasteleriaCashNetCents = 0;

  let transferCafeteriaCents = 0;
  let transferPasteleriaCents = 0;
  let cardCents = 0;

  const cancelledOpKeys = new Set();
  let partialCancelledCount = 0;
  let cancelledCents = 0;
  let refundsCount = 0;
  let refundsCents = 0;
  const activeIncomeOpKeys = new Set();

  const byUserMap = new Map();

  const ensureUserBucket = (tx) => {
    const userId = tx.createdBy || 'SYSTEM';
    if (!byUserMap.has(userId)) {
      byUserMap.set(userId, {
        userId: tx.createdBy || null,
        fullName: tx.creator?.fullName || 'Sistema',
        username: tx.creator?.username || null,
        role: tx.creator?.role || null,
        opKeys: new Set(),
        cashInCents: 0,
        cashRefundCents: 0,
        transferCents: 0,
        cardCents: 0,
        cancelledOpKeys: new Set(),
        partialCancelledCount: 0,
        cancelledCents: 0,
      });
    }
    return byUserMap.get(userId);
  };

  for (const rawTx of transactions) {
    const tx = rawTx.toJSON ? rawTx.toJSON() : rawTx;

    if (tx.source === 'MANUAL') continue;

    const method = tx.paymentMethod || 'CASH';
    const rawAmountCents = toCents(tx.amount);
    const absAmountCents = Math.abs(rawAmountCents);
    const opKey = getOperationKey(tx);
    const bucket = ensureUserBucket(tx);

    // 1. Transacciones anuladas (status === 'CANCELLED')
    if (tx.status === 'CANCELLED') {
      const fromDesc = extractPosCancelledCentsFromDesc(tx.description);
      const effectiveCancelledCents =
        absAmountCents > 0 ? absAmountCents : fromDesc.netCancelledCents;

      cancelledOpKeys.add(opKey);
      cancelledCents += effectiveCancelledCents;
      bucket.cancelledOpKeys.add(opKey);
      bucket.cancelledCents += effectiveCancelledCents;
      continue;
    }

    // 2. Transacciones activas (status === 'ACTIVE')
    const isRefund =
      tx.type === 'EXPENSE' ||
      tx.expenseCategory === 'REFUND' ||
      rawAmountCents < 0;

    if (isRefund) {
      refundsCount += 1;
      refundsCents += absAmountCents;

      if (method === 'CASH') {
        cashRefundsCents += absAmountCents;
        bucket.cashRefundCents += absAmountCents;
        if (tx.source === 'CAFETERIA') cafeteriaCashNetCents -= absAmountCents;
        if (tx.source === 'PASTELERIA') pasteleriaCashNetCents -= absAmountCents;
      } else if (method === 'TRANSFER') {
        bucket.transferCents -= absAmountCents;
        if (tx.source === 'CAFETERIA') transferCafeteriaCents -= absAmountCents;
        if (tx.source === 'PASTELERIA') transferPasteleriaCents -= absAmountCents;
      } else if (method === 'CARD') {
        cardCents -= absAmountCents;
        bucket.cardCents -= absAmountCents;
      }
    } else {
      // Cobro / Ingreso ACTIVE (agrupado por operación real: ticket mixto = 1 cobro)
      activeIncomeOpKeys.add(opKey);
      bucket.opKeys.add(opKey);

      const partialFromDesc = extractPosCancelledCentsFromDesc(tx.description);
      if (partialFromDesc.netCancelledCents > 0) {
        partialCancelledCount += partialFromDesc.subCount;
        cancelledCents += partialFromDesc.netCancelledCents;
        bucket.partialCancelledCount += partialFromDesc.subCount;
        bucket.cancelledCents += partialFromDesc.netCancelledCents;
      }

      if (method === 'CASH') {
        cashSalesCents += absAmountCents;
        bucket.cashInCents += absAmountCents;
        if (tx.source === 'CAFETERIA') cafeteriaCashNetCents += absAmountCents;
        if (tx.source === 'PASTELERIA') pasteleriaCashNetCents += absAmountCents;
      } else if (method === 'TRANSFER') {
        bucket.transferCents += absAmountCents;
        if (tx.source === 'CAFETERIA') transferCafeteriaCents += absAmountCents;
        if (tx.source === 'PASTELERIA') transferPasteleriaCents += absAmountCents;
      } else if (method === 'CARD') {
        cardCents += absAmountCents;
        bucket.cardCents += absAmountCents;
      }
    }
  }

  const expectedCashCents = openingCents + cashSalesCents - cashRefundsCents;
  const transferTotalCents = transferCafeteriaCents + transferPasteleriaCents;
  const cancelledCount = cancelledOpKeys.size + partialCancelledCount;

  const byUser = Array.from(byUserMap.values()).map((u) => ({
    userId: u.userId,
    fullName: u.fullName,
    username: u.username,
    role: u.role,
    operationsCount: u.opKeys.size,
    cashIn: fromCents(u.cashInCents),
    cashRefunds: fromCents(u.cashRefundCents),
    cashNet: fromCents(u.cashInCents - u.cashRefundCents),
    transfers: fromCents(u.transferCents),
    card: fromCents(u.cardCents),
    cancelledCount: u.cancelledOpKeys.size + u.partialCancelledCount,
    cancelledAmount: fromCents(u.cancelledCents),
  }));

  return {
    openingAmount: fromCents(openingCents),
    expectedCashCents,
    expectedCash: fromCents(expectedCashCents),
    cashSalesTotal: fromCents(cashSalesCents),
    cashRefundsTotal: fromCents(cashRefundsCents),
    cafeteriaCashTotal: fromCents(cafeteriaCashNetCents),
    pasteleriaCashTotal: fromCents(pasteleriaCashNetCents),
    transferTotal: fromCents(transferTotalCents),
    transferCafeteriaTotal: fromCents(transferCafeteriaCents),
    transferPasteleriaTotal: fromCents(transferPasteleriaCents),
    cardTotal: fromCents(cardCents),
    cancelledCount,
    cancelledAmount: fromCents(cancelledCents),
    refundsCount,
    refundsAmount: fromCents(refundsCents),
    activeIncomeCount: activeIncomeOpKeys.size,
    byUser,
  };
};