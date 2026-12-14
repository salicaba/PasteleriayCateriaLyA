// frontend/src/modules/client/views/components/ClientLoadingScreen.jsx
import React from 'react';
import { motion } from 'framer-motion';
import { Loader2 } from 'lucide-react';
import logoLya from '../../../../assets/logo.jpeg';

export default function ClientLoadingScreen({
  title = 'Cargando...',
  subtitle = 'Un momento por favor',
  isLogout = false
}) {
  return (
    <motion.div
      initial={{ opacity: 1 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.4, ease: 'easeInOut' }}
      className="fixed inset-0 z-[9999998] flex flex-col items-center justify-center p-6 bg-gray-50 dark:bg-gray-900 lya:bg-[#FAF6F0] select-none overflow-hidden transition-colors duration-300"
    >
      {/* Resplandor ambiental suave detrás del logo */}
      <motion.div
        animate={{ scale: [0.92, 1.12, 0.92], opacity: [0.35, 0.65, 0.35] }}
        transition={{ repeat: Infinity, duration: 3.2, ease: 'easeInOut' }}
        className={`absolute w-56 h-56 rounded-full blur-3xl pointer-events-none ${
          isLogout
            ? 'bg-amber-500/15 dark:bg-amber-500/10 lya:bg-[#78350F]/15'
            : 'bg-orange-500/15 dark:bg-orange-500/15 lya:bg-[#D4A373]/25'
        }`}
      />

      {/* Contenedor central del logo y aro giratorio */}
      <div className="relative flex flex-col items-center justify-center z-10 max-w-xs w-full">
        <div className="relative w-32 h-32 mb-7 flex items-center justify-center">
          {/* Halo exterior sutil */}
          <div className="absolute -inset-2 rounded-full border border-orange-500/10 dark:border-orange-400/10 lya:border-[#78350F]/15 pointer-events-none" />

          {/* Carril base del aro */}
          <div className="absolute inset-0 rounded-full border-[4px] border-gray-200/90 dark:border-gray-800 lya:border-[#EADCC9]" />

          {/* Aro giratorio fluido */}
          <motion.div
            animate={{ rotate: 360 }}
            transition={{ repeat: Infinity, duration: 1.25, ease: 'linear' }}
            className="absolute inset-0 rounded-full border-[4px] border-transparent border-t-orange-500 border-r-orange-400/70 dark:border-t-orange-500 dark:border-r-orange-400/50 lya:border-t-[#78350F] lya:border-r-[#A47148]/70"
          />

          {/* Logo circular de 𝓛𝔂𝓪 con respiración sutil */}
          <motion.div
            animate={{ scale: [0.97, 1.02, 0.97] }}
            transition={{ repeat: Infinity, duration: 2.6, ease: 'easeInOut' }}
            className="w-[6.4rem] h-[6.4rem] rounded-full overflow-hidden bg-white shadow-xl ring-2 ring-white/90 dark:ring-gray-800 lya:ring-[#FAF6F0] flex items-center justify-center"
          >
            <img
              src={logoLya}
              alt="Logo 𝓛𝔂𝓪"
              className="w-full h-full object-cover"
            />
          </motion.div>
        </div>

        {/* Título principal */}
        <h2 className="text-xl sm:text-2xl font-black text-gray-900 dark:text-white lya:text-[#3E2723] tracking-tight text-center leading-snug">
          {title}
        </h2>

        {/* Cápsula Neo-Bento de estado */}
        <div className="mt-3.5 inline-flex items-center justify-center gap-2 px-4 py-2 rounded-full bg-white/90 dark:bg-gray-800/90 lya:bg-[#F3EBE0] border border-gray-200/80 dark:border-gray-700/80 lya:border-[#EADCC9] shadow-sm">
          <Loader2
            size={15}
            strokeWidth={2.5}
            className="animate-spin text-orange-500 dark:text-orange-400 lya:text-[#78350F] shrink-0"
          />
          <span className="text-xs sm:text-sm font-bold text-gray-600 dark:text-gray-300 lya:text-[#7A6353] text-center">
            {subtitle}
          </span>
        </div>
      </div>

      {/* Pie discreto de marca */}
      <p className="absolute bottom-8 text-[11px] font-extrabold uppercase tracking-[0.2em] text-gray-400/80 dark:text-gray-500/80 lya:text-[#7A6353]/60 text-center">
        𝓛𝔂𝓪 • Menú Digital
      </p>
    </motion.div>
  );
}