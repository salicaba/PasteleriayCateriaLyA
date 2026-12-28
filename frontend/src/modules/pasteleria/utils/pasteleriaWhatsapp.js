// frontend/src/modules/pasteleria/utils/pasteleriaWhatsapp.js

const MEXICO_TZ = 'America/Mexico_City';
const TICKET_BASE_URL = 'https://pascaf-lya.vercel.app/api/pasteleria/ticket';
const TRANSFER_BASE_URL = 'https://menu-lya.vercel.app/transferencias';
const ADDRESS_BLOCK =
  '📍 *UBICACIÓN:* Segunda Calle Ote. Nte., Nuevo Mexico, 30540 Pijijiapan, Chis.\n' +
  '🗺️ *VER MAPA:* https://maps.app.goo.gl/hTiGxsjqGc5VEr5A8?g_st=a';

/**
 * Extrae un número celular mexicano válido de 10 dígitos, o cadena vacía si no cumple.
 */
export const extractValidMexicoPhone = (rawPhone) => {
  const digits = String(rawPhone || '').replace(/\D/g, '');
  return digits.length >= 10 ? digits.slice(-10) : '';
};

export const hasValidWhatsappPhone = (pedido) =>
  Boolean(extractValidMexicoPhone(pedido?.telefono));

/**
 * Genera el enlace directo al Portal de Transferencias precargado con el pedido de Pastelería.
 */
export const buildPasteleriaTransferUrl = (pedido, deuda = 0) => {
  const queryParts = ['origen=pasteleria'];
  const cleanId = String(pedido?.id || '').trim().toUpperCase();
  const cleanClient = String(pedido?.cliente || '').trim();
  const deudaNum = Math.max(0, Number(deuda) || 0);

  if (cleanId) queryParts.push(`folio=${encodeURIComponent(cleanId)}`);
  if (cleanClient) queryParts.push(`cliente=${encodeURIComponent(cleanClient)}`);
  if (deudaNum > 0) queryParts.push(`monto=${encodeURIComponent(deudaNum.toFixed(2))}`);

  return `${TRANSFER_BASE_URL}?${queryParts.join('&')}`;
};

const formatCategoriaText = (categoria) => {
  if (Array.isArray(categoria)) {
    const joined = categoria.map((c) => String(c || '').trim()).filter(Boolean).join(' / ');
    return joined || 'Pastel';
  }
  return String(categoria || '').trim() || 'Pastel';
};

const getMexicoYMD = (dateObj) => {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: MEXICO_TZ,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(dateObj);
  const y = parts.find((p) => p.type === 'year')?.value;
  const m = parts.find((p) => p.type === 'month')?.value;
  const d = parts.find((p) => p.type === 'day')?.value;
  return `${y}-${m}-${d}`;
};

const getRelativeDeliveryText = (fechaEntrega) => {
  const d = new Date(fechaEntrega);
  if (isNaN(d.getTime())) return 'la fecha acordada';

  const now = new Date();
  const tomorrow = new Date(now.getTime() + 24 * 60 * 60 * 1000);

  const targetYmd = getMexicoYMD(d);
  const todayYmd = getMexicoYMD(now);
  const tomorrowYmd = getMexicoYMD(tomorrow);

  const horaStr = d.toLocaleTimeString('es-MX', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
    timeZone: MEXICO_TZ,
  });

  if (targetYmd === todayYmd) {
    return `hoy a las ${horaStr}`;
  }
  if (targetYmd === tomorrowYmd) {
    return `mañana a las ${horaStr}`;
  }

  const fechaLarga = d.toLocaleDateString('es-MX', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    timeZone: MEXICO_TZ,
  });
  return `el ${fechaLarga} a las ${horaStr}`;
};

/**
 * Decide qué plantilla corresponde enviar según el estado del pedido:
 * - 'cancelled_ticket': comprobante cuando el pedido está cancelado (sin enlaces de pago)
 * - 'initial': 1er mensaje del pedido (creación / comprobante completo)
 * - 'reminder': envíos posteriores mientras el pedido sigue pendiente (corto)
 * - 'ready': aviso de que el pedido ya está listo (corto)
 * - 'updated_ticket': reenvío desde Comprobante Digital tras un abono/edición
 * - 'delivered_ticket': comprobante final cuando el pedido ya fue entregado
 */
