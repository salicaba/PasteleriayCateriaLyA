// src/modules/pasteleria/models/pedidosModel.js
import client from '../../../api/client.js';

const API_URL = '/pasteleria/pedidos'; 

export const fetchPedidosPasteleria = async () => {
  try {
    const response = await client.get(API_URL);
    return response.data.data;
  } catch (error) {
    console.error("Error al obtener los pedidos desde la BD:", error);
    return [];
  }
};

export const crearPedidoReal = async (pedidoData) => {
  try {
    const response = await client.post(API_URL, pedidoData);
    return response.data;
  } catch (error) {
    console.error("Error al crear el pedido en la BD:", error);
    throw error;
  }
};

export const registrarAbonoReal = async (id, monto, metodo) => {
  try {
    // 🔥 FIX: Agregamos "metodo" tanto en los parámetros como en el envío de datos
    const response = await client.post(`${API_URL}/${id}/abonos`, { monto, metodo });
    return response.data;
  } catch (error) {
    console.error("Error al registrar el abono en la BD:", error);
    throw error;
  }
};

export const actualizarEstadoPedidoReal = async (id, estado) => {
  try {
    const response = await client.put(`${API_URL}/${id}/estado`, { estado });
    return response.data.data; 
  } catch (error) {
    console.error("Error al actualizar el estado en la BD:", error);
    throw error;
  }
};

export const editarPedidoReal = async (id, pedidoData) => {
  try {
    const response = await client.put(`${API_URL}/${id}`, pedidoData);
    return response.data;
  } catch (error) {
    console.error("Error al editar el pedido en la BD:", error);
    throw error;
  }
};

// 🔥 Trae el pedido completo (CON imagen) y soporta búsqueda por código escaneado
export const fetchPedidoByIdReal = async (id) => {
  try {
    const cleanId = encodeURIComponent(String(id || '').trim().toUpperCase());
    const response = await client.get(`${API_URL}/${cleanId}`);
    return response.data.data;
  } catch (error) {
    console.error("Error al obtener los detalles del pedido:", error);
    return null;
  }
};

// 🔥 NUEVO: Crear lote de pedidos adelantados (Vitrina)
export const crearLoteVitrinaReal = async (loteData) => {
  try {
    const response = await client.post(`${API_URL}/vitrina-lote`, loteData);
    return response.data;
  } catch (error) {
    console.error("Error al crear el lote de vitrina:", error);
    throw error;
  }
};

// 🔥 NUEVO: Cancelación en bloque de sobrantes de vitrina sin abono
export const cancelarSobrantesVitrinaReal = async (payload) => {
  try {
    const response = await client.put(`${API_URL}/vitrina-cancelar-sobrantes`, payload);
    return response.data;
  } catch (error) {
    console.error("Error al cancelar sobrantes de vitrina:", error);
    throw error;
  }
};

// 🔥 NUEVO: Marcar etiquetas como impresas
export const marcarEtiquetasImpresasReal = async (ids) => {
  try {
    const response = await client.put(`${API_URL}/etiquetas-impresas`, { ids });
    return response.data;
  } catch (error) {
    console.error("Error al marcar etiquetas impresas:", error);
    throw error;
  }
};

// 🔥 NUEVO: Marcar primer envío por WhatsApp (y guardar teléfono si el pedido no tenía)
export const marcarComprobanteEnviadoReal = async (id, telefono) => {
  try {
    const cleanId = encodeURIComponent(String(id || '').trim().toUpperCase());
    const payload = telefono ? { telefono } : {};
    const response = await client.put(`${API_URL}/${cleanId}/comprobante-enviado`, payload);
    return response.data;
  } catch (error) {
    console.error("Error al marcar comprobante enviado:", error);
    throw error;
  }
};

// 🔥 NUEVO: Entregar pedido directamente
export const entregarPedidoReal = async (id) => {
  try {
    const response = await client.put(`${API_URL}/${id}/entregar`);
    return response.data;
  } catch (error) {
    console.error("Error al entregar pedido:", error);
    throw error;
  }
};

// 🔥 NUEVO: Liquidar restante y entregar en una sola transacción
export const cobrarYEntregarPedidoReal = async (id, payload = {}) => {
  try {
    const response = await client.put(`${API_URL}/${id}/cobrar-entregar`, payload);
    return response.data;
  } catch (error) {
    console.error("Error al cobrar y entregar pedido:", error);
    throw error;
  }
};

// 🔥 NUEVO: Cancelar pedido individual con motivo
export const cancelarPedidoReal = async (id, motivoCancelacion = '') => {
  try {
    const response = await client.put(`${API_URL}/${id}/cancelar`, { motivoCancelacion });
    return response.data;
  } catch (error) {
    console.error("Error al cancelar pedido:", error);
    throw error;
  }
};