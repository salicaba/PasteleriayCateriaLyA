// frontend/src/modules/client/views/ReadOnlyMenuView.jsx
import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Eye, Settings, X, Search, Sparkles,
  Layers, Tag, Gift, Filter, Receipt, ShieldAlert, Flame,
  Image as ImageIcon, Check, RefreshCw, SlidersHorizontal
} from 'lucide-react';
import clsx from 'clsx';
import client from '../../../api/client';
import { socket } from '../../../api/socket';
import logoLya from '../../../assets/logo.jpeg';
import { getPromoColor } from './components/ClientProductCard';
import ClientSettingsModal from './components/ClientSettingsModal';
import ClientLoadingScreen from './components/ClientLoadingScreen';
import {
  getInitialTheme,
  getInitialSize,
  THEME_CLASSES,
  SIZES,
  getProductModifiers
} from './utils/clientMenuUtils';
import { parseProductOptions } from '../../../utils/skuBarcodeHelper';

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
  if (type === 'BOGO') return `Compra ${promo.buyQty || promo.buy_qty || 1} y Llévate ${promo.payQty || promo.pay_qty || 1}`;
  return promo.name || 'Promo';
};

const cleanNumber = (val) => {
  if (!val) return 0;
  const cleaned = String(val).replace(',', '.').replace(/[^0-9.-]+/g, '');
  const num = parseFloat(cleaned);
  return isNaN(num) ? 0 : num;
};

