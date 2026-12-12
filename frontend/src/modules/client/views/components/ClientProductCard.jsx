// src/modules/client/views/components/ClientProductCard.jsx
import React, { useMemo } from 'react';
import { motion } from 'framer-motion';
import { Image as ImageIcon, Flame, Gift, Tag, Lock, Plus, Loader2, Layers } from 'lucide-react';
import { getProductModifiers } from '../utils/clientMenuUtils';
import { parseProductOptions } from '../../../../utils/skuBarcodeHelper';

export const PROMO_COLORS = [
  { name: 'Rosa', border: 'border-rose-400/60 dark:border-rose-500/40 lya:border-rose-400/60', badge: 'bg-rose-500 text-white', btn: 'bg-rose-500 text-white shadow-rose-500/30 md:hover:bg-rose-600', text: 'text-rose-500 dark:text-rose-400', bannerBg: 'bg-rose-50 dark:bg-rose-950/40 lya:bg-rose-50/90 border-rose-200 dark:border-rose-800/50 lya:border-rose-300' },
  { name: 'Azul', border: 'border-blue-400/60 dark:border-blue-500/40 lya:border-blue-400/60', badge: 'bg-blue-500 text-white', btn: 'bg-blue-500 text-white shadow-blue-500/30 md:hover:bg-blue-600', text: 'text-blue-600 dark:text-blue-400', bannerBg: 'bg-blue-50 dark:bg-blue-950/40 lya:bg-blue-50/90 border-blue-200 dark:border-blue-800/50 lya:border-blue-300' },
  { name: 'Esmeralda', border: 'border-emerald-400/60 dark:border-emerald-500/40 lya:border-emerald-400/60', badge: 'bg-emerald-500 text-white', btn: 'bg-emerald-500 text-white shadow-emerald-500/30 md:hover:bg-emerald-600', text: 'text-emerald-600 dark:text-emerald-400', bannerBg: 'bg-emerald-50 dark:bg-emerald-950/40 lya:bg-emerald-50/90 border-emerald-200 dark:border-emerald-800/50 lya:border-emerald-300' },
  { name: 'Violeta', border: 'border-violet-400/60 dark:border-violet-500/40 lya:border-violet-400/60', badge: 'bg-violet-500 text-white', btn: 'bg-violet-500 text-white shadow-violet-500/30 md:hover:bg-violet-600', text: 'text-violet-600 dark:text-violet-400', bannerBg: 'bg-violet-50 dark:bg-violet-950/40 lya:bg-violet-50/90 border-violet-200 dark:border-violet-800/50 lya:border-violet-300' },
  { name: 'Ámbar', border: 'border-amber-400/60 dark:border-amber-500/40 lya:border-amber-400/60', badge: 'bg-amber-500 text-white', btn: 'bg-amber-500 text-white shadow-amber-500/30 md:hover:bg-amber-600', text: 'text-amber-600 dark:text-amber-400', bannerBg: 'bg-amber-50 dark:bg-amber-950/40 lya:bg-amber-50/90 border-amber-200 dark:border-amber-800/50 lya:border-amber-300' }
];

export const getPromoColor = (promoId) => {
  if (!promoId) return PROMO_COLORS[0];
  let hash = 0;
  const idStr = String(promoId);
  for (let i = 0; i < idStr.length; i++) {
    hash = idStr.charCodeAt(i) + ((hash << 5) - hash);
  }
  return PROMO_COLORS[Math.abs(hash) % PROMO_COLORS.length];
};

