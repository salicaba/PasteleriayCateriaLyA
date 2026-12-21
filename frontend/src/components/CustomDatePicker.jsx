// frontend/src/components/CustomDatePicker.jsx
import React, { useState, useRef, useEffect, useCallback, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Calendar as CalendarIcon,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  X,
  RotateCcw,
} from 'lucide-react';

const DAYS_SHORT = ['Do', 'Lu', 'Ma', 'Mi', 'Ju', 'Vi', 'Sá'];
const MONTHS_FULL = [
  'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
  'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre',
];
const MONTHS_SHORT = [
  'Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun',
  'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic',
];

// Helpers sin bugs de zona horaria (siempre trabajan en fecha local YYYY-MM-DD)
const pad2 = (n) => String(n).padStart(2, '0');

const formatYMD = (year, monthIndex, day) =>
  `${year}-${pad2(monthIndex + 1)}-${pad2(day)}`;

const getLocalTodayYMD = () => {
  const now = new Date();
  return formatYMD(now.getFullYear(), now.getMonth(), now.getDate());
};

const parseYMD = (str) => {
  if (!str || typeof str !== 'string') return null;
  const match = str.trim().match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!match) return null;
  const year = Number(match[1]);
  const monthIndex = Number(match[2]) - 1;
  const day = Number(match[3]);
  const test = new Date(year, monthIndex, day);
  if (
    test.getFullYear() !== year ||
    test.getMonth() !== monthIndex ||
    test.getDate() !== day
  ) {
    return null;
  }
  return { year, monthIndex, day, ymd: formatYMD(year, monthIndex, day) };
};

const formatDisplayDate = (ymdStr, mode = 'numeric') => {
  const parsed = parseYMD(ymdStr);
  if (!parsed) return '';
  const { year, monthIndex, day } = parsed;
  if (mode === 'short') {
    return `${pad2(day)} ${MONTHS_SHORT[monthIndex]} ${year}`;
  }
  if (mode === 'long') {
    return `${day} de ${MONTHS_FULL[monthIndex].toLowerCase()}, ${year}`;
  }
  return `${pad2(day)}/${pad2(monthIndex + 1)}/${year}`;
};

