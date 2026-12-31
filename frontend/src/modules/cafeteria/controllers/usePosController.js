// frontend/src/modules/cafeteria/controllers/usePosController.js
import { useState, useMemo, useEffect, useRef } from 'react';

// Hooks de Dominio
import { usePosNotifications } from './usePosNotifications.js';
import { usePosMenu } from './usePosMenu.js';
import { usePosAccounts } from './usePosAccounts.js';
import { usePosCart } from './usePosCart.js';
import { usePosMutations } from './usePosMutations.js';

export const usePosController = (mesaInicial, isOpen, todasLasMesas = [], showToast, onTableRelease, onClose, inline) => {
  // 1. Determinar Mesa Activa
  const mesaActual = useMemo(() => {
    if (!mesaInicial) return null;
    return todasLasMesas.find(m => m.id === mesaInicial.id) || mesaInicial;
  }, [mesaInicial, todasLasMesas]);

  const isVitrina = mesaActual?.zona === 'vitrina';

  // 2. Estado Global de la Orden
  const [activeOrderId, setActiveOrderId] = useState(null);
  const [orderStatus, setOrderStatus] = useState('OPEN');

  // 3. Inyección de Módulos (Hooks Especializados)
  const { notification, triggerNotification } = usePosNotifications();
  const menu = usePosMenu(isVitrina);
  const accounts = usePosAccounts();

  const cartLogic = usePosCart(accounts.cuentaActiva, accounts.cuentasPagadasReales, showToast || triggerNotification);

  // 🔥 1. PRIMERO declaramos mutations (conectando ambos guardianes de promociones)
  const mutations = usePosMutations({
    cart: cartLogic.cart,
    setCart: cartLogic.setCart,
    activeOrderId, 
    setActiveOrderId,
    mesaActual,
    setCuentasTelefonos: accounts.setCuentasTelefonos,
    setPaidAccounts: accounts.setPaidAccounts,
    setOrderStatus,
    cuentasPagadasReales: accounts.cuentasPagadasReales,
    triggerNotification: showToast || triggerNotification,
    checkAndExecuteMove: cartLogic.checkAndExecuteMove,
    checkAndExecuteMerge: cartLogic.checkAndExecuteMerge
  });

  // 🔥 2. LUEGO declaramos el candado (Cooldown Lock) y los rastreadores de IDs sincronizados/liberados
  const [isSyncLocked, setIsSyncLocked] = useState(false);
  const syncLockTimeout = useRef(null);
  const knownDbItemIdsRef = useRef(new Set());
  const releasedItemIdsRef = useRef(new Set());

  // 🔥 3. AHORA SÍ usamos el useEffect del candado
  useEffect(() => {
    if (mutations.isProcessing) {
      setIsSyncLocked(true);
      if (syncLockTimeout.current) clearTimeout(syncLockTimeout.current);
      return;
    }

    syncLockTimeout.current = setTimeout(() => {
      setIsSyncLocked(false);
    }, 1500);

    return () => clearTimeout(syncLockTimeout.current);
  }, [mutations.isProcessing]);


  // 4. EL ORQUESTADOR DE SINCRONIZACIÓN (Base de Datos a UI)
  const { setCart, clearEntireCart, clearCartByAccount } = cartLogic;
  const { 
    setPaidAccounts, 
    setNombresCuentas, 
    setCuentaActiva, 
    setCuentasTelefonos,
    removeCuenta,
    sincronizarCuentas 
  } = accounts;

  // Variables Primitivas para useEffect
  const mesaId = mesaActual?.id;
  const mesaEstado = mesaActual?.estado;
  const mesaOrderId = mesaActual?.orderId;
  
  // 🔥 FIX BBDD UNIVERSAL PARA LLEVAR Y MOSTRADOR
  const rawItems = mesaActual?.items || mesaActual?.orderItems || mesaActual?.OrderItems || [];
  const dbItemsString = JSON.stringify(rawItems);
  const paidAccountsString = JSON.stringify(mesaActual?.paidAccounts || []);

  // 🔥 EFECTO 1: EL BORRADOR INMORTAL
  useEffect(() => {
    if (isOpen && mesaId) {
      const unsentDraft = cartLogic.cart.filter(p => !p.enviadoCocina && p.status !== 'CANCELLED' && !p.isVirtualDiscount);
      if (unsentDraft.length > 0) {
        localStorage.setItem(`lya_draft_${mesaId}`, JSON.stringify(unsentDraft));
      } else {
        localStorage.removeItem(`lya_draft_${mesaId}`);
      }
    }
  }, [cartLogic.cart, isOpen, mesaId]);

  // 🔥 EFECTO 2: ORQUESTADOR PRINCIPAL (Fusión de BD + Borrador)
  useEffect(() => {
    if (!isOpen) {
      knownDbItemIdsRef.current.clear();
      releasedItemIdsRef.current.clear();
      setCart([]); 
      setActiveOrderId(null); 
      setOrderStatus('OPEN'); 
      setPaidAccounts([]);
      setNombresCuentas(['General']); 
      setCuentaActiva('General');
      setCuentasTelefonos({});
      return;
    }

    if (mutations.isProcessing || isSyncLocked) return;

    let recoveredDraft = [];
    try {
      const draftStr = localStorage.getItem(`lya_draft_${mesaId}`);
      if (draftStr) recoveredDraft = JSON.parse(draftStr);
    } catch (e) {}

    // 🔥 FIX: Seguro de Vida para Mesas Virtuales y Mostrador
    const isLlevarVirtual = mesaActual?.zona === 'llevar' || mesaActual?.orderType === 'LLEVAR';
    const isMesaActiva = isVitrina || isLlevarVirtual || mesaEstado === 'ocupada' || mesaOrderId != null || activeOrderId != null || rawItems.length > 0;

    // Si es mostrador y la orden ya viene limpia de la BD sin items, forzamos limpieza total de drafts
    if (isVitrina && rawItems.length === 0 && (!mesaActual?.estado || mesaActual?.estado === 'libre')) {
      localStorage.removeItem(`lya_draft_${mesaId}`);
      recoveredDraft = [];
    }

    if (isMesaActiva && (rawItems.length > 0 || recoveredDraft.length > 0 || mesaOrderId)) {
      setActiveOrderId(mesaOrderId || activeOrderId);
      setOrderStatus(mesaActual?.status || mesaActual?.orderStatus || orderStatus || 'OPEN');

      let dbItems = [];
      try { dbItems = JSON.parse(dbItemsString); } catch(e) {}

      // Limpiamos de releasedItemIdsRef los IDs que el servidor ya confirmó que dejó de enviar
      const rawDbIds = new Set(dbItems.map(i => String(i.id)));
      releasedItemIdsRef.current.forEach(relId => {
        if (!rawDbIds.has(relId)) {
          releasedItemIdsRef.current.delete(relId);
        }
      });

      // Ignoramos ítems recién liberados si mesaActual todavía trae una respuesta rezagada
      const filteredDbItems = dbItems.filter(item => !releasedItemIdsRef.current.has(String(item.id)));

      // Registramos todos los backendItemId que ya vimos venir desde BD
      filteredDbItems.forEach(item => {
        if (item.id) knownDbItemIdsRef.current.add(String(item.id));
      });

      const loadedCart = filteredDbItems.map(item => {
        let parsedPreps = [];
        if (item.notes) {
          try { parsedPreps = JSON.parse(item.notes); } 
          catch(e) { parsedPreps = [{ detalles: "Personalización cargada" }]; }
        }
        if (!Array.isArray(parsedPreps)) parsedPreps = [parsedPreps || {}];

        const savedTicketDiscount = parsedPreps.find(n => n && n._isTicketDiscountMeta) || null;

        parsedPreps = parsedPreps.filter(n => n && !n._isPromoMeta && !n._isTicketDiscountMeta && !n._isReleased && !n._isPaid);

        const prevLocal = cartLogic.cart.find(p => String(p.backendItemId) === String(item.id));
        const safeStatus = (prevLocal && prevLocal.status === 'CANCELLED') ? 'CANCELLED' : (item.status || 'ACTIVE');

        return {
          id: item.productId,
          nombre: item.product?.name || item.product?.nombre || 'Producto',
          imagen: item.product?.imageUrl || null,
          precio: parseFloat(item.subtotal) / (item.quantity || 1),
          qty: item.quantity,
          preparaciones: parsedPreps,
          enviadoCocina: true,
          kitchenStatus: item.kitchenStatus,
          status: safeStatus, 
          cuenta: item.cuenta || 'General',
          isTakeaway: item.isTakeaway || false,
          backendItemId: String(item.id),
          requiereCocina: item.product?.requiereCocina !== false,
          isAutoPromo: item.isAutoPromo || false,
          promoLabel: item.promoLabel || null,
          precioOriginal: item.precioOriginal || null,
          promoId: item.promoId || null,
          promoType: item.promoType || null,
          isTransferred: item.isTransferred || false,
          savedTicketDiscount
        };
      });

      // Cuentas realmente presentes tras la sincronización (BD filtrada + recién enviados aún no vistos en BD)
      const visibleAccountsInLoaded = new Set(
        loadedCart.filter(i => i.status !== 'CANCELLED').map(i => i.cuenta || 'General')
      );
      cartLogic.cart.forEach(p => {
        if (!p.enviadoCocina || p.isVirtualDiscount || p.status === 'CANCELLED') return;
        const idStr = p.backendItemId ? String(p.backendItemId) : null;
        if (idStr && (releasedItemIdsRef.current.has(idStr) || knownDbItemIdsRef.current.has(idStr))) return;
        visibleAccountsInLoaded.add(p.cuenta || 'General');
      });

      let loadedPaidAccounts = [];
      try { loadedPaidAccounts = JSON.parse(paidAccountsString); } catch(e) {}

      if (mesaOrderId) {
        const storedPhones = localStorage.getItem(`lya_phones_${mesaOrderId}`);
        if (storedPhones) try { setCuentasTelefonos(JSON.parse(storedPhones)); } catch(e) {}

        const storedPaid = localStorage.getItem(`lya_paid_${mesaOrderId}`);
        if (storedPaid) {
          try {
            const parsedPaid = JSON.parse(storedPaid);
            loadedPaidAccounts = Array.from(new Set([...loadedPaidAccounts, ...parsedPaid]));
          } catch(e) {}
        }
      }

      // Solo conservamos como pagadas las cuentas que siguen visibles en la mesa
      loadedPaidAccounts = loadedPaidAccounts.filter(acc => visibleAccountsInLoaded.has(acc));
      setPaidAccounts(loadedPaidAccounts);

      setCart(prev => {
        const localItems = prev.filter(p => !p.enviadoCocina && !p.isVirtualDiscount && p.status !== 'CANCELLED');
        const activeLocals = localItems.length > 0 ? localItems : recoveredDraft;

        const sentButNotLoaded = prev.filter(p => {
          // 🔥 FIX: Jamás revivir productos cancelados ni recién liberados
          if (!p.enviadoCocina || p.isVirtualDiscount || p.status === 'CANCELLED') return false;
          
          if (p.backendItemId && p.backendItemId !== 'undefined' && p.backendItemId !== 'null') {
            const idStr = String(p.backendItemId);
            if (releasedItemIdsRef.current.has(idStr)) return false;
            const exactMatch = loadedCart.some(loaded => String(loaded.backendItemId) === idStr);
            if (exactMatch) return false;
            // Si este ID ya había venido antes desde la BD y ya no viene, fue liberado/cancelado/fusionado: NO revivir
            if (knownDbItemIdsRef.current.has(idStr)) return false;
            return true; 
          }
          
          const contentMatch = loadedCart.some(loaded => 
            String(loaded.id) === String(p.id) && 
            loaded.cuenta === (p.cuenta || 'General') &&
            Number(loaded.precio).toFixed(2) === Number(p.precio).toFixed(2)
          );
          
          return !contentMatch; 
        });

        const finalCart = [...loadedCart, ...sentButNotLoaded, ...activeLocals];
        const activeItemsForSync = finalCart.filter(i => i.status !== 'CANCELLED' && !i.isVirtualDiscount);
        
        if (sincronizarCuentas) {
          sincronizarCuentas({
            items: activeItemsForSync.map(i => ({ ...i, status: 'ACTIVE' })),
            paidAccounts: loadedPaidAccounts
          });
        } else {
          const reales = new Set(['General', ...loadedPaidAccounts, ...activeItemsForSync.map(i => i.cuenta || 'General')]);
          setNombresCuentas(prevN => {
            const purgadas = prevN.filter(c => reales.has(c));
            return purgadas.length > 0 ? purgadas : ['General'];
          });
          setCuentaActiva(prevA => reales.has(prevA) ? prevA : 'General');
        }

        return finalCart;
      });
      
    } else {
      knownDbItemIdsRef.current.clear();
      releasedItemIdsRef.current.clear();
      setActiveOrderId(null);
      setOrderStatus('OPEN');
      setPaidAccounts([]);
      localStorage.removeItem(`lya_draft_${mesaId}`);

      setCart(prev => {
        const localItems = prev.filter(p => !p.enviadoCocina && !p.isVirtualDiscount && p.status !== 'CANCELLED');
        const activeLocals = localItems.length > 0 ? localItems : recoveredDraft;

        if (sincronizarCuentas) {
          sincronizarCuentas({
            items: activeLocals.map(i => ({ ...i, status: 'ACTIVE' })),
            paidAccounts: []
          });
        }
        return activeLocals;
      });
    }

  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, mesaId, mesaOrderId, dbItemsString, paidAccountsString, activeOrderId, mesaActual?.status, mutations.isProcessing, isSyncLocked]);

  // 🔥 WRAPPERS CON LIMPIEZA EXHAUSTIVA DE LOCALSTORAGE AL CERRAR/LIBERAR
  const wrappedCancelFullOrder = async (motivo, options = {}) => {
    await mutations.cancelFullOrder(motivo);
    if (clearEntireCart) clearEntireCart();
    localStorage.removeItem(`lya_draft_${mesaId}`);
    if (activeOrderId) {
      localStorage.removeItem(`lya_paid_${activeOrderId}`);
      localStorage.removeItem(`lya_phones_${activeOrderId}`);
    }
    
    knownDbItemIdsRef.current.clear();
    releasedItemIdsRef.current.clear();
    setCart([]);
    setNombresCuentas(['General']);
    setCuentaActiva('General');
    setPaidAccounts([]);
    setActiveOrderId(null); 
    setOrderStatus('OPEN');

    if (onTableRelease) await Promise.resolve(onTableRelease(mesaId));
    if (!options?.skipAutoClose && onClose && !inline) onClose();
  };

  const wrappedCancelAccountItems = async (cuenta, motivo) => {
    const targetCuenta = cuenta || 'General';
    const result = await mutations.cancelAccountItems(targetCuenta, motivo);
    if (clearCartByAccount) clearCartByAccount(targetCuenta);

    // 🔥 Calculamos qué cuentas activas quedan para mover el foco de inmediato
    const remainingActiveAccounts = Array.from(new Set(
      cartLogic.cart
        .filter(item => (item.cuenta || 'General') !== targetCuenta && item.status !== 'CANCELLED' && !item.isVirtualDiscount)
        .map(item => item.cuenta || 'General')
    ));

    // Eliminamos por completo los ítems de la cuenta cancelada del carrito local
    setCart(prev => prev.filter(item => (item.cuenta || 'General') !== targetCuenta));

    // 🔥 Purgamos la pestaña de la cuenta cancelada, pagos y teléfono al instante
    if (removeCuenta) {
      removeCuenta(targetCuenta, remainingActiveAccounts);
    }

    // Limpieza de localStorage para la cuenta cancelada
    if (activeOrderId) {
      try {
        const storedPaid = localStorage.getItem(`lya_paid_${activeOrderId}`);
        if (storedPaid) {
          const updatedPaid = JSON.parse(storedPaid).filter(acc => acc !== targetCuenta);
          if (updatedPaid.length > 0 && !result?.orderEmptied) {
            localStorage.setItem(`lya_paid_${activeOrderId}`, JSON.stringify(updatedPaid));
          } else {
            localStorage.removeItem(`lya_paid_${activeOrderId}`);
          }
        }
      } catch (e) {}

      try {
        const storedPhones = localStorage.getItem(`lya_phones_${activeOrderId}`);
        if (storedPhones) {
          const parsedPhones = JSON.parse(storedPhones);
          delete parsedPhones[targetCuenta];
          if (Object.keys(parsedPhones).length > 0 && !result?.orderEmptied) {
            localStorage.setItem(`lya_phones_${activeOrderId}`, JSON.stringify(parsedPhones));
          } else {
            localStorage.removeItem(`lya_phones_${activeOrderId}`);
          }
        }
      } catch (e) {}
    }
    
    const remainingUnsent = cartLogic.cart.filter(
      p => (p.cuenta || 'General') !== targetCuenta && !p.enviadoCocina && p.status !== 'CANCELLED' && !p.isVirtualDiscount
    );
    if (remainingUnsent.length === 0 && mesaId) {
      localStorage.removeItem(`lya_draft_${mesaId}`);
    }

    // 🔥 Si era la última cuenta activa de la mesa y el backend cerró/canceló la orden automáticamente
    if (result?.orderEmptied && remainingUnsent.length === 0) {
      if (activeOrderId) {
        localStorage.removeItem(`lya_paid_${activeOrderId}`);
        localStorage.removeItem(`lya_phones_${activeOrderId}`);
      }
      knownDbItemIdsRef.current.clear();
      releasedItemIdsRef.current.clear();
      setActiveOrderId(null);
      setOrderStatus('OPEN');
      setPaidAccounts([]);
    }
  };

  const wrappedCancelItem = async (item, cancelReason, cancelQty) => {
    const targetCuenta = item?.cuenta || 'General';
    const result = await mutations.cancelItem(item, cancelReason, cancelQty);

    if (result?.cancelled) {
      const remainingInCuenta = (result.remainingCart || []).filter(
        p => (p.cuenta || 'General') === targetCuenta && p.status !== 'CANCELLED' && !p.isVirtualDiscount
      );

      if (remainingInCuenta.length === 0 && targetCuenta !== 'General') {
        const remainingOtherAccounts = Array.from(new Set(
          (result.remainingCart || [])
            .filter(p => (p.cuenta || 'General') !== targetCuenta && p.status !== 'CANCELLED' && !p.isVirtualDiscount)
            .map(p => p.cuenta || 'General')
        ));
        if (removeCuenta) removeCuenta(targetCuenta, remainingOtherAccounts);
      }

      if (result.orderEmptied) {
        const remainingUnsent = (result.remainingCart || []).filter(
          p => !p.enviadoCocina && p.status !== 'CANCELLED' && !p.isVirtualDiscount
        );
        if (remainingUnsent.length === 0) {
          if (activeOrderId) {
            localStorage.removeItem(`lya_paid_${activeOrderId}`);
            localStorage.removeItem(`lya_phones_${activeOrderId}`);
          }
          knownDbItemIdsRef.current.clear();
          releasedItemIdsRef.current.clear();
          setActiveOrderId(null);
          setOrderStatus('OPEN');
          setPaidAccounts([]);
        }
      }
    }
  };

  const wrappedMergeAccount = async (sourceCuenta, targetCuenta) => {
    const wasMerged = await mutations.mergeAccountToCuenta(sourceCuenta, targetCuenta);
    if (!wasMerged) return;
    if (sourceCuenta !== 'General') {
      setNombresCuentas(prev => prev.filter(c => c !== sourceCuenta));
    }
    setCuentaActiva(targetCuenta);
  };

  const wrappedReleaseAccount = async (cuentaName) => {
    const targetAcc = cuentaName || 'General';
    const result = await mutations.releaseAccount(targetAcc);

    if (Array.isArray(result?.releasedItemIds)) {
      result.releasedItemIds.forEach(id => releasedItemIdsRef.current.add(String(id)));
    }

    if (result?.orderClosed) {
      knownDbItemIdsRef.current.clear();
      releasedItemIdsRef.current.clear();
      return result;
    }

    const remainingActiveAccounts = Array.from(new Set(
      cartLogic.cart
        .filter(item => (item.cuenta || 'General') !== targetAcc && item.status !== 'CANCELLED' && !item.isVirtualDiscount)
        .map(item => item.cuenta || 'General')
    ));

    if (removeCuenta) {
      removeCuenta(targetAcc, remainingActiveAccounts);
    }

    // Si liberamos 'General' y era la cuenta seleccionada, movemos el foco a otra cuenta abierta
    if (targetAcc === 'General' && accounts.cuentaActiva === 'General' && remainingActiveAccounts.length > 0) {
      const nextOpen = remainingActiveAccounts.find(acc => !accounts.cuentasPagadasReales.includes(acc)) || remainingActiveAccounts[0];
      setCuentaActiva(nextOpen);
    }

    if (activeOrderId) {
      try {
        const storedPhones = localStorage.getItem(`lya_phones_${activeOrderId}`);
        if (storedPhones) {
          const parsedPhones = JSON.parse(storedPhones);
          if (parsedPhones[targetAcc]) {
            delete parsedPhones[targetAcc];
            if (Object.keys(parsedPhones).length > 0) {
              localStorage.setItem(`lya_phones_${activeOrderId}`, JSON.stringify(parsedPhones));
            } else {
              localStorage.removeItem(`lya_phones_${activeOrderId}`);
            }
          }
        }
      } catch (e) {}
    }

    return result;
  };

  // 🔥 LÓGICA REFORZADA PARA "SIGUIENTE VENTA" / CIERRE DE MOSTRADOR
  const wrappedHandleCloseTable = async (onComplete, options = {}) => {
    const opts = (typeof onComplete === 'object' && onComplete !== null) ? onComplete : options;
    const cb = typeof onComplete === 'function' ? onComplete : undefined;

    if (mesaId) {
      localStorage.removeItem(`lya_draft_${mesaId}`);
    }
    if (activeOrderId) {
      localStorage.removeItem(`lya_paid_${activeOrderId}`);
      localStorage.removeItem(`lya_phones_${activeOrderId}`);
    }
    await mutations.handleCloseTable(cb, opts);
    knownDbItemIdsRef.current.clear();
    releasedItemIdsRef.current.clear();
    setCart([]);
    setActiveOrderId(null);
    setOrderStatus('OPEN');
    setPaidAccounts([]);
  };

  const cuentasDisponibles = useMemo(() => 
    Array.from(new Set([
      ...accounts.nombresCuentas, 
      ...cartLogic.cart
        .filter(i => i.status !== 'CANCELLED' && !i.isVirtualDiscount)
        .map(i => i.cuenta || 'General')
    ])), 
  [cartLogic.cart, accounts.nombresCuentas]);

  const cuentasCancelables = useMemo(() => {
    const cuentasVivas = cartLogic.cart
      .filter(item => item.status !== 'CANCELLED' && !item.isVirtualDiscount)
      .map(item => item.cuenta || 'General');
    return Array.from(new Set(cuentasVivas));
  }, [cartLogic.cart]);

  return { 
    cart: cartLogic.cart, 
    total: cartLogic.total, 
    unsentTotal: cartLogic.unsentTotal, 
    hasUnsentItems: cartLogic.hasUnsentItems, 
    addToCart: cartLogic.addToCart, 
    removeFromCart: cartLogic.removeFromCart, 
    deleteLine: cartLogic.deleteLine, 
    toggleItemTakeaway: cartLogic.toggleItemTakeaway, 
    getProductQty: cartLogic.getProductQty,
    getSubtotalByCuenta: cartLogic.getSubtotalByCuenta,
    
    promoWarning: cartLogic.promoWarning,
    confirmPromoRupture: cartLogic.confirmPromoRupture,
    cancelPromoRupture: cartLogic.cancelPromoRupture,

    suspendedPromos: cartLogic.suspendedPromos,
    
    pendingPromoReward: cartLogic.pendingPromoReward,
    setPendingPromoReward: cartLogic.setPendingPromoReward,
    claimPromoReward: cartLogic.claimPromoReward,
    
    filtroTexto: menu.filtroTexto, 
    setFiltroTexto: menu.setFiltroTexto, 
    categoriaActiva: menu.categoriaActiva, 
    setCategoriaActiva: menu.setCategoriaActiva, 
    filteredProducts: menu.filteredProducts, 
    dbCategories: menu.dbCategories,
    
    cuentaActiva: accounts.cuentaActiva, 
    setCuentaActiva: accounts.setCuentaActiva, 
    cuentasDisponibles, 
    cuentasCancelables,
    addNewCuenta: (n, t) => accounts.addNewCuenta(n, t, activeOrderId), 
    paidAccounts: accounts.paidAccounts,
    cuentasTelefonos: accounts.cuentasTelefonos,
    
    orderStatus,
    isSuccess: mutations.isSuccess, 
    kitchenSendState: mutations.kitchenSendState,
    isProcessing: mutations.isProcessing,
    simulateKitchenSend: mutations.simulateKitchenSend,
    moveItemToCuenta: mutations.moveItemToCuenta,
    mergeAccountToCuenta: wrappedMergeAccount,
    toggleDeliveredStatus: mutations.toggleDeliveredStatus,
    handleCheckout: mutations.handleCheckout, 
    handleCloseTable: wrappedHandleCloseTable, // 👈 Usamos el wrapper blindado
    handlePrintTicket: mutations.handlePrintTicket,
    payCuenta: mutations.payCuenta,
    validateAllDelivered: mutations.validateAllDelivered,
    deliverAllActiveItems: mutations.deliverAllActiveItems, 
    cancelItem: wrappedCancelItem, 
    cancelFullOrder: wrappedCancelFullOrder, 
    cancelAccountItems: wrappedCancelAccountItems, 
    releaseAccount: wrappedReleaseAccount,
    
    notification, 
    triggerNotification: showToast || triggerNotification 
  };
};