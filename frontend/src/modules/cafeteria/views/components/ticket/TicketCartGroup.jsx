// frontend/src/modules/cafeteria/views/components/ticket/TicketCartGroup.jsx
import React, { useState } from 'react';
import { motion } from 'framer-motion';
import { Trash2, User, ShoppingBag, CheckCircle, CheckCircle2, Lock, Phone, GripVertical, Info, Minus, Plus, XCircle, ChefHat, Loader2, Printer, Tag, Image as ImageIcon, AlertTriangle, ArrowRightLeft } from 'lucide-react';
import clsx from 'clsx';

// 🔥 CEREBRO EXTRACTOR VISUAL
const parseAccountName = (str) => {
  if (!str) return 'General';
  const s = String(str);
  if (s.includes(' | ')) return s.split(' | ')[0].trim();
  if (s.includes(' - ')) {
    const parts = s.split(' - ');
    const possiblePhone = parts[parts.length - 1].replace(/\D/g, '');
    if (possiblePhone.length >= 10) return parts.slice(0, -1).join(' - ').trim();
  }
  return s;
};

// 🔥 FILTRO DE METADATA INTERNA: evita que banderas de pago/promo/liberación generen recuadros vacíos
const isInternalMetaPrep = (prep) =>
  !prep ||
  typeof prep !== 'object' ||
  prep._isPromoMeta ||
  prep._isPaid ||
  prep._isReleased ||
  prep._isTicketDiscountMeta;

const isDisplayablePrep = (prep) => {
  if (isInternalMetaPrep(prep)) return false;
  const tamano = typeof prep.tamano === 'string' ? prep.tamano.trim() : '';
  const leche = typeof prep.leche === 'string' ? prep.leche.trim() : '';
  const extras = Array.isArray(prep.extras) ? prep.extras.filter(Boolean) : [];
  const hasTamano = Boolean(tamano) && tamano !== 'Estándar';
  const hasLeche = Boolean(leche);
  const hasExtras = extras.length > 0;
  return hasTamano || hasLeche || hasExtras;
};

