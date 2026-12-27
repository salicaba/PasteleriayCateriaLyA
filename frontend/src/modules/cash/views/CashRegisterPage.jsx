// src/modules/cash/views/CashRegisterPage.jsx
import React, { useState, useMemo, useEffect } from 'react';
import { useCashController } from '../controllers/useCashController';
import { useShiftController } from '../controllers/useShiftController';
import { useBarcodeScanner } from '../../../hooks/useBarcodeScanner';
import {
  Calculator,
  XCircle,
  Coffee,
  Cake,
  UserCheck,
  RotateCcw,
  Filter,
  AlertTriangle,
  Banknote,
  Landmark,
  Eye,
  EyeOff,
  Loader2,
  Search,
  CheckCircle2,
  Link2,
  X,
  History,
  ScanBarcode,
  Lock,
  LockOpen,
  Wallet,
  Clock,
  ShieldCheck,
  Users,
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { CustomDatePicker } from '../../../components/CustomDatePicker';
import { parseAccountName } from '../../../utils/accountUtils';
import { getMexicoTodayYMD } from '../../../utils/dateUtils';
import { QuickOpenShiftModal } from './components/QuickOpenShiftModal';
import { BlindCloseShiftModal } from './components/BlindCloseShiftModal';
import { ShiftAuditModal } from './components/ShiftAuditModal';
import { ShiftsHistoryTab } from './components/ShiftsHistoryTab';
import {
  formatMXN,
  formatMexicoDateTime,
  getUserShortName,
} from '../utils/shiftFormatters';

const isPasteleriaDept = (dept) => {
  if (!dept) return false;
  return String(dept)
    .toUpperCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .includes('PASTELERIA');
};

const formatSourceLabel = (source) => {
  if (source === 'CAFETERIA') return 'CAFETERÍA';
  if (source === 'PASTELERIA') return 'PASTELERÍA';
  return source || 'CAJA';
};

const formatPasteleriaCategoria = (rawCat, fallback = 'Pastel Personalizado') => {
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

const normalizeScanCode = (str) =>
  String(str || '').trim().toUpperCase().replace(/'/g, '-');

const isHistoricalBarcode = (str) =>
  /^(PED|MIX|CAF|PAS|MOS)-[A-Z0-9]{4,}$/.test(normalizeScanCode(str));

const isPosPrefixedCode = (str) =>
  /^(MIX|CAF|PAS|MOS)-[A-Z0-9]{4,}$/.test(normalizeScanCode(str));

const extractPosCoreToken = (str) =>
  normalizeScanCode(str).replace(/^(MIX|CAF|PAS|MOS)-/, '');

export const CashRegisterPage = ({ user }) => {
  const isAdmin = user?.role === 'Administrador';

  // Controlador de Turnos y Cortes
  const {
    currentShift,
    loadingShift,
    submittingShift,
    startingClose,
    cancellingClose,
    shiftsHistory,
    loadingHistory,
    auditDetail,
    setAuditDetail,
    loadingAudit,
    printerEnabled,
    ownerWhatsapp,
    printingShiftId,
    sendingEmailShiftId,
    refreshCurrentShift,
    startCloseShift,
    cancelCloseShift,
    closeShift,
    fetchShiftsHistory,
    fetchShiftAuditDetail,
    printShiftTicket,
    sendShiftByEmail,
  } = useShiftController(user);

  // Controlador de Movimientos diarios (desactivado para Empleado -> Arqueo Ciego 100% blindado)
  const {
    transactions,
    loading,
    searchingHistory,
    historicalQuery,
    setHistoricalQuery,
    clearHistoricalSearch,
    selectedDate,
    setSelectedDate,
    resumen,
    handleCancelTransaction,
    handleRestoreTransaction,
    confirmModal,
    closeConfirmModal,
    executeConfirmAction,
  } = useCashController(user, { enabled: isAdmin });

  const [activeSubTab, setActiveSubTab] = useState('operacion'); // 'operacion' | 'cortes'
  const [filterSource, setFilterSource] = useState('ALL');
  const [showModDetails, setShowModDetails] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [isProcessing, setIsProcessing] = useState(false);

  const [hideAmounts, setHideAmounts] = useState(() => {
    try {
      return localStorage.getItem('lya_cash_hide_amounts') === 'true';
    } catch {
      return false;
    }
  });

  const toggleHideAmounts = () => {
    setHideAmounts((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('lya_cash_hide_amounts', String(next));
      } catch {}
      return next;
    });
  };

  const maskMoney = (formattedValue) => (hideAmounts ? '$••••' : formattedValue);

  // Modales de turno
  const [isOpenShiftModalVisible, setIsOpenShiftModalVisible] = useState(false);
  const [isBlindCloseModalVisible, setIsBlindCloseModalVisible] = useState(false);
  const [justClosedShift, setJustClosedShift] = useState(null);
  const [selectedHistoryShift, setSelectedHistoryShift] = useState(null);

  const isShiftClosing = currentShift?.status === 'CLOSING';
  const closingStarterName = getUserShortName(
    currentShift?.closingStarter || currentShift?.opener
  );
  const isShiftActionBusy = startingClose || cancellingClose || submittingShift;

  // Si otro dispositivo cerró definitivamente el turno mientras el modal estaba abierto, lo cerramos
  useEffect(() => {
    if (isBlindCloseModalVisible && !currentShift && !submittingShift) {
      setIsBlindCloseModalVisible(false);
    }
  }, [isBlindCloseModalVisible, currentShift, submittingShift]);

  const isHistoricalMode = Boolean(historicalQuery);
  const isHistoricalPed = historicalQuery.startsWith('PED-');
  const isHistoricalMix = historicalQuery.startsWith('MIX-');

  const anyModalOpen =
    confirmModal.isOpen ||
    isOpenShiftModalVisible ||
    isBlindCloseModalVisible ||
    Boolean(justClosedShift) ||
    Boolean(selectedHistoryShift);

  useBarcodeScanner({
    enabled: isAdmin && activeSubTab === 'operacion' && !loading && !anyModalOpen,
    onScan: (scannedCode) => {
      const cleanCode = normalizeScanCode(scannedCode);
      if (!cleanCode) return;
      setSearchTerm(cleanCode);
      if (isHistoricalBarcode(cleanCode)) {
        if (filterSource !== 'ALL') setFilterSource('ALL');
        setHistoricalQuery(cleanCode);
      }
    },
  });

  useEffect(() => {
    if (!isAdmin) return;
    const normalized = normalizeScanCode(searchTerm);

    if (!normalized) {
      if (historicalQuery) setHistoricalQuery('');
      return;
    }

    if (isHistoricalBarcode(normalized)) {
      if (normalized === historicalQuery) return;
      const timer = setTimeout(() => {
        if (filterSource !== 'ALL') setFilterSource('ALL');
        setHistoricalQuery(normalized);
      }, 350);
      return () => clearTimeout(timer);
    } else if (historicalQuery) {
      setHistoricalQuery('');
    }
  }, [isAdmin, searchTerm, historicalQuery, filterSource, setHistoricalQuery]);

  // Inicia (o retoma) el estado CLOSING en el servidor antes de abrir el contador de billetes
  const handleStartOrResumeClose = async () => {
    if (!currentShift?.id || isShiftActionBusy) return;
    const lockedShift = await startCloseShift(currentShift.id);
    if (lockedShift) {
      setIsBlindCloseModalVisible(true);
    }
  };

  // Libera el estado CLOSING de vuelta a OPEN al cancelar desde el modal
  const handleCancelBlindClose = async () => {
    if (isShiftActionBusy) return;
    if (currentShift?.id && currentShift.status === 'CLOSING') {
      const released = await cancelCloseShift(currentShift.id);
      if (released) {
        setIsBlindCloseModalVisible(false);
      }
      return;
    }
    setIsBlindCloseModalVisible(false);
  };

  // Botón de rescate en barra/tarjeta para liberar un corte que quedó abierto en otro equipo
  const handleReleaseClosingFromBanner = async () => {
    if (!currentShift?.id || isShiftActionBusy) return;
    await cancelCloseShift(currentShift.id);
  };

  const handleConfirmBlindClose = async (shiftId, payload) => {
    const closed = await closeShift(shiftId, payload);
    if (closed) {
      setIsBlindCloseModalVisible(false);
      setJustClosedShift(closed);
    }
  };

  const handleSelectHistoryShift = async (shift) => {
    setSelectedHistoryShift(shift);
    setAuditDetail(null);
    await fetchShiftAuditDetail(shift.id);
  };

  const handleCloseAuditModal = () => {
    setJustClosedShift(null);
    setSelectedHistoryShift(null);
    setAuditDetail(null);
  };

  const handleExitHistoricalMode = () => {
    setSearchTerm('');
    clearHistoricalSearch();
  };

  const handleDateChange = (newDate) => {
    if (historicalQuery) {
      setSearchTerm('');
      clearHistoricalSearch();
    }
    setSelectedDate(newDate);
  };

  const setToday = () => {
    handleDateChange(getMexicoTodayYMD());
  };

  const handleFilterChange = (source) => {
    setFilterSource(source);
  };

  const getPaymentInfo = (tx) => {
    const methodStr = String(tx.paymentMethod || '').toUpperCase();
    const isTransfer = methodStr === 'TRANSFER' || tx.description?.toLowerCase().includes('transferencia');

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

  const activeTransactions = useMemo(
    () => transactions.filter((tx) => tx.status === 'ACTIVE'),
    [transactions]
  );

  const paymentStats = useMemo(() => {
    return activeTransactions.reduce(
      (acc, tx) => {
        const amount = parseFloat(tx.amount) || 0;
        const info = getPaymentInfo(tx);

        if (info.label === 'Efectivo') acc.efectivo += amount;
        else acc.digital += amount;

        return acc;
      },
      { efectivo: 0, digital: 0 }
    );
  }, [activeTransactions]);

  const handleConfirmLock = async () => {
    setIsProcessing(true);
    try {
      await executeConfirmAction();
    } finally {
      setIsProcessing(false);
    }
  };

  const groupedMovements = useMemo(() => {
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
  }, [transactions]);

  const filteredMovements = useMemo(() => {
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
  }, [groupedMovements, filterSource, searchTerm]);

  const historicalSummary = useMemo(() => {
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
  }, [isHistoricalMode, groupedMovements]);

  const buildMovementPresentation = (group) => {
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

  if (loadingShift || (isAdmin && loading)) {
    return (
      <div className="h-full w-full flex-1 flex flex-col items-center justify-center bg-gray-50 dark:bg-gray-950 lya:bg-lya-bg overflow-hidden">
        <motion.div
          animate={{ scale: [0.9, 1.1, 0.9], opacity: [0.5, 1, 0.5] }}
          transition={{ repeat: Infinity, duration: 1.5, ease: 'easeInOut' }}
          className="w-24 h-24 bg-white dark:bg-gray-900 rounded-[2.5rem] shadow-xl flex items-center justify-center mb-6 border border-gray-100 dark:border-gray-800"
        >
          <Calculator size={40} className="text-orange-500" />
        </motion.div>
        <h2 className="text-2xl font-black text-gray-900 dark:text-white lya:text-lya-text tracking-tight">
          Cargando Caja
        </h2>
        <p className="text-sm font-medium text-gray-500 dark:text-gray-400 mt-2 flex items-center gap-2">
          <Loader2 size={16} className="animate-spin text-orange-500" /> Sincronizando turno y movimientos...
        </p>
      </div>
    );
  }

  // =========================================================================
  // 🔒 VISTA BLINDADA PARA EMPLEADO (ARQUEO CIEGO REAL: SIN KPIs NI TOTALES)
  // =========================================================================
  if (!isAdmin) {
    return (
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3 }}
        className="h-full w-full flex-1 flex flex-col bg-gray-50 dark:bg-gray-950 lya:bg-lya-bg p-4 md:p-8 overflow-y-auto custom-scrollbar"
      >
        {/* Header Empleado */}
        <header className="flex items-center space-x-4 mb-6 bg-white dark:bg-gray-900 lya:bg-lya-surface p-6 rounded-[2rem] shadow-sm border border-gray-100 dark:border-gray-800 lya:border-lya-border/30 shrink-0">
          <div className="bg-orange-500 lya:bg-lya-primary text-white lya:text-lya-surface p-3 rounded-2xl shadow-md">
            <Wallet size={28} />
          </div>
          <div>
            <h1 className="text-2xl md:text-3xl font-extrabold text-gray-800 dark:text-white lya:text-lya-text tracking-tight">
              Turno de Caja
            </h1>
            <p className="text-sm font-medium text-gray-500 dark:text-gray-400 lya:text-lya-text/60 mt-1">
              Apertura de turno y corte definitivo con arqueo ciego
            </p>
          </div>
        </header>

        {/* Tarjeta central de estado de turno */}
        <div className="flex-1 flex items-center justify-center py-4">
          {!currentShift ? (
            <div className="w-full max-w-lg bg-white dark:bg-gray-900 lya:bg-lya-surface rounded-[2.5rem] p-8 shadow-xl border border-gray-100 dark:border-gray-800 lya:border-lya-border/40 text-center space-y-5">
              <div className="w-20 h-20 mx-auto rounded-[1.75rem] bg-amber-100 dark:bg-amber-500/20 text-amber-600 dark:text-amber-400 flex items-center justify-center">
                <Lock size={38} />
              </div>
              <div>
                <h2 className="text-2xl font-black text-gray-900 dark:text-white lya:text-lya-text">
                  Caja Cerrada
                </h2>
                <p className="text-sm font-medium text-gray-500 dark:text-gray-400 lya:text-lya-text/70 mt-2 leading-relaxed">
                  Aún no hay un turno abierto. Registra tu fondo inicial para habilitar cobros, abonos y liquidaciones en Cafetería y Pastelería.
                </p>
              </div>
              <motion.button
                whileTap={{ scale: 0.97 }}
                type="button"
                onClick={() => setIsOpenShiftModalVisible(true)}
                className="w-full py-4 rounded-2xl font-black text-sm uppercase tracking-wider text-white bg-emerald-600 md:hover:bg-emerald-700 lya:bg-lya-primary shadow-lg shadow-emerald-600/25 lya:shadow-lya-primary/25 transition-all flex items-center justify-center gap-2"
              >
                <LockOpen size={19} />
                Abrir Turno de Caja
              </motion.button>
            </div>
          ) : (
            <div className="w-full max-w-2xl bg-white dark:bg-gray-900 lya:bg-lya-surface rounded-[2.5rem] p-7 sm:p-8 shadow-xl border border-gray-100 dark:border-gray-800 lya:border-lya-border/40 space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-gray-100 dark:border-gray-800 lya:border-lya-border/20">
                <div className="flex items-center gap-3.5">
                  <div
                    className={`w-14 h-14 rounded-2xl flex items-center justify-center shrink-0 ${
                      isShiftClosing
                        ? 'bg-amber-100 dark:bg-amber-500/20 text-amber-600 dark:text-amber-400'
                        : 'bg-emerald-100 dark:bg-emerald-500/20 text-emerald-600 dark:text-emerald-400'
                    }`}
                  >
                    {isShiftClosing ? <Lock size={28} /> : <LockOpen size={28} />}
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      {isShiftClosing ? (
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase bg-amber-100 dark:bg-amber-500/20 text-amber-700 dark:text-amber-300">
                          <span className="w-2 h-2 rounded-full bg-amber-500 animate-pulse" />
                          En Proceso de Corte
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase bg-emerald-100 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300">
                          <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                          Turno Activo
                        </span>
                      )}
                      <span className="text-xs font-mono font-black text-gray-400">
                        {currentShift.folio}
                      </span>
                    </div>
                    <h2 className="text-xl font-black text-gray-900 dark:text-white lya:text-lya-text mt-1">
                      Titular: {getUserShortName(currentShift.opener)}
                    </h2>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                <div className="bg-gray-50 dark:bg-gray-950/70 lya:bg-lya-bg rounded-2xl p-4 border border-gray-200/70 dark:border-gray-800 lya:border-lya-border/30">
                  <p className="text-[10px] font-black uppercase tracking-wider text-gray-400 flex items-center gap-1">
                    <Clock size={12} /> Apertura
                  </p>
                  <p className="text-sm font-black text-gray-900 dark:text-white lya:text-lya-text mt-1">
                    {formatMexicoDateTime(currentShift.openedAt)}
                  </p>
                </div>

                <div className="bg-gray-50 dark:bg-gray-950/70 lya:bg-lya-bg rounded-2xl p-4 border border-gray-200/70 dark:border-gray-800 lya:border-lya-border/30">
                  <p className="text-[10px] font-black uppercase tracking-wider text-gray-400 flex items-center gap-1">
                    <Banknote size={12} /> Fondo Inicial
                  </p>
                  <p className="text-lg font-black text-emerald-600 dark:text-emerald-400 lya:text-[#03543F] mt-0.5 tabular-nums">
                    {formatMXN(currentShift.openingAmount)}
                  </p>
                </div>

                <div className="bg-gray-50 dark:bg-gray-950/70 lya:bg-lya-bg rounded-2xl p-4 border border-gray-200/70 dark:border-gray-800 lya:border-lya-border/30">
                  <p className="text-[10px] font-black uppercase tracking-wider text-gray-400 flex items-center gap-1">
                    <ShieldCheck size={12} /> Operaciones
                  </p>
                  <p className="text-lg font-black text-gray-900 dark:text-white lya:text-lya-text mt-0.5">
                    {currentShift.movementCount || 0} registradas
                  </p>
                </div>
              </div>

              {isShiftClosing ? (
                <>
                  <div className="p-4 rounded-2xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/50 flex items-start gap-3 text-xs font-semibold text-amber-900 dark:text-amber-200">
                    <AlertTriangle size={18} className="shrink-0 text-amber-500 mt-0.5" />
                    <span>
                      Corte en curso iniciado por <b>{closingStarterName}</b>
                      {currentShift.closingStartedAt
                        ? ` (${formatMexicoDateTime(currentShift.closingStartedAt)})`
                        : ''}
                      . Los cobros, abonos y devoluciones están pausados temporalmente hasta finalizar o liberar el corte.
                    </span>
                  </div>

                  {currentShift.canManageClosing ? (
                    <div className="flex flex-col sm:flex-row gap-3">
                      <motion.button
                        whileTap={!isShiftActionBusy ? { scale: 0.98 } : {}}
                        type="button"
                        disabled={isShiftActionBusy}
                        onClick={handleReleaseClosingFromBanner}
                        className="flex-1 py-4 rounded-2xl font-bold text-sm bg-gray-100 dark:bg-gray-800 lya:bg-lya-bg text-gray-700 dark:text-gray-200 lya:text-lya-text md:hover:bg-gray-200 dark:md:hover:bg-gray-700 transition-colors flex items-center justify-center gap-2 disabled:opacity-60"
                      >
                        {cancellingClose ? (
                          <>
                            <Loader2 size={17} className="animate-spin" />
                            Liberando caja...
                          </>
                        ) : (
                          <>
                            <RotateCcw size={17} />
                            Cancelar corte
                          </>
                        )}
                      </motion.button>

                      <motion.button
                        whileTap={!isShiftActionBusy ? { scale: 0.98 } : {}}
                        type="button"
                        disabled={isShiftActionBusy}
                        onClick={handleStartOrResumeClose}
                        className="flex-[1.5] py-4 rounded-2xl font-black text-sm uppercase tracking-wider text-white bg-orange-500 md:hover:bg-orange-600 lya:bg-lya-primary shadow-lg shadow-orange-500/25 lya:shadow-lya-primary/25 transition-all flex items-center justify-center gap-2 disabled:opacity-60"
                      >
                        {startingClose ? (
                          <>
                            <Loader2 size={18} className="animate-spin" />
                            Abriendo conteo...
                          </>
                        ) : (
                          <>
                            <Lock size={18} />
                            Continuar Conteo
                          </>
                        )}
                      </motion.button>
                    </div>
                  ) : (
                    <div className="p-4 rounded-2xl bg-gray-100 dark:bg-gray-800 lya:bg-lya-bg text-center text-xs font-bold text-gray-600 dark:text-gray-300 lya:text-lya-text">
                      Espera a que <b>{closingStarterName}</b> termine el corte para volver a cobrar o abrir el siguiente turno.
                    </div>
                  )}
                </>
              ) : (
                <>
                  <div className="p-4 rounded-2xl bg-indigo-50/80 dark:bg-indigo-950/30 lya:bg-lya-bg border border-indigo-100 dark:border-indigo-900/40 lya:border-lya-border/30 flex items-start gap-3 text-xs font-semibold text-indigo-800 dark:text-indigo-200 lya:text-lya-text/80">
                    <Users size={18} className="shrink-0 text-indigo-500 lya:text-lya-primary mt-0.5" />
                    <span>
                      Todos los cobros de Cafetería y Pastelería se registran automáticamente en este turno conservando la firma de quien los cobró. Los totales se mantienen ocultos por política de <b>Arqueo Ciego</b> hasta cerrar el turno.
                    </span>
                  </div>

                  {currentShift.canClose ? (
                    <motion.button
                      whileTap={!isShiftActionBusy ? { scale: 0.98 } : {}}
                      type="button"
                      disabled={isShiftActionBusy}
                      onClick={handleStartOrResumeClose}
                      className="w-full py-4 rounded-2xl font-black text-sm uppercase tracking-wider text-white bg-orange-500 md:hover:bg-orange-600 lya:bg-lya-primary shadow-lg shadow-orange-500/25 lya:shadow-lya-primary/25 transition-all flex items-center justify-center gap-2 disabled:opacity-60"
                    >
                      {startingClose ? (
                        <>
                          <Loader2 size={18} className="animate-spin" />
                          Iniciando corte...
                        </>
                      ) : (
                        <>
                          <Lock size={18} />
                          Cerrar Turno y Hacer Corte (Arqueo Ciego)
                        </>
                      )}
                    </motion.button>
                  ) : (
                    <div className="p-4 rounded-2xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/50 text-center text-xs font-bold text-amber-800 dark:text-amber-300">
                      Solo <b>{getUserShortName(currentShift.opener)}</b> o un <b>Administrador</b> pueden cerrar este turno. Puedes seguir cobrando normalmente.
                    </div>
                  )}
                </>
              )}
            </div>
          )}
        </div>

        {/* Modales de turno para Empleado */}
        <QuickOpenShiftModal
          isOpen={isOpenShiftModalVisible}
          user={user}
          onClose={() => setIsOpenShiftModalVisible(false)}
          onSuccess={() => {
            setIsOpenShiftModalVisible(false);
            refreshCurrentShift({ silent: true });
          }}
        />

        <BlindCloseShiftModal
          isOpen={isBlindCloseModalVisible}
          shift={currentShift}
          submitting={submittingShift}
          cancelling={cancellingClose}
          onClose={handleCancelBlindClose}
          onConfirmClose={handleConfirmBlindClose}
        />

        <ShiftAuditModal
          isOpen={Boolean(justClosedShift)}
          shift={justClosedShift}
          isJustClosed={true}
          isAdmin={false}
          printerEnabled={printerEnabled}
          ownerWhatsapp={ownerWhatsapp}
          printingShiftId={printingShiftId}
          onPrint={printShiftTicket}
          sendingEmailShiftId={sendingEmailShiftId}
          onSendEmail={sendShiftByEmail}
          onClose={handleCloseAuditModal}
        />
      </motion.div>
    );
  }

  // =========================================================================
  // 👑 VISTA COMPLETA PARA ADMINISTRADOR (TURNO + MOVIMIENTOS + HISTORIAL)
  // =========================================================================
  const containerVariants = {
    hidden: { opacity: 0 },
    show: { opacity: 1, transition: { staggerChildren: 0.05 } },
  };

  const cardVariants = {
    hidden: { opacity: 0, y: 20 },
    show: { opacity: 1, y: 0, transition: { duration: 0.3, ease: 'easeOut' } },
  };

  const maxDateLimit = getMexicoTodayYMD();

  const bannerTheme = isHistoricalPed
    ? {
        wrapper: 'bg-pink-50 dark:bg-pink-950/30 border-pink-200/80 dark:border-pink-800/50',
        pill: 'bg-pink-600 text-white',
        code: 'text-pink-800 dark:text-pink-200',
        btn: 'border-pink-200 dark:border-pink-800/60 text-pink-700 dark:text-pink-300 md:hover:bg-pink-100 dark:md:hover:bg-pink-900/40',
        dateBadge: 'text-pink-600 dark:text-pink-400',
      }
    : isHistoricalMix || historicalSummary?.isMixed
    ? {
        wrapper: 'bg-purple-50 dark:bg-purple-950/30 border-purple-200/80 dark:border-purple-800/50',
        pill: 'bg-purple-600 text-white',
        code: 'text-purple-800 dark:text-purple-200',
        btn: 'border-purple-200 dark:border-purple-800/60 text-purple-700 dark:text-purple-300 md:hover:bg-purple-100 dark:md:hover:bg-purple-900/40',
        dateBadge: 'text-purple-600 dark:text-purple-400',
      }
    : {
        wrapper: 'bg-orange-50 dark:bg-orange-950/30 border-orange-200/80 dark:border-orange-800/50',
        pill: 'bg-orange-500 text-white',
        code: 'text-orange-800 dark:text-orange-200',
        btn: 'border-orange-200 dark:border-orange-800/60 text-orange-700 dark:text-orange-300 md:hover:bg-orange-100 dark:md:hover:bg-orange-900/40',
        dateBadge: 'text-orange-600 dark:text-orange-400',
      };

  const activeAuditShift = justClosedShift || auditDetail?.shift || selectedHistoryShift;
  const activeAuditTransactions = justClosedShift ? [] : auditDetail?.transactions || [];

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4, ease: 'easeOut' }}
      className="h-full w-full flex-1 flex flex-col bg-gray-50 dark:bg-gray-950 lya:bg-lya-bg p-4 md:p-8 transition-colors duration-300 relative overflow-hidden"
    >
      {/* HEADER + SELECTOR DE PESTAÑAS */}
      <header className="flex flex-col xl:flex-row justify-between items-start xl:items-center gap-4 mb-5 bg-white dark:bg-gray-900 lya:bg-lya-surface p-5 sm:p-6 rounded-[2rem] shadow-sm border border-gray-100 dark:border-gray-800 lya:border-lya-border/30 shrink-0 z-10 relative">
        <div className="flex items-center space-x-4">
          <div className="bg-orange-500 lya:bg-lya-primary text-white lya:text-lya-surface p-3 rounded-2xl shadow-md shadow-orange-500/20 lya:shadow-lya-primary/20">
            <Calculator size={28} />
          </div>
          <div>
            <h1 className="text-2xl md:text-3xl font-extrabold text-gray-800 dark:text-white lya:text-lya-text tracking-tight">
              Caja y Cortes
            </h1>
            <p className="text-sm font-medium text-gray-500 dark:text-gray-400 lya:text-lya-text/60 mt-0.5">
              Turnos con arqueo ciego, ingresos del día y auditoría de cortes
            </p>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 w-full xl:w-auto">
          <div className="flex bg-gray-100 dark:bg-gray-950 lya:bg-lya-bg p-1 rounded-2xl border border-gray-200 dark:border-gray-800 lya:border-lya-border/30">
            <button
              type="button"
              onClick={() => setActiveSubTab('operacion')}
              className={`flex-1 sm:flex-none px-4 py-2.5 rounded-xl text-xs font-black transition-all flex items-center justify-center gap-1.5 ${
                activeSubTab === 'operacion'
                  ? 'bg-white dark:bg-gray-800 lya:bg-lya-surface text-gray-900 dark:text-white lya:text-lya-text shadow-sm'
                  : 'text-gray-500 dark:text-gray-400 lya:text-lya-text/60'
              }`}
            >
              <Wallet size={15} /> Turno y Movimientos
            </button>
            <button
              type="button"
              onClick={() => setActiveSubTab('cortes')}
              className={`flex-1 sm:flex-none px-4 py-2.5 rounded-xl text-xs font-black transition-all flex items-center justify-center gap-1.5 ${
                activeSubTab === 'cortes'
                  ? 'bg-white dark:bg-gray-800 lya:bg-lya-surface text-gray-900 dark:text-white lya:text-lya-text shadow-sm'
                  : 'text-gray-500 dark:text-gray-400 lya:text-lya-text/60'
              }`}
            >
              <History size={15} /> Historial de Cortes
            </button>
          </div>

          {activeSubTab === 'operacion' && (
            <div className="flex items-center gap-2">
              <motion.button
                whileTap={{ scale: 0.95 }}
                type="button"
                onClick={toggleHideAmounts}
                title={hideAmounts ? 'Mostrar montos en pantalla' : 'Ocultar montos en pantalla'}
                className={`p-3 rounded-xl border transition-all shadow-sm flex items-center justify-center ${
                  hideAmounts
                    ? 'bg-gray-900 dark:bg-white lya:bg-lya-primary text-white dark:text-gray-900 border-transparent'
                    : 'bg-gray-50 dark:bg-gray-800 lya:bg-lya-bg text-gray-600 dark:text-gray-300 lya:text-lya-text border-gray-200 dark:border-gray-700 lya:border-lya-border/40 md:hover:bg-gray-100 dark:md:hover:bg-gray-700'
                }`}
              >
                {hideAmounts ? <Eye size={17} /> : <EyeOff size={17} />}
              </motion.button>

              <motion.button
                whileTap={{ scale: 0.95 }}
                onClick={setToday}
                className="px-4 py-3 bg-orange-100 dark:bg-orange-500/20 text-orange-600 dark:text-orange-400 font-bold text-xs rounded-xl md:hover:bg-orange-200 dark:md:hover:bg-orange-500/30 transition-all shadow-sm lya:bg-lya-primary/10 lya:text-lya-primary"
              >
                Hoy
              </motion.button>

              <CustomDatePicker
                value={selectedDate}
                max={maxDateLimit}
                onChange={(val) => handleDateChange(val)}
                align="right"
                showTodayButton={true}
                allowClear={false}
                className="flex-1 sm:w-44"
                buttonClassName="!py-3 !px-3.5 !bg-gray-50 dark:!bg-gray-800 lya:!bg-lya-bg !border-gray-200 dark:!border-gray-700 lya:!border-lya-border/40 shadow-inner"
              />
            </div>
          )}
        </div>
      </header>

      {/* PESTAÑA 2: HISTORIAL DE CORTES */}
      {activeSubTab === 'cortes' ? (
        <ShiftsHistoryTab
          shifts={shiftsHistory}
          loading={loadingHistory}
          printerEnabled={printerEnabled}
          ownerWhatsapp={ownerWhatsapp}
          printingShiftId={printingShiftId}
          onFetchHistory={fetchShiftsHistory}
          onSelectShift={handleSelectHistoryShift}
          onPrintShift={printShiftTicket}
        />
      ) : (
        <>
          {/* BARRA NEO-BENTO DE ESTADO DE TURNO ACTIVO (OPEN / CLOSING / CLOSED) */}
          <div
            className={`mb-5 px-5 py-3.5 rounded-[1.75rem] border shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-3 shrink-0 ${
              !currentShift
                ? 'bg-amber-50/80 dark:bg-amber-950/25 lya:bg-lya-surface border-amber-200/80 dark:border-amber-800/40 lya:border-amber-300'
                : isShiftClosing
                ? 'bg-amber-50/90 dark:bg-amber-950/30 lya:bg-amber-50 border-amber-300/90 dark:border-amber-700/60 lya:border-amber-400'
                : 'bg-emerald-50/70 dark:bg-emerald-950/20 lya:bg-lya-surface border-emerald-200/80 dark:border-emerald-800/40 lya:border-lya-primary/30'
            }`}
          >
            {currentShift ? (
              isShiftClosing ? (
                <>
                  <div className="flex flex-wrap items-center gap-2.5 text-xs">
                    <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl font-black uppercase tracking-wider bg-amber-500 text-white">
                      <span className="w-2 h-2 rounded-full bg-white animate-pulse" />
                      En Corte · Cobros Pausados
                    </span>
                    <span className="font-mono font-black text-gray-800 dark:text-white lya:text-lya-text">
                      {currentShift.folio}
                    </span>
                    <span className="text-gray-300 dark:text-gray-700">•</span>
                    <span className="font-bold text-amber-900 dark:text-amber-200 lya:text-lya-text">
                      Contando: <b>{closingStarterName}</b>
                    </span>
                    <span className="text-gray-300 dark:text-gray-700">•</span>
                    <span className="font-bold text-gray-600 dark:text-gray-300">
                      Fondo: <b>{maskMoney(formatMXN(currentShift.openingAmount))}</b> · {currentShift.movementCount || 0} mov.
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <motion.button
                      whileTap={!isShiftActionBusy ? { scale: 0.96 } : {}}
                      type="button"
                      disabled={isShiftActionBusy}
                      onClick={handleReleaseClosingFromBanner}
                      className="px-3.5 py-2.5 rounded-xl bg-white dark:bg-gray-800 lya:bg-lya-surface border border-amber-300 dark:border-amber-700 text-amber-800 dark:text-amber-300 text-xs font-black uppercase tracking-wider flex items-center gap-1.5 transition-colors disabled:opacity-60"
                    >
                      {cancellingClose ? (
                        <>
                          <Loader2 size={14} className="animate-spin" />
                          Liberando...
                        </>
                      ) : (
                        <>
                          <RotateCcw size={14} />
                          Liberar Caja
                        </>
                      )}
                    </motion.button>

                    <motion.button
                      whileTap={!isShiftActionBusy ? { scale: 0.96 } : {}}
                      type="button"
                      disabled={isShiftActionBusy}
                      onClick={handleStartOrResumeClose}
                      className="px-4 py-2.5 rounded-xl bg-orange-500 md:hover:bg-orange-600 lya:bg-lya-primary text-white text-xs font-black uppercase tracking-wider shadow-md flex items-center gap-2 disabled:opacity-60"
                    >
                      {startingClose ? (
                        <>
                          <Loader2 size={14} className="animate-spin" />
                          Abriendo...
                        </>
                      ) : (
                        <>
                          <Lock size={14} />
                          Continuar Corte
                        </>
                      )}
                    </motion.button>
                  </div>
                </>
              ) : (
                <>
                  <div className="flex flex-wrap items-center gap-2.5 text-xs">
                    <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl font-black uppercase tracking-wider bg-emerald-600 text-white">
                      <span className="w-2 h-2 rounded-full bg-white animate-pulse" />
                      Turno Abierto
                    </span>
                    <span className="font-mono font-black text-gray-800 dark:text-white lya:text-lya-text">
                      {currentShift.folio}
                    </span>
                    <span className="text-gray-300 dark:text-gray-700">•</span>
                    <span className="font-bold text-gray-700 dark:text-gray-200 lya:text-lya-text">
                      Abrió: <b>{getUserShortName(currentShift.opener)}</b> ({formatMexicoDateTime(currentShift.openedAt)})
                    </span>
                    <span className="text-gray-300 dark:text-gray-700">•</span>
                    <span className="font-bold text-emerald-700 dark:text-emerald-300 lya:text-[#03543F]">
                      Fondo: <b>{maskMoney(formatMXN(currentShift.openingAmount))}</b>
                    </span>
                    <span className="text-gray-300 dark:text-gray-700">•</span>
                    <span className="font-bold text-gray-500 dark:text-gray-400">
                      {currentShift.movementCount || 0} mov.
                    </span>
                  </div>

                  <motion.button
                    whileTap={!isShiftActionBusy ? { scale: 0.96 } : {}}
                    type="button"
                    disabled={isShiftActionBusy}
                    onClick={handleStartOrResumeClose}
                    className="self-start md:self-auto px-4 py-2.5 rounded-xl bg-orange-500 md:hover:bg-orange-600 lya:bg-lya-primary text-white text-xs font-black uppercase tracking-wider shadow-md flex items-center gap-2 shrink-0 disabled:opacity-60"
                  >
                    {startingClose ? (
                      <>
                        <Loader2 size={14} className="animate-spin" />
                        Iniciando corte...
                      </>
                    ) : (
                      <>
                        <Lock size={14} />
                        Cerrar Turno (Arqueo Ciego)
                      </>
                    )}
                  </motion.button>
                </>
              )
            ) : (
              <>
                <div className="flex items-center gap-2.5 text-xs font-bold text-amber-800 dark:text-amber-300 lya:text-lya-text">
                  <Lock size={16} className="text-amber-600 shrink-0" />
                  <span>
                    <b>Caja cerrada:</b> Abre un turno con tu fondo inicial para registrar cobros, abonos o devoluciones.
                  </span>
                </div>

                <motion.button
                  whileTap={{ scale: 0.96 }}
                  type="button"
                  onClick={() => setIsOpenShiftModalVisible(true)}
                  className="self-start md:self-auto px-4 py-2.5 rounded-xl bg-emerald-600 md:hover:bg-emerald-700 lya:bg-lya-primary text-white text-xs font-black uppercase tracking-wider shadow-md flex items-center gap-2 shrink-0"
                >
                  <LockOpen size={14} />
                  Abrir Turno
                </motion.button>
              </>
            )}
          </div>

          {/* KPIs */}
          <motion.div
            variants={containerVariants}
            initial="hidden"
            animate="show"
            className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-4 mb-5 shrink-0"
          >
            <motion.div variants={cardVariants} className="col-span-2 md:col-span-1 bg-gray-900 dark:bg-gray-800 lya:bg-[#03543F] text-white rounded-[2rem] p-5 shadow-lg relative overflow-hidden transform transition-all md:hover:-translate-y-1">
              <p className="text-gray-400 lya:text-emerald-100 text-[10px] font-black uppercase tracking-wider mb-1">
                {isHistoricalMode ? 'Total Historial' : 'Total del Día'}
              </p>
              <h2 className="text-3xl font-black">{maskMoney(`$${resumen.total.toFixed(2)}`)}</h2>
              <Calculator className="absolute -right-4 -bottom-4 opacity-10 w-20 h-20" />
            </motion.div>

            <motion.div variants={cardVariants} className="col-span-2 md:col-span-1 bg-white dark:bg-gray-900 border border-gray-100 dark:border-gray-800 rounded-[2rem] p-5 shadow-sm lya:bg-lya-surface lya:border-lya-border/30 transform transition-all md:hover:-translate-y-1">
              <div className="flex items-center gap-2 text-emerald-500 mb-1">
                <Banknote size={16} />
                <span className="text-[10px] font-black uppercase tracking-wider text-gray-400 lya:text-lya-text/50">Efectivo</span>
              </div>
              <h2 className="text-2xl font-extrabold text-emerald-600 dark:text-emerald-400 lya:text-[#03543F]">{maskMoney(`$${paymentStats.efectivo.toFixed(2)}`)}</h2>
            </motion.div>

            <motion.div variants={cardVariants} className="col-span-2 md:col-span-1 bg-white dark:bg-gray-900 border border-gray-100 dark:border-gray-800 rounded-[2rem] p-5 shadow-sm lya:bg-lya-surface lya:border-lya-border/30 transform transition-all md:hover:-translate-y-1">
              <div className="flex items-center gap-2 text-blue-500 mb-1">
                <Landmark size={16} />
                <span className="text-[10px] font-black uppercase tracking-wider text-gray-400 lya:text-lya-text/50">Transferencias</span>
              </div>
              <h2 className="text-2xl font-extrabold text-blue-600 dark:text-blue-400 lya:text-blue-600">{maskMoney(`$${paymentStats.digital.toFixed(2)}`)}</h2>
            </motion.div>

            <motion.div variants={cardVariants} className="bg-white dark:bg-gray-900 border border-gray-100 dark:border-gray-800 rounded-[2rem] p-5 shadow-sm lya:bg-lya-surface lya:border-lya-border/30 transform transition-all md:hover:-translate-y-1">
              <div className="flex items-center gap-2 text-orange-500 mb-1">
                <Coffee size={14} />
                <span className="text-[10px] font-black uppercase tracking-wider text-gray-400 lya:text-lya-text/50">Cafetería</span>
              </div>
              <h2 className="text-xl font-extrabold text-orange-600 dark:text-orange-400 lya:text-[#9B1C1C]">{maskMoney(`$${resumen.cafeteria.toFixed(2)}`)}</h2>
            </motion.div>

            <motion.div variants={cardVariants} className="bg-white dark:bg-gray-900 border border-gray-100 dark:border-gray-800 rounded-[2rem] p-5 shadow-sm lya:bg-lya-surface lya:border-lya-border/30 transform transition-all md:hover:-translate-y-1">
              <div className="flex items-center gap-2 text-pink-500 mb-1">
                <Cake size={14} />
                <span className="text-[10px] font-black uppercase tracking-wider text-gray-400 lya:text-lya-text/50">Pastelería</span>
              </div>
              <h2 className="text-xl font-extrabold text-pink-600 dark:text-pink-400 lya:text-[#9D174D]">{maskMoney(`$${resumen.pasteleria.toFixed(2)}`)}</h2>
            </motion.div>

            <motion.div variants={cardVariants} className="bg-white dark:bg-gray-900 border border-gray-100 dark:border-gray-800 rounded-[2rem] p-5 shadow-sm lya:bg-lya-surface lya:border-lya-border/30 transform transition-all md:hover:-translate-y-1">
              <div className="flex items-center gap-2 text-red-500 mb-1">
                <XCircle size={14} />
                <span className="text-[10px] font-black uppercase tracking-wider text-gray-400 lya:text-lya-text/50">Anulado</span>
              </div>
              <h2 className="text-xl font-extrabold text-red-600 dark:text-red-400 lya:text-red-600">{maskMoney(`$${resumen.anulados.toFixed(2)}`)}</h2>
            </motion.div>
          </motion.div>

          {/* BARRA DE FILTROS Y BÚSQUEDA */}
          <div className="mb-4 bg-white dark:bg-gray-900 lya:bg-lya-surface p-2 rounded-2xl shadow-sm border border-gray-100 dark:border-gray-800 lya:border-lya-border/30 flex flex-col md:flex-row justify-between items-center gap-4 shrink-0">
            <h3 className="text-gray-700 dark:text-gray-300 lya:text-lya-text font-bold flex items-center gap-2 pl-2 whitespace-nowrap">
              <Filter size={18} className="text-gray-400 lya:text-lya-text/50" /> Movimientos ({filteredMovements.length})
            </h3>

            <div className="flex flex-col sm:flex-row items-center gap-2 w-full md:w-auto overflow-x-auto custom-scrollbar p-1">
              <div className="relative w-full sm:w-72 flex-shrink-0">
                <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                  <Search size={16} className="text-gray-400 dark:text-gray-500 lya:text-lya-text/50" />
                </div>
                <input
                  type="text"
                  placeholder="Buscar o escanear PED, MIX, CAF..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && searchTerm.trim()) {
                      e.preventDefault();
                      const clean = normalizeScanCode(searchTerm);
                      if (clean !== searchTerm) setSearchTerm(clean);
                      if (isHistoricalBarcode(clean)) {
                        if (filterSource !== 'ALL') setFilterSource('ALL');
                        setHistoricalQuery(clean);
                      }
                    }
                  }}
                  className="w-full pl-9 pr-9 py-2 bg-gray-50 dark:bg-gray-950 lya:bg-lya-bg border border-gray-200 dark:border-gray-800 lya:border-lya-border/30 rounded-xl text-sm font-normal text-gray-800 dark:text-white lya:text-lya-text focus:outline-none focus:ring-2 focus:ring-orange-500/30 lya:focus:ring-lya-primary/30 transition-all placeholder:font-normal placeholder:text-gray-400 dark:placeholder:text-gray-500 lya:placeholder:text-lya-text/40"
                />
                {searchTerm && (
                  <button
                    type="button"
                    onClick={handleExitHistoricalMode}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-gray-400 md:hover:text-gray-600 dark:md:hover:text-gray-200 lya:text-lya-text/40 lya:md:hover:text-lya-text rounded-full transition-colors"
                    title="Limpiar búsqueda"
                  >
                    <X size={15} />
                  </button>
                )}
              </div>

              <div className="flex bg-gray-50 dark:bg-gray-950 lya:bg-lya-bg p-1 rounded-xl border border-gray-200 dark:border-gray-800 lya:border-lya-border/30 w-full sm:w-auto flex-shrink-0">
                <motion.button
                  whileTap={{ scale: 0.95 }}
                  onClick={() => handleFilterChange('ALL')}
                  className={`flex-1 sm:flex-none px-5 py-2 text-xs font-black rounded-lg transition-all ${filterSource === 'ALL' ? 'bg-white dark:bg-gray-800 lya:bg-lya-surface text-gray-800 dark:text-white lya:text-lya-text shadow-sm' : 'text-gray-500 md:hover:text-gray-700 dark:md:hover:text-gray-300 lya:text-lya-text/50 lya:md:hover:text-lya-text/80'}`}
                >
                  Todos
                </motion.button>
                <motion.button
                  whileTap={{ scale: 0.95 }}
                  onClick={() => handleFilterChange('CAFETERIA')}
                  className={`flex-1 sm:flex-none px-5 py-2 text-xs font-black rounded-lg transition-all flex items-center justify-center gap-1.5 ${filterSource === 'CAFETERIA' ? 'bg-orange-100 dark:bg-orange-900/30 text-orange-600 dark:text-orange-400 shadow-sm lya:bg-[#FDE8E8] lya:text-[#9B1C1C]' : 'text-gray-500 md:hover:text-orange-500 lya:text-lya-text/50 lya:md:hover:text-[#9B1C1C]'}`}
                >
                  <Coffee size={14} /> Cafetería
                </motion.button>
                <motion.button
                  whileTap={{ scale: 0.95 }}
                  onClick={() => handleFilterChange('PASTELERIA')}
                  className={`flex-1 sm:flex-none px-5 py-2 text-xs font-black rounded-lg transition-all flex items-center justify-center gap-1.5 ${filterSource === 'PASTELERIA' ? 'bg-pink-100 dark:bg-pink-900/30 text-pink-600 dark:text-pink-400 shadow-sm lya:bg-[#FCE8F3] lya:text-[#9D174D]' : 'text-gray-500 md:hover:text-pink-500 lya:text-lya-text/50 lya:md:hover:text-[#9D174D]'}`}
                >
                  <Cake size={14} /> Pastelería
                </motion.button>
              </div>

              <motion.button
                whileTap={{ scale: 0.95 }}
                onClick={() => setShowModDetails(!showModDetails)}
                className={`flex items-center justify-center gap-2 px-4 py-2 text-xs font-black rounded-xl transition-all w-full sm:w-auto flex-shrink-0 ${
                  showModDetails
                    ? 'bg-orange-100 text-orange-600 border-orange-200 dark:bg-orange-900/30 dark:text-orange-400 dark:border-orange-800/50 lya:bg-lya-primary/10 lya:text-lya-primary lya:border-lya-primary/20'
                    : 'bg-white dark:bg-gray-800 text-gray-500 border-gray-200 dark:border-gray-700 lya:bg-lya-surface lya:border-lya-border/40 md:hover:bg-gray-50 dark:md:hover:bg-gray-700 lya:md:hover:bg-lya-bg/50'
                } border shadow-sm`}
              >
                {showModDetails ? <EyeOff size={14} /> : <Eye size={14} />}
                {showModDetails ? 'Ocultar Desglose' : 'Ver Desglose'}
              </motion.button>
            </div>
          </div>

          {/* BANNER DE BÚSQUEDA HISTÓRICA GLOBAL */}
          <AnimatePresence>
            {isHistoricalMode && (
              <motion.div
                initial={{ opacity: 0, y: -8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                transition={{ duration: 0.2 }}
                className={`mb-4 px-5 py-3.5 rounded-2xl lya:bg-lya-surface border lya:border-lya-primary/30 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-3 shrink-0 ${bannerTheme.wrapper}`}
              >
                <div className="flex flex-wrap items-center gap-2.5">
                  <span className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-xl text-[11px] font-black uppercase tracking-wider shadow-sm ${bannerTheme.pill}`}>
                    {searchingHistory ? <Loader2 size={13} className="animate-spin" /> : <History size={13} />}
                    Historial Completo · Todas las fechas
                  </span>

                  <span className={`text-sm font-black font-mono lya:text-lya-text ${bannerTheme.code}`}>
                    {historicalQuery}
                  </span>

                  {historicalSummary?.kind === 'PASTELERIA' && (
                    <div className="flex flex-wrap items-center gap-2 text-xs font-bold text-gray-700 dark:text-gray-300 lya:text-lya-text/80">
                      <span className="text-gray-300 dark:text-gray-700">•</span>
                      <span>Cliente: <b>{historicalSummary.cliente}</b></span>
                      <span className="text-gray-300 dark:text-gray-700">•</span>
                      <span>Valor: <b>{maskMoney(`$${historicalSummary.costoTotal.toFixed(2)}`)}</b></span>
                      <span className="text-gray-300 dark:text-gray-700">•</span>
                      <span className={historicalSummary.resta <= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-amber-600 dark:text-amber-400'}>
                        {historicalSummary.resta <= 0
                          ? 'Liquidado'
                          : `Resta: ${maskMoney(`$${historicalSummary.resta.toFixed(2)}`)}`}
                      </span>
                    </div>
                  )}

                  {historicalSummary?.kind === 'POS' && (
                    <div className="flex flex-wrap items-center gap-2 text-xs font-bold text-gray-700 dark:text-gray-300 lya:text-lya-text/80">
                      <span className="text-gray-300 dark:text-gray-700">•</span>
                      <span>Servicio: <b>{historicalSummary.servicio}</b></span>
                      {historicalSummary.isMixed && (
                        <>
                          <span className="text-gray-300 dark:text-gray-700">•</span>
                          <span className="text-purple-700 dark:text-purple-300">
                            Ticket Mixto (☕ {maskMoney(`$${historicalSummary.totalCaf.toFixed(2)}`)} + 🎂 {maskMoney(`$${historicalSummary.totalPas.toFixed(2)}`)})
                          </span>
                        </>
                      )}
                      <span className="text-gray-300 dark:text-gray-700">•</span>
                      <span>Total: <b>{maskMoney(`$${historicalSummary.totalCobrado.toFixed(2)}`)}</b></span>
                    </div>
                  )}
                </div>

                <button
                  type="button"
                  onClick={handleExitHistoricalMode}
                  className={`self-start md:self-auto px-3.5 py-1.5 rounded-xl bg-white dark:bg-gray-900 lya:bg-lya-bg border text-xs font-black transition-colors flex items-center gap-1.5 shrink-0 ${bannerTheme.btn}`}
                >
                  <X size={14} /> Volver al día ({selectedDate})
                </button>
              </motion.div>
            )}
          </AnimatePresence>

          {/* TABLA PRINCIPAL DE MOVIMIENTOS */}
          <div className="flex-1 bg-white dark:bg-gray-900 rounded-[2rem] border border-gray-100 dark:border-gray-800 shadow-sm flex flex-col overflow-hidden relative lya:bg-lya-surface lya:border-lya-border/30 mb-2 min-h-[260px]">
            <div className="overflow-y-auto custom-scrollbar flex-1 relative z-10">
              <table className="w-full text-left border-collapse relative min-w-max">
                <thead className="bg-gray-100 dark:bg-gray-950 lya:bg-lya-bg sticky top-0 z-20 border-b border-gray-200 dark:border-gray-800 lya:border-lya-border/30">
                  <tr>
                    <th className="p-5 text-xs font-black text-gray-400 uppercase tracking-wider lya:text-lya-text/50">
                      {isHistoricalMode ? 'Fecha y Hora' : 'Hora'}
                    </th>
                    <th className="p-5 text-xs font-black text-gray-400 uppercase tracking-wider lya:text-lya-text/50">Origen / Caja</th>
                    <th className="p-5 text-xs font-black text-gray-400 uppercase tracking-wider lya:text-lya-text/50">Desglose del Movimiento</th>
                    <th className="p-5 text-xs font-black text-gray-400 uppercase tracking-wider text-right lya:text-lya-text/50">Monto</th>
                    <th className="p-5 text-xs font-black text-gray-400 uppercase tracking-wider text-center lya:text-lya-text/50">Estado</th>
                    <th className="p-5 text-xs font-black text-gray-400 uppercase tracking-wider text-center lya:text-lya-text/50">Acciones</th>
                  </tr>
                </thead>

                <AnimatePresence mode="wait">
                  {filteredMovements.length === 0 && !loading ? (
                    <motion.tbody
                      key="empty-state"
                      initial={{ opacity: 0, y: 15 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -15 }}
                      transition={{ duration: 0.2, ease: 'easeOut' }}
                      className="divide-y divide-gray-100 dark:divide-gray-800 lya:divide-lya-border/10"
                    >
                      <tr>
                        <td colSpan="6" className="text-center py-16 text-gray-400 font-medium lya:text-lya-text/50">
                          {searchingHistory
                            ? `Buscando historial completo de "${historicalQuery}"...`
                            : isHistoricalMode
                            ? `No hay movimientos registrados en Caja para "${historicalQuery}" en ninguna fecha.`
                            : searchTerm !== ''
                            ? `No se encontraron resultados para "${searchTerm}"`
                            : filterSource === 'ALL'
                            ? 'No hay movimientos registrados en esta fecha.'
                            : `No hay movimientos de ${formatSourceLabel(filterSource).toLowerCase()} en esta fecha.`}
                        </td>
                      </tr>
                    </motion.tbody>
                  ) : (
                    <motion.tbody
                      key={`${filterSource}-${historicalQuery}-${searchTerm}`}
                      initial={{ opacity: 0, y: 15 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -15 }}
                      transition={{ duration: 0.2, ease: 'easeOut' }}
                      className="divide-y divide-gray-100 dark:divide-gray-800 lya:divide-lya-border/10"
                    >
                      {filteredMovements.map((group) => {
                        const isCancelled = group.allCancelled;
                        const creatorName = group.creator
                          ? group.creator.fullName?.split(' ')[0] || group.creator.username
                          : 'Sistema';

                        const payInfo = getPaymentInfo(group.rawTransactions[0] || {});
                        const details = buildMovementPresentation(group);

                        let displayAmount = group.totalActiveAmount;
                        if (isCancelled) {
                          displayAmount = group.totalCancelledAmount;
                        } else if (filterSource === 'CAFETERIA') {
                          displayAmount = group.cafeteriaActiveAmount;
                        } else if (filterSource === 'PASTELERIA') {
                          displayAmount = group.pasteleriaActiveAmount;
                        }

                        const isNegative = !isCancelled && displayAmount < 0;
                        const absAmount = Math.abs(displayAmount).toFixed(2);
                        const isManual = group.sources.includes('MANUAL');
                        const showProductDeptBadge = details.isMixedPos && filterSource === 'ALL';

                        return (
                          <tr
                            key={group.id}
                            className={`align-top ${isCancelled ? 'bg-red-50/40 dark:bg-red-900/5 lya:bg-red-500/5' : 'md:hover:bg-gray-50/80 dark:md:hover:bg-gray-800/40 lya:md:hover:bg-lya-bg/40'} transition-colors`}
                          >
                            <td className="p-5 text-sm font-bold text-gray-500 dark:text-gray-400 lya:text-lya-text/60 whitespace-nowrap">
                              {isHistoricalMode && (
                                <div className={`text-[11px] font-black uppercase tracking-wider mb-0.5 ${bannerTheme.dateBadge}`}>
                                  {new Date(group.createdAt).toLocaleDateString('es-MX', {
                                    day: '2-digit',
                                    month: 'short',
                                    year: 'numeric',
                                  })}
                                </div>
                              )}
                              <div>
                                {new Date(group.createdAt).toLocaleTimeString('es-MX', {
                                  hour: '2-digit',
                                  minute: '2-digit',
                                  hour12: true,
                                })}
                              </div>
                            </td>

                            <td className="p-5">
                              <div className="flex flex-col gap-1.5">
                                {details.isMixedPos && filterSource === 'ALL' ? (
                                  <>
                                    <span className="px-2.5 py-1 text-[10px] uppercase font-black tracking-wider rounded-lg flex items-center gap-1.5 w-fit bg-purple-100 dark:bg-purple-900/30 text-purple-700 dark:text-purple-300 border border-purple-200/60 dark:border-purple-800/40">
                                      <Link2 size={12} /> Ticket Mixto
                                    </span>
                                    <div className="flex flex-col gap-1">
                                      {group.cafeteriaActiveAmount !== 0 && (
                                        <span className="px-2 py-0.5 text-[9px] uppercase font-black tracking-wider rounded-md flex items-center gap-1 w-fit bg-orange-100/80 dark:bg-orange-900/30 text-orange-700 dark:text-orange-300 lya:bg-[#FDE8E8] lya:text-[#9B1C1C]">
                                          <Coffee size={10} /> Cafetería: {maskMoney(`$${group.cafeteriaActiveAmount.toFixed(2)}`)}
                                        </span>
                                      )}
                                      {group.pasteleriaActiveAmount !== 0 && (
                                        <span className="px-2 py-0.5 text-[9px] uppercase font-black tracking-wider rounded-md flex items-center gap-1 w-fit bg-pink-100/80 dark:bg-pink-900/30 text-pink-700 dark:text-pink-300 lya:bg-[#FCE8F3] lya:text-[#9D174D]">
                                          <Cake size={10} /> Pastelería: {maskMoney(`$${group.pasteleriaActiveAmount.toFixed(2)}`)}
                                        </span>
                                      )}
                                    </div>
                                  </>
                                ) : (
                                  <>
                                    {(() => {
                                      const activeSource =
                                        filterSource !== 'ALL' ? filterSource : group.sources[0] || 'CAFETERIA';
                                      return (
                                        <span
                                          className={`px-3 py-1.5 text-[10px] uppercase font-black tracking-wider rounded-lg flex items-center gap-1.5 w-fit ${
                                            activeSource === 'CAFETERIA'
                                              ? 'bg-orange-100 dark:bg-orange-900/30 text-orange-600 dark:text-orange-400 lya:bg-[#FDE8E8] lya:text-[#9B1C1C]'
                                              : activeSource === 'PASTELERIA'
                                              ? 'bg-pink-100 dark:bg-pink-900/30 text-pink-600 dark:text-pink-400 lya:bg-[#FCE8F3] lya:text-[#9D174D]'
                                              : 'bg-gray-200 dark:bg-gray-700 text-gray-600 dark:text-gray-300'
                                          }`}
                                        >
                                          {activeSource === 'CAFETERIA' ? (
                                            <Coffee size={12} />
                                          ) : activeSource === 'PASTELERIA' ? (
                                            <Cake size={12} />
                                          ) : (
                                            <Calculator size={12} />
                                          )}
                                          {formatSourceLabel(activeSource)}
                                        </span>
                                      );
                                    })()}
                                    {details.isMixedPos && filterSource !== 'ALL' && (
                                      <span className="px-2 py-0.5 text-[9px] uppercase font-black tracking-wider rounded-md flex items-center gap-1 w-fit bg-purple-50 dark:bg-purple-900/20 text-purple-600 dark:text-purple-300 border border-purple-200/60 dark:border-purple-800/40">
                                        <Link2 size={10} /> Ticket Mixto
                                      </span>
                                    )}
                                  </>
                                )}
                              </div>
                            </td>

                            <td className="p-5 text-sm font-bold text-gray-800 dark:text-gray-200 lya:text-lya-text max-w-xl">
                              <div className="flex flex-col gap-2">
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className={`text-base font-black text-gray-900 dark:text-white lya:text-lya-text ${isCancelled ? 'line-through opacity-50' : ''}`}>
                                    {details.tituloPrincipal}
                                  </span>

                                  <span className="text-[10px] font-black uppercase tracking-wider px-2.5 py-0.5 rounded-lg bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-300 border border-gray-200 dark:border-gray-700">
                                    {details.subtituloCuenta}
                                  </span>

                                  {details.kind === 'PASTELERIA_ORDER' && (
                                    <span className={`text-[10px] font-black uppercase tracking-wider px-2.5 py-0.5 rounded-lg border ${details.badgeStyle}`}>
                                      {details.tipoOp}
                                    </span>
                                  )}

                                  {details.promoText && (
                                    <span className="text-[10px] font-black uppercase px-2.5 py-0.5 rounded-lg bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 border border-amber-200/70 dark:border-amber-800/40">
                                      🏷️ {details.promoText}
                                    </span>
                                  )}

                                  {details.kind === 'POS_ORDER' && group.ticketBarcode && (
                                    <span
                                      className={`text-[10px] font-mono font-black uppercase tracking-wider px-2 py-0.5 rounded-lg border inline-flex items-center gap-1 ${
                                        details.isMixedPos
                                          ? 'bg-purple-50 dark:bg-purple-900/30 text-purple-700 dark:text-purple-300 border-purple-200 dark:border-purple-800/50'
                                          : 'bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-300 border-gray-200 dark:border-gray-700'
                                      }`}
                                      title="Código de barras impreso en el ticket del cliente"
                                    >
                                      <ScanBarcode size={11} />
                                      {group.ticketBarcode}
                                    </span>
                                  )}

                                  {group.folios.length > 0 && (
                                    <span className="text-[10px] font-mono font-bold text-gray-400 uppercase">
                                      {group.folios.join(' • ')}
                                    </span>
                                  )}
                                </div>

                                {showModDetails && details.kind === 'POS_ORDER' && details.itemsVendidos?.length > 0 && (
                                  <div className="bg-gray-50/90 dark:bg-gray-950/60 lya:bg-lya-bg rounded-xl p-2.5 border border-gray-200/70 dark:border-gray-800 space-y-1 max-w-md">
                                    <p className="text-[9px] font-black uppercase tracking-wider text-gray-400 mb-1">
                                      Productos cobrados ({details.itemsVendidos.reduce((s, i) => s + (Number(i.quantity) || 1), 0)})
                                    </p>
                                    {details.itemsVendidos.map((item) => {
                                      const esPas = isPasteleriaDept(item.product?.departamento);
                                      return (
                                        <div
                                          key={item.id}
                                          className="flex items-center justify-between text-xs py-0.5 border-b last:border-b-0 border-gray-200/50 dark:border-gray-800/60"
                                        >
                                          <div className="flex items-center gap-1.5 pr-2">
                                            <span className="font-black text-emerald-600 dark:text-emerald-400">
                                              {item.quantity}x
                                            </span>
                                            <span className="font-bold text-gray-700 dark:text-gray-200 lya:text-lya-text">
                                              {item.product?.name || 'Producto'}
                                            </span>
                                            {showProductDeptBadge && (
                                              <span
                                                className={`text-[8px] font-black uppercase px-1.5 py-0.5 rounded ${
                                                  esPas
                                                    ? 'bg-pink-100/80 dark:bg-pink-900/30 text-pink-600 dark:text-pink-400'
                                                    : 'bg-orange-100/80 dark:bg-orange-900/30 text-orange-600 dark:text-orange-400'
                                                }`}
                                              >
                                                {esPas ? 'Pastelería' : 'Cafetería'}
                                              </span>
                                            )}
                                          </div>
                                          <span className="font-bold text-gray-600 dark:text-gray-300 shrink-0">
                                            {maskMoney(`$${Number(item.subtotal || 0).toFixed(2)}`)}
                                          </span>
                                        </div>
                                      );
                                    })}
                                  </div>
                                )}

                                {showModDetails && details.kind === 'PASTELERIA_ORDER' && group.pasteleriaOrder && (
                                  <div className="bg-pink-50/40 dark:bg-pink-950/20 lya:bg-lya-bg rounded-xl p-2.5 border border-pink-200/60 dark:border-pink-900/30 space-y-1.5 max-w-md">
                                    <div className="flex items-center justify-between text-xs">
                                      <div className="flex items-center gap-1.5">
                                        <span className="font-black text-pink-600 dark:text-pink-400">1x</span>
                                        <span className="font-bold text-gray-800 dark:text-gray-200 lya:text-lya-text">
                                          {details.categoriaPastel}
                                        </span>
                                      </div>
                                      <span className="text-[11px] font-black text-gray-600 dark:text-gray-300">
                                        Valor Pastel: {maskMoney(`$${details.costoTotalPed.toFixed(2)}`)}
                                      </span>
                                    </div>

                                    {(details.porcionesList.length > 0 || details.saboresList.length > 0) && (
                                      <div className="flex flex-wrap gap-1">
                                        {details.porcionesList.map((p, idx) => (
                                          <span key={idx} className="text-[9px] font-bold bg-amber-50 dark:bg-amber-900/20 text-amber-600 dark:text-amber-400 px-1.5 py-0.5 rounded border border-amber-200/60 dark:border-amber-800/40">
                                            {p}
                                          </span>
                                        ))}
                                        {details.saboresList.map((s, idx) => (
                                          <span key={idx} className="text-[9px] font-bold bg-purple-50 dark:bg-purple-900/20 text-purple-600 dark:text-purple-400 px-1.5 py-0.5 rounded border border-purple-200/60 dark:border-purple-800/40">
                                            {s}
                                          </span>
                                        ))}
                                      </div>
                                    )}

                                    {details.descripcionPastel && (
                                      <p className="text-[11px] text-gray-500 dark:text-gray-400 italic line-clamp-1">
                                        "{details.descripcionPastel}"
                                      </p>
                                    )}

                                    <div className="flex items-center justify-between text-[10px] pt-1 border-t border-pink-200/40 dark:border-pink-900/30 font-bold text-gray-500 dark:text-gray-400">
                                      <span>Acumulado pagado: <b className="text-emerald-600 dark:text-emerald-400">{maskMoney(`$${details.totalAbonadoPed.toFixed(2)}`)}</b></span>
                                      {details.restaPed <= 0 ? (
                                        <span className="text-emerald-600 dark:text-emerald-400 flex items-center gap-1">
                                          <CheckCircle2 size={11} /> Pedido Liquidado
                                        </span>
                                      ) : (
                                        <span className="text-amber-600 dark:text-amber-400">
                                          Resta por cobrar: {maskMoney(`$${details.restaPed.toFixed(2)}`)}
                                        </span>
                                      )}
                                    </div>
                                  </div>
                                )}

                                {details.kind === 'MANUAL' && (
                                  <p className={`text-xs text-gray-500 dark:text-gray-400 font-medium ${isCancelled ? 'line-through opacity-50' : ''}`}>
                                    {details.cleanDesc}
                                  </p>
                                )}

                                {group.modificaciones.length > 0 && showModDetails && (
                                  <div className="flex flex-col gap-1 mt-0.5">
                                    {group.modificaciones.map((mod, i) => {
                                      const isRestaurado = mod.includes('📈');
                                      const badgeClasses = isRestaurado
                                        ? 'bg-blue-50 text-blue-600 border-blue-200 dark:bg-blue-900/30 dark:text-blue-400 dark:border-blue-800/50'
                                        : 'bg-red-50 text-red-600 border-red-200 dark:bg-red-900/30 dark:text-red-400 dark:border-red-800/50';

                                      return (
                                        <span key={i} className={`text-[10px] font-black px-2 py-1 rounded-md border w-fit flex items-center shadow-sm ${badgeClasses}`}>
                                          {mod}
                                        </span>
                                      );
                                    })}
                                  </div>
                                )}

                                {group.modificaciones.length > 0 && !showModDetails && (
                                  <span className="text-[10px] text-gray-400 dark:text-gray-500 font-bold italic flex items-center gap-1">
                                    <RotateCcw size={10} /> {group.modificaciones.length} ajuste(s) registrado(s)
                                  </span>
                                )}

                                <div className={`text-[11px] font-semibold mt-0.5 flex flex-wrap items-center gap-2 ${isCancelled ? 'text-gray-400 lya:text-lya-text/40' : 'text-blue-500 dark:text-blue-400 lya:text-lya-primary'}`}>
                                  <span className="flex items-center gap-1"><UserCheck size={12} /> Por: {creatorName}</span>
                                  {!isCancelled && (
                                    <>
                                      <span className="text-gray-300 dark:text-gray-700 lya:text-lya-border">•</span>
                                      <span className={`flex items-center gap-1 px-1.5 py-0.5 rounded text-[9px] uppercase font-black tracking-widest ${payInfo.bg} ${payInfo.color}`}>
                                        <payInfo.icon size={10} /> {payInfo.label}
                                      </span>
                                    </>
                                  )}
                                </div>
                              </div>
                            </td>

                            <td className="p-5 text-base font-black text-right text-gray-900 dark:text-white lya:text-lya-text whitespace-nowrap">
                              <span
                                className={
                                  isCancelled
                                    ? 'line-through opacity-50 text-gray-400 dark:text-gray-600 lya:text-lya-text/40'
                                    : isNegative
                                    ? 'text-red-500 dark:text-red-400 lya:text-red-600'
                                    : 'text-emerald-600 dark:text-emerald-400 lya:text-[#03543F]'
                                }
                              >
                                {hideAmounts
                                  ? '$••••'
                                  : `${isCancelled ? '' : isNegative ? '- ' : '+ '}$${absAmount}`}
                              </span>
                            </td>

                            <td className="p-5 text-center">
                              {isCancelled ? (
                                <div className="flex flex-col items-center">
                                  <span className="text-[10px] font-black uppercase text-red-600 bg-red-100 dark:bg-red-900/30 px-3 py-1.5 rounded-lg mb-1 border border-red-200 dark:border-red-800/50 lya:bg-red-500/10 lya:border-red-500/20 lya:text-red-500">Anulado</span>
                                  {group.canceller && (
                                    <span className="text-[10px] text-gray-500 dark:text-gray-400 lya:text-lya-text/50 font-bold whitespace-nowrap">
                                      Por: {group.canceller.fullName?.split(' ')[0] || group.canceller.username}
                                    </span>
                                  )}
                                </div>
                              ) : (
                                <span className="text-[10px] font-black uppercase text-emerald-600 bg-emerald-100 dark:bg-emerald-900/30 border border-emerald-200 dark:border-emerald-800/50 px-3 py-1.5 rounded-lg lya:bg-emerald-500/10 lya:border-emerald-500/20 lya:text-[#03543F]">Activo</span>
                              )}
                            </td>

                            <td className="p-5 text-center">
                              {!isManual ? (
                                <span
                                  className="text-[9px] font-black text-gray-400 dark:text-gray-500 uppercase bg-gray-100 dark:bg-gray-800 px-2 py-1.5 rounded-lg select-none"
                                  title="Los movimientos automáticos de Punto de Venta y Pastelería se gestionan desde su módulo correspondiente."
                                >
                                  Automático
                                </span>
                              ) : (
                                <>
                                  {!isCancelled && (
                                    <button
                                      onClick={() => handleCancelTransaction(group.rawTxId)}
                                      className="text-red-500 hover:text-red-700 transition-colors p-2 bg-red-50 dark:bg-red-900/20 md:hover:bg-red-100 dark:md:hover:bg-red-900/40 rounded-xl outline-none lya:bg-red-500/10 lya:text-red-500 lya:md:hover:bg-red-500/20"
                                      title="Anular Movimiento Manual"
                                    >
                                      <XCircle size={20} />
                                    </button>
                                  )}
                                  {isCancelled && (
                                    <button
                                      onClick={() => handleRestoreTransaction(group.rawTxId)}
                                      className="text-blue-500 hover:text-blue-700 transition-colors p-2 bg-blue-50 dark:bg-blue-900/20 md:hover:bg-blue-100 dark:md:hover:bg-blue-900/40 rounded-xl outline-none lya:bg-lya-primary/10 lya:text-lya-primary lya:md:hover:bg-lya-primary/20"
                                      title="Restaurar Movimiento Manual"
                                    >
                                      <RotateCcw size={20} />
                                    </button>
                                  )}
                                </>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </motion.tbody>
                  )}
                </AnimatePresence>
              </table>
            </div>
          </div>
        </>
      )}

      {/* MODAL DE CONFIRMACIÓN ANULAR/RESTAURAR */}
      <AnimatePresence>
        {confirmModal.isOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-black/50 dark:bg-black/60 lya:bg-black/50 backdrop-blur-sm z-[110] flex items-center justify-center p-4"
          >
            <motion.div
              initial={{ scale: 0.9, opacity: 0, y: 20 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              exit={{ scale: 0.9, opacity: 0, y: 20 }}
              transition={{ duration: 0.2, ease: 'easeOut' }}
              className="bg-white dark:bg-gray-900 lya:bg-lya-surface rounded-[2.5rem] p-8 w-full max-w-sm shadow-2xl border border-gray-100 dark:border-gray-800 lya:border-lya-border/40 text-center"
            >
              <div
                className={`mx-auto w-20 h-20 flex items-center justify-center rounded-full mb-5 ${
                  confirmModal.actionType === 'CANCEL'
                    ? 'bg-red-100 text-red-500 dark:bg-red-500/10 lya:bg-red-500/10 lya:text-red-500'
                    : 'bg-blue-100 text-blue-500 dark:bg-blue-500/10 lya:bg-lya-primary/10 lya:text-lya-primary'
                }`}
              >
                {confirmModal.actionType === 'CANCEL' ? <AlertTriangle size={40} /> : <RotateCcw size={40} />}
              </div>

              <h3 className="text-2xl font-extrabold text-gray-800 dark:text-white lya:text-lya-text mb-2 tracking-tight">
                {confirmModal.title}
              </h3>
              <p className="text-sm text-gray-500 dark:text-gray-400 lya:text-lya-text/70 mb-8 leading-relaxed text-center">
                {confirmModal.message}
              </p>

              <div className="flex gap-3 w-full">
                <motion.button
                  whileTap={{ scale: 0.95 }}
                  onClick={closeConfirmModal}
                  disabled={isProcessing}
                  className="flex-1 py-3.5 text-gray-600 dark:text-gray-300 lya:text-lya-text/80 bg-gray-100 md:hover:bg-gray-200 dark:bg-gray-800 dark:md:hover:bg-gray-700 lya:bg-lya-border/20 lya:md:hover:bg-lya-border/40 rounded-xl font-bold transition-colors disabled:opacity-50 outline-none"
                >
                  Cancelar
                </motion.button>
                <motion.button
                  whileTap={{ scale: 0.95 }}
                  onClick={handleConfirmLock}
                  disabled={isProcessing}
                  className={`flex-1 flex items-center justify-center py-3.5 font-bold rounded-xl transition-all transform md:hover:-translate-y-0.5 text-white shadow-lg outline-none ${
                    confirmModal.actionType === 'CANCEL'
                      ? 'bg-red-500 hover:bg-red-600 shadow-red-500/30 lya:bg-red-600 lya:hover:bg-red-700'
                      : 'bg-blue-500 hover:bg-blue-600 shadow-blue-500/30 lya:bg-lya-primary lya:hover:opacity-90 lya:shadow-lya-primary/30'
                  } ${isProcessing ? 'opacity-70 cursor-not-allowed' : ''}`}
                >
                  {isProcessing ? (
                    <Loader2 className="animate-spin" size={20} />
                  ) : (
                    `Sí, ${confirmModal.actionType === 'CANCEL' ? 'Anular' : 'Restaurar'}`
                  )}
                </motion.button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* MODALES DE TURNOS Y AUDITORÍA */}
      <QuickOpenShiftModal
        isOpen={isOpenShiftModalVisible}
        user={user}
        onClose={() => setIsOpenShiftModalVisible(false)}
        onSuccess={() => {
          setIsOpenShiftModalVisible(false);
          refreshCurrentShift({ silent: true });
        }}
      />

      <BlindCloseShiftModal
        isOpen={isBlindCloseModalVisible}
        shift={currentShift}
        submitting={submittingShift}
        cancelling={cancellingClose}
        onClose={handleCancelBlindClose}
        onConfirmClose={handleConfirmBlindClose}
      />

      <ShiftAuditModal
        isOpen={Boolean(activeAuditShift)}
        shift={activeAuditShift}
        transactions={activeAuditTransactions}
        loadingDetail={loadingAudit}
        isJustClosed={Boolean(justClosedShift)}
        isAdmin={true}
        printerEnabled={printerEnabled}
        ownerWhatsapp={ownerWhatsapp}
        printingShiftId={printingShiftId}
        onPrint={printShiftTicket}
        sendingEmailShiftId={sendingEmailShiftId}
        onSendEmail={sendShiftByEmail}
        onClose={handleCloseAuditModal}
      />
    </motion.div>
  );
};