// frontend/src/utils/accountUtils.js

/**
 * Separa el nombre limpio de una cuenta y un posible teléfono de 10 dígitos
 * guardado en formato "Nombre | 9611234567" o "Nombre - 9611234567".
 */
export const parseAccountData = (str, fallback = 'General') => {
  if (!str) return { name: fallback, phone: '' };
  const s = String(str).trim();
  if (!s) return { name: fallback, phone: '' };

  if (s.includes(' | ')) {
    const parts = s.split(' | ');
    const name = parts[0].trim() || fallback;
    const phone = parts[1].replace(/\D/g, '');
    return { name, phone: phone.length >= 10 ? phone.slice(0, 10) : '' };
  }

  if (s.includes(' - ')) {
    const parts = s.split(' - ');
    const possiblePhone = parts[parts.length - 1].replace(/\D/g, '');
    if (possiblePhone.length >= 10) {
      const name = parts.slice(0, -1).join(' - ').trim() || fallback;
      return { name, phone: possiblePhone.slice(0, 10) };
    }
  }

  return { name: s, phone: '' };
};

/**
 * Devuelve únicamente el nombre limpio de la cuenta (sin teléfono).
 */
export const parseAccountName = (str, fallback = 'General') =>
  parseAccountData(str, fallback).name;