import client from '../../../api/client.js';

export const adminMenuModel = {
  // --- PRODUCTOS ---
  getProducts: async () => {
    const response = await client.get('/menu/products');
    return response.data;
  },
  createProduct: async (productData) => {
    const response = await client.post('/menu/products', productData);
    return response.data;
  },
  updateProduct: async (id, productData) => {
    const response = await client.put(`/menu/products/${id}`, productData);
    return response.data;
  },
  deleteProduct: async (id) => {
    const response = await client.delete(`/menu/products/${id}`);
    return response.data;
  },

  // --- SKUs (BASE Y PERSONALIZADOS) ---
  getProductBySku: async (sku) => {
    const response = await client.get(`/menu/products/sku/${encodeURIComponent(sku)}`);
    return response.data;
  },
  updateProductSku: async (id, sku) => {
    const response = await client.patch(`/menu/products/${id}/sku`, { sku });
    return response.data;
  },
  updateProductCustomSkus: async (id, customSkus) => {
    const response = await client.put(`/menu/products/${id}/custom-skus`, { customSkus });
    return response.data;
  },
  bulkGenerateSkus: async ({ productIds = null, prefix = 'LYA' } = {}) => {
    const payload = { prefix };
    if (Array.isArray(productIds) && productIds.length > 0) {
      payload.productIds = productIds;
    }
    const response = await client.post('/menu/products/skus/generate', payload);
    return response.data;
  },

  // --- CATEGORÍAS ---
  getCategories: async () => {
    const response = await client.get('/menu/categories');
    return response.data;
  },
  createCategory: async (name) => {
    const response = await client.post('/menu/categories', { name });
    return response.data;
  },
  updateCategory: async (id, name) => {
    const response = await client.put(`/menu/categories/${id}`, { name });
    return response.data;
  },
  deleteCategory: async (id) => {
    const response = await client.delete(`/menu/categories/${id}`);
    return response.data;
  },
  reorderCategories: async (items) => {
    const response = await client.put('/menu/categories/reorder', { items });
    return response.data;
  },

  // --- OPCIONES GLOBALES ---
  getGlobalOptions: async () => {
    const response = await client.get('/menu/options');
    return response.data;
  },
  createGlobalOption: async (data) => {
    const response = await client.post('/menu/options', data);
    return response.data;
  },
  deleteGlobalOption: async (id) => {
    const response = await client.delete(`/menu/options/${id}`);
    return response.data;
  },
  reorderGlobalOptions: async (items) => {
    const response = await client.put('/menu/options/reorder', { items });
    return response.data;
  }
};