export const TicketCartGroup = ({
  cuentaName, items, isActive, isDragTarget, subtotalCuenta,
  isCuentaPagada, isCompletamentePagada, isTodoEntregadoEnCuenta,
  globalUnsentQtyMap, 
  draggedItem, setDragOverCuenta, handleDropOnCuenta,
  openConfirmModal, setCuentaActiva, cuentasTelefonos,
  isVitrina, isLlevar, nombreCliente, setCuentasOcultas,
  onPayCuenta, onPrintTicket, availableAccs,
  processingItems, handleToggleStatus, handleRemoveUnsent, onAdd,
  handleDeleteUnsent, handleCancelItem, toggleItemTakeaway, onCancelItem,
  onOpenMergeModal,
  isMerging,
  onDragStart, onDragEnd,
  showToast 
}) => {

  // 🔥 PILAR 3: Locks Asíncronos
  const [actionLocks, setActionLocks] = useState({});

  const executeWithLock = async (e, lockKey, actionFn) => {
    if (e) {
      e.preventDefault();
      e.stopPropagation();
    }
    if (actionLocks[lockKey]) return;

    setActionLocks(prev => ({ ...prev, [lockKey]: true }));
    try {
      await actionFn();
    } finally {
      setTimeout(() => {
        setActionLocks(prev => ({ ...prev, [lockKey]: false }));
      }, 400);
    }
  };

  let rawDisplayName = isVitrina ? 'Cuenta Express' : (isLlevar && nombreCliente ? nombreCliente : cuentaName);
  let finalDisplayName = rawDisplayName;
  let finalDisplayPhone = cuentasTelefonos?.[cuentaName] || null;

  if (typeof rawDisplayName === 'string') {
      if (rawDisplayName.includes(' | ')) {
          const parts = rawDisplayName.split(' | ');
          finalDisplayName = parts[0].trim();
          if (!finalDisplayPhone && parts[1]) finalDisplayPhone = parts[1].trim();
      } else if (rawDisplayName.includes(' - ')) {
          const parts = rawDisplayName.split(' - ');
          const lastPart = parts[parts.length - 1].trim();
          if (lastPart.replace(/\D/g, '').length === 10) {
              if (!finalDisplayPhone) finalDisplayPhone = lastPart;
              finalDisplayName = parts.slice(0, -1).join(' - ').trim();
          }
      }
  }

  if (finalDisplayPhone) {
      const strPhone = String(finalDisplayPhone);
      if (strPhone.includes(' - ')) {
          finalDisplayPhone = strPhone.split(' - ')[0].trim();
      } else if (strPhone.includes(' | ')) {
          finalDisplayPhone = strPhone.split(' | ')[0].trim();
      }
  }

  const getPrepStr = (item) => {
    if (!item?.preparaciones || item.preparaciones.length === 0) return "";
    const validPreps = item.preparaciones.filter(isDisplayablePrep);
    if (validPreps.length === 0) return "";
    const p = validPreps[0];
    return `${p.tamano || 'Estándar'}-${p.leche || 'Ninguna'}-${(p.extras || []).slice().sort().join(',')}`;
  };

  const rawItemsConMagia = items.map(item => {
      let isAutoPromo = item.isAutoPromo === true || item.isAutoPromo === 'true';
      let promoLabel = item.promoLabel;
      let precioOriginal = item.precioOriginal;

      if (item.preparaciones && Array.isArray(item.preparaciones)) {
          const meta = item.preparaciones.find(p => p && p._isPromoMeta);
          if (meta) {
              isAutoPromo = isAutoPromo || meta.isAutoPromo;
              promoLabel = promoLabel || meta.promoLabel;
              precioOriginal = precioOriginal || meta.precioOriginal;
          }
      }
      precioOriginal = precioOriginal || item.precioBase || (item.product ? item.product.basePrice : null) || null;

      return { ...item, isAutoPromo, promoLabel, precioOriginal };
  });

  const displayItems = [];
  rawItemsConMagia.forEach(item => {
      const existing = displayItems.find(d => 
          d.id === item.id && 
          Number(d.precio).toFixed(2) === Number(item.precio).toFixed(2) && 
          d.enviadoCocina === item.enviadoCocina && 
          d.kitchenStatus === item.kitchenStatus &&
          !!d.isTakeaway === !!item.isTakeaway && 
          !!d.isAutoPromo === !!item.isAutoPromo && 
          d.promoLabel === item.promoLabel &&      
          !!d.isVirtualDiscount === !!item.isVirtualDiscount &&
          getPrepStr(d) === getPrepStr(item)
      );
      
      const subItems = (item._groupedItems && item._groupedItems.length > 0) ? item._groupedItems : [item];

      if (existing) { 
          existing.qty += item.qty; 
          const newPreps = item.preparaciones ? item.preparaciones.filter(p => !isInternalMetaPrep(p)) : [];
          existing.preparaciones = [...existing.preparaciones, ...newPreps]; 
          existing._groupedItems.push(...subItems); 
      } else { 
          displayItems.push({ ...item, _groupedItems: [...subItems] }); 
      }
  });

  // 🔥 ORDEN COMBO BLINDADO: Prioridad -> Alfabético -> Ancla por ID
  const sortedDisplayItems = [...displayItems].sort((a, b) => {
    const getPriority = (item) => {
      if (item.isVirtualDiscount) return 3;
      const status = (item.kitchenStatus || '').toUpperCase();
      if (!item.enviadoCocina) return 0;
      if (status === 'READY' || status === 'DELIVERED') return 2;
      return 1;
    };

    const priorityA = getPriority(a);
    const priorityB = getPriority(b);

    if (priorityA !== priorityB) {
      return priorityA - priorityB;
    }

    const nameA = (a.nombre || '').toLowerCase();
    const nameB = (b.nombre || '').toLowerCase();
    if (nameA !== nameB) {
      return nameA.localeCompare(nameB);
    }

    const idA = a.id || a.cartItemId || a.backendItemId || '';
    const idB = b.id || b.cartItemId || b.backendItemId || '';
    return String(idA).localeCompare(String(idB));
  });

  const isCobrarProcessing = actionLocks[`${cuentaName}-cobrar`];
  const isOcultarProcessing = actionLocks[`${cuentaName}-ocultar`];

  const createBreakFlag = (item, qty) => {
      return {
          ...item,
          _breakPromoQty: qty,
          cartItemId: item.cartItemId ? `${item.cartItemId}::BREAK::${qty}` : undefined
      };
  };

  // 🔥 CÁLCULO INDIVIDUAL POR CUENTA
  const hasRealSentItemsInAccount = displayItems.some(i => !i.isVirtualDiscount && i.enviadoCocina);

  const subtotalConfirmadoCuenta = displayItems
    .filter(i => {
      if (i.isVirtualDiscount) return hasRealSentItemsInAccount;
      return i.enviadoCocina;
    })
    .reduce((acc, curr) => acc + (Number(curr.precio) * curr.qty), 0);

  const subtotalPorEnviarCuenta = displayItems
    .filter(i => {
      if (i.isVirtualDiscount) return !hasRealSentItemsInAccount;
      return !i.enviadoCocina;
    })
    .reduce((acc, curr) => acc + (Number(curr.precio) * curr.qty), 0);

  return (
    <motion.div 
      layout="position"
      data-cuenta-drop={cuentaName}
      initial={{ opacity: 0, y: 15 }} 
      animate={{ opacity: 1, y: 0 }} 
      exit={{ opacity: 0, scale: 0.95, height: 0, marginBottom: 0 }}
      transition={{ duration: 0.2, ease: "easeOut" }}
      onDragOver={(e) => { 
        e.preventDefault(); 
        if (draggedItem && draggedItem.cuentaName !== cuentaName && !isCuentaPagada && !isLlevar && !isVitrina) setDragOverCuenta(cuentaName);
      }}
      onDragLeave={() => setDragOverCuenta(null)}
      onDrop={(e) => {
        e.preventDefault();
        handleDropOnCuenta(cuentaName);
      }}
      className={clsx(
        "rounded-[1.5rem] transition-all duration-300 overflow-hidden shadow-sm",
        isCuentaPagada ? "border border-emerald-500/50 bg-emerald-50/30 dark:bg-emerald-900/10 lya:bg-lya-primary/5 opacity-80"
        : isDragTarget ? "border border-blue-500 bg-blue-50/50 dark:bg-blue-900/20 lya:border-lya-secondary lya:bg-lya-secondary/10 shadow-inner scale-[1.02]" 
        : isActive ? "border-2 border-transparent bg-white dark:bg-gray-900 lya:bg-lya-surface shadow-md" 
        : "border border-transparent bg-white/80 dark:bg-gray-800/80 lya:bg-lya-surface/80 opacity-90"
      )}
    >
      <div 
          onClick={() => { 
              if (isCuentaPagada) {
                  openConfirmModal({
                      title: 'Cuenta Sellada',
                      message: `La cuenta "${parseAccountName(cuentaName)}" ya fue pagada. Si el cliente desea algo adicional, por favor crea una cuenta nueva para no alterar el cobro anterior.`,
                      icon: Lock,
                      color: 'blue',
                      confirmText: 'Entendido',
                      onConfirm: () => {}
                  });
                  return;
              }
              if(!isLlevar && !isVitrina && setCuentaActiva) setCuentaActiva(cuentaName); 
          }} 
          className="flex justify-between items-center p-3 sm:p-4 cursor-pointer"
      >
        <div className="flex items-center gap-2 sm:gap-3">
          <div className={clsx("p-2 rounded-xl transition-colors shrink-0 shadow-sm border", 
              isCuentaPagada ? "bg-emerald-500 text-white border-emerald-600 lya:bg-lya-primary lya:border-lya-primary" : 
              isDragTarget ? "bg-blue-500 text-white border-blue-600 lya:bg-lya-secondary lya:border-lya-secondary" : 
              isActive ? "bg-orange-500 dark:bg-orange-600 text-white border-orange-600 dark:border-orange-700 lya:bg-lya-primary lya:border-lya-primary" : 
              "bg-gray-100 dark:bg-gray-800 text-gray-500 border-gray-200 dark:border-gray-700 lya:bg-lya-bg lya:border-lya-border/40"
          )}>
            {isCuentaPagada ? <CheckCircle size={16}/> : (isVitrina ? <ShoppingBag size={16}/> : <User size={16} className={isDragTarget ? "animate-bounce" : ""} />)}
          </div>
          <div className="flex flex-col min-w-0">
            <div className="flex flex-wrap items-center gap-1.5 mb-0.5">
              <h4 className={clsx("font-black text-xs sm:text-sm uppercase tracking-tight truncate max-w-[100px] sm:max-w-none", 
                  isCuentaPagada ? "text-gray-800 dark:text-gray-200 lya:text-lya-text" : 
                  isDragTarget ? "text-blue-600 dark:text-blue-400 lya:text-lya-secondary" : 
                  isActive ? "text-orange-600 dark:text-orange-400 lya:text-lya-primary" : 
                  "text-gray-600 dark:text-gray-400 lya:text-lya-text/80"
              )}>
                {finalDisplayName}
              </h4>
              
              {finalDisplayPhone && (
                <span className="flex items-center gap-1 text-[9px] bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400 lya:bg-lya-primary/10 lya:text-lya-primary px-1.5 py-0.5 rounded-md font-bold tracking-wider shadow-sm shrink-0 border border-emerald-200 dark:border-emerald-800/50 lya:border-lya-primary/20">
                  <Phone size={8} /> {finalDisplayPhone}
                </span>
              )}
            </div>
            {isCuentaPagada 
                ? <span className="text-[9px] text-emerald-600 dark:text-emerald-400 lya:text-lya-primary font-bold uppercase tracking-wider flex items-center gap-1"><Lock size={8}/> Cobrada</span> 
                : <span className="text-[10px] font-bold text-gray-400 dark:text-gray-500 lya:text-lya-text/60 uppercase tracking-wide">{displayItems.filter(i => !i.isVirtualDiscount).length} productos</span>}
          </div>
        </div>
        
        <div className="flex flex-col items-end gap-1 pointer-events-none">
          <span className="block text-lg font-black text-gray-900 dark:text-white lya:text-lya-text leading-none">
              ${subtotalCuenta.toFixed(2)}
          </span>
          
          {!isVitrina && !isCuentaPagada && subtotalPorEnviarCuenta > 0 && (
            <span className="text-[9px] font-bold text-orange-500 dark:text-orange-400 lya:text-lya-primary tracking-tight">
              {subtotalConfirmadoCuenta > 0 
                ? `Cocina: $${subtotalConfirmadoCuenta.toFixed(2)}+$${subtotalPorEnviarCuenta.toFixed(2)}`
                : `Por enviar: $${subtotalPorEnviarCuenta.toFixed(2)}`
              }
            </span>
          )}

          <div className="flex gap-1.5 flex-wrap justify-end pointer-events-auto">
            {displayItems.length === 0 && cuentaName !== 'General' && (
              <motion.button 
                  whileTap={!isOcultarProcessing ? { scale: 0.95 } : {}}
                  disabled={isOcultarProcessing}
                  onClick={(e) => executeWithLock(e, `${cuentaName}-ocultar`, async () => await setCuentasOcultas(prev => [...prev, cuentaName]))} 
                  className={clsx(
                    "text-[9px] font-black bg-gray-100 dark:bg-gray-800 lya:bg-lya-bg border border-transparent dark:border-gray-700 lya:border-lya-border/40 text-gray-500 px-2 py-1 rounded-lg uppercase flex gap-1 items-center transition-colors shadow-sm outline-none touch-manipulation",
                    !isOcultarProcessing && "md:hover:border-red-200 dark:md:hover:border-red-900 md:hover:bg-red-50 dark:md:hover:bg-red-900/20 lya:md:hover:bg-red-500/10 md:hover:text-red-500",
                    isOcultarProcessing && "opacity-70 cursor-wait"
                  )}
              >
                {isOcultarProcessing ? <Loader2 size={10} className="animate-spin" /> : <Trash2 size={10}/>} Ocultar
              </motion.button>
            )}

            {!isCuentaPagada && !isCompletamentePagada && availableAccs.length > 1 && subtotalCuenta > 0 && !isVitrina && (
              <motion.button 
                  whileTap={isTodoEntregadoEnCuenta && !isCobrarProcessing ? { scale: 0.95 } : {}}
                  disabled={!isTodoEntregadoEnCuenta || isCobrarProcessing} 
                  onClick={(e) => executeWithLock(e, `${cuentaName}-cobrar`, async () => await onPayCuenta(cuentaName))} 
                  className={clsx(
                      "text-[9px] font-black px-2 py-1 rounded-lg uppercase transition-colors shadow-sm border outline-none touch-manipulation flex items-center gap-1", 
                      isCobrarProcessing ? "bg-gray-300 dark:bg-gray-700 text-gray-500 border-transparent opacity-70 cursor-wait" :
                      isTodoEntregadoEnCuenta 
                          ? "bg-emerald-500 md:hover:bg-emerald-600 dark:bg-emerald-600 dark:md:hover:bg-emerald-500 text-white border-emerald-600 dark:border-emerald-700 lya:bg-lya-primary lya:border-lya-primary" 
                          : "bg-gray-100 dark:bg-gray-800 text-gray-400 dark:text-gray-600 border-gray-200 dark:border-gray-700 cursor-not-allowed opacity-80"
                  )}
              >
                {isCobrarProcessing && <Loader2 size={10} className="animate-spin" />} Cobrar
              </motion.button>
            )}

            {/* 🔥 BOTÓN UNIR CUENTAS */}
            {!isCuentaPagada && !isCompletamentePagada && availableAccs.length > 1 && displayItems.filter(i => !i.isVirtualDiscount).length > 0 && !isVitrina && !isLlevar && onOpenMergeModal && (
              <motion.button 
                  whileTap={!isMerging ? { scale: 0.95 } : {}}
                  disabled={isMerging}
                  onClick={(e) => {
                    e.stopPropagation();
                    if (!isMerging) onOpenMergeModal(cuentaName);
                  }} 
                  className={clsx(
                    "text-[9px] font-black px-2 py-1 rounded-lg uppercase transition-colors shadow-sm border outline-none touch-manipulation flex items-center gap-1",
                    isMerging
                      ? "bg-orange-100/60 dark:bg-orange-900/10 text-orange-400 border-orange-200/50 cursor-wait opacity-70"
                      : "bg-orange-50 dark:bg-orange-900/20 text-orange-600 dark:text-orange-400 border-orange-200 dark:border-orange-800/50 md:hover:bg-orange-100"
                  )}
                  title="Unir los productos de esta cuenta con otra cuenta de la mesa"
              >
                {isMerging ? <Loader2 size={10} className="animate-spin" /> : <ArrowRightLeft size={10} />}
                {isMerging ? 'Uniendo...' : 'Unir'}
              </motion.button>
            )}
            
            {!isVitrina && !isLlevar && (isCuentaPagada || isCompletamentePagada) && displayItems.length > 0 && (
              <motion.button 
                  whileTap={{ scale: 0.95 }}
                  onClick={(e) => executeWithLock(e, `${cuentaName}-print`, async () => await onPrintTicket(cuentaName))} 
                  className="text-[9px] font-black bg-gray-100 dark:bg-gray-800 md:hover:bg-gray-200 dark:md:hover:bg-gray-700 text-gray-700 dark:text-gray-300 px-2 py-1 rounded-lg border border-gray-200 dark:border-gray-700 uppercase flex gap-1 items-center transition-colors shadow-sm outline-none touch-manipulation"
              >
                <Printer size={10}/> Ticket
              </motion.button>
            )}

            {!isVitrina && !isLlevar && isCuentaPagada && displayItems.length > 0 && (
              <motion.button 
                  whileTap={!isOcultarProcessing ? { scale: 0.95 } : {}}
                  disabled={isOcultarProcessing}
                  onClick={(e) => executeWithLock(e, `${cuentaName}-ocultar-pagada`, async () => await setCuentasOcultas(prev => [...prev, cuentaName]))} 
                  className={clsx(
                    "text-[9px] font-black bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800/50 px-2 py-1 rounded-lg uppercase flex gap-1 items-center transition-colors shadow-sm outline-none touch-manipulation",
                    !isOcultarProcessing && "text-red-600 dark:text-red-400 md:hover:bg-red-100 dark:md:hover:bg-red-900/40",
                    isOcultarProcessing && "text-red-400 opacity-70 cursor-wait"
                  )}
              >
                {isOcultarProcessing ? <Loader2 size={10} className="animate-spin" /> : <XCircle size={10}/>} Ocultar
              </motion.button>
            )}
          </div>
        </div>
      </div>

      <div className="px-2 pb-2 space-y-2">
        {sortedDisplayItems.map((item, index) => {
          
          const isVirtualDiscount = item.isVirtualDiscount === true;
          const isCero = Number(item.precio) === 0;
          const isGhostPromo = item.isAutoPromo && isCero && item.promoType !== 'COMBO';
          const isNthPromo = item.isAutoPromo && item.promoLabel && (item.promoLabel.includes('º') || item.promoLabel.includes('REBAJADO'));
          const isComboPromo = item.isAutoPromo && item.promoType === 'COMBO';

          const isLockedPromo = isGhostPromo || isNthPromo || isComboPromo || isVirtualDiscount;
          // 🔥 Permitimos arrastrar cualquier producto físico a otra cuenta (solo bloqueamos el descuento virtual de ticket)
          const canBeDraggedToOtherAccount = !isCuentaPagada && !isLlevar && !isVitrina && !isVirtualDiscount;
          
          const isAnyPromo = item.isAutoPromo || (item.precioOriginal && Number(item.precioOriginal) > Number(item.precio));
          const pOriginal = item.precioOriginal || (isGhostPromo ? item.precioBase || null : null);
          
          let promoText = item.promoLabel || (isGhostPromo ? 'GRATIS' : 'OFERTA');

          if (pOriginal && Number(pOriginal) > Number(item.precio) && !isGhostPromo && !item.promoLabel?.includes('º') && !isVirtualDiscount) {
              const originalNum = Number(pOriginal);
              const actualNum = Number(item.precio);
              const discountAmt = originalNum - actualNum;
              const percentage = Math.round((discountAmt / originalNum) * 100);
              promoText = `-${percentage}% OFF`;
          }

          const uniqueId = item.backendItemId || item.cartItemId || item.id;
          const currentItemKey = `group-${uniqueId}-${isGhostPromo ? 'ghost' : 'normal'}-${index}`;
          
          const isProcessingParent = processingItems[uniqueId];
          const isStatusLocked = isCuentaPagada || isCompletamentePagada;
          const isLimitReached = item.controlarStock && globalUnsentQtyMap?.[item.id] >= item.stock && item.stock > 0;

          const visiblePreparations = (item.preparaciones || []).filter(isDisplayablePrep);
          const hasRealPreparations = visiblePreparations.length > 0;

          const lockKeyAdd = `${uniqueId}-add`;
          const lockKeyRemove = `${uniqueId}-rem`;
          const lockKeyDelete = `${uniqueId}-del`;
          const lockKeyCancel = `${uniqueId}-cancel`;
          const lockKeyToggle = `${uniqueId}-toggle`;
          const lockKeyTakeaway = `${uniqueId}-takeaway`;

          const isAddingLocal = actionLocks[lockKeyAdd];
          const isRemovingLocal = actionLocks[lockKeyRemove];
          const isDeletingLocal = actionLocks[lockKeyDelete];
          const isCancelingLocal = actionLocks[lockKeyCancel];
          const isLocalProcessingToggle = actionLocks[lockKeyToggle] || isProcessingParent;
          const isTakeawayLocal = actionLocks[lockKeyTakeaway];

          let containerClasses = "relative group flex flex-col p-3 rounded-2xl transition-all overflow-hidden border ";
          
          if (canBeDraggedToOtherAccount && !isLocalProcessingToggle) {
              containerClasses += "cursor-grab active:cursor-grabbing ";
          }
          if (draggedItem?.item === item) {
              containerClasses += "opacity-40 scale-95 ";
          } else {
              containerClasses += "opacity-100 ";
          }

          if (isVirtualDiscount) {
              containerClasses += "bg-emerald-50/80 dark:bg-emerald-900/30 border-emerald-300 dark:border-emerald-700/50 shadow-sm ";
          } else if (isAnyPromo) {
             if (item.enviadoCocina) {
                 containerClasses += "bg-rose-50/70 dark:bg-rose-900/10 border-rose-200/60 dark:border-rose-800/30 ";
             } else {
                 containerClasses += "bg-rose-50 dark:bg-rose-900/20 border-rose-300 dark:border-rose-700/50 shadow-sm ";
             }
          } else {
             if (item.enviadoCocina) {
                 containerClasses += "bg-gray-50/80 dark:bg-gray-800/50 lya:bg-lya-bg/50 border-gray-100 dark:border-gray-800/50 lya:border-lya-border/20 ";
             } else {
                 containerClasses += "bg-white dark:bg-gray-800 lya:bg-lya-bg border-gray-100 dark:border-gray-700 lya:border-lya-border/40 shadow-sm ";
             }
          }

          if (isLocalProcessingToggle || isDeletingLocal || isRemovingLocal || isCancelingLocal) {
             containerClasses += "pointer-events-none opacity-60 ";
          }

          return (
          <motion.div 
            key={currentItemKey} 
            layout="position"
            transition={{ duration: 0.2, ease: "easeOut" }} 
            draggable={canBeDraggedToOtherAccount && !isLocalProcessingToggle}
            onDragStart={(e) => { 
                if (!canBeDraggedToOtherAccount || isLocalProcessingToggle) return; 
                onDragStart(item, cuentaName); 
                e.dataTransfer.effectAllowed = 'move'; 
            }}
            onDragEnd={onDragEnd}
            className={containerClasses}
          >
            {isLocalProcessingToggle && (
                <div className="absolute inset-0 z-20 flex flex-col items-center justify-center bg-white/40 dark:bg-black/40 lya:bg-lya-bg/40 backdrop-blur-[2px] rounded-xl">
                    <Loader2 size={24} className="animate-spin text-orange-500 lya:text-lya-primary drop-shadow-md" />
                    <span className="text-[9px] font-black mt-1 text-orange-700 dark:text-orange-400 lya:text-lya-primary drop-shadow-sm uppercase tracking-wider">Cargando...</span>
                </div>
            )}

            <div className="flex gap-3">
              <div 
                onTouchStart={(e) => {
                  if (!canBeDraggedToOtherAccount || isLocalProcessingToggle || availableAccs.length <= 1) return;
                  onDragStart(item, cuentaName);
                }}
                onTouchMove={(e) => {
                  if (!draggedItem || !canBeDraggedToOtherAccount) return;
                  const touch = e.touches[0];
                  if (!touch) return;
                  const el = document.elementFromPoint(touch.clientX, touch.clientY);
                  const dropContainer = el?.closest('[data-cuenta-drop]');
                  const targetAcc = dropContainer?.getAttribute('data-cuenta-drop');
                  if (targetAcc && targetAcc !== cuentaName) {
                    setDragOverCuenta(targetAcc);
                  } else {
                    setDragOverCuenta(null);
                  }
                }}
                onTouchEnd={(e) => {
                  if (!draggedItem) return;
                  const touch = e.changedTouches[0];
                  if (touch) {
                    const el = document.elementFromPoint(touch.clientX, touch.clientY);
                    const dropContainer = el?.closest('[data-cuenta-drop]');
                    const targetAcc = dropContainer?.getAttribute('data-cuenta-drop');
                    if (targetAcc && targetAcc !== cuentaName) {
                      handleDropOnCuenta(targetAcc);
                    }
                  }
                  setDragOverCuenta(null);
                  onDragEnd();
                }}
                className={clsx(
                  "w-14 h-14 rounded-xl overflow-hidden flex-shrink-0 flex items-center justify-center relative group-hover:shadow-inner shadow-sm transition-shadow",
                  (canBeDraggedToOtherAccount && availableAccs.length > 1) && "touch-none",
                  isVirtualDiscount ? "bg-emerald-100/50 dark:bg-emerald-900/30 border border-emerald-200 dark:border-emerald-800/50" :
                  isAnyPromo ? "bg-rose-100/50 dark:bg-rose-900/30 border border-rose-200 dark:border-rose-800/50" : "bg-white dark:bg-gray-900 lya:bg-lya-surface border border-gray-100 dark:border-gray-800 lya:border-lya-border/40"
                )}
              >
                {isVirtualDiscount ? (
                  <Tag className="text-emerald-500" size={24} />
                ) : item.imagen || item.image ? (
                  <img src={item.imagen || item.image} alt="" className="w-full h-full object-cover" />
                ) : (
                  <ImageIcon className="text-gray-300 dark:text-gray-600 lya:text-[#C4B29A]" size={20} />
                )}
                
                {canBeDraggedToOtherAccount && availableAccs.length > 1 && (
                    <div className="absolute inset-0 bg-black/30 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center backdrop-blur-[1px]">
                        <GripVertical size={16} className="text-white drop-shadow-md" />
                    </div>
                )}
                {item.enviadoCocina && availableAccs.length <= 1 && !isVitrina && !isVirtualDiscount && (
                    <div className="absolute inset-0 bg-orange-500/20 backdrop-blur-[1px] flex items-center justify-center">
                        <Lock size={14} className="text-orange-600 drop-shadow-sm" />
                    </div>
                )}
              </div>

              <div className="flex-1 min-w-0 flex flex-col justify-center">
                <div className="flex justify-between items-start mb-0.5 gap-2">
                  <div className="flex flex-col min-w-0">
                    <h5 className={clsx("text-sm font-black truncate pr-2 tracking-tight", 
                        isVirtualDiscount ? "text-emerald-700 dark:text-emerald-400" : "text-gray-800 dark:text-gray-100 lya:text-lya-text"
                    )}>
                      {item.nombre}
                    </h5>
                    {isAnyPromo && (
                        <span className={clsx("text-[9px] font-black text-white px-2 py-0.5 rounded-full uppercase tracking-wider w-fit mt-1 flex items-center gap-1 shadow-sm",
                            isVirtualDiscount ? "bg-emerald-500 dark:bg-emerald-600" : "bg-rose-500 dark:bg-rose-600"
                        )}>
                          <Tag size={10} strokeWidth={3} /> 
                          <span>{promoText}</span>
                        </span>
                    )}
                  </div>
                  
                  <div className="flex flex-col items-end">
                    {pOriginal && Number(pOriginal) > Number(item.precio) && !isVirtualDiscount && (
                      <span className="text-[10px] md:text-[11px] font-bold text-gray-400 dark:text-gray-500 line-through leading-none mb-0.5">
                        ${(Number(pOriginal) * item.qty).toFixed(2)}
                      </span>
                    )}
                    <span className={clsx("text-sm font-black", 
                        isVirtualDiscount ? "text-emerald-600 dark:text-emerald-400" : 
                        isAnyPromo || (pOriginal && Number(pOriginal) > Number(item.precio)) ? "text-rose-600 dark:text-rose-400" : "text-gray-900 dark:text-white lya:text-lya-text"
                    )}>
                        {isVirtualDiscount ? `-$${Math.abs(Number(item.precio) * item.qty).toFixed(2)}` : `$${(Number(item.precio) * item.qty).toFixed(2)}`}
                    </span>
                  </div>
                </div>
                
                {!isVirtualDiscount && (
                    <div className="flex items-center gap-1.5 text-[10px] text-gray-500 dark:text-gray-400 lya:text-lya-text/60 font-bold mb-0.5 mt-1">
                      {item.qty > 1 && <span className={clsx("px-1.5 py-0.5 rounded border", isAnyPromo ? "text-rose-600 bg-rose-50 border-rose-200 dark:text-rose-400 dark:bg-rose-900/30 dark:border-rose-800" : "text-orange-600 dark:text-orange-400 bg-orange-50 dark:bg-orange-900/30 lya:text-lya-primary lya:bg-lya-primary/10 border-orange-200 dark:border-orange-800/50 lya:border-lya-primary/20")}>{item.qty}x</span>}
                      {item.isTakeaway && item.enviadoCocina && !isVitrina && (
                          <span className="text-[9px] font-black bg-orange-50 dark:bg-orange-900/30 text-orange-600 dark:text-orange-400 lya:bg-lya-secondary/10 lya:text-lya-secondary px-1.5 py-0.5 rounded uppercase border border-orange-200/50 dark:border-orange-800/50 lya:border-lya-secondary/30 inline-flex items-center gap-1 shadow-sm">
                              <ShoppingBag size={10} /> Empacar
                          </span>
                      )}
                    </div>
                )}

                {!isVirtualDiscount && hasRealPreparations && (
                  <div className="space-y-1 pointer-events-none mt-1.5">
                    {visiblePreparations.map((prep, pIdx) => {
                      const tamano = typeof prep.tamano === 'string' ? prep.tamano.trim() : '';
                      const leche = typeof prep.leche === 'string' ? prep.leche.trim() : '';
                      const extras = Array.isArray(prep.extras) ? prep.extras.filter(Boolean) : [];
                      return (
                        <div key={pIdx} className="bg-gray-100/80 dark:bg-gray-900/60 lya:bg-lya-surface rounded-md p-1.5 flex flex-col gap-0.5 border border-gray-200/50 dark:border-gray-800/50 lya:border-lya-border/40">
                          {(tamano || leche) && (
                            <span className="text-[10px] font-bold text-gray-500 dark:text-gray-400 lya:text-lya-text/60 uppercase flex items-center gap-1.5">
                              <Info size={10} /> {tamano} {leche && (tamano ? `• ${leche}` : leche)}
                            </span>
                          )}
                          {extras.length > 0 && <span className="text-[9px] font-black text-orange-500 dark:text-orange-400 lya:text-lya-primary">+ {extras.join(', ')}</span>}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>

            {/* 🔥 BLINDAJE FINAL: ESCONDER ACCIONES PARA DESCUENTO VIRTUAL */}
            {(!isVitrina || (!item.enviadoCocina && !isCuentaPagada) || (item.enviadoCocina && onCancelItem)) && !isVirtualDiscount && (
              <div className="flex items-center justify-between gap-2 mt-3 pt-3 border-t border-gray-100 dark:border-gray-800/60 lya:border-lya-border/30">
                
                {!isVitrina && (
                  <div className="flex-1 flex items-center gap-2">
                    {item.enviadoCocina ? (
                      <motion.button 
                        whileTap={!isLocalProcessingToggle && !isStatusLocked && (item.kitchenStatus === 'READY' || item.kitchenStatus === 'DELIVERED') ? { scale: 0.95 } : {}}
                        onClick={(e) => executeWithLock(e, lockKeyToggle, async () => {
                            if (item.kitchenStatus === 'READY' && item.qty > 1) {
                                openConfirmModal({
                                    title: 'Entregar Producto',
                                    message: `¿Cuántos "${item.nombre}" vas a entregar a la mesa ahora mismo? (Máx: ${item.qty})`,
                                    icon: CheckCircle2, 
                                    color: 'blue', 
                                    confirmText: 'Confirmar Entrega',
                                    requireInput: true, 
                                    inputType: 'number', 
                                    inputMax: item.qty, 
                                    inputDefault: item.qty.toString(),
                                    onConfirm: async (val) => { 
                                        const qty = parseInt(val, 10); 
                                        if (qty > 0 && qty <= item.qty) { 
                                            await handleToggleStatus(item, qty); 
                                        } 
                                    }
                                });
                            } else {
                                await handleToggleStatus(item);
                            }
                        })} 
                        disabled={isLocalProcessingToggle || isStatusLocked || (item.kitchenStatus !== 'READY' && item.kitchenStatus !== 'DELIVERED')} 
                        className={clsx(
                            "flex items-center justify-center gap-1.5 text-[10px] font-black px-3 py-2 rounded-xl border uppercase transition-colors w-full text-center shadow-sm outline-none touch-manipulation", 
                            isLocalProcessingToggle ? "bg-gray-100 dark:bg-gray-800 lya:bg-lya-bg border-gray-200 dark:border-gray-700 text-gray-400 opacity-70 cursor-wait" :
                            item.kitchenStatus === 'DELIVERED' ? clsx("text-emerald-600 bg-emerald-50 dark:bg-emerald-900/20 border-emerald-200 dark:border-emerald-800/50", isStatusLocked ? "cursor-default opacity-70" : "md:hover:bg-emerald-100 dark:md:hover:bg-emerald-900/40 cursor-pointer") 
                            : item.kitchenStatus === 'READY' ? "text-blue-600 bg-blue-50 dark:bg-blue-900/20 border-blue-200 dark:border-blue-800/50 lya:text-lya-secondary lya:bg-lya-secondary/10 lya:border-lya-secondary/30 md:hover:bg-blue-100 dark:md:hover:bg-blue-900/40 shadow-md cursor-pointer animate-pulse" 
                            : "text-gray-400 bg-gray-50 dark:bg-gray-800 border-gray-200 dark:border-gray-700 opacity-70 cursor-not-allowed"
                        )}
                      >
                        {isLocalProcessingToggle ? (
                            <><Loader2 size={12} className="animate-spin" /> ...</>
                        ) : item.kitchenStatus === 'DELIVERED' ? (
                            <><CheckCircle size={12} /> Entregado</>
                        ) : item.kitchenStatus === 'READY' ? (
                            <><CheckCircle size={12} /> Entregar</>
                        ) : (
                            <><ChefHat size={12} /> Cocina</>
                        )}
                      </motion.button>
                    ) : (
                      <>
                        <span className={clsx(
                          "flex items-center justify-center gap-1 text-[9px] font-black text-gray-500 dark:text-gray-400 lya:text-lya-text/50 bg-gray-100 dark:bg-gray-800 lya:bg-lya-surface px-2 py-2 rounded-xl uppercase border border-gray-200 dark:border-gray-700 lya:border-lya-border/40 text-center shadow-inner",
                          (isLlevar || !toggleItemTakeaway || isLockedPromo) ? "w-full" : "flex-1"
                        )}>
                          Por enviar
                        </span>
                        {!isLlevar && toggleItemTakeaway && !isLockedPromo && (
                          <motion.button 
                              whileTap={!isTakeawayLocal ? { scale: 0.95 } : {}}
                              disabled={isTakeawayLocal}
                              onClick={(e) => executeWithLock(e, lockKeyTakeaway, async () => await toggleItemTakeaway(item))} 
                              className={clsx(
                                  "flex items-center justify-center gap-1.5 text-[9px] font-black px-2 py-2 rounded-xl border uppercase tracking-tighter transition-colors cursor-pointer flex-1 text-center shadow-sm outline-none touch-manipulation", 
                                  isTakeawayLocal ? "bg-gray-100 text-gray-400 border-transparent opacity-70 cursor-wait" :
                                  item.isTakeaway ? "text-orange-600 bg-orange-50 border-orange-300 dark:bg-orange-900/30 dark:border-orange-700/50 lya:text-lya-secondary lya:bg-lya-secondary/10 lya:border-lya-secondary/30 md:hover:bg-orange-100 dark:md:hover:bg-orange-900/50" : "text-gray-400 bg-white dark:bg-gray-800 border-gray-200 dark:border-gray-700 md:hover:text-orange-500 dark:md:hover:text-orange-400 lya:md:hover:text-lya-primary md:hover:border-orange-300 dark:md:hover:border-orange-700 lya:md:hover:border-lya-primary/50"
                              )} 
                          >
                            {isTakeawayLocal ? <Loader2 size={12} className="animate-spin" /> : <ShoppingBag size={12} className={item.isTakeaway ? "text-orange-600 lya:text-lya-secondary" : "text-gray-400"} />} {item.isTakeaway ? 'Empacar' : 'Mesa'}
                          </motion.button>
                        )}
                      </>
                    )}
                  </div>
                )}
                
                {!item.enviadoCocina && !isCuentaPagada && (
                  <div className={clsx(
                    "flex items-center gap-1 bg-white dark:bg-gray-900 lya:bg-lya-surface rounded-xl p-1 shadow-sm border border-gray-100 dark:border-gray-800 lya:border-lya-border/40",
                    (isVitrina || isLockedPromo) ? "w-full justify-between" : "shrink-0"
                  )}>
                        {!isLockedPromo && (
                            <>
                                <motion.button 
                                    whileTap={!isRemovingLocal ? { scale: 0.9 } : {}} 
                                    disabled={isRemovingLocal}
                                    onClick={(e) => executeWithLock(e, lockKeyRemove, async () => {
                                        await handleRemoveUnsent(item);
                                    })} 
                                    className={clsx(
                                        "rounded-lg transition-colors outline-none", 
                                        isRemovingLocal ? "opacity-50 cursor-wait text-gray-400" : "md:hover:bg-gray-100 dark:md:hover:bg-gray-800 text-gray-400 md:hover:text-red-500",
                                        isVitrina ? "flex-1 py-2 flex justify-center" : "p-1.5"
                                    )}
                                >
                                    {isRemovingLocal ? <Loader2 size={16} className="animate-spin" /> : <Minus size={16} />}
                                </motion.button>
                                
                                <motion.button 
                                  whileTap={!isLimitReached && !isAddingLocal ? { scale: 0.9 } : {}}
                                  disabled={isAddingLocal}
                                  onClick={(e) => executeWithLock(e, lockKeyAdd, async () => {
                                    if (isLimitReached) {
                                      if (showToast) showToast(`Límite en carrito: Solo quedan ${item.stock} en stock.`, 'warning');
                                      return; 
                                    }
                                    await onAdd(item, cuentaName);
                                  })} 
                                  className={clsx(
                                    "rounded-lg transition-colors flex items-center justify-center outline-none", 
                                    isVitrina ? "flex-1 py-2" : "p-1.5",
                                    isAddingLocal ? "opacity-50 cursor-wait text-gray-400" :
                                    isLimitReached 
                                      ? "text-amber-500 md:hover:bg-amber-50 dark:md:hover:bg-amber-900/20" 
                                      : "text-orange-500 dark:text-orange-400 lya:text-lya-primary md:hover:bg-orange-50 dark:md:hover:bg-orange-900/20 lya:md:hover:bg-lya-primary/10" 
                                  )}
                                  title={isLimitReached ? `Límite de stock alcanzado (${item.stock})` : "Añadir otro"}
                                >
                                  {isAddingLocal ? <Loader2 size={16} className="animate-spin" /> : isLimitReached ? <Lock size={16} /> : <Plus size={16} />}
                                </motion.button>

                                <div className={clsx("bg-gray-200 dark:bg-gray-700 lya:bg-lya-border/40 mx-1", isVitrina ? "w-px h-6" : "w-px h-4")} />
                            </>
                        )}
                        
                        <motion.button 
                            whileTap={!isDeletingLocal ? { scale: 0.9 } : {}} 
                            disabled={isDeletingLocal}
                            onClick={(e) => executeWithLock(e, lockKeyDelete, async () => {
                                if (isLockedPromo) {
                                    if (item.qty > 1) {
                                        openConfirmModal({
                                            title: 'Romper Promoción',
                                            message: `Vas a cancelar la promoción de "${item.nombre}". Se restarán los productos que la activan. ¿Cuántas promociones deseas eliminar?`,
                                            icon: AlertTriangle,
                                            color: 'red',
                                            confirmText: 'Confirmar',
                                            requireInput: true,
                                            inputType: 'number',
                                            inputMax: item.qty,
                                            inputDefault: item.qty.toString(),
                                            onConfirm: async (val) => { 
                                                const qty = parseInt(val, 10);
                                                if (qty > 0) await handleDeleteUnsent(createBreakFlag(item, qty)); 
                                            }
                                        });
                                    } else {
                                        openConfirmModal({
                                            title: 'Romper Promoción',
                                            message: `Vas a cancelar la promoción de "${item.nombre}". Se restarán los productos que la activan. ¿Confirmas?`,
                                            icon: AlertTriangle,
                                            color: 'red',
                                            confirmText: 'Confirmar',
                                            onConfirm: async () => await handleDeleteUnsent(createBreakFlag(item, 1)) 
                                        });
                                    }
                                } else {
                                    await handleDeleteUnsent(item); 
                                }
                            })} 
                            className={clsx(
                                "rounded-lg transition-colors outline-none", 
                                isDeletingLocal ? "opacity-50 cursor-wait text-gray-400" : "md:hover:bg-red-50 dark:md:hover:bg-red-900/20 text-gray-400 md:hover:text-red-500",
                                (isVitrina || isLockedPromo) ? "flex-1 py-2 flex justify-center text-red-500 bg-red-50/50 dark:bg-red-900/10 border border-red-100 dark:border-red-900/50" : "p-1.5"
                            )}
                        >
                            {isDeletingLocal ? <Loader2 size={16} className="animate-spin" /> : 
                             isLockedPromo ? <div className="flex items-center gap-2 font-black tracking-wide"><Trash2 size={16} /> ELIMINAR PROMO</div> : <Trash2 size={16} />}
                        </motion.button>
                  </div>
                )}
                
                {item.enviadoCocina && onCancelItem && (
                    <motion.button 
                        whileTap={!isCancelingLocal ? { scale: 0.95 } : {}} 
                        disabled={isCancelingLocal}
                        onClick={(e) => executeWithLock(e, lockKeyCancel, async () => {
                            if (isLockedPromo) {
                                if (item.qty > 1) {
                                    openConfirmModal({
                                        title: 'Anular Promoción',
                                        message: `Vas a anular la promoción de "${item.nombre}". Se anularán también los productos que la activan. ¿Cuántas promociones deseas anular?`,
                                        icon: AlertTriangle,
                                        color: 'red',
                                        confirmText: 'Anular',
                                        requireInput: true,
                                        inputType: 'number',
                                        inputMax: item.qty,
                                        inputDefault: item.qty.toString(),
                                        onConfirm: async (val) => { 
                                            const qty = parseInt(val, 10);
                                            if (qty > 0) {
                                                const itemToCancel = createBreakFlag(item, qty);
                                                itemToCancel.qty = qty; 
                                                await handleCancelItem(itemToCancel);
                                            }
                                        }
                                    });
                                } else {
                                    openConfirmModal({
                                        title: 'Anular Promoción',
                                        message: `Vas a anular la promoción de "${item.nombre}". Se anularán también los productos que la activan. ¿Confirmas?`,
                                        icon: AlertTriangle,
                                        color: 'red',
                                        confirmText: 'Anular',
                                        onConfirm: async () => await handleCancelItem(createBreakFlag(item, 1))
                                    });
                                }
                            } else {
                                await handleCancelItem(item);
                            }
                        })}
                        className={clsx(
                            "rounded-xl transition-all outline-none border shadow-sm flex items-center justify-center gap-1.5", 
                            isCancelingLocal ? "opacity-50 cursor-wait bg-gray-100 text-gray-400 border-gray-200" : 
                            isAnyPromo 
                                ? "bg-rose-50 border-rose-200 text-rose-600 md:hover:bg-rose-500 md:hover:border-rose-600 md:hover:text-white dark:bg-rose-900/30 dark:border-rose-800/50 dark:text-rose-400" 
                                : "bg-red-50 border-red-200 text-red-600 md:hover:bg-red-500 md:hover:border-red-600 md:hover:text-white dark:bg-red-900/30 dark:border-red-800/50 dark:text-red-400",
                            isVitrina ? "w-full py-2.5 flex-1" : "p-2 px-3 flex-1"
                        )} 
                        title={isAnyPromo ? "Anular Promoción" : "Cancelar Producto"}
                    >
                        {isCancelingLocal ? <Loader2 size={14} className="animate-spin" /> : <XCircle size={14} />}
                        <span className="text-[10px] font-black uppercase tracking-wider">
                            {isAnyPromo ? "Quitar Promo" : "Anular"}
                        </span>
                    </motion.button>
                )}
              </div>
            )}

          </motion.div>
          );
        })}
      </div>
    </motion.div>
  );
};