// src/modules/pasteleria/controllers/usePedidosController.js
import { useState, useEffect, useRef, useCallback } from 'react';
import toast from 'react-hot-toast';
import { socket } from '../../../api/socket';
import { 
  fetchPedidosPasteleria, 
  crearPedidoReal,
  registrarAbonoReal,
  editarPedidoReal,
  fetchPedidoByIdReal,
  entregarPedidoReal,
  cobrarYEntregarPedidoReal,
  cancelarPedidoReal,
  marcarComprobanteEnviadoReal
} from '../models/pedidosModel';

const toLightweightPedido = (pedido) => {
  if (!pedido) return pedido;
  const { imagenesReferencia, ...ligero } = pedido;
  return ligero;
};

export const usePedidosController = () => {
  const [pedidos, setPedidos] = useState([]);
  const [loading, setLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false); 
  
  const [viewMode, setViewMode] = useState('grid'); 
  const [activeTab, setActiveTab] = useState('activos'); 
  const [originFilter, setOriginFilter] = useState('ALL'); // 'ALL' | 'ENCARGO' | 'VITRINA'
  const [searchQuery, setSearchQuery] = useState('');
  
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [fechaPredefinida, setFechaPredefinida] = useState(null);
  
  const [abonoModal, setAbonoModal] = useState({ isOpen: false, pedido: null });
  const [abonoForm, setAbonoForm] = useState({ monto: '', metodo: 'efectivo', recibido: '' });

  const [ticketModal, setTicketModal] = useState({ isOpen: false, pedido: null });
  const [confirmModal, setConfirmModal] = useState({ isOpen: false, tipo: '', pedido: null });

  const [detalleModal, setDetalleModal] = useState({ isOpen: false, pedido: null });
  const [pedidoAEditar, setPedidoAEditar] = useState(null);

  // ESTADO PARA LA PANTALLA DE ÉXITO TIPO CAFETERÍA
  const [successScreen, setSuccessScreen] = useState({ isOpen: false, title: '', subtitle: '' });

  const [refundConfirmModal, setRefundConfirmModal] = useState({ isOpen: false, datosPedido: null, devolucion: 0 });

  // Refs para acceso seguro dentro de listeners de socket y escáner
  const detalleOpenIdRef = useRef(null);
  const pedidosRef = useRef([]);

  useEffect(() => {
    detalleOpenIdRef.current = detalleModal.isOpen ? detalleModal.pedido?.id || null : null;
  }, [detalleModal.isOpen, detalleModal.pedido?.id]);

  useEffect(() => {
    pedidosRef.current = pedidos;
  }, [pedidos]);

  const upsertPedidoInState = useCallback((incoming) => {
    if (!incoming?.id) return;
    const ligero = toLightweightPedido(incoming);

    setPedidos((prev) => {
      const idx = prev.findIndex((p) => p.id === ligero.id);
      if (idx !== -1) {
        const merged = { ...prev[idx], ...ligero };
        if (JSON.stringify(prev[idx]) === JSON.stringify(merged)) return prev;
        return prev.map((p) => (p.id === ligero.id ? merged : p));
      }
      return [ligero, ...prev];
    });
  }, []);

  const loadPedidos = useCallback(async (isInitialLoad = true) => {
    if (isInitialLoad) setLoading(true);
    try {
      const data = await fetchPedidosPasteleria();
      if (Array.isArray(data)) {
        setPedidos(data);
      }
    } finally {
      if (isInitialLoad) setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadPedidos(true);
  }, [loadPedidos]);

  // 🔥 SINCRONIZACIÓN EN TIEMPO REAL VÍA SOCKET.IO (Individual + Lotes de Vitrina + Etiquetas)
  useEffect(() => {
    const handlePasteleriaUpdated = async (payload) => {
      const action = payload?.action;

      // 1. Eventos en lote (Lotes de vitrina y marcado de etiquetas)
      if (action === 'batch_created' && Array.isArray(payload?.pedidos)) {
        setPedidos((prev) => {
          const map = new Map(prev.map((p) => [p.id, p]));
          payload.pedidos.forEach((p) => {
            if (p?.id) map.set(p.id, toLightweightPedido(p));
          });
          return Array.from(map.values());
        });
        return;
      }

      if (action === 'batch_cancelled' && Array.isArray(payload?.ids)) {
        const idSet = new Set(payload.ids);
        const nowIso = new Date().toISOString();
        setPedidos((prev) =>
          prev.map((p) =>
            idSet.has(p.id)
              ? {
                  ...p,
                  estado: payload.estado || 'cancelado',
                  motivoCancelacion: payload.motivoCancelacion || p.motivoCancelacion,
                  updatedAt: nowIso,
                }
              : p
          )
        );
        if (detalleOpenIdRef.current && idSet.has(detalleOpenIdRef.current)) {
          setDetalleModal((prev) =>
            prev.isOpen && idSet.has(prev.pedido?.id)
              ? { ...prev, pedido: { ...prev.pedido, estado: 'cancelado' } }
              : prev
          );
        }
        return;
      }

      if (action === 'labels_printed' && Array.isArray(payload?.ids)) {
        const idSet = new Set(payload.ids);
        setPedidos((prev) =>
          prev.map((p) => (idSet.has(p.id) ? { ...p, etiquetaImpresa: true } : p))
        );
        return;
      }

      // 2. Evento individual tradicional
      const incoming = payload?.pedido;
      if (!incoming?.id) {
        loadPedidos(false);
        return;
      }

      const ligero = toLightweightPedido(incoming);
      upsertPedidoInState(ligero);

      if (detalleOpenIdRef.current === ligero.id) {
        setDetalleModal((prev) =>
          prev.isOpen && prev.pedido?.id === ligero.id
            ? { ...prev, pedido: { ...prev.pedido, ...ligero } }
            : prev
        );

        if (action === 'updated') {
          const pedidoCompleto = await fetchPedidoByIdReal(ligero.id);
          if (pedidoCompleto && detalleOpenIdRef.current === ligero.id) {
            setDetalleModal((prev) =>
              prev.isOpen && prev.pedido?.id === ligero.id
                ? { ...prev, pedido: pedidoCompleto }
                : prev
            );
          }
        }
      }

      setAbonoModal((prev) => {
        if (!prev.isOpen || prev.pedido?.id !== ligero.id) return prev;
        if (ligero.estado === 'cancelado' || ligero.estado === 'entregado') {
          return { isOpen: false, pedido: null };
        }
        return { ...prev, pedido: { ...prev.pedido, ...ligero } };
      });

      setTicketModal((prev) =>
        prev.isOpen && prev.pedido?.id === ligero.id
          ? { ...prev, pedido: { ...prev.pedido, ...ligero } }
          : prev
      );

      setConfirmModal((prev) => {
        if (!prev.isOpen || prev.pedido?.id !== ligero.id) return prev;
        if (ligero.estado === 'cancelado' || ligero.estado === 'entregado') {
          return { isOpen: false, tipo: '', pedido: null };
        }
        return { ...prev, pedido: { ...prev.pedido, ...ligero } };
      });
    };

    const handleReconnect = () => {
      loadPedidos(false);
    };

    socket.on('pasteleria:updated', handlePasteleriaUpdated);
    socket.on('connect', handleReconnect);

    return () => {
      socket.off('pasteleria:updated', handlePasteleriaUpdated);
      socket.off('connect', handleReconnect);
    };
  }, [loadPedidos, upsertPedidoInState]);

  const calcularFinanzas = (pedido) => {
    if (!pedido) return { totalPagado: 0, deuda: 0, estaLiquidado: false, requiereLiquidacionUrgente: false };
    const totalPagado = pedido.abonos?.reduce((sum, abono) => sum + (parseFloat(abono.monto) || 0), 0) || 0;
    const deuda = Math.max(0, Number(((parseFloat(pedido.costoTotal) || 0) - totalPagado).toFixed(2)));
    const estaLiquidado = deuda <= 0.009;
    
    const fechaEntrega = new Date(pedido.fechaEntrega);
    const hoy = new Date();
    const esParaHoy = fechaEntrega.toDateString() === hoy.toDateString();

    const requiereLiquidacionUrgente = esParaHoy && !estaLiquidado;

    return { totalPagado, deuda, estaLiquidado, requiereLiquidacionUrgente };
  };

  const calcularConteos = () => {
    const ahora = new Date();
    let activos = 0, atrasados = 0, entregadosHoy = 0, canceladosHoy = 0, vitrinaActivos = 0, encargosActivos = 0;

    pedidos.forEach(p => {
      const fechaEntrega = new Date(p.fechaEntrega);
      const isEntregado = p.estado === 'entregado';
      const isCancelado = p.estado === 'cancelado';
      const isHoy = new Date(p.updatedAt).toDateString() === ahora.toDateString();

      if (!isEntregado && !isCancelado) {
        if (p.tipoPedido === 'VITRINA') vitrinaActivos++;
        else encargosActivos++;
      }

      if (!isEntregado && !isCancelado && fechaEntrega >= ahora) activos++;
      if (!isEntregado && !isCancelado && fechaEntrega < ahora) atrasados++;
      if (isEntregado && isHoy) entregadosHoy++;
      if (isCancelado && isHoy) canceladosHoy++;
    });

    return { activos, atrasados, entregadosHoy, canceladosHoy, vitrinaActivos, encargosActivos };
  };

  const obtenerPedidosFiltrados = () => {
    let filtrados = [...pedidos];

    // Filtro por origen (solo aplica en tabs activos/atrasados o búsqueda)
    if (originFilter === 'VITRINA' && activeTab !== 'entregadosHoy' && activeTab !== 'canceladosHoy') {
      filtrados = filtrados.filter((p) => p.tipoPedido === 'VITRINA');
    } else if (originFilter === 'ENCARGO' && activeTab !== 'entregadosHoy' && activeTab !== 'canceladosHoy') {
      filtrados = filtrados.filter((p) => p.tipoPedido !== 'VITRINA');
    }

    if (searchQuery.trim() !== '') {
      const q = searchQuery.toLowerCase();
      return filtrados.filter(p => 
        p.estado !== 'entregado' && 
        p.estado !== 'cancelado' && (
          (p.cliente && p.cliente.toLowerCase().includes(q)) || 
          (p.id && p.id.toLowerCase().includes(q)) ||
          (p.descripcion && p.descripcion.toLowerCase().includes(q)) ||
          (Array.isArray(p.categoria) && p.categoria.join(' ').toLowerCase().includes(q)) ||
          (Array.isArray(p.saborPan) && p.saborPan.join(' ').toLowerCase().includes(q))
        )
      ).sort((a, b) => new Date(a.fechaEntrega) - new Date(b.fechaEntrega));
    }

    const ahora = new Date();
    
    filtrados = filtrados.filter(p => {
      const fechaEntrega = new Date(p.fechaEntrega);
      const isEntregado = p.estado === 'entregado';
      const isCancelado = p.estado === 'cancelado';

      if (activeTab === 'activos') return !isEntregado && !isCancelado && fechaEntrega >= ahora;
      if (activeTab === 'atrasados') return !isEntregado && !isCancelado && fechaEntrega < ahora;
      
      if (activeTab === 'entregadosHoy') {
        if (!isEntregado) return false;
        return new Date(p.updatedAt).toDateString() === ahora.toDateString();
      }

      if (activeTab === 'canceladosHoy') {
        if (!isCancelado) return false;
        return new Date(p.updatedAt).toDateString() === ahora.toDateString();
      }
      
      return true;
    });

    if (activeTab === 'canceladosHoy' || activeTab === 'entregadosHoy') {
      return filtrados.sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt));
    }

    return filtrados.sort((a, b) => new Date(a.fechaEntrega) - new Date(b.fechaEntrega));
  };

  const pedirConfirmacion = (pedido, tipo) => setConfirmModal({ isOpen: true, tipo, pedido });
  const cerrarConfirmacion = () => setConfirmModal({ isOpen: false, tipo: '', pedido: null });

  const ejecutarAccionConfirmada = async (motivoPersonalizado) => {
    const { tipo, pedido } = confirmModal;
    if (!pedido) return;

    setIsSubmitting(true);
    try {
      let response;
      if (tipo === 'entregar') {
        response = await entregarPedidoReal(pedido.id);
      } else if (tipo === 'cancelar') {
        response = await cancelarPedidoReal(pedido.id, motivoPersonalizado || 'Cancelado desde POS');
      }

      const pedidoActualizado = response?.data || response;
      if (pedidoActualizado?.id) {
        upsertPedidoInState(pedidoActualizado);
      }

      cerrarConfirmacion();

      if (detalleOpenIdRef.current === pedido.id) {
        cerrarDetalles();
      }

      if (tipo === 'entregar') {
        setSuccessScreen({
          isOpen: true,
          title: '¡Pedido Entregado!',
          subtitle: `${pedido.cliente} (${pedido.id}) marcado como entregado.`,
        });
        setTimeout(() => setSuccessScreen({ isOpen: false, title: '', subtitle: '' }), 2200);
      }
      if (tipo === 'cancelar') toast.success('Pedido cancelado correctamente');
    } catch (error) {
      toast.error(error?.response?.data?.message || 'Hubo un error al conectar con el servidor');
      cerrarConfirmacion();
    } finally {
      setIsSubmitting(false);
    }
  };

  // 🔥 NUEVO: Liquidar restante y entregar en una sola transacción (ideal para escáner y vitrina)
  const cobrarYEntregarPedido = async (pedidoId, { metodo = 'efectivo', cliente, telefono } = {}) => {
    if (!pedidoId) return false;
    setIsSubmitting(true);
    try {
      const payload = { metodo };
      if (cliente && String(cliente).trim()) payload.cliente = String(cliente).trim();
      if (telefono !== undefined) payload.telefono = String(telefono).trim();

      const res = await cobrarYEntregarPedidoReal(pedidoId, payload);
      const pedidoActualizado = res?.data || res;

      if (pedidoActualizado?.id) {
        upsertPedidoInState(pedidoActualizado);
      }

      cerrarDetalles();

      const cobrado = Number(res?.montoCobrado) || 0;
      setSuccessScreen({
        isOpen: true,
        title: cobrado > 0 ? '¡Cobrado y Entregado!' : '¡Pedido Entregado!',
        subtitle:
          cobrado > 0
            ? `Se liquidó $${cobrado.toFixed(2)} (${metodo}) y el pedido fue entregado.`
            : 'El pedido quedó marcado como entregado.',
      });
      setTimeout(() => setSuccessScreen({ isOpen: false, title: '', subtitle: '' }), 2500);
      return true;
    } catch (error) {
      console.error('Error en cobrarYEntregarPedido:', error);
      toast.error(error?.response?.data?.message || 'No se pudo cobrar y entregar el pedido');
      return false;
    } finally {
      setIsSubmitting(false);
    }
  };

  // 🔥 NUEVO: Marca el primer envío por WhatsApp en BD y guarda el teléfono si el pedido no tenía
  const marcarComprobanteEnviado = useCallback(async (pedidoId, telefonoOpcional) => {
    if (!pedidoId) return;
    const actual = pedidosRef.current.find((p) => p.id === pedidoId);

    const incomingDigits = String(telefonoOpcional || '').replace(/\D/g, '');
    const validNewPhone = incomingDigits.length >= 10 ? incomingDigits.slice(-10) : '';
    const actualHasValidPhone = String(actual?.telefono || '').replace(/\D/g, '').length >= 10;
    const shouldSavePhone = Boolean(validNewPhone && !actualHasValidPhone);

    if (actual?.comprobanteEnviado && !shouldSavePhone) return;

    const patch = {
      comprobanteEnviado: true,
      ...(shouldSavePhone ? { telefono: validNewPhone } : {}),
    };

    setPedidos((prev) =>
      prev.map((p) => (p.id === pedidoId ? { ...p, ...patch } : p))
    );
    setDetalleModal((prev) =>
      prev.isOpen && prev.pedido?.id === pedidoId
        ? { ...prev, pedido: { ...prev.pedido, ...patch } }
        : prev
    );
    setTicketModal((prev) =>
      prev.isOpen && prev.pedido?.id === pedidoId
        ? { ...prev, pedido: { ...prev.pedido, ...patch } }
        : prev
    );

    try {
      const res = await marcarComprobanteEnviadoReal(
        pedidoId,
        shouldSavePhone ? validNewPhone : undefined
      );
      const updated = res?.data;
      if (updated?.id) {
        upsertPedidoInState(updated);
      }
    } catch (error) {
      console.warn('No se pudo persistir comprobanteEnviado:', error);
    }
  }, [upsertPedidoInState]);

  const abrirDetalles = useCallback(async (pedidoLigero) => {
    if (!pedidoLigero?.id) return;
    setDetalleModal({ isOpen: true, pedido: pedidoLigero }); 
    const pedidoCompleto = await fetchPedidoByIdReal(pedidoLigero.id);
    if (pedidoCompleto) {
      setDetalleModal(prev =>
        prev.isOpen && prev.pedido?.id === pedidoLigero.id
          ? { isOpen: true, pedido: pedidoCompleto }
          : prev
      );
    }
  }, []);

  // 🔥 Escáner de código de barras -> abre el pedido directo en DetallePedidoModal (blindado contra 404/errores)
  const abrirPedidoPorCodigo = useCallback(async (rawCode) => {
    const clean = String(rawCode || '').trim().toUpperCase().replace(/['´]/g, '-');
    if (!clean) return false;

    const matchLocal = pedidosRef.current.find((p) => {
      const pid = String(p.id || '').toUpperCase();
      return pid === clean || pid === `PED-${clean}`;
    });

    if (matchLocal) {
      await abrirDetalles(matchLocal);
      if (matchLocal.estado === 'entregado') {
        toast('Este pedido ya fue entregado', { icon: '✅' });
      } else if (matchLocal.estado === 'cancelado') {
        toast('Este pedido está cancelado', { icon: '⚠️' });
      }
      return true;
    }

    // Respaldo: buscar directo en BD (ej. creado hace segundos en otro dispositivo)
    try {
      const remoteTarget = /^\d{7,}$/.test(clean) ? `PED-${clean}` : clean;
      const remoto = await fetchPedidoByIdReal(remoteTarget);
      if (remoto?.id) {
        upsertPedidoInState(remoto);
        setDetalleModal({ isOpen: true, pedido: remoto });
        if (remoto.estado === 'entregado') {
          toast('Este pedido ya fue entregado', { icon: '✅' });
        } else if (remoto.estado === 'cancelado') {
          toast('Este pedido está cancelado', { icon: '⚠️' });
        }
        return true;
      }
    } catch {
      // Si el servidor responde 404 o falla, continuamos al mensaje de no encontrado
    }

    toast.error(`No se encontró ningún pedido con código "${clean}"`);
    return false;
  }, [abrirDetalles, upsertPedidoInState]);

  const cerrarDetalles = () => setDetalleModal({ isOpen: false, pedido: null });

  const iniciarEdicion = async (pedidoLigero) => {
    const pedidoCompleto = await fetchPedidoByIdReal(pedidoLigero.id);
    setPedidoAEditar(pedidoCompleto || pedidoLigero);
    setIsModalOpen(true);
  };

  const abrirModalNuevoPedido = (fecha = null) => {
    setPedidoAEditar(null); 
    setFechaPredefinida(fecha);
    setIsModalOpen(true);
  };

  const cerrarModalNuevoPedido = () => {
    setIsModalOpen(false);
    setFechaPredefinida(null);
    setPedidoAEditar(null);
  };

  const guardarPedido = async (datosPedido, skipRefundCheck = false, metodoReembolso = 'efectivo') => {
    setIsSubmitting(true);
    try {
      const anticipoNum = parseFloat(datosPedido.anticipo) || 0;
      
      let pedidoAEnviar = { ...datosPedido };
      pedidoAEnviar.costoTotal = parseFloat(datosPedido.costoTotal);

      if (skipRefundCheck) {
        pedidoAEnviar.metodoReembolso = metodoReembolso;
      }
      
      if (!pedidoAEditar) {
        pedidoAEnviar.abonos = anticipoNum > 0 ? [{ id: Date.now().toString(), fecha: new Date().toISOString(), monto: anticipoNum }] : [];
        pedidoAEnviar.estado = 'pendiente';
      }

      if (pedidoAEditar && !skipRefundCheck) {
        const totalPagado = pedidoAEditar.abonos?.reduce((sum, ab) => sum + parseFloat(ab.monto), 0) || 0;
        if (pedidoAEnviar.costoTotal < totalPagado) {
          const devolucion = totalPagado - pedidoAEnviar.costoTotal;
          setRefundConfirmModal({ isOpen: true, datosPedido: pedidoAEnviar, devolucion });
          setIsSubmitting(false); 
          return; 
        }
      }

      let pedidoResult;
      
      if (pedidoAEditar) {
        pedidoResult = await editarPedidoReal(pedidoAEditar.id, pedidoAEnviar);
        const dataActualizada = pedidoResult.data || pedidoResult;
        
        upsertPedidoInState(dataActualizada);
        
        const finanzasEditado = calcularFinanzas(dataActualizada);
        if (finanzasEditado.estaLiquidado) {
          setSuccessScreen({ isOpen: true, title: '¡Pedido Liquidado!', subtitle: 'El pedido ha sido actualizado y el saldo está en $0.00' });
          setTimeout(() => setSuccessScreen({ isOpen: false, title: '', subtitle: '' }), 2500);
        } else {
          toast.success('Pedido actualizado correctamente');
        }

      } else {
        pedidoResult = await crearPedidoReal(pedidoAEnviar);
        const dataGuardada = pedidoResult.data || pedidoResult;
        
        upsertPedidoInState(dataGuardada);
        
        const finanzasCreado = calcularFinanzas(dataGuardada);
        if (finanzasCreado.estaLiquidado) {
           setSuccessScreen({ isOpen: true, title: '¡Pedido Pagado!', subtitle: 'El pedido fue creado y liquidado al 100%' });
           setTimeout(() => setSuccessScreen({ isOpen: false, title: '', subtitle: '' }), 2500);
        } else {
           toast.success('Pedido creado correctamente');
        }
      }

      cerrarModalNuevoPedido();
      if (detalleModal.isOpen) {
         cerrarDetalles();
      }
    } catch (error) {
      console.error("Error guardando pedido:", error);
      toast.error(error?.response?.data?.message || 'No se pudo guardar el pedido en la base de datos');
    } finally {
      setIsSubmitting(false);
    }
  };

  const confirmarReembolso = async (metodoReembolso) => {
    const datos = refundConfirmModal.datosPedido;
    await guardarPedido(datos, true, metodoReembolso); 
    setRefundConfirmModal({ isOpen: false, datosPedido: null, devolucion: 0 });
  };

  const registrarAbono = async (pedidoId, montoAbono, metodoPago) => {
    const monto = parseFloat(montoAbono);
    if (!monto || monto <= 0) return;

    setIsSubmitting(true);
    try {
      const response = await registrarAbonoReal(pedidoId, monto, metodoPago); 
      const pedidoServidor = response?.data?.id ? response.data : (response?.id ? response : null);

      const pedidoActual = pedidos.find(p => p.id === pedidoId);
      const pedidoActualizado = pedidoServidor || {
         ...pedidoActual,
         abonos: [...(pedidoActual?.abonos || []), { id: Date.now().toString(), fecha: new Date().toISOString(), monto: monto, metodo: metodoPago }]
      };

      upsertPedidoInState(pedidoActualizado);
      setAbonoModal({ isOpen: false, pedido: null });
      
      // 🔥 Si el detalle está abierto en este pedido, lo actualizamos en vivo (para poder entregar de inmediato)
      if (detalleModal.isOpen && detalleModal.pedido?.id === pedidoId) {
        setDetalleModal((prev) => ({
          ...prev,
          pedido: { ...prev.pedido, ...toLightweightPedido(pedidoActualizado) },
        }));
      }

      const finanzasActualizadas = calcularFinanzas(pedidoActualizado);
      
      if (finanzasActualizadas.estaLiquidado) {
         setSuccessScreen({ 
            isOpen: true, 
            title: '¡Pedido Liquidado!', 
            subtitle: 'El abono cubre el total de la deuda. Ya puedes entregarlo.' 
         });
      } else {
         setSuccessScreen({ 
            isOpen: true, 
            title: '¡Abono Registrado!', 
            subtitle: `Se agregó el pago de $${monto.toFixed(2)} correctamente.` 
         });
      }
      setTimeout(() => setSuccessScreen({ isOpen: false, title: '', subtitle: '' }), 2500);

    } catch (error) {
      console.error("Error al registrar abono:", error);
      toast.error(error?.response?.data?.message || 'No se pudo guardar el pago');
    } finally {
      setIsSubmitting(false);
    }
  };

  const abrirModalAbono = (pedido) => {
    setAbonoForm({ monto: '', metodo: 'efectivo', recibido: '' });
    setAbonoModal({ isOpen: true, pedido });
  };

  const abrirTicket = (pedido) => setTicketModal({ isOpen: true, pedido });
  const cerrarTicket = () => setTicketModal({ isOpen: false, pedido: null });

  return {
    pedidos, pedidosFiltrados: obtenerPedidosFiltrados(), conteos: calcularConteos(), loading, 
    loadPedidos,
    viewMode, setViewMode, activeTab, setActiveTab,
    originFilter, setOriginFilter,
    searchQuery, setSearchQuery,
    isModalOpen, abrirModalNuevoPedido, cerrarModalNuevoPedido, fechaPredefinida,
    abonoModal, setAbonoModal, abonoForm, setAbonoForm, abrirModalAbono, 
    ticketModal, abrirTicket, cerrarTicket,
    confirmModal, pedirConfirmacion, cerrarConfirmacion, ejecutarAccionConfirmada,
    detalleModal, abrirDetalles, cerrarDetalles, abrirPedidoPorCodigo,
    pedidoAEditar, iniciarEdicion,                
    calcularFinanzas, 
    guardarPedido,  
    registrarAbono,
    cobrarYEntregarPedido,
    marcarComprobanteEnviado,
    successScreen, 
    isSubmitting,
    refundConfirmModal, 
    setRefundConfirmModal, 
    confirmarReembolso 
  };
};