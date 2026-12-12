// frontend/src/modules/cafeteria/views/ProductCard.jsx
import React, { useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { Plus, Loader2, Lock, Flame, Tag, Layers } from 'lucide-react';
import { parseProductOptions } from '../../../utils/skuBarcodeHelper';

export const PROMO_COLORS = [
  { name: 'Rosa', border: 'border-rose-400/60 dark:border-rose-500/30', shadowHover: 'md:hover:shadow-[0_10px_30px_rgba(244,63,94,0.2)]', badge: 'bg-rose-500 text-white', btn: 'bg-rose-500 text-white shadow-rose-500/30 md:hover:bg-rose-600', text: 'text-rose-600 dark:text-rose-400', bannerBg: 'bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-800/50' },
  { name: 'Azul', border: 'border-blue-400/60 dark:border-blue-500/30', shadowHover: 'md:hover:shadow-[0_10px_30px_rgba(59,130,246,0.2)]', badge: 'bg-blue-500 text-white', btn: 'bg-blue-500 text-white shadow-blue-500/30 md:hover:bg-blue-600', text: 'text-blue-600 dark:text-blue-400', bannerBg: 'bg-blue-50 dark:bg-blue-950/40 border-blue-200 dark:border-blue-800/50' },
  { name: 'Esmeralda', border: 'border-emerald-400/60 dark:border-emerald-500/30', shadowHover: 'md:hover:shadow-[0_10px_30px_rgba(16,185,129,0.2)]', badge: 'bg-emerald-500 text-white', btn: 'bg-emerald-500 text-white shadow-emerald-500/30 md:hover:bg-emerald-600', text: 'text-emerald-600 dark:text-emerald-400', bannerBg: 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800/50' },
  { name: 'Violeta', border: 'border-violet-400/60 dark:border-violet-500/30', shadowHover: 'md:hover:shadow-[0_10px_30px_rgba(139,92,246,0.2)]', badge: 'bg-violet-500 text-white', btn: 'bg-violet-500 text-white shadow-violet-500/30 md:hover:bg-violet-600', text: 'text-violet-600 dark:text-violet-400', bannerBg: 'bg-violet-50 dark:bg-violet-950/40 border-violet-200 dark:border-violet-800/50' },
  { name: 'Ámbar', border: 'border-amber-400/60 dark:border-amber-500/30', shadowHover: 'md:hover:shadow-[0_10px_30px_rgba(245,158,11,0.2)]', badge: 'bg-amber-500 text-white', btn: 'bg-amber-500 text-white shadow-amber-500/30 md:hover:bg-amber-600', text: 'text-amber-600 dark:text-amber-400', bannerBg: 'bg-amber-50 dark:bg-amber-950/40 border-amber-200 dark:border-amber-800/50' }
];

export const getPromoColor = (promoId) => {
  if (!promoId) return PROMO_COLORS[0];
  let hash = 0;
  const str = String(promoId);
  for (let i = 0; i < str.length; i++) {
    hash = str.charCodeAt(i) + ((hash << 5) - hash);
  }
  return PROMO_COLORS[Math.abs(hash) % PROMO_COLORS.length];
};

export const ProductCard = ({ 
  product, 
  index = 0, // ✨ Recibimos el índice para animar en cascada fluida
  onClick, 
  onQuickAdd, 
  isLocked = false, 
  cartQty = 0, 
  onLimitReached, 
  activePromotions = [],
  onPromoClick,
  isPromoFiltered = false
}) => {
  const [imgError, setImgError] = useState(false);
  const [isAdding, setIsAdding] = useState(false);
  
  const isAgotado = product.isAgotado === true || (product.controlarStock === true && product.stock <= 0);
  const isLimitReached = product.controlarStock === true && cartQty >= product.stock && product.stock > 0;
  const showScarcity = !isAgotado && !isLimitReached && product.controlarStock === true && product.stock > 0 && product.stock <= 10;
  
  const imageUrl = product.image || product.imagen || product.imageUrl;

  const parsedOptions = useMemo(() => parseProductOptions(product), [product]);

  const hasOptions =
    parsedOptions.tamanos.length > 0 ||
    parsedOptions.leches.length > 0 ||
    parsedOptions.extras.length > 0;

  const autoDefaults = useMemo(() => {
    if (!hasOptions) return null;
    const tamano = parsedOptions.defaults?.tamano || parsedOptions.tamanos?.[0]?.nombre;
    const leche = parsedOptions.defaults?.leche || parsedOptions.leches?.[0]?.nombre;
    const extras = parsedOptions.defaults?.extras || [];
    return { tamano, leche, extras };
  }, [parsedOptions, hasOptions]);

  const realBasePrice = useMemo(() => {
    let base = Number(product.precioBase || product.precio || 0);
    if (autoDefaults) {
      if (autoDefaults.tamano) {
        const t = parsedOptions.tamanos?.find(x => x.nombre === autoDefaults.tamano);
        if (t && t.precioAdicional) base += Number(t.precioAdicional);
      }
      if (autoDefaults.leche) {
        const l = parsedOptions.leches?.find(x => x.nombre === autoDefaults.leche);
        if (l && l.precioAdicional) base += Number(l.precioAdicional);
      }
    }
    return base;
  }, [product.precioBase, product.precio, parsedOptions, autoDefaults]);

  const promoData = useMemo(() => {
    const promosArray = Array.isArray(activePromotions) 
      ? activePromotions 
      : (activePromotions?.data || activePromotions?.promotions || []);

    if (promosArray.length === 0) return null;

    const validPromos = promosArray.map(p => {
      const pIdStr = String(product.id);
      const isSingle = String(p.productId || p.product_id) === pIdStr;
      const isTrigger = Array.isArray(p.applyToProducts) && p.applyToProducts.length > 0
        ? p.applyToProducts.map(String).includes(pIdStr)
        : isSingle;
      
      return { promo: p, isTrigger };
    }).filter(data => {
      if (!data.isTrigger) return false;
      
      const rawActive = data.promo.isActive ?? data.promo.is_active ?? data.promo.status;
      if (rawActive !== true && rawActive !== 1 && rawActive !== 'true' && rawActive !== '1') return false;
      
      const today = new Date().getDay(); 
      const daysRaw = data.promo.validDays || data.promo.valid_days;
      let validDaysAsNumbers = [];
      
      if (Array.isArray(daysRaw)) {
        validDaysAsNumbers = daysRaw.map(Number);
      } else if (typeof daysRaw === 'string') {
        try { validDaysAsNumbers = JSON.parse(daysRaw).map(Number); } 
        catch (e) { validDaysAsNumbers = daysRaw.replace(/[\[\]]/g, '').split(',').map(n => Number(n.trim())); }
      }
      
      if (validDaysAsNumbers.length > 0 && !validDaysAsNumbers.includes(today)) return false;

      if (product.controlarStock) {
        const threshold = Number(data.promo.minStockThreshold || data.promo.min_stock_threshold || 0);
        
        let requiredQty = 1;
        if (data.promo.type === 'NxM' || data.promo.type === 'NTH_FIXED') {
            requiredQty = Number(data.promo.buyQty || data.promo.buy_qty || 2);
        } else if (data.promo.type === 'BOGO') {
            requiredQty = Number(data.promo.buyQty || data.promo.buy_qty || 1);
        } else if (data.promo.type === 'COMBO') {
            requiredQty = 1;
        }
        
        if (product.stock < requiredQty || product.stock <= threshold) {
            return false;
        }
      }
      return true;
    });

    return validPromos.length > 0 ? validPromos[0] : null;
  }, [activePromotions, product.id, product.stock, product.controlarStock]);

  const activePromo = promoData?.promo;
  const colorScheme = useMemo(() => getPromoColor(activePromo?.id), [activePromo?.id]);

  const isCombinablePromo = useMemo(() => {
    if (!activePromo) return false;
    return Array.isArray(activePromo.applyToProducts) && activePromo.applyToProducts.length > 1;
  }, [activePromo]);

  const promoFixedPrice = useMemo(() => {
    if (!activePromo || activePromo.type !== 'FIXED') return 0;
    const discountVal = Number(activePromo.discountValue || activePromo.discount_value || 0);
    return Math.max(0, realBasePrice - discountVal);
  }, [activePromo, realBasePrice]);

  const discountPercent = useMemo(() => {
    if (activePromo?.type === 'FIXED' && realBasePrice > 0) {
      const percent = ((realBasePrice - promoFixedPrice) / realBasePrice) * 100;
      return Math.max(0, Math.round(percent));
    }
    return 0;
  }, [activePromo, realBasePrice, promoFixedPrice]);

  const promoBadgeText = useMemo(() => {
    if (!activePromo) return '';
    const type = activePromo.type;
    
    if (type === 'NxM') {
      const buy = activePromo.buyQty || activePromo.buy_qty || 3;
      const pay = activePromo.payQty || activePromo.pay_qty || 2;
      return `${buy}x${pay}`;
    }
    if (type === 'FIXED') {
      return `-${discountPercent}% OFF`;
    }
    if (type === 'NTH_FIXED') {
      const nth = activePromo.buyQty || activePromo.buy_qty || 2;
      const rawDiscountPrice = Number(activePromo.discountValue || activePromo.discount_value || 0);
      
      const finalPromoPrice = Math.max(0, realBasePrice - rawDiscountPrice);
      const formattedPrice = finalPromoPrice % 1 === 0 ? finalPromoPrice : finalPromoPrice.toFixed(2);
      
      const ordinal = nth === 3 ? '3ª' : nth === 4 ? '4ª' : `${nth}ª`;
      return `${ordinal} a $${formattedPrice}`;
    }
    if (type === 'COMBO') {
      const comboPrice = Number(activePromo.discountValue || activePromo.discount_value || 0);
      return `COMBO A $${comboPrice.toFixed(2)}`;
    }
    if (type === 'BOGO') {
      return `COMPRA ${activePromo.buyQty || 1} LLÉVATE ${activePromo.payQty || 1}`;
    }
    
    return activePromo.name || 'Promo';
  }, [activePromo, discountPercent, realBasePrice]);

  const handleQuickAddClick = async (e) => {
    if (e) e.stopPropagation(); 
    if (isAgotado || isAdding || isLocked) return;
    
    if (isLimitReached) {
      if (onLimitReached) onLimitReached(product.stock);
      return;
    }

    const isPlaceholderTamano = autoDefaults?.tamano && autoDefaults.tamano.toLowerCase().includes('elegir');
    const requiresSizeSelection = parsedOptions?.tamanos?.length > 0 && (!autoDefaults?.tamano || isPlaceholderTamano);

    if (hasOptions && requiresSizeSelection) {
      if (onClick) onClick(product); 
      return;
    }

    setIsAdding(true);
    try {
      if (hasOptions) {
        const isPlaceholderLeche = autoDefaults?.leche && autoDefaults.leche.toLowerCase().includes('elegir');
        
        const customizations = {
          precioFinal: realBasePrice,
          detalles: {
            tamano: (!isPlaceholderTamano && autoDefaults?.tamano) ? autoDefaults.tamano : 'Estándar',
            ...((autoDefaults?.leche && !isPlaceholderLeche) && { leche: autoDefaults.leche }),
            ...(autoDefaults?.extras?.length > 0 && { extras: autoDefaults.extras })
          }
        };
        if (onQuickAdd) await onQuickAdd(product, customizations);
      } else {
        if (onQuickAdd) await onQuickAdd(product);
      }
    } finally {
      setIsAdding(false);
    }
  };

  const handlePromoBadgeClick = (e) => {
    e.stopPropagation();
    if (onPromoClick && activePromo) {
      onPromoClick(activePromo);
    }
  };

  const pName = product.nombre || product.name || 'Producto';

  // ✨ Delay escalonado súper ligero (topado a 0.2s para que nunca se sienta lento en menús grandes)
  const staggerDelay = Math.min(index * 0.02, 0.2);

  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.94, y: 12 }}
      animate={{ opacity: 1, scale: 1, y: 0 }}
      transition={{ duration: 0.22, delay: staggerDelay, ease: [0.22, 1, 0.36, 1] }}
      whileTap={!isAgotado && !isLocked && !isLimitReached ? { scale: 0.96 } : {}}
      onClick={(e) => {
        if (isAgotado || isLocked) return;
        if (isLimitReached) {
          if (onLimitReached) onLimitReached(product.stock);
          return;
        }
        // 🔥 Si el producto NO tiene opciones personalizables, agrega directo sin abrir modal
        if (!hasOptions) {
          handleQuickAddClick(e);
          return;
        }
        if (onClick) onClick(product);
      }}
      className={`relative flex flex-col bg-white dark:bg-gray-900 lya:bg-lya-surface rounded-[2rem] p-3 transition-[transform,box-shadow,border-color,background-color] duration-200 overflow-hidden border-2 h-full will-change-transform ${
        isAgotado 
          ? 'border-gray-100 dark:border-gray-800 lya:border-lya-border/30 opacity-60 grayscale-[80%] cursor-not-allowed' 
          : isLocked
            ? 'border-transparent dark:border-transparent lya:border-lya-border/20 opacity-80 cursor-default'
            : isLimitReached
              ? 'border-amber-200 dark:border-amber-900/50 lya:border-amber-500/30 opacity-80 shadow-inner'
              : activePromo 
                ? `${colorScheme.border} ${colorScheme.shadowHover} cursor-pointer md:hover:-translate-y-1`
                : 'border-transparent dark:border-transparent lya:border-lya-border/20 shadow-[0_5px_15px_rgba(0,0,0,0.03)] cursor-pointer md:hover:-translate-y-1 md:hover:shadow-[0_10px_30px_rgba(244,139,49,0.15)] md:dark:hover:shadow-[0_10px_30px_rgba(0,0,0,0.5)] md:lya:hover:shadow-lya-primary/20 md:lya:hover:border-lya-secondary/30'
      }`}
    >
      {isAgotado && (
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 z-20 w-[120%] pointer-events-none">
          <div className="bg-red-500/95 dark:bg-red-600/95 lya:bg-red-500/95 backdrop-blur-md text-white text-center py-2 font-black tracking-widest uppercase transform -rotate-12 shadow-2xl border-y-2 border-red-400/50 text-[11px]">
            Agotado
          </div>
        </div>
      )}

      <div className="h-28 w-full rounded-[1.25rem] bg-gray-50 dark:bg-gray-800/50 lya:bg-lya-bg mb-3 flex items-center justify-center overflow-hidden p-2 relative group transition-colors shadow-inner shrink-0">
        
        {activePromo && !isAgotado && (
          <button
            type="button"
            onClick={handlePromoBadgeClick}
            title={isCombinablePromo ? "Promo combinable: Toca para filtrar todos los productos de este mismo color" : "Toca para filtrar esta promoción"}
            className={`absolute top-2 left-2 z-10 text-white text-[10px] font-black px-2.5 py-1 rounded-full shadow-lg flex items-center gap-1 uppercase tracking-widest transition-transform md:hover:scale-105 active:scale-95 outline-none ${colorScheme.badge} ${
              isPromoFiltered ? 'ring-2 ring-white dark:ring-gray-900 shadow-xl' : ''
            }`}
          >
            {isCombinablePromo ? <Layers size={10} strokeWidth={3} /> : <Tag size={10} strokeWidth={3} />}
            <span>{promoBadgeText}</span>
          </button>
        )}

        {showScarcity && (
          <div className={`absolute top-2 z-10 bg-amber-500/95 dark:bg-amber-600/95 lya:bg-lya-secondary/95 backdrop-blur-md text-white text-[9px] font-black px-2 py-1 rounded-full shadow-lg border border-amber-400/50 flex items-center gap-1 animate-pulse ${activePromo ? 'right-2' : 'left-2'}`}>
            <Flame size={10} /> ¡Quedan {product.stock}!
          </div>
        )}

        {imageUrl && !imgError ? (
          <img 
            src={imageUrl} 
            alt={pName} 
            onError={() => setImgError(true)}
            className={`w-full h-full object-contain drop-shadow-md transition-transform duration-500 ease-out ${!isLocked && !isLimitReached && 'md:group-hover:scale-110'}`} 
          />
        ) : (
          <span className="text-5xl drop-shadow-sm opacity-90">☕</span>
        )}
      </div>

      <div className="flex flex-col flex-1 relative z-0 text-center justify-between">
        <div>
          <h3 className="font-black text-gray-800 dark:text-gray-100 lya:text-lya-text text-sm leading-tight line-clamp-2 mb-1 px-1 h-10 flex items-center justify-center tracking-tight">
            {pName}
          </h3>
          
          <div className="h-6 mb-2 flex justify-center items-center">
            {isLimitReached ? (
              <span className="text-[9px] font-black uppercase tracking-widest text-amber-600 dark:text-amber-400 bg-amber-50 dark:bg-amber-900/20 px-2.5 py-1 rounded-md border border-amber-200 dark:border-amber-800/30">
                <Lock size={10} className="mr-1 inline" /> Límite
              </span>
            ) : hasOptions ? (
              <span className="text-[9px] font-black uppercase tracking-widest text-orange-600 dark:text-orange-400 lya:text-lya-primary bg-orange-50 dark:bg-orange-500/10 lya:bg-lya-primary/10 px-2.5 py-1 rounded-md border border-orange-200 dark:border-orange-500/20 lya:border-lya-primary/20 shadow-sm">
                ✨ Configurable
              </span>
            ) : null}
          </div>
        </div>
        
        <div className="mt-auto flex items-center justify-between pt-2.5 border-t-2 border-gray-50 dark:border-gray-800/80 lya:border-lya-border/40 transition-colors">
          
          <div className="flex flex-col items-start pl-1">
            {(activePromo && activePromo.type === 'FIXED') ? (
              <>
                <span className="text-[10px] font-bold text-gray-400 dark:text-gray-500 lya:text-lya-text/50 line-through leading-none">
                  ${realBasePrice.toFixed(2)}
                </span>
                <span className={`font-black text-base tracking-tight leading-tight ${colorScheme.text}`}>
                  ${promoFixedPrice.toFixed(2)}
                </span>
              </>
            ) : (
              <span className={`font-black text-base tracking-tight ${isAgotado || isLimitReached ? 'text-gray-400 dark:text-gray-600 lya:text-lya-text/40' : 'text-gray-900 dark:text-white lya:text-lya-text'}`}>
                ${realBasePrice.toFixed(2)}
              </span>
            )}
          </div>
          
          {!isLocked ? (
            <button 
              disabled={isAgotado || isAdding}
              onClick={handleQuickAddClick}
              className={`w-10 h-10 flex items-center justify-center rounded-xl transition-all outline-none touch-manipulation ${
                isAgotado 
                  ? 'bg-gray-100 dark:bg-gray-800 lya:bg-lya-bg text-gray-400 dark:text-gray-600 lya:text-lya-text/30 cursor-not-allowed' 
                  : isLimitReached
                    ? 'bg-gray-100 dark:bg-gray-800 text-amber-500'
                    : activePromo 
                      ? `${colorScheme.btn} active:scale-90 disabled:opacity-50`
                      : 'bg-orange-500 dark:bg-orange-600 lya:bg-lya-primary text-white lya:text-lya-surface shadow-lg shadow-orange-500/30 dark:shadow-orange-900/40 lya:shadow-lya-primary/30 active:scale-90 disabled:opacity-50 md:hover:bg-orange-600 md:dark:hover:bg-orange-500 md:lya:hover:bg-lya-primary/90'
              }`}
              title={activePromo ? 'Añadir Oferta' : 'Añadir directo a la orden'}
            >
              {isAdding ? <Loader2 size={18} className="animate-spin" /> : (isLimitReached ? <Lock size={18} strokeWidth={3} /> : <Plus size={18} strokeWidth={3} />)}
            </button>
          ) : (
            <div className="w-10 h-10 flex items-center justify-center rounded-xl bg-gray-100 dark:bg-gray-800/50 lya:bg-lya-bg text-gray-400 lya:text-lya-text/40 cursor-not-allowed" title="Cuenta cobrada/cerrada">
              <Lock size={16} />
            </div>
          )}
        </div>
      </div>
    </motion.div>
  );
};