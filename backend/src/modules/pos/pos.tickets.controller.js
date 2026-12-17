// backend/src/modules/pos/pos.tickets.controller.js
import { Op, Sequelize } from 'sequelize';
import Order from './Order.model.js';
import OrderItem from './OrderItem.model.js';
import Product from '../menu/Product.model.js';
import Table from './Table.model.js';
import Transaction from '../cash/Transaction.model.js';
import User from '../users/User.model.js';
import { ThermalPrinter, PrinterTypes, CharacterSet } from 'node-thermal-printer';

// =========================================================================
// 🌐 UTILIDAD: FECHA LOCAL ESTRICTA (CHIAPAS / CDMX)
// =========================================================================
const getLocalNow = () => {
  return new Date(new Date().toLocaleString('en-US', { timeZone: 'America/Mexico_City' }));
};

const parseAccountName = (str) => {
  if (!str) return 'General';
  const s = String(str);
  if (s.includes(' | ')) return s.split(' | ')[0].trim();
  if (s.includes(' - ')) {
    const parts = s.split(' - ');
    const possiblePhone = parts[parts.length - 1].replace(/\D/g, '');
    if (possiblePhone.length >= 10) return parts.slice(0, -1).join(' - ').trim();
  }
  return s;
};

// 🔥 EXTRACTOR DE DESCUENTO DE TICKET GUARDADO EN NOTAS
const extractAccountTicketDiscount = (accountItems) => {
  for (const item of accountItems) {
    if (!item.notes) continue;
    try {
      const parsed = JSON.parse(item.notes);
      if (Array.isArray(parsed)) {
        const discountMeta = parsed.find(n => n && n._isTicketDiscountMeta);
        if (discountMeta && Number(discountMeta.amount) > 0) {
          return {
            name: discountMeta.name || 'Descuento Promoción',
            amount: Number(discountMeta.amount)
          };
        }
      }
    } catch (e) {}
  }
  return null;
};

// 🔥 DETECTOR BLINDADO DE DEPARTAMENTO Y RESOLUCIÓN DE FOLIO/BARCODE
const isPasteleriaDepartamento = (departamento) => {
  if (!departamento) return false;
  return String(departamento)
    .toUpperCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .includes('PASTELERIA');
};

const resolvePosTicketFolios = (order, itemsList = []) => {
  const baseFolioStr = String(order.id || '').split('-')[0].toUpperCase();
  const rawId = String(order.ticketId || '');
  const isMostrador =
    order.orderType === 'LLEVAR' &&
    (rawId.startsWith('MOSTRADOR') || rawId.startsWith('VITRINA') || rawId.startsWith('MOS-'));

  const hasPasteleria = itemsList.some(i => isPasteleriaDepartamento(i.product?.departamento));
  const hasCafeteria = itemsList.some(i => !isPasteleriaDepartamento(i.product?.departamento));

  const foliosArr = [];
  if (isMostrador && !hasPasteleria) {
    foliosArr.push(`MOS-${baseFolioStr}`);
  } else {
    if (hasCafeteria || !hasPasteleria) foliosArr.push(`CAF-${baseFolioStr}`);
    if (hasPasteleria) foliosArr.push(`PAS-${baseFolioStr}`);
  }

  const isMixed = foliosArr.length > 1;
  const barcodeValue = isMixed ? `MIX-${baseFolioStr}` : foliosArr[0];

  return { foliosArr, barcodeValue, isMixed };
};

// ==========================================
// 🧾 OBTENER HISTORIAL DE TICKETS (SOLO PAGADOS)
// ==========================================
export const getTickets = async (req, res) => {
  try {
    const tickets = await Order.findAll({
      where: {
        status: 'PAID'
      },
      include: [
        { model: Table, as: 'table', attributes: ['id', 'number', 'zone'] },
        {
          model: OrderItem,
          as: 'items',
          include: [{ model: Product, as: 'product', attributes: ['name', 'basePrice', 'imageUrl', 'departamento'] }]
        }
      ],
      order: [['updatedAt', 'DESC']],
      limit: 150
    });

    res.json(tickets);
  } catch (error) {
    console.error("🔥 Error crítico al obtener tickets pagados:", error);
    res.status(500).json({ message: 'Error interno del servidor', error: error.message });
  }
};

