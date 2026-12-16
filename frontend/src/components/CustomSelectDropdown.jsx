// frontend/src/components/CustomSelectDropdown.jsx
import React, { useState, useRef, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { ChevronDown } from 'lucide-react';

export const CustomSelectDropdown = ({
  value,
  onChange,
  options = [],
  icon: Icon = null,
  placeholder = 'Seleccionar...',
  className = '',
  disabled = false,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef(null);

  const selectedOption = options.find((opt) => opt.value === value);

  useEffect(() => {
    if (!isOpen) return;

    const handleClickOutside = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setIsOpen(false);
      }
    };

    const handleKeyDown = (e) => {
      if (e.key === 'Escape') setIsOpen(false);
    };

    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen]);

  return (
    <div ref={containerRef} className={`relative ${className}`}>
      <button
        type="button"
        disabled={disabled}
        onClick={() => setIsOpen((prev) => !prev)}
        className={`w-full flex items-center justify-between gap-2.5 px-3.5 py-2.5 rounded-xl bg-white dark:bg-gray-900 lya:bg-lya-surface border text-xs sm:text-sm font-bold text-gray-800 dark:text-white lya:text-lya-text transition-all outline-none cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
          isOpen
            ? 'border-orange-400 dark:border-orange-500 lya:border-lya-primary ring-2 ring-orange-500/15 lya:ring-lya-primary/20 shadow-sm'
            : 'border-gray-200 dark:border-gray-800 lya:border-lya-border/40 md:hover:border-gray-300 dark:md:hover:border-gray-700'
        }`}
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

      <AnimatePresence>
        {isOpen && (
          <motion.div
            initial={{ opacity: 0, y: -6, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -6, scale: 0.98 }}
            transition={{ duration: 0.15, ease: 'easeOut' }}
            className="absolute left-0 right-0 mt-2 bg-white dark:bg-gray-900 lya:bg-lya-surface rounded-2xl shadow-xl shadow-gray-900/10 dark:shadow-black/40 border border-gray-100 dark:border-gray-800 lya:border-lya-border/40 py-1.5 z-[90] max-h-64 overflow-y-auto custom-scrollbar"
          >
            {options.map((opt) => {
              const isSelected = opt.value === value;
              return (
                <button
                  key={String(opt.value)}
                  type="button"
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
                </button>
              );
            })}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};