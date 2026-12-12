// frontend/src/modules/client/views/ClientMenu.jsx
import React, { useState, useMemo } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { ReceiptText, Loader2, CheckCircle2, AlertTriangle, Clock, Gift, Sparkles, Layers, Tag, X, Filter, Receipt, ShieldAlert } from 'lucide-react';
import clsx from 'clsx';
import logoLya from '../../../assets/logo.jpeg'; 

import ClientProductModal from './components/ClientProductModal';
import ClientCheckoutModal from './components/ClientCheckoutModal';
import ClientSettingsModal from './components/ClientSettingsModal';
import ClientLogoutModal from './components/ClientLogoutModal';
import ClientFinalizedOverlay from './components/ClientFinalizedOverlay';
import { ClientServiceShield } from './components/ClientServiceShield';
import ClientOrderSuccess from './ClientOrderSuccess';

import ClientHeader from './components/ClientHeader';
import ClientProductCard, { getPromoColor } from './components/ClientProductCard';

import { useClientMenuController } from '../controllers/useClientMenuController';
import { hasProductOptions } from '../../../utils/skuBarcodeHelper';

const getPromoRuleDescription = (promo) => {
  if (!promo) return '';
  const type = promo.type;
  if (type === 'TICKET_DISCOUNT') {
    const minAmount = Number(promo.minTicketAmount || promo.min_ticket_amount || 0);
    const disc = Number(promo.discountValue || promo.discount_value || 0);
    const isPct = (promo.discountType || promo.discount_type) === 'PERCENTAGE';
    const benefit = isPct ? `un ${disc}% de descuento` : `$${disc.toFixed(2)} de descuento`;
    return minAmount > 0
      ? `Al acumular $${minAmount.toFixed(2)} o más de cualquier producto en tu cuenta, recibes automáticamente ${benefit} en el total.`
      : `Recibes automáticamente ${benefit} sobre el total de tu cuenta.`;
  }
  if (type === 'NxM') {
    const buy = promo.buyQty || promo.buy_qty || 3;
    const pay = promo.payQty || promo.pay_qty || 2;
    return `Lleva ${buy} productos participantes y paga solo ${pay}.`;
  }
  if (type === 'FIXED') {
    const disc = Number(promo.discountValue || promo.discount_value || 0);
    return `Descuento directo de $${disc.toFixed(2)} en cada unidad.`;
  }
  if (type === 'NTH_FIXED') {
    const nth = promo.buyQty || promo.buy_qty || 2;
    const disc = Number(promo.discountValue || promo.discount_value || 0);
    return `Al llevar ${nth} productos del grupo, el ${nth}º recibe $${disc.toFixed(2)} de descuento.`;
  }
  if (type === 'COMBO') {
    const price = Number(promo.discountValue || promo.discount_value || 0);
    return `Lleva todos los productos del paquete por un precio especial de $${price.toFixed(2)}.`;
  }
  if (type === 'BOGO') {
    const buy = promo.buyQty || promo.buy_qty || 1;
    const pay = promo.payQty || promo.pay_qty || 1;
    const discVal = promo.discountValue ?? promo.discount_value;
    const rewardText = (discVal === 0 || discVal === undefined || discVal === null)
      ? 'GRATIS'
      : `por $${Number(discVal).toFixed(2)}`;
    return `Compra ${buy} producto(s) participante(s) y llévate ${pay} de recompensa ${rewardText}.`;
  }
  return 'Promoción especial activa.';
};

const getShortPromoLabel = (promo) => {
  if (!promo) return 'Promo';
  const type = promo.type;
  if (type === 'TICKET_DISCOUNT') {
    const disc = Number(promo.discountValue || promo.discount_value || 0);
    const isPct = (promo.discountType || promo.discount_type) === 'PERCENTAGE';
    return isPct ? `-${disc}% en Ticket` : `-$${disc.toFixed(0)} en Ticket`;
  }
  if (type === 'NxM') return `${promo.buyQty || promo.buy_qty || 3}x${promo.payQty || promo.pay_qty || 2}`;
  if (type === 'FIXED') return `-$${Number(promo.discountValue || promo.discount_value || 0).toFixed(0)}`;
  if (type === 'NTH_FIXED') return `${promo.buyQty || promo.buy_qty || 2}ª con Desc.`;
  if (type === 'COMBO') return `Combo $${Number(promo.discountValue || promo.discount_value || 0).toFixed(0)}`;
  if (type === 'BOGO') return `Compra ${promo.buyQty || 1} y Llévate ${promo.payQty || 1}`;
  return promo.name || 'Promo';
};

