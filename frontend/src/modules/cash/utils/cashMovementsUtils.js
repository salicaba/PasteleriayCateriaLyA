// frontend/src/modules/cash/utils/cashMovementsUtils.js
import { Banknote, Landmark } from 'lucide-react';
import { parseAccountName } from '../../../utils/accountUtils';

export const keepMeridiemTogether = (str) =>
  String(str || '').replace(/\s+(a\.?\s*m\.?|p\.?\s*m\.?)/gi, '\u00A0$1');

export const formatMexicoTimeShort = (dateInput) => {
  if (!dateInput) return '';
  const d = dateInput instanceof Date ? dateInput : new Date(dateInput);
  if (Number.isNaN(d.getTime())) return '';
  const raw = d.toLocaleTimeString('es-MX', {
    timeZone: 'America/Mexico_City',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });
  return keepMeridiemTogether(raw);
};

export const isPasteleriaDept = (dept) => {
  if (!dept) return false;
  return String(dept)
    .toUpperCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .includes('PASTELERIA');
};

export const formatSourceLabel = (source) => {
  if (source === 'CAFETERIA') return 'CAFETERÍA';
  if (source === 'PASTELERIA') return 'PASTELERÍA';
  return source || 'CAJA';
};

export const formatPasteleriaCategoria = (rawCat, fallback = 'Pastel Personalizado') => {
  if (!rawCat) return fallback;
  if (Array.isArray(rawCat)) {
    const joined = rawCat.map((c) => String(c || '').trim()).filter(Boolean).join(' / ');
    return joined || fallback;
  }
  const str = String(rawCat).trim();
  if (str.startsWith('[')) {
    try {
      const parsed = JSON.parse(str);
      if (Array.isArray(parsed)) {
        const joined = parsed.map((c) => String(c || '').trim()).filter(Boolean).join(' / ');
        return joined || fallback;
      }
    } catch {
      // Texto plano normal
    }
  }
  return str || fallback;
};

