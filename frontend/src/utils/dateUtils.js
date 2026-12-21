// frontend/src/utils/dateUtils.js
export const MEXICO_TIMEZONE = 'America/Mexico_City';

/**
 * Devuelve un Date cuyos componentes locales reflejan la hora actual en Chiapas / CDMX.
 */
export const getMexicoCityDate = () => {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: MEXICO_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).formatToParts(new Date());

  const get = (type) => Number(parts.find((p) => p.type === type)?.value || 0);
  const hour = get('hour') === 24 ? 0 : get('hour');
  return new Date(get('year'), get('month') - 1, get('day'), hour, get('minute'), get('second'));
};

/**
 * Formatea un Date a YYYY-MM-DD usando sus componentes locales (sin brincos UTC).
 */
export const formatLocalInputDate = (dateObj) => {
  if (!dateObj || isNaN(dateObj)) return '';
  const y = dateObj.getFullYear();
  const m = String(dateObj.getMonth() + 1).padStart(2, '0');
  const d = String(dateObj.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
};

/**
 * Devuelve la fecha de hoy en Chiapas / CDMX en formato YYYY-MM-DD.
 */
export const getMexicoTodayYMD = () => formatLocalInputDate(getMexicoCityDate());

/**
 * Calcula { start, end, startDate, endDate } para los filtros de periodo.
 * Soporta tanto llaves largas ('today', 'yesterday', 'this_week', 'this_month', 'last_month', 'custom')
 * como llaves cortas de Inventario ('week', 'month', 'lastMonth').
 */
export const getMexicoDateRangeByPreset = (preset, { capMonthToToday = false } = {}) => {
  const now = getMexicoCityDate();
  let start = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);
  let end = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);

  switch (preset) {
    case 'today':
      break;
    case 'yesterday':
      start.setDate(start.getDate() - 1);
      end.setDate(end.getDate() - 1);
      break;
    case 'this_week': {
      const firstDay = now.getDate() - now.getDay();
      start = new Date(now.getFullYear(), now.getMonth(), firstDay, 0, 0, 0, 0);
      end = new Date(now.getFullYear(), now.getMonth(), firstDay + 6, 23, 59, 59, 999);
      break;
    }
    case 'week': {
      // Lunes a Hoy (Kardex)
      const day = now.getDay();
      const diff = now.getDate() - day + (day === 0 ? -6 : 1);
      start = new Date(now.getFullYear(), now.getMonth(), diff, 0, 0, 0, 0);
      break;
    }
    case 'this_month':
      start = new Date(now.getFullYear(), now.getMonth(), 1, 0, 0, 0, 0);
      if (!capMonthToToday) {
        end = new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59, 999);
      }
      break;
    case 'month':
    case 'custom':
      start = new Date(now.getFullYear(), now.getMonth(), 1, 0, 0, 0, 0);
      break;
    case 'last_month':
    case 'lastMonth':
      start = new Date(now.getFullYear(), now.getMonth() - 1, 1, 0, 0, 0, 0);
      end = new Date(now.getFullYear(), now.getMonth(), 0, 23, 59, 59, 999);
      break;
    default:
      break;
  }

  return {
    start,
    end,
    startDate: formatLocalInputDate(start),
    endDate: formatLocalInputDate(end),
  };
};