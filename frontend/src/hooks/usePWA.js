// frontend/src/hooks/usePWA.js
import { useState, useEffect } from 'react';
import { useRegisterSW } from 'virtual:pwa-register/react';

export const usePWA = () => {
  const [isInstallable, setIsInstallable] = useState(false);
  const [deferredPrompt, setDeferredPrompt] = useState(null);
  const [isStandalone, setIsStandalone] = useState(false);
  const [swInfo, setSwInfo] = useState(null);

  // 🔥 INTERCEPTOR DEL SERVICE WORKER PARA ACTUALIZACIONES
  const {
    needRefresh: [needRefresh, setNeedRefresh],
    updateServiceWorker,
  } = useRegisterSW({
    onRegisteredSW(swUrl, r) {
      if (r) {
        setSwInfo({ swUrl: swUrl || '/sw.js', registration: r });
      }
    },
    onRegisterError(error) {
      console.error('Error en el registro del SW:', error);
    },
  });

  // 🔥 BÚSQUEDA ACTIVA DE ACTUALIZACIONES (al abrir, cada 60s y al volver a la app/red)
  useEffect(() => {
    if (!swInfo?.registration) return;

    const { swUrl, registration } = swInfo;
    let isChecking = false;

    const checkForUpdates = async () => {
      if (isChecking || !navigator.onLine) return;
      if (registration.installing) return;

      // Si ya había una versión nueva descargada esperando, mostramos el modal de inmediato
      if (registration.waiting) {
        setNeedRefresh(true);
        return;
      }

      isChecking = true;
      try {
        const resp = await fetch(swUrl, {
          cache: 'no-store',
          headers: {
            cache: 'no-store',
            'cache-control': 'no-cache',
          },
        });

        if (resp?.status === 200) {
          await registration.update();
          if (registration.waiting) {
            setNeedRefresh(true);
          }
        }
      } catch (err) {
        // Silencioso ante microcortes de red
      } finally {
        isChecking = false;
      }
    };

    // 1. Revisión inmediata al arrancar
    checkForUpdates();

    // 2. Revisión periódica cada minuto mientras la pestaña esté visible
    const intervalId = setInterval(() => {
      if (!document.hidden) checkForUpdates();
    }, 60000);

    // 3. Revisión instantánea al volver a la app o recuperar conexión
    const handleWakeUp = () => {
      if (!document.hidden) checkForUpdates();
    };

    window.addEventListener('online', handleWakeUp);
    window.addEventListener('focus', handleWakeUp);
    document.addEventListener('visibilitychange', handleWakeUp);

    return () => {
      clearInterval(intervalId);
      window.removeEventListener('online', handleWakeUp);
      window.removeEventListener('focus', handleWakeUp);
      document.removeEventListener('visibilitychange', handleWakeUp);
    };
  }, [swInfo, setNeedRefresh]);

  useEffect(() => {
    // 1. Detección de entorno Standalone (App instalada Y ejecutándose como app)
    const checkStandalone = () => {
      return (
        (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) ||
        window.navigator.standalone === true
      );
    };
    
    setIsStandalone(checkStandalone());

    // 2. Captura del evento de instalación del navegador
    const handleBeforeInstallPrompt = (e) => {
      e.preventDefault();
      setDeferredPrompt(e);
      setIsInstallable(true);
    };

    // 3. Limpieza post-instalación
    const handleAppInstalled = () => {
      setIsInstallable(false);
      // 🔥 ELIMINAMOS EL CAMBIO DE ESTADO AQUÍ
      // Instalar la app NO convierte a la pestaña actual en la app.
      // El cliente debe quedarse exactamente donde estaba (el Login de su QR).
      setDeferredPrompt(null);
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    window.addEventListener('appinstalled', handleAppInstalled);

    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
      window.removeEventListener('appinstalled', handleAppInstalled);
    };
  }, []);

  const promptInstall = async () => {
    if (!deferredPrompt) return null;
    
    deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    
    if (outcome === 'accepted') {
      setIsInstallable(false);
      setDeferredPrompt(null);
    }
    
    return outcome;
  };

  // Exponemos los métodos y estados del Service Worker al ecosistema
  return { 
    isInstallable, 
    promptInstall, 
    isStandalone, 
    needRefresh, 
    updateServiceWorker 
  };
};