// ==========================================
// 📅 OBTENER VENTAS DE HOY (TICKETS CERRADOS)
// ==========================================
export const getTodayTickets = async (req, res) => {
  try {
    const localNow = getLocalNow();

    const localYear = localNow.getFullYear();
    const localMonth = String(localNow.getMonth() + 1).padStart(2, '0');
    const localDay = String(localNow.getDate()).padStart(2, '0');

    const todayStr = `${localYear}-${localMonth}-${localDay}`;
    const startOfDay = new Date(`${todayStr}T00:00:00.000-06:00`);
    const endOfDay = new Date(`${todayStr}T23:59:59.999-06:00`);

    const tickets = await Order.findAll({
      where: {
        status: 'PAID',
        updatedAt: {
          [Op.between]: [startOfDay, endOfDay]
        }
      },
      include: [
        { model: Table, as: 'table', attributes: ['id', 'number', 'zone'] },
        {
          model: OrderItem,
          as: 'items',
          include: [{ model: Product, as: 'product', attributes: ['name', 'basePrice', 'departamento'] }]
        }
      ],
      order: [['updatedAt', 'DESC']]
    });

    res.json(tickets);
  } catch (error) {
    console.error("🔥 Error al obtener ventas de hoy:", error);
    res.status(500).json({ message: 'Error interno del servidor', error: error.message });
  }
};

