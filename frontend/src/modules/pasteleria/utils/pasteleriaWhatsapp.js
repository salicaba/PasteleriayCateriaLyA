// frontend/src/modules/pasteleria/utils/pasteleriaWhatsapp.js

const MEXICO_TZ = 'America/Mexico_City';
const TICKET_BASE_URL = 'https://pascaf-lya.vercel.app/api/pasteleria/ticket';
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

const buildBankAccountsBlock = (pedidoId, deuda, transferInfo) => {
  if (!(deuda > 0) || !transferInfo?.bank_accounts?.length) return '';

  let texto = '\n\n*💳 Cuentas para depósito/transferencia:*\n';
  transferInfo.bank_accounts.forEach((acc) => {
    texto += `\n🏦 *${acc.bank_name}*\n`;
    if (acc.account_holder) texto += `Titular: ${acc.account_holder}\n`;
    if (acc.account_number) texto += `Cuenta: ${acc.account_number}\n`;
    if (acc.clabe) texto += `CLABE: ${acc.clabe}\n`;
  });
  if (transferInfo.whatsapp_number) {
    texto += `\n📲 *Mandar comprobante al:* ${transferInfo.whatsapp_number}\n`;
  }
  texto += `\n💡 _Importante: En el *concepto* de tu pago, por favor escribe tu folio: *${pedidoId}*_`;
  return texto;
};

/**
 * Construye el texto personalizado para WhatsApp según el propósito:
 * - 'ticket': Comprobante digital inicial (desde TicketPasteleriaModal)
 * - 'reminder': Recordatorio de entrega y/o saldo pendiente (desde Tablero o Detalle)
 * - 'ready': Aviso de que el pedido ya está listo para recoger / salir a entrega
 */
export const buildPasteleriaWhatsappMessage = ({
  pedido,
  finanzas,
  transferInfo = null,
  mode = 'reminder',
}) => {
  const shareLink = `${TICKET_BASE_URL}/${pedido.id}`;
  const costoTotal = parseFloat(pedido.costoTotal) || 0;
  const totalPagado = Math.max(0, Number(finanzas?.totalPagado) || 0);
  const deuda = Math.max(0, Number(finanzas?.deuda) || 0);
  const categoria = formatCategoriaText(pedido.categoria);
  const nombreCliente =
    pedido.cliente && pedido.cliente.trim() !== ''
      ? pedido.cliente.trim()
      : 'nuestro cliente preferido';
  const esDomicilio = pedido.tipoEntrega === 'domicilio';
  const cuentasTexto = buildBankAccountsBlock(pedido.id, deuda, transferInfo);

  // 1. Comprobante digital completo (TicketPasteleriaModal)
  if (mode === 'ticket') {
    return (
      `🧁 *𝓛𝔂𝓪 Pastelería & Cafetería* ☕\n\n` +
      `¡Hola! Agradecemos mucho tu preferencia. Aquí tienes tu ticket digital de pedido a nombre de *${nombreCliente}*:\n\n` +
      `🔗 ${shareLink}\n\n` +
      `*Total de la cuenta:* $${costoTotal.toFixed(2)}\n` +
      `*Abonado:* $${totalPagado.toFixed(2)}\n` +
      `*Resta por pagar:* $${deuda.toFixed(2)}${cuentasTexto}\n\n` +
      `${ADDRESS_BLOCK}\n\n` +
      `¡Esperamos verte pronto de nuevo! ✨`
    );
  }

  // 2. Aviso: Tu pedido ya está listo
  if (mode === 'ready') {
    const entregaTexto = esDomicilio
      ? `Ya está listo para salir a entrega${pedido.direccion ? ` a *${pedido.direccion}*` : ''}. ¿Nos confirmas si ya hay alguien disponible para recibirlo? 🚗`
      : `Ya puedes pasar a recogerlo en nuestra sucursal. 🎂`;

    const saldoTexto =
      deuda > 0
        ? `\n\n*Saldo pendiente:* $${deuda.toFixed(2)} (puedes liquidar al recibir o por transferencia).${cuentasTexto}`
        : `\n\n✅ Tu pedido ya se encuentra *liquidado al 100%*. Solo muestra tu código de recepción al recogerlo.`;

    const ubicacionFinal = esDomicilio ? '' : `\n\n${ADDRESS_BLOCK}`;

    return (
      `🧁 *𝓛𝔂𝓪 Pastelería & Cafetería* ✨\n\n` +
      `¡Hola, *${nombreCliente}*! Te avisamos que tu pedido (*${categoria}* · *${pedido.id}*) ya está *LISTO*.\n\n` +
      `${entregaTexto}${saldoTexto}\n\n` +
      `🔗 Comprobante y código de recepción:\n${shareLink}` +
      `${ubicacionFinal}\n\n` +
      `¡Gracias por celebrar con nosotros! 💛`
    );
  }

  // 3. Recordatorio de entrega y saldo (mode === 'reminder')
  const fechaTexto = getRelativeDeliveryText(pedido.fechaEntrega);
  const modalidadTexto = esDomicilio
    ? `Envío a domicilio${pedido.direccion ? ` (${pedido.direccion})` : ''}`
    : 'Recoger en sucursal';

  const saldoTexto =
    deuda > 0
      ? `\n\n*Saldo pendiente:* $${deuda.toFixed(2)} (Abonado: $${totalPagado.toFixed(2)} de $${costoTotal.toFixed(2)}).\nPuedes liquidar al momento de la entrega o por transferencia.${cuentasTexto}`
      : `\n\n✅ Tu pedido ya se encuentra *liquidado al 100%*. Recuerda presentar tu código al recogerlo.`;

  const ubicacionFinal = esDomicilio ? '' : `\n\n${ADDRESS_BLOCK}`;

  return (
    `🧁 *𝓛𝔂𝓪 Pastelería & Cafetería* ☕\n\n` +
    `¡Hola, *${nombreCliente}*! 🎂 Te recordamos tu pedido (*${categoria}* · *${pedido.id}*) programado para *${fechaTexto}*.\n` +
    `📦 *Modalidad:* ${modalidadTexto}` +
    `${saldoTexto}\n\n` +
    `🔗 Aquí puedes ver tu comprobante y código de recepción:\n${shareLink}` +
    `${ubicacionFinal}\n\n` +
    `¡Cualquier duda quedamos a tus órdenes! ✨`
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