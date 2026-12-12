// frontend/src/modules/cafeteria/controllers/usePosMenu.js
import { useState, useEffect, useMemo, useCallback } from 'react';
import client from '../../../api/client.js';
import { socket } from '../../../api/socket.js';

export const usePosMenu = (isVitrina) => {
  const [dbProducts, setDbProducts] = useState([]); 
  const [dbCategories, setDbCategories] = useState([]);
  const [activePromotions, setActivePromotions] = useState([]); 
  const [isMenuReady, setIsMenuReady] = useState(false);
  const [filtroTexto, setFiltroTexto] = useState('');
  const [categoriaActiva, setCategoriaActiva] = useState('todas');
  const [promoFiltro, setPromoFiltro] = useState(null); // ✨ Estado para filtrar por promoción/color

  const loadData = useCallback(async () => {
    try {
      const timestamp = Date.now(); // 🔥 FIX: Rompemos la caché
      const [prodsRes, catsRes, promoRes] = await Promise.all([
        client.get(`/menu/products?_t=${timestamp}`),
        client.get(`/menu/categories?_t=${timestamp}`),
        client.get(`/promotions?_t=${timestamp}`).catch((err) => {
          console.error("⚠️ Error exacto al pedir promociones:", err);
          return { data: [] };
        })
      ]);
      
      const prods = prodsRes.data;
      const cats = catsRes.data;

      const activeProducts = prods.filter(p => {
        const estado = p.isActive !== undefined ? p.isActive : p.disponible;
        if (estado === false || estado === 0 || estado === '0') return false;
        return true;
      }).map(p => {
        const baseVal = parseFloat(p.basePrice || p.precioBase || p.precio || 0);
        return {
          ...p,
          nombre: p.name || p.nombre || 'Sin Nombre',
          precio: baseVal,
          precioBase: baseVal, 
          imagen: p.imageUrl || p.imagen || p.image || null,
          categoria: p.categoryId || p.categoria,
          stock: p.stockQuantity || p.stock || 0
        };
      });
      
      setDbProducts(activeProducts); 

      const rawPromoData = promoRes.data;
      const promosList = Array.isArray(rawPromoData) 
        ? rawPromoData 
        : (rawPromoData?.data || rawPromoData?.promotions || []);
      
      setActivePromotions(promosList);

      const hasTodas = cats.some(c => c.id === 'todas' || c.name.trim().toLowerCase() === 'todas');
      const finalCats = hasTodas ? cats : [{ id: 'todas', name: 'Todas' }, ...cats];
      
      setDbCategories(finalCats);
    } catch (error) {
      console.error("🔥 Error al cargar menú y promociones en POS", error);
    } finally {
      setIsMenuReady(true);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useEffect(() => {
    const handleStockUpdate = (updates) => {
      setDbProducts(prevProducts => prevProducts.map(p => {
        const update = updates.find(u => u.id === p.id);
        if (update) {
          return { 
            ...p, 
            stock: update.stock, 
            // Blindaje: Solo sobreescribir isAgotado si viene en el payload
            isAgotado: update.isAgotado !== undefined ? update.isAgotado : p.isAgotado 
          };
        }
        return p;
      }));
    };

    const handlePromoChange = async () => {
      try {
        // 🔥 FIX: Rompemos la caché en la actualización por socket también
        const res = await client.get(`/promotions?_t=${Date.now()}`);
        const raw = res.data;
        const list = Array.isArray(raw) ? raw : (raw?.data || raw?.promotions || []);
        setActivePromotions(list);
      } catch (err) {
        console.error('🔥 Error sincronizando promos vía socket:', err);
      }
    };

    // 🔥 FIX: Suscripciones correctas alineadas con el backend
    socket.on('stock:update', handleStockUpdate);
    socket.on('menu:promotions_updated', handlePromoChange);
    socket.on('pos:update', loadData); // Soporte nativo para refresco global forzado

    return () => {
      socket.off('stock:update', handleStockUpdate);
      socket.off('menu:promotions_updated', handlePromoChange);
      socket.off('pos:update', loadData);
    };
  }, [loadData]);

  // Si el usuario cambia de categoría manualmente, limpiamos el filtro de promoción
  const handleSelectCategoria = useCallback((catId) => {
    setCategoriaActiva(catId);
    setPromoFiltro(null);
  }, []);

  const filteredProducts = useMemo(() => {
    const query = (filtroTexto || '').trim().toLowerCase();

    return dbProducts.filter(p => {
      const productName = (p.nombre || p.name || '').toLowerCase();
      const productSku = String(p.sku || '').toLowerCase();
      const matchText = !query || productName.includes(query) || productSku.includes(query);

      // ✨ Si hay una promoción seleccionada, mostramos todos los productos que participan en ella (sin importar categoría)
      if (promoFiltro) {
        const pIdStr = String(p.id).toLowerCase();
        const isSingle = String(promoFiltro.productId || promoFiltro.product_id || '').toLowerCase() === pIdStr;
        const isTrigger = Array.isArray(promoFiltro.applyToProducts) && promoFiltro.applyToProducts.length > 0
          ? promoFiltro.applyToProducts.map(id => String(id).toLowerCase()).includes(pIdStr)
          : isSingle;

        if (!isTrigger) return false;
        if (isVitrina) return matchText && p.requiereCocina === false;
        return matchText;
      }

      const matchCat = categoriaActiva === 'todas' || p.categoria === categoriaActiva || p.categoryId === categoriaActiva;
      
      if (isVitrina) return matchText && matchCat && p.requiereCocina === false;
      return matchText && matchCat;
    });
  }, [filtroTexto, categoriaActiva, dbProducts, isVitrina, promoFiltro]);

  return {
    dbProducts, 
    dbCategories,
    activePromotions, 
    isMenuReady,
    filtroTexto, 
    setFiltroTexto,
    categoriaActiva, 
    setCategoriaActiva: handleSelectCategoria,
    promoFiltro,
    setPromoFiltro,
    filteredProducts
  };
};