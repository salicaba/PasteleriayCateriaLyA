// frontend/src/modules/pasteleria/views/TicketPasteleriaModal.jsx
import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X, Printer, Cake, MessageCircle } from 'lucide-react';
import JsBarcode from 'jsbarcode';
import client from '../../../api/client';
import toast from 'react-hot-toast';
import { SuccessScreen } from '../../cafeteria/views/SuccessScreen';
import {
  extractValidMexicoPhone,
  resolvePasteleriaWhatsappMode,
  buildPasteleriaWhatsappMessage,
  openPasteleriaWhatsapp,
} from '../utils/pasteleriaWhatsapp';

// Subcomponente dedicado para renderizar el CODE128 nítido dentro de AnimatePresence
function TicketBarcode({ value, isCancelled = false }) {
  const canvasRef = useRef(null);
  const cleanValue = String(value || '').trim().toUpperCase();

  useEffect(() => {
    if (!canvasRef.current || !cleanValue) return;
    try {
      JsBarcode(canvasRef.current, cleanValue, {
        format: 'CODE128',
        width: 1.8,
        height: 48,
        displayValue: true,
        font: 'monospace',
        fontOptions: 'bold',
        fontSize: 12,
        textMargin: 4,
        margin: 8,
        background: '#FFFFFF',
        lineColor: '#000000',
      });
    } catch (err) {
      console.error('Error generando código de barras del ticket:', err);
    }
  }, [cleanValue]);

  if (!cleanValue) return null;

  return (
    <div className="mt-5 pt-4 border-t-2 border-dashed border-gray-300 flex flex-col items-center">
      <span className="text-[9px] font-black uppercase tracking-widest text-gray-500 mb-1.5 font-sans">
        Código de Recepción / Caja
      </span>
      <div className="bg-white p-2 rounded-lg border border-gray-200 w-full flex justify-center">
        <canvas
          ref={canvasRef}
          className="max-w-full h-auto"
          style={{ imageRendering: 'pixelated' }}
        />
      </div>
      <p className="text-[10px] text-gray-500 mt-1.5 text-center font-sans">
        {isCancelled
          ? 'Folio de referencia / Auditoría en caja'
          : 'Presenta este código al recoger o abonar tu pedido'}
      </p>
    </div>
  );
}