export default function ClientProductCard({
  product,
  index = 0, // ✨ Índice para animación fluida en cascada
  cart,
  getCategoryName,
  addingToCartId,
  triggerNotification,
  setSelectedProduct,
  handleAddDirectly,
  getPromoBadge,
  activePromotions = [],
  onPromoClick, // ✨ Handler al tocar la insignia de promoción
  isPromoFiltered = false
}) {
  const hasImage = product.imagen && !product.imagen.includes('default-product');
  const isAdding = addingToCartId === product.id;
  
  const isAgotado = product.isAgotado === true || (product.controlarStock === true && product.stock <= 0);
  
  const cartQty = cart.filter(item => item.id === product.id && (!item.isAutoPromo || item.promoLabel === 'OFERTA')).reduce((acc, item) => acc + item.qty, 0);
  const isLimitReached = product.controlarStock && cartQty >= product.stock && product.stock > 0;
  
  const showScarcity = !isAgotado && !isLimitReached && product.controlarStock === true && product.stock > 0 && product.stock <= 10;

  const parsedOptions = useMemo(() => parseProductOptions(product), [product]);
  const hasOptions =
    parsedOptions.tamanos.length > 0 ||
    parsedOptions.leches.length > 0 ||
    parsedOptions.extras.length > 0;

  // Blindaje: solo es personalizable si realmente tiene tamaños, leches o extras configurados
  const isCustomizable = hasOptions && getProductModifiers(product).length > 0;

  const baseOriginal = Number(product.precioBase || product.precio || 0);
  let finalPriceWithDefaults = baseOriginal;
  let defaultMods = null;

  if (isCustomizable) {
    const isPlaceholderTamano = parsedOptions.defaults?.tamano && parsedOptions.defaults.tamano.toLowerCase().includes('elegir');
    const requiresSizeSelection = parsedOptions.tamanos?.length > 0 && (!parsedOptions.defaults?.tamano || isPlaceholderTamano);

    if (requiresSizeSelection) {
      defaultMods = 'REQUIRE_MODAL';
    } else {
      const tamanoDefault = (!isPlaceholderTamano && parsedOptions.defaults?.tamano) ? parsedOptions.defaults.tamano : (parsedOptions.tamanos?.[0]?.nombre || 'Estándar');
      const isPlaceholderLeche = parsedOptions.defaults?.leche && parsedOptions.defaults.leche.toLowerCase().includes('elegir');
      const lecheDefault = (!isPlaceholderLeche && parsedOptions.defaults?.leche) ? parsedOptions.defaults.leche : parsedOptions.leches?.[0]?.nombre;
      const extrasDefault = parsedOptions.defaults?.extras || [];

      let precioAdicional = 0;
      if (tamanoDefault) {
        const t = parsedOptions.tamanos?.find(x => x.nombre === tamanoDefault);
        if (t && t.precioAdicional) precioAdicional += Number(t.precioAdicional);
      }
      if (lecheDefault) {
        const l = parsedOptions.leches?.find(x => x.nombre === lecheDefault);
        if (l && l.precioAdicional) precioAdicional += Number(l.precioAdicional);
      }

      finalPriceWithDefaults = baseOriginal + precioAdicional;
      defaultMods = {
        precioFinal: finalPriceWithDefaults,
        detalles: {
          tamano: tamanoDefault,
          ...(lecheDefault && { leche: lecheDefault }),
          ...(extrasDefault.length > 0 && { extras: extrasDefault })
        }
      };
    }
  }
  
  const promoData = getPromoBadge ? getPromoBadge(product.id, finalPriceWithDefaults, product.stock, product.controlarStock) : null;
  const colorScheme = useMemo(() => getPromoColor(promoData?.id), [promoData?.id]);

  // Buscamos el objeto completo de la promoción para saber si es combinable con otros productos
  const matchedFullPromo = useMemo(() => {
    if (!promoData?.id || !Array.isArray(activePromotions)) return null;
    return activePromotions.find(p => String(p.id) === String(promoData.id)) || null;
  }, [promoData?.id, activePromotions]);

  const isCombinablePromo = useMemo(() => {
    if (!matchedFullPromo) return false;
    return Array.isArray(matchedFullPromo.applyToProducts) && matchedFullPromo.applyToProducts.length > 1;
  }, [matchedFullPromo]);

  let displayOriginalPrice = null;
  let displayFinalPrice = finalPriceWithDefaults;

  if (promoData?.type === 'FIXED') {
    displayOriginalPrice = finalPriceWithDefaults;
    displayFinalPrice = Math.max(0, finalPriceWithDefaults - Number(promoData.discountValue || 0));
    
    if (displayOriginalPrice > 0) {
      const percent = ((displayOriginalPrice - displayFinalPrice) / displayOriginalPrice) * 100;
      promoData.text = `-${Math.max(0, Math.round(percent))}% OFF`;
    }
  }

  const staggerDelay = Math.min(index * 0.02, 0.2);

  return (
    <motion.div 
      initial={{ opacity: 0, scale: 0.96, y: 12 }}
      animate={{ opacity: 1, scale: 1, y: 0 }}
      transition={{ duration: 0.22, delay: staggerDelay, ease: [0.22, 1, 0.36, 1] }}
      whileTap={isCustomizable && !isAgotado && !isLimitReached ? { scale: 0.98 } : {}} 
      onClick={() => {
        if (isAgotado) return;
        if (isLimitReached) {
          triggerNotification(`Límite en carrito: Solo hay ${product.stock} en stock.`, 'warning');
          return;
        }
        if (isCustomizable) setSelectedProduct(product);
      }} 
      className={`relative flex items-center gap-4 p-3 rounded-[2rem] bg-white dark:bg-gray-800 lya:bg-[#F3EBE0] border-2 shadow-sm transition-[transform,box-shadow,border-color,background-color] duration-200 will-change-transform overflow-hidden outline-none touch-manipulation ${
        isAgotado 
          ? 'border-gray-200 dark:border-gray-700 opacity-60 grayscale-[50%]' 
          : isLimitReached
            ? 'border-amber-200 dark:border-amber-900/40 opacity-80' 
            : promoData
              ? `${colorScheme.border} ${isCustomizable ? 'cursor-pointer md:hover:scale-[1.01] md:hover:shadow-md' : ''}`
              : `border-gray-100 dark:border-gray-700 lya:border-[#EADCC9] ${isCustomizable ? 'cursor-pointer md:hover:scale-[1.01] md:hover:shadow-md dark:md:hover:bg-gray-700/80 lya:md:hover:bg-[#EADCC9]/30' : ''}`
      }`}
    >
      {isAgotado && (
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 z-20 w-[120%] pointer-events-none">
          <div className="bg-red-500/95 dark:bg-red-600/95 lya:bg-red-500/95 backdrop-blur-md text-white text-center py-1.5 font-black tracking-widest uppercase transform -rotate-12 shadow-2xl border-y border-red-400/50 text-[10px]">
            Agotado
          </div>
        </div>
      )}

      <div className="w-24 h-24 shrink-0 rounded-[1.25rem] overflow-hidden bg-gray-100 dark:bg-gray-900 lya:bg-[#EADCC9] border border-gray-100 dark:border-gray-700 lya:border-[#D9C4A9] flex items-center justify-center shadow-inner relative pointer-events-none">
        {showScarcity && (
          <div className="absolute top-1.5 right-1.5 z-10 bg-amber-500/95 dark:bg-amber-600/95 backdrop-blur-md text-white text-[8px] font-black px-1.5 py-0.5 rounded-full shadow-lg border border-amber-400/50 flex items-center gap-0.5 animate-pulse">
            <Flame size={8} /> ¡Quedan {product.stock}!
          </div>
        )}

        {hasImage ? (
          <img src={product.imagen} alt={product.nombre} className="w-full h-full object-cover" />
        ) : (
          <ImageIcon className="text-gray-300 dark:text-gray-600 lya:text-[#C4B29A]" size={28} />
        )}
      </div>
      
      <div className="flex-1 min-w-0 flex flex-col justify-between h-full min-h-[6rem] py-1">
        <div className="min-w-0 mb-1">
          <span className="text-[9px] font-extrabold uppercase tracking-widest text-orange-500 dark:text-orange-400 lya:text-[#78350F] block truncate text-left">
            {getCategoryName(product.categoria)}
          </span>
          <h3 className="font-extrabold text-[15px] sm:text-base text-gray-900 dark:text-white lya:text-[#3E2723] line-clamp-2 text-left leading-tight">
            {product.nombre}
          </h3>
          
          <div className="flex flex-wrap items-center gap-1.5 mt-1.5">
            {promoData && !isAgotado && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  if (onPromoClick) onPromoClick(matchedFullPromo || promoData.id);
                }}
                title={isCombinablePromo ? "Toca para ver con qué otros productos puedes combinar esta promo" : "Toca para filtrar esta promoción"}
                className={`inline-flex items-center gap-1 text-[10px] font-black px-2.5 py-1 rounded-full border border-transparent shadow-sm uppercase tracking-wider transition-transform active:scale-95 md:hover:scale-105 outline-none touch-manipulation ${colorScheme.badge} ${
                  isPromoFiltered ? 'ring-2 ring-gray-900 dark:ring-white lya:ring-[#3E2723]' : ''
                }`}
              >
                {isCombinablePromo ? (
                  <Layers size={10} strokeWidth={3} />
                ) : promoData.type === 'NxM' || promoData.type === 'BOGO' ? (
                  <Gift size={10} strokeWidth={2.5} />
                ) : (
                  <Tag size={10} strokeWidth={3} />
                )}
                <span>{promoData.text}</span>
              </button>
            )}
            {isCustomizable && !isLimitReached && (
              <span className="inline-flex text-[10px] font-bold text-orange-600 dark:text-orange-400 bg-orange-100 dark:bg-orange-900/20 lya:bg-[#EADCC9] px-2.5 py-1 rounded-full border border-orange-200 dark:border-orange-800/30 lya:border-transparent">
                ✨ Personalizable
              </span>
            )}
            {isLimitReached && (
              <span className="inline-flex text-[10px] font-bold text-amber-600 dark:text-amber-400 bg-amber-100 dark:bg-amber-900/20 px-2.5 py-1 rounded-full border border-amber-200 dark:border-amber-800/30">
                <Lock size={10} className="mr-1 inline" /> Límite: {product.stock}
              </span>
            )}
          </div>
        </div>
        
        <div className="flex items-end justify-between mt-auto">
          <div className="flex flex-col items-start justify-end">
            {promoData?.type === 'FIXED' ? (
              <>
                <span className="text-[10px] font-bold text-gray-400 dark:text-gray-500 line-through decoration-rose-500/40 decoration-[1.5px] leading-none block -mb-0.5">
                  ${displayOriginalPrice.toFixed(2)}
                </span>
                <span className={`font-black text-lg tracking-tight block text-left ${isAgotado || isLimitReached ? 'text-gray-400 dark:text-gray-600' : colorScheme.text}`}>
                  ${displayFinalPrice.toFixed(2)}
                </span>
              </>
            ) : (
              <span className={`font-black text-lg tracking-tight block text-left ${isAgotado || isLimitReached ? 'text-gray-400 dark:text-gray-600 lya:text-lya-text/40' : 'text-gray-900 dark:text-white lya:text-[#5D4037]'}`}>
                ${displayFinalPrice.toFixed(2)}
              </span>
            )}
          </div>
          
          <button 
            disabled={isAdding || addingToCartId !== null || isAgotado} 
            onClick={(e) => { 
              e.stopPropagation(); 
              if (isAgotado) return;
              if (isLimitReached) {
                triggerNotification(`Límite en carrito: Solo hay ${product.stock} en stock.`, 'warning');
                return;
              }
              if (isCustomizable && defaultMods === 'REQUIRE_MODAL') {
                setSelectedProduct(product);
              } else {
                handleAddDirectly(product, defaultMods, e); 
              }
            }} 
            className={`w-10 h-10 rounded-[1rem] flex items-center justify-center shadow transition-all outline-none touch-manipulation ${
              isAgotado 
                ? 'bg-gray-200 dark:bg-gray-700 text-gray-400 cursor-not-allowed'
                : isLimitReached
                  ? 'bg-amber-100 dark:bg-amber-900/30 text-amber-500 dark:text-amber-500' 
                  : promoData
                    ? `${colorScheme.btn} active:scale-90 disabled:opacity-50`
                    : 'bg-gray-900 dark:bg-white lya:bg-[#78350F] text-white dark:text-gray-900 md:hover:bg-gray-800 dark:md:hover:bg-gray-200 lya:md:hover:bg-[#5C240A] active:scale-90 disabled:opacity-50'
            }`}
          >
            {isAdding ? <Loader2 size={20} className="animate-spin" /> : (isLimitReached ? <Lock size={20} strokeWidth={3} /> : <Plus size={20} strokeWidth={3} />)}
          </button>
        </div>
      </div>
    </motion.div>
  );
}