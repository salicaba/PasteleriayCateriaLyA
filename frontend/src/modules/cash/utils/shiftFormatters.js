// frontend/src/modules/cash/utils/shiftFormatters.js
import { MEXICO_TIMEZONE } from '../../../utils/dateUtils';
import client from '../../../api/client';

export const MXN_DENOMINATIONS = [
  { value: 1000, label: '$1,000', shortLabel: '$1,000', type: 'BILL' },
  { value: 500, label: '$500', shortLabel: '$500', type: 'BILL' },
  { value: 200, label: '$200', shortLabel: '$200', type: 'BILL' },
  { value: 100, label: '$100', shortLabel: '$100', type: 'BILL' },
  { value: 50, label: '$50', shortLabel: '$50', type: 'BILL' },
  { value: 20, label: '$20', shortLabel: '$20', type: 'BILL' },
  { value: 10, label: '$10', shortLabel: '$10', type: 'COIN' },
  { value: 5, label: '$5', shortLabel: '$5', type: 'COIN' },
  { value: 2, label: '$2', shortLabel: '$2', type: 'COIN' },
  { value: 1, label: '$1', shortLabel: '$1', type: 'COIN' },
  { value: 0.5, label: '$0.50', shortLabel: '50¢', type: 'COIN' },
];

export const toCents = (val) => Math.round((Number(val) || 0) * 100);
export const fromCents = (cents) => Number((cents / 100).toFixed(2));

