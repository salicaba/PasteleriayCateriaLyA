// frontend/src/modules/pasteleria/controllers/usePasteleriaConfig.js
import { useState, useEffect, useCallback } from 'react';
import client from '../../../api/client';
import { socket } from '../../../api/socket';

const DEFAULT_CONFIG = {
  categorias: [],
  tamanos: [],
  sabores: []
};

export const usePasteleriaConfig = () => {
  const [config, setConfig] = useState(() => {
    const saved = localStorage.getItem('lya_pasteleria_config');
    return saved ? JSON.parse(saved) : null; 
  });
  
  const [isLoading, setIsLoading] = useState(true);

  const applyConfigIfChanged = useCallback((incoming) => {
    if (!incoming || typeof incoming !== 'object') return;
    setConfig((prev) => {
      if (JSON.stringify(prev) === JSON.stringify(incoming)) return prev;
      localStorage.setItem('lya_pasteleria_config', JSON.stringify(incoming));
      return incoming;
    });
  }, []);

  // 1. OBTENCIÓN DESDE LA BASE DE DATOS
  const fetchConfig = useCallback(async (isInitialLoad = true) => {
    if (isInitialLoad) setIsLoading(true);
    try {
      // Apuntamos a la ruta maestra de configuración
      const res = await client.get('/settings'); 
      // Buscamos nuestra llave específica
      const data = res.data?.pasteleria_config || DEFAULT_CONFIG;
      
      applyConfigIfChanged(data);
    } catch (error) {
      console.error("Error obteniendo config de BD, usando caché local:", error);
      if (isInitialLoad && !config) setConfig(DEFAULT_CONFIG);
    } finally {
      if (isInitialLoad) setIsLoading(false);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [applyConfigIfChanged]);

  useEffect(() => {
    fetchConfig(true);
  }, [fetchConfig]);

  // 🔥 SINCRONIZACIÓN EN TIEMPO REAL DEL CATÁLOGO VÍA SOCKET.IO
  useEffect(() => {
    const handleConfigUpdate = (updates) => {
      if (updates?.pasteleria_config && typeof updates.pasteleria_config === 'object') {
        applyConfigIfChanged(updates.pasteleria_config);
      }
    };

    const handleReconnect = () => {
      fetchConfig(false);
    };

    socket.on('config:update', handleConfigUpdate);
    socket.on('connect', handleReconnect);

    return () => {
      socket.off('config:update', handleConfigUpdate);
      socket.off('connect', handleReconnect);
    };
  }, [applyConfigIfChanged, fetchConfig]);

  // 2. PERSISTENCIA REAL EN BASE DE DATOS
  const updateConfig = async (newConfig) => {
    setConfig(newConfig);
    localStorage.setItem('lya_pasteleria_config', JSON.stringify(newConfig));

    try {
      // Mandamos a guardar específicamente la llave 'pasteleria_config'
      await client.put('/settings', { pasteleria_config: newConfig });
    } catch (error) {
      console.error("Error al guardar la configuración en la BD:", error);
      throw error; 
    }
  };

  return { 
    config: config || DEFAULT_CONFIG, 
    updateConfig, 
    isLoading 
  };
};