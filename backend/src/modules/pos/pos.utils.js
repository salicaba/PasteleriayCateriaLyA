// backend/src/modules/pos/pos.utils.js

export const cleanAccountBase = (str) =>
  String(str || '').split(' | ')[0].split(' - ')[0].trim().toLowerCase();

export const parseAccountName = (str, fallback = 'General') => {
  if (!str) return fallback;
  const s = String(str).trim();
  if (!s) return fallback;

  if (s.includes(' | ')) {
    return s.split(' | ')[0].trim() || fallback;
  }

  if (s.includes(' - ')) {
    const parts = s.split(' - ');
    const possiblePhone = parts[parts.length - 1].replace(/\D/g, '');
    if (possiblePhone.length >= 10) {
      return parts.slice(0, -1).join(' - ').trim() || fallback;
    }
  }

  return s;
};

export const isPasteleriaDepartamento = (departamento) => {
  if (!departamento) return false;
  return String(departamento)
    .toUpperCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .includes('PASTELERIA');
};

export const isItemMarkedPaid = (item) => {
  try {
    const notes = JSON.parse(item?.notes || '[]');
    return Array.isArray(notes) && notes.some((n) => n && n._isPaid);
  } catch (e) {
    return false;
  }
};

export const isItemMarkedReleased = (item) => {
  try {
    const notes = JSON.parse(item?.notes || '[]');
    return Array.isArray(notes) && notes.some((n) => n && n._isReleased);
  } catch (e) {
    return false;
  }
};