export const formatMXN = (amount) => {
  const num = Number(amount || 0);
  return new Intl.NumberFormat('es-MX', {
    style: 'currency',
    currency: 'MXN',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(num);
};

export const formatMexicoDateTime = (dateInput) => {
  if (!dateInput) return '—';
  const d = new Date(dateInput);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString('es-MX', {
    timeZone: MEXICO_TIMEZONE,
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });
};

export const formatMexicoTime = (dateInput) => {
  if (!dateInput) return '—';
  const d = new Date(dateInput);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleTimeString('es-MX', {
    timeZone: MEXICO_TIMEZONE,
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });
};

export const getUserShortName = (userObj, fallback = 'N/A') => {
  if (!userObj) return fallback;
  return userObj.fullName || userObj.username || fallback;
};

/**
 * Construye el enlace oficial e inmutable del comprobante digital (con descarga PDF)
 * usando automáticamente la URL activa del backend (localhost o producción).
 */
export const buildShiftShareUrl = (shift) => {
  if (!shift?.id || !shift?.shareSig) return '';
  let apiBase = (
    client?.defaults?.baseURL ||
    import.meta.env.VITE_API_URL ||
    'http://localhost:4000/api'
  )
    .trim()
    .replace(/\/+$/, '');

  if (apiBase.startsWith('/') && typeof window !== 'undefined') {
    apiBase = `${window.location.origin}${apiBase}`;
  }

  return `${apiBase}/cash/shifts/${shift.id}/share?sig=${encodeURIComponent(shift.shareSig)}`;
};

/**
 * Semáforo visual de diferencia del corte:
 * - Verde: Cuadrado ($0.00)
 * - Rojo: Faltante (< 0)
 * - Ámbar: Sobrante (> 0)
 */
export const getDifferenceMeta = (difference) => {
  const cents = toCents(difference);
  const absFormatted = formatMXN(Math.abs(fromCents(cents)));

  if (cents === 0) {
    return {
      status: 'BALANCED',
      label: 'Cuadrado',
      signedText: '$0.00',
      emoji: '✅',
      badgeClass:
        'bg-emerald-100 text-emerald-700 border-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/30 lya:bg-emerald-100 lya:text-[#03543F] lya:border-emerald-300',
      cardClass:
        'bg-emerald-50/90 border-emerald-200 text-emerald-800 dark:bg-emerald-950/30 dark:border-emerald-800/50 dark:text-emerald-200 lya:bg-emerald-50 lya:border-emerald-300 lya:text-[#03543F]',
      textClass: 'text-emerald-600 dark:text-emerald-400 lya:text-[#03543F]',
    };
  }

  if (cents < 0) {
    return {
      status: 'SHORTAGE',
      label: 'Faltante',
      signedText: `-${absFormatted}`,
      emoji: '🔴',
      badgeClass:
        'bg-red-100 text-red-700 border-red-200 dark:bg-red-500/15 dark:text-red-300 dark:border-red-500/30 lya:bg-red-100 lya:text-red-700 lya:border-red-300',
      cardClass:
        'bg-red-50/90 border-red-200 text-red-800 dark:bg-red-950/30 dark:border-red-800/50 dark:text-red-200 lya:bg-red-50 lya:border-red-300 lya:text-red-700',
      textClass: 'text-red-600 dark:text-red-400 lya:text-red-600',
    };
  }

  return {
    status: 'SURPLUS',
    label: 'Sobrante',
    signedText: `+${absFormatted}`,
    emoji: '🟡',
    badgeClass:
      'bg-amber-100 text-amber-800 border-amber-200 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/30 lya:bg-amber-100 lya:text-amber-800 lya:border-amber-300',
    cardClass:
      'bg-amber-50/90 border-amber-200 text-amber-900 dark:bg-amber-950/30 dark:border-amber-800/50 dark:text-amber-200 lya:bg-amber-50 lya:border-amber-300 lya:text-amber-900',
    textClass: 'text-amber-600 dark:text-amber-400 lya:text-amber-700',
  };
};

export const buildShiftWhatsAppUrl = (shift, ownerPhone = '') => {
  if (!shift) return '#';

  const diffMeta = getDifferenceMeta(shift.difference);
  const opener = getUserShortName(shift.opener);
  const closer = getUserShortName(shift.closer);
  const participants = Array.isArray(shift.auditSnapshot?.byUser)
    ? shift.auditSnapshot.byUser
    : [];
  const shareUrl = buildShiftShareUrl(shift);

  const lines = [
    '🧾 *CORTE DE CAJA — Pastelería y Cafetería 𝓛𝔂𝓪*',
    `📌 *Folio:* ${shift.folio}`,
    `📅 *Apertura:* ${formatMexicoDateTime(shift.openedAt)} (${opener})`,
    `🔒 *Cierre:* ${formatMexicoDateTime(shift.closedAt)} (${closer})`,
    '',
    '💵 *CAJÓN FÍSICO (EFECTIVO)*',
    `• Fondo Inicial: ${formatMXN(shift.openingAmount)}`,
    `• + Cobros Efectivo: ${formatMXN(shift.cashSalesTotal)}`,
    `• - Devoluciones Efectivo: ${formatMXN(shift.cashRefundsTotal)}`,
    `• *Efectivo Esperado:* ${formatMXN(shift.expectedCash)}`,
    `• *Efectivo Contado:* ${formatMXN(shift.countedAmount)}`,
    `${diffMeta.emoji} *Resultado:* ${diffMeta.label.toUpperCase()} (${diffMeta.signedText})`,
    '',
    '🏦 *TRANSFERENCIAS (VERIFICAR EN BANCO)*',
    `• Cafetería: ${formatMXN(shift.transferCafeteriaTotal)}`,
    `• Pastelería: ${formatMXN(shift.transferPasteleriaTotal)}`,
    `• *Total Transferencias:* ${formatMXN(shift.transferTotal)}`,
    '',
    '⚠️ *AUDITORÍA DE CANCELACIONES*',
    `• Cancelaciones del turno: ${shift.cancelledCount || 0} (${formatMXN(shift.cancelledAmount)})`,
    `• Devoluciones aplicadas: ${shift.refundsCount || 0} (${formatMXN(shift.refundsAmount)})`,
  ];

  if (participants.length > 0) {
    lines.push('', '👥 *PARTICIPACIÓN EN COBROS*');
    participants.forEach((p) => {
      lines.push(
        `• ${p.fullName}: ${p.operationsCount} cobro(s) | Efec: ${formatMXN(p.cashNet)} | Transf: ${formatMXN(p.transfers)}`
      );
    });
  }

  if (shift.closingNotes) {
    lines.push('', `📝 *Observaciones:* ${shift.closingNotes}`);
  }

  if (shareUrl) {
    lines.push(
      '',
      '🔗 *Comprobante Oficial Inmutable (Ver / Descargar PDF):*',
      shareUrl
    );
  }

  const encoded = encodeURIComponent(lines.join('\n'));
  const cleanDigits = String(ownerPhone || '').replace(/\D/g, '');
  if (cleanDigits.length >= 10) {
    const mxPhone = cleanDigits.length === 10 ? `52${cleanDigits}` : cleanDigits;
    return `https://api.whatsapp.com/send?phone=${mxPhone}&text=${encoded}`;
  }
  return `https://api.whatsapp.com/send?text=${encoded}`;
};