export const normalizeScanCode = (str) =>
  String(str || '').trim().toUpperCase().replace(/'/g, '-');

export const isHistoricalBarcode = (str) =>
  /^(PED|MIX|CAF|PAS|MOS)-[A-Z0-9]{4,}$/.test(normalizeScanCode(str));

export const isPosPrefixedCode = (str) =>
  /^(MIX|CAF|PAS|MOS)-[A-Z0-9]{4,}$/.test(normalizeScanCode(str));

export const extractPosCoreToken = (str) =>
  normalizeScanCode(str).replace(/^(MIX|CAF|PAS|MOS)-/, '');

export const getPaymentInfo = (tx) => {
  const methodStr = String(tx?.paymentMethod || '').toUpperCase();
  const isTransfer =
    methodStr === 'TRANSFER' || tx?.description?.toLowerCase().includes('transferencia');

  if (isTransfer) {
    return {
      label: 'Transferencia',
      icon: Landmark,
      color: 'text-blue-600 dark:text-blue-400 lya:text-blue-700',
      bg: 'bg-blue-100 dark:bg-blue-500/20 lya:bg-blue-100',
    };
  }

  return {
    label: 'Efectivo',
    icon: Banknote,
    color: 'text-emerald-600 dark:text-emerald-400 lya:text-emerald-700',
    bg: 'bg-emerald-100 dark:bg-emerald-500/20 lya:bg-emerald-100',
  };
};

export const computePaymentStats = (transactions = []) => {
  return transactions
    .filter((tx) => tx.status === 'ACTIVE')
    .reduce(
      (acc, tx) => {
        const amount = parseFloat(tx.amount) || 0;
        const info = getPaymentInfo(tx);
        if (info.label === 'Efectivo') acc.efectivo += amount;
        else acc.digital += amount;
        return acc;
      },
      { efectivo: 0, digital: 0 }
    );
};

export const groupTransactionsToMovements = (transactions = []) => {
  const groupsMap = new Map();

  transactions.forEach((tx) => {
    const rawFolio = String(tx.folio || '');
    const isPosFolio = rawFolio.startsWith('CAF-') || rawFolio.startsWith('PAS-');
    const baseFolio = isPosFolio ? rawFolio.replace(/^(CAF-|PAS-)/, '') : null;

    const groupKey = baseFolio ? `POS_${baseFolio}` : `TX_${tx.id}`;

    if (!groupsMap.has(groupKey)) {
      groupsMap.set(groupKey, {
        id: groupKey,
        rawTxId: tx.id,
        baseFolio,
        folios: [],
        sources: [],
        referenceId: tx.referenceId,
        paymentMethod: tx.paymentMethod,
        createdAt: tx.createdAt,
        creator: tx.creator,
        canceller: tx.canceller,
        totalActiveAmount: 0,
        cafeteriaActiveAmount: 0,
        pasteleriaActiveAmount: 0,
        totalCancelledAmount: 0,
        hasActiveTx: false,
        allCancelled: true,
        descriptions: [],
        modificaciones: [],
        posOrder: tx.posOrder || null,
        pasteleriaOrder: tx.pasteleriaOrder || null,
        rawTransactions: [],
      });
    }

    const group = groupsMap.get(groupKey);
    const amt = parseFloat(tx.amount) || 0;
    const isCancelled = tx.status === 'CANCELLED';

    if (tx.folio && !group.folios.includes(tx.folio)) {
      group.folios.push(tx.folio);
    }
    if (tx.source && !group.sources.includes(tx.source)) {
      group.sources.push(tx.source);
    }
    if (!group.posOrder && tx.posOrder) group.posOrder = tx.posOrder;
    if (!group.pasteleriaOrder && tx.pasteleriaOrder) group.pasteleriaOrder = tx.pasteleriaOrder;
    if (!group.canceller && tx.canceller) group.canceller = tx.canceller;

    if (!isCancelled) {
      group.hasActiveTx = true;
      group.allCancelled = false;
      group.totalActiveAmount += amt;
      if (tx.source === 'CAFETERIA') group.cafeteriaActiveAmount += amt;
      if (tx.source === 'PASTELERIA') group.pasteleriaActiveAmount += amt;
    } else {
      group.totalCancelledAmount += Math.abs(amt);
    }

    const partes = String(tx.description || '').split(' | ');
    const descOriginal = partes[0]?.trim();
    const mods = partes.slice(1).filter((m) => !m.includes('Ticket Mixto'));

    if (descOriginal && !group.descriptions.includes(descOriginal)) {
      group.descriptions.push(descOriginal);
    }
    mods.forEach((m) => {
      if (!group.modificaciones.includes(m)) {
        group.modificaciones.push(m);
      }
    });

    group.rawTransactions.push(tx);
  });

  return Array.from(groupsMap.values())
    .map((group) => {
      const refStr = String(group.referenceId || '').trim();
      let ticketBarcode = null;

      if (refStr.startsWith('PED-')) {
        ticketBarcode = refStr.toUpperCase();
      } else if (refStr) {
        const shortId = refStr.split('-')[0].toUpperCase();
        const isMixed =
          group.sources.includes('CAFETERIA') && group.sources.includes('PASTELERIA');
        const rawTicketId = String(group.posOrder?.ticketId || '').toUpperCase();
        const isMostrador =
          rawTicketId.startsWith('MOSTRADOR') ||
          rawTicketId.startsWith('VITRINA') ||
          rawTicketId.startsWith('MOS-') ||
          group.descriptions.some((d) => d.toLowerCase().includes('(mostrador)'));

        if (isMixed) {
          ticketBarcode = `MIX-${shortId}`;
        } else if (group.sources.includes('PASTELERIA')) {
          ticketBarcode = `PAS-${shortId}`;
        } else if (isMostrador) {
          ticketBarcode = `MOS-${shortId}`;
        } else if (group.sources.includes('CAFETERIA')) {
          ticketBarcode = `CAF-${shortId}`;
        }
      }

      return { ...group, ticketBarcode };
    })
    .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
};

export const filterGroupedMovements = (groupedMovements = [], { filterSource = 'ALL', searchTerm = '' } = {}) => {
  return groupedMovements.filter((group) => {
    if (filterSource !== 'ALL') {
      const hasSource = group.rawTransactions.some((t) => t.source === filterSource);
      if (!hasSource) return false;
    }

    if (searchTerm.trim() !== '') {
      const term = searchTerm.trim().toLowerCase().replace(/'/g, '-');
      const hasPosPrefix = isPosPrefixedCode(term);
      const coreTerm = hasPosPrefix ? extractPosCoreToken(term).toLowerCase() : term;

      const matchesToken = (val) => {
        const lower = String(val || '').toLowerCase();
        return (
          lower.includes(term) ||
          (hasPosPrefix && coreTerm.length >= 4 && lower.includes(coreTerm))
        );
      };

      const isMixedGroup =
        group.sources.includes('CAFETERIA') && group.sources.includes('PASTELERIA');
      const mixedLabelMatch =
        isMixedGroup &&
        ('ticket mixto'.includes(term) ||
          'mixto'.includes(term) ||
          term.includes('mixto'));

      const ticketCodeMatch = matchesToken(group.ticketBarcode);
      const descMatch = group.descriptions.some(matchesToken);
      const folioMatch = group.folios.some(matchesToken);
      const refMatch = matchesToken(group.referenceId);
      const amountMatch =
        String(group.totalActiveAmount).includes(term) ||
        String(group.cafeteriaActiveAmount).includes(term) ||
        String(group.pasteleriaActiveAmount).includes(term);

      const posProductMatch = (group.posOrder?.items || []).some(
        (i) =>
          (i.product?.name || '').toLowerCase().includes(term) ||
          String(i.product?.sku || '').toLowerCase().includes(term)
      );
      const catPastelStr = formatPasteleriaCategoria(group.pasteleriaOrder?.categoria, '');
      const pasteleriaClientMatch =
        matchesToken(group.pasteleriaOrder?.id) ||
        (group.pasteleriaOrder?.cliente || '').toLowerCase().includes(term) ||
        catPastelStr.toLowerCase().includes(term);

      if (
        !mixedLabelMatch &&
        !ticketCodeMatch &&
        !descMatch &&
        !folioMatch &&
        !refMatch &&
        !amountMatch &&
        !posProductMatch &&
        !pasteleriaClientMatch
      ) {
        return false;
      }
    }

    return true;
  });
};

export const computeHistoricalSummary = (isHistoricalMode, groupedMovements = []) => {
  if (!isHistoricalMode || groupedMovements.length === 0) return null;

  const ped = groupedMovements.find((g) => g.pasteleriaOrder)?.pasteleriaOrder || null;
  if (ped) {
    const costoTotal = parseFloat(ped.costoTotal) || 0;
    const abonado = (ped.abonos || []).reduce((sum, a) => sum + (parseFloat(a.monto) || 0), 0);
    const resta = Math.max(0, Number((costoTotal - abonado).toFixed(2)));

    return {
      kind: 'PASTELERIA',
      id: ped.id,
      cliente: ped.cliente || 'Público General',
      costoTotal,
      abonado,
      resta,
      estado: ped.estado,
    };
  }

  const totalCobrado = groupedMovements.reduce(
    (sum, g) => sum + (g.allCancelled ? 0 : g.totalActiveAmount),
    0
  );
  const totalCaf = groupedMovements.reduce(
    (sum, g) => sum + (g.allCancelled ? 0 : g.cafeteriaActiveAmount),
    0
  );
  const totalPas = groupedMovements.reduce(
    (sum, g) => sum + (g.allCancelled ? 0 : g.pasteleriaActiveAmount),
    0
  );
  const isMixed = totalCaf > 0 && totalPas > 0;
  const firstPos = groupedMovements.find((g) => g.posOrder)?.posOrder || null;

  let servicio = 'Punto de Venta';
  if (firstPos?.table?.number) {
    servicio = `Mesa #${firstPos.table.number}`;
  } else if (firstPos?.ticketId) {
    servicio = firstPos.ticketId.toUpperCase().includes('MOSTRADOR')
      ? 'Mostrador'
      : firstPos.ticketId.split(' - ')[0];
  }

  return {
    kind: 'POS',
    servicio,
    isMixed,
    totalCobrado,
    totalCaf,
    totalPas,
    cobrosCount: groupedMovements.length,
  };
};

export const buildMovementPresentation = (group, { filterSource = 'ALL' } = {}) => {
  const mainDesc = group.descriptions[0] || '';
  const isPasteleriaOrder =
    String(group.referenceId || '').startsWith('PED-') || Boolean(group.pasteleriaOrder);
  const isMixedPos =
    group.sources.includes('CAFETERIA') && group.sources.includes('PASTELERIA');

  if (isPasteleriaOrder) {
    const ped = group.pasteleriaOrder;
    let tipoOp = 'Movimiento de Pedido';
    let badgeStyle =
      'bg-pink-100 text-pink-700 border-pink-200 dark:bg-pink-900/30 dark:text-pink-300 dark:border-pink-800/50';

    if (mainDesc.toLowerCase().startsWith('anticipo')) {
      tipoOp = '🎂 Anticipo Inicial';
      badgeStyle =
        'bg-purple-100 text-purple-700 border-purple-200 dark:bg-purple-900/30 dark:text-purple-300 dark:border-purple-800/50';
    } else if (mainDesc.toLowerCase().startsWith('abono')) {
      tipoOp = '💳 Abono Parcial';
      badgeStyle =
        'bg-blue-100 text-blue-700 border-blue-200 dark:bg-blue-900/30 dark:text-blue-300 dark:border-blue-800/50';
    } else if (mainDesc.toLowerCase().startsWith('venta vitrina')) {
      tipoOp = '🏪 Venta Vitrina';
      badgeStyle =
        'bg-amber-100 text-amber-700 border-amber-200 dark:bg-amber-900/30 dark:text-amber-300 dark:border-amber-800/50';
    } else if (mainDesc.toLowerCase().startsWith('pago total')) {
      tipoOp = '✅ Pago Total';
      badgeStyle =
        'bg-emerald-100 text-emerald-700 border-emerald-200 dark:bg-emerald-900/30 dark:text-emerald-300 dark:border-emerald-800/50';
    } else if (mainDesc.toLowerCase().startsWith('liquidaci')) {
      tipoOp = '✅ Liquidación Final';
      badgeStyle =
        'bg-emerald-100 text-emerald-700 border-emerald-200 dark:bg-emerald-900/30 dark:text-emerald-300 dark:border-emerald-800/50';
    } else if (group.totalActiveAmount < 0 || mainDesc.toLowerCase().includes('devoluci')) {
      tipoOp = '↩️ Devolución por Ajuste';
      badgeStyle =
        'bg-red-100 text-red-700 border-red-200 dark:bg-red-900/30 dark:text-red-300 dark:border-red-800/50';
    }

    const clienteNombre =
      ped?.cliente ||
      mainDesc.match(/Pedido:\s*(.*?)\s+PED-/i)?.[1] ||
      'Público General';

    const costoTotalPed = parseFloat(ped?.costoTotal || 0);
    const totalAbonadoPed =
      ped?.abonos?.reduce((s, a) => s + (parseFloat(a.monto) || 0), 0) || 0;
    const restaPed = Math.max(0, costoTotalPed - totalAbonadoPed);

    const porcionesList = Array.isArray(ped?.porciones)
      ? ped.porciones
      : ped?.porciones
      ? [ped.porciones]
      : [];
    const saboresList = Array.isArray(ped?.saborPan)
      ? ped.saborPan
      : ped?.saborPan
      ? [ped.saborPan]
      : [];

    return {
      kind: 'PASTELERIA_ORDER',
      tituloPrincipal: `Pedido ${group.referenceId || ''}`,
      subtituloCuenta: `Cliente: ${clienteNombre}${ped?.telefono ? ` • Cel: ${ped.telefono}` : ''}`,
      tipoOp,
      badgeStyle,
      costoTotalPed,
      totalAbonadoPed,
      restaPed,
      categoriaPastel: formatPasteleriaCategoria(ped?.categoria, 'Pastel Personalizado'),
      descripcionPastel: ped?.descripcion || null,
      porcionesList,
      saboresList,
      cleanDesc: mainDesc,
    };
  }

  const posOrder = group.posOrder;
  let cuentaPagada = null;
  const cuentaMatch = mainDesc.match(/Cuenta:\s*([^\[\|]+?)(?:\s+\[Promo|\s+(?:CAF|PAS)-|$)/i);
  if (cuentaMatch && cuentaMatch[1]) {
    cuentaPagada = cuentaMatch[1].trim();
  }

  let promoText = null;
  const promoMatch = mainDesc.match(/\[(Promo\s*-\$[\d.]+)\]/i);
  if (promoMatch && promoMatch[1]) {
    promoText = promoMatch[1];
  }

  let tituloPrincipal = 'Cobro en Punto de Venta';
  const parenMatch = mainDesc.match(/\((.*?)\)/);
  if (parenMatch && parenMatch[1]) {
    tituloPrincipal = parenMatch[1];
  } else if (posOrder?.table?.number) {
    tituloPrincipal = `Mesa #${posOrder.table.number}`;
  } else if (posOrder?.ticketId) {
    tituloPrincipal = posOrder.ticketId.toUpperCase().includes('MOSTRADOR')
      ? 'Mostrador'
      : posOrder.ticketId.split(' - ')[0];
  } else if (group.sources.includes('MANUAL')) {
    tituloPrincipal = 'Movimiento Manual';
  }

  const cleanAccountName = parseAccountName(cuentaPagada);
  const isGeneralAccount =
    !cuentaPagada ||
    cleanAccountName.toUpperCase() === 'GENERAL' ||
    cleanAccountName.toUpperCase() === 'CUENTA GENERAL';
  const subtituloCuenta = isGeneralAccount
    ? 'CUENTA GENERAL'
    : `CUENTA: ${cleanAccountName.toUpperCase()}`;

  let itemsVendidos = [];
  if (posOrder && Array.isArray(posOrder.items)) {
    const validItems = posOrder.items.filter((i) => i.status === 'ACTIVE' || !i.status);

    let accountFilteredItems = validItems;
    if (cuentaPagada) {
      const matched = validItems.filter(
        (i) => parseAccountName(i.cuenta).toLowerCase() === cleanAccountName.toLowerCase()
      );
      if (matched.length > 0) accountFilteredItems = matched;
    }

    if (filterSource === 'CAFETERIA') {
      accountFilteredItems = accountFilteredItems.filter(
        (i) => !isPasteleriaDept(i.product?.departamento)
      );
    } else if (filterSource === 'PASTELERIA') {
      accountFilteredItems = accountFilteredItems.filter((i) =>
        isPasteleriaDept(i.product?.departamento)
      );
    }

    const groupedItemsMap = new Map();
    accountFilteredItems.forEach((item) => {
      const prodName = item.product?.name || 'Producto';
      const dept = item.product?.departamento || 'cafeteria';
      const key = `${item.productId || prodName}_${dept}`;

      if (!groupedItemsMap.has(key)) {
        groupedItemsMap.set(key, {
          id: item.id,
          quantity: Number(item.quantity) || 1,
          subtotal: Number(item.subtotal) || 0,
          product: item.product,
        });
      } else {
        const existing = groupedItemsMap.get(key);
        existing.quantity += Number(item.quantity) || 1;
        existing.subtotal += Number(item.subtotal) || 0;
      }
    });

    itemsVendidos = Array.from(groupedItemsMap.values());
  }

  const cleanDesc = mainDesc
    .replace(/\s*(CAF|PAS)-\d+/g, '')
    .replace(/\s*\[Promo\s*-\$[\d.]+\]/i, '')
    .trim();

  return {
    kind: group.sources.includes('MANUAL') ? 'MANUAL' : 'POS_ORDER',
    isMixedPos,
    tituloPrincipal,
    subtituloCuenta,
    promoText,
    itemsVendidos,
    cleanDesc,
  };
};