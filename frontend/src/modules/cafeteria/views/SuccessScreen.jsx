// src/modules/cafeteria/views/SuccessScreen.jsx
import React from 'react';
import { motion } from 'framer-motion';
import { Loader2 } from 'lucide-react';

export const SuccessScreen = ({ 
  status = 'success', // 'loading' | 'success'
  title = '¡Orden Enviada!', 
  message = 'Los productos fueron recibidos en cocina.' 
}) => {
  const isLoading = status === 'loading';

  return (
    <div className="absolute inset-0 z-[60] bg-gray-900/50 dark:bg-black/70 lya:bg-lya-dark/55 backdrop-blur-md flex flex-col items-center justify-center p-4 transition-colors select-none">
      
      {/* Tarjeta fija (sin remontarse al pasar de loading -> success para evitar parpadeos) */}
      <motion.div 
        initial={{ scale: 0.94, opacity: 0, y: 12 }} 
        animate={{ scale: 1, opacity: 1, y: 0 }} 
        exit={{ scale: 0.95, opacity: 0, y: 8 }} 
        transition={{ duration: 0.22, ease: 'easeOut' }}
        className="bg-white dark:bg-gray-900 lya:bg-lya-surface rounded-[2.5rem] p-8 md:p-10 w-full max-w-sm shadow-2xl flex flex-col items-center border border-gray-100 dark:border-gray-800 lya:border-lya-border/40 text-center transition-colors [transform:translate3d(0,0,0)]"
      >
        {/* Medallón de Estado (Carga -> Palomita Animada) */}
        <div className="relative w-24 h-24 mb-6 flex items-center justify-center">
          {isLoading ? (
            <>
              <motion.div
                animate={{ scale: [1, 1.14, 1], opacity: [0.35, 0.12, 0.35] }}
                transition={{ duration: 1.6, repeat: Infinity, ease: 'easeInOut' }}
                className="absolute inset-0 rounded-full bg-orange-400/30 dark:bg-orange-500/20 lya:bg-lya-secondary/25"
              />
              <div className="relative w-24 h-24 bg-orange-50 dark:bg-orange-500/15 lya:bg-lya-secondary/15 text-orange-500 dark:text-orange-400 lya:text-lya-secondary rounded-full flex items-center justify-center shadow-inner border border-orange-200/70 dark:border-orange-800/40 lya:border-lya-secondary/35 transition-colors">
                <Loader2 size={44} strokeWidth={2.5} className="animate-spin" />
              </div>
            </>
          ) : (
            <>
              {/* Onda expansiva sutil al confirmar */}
              <motion.div
                initial={{ scale: 0.78, opacity: 0.65 }}
                animate={{ scale: 1.38, opacity: 0 }}
                transition={{ duration: 0.65, ease: 'easeOut' }}
                className="absolute inset-0 rounded-full border-2 border-emerald-400 dark:border-emerald-400 lya:border-lya-primary pointer-events-none"
              />
              {/* Círculo de palomita */}
              <motion.div
                initial={{ scale: 0.65, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                transition={{ type: 'spring', stiffness: 280, damping: 18 }}
                className="relative w-24 h-24 bg-emerald-50 dark:bg-emerald-500/15 lya:bg-lya-primary/15 text-emerald-500 dark:text-emerald-400 lya:text-lya-primary rounded-full flex items-center justify-center shadow-inner border border-emerald-200/70 dark:border-emerald-800/40 lya:border-lya-primary/30 transition-colors"
              >
                <svg viewBox="0 0 52 52" className="w-12 h-12" fill="none" aria-hidden="true">
                  <motion.path
                    d="M13.5 27.5L22 36L39 18"
                    stroke="currentColor"
                    strokeWidth="4.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    initial={{ pathLength: 0, opacity: 0 }}
                    animate={{ pathLength: 1, opacity: 1 }}
                    transition={{ delay: 0.1, duration: 0.38, ease: 'easeOut' }}
                  />
                </svg>
              </motion.div>
            </>
          )}
        </div>

        {/* Textos centrados y balanceados */}
        <motion.div
          key={`${status}-${title}`}
          initial={{ opacity: 0.3 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.18, ease: 'easeOut' }}
          className="w-full flex flex-col items-center"
        >
          <h2 className="text-xl sm:text-2xl font-black text-gray-900 dark:text-white lya:text-lya-text mb-2 uppercase tracking-tight text-center leading-tight">
            {title}
          </h2>
          
          <p className="text-sm font-semibold text-gray-500 dark:text-gray-400 lya:text-lya-text/75 leading-relaxed text-center max-w-[270px]">
            {message}
          </p>
        </motion.div>
      </motion.div>
    </div>
  );
};