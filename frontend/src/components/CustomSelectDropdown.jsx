// frontend/src/components/CustomSelectDropdown.jsx
import React, { useState, useRef, useEffect, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { ChevronDown, Check } from 'lucide-react';

export const CustomSelectDropdown = ({
  value,
  onChange,
  options = [],
  icon: Icon = null,
  placeholder = 'Seleccionar...',
  className = '',
  buttonClassName = '',
  disabled = false,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [menuStyle, setMenuStyle] = useState({
    top: 0,
    bottom: undefined,
    left: 0,
    width: 0,
    openUp: false,
  });
  const containerRef = useRef(null);
  const buttonRef = useRef(null);
  const menuRef = useRef(null);

  const selectedOption = options.find((opt) => opt.value === value);

  const computePosition = useCallback(() => {
    if (!buttonRef.current) return null;
    const rect = buttonRef.current.getBoundingClientRect();
    const estimatedMenuHeight = Math.min(options.length * 42 + 16, 264);
    const spaceBelow = window.innerHeight - rect.bottom;
    const spaceAbove = rect.top;
    const openUp = spaceBelow < estimatedMenuHeight && spaceAbove > spaceBelow;
    const width = Math.max(rect.width, 180);
    const margin = 12;
    const left = Math.max(margin, Math.min(rect.left, window.innerWidth - width - margin));

    return {
      top: openUp ? undefined : rect.bottom + 8,
      bottom: openUp ? window.innerHeight - rect.top + 8 : undefined,
      left,
      width,
      openUp,
    };
  }, [options.length]);

  const updatePosition = useCallback(() => {
    const next = computePosition();
    if (next) setMenuStyle(next);
  }, [computePosition]);

  const handleToggle = () => {
    if (disabled) return;
    if (!isOpen) {
      const next = computePosition();
      if (next) setMenuStyle(next);
      setIsOpen(true);
    } else {
      setIsOpen(false);
    }
  };

  useEffect(() => {
    if (!isOpen) return;

    updatePosition();

    const handleClickOutside = (e) => {
      const clickedInsideButton = containerRef.current && containerRef.current.contains(e.target);
      const clickedInsideMenu = menuRef.current && menuRef.current.contains(e.target);
      if (!clickedInsideButton && !clickedInsideMenu) {
        setIsOpen(false);
      }
    };

    const handleKeyDown = (e) => {
      if (e.key === 'Escape') setIsOpen(false);
    };

    const handleReposition = () => {
      updatePosition();
    };

    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    window.addEventListener('resize', handleReposition);
    window.addEventListener('scroll', handleReposition, true);

    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('resize', handleReposition);
      window.removeEventListener('scroll', handleReposition, true);
    };
  }, [isOpen, updatePosition]);

  return (
    <div ref={containerRef} className={`relative ${className}`}>
      <button
        ref={buttonRef}
        type="button"
        disabled={disabled}
        onClick={handleToggle}
        className={`w-full flex items-center justify-between gap-2.5 px-3.5 py-2.5 rounded-xl bg-white dark:bg-gray-900 lya:bg-lya-surface border text-xs sm:text-sm font-bold text-gray-800 dark:text-white lya:text-lya-text transition-all outline-none cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
          isOpen
            ? 'border-orange-400 dark:border-orange-500 lya:border-lya-primary ring-2 ring-orange-500/15 lya:ring-lya-primary/20 shadow-sm'
            : 'border-gray-200 dark:border-gray-800 lya:border-lya-border/40 md:hover:border-gray-300 dark:md:hover:border-gray-700'
        } ${buttonClassName}`}
      >
        <div className="flex items-center gap-2 min-w-0">
          {Icon && (
            <Icon
              size={16}
              className="text-gray-400 dark:text-gray-500 lya:text-lya-text/50 shrink-0"
            />
          )}
          <span className="truncate">
            {selectedOption ? selectedOption.label : placeholder}
          </span>
        </div>

        <ChevronDown
          size={16}
          className={`text-gray-400 dark:text-gray-500 lya:text-lya-text/50 shrink-0 transition-transform duration-200 ${
            isOpen ? 'rotate-180 text-orange-500 lya:text-lya-primary' : ''
          }`}
        />
      </button>

      {typeof document !== 'undefined' &&
        createPortal(
          <AnimatePresence>
            {isOpen && (
              <motion.div
                ref={menuRef}
                initial={{ opacity: 0, y: menuStyle.openUp ? 6 : -6, scale: 0.98 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: menuStyle.openUp ? 6 : -6, scale: 0.98 }}
                transition={{ duration: 0.14, ease: 'easeOut' }}
                style={{
                  position: 'fixed',
                  top: menuStyle.top,
                  bottom: menuStyle.bottom,
                  left: menuStyle.left,
                  width: menuStyle.width,
                }}
                className="bg-white dark:bg-gray-900 lya:bg-lya-surface rounded-2xl shadow-xl shadow-gray-900/10 dark:shadow-black/40 border border-gray-100 dark:border-gray-800 lya:border-lya-border/40 py-1.5 z-[9999] max-h-64 overflow-y-auto custom-scrollbar"
              >
                {options.map((opt) => {
                  const isSelected = opt.value === value;
                  return (
                    <button
                      key={String(opt.value)}
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => {
                        onChange(opt.value);
                        setIsOpen(false);
                      }}
                      className={`w-full text-left px-4 py-2.5 text-xs sm:text-sm transition-colors flex items-center justify-between gap-2 outline-none ${
                        isSelected
                          ? 'bg-orange-50 dark:bg-orange-900/25 lya:bg-lya-primary/15 text-orange-600 dark:text-orange-400 lya:text-lya-primary font-black'
                          : 'text-gray-700 dark:text-gray-200 lya:text-lya-text font-bold md:hover:bg-gray-50 dark:md:hover:bg-gray-800/70 lya:md:hover:bg-lya-bg'
                      }`}
                    >
                      <span className="truncate">{opt.label}</span>
                      {isSelected && <Check size={15} strokeWidth={3} className="shrink-0" />}
                    </button>
                  );
                })}
              </motion.div>
            )}
          </AnimatePresence>,
          document.body
        )}
    </div>
  );
};