export const CustomDatePicker = ({
  value = '',
  onChange,
  min = '',
  max = '',
  placeholder = 'DD/MM/AAAA',
  disabled = false,
  allowClear = false,
  showTodayButton = true,
  showIcon = true,
  displayFormat = 'numeric', // 'numeric' | 'short' | 'long'
  align = 'auto',            // 'auto' | 'left' | 'right' | 'center'
  rangeStart = '',           // opcional: sombrea rango en vistas de 2 fechas
  rangeEnd = '',
  className = '',
  buttonClassName = '',
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [viewMode, setViewMode] = useState('days'); // 'days' | 'months' | 'years'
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

  const todayYMD = useMemo(() => getLocalTodayYMD(), [isOpen]);
  const parsedValue = useMemo(() => parseYMD(value), [value]);
  const parsedToday = useMemo(() => parseYMD(todayYMD), [todayYMD]);

  const [viewYear, setViewYear] = useState(
    () => parsedValue?.year ?? parsedToday.year
  );
  const [viewMonth, setViewMonth] = useState(
    () => parsedValue?.monthIndex ?? parsedToday.monthIndex
  );

  // Sincroniza el mes visible cada vez que se abre el calendario
  useEffect(() => {
    if (isOpen) {
      const base = parseYMD(value) || parseYMD(getLocalTodayYMD());
      setViewYear(base.year);
      setViewMonth(base.monthIndex);
      setViewMode('days');
    }
  }, [isOpen, value]);

  // Posicionamiento inteligente respetando la escala dinámica de useUiSize (rem)
  const updatePosition = useCallback(() => {
    if (typeof window === 'undefined') return;
    const mobile = window.innerWidth < 640;
    setIsMobile(mobile);
    if (mobile || !buttonRef.current) return;

    const rect = buttonRef.current.getBoundingClientRect();
    const rootFontSize =
      parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;

    const popoverWidth = 19.5 * rootFontSize;
    const estimatedHeight = 23 * rootFontSize;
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

    // Clamping para que nunca se salga por derecha ni izquierda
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

  const isDateDisabled = useCallback(
    (ymd) => {
      if (min && ymd < min) return true;
      if (max && ymd > max) return true;
      return false;
    },
    [min, max]
  );

  const isMonthDisabled = useCallback(
    (year, monthIndex) => {
      const firstDay = formatYMD(year, monthIndex, 1);
      const lastDayNum = new Date(year, monthIndex + 1, 0).getDate();
      const lastDay = formatYMD(year, monthIndex, lastDayNum);
      if (min && lastDay < min) return true;
      if (max && firstDay > max) return true;
      return false;
    },
    [min, max]
  );

  const isYearDisabled = useCallback(
    (year) => {
      if (min && `${year}-12-31` < min) return true;
      if (max && `${year}-01-01` > max) return true;
      return false;
    },
    [min, max]
  );

  // Cuadrícula fija de 42 días (6 filas) para evitar saltos de altura al cambiar de mes
  const calendarDays = useMemo(() => {
    const firstWeekday = new Date(viewYear, viewMonth, 1).getDay();
    const daysInCurrent = new Date(viewYear, viewMonth + 1, 0).getDate();
    const prevMonthYear = viewMonth === 0 ? viewYear - 1 : viewYear;
    const prevMonthIdx = viewMonth === 0 ? 11 : viewMonth - 1;
    const daysInPrev = new Date(prevMonthYear, prevMonthIdx + 1, 0).getDate();

    const nextMonthYear = viewMonth === 11 ? viewYear + 1 : viewYear;
    const nextMonthIdx = viewMonth === 11 ? 0 : viewMonth + 1;

    const cells = [];

    for (let i = firstWeekday - 1; i >= 0; i--) {
      const day = daysInPrev - i;
      cells.push({
        day,
        ymd: formatYMD(prevMonthYear, prevMonthIdx, day),
        inCurrentMonth: false,
      });
    }

    for (let day = 1; day <= daysInCurrent; day++) {
      cells.push({
        day,
        ymd: formatYMD(viewYear, viewMonth, day),
        inCurrentMonth: true,
      });
    }

    const remaining = 42 - cells.length;
    for (let day = 1; day <= remaining; day++) {
      cells.push({
        day,
        ymd: formatYMD(nextMonthYear, nextMonthIdx, day),
        inCurrentMonth: false,
      });
    }

    return cells;
  }, [viewYear, viewMonth]);

  const yearBlockStart = Math.floor(viewYear / 12) * 12;
  const yearOptions = useMemo(
    () => Array.from({ length: 12 }, (_, i) => yearBlockStart + i),
    [yearBlockStart]
  );

  const handlePrev = () => {
    if (viewMode === 'days') {
      if (viewMonth === 0) {
        setViewMonth(11);
        setViewYear((y) => y - 1);
      } else {
        setViewMonth((m) => m - 1);
      }
    } else if (viewMode === 'months') {
      setViewYear((y) => y - 1);
    } else {
      setViewYear((y) => y - 12);
    }
  };

  const handleNext = () => {
    if (viewMode === 'days') {
      if (viewMonth === 11) {
        setViewMonth(0);
        setViewYear((y) => y + 1);
      } else {
        setViewMonth((m) => m + 1);
      }
    } else if (viewMode === 'months') {
      setViewYear((y) => y + 1);
    } else {
      setViewYear((y) => y + 12);
    }
  };

  const handleSelectDay = (ymd) => {
    if (isDateDisabled(ymd)) return;
    onChange?.(ymd);
    setIsOpen(false);
  };

  const handleGoToday = () => {
    if (isDateDisabled(todayYMD)) return;
    onChange?.(todayYMD);
    setIsOpen(false);
  };

  const handleClear = () => {
    onChange?.('');
    setIsOpen(false);
  };

  const todayDisabled = isDateDisabled(todayYMD);
  const displayLabel = formatDisplayDate(value, displayFormat);

  const normalizedRange = useMemo(() => {
    if (!rangeStart || !rangeEnd) return null;
    return rangeStart <= rangeEnd
      ? { start: rangeStart, end: rangeEnd }
      : { start: rangeEnd, end: rangeStart };
  }, [rangeStart, rangeEnd]);

  const calendarCard = (
    <div
      ref={popoverRef}
      className="w-[min(19.5rem,calc(100vw-1.5rem))] sm:w-[19.5rem] bg-white dark:bg-gray-900 lya:bg-lya-surface rounded-3xl shadow-2xl shadow-gray-900/15 dark:shadow-black/50 lya:shadow-lya-border/25 border border-gray-100 dark:border-gray-800 lya:border-lya-border/40 p-4 select-none overflow-hidden"
    >
      {/* Encabezado interactivo */}
      <div className="flex items-center justify-between gap-2 mb-3">
        <button
          type="button"
          onClick={handlePrev}
          aria-label="Anterior"
          className="w-8 h-8 rounded-xl flex items-center justify-center text-gray-500 dark:text-gray-400 lya:text-lya-text/70 hover:bg-gray-100 dark:hover:bg-gray-800 lya:hover:bg-lya-bg active:scale-95 transition-all outline-none"
        >
          <ChevronLeft size={17} />
        </button>

        <button
          type="button"
          onClick={() =>
            setViewMode((prev) =>
              prev === 'days' ? 'months' : prev === 'months' ? 'years' : 'days'
            )
          }
          className="flex-1 flex items-center justify-center gap-1.5 py-1.5 px-3 rounded-xl text-sm font-black text-gray-800 dark:text-white lya:text-lya-text hover:bg-orange-50 dark:hover:bg-orange-900/20 lya:hover:bg-lya-bg transition-colors outline-none"
        >
          <span className="truncate">
            {viewMode === 'days' && `${MONTHS_FULL[viewMonth]} ${viewYear}`}
            {viewMode === 'months' && `${viewYear}`}
            {viewMode === 'years' && `${yearBlockStart} – ${yearBlockStart + 11}`}
          </span>
          <ChevronDown
            size={14}
            className={`text-orange-500 lya:text-lya-primary shrink-0 transition-transform duration-200 ${
              viewMode !== 'days' ? 'rotate-180' : ''
            }`}
          />
        </button>

        <button
          type="button"
          onClick={handleNext}
          aria-label="Siguiente"
          className="w-8 h-8 rounded-xl flex items-center justify-center text-gray-500 dark:text-gray-400 lya:text-lya-text/70 hover:bg-gray-100 dark:hover:bg-gray-800 lya:hover:bg-lya-bg active:scale-95 transition-all outline-none"
        >
          <ChevronRight size={17} />
        </button>

        {isMobile && (
          <button
            type="button"
            onClick={() => setIsOpen(false)}
            aria-label="Cerrar calendario"
            className="w-8 h-8 rounded-xl flex items-center justify-center text-gray-400 hover:text-gray-600 dark:hover:text-white bg-gray-100 dark:bg-gray-800 lya:bg-lya-bg lya:text-lya-text/70 active:scale-95 transition-all outline-none"
          >
            <X size={15} />
          </button>
        )}
      </div>

      {/* Cuerpo animado según vista: Días / Meses / Años */}
      <AnimatePresence mode="wait" initial={false}>
        {viewMode === 'days' && (
          <motion.div
            key={`days-${viewYear}-${viewMonth}`}
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.12 }}
          >
            <div className="grid grid-cols-7 gap-1 mb-1.5">
              {DAYS_SHORT.map((d) => (
                <div
                  key={d}
                  className="text-center text-[11px] font-extrabold uppercase tracking-wider text-gray-400 dark:text-gray-500 lya:text-lya-text/50 py-1"
                >
                  {d}
                </div>
              ))}
            </div>

            <div className="grid grid-cols-7 gap-1">
              {calendarDays.map((cell) => {
                const isSelected = parsedValue?.ymd === cell.ymd;
                const isToday = todayYMD === cell.ymd;
                const isDisabled = isDateDisabled(cell.ymd);
                const isInRange =
                  normalizedRange &&
                  cell.ymd > normalizedRange.start &&
                  cell.ymd < normalizedRange.end;
                const isRangeEdge =
                  normalizedRange &&
                  (cell.ymd === normalizedRange.start || cell.ymd === normalizedRange.end);

                return (
                  <button
                    key={cell.ymd}
                    type="button"
                    disabled={isDisabled}
                    onClick={() => handleSelectDay(cell.ymd)}
                    className={`relative h-9 rounded-xl text-xs font-bold flex flex-col items-center justify-center transition-all outline-none ${
                      isSelected
                        ? 'bg-orange-500 text-white lya:bg-lya-primary lya:text-lya-text font-black shadow-md shadow-orange-500/30 lya:shadow-lya-primary/40 scale-[1.03]'
                        : isDisabled
                        ? 'text-gray-300 dark:text-gray-700 lya:text-lya-text/20 cursor-not-allowed'
                        : isRangeEdge
                        ? 'bg-orange-100 dark:bg-orange-900/40 lya:bg-lya-secondary/35 text-orange-700 dark:text-orange-300 lya:text-lya-text font-black'
                        : isInRange
                        ? 'bg-orange-50/90 dark:bg-orange-900/20 lya:bg-lya-bg/90 text-orange-700 dark:text-orange-300 lya:text-lya-text'
                        : cell.inCurrentMonth
                        ? 'text-gray-700 dark:text-gray-200 lya:text-lya-text hover:bg-orange-50 dark:hover:bg-gray-800 lya:hover:bg-lya-bg active:scale-95'
                        : 'text-gray-400/60 dark:text-gray-600 lya:text-lya-text/35 hover:bg-gray-50 dark:hover:bg-gray-800/50 lya:hover:bg-lya-bg/60'
                    } ${
                      isToday && !isSelected
                        ? 'ring-2 ring-inset ring-orange-400/70 dark:ring-orange-500/60 lya:ring-lya-secondary'
                        : ''
                    }`}
                  >
                    <span className="leading-none">{cell.day}</span>
                    {isToday && !isSelected && (
                      <span className="w-1 h-1 rounded-full bg-orange-500 lya:bg-lya-secondary mt-0.5" />
                    )}
                  </button>
                );
              })}
            </div>
          </motion.div>
        )}

        {viewMode === 'months' && (
          <motion.div
            key={`months-${viewYear}`}
            initial={{ opacity: 0, scale: 0.96 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.96 }}
            transition={{ duration: 0.12 }}
            className="grid grid-cols-3 gap-2 py-2"
          >
            {MONTHS_SHORT.map((label, idx) => {
              const isCurrentSelected =
                parsedValue?.year === viewYear && parsedValue?.monthIndex === idx;
              const isCurrentMonth =
                parsedToday.year === viewYear && parsedToday.monthIndex === idx;
              const isDisabled = isMonthDisabled(viewYear, idx);

              return (
                <button
                  key={label}
                  type="button"
                  disabled={isDisabled}
                  onClick={() => {
                    setViewMonth(idx);
                    setViewMode('days');
                  }}
                  className={`py-2.5 rounded-2xl text-xs font-bold transition-all outline-none ${
                    isCurrentSelected
                      ? 'bg-orange-500 text-white lya:bg-lya-primary lya:text-lya-text font-black shadow-md shadow-orange-500/25'
                      : isDisabled
                      ? 'text-gray-300 dark:text-gray-700 lya:text-lya-text/20 cursor-not-allowed'
                      : isCurrentMonth
                      ? 'bg-orange-50 dark:bg-orange-900/25 lya:bg-lya-bg text-orange-600 dark:text-orange-400 lya:text-lya-text font-black ring-1 ring-orange-300 dark:ring-orange-500/40 lya:ring-lya-secondary'
                      : 'text-gray-700 dark:text-gray-200 lya:text-lya-text hover:bg-gray-100 dark:hover:bg-gray-800 lya:hover:bg-lya-bg active:scale-95'
                  }`}
                >
                  {label}
                </button>
              );
            })}
          </motion.div>
        )}

        {viewMode === 'years' && (
          <motion.div
            key={`years-${yearBlockStart}`}
            initial={{ opacity: 0, scale: 0.96 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.96 }}
            transition={{ duration: 0.12 }}
            className="grid grid-cols-3 gap-2 py-2"
          >
            {yearOptions.map((yr) => {
              const isSelectedYear = parsedValue?.year === yr;
              const isCurrentYear = parsedToday.year === yr;
              const isDisabled = isYearDisabled(yr);

              return (
                <button
                  key={yr}
                  type="button"
                  disabled={isDisabled}
                  onClick={() => {
                    setViewYear(yr);
                    setViewMode('months');
                  }}
                  className={`py-2.5 rounded-2xl text-xs font-bold transition-all outline-none ${
                    isSelectedYear
                      ? 'bg-orange-500 text-white lya:bg-lya-primary lya:text-lya-text font-black shadow-md shadow-orange-500/25'
                      : isDisabled
                      ? 'text-gray-300 dark:text-gray-700 lya:text-lya-text/20 cursor-not-allowed'
                      : isCurrentYear
                      ? 'bg-orange-50 dark:bg-orange-900/25 lya:bg-lya-bg text-orange-600 dark:text-orange-400 lya:text-lya-text font-black ring-1 ring-orange-300 dark:ring-orange-500/40 lya:ring-lya-secondary'
                      : 'text-gray-700 dark:text-gray-200 lya:text-lya-text hover:bg-gray-100 dark:hover:bg-gray-800 lya:hover:bg-lya-bg active:scale-95'
                  }`}
                >
                  {yr}
                </button>
              );
            })}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Pie con acciones rápidas */}
      {(showTodayButton || (allowClear && value)) && (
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
              {displayLabel || 'Elige una fecha'}
            </span>
          )}

          {showTodayButton && (
            <button
              type="button"
              disabled={todayDisabled}
              onClick={handleGoToday}
              className="px-3.5 py-1.5 rounded-xl text-xs font-black bg-orange-50 dark:bg-orange-900/25 lya:bg-lya-secondary/25 text-orange-600 dark:text-orange-400 lya:text-lya-text hover:bg-orange-100 dark:hover:bg-orange-900/40 lya:hover:bg-lya-secondary/40 active:scale-95 transition-all disabled:opacity-40 disabled:cursor-not-allowed outline-none"
            >
              Hoy
            </button>
          )}
        </div>
      )}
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
            <CalendarIcon
              size={16}
              className={`shrink-0 transition-colors ${
                isOpen
                  ? 'text-orange-500 lya:text-lya-primary'
                  : 'text-gray-400 dark:text-gray-500 lya:text-lya-text/50'
              }`}
            />
          )}
          <span
            className={`truncate ${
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
                    {calendarCard}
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
                  {calendarCard}
                </motion.div>
              ))}
          </AnimatePresence>,
          document.body
        )}
    </div>
  );
};

export default CustomDatePicker;