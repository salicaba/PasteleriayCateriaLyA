// frontend/src/modules/admin/views/PromotionsLabelsModal.jsx
import React, { useState, useEffect, useMemo } from 'react';
import { motion } from 'framer-motion';
import {
  X, Tag, Loader2, Plus, Minus, FileDown, Palette, Grid3X3,
  CheckSquare, Square, RotateCcw, Layers, Sparkles, ShieldAlert
} from 'lucide-react';
import logoLya from '../../../assets/logo.jpeg';
import {
  PROMO_LABEL_PRESETS,
  PROMO_PILLARS,
  PROMO_WARNING_RULES,
  isPromoActiveFlag,
  getPromoShortLabel,
  getPromoRuleText,
  getPromoTypeLabel,
  getPromoAccentHex,
  formatPromoDaysShort,
  getPromoProductNames,
  getPromoRewardNames,
  downloadPromotionsLabelsPdf,
} from '../utils/promotionsLabelsPdf';

// ==========================================
// 🏷️ TARJETA VISUAL DE VISTA PREVIA EN VIVO
// ==========================================
const PromoLabelVisualCard = ({
  item,
  products,
  isLya,
  showProducts,
  showDays,
  showFooterNote,
  showCutGuides,
  onClick,
}) => {
  const effectiveSingle =
    item.mode === 'single_promo'
      ? item.promo
      : item.mode === 'promos_only' && (item.promos || []).length === 1
        ? item.promos[0]
        : null;

  return (
    <div
      onClick={onClick}
      className={`${onClick ? 'cursor-pointer' : ''} rounded-2xl p-3 border-2 transition-colors select-none flex flex-col gap-2 ${
        showCutGuides ? 'border-dashed' : 'border-solid'
      } ${
        isLya
          ? 'bg-[#FAF6F0] border-[#DEC6A7] text-[#3E2723]'
          : 'bg-white border-gray-300 text-gray-900'
      }`}
    >
      {/* Cabecera */}
      <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-black/10">
        <div className="flex items-center gap-2 min-w-0">
          <img
            src={logoLya}
            alt="Logo Lya"
            className={`w-7 h-7 rounded-full object-cover shrink-0 border-2 ${
              isLya ? 'border-[#78350F]' : 'border-gray-800'
            }`}
          />
          <div className="min-w-0">
            <p className="text-[10px] font-black leading-none truncate">
              𝓛𝔂𝓪 Pastelería & Cafetería
            </p>
            <p
              className={`text-[8.5px] font-bold leading-tight truncate mt-0.5 ${
                isLya ? 'text-[#78350F]' : 'text-gray-500'
              }`}
            >
              {item.subtitle}
            </p>
          </div>
        </div>
        <span
          className={`px-2 py-0.5 rounded-full text-[7.5px] font-black uppercase tracking-wider text-white shrink-0 ${
            isLya ? 'bg-[#78350F]' : 'bg-gray-800'
          }`}
        >
          {item.pillLabel}
        </span>
      </div>

      {/* MODO 1: SOLO REGLAMENTO */}
      {item.mode === 'rules_only' && (
        <div className="space-y-1.5">
          <div className="grid grid-cols-2 gap-1">
            {PROMO_PILLARS.map((p) => (
              <div
                key={p.num}
                className={`rounded-lg p-1.5 border text-[8px] ${
                  isLya ? 'bg-[#F3EBE0] border-[#E5D5C0]' : 'bg-gray-50 border-gray-200'
                }`}
              >
                <div className="flex items-center gap-1 font-black mb-0.5">
                  <span
                    style={{ backgroundColor: isLya ? p.colorHex : '#1f2937' }}
                    className="w-3.5 h-3.5 rounded text-white flex items-center justify-center text-[7px] shrink-0"
                  >
                    {p.num}
                  </span>
                  <span className="truncate">{p.title}</span>
                </div>
                <p className="text-[7.5px] leading-snug opacity-80 line-clamp-2">{p.shortText}</p>
              </div>
            ))}
          </div>

          <div
            className={`rounded-lg p-1.5 border ${
              isLya ? 'bg-[#FDF8EE] border-[#DEC6A7]' : 'bg-amber-50/60 border-gray-200'
            }`}
          >
            <p
              className={`text-[7.5px] font-black flex items-center gap-1 mb-1 ${
                isLya ? 'text-[#78350F]' : 'text-gray-800'
              }`}
            >
              <ShieldAlert size={9} /> Unión de Cuentas y Ruptura
            </p>
            <div className="grid grid-cols-2 gap-1">
              {PROMO_WARNING_RULES.map((r, idx) => (
                <div key={idx} className="bg-white rounded p-1 border border-black/5">
                  <p
                    style={{ color: isLya ? r.titleColorLya : r.titleColorInk }}
                    className="text-[7px] font-black truncate"
                  >
                    {r.title}
                  </p>
                  <p className="text-[6.8px] text-gray-600 line-clamp-2 leading-tight mt-0.5">
                    {r.shortText}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* MODO DESTACADO: TARJETA INDIVIDUAL (O SOLO PROMOS CUANDO HAY 1 ACTIVA) */}
      {effectiveSingle && (
        <div className="space-y-1.5">
          <div
            style={{ backgroundColor: getPromoAccentHex(effectiveSingle.type, isLya) }}
            className="rounded-xl p-2.5 text-center text-white"
          >
            <p className="text-sm font-black leading-none">{getPromoShortLabel(effectiveSingle)}</p>
            <p className="text-[9px] font-bold opacity-95 truncate mt-1">{effectiveSingle.name}</p>
          </div>

          <div
            className={`rounded-xl p-2 bg-white border text-[8.5px] leading-snug text-center ${
              isLya ? 'border-[#E6CEB6]' : 'border-gray-200'
            }`}
          >
            <p className="font-bold line-clamp-2">{getPromoRuleText(effectiveSingle)}</p>
          </div>

          {showProducts && (
            <div
              className={`rounded-xl p-2 border space-y-1 ${
                isLya ? 'bg-[#F3EBE0]/80 border-[#E6CEB6]' : 'bg-gray-50 border-gray-200'
              }`}
            >
              <p
                style={{ color: getPromoAccentHex(effectiveSingle.type, isLya) }}
                className="text-[7px] font-black uppercase tracking-wider text-center"
              >
                {effectiveSingle.type === 'TICKET_DISCOUNT' ? 'Aplica en' : 'Productos Participantes'}
              </p>
              <div className="flex flex-wrap justify-center gap-1">
                {(effectiveSingle.type === 'TICKET_DISCOUNT'
                  ? ['Todos los productos del menú']
                  : getPromoProductNames(effectiveSingle, products).slice(0, 4)
                ).map((prodName, idx) => (
                  <span
                    key={idx}
                    className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-white border border-black/10 text-[7.5px] font-bold max-w-full truncate"
                  >
                    <span
                      style={{ backgroundColor: getPromoAccentHex(effectiveSingle.type, isLya) }}
                      className="w-1.5 h-1.5 rounded-full shrink-0"
                    />
                    <span className="truncate">{prodName}</span>
                  </span>
                ))}
                {effectiveSingle.type !== 'TICKET_DISCOUNT' &&
                  getPromoProductNames(effectiveSingle, products).length > 4 && (
                    <span className="px-1.5 py-0.5 rounded-full bg-black/5 text-[7.5px] font-black">
                      +{getPromoProductNames(effectiveSingle, products).length - 4} más
                    </span>
                  )}
              </div>
              {effectiveSingle.type === 'BOGO' && getPromoRewardNames(effectiveSingle, products).length > 0 && (
                <div className="pt-1 border-t border-black/5 flex flex-wrap justify-center gap-1">
                  {getPromoRewardNames(effectiveSingle, products)
                    .slice(0, 3)
                    .map((rew, idx) => (
                      <span
                        key={idx}
                        className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 text-[7px] font-bold"
                      >
                        🎁 {rew}
                      </span>
                    ))}
                </div>
              )}
            </div>
          )}

          {showDays && (
            <p
              className={`text-center text-[8px] font-black truncate ${
                isLya ? 'text-[#78350F]' : 'text-gray-600'
              }`}
            >
              Válido: {formatPromoDaysShort(effectiveSingle)}
            </p>
          )}
        </div>
      )}

      {/* MODO 2: SOLO PROMOS ACTIVAS (2+ PROMOS) */}
      {item.mode === 'promos_only' && !effectiveSingle && (
        <div className="space-y-1.5">
          {(item.promos || []).slice(0, 3).map((promo) => {
            const pNames = showProducts ? getPromoProductNames(promo, products) : [];
            const accentHex = getPromoAccentHex(promo.type, isLya);
            return (
              <div
                key={promo.id}
                style={{ borderLeftColor: accentHex }}
                className={`rounded-xl p-2 bg-white border border-l-[3px] text-[9px] space-y-1 ${
                  isLya ? 'border-[#E6CEB6]' : 'border-gray-200'
                }`}
              >
                <div className="flex items-center gap-1.5">
                  <span
                    style={{ backgroundColor: accentHex }}
                    className="px-1.5 py-0.5 rounded-full text-[7.5px] font-black text-white shrink-0"
                  >
                    {getPromoShortLabel(promo)}
                  </span>
                  <span className="font-black truncate">{promo.name}</span>
                </div>
                <p className="text-[8px] opacity-80 line-clamp-2 leading-snug">
                  {getPromoRuleText(promo)}
                </p>
                {showProducts && (promo.type === 'TICKET_DISCOUNT' || pNames.length > 0) && (
                  <div className="rounded-lg p-1.5 bg-black/[0.03] flex flex-wrap gap-1">
                    {(promo.type === 'TICKET_DISCOUNT' ? ['Todo el menú'] : pNames.slice(0, 3)).map((n, i) => (
                      <span
                        key={i}
                        className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-white border border-black/10 text-[7px] font-bold"
                      >
                        <span
                          style={{ backgroundColor: accentHex }}
                          className="w-1.5 h-1.5 rounded-full shrink-0"
                        />
                        {n}
                      </span>
                    ))}
                    {pNames.length > 3 && (
                      <span className="text-[7px] font-black opacity-70 self-center">
                        +{pNames.length - 3}
                      </span>
                    )}
                  </div>
                )}
                {showDays && (
                  <p
                    className={`text-[7.5px] font-black truncate ${
                      isLya ? 'text-[#78350F]' : 'text-gray-600'
                    }`}
                  >
                    Válido: {formatPromoDaysShort(promo)}
                  </p>
                )}
              </div>
            );
          })}
          {(item.promos || []).length > 3 && (
            <p className="text-[8.5px] font-bold text-center opacity-70">
              +{item.promos.length - 3} promoción(es) activa(s) más
            </p>
          )}
        </div>
      )}

      {/* MODO 3: COMBO (PROMOS + REGLAS) */}
      {item.mode === 'combo' && (
        <div className="space-y-1.5">
          <div className="space-y-1">
            {(item.promos || []).slice(0, 2).map((promo) => {
              const pNames = showProducts ? getPromoProductNames(promo, products) : [];
              const accentHex = getPromoAccentHex(promo.type, isLya);
              return (
                <div
                  key={promo.id}
                  style={{ borderLeftColor: accentHex }}
                  className={`rounded-lg p-1.5 bg-white border border-l-[3px] space-y-1 ${
                    isLya ? 'border-[#E6CEB6]' : 'border-gray-200'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1.5">
                    <span className="text-[8.5px] font-black truncate">{promo.name}</span>
                    <span
                      style={{ backgroundColor: accentHex }}
                      className="px-1.5 py-0.5 rounded-full text-[7px] font-black text-white shrink-0"
                    >
                      {getPromoShortLabel(promo)}
                    </span>
                  </div>
                  {showProducts && pNames.length > 0 && (
                    <div className="flex flex-wrap gap-1">
                      {pNames.slice(0, 3).map((n, i) => (
                        <span
                          key={i}
                          className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-black/[0.03] border border-black/10 text-[7px] font-bold"
                        >
                          <span
                            style={{ backgroundColor: accentHex }}
                            className="w-1.5 h-1.5 rounded-full shrink-0"
                          />
                          {n}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
            {(item.promos || []).length > 2 && (
              <p className="text-[7.5px] font-bold text-center opacity-65">
                +{item.promos.length - 2} promo(s) más incluidas
              </p>
            )}
          </div>

          <div
            className={`rounded-xl p-2 border text-[8px] space-y-0.5 ${
              isLya ? 'bg-[#FDF8EE] border-[#DEC6A7]' : 'bg-gray-50 border-gray-200'
            }`}
          >
            <p className={`font-black flex items-center gap-1 ${isLya ? 'text-[#78350F]' : 'text-gray-800'}`}>
              <Sparkles size={9} /> Reglas por cuenta incluidas
            </p>
            <p className="text-[7.5px] opacity-80 leading-snug">
              Mismo color combinable · Misma cuenta sin pagar (varias rondas) · Unión solo aplica Descuento por Ticket.
            </p>
          </div>
        </div>
      )}

      {/* Pie opcional */}
      {showFooterNote && (
        <div
          className={`rounded-xl px-2 py-1 text-[8px] font-bold text-center leading-tight ${
            isLya ? 'bg-[#F1E6D6] text-[#6D3B1A]' : 'bg-gray-100 text-gray-700'
          }`}
        >
          También puedes ordenar directo con tu mesero indicando tu cuenta.
        </div>
      )}
    </div>
  );
};

// ==========================================
// 🚀 MODAL PRINCIPAL: PROMOCIONES Y REGLAS EN HOJA CARTA (PDF)
// Homologado 1:1 con AccountsLabelsModal / QRs / Etiquetas
// ==========================================
export const PromotionsLabelsModal = ({
  isOpen,
  onClose,
  promotions = [],
  products = [],
  showToast,
}) => {
  const [modeFilter, setModeFilter] = useState('ALL');
  const [labelCounts, setLabelCounts] = useState({});

  const [presetKey, setPresetKey] = useState('tent'); // 'poster' (1) | 'tent' (2) | 'medium' (4)
  const [labelTheme, setLabelTheme] = useState('lya'); // 'lya' | 'ink_saver'
  const [showProducts, setShowProducts] = useState(true);
  const [showDays, setShowDays] = useState(true);
  const [showFooterNote, setShowFooterNote] = useState(true);
  const [showCutGuides, setShowCutGuides] = useState(true);
  const [isGeneratingPdf, setIsGeneratingPdf] = useState(false);

  const activePromotions = useMemo(
    () => (promotions || []).filter((p) => isPromoActiveFlag(p)),
    [promotions]
  );

  // Catálogo de tarjetas imprimibles
  const allCardItems = useMemo(() => {
    const list = [
      {
        id: 'rules_only',
        mode: 'rules_only',
        badge: 'Solo Reglamento',
        pillLabel: 'Guía Mesa',
        subtitle: 'Funciones de Promociones y Reglas por Cuenta',
      },
    ];

    if (activePromotions.length > 0) {
      list.push(
        {
          id: 'combo_all',
          mode: 'combo',
          badge: 'Promos + Reglas',
          pillLabel: 'Combo',
          subtitle: `${activePromotions.length} promo(s) activa(s) y reglas clave`,
          promos: activePromotions,
        },
        {
          id: 'promos_all',
          mode: 'promos_only',
          badge: 'Solo Promos Activas',
          pillLabel: 'Activas',
          subtitle: `Listado de ${activePromotions.length} promoción(es)`,
          promos: activePromotions,
        }
      );

      activePromotions.forEach((promo) => {
        list.push({
          id: `single_${promo.id}`,
          mode: 'single_promo',
          badge: getPromoTypeLabel(promo.type),
          pillLabel: getPromoShortLabel(promo),
          subtitle: promo.name || 'Promoción Activa',
          promo,
        });
      });
    }

    return list;
  }, [activePromotions]);

  useEffect(() => {
    if (!isOpen) return;
    setModeFilter('ALL');
    setLabelCounts({ rules_only: 2 });
  }, [isOpen]);

  const filteredCards = useMemo(() => {
    if (modeFilter === 'ALL') return allCardItems;
    return allCardItems.filter((item) => item.mode === modeFilter);
  }, [allCardItems, modeFilter]);

  const resolvedQueue = useMemo(() => {
    const list = [];
    allCardItems.forEach((item) => {
      const qty = Number(labelCounts[item.id]) || 0;
      if (qty > 0) list.push({ item, qty });
    });
    return list;
  }, [allCardItems, labelCounts]);

  const totalLabelsSelected = useMemo(
    () => resolvedQueue.reduce((acc, entry) => acc + entry.qty, 0),
    [resolvedQueue]
  );

  const currentPreset = PROMO_LABEL_PRESETS[presetKey];
  const labelsPerPage = currentPreset.cols * currentPreset.rows;
  const totalPages = totalLabelsSelected > 0 ? Math.ceil(totalLabelsSelected / labelsPerPage) : 0;

  const toggleItemSelection = (id) => {
    setLabelCounts((prev) => {
      const current = Number(prev[id]) || 0;
      if (current > 0) {
        const next = { ...prev };
        delete next[id];
        return next;
      }
      return { ...prev, [id]: 1 };
    });
  };

  const adjustItemQty = (id, delta) => {
    setLabelCounts((prev) => {
      const nextQty = Math.max(0, Math.min(200, (Number(prev[id]) || 0) + delta));
      if (nextQty <= 0) {
        const next = { ...prev };
        delete next[id];
        return next;
      }
      return { ...prev, [id]: nextQty };
    });
  };

  const setItemQty = (id, rawQty) => {
    const parsed = Math.max(0, Math.min(200, parseInt(rawQty, 10) || 0));
    setLabelCounts((prev) => {
      if (parsed <= 0) {
        const next = { ...prev };
        delete next[id];
        return next;
      }
      return { ...prev, [id]: parsed };
    });
  };

  const handleSelectAllVisible = () => {
    setLabelCounts((prev) => {
      const next = { ...prev };
      filteredCards.forEach((item) => {
        if (!next[item.id] || next[item.id] <= 0) next[item.id] = 1;
      });
      return next;
    });
  };

  const handleClearSelection = () => setLabelCounts({});

  const handleDownloadPdf = async () => {
    if (isGeneratingPdf) return;
    if (totalLabelsSelected === 0) {
      showToast?.('Selecciona al menos una tarjeta y su cantidad antes de descargar', 'error');
      return;
    }

    setIsGeneratingPdf(true);
    try {
      const { totalLabels, totalPages: pages } = await downloadPromotionsLabelsPdf(resolvedQueue, {
        products,
        presetKey,
        labelTheme,
        showProducts,
        showDays,
        showFooterNote,
        showCutGuides,
        filePrefix: 'Promociones-y-Reglas-Lya',
      });

      showToast?.(
        `PDF descargado (${totalLabels} tarjeta${totalLabels !== 1 ? 's' : ''} en ${pages} hoja${pages > 1 ? 's' : ''} Carta)`,
        'success'
      );
    } catch (error) {
      console.error('Error al generar PDF de promociones:', error);
      showToast?.('Ocurrió un error al generar el PDF', 'error');
    } finally {
      setIsGeneratingPdf(false);
    }
  };

  if (!isOpen) return null;

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      onClick={() => !isGeneratingPdf && onClose()}
      className="fixed inset-0 bg-black/60 backdrop-blur-sm z-[120] flex items-center justify-center p-3 sm:p-4"
    >
      <motion.div
        initial={{ scale: 0.95, y: 20 }}
        animate={{ scale: 1, y: 0 }}
        exit={{ scale: 0.95, y: 20 }}
        transition={{ duration: 0.25, ease: 'easeOut' }}
        onClick={(e) => e.stopPropagation()}
        className="bg-gray-50 dark:bg-gray-950 lya:bg-lya-bg w-full max-w-5xl rounded-[2rem] sm:rounded-[2.5rem] shadow-2xl overflow-hidden flex flex-col h-[92vh] border border-gray-200/80 dark:border-gray-800 lya:border-lya-border/40 relative"
      >
        {/* 1. HEADER */}
        <div className="p-5 sm:p-6 md:px-8 border-b border-gray-200 dark:border-gray-800 lya:border-lya-border/40 flex justify-between items-center gap-4 bg-white dark:bg-gray-900 lya:bg-lya-surface shrink-0">
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="bg-orange-100 dark:bg-orange-900/30 lya:bg-lya-primary/20 text-orange-600 dark:text-orange-400 lya:text-lya-primary p-3 rounded-2xl border border-orange-200/60 dark:border-orange-800/40 lya:border-lya-primary/30 shrink-0">
              <FileDown size={24} strokeWidth={2.5} />
            </div>
            <div className="min-w-0">
              <h2 className="text-lg sm:text-2xl font-black text-gray-800 dark:text-white lya:text-lya-text tracking-tight leading-tight">
                Promociones y Reglas (Hoja Carta)
              </h2>
              <p className="text-xs sm:text-sm font-medium text-gray-500 dark:text-gray-400 lya:text-lya-text/60 mt-0.5 leading-snug">
                Imprime el reglamento, tus promos activas o tarjetas individuales en el tamaño que prefieras
              </p>
            </div>
          </div>

          <motion.button
            type="button"
            whileTap={{ scale: 0.95 }}
            disabled={isGeneratingPdf}
            onClick={onClose}
            className="p-2.5 sm:p-3 bg-gray-100 md:hover:bg-gray-200 dark:bg-gray-800 dark:md:hover:bg-gray-700 lya:bg-lya-border/30 lya:md:hover:bg-lya-border/50 text-gray-600 dark:text-gray-400 lya:text-lya-text/60 rounded-xl transition-colors outline-none shrink-0 disabled:opacity-50"
          >
            <X size={20} />
          </motion.button>
        </div>

        {/* 2. FILTROS DE DISEÑO + ACCIONES RÁPIDAS */}
        <div className="px-5 sm:px-6 md:px-8 py-3.5 bg-gray-50/90 dark:bg-gray-950/90 lya:bg-lya-bg border-b border-gray-200/70 dark:border-gray-800 lya:border-lya-border/30 flex flex-wrap items-center justify-between gap-2.5 shrink-0">
          <div className="flex flex-wrap bg-white dark:bg-gray-900 lya:bg-lya-surface p-1 rounded-xl border border-gray-200 dark:border-gray-800 lya:border-lya-border/40 gap-1">
            {[
              { id: 'ALL', label: `Todos (${allCardItems.length})` },
              { id: 'rules_only', label: 'Reglamento' },
              ...(activePromotions.length > 0
                ? [
                    { id: 'combo', label: 'Promos + Reglas' },
                    { id: 'promos_only', label: 'Promos Activas' },
                    { id: 'single_promo', label: `Individuales (${activePromotions.length})` },
                  ]
                : []),
            ].map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setModeFilter(opt.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-black transition-all ${
                  modeFilter === opt.id
                    ? 'bg-orange-500 lya:bg-lya-primary text-white shadow-sm'
                    : 'text-gray-500 dark:text-gray-400 lya:text-lya-text/60'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleSelectAllVisible}
              disabled={filteredCards.length === 0}
              className="px-3.5 py-2 rounded-xl bg-white dark:bg-gray-900 lya:bg-lya-surface border border-gray-200 dark:border-gray-800 lya:border-lya-border/40 text-xs font-black text-gray-700 dark:text-gray-200 lya:text-lya-text md:hover:border-orange-400 flex items-center gap-1.5 disabled:opacity-50 transition-colors"
            >
              <CheckSquare size={15} className="text-orange-500 lya:text-lya-primary" />
              <span>Marcar todos</span>
            </button>
            <button
              type="button"
              onClick={handleClearSelection}
              disabled={totalLabelsSelected === 0}
              className="px-3.5 py-2 rounded-xl bg-white dark:bg-gray-900 lya:bg-lya-surface border border-gray-200 dark:border-gray-800 lya:border-lya-border/40 text-xs font-black text-gray-500 dark:text-gray-400 md:hover:text-red-500 flex items-center gap-1.5 disabled:opacity-40 transition-colors"
            >
              <RotateCcw size={14} />
              <span>Limpiar</span>
            </button>
          </div>
        </div>

        {/* 3. CONFIGURACIÓN DE HOJA CARTA (TAMAÑOS + TEMA + OPCIONES) */}
        <div className="px-5 sm:px-6 md:px-8 py-3 bg-white dark:bg-gray-900 lya:bg-lya-surface border-b border-gray-100 dark:border-gray-800 lya:border-lya-border/30 space-y-2.5 shrink-0">
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex flex-wrap items-center gap-1.5">
              <Grid3X3 size={14} className="text-gray-400 shrink-0" />
              <div className="flex flex-wrap bg-gray-100 dark:bg-gray-800 lya:bg-lya-bg p-1 rounded-xl gap-1">
                {Object.values(PROMO_LABEL_PRESETS).map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => setPresetKey(preset.id)}
                    className={`px-2.5 py-1.5 rounded-lg text-[11px] font-black transition-all ${
                      presetKey === preset.id
                        ? 'bg-orange-500 lya:bg-lya-primary text-white shadow-sm'
                        : 'text-gray-600 dark:text-gray-300 lya:text-lya-text/70'
                    }`}
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-center gap-1.5">
              <Palette size={14} className="text-gray-400 shrink-0" />
              <div className="flex bg-gray-100 dark:bg-gray-800 lya:bg-lya-bg p-1 rounded-xl gap-1">
                <button
                  type="button"
                  onClick={() => setLabelTheme('lya')}
                  className={`px-2.5 py-1.5 rounded-lg text-[11px] font-black transition-all ${
                    labelTheme === 'lya'
                      ? 'bg-[#78350F] text-white shadow-sm'
                      : 'text-gray-600 dark:text-gray-300 lya:text-lya-text/70'
                  }`}
                >
                  Color 𝓛𝔂𝓪
                </button>
                <button
                  type="button"
                  onClick={() => setLabelTheme('ink_saver')}
                  className={`px-2.5 py-1.5 rounded-lg text-[11px] font-black transition-all ${
                    labelTheme === 'ink_saver'
                      ? 'bg-gray-900 dark:bg-white text-white dark:text-gray-900 shadow-sm'
                      : 'text-gray-600 dark:text-gray-300 lya:text-lya-text/70'
                  }`}
                >
                  Ahorro Tinta
                </button>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs font-bold text-gray-600 dark:text-gray-300 lya:text-lya-text pt-0.5">
            <label className="flex items-center gap-1.5 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={showProducts}
                onChange={(e) => setShowProducts(e.target.checked)}
                className="accent-orange-500 w-4 h-4 rounded"
              />
              <span>Mostrar productos participantes</span>
            </label>
            <label className="flex items-center gap-1.5 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={showDays}
                onChange={(e) => setShowDays(e.target.checked)}
                className="accent-orange-500 w-4 h-4 rounded"
              />
              <span>Mostrar días válidos</span>
            </label>
            <label className="flex items-center gap-1.5 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={showFooterNote}
                onChange={(e) => setShowFooterNote(e.target.checked)}
                className="accent-orange-500 w-4 h-4 rounded"
              />
              <span>Mostrar nota de pedido con mesero</span>
            </label>
            <label className="flex items-center gap-1.5 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={showCutGuides}
                onChange={(e) => setShowCutGuides(e.target.checked)}
                className="accent-orange-500 w-4 h-4 rounded"
              />
              <span>Mostrar líneas de recorte</span>
            </label>
          </div>
        </div>

        {/* 4. CUADRÍCULA DE TARJETAS CON VISTA PREVIA Y COPIAS */}
        <div className="flex-1 overflow-y-auto p-5 sm:p-6 md:px-8 custom-scrollbar">
          {filteredCards.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-16 text-center">
              <Tag size={48} className="text-gray-300 dark:text-gray-700 mb-3" />
              <p className="text-sm font-bold text-gray-500">
                No hay tarjetas disponibles para este filtro.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 pb-6">
              {filteredCards.map((item) => {
                const qty = Number(labelCounts[item.id]) || 0;
                const isSelected = qty > 0;

                return (
                  <div
                    key={item.id}
                    className={`rounded-3xl p-4 bg-white dark:bg-gray-900 lya:bg-lya-surface border-2 transition-all flex flex-col gap-3 shadow-sm ${
                      isSelected
                        ? 'border-orange-500 dark:border-orange-500 lya:border-lya-primary shadow-orange-500/10'
                        : 'border-gray-100 dark:border-gray-800 lya:border-lya-border/30'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => toggleItemSelection(item.id)}
                        className="flex items-center gap-2 min-w-0 text-left outline-none"
                      >
                        {isSelected ? (
                          <CheckSquare size={18} className="text-orange-500 lya:text-lya-primary shrink-0" />
                        ) : (
                          <Square size={18} className="text-gray-300 dark:text-gray-600 shrink-0" />
                        )}
                        <span className="text-[11px] font-black uppercase tracking-wider text-gray-500 dark:text-gray-400 truncate">
                          {item.badge}
                        </span>
                      </button>

                      {isSelected && (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-orange-100 dark:bg-orange-900/30 text-orange-600 dark:text-orange-400 lya:bg-lya-primary/15 lya:text-lya-primary shrink-0">
                          {qty} copia{qty !== 1 ? 's' : ''}
                        </span>
                      )}
                    </div>

                    <PromoLabelVisualCard
                      item={item}
                      products={products}
                      isLya={labelTheme === 'lya'}
                      showProducts={showProducts}
                      showDays={showDays}
                      showFooterNote={showFooterNote}
                      showCutGuides={showCutGuides}
                      onClick={() => toggleItemSelection(item.id)}
                    />

                    <div className="flex items-center justify-between gap-2 pt-1 mt-auto">
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => adjustItemQty(item.id, -1)}
                          disabled={qty <= 0}
                          className="w-8 h-8 rounded-xl bg-gray-100 md:hover:bg-gray-200 dark:bg-gray-800 dark:md:hover:bg-gray-700 lya:bg-lya-bg text-gray-700 dark:text-gray-200 flex items-center justify-center disabled:opacity-35 transition-colors active:scale-90"
                        >
                          <Minus size={14} strokeWidth={2.5} />
                        </button>
                        <input
                          type="number"
                          min="0"
                          max="200"
                          value={qty === 0 ? '' : qty}
                          placeholder="0"
                          onChange={(e) => setItemQty(item.id, e.target.value)}
                          className="w-14 h-8 text-center rounded-xl bg-gray-50 dark:bg-gray-800 lya:bg-lya-bg border border-gray-200 dark:border-gray-700 lya:border-lya-border/40 font-black text-sm text-gray-800 dark:text-white lya:text-lya-text outline-none focus:border-orange-500"
                        />
                        <button
                          type="button"
                          onClick={() => adjustItemQty(item.id, 1)}
                          className="w-8 h-8 rounded-xl bg-orange-500 md:hover:bg-orange-600 lya:bg-lya-primary text-white flex items-center justify-center transition-colors active:scale-90"
                        >
                          <Plus size={14} strokeWidth={2.5} />
                        </button>
                      </div>

                      <div className="flex items-center gap-1">
                        {[2, 4].map((inc) => (
                          <button
                            key={inc}
                            type="button"
                            onClick={() => adjustItemQty(item.id, inc)}
                            className="px-2 py-1.5 rounded-lg text-[11px] font-black bg-gray-100 md:hover:bg-orange-100 dark:bg-gray-800 dark:md:hover:bg-orange-900/30 lya:bg-lya-bg text-gray-600 dark:text-gray-300 md:hover:text-orange-600 transition-colors active:scale-95"
                          >
                            +{inc}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* 5. FOOTER DE DESCARGA PDF */}
        <div className="p-4 sm:px-8 sm:py-4 bg-white dark:bg-gray-900 lya:bg-lya-surface border-t border-gray-200 dark:border-gray-800 lya:border-lya-border/30 flex flex-col sm:flex-row items-center justify-between gap-3 shrink-0">
          <div className="text-xs sm:text-sm font-bold text-gray-600 dark:text-gray-300 lya:text-lya-text text-center sm:text-left">
            {totalLabelsSelected > 0 ? (
              <span className="flex items-center justify-center sm:justify-start gap-1.5 flex-wrap">
                <Layers size={15} className="text-orange-500 lya:text-lya-primary shrink-0" />
                <strong className="font-black text-orange-600 dark:text-orange-400 lya:text-lya-primary">
                  {totalLabelsSelected} tarjeta{totalLabelsSelected !== 1 ? 's' : ''}
                </strong>
                <span>({resolvedQueue.length} diseño{resolvedQueue.length !== 1 ? 's' : ''}) ·</span>
                <strong className="font-black">
                  {totalPages} hoja{totalPages !== 1 ? 's' : ''} Carta
                </strong>
                <span>({currentPreset.shortLabel} · {currentPreset.usageHint})</span>
              </span>
            ) : (
              <span className="text-gray-400 dark:text-gray-500">
                Elige el reglamento, promos activas o tarjetas individuales y la cantidad de copias.
              </span>
            )}
          </div>

          <motion.button
            type="button"
            whileTap={{ scale: 0.96 }}
            disabled={isGeneratingPdf || totalLabelsSelected === 0}
            onClick={handleDownloadPdf}
            className="w-full sm:w-auto px-6 py-3 rounded-xl bg-orange-500 md:hover:bg-orange-600 dark:bg-orange-600 lya:bg-lya-primary text-white font-black text-xs sm:text-sm flex items-center justify-center gap-2 shadow-lg shadow-orange-500/30 disabled:opacity-50 disabled:shadow-none disabled:cursor-not-allowed transition-all outline-none"
          >
            {isGeneratingPdf ? (
              <>
                <Loader2 size={18} className="animate-spin" />
                <span>Generando PDF...</span>
              </>
            ) : (
              <>
                <FileDown size={18} strokeWidth={2.5} />
                <span>Descargar PDF (Hoja Carta)</span>
              </>
            )}
          </motion.button>
        </div>
      </motion.div>
    </motion.div>
  );
};