// backend/src/modules/reports/savedReport.share.js
import crypto from 'crypto';
import { Op } from 'sequelize';
import User from '../users/User.model.js';

const MEXICO_TZ = 'America/Mexico_City';

const OPEX_TRANSLATIONS = {
  PAYROLL: 'Nómina / Sueldos',
  UTILITIES: 'Servicios (Luz, Agua, Gas)',
  MAINTENANCE: 'Mantenimiento',
  SUPPLIES: 'Artículos de Limpieza',
  MARKETING: 'Publicidad',
  OTHER: 'Otros Gastos',
  REFUND: 'Reembolsos / Devoluciones',
  NONE: 'Sin Categoría',
};

const getShareSecret = () =>
  process.env.REPORT_SHARE_SECRET ||
  process.env.SHIFT_SHARE_SECRET ||
  process.env.JWT_SECRET ||
  'lya_pos_report_share_fallback_secret';

export const signReportShare = (reportId) => {
  if (!reportId) return '';
  return crypto
    .createHmac('sha256', getShareSecret())
    .update(`report-share:${String(reportId)}`)
    .digest('hex')
    .slice(0, 24);
};

export const verifyReportShare = (reportId, providedSig) => {
  if (!reportId || !providedSig) return false;
  const expected = signReportShare(reportId);
  const a = Buffer.from(String(expected), 'utf8');
  const b = Buffer.from(String(providedSig).trim(), 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
};

export const buildPublicReportShareUrl = (req, reportId) => {
  const sig = signReportShare(reportId);
  const configuredBase = (process.env.BACKEND_PUBLIC_URL || '').trim().replace(/\/+$/, '');
  if (configuredBase) {
    return `${configuredBase}/api/reports/saved/${reportId}/share?sig=${sig}`;
  }
  const proto = (req.get('x-forwarded-proto') || req.protocol || 'https').split(',')[0].trim();
  const host = req.get('host');
  return `${proto}://${host}/api/reports/saved/${reportId}/share?sig=${sig}`;
};

const escapeHtml = (value = '') =>
  String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

const formatMoney = (val) => {
  const num = Number(val) || 0;
  const abs = Math.abs(num).toLocaleString('es-MX', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  return num < 0 ? `-$${abs}` : `$${abs}`;
};

const formatMexicoDateTime = (dateInput) => {
  if (!dateInput) return '—';
  const d = new Date(dateInput);
  if (Number.isNaN(d.getTime())) return '—';
  const fecha = d.toLocaleDateString('es-MX', {
    timeZone: MEXICO_TZ,
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
  const hora = d.toLocaleTimeString('en-US', {
    timeZone: MEXICO_TZ,
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });
  return `${fecha} · ${hora}`;
};

/**
 * Envía el reporte guardado por correo vía Brevo:
 * - Si viene targetEmail: se envía a ese correo específico (ej. contador o dueño).
 * - Si no viene: se envía a todos los Administradores activos con correo registrado.
 */
export const sendSavedReportEmail = async ({ report, shareUrl, targetEmail = '' }) => {
  if (!process.env.BREVO_API_KEY) {
    const err = new Error('El envío de correo no está configurado en el servidor (BREVO_API_KEY).');
    err.statusCode = 503;
    throw err;
  }

  let recipients = [];
  const cleanCustom = String(targetEmail || '').trim();

  if (cleanCustom) {
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanCustom)) {
      const err = new Error('El correo electrónico ingresado no tiene un formato válido.');
      err.statusCode = 400;
      throw err;
    }
    recipients = [{ email: cleanCustom, name: cleanCustom }];
  } else {
    const admins = await User.findAll({
      where: {
        role: 'Administrador',
        isActive: true,
        email: { [Op.and]: [{ [Op.ne]: null }, { [Op.ne]: '' }] },
      },
      attributes: ['email', 'fullName'],
    });
    recipients = admins
      .map((a) => ({ email: String(a.email || '').trim(), name: a.fullName || 'Administrador' }))
      .filter((r) => r.email.includes('@'));

    if (recipients.length === 0) {
      const err = new Error('No hay administradores con correo registrado. Ingresa un correo destino manualmente.');
      err.statusCode = 400;
      throw err;
    }
  }

  const snap = report.snapshot || {};
  const td = snap.ticketDiscounts || { total: 0, count: 0 };
  const netProfit = Number(report.netProfit || 0);
  const isProfitPos = netProfit >= 0;
  const creatorName = report.creator?.fullName || report.creator?.username || 'Administrador';

  const subject = `Reporte Financiero: ${report.title} (${report.periodLabel}) — 𝓛𝔂𝓪`;

  const htmlContent = `
    <div style="font-family: Arial, sans-serif; max-width: 560px; margin: 0 auto; padding: 24px; border: 1px solid #DEC6A7; border-radius: 16px; background: #ffffff;">
      <div style="text-align: center; padding: 16px; border-radius: 12px; background: #FAF6F0; border: 1px solid #DEC6A7; margin-bottom: 18px;">
        <p style="margin: 0; font-size: 11px; font-weight: bold; letter-spacing: 1px; color: #78350F; text-transform: uppercase;">LYA PASTELERÍA &amp; CAFETERÍA</p>
        <h2 style="margin: 4px 0; color: #3E2723; font-size: 20px;">${escapeHtml(report.title)}</h2>
        <p style="margin: 0; font-size: 12px; color: #6D3B1A;">Periodo: ${escapeHtml(report.periodLabel)}</p>
      </div>

      <div style="padding: 16px; border-radius: 12px; background: ${isProfitPos ? '#f0fdf4' : '#fef2f2'}; border: 1px solid ${isProfitPos ? '#86efac' : '#fca5a5'}; text-align: center; margin-bottom: 16px;">
        <p style="margin: 0; font-size: 11px; font-weight: bold; text-transform: uppercase; color: ${isProfitPos ? '#166534' : '#991b1b'};">Utilidad Neta (Aprox)</p>
        <p style="margin: 6px 0 0 0; font-size: 28px; font-weight: 900; color: ${isProfitPos ? '#15803d' : '#b91c1c'};">${formatMoney(netProfit)}</p>
      </div>

      <div style="background: #f8fafc; padding: 14px 16px; border-radius: 12px; border: 1px solid #e2e8f0; font-size: 13px; color: #334155; line-height: 1.7;">
        <p style="margin: 2px 0;"><b>Ingresos Totales (Neto Real):</b> <span style="color: #15803d; font-weight: bold;">${formatMoney(report.totalIncome)}</span></p>
        <p style="margin: 2px 0;"><b>Ticket Promedio:</b> ${formatMoney(report.ticketPromedio)}</p>
        ${Number(td.total) > 0 ? `<p style="margin: 2px 0;"><b>Descuentos por Ticket (${td.count}):</b> <span style="color: #b91c1c;">${formatMoney(-td.total)}</span></p>` : ''}
        <p style="margin: 2px 0;"><b>Gastos Operativos (OPEX):</b> <span style="color: #b91c1c;">${formatMoney(report.totalOpex)}</span></p>
        <p style="margin: 2px 0;"><b>Mermas de Inventario (Kardex):</b> <span style="color: #b91c1c;">${formatMoney(report.totalMermas)}</span></p>
        <hr style="border: none; border-top: 1px solid #e2e8f0; margin: 10px 0;" />
        <p style="margin: 2px 0; font-size: 12px; color: #64748b;"><b>Archivado por:</b> ${escapeHtml(creatorName)} · ${formatMexicoDateTime(report.createdAt)}</p>
        ${report.notes ? `<p style="margin: 6px 0 0 0; font-size: 12px; color: #475569;"><b>Notas:</b> ${escapeHtml(report.notes)}</p>` : ''}
      </div>

      ${
        shareUrl
          ? `
        <div style="text-align: center; margin-top: 22px;">
          <a href="${escapeHtml(shareUrl)}" target="_blank" rel="noopener noreferrer" style="display: inline-block; padding: 13px 24px; background: #78350F; color: #ffffff; text-decoration: none; font-weight: bold; font-size: 13px; border-radius: 12px;">
            Ver Reporte Completo / Descargar PDF (Carta)
          </a>
        </div>
      `
          : ''
      }

      <p style="font-size: 11px; color: #94a3b8; text-align: center; margin-top: 20px;">
        Lya Pastelería &amp; Cafetería · Reporte Confidencial
      </p>
    </div>
  `;

  const response = await fetch('https://api.brevo.com/v3/smtp/email', {
    method: 'POST',
    headers: {
      accept: 'application/json',
      'api-key': process.env.BREVO_API_KEY,
      'content-type': 'application/json',
    },
    body: JSON.stringify({
      sender: { name: 'Inteligencia de Negocios 𝓛𝔂𝓪', email: 'poscafpastlya@gmail.com' },
      to: recipients,
      subject,
      htmlContent,
    }),
  });

  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}));
    console.error('🔴 Error enviando reporte guardado vía Brevo:', errorData);
    const err = new Error('Brevo rechazó el envío del correo. Verifica la configuración o el correo destino.');
    err.statusCode = 502;
    throw err;
  }

  return {
    sentCount: recipients.length,
    recipients: recipients.map((r) => r.email),
  };
};

