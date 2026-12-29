// backend/src/modules/cash/cash.controller.js
import InventoryTransaction from '../inventory/InventoryTransaction.model.js';
import Transaction from './Transaction.model.js';
import Order from '../pos/Order.model.js';
import OrderItem from '../pos/OrderItem.model.js';
import Table from '../pos/Table.model.js';
import Product from '../menu/Product.model.js';
import PasteleriaOrder from '../pasteleria/PasteleriaOrder.model.js';
import User from '../users/User.model.js';
import BusinessConfig from '../settings/BusinessConfig.model.js';
import { getIO } from '../../config/socket.js';
import { Op, fn, col, where } from 'sequelize';
import CashShift from './CashShift.model.js';

// =========================================================================
// 🌐 UTILIDAD: FECHA LOCAL ESTRICTA (CHIAPAS / CDMX)
// =========================================================================
const getLocalNow = () => {
  return new Date(new Date().toLocaleString('en-US', { timeZone: 'America/Mexico_City' }));
};

const emitSocketSafe = (event, payload) => {
  try {
    const io = getIO();
    if (io) io.emit(event, payload);
  } catch (err) {
    console.warn(`⚠️ Socket.io no está listo para emitir ${event}:`, err.message);
  }
};

export const getTransactions = async (req, res) => {
  try {
    // 🔒 Blindaje en servidor: un Empleado solo puede consultar movimientos si el Admin lo habilitó
    if (req.user?.role !== 'Administrador') {
      const cfg = await BusinessConfig.findOne({
        where: { key: 'cash_employee_view_enabled' },
      });
      if (cfg?.value !== 'true') {
        return res.status(403).json({
          code: 'CASH_MOVEMENTS_RESTRICTED',
          message: 'La vista de movimientos de caja está restringida por política de Arqueo Ciego.',
        });
      }
    }

    const { date, startDate, endDate, type, source, referenceId, shiftId } = req.query;
    let whereClause = {};

    const cleanRef = referenceId
      ? String(referenceId).trim().toLowerCase().replace(/'/g, '-')
      : '';

    if (cleanRef) {
      // BÚSQUEDA HISTÓRICA GLOBAL (PED-..., MIX-..., CAF-..., PAS-..., MOS-...)
      const isPosPrefixed = /^(caf|pas|mix|mos)-/i.test(cleanRef);
      const coreToken = isPosPrefixed
        ? cleanRef.replace(/^(caf|pas|mix|mos)-/i, '')
        : cleanRef;

      const orConditions = [
        where(fn('LOWER', col('Transaction.referenceId')), { [Op.like]: `%${cleanRef}%` }),
        where(fn('LOWER', col('Transaction.folio')), { [Op.like]: `%${cleanRef}%` }),
        where(fn('LOWER', col('Transaction.description')), { [Op.like]: `%${cleanRef}%` }),
      ];

      if (isPosPrefixed && coreToken.length >= 4) {
        orConditions.push(
          where(fn('LOWER', col('Transaction.referenceId')), { [Op.like]: `${coreToken}%` }),
          where(fn('LOWER', col('Transaction.folio')), { [Op.like]: `%${coreToken}%` }),
          where(fn('LOWER', col('Transaction.description')), { [Op.like]: `%${coreToken}%` })
        );
      }

      whereClause[Op.or] = orConditions;
    } else if (startDate && endDate) {
      const start = new Date(`${startDate}T00:00:00.000-06:00`);
      const end = new Date(`${endDate}T23:59:59.999-06:00`);
      whereClause.createdAt = { [Op.between]: [start, end] };
    } else if (date) {
      const start = new Date(`${date}T00:00:00.000-06:00`);
      const end = new Date(`${date}T23:59:59.999-06:00`);
      whereClause.createdAt = { [Op.between]: [start, end] };
    } else if (!shiftId) {
      const localNow = getLocalNow();
      const todayStr = `${localNow.getFullYear()}-${String(localNow.getMonth() + 1).padStart(2, '0')}-${String(localNow.getDate()).padStart(2, '0')}`;
      const start = new Date(`${todayStr}T00:00:00.000-06:00`);
      whereClause.createdAt = { [Op.gte]: start };
    }

    if (type) {
      whereClause.type = type;
    }

    if (source) {
      whereClause.source = source;
    }

    if (shiftId) {
      whereClause.shiftId = shiftId;
    }

    const transactions = await Transaction.findAll({
      where: whereClause,
      include: [
        { model: User, as: 'creator', attributes: ['id', 'fullName', 'username', 'role'] },
        { model: User, as: 'canceller', attributes: ['id', 'fullName', 'username', 'role'] }
      ],
      order: [['createdAt', 'DESC']]
    });

    const posOrderIds = [
      ...new Set(
        transactions
          .map(t => t.referenceId)
          .filter(ref => ref && !String(ref).startsWith('PED-'))
      )
    ];

    const pasteleriaOrderIds = [
      ...new Set(
        transactions
          .map(t => t.referenceId)
          .filter(ref => ref && String(ref).startsWith('PED-'))
      )
    ];

    const [posOrders, pasteleriaOrders] = await Promise.all([
      posOrderIds.length > 0
        ? Order.findAll({
            where: { id: posOrderIds },
            include: [
              { model: Table, as: 'table', required: false },
              {
                model: OrderItem,
                as: 'items',
                required: false,
                include: [
                  {
                    model: Product,
                    as: 'product',
                    attributes: ['id', 'name', 'sku', 'departamento', 'basePrice'],
                    required: false
                  }
                ]
              }
            ]
          })
        : Promise.resolve([]),
      pasteleriaOrderIds.length > 0
        ? PasteleriaOrder.findAll({
            where: { id: pasteleriaOrderIds },
            attributes: { exclude: ['imagenesReferencia'] }
          })
        : Promise.resolve([])
    ]);

    const posOrdersMap = new Map(posOrders.map(o => [String(o.id), o.toJSON ? o.toJSON() : o]));
    const pasteleriaOrdersMap = new Map(pasteleriaOrders.map(p => [String(p.id), p.toJSON ? p.toJSON() : p]));

    const enrichedTransactions = transactions.map(tx => {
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

    res.json(enrichedTransactions);
  } catch (error) {
    console.error("❌ ERROR EN CAJA (getTransactions):", error);
    res.status(500).json({ message: 'Error al obtener transacciones', error: error.message });
  }
};

export const registerManualTransaction = async (req, res) => {
  try {
    const { amount, description, expenseCategory, expenseDate } = req.body;

    if (!amount || amount <= 0) return res.status(400).json({ message: 'El monto debe ser mayor a 0' });
    if (!description) return res.status(400).json({ message: 'La descripción es obligatoria' });

    const realExecutionDate = getLocalNow();
    let accountingDate = new Date();
    let isRetroactive = false;

    const localYear = realExecutionDate.getFullYear();
    const localMonth = String(realExecutionDate.getMonth() + 1).padStart(2, '0');
    const localDay = String(realExecutionDate.getDate()).padStart(2, '0');
    const todayLocalStr = `${localYear}-${localMonth}-${localDay}`;

    if (expenseDate && expenseDate !== todayLocalStr) {
      isRetroactive = true;
      accountingDate = new Date(`${expenseDate}T23:59:59.999-06:00`);
    }

    const finalDescription = isRetroactive
      ? `[Registrado el: ${realExecutionDate.toLocaleString('es-MX')}] ${description}`
      : description;

    const newTx = await Transaction.create({
      folio: `EGR-${Date.now().toString().slice(-6)}`,
      type: 'EXPENSE',
      source: 'MANUAL',
      expenseCategory: expenseCategory || 'OTHER',
      amount,
      description: finalDescription,
      createdAt: accountingDate,
      createdBy: req.user.id
    });

    emitSocketSafe('cash:updated', { action: 'manual_created', transactionId: newTx.id });

    res.status(201).json({ message: 'Gasto registrado correctamente', data: newTx });
  } catch (error) {
    console.error("❌ ERROR AL REGISTRAR GASTO:", error);
    res.status(500).json({ message: 'Error al registrar gasto', error: error.message });
  }
};

export const cancelTransaction = async (req, res) => {
  try {
    if (req.user?.role !== 'Administrador') {
      return res.status(403).json({ message: 'Solo los administradores pueden anular movimientos de caja.' });
    }

    const { id } = req.params;
    const { reason } = req.body;

    const tx = await Transaction.findByPk(id);

    if (!tx) return res.status(404).json({ message: 'Transacción no encontrada' });
    if (tx.status === 'CANCELLED') return res.status(400).json({ message: 'El movimiento ya está anulado' });

    if (tx.shiftId) {
      const shift = await CashShift.findByPk(tx.shiftId);
      if (shift && shift.status === 'CLOSED') {
        return res.status(409).json({
          message: `No puedes modificar este movimiento porque pertenece al corte cerrado ${shift.folio}.`
        });
      }
      if (shift && shift.status === 'CLOSING') {
        return res.status(409).json({
          code: 'SHIFT_CLOSING_IN_PROGRESS',
          message: `No puedes modificar este movimiento mientras el turno ${shift.folio} está en proceso de corte.`
        });
      }
    }

    let updatedPedido = null;

    if (tx.source === 'CAFETERIA') {
      const order = await Order.findByPk(tx.referenceId);
      if (order) {
        order.status = 'OPEN';
        if (tx.description.includes('Pago cuenta')) {
          const cuentaName = tx.description.replace('Pago cuenta ', '').trim();
          order.paidAccounts = (order.paidAccounts || []).filter(c => c !== cuentaName);
        } else {
          order.paidAccounts = [];
        }
        await order.save();
      }
    } else if (tx.source === 'PASTELERIA') {
      const pedido = await PasteleriaOrder.findByPk(tx.referenceId);
      if (pedido) {
        pedido.abonos = (pedido.abonos || []).filter(a => a.id !== tx.id);
        await pedido.save();
        const { imagenesReferencia, ...pedidoLigero } = pedido.toJSON();
        updatedPedido = pedidoLigero;
      }
    }

    tx.status = 'CANCELLED';
    tx.cancelledBy = req.user.id;
    tx.cancelledAt = new Date();

    if (reason && reason.trim() !== '') {
      tx.description = `${tx.description} (Motivo Anulación: ${reason})`;
    }

    await tx.save();

    emitSocketSafe('cash:updated', { action: 'cancelled', transactionId: tx.id });
    if (tx.source === 'CAFETERIA') emitSocketSafe('pos:update');
    if (updatedPedido) emitSocketSafe('pasteleria:updated', { action: 'abono', pedido: updatedPedido });

    res.json({ message: 'Movimiento anulado correctamente.', data: tx });
  } catch (error) {
    console.error("❌ ERROR AL ANULAR TX:", error);
    res.status(500).json({ message: 'Error al anular movimiento', error: error.message });
  }
};

export const restoreTransaction = async (req, res) => {
  try {
    if (req.user?.role !== 'Administrador') {
      return res.status(403).json({ message: 'Solo los administradores pueden restaurar movimientos.' });
    }

    const { id } = req.params;
    const tx = await Transaction.findByPk(id);

    if (!tx) return res.status(404).json({ message: 'Transacción no encontrada' });
    if (tx.status === 'ACTIVE') return res.status(400).json({ message: 'El movimiento ya está activo' });

    if (tx.shiftId) {
      const shift = await CashShift.findByPk(tx.shiftId);
      if (shift && shift.status === 'CLOSED') {
        return res.status(409).json({
          message: `No puedes modificar este movimiento porque pertenece al corte cerrado ${shift.folio}.`
        });
      }
      if (shift && shift.status === 'CLOSING') {
        return res.status(409).json({
          code: 'SHIFT_CLOSING_IN_PROGRESS',
          message: `No puedes modificar este movimiento mientras el turno ${shift.folio} está en proceso de corte.`
        });
      }
    }

    let updatedPedido = null;

    if (tx.source === 'CAFETERIA') {
      const order = await Order.findByPk(tx.referenceId, { include: ['items'] });
      if (order) {
        let paidAccounts = [...(order.paidAccounts || [])];
        if (tx.description.includes('Pago cuenta')) {
          const cuentaName = tx.description.replace('Pago cuenta ', '').trim();
          if (!paidAccounts.includes(cuentaName)) paidAccounts.push(cuentaName);
        } else {
          const allAccounts = [...new Set(order.items.map(i => i.cuenta))];
          paidAccounts = allAccounts;
        }
        const unpaidItems = order.items.filter(i => !paidAccounts.includes(i.cuenta));
        order.status = unpaidItems.length === 0 ? 'PAID' : 'OPEN';
        order.paidAccounts = paidAccounts;
        await order.save();
      }
    } else if (tx.source === 'PASTELERIA') {
      const pedido = await PasteleriaOrder.findByPk(tx.referenceId);
      if (pedido) {
        const abonosActuales = pedido.abonos || [];
        if (!abonosActuales.some(a => a.id === tx.id)) {
          pedido.abonos = [...abonosActuales, { id: tx.id, fecha: tx.createdAt, monto: parseFloat(tx.amount) }];
          await pedido.save();
          const { imagenesReferencia, ...pedidoLigero } = pedido.toJSON();
          updatedPedido = pedidoLigero;
        }
      }
    }

    tx.status = 'ACTIVE';
    tx.cancelledBy = null;
    tx.cancelledAt = null;
    await tx.save();

    emitSocketSafe('cash:updated', { action: 'restored', transactionId: tx.id });
    if (tx.source === 'CAFETERIA') emitSocketSafe('pos:update');
    if (updatedPedido) emitSocketSafe('pasteleria:updated', { action: 'abono', pedido: updatedPedido });

    res.json({ message: 'Movimiento restaurado correctamente.', data: tx });
  } catch (error) {
    console.error("❌ ERROR AL RESTAURAR TX:", error);
    res.status(500).json({ message: 'Error al restaurar movimiento', error: error.message });
  }
};

export const getFinancialSummary = async (req, res) => {
  try {
    const { startDate, endDate } = req.query;
    let start, end;

    if (startDate && endDate) {
      start = new Date(`${startDate}T00:00:00.000-06:00`);
      end = new Date(`${endDate}T23:59:59.999-06:00`);
    } else {
      const localNow = getLocalNow();
      start = new Date(localNow.getFullYear(), localNow.getMonth(), 1);
      const startStr = `${start.getFullYear()}-${String(start.getMonth() + 1).padStart(2, '0')}-01`;
      start = new Date(`${startStr}T00:00:00.000-06:00`);

      const endOfM = new Date(localNow.getFullYear(), localNow.getMonth() + 1, 0);
      const endStr = `${endOfM.getFullYear()}-${String(endOfM.getMonth() + 1).padStart(2, '0')}-${String(endOfM.getDate()).padStart(2, '0')}`;
      end = new Date(`${endStr}T23:59:59.999-06:00`);
    }

    const incomes = await Transaction.sum('amount', {
      where: { type: 'INCOME', status: 'ACTIVE', createdAt: { [Op.between]: [start, end] } }
    });

    const refunds = await Transaction.sum('amount', {
      where: { type: 'EXPENSE', source: { [Op.ne]: 'MANUAL' }, status: 'ACTIVE', createdAt: { [Op.between]: [start, end] } }
    });

    const opex = await Transaction.sum('amount', {
      where: { type: 'EXPENSE', source: 'MANUAL', status: 'ACTIVE', createdAt: { [Op.between]: [start, end] } }
    });

    const cogs = await InventoryTransaction.sum('totalCost', {
      where: {
        type: { [Op.in]: ['CONSUMPTION', 'WASTE'] },
        status: 'ACTIVE',
        createdAt: { [Op.between]: [start, end] }
      }
    });

    const totalIncome = parseFloat(incomes || 0) - parseFloat(refunds || 0);
    const totalOpex = parseFloat(opex || 0);
    const totalCogs = parseFloat(cogs || 0);

    const grossProfit = totalIncome - totalCogs;
    const netProfit = grossProfit - totalOpex;

    res.json({
      period: { start, end },
      metrics: { totalIncome, totalCogs, grossProfit, totalOpex, netProfit }
    });
  } catch (error) {
    console.error('❌ Error calculando finanzas:', error);
    res.status(500).json({ message: 'Error al calcular resumen financiero', error: error.message });
  }
};