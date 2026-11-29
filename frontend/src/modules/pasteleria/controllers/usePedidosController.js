// src/modules/pasteleria/controllers/usePedidosController.js
import { useState, useEffect, useRef } from 'react';
import toast from 'react-hot-toast';
import { socket } from '../../../api/socket';
import { 
  fetchPedidosPasteleria, 
  actualizarEstadoPedidoReal,
  crearPedidoReal,
  registrarAbonoReal,
  editarPedidoReal,
  fetchPedidoByIdReal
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

  // 🔥 Ref para saber si el detalle de un pedido específico está abierto al recibir actualización
  const detalleOpenIdRef = useRef(null);
  useEffect(() => {
    detalleOpenIdRef.current = detalleModal.isOpen ? detalleModal.pedido?.id || null : null;
  }, [detalleModal.isOpen, detalleModal.pedido?.id]);

  const upsertPedidoInState = (incoming) => {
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
  };

  useEffect(() => {
    loadPedidos(true);
  }, []);

  // 🔥 SINCRONIZACIÓN EN TIEMPO REAL VÍA SOCKET.IO (Pedidos, Agenda y Modales Abiertos)
  useEffect(() => {
    const handlePasteleriaUpdated = async (payload) => {
      const incoming = payload?.pedido;
      const action = payload?.action;

      if (!incoming?.id) {
        loadPedidos(false);
        return;
      }

      const ligero = toLightweightPedido(incoming);
      upsertPedidoInState(ligero);

      // Si el modal de detalles está abierto en este mismo pedido, lo actualizamos en vivo
      if (detalleOpenIdRef.current === ligero.id) {
        setDetalleModal((prev) =>
          prev.isOpen && prev.pedido?.id === ligero.id
            ? { ...prev, pedido: { ...prev.pedido, ...ligero } }
            : prev
        );

        // Si hubo una edición completa, refrescamos también las imágenes de referencia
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

      // Si el modal de abono está abierto en este pedido, sincronizamos saldo o cerramos si ya se canceló/entregó
      setAbonoModal((prev) => {
        if (!prev.isOpen || prev.pedido?.id !== ligero.id) return prev;
        if (ligero.estado === 'cancelado' || ligero.estado === 'entregado') {
          return { isOpen: false, pedido: null };
        }
        return { ...prev, pedido: { ...prev.pedido, ...ligero } };
      });

      // Si el modal de ticket está abierto en este pedido, lo actualizamos
      setTicketModal((prev) =>
        prev.isOpen && prev.pedido?.id === ligero.id
          ? { ...prev, pedido: { ...prev.pedido, ...ligero } }
          : prev
      );

      // Si el modal de confirmación está abierto y otro dispositivo ya entregó/canceló el pedido, lo cerramos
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
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const loadPedidos = async (isInitialLoad = true) => {
    if (isInitialLoad) setLoading(true);
    try {
      const data = await fetchPedidosPasteleria();
      if (Array.isArray(data)) {
        setPedidos(data);
      }
    } finally {
      if (isInitialLoad) setLoading(false);
    }
  };

  const calcularFinanzas = (pedido) => {
    if(!pedido) return { totalPagado: 0, deuda: 0, estaLiquidado: false, requiereLiquidacionUrgente: false };
    const totalPagado = pedido.abonos?.reduce((sum, abono) => sum + parseFloat(abono.monto), 0) || 0;
    const deuda = parseFloat(pedido.costoTotal) - totalPagado;
    const estaLiquidado = deuda <= 0;
    
    const fechaEntrega = new Date(pedido.fechaEntrega);
    const hoy = new Date();
    const esParaHoy = fechaEntrega.toDateString() === hoy.toDateString();

    const requiereLiquidacionUrgente = esParaHoy && !estaLiquidado;

    return { totalPagado, deuda, estaLiquidado, requiereLiquidacionUrgente };
  };

  const calcularConteos = () => {
    const ahora = new Date();
    let activos = 0, atrasados = 0, entregadosHoy = 0, canceladosHoy = 0;

    pedidos.forEach(p => {
      const fechaEntrega = new Date(p.fechaEntrega);
      const isEntregado = p.estado === 'entregado';
      const isCancelado = p.estado === 'cancelado';
      const isHoy = new Date(p.updatedAt).toDateString() === ahora.toDateString();

      if (!isEntregado && !isCancelado && fechaEntrega >= ahora) activos++;
      if (!isEntregado && !isCancelado && fechaEntrega < ahora) atrasados++;
      if (isEntregado && isHoy) entregadosHoy++;
      if (isCancelado && isHoy) canceladosHoy++;
    });

    return { activos, atrasados, entregadosHoy, canceladosHoy };
  };

  const obtenerPedidosFiltrados = () => {
    let filtrados = [...pedidos];

    if (searchQuery.trim() !== '') {
      const q = searchQuery.toLowerCase();
      return filtrados.filter(p => 
        p.estado !== 'entregado' && 
        p.estado !== 'cancelado' && (
          p.cliente.toLowerCase().includes(q) || 
          p.id.toLowerCase().includes(q) ||
          (p.descripcion && p.descripcion.toLowerCase().includes(q))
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

    // 🔥 En Papelera Hoy y Entregados Hoy ordenamos del más reciente al más antiguo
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

    let nuevoEstado = '';
    if (tipo === 'entregar') nuevoEstado = 'entregado';
    if (tipo === 'cancelar') nuevoEstado = 'cancelado';

    setIsSubmitting(true);
    try {
      let pedidoActualizado;
      
      if (tipo === 'cancelar' && motivoPersonalizado) {
        await editarPedidoReal(pedido.id, {
          ...pedido,
          motivoCancelacion: motivoPersonalizado
        });
        pedidoActualizado = await actualizarEstadoPedidoReal(pedido.id, 'cancelado');
        if (pedidoActualizado) {
          pedidoActualizado = { ...pedidoActualizado, motivoCancelacion: motivoPersonalizado };
        }
      } else {
        pedidoActualizado = await actualizarEstadoPedidoReal(pedido.id, nuevoEstado);
      }
      
      if (pedidoActualizado?.id) {
        upsertPedidoInState(pedidoActualizado);
      }
      cerrarConfirmacion();

      if (tipo === 'entregar') toast.success('Pedido entregado con éxito');
      if (tipo === 'cancelar') toast.success('Pedido cancelado');
    } catch (error) {
      toast.error('Hubo un error al conectar con el servidor');
      cerrarConfirmacion();
    } finally {
      setIsSubmitting(false);
    }
  };

  const abrirDetalles = async (pedidoLigero) => {
    setDetalleModal({ isOpen: true, pedido: pedidoLigero }); 
    const pedidoCompleto = await fetchPedidoByIdReal(pedidoLigero.id);
    if (pedidoCompleto) {
      setDetalleModal(prev => (prev.isOpen && prev.pedido?.id === pedidoLigero.id ? { isOpen: true, pedido: pedidoCompleto } : prev));
    }
  };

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

      // 🛡️ PILAR 3: INTERCEPCIÓN DE SALDO A FAVOR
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
      toast.error('No se pudo guardar el pedido en la base de datos');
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
      
      if (detalleModal.isOpen && detalleModal.pedido?.id === pedidoId) {
        cerrarDetalles();
      }

      const finanzasActualizadas = calcularFinanzas(pedidoActualizado);
      
      if (finanzasActualizadas.estaLiquidado) {
         setSuccessScreen({ 
            isOpen: true, 
            title: '¡Pedido Liquidado!', 
            subtitle: 'El abono cubre el total de la deuda. El cliente ya no debe nada.' 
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
      toast.error('No se pudo guardar el pago');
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
    viewMode, setViewMode, activeTab, setActiveTab, searchQuery, setSearchQuery,
    isModalOpen, abrirModalNuevoPedido, cerrarModalNuevoPedido, fechaPredefinida,
    abonoModal, setAbonoModal, abonoForm, setAbonoForm, abrirModalAbono, 
    ticketModal, abrirTicket, cerrarTicket,
    confirmModal, pedirConfirmacion, cerrarConfirmacion, ejecutarAccionConfirmada,
    detalleModal, abrirDetalles, cerrarDetalles,  
    pedidoAEditar, iniciarEdicion,                
    calcularFinanzas, 
    guardarPedido,  
    registrarAbono,
    successScreen, 
    isSubmitting,
    refundConfirmModal, 
    setRefundConfirmModal, 
    confirmarReembolso 
  };
};