export const resolvePasteleriaWhatsappMode = (pedido, intent = 'auto') => {
  const isCancelled = pedido?.estado === 'cancelado';
  if (isCancelled) return 'cancelled_ticket';

  const isFirstSend = !pedido?.comprobanteEnviado;
  const isDelivered = pedido?.estado === 'entregado';

  if (intent === 'ready') return 'ready';

  if (intent === 'ticket') {
    if (isDelivered) return 'delivered_ticket';
    return isFirstSend ? 'initial' : 'updated_ticket';
  }

  // intent === 'auto' | 'reminder'
  return isFirstSend ? 'initial' : 'reminder';
};

/**
 * Construye el texto personalizado para WhatsApp según la etapa del pedido.
 */
export const buildPasteleriaWhatsappMessage = ({
  pedido,
  finanzas,
  intent = 'auto',
}) => {
  const resolvedMode = resolvePasteleriaWhatsappMode(pedido, intent);
  const isCancelled = pedido?.estado === 'cancelado';
  const shareLink = `${TICKET_BASE_URL}/${pedido.id}`;
  const costoTotal = parseFloat(pedido.costoTotal) || 0;
  const totalPagado = Math.max(0, Number(finanzas?.totalPagado) || 0);
  const deuda = Math.max(0, Number(finanzas?.deuda) || 0);
  const transferLink = !isCancelled && deuda > 0 ? buildPasteleriaTransferUrl(pedido, deuda) : '';
  const categoria = formatCategoriaText(pedido.categoria);
  const nombreCliente =
    pedido.cliente && pedido.cliente.trim() !== ''
      ? pedido.cliente.trim()
      : 'nuestro cliente preferido';
  const esDomicilio = pedido.tipoEntrega === 'domicilio';
  const fechaTexto = getRelativeDeliveryText(pedido.fechaEntrega);
  const modalidadTexto = esDomicilio
    ? `envío a domicilio${pedido.direccion ? ` (${pedido.direccion})` : ''}`
    : 'recoger en sucursal';

  const transferBlock =
    !isCancelled && deuda > 0
      ? `\n\n💳 *Cuentas para transferir (copiar CLABE):*\n${transferLink}`
      : '';

  // 0. COMPROBANTE DE PEDIDO CANCELADO (sin enlaces ni montos de transferencia)
  if (resolvedMode === 'cancelled_ticket') {
    return (
      `🧁 *𝓛𝔂𝓪 Pastelería & Cafetería* ☕\n\n` +
      `¡Hola, *${nombreCliente}*! Te confirmamos que tu pedido (*${categoria}* · *${pedido.id}*) ha sido *CANCELADO*.\n\n` +
      `🔗 *Comprobante de cancelación:*\n${shareLink}\n\n` +
      `No es necesario realizar ningún pago ni transferencia para este folio. Quedamos a tus órdenes para cualquier duda. ✨`
    );
  }

  // 1. PRIMER MENSAJE DEL PEDIDO (Creación / Comprobante completo)
  if (resolvedMode === 'initial') {
    const conceptoTip =
      deuda > 0
        ? `\n💡 _En el concepto de tu transferencia escribe tu folio: *${pedido.id}*_`
        : '';

    return (
      `🧁 *𝓛𝔂𝓪 Pastelería & Cafetería* ☕\n\n` +
      `¡Hola, *${nombreCliente}*! Agradecemos mucho tu preferencia. Aquí tienes el comprobante digital de tu pedido (*${categoria}* · *${pedido.id}*) programado para *${fechaTexto}*:\n\n` +
      `🔗 ${shareLink}\n\n` +
      `*Total de la cuenta:* $${costoTotal.toFixed(2)}\n` +
      `*Abonado:* $${totalPagado.toFixed(2)}\n` +
      `*Resta por pagar:* $${deuda.toFixed(2)}` +
      `${transferBlock}${conceptoTip}\n\n` +
      `${ADDRESS_BLOCK}\n\n` +
      `¡Gracias por celebrar con nosotros! ✨`
    );
  }

  // 2. AVISO: TU PEDIDO YA ESTÁ LISTO (corto y directo)
  if (resolvedMode === 'ready') {
    const entregaTexto = esDomicilio
      ? `Ya está listo para salir a entrega${pedido.direccion ? ` a *${pedido.direccion}*` : ''}. ¿Nos confirmas si ya hay alguien disponible para recibirlo? 🚗`
      : `Ya puedes pasar a recogerlo en nuestra sucursal. 🎂`;

    const saldoTexto =
      deuda > 0
        ? `\n*Saldo pendiente:* $${deuda.toFixed(2)} (puedes liquidar al recibir o por transferencia).`
        : `\n✅ Tu pedido ya está *liquidado al 100%*.`;

    return (
      `🧁 *𝓛𝔂𝓪 Pastelería & Cafetería* ✨\n\n` +
      `¡Hola, *${nombreCliente}*! Te avisamos que tu pedido (*${categoria}* · *${pedido.id}*) ya está *LISTO*.\n\n` +
      `${entregaTexto}${saldoTexto}\n\n` +
      `🔗 *Comprobante y código de recepción:*\n${shareLink}` +
      `${transferBlock}`
    );
  }

  // 3. COMPROBANTE FINAL (Pedido ya entregado, enviado desde TicketPasteleriaModal)
  if (resolvedMode === 'delivered_ticket') {
    return (
      `🧁 *𝓛𝔂𝓪 Pastelería & Cafetería* ✨\n\n` +
      `¡Hola, *${nombreCliente}*! Muchas gracias por celebrar con nosotros. Aquí tienes el comprobante final de tu pedido (*${categoria}* · *${pedido.id}*):\n\n` +
      `🔗 ${shareLink}\n\n` +
      `*Total pagado:* $${costoTotal.toFixed(2)}\n\n` +
      `¡Esperamos verte pronto de nuevo! 💛`
    );
  }

  // 4. COMPROBANTE ACTUALIZADO (Reenvío desde TicketPasteleriaModal tras abono o ajuste)
  if (resolvedMode === 'updated_ticket') {
    return (
      `🧁 *𝓛𝔂𝓪 Pastelería & Cafetería* ☕\n\n` +
      `¡Hola, *${nombreCliente}*! Te compartimos el comprobante actualizado de tu pedido (*${categoria}* · *${pedido.id}*):\n\n` +
      `🔗 ${shareLink}\n\n` +
      `*Total:* $${costoTotal.toFixed(2)}\n` +
      `*Abonado:* $${totalPagado.toFixed(2)}\n` +
      `*Resta por pagar:* $${deuda.toFixed(2)}` +
      `${transferBlock}\n\n` +
      `¡Gracias por tu preferencia! ✨`
    );
  }

  // 5. RECORDATORIO CORTO (2do envío en adelante mientras sigue pendiente)
  const saldoTexto =
    deuda > 0
      ? `*Saldo pendiente:* $${deuda.toFixed(2)} (puedes liquidar al recibir o por transferencia).`
      : `✅ Tu pedido ya está *liquidado al 100%*.`;

  return (
    `🧁 *𝓛𝔂𝓪 Pastelería & Cafetería* 🎂\n\n` +
    `¡Hola, *${nombreCliente}*! Te recordamos tu pedido (*${categoria}* · *${pedido.id}*) programado para *${fechaTexto}* (${modalidadTexto}).\n\n` +
    `${saldoTexto}\n\n` +
    `🔗 *Comprobante y código de recepción:*\n${shareLink}` +
    `${transferBlock}\n\n` +
    `¡Quedamos a tus órdenes! ✨`
  );
};

/**
 * Abre WhatsApp nativo con respaldo automático a WhatsApp Web en escritorio.
 */
export const openPasteleriaWhatsapp = ({ phone, message, onAfterOpen }) => {
  const cleanPhone = extractValidMexicoPhone(phone);
  if (!cleanPhone) return { ok: false, error: 'Número celular inválido (requiere 10 dígitos).' };

  const encoded = encodeURIComponent(message);
  const appUrl = `whatsapp://send?phone=52${cleanPhone}&text=${encoded}`;
  const webUrl = `https://web.whatsapp.com/send?phone=52${cleanPhone}&text=${encoded}`;

  window.location.href = appUrl;

  setTimeout(() => {
    if (!document.hidden) {
      window.open(webUrl, 'whatsapp_window');
    }
    onAfterOpen?.();
  }, 600);

  return { ok: true, phone: cleanPhone };
};