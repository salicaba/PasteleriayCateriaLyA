//frontend/src/modules/admin/controllers/useMenuManagerController.js
import { useState, useEffect, useCallback } from 'react';
import { adminMenuModel } from '../models/adminMenuModel';
import api from '../../../api/client';
import { socket } from '../../../api/socket';

export const useMenuManagerController = ({ showToast }) => {
  const [products, setProducts] = useState([]);
  const [categories, setCategories] = useState([]);
  const [globalOptions, setGlobalOptions] = useState([]);
  const [isLoading, setIsLoading] = useState(true);

  const [processingActions, setProcessingActions] = useState({});

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isCategoryManagerOpen, setIsCategoryManagerOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState(null);

  const [categoryToEdit, setCategoryToEdit] = useState(null);
  const [categoryToDelete, setCategoryToDelete] = useState(null);
  const [productToDelete, setProductToDelete] = useState(null);

  const [isStatsModalOpen, setIsStatsModalOpen] = useState(false);
  const [selectedProductForStats, setSelectedProductForStats] = useState(null);
  const [productStats, setProductStats] = useState({ cantidad: 0, ingreso: 0 });
  const [isFetchingStats, setIsFetchingStats] = useState(false);
  const [statsPeriod, setStatsPeriod] = useState('month');

  const loadData = useCallback(async (showLoadingScreen = true) => {
    try {
      if (showLoadingScreen) setIsLoading(true);
      const [fetchedCategories, fetchedProducts, fetchedOptions] = await Promise.all([
        adminMenuModel.getCategories(),
        adminMenuModel.getProducts(),
        adminMenuModel.getGlobalOptions()
      ]);
      setCategories(fetchedCategories);
      setProducts(fetchedProducts);
      setGlobalOptions(fetchedOptions);
    } catch (error) {
      console.error('Error al cargar catálogo:', error);
      showToast('Error al cargar catálogo desde el servidor', 'error');
    } finally {
      if (showLoadingScreen) setIsLoading(false);
    }
  }, [showToast]);

  useEffect(() => { loadData(true); }, [loadData]);

  // ==========================================
  // 🚀 SINCRONIZACIÓN DE STOCK Y CATÁLOGO EN TIEMPO REAL
  // ==========================================
  useEffect(() => {
    const handleBackgroundSync = () => {
      loadData(false);
    };

    socket.on('stock:update', handleBackgroundSync);
    socket.on('pos:update', handleBackgroundSync);

    return () => {
      socket.off('stock:update', handleBackgroundSync);
      socket.off('pos:update', handleBackgroundSync);
    };
  }, [loadData]);

  // ==========================================
  // GESTIÓN DE ANALÍTICAS
  // ==========================================
  const openStatsModal = async (product) => {
    setSelectedProductForStats(product);
    setStatsPeriod('month');
    setIsStatsModalOpen(true);
    await fetchProductStats(product.id, 'month');
  };

  const fetchProductStats = async (productId, period) => {
    setIsFetchingStats(true);
    try {
      const res = await api.get(`/reports/product/${productId}/stats?period=${period}`);
      setProductStats(res.data.data);
      setStatsPeriod(period);
    } catch (e) {
      showToast('Error al cargar métricas del producto', 'error');
      setProductStats({ cantidad: 0, ingreso: 0 });
    } finally {
      setIsFetchingStats(false);
    }
  };

  // ==========================================
  // GESTIÓN DE CATEGORÍAS
  // ==========================================
  const saveCategory = async (name) => {
    try {
      if (categoryToEdit) {
        await adminMenuModel.updateCategory(categoryToEdit.id, name);
        showToast('Categoría actualizada correctamente', 'success');
      } else {
        await adminMenuModel.createCategory(name);
        showToast('Categoría creada exitosamente', 'success');
      }
      setCategoryToEdit(null);
      await loadData(false);
    } catch (error) {
      showToast(error.response?.data?.message || 'Error al guardar la categoría', 'error');
    }
  };

  const requestRemoveCategory = (id) => setCategoryToDelete(id);
  const cancelRemoveCategory = () => setCategoryToDelete(null);

  const confirmRemoveCategory = async () => {
    if (!categoryToDelete) return;
    try {
      await adminMenuModel.deleteCategory(categoryToDelete);
      showToast('Categoría eliminada por completo', 'success');
      await loadData(false);
    } catch (error) {
      showToast(error.response?.data?.message || 'Error al eliminar categoría', 'error');
    } finally {
      setCategoryToDelete(null);
    }
  };

  const handleDragEndAPI = async (newList) => {
    try {
      const payload = newList.map((cat, index) => ({ id: cat.id, order: index }));
      await adminMenuModel.reorderCategories(payload);
      showToast('Orden del menú guardado', 'success');
    } catch (error) {
      showToast('Error al guardar el nuevo orden', 'error');
      await loadData(false);
    }
  };

  // ==========================================
  // GESTIÓN DE PRODUCTOS Y SKUs
  // ==========================================
  const openModal = (product = null) => {
    setEditingProduct(product);
    setIsModalOpen(true);
  };

  const saveProduct = async (data) => {
    showToast('Guardando producto...', 'warning');
    try {
      const payload = { ...data };

      if (editingProduct) {
        await adminMenuModel.updateProduct(editingProduct.id, payload);
      } else {
        await adminMenuModel.createProduct(payload);
      }

      setIsModalOpen(false);
      await loadData(false);
      showToast('Producto guardado con éxito', 'success');
    } catch (error) {
      console.error('Error al guardar producto:', error);
      showToast(error.response?.data?.message || 'Ocurrió un error al guardar el producto', 'error');
      throw error;
    }
  };

  const updateProductSku = async (productId, sku) => {
    try {
      const res = await adminMenuModel.updateProductSku(productId, sku);
      const updatedSku = res?.product?.sku ?? null;
      setProducts(prev => prev.map(p => p.id === productId ? { ...p, sku: updatedSku } : p));
      showToast(updatedSku ? `SKU guardado: ${updatedSku}` : 'SKU removido', 'success');
      return res;
    } catch (error) {
      showToast(error.response?.data?.message || 'Error al guardar SKU', 'error');
      throw error;
    }
  };

  const updateProductCustomSkus = async (productId, customSkus, successMsg = 'SKUs personalizados guardados') => {
    try {
      const res = await adminMenuModel.updateProductCustomSkus(productId, customSkus);
      const savedList = res?.product?.customSkus ?? customSkus;
      setProducts(prev => prev.map(p => p.id === productId ? { ...p, customSkus: savedList } : p));
      showToast(successMsg, 'success');
      return res;
    } catch (error) {
      showToast(error.response?.data?.message || 'Error al guardar SKUs personalizados', 'error');
      throw error;
    }
  };

  const bulkGenerateSkus = async (options = {}) => {
    try {
      const res = await adminMenuModel.bulkGenerateSkus(options);
      await loadData(false);
      showToast(res.message || 'SKUs generados correctamente', res.count > 0 ? 'success' : 'warning');
      return res;
    } catch (error) {
      showToast(error.response?.data?.message || 'Error al generar SKUs', 'error');
      throw error;
    }
  };

  const requestRemoveProduct = (id) => setProductToDelete(id);
  const cancelRemoveProduct = () => setProductToDelete(null);

  const confirmRemoveProduct = async () => {
    if (!productToDelete) return;
    showToast('Eliminando producto del menú...', 'warning');
    try {
      await adminMenuModel.deleteProduct(productToDelete);
      showToast('Producto eliminado exitosamente', 'success');
      await loadData(false);
    } catch (error) {
      showToast(error.response?.data?.message || 'Error al eliminar producto', 'error');
    } finally {
      setProductToDelete(null);
    }
  };

  const toggleAvailability = async (id) => {
    const product = products.find(p => p.id === id);
    if (!product) return;

    setProcessingActions(prev => ({ ...prev, [id]: 'availability' }));

    const currentState = product.isActive !== undefined ? product.isActive : product.disponible;
    const newState = !currentState;

    try {
      await adminMenuModel.updateProduct(id, { ...product, isActive: newState, disponible: newState });
      showToast(`Producto marcado como ${newState ? 'Activo' : 'Inactivo'}`, 'success');
      await loadData(false);
    } catch (error) {
      showToast(error.response?.data?.message || 'Error al actualizar disponibilidad', 'error');
    } finally {
      setProcessingActions(prev => { const next = { ...prev }; delete next[id]; return next; });
    }
  };

  const toggleAgotado = async (id) => {
    const product = products.find(p => p.id === id);
    if (!product) return;

    setProcessingActions(prev => ({ ...prev, [id]: 'agotado' }));

    const currentState = product.isAgotado || false;
    const newState = !currentState;

    try {
      setProducts(prevProducts => prevProducts.map(p => p.id === id ? { ...p, isAgotado: newState } : p));
      await adminMenuModel.updateProduct(id, { ...product, isAgotado: newState });
      showToast(newState ? '¡Producto marcado como AGOTADO!' : '¡Producto nuevamente en venta!', 'success');
      loadData(false);
    } catch (error) {
      setProducts(prevProducts => prevProducts.map(p => p.id === id ? { ...p, isAgotado: currentState } : p));
      showToast(error.response?.data?.message || 'Error al cambiar el estado de inventario', 'error');
    } finally {
      setProcessingActions(prev => { const next = { ...prev }; delete next[id]; return next; });
    }
  };

  // ==========================================
  // GESTIÓN DE OPCIONES GLOBALES
  // ==========================================
  const saveGlobalOption = async (tipo, nombre, precio) => {
    try {
      const res = await adminMenuModel.createGlobalOption({ tipo, nombre, precioAdicional: Number(precio) });
      setGlobalOptions(prev => [...prev, res]);
      showToast('Opción global añadida correctamente', 'success');
    } catch (error) {
      showToast(error.response?.data?.message || 'Error al guardar la opción global', 'error');
    }
  };

  const removeGlobalOption = async (id) => {
    try {
      await adminMenuModel.deleteGlobalOption(id);
      setGlobalOptions(prev => prev.filter(o => o.id !== id));
      showToast('Opción global eliminada', 'success');
    } catch (error) {
      showToast(error.response?.data?.message || 'Error al eliminar opción global', 'error');
    }
  };

  const handleDragEndOptionsAPI = async (newList) => {
    try {
      const payload = newList.map((opt, index) => ({ id: opt.id, order: index }));
      await adminMenuModel.reorderGlobalOptions(payload);
    } catch (error) {
      showToast('Error al reordenar la lista', 'error');
      await loadData(false);
    }
  };

  return {
    products, categories, setCategories,
    isModalOpen, isCategoryManagerOpen, setIsCategoryManagerOpen,
    categoryToEdit, setCategoryToEdit,
    categoryToDelete, requestRemoveCategory, confirmRemoveCategory, cancelRemoveCategory,
    editingProduct, openModal, closeModal: () => setIsModalOpen(false),
    saveProduct, saveCategory, handleDragEndAPI,
    updateProductSku, updateProductCustomSkus, bulkGenerateSkus, reloadCatalog: () => loadData(false),

    productToDelete, requestRemoveProduct, confirmRemoveProduct, cancelRemoveProduct,
    deleteProduct: requestRemoveProduct,
    toggleAvailability,
    toggleAgotado,
    processingActions,

    globalOptions, setGlobalOptions, saveGlobalOption, removeGlobalOption, handleDragEndOptionsAPI,
    isLoading,

    isStatsModalOpen, setIsStatsModalOpen,
    selectedProductForStats, productStats,
    isFetchingStats, statsPeriod,
    openStatsModal, fetchProductStats
  };
};