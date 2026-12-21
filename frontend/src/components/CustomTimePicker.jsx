// frontend/src/components/CustomTimePicker.jsx
import React, { useState, useRef, useEffect, useCallback, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { Clock, X, RotateCcw, Check } from 'lucide-react';

// Orden cronológico dentro de cada periodo (12 a.m. -> 11 a.m. / 12 p.m. -> 11 p.m.)
const HOURS_12 = [12, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
const MINUTES_60 = Array.from({ length: 60 }, (_, i) => i);
const QUICK_MINUTES = [0, 15, 30, 45];

const pad2 = (n) => String(n).padStart(2, '0');

const parseHHMM = (str) => {
  if (!str || typeof str !== 'string') return null;
  const match = str.trim().match(/^(\d{1,2}):(\d{2})/);
  if (!match) return null;
  const hour24 = Number(match[1]);
  const minute = Number(match[2]);
  if (hour24 < 0 || hour24 > 23 || minute < 0 || minute > 59) return null;
  return {
    hour24,
    minute,
    totalMinutes: hour24 * 60 + minute,
    hhmm: `${pad2(hour24)}:${pad2(minute)}`,
  };
};

const formatHHMMFromTotal = (total) => {
  const clamped = Math.max(0, Math.min(1439, total));
  const h = Math.floor(clamped / 60);
  const m = clamped % 60;
  return `${pad2(h)}:${pad2(m)}`;
};

const to12Hour = (hour24) => ({
  period: hour24 >= 12 ? 'PM' : 'AM',
  hour12: hour24 % 12 === 0 ? 12 : hour24 % 12,
});

const to24Hour = (hour12, period) => {
  if (period === 'AM') return hour12 === 12 ? 0 : hour12;
  return hour12 === 12 ? 12 : hour12 + 12;
};

const formatDisplayTime = (hhmmStr) => {
  const parsed = parseHHMM(hhmmStr);
  if (!parsed) return '';
  const { hour12, period } = to12Hour(parsed.hour24);
  return `${pad2(hour12)}:${pad2(parsed.minute)} ${period === 'AM' ? 'a.m.' : 'p.m.'}`;
};

export const CustomTimePicker = ({
  value = '',
  onChange,
  min = '',
  max = '',
  placeholder = 'HH:MM',
  disabled = false,
  allowClear = false,
  showIcon = true,
  align = 'auto', // 'auto' | 'left' | 'right' | 'center'
  className = '',
  buttonClassName = '',
  iconClassName = '',
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [isMobile, setIsMobile] = useState(
    typeof window !== 'undefined' ? window.innerWidth < 640 : false
  );
  const [popoverStyle, setPopoverStyle] = useState({
    top: 0,
    left: 0,
    openUp: false,
  });

  const containerRef = useRef(null);
  const buttonRef = useRef(null);
  const popoverRef = useRef(null);
  const hoursListRef = useRef(null);
  const minutesListRef = useRef(null);

  const parsedValue = useMemo(() => parseHHMM(value), [value]);
  const parsedMin = useMemo(() => parseHHMM(min), [min]);
  const parsedMax = useMemo(() => parseHHMM(max), [max]);

  const minTotal = parsedMin ? parsedMin.totalMinutes : null;
  const maxTotal = parsedMax ? parsedMax.totalMinutes : null;

  // Valor de trabajo cuando el input está vacío al abrir
  const activeTime = useMemo(() => {
    if (parsedValue) return parsedValue;
    if (parsedMin) return parsedMin;
    const now = new Date();
    const fallbackTotal = now.getHours() * 60 + now.getMinutes();
    return parseHHMM(formatHHMMFromTotal(fallbackTotal));
  }, [parsedValue, parsedMin]);

  const { hour12: activeHour12, period: activePeriod } = useMemo(
    () => to12Hour(activeTime.hour24),
    [activeTime.hour24]
  );

  const clampTotal = useCallback(
    (total) => {
      let next = Math.max(0, Math.min(1439, total));
      if (minTotal !== null && next < minTotal) next = minTotal;
      if (maxTotal !== null && next > maxTotal) next = maxTotal;
      return next;
    },
    [minTotal, maxTotal]
  );

  const isPeriodDisabled = useCallback(
    (period) => {
      const start = period === 'AM' ? 0 : 720;
      const end = period === 'AM' ? 719 : 1439;
      if (minTotal !== null && end < minTotal) return true;
      if (maxTotal !== null && start > maxTotal) return true;
      return false;
    },
    [minTotal, maxTotal]
  );

  const isHour12Disabled = useCallback(
    (hour12, period) => {
      const h24 = to24Hour(hour12, period);
      const start = h24 * 60;
      const end = h24 * 60 + 59;
      if (minTotal !== null && end < minTotal) return true;
      if (maxTotal !== null && start > maxTotal) return true;
      return false;
    },
    [minTotal, maxTotal]
  );

  const isMinuteDisabled = useCallback(
    (hour24, minute) => {
      const total = hour24 * 60 + minute;
      if (minTotal !== null && total < minTotal) return true;
      if (maxTotal !== null && total > maxTotal) return true;
      return false;
    },
    [minTotal, maxTotal]
  );

  // Posicionamiento inteligente respetando escala dinámica de useUiSize (rem)
  const updatePosition = useCallback(() => {
    if (typeof window === 'undefined') return;
    const mobile = window.innerWidth < 640;
    setIsMobile(mobile);
    if (mobile || !buttonRef.current) return;

    const rect = buttonRef.current.getBoundingClientRect();
    const rootFontSize =
      parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;

    const popoverWidth = 19.5 * rootFontSize;
    const estimatedHeight = 23.5 * rootFontSize;
    const margin = 12;

    const spaceBelow = window.innerHeight - rect.bottom;
    const spaceAbove = rect.top;
    const openUp = spaceBelow < estimatedHeight && spaceAbove > spaceBelow;

    let left = rect.left;
    if (align === 'right') {
      left = rect.right - popoverWidth;
    } else if (align === 'center') {
      left = rect.left + rect.width / 2 - popoverWidth / 2;
    }

    left = Math.max(margin, Math.min(left, window.innerWidth - popoverWidth - margin));

    setPopoverStyle({
      top: openUp ? rect.top - 8 : rect.bottom + 8,
      left,
      openUp,
    });
  }, [align]);

  useEffect(() => {
    if (!isOpen) return;
    updatePosition();

    const handleClickOutside = (e) => {
      if (isMobile) return;
      const inButton = containerRef.current && containerRef.current.contains(e.target);
      const inPopover = popoverRef.current && popoverRef.current.contains(e.target);
      if (!inButton && !inPopover) {
        setIsOpen(false);
      }
    };

    const handleKeyDown = (e) => {
      if (e.key === 'Escape') setIsOpen(false);
    };

    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    window.addEventListener('resize', updatePosition);
    window.addEventListener('scroll', updatePosition, true);

    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('resize', updatePosition);
      window.removeEventListener('scroll', updatePosition, true);
    };
  }, [isOpen, isMobile, updatePosition]);

  // Centra suavemente solo las columnas internas al abrir (sin mover el scroll de la página)
  const centerActiveInList = useCallback((listEl, dataAttr, targetVal) => {
    if (!listEl) return;
    const activeBtn = listEl.querySelector(`[data-${dataAttr}="${targetVal}"]`);
    if (!activeBtn) return;
    const targetTop =
      activeBtn.offsetTop - listEl.clientHeight / 2 + activeBtn.clientHeight / 2;
    listEl.scrollTop = Math.max(0, targetTop);
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    const frame = requestAnimationFrame(() => {
      centerActiveInList(hoursListRef.current, 'hour', activeHour12);
      centerActiveInList(minutesListRef.current, 'minute', activeTime.minute);
    });
    return () => cancelAnimationFrame(frame);
  }, [isOpen, centerActiveInList]); // Solo al abrir para no brincar mientras navega

  const handleSelectPeriod = (nextPeriod) => {
    if (isPeriodDisabled(nextPeriod)) return;
    const h24 = to24Hour(activeHour12, nextPeriod);
    const nextTotal = clampTotal(h24 * 60 + activeTime.minute);
    onChange?.(formatHHMMFromTotal(nextTotal));
  };

  const handleSelectHour12 = (nextHour12) => {
    if (isHour12Disabled(nextHour12, activePeriod)) return;
    const h24 = to24Hour(nextHour12, activePeriod);
    const minInHour = Math.max(h24 * 60, minTotal ?? 0);
    const maxInHour = Math.min(h24 * 60 + 59, maxTotal ?? 1439);
    const candidate = h24 * 60 + activeTime.minute;
    const clamped = Math.max(minInHour, Math.min(maxInHour, candidate));
    onChange?.(formatHHMMFromTotal(clamped));
  };

  const handleSelectMinute = (nextMinute) => {
    if (isMinuteDisabled(activeTime.hour24, nextMinute)) return;
    onChange?.(`${pad2(activeTime.hour24)}:${pad2(nextMinute)}`);
  };

  const handleConfirm = () => {
    if (!parsedValue) {
      onChange?.(formatHHMMFromTotal(clampTotal(activeTime.totalMinutes)));
    }
    setIsOpen(false);
  };

  const handleClear = () => {
    onChange?.('');
    setIsOpen(false);
  };

  const displayLabel = formatDisplayTime(value);

  const timeCard = (
    <div
      ref={popoverRef}
      className="w-[min(19.5rem,calc(100vw-1.5rem))] sm:w-[19.5rem] bg-white dark:bg-gray-900 lya:bg-lya-surface rounded-3xl shadow-2xl shadow-gray-900/15 dark:shadow-black/50 lya:shadow-lya-border/25 border border-gray-100 dark:border-gray-800 lya:border-lya-border/40 p-4 select-none overflow-hidden"
    >
      {/* Cabecera: vista digital + switch AM/PM */}
      <div className="flex items-center justify-between gap-2 mb-3">
        <div className="flex items-center gap-1.5 bg-gray-50 dark:bg-gray-800/80 lya:bg-lya-bg px-3 py-1.5 rounded-2xl border border-gray-100 dark:border-gray-800 lya:border-lya-border/30">
          <Clock size={14} className="text-orange-500 lya:text-lya-primary shrink-0" />
          <span className="text-base font-black tracking-tight tabular-nums text-gray-800 dark:text-white lya:text-lya-text">
            {pad2(activeHour12)}:{pad2(activeTime.minute)}
          </span>
        </div>

        <div className="flex items-center gap-1 bg-gray-100 dark:bg-gray-800 lya:bg-lya-bg p-1 rounded-xl border border-gray-200/60 dark:border-gray-700/60 lya:border-lya-border/30">
          {[
            { id: 'AM', label: 'a.m.' },
            { id: 'PM', label: 'p.m.' },
          ].map((p) => {
            const isSelected = activePeriod === p.id;
            const isDisabled = isPeriodDisabled(p.id);
            return (
              <button
                key={p.id}
                type="button"
                disabled={isDisabled}
                onClick={() => handleSelectPeriod(p.id)}
                className={`px-2.5 py-1 rounded-lg text-xs font-black transition-all outline-none ${
                  isSelected
                    ? 'bg-orange-500 text-white lya:bg-lya-primary lya:text-lya-text shadow-sm'
                    : isDisabled
                    ? 'text-gray-300 dark:text-gray-600 lya:text-lya-text/25 cursor-not-allowed'
                    : 'text-gray-600 dark:text-gray-300 lya:text-lya-text/70 hover:text-gray-900 dark:hover:text-white'
                }`}
              >
                {p.label}
              </button>
            );
          })}
        </div>

        {isMobile && (
          <button
            type="button"
            onClick={() => setIsOpen(false)}
            aria-label="Cerrar selector de hora"
            className="w-8 h-8 rounded-xl flex items-center justify-center text-gray-400 hover:text-gray-600 dark:hover:text-white bg-gray-100 dark:bg-gray-800 lya:bg-lya-bg lya:text-lya-text/70 active:scale-95 transition-all outline-none shrink-0"
          >
            <X size={15} />
          </button>
        )}
      </div>

      {/* Atajos rápidos de minutos (:00, :15, :30, :45) */}
      <div className="grid grid-cols-4 gap-1.5 mb-3">
        {QUICK_MINUTES.map((qm) => {
          const isSelected = activeTime.minute === qm && Boolean(parsedValue);
          const isDisabled = isMinuteDisabled(activeTime.hour24, qm);
          return (
            <button
              key={qm}
              type="button"
              disabled={isDisabled}
              onClick={() => {
                handleSelectMinute(qm);
                centerActiveInList(minutesListRef.current, 'minute', qm);
              }}
              className={`py-1.5 rounded-xl text-[11px] font-black tabular-nums transition-all outline-none ${
                isSelected
                  ? 'bg-orange-100 dark:bg-orange-900/35 lya:bg-lya-secondary/35 text-orange-700 dark:text-orange-300 lya:text-lya-text ring-1 ring-orange-400/60 lya:ring-lya-secondary'
                  : isDisabled
                  ? 'bg-gray-50 dark:bg-gray-800/40 lya:bg-lya-bg/50 text-gray-300 dark:text-gray-700 lya:text-lya-text/20 cursor-not-allowed'
                  : 'bg-gray-50 dark:bg-gray-800/70 lya:bg-lya-bg text-gray-600 dark:text-gray-300 lya:text-lya-text/80 hover:bg-orange-50 dark:hover:bg-gray-800 lya:hover:bg-lya-secondary/20 active:scale-95'
              }`}
            >
              :{pad2(qm)}
            </button>
          );
        })}
      </div>

      {/* Dos columnas desplazables: Hora (12h) y Minutos (00-59) */}
      <div className="grid grid-cols-2 gap-2.5">
        {/* Columna Horas */}
        <div className="flex flex-col">
          <span className="text-center text-[10px] font-extrabold uppercase tracking-widest text-gray-400 dark:text-gray-500 lya:text-lya-text/50 mb-1.5">
            Hora
          </span>
          <div
            ref={hoursListRef}
            className="h-44 overflow-y-auto custom-scrollbar space-y-1 p-1 rounded-2xl bg-gray-50/80 dark:bg-gray-950/60 lya:bg-lya-bg/60 border border-gray-100 dark:border-gray-800/80 lya:border-lya-border/25"
          >
            {HOURS_12.map((h12) => {
              const isSelected = activeHour12 === h12;
              const isDisabled = isHour12Disabled(h12, activePeriod);
              return (
                <button
                  key={h12}
                  type="button"
                  data-hour={h12}
                  disabled={isDisabled}
                  onClick={() => handleSelectHour12(h12)}
                  className={`w-full py-2 rounded-xl text-xs font-bold tabular-nums transition-all outline-none ${
                    isSelected
                      ? 'bg-orange-500 text-white lya:bg-lya-primary lya:text-lya-text font-black shadow-md shadow-orange-500/25 lya:shadow-lya-primary/35'
                      : isDisabled
                      ? 'text-gray-300 dark:text-gray-700 lya:text-lya-text/20 cursor-not-allowed'
                      : 'text-gray-700 dark:text-gray-200 lya:text-lya-text hover:bg-white dark:hover:bg-gray-800 lya:hover:bg-lya-surface active:scale-95'
                  }`}
                >
                  {pad2(h12)}
                </button>
              );
            })}
          </div>
        </div>

        {/* Columna Minutos */}
        <div className="flex flex-col">
          <span className="text-center text-[10px] font-extrabold uppercase tracking-widest text-gray-400 dark:text-gray-500 lya:text-lya-text/50 mb-1.5">
            Minuto
          </span>
          <div
            ref={minutesListRef}
            className="h-44 overflow-y-auto custom-scrollbar space-y-1 p-1 rounded-2xl bg-gray-50/80 dark:bg-gray-950/60 lya:bg-lya-bg/60 border border-gray-100 dark:border-gray-800/80 lya:border-lya-border/25"
          >
            {MINUTES_60.map((m) => {
              const isSelected = activeTime.minute === m;
              const isDisabled = isMinuteDisabled(activeTime.hour24, m);
              return (
                <button
                  key={m}
                  type="button"
                  data-minute={m}
                  disabled={isDisabled}
                  onClick={() => handleSelectMinute(m)}
                  className={`w-full py-2 rounded-xl text-xs font-bold tabular-nums transition-all outline-none ${
                    isSelected
                      ? 'bg-orange-500 text-white lya:bg-lya-primary lya:text-lya-text font-black shadow-md shadow-orange-500/25 lya:shadow-lya-primary/35'
                      : isDisabled
                      ? 'text-gray-300 dark:text-gray-700 lya:text-lya-text/20 cursor-not-allowed'
                      : 'text-gray-700 dark:text-gray-200 lya:text-lya-text hover:bg-white dark:hover:bg-gray-800 lya:hover:bg-lya-surface active:scale-95'
                  }`}
                >
                  {pad2(m)}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Pie con acciones */}
      <div className="mt-3 pt-3 border-t border-gray-100 dark:border-gray-800 lya:border-lya-border/30 flex items-center justify-between gap-2">
        {allowClear && value ? (
          <button
            type="button"
            onClick={handleClear}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold text-gray-500 dark:text-gray-400 lya:text-lya-text/70 hover:bg-gray-100 dark:hover:bg-gray-800 lya:hover:bg-lya-bg transition-colors outline-none"
          >
            <RotateCcw size={13} />
            Limpiar
          </button>
        ) : (
          <span className="text-[11px] font-bold text-gray-400 dark:text-gray-500 lya:text-lya-text/50 px-1 truncate">
            {displayLabel || 'Elige una hora'}
          </span>
        )}

        <button
          type="button"
          onClick={handleConfirm}
          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-black bg-orange-50 dark:bg-orange-900/25 lya:bg-lya-secondary/25 text-orange-600 dark:text-orange-400 lya:text-lya-text hover:bg-orange-100 dark:hover:bg-orange-900/40 lya:hover:bg-lya-secondary/40 active:scale-95 transition-all outline-none"
        >
          <Check size={13} strokeWidth={3} />
          Listo
        </button>
      </div>
    </div>
  );

  return (
    <div ref={containerRef} className={`relative ${className}`}>
      <button
        ref={buttonRef}
        type="button"
        disabled={disabled}
        onClick={() => setIsOpen((prev) => !prev)}
        className={`w-full flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl bg-white dark:bg-gray-900 lya:bg-lya-surface border text-xs sm:text-sm font-bold text-gray-800 dark:text-white lya:text-lya-text transition-all outline-none cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
          isOpen
            ? 'border-orange-400 dark:border-orange-500 lya:border-lya-primary ring-2 ring-orange-500/15 lya:ring-lya-primary/25 shadow-sm'
            : 'border-gray-200 dark:border-gray-800 lya:border-lya-border/40 md:hover:border-gray-300 dark:md:hover:border-gray-700'
        } ${buttonClassName}`}
      >
        <div className="flex items-center gap-2 min-w-0">
          {showIcon && (
            <Clock
              size={16}
              className={`shrink-0 transition-colors ${
                iconClassName ||
                (isOpen
                  ? 'text-orange-500 lya:text-lya-primary'
                  : 'text-gray-400 dark:text-gray-500 lya:text-lya-text/50')
              }`}
            />
          )}
          <span
            className={`truncate tabular-nums ${
              !displayLabel
                ? 'text-gray-400 dark:text-gray-500 lya:text-lya-text/45 font-semibold'
                : ''
            }`}
          >
            {displayLabel || placeholder}
          </span>
        </div>
      </button>

      {typeof document !== 'undefined' &&
        createPortal(
          <AnimatePresence>
            {isOpen &&
              (isMobile ? (
                <motion.div
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.15 }}
                  onClick={(e) => {
                    if (e.target === e.currentTarget) setIsOpen(false);
                  }}
                  className="fixed inset-0 z-[9999] bg-black/45 backdrop-blur-[2px] flex items-center justify-center p-3"
                >
                  <motion.div
                    initial={{ opacity: 0, scale: 0.94, y: 12 }}
                    animate={{ opacity: 1, scale: 1, y: 0 }}
                    exit={{ opacity: 0, scale: 0.94, y: 12 }}
                    transition={{ duration: 0.18, ease: 'easeOut' }}
                  >
                    {timeCard}
                  </motion.div>
                </motion.div>
              ) : (
                <motion.div
                  initial={{ opacity: 0, y: popoverStyle.openUp ? 6 : -6, scale: 0.98 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: popoverStyle.openUp ? 6 : -6, scale: 0.98 }}
                  transition={{ duration: 0.15, ease: 'easeOut' }}
                  style={{
                    position: 'fixed',
                    top: popoverStyle.top,
                    left: popoverStyle.left,
                    transform: popoverStyle.openUp ? 'translateY(-100%)' : undefined,
                  }}
                  className="z-[9999]"
                >
                  {timeCard}
                </motion.div>
              ))}
          </AnimatePresence>,
          document.body
        )}
    </div>
  );
};

export default CustomTimePicker;