function ReadOnlyProductModal({ product, getPromoBadge, onClose }) {
  const [selections, setSelections] = useState({});
  const availableModifiers = useMemo(() => getProductModifiers(product), [product]);

  useEffect(() => {
    const initial = {};
    availableModifiers.forEach(mod => {
      if (mod.type === 'single' && mod.options.length > 0) {
        initial[mod.id] = mod.options[0].id;
      }
    });
    setSelections(initial);
  }, [availableModifiers, product?.id]);

  if (!product) return null;

  const hasImage = product.imagen && !product.imagen.includes('default-product');
  const description = product.description || product.descripcion || '';
  const basePrice = cleanNumber(product.precioBase || product.precio);

  const handleToggle = (modId, optId, type) => {
    setSelections(prev => {
      const current = prev[modId];
      if (type === 'single') {
        if (current === optId) return prev;
        return { ...prev, [modId]: optId };
      }
      const currentArray = Array.isArray(current) ? current : [];
      if (currentArray.includes(optId)) {
        return { ...prev, [modId]: currentArray.filter(id => id !== optId) };
      }
      return { ...prev, [modId]: [...currentArray, optId] };
    });
  };

  let totalOriginal = basePrice;
  availableModifiers.forEach(mod => {
    const selected = selections[mod.id];
    if (!selected) return;
    if (mod.type === 'single') {
      const opt = mod.options.find(o => o.id === selected);
      if (opt) totalOriginal += cleanNumber(opt.price);
    } else if (Array.isArray(selected)) {
      selected.forEach(sId => {
        const opt = mod.options.find(o => o.id === sId);
        if (opt) totalOriginal += cleanNumber(opt.price);
      });
    }
  });
  totalOriginal = Math.max(0, totalOriginal);

  const promoData = getPromoBadge ? getPromoBadge(product.id, totalOriginal) : null;
  let finalPrice = totalOriginal;
  let displayPromoText = promoData?.text;

  if (promoData?.type === 'FIXED') {
    finalPrice = Math.max(0, totalOriginal - Number(promoData.discountValue || 0));
    if (totalOriginal > 0) {
      const pct = ((totalOriginal - finalPrice) / totalOriginal) * 100;
      displayPromoText = `-${Math.max(0, Math.round(pct))}% OFF`;
    }
  }

  return (
    <div className="fixed inset-0 z-[70] flex items-end sm:items-center justify-center pointer-events-none p-4 sm:p-6 h-[100dvh] w-full overflow-hidden">
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        onClick={onClose}
        className="absolute inset-0 bg-black/60 lya:bg-black/70 pointer-events-auto backdrop-blur-sm"
      />
      <motion.div
        initial={{ y: '100%', scale: 0.95, opacity: 0 }}
        animate={{ y: 0, scale: 1, opacity: 1 }}
        exit={{ y: '100%', scale: 0.95, opacity: 0 }}
        transition={{ type: 'spring', damping: 25, stiffness: 220 }}
        className="relative z-10 bg-white dark:bg-gray-800 lya:bg-[#FAF6F0] w-full max-w-md mx-auto rounded-[2.5rem] shadow-2xl overflow-hidden pointer-events-auto flex flex-col max-h-[85vh] border border-gray-200 dark:border-gray-700 lya:border-[#EADCC9]"
      >
        <div className="flex items-start gap-4 p-5 border-b border-gray-200 dark:border-gray-700 lya:border-[#EADCC9]/50 shrink-0 bg-gray-50 dark:bg-gray-900 lya:bg-white">
          {hasImage ? (
            <img
              src={product.imagen}
              className="w-20 h-20 object-cover rounded-[1.5rem] shadow-sm border border-gray-200 dark:border-gray-700 lya:border-[#EADCC9] shrink-0"
              alt={product.nombre}
            />
          ) : (
            <div className="w-20 h-20 flex items-center justify-center bg-gray-200 dark:bg-gray-700 lya:bg-[#EADCC9]/30 rounded-[1.5rem] text-gray-400 lya:text-[#7A6353]/50 shrink-0 border border-gray-200 dark:border-gray-700 lya:border-[#EADCC9]">
              <ImageIcon size={32} />
            </div>
          )}
          <div className="flex-1 min-w-0 pt-1 flex flex-col items-start">
            <h3 className="text-lg sm:text-xl font-black leading-tight text-gray-900 dark:text-white lya:text-[#3E2723] line-clamp-2 mb-1.5 text-left">
              {product.nombre}
            </h3>

            {promoData && (
              <span className="inline-flex items-center gap-1 text-[10px] font-black text-white bg-rose-500 dark:bg-rose-600 px-2.5 py-0.5 rounded-full uppercase tracking-wider mb-1.5 shadow-sm">
                {promoData.type === 'NxM' || promoData.type === 'BOGO' ? <Gift size={10} strokeWidth={2.5} /> : <Tag size={10} strokeWidth={3} />}
                <span>{displayPromoText}</span>
              </span>
            )}

            <p className="font-bold text-base text-orange-600 dark:text-orange-400 lya:text-[#78350F]">
              ${basePrice.toFixed(2)}
              <span className="text-[10px] font-medium text-gray-500 dark:text-gray-400 lya:text-[#7A6353] ml-1 uppercase tracking-wider">Base</span>
            </p>
          </div>
          <motion.button
            type="button"
            whileTap={{ scale: 0.95 }}
            onClick={onClose}
            className="shrink-0 bg-white dark:bg-gray-700 lya:bg-[#F3EBE0] md:hover:bg-gray-100 text-gray-500 dark:text-gray-300 lya:text-[#7A6353] p-2 rounded-full transition-colors border border-gray-200 dark:border-gray-600 lya:border-[#EADCC9] shadow-sm mt-0.5 outline-none"
          >
            <X size={20} strokeWidth={2.5} />
          </motion.button>
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-6 custom-scrollbar">
          {description && (
            <p className="text-xs sm:text-sm font-medium text-gray-600 dark:text-gray-300 lya:text-[#5D4037] leading-relaxed text-justify bg-gray-50 dark:bg-gray-900/50 lya:bg-[#F3EBE0] p-4 rounded-2xl border border-gray-100 dark:border-gray-700/60 lya:border-[#EADCC9]">
              {description}
            </p>
          )}

          {availableModifiers.length > 0 && (
            <div className="space-y-6">
              <p className="text-[11px] font-bold text-gray-400 dark:text-gray-500 lya:text-[#7A6353] text-center">
                Toca las opciones disponibles para consultar el precio aproximado
              </p>

              {availableModifiers.map(mod => (
                <div key={mod.id}>
                  <h4 className="font-bold text-gray-800 dark:text-gray-200 lya:text-[#3E2723] mb-3 flex justify-between items-center border-b border-gray-100 dark:border-gray-700 lya:border-[#EADCC9]/50 pb-2">
                    <span>{mod.title}</span>
                    {mod.type === 'multiple' && (
                      <span className="text-[10px] font-bold uppercase tracking-wider text-orange-500 bg-orange-100 dark:bg-orange-500/20 lya:text-[#78350F] lya:bg-[#EADCC9] px-2 py-0.5 rounded-lg">
                        Opcionales
                      </span>
                    )}
                  </h4>
                  <div className="flex flex-wrap gap-2.5">
                    {mod.options.map(opt => {
                      const isSelected = mod.type === 'single'
                        ? selections[mod.id] === opt.id
                        : selections[mod.id]?.includes(opt.id);

                      return (
                        <motion.button
                          type="button"
                          whileTap={{ scale: 0.95 }}
                          key={opt.id}
                          onClick={() => handleToggle(mod.id, opt.id, mod.type)}
                          className={clsx(
                            'px-4 py-2.5 rounded-[1.25rem] border text-sm font-bold transition-all flex items-center justify-between gap-2.5 flex-grow sm:flex-grow-0 outline-none select-none touch-manipulation',
                            isSelected
                              ? 'border-orange-500 bg-orange-500 text-white shadow-md shadow-orange-500/25 lya:bg-[#78350F] lya:border-[#78350F] lya:text-white'
                              : 'border-gray-200 dark:border-gray-600 bg-white dark:bg-gray-700 text-gray-700 dark:text-gray-200 md:hover:border-gray-300 lya:bg-white lya:border-[#EADCC9] lya:text-[#5D4037]'
                          )}
                        >
                          <span className="flex items-center gap-1.5">
                            {isSelected && <Check size={15} strokeWidth={3.5} />}
                            <span>{opt.label}</span>
                          </span>
                          {cleanNumber(opt.price) > 0 && (
                            <span
                              className={clsx(
                                'text-xs px-2 py-0.5 rounded-lg whitespace-nowrap',
                                isSelected
                                  ? 'bg-white/25 text-white'
                                  : 'bg-orange-100 dark:bg-orange-500/20 text-orange-600 dark:text-orange-400 lya:text-[#78350F] lya:bg-[#EADCC9]'
                              )}
                            >
                              +${cleanNumber(opt.price).toFixed(2)}
                            </span>
                          )}
                        </motion.button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="p-4 border-t border-gray-200 dark:border-gray-700 lya:border-[#EADCC9]/80 bg-white dark:bg-gray-800 lya:bg-white shrink-0 space-y-2.5">
          <div className="flex items-center justify-between px-4 py-3 rounded-2xl bg-gray-50 dark:bg-gray-900 lya:bg-[#F3EBE0] border border-gray-200 dark:border-gray-700 lya:border-[#EADCC9]">
            <div className="flex items-center gap-2 text-xs font-extrabold text-gray-600 dark:text-gray-300 lya:text-[#5D4037]">
              <Eye size={16} className="text-orange-500 lya:text-[#78350F] shrink-0" />
              <span>Precio estimado</span>
            </div>
            <div className="flex items-center gap-2">
              {promoData?.type === 'FIXED' && totalOriginal > finalPrice && (
                <span className="text-xs font-bold text-gray-400 line-through">
                  ${totalOriginal.toFixed(2)}
                </span>
              )}
              <span className="text-xl font-black text-gray-900 dark:text-white lya:text-[#3E2723]">
                ${finalPrice.toFixed(2)}
              </span>
            </div>
          </div>

          <p className="text-[11px] font-bold text-gray-400 dark:text-gray-500 lya:text-[#7A6353] text-center">
            Catálogo solo de consulta • Solicita tu orden en barra o con tu mesero
          </p>
        </div>
      </motion.div>
    </div>
  );
}

export function ReadOnlyMenuView() {
  const [categories, setCategories] = useState([]);
  const [products, setProducts] = useState([]);
  const [promotions, setPromotions] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);

  const [activeCategory, setActiveCategory] = useState('todas');
  const [searchQuery, setSearchQuery] = useState('');
  const [promoFiltro, setPromoFiltro] = useState(null);
  const [showPromoGuide, setShowPromoGuide] = useState(false);
  const [selectedProduct, setSelectedProduct] = useState(null);

  const [showSettings, setShowSettings] = useState(false);
  const [themeIndex, setThemeIndex] = useState(getInitialTheme);
  const [sizeIndex, setSizeIndex] = useState(getInitialSize);

  const cycleTheme = () => setThemeIndex(prev => (prev + 1) % 3);
  const cycleSize = () => setSizeIndex(prev => (prev + 1) % 3);

  useEffect(() => {
    document.title = '𝓛𝔂𝓪 | Menú Digital';
  }, []);

  useEffect(() => {
    const root = window.document.documentElement;
    root.classList.remove('light', 'dark', 'theme-lya');
    root.classList.add(THEME_CLASSES[themeIndex] || THEME_CLASSES[2]);
    localStorage.setItem('lya_client_theme', themeIndex);

    let metaThemeColor = document.querySelector("meta[name='theme-color']");
    if (!metaThemeColor) {
      metaThemeColor = document.createElement('meta');
      metaThemeColor.name = 'theme-color';
      document.head.appendChild(metaThemeColor);
    }
    if (THEME_CLASSES[themeIndex] === 'dark') {
      metaThemeColor.content = '#111827';
    } else if (THEME_CLASSES[themeIndex] === 'theme-lya') {
      metaThemeColor.content = '#FAF6F0';
    } else {
      metaThemeColor.content = '#F9FAFB';
    }
  }, [themeIndex]);

  useEffect(() => {
    document.documentElement.style.fontSize = SIZES[sizeIndex]?.val || SIZES[0].val;
    localStorage.setItem('lya_client_size', sizeIndex);
  }, [sizeIndex]);

  const loadMenuData = useCallback(async (isBackground = false) => {
    try {
      if (!isBackground) {
        setIsLoading(true);
        setLoadError(false);
      }

      const ts = Date.now();
      const [catsRes, prodsRes, promosRes] = await Promise.all([
        client.get(`/menu/categories?_t=${ts}`),
        client.get(`/menu/products?_t=${ts}`),
        client.get(`/promotions?_t=${ts}`).catch(() => ({ data: [] }))
      ]);

      const rawCats = catsRes.data?.data || catsRes.data || [];
      const fetchedCats = Array.isArray(rawCats) ? rawCats : [];
      const hasTodas = fetchedCats.some(
        c => c.id === 'todas' || (c.name && c.name.trim().toLowerCase() === 'todas')
      );
      setCategories(hasTodas ? fetchedCats : [{ id: 'todas', name: 'Todas' }, ...fetchedCats]);

      const rawProds = prodsRes.data?.data || prodsRes.data || [];
      const prodsData = Array.isArray(rawProds) ? rawProds : [];
      const activeProducts = prodsData
        .filter(p => {
          const estado = p.isActive !== undefined ? p.isActive : p.disponible;
          return !(estado === false || estado === 0 || estado === '0');
        })
        .map(p => ({
          ...p,
          nombre: p.name || p.nombre || 'Sin Nombre',
          precio: parseFloat(p.basePrice || p.precio || 0),
          precioBase: parseFloat(p.basePrice || p.precio || 0),
          imagen: p.imageUrl || p.image || p.imagen || null,
          categoria: p.categoryId || p.categoria,
          stock: p.stockQuantity ?? p.stock ?? 0,
          controlarStock: p.controlarStock || false,
          isAgotado: p.isAgotado || false
        }));
      setProducts(activeProducts);

      const rawPromos = promosRes.data?.data || promosRes.data || [];
      setPromotions(Array.isArray(rawPromos) ? rawPromos : []);
    } catch (error) {
      console.error('Error al cargar menú público:', error);
      if (!isBackground) setLoadError(true);
    } finally {
      if (!isBackground) setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadMenuData(false);
  }, [loadMenuData]);

  useEffect(() => {
    const handleStockAdjustment = (updates) => {
      if (!Array.isArray(updates)) return;
      setProducts(prev =>
        prev.map(p => {
          const update = updates.find(u => u.id === p.id);
          if (!update) return p;
          const newStock = update.stock !== undefined ? update.stock : p.stock;
          let incomingAgotado = update.isAgotado !== undefined ? update.isAgotado : p.isAgotado;
          if (p.controlarStock && newStock <= 0) incomingAgotado = true;
          return { ...p, stock: newStock, isAgotado: incomingAgotado };
        })
      );
    };

    const handleBackgroundSync = () => loadMenuData(true);

    socket.on('stock:update', handleStockAdjustment);
    socket.on('pos:update', handleBackgroundSync);
    socket.on('menu:updated', handleBackgroundSync);
    socket.on('promotions:updated', handleBackgroundSync);

    return () => {
      socket.off('stock:update', handleStockAdjustment);
      socket.off('pos:update', handleBackgroundSync);
      socket.off('menu:updated', handleBackgroundSync);
      socket.off('promotions:updated', handleBackgroundSync);
    };
  }, [loadMenuData]);

  const validTodayPromos = useMemo(() => {
    const nowInChiapasStr = new Date().toLocaleString('en-US', { timeZone: 'America/Mexico_City' });
    const today = new Date(nowInChiapasStr).getDay();

    return promotions
      .filter(p => {
        const rawActive = p.isActive ?? p.is_active ?? p.status;
        if (rawActive !== true && rawActive !== 1 && rawActive !== 'true' && rawActive !== '1') return false;

        const daysRaw = p.validDays || p.valid_days;
        let validDaysAsNumbers = [];
        if (Array.isArray(daysRaw)) {
          validDaysAsNumbers = daysRaw.map(Number);
        } else if (typeof daysRaw === 'string') {
          try {
            validDaysAsNumbers = JSON.parse(daysRaw).map(Number);
          } catch (e) {
            validDaysAsNumbers = daysRaw.replace(/[\[\]]/g, '').split(',').map(n => Number(n.trim()));
          }
        }
        if (validDaysAsNumbers.length > 0 && !validDaysAsNumbers.includes(today)) return false;
        return true;
      })
      .map(p => {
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

        const matchingProducts = products.filter(prod =>
          triggerIds.includes(String(prod.id).toLowerCase())
        );

        return {
          promo: p,
          colorScheme: getPromoColor(p.id),
          products: matchingProducts,
          isCombinable: matchingProducts.length > 1,
          isTicketDiscount: false
        };
      })
      .filter(item => item.isTicketDiscount || item.products.length > 0);
  }, [promotions, products]);

  const activeTicketPromos = useMemo(() => {
    return validTodayPromos
      .filter(item => item.isTicketDiscount)
      .map(item => item.promo)
      .sort((a, b) => Number(a.minTicketAmount || a.min_ticket_amount || 0) - Number(b.minTicketAmount || b.min_ticket_amount || 0));
  }, [validTodayPromos]);

  const getPromoBadge = useCallback((productId, currentPrice = 0) => {
    const pid = String(productId).toLowerCase();
    const match = validTodayPromos.find(item => {
      if (item.isTicketDiscount) return false;
      const p = item.promo;
      const ids = (Array.isArray(p.applyToProducts) && p.applyToProducts.length > 0)
        ? p.applyToProducts.map(id => String(id).toLowerCase())
        : [String(p.productId || p.product_id || '').toLowerCase()];
      return ids.includes(pid);
    });

    if (!match) return null;
    const p = match.promo;
    const discountValue = Number(p.discountValue ?? p.discount_value ?? 0);
    let text = getShortPromoLabel(p);

    if (p.type === 'FIXED' && currentPrice > 0) {
      const finalPrice = Math.max(0, currentPrice - discountValue);
      const pct = ((currentPrice - finalPrice) / currentPrice) * 100;
      text = `-${Math.max(0, Math.round(pct))}% OFF`;
    }

    return {
      id: p.id,
      type: p.type,
      discountValue,
      text,
      isCombinable: match.isCombinable,
      promo: p
    };
  }, [validTodayPromos]);

  const getCategoryName = useCallback((categoryId) => {
    const cat = categories.find(c => c.id === categoryId);
    return cat ? cat.name : 'Delicia';
  }, [categories]);

  const handleTogglePromoFilter = (promo) => {
    if (!promo || promo.type === 'TICKET_DISCOUNT') {
      setPromoFiltro(null);
      return;
    }
    if (promoFiltro && String(promoFiltro.id) === String(promo.id)) {
      setPromoFiltro(null);
    } else {
      setPromoFiltro(promo);
    }
  };

  const activeCatObj = categories.find(c => c.id === activeCategory);
  const isTodasCategory = !activeCategory || activeCategory === 'todas' || (activeCatObj && activeCatObj.name?.trim().toLowerCase() === 'todas');

  const visibleProducts = useMemo(() => {
    let baseList = products;

    if (promoFiltro) {
      const pIdSingle = String(promoFiltro.productId || promoFiltro.product_id || '').toLowerCase();
      const triggerIds = (Array.isArray(promoFiltro.applyToProducts) && promoFiltro.applyToProducts.length > 0)
        ? promoFiltro.applyToProducts.map(id => String(id).toLowerCase())
        : [pIdSingle];
      baseList = products.filter(p => triggerIds.includes(String(p.id).toLowerCase()));
    } else if (!isTodasCategory) {
      baseList = products.filter(p => p.categoria === activeCategory);
    }

    const q = searchQuery.trim().toLowerCase();
    if (!q) return baseList;
    return baseList.filter(p =>
      String(p.nombre || '').toLowerCase().includes(q) ||
      String(getCategoryName(p.categoria) || '').toLowerCase().includes(q)
    );
  }, [products, promoFiltro, isTodasCategory, activeCategory, searchQuery, getCategoryName]);

  if (isLoading) {
    return (
      <ClientLoadingScreen
        title="Cargando Menú Digital..."
        subtitle="Preparando nuestras delicias"
      />
    );
  }

  if (loadError) {
    return (
      <div className="h-[100dvh] w-full flex flex-col items-center justify-center bg-gray-50 dark:bg-gray-900 lya:bg-[#FAF6F0] p-6">
        <div className="bg-white dark:bg-gray-800 lya:bg-[#F3EBE0] p-8 rounded-[2.5rem] shadow-xl max-w-sm w-full text-center border border-gray-100 dark:border-gray-700 lya:border-[#EADCC9]">
          <h2 className="text-xl font-black text-gray-900 dark:text-white lya:text-[#3E2723] mb-2">
            No pudimos cargar el menú
          </h2>
          <p className="text-sm font-medium text-gray-500 dark:text-gray-400 lya:text-[#7A6353] mb-6 text-center">
            Revisa tu conexión a internet e intenta de nuevo.
          </p>
          <motion.button
            whileTap={{ scale: 0.95 }}
            onClick={() => loadMenuData(false)}
            className="w-full py-3.5 rounded-2xl font-black text-sm bg-orange-500 lya:bg-[#78350F] text-white shadow-lg flex items-center justify-center gap-2 outline-none"
          >
            <RefreshCw size={18} />
            <span>Reintentar</span>
          </motion.button>
        </div>
      </div>
    );
  }

  const activeFilterColorScheme = promoFiltro ? getPromoColor(promoFiltro.id) : null;
  const isFilteredPromoCombinable = promoFiltro && Array.isArray(promoFiltro.applyToProducts) && promoFiltro.applyToProducts.length > 1;

  return (
    <div className="h-[100dvh] w-full flex flex-col transition-colors duration-300 bg-gray-50 dark:bg-gray-900 lya:bg-[#FAF6F0] text-gray-900 dark:text-gray-100 lya:text-[#3E2723] overflow-hidden">
      <div className="flex-1 flex flex-col w-full max-w-md mx-auto relative h-full overflow-hidden">
        {/* HEADER */}
        <header className="px-6 pt-6 pb-3 shrink-0 space-y-3.5 z-10 sticky top-0 bg-gray-50 dark:bg-gray-900 lya:bg-[#FAF6F0] border-b border-gray-200 dark:border-gray-800 lya:border-[#EADCC9] transition-colors">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-11 h-11 rounded-2xl overflow-hidden border-2 border-orange-500/20 dark:border-gray-700 lya:border-[#D9C4A9] shadow-sm bg-white shrink-0">
                <img src={logoLya} alt="Logo 𝓛𝔂𝓪" className="w-full h-full object-cover" />
              </div>
              <div className="min-w-0">
                <p className="text-[10px] font-bold text-gray-400 dark:text-gray-500 lya:text-[#7A6353] uppercase tracking-wider text-left">
                  Pastelería y Cafetería 𝓛𝔂𝓪
                </p>
                <h1 className="text-xl sm:text-2xl font-black text-gray-900 dark:text-white lya:text-[#3E2723] truncate text-left leading-tight">
                  Menú Digital
                </h1>
              </div>
            </div>

            <div className="flex flex-col items-end gap-1.5 shrink-0">
              <motion.button
                whileTap={{ scale: 0.95 }}
                onClick={() => setShowSettings(true)}
                className="w-9 h-9 flex items-center justify-center rounded-full bg-white dark:bg-gray-800 lya:bg-[#F3EBE0] border border-gray-200 dark:border-gray-700 lya:border-[#EADCC9] shadow-sm text-gray-600 dark:text-gray-400 lya:text-[#7A6353] md:hover:bg-gray-100 outline-none"
              >
                <Settings size={18} />
              </motion.button>
              <div className="flex items-center gap-1.5 px-2.5 py-1 bg-white dark:bg-gray-800 lya:bg-[#F3EBE0] border border-gray-200 dark:border-gray-700 lya:border-[#EADCC9] shadow-sm text-[10px] font-bold text-gray-700 dark:text-gray-300 lya:text-[#7A6353] rounded-full">
                <Eye size={12} className="text-orange-500 dark:text-orange-400 lya:text-[#78350F]" />
                <span>Solo Vista</span>
              </div>
            </div>
          </div>

          {/* BUSCADOR */}
          <div className="relative">
            <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400 dark:text-gray-500 lya:text-[#7A6353]" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Buscar café, frappé, pastel..."
              className="w-full pl-10 pr-9 py-2.5 rounded-2xl text-xs sm:text-sm font-bold bg-white dark:bg-gray-800 lya:bg-[#F3EBE0] border border-gray-200 dark:border-gray-700 lya:border-[#EADCC9] text-gray-800 dark:text-white lya:text-[#3E2723] placeholder:text-gray-400 dark:placeholder:text-gray-500 lya:placeholder:text-[#7A6353]/60 outline-none focus:border-orange-400 lya:focus:border-[#78350F] transition-colors shadow-sm"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 p-1 rounded-full"
              >
                <X size={14} />
              </button>
            )}
          </div>

          {/* CATEGORÍAS */}
          <div className="flex gap-2 overflow-x-auto custom-scrollbar pb-1.5 pt-0.5 -mx-6 px-6">
            {categories.map(cat => {
              const isSelected = (promoFiltro ? 'todas' : activeCategory) === cat.id;
              return (
                <motion.button
                  whileTap={{ scale: 0.95 }}
                  key={cat.id}
                  onClick={() => {
                    setActiveCategory(cat.id);
                    setPromoFiltro(null);
                  }}
                  className={`whitespace-nowrap px-4 py-2 rounded-xl font-bold text-xs transition-colors border outline-none select-none touch-manipulation ${
                    isSelected
                      ? 'bg-orange-500 dark:bg-orange-600 lya:bg-[#78350F] text-white border-transparent shadow-md'
                      : 'bg-white dark:bg-gray-800 lya:bg-[#F3EBE0] border-gray-200 dark:border-gray-700 lya:border-[#EADCC9] text-gray-600 dark:text-gray-400 lya:text-[#7A6353] shadow-sm'
                  }`}
                >
                  {cat.name}
                </motion.button>
              );
            })}
          </div>
        </header>

        {/* CONTENIDO DEL MENÚ */}
        <div className="flex-1 overflow-y-auto px-6 py-4 pb-16 custom-scrollbar">
          {/* Botón guía de promociones */}
          {validTodayPromos.length > 0 && (
            <div className="mb-3.5 flex items-center justify-center sm:justify-start">
              <motion.button
                type="button"
                whileTap={{ scale: 0.96 }}
                onClick={() => setShowPromoGuide(true)}
                className="w-full sm:w-auto px-4 py-3 bg-orange-50 dark:bg-orange-950/30 lya:bg-[#F3EBE0] text-orange-600 dark:text-orange-400 lya:text-[#78350F] border border-orange-200/80 dark:border-orange-800/40 lya:border-[#D9C4A9] rounded-[1.25rem] flex items-center justify-center gap-2.5 font-black text-xs sm:text-sm leading-normal md:hover:bg-orange-100 dark:md:hover:bg-orange-900/40 lya:md:hover:bg-[#EADCC9] transition-all shadow-sm outline-none select-none touch-manipulation"
              >
                <Sparkles size={17} className="shrink-0" />
                <span>Promociones de Hoy</span>
                <span className="px-2 py-0.5 text-[11px] rounded-full bg-orange-500 lya:bg-[#78350F] text-white font-black leading-none">
                  {validTodayPromos.length}
                </span>
              </motion.button>
            </div>
          )}

          {/* Cintillo de Descuento por Ticket */}
          {activeTicketPromos.length > 0 && !promoFiltro && (
            <div className="mb-4">
              <div
                onClick={() => setShowPromoGuide(true)}
                className="p-3.5 rounded-2xl bg-emerald-50/90 dark:bg-emerald-950/35 lya:bg-emerald-50/90 border border-emerald-200 dark:border-emerald-800/60 lya:border-emerald-300 flex flex-col gap-1.5 shadow-sm cursor-pointer active:scale-[0.99] transition-transform"
              >
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span className="px-2.5 py-0.5 rounded-full bg-emerald-600 text-white text-[10px] font-black uppercase tracking-wider flex items-center gap-1 shadow-sm">
                    <Receipt size={11} strokeWidth={2.5} />
                    {getShortPromoLabel(activeTicketPromos[0])}
                  </span>
                  <span className="text-xs font-black text-gray-900 dark:text-white lya:text-[#3E2723]">
                    {activeTicketPromos[0].name || 'Descuento en tu Ticket'}
                  </span>
                </div>
                <p className="text-[11px] font-bold text-gray-600 dark:text-gray-300 lya:text-[#5D4037] text-justify leading-relaxed">
                  {getPromoRuleDescription(activeTicketPromos[0])}
                </p>
              </div>
            </div>
          )}

          {/* Cintillo de filtro de promoción activo */}
          {promoFiltro && activeFilterColorScheme && (
            <motion.div
              key={`ro-banner-${promoFiltro.id}`}
              initial={{ opacity: 0, y: -8, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              transition={{ duration: 0.18, ease: 'easeOut' }}
              className="mb-4"
            >
              <div className={`p-3.5 rounded-[1.5rem] border-2 flex flex-col gap-2.5 shadow-sm ${activeFilterColorScheme.bannerBg}`}>
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className={`px-2.5 py-1 rounded-full text-[11px] font-black uppercase tracking-wider flex items-center gap-1 shrink-0 shadow-sm ${activeFilterColorScheme.badge}`}>
                      {isFilteredPromoCombinable ? <Layers size={12} strokeWidth={2.5} /> : <Tag size={12} strokeWidth={2.5} />}
                      {getShortPromoLabel(promoFiltro)}
                    </span>
                    <h4 className="text-xs sm:text-sm font-black text-gray-900 dark:text-white lya:text-[#3E2723]">
                      {promoFiltro.name || 'Promoción Activa'}
                    </h4>
                  </div>

                  <button
                    type="button"
                    onClick={() => setPromoFiltro(null)}
                    className="px-2.5 py-1.5 rounded-xl bg-white dark:bg-gray-800 lya:bg-[#FAF6F0] text-gray-700 dark:text-gray-200 lya:text-[#3E2723] text-[11px] font-black border border-gray-200 dark:border-gray-700 lya:border-[#D9C4A9] active:scale-95 flex items-center gap-1 shrink-0 shadow-sm transition-all"
                  >
                    <X size={13} strokeWidth={2.5} />
                    Ver todo
                  </button>
                </div>
                <p className="text-[11px] font-bold text-gray-600 dark:text-gray-300 lya:text-[#5D4037] leading-relaxed text-justify">
                  {getPromoRuleDescription(promoFiltro)}
                </p>
              </div>
            </motion.div>
          )}

          {/* LISTADO DE PRODUCTOS (SOLO LECTURA) */}
          {visibleProducts.length === 0 ? (
            <div className="text-center py-12 text-gray-400 dark:text-gray-500 lya:text-[#7A6353] font-medium text-sm">
              No se encontraron productos para mostrar.
            </div>
          ) : (
            <div
              key={`ro-grid-${activeCategory}-${promoFiltro?.id || 'all'}`}
              className="space-y-4"
            >
              {visibleProducts.map((product, idx) => {
                const hasImage = product.imagen && !product.imagen.includes('default-product');
                const isAgotado = product.isAgotado === true || (product.controlarStock === true && product.stock <= 0);
                const showScarcity = !isAgotado && product.controlarStock === true && product.stock > 0 && product.stock <= 10;

                const parsedOptions = parseProductOptions(product);
                const hasOptions =
                  parsedOptions.tamanos.length > 0 ||
                  parsedOptions.leches.length > 0 ||
                  parsedOptions.extras.length > 0;
                const isCustomizable = hasOptions && getProductModifiers(product).length > 0;
                const hasDescription = Boolean(product.description || product.descripcion);
                const isInspectable = !isAgotado && (isCustomizable || hasDescription);

                const baseOriginal = Number(product.precioBase || product.precio || 0);
                const promoData = !isAgotado ? getPromoBadge(product.id, baseOriginal) : null;
                const colorScheme = getPromoColor(promoData?.id);

                let displayOriginalPrice = null;
                let displayFinalPrice = baseOriginal;

                if (promoData?.type === 'FIXED') {
                  displayOriginalPrice = baseOriginal;
                  displayFinalPrice = Math.max(0, baseOriginal - Number(promoData.discountValue || 0));
                }

                const staggerDelay = Math.min(idx * 0.02, 0.2);

                return (
                  <motion.div
                    key={product.id}
                    initial={{ opacity: 0, scale: 0.96, y: 12 }}
                    animate={{ opacity: 1, scale: 1, y: 0 }}
                    transition={{ duration: 0.22, delay: staggerDelay, ease: [0.22, 1, 0.36, 1] }}
                    whileTap={isInspectable ? { scale: 0.98 } : {}}
                    onClick={() => {
                      if (isInspectable) setSelectedProduct(product);
                    }}
                    className={`relative flex items-center gap-4 p-3 rounded-[2rem] bg-white dark:bg-gray-800 lya:bg-[#F3EBE0] border-2 shadow-sm transition-[transform,box-shadow,border-color,background-color] duration-200 overflow-hidden outline-none touch-manipulation ${
                      isAgotado
                        ? 'border-gray-200 dark:border-gray-700 opacity-60 grayscale-[50%]'
                        : promoData
                          ? `${colorScheme.border} ${isInspectable ? 'cursor-pointer md:hover:scale-[1.01] md:hover:shadow-md' : ''}`
                          : `border-gray-100 dark:border-gray-700 lya:border-[#EADCC9] ${isInspectable ? 'cursor-pointer md:hover:scale-[1.01] md:hover:shadow-md dark:md:hover:bg-gray-700/80 lya:md:hover:bg-[#EADCC9]/30' : ''}`
                    }`}
                  >
                    {isAgotado && (
                      <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 z-20 w-[120%] pointer-events-none">
                        <div className="bg-red-500/95 dark:bg-red-600/95 backdrop-blur-md text-white text-center py-1.5 font-black tracking-widest uppercase transform -rotate-12 shadow-2xl border-y border-red-400/50 text-[10px]">
                          Agotado
                        </div>
                      </div>
                    )}

                    <div className="w-24 h-24 shrink-0 rounded-[1.25rem] overflow-hidden bg-gray-100 dark:bg-gray-900 lya:bg-[#EADCC9] border border-gray-100 dark:border-gray-700 lya:border-[#D9C4A9] flex items-center justify-center shadow-inner relative pointer-events-none">
                      {showScarcity && (
                        <div className="absolute top-1.5 right-1.5 z-10 bg-amber-500/95 backdrop-blur-md text-white text-[8px] font-black px-1.5 py-0.5 rounded-full shadow-lg border border-amber-400/50 flex items-center gap-0.5 animate-pulse">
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
                                handleTogglePromoFilter(promoData.promo);
                              }}
                              className={`inline-flex items-center gap-1 text-[10px] font-black px-2.5 py-1 rounded-full shadow-sm uppercase tracking-wider transition-transform active:scale-95 outline-none touch-manipulation ${colorScheme.badge} ${
                                promoFiltro && String(promoFiltro.id) === String(promoData.id) ? 'ring-2 ring-gray-900 dark:ring-white lya:ring-[#3E2723]' : ''
                              }`}
                            >
                              {promoData.isCombinable ? (
                                <Layers size={10} strokeWidth={3} />
                              ) : promoData.type === 'NxM' || promoData.type === 'BOGO' ? (
                                <Gift size={10} strokeWidth={2.5} />
                              ) : (
                                <Tag size={10} strokeWidth={3} />
                              )}
                              <span>{promoData.text}</span>
                            </button>
                          )}

                          {isCustomizable && !isAgotado && (
                            <span className="inline-flex items-center gap-1 text-[10px] font-bold text-orange-600 dark:text-orange-400 bg-orange-100 dark:bg-orange-900/20 lya:bg-[#EADCC9] px-2.5 py-1 rounded-full border border-orange-200 dark:border-orange-800/30 lya:border-transparent">
                              <SlidersHorizontal size={10} /> Ver opciones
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
                              <span className={`font-black text-lg tracking-tight block text-left ${colorScheme.text}`}>
                                ${displayFinalPrice.toFixed(2)}
                              </span>
                            </>
                          ) : (
                            <span className={`font-black text-lg tracking-tight block text-left ${isAgotado ? 'text-gray-400 dark:text-gray-600' : 'text-gray-900 dark:text-white lya:text-[#5D4037]'}`}>
                              ${displayFinalPrice.toFixed(2)}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  </motion.div>
                );
              })}
            </div>
          )}

          {/* Pie informativo */}
          <div className="mt-8 pt-4 border-t border-gray-200/70 dark:border-gray-800 lya:border-[#EADCC9] text-center">
            <p className="text-[11px] font-bold text-gray-400 dark:text-gray-500 lya:text-[#7A6353]">
              Menú de consulta • Precios sujetos a disponibilidad en barra
            </p>
          </div>
        </div>
      </div>

      {/* MODAL DE OPCIONES SOLO LECTURA */}
      <AnimatePresence>
        {selectedProduct && (
          <ReadOnlyProductModal
            product={selectedProduct}
            getPromoBadge={getPromoBadge}
            onClose={() => setSelectedProduct(null)}
          />
        )}
      </AnimatePresence>

      {/* MODAL GUÍA DE PROMOCIONES */}
      <AnimatePresence>
        {showPromoGuide && (
          <div className="fixed inset-0 z-[10000] flex items-center justify-center p-3 sm:p-6 bg-black/60 dark:bg-black/80 backdrop-blur-sm">
            <motion.div
              initial={{ opacity: 0, scale: 0.94, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.94, y: 20 }}
              transition={{ duration: 0.2, ease: 'easeOut' }}
              className="bg-white dark:bg-gray-900 lya:bg-[#FAF6F0] max-w-xl w-full max-h-[90dvh] rounded-[2rem] sm:rounded-[2.5rem] shadow-2xl p-5 sm:p-7 flex flex-col border border-gray-100 dark:border-gray-800 lya:border-[#EADCC9] overflow-hidden"
            >
              <div className="flex items-start justify-between gap-3 pb-4 border-b border-gray-100 dark:border-gray-800 lya:border-[#EADCC9] shrink-0">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="h-11 w-11 sm:h-12 sm:w-12 rounded-2xl bg-orange-100 dark:bg-orange-900/30 lya:bg-[#EADCC9] text-orange-500 lya:text-[#78350F] flex items-center justify-center shrink-0">
                    <Sparkles size={22} strokeWidth={2.5} />
                  </div>
                  <div className="text-left min-w-0">
                    <h3 className="text-base sm:text-xl font-black text-gray-900 dark:text-white lya:text-[#3E2723] tracking-tight leading-snug">
                      Promociones Activas Hoy
                    </h3>
                    <p className="text-xs font-bold text-gray-500 dark:text-gray-400 lya:text-[#7A6353] leading-snug">
                      Colores combinables y reglas por cuenta
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setShowPromoGuide(false)}
                  className="p-2.5 rounded-2xl bg-gray-100 dark:bg-gray-800 lya:bg-[#F3EBE0] text-gray-500 dark:text-gray-400 lya:text-[#7A6353] md:hover:bg-gray-200 dark:md:hover:bg-gray-700 transition-colors outline-none shrink-0"
                >
                  <X size={18} />
                </button>
              </div>

              <div className="flex-1 overflow-y-auto custom-scrollbar pr-1.5 my-4 pb-2 space-y-4 text-left">
                <div className="p-3.5 rounded-2xl bg-amber-50/85 dark:bg-amber-950/30 lya:bg-[#F3EBE0] border border-amber-200 dark:border-amber-800/50 lya:border-[#D9C4A9] flex items-start gap-2.5">
                  <ShieldAlert size={18} className="text-amber-600 dark:text-amber-400 lya:text-[#78350F] shrink-0 mt-0.5" />
                  <p className="text-[11px] font-bold text-gray-700 dark:text-gray-200 lya:text-[#5D4037] text-justify leading-relaxed">
                    Los productos con etiqueta del <strong>mismo color</strong> se pueden combinar dentro de una misma cuenta mientras siga sin pagar, incluso si pides en varias rondas. Toca cualquier etiqueta en el menú para ver todos los productos participantes.
                  </p>
                </div>

                <div className="space-y-3">
                  {validTodayPromos.map(({ promo, colorScheme, products: promoProducts, isCombinable, isTicketDiscount }) => {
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
                              Mín. ${minAmount.toFixed(2)}
                            </span>
                          ) : (
                            <button
                              type="button"
                              onClick={() => {
                                setPromoFiltro(promo);
                                setShowPromoGuide(false);
                              }}
                              className={`px-3 py-1.5 rounded-xl text-[11px] font-black flex items-center justify-center gap-1.5 shadow-sm active:scale-95 shrink-0 ${colorScheme.btn}`}
                            >
                              <Filter size={12} strokeWidth={2.5} />
                              Ver en el menú
                            </button>
                          )}
                        </div>

                        <p className="text-[11px] sm:text-xs font-bold text-gray-700 dark:text-gray-200 lya:text-[#5D4037] mb-2 leading-relaxed text-justify">
                          {getPromoRuleDescription(promo)}
                        </p>

                        {!isTicketDiscount && (
                          <div className="flex flex-wrap gap-1.5">
                            {promoProducts.map(prod => (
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
              </div>

              <button
                type="button"
                onClick={() => setShowPromoGuide(false)}
                className="w-full py-3.5 bg-gray-900 dark:bg-white lya:bg-[#78350F] text-white dark:text-gray-900 lya:text-white font-black rounded-2xl transition-colors outline-none shrink-0"
              >
                Entendido
              </button>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* MODAL DE AJUSTES UNIFICADO (SIN ABANDONAR MESA) */}
      <AnimatePresence>
        {showSettings && (
          <ClientSettingsModal
            themeIndex={themeIndex}
            sizeIndex={sizeIndex}
            cycleTheme={cycleTheme}
            cycleSize={cycleSize}
            onClose={() => setShowSettings(false)}
            showLogout={false}
          />
        )}
      </AnimatePresence>
    </div>
  );
}

export default ReadOnlyMenuView;