export default function TicketPasteleriaModal({
  isOpen,
  onClose,
  pedido,
  calcularFinanzas,
  onWhatsappSent,
}) {
  const ticketRef = useRef(null);
  const lockWhatsAppRef = useRef(false);

  const [transferInfo, setTransferInfo] = useState(null);
  const [phoneNumber, setPhoneNumber] = useState('');
  const [paymentSuccessData, setPaymentSuccessData] = useState(null);
  const [isPrinterEnabled, setIsPrinterEnabled] = useState(false);

  const getLoggedUserName = () => {
    try {
      const sessionStr = localStorage.getItem('lya_pos_session');
      if (sessionStr) {
        const { userData } = JSON.parse(sessionStr);
        if (userData && userData.fullName) return userData.fullName.split(' ')[0];
        if (userData && userData.username) return userData.username;
      }
      const lyaUser = JSON.parse(localStorage.getItem('lya_user') || '{}');
      if (lyaUser.fullName) return lyaUser.fullName.split(' ')[0];
      if (lyaUser.username) return lyaUser.username;
    } catch (e) {
      console.error('Error leyendo sesión del cajero:', e);
    }
    return 'Cajero en turno';
  };

  const nombreCajero = getLoggedUserName();

  useEffect(() => {
    if (isOpen) {
      client
        .get('/settings')
        .then((res) => {
          if (res.data) {
            setTransferInfo(res.data);
            if (res.data.printer_config) {
              setIsPrinterEnabled(
                res.data.printer_config.enabled === true ||
                  res.data.printer_config.enabled === 'true'
              );
            }
          }
        })
        .catch((err) => console.error('Error al cargar datos bancarios y hardware:', err));
    }
  }, [isOpen]);

  useEffect(() => {
    if (isOpen && pedido) {
      setPhoneNumber(extractValidMexicoPhone(pedido.telefono));
    }
  }, [isOpen, pedido]);

  if (!pedido) return null;

  const isCancelled = pedido.estado === 'cancelado';
  const finanzas = calcularFinanzas(pedido);
  const ticketWhatsappMode = resolvePasteleriaWhatsappMode(pedido, 'ticket');

  const dEnt = new Date(pedido.fechaEntrega);
  const diaEnt = dEnt.toLocaleDateString('es-MX', { weekday: 'long' });
  const diaEntCap = diaEnt.charAt(0).toUpperCase() + diaEnt.slice(1);
  const fechaEntFormateada = dEnt.toLocaleDateString('es-MX', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
  const horaEntFormateada = dEnt.toLocaleTimeString('es-MX', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });
  const fechaEntregaStr = `${diaEntCap}, ${fechaEntFormateada} ${horaEntFormateada}`;

  const dExp = new Date(pedido.createdAt || new Date());
  const diaExp = dExp.toLocaleDateString('es-MX', { weekday: 'long' });
  const diaExpCap = diaExp.charAt(0).toUpperCase() + diaExp.slice(1);
  const fechaExpFormateada = dExp.toLocaleDateString('es-MX', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
  const horaExpFormateada = dExp.toLocaleTimeString('es-MX', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });
  const fechaExpedicionStr = `${diaExpCap}, ${fechaExpFormateada} ${horaExpFormateada}`;

  const costoTotalNum = parseFloat(pedido.costoTotal) || 0;

  const categoriaFormateada = Array.isArray(pedido.categoria)
    ? pedido.categoria.map((c) => String(c || '').trim()).filter(Boolean).join(' / ') || 'Pastel'
    : String(pedido.categoria || '').trim() || 'Pastel';

  const handleWhatsAppClick = () => {
    if (phoneNumber.trim().length < 10) {
      toast.error('Por favor, ingresa un número de celular válido a 10 dígitos.');
      return;
    }

    if (lockWhatsAppRef.current) return;
    lockWhatsAppRef.current = true;

    const mensajeWhatsApp = buildPasteleriaWhatsappMessage({
      pedido,
      finanzas,
      intent: 'ticket',
    });

    const orderHasValidPhone = Boolean(extractValidMexicoPhone(pedido.telefono));
    const phoneToSave = !orderHasValidPhone ? phoneNumber : undefined;

    if (!pedido.comprobanteEnviado || phoneToSave) {
      onWhatsappSent?.(pedido.id, phoneToSave);
    }

    const baseMessage =
      ticketWhatsappMode === 'cancelled_ticket'
        ? 'El comprobante de cancelación ha sido preparado para WhatsApp.'
        : ticketWhatsappMode === 'initial'
          ? 'El comprobante inicial ha sido preparado para WhatsApp.'
          : ticketWhatsappMode === 'delivered_ticket'
            ? 'El comprobante final ha sido preparado para WhatsApp.'
            : 'El comprobante actualizado ha sido preparado para WhatsApp.';

    const successMessage = phoneToSave
      ? 'Comprobante listo para WhatsApp y celular guardado en el pedido.'
      : baseMessage;

    openPasteleriaWhatsapp({
      phone: phoneNumber,
      message: mensajeWhatsApp,
      onAfterOpen: () => {
        setPaymentSuccessData({
          title: '¡Enlace Creado!',
          message: successMessage,
        });

        setTimeout(() => {
          setPaymentSuccessData(null);
          lockWhatsAppRef.current = false;
          onClose();
        }, 1500);
      },
    });
  };

  const handlePrint = async () => {
    setPaymentSuccessData({
      title: '¡Enviado a Impresora!',
      message: 'El ticket se está imprimiendo.',
    });

    try {
      await client.post(`/pasteleria/pedidos/${pedido.id}/print`);
    } catch (error) {
      console.error('Error al imprimir:', error);
      toast.error('Error al conectar con la impresora térmica.');
    }

    setTimeout(() => {
      setPaymentSuccessData(null);
      onClose();
    }, 1800);
  };

  const whatsappBtnTitle =
    ticketWhatsappMode === 'cancelled_ticket'
      ? 'Enviar comprobante de cancelación por WhatsApp'
      : ticketWhatsappMode === 'initial'
        ? 'Enviar comprobante inicial por WhatsApp'
        : ticketWhatsappMode === 'delivered_ticket'
          ? 'Enviar comprobante final por WhatsApp'
          : 'Enviar comprobante actualizado por WhatsApp';

  return (
    <>
      <AnimatePresence>
        {isOpen && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 print:hidden">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: paymentSuccessData ? 0 : 1 }}
              exit={{ opacity: 0 }}
              onClick={onClose}
              className="absolute inset-0 bg-black/60 lya:bg-black/50 backdrop-blur-sm transition-opacity duration-300"
            />

            <AnimatePresence>
              {!paymentSuccessData && (
                <motion.div
                  initial={{ opacity: 0, scale: 0.9, y: 20 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.9, y: 20 }}
                  className="relative w-full max-w-md bg-gray-100 dark:bg-gray-900 border border-white/20 dark:border-gray-700 rounded-3xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh]"
                >
                  <div className="flex justify-between items-center p-4 border-b border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-800 shrink-0">
                    <h3 className="font-bold text-gray-700 dark:text-gray-200">
                      Comprobante Digital
                    </h3>
                    <button
                      onClick={onClose}
                      className="p-2 text-gray-400 md:hover:text-gray-600 dark:md:hover:text-white bg-gray-100 dark:bg-gray-700 rounded-full transition-colors outline-none"
                    >
                      <X size={18} />
                    </button>
                  </div>

                  <div className="overflow-y-auto p-6 custom-scrollbar flex-1">
                    <div
                      ref={ticketRef}
                      className="bg-white p-8 rounded-xl shadow-sm border border-gray-200 text-gray-800 font-mono text-sm relative w-full mx-auto"
                    >
                      <div className="absolute top-0 left-0 w-full h-2 bg-[radial-gradient(circle,transparent_4px,#fff_5px)] bg-[length:10px_10px] -mt-1"></div>

                      <div className="text-center border-b-2 border-dashed border-gray-300 pb-4 mb-4">
                        <Cake size={32} className="mx-auto mb-2 text-gray-800" />
                        <div className="h-8 flex items-center justify-center overflow-hidden mb-1">
                          <h2
                            className="text-xl font-black uppercase tracking-widest leading-none"
                            style={{ fontFamily: 'serif' }}
                          >
                            𝓛𝔂𝓪
                          </h2>
                        </div>
                        <p className="text-xs font-bold text-gray-600 uppercase">Pastelería</p>
                        <p className="text-xs text-gray-500 mt-1">
                          {isCancelled ? 'Comprobante de Cancelación' : 'Comprobante de Pedido'}
                        </p>
                        {isCancelled && (
                          <span className="inline-block mt-2 px-3 py-1 rounded border-2 border-red-600 bg-red-50 text-red-600 text-[11px] font-black uppercase tracking-widest font-sans">
                            PEDIDO CANCELADO
                          </span>
                        )}
                      </div>

                      <div className="space-y-2 mb-4">
                        <div className="flex justify-between">
                          <span className="text-gray-500">Expedición:</span>{' '}
                          <span className="font-bold text-right text-black">
                            {fechaExpedicionStr}
                          </span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-gray-500">Entrega:</span>{' '}
                          <span className="font-bold text-right text-black">{fechaEntregaStr}</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-gray-500">Atendido por:</span>{' '}
                          <span className="font-bold text-right text-black capitalize">
                            {nombreCajero}
                          </span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-gray-500">Cliente:</span>{' '}
                          <span className="font-bold text-right text-black uppercase">
                            {pedido.cliente || 'Público'}
                          </span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-gray-500">Servicio:</span>{' '}
                          <span className="font-bold text-right uppercase text-black">
                            {pedido.tipoEntrega}
                          </span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-gray-500">Teléfono:</span>{' '}
                          <span className="text-right">{pedido.telefono || 'N/A'}</span>
                        </div>
                      </div>

                      <div className="border-t border-b border-dashed border-gray-300 py-4 mb-4 space-y-3">
                        <p className="font-bold text-black">Detalles del Pedido:</p>
                        <p className="text-xs text-gray-700">
                          <span className="text-gray-500">Categoría:</span>{' '}
                          <span className="font-bold">{categoriaFormateada}</span>
                        </p>
                        {pedido.porciones?.length > 0 && (
                          <p className="text-xs text-gray-700">
                            <span className="text-gray-500">Tamaño:</span>{' '}
                            {Array.isArray(pedido.porciones)
                              ? pedido.porciones.join(' / ')
                              : pedido.porciones}
                          </p>
                        )}
                        {pedido.saborPan?.length > 0 && (
                          <p className="text-xs text-gray-700">
                            <span className="text-gray-500">Sabores:</span>{' '}
                            {Array.isArray(pedido.saborPan)
                              ? pedido.saborPan.join(' / ')
                              : pedido.saborPan}
                          </p>
                        )}
                        <p className="text-xs mt-2 italic text-gray-600">
                          "{pedido.descripcion || 'Sin descripción adicional'}"
                        </p>
                      </div>

                      <div className="space-y-1">
                        <div className="flex justify-between text-base">
                          <span className="text-gray-500">Costo Total:</span>{' '}
                          <span className={`font-bold ${isCancelled ? 'text-gray-400 line-through' : 'text-black'}`}>
                            ${costoTotalNum.toFixed(2)}
                          </span>
                        </div>
                        <div className="flex justify-between text-base">
                          <span className="text-gray-500">Abonado:</span>{' '}
                          <span className={isCancelled ? 'text-gray-400 line-through' : 'text-black'}>
                            ${finanzas.totalPagado.toFixed(2)}
                          </span>
                        </div>
                        <div className="flex justify-between text-lg mt-2 pt-2 border-t border-gray-200">
                          <span className="font-bold text-black uppercase">Resta:</span>{' '}
                          <span className={`font-black ${isCancelled ? 'text-gray-400 line-through' : 'text-black'}`}>
                            ${finanzas.deuda.toFixed(2)}
                          </span>
                        </div>
                      </div>

                      {isCancelled ? (
                        <div className="mt-5 p-3 rounded-lg bg-red-50 border border-red-200 text-center font-sans">
                          <p className="text-[10px] font-black uppercase tracking-widest text-red-600 mb-0.5">
                            Pedido Cancelado
                          </p>
                          <p className="text-[11px] text-red-700 font-medium">
                            Sin saldo por liquidar. No requiere transferencias ni pagos.
                          </p>
                        </div>
                      ) : (
                        finanzas.deuda > 0 && transferInfo?.bank_accounts?.length > 0 && (
                          <div className="mt-6 pt-4 border-t-2 border-dashed border-gray-300">
                            <p className="font-bold text-center flex items-center justify-center gap-2 mb-3 uppercase text-[10px] text-gray-500">
                              Datos para liquidar
                            </p>
                            <div className="space-y-3">
                              {transferInfo.bank_accounts.map((acc) => (
                                <div
                                  key={acc.id}
                                  className="text-[11px] bg-gray-50 p-3 rounded-lg border border-gray-200"
                                >
                                  <p className="font-black uppercase mb-1 text-black">
                                    {acc.bank_name}
                                  </p>
                                  <p className="flex justify-between text-gray-600">
                                    <span>Titular:</span>{' '}
                                    <span className="font-bold text-black">{acc.account_holder}</span>
                                  </p>
                                  <p className="flex justify-between text-gray-600">
                                    <span>Cuenta:</span>{' '}
                                    <span className="font-bold text-black">{acc.account_number}</span>
                                  </p>
                                  {acc.clabe && (
                                    <p className="flex justify-between text-gray-600">
                                      <span>CLABE:</span>{' '}
                                      <span className="font-bold text-black">{acc.clabe}</span>
                                    </p>
                                  )}
                                </div>
                              ))}
                            </div>

                            {transferInfo?.whatsapp_number && (
                              <div className="mt-3 bg-gray-50 p-2 rounded-lg border border-gray-200 text-center">
                                <span className="text-[10px] font-bold text-gray-500 block mb-0.5">
                                  Mandar comprobante (WhatsApp) al:
                                </span>
                                <span className="text-[12px] font-black text-black">
                                  {transferInfo.whatsapp_number}
                                </span>
                              </div>
                            )}
                          </div>
                        )
                      )}

                      {/* CÓDIGO DE BARRAS ESCANEABLE (PED-...) */}
                      <TicketBarcode value={pedido.id} isCancelled={isCancelled} />

                      <div className="text-center mt-5 text-xs text-gray-800 font-bold">
                        <p>{isCancelled ? 'Quedamos a tus órdenes' : '¡Gracias por celebrar con nosotros!'}</p>
                        {isCancelled ? (
                          <p className="mt-1 text-[10px] font-normal text-red-500">
                            Pedido cancelado — Sin saldo por liquidar.
                          </p>
                        ) : finanzas.deuda > 0 ? (
                          <p className="mt-1 text-[10px] font-normal text-gray-400">
                            El pedido debe estar liquidado al momento de su entrega.
                          </p>
                        ) : (
                          <p className="mt-1 text-[10px] font-normal text-gray-400">
                            ¡Pedido totalmente liquidado!
                          </p>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="bg-white dark:bg-gray-800 border-t border-gray-200 dark:border-gray-700 p-4 flex items-center gap-3 shrink-0">
                    <div className="flex-1 relative flex items-center">
                      <input
                        type="tel"
                        placeholder="Número WhatsApp"
                        value={phoneNumber}
                        onChange={(e) =>
                          setPhoneNumber(e.target.value.replace(/[^0-9]/g, '').slice(0, 10))
                        }
                        className="w-full bg-gray-50 dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-2xl pl-4 pr-12 py-3.5 text-xs sm:text-sm font-bold outline-none focus:ring-2 focus:ring-green-500/20 text-gray-800 dark:text-white transition-all"
                      />
                      <button
                        onClick={handleWhatsAppClick}
                        disabled={phoneNumber.length < 10}
                        title={whatsappBtnTitle}
                        className="absolute right-1.5 p-2 bg-[#25D366] text-white rounded-xl disabled:opacity-50 disabled:bg-gray-300 md:hover:scale-105 active:scale-95 transition-all shadow-lg shadow-green-500/20 outline-none"
                      >
                        <MessageCircle size={18} strokeWidth={2.5} />
                      </button>
                    </div>

                    {isPrinterEnabled && (
                      <button
                        onClick={handlePrint}
                        className="py-3.5 px-6 rounded-2xl font-black text-sm uppercase bg-gray-900 dark:bg-white text-white dark:text-gray-900 md:hover:scale-105 shadow-xl active:scale-95 transition-all flex justify-center items-center gap-2 outline-none"
                      >
                        <Printer size={20} />
                      </button>
                    )}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {paymentSuccessData && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[200]"
          >
            <SuccessScreen
              title={paymentSuccessData.title}
              message={paymentSuccessData.message}
            />
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}