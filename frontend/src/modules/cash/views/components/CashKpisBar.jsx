// frontend/src/modules/cash/views/components/CashKpisBar.jsx
import React from 'react';
import { motion } from 'framer-motion';
import { Calculator, Banknote, Landmark, Coffee, Cake, XCircle } from 'lucide-react';

const containerVariants = {
  hidden: { opacity: 0 },
  show: { opacity: 1, transition: { staggerChildren: 0.05 } },
};

const cardVariants = {
  hidden: { opacity: 0, y: 20 },
  show: { opacity: 1, y: 0, transition: { duration: 0.3, ease: 'easeOut' } },
};

export const CashKpisBar = ({
  isHistoricalMode = false,
  resumen = { total: 0, cafeteria: 0, pasteleria: 0, anulados: 0 },
  paymentStats = { efectivo: 0, digital: 0 },
  maskMoney = (v) => v,
}) => {
  return (
    <motion.div
      variants={containerVariants}
      initial="hidden"
      animate="show"
      className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-4 mb-5 shrink-0"
    >
      <motion.div
        variants={cardVariants}
        className="col-span-2 md:col-span-1 bg-gray-900 dark:bg-gray-800 lya:bg-[#03543F] text-white rounded-[2rem] p-5 shadow-lg relative overflow-hidden transform transition-all md:hover:-translate-y-1"
      >
        <p className="text-gray-400 lya:text-emerald-100 text-[10px] font-black uppercase tracking-wider mb-1">
          {isHistoricalMode ? 'Total Historial' : 'Total del Día'}
        </p>
        <h2 className="text-3xl font-black">{maskMoney(`$${resumen.total.toFixed(2)}`)}</h2>
        <Calculator className="absolute -right-4 -bottom-4 opacity-10 w-20 h-20" />
      </motion.div>

      <motion.div
        variants={cardVariants}
        className="col-span-2 md:col-span-1 bg-white dark:bg-gray-900 border border-gray-100 dark:border-gray-800 rounded-[2rem] p-5 shadow-sm lya:bg-lya-surface lya:border-lya-border/30 transform transition-all md:hover:-translate-y-1"
      >
        <div className="flex items-center gap-2 text-emerald-500 mb-1">
          <Banknote size={16} />
          <span className="text-[10px] font-black uppercase tracking-wider text-gray-400 lya:text-lya-text/50">
            Efectivo
          </span>
        </div>
        <h2 className="text-2xl font-extrabold text-emerald-600 dark:text-emerald-400 lya:text-[#03543F]">
          {maskMoney(`$${paymentStats.efectivo.toFixed(2)}`)}
        </h2>
      </motion.div>

      <motion.div
        variants={cardVariants}
        className="col-span-2 md:col-span-1 bg-white dark:bg-gray-900 border border-gray-100 dark:border-gray-800 rounded-[2rem] p-5 shadow-sm lya:bg-lya-surface lya:border-lya-border/30 transform transition-all md:hover:-translate-y-1"
      >
        <div className="flex items-center gap-2 text-blue-500 mb-1">
          <Landmark size={16} />
          <span className="text-[10px] font-black uppercase tracking-wider text-gray-400 lya:text-lya-text/50">
            Transferencias
          </span>
        </div>
        <h2 className="text-2xl font-extrabold text-blue-600 dark:text-blue-400 lya:text-blue-600">
          {maskMoney(`$${paymentStats.digital.toFixed(2)}`)}
        </h2>
      </motion.div>

      <motion.div
        variants={cardVariants}
        className="bg-white dark:bg-gray-900 border border-gray-100 dark:border-gray-800 rounded-[2rem] p-5 shadow-sm lya:bg-lya-surface lya:border-lya-border/30 transform transition-all md:hover:-translate-y-1"
      >
        <div className="flex items-center gap-2 text-orange-500 mb-1">
          <Coffee size={14} />
          <span className="text-[10px] font-black uppercase tracking-wider text-gray-400 lya:text-lya-text/50">
            Cafetería
          </span>
        </div>
        <h2 className="text-xl font-extrabold text-orange-600 dark:text-orange-400 lya:text-[#9B1C1C]">
          {maskMoney(`$${resumen.cafeteria.toFixed(2)}`)}
        </h2>
      </motion.div>

      <motion.div
        variants={cardVariants}
        className="bg-white dark:bg-gray-900 border border-gray-100 dark:border-gray-800 rounded-[2rem] p-5 shadow-sm lya:bg-lya-surface lya:border-lya-border/30 transform transition-all md:hover:-translate-y-1"
      >
        <div className="flex items-center gap-2 text-pink-500 mb-1">
          <Cake size={14} />
          <span className="text-[10px] font-black uppercase tracking-wider text-gray-400 lya:text-lya-text/50">
            Pastelería
          </span>
        </div>
        <h2 className="text-xl font-extrabold text-pink-600 dark:text-pink-400 lya:text-[#9D174D]">
          {maskMoney(`$${resumen.pasteleria.toFixed(2)}`)}
        </h2>
      </motion.div>

      <motion.div
        variants={cardVariants}
        className="bg-white dark:bg-gray-900 border border-gray-100 dark:border-gray-800 rounded-[2rem] p-5 shadow-sm lya:bg-lya-surface lya:border-lya-border/30 transform transition-all md:hover:-translate-y-1"
      >
        <div className="flex items-center gap-2 text-red-500 mb-1">
          <XCircle size={14} />
          <span className="text-[10px] font-black uppercase tracking-wider text-gray-400 lya:text-lya-text/50">
            Anulado
          </span>
        </div>
        <h2 className="text-xl font-extrabold text-red-600 dark:text-red-400 lya:text-red-600">
          {maskMoney(`$${resumen.anulados.toFixed(2)}`)}
        </h2>
      </motion.div>
    </motion.div>
  );
};