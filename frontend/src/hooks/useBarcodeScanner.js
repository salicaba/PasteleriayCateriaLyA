// frontend/src/hooks/useBarcodeScanner.js
import { useEffect, useRef } from 'react';

/**
 * Detecta ráfagas de teclado rápidas provenientes de una pistola lectora USB/Bluetooth
 * terminadas en Enter (o Tab), ignorando la escritura manual y los inputs activos.
 */
export const useBarcodeScanner = ({
  enabled = true,
  onScan,
  minLength = 3,
  maxIntervalMs = 100,
  normalizeLayout = true,
}) => {
  const onScanRef = useRef(onScan);
  const bufferRef = useRef('');
  const lastKeyTimeRef = useRef(0);
  const resetTimerRef = useRef(null);

  useEffect(() => {
    onScanRef.current = onScan;
  }, [onScan]);

  useEffect(() => {
    if (!enabled) {
      bufferRef.current = '';
      lastKeyTimeRef.current = 0;
      if (resetTimerRef.current) {
        clearTimeout(resetTimerRef.current);
        resetTimerRef.current = null;
      }
      return;
    }

    const clearBuffer = () => {
      bufferRef.current = '';
      lastKeyTimeRef.current = 0;
      if (resetTimerRef.current) {
        clearTimeout(resetTimerRef.current);
        resetTimerRef.current = null;
      }
    };

    const resolveChar = (e) => {
      if (!normalizeLayout) return e.key;

      // Corrige el mapeo clásico de lectores HID en teclado US sobre Windows en español:
      // la tecla física Minus (-) llega como "'" y Shift+Minus (_) llega como "?"
      if (e.code === 'Minus') {
        return e.shiftKey ? '_' : '-';
      }
      if (e.key === "'" || e.key === '´') {
        return '-';
      }
      return e.key;
    };

    const enterMaxDelay = Math.max(260, maxIntervalMs * 3);

    const handleKeyDown = (e) => {
      if (e.ctrlKey || e.altKey || e.metaKey) return;

      // Evita falsos escaneos si el usuario mantiene una tecla presionada
      if (e.repeat) {
        clearBuffer();
        return;
      }

      // No interferir si el usuario está escribiendo en cualquier campo de texto
      const target = e.target;
      const tagName = target?.tagName?.toUpperCase();
      if (
        tagName === 'INPUT' ||
        tagName === 'TEXTAREA' ||
        tagName === 'SELECT' ||
        target?.isContentEditable
      ) {
        clearBuffer();
        return;
      }

      const now = Date.now();
      const delta = lastKeyTimeRef.current ? now - lastKeyTimeRef.current : 0;

      if (e.key === 'Enter' || e.key === 'Tab') {
        const scanned = bufferRef.current.trim();
        if (scanned.length >= minLength && delta <= enterMaxDelay) {
          e.preventDefault();
          e.stopPropagation();
          clearBuffer();
          onScanRef.current?.(scanned);
        } else {
          clearBuffer();
        }
        return;
      }

      // Solo acumulamos caracteres imprimibles (evita Shift, CapsLock, etc.)
      if (e.key.length !== 1) return;

      if (lastKeyTimeRef.current && delta > maxIntervalMs) {
        bufferRef.current = '';
      }

      bufferRef.current += resolveChar(e);
      lastKeyTimeRef.current = now;

      if (resetTimerRef.current) clearTimeout(resetTimerRef.current);
      resetTimerRef.current = setTimeout(() => {
        bufferRef.current = '';
        lastKeyTimeRef.current = 0;
        resetTimerRef.current = null;
      }, enterMaxDelay + 40);
    };

    window.addEventListener('keydown', handleKeyDown, true);
    return () => {
      window.removeEventListener('keydown', handleKeyDown, true);
      clearBuffer();
    };
  }, [enabled, minLength, maxIntervalMs, normalizeLayout]);
};