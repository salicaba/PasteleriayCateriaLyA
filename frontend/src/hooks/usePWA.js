// frontend/src/hooks/usePWA.js
import { useState, useEffect, useCallback, useRef } from 'react';
import { useRegisterSW } from 'virtual:pwa-register/react';

export const usePWA = () => {
  const [isInstallable, setIsInstallable] = useState(false);
  const [deferredPrompt, setDeferredPrompt] = useState(null);
  const [isStandalone, setIsStandalone] = useState(false);
  const [swInfo, setSwInfo] = useState(null);
  const isReloadingRef = useRef(false);

  // 🔥 INTERCEPTOR DEL SERVICE WORKER PARA ACTUALIZACIONES
  const {
    needRefresh: [needRefresh, setNeedRefresh],
    updateServiceWorker: rawUpdateServiceWorker,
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

  // 🔥 ACTUALIZACIÓN BLINDADA (funciona en navegador y en PWA instalada sin botón de recargar)
  const updateServiceWorker = useCallback(async (reloadPage = true) => {
    if (isReloadingRef.current) return;

    const triggerReload = () => {
      if (isReloadingRef.current) return;
      isReloadingRef.current = true;
      window.location.reload();
    };

    if (reloadPage && 'serviceWorker' in navigator) {
      navigator.serviceWorker.addEventListener('controllerchange', triggerReload, { once: true });
    }

    try {
      const reg = swInfo?.registration || (await navigator.serviceWorker?.getRegistration());
      if (reg?.waiting) {
        reg.waiting.postMessage({ type: 'SKIP_WAITING' });
      }
      await rawUpdateServiceWorker(reloadPage);
    } catch (err) {
      console.error('Error al aplicar la actualización del SW:', err);
    }

    // 🔥 Respaldo de seguridad: si el navegador/PWA no dispara controllerchange en 2.5s, recargamos igual
    if (reloadPage) {
      setTimeout(triggerReload, 2500);
    }
  }, [swInfo, rawUpdateServiceWorker]);

  // 🔥 BÚSQUEDA ACTIVA DE ACTUALIZACIONES (al abrir, cada 60s y al volver a la app/red)
  useEffect(() => {
    if (!swInfo?.registration) return;

    const { swUrl, registration } = swInfo;
    let isChecking = false;

    const checkForUpdates = async () => {
      if (isChecking || !navigator.onLine) return;
      if (registration.installing) return;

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

    checkForUpdates();

    const intervalId = setInterval(() => {
      if (!document.hidden) checkForUpdates();
    }, 60000);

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
    const checkStandalone = () => {
      return (
        (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) ||
        window.navigator.standalone === true
      );
    };
    
    setIsStandalone(checkStandalone());

    const handleBeforeInstallPrompt = (e) => {
      e.preventDefault();
      setDeferredPrompt(e);
      setIsInstallable(true);
    };

    const handleAppInstalled = () => {
      setIsInstallable(false);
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

  return { 
    isInstallable, 
    promptInstall, 
    isStandalone, 
    needRefresh, 
    updateServiceWorker 
  };
};