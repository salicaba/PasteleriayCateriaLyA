// frontend/src/api/client.js
import axios from 'axios';

const isLocalhost = window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1';

const baseUrl = isLocalhost
  ? 'http://localhost:4000/api'
  : 'https://lya-backend-2gay.onrender.com/api';

const client = axios.create({
  baseURL: baseUrl,
  timeout: 12000,
  headers: {
    'Content-Type': 'application/json',
  },
});

// Cola compartida para que múltiples peticiones simultáneas esperen un solo Modal Rápido de Apertura
let activeShiftPromptPromise = null;

const requestQuickOpenShift = (message) => {
  if (!activeShiftPromptPromise) {
    activeShiftPromptPromise = new Promise((resolve, reject) => {
      window.dispatchEvent(
        new CustomEvent('cash_shift_required', {
          detail: {
            message: message || 'No hay un turno de caja abierto. Abre caja para continuar.',
            resolve: (shift) => {
              activeShiftPromptPromise = null;
              resolve(shift);
            },
            reject: (reason) => {
              activeShiftPromptPromise = null;
              reject(reason);
            },
          },
        })
      );
    });
  }
  return activeShiftPromptPromise;
};

// Interceptor: Inyecta el token en cada petición al backend
client.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem('lya_token');
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => Promise.reject(error)
);

// Interceptor de Respuestas
client.interceptors.response.use(
  (response) => {
    window.dispatchEvent(new CustomEvent('network_ok'));
    return response;
  },
  (error) => {
    const status = error.response?.status;
    const code = error.response?.data?.code;
    const isKickout = error.response?.data?.isKickout;
    const message = error.response?.data?.message;
    const originalRequest = error.config;

    // 🔥 Bloqueo controlado por turno cerrado: dispara Modal Rápido y reintenta sin perder datos
    if (
      status === 409 &&
      code === 'NO_OPEN_SHIFT' &&
      originalRequest &&
      !originalRequest._shiftRetried
    ) {
      originalRequest._shiftRetried = true;
      return requestQuickOpenShift(message)
        .then(() => client(originalRequest))
        .catch(() => Promise.reject(error));
    }

    if (status === 401 || (status === 403 && isKickout)) {
      console.warn('⚠️ Sesión expirada o revocada. Cerrando sesión limpiamente...');
      window.dispatchEvent(
        new CustomEvent('auth_error', {
          detail: { message: message || 'Sesión expirada', isKickout },
        })
      );
    } else if (status === 403) {
      window.dispatchEvent(
        new CustomEvent('rbac_error', {
          detail: { message: message || 'No tienes permisos para realizar esta acción.' },
        })
      );
    }

    return Promise.reject(error);
  }
);

export default client;