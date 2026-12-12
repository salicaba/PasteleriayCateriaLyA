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
  maxIntervalMs = 80,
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
      if (resetTimerRef.current) clearTimeout(resetTimerRef.current);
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

    const handleKeyDown = (e) => {
      if (e.ctrlKey || e.altKey || e.metaKey) return;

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
        if (scanned.length >= minLength && delta <= maxIntervalMs * 2) {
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

      bufferRef.current += e.key;
      lastKeyTimeRef.current = now;

      if (resetTimerRef.current) clearTimeout(resetTimerRef.current);
      resetTimerRef.current = setTimeout(() => {
        bufferRef.current = '';
        lastKeyTimeRef.current = 0;
      }, Math.max(220, maxIntervalMs * 3));
    };

    window.addEventListener('keydown', handleKeyDown, true);
    return () => {
      window.removeEventListener('keydown', handleKeyDown, true);
      clearBuffer();
    };
  }, [enabled, minLength, maxIntervalMs]);
};