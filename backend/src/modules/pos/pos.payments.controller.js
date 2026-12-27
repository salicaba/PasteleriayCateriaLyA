// backend/src/modules/pos/pos.payments.controller.js
import { getIO } from '../../config/socket.js';
import Order from './Order.model.js';
import Table from './Table.model.js';
import Transaction from '../cash/Transaction.model.js';
import Product from '../menu/Product.model.js';
import { requireActiveShift } from '../cash/shift.service.js';
import {
  cleanAccountBase,
  parseAccountName,
  isPasteleriaDepartamento,
  isItemMarkedPaid,
  isItemMarkedReleased,
} from './pos.utils.js';

// ==========================================
// 💰 REGISTRAR PAGO (Parcial o Total)
// ==========================================
export const payOrder = async (req, res) => {
  try {
    const { orderId } = req.params;
    const { cuentaName, isFullPayment, paymentMethod, ticketDiscount, ticketDiscountsByAccount } = req.body;

    const order = await Order.findByPk(orderId, {
      include: ['items', { model: Table, as: 'table' }]
    });

    if (!order) return res.status(404).json({ message: 'Orden no encontrada' });

    const orderItems = order.items || [];
    const activeItems = orderItems.filter(
      (i) => (i.status === 'ACTIVE' || !i.status) && !isItemMarkedReleased(i)
    );

    const allOrderAccounts = Array.from(new Set(activeItems.map(i => i.cuenta || 'General')));
    const previouslyPaidFromItems = allOrderAccounts.filter(acc => {
      const accItems = activeItems.filter(i => (i.cuenta || 'General') === acc);
      return accItems.length > 0 && accItems.every(isItemMarkedPaid);
    });

    let paidAccounts = Array.from(new Set([...(order.paidAccounts || []), ...previouslyPaidFromItems]));

    const randomNum = Math.floor(100 + Math.random() * 900);
    const timestamp = Date.now().toString().slice(-6);
    const baseFolio = `${timestamp}${randomNum}`;

    let identificador = '';
    if (order.orderType === 'LLEVAR') {
      if (order.ticketId && (order.ticketId.startsWith('MOSTRADOR') || order.ticketId.startsWith('VITRINA') || order.ticketId.startsWith('MOS-'))) {
        identificador = 'Mostrador';
      } else {
        const rawId = String(order.ticketId || '');
        const partes = rawId.split(' - ');
        let idLimpio = partes[0] || 'Pedido';
        idLimpio = idLimpio.replace(/Llevar\s*#?/i, '').trim();
        identificador = `Para Llevar #${idLimpio}`;
      }
    } else {
      const numMesa = order.table ? order.table.number : (order.tableId || '?');
      identificador = `Mesa #${numMesa}`;
    }

    let dbMethod = 'CASH';
    if (paymentMethod === 'transferencia' || paymentMethod === 'TRANSFER') dbMethod = 'TRANSFER';
    else if (paymentMethod === 'tarjeta' || paymentMethod === 'CARD') dbMethod = 'CARD';

    const targetAccountName = cuentaName || 'General';
    const targetBase = cleanAccountBase(targetAccountName);

    const itemsToPay = isFullPayment
      ? activeItems.filter(i => !paidAccounts.includes(i.cuenta || 'General') && !isItemMarkedPaid(i))
      : activeItems.filter(i => {
          const itemAcc = i.cuenta || 'General';
          return (itemAcc === targetAccountName || cleanAccountBase(itemAcc) === targetBase) && !isItemMarkedPaid(i);
        });

    let amountCafeteria = 0;
    let amountPasteleria = 0;

    if (itemsToPay.length > 0) {
      const productIds = itemsToPay.map(i => i.productId);
      const products = await Product.findAll({ where: { id: productIds } });
      const productMap = {};
      products.forEach(p => productMap[p.id] = p.departamento);

      itemsToPay.forEach(item => {
        const dept = productMap[item.productId] || 'cafeteria';
        if (isPasteleriaDepartamento(dept)) {
          amountPasteleria += Number(item.subtotal);
        } else {
          amountCafeteria += Number(item.subtotal);
        }
      });
    }

    const discountAmt = ticketDiscount && Number(ticketDiscount.amount) > 0 ? Number(ticketDiscount.amount) : 0;
    if (discountAmt > 0 && itemsToPay.length > 0) {
      let remainingDiscount = discountAmt;
      if (amountCafeteria >= remainingDiscount) {
        amountCafeteria -= remainingDiscount;
        remainingDiscount = 0;
      } else {
        remainingDiscount -= amountCafeteria;
        amountCafeteria = 0;
        amountPasteleria = Math.max(0, amountPasteleria - remainingDiscount);
      }
    }

    // 🔥 EXIGIR TURNO ABIERTO ANTES DE MODIFICAR ÍTEMS U ORDEN SI HAY COBRO REAL
    let activeShift = null;
    if (amountCafeteria > 0 || amountPasteleria > 0) {
      activeShift = await requireActiveShift();
    }

    // Guardar metadata de descuento de ticket
    if (discountAmt > 0 && itemsToPay.length > 0) {
      if (isFullPayment && Array.isArray(ticketDiscountsByAccount) && ticketDiscountsByAccount.length > 0) {
        for (const accDisc of ticketDiscountsByAccount) {
          if (!accDisc || Number(accDisc.amount) <= 0) continue;
          const accAnchor = itemsToPay.find(i => (i.cuenta || 'General') === (accDisc.cuenta || 'General')) || itemsToPay[0];
          if (accAnchor) {
            let anchorNotes = [];
            try { anchorNotes = JSON.parse(accAnchor.notes || '[]'); } catch(e) {}
            if (!Array.isArray(anchorNotes)) anchorNotes = [anchorNotes];

            anchorNotes = anchorNotes.filter(n => !(n && n._isTicketDiscountMeta));
            anchorNotes.push({
              _isTicketDiscountMeta: true,
              promoId: accDisc.promoId || null,
              name: accDisc.name || 'Descuento Promoción',
              amount: Number(accDisc.amount)
            });
            await accAnchor.update({ notes: JSON.stringify(anchorNotes) });
          }
        }
      } else {
        const anchorItem = itemsToPay[0];
        let anchorNotes = [];
        try { anchorNotes = JSON.parse(anchorItem.notes || '[]'); } catch(e) {}
        if (!Array.isArray(anchorNotes)) anchorNotes = [anchorNotes];

        anchorNotes = anchorNotes.filter(n => !(n && n._isTicketDiscountMeta));
        anchorNotes.push({
          _isTicketDiscountMeta: true,
          promoId: ticketDiscount.promoId || null,
          name: ticketDiscount.name || 'Descuento Promoción',
          amount: discountAmt
        });
        await anchorItem.update({ notes: JSON.stringify(anchorNotes) });
      }
    }

    // Sellar cada ítem cobrado con { _isPaid: true } en sus notas
    for (const item of itemsToPay) {
      let currentNotes = [];
      try { currentNotes = JSON.parse(item.notes || '[]'); } catch (e) {}
      if (!Array.isArray(currentNotes)) currentNotes = [currentNotes];

      if (!currentNotes.some(n => n && n._isPaid)) {
        currentNotes.push({ _isPaid: true });
        await item.update({ notes: JSON.stringify(currentNotes) });
      }
    }

    if (isFullPayment) {
      paidAccounts = Array.from(new Set([...paidAccounts, ...allOrderAccounts]));
    } else if (targetAccountName && !paidAccounts.includes(targetAccountName)) {
      paidAccounts.push(targetAccountName);
    }

    const areAllAccountsPaid = allOrderAccounts.length > 0 && allOrderAccounts.every(
      acc => paidAccounts.some(p => p === acc || cleanAccountBase(p) === cleanAccountBase(acc))
    );

    const updatedTotalAmount = Math.max(0, Number(order.totalAmount) - discountAmt);

    await order.update({
      status: (isFullPayment || areAllAccountsPaid) ? 'PAID' : order.status,
      paidAccounts: paidAccounts,
      totalAmount: updatedTotalAmount
    });

    const isMixed = amountCafeteria > 0 && amountPasteleria > 0;
    let descBase = `Pago de Consumo (${identificador})`;

    if (!isFullPayment && cuentaName) {
      descBase += ` Cuenta: ${parseAccountName(cuentaName)}`;
    }
    if (discountAmt > 0) {
      descBase += ` [Promo -$${discountAmt.toFixed(2)}]`;
    }

    const mixTag = isMixed ? ' | 🔗 Ticket Mixto' : '';
    const userId = req.user?.id || req.userId || req.usuario?.id || null;
    const localNow = new Date();

    if (amountCafeteria > 0) {
      const folioCaf = `CAF-${baseFolio}`;
      await Transaction.create({
        folio: folioCaf,
        source: 'CAFETERIA',
        amount: amountCafeteria,
        description: `${descBase} ${folioCaf}${mixTag}`,
        paymentMethod: dbMethod,
        referenceId: order.id,
        createdBy: userId,
        shiftId: activeShift.id,
        createdAt: localNow
      });
    }

    if (amountPasteleria > 0) {
      const folioPas = `PAS-${baseFolio}`;
      await Transaction.create({
        folio: folioPas,
        source: 'PASTELERIA',
        amount: amountPasteleria,
        description: `${descBase} ${folioPas}${mixTag}`,
        paymentMethod: dbMethod,
        referenceId: order.id,
        createdBy: userId,
        shiftId: activeShift.id,
        createdAt: localNow
      });
    }

    getIO().emit('pos:update');
    if (activeShift) {
      getIO().emit('cash:updated', { action: 'pos_payment', orderId: order.id, shiftId: activeShift.id });
    }
    getIO().emit('orderPaid', {
      orderId: order.id,
      tableId: order.tableId,
      ticketId: order.ticketId,
      isFullPayment: Boolean(isFullPayment),
      areAllAccountsPaid,
      cuentaName: targetAccountName,
      paidAccounts
    });

    res.json({ message: 'Pago registrado con éxito en Caja', order });
  } catch (error) {
    if (error.statusCode) {
      return res.status(error.statusCode).json({
        message: error.message,
        code: error.code || undefined
      });
    }
    console.error('Error al procesar pago:', error);
    res.status(500).json({ message: 'Error al procesar pago', error: error.message });
  }
};