// ==========================================
// 🖨️ IMPRIMIR TICKET (CONSOLA BACKEND / FÍSICO CON CODE128)
// ==========================================
export const printOrderTicket = async (req, res) => {
  try {
    const { orderId } = req.params;
    const { cuentaName } = req.body;

    const order = await Order.findByPk(orderId, {
      include: [
        { model: Table, as: 'table' },
        {
          model: OrderItem,
          as: 'items',
          where: { status: 'ACTIVE' },
          required: false,
          include: [{ model: Product, as: 'product', attributes: ['name', 'basePrice', 'departamento'] }]
        }
      ]
    });

    if (!order) {
      return res.status(404).json({ message: 'Orden no encontrada para imprimir' });
    }

    let cashierName = 'Sistema';
    try {
      const tx = await Transaction.findOne({ where: { referenceId: order.id }, order: [['createdAt', 'DESC']] });
      const userIdToLook = (tx && tx.createdBy) ? tx.createdBy : order.createdBy;
      if (userIdToLook) {
        const userObj = await User.findByPk(userIdToLook);
        if (userObj) cashierName = userObj.fullName?.split(' ')[0] || userObj.username;
      }
    } catch (e) {}

    let itemsFiltrados = order.items || [];
    if (cuentaName && cuentaName !== 'General') {
      itemsFiltrados = itemsFiltrados.filter(i => i.cuenta === cuentaName);
    }

    let printer = new ThermalPrinter({
      type: PrinterTypes.EPSON,
      characterSet: CharacterSet.PC852_LATIN2,
      removeSpecialCharacters: false,
      width: 42,
    });

    printer.alignCenter();
    printer.setTextDoubleHeight();
    printer.setTextDoubleWidth();
    printer.println("𝓛𝔂𝓪");

    printer.setTextNormal();
    printer.bold(true);
    printer.println("Pasteleria & Cafeteria");
    printer.bold(false);
    printer.println("Pijijiapan, Chiapas");

    printer.drawLine();

    let isLlevar = order.orderType === 'LLEVAR';
    let rawId = String(order.ticketId || '');
    let identificadorMesa = '';

    if (isLlevar) {
      if (rawId.startsWith('MOSTRADOR') || rawId.startsWith('VITRINA') || rawId.startsWith('MOS-')) {
        identificadorMesa = 'Mostrador';
      } else {
        let idLimpio = rawId.split(' - ')[0].replace(/Llevar\s*#?/i, '').trim();
        identificadorMesa = `Pedido #${idLimpio || 'Llevar'}`;
      }
    } else {
      identificadorMesa = `Mesa #${order.table?.number || 'Salon'}`;
    }

    const { foliosArr, barcodeValue, isMixed } = resolvePosTicketFolios(order, itemsFiltrados);

    printer.alignCenter();
    printer.println("COMPROBANTE DE VENTA");
    printer.setTextDoubleHeight();
    printer.setTextDoubleWidth();
    foliosArr.forEach(folio => printer.println(folio));
    printer.setTextNormal();
    printer.drawLine();

    const d = getLocalNow();
    const diaSemana = d.toLocaleDateString('es-MX', { weekday: 'long', timeZone: 'America/Mexico_City' });
    const diaSemanaCap = diaSemana.charAt(0).toUpperCase() + diaSemana.slice(1);
    const fechaFormateada = d.toLocaleDateString('es-MX', { day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'America/Mexico_City' });
    const horaFormateada = d.toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit', hour12: true, timeZone: 'America/Mexico_City' });
    const currentDateTimeStr = `${diaSemanaCap}, ${fechaFormateada} ${horaFormateada}`;
    const fechaImpresion = currentDateTimeStr.normalize("NFD").replace(/[\u0300-\u036f]/g, "");

    printer.alignLeft();
    printer.println(`Expedicion:       ${fechaImpresion}`);
    printer.println(`Atendido por:     ${cashierName}`);
    printer.println(`Servicio:         ${identificadorMesa}`);
    if (cuentaName && cuentaName !== 'General') {
      printer.println(`Cuenta de:        ${parseAccountName(cuentaName)}`);
    }

    printer.drawLine();

    printer.alignCenter();
    printer.bold(true);
    printer.println("DETALLE DE CONSUMO");
    printer.bold(false);
    printer.alignLeft();

    const cuentasUnicas = Array.from(new Set(itemsFiltrados.map(i => i.cuenta || 'General')));
    let grandTotal = 0;

    cuentasUnicas.forEach(accName => {
      const accountItemsRaw = itemsFiltrados.filter(i => (i.cuenta || 'General') === accName);
      if (accountItemsRaw.length === 0) return;

      if (cuentasUnicas.length > 1 && (!cuentaName || cuentaName === 'General')) {
        printer.println("");
        printer.println(`>> CUENTA: ${parseAccountName(accName).toUpperCase()}`);
        printer.println("------------------------------------------");
      }

      const groupedAccountItems = [];
      accountItemsRaw.forEach(item => {
        let notes = '[]';
        try {
          const parsed = JSON.parse(item.notes || '[]');
          notes = JSON.stringify(Array.isArray(parsed) ? parsed : [parsed]);
        } catch (e) {}

        const key = `${item.productId}-${item.isTakeaway}-${notes}`;
        const existing = groupedAccountItems.find(g => g.key === key);

        if (existing) {
          existing.quantity += item.quantity;
          existing.subtotal += Number(item.subtotal);
        } else {
          groupedAccountItems.push({
            key,
            product: item.product,
            quantity: item.quantity,
            subtotal: Number(item.subtotal),
            unitPrice: Number(item.subtotal) / item.quantity,
            isTakeaway: item.isTakeaway,
            notes: notes
          });
        }
      });

      printer.tableCustom([
        { text: "Cant", align: "LEFT", width: 0.15 },
        { text: "Desc", align: "LEFT", width: 0.55 },
        { text: "Imp", align: "RIGHT", width: 0.30 }
      ]);

      groupedAccountItems.forEach(item => {
        const subtotal = item.subtotal;
        grandTotal += subtotal;
        const nombreLlevar = item.isTakeaway ? `(Llevar) ${item.product?.name || "Prod"}` : (item.product?.name || "Prod");

        printer.tableCustom([
          { text: `${item.quantity}x`, align: "LEFT", width: 0.15 },
          { text: nombreLlevar, align: "LEFT", width: 0.55 },
          { text: `$${subtotal.toFixed(2)}`, align: "RIGHT", width: 0.30 }
        ]);

        if (item.quantity > 1) {
          printer.println(` Unitario: $${item.unitPrice.toFixed(2)}`);
        }

        let preps = [];
        try { preps = JSON.parse(item.notes); } catch (e) {}
        preps.forEach(p => {
          if (p.tamano) {
            let extra = `- ${p.tamano}`;
            if (p.leche) extra += ` * ${p.leche}`;
            printer.println(`  ${extra}`);
          }
        });
      });

      // 🔥 Imprimir descuento de ticket si existe en esta cuenta
      const accDiscount = extractAccountTicketDiscount(accountItemsRaw);
      if (accDiscount) {
        grandTotal = Math.max(0, grandTotal - accDiscount.amount);
        printer.tableCustom([
          { text: "1x", align: "LEFT", width: 0.15 },
          { text: `[PROMO] ${accDiscount.name}`, align: "LEFT", width: 0.55 },
          { text: `-$${accDiscount.amount.toFixed(2)}`, align: "RIGHT", width: 0.30 }
        ]);
      }
    });

    printer.drawLine();

    if (cuentasUnicas.length > 1 && (!cuentaName || cuentaName === 'General')) {
      printer.alignCenter();
      printer.bold(true);
      printer.println("RESUMEN POR CUENTAS");
      printer.bold(false);
      printer.alignLeft();

      cuentasUnicas.forEach(accName => {
        const accountItemsRaw = itemsFiltrados.filter(i => (i.cuenta || 'General') === accName);
        let subTotalAcc = accountItemsRaw.reduce((sum, i) => sum + Number(i.subtotal), 0);
        const accDiscount = extractAccountTicketDiscount(accountItemsRaw);
        if (accDiscount) subTotalAcc = Math.max(0, subTotalAcc - accDiscount.amount);

        printer.tableCustom([
          { text: parseAccountName(accName).toUpperCase(), align: "LEFT", width: 0.60 },
          { text: `$${subTotalAcc.toFixed(2)}`, align: "RIGHT", width: 0.40 }
        ]);
      });
      printer.drawLine();
    }

    printer.alignRight();
    printer.setTextDoubleHeight();
    printer.println(`TOTAL CONSUMIDO: $${grandTotal.toFixed(2)}`);
    printer.setTextNormal();

    printer.drawLine();
    printer.alignCenter();
    if (isMixed) {
      printer.println("TICKET MIXTO (CAFETERIA + PASTELERIA)");
    }
    try {
      printer.code128(barcodeValue, { width: 'MEDIUM', height: 55, text: 2 });
    } catch (e) {
      printer.bold(true);
      printer.println(barcodeValue);
      printer.bold(false);
    }
    printer.println("");

    printer.bold(true);
    printer.println("!Muchas gracias por tu preferencia!");
    printer.bold(false);
    printer.println("Este documento es un comprobante");
    printer.println("de caja impreso.");
    printer.cut();

    res.json({ message: 'Ticket enviado a impresión exitosamente' });
  } catch (error) {
    console.error('❌ Error al intentar imprimir el ticket:', error);
    res.status(500).json({ message: 'Error al intentar imprimir el ticket', error: error.message });
  }
};

// ==========================================
// 📱 GENERAR VISTA DEL TICKET DIGITAL PARA EL CLIENTE (CON CODE128)
// ==========================================
export const shareOrderTicket = async (req, res) => {
  try {
    let { orderId } = req.params;
    let cuentaSeleccionada = req.query.cuenta || 'Todas';

    if (orderId && orderId.length < 36) {
      const foundOrder = await Order.findOne({
        where: Sequelize.where(
          Sequelize.cast(Sequelize.col('id'), 'varchar'),
          { [Op.like]: `${orderId}%` }
        ),
        attributes: ['id']
      });

      if (foundOrder) {
        orderId = foundOrder.id;
      } else {
        return res.status(404).send('<h1>Ticket no encontrado o expirado</h1>');
      }
    }

    const order = await Order.findByPk(orderId, {
      include: [
        { model: Table, as: 'table', attributes: ['number', 'zone'] },
        {
          model: OrderItem,
          as: 'items',
          where: { status: 'ACTIVE' },
          required: false,
          include: [{ model: Product, as: 'product', attributes: ['name', 'basePrice', 'departamento'] }]
        }
      ]
    });

    if (!order) {
      return res.status(404).send('<h1>Ticket no encontrado o expirado</h1>');
    }

    let cashierName = 'Sistema';
    try {
      const tx = await Transaction.findOne({ where: { referenceId: order.id }, order: [['createdAt', 'DESC']] });
      const userIdToLook = (tx && tx.createdBy) ? tx.createdBy : order.createdBy;
      if (userIdToLook) {
        const userObj = await User.findByPk(userIdToLook);
        if (userObj) cashierName = userObj.fullName?.split(' ')[0] || userObj.username;
      }
    } catch (e) {}

    let allItems = order.items || [];
    const cuentasDisponibles = Array.from(new Set(allItems.map(i => i.cuenta || 'General')));

    let itemsFiltrados = allItems;
    if (cuentaSeleccionada !== 'Todas') {
      itemsFiltrados = allItems.filter(i => (i.cuenta || 'General') === cuentaSeleccionada);
    }

    const rawTotalAmount = itemsFiltrados.reduce((sum, item) => sum + Number(item.subtotal), 0);
    const cuentasAVisualizarHtml = Array.from(new Set(itemsFiltrados.map(i => i.cuenta || 'General')));

    let totalDiscountSum = 0;
    cuentasAVisualizarHtml.forEach(acc => {
      const accItems = itemsFiltrados.filter(i => (i.cuenta || 'General') === acc);
      const disc = extractAccountTicketDiscount(accItems);
      if (disc) totalDiscountSum += disc.amount;
    });

    const totalAmount = Math.max(0, rawTotalAmount - totalDiscountSum);

    const nombreCliente = parseAccountName(order.clientName || (cuentaSeleccionada !== 'Todas' ? cuentaSeleccionada : 'Público General'));

    const rawDate = new Date(order.createdAt);
    const d = new Date(rawDate.toLocaleString('en-US', { timeZone: 'America/Mexico_City' }));

    const diaSemana = d.toLocaleDateString('es-MX', { weekday: 'long', timeZone: 'America/Mexico_City' });
    const diaSemanaCap = diaSemana.charAt(0).toUpperCase() + diaSemana.slice(1);
    const fechaFormateada = d.toLocaleDateString('es-MX', { day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'America/Mexico_City' });
    const horaFormateada = d.toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit', hour12: true, timeZone: 'America/Mexico_City' });
    const dateStr = `${diaSemanaCap}, ${fechaFormateada} ${horaFormateada}`;

    let isLlevar = order.orderType === 'LLEVAR';
    let rawId = String(order.ticketId || '');
    let identificadorMesa = '';

    if (isLlevar) {
      if (rawId.startsWith('MOSTRADOR') || rawId.startsWith('VITRINA') || rawId.startsWith('MOS-')) {
        identificadorMesa = 'Mostrador';
      } else {
        let idLimpio = rawId.split(' - ')[0].replace(/Llevar\s*#?/i, '').trim();
        identificadorMesa = `Pedido #${idLimpio || 'Llevar'}`;
      }
    } else {
      identificadorMesa = `Mesa #${order.table?.number || 'Salón'}`;
    }

    const { foliosArr, barcodeValue, isMixed } = resolvePosTicketFolios(order, itemsFiltrados);
    const ticketFolioHTML = foliosArr.join('<br>');
    const ticketFolioFile = foliosArr.join('_');

    const htmlResponse = `
    <!DOCTYPE html>
    <html lang="es">
    <head>
      <meta charset="UTF-8">
      <meta name="viewport" content="width=device-width, initial-scale=1.0">
      <title>Ticket de Consumo #${ticketFolioFile} - 𝓛𝔂𝓪</title>
      <link rel="icon" type="image/png" href="https://menu-lya.vercel.app/logo.jpeg" />
      <meta property="og:title" content="Ticket de Consumo - 𝓛𝔂𝓪" />
      <meta property="og:description" content="¡Gracias por tu preferencia! Aquí tienes tu comprobante digital." />
      <meta property="og:image" content="https://menu-lya.vercel.app/logo.jpeg" />
      <meta property="og:type" content="website" />

      <script src="https://cdn.tailwindcss.com"></script>
      <script>
        tailwind.config = { corePlugins: { preflight: true } }
      </script>
      <script src="https://cdn.jsdelivr.net/npm/jsbarcode@3.11.6/dist/JsBarcode.all.min.js"></script>
      <script src="https://cdnjs.cloudflare.com/ajax/libs/html2canvas/1.4.1/html2canvas.min.js"></script>
      <script src="https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js"></script>
      <style>
        @import url('https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;600;800;900&display=swap');
        body { font-family: 'Plus Jakarta Sans', sans-serif; background-color: #f8fafc; margin: 0; padding: 0; }
        #ticket-barcode { width: 100%; max-width: 300px; height: auto; display: block; margin: 0 auto; image-rendering: pixelated; }

        @media print {
          .no-print { display: none !important; }
          body { background-color: white !important; padding: 0 !important; }
          #ticket-card { box-shadow: none !important; border: none !important; margin: 0 auto !important; }
        }
      </style>
    </head>
    <body class="text-slate-800 antialiased flex flex-col items-center justify-start min-h-screen pt-8 px-2 sm:px-6 select-none bg-slate-50">
      
      <div id="ticket-download-area" class="w-full flex flex-col items-center p-2 bg-transparent overflow-x-auto">
        
        ${(cuentasDisponibles.length > 1 && cuentaSeleccionada === 'Todas') ? `
        <div class="w-full max-w-[380px] mb-4 no-print bg-white/80 backdrop-blur-md p-4 rounded-3xl border border-slate-200 shadow-sm mx-auto">
          <label class="block text-[10px] font-black text-amber-600 uppercase tracking-widest mb-2 text-center">👀 Ver cuenta de:</label>
          <div class="relative">
            <select onchange="window.location.href='?cuenta=' + encodeURIComponent(this.value)" class="w-full bg-slate-50 border border-slate-200 text-slate-800 text-sm font-bold py-3 px-4 rounded-xl focus:outline-none focus:ring-2 focus:ring-amber-500/50 appearance-none text-center shadow-sm cursor-pointer">
              <option value="Todas" ${cuentaSeleccionada === 'Todas' ? 'selected' : ''}>🌟 Todas las cuentas (General)</option>
              ${cuentasDisponibles.map(c => `
                <option value="${c}" ${cuentaSeleccionada === c ? 'selected' : ''}>👤 Cuenta: ${parseAccountName(c)}</option>
              `).join('')}
            </select>
          </div>
        </div>
        ` : ''}

        <div class="w-full flex justify-center relative">
          <div id="ticket-card" style="width: 100%; max-width: 380px;" class="bg-white rounded-[2rem] shadow-xl shadow-slate-200/50 border border-slate-200 p-6 sm:p-8 relative transition-all duration-300">
            
            <div class="flex flex-col items-center mb-6 text-center">
              <div class="text-4xl mb-2 text-slate-800">☕</div>
              <h1 class="text-6xl font-black text-slate-900 tracking-wider" style="font-family: 'Times New Roman', serif; font-style: italic; line-height: 0.85; margin-bottom: 0.25rem;">𝓛𝔂𝓪</h1>
              <p class="text-[10px] uppercase tracking-widest font-extrabold text-slate-500 mt-2">Cafetería</p>
              <h2 class="text-[20px] sm:text-[22px] font-black text-slate-900 tracking-wider mt-4 leading-tight">${ticketFolioHTML}</h2>
            </div>

            <div class="space-y-2 text-sm font-medium text-slate-600 mb-6 px-1">
              <div class="flex justify-between items-start gap-4">
                <span class="shrink-0">Expedición:</span>
                <span class="text-slate-900 font-bold text-right">${dateStr}</span>
              </div>
              <div class="flex justify-between items-center gap-4">
                <span class="shrink-0">Atendido por:</span>
                <span class="text-slate-900 font-bold capitalize text-right break-words">${cashierName}</span>
              </div>
              <div class="flex justify-between items-start gap-4">
                <span class="shrink-0">Cliente:</span>
                <span class="text-slate-900 font-bold capitalize text-right break-words">${nombreCliente}</span>
              </div>
              <div class="flex justify-between items-center gap-4">
                <span class="shrink-0">Servicio:</span>
                <span class="text-slate-900 font-black uppercase tracking-wide text-right">${identificadorMesa}</span>
              </div>
            </div>

            <div class="border-t border-slate-200 my-5"></div>

            <div class="space-y-4">
              ${cuentasAVisualizarHtml.map(accName => {
                const accountItemsRaw = itemsFiltrados.filter(i => (i.cuenta || 'General') === accName);
                if (accountItemsRaw.length === 0) return '';

                const groupedAccountItems = [];
                accountItemsRaw.forEach(item => {
                  let notes = '[]';
                  try {
                    const parsed = JSON.parse(item.notes || '[]');
                    notes = JSON.stringify(Array.isArray(parsed) ? parsed : [parsed]);
                  } catch (e) {}

                  const key = `${item.productId}-${item.isTakeaway}-${notes}`;
                  const existing = groupedAccountItems.find(g => g.key === key);

                  if (existing) {
                    existing.quantity += item.quantity;
                    existing.subtotal += Number(item.subtotal);
                  } else {
                    groupedAccountItems.push({
                      key, product: item.product, quantity: item.quantity,
                      subtotal: Number(item.subtotal), unitPrice: Number(item.subtotal) / item.quantity,
                      isTakeaway: item.isTakeaway || false, notes: notes
                    });
                  }
                });

                const accDiscount = extractAccountTicketDiscount(accountItemsRaw);

                return `
                  <div class="space-y-4">
                    ${cuentasAVisualizarHtml.length > 1 && cuentaSeleccionada === 'Todas' ? `
                      <div class="text-[10px] font-black text-slate-400 bg-slate-50 px-3 py-1.5 rounded-lg uppercase tracking-wider text-center">
                        — Cuenta: ${parseAccountName(accName)} —
                      </div>
                    ` : ''}
                    
                    ${groupedAccountItems.map(item => {
                      let preps = [];
                      try { preps = JSON.parse(item.notes); } catch (e) {}

                      return `
                      <div class="flex items-start gap-3 text-sm px-1 mb-3">
                        <span class="font-black text-slate-800 bg-slate-100 min-w-[28px] h-6 flex items-center justify-center rounded-md text-xs mt-0.5 shrink-0">${item.quantity}x</span>
                        <div class="flex-1 min-w-0">
                          <p class="font-bold text-slate-900 break-words leading-tight">
                            ${item.isTakeaway ? '<span class="text-orange-600 mr-1 text-[10px] uppercase tracking-tighter bg-orange-50 px-1 py-0.5 rounded shrink-0">🛍️ Llevar</span>' : ''}
                            ${item.product?.name || 'Producto'}
                          </p>
                          ${item.quantity > 1 ? `<p class="text-[10px] font-bold text-slate-500 mt-1 mb-0.5">Unitario: $${item.unitPrice.toFixed(2)}</p>` : ''}
                          ${preps.map(p => p.tamano ? `<p class="text-[11px] text-slate-500 font-medium mt-0.5">- ${p.tamano} ${p.leche ? `• ${p.leche}` : ''}</p>` : '').join('')}
                        </div>
                        <span class="font-black text-slate-900 shrink-0 text-base">$${Number(item.subtotal).toFixed(2)}</span>
                      </div>
                      `;
                    }).join('')}

                    ${accDiscount ? `
                      <div class="flex items-start gap-3 text-sm px-1 mb-3 bg-emerald-50/50 p-2 rounded-xl border border-emerald-100">
                        <span class="font-black text-emerald-600 bg-emerald-100 min-w-[28px] h-6 flex items-center justify-center rounded-md text-xs mt-0.5 shrink-0">1x</span>
                        <div class="flex-1 min-w-0">
                          <p class="font-bold text-emerald-800 break-words leading-tight">[PROMO] ${accDiscount.name}</p>
                        </div>
                        <span class="font-black text-emerald-600 shrink-0 text-base">-$${accDiscount.amount.toFixed(2)}</span>
                      </div>
                    ` : ''}
                  </div>
                `;
              }).join('')}
            </div>

            <div class="border-t border-slate-200 my-5"></div>

            ${cuentasAVisualizarHtml.length > 1 && cuentaSeleccionada === 'Todas' ? `
              <div class="space-y-2 text-xs font-semibold text-slate-500 mb-5 bg-slate-50 p-4 rounded-xl border border-slate-100">
                <p class="font-black text-slate-400 uppercase tracking-wider mb-3 text-[10px] text-center">Resumen por Cuentas</p>
                ${cuentasAVisualizarHtml.map(accName => {
                  const accountItemsRaw = itemsFiltrados.filter(i => (i.cuenta || 'General') === accName);
                  let subTotalAcc = accountItemsRaw.reduce((sum, i) => sum + Number(i.subtotal), 0);
                  const accDiscount = extractAccountTicketDiscount(accountItemsRaw);
                  if (accDiscount) subTotalAcc = Math.max(0, subTotalAcc - accDiscount.amount);

                  return `
                    <div class="flex justify-between items-center gap-4">
                      <span class="uppercase break-words">${parseAccountName(accName)}:</span>
                      <span class="font-bold text-slate-800 shrink-0">$${subTotalAcc.toFixed(2)}</span>
                    </div>
                  `;
                }).join('')}
              </div>
              <div class="border-t border-slate-200 my-5"></div>
            ` : ''}

            <div class="flex flex-col gap-2 mb-2">
              <div class="flex justify-between items-baseline gap-2">
                <span class="text-sm font-black text-slate-600 uppercase tracking-tight shrink-0">Total Consumido</span>
                <span class="text-2xl font-black text-slate-900 tracking-tighter text-right break-words">$${totalAmount.toFixed(2)}</span>
              </div>
            </div>

            <div class="border-t border-slate-200 my-5"></div>

            <!-- CÓDIGO DE BARRAS ESCANEABLE (UNIFICA TICKETS MIXTOS) -->
            <div class="bg-white border border-slate-200 rounded-2xl p-4 mb-5 text-center">
              <p class="text-[10px] font-black uppercase tracking-widest text-slate-400 mb-2">
                ${isMixed ? 'Ticket Mixto · Cafetería + Pastelería' : 'Código de Comprobante'}
              </p>
              <canvas id="ticket-barcode"></canvas>
              <p class="text-[10px] text-slate-500 font-semibold mt-2">
                Presenta este código para consultas o aclaraciones en caja
              </p>
            </div>

            <div class="text-center space-y-2 mb-6 bg-slate-50/80 p-4 rounded-2xl">
              <p class="text-[10px] font-black uppercase text-amber-600 tracking-widest">Ubicación</p>
              <p class="text-[11px] text-slate-600 font-medium leading-relaxed">
                Segunda Calle Ote. Nte., Nuevo Mexico,<br>30540 Pijijiapan, Chis.
              </p>
              <a href="https://maps.app.goo.gl/hTiGxsjqGc5VEr5A8?g_st=a" target="_blank" class="inline-flex items-center justify-center gap-1.5 mt-3 bg-white border border-slate-200 px-4 py-2 rounded-xl text-xs font-bold text-slate-700 shadow-sm active:scale-95 transition-all no-underline no-print">
                📍 Ver en Google Maps
              </a>
            </div>

            <div class="text-center mt-6 space-y-1">
              <p class="font-black text-slate-800 text-sm">¡Gracias por celebrar con nosotros!</p>
              <p class="text-[10px] text-slate-400 font-bold uppercase tracking-widest mt-2">Comprobante Digital de Caja</p>
            </div>

          </div>
        </div>
      </div>

      <div class="h-32 w-full shrink-0 no-print"></div>

      <div class="fixed bottom-6 left-0 right-0 flex justify-center p-4 no-print z-50">
        <div class="w-full max-w-[380px] px-2 mx-auto">
          <button id="btn-descargar" onclick="descargarPDF()" class="w-full bg-slate-900 hover:bg-slate-800 text-white font-black py-4 rounded-2xl shadow-xl shadow-slate-900/20 active:scale-95 transition-all flex items-center justify-center gap-2 text-sm uppercase tracking-wider">
            📥 Descargar Comprobante PDF
          </button>
        </div>
      </div>

      <script>
        const BARCODE_VALUE = ${JSON.stringify(barcodeValue)};

        function renderTicketBarcode() {
          const canvas = document.getElementById('ticket-barcode');
          if (!canvas || typeof window.JsBarcode !== 'function') return;
          try {
            window.JsBarcode(canvas, BARCODE_VALUE, {
              format: 'CODE128',
              width: 2.4,
              height: 64,
              displayValue: true,
              font: 'monospace',
              fontOptions: 'bold',
              fontSize: 15,
              textMargin: 5,
              margin: 12,
              background: '#FFFFFF',
              lineColor: '#000000'
            });
          } catch (e) {
            console.error('Error pintando código de barras:', e);
          }
        }

        document.addEventListener('DOMContentLoaded', renderTicketBarcode);
        renderTicketBarcode();

        async function descargarPDF() {
          const btn = document.getElementById('btn-descargar');
          const originalText = btn.innerHTML;
          btn.innerHTML = '⏳ Generando...';
          btn.style.opacity = '0.7';
          btn.style.pointerEvents = 'none';

          const element = document.getElementById('ticket-card');

          try {
            renderTicketBarcode();
            window.scrollTo(0, 0);
            await document.fonts.ready;

            const canvas = await html2canvas(element, {
              scale: 3,
              useCORS: true,
              backgroundColor: '#ffffff'
            });

            const imgData = canvas.toDataURL('image/png');
            const pdfWidth = 80;
            const pdfHeight = (canvas.height * pdfWidth) / canvas.width;

            const { jsPDF } = window.jspdf;
            const pdf = new jsPDF({
              orientation: 'portrait',
              unit: 'mm',
              format: [pdfWidth, pdfHeight]
            });

            pdf.addImage(imgData, 'PNG', 0, 0, pdfWidth, pdfHeight);
            pdf.save('Ticket_Lya_${ticketFolioFile}.pdf');

          } catch (err) {
            console.error("Error al generar el PDF:", err);
            alert("Hubo un error al generar el comprobante.");
          } finally {
            btn.innerHTML = originalText;
            btn.style.opacity = '1';
            btn.style.pointerEvents = 'auto';
          }
        }
      </script>
    </body>
    </html>
    `;

    res.status(200).send(htmlResponse);
  } catch (error) {
    res.status(500).send('<h3>Error al renderizar el ticket digital</h3>');
  }
};