/**
 * Renderiza la vista pública inmutable del Reporte Guardado + botón de Descarga PDF Carta vectorial.
 */
export const renderSavedReportHtml = (report) => {
  const snap = report.snapshot || {};
  const kpis = snap.kpis || {
    totalIncome: Number(report.totalIncome || 0),
    totalOpex: Number(report.totalOpex || 0),
    totalMermas: Number(report.totalMermas || 0),
    netProfit: Number(report.netProfit || 0),
    ticketPromedio: Number(report.ticketPromedio || 0),
  };
  const td = snap.ticketDiscounts || { total: 0, count: 0, posGrossTotal: 0, posNetTotal: 0 };
  const dailySales = Array.isArray(snap.dailySales) ? snap.dailySales : [];
  const dailyTotals = snap.dailyTotals || { cafeteria: 0, pasteleria: 0, global: 0 };
  const paymentMethods = Array.isArray(snap.paymentMethods) ? snap.paymentMethods : [];
  const productSales = Array.isArray(snap.productSales) ? snap.productSales : [];
  const pasteleriaSales = Array.isArray(snap.pasteleriaSales) ? snap.pasteleriaSales : [];
  const pasteleriaByType = Array.isArray(snap.pasteleriaByType) ? snap.pasteleriaByType : [];
  const expenseTransactions = Array.isArray(snap.expenseTransactions) ? snap.expenseTransactions : [];

  const createdStr = formatMexicoDateTime(report.createdAt);
  const creatorName = report.creator?.fullName || report.creator?.username || 'Administrador';
  const isProfitPos = Number(kpis.netProfit || 0) >= 0;

  const safePayload = {
    folio: report.folio,
    title: report.title,
    notes: report.notes || '',
    startDate: report.startDate,
    endDate: report.endDate,
    periodLabel: report.periodLabel,
    productFilter: report.productFilter || 'ALL',
    createdStr,
    creatorName,
    kpis,
    ticketDiscounts: td,
    dailySales,
    dailyTotals,
    paymentMethods,
    productSales,
    pasteleriaSales,
    pasteleriaByType,
    expenseTransactions,
  };

  const serializedPayload = JSON.stringify(safePayload).replace(/</g, '\\u003c');

  return `<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${escapeHtml(report.title)} - 𝓛𝔂𝓪</title>

  <link rel="icon" type="image/png" href="https://menu-lya.vercel.app/logo.jpeg" />
  <meta property="og:title" content="${escapeHtml(report.title)} - 𝓛𝔂𝓪" />
  <meta property="og:description" content="Reporte Financiero (${escapeHtml(report.periodLabel)}) · Utilidad Neta: ${formatMoney(kpis.netProfit)}" />
  <meta property="og:image" content="https://menu-lya.vercel.app/logo.jpeg" />
  <meta property="og:type" content="website" />

  <script src="https://cdn.tailwindcss.com"></script>
  <script>
    tailwind.config = { corePlugins: { preflight: true } }
  </script>
  <script src="https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js"></script>
  <script src="https://cdnjs.cloudflare.com/ajax/libs/jspdf-autotable/3.8.2/jspdf.plugin.autotable.min.js"></script>

  <style>
    @import url('https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700;800;900&display=swap');
    body {
      font-family: 'Plus Jakarta Sans', sans-serif;
      background-color: #f1f5f9;
      margin: 0;
      padding: 0;
    }
    @media print {
      .no-print { display: none !important; }
      body { background: #ffffff !important; padding: 0 !important; }
      #report-sheet { box-shadow: none !important; border: none !important; max-width: 100% !important; padding: 0 !important; }
    }
  </style>
</head>
<body class="text-slate-800 antialiased min-h-screen py-6 sm:py-10 px-3 sm:px-6 pb-28">

  <div id="report-sheet" class="w-full max-w-[820px] mx-auto bg-white rounded-3xl shadow-xl shadow-slate-300/40 border border-slate-200 p-5 sm:p-9 space-y-6">

    <!-- ENCABEZADO LYA -->
    <section class="rounded-2xl border p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4" style="background:#FAF6F0; border-color:#DEC6A7;">
      <div class="flex items-center gap-4">
        <img
          src="https://menu-lya.vercel.app/logo.jpeg"
          alt="LyA"
          class="w-16 h-16 rounded-full object-cover shrink-0 bg-white"
          style="border: 3px solid #78350F;"
        />
        <div>
          <p class="text-[11px] font-black uppercase tracking-wider" style="color:#78350F;">
            LYA PASTELERÍA &amp; CAFETERÍA
          </p>
          <h1 class="text-xl sm:text-2xl font-black tracking-tight leading-tight" style="color:#3E2723;">
            ${escapeHtml(report.title)}
          </h1>
          <p class="text-xs font-semibold mt-1" style="color:#6D3B1A;">
            Periodo: ${escapeHtml(report.periodLabel)}
          </p>
        </div>
      </div>

      <div class="text-left sm:text-right text-xs text-slate-500 shrink-0">
        <p class="font-bold text-slate-700">Guardado por: ${escapeHtml(creatorName)}</p>
        <p>Emitido: ${escapeHtml(createdStr)}</p>
      </div>
    </section>

    ${
      report.notes
        ? `<section class="rounded-2xl bg-slate-50 border border-slate-200 px-4 py-3 text-xs text-slate-700">
            <span class="font-black uppercase tracking-wider text-[10px] text-slate-400 block mb-1">Notas del Cierre</span>
            <p class="font-medium leading-relaxed break-words">${escapeHtml(report.notes)}</p>
          </section>`
        : ''
    }

    <!-- TABLA 1: RESUMEN FINANCIERO -->
    <section class="space-y-2">
      <h2 class="text-sm font-black" style="color:#3E2723;">Resumen Financiero del Periodo</h2>
      <div class="overflow-x-auto">
        <table class="w-full text-left border-collapse text-xs border border-slate-200">
          <thead>
            <tr class="text-white font-bold" style="background:#78350F;">
              <th class="px-4 py-2.5 border-r border-white/25">Métrica Financiera</th>
              <th class="px-4 py-2.5 text-right w-40">Monto ($)</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-slate-200">
            <tr class="bg-white">
              <td class="px-4 py-2.5 border-r border-slate-200 font-bold text-slate-900">Ingresos Totales (Neto Real)</td>
              <td class="px-4 py-2.5 text-right font-bold text-emerald-700 tabular-nums">${formatMoney(kpis.totalIncome)}</td>
            </tr>
            <tr class="bg-slate-50">
              <td class="px-4 py-2.5 border-r border-slate-200 font-bold text-slate-900">Ticket Promedio</td>
              <td class="px-4 py-2.5 text-right font-bold text-slate-900 tabular-nums">${formatMoney(kpis.ticketPromedio)}</td>
            </tr>
            ${
              Number(td.total) > 0
                ? `<tr class="bg-white">
                    <td class="px-4 py-2.5 border-r border-slate-200 font-bold text-slate-900">Descuentos por Ticket Aplicados (${td.count})</td>
                    <td class="px-4 py-2.5 text-right font-bold text-red-700 tabular-nums">${formatMoney(-td.total)}</td>
                  </tr>`
                : ''
            }
            <tr class="bg-white">
              <td class="px-4 py-2.5 border-r border-slate-200 font-bold text-slate-900">Gastos Operativos (OPEX)</td>
              <td class="px-4 py-2.5 text-right font-bold text-red-700 tabular-nums">${formatMoney(kpis.totalOpex)}</td>
            </tr>
            <tr class="bg-slate-50">
              <td class="px-4 py-2.5 border-r border-slate-200 font-bold text-slate-900">Mermas de Inventario (Kardex)</td>
              <td class="px-4 py-2.5 text-right font-bold text-red-700 tabular-nums">${formatMoney(kpis.totalMermas)}</td>
            </tr>
            <tr class="${isProfitPos ? 'bg-emerald-50 text-emerald-800' : 'bg-red-50 text-red-800'} font-black">
              <td class="px-4 py-2.5 border-r border-slate-200">Utilidad Neta (Aprox)</td>
              <td class="px-4 py-2.5 text-right tabular-nums">${formatMoney(kpis.netProfit)}</td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>

    ${
      dailySales.length > 0
        ? `
    <!-- TABLA 2: INGRESOS DIARIOS -->
    <section class="space-y-2">
      <h2 class="text-sm font-black" style="color:#3E2723;">Desglose Diario de Ingresos</h2>
      <div class="overflow-x-auto">
        <table class="w-full text-left border-collapse text-xs border border-slate-200">
          <thead>
            <tr class="text-white font-bold" style="background:#10B981;">
              <th class="px-4 py-2.5 border-r border-white/30">Fecha</th>
              <th class="px-4 py-2.5 text-right border-r border-white/30">Cafetería ($)</th>
              <th class="px-4 py-2.5 text-right border-r border-white/30">Pastelería ($)</th>
              <th class="px-4 py-2.5 text-right">Total del Día ($)</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-slate-200">
            ${dailySales
              .map(
                (d, i) => `
            <tr class="${i % 2 === 0 ? 'bg-white' : 'bg-slate-50'}">
              <td class="px-4 py-2 border-r border-slate-200 font-bold text-slate-900">${escapeHtml(d.name)}</td>
              <td class="px-4 py-2 text-right border-r border-slate-200 tabular-nums">${formatMoney(d.Cafetería)}</td>
              <td class="px-4 py-2 text-right border-r border-slate-200 tabular-nums">${formatMoney(d.Pastelería)}</td>
              <td class="px-4 py-2 text-right font-bold text-emerald-700 tabular-nums">${formatMoney(d.Total)}</td>
            </tr>`
              )
              .join('')}
            <tr class="bg-slate-100 font-black text-slate-900">
              <td class="px-4 py-2.5 border-r border-slate-200">TOTAL PERIODO</td>
              <td class="px-4 py-2.5 text-right border-r border-slate-200 tabular-nums">${formatMoney(dailyTotals.cafeteria)}</td>
              <td class="px-4 py-2.5 text-right border-r border-slate-200 tabular-nums">${formatMoney(dailyTotals.pasteleria)}</td>
              <td class="px-4 py-2.5 text-right text-emerald-700 tabular-nums">${formatMoney(dailyTotals.global)}</td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>`
        : ''
    }

    ${
      paymentMethods.length > 0
        ? `
    <!-- TABLA 3: MÉTODOS DE PAGO -->
    <section class="space-y-2">
      <h2 class="text-sm font-black" style="color:#3E2723;">Ingresos por Método de Pago</h2>
      <div class="overflow-x-auto">
        <table class="w-full text-left border-collapse text-xs border border-slate-200">
          <thead>
            <tr class="text-white font-bold" style="background:#3B82F6;">
              <th class="px-4 py-2.5 border-r border-white/30">Método de Pago</th>
              <th class="px-4 py-2.5 text-right w-44">Total Recaudado ($)</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-slate-200">
            ${paymentMethods
              .map(
                (p, i) => `
            <tr class="${i % 2 === 0 ? 'bg-white' : 'bg-slate-50'}">
              <td class="px-4 py-2 border-r border-slate-200 font-bold text-slate-900">${escapeHtml(p.name)}</td>
              <td class="px-4 py-2 text-right font-bold text-blue-700 tabular-nums">${formatMoney(p.value)}</td>
            </tr>`
              )
              .join('')}
          </tbody>
        </table>
      </div>
    </section>`
        : ''
    }

    ${
      productSales.length > 0
        ? `
    <!-- TABLA 4: CAFETERÍA -->
    <section class="space-y-2">
      <h2 class="text-sm font-black" style="color:#3E2723;">Rendimiento Cafetería (${productSales.length})</h2>
      <div class="overflow-x-auto">
        <table class="w-full text-left border-collapse text-xs border border-slate-200">
          <thead>
            <tr class="text-white font-bold" style="background:#4A2B29;">
              <th class="px-4 py-2.5 border-r border-white/25">Producto</th>
              <th class="px-3 py-2.5 text-center border-r border-white/25">Depto</th>
              <th class="px-3 py-2.5 text-right border-r border-white/25">Unidades</th>
              <th class="px-4 py-2.5 text-right">Ingreso Bruto ($)</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-slate-200">
            ${productSales
              .map(
                (p, i) => `
            <tr class="${i % 2 === 0 ? 'bg-white' : 'bg-slate-50'}">
              <td class="px-4 py-2 border-r border-slate-200 font-bold text-slate-900">${escapeHtml(p.name)}</td>
              <td class="px-3 py-2 text-center border-r border-slate-200 text-slate-500">${escapeHtml(p.departamento)}</td>
              <td class="px-3 py-2 text-right border-r border-slate-200 font-bold text-slate-900">${p.cantidad}</td>
              <td class="px-4 py-2 text-right font-bold text-emerald-700 tabular-nums">${formatMoney(p.ingreso)}</td>
            </tr>`
              )
              .join('')}
          </tbody>
        </table>
      </div>
    </section>`
        : ''
    }

    ${
      pasteleriaSales.length > 0
        ? `
    <!-- TABLA 5: PASTELERÍA -->
    <section class="space-y-2">
      <h2 class="text-sm font-black" style="color:#3E2723;">Rendimiento Pastelería (${pasteleriaSales.length})</h2>
      <div class="overflow-x-auto">
        <table class="w-full text-left border-collapse text-xs border border-slate-200">
          <thead>
            <tr class="text-white font-bold" style="background:#8B5CF6;">
              <th class="px-4 py-2.5 border-r border-white/30">Categoría</th>
              <th class="px-3 py-2.5 text-center border-r border-white/30">Depto</th>
              <th class="px-3 py-2.5 text-right border-r border-white/30">Entregados</th>
              <th class="px-4 py-2.5 text-right">Ingreso ($)</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-slate-200">
            ${pasteleriaSales
              .map(
                (p, i) => `
            <tr class="${i % 2 === 0 ? 'bg-white' : 'bg-slate-50'}">
              <td class="px-4 py-2 border-r border-slate-200 font-bold text-slate-900">${escapeHtml(p.name)}</td>
              <td class="px-3 py-2 text-center border-r border-slate-200 text-slate-500">${escapeHtml(p.departamento)}</td>
              <td class="px-3 py-2 text-right border-r border-slate-200 font-bold text-slate-900">${p.cantidad}</td>
              <td class="px-4 py-2 text-right font-bold text-emerald-700 tabular-nums">${formatMoney(p.ingreso)}</td>
            </tr>`
              )
              .join('')}
          </tbody>
        </table>
      </div>
    </section>`
        : ''
    }

    ${
      expenseTransactions.length > 0
        ? `
    <!-- TABLA 6: GASTOS OPERATIVOS -->
    <section class="space-y-2">
      <h2 class="text-sm font-black" style="color:#3E2723;">Desglose de Gastos Operativos (OPEX)</h2>
      <div class="overflow-x-auto">
        <table class="w-full text-left border-collapse text-xs border border-slate-200">
          <thead>
            <tr class="text-white font-bold" style="background:#EF4444;">
              <th class="px-3 py-2.5 border-r border-white/30">Fecha</th>
              <th class="px-3 py-2.5 border-r border-white/30">Categoría</th>
              <th class="px-3 py-2.5 border-r border-white/30">Concepto / Descripción</th>
              <th class="px-4 py-2.5 text-right">Monto ($)</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-slate-200">
            ${expenseTransactions
              .map((g, i) => {
                const safeCat = g.category ? String(g.category).toUpperCase() : 'NONE';
                return `
            <tr class="${i % 2 === 0 ? 'bg-white' : 'bg-slate-50'}">
              <td class="px-3 py-2 border-r border-slate-200 font-bold text-slate-900 whitespace-nowrap">${escapeHtml(g.date)}</td>
              <td class="px-3 py-2 border-r border-slate-200 font-bold text-slate-700">${escapeHtml(OPEX_TRANSLATIONS[safeCat] || g.category)}</td>
              <td class="px-3 py-2 border-r border-slate-200">${escapeHtml(g.description)}</td>
              <td class="px-4 py-2 text-right font-bold text-red-700 tabular-nums whitespace-nowrap">${formatMoney(g.amount)}</td>
            </tr>`;
              })
              .join('')}
            <tr class="bg-red-100 text-red-800 font-black">
              <td colspan="3" class="px-4 py-2.5 border-r border-red-200">TOTAL GASTOS</td>
              <td class="px-4 py-2.5 text-right tabular-nums">${formatMoney(expenseTransactions.reduce((a, c) => a + (Number(c.amount) || 0), 0))}</td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>`
        : ''
    }

    <footer class="pt-3 border-t border-slate-200 flex items-center justify-between text-[11px] text-slate-500">
      <span>Lya Pastelería &amp; Cafetería · Reporte Confidencial</span>
      <span>Archivo Inmutable</span>
    </footer>
  </div>

  <!-- BOTÓN FLOTANTE DE DESCARGA PDF VECTORIAL -->
  <div class="fixed bottom-5 left-0 right-0 flex justify-center px-4 no-print z-50">
    <div class="w-full max-w-md flex gap-2.5">
      <button
        id="btn-descargar"
        onclick="descargarPDFReporte()"
        class="flex-1 text-white font-black py-4 px-5 rounded-2xl shadow-xl active:scale-95 transition-all flex items-center justify-center gap-2 text-xs sm:text-sm uppercase tracking-wider"
        style="background:#78350F;"
      >
        📥 Descargar Reporte PDF (Carta)
      </button>
    </div>
  </div>

  <script>
    const REPORT_DATA = ${serializedPayload};
    const OPEX_MAP = ${JSON.stringify(OPEX_TRANSLATIONS)};
    const TXT = {
      strong: [15, 23, 42],
      main: [30, 41, 59],
      muted: [100, 116, 139],
      emerald: [21, 128, 61],
      blue: [29, 78, 216],
      red: [185, 28, 28],
      amber: [180, 83, 9]
    };

    function fmtMoney(val) {
      const num = Number(val) || 0;
      const abs = Math.abs(num).toLocaleString('es-MX', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
      return num < 0 ? '-$' + abs : '$' + abs;
    }

    function buildHead(fillColor, lineColor) {
      return {
        fillColor: fillColor,
        textColor: [255, 255, 255],
        fontStyle: 'bold',
        fontSize: 8.5,
        cellPadding: { top: 2.8, right: 3.5, bottom: 2.8, left: 3.5 },
        lineColor: lineColor,
        lineWidth: 0.2
      };
    }

    function loadCircularLogo(url) {
      return new Promise((resolve) => {
        const img = new Image();
        img.crossOrigin = 'anonymous';
        img.onload = () => {
          try {
            const size = 240;
            const c = document.createElement('canvas');
            c.width = size;
            c.height = size;
            const ctx = c.getContext('2d');
            ctx.save();
            ctx.beginPath();
            ctx.arc(size / 2, size / 2, size / 2 - 6, 0, Math.PI * 2);
            ctx.closePath();
            ctx.clip();
            const scale = Math.max(size / img.width, size / img.height);
            const w = img.width * scale;
            const h = img.height * scale;
            ctx.drawImage(img, (size - w) / 2, (size - h) / 2, w, h);
            ctx.restore();
            ctx.beginPath();
            ctx.arc(size / 2, size / 2, size / 2 - 6, 0, Math.PI * 2);
            ctx.lineWidth = 8;
            ctx.strokeStyle = '#78350F';
            ctx.stroke();
            resolve(c.toDataURL('image/png'));
          } catch {
            resolve(null);
          }
        };
        img.onerror = () => resolve(null);
        img.src = url;
      });
    }

    async function descargarPDFReporte() {
      const btn = document.getElementById('btn-descargar');
      const originalText = btn.innerHTML;
      btn.innerHTML = '⏳ Generando PDF Carta...';
      btn.style.opacity = '0.7';
      btn.style.pointerEvents = 'none';

      try {
        const r = REPORT_DATA;
        const logo = await loadCircularLogo('https://menu-lya.vercel.app/logo.jpeg');
        const { jsPDF } = window.jspdf;
        const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'letter' });

        const pageW = doc.internal.pageSize.getWidth();
        const pageH = doc.internal.pageSize.getHeight();
        const marginX = 14;
        const baseStyles = {
          theme: 'grid',
          styles: {
            fontSize: 8.5,
            cellPadding: { top: 2.5, right: 3.5, bottom: 2.5, left: 3.5 },
            lineColor: [226, 232, 240],
            lineWidth: 0.25,
            textColor: TXT.main,
            valign: 'middle',
            overflow: 'linebreak'
          },
          alternateRowStyles: { fillColor: [248, 250, 252] }
        };

        // Encabezado
        doc.setFillColor(250, 246, 240);
        doc.setDrawColor(222, 198, 167);
        doc.setLineWidth(0.35);
        doc.roundedRect(marginX, 11, pageW - marginX * 2, 24, 3.5, 3.5, 'FD');

        if (logo) doc.addImage(logo, 'PNG', marginX + 4, 14, 18, 18);

        const headerTextX = marginX + (logo ? 26 : 5);
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(8);
        doc.setTextColor(120, 53, 15);
        doc.text('LYA PASTELERÍA & CAFETERÍA', headerTextX, 18.5);

        doc.setFontSize(14.5);
        doc.setTextColor(62, 39, 35);
        doc.text(r.title || 'Reporte de Inteligencia de Negocios', headerTextX, 25);

        doc.setFont('helvetica', 'normal');
        doc.setFontSize(8.4);
        doc.setTextColor(109, 59, 26);
        doc.text('Periodo: ' + r.periodLabel, headerTextX, 30.8);

        doc.setFontSize(7.8);
        doc.setTextColor(120, 113, 108);
        doc.text('Emitido: ' + r.createdStr, pageW - marginX - 4, 30.8, { align: 'right' });

        const ensureSpace = (y, needed) => {
          if (y + needed > pageH - 18) {
            doc.addPage('letter', 'portrait');
            return 18;
          }
          return y;
        };

        const drawTitle = (title, y) => {
          doc.setFont('helvetica', 'bold');
          doc.setFontSize(11);
          doc.setTextColor(45, 24, 16);
          doc.text(title, marginX, y);
          return y + 3.5;
        };

        let cursorY = 42;

        // Notas si existen
        if (r.notes) {
          doc.autoTable({
            ...baseStyles,
            startY: cursorY,
            margin: { left: marginX, right: marginX },
            head: [['Notas del Cierre']],
            body: [[r.notes]],
            headStyles: buildHead([74, 43, 41], [130, 96, 93])
          });
          cursorY = doc.lastAutoTable.finalY + 8;
        }

        // 1. KPIs
        cursorY = drawTitle('Resumen Financiero del Periodo', cursorY);
        const kpiMeta = [
          { label: 'Ingresos Totales (Neto Real)', val: fmtMoney(r.kpis.totalIncome), kind: 'income' },
          { label: 'Ticket Promedio', val: fmtMoney(r.kpis.ticketPromedio), kind: 'neutral' }
        ];
        if (Number(r.ticketDiscounts?.total || 0) > 0) {
          kpiMeta.push({ label: 'Descuentos por Ticket Aplicados (' + r.ticketDiscounts.count + ')', val: fmtMoney(-r.ticketDiscounts.total), kind: 'expense' });
        }
        kpiMeta.push(
          { label: 'Gastos Operativos (OPEX)', val: fmtMoney(r.kpis.totalOpex), kind: 'expense' },
          { label: 'Mermas de Inventario (Kardex)', val: fmtMoney(r.kpis.totalMermas), kind: 'expense' },
          { label: 'Utilidad Neta (Aprox)', val: fmtMoney(r.kpis.netProfit), kind: Number(r.kpis.netProfit) >= 0 ? 'profit_pos' : 'profit_neg' }
        );

        doc.autoTable({
          ...baseStyles,
          startY: cursorY,
          margin: { left: marginX, right: marginX },
          head: [['Métrica Financiera', 'Monto ($)']],
          body: kpiMeta.map((x) => [x.label, x.val]),
          headStyles: buildHead([120, 53, 15], [160, 100, 62]),
          columnStyles: {
            0: { cellWidth: 'auto', fontStyle: 'bold', textColor: TXT.strong },
            1: { cellWidth: 48, fontStyle: 'bold', textColor: TXT.strong }
          },
          didParseCell: (data) => {
            if (data.column.index === 1) data.cell.styles.halign = 'right';
            if (data.section !== 'body') return;
            const kind = kpiMeta[data.row.index]?.kind;
            if (kind === 'income' && data.column.index === 1) data.cell.styles.textColor = TXT.emerald;
            else if (kind === 'expense' && data.column.index === 1) data.cell.styles.textColor = TXT.red;
            else if (kind === 'profit_pos') {
              data.cell.styles.fillColor = [240, 253, 244];
              data.cell.styles.textColor = TXT.emerald;
            } else if (kind === 'profit_neg') {
              data.cell.styles.fillColor = [254, 242, 242];
              data.cell.styles.textColor = TXT.red;
            }
          }
        });
        cursorY = doc.lastAutoTable.finalY + 9;

        // 2. Ingresos Diarios
        if (r.dailySales.length > 0) {
          cursorY = ensureSpace(cursorY, 36);
          cursorY = drawTitle('Desglose Diario de Ingresos', cursorY);
          doc.autoTable({
            ...baseStyles,
            startY: cursorY,
            margin: { left: marginX, right: marginX },
            head: [['Fecha', 'Cafetería ($)', 'Pastelería ($)', 'Total del Día ($)']],
            body: r.dailySales.map((d) => [d.name, fmtMoney(d.Cafetería), fmtMoney(d.Pastelería), fmtMoney(d.Total)]),
            foot: [['TOTAL PERIODO', fmtMoney(r.dailyTotals.cafeteria), fmtMoney(r.dailyTotals.pasteleria), fmtMoney(r.dailyTotals.global)]],
            headStyles: buildHead([16, 185, 129], [110, 231, 183]),
            footStyles: { fillColor: [241, 245, 249], textColor: TXT.strong, fontStyle: 'bold', fontSize: 8.5, lineColor: [203, 213, 225], lineWidth: 0.25 },
            columnStyles: {
              0: { cellWidth: 44, fontStyle: 'bold', textColor: TXT.strong },
              1: { cellWidth: 48 },
              2: { cellWidth: 48 },
              3: { cellWidth: 'auto', fontStyle: 'bold', textColor: TXT.emerald }
            },
            showFoot: 'lastPage',
            didParseCell: (data) => {
              if ([1, 2, 3].includes(data.column.index)) data.cell.styles.halign = 'right';
              if (data.section === 'foot' && data.column.index === 3) data.cell.styles.textColor = TXT.emerald;
            }
          });
          cursorY = doc.lastAutoTable.finalY + 9;
        }

        // 3. Métodos de Pago
        if (r.paymentMethods.length > 0) {
          cursorY = ensureSpace(cursorY, 32);
          cursorY = drawTitle('Ingresos por Método de Pago', cursorY);
          doc.autoTable({
            ...baseStyles,
            startY: cursorY,
            margin: { left: marginX, right: marginX },
            head: [['Método de Pago', 'Total Recaudado ($)']],
            body: r.paymentMethods.map((p) => [p.name, fmtMoney(p.value)]),
            headStyles: buildHead([59, 130, 246], [147, 197, 253]),
            columnStyles: {
              0: { cellWidth: 'auto', fontStyle: 'bold', textColor: TXT.strong },
              1: { cellWidth: 52, fontStyle: 'bold', textColor: TXT.blue }
            },
            didParseCell: (data) => {
              if (data.column.index === 1) data.cell.styles.halign = 'right';
            }
          });
          cursorY = doc.lastAutoTable.finalY + 9;
        }

        // 4. Cafetería
        if (r.productSales.length > 0) {
          cursorY = ensureSpace(cursorY, 38);
          cursorY = drawTitle('Rendimiento Cafetería', cursorY);
          doc.autoTable({
            ...baseStyles,
            startY: cursorY,
            margin: { left: marginX, right: marginX },
            head: [['Producto', 'Depto', 'Unidades', 'Ingreso Bruto ($)']],
            body: r.productSales.map((p) => [p.name, p.departamento, String(p.cantidad), fmtMoney(p.ingreso)]),
            headStyles: buildHead([74, 43, 41], [130, 96, 93]),
            columnStyles: {
              0: { cellWidth: 'auto', fontStyle: 'bold', textColor: TXT.strong },
              1: { cellWidth: 40, textColor: TXT.muted },
              2: { cellWidth: 24, fontStyle: 'bold', textColor: TXT.strong },
              3: { cellWidth: 36, fontStyle: 'bold', textColor: TXT.emerald }
            },
            didParseCell: (data) => {
              if (data.column.index === 1) data.cell.styles.halign = 'center';
              if (data.column.index === 2 || data.column.index === 3) data.cell.styles.halign = 'right';
            }
          });
          cursorY = doc.lastAutoTable.finalY + 7;

          if (Number(r.ticketDiscounts?.total || 0) > 0) {
            cursorY = ensureSpace(cursorY, 30);
            doc.autoTable({
              ...baseStyles,
              startY: cursorY,
              margin: { left: marginX, right: marginX },
              head: [['Conciliación Menú POS (Periodo Completo)', 'Monto ($)']],
              body: [
                ['Venta Bruta de Productos', fmtMoney(r.ticketDiscounts.posGrossTotal)],
                ['Descuentos por Ticket (' + r.ticketDiscounts.count + ')', fmtMoney(-r.ticketDiscounts.total)],
                ['Ingreso Neto Real (Menú POS)', fmtMoney(r.ticketDiscounts.posNetTotal)]
              ],
              headStyles: buildHead([244, 63, 94], [253, 164, 175]),
              columnStyles: {
                0: { cellWidth: 'auto', fontStyle: 'bold', textColor: TXT.strong },
                1: { cellWidth: 48, fontStyle: 'bold', textColor: TXT.strong }
              },
              didParseCell: (data) => {
                if (data.column.index === 1) data.cell.styles.halign = 'right';
                if (data.section === 'body' && data.row.index === 1 && data.column.index === 1) data.cell.styles.textColor = TXT.red;
                if (data.section === 'body' && data.row.index === 2) {
                  data.cell.styles.fillColor = [240, 253, 244];
                  data.cell.styles.textColor = TXT.emerald;
                }
              }
            });
            cursorY = doc.lastAutoTable.finalY + 9;
          }
        }

        // 5. Pastelería
        if (r.pasteleriaSales.length > 0) {
          cursorY = ensureSpace(cursorY, 38);
          cursorY = drawTitle('Rendimiento Pastelería', cursorY);
          doc.autoTable({
            ...baseStyles,
            startY: cursorY,
            margin: { left: marginX, right: marginX },
            head: [['Categoría', 'Depto', 'Entregados', 'Ingreso ($)']],
            body: r.pasteleriaSales.map((p) => [p.name, p.departamento, String(p.cantidad), fmtMoney(p.ingreso)]),
            headStyles: buildHead([139, 92, 246], [196, 181, 253]),
            columnStyles: {
              0: { cellWidth: 'auto', fontStyle: 'bold', textColor: TXT.strong },
              1: { cellWidth: 46, textColor: TXT.muted },
              2: { cellWidth: 26, fontStyle: 'bold', textColor: TXT.strong },
              3: { cellWidth: 36, fontStyle: 'bold', textColor: TXT.emerald }
            },
            didParseCell: (data) => {
              if (data.column.index === 1) data.cell.styles.halign = 'center';
              if (data.column.index === 2 || data.column.index === 3) data.cell.styles.halign = 'right';
            }
          });
          cursorY = doc.lastAutoTable.finalY + 7;

          if (r.pasteleriaByType.length > 0) {
            cursorY = ensureSpace(cursorY, 26);
            doc.autoTable({
              ...baseStyles,
              startY: cursorY,
              margin: { left: marginX, right: marginX },
              head: [['Pastelería por Origen (Entregados)', 'Piezas', 'Ingreso ($)']],
              body: r.pasteleriaByType.map((t) => [t.tipo, String(t.cantidad), fmtMoney(t.ingreso)]),
              headStyles: buildHead([217, 119, 6], [252, 211, 77]),
              columnStyles: {
                0: { cellWidth: 'auto', fontStyle: 'bold', textColor: TXT.strong },
                1: { cellWidth: 26, fontStyle: 'bold', textColor: TXT.strong },
                2: { cellWidth: 40, fontStyle: 'bold', textColor: TXT.amber }
              },
              didParseCell: (data) => {
                if (data.column.index === 1 || data.column.index === 2) data.cell.styles.halign = 'right';
              }
            });
            cursorY = doc.lastAutoTable.finalY + 9;
          }
        }

        // 6. Gastos Operativos
        if (r.expenseTransactions.length > 0) {
          cursorY = ensureSpace(cursorY, 38);
          cursorY = drawTitle('Desglose de Gastos Operativos (OPEX)', cursorY);
          const totalOpexSum = r.expenseTransactions.reduce((a, c) => a + (Number(c.amount) || 0), 0);
          doc.autoTable({
            ...baseStyles,
            startY: cursorY,
            margin: { left: marginX, right: marginX },
            head: [['Fecha', 'Categoría', 'Concepto / Descripción', 'Monto ($)']],
            body: r.expenseTransactions.map((g) => {
              const safeCat = g.category ? String(g.category).toUpperCase() : 'NONE';
              return [g.date, OPEX_MAP[safeCat] || g.category, g.description, fmtMoney(g.amount)];
            }),
            foot: [['TOTAL GASTOS', '', '', fmtMoney(totalOpexSum)]],
            headStyles: buildHead([239, 68, 68], [252, 165, 165]),
            footStyles: { fillColor: [254, 226, 226], textColor: TXT.red, fontStyle: 'bold', fontSize: 8.5, lineColor: [252, 165, 165], lineWidth: 0.25 },
            columnStyles: {
              0: { cellWidth: 28, fontStyle: 'bold', textColor: TXT.strong },
              1: { cellWidth: 42, fontStyle: 'bold', textColor: TXT.main },
              2: { cellWidth: 'auto' },
              3: { cellWidth: 32, fontStyle: 'bold', textColor: TXT.red }
            },
            showFoot: 'lastPage',
            didParseCell: (data) => {
              if (data.column.index === 3) data.cell.styles.halign = 'right';
            }
          });
        }

        // Pie de página minimalista
        const totalPages = doc.internal.getNumberOfPages();
        for (let i = 1; i <= totalPages; i++) {
          doc.setPage(i);
          doc.setDrawColor(226, 232, 240);
          doc.setLineWidth(0.25);
          doc.line(marginX, pageH - 12.5, pageW - marginX, pageH - 12.5);
          doc.setFont('helvetica', 'normal');
          doc.setFontSize(8);
          doc.setTextColor(...TXT.muted);
          doc.text('Lya Pastelería & Cafetería · Reporte Confidencial', marginX, pageH - 7.8);
          doc.text('Página ' + i + ' de ' + totalPages, pageW - marginX, pageH - 7.8, { align: 'right' });
        }

        const safeFile = String(r.title || r.folio).replace(/[^a-zA-Z0-9_-]+/g, '_').slice(0, 48);
        doc.save('Reporte_LyA_' + safeFile + '.pdf');
      } catch (err) {
        console.error('Error generando PDF del reporte guardado:', err);
        alert('Hubo un error al generar el reporte PDF.');
      } finally {
        btn.innerHTML = originalText;
        btn.style.opacity = '1';
        btn.style.pointerEvents = 'auto';
      }
    }
  </script>
</body>
</html>`;
};