export default function ClientMenu(props) {
  const ctrl = useClientMenuController(props);
  const [claimingRewardId, setClaimingRewardId] = useState(null);
  const [showPromoGuide, setShowPromoGuide] = useState(false);

  const allPromotions = useMemo(() => ctrl.cartUtils.promotions || [], [ctrl.cartUtils.promotions]);

  const validTodayPromos = useMemo(() => {
    const nowInChiapasStr = new Date().toLocaleString('en-US', { timeZone: 'America/Mexico_City' });
    const today = new Date(nowInChiapasStr).getDay();

    return allPromotions.filter(p => {
      const rawActive = p.isActive ?? p.is_active ?? p.status;
      if (rawActive !== true && rawActive !== 1 && rawActive !== 'true' && rawActive !== '1') return false;

      const daysRaw = p.validDays || p.valid_days;
      let validDaysAsNumbers = [];
      if (Array.isArray(daysRaw)) {
        validDaysAsNumbers = daysRaw.map(Number);
      } else if (typeof daysRaw === 'string') {
        try { validDaysAsNumbers = JSON.parse(daysRaw).map(Number); } 
        catch (e) { validDaysAsNumbers = daysRaw.replace(/[\[\]]/g, '').split(',').map(n => Number(n.trim())); }
      }
      if (validDaysAsNumbers.length > 0 && !validDaysAsNumbers.includes(today)) return false;
      return true;
    }).map(p => {
      const isTicketDiscount = p.type === 'TICKET_DISCOUNT';

      if (isTicketDiscount) {
        return {
          promo: p,
          colorScheme: {
            badge: 'bg-emerald-600 text-white',
            btn: 'bg-emerald-600 text-white shadow-emerald-500/30 md:hover:bg-emerald-700',
            bannerBg: 'bg-emerald-50/90 dark:bg-emerald-950/40 lya:bg-emerald-50/90 border-emerald-300 dark:border-emerald-800/60 lya:border-emerald-300'
          },
          products: [],
          isCombinable: true,
          isTicketDiscount: true
        };
      }

      const triggerIds = (Array.isArray(p.applyToProducts) && p.applyToProducts.length > 0)
        ? p.applyToProducts.map(id => String(id).toLowerCase())
        : [String(p.productId || p.product_id || '').toLowerCase()];

      const matchingProducts = (ctrl.products || []).filter(prod =>
        triggerIds.includes(String(prod.id).toLowerCase())
      );

      return {
        promo: p,
        colorScheme: getPromoColor(p.id),
        products: matchingProducts,
        isCombinable: matchingProducts.length > 1,
        isTicketDiscount: false
      };
    }).filter(item => item.isTicketDiscount || item.products.length > 0);
  }, [allPromotions, ctrl.products]);

  const activeTicketPromos = useMemo(() => {
    return validTodayPromos
      .filter(item => item.isTicketDiscount)
      .map(item => item.promo)
      .sort((a, b) => Number(a.minTicketAmount || a.min_ticket_amount || 0) - Number(b.minTicketAmount || b.min_ticket_amount || 0));
  }, [validTodayPromos]);

  const clientPhysicalSubtotal = useMemo(() => {
    return ctrl.confirmedPhysicalSubtotal + ctrl.cartUtils.cartPhysicalSubtotal;
  }, [ctrl.confirmedPhysicalSubtotal, ctrl.cartUtils.cartPhysicalSubtotal]);

  const ticketPromoStatus = useMemo(() => {
    if (activeTicketPromos.length === 0) return null;
    const qualifying = [...activeTicketPromos]
      .reverse()
      .find(p => clientPhysicalSubtotal >= Number(p.minTicketAmount || p.min_ticket_amount || 0));
    const nextTarget = activeTicketPromos.find(p => clientPhysicalSubtotal < Number(p.minTicketAmount || p.min_ticket_amount || 0));
    return { qualifying, nextTarget, primary: nextTarget || qualifying || activeTicketPromos[0] };
  }, [activeTicketPromos, clientPhysicalSubtotal]);

  const handleTogglePromoFilter = (promoOrId) => {
    if (!promoOrId) {
      ctrl.setPromoFiltro(null);
      return;
    }
    const targetPromo = typeof promoOrId === 'object'
      ? promoOrId
      : allPromotions.find(p => String(p.id) === String(promoOrId));

    if (!targetPromo || targetPromo.type === 'TICKET_DISCOUNT') return;

    if (ctrl.promoFiltro && String(ctrl.promoFiltro.id) === String(targetPromo.id)) {
      ctrl.setPromoFiltro(null);
    } else {
      ctrl.setPromoFiltro(targetPromo);
    }
  };

  const handleClaimRewardClick = async (product, rewardData) => {
    if (claimingRewardId !== null) return;
    setClaimingRewardId(product.id);
    try {
      await new Promise(resolve => setTimeout(resolve, 250));
      ctrl.cartUtils.claimPromoReward(product, rewardData.promo, rewardData.earnedGhosts);
    } finally {
      setClaimingRewardId(null);
    }
  };

  const handleSelectCustomizableProduct = (prod) => {
    if (prod && hasProductOptions(prod)) {
      ctrl.setSelectedProduct(prod);
    }
  };

  // 1. Pantalla de Carga
  if (ctrl.isLoading) {
    return (
      <div className="fixed inset-0 z-[9999] flex flex-col items-center justify-center bg-gray-50 dark:bg-gray-900 lya:bg-[#FAF6F0] backdrop-blur-md transition-opacity duration-300">
        <div className="relative w-28 h-28 mb-6">
          <div className="absolute inset-0 rounded-full border-[6px] border-gray-200 dark:border-gray-800 lya:border-[#EADCC9]" />
          <div className="absolute inset-0 rounded-full border-[6px] border-orange-500 dark:border-orange-600 lya:border-[#78350F] border-t-transparent animate-spin" />
          <div className="absolute inset-0 m-2 rounded-full overflow-hidden flex items-center justify-center bg-white shadow-inner">
            <img src={logoLya} alt="Logo Lya" className="w-full h-full object-cover animate-pulse" />
          </div>
        </div>
        <h2 className="text-2xl font-black text-gray-900 dark:text-white lya:text-[#3E2723] tracking-tight mb-2 animate-pulse text-center">
          {ctrl.isLoggingOut ? "Cerrando sesión..." : (props.type === 'llevar' ? "Preparando menú para llevar..." : "Preparando tu mesa...")}
        </h2>
        <p className="text-gray-500 dark:text-gray-400 lya:text-[#7A6353] font-medium text-sm flex items-center gap-2 justify-center">
          {ctrl.isLoggingOut ? <Loader2 size={16} className="text-orange-500 dark:text-orange-400 lya:text-[#78350F] animate-spin" /> : <CheckCircle2 size={16} className="text-emerald-500 dark:text-emerald-400" />}
          {ctrl.isLoggingOut ? (props.type === 'llevar' ? "Cerrando orden..." : "Liberando la mesa...") : "Cargando el menú más fresco"}
        </p>
      </div>
    );
  }

  // 2. Pantalla de Pedido Finalizado (Pagado/Cerrado)
  if (ctrl.finalizedStatus && ctrl.showFinalizedOverlay) {
    return (
      <ClientFinalizedOverlay 
        finalizedStatus={ctrl.finalizedStatus}
        type={props.type}
        handleDownloadTicket={ctrl.handleDownloadTicket}
        handleLogout={ctrl.handleLogout}
      />
    );
  }

  // 3. Pantalla de Sesión Expirada
  if (ctrl.sessionExpired) {
    return (
      <div className="h-full w-full flex-1 flex flex-col items-center justify-center bg-gray-50 dark:bg-gray-900 lya:bg-[#FAF6F0] p-6 overflow-hidden">
        <motion.div 
          initial={{ scale: 0.9, opacity: 0, y: 20 }} 
          animate={{ scale: 1, opacity: 1, y: 0 }} 
          transition={{ duration: 0.2, ease: "easeOut" }}
          className="bg-white dark:bg-gray-800 lya:bg-[#F3EBE0] p-8 sm:p-10 rounded-[2.5rem] shadow-[0_20px_50px_-12px_rgba(0,0,0,0.1)] max-w-[400px] w-full flex flex-col items-center border border-gray-100 dark:border-gray-700/50 lya:border-[#EADCC9]"
        >
          <div className="w-20 h-20 bg-orange-50 dark:bg-orange-900/20 lya:bg-[#EADCC9]/50 rounded-full flex items-center justify-center mb-6 shadow-inner text-orange-500 dark:text-orange-400 lya:text-[#78350F]">
            <Clock size={40} />
          </div>
          <h2 className="text-2xl font-black text-gray-900 dark:text-white lya:text-[#3E2723] mb-4 tracking-tight text-center">Sesión Expirada</h2>
          <p className="text-gray-500 dark:text-gray-400 lya:text-[#7A6353] font-medium text-sm mb-8 leading-relaxed text-justify px-2">
            {props.type === 'llevar' ? "Hemos cerrado tu sesión por inactividad temporal ya que no detectamos ninguna orden confirmada o tu cuenta ya fue pagada." : "Hemos cerrado tu sesión por inactividad para liberar la mesa digitalmente."}
          </p>
          <motion.button whileTap={{ scale: 0.95 }} onClick={ctrl.handleLogout} className="w-full py-4 bg-orange-500 dark:bg-orange-600 lya:bg-[#78350F] text-white rounded-2xl font-black shadow-lg">Entendido</motion.button>
        </motion.div>
      </div>
    );
  }

  // 4. Pantalla de Servicio Inactivo
  if (!ctrl.isServiceActive && !ctrl.isConfirmed && !ctrl.isReadOnly && !ctrl.sessionExpired) {
    return <ClientServiceShield />;
  }

  // 5. Pantalla de Pedido Confirmado / Mi Nota
  if (ctrl.isConfirmed && !ctrl.isReadOnly) {
    return (
      <>
        <ClientOrderSuccess 
          cart={ctrl.confirmedSnapshot.items} 
          totalCart={ctrl.confirmedSnapshot.total} 
          clientData={props.clientData} 
          type={props.type} 
          tableId={props.tableNumber || props.tableId} 
          products={ctrl.products} 
          categories={ctrl.categories} 
          getCategoryName={ctrl.getCategoryName} 
          isOrderPaid={ctrl.isOrderPaid} 
          onReset={() => { if (!ctrl.isOrderPaid) ctrl.setIsConfirmed(false); }} 
          onOpenSettings={() => ctrl.setShowSettings(true)}
          isQrActive={ctrl.isServiceActive} 
          onLogoutClick={() => ctrl.setShowLogoutConfirm(true)}
        />

        <AnimatePresence>
          {ctrl.showSettings && (
            <ClientSettingsModal 
              themeIndex={ctrl.themeIndex} 
              sizeIndex={ctrl.sizeIndex} 
              cycleTheme={ctrl.cycleTheme} 
              cycleSize={ctrl.cycleSize} 
              onClose={() => ctrl.setShowSettings(false)} 
              showLogout={ctrl.confirmedSnapshot.items.length === 0 || ctrl.isOrderPaid} 
              onLogout={() => { ctrl.setShowSettings(false); ctrl.setShowLogoutConfirm(true); }} 
              onLogoutClick={() => { ctrl.setShowSettings(false); ctrl.setShowLogoutConfirm(true); }} 
            />
          )}
        </AnimatePresence>
        <AnimatePresence>{ctrl.showLogoutConfirm && <ClientLogoutModal isOpen={ctrl.showLogoutConfirm} show={ctrl.showLogoutConfirm} onClose={() => ctrl.setShowLogoutConfirm(false)} onLogout={ctrl.handleLogout} onConfirm={ctrl.handleLogout} />}</AnimatePresence>
      </>
    );
  }

  const rewardModalData = ctrl.cartUtils.pendingPromoReward;
  const hasNoteToView = ctrl.confirmedSnapshot.items.length > 0 || (ctrl.transferredItems && ctrl.transferredItems.length > 0);
  const hasConfirmedBalance = ctrl.confirmedItemsCount > 0;
  const newCartNetTotal = ctrl.cartUtils.totalCart;
  const projectedGrandTotal = Math.max(0, ctrl.confirmedTotal + newCartNetTotal);

  const activeFilterColorScheme = ctrl.promoFiltro ? getPromoColor(ctrl.promoFiltro.id) : null;
  const isFilteredPromoCombinable = ctrl.promoFiltro && Array.isArray(ctrl.promoFiltro.applyToProducts) && ctrl.promoFiltro.applyToProducts.length > 1;

  // 6. Vista Principal del Menú
  return (
    <div className="h-full w-full flex-1 flex flex-col overflow-hidden bg-gray-50 dark:bg-gray-900 lya:bg-[#FAF6F0] relative">
      <AnimatePresence>
        {ctrl.notification && (
          <div className="fixed top-8 left-0 right-0 z-[10050] flex justify-center pointer-events-none px-4">
            <motion.div
              initial={{ opacity: 0, y: -50, scale: 0.9 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, scale: 0.9, y: -20 }}
              transition={{ duration: 0.2, ease: "easeOut" }}
              className={clsx(
                "bg-white/95 dark:bg-gray-900/95 lya:bg-[#F3EBE0]/95 backdrop-blur-xl px-6 py-4 rounded-full shadow-[0_20px_40px_-15px_rgba(0,0,0,0.25)] flex items-center justify-center gap-3 font-bold border pointer-events-auto max-w-md w-full sm:w-auto text-center text-gray-800 dark:text-white lya:text-[#3E2723]",
                ctrl.notification.type === 'success'
                  ? "border-emerald-200/50 dark:border-emerald-900/30 lya:border-emerald-300/50"
                  : ctrl.notification.type === 'info'
                    ? "border-orange-200/60 dark:border-orange-900/40 lya:border-[#D9C4A9]"
                    : "border-amber-200/50 dark:border-amber-900/30 lya:border-amber-400/50"
              )}
            >
              <div className={clsx(
                "p-1.5 rounded-full shrink-0",
                ctrl.notification.type === 'success'
                  ? "bg-emerald-100 dark:bg-emerald-500/20 text-emerald-600"
                  : ctrl.notification.type === 'info'
                    ? "bg-orange-100 dark:bg-orange-500/20 text-orange-600 lya:text-[#78350F]"
                    : "bg-amber-100 dark:bg-amber-500/20 text-amber-600"
              )}>
                {ctrl.notification.type === 'success' ? (
                  <CheckCircle2 size={16} />
                ) : ctrl.notification.type === 'info' ? (
                  <Gift size={16} />
                ) : (
                  <AlertTriangle size={16} />
                )}
              </div>
              <span className="text-sm tracking-wide text-center leading-snug">{ctrl.notification.msg}</span>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      <ClientHeader 
        displayName={ctrl.displayName}
        displayPhone={ctrl.displayPhone}
        type={props.type}
        tableId={props.tableNumber || props.tableId}
        categories={ctrl.categories}
        activeCategory={ctrl.promoFiltro ? 'todas' : ctrl.activeCategory}
        setActiveCategory={ctrl.setActiveCategory}
        setShowSettings={ctrl.setShowSettings}
      />

      <div className="flex-1 overflow-y-auto px-6 py-4 pb-36 custom-scrollbar">
        
        {/* ✨ BOTÓN PÍLDORA HOMOLOGADO CON EL POS: ¿CÓMO FUNCIONAN LAS PROMOS? */}
        <div className="mb-3.5 flex items-center justify-center sm:justify-start">
          <motion.button
            type="button"
            whileTap={{ scale: 0.96 }}
            onClick={() => setShowPromoGuide(true)}
            className="w-full sm:w-auto px-4 py-3 bg-orange-50 dark:bg-orange-950/30 lya:bg-[#F3EBE0] text-orange-600 dark:text-orange-400 lya:text-[#78350F] border border-orange-200/80 dark:border-orange-800/40 lya:border-[#D9C4A9] rounded-[1.25rem] flex items-center justify-center gap-2.5 font-black text-xs sm:text-sm leading-normal md:hover:bg-orange-100 dark:md:hover:bg-orange-900/40 lya:md:hover:bg-[#EADCC9] transition-all shadow-sm outline-none select-none touch-manipulation"
            title="Guía de promociones, reglas por cuenta y productos combinables"
          >
            <Sparkles size={17} className="shrink-0" />
            <span>¿Cómo funcionan las promos?</span>
            {validTodayPromos.length > 0 && (
              <span className="px-2 py-0.5 text-[11px] rounded-full bg-orange-500 dark:bg-orange-500 lya:bg-[#78350F] text-white font-black leading-none flex items-center justify-center shrink-0">
                {validTodayPromos.length}
              </span>
            )}
          </motion.button>
        </div>

        {/* ✨ CINTILLO INTELIGENTE DE DESCUENTO POR TICKET ACTIVO HOY */}
        {ticketPromoStatus && !ctrl.promoFiltro && (
          <div className="mb-4">
            <div
              onClick={() => setShowPromoGuide(true)}
              className="p-3.5 rounded-2xl bg-emerald-50/90 dark:bg-emerald-950/35 lya:bg-emerald-50/90 border border-emerald-200 dark:border-emerald-800/60 lya:border-emerald-300 flex flex-col gap-1.5 shadow-sm cursor-pointer active:scale-[0.99] transition-transform"
            >
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="flex items-center gap-1.5">
                  <span className="px-2.5 py-0.5 rounded-full bg-emerald-600 text-white text-[10px] font-black uppercase tracking-wider flex items-center gap-1 shadow-sm">
                    <Receipt size={11} strokeWidth={2.5} />
                    {getShortPromoLabel(ticketPromoStatus.primary)}
                  </span>
                  <span className="text-xs font-black text-gray-900 dark:text-white lya:text-[#3E2723]">
                    {ticketPromoStatus.primary.name || 'Descuento en tu Ticket'}
                  </span>
                </div>

                {ticketPromoStatus.qualifying ? (
                  <span className="px-2 py-0.5 rounded-lg bg-emerald-600/15 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 text-[10px] font-black border border-emerald-500/30">
                    🎉 ¡Descuento activado!
                  </span>
                ) : (
                  <span className="px-2 py-0.5 rounded-lg bg-white/90 dark:bg-gray-900/70 lya:bg-[#FAF6F0] text-emerald-700 dark:text-emerald-300 text-[10px] font-black border border-emerald-200 dark:border-emerald-800/50">
                    Te faltan ${Math.max(0, Number(ticketPromoStatus.primary.minTicketAmount || ticketPromoStatus.primary.min_ticket_amount || 0) - clientPhysicalSubtotal).toFixed(2)}
                  </span>
                )}
              </div>

              <p className="text-[11px] font-bold text-gray-600 dark:text-gray-300 lya:text-[#5D4037] text-justify leading-relaxed">
                {getPromoRuleDescription(ticketPromoStatus.primary)}
              </p>
            </div>
          </div>
        )}

        {/* ✨ CINTILLO DE FILTRO DE PROMOCIÓN ACTIVO */}
        {ctrl.promoFiltro && activeFilterColorScheme && (
          <motion.div
            key={`client-banner-${ctrl.promoFiltro.id}`}
            initial={{ opacity: 0, y: -8, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={{ duration: 0.18, ease: "easeOut" }}
            className="mb-4"
          >
            <div className={`p-3.5 rounded-[1.5rem] border-2 flex flex-col gap-2.5 shadow-sm ${activeFilterColorScheme.bannerBg}`}>
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className={`px-2.5 py-1 rounded-full text-[11px] font-black uppercase tracking-wider flex items-center gap-1 shrink-0 shadow-sm ${activeFilterColorScheme.badge}`}>
                    {isFilteredPromoCombinable ? <Layers size={12} strokeWidth={2.5} /> : <Tag size={12} strokeWidth={2.5} />}
                    {getShortPromoLabel(ctrl.promoFiltro)}
                  </span>
                  <h4 className="text-xs sm:text-sm font-black text-gray-900 dark:text-white lya:text-[#3E2723]">
                    {ctrl.promoFiltro.name || 'Promoción Activa'}
                  </h4>
                  <span className="text-[9px] font-black uppercase tracking-widest px-2 py-0.5 rounded-md bg-white/80 dark:bg-gray-900/60 lya:bg-[#FAF6F0] text-gray-700 dark:text-gray-200 lya:text-[#3E2723] border border-black/5">
                    {isFilteredPromoCombinable ? '🔗 Combinable en tu cuenta' : '🎯 Individual'}
                  </span>
                </div>

                <button
                  type="button"
                  onClick={() => ctrl.setPromoFiltro(null)}
                  className="px-2.5 py-1.5 rounded-xl bg-white dark:bg-gray-800 lya:bg-[#FAF6F0] text-gray-700 dark:text-gray-200 lya:text-[#3E2723] text-[11px] font-black border border-gray-200 dark:border-gray-700 lya:border-[#D9C4A9] active:scale-95 flex items-center gap-1 shrink-0 shadow-sm transition-all touch-manipulation"
                >
                  <X size={13} strokeWidth={2.5} />
                  Ver todo
                </button>
              </div>

              <p className="text-[11px] font-bold text-gray-600 dark:text-gray-300 lya:text-[#5D4037] leading-relaxed text-justify">
                {isFilteredPromoCombinable
                  ? 'Todos estos productos tienen el mismo color de etiqueta: puedes mezclarlos dentro de tu misma cuenta para armar tu promoción.'
                  : getPromoRuleDescription(ctrl.promoFiltro)}
              </p>
            </div>
          </motion.div>
        )}

        {/* ✨ LISTADO DE PRODUCTOS CON KEY DINÁMICA Y ANIMACIÓN FLUIDA */}
        {ctrl.visibleProducts.length === 0 ? (
          <div className="text-center py-12 text-gray-400 dark:text-gray-500 lya:text-[#7A6353] font-medium text-sm">
            No se encontraron productos en esta categoría.
          </div>
        ) : (
          <div
            key={`client-grid-${ctrl.activeCategory}-${ctrl.promoFiltro?.id || 'all'}`}
            className="space-y-4"
          >
            {ctrl.visibleProducts.map((product, idx) => (
              <ClientProductCard 
                key={product.id}
                index={idx}
                product={product}
                cart={ctrl.cartUtils.cart}
                getCategoryName={ctrl.getCategoryName}
                addingToCartId={ctrl.addingToCartId}
                triggerNotification={ctrl.triggerNotification}
                setSelectedProduct={handleSelectCustomizableProduct}
                handleAddDirectly={ctrl.handleAddDirectly}
                getPromoBadge={ctrl.cartUtils.getPromoBadge}
                activePromotions={allPromotions}
                onPromoClick={handleTogglePromoFilter}
                isPromoFiltered={!!ctrl.promoFiltro}
              />
            ))}
          </div>
        )}
      </div>

      {/* 🔥 Botón "Mi Nota" con el monto ya confirmado */}
      <AnimatePresence>
        {hasNoteToView && !ctrl.showCheckout && !ctrl.selectedProduct && (
          <motion.div 
            initial={{ scale: 0 }} 
            animate={{ scale: 1 }} 
            exit={{ scale: 0 }} 
            transition={{ duration: 0.2, ease: "easeOut" }}
            className={clsx("fixed right-6 z-30 max-w-md mx-auto flex justify-end pointer-events-none", ctrl.cartUtils.cart.length > 0 ? "bottom-28" : "bottom-6")} 
            style={{ width: 'calc(100% - 3rem)' }}
          >
            <motion.button
              whileTap={{ scale: 0.95 }}
              onClick={() => ctrl.setIsConfirmed(true)}
              className="pointer-events-auto flex items-center gap-2 px-5 py-3.5 rounded-full bg-white dark:bg-gray-800 lya:bg-[#F3EBE0] shadow-md border border-gray-200 dark:border-gray-700 lya:border-[#EADCC9] text-gray-800 dark:text-white lya:text-[#3E2723] font-black text-sm md:hover:scale-105 outline-none select-none touch-manipulation"
            >
              <ReceiptText size={20} className="text-orange-500 dark:text-orange-400 lya:text-[#78350F]" />
              <span>Mi Nota</span>
              {hasConfirmedBalance && (
                <span className="px-2 py-0.5 rounded-full bg-orange-100 dark:bg-orange-900/40 lya:bg-[#EADCC9] text-orange-700 dark:text-orange-300 lya:text-[#78350F] text-xs font-black">
                  ${ctrl.confirmedTotal.toFixed(2)}
                </span>
              )}
            </motion.button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* 🔥 Barra inferior "Revisar Pedido" con desglose de Nota + Nuevo = Total */}
      <AnimatePresence>
        {ctrl.cartUtils.cart.length > 0 && !ctrl.showCheckout && !ctrl.selectedProduct && (
          <motion.div 
            initial={{ y: 50, opacity: 0 }} 
            animate={{ y: 0, opacity: 1 }} 
            exit={{ y: 50, opacity: 0 }} 
            transition={{ duration: 0.2, ease: "easeOut" }}
            className="fixed bottom-6 left-0 right-0 px-6 z-40 max-w-md mx-auto"
          >
            <motion.button 
              whileTap={{ scale: 0.98 }} 
              disabled={ctrl.isSubmitting}
              onClick={() => ctrl.setShowCheckout(true)} 
              className={`w-full bg-gray-900 dark:bg-white lya:bg-[#78350F] text-white dark:text-gray-900 lya:text-white py-3.5 px-5 rounded-[2rem] flex items-center justify-between shadow-xl font-bold md:hover:bg-gray-800 dark:md:hover:bg-gray-100 lya:md:hover:bg-[#5C240A] transition-colors outline-none select-none touch-manipulation ${ctrl.isSubmitting ? 'opacity-70 cursor-not-allowed' : ''}`}
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-8 h-8 rounded-full bg-white/20 dark:bg-black/10 lya:bg-white/20 flex items-center justify-center font-black text-sm shrink-0">
                  {ctrl.cartUtils.totalItems}
                </div>
                <div className="text-left min-w-0">
                  <span className="text-base font-black block leading-tight">Revisar Pedido</span>
                  {hasConfirmedBalance && (
                    <span className="text-[10.5px] font-bold opacity-85 block truncate mt-0.5">
                      Nota: ${ctrl.confirmedTotal.toFixed(2)} + Nuevo: ${ctrl.cartUtils.cartPhysicalSubtotal.toFixed(2)}
                    </span>
                  )}
                </div>
              </div>

              {ctrl.addingToCartId !== null || ctrl.isSubmitting ? (
                <Loader2 size={24} className="animate-spin shrink-0" />
              ) : hasConfirmedBalance ? (
                <div className="text-right shrink-0 pl-2">
                  <span className="text-[9px] uppercase font-black tracking-wider opacity-80 block leading-none mb-0.5">
                    Total con nuevo
                  </span>
                  <span className="font-black text-xl leading-none">
                    ${projectedGrandTotal.toFixed(2)}
                  </span>
                </div>
              ) : (
                <span className="font-black text-xl shrink-0">
                  ${Math.max(0, newCartNetTotal).toFixed(2)}
                </span>
              )}
            </motion.button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ✨ MODAL GUÍA DE PROMOCIONES, REGLAS POR CUENTA Y RUPTURA PARA CLIENTES (HOMOLOGADO) */}
      <AnimatePresence>
        {showPromoGuide && (
          <div className="fixed inset-0 z-[10000] flex items-center justify-center p-3 sm:p-6 bg-black/60 dark:bg-black/80 backdrop-blur-sm">
            <motion.div
              initial={{ opacity: 0, scale: 0.94, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.94, y: 20 }}
              transition={{ duration: 0.2, ease: "easeOut" }}
              className="bg-white dark:bg-gray-900 lya:bg-[#FAF6F0] max-w-xl w-full max-h-[90dvh] rounded-[2rem] sm:rounded-[2.5rem] shadow-2xl p-5 sm:p-7 flex flex-col border border-gray-100 dark:border-gray-800 lya:border-[#EADCC9] overflow-hidden"
            >
              <div className="flex items-start justify-between gap-3 pb-4 border-b border-gray-100 dark:border-gray-800 lya:border-[#EADCC9] shrink-0">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="h-11 w-11 sm:h-12 sm:w-12 rounded-2xl bg-orange-100 dark:bg-orange-900/30 lya:bg-[#EADCC9] text-orange-500 lya:text-[#78350F] flex items-center justify-center shrink-0">
                    <Sparkles size={22} strokeWidth={2.5} />
                  </div>
                  <div className="text-left min-w-0">
                    <h3 className="text-base sm:text-xl font-black text-gray-900 dark:text-white lya:text-[#3E2723] tracking-tight leading-snug">
                      ¿Cómo funcionan las Promociones?
                    </h3>
                    <p className="text-xs font-bold text-gray-500 dark:text-gray-400 lya:text-[#7A6353] leading-snug">
                      Guía de colores, reglas por cuenta y cuándo se rompe una promoción
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setShowPromoGuide(false)}
                  className="p-2.5 rounded-2xl bg-gray-100 dark:bg-gray-800 lya:bg-[#F3EBE0] text-gray-500 dark:text-gray-400 lya:text-[#7A6353] md:hover:bg-gray-200 dark:md:hover:bg-gray-700 lya:md:hover:bg-[#EADCC9] transition-colors outline-none shrink-0"
                >
                  <X size={18} />
                </button>
              </div>

              <div className="flex-1 overflow-y-auto custom-scrollbar pr-1.5 my-4 pb-2 space-y-5 text-left">
                {/* 1. Los 4 pilares básicos */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="p-3.5 sm:p-4 rounded-2xl bg-gray-50 dark:bg-gray-800/70 lya:bg-[#F3EBE0] border border-gray-100 dark:border-gray-800 lya:border-[#EADCC9] flex flex-col">
                    <div className="flex items-center gap-2 font-black text-xs text-gray-900 dark:text-white lya:text-[#3E2723] mb-1.5">
                      <span className="w-6 h-6 rounded-lg bg-rose-500 text-white flex items-center justify-center text-[11px] shrink-0">1</span>
                      <span>Mismo Color = Combinables</span>
                    </div>
                    <p className="text-[11px] font-bold text-gray-600 dark:text-gray-300 lya:text-[#5D4037] leading-relaxed text-justify">
                      Si varios productos tienen una etiqueta del <strong>mismo color</strong> y la misma promo, puedes <strong>combinarlos entre sí</strong> (incluso si son productos distintos) para completar la promoción.
                    </p>
                  </div>

                  <div className="p-3.5 sm:p-4 rounded-2xl bg-gray-50 dark:bg-gray-800/70 lya:bg-[#F3EBE0] border border-gray-100 dark:border-gray-800 lya:border-[#EADCC9] flex flex-col">
                    <div className="flex items-center gap-2 font-black text-xs text-gray-900 dark:text-white lya:text-[#3E2723] mb-1.5">
                      <span className="w-6 h-6 rounded-lg bg-blue-500 text-white flex items-center justify-center text-[11px] shrink-0">2</span>
                      <span>Toca la Etiqueta para Filtrar</span>
                    </div>
                    <p className="text-[11px] font-bold text-gray-600 dark:text-gray-300 lya:text-[#5D4037] leading-relaxed text-justify">
                      Al tocar directamente la <strong>insignia de color</strong> de cualquier producto en el menú, se filtrarán automáticamente todos los productos con los que puedes combinarlo.
                    </p>
                  </div>

                  <div className="p-3.5 sm:p-4 rounded-2xl bg-gray-50 dark:bg-gray-800/70 lya:bg-[#F3EBE0] border border-gray-100 dark:border-gray-800 lya:border-[#EADCC9] flex flex-col">
                    <div className="flex items-center gap-2 font-black text-xs text-gray-900 dark:text-white lya:text-[#3E2723] mb-1.5">
                      <span className="w-6 h-6 rounded-lg bg-violet-500 text-white flex items-center justify-center text-[11px] shrink-0">3</span>
                      <span>Estrictamente por Cuenta y Pedido</span>
                    </div>
                    <p className="text-[11px] font-bold text-gray-600 dark:text-gray-300 lya:text-[#5D4037] leading-relaxed text-justify">
                      Las promociones de productos (2x1, 3x2, Combos o Regalos) se calculan <strong>únicamente dentro de tu misma cuenta y en el mismo pedido</strong> antes de confirmarlo. Cuentas separadas no se suman entre sí.
                    </p>
                  </div>

                  <div className="p-3.5 sm:p-4 rounded-2xl bg-gray-50 dark:bg-gray-800/70 lya:bg-[#F3EBE0] border border-gray-100 dark:border-gray-800 lya:border-[#EADCC9] flex flex-col">
                    <div className="flex items-center gap-2 font-black text-xs text-gray-900 dark:text-white lya:text-[#3E2723] mb-1.5">
                      <span className="w-6 h-6 rounded-lg bg-emerald-600 text-white flex items-center justify-center text-[11px] shrink-0">4</span>
                      <span>Descuento por Ticket / Cuenta</span>
                    </div>
                    <p className="text-[11px] font-bold text-gray-600 dark:text-gray-300 lya:text-[#5D4037] leading-relaxed text-justify">
                      Cuando hay una promo por <strong>monto mínimo en tu ticket</strong>, suma cualquier producto del menú dentro de tu misma cuenta y al llegar a la meta recibirás el descuento automáticamente.
                    </p>
                  </div>
                </div>

                {/* ✨ 2. BLOQUE IMPORTANTE: UNIÓN DE CUENTAS Y CUÁNDO SE ROMPE UNA PROMO */}
                <div className="p-4 sm:p-5 rounded-2xl bg-amber-50/85 dark:bg-amber-950/30 lya:bg-[#F3EBE0] border-2 border-amber-200 dark:border-amber-800/50 lya:border-[#D9C4A9] space-y-3">
                  <div className="flex items-center gap-2.5 text-amber-700 dark:text-amber-400 lya:text-[#78350F] font-black text-xs sm:text-sm">
                    <ShieldAlert size={18} strokeWidth={2.5} className="shrink-0" />
                    <span>Importante: Unión de Cuentas y ¿Cuándo se rompe una Promo?</span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-[11px] font-bold text-gray-700 dark:text-gray-200 lya:text-[#5D4037] leading-relaxed">
                    <div className="p-3 rounded-xl bg-white/90 dark:bg-gray-900/60 lya:bg-[#FAF6F0] border border-amber-200/60 dark:border-amber-800/40 lya:border-[#EADCC9] flex flex-col">
                      <p className="font-black text-amber-700 dark:text-amber-400 lya:text-[#78350F] mb-1">
                        🚫 Unir cuentas NO desbloquea promos de productos
                      </p>
                      <p className="text-justify leading-relaxed">
                        Si dos cuentas separadas pidieron productos por su lado y después piden en caja <strong>unir sus cuentas</strong>, no se desbloquearán promos como 2x1, 3x2, Combos o Regalos. Además, si una cuenta que se va a unir <strong>ya tenía una promo aplicada, esta se romperá</strong> y pasará a precio normal.
                      </p>
                    </div>

                    <div className="p-3 rounded-xl bg-white/90 dark:bg-gray-900/60 lya:bg-[#FAF6F0] border border-emerald-200/70 dark:border-emerald-800/40 lya:border-emerald-300/60 flex flex-col">
                      <p className="font-black text-emerald-700 dark:text-emerald-400 mb-1">
                        ✅ Única excepción al unir: Descuento por Ticket
                      </p>
                      <p className="text-justify leading-relaxed">
                        La <strong>única promoción que sí se activa o actualiza al unir cuentas</strong> (o al pasar productos a una misma cuenta) es la de <strong>Descuento por Ticket</strong>, ya que evalúa el total acumulado en dinero de la cuenta final.
                      </p>
                    </div>

                    <div className="p-3 rounded-xl bg-white/90 dark:bg-gray-900/60 lya:bg-[#FAF6F0] border border-amber-200/60 dark:border-amber-800/40 lya:border-[#EADCC9] flex flex-col">
                      <p className="font-black text-rose-600 dark:text-rose-400 mb-1">
                        🔄 Mover un producto individual a otra cuenta
                      </p>
                      <p className="text-justify leading-relaxed">
                        Si se traslada un producto con beneficio a otra cuenta, <strong>pierde la promo y se cobra a precio normal</strong>. Y si se mueve el producto base que sostenía una promo, el regalo o descuento en la cuenta original también perderá el beneficio.
                      </p>
                    </div>

                    <div className="p-3 rounded-xl bg-white/90 dark:bg-gray-900/60 lya:bg-[#FAF6F0] border border-amber-200/60 dark:border-amber-800/40 lya:border-[#EADCC9] flex flex-col">
                      <p className="font-black text-rose-600 dark:text-rose-400 mb-1">
                        🗑️ Quitar, cancelar o falta de stock
                      </p>
                      <p className="text-justify leading-relaxed">
                        Si restas o eliminas del carrito (o se cancela en cocina) uno de los artículos base que activaban una promoción, <strong>el descuento o regalo se anula automáticamente</strong>. Igual ocurre si un producto se agota antes de confirmar.
                      </p>
                    </div>
                  </div>
                </div>

                {/* 3. Promociones activas hoy */}
                <div>
                  <h4 className="text-xs font-black uppercase tracking-wider text-gray-400 dark:text-gray-500 lya:text-[#7A6353] mb-3 flex items-center gap-2">
                    <Tag size={14} />
                    Promociones Activas Hoy ({validTodayPromos.length})
                  </h4>

                  {validTodayPromos.length === 0 ? (
                    <div className="p-5 rounded-2xl bg-gray-50 dark:bg-gray-800/40 lya:bg-[#F3EBE0]/60 text-center border border-dashed border-gray-200 dark:border-gray-700 lya:border-[#D9C4A9]">
                      <p className="text-xs sm:text-sm font-black text-gray-600 dark:text-gray-300 lya:text-[#3E2723]">
                        No hay promociones activas en este momento
                      </p>
                      <p className="text-[11px] font-bold text-gray-400 dark:text-gray-500 lya:text-[#7A6353] mt-1">
                        Cuando se activen promociones para el día de hoy, aparecerán listadas aquí con su color correspondiente.
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {validTodayPromos.map(({ promo, colorScheme, products, isCombinable, isTicketDiscount }) => {
                        const minAmount = Number(promo.minTicketAmount || promo.min_ticket_amount || 0);

                        return (
                          <div
                            key={promo.id}
                            className={`p-3.5 sm:p-4 rounded-2xl border-2 transition-all ${colorScheme.bannerBg}`}
                          >
                            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 mb-2">
                              <div className="flex items-center gap-2 flex-wrap">
                                <span className={`px-2.5 py-0.5 rounded-full text-[10px] sm:text-xs font-black uppercase tracking-wider flex items-center gap-1 shadow-sm ${colorScheme.badge}`}>
                                  {isTicketDiscount ? <Receipt size={11} strokeWidth={2.5} /> : isCombinable ? <Layers size={11} strokeWidth={3} /> : <Tag size={11} strokeWidth={3} />}
                                  {getShortPromoLabel(promo)}
                                </span>
                                <span className="font-black text-xs sm:text-sm text-gray-900 dark:text-white lya:text-[#3E2723]">
                                  {promo.name}
                                </span>
                              </div>

                              {isTicketDiscount ? (
                                <span className="self-start sm:self-center px-2 py-0.5 rounded-md bg-white/90 dark:bg-gray-900/70 lya:bg-[#FAF6F0] text-emerald-700 dark:text-emerald-300 text-[10px] font-black uppercase tracking-wider border border-emerald-500/20 shrink-0">
                                  🧾 Mín. ${minAmount.toFixed(2)}
                                </span>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => {
                                    ctrl.setPromoFiltro(promo);
                                    setShowPromoGuide(false);
                                  }}
                                  className={`px-3 py-1.5 rounded-xl text-[11px] font-black flex items-center justify-center gap-1.5 shadow-sm active:scale-95 shrink-0 ${colorScheme.btn}`}
                                >
                                  <Filter size={12} strokeWidth={2.5} />
                                  Ver en el menú
                                </button>
                              )}
                            </div>

                            <p className="text-[11px] sm:text-xs font-bold text-gray-700 dark:text-gray-200 lya:text-[#5D4037] mb-2.5 leading-relaxed text-justify">
                              {getPromoRuleDescription(promo)}
                            </p>

                            {isTicketDiscount ? (
                              <div className="flex flex-wrap gap-1">
                                <span className="px-2.5 py-1 rounded-lg bg-white/85 dark:bg-gray-900/75 lya:bg-[#FAF6F0] text-emerald-700 dark:text-emerald-300 text-[10px] sm:text-[11px] font-black border border-emerald-500/20">
                                  ✨ Participan todos los productos del menú dentro de tu misma cuenta
                                </span>
                              </div>
                            ) : (
                              <div className="flex flex-wrap gap-1.5">
                                {products.map(prod => (
                                  <span
                                    key={prod.id}
                                    className="px-2.5 py-0.5 rounded-lg bg-white/80 dark:bg-gray-900/70 lya:bg-[#FAF6F0] text-gray-800 dark:text-gray-200 lya:text-[#3E2723] text-[10px] sm:text-[11px] font-bold border border-black/5 dark:border-white/10"
                                  >
                                    {prod.nombre || prod.name}
                                  </span>
                                ))}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>

              <button
                type="button"
                onClick={() => setShowPromoGuide(false)}
                className="w-full py-3.5 bg-gray-900 dark:bg-white lya:bg-[#78350F] text-white dark:text-gray-900 lya:text-white font-black rounded-2xl transition-colors outline-none shrink-0 touch-manipulation"
              >
                Entendido
              </button>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {ctrl.selectedProduct && hasProductOptions(ctrl.selectedProduct) && (
          <ClientProductModal 
            product={ctrl.selectedProduct} 
            cart={ctrl.cartUtils.cart} 
            getPromoBadge={ctrl.cartUtils.getPromoBadge}
            onClose={() => ctrl.setSelectedProduct(null)} 
            onConfirm={async (customizations) => await ctrl.handleAddDirectly(ctrl.selectedProduct, customizations)} 
          />
        )}
      </AnimatePresence>

      <AnimatePresence>
        {ctrl.showCheckout && (
          <ClientCheckoutModal 
            cart={ctrl.cartUtils.cart} 
            totalCart={ctrl.cartUtils.totalCart} 
            cartPhysicalSubtotal={ctrl.cartUtils.cartPhysicalSubtotal}
            confirmedTotal={ctrl.confirmedTotal}
            confirmedItemsCount={ctrl.confirmedItemsCount}
            isSubmitting={ctrl.isSubmitting} 
            onClose={() => ctrl.setShowCheckout(false)} 
            onConfirmOrder={ctrl.handleConfirmOrder} 
            removeFromCart={ctrl.cartUtils.removeFromCart} 
            incrementInCart={ctrl.cartUtils.incrementInCart} 
            deleteLine={ctrl.cartUtils.deleteLine} 
            promoWarning={ctrl.cartUtils.promoWarning}
            confirmPromoRupture={ctrl.cartUtils.confirmPromoRupture} 
            cancelPromoRupture={ctrl.cartUtils.cancelPromoRupture} 
          />
        )}
      </AnimatePresence>

      {/* MODAL NEO-BENTO: SELECCIÓN DE RECOMPENSA (BOGO y NxM de Piscina) */}
      <AnimatePresence>
        {rewardModalData && (
          <div className="fixed inset-0 z-[10000] flex items-center justify-center p-4 bg-black/60 dark:bg-black/80 backdrop-blur-sm">
            <motion.div
              initial={{ opacity: 0, scale: 0.92, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.92, y: 20 }}
              transition={{ duration: 0.2, ease: "easeOut" }}
              className="bg-white dark:bg-gray-900 lya:bg-[#FAF6F0] max-w-md w-full rounded-[2.5rem] shadow-2xl p-6 flex flex-col border border-gray-100 dark:border-gray-800 lya:border-[#EADCC9] relative overflow-hidden"
            >
              <div className="flex items-center gap-4 mb-5">
                <div className="h-14 w-14 bg-emerald-100 dark:bg-emerald-900/30 text-emerald-500 rounded-[1.25rem] flex items-center justify-center shrink-0 shadow-inner">
                  <Gift size={28} strokeWidth={2.5} />
                </div>
                <div>
                  <h3 className="text-xl font-black text-gray-900 dark:text-white lya:text-[#3E2723] tracking-tight">
                    ¡Promoción Desbloqueada!
                  </h3>
                  <p className="text-xs sm:text-sm font-bold text-gray-500 dark:text-gray-400 lya:text-[#7A6353]">
                    {rewardModalData.discountValue === 0 || rewardModalData.discountValue === undefined
                      ? 'Elige tu producto GRATIS (Base)'
                      : `Elige tu recompensa por $${Number(rewardModalData.discountValue).toFixed(2)}`}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 max-h-[45vh] overflow-y-auto custom-scrollbar pr-1 mb-5">
                {ctrl.products
                  .filter(p => {
                    const isMatch = rewardModalData.poolProductIds?.some(
                      promoId => String(promoId).toLowerCase() === String(p.id).toLowerCase()
                    );
                    const hasStock = !p.controlarStock || p.stock > 0;
                    return isMatch && hasStock && !p.isAgotado;
                  })
                  .map(p => {
                    const pName = p.nombre || p.name || 'Producto';
                    const pImage = p.imagen || p.imageUrl || p.image || null;
                    const isFree = rewardModalData.discountValue === 0 || rewardModalData.discountValue === undefined;
                    const isClaimingThis = claimingRewardId === p.id;

                    return (
                      <motion.button
                        key={p.id}
                        whileTap={claimingRewardId === null ? { scale: 0.95 } : {}}
                        disabled={claimingRewardId !== null}
                        onClick={() => handleClaimRewardClick(p, rewardModalData)}
                        className="flex flex-col items-center justify-between p-3.5 bg-gray-50 dark:bg-gray-800 lya:bg-[#F3EBE0] rounded-[1.5rem] border border-gray-200 dark:border-gray-700 lya:border-[#EADCC9] md:hover:border-emerald-400 dark:md:hover:border-emerald-500 transition-all outline-none group relative overflow-hidden touch-manipulation"
                      >
                        {pImage ? (
                          <img
                            src={pImage}
                            alt={pName}
                            className="w-16 h-16 rounded-full object-cover mb-2.5 border border-gray-200 dark:border-gray-700 shadow-sm"
                          />
                        ) : (
                          <div className="w-16 h-16 rounded-full bg-gray-200 dark:bg-gray-700 lya:bg-[#EADCC9] mb-2.5 flex items-center justify-center shadow-sm">
                            <Gift size={24} className="text-gray-400 dark:text-gray-500 lya:text-[#7A6353]" />
                          </div>
                        )}

                        <span className="text-xs font-black text-gray-800 dark:text-white lya:text-[#3E2723] text-center line-clamp-2 w-full leading-tight">
                          {pName}
                        </span>

                        <span className="mt-2 inline-flex items-center justify-center gap-1 px-2.5 py-1 rounded-full bg-emerald-500/10 dark:bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 text-[10px] font-black uppercase tracking-wider">
                          {isClaimingThis ? (
                            <>
                              <Loader2 size={12} className="animate-spin" />
                              <span>Añadiendo...</span>
                            </>
                          ) : (
                            <span>{isFree ? 'Elegir GRATIS' : `Por $${Number(rewardModalData.discountValue).toFixed(2)}`}</span>
                          )}
                        </span>
                      </motion.button>
                    );
                  })}
              </div>

              <motion.button
                whileTap={{ scale: 0.97 }}
                disabled={claimingRewardId !== null}
                onClick={() => ctrl.cartUtils.setPendingPromoReward(null)}
                className="w-full py-3.5 bg-gray-100 dark:bg-gray-800 lya:bg-[#EADCC9] text-gray-600 dark:text-gray-300 lya:text-[#7A6353] font-black rounded-2xl md:hover:bg-gray-200 dark:md:hover:bg-gray-700 transition-colors outline-none touch-manipulation"
              >
                No, gracias
              </motion.button>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {ctrl.showSettings && (
          <ClientSettingsModal 
            themeIndex={ctrl.themeIndex} 
            sizeIndex={ctrl.sizeIndex} 
            cycleTheme={ctrl.cycleTheme} 
            cycleSize={ctrl.cycleSize} 
            onClose={() => ctrl.setShowSettings(false)} 
            showLogout={ctrl.confirmedSnapshot.items.length === 0 || ctrl.isOrderPaid} 
            onLogout={() => { ctrl.setShowSettings(false); ctrl.setShowLogoutConfirm(true); }} 
            onLogoutClick={() => { ctrl.setShowSettings(false); ctrl.setShowLogoutConfirm(true); }} 
          />
        )}
      </AnimatePresence>
      <AnimatePresence>{ctrl.showLogoutConfirm && <ClientLogoutModal isOpen={ctrl.showLogoutConfirm} show={ctrl.showLogoutConfirm} onClose={() => ctrl.setShowLogoutConfirm(false)} onLogout={ctrl.handleLogout} onConfirm={ctrl.handleLogout} />}</AnimatePresence>
    </div>
  );
}