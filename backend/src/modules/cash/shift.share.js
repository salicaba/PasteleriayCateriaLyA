// backend/src/modules/cash/shift.share.js
import crypto from 'crypto';
import { Op } from 'sequelize';
import User from '../users/User.model.js';

const MEXICO_TZ = 'America/Mexico_City';

const getShareSecret = () =>
  process.env.SHIFT_SHARE_SECRET ||
  process.env.JWT_SECRET ||
  'lya_pos_shift_share_fallback_secret';

export const signShiftShare = (shiftId) => {
  if (!shiftId) return '';
  return crypto
    .createHmac('sha256', getShareSecret())
    .update(`shift-share:${String(shiftId)}`)
    .digest('hex')
    .slice(0, 24);
};

export const verifyShiftShare = (shiftId, providedSig) => {
  if (!shiftId || !providedSig) return false;
  const expected = signShiftShare(shiftId);
  const a = Buffer.from(String(expected), 'utf8');
  const b = Buffer.from(String(providedSig).trim(), 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
};

export const buildPublicShiftShareUrl = (req, shiftId) => {
  const sig = signShiftShare(shiftId);
  const configuredBase = (process.env.BACKEND_PUBLIC_URL || '').trim().replace(/\/+$/, '');
  if (configuredBase) {
    return `${configuredBase}/api/cash/shifts/${shiftId}/share?sig=${sig}`;
  }
  const proto = (req.get('x-forwarded-proto') || req.protocol || 'https').split(',')[0].trim();
  const host = req.get('host');
  return `${proto}://${host}/api/cash/shifts/${shiftId}/share?sig=${sig}`;
};

const escapeHtml = (value = '') =>
  String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

const formatMXN = (amount) =>
  new Intl.NumberFormat('es-MX', {
    style: 'currency',
    currency: 'MXN',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Number(amount || 0));

const formatMexicoDateTime = (dateInput) => {
  if (!dateInput) return '—';
  const d = new Date(dateInput);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString('es-MX', {
    timeZone: MEXICO_TZ,
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });
};

const formatEmittedTimestamp = (date = new Date()) => {
  const fecha = date.toLocaleDateString('es-MX', {
    timeZone: MEXICO_TZ,
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
  const hora = date.toLocaleTimeString('en-US', {
    timeZone: MEXICO_TZ,
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });
  return `${fecha} · ${hora}`;
};

const getDiffSummary = (difference) => {
  const cents = Math.round((Number(difference) || 0) * 100);
  const absText = formatMXN(Math.abs(cents) / 100);

  if (cents === 0) {
    return {
      status: 'BALANCED',
      label: 'CUADRADO',
      signedText: '$0.00',
      badgeBg: '#dcfce7',
      badgeText: '#166534',
      borderColor: '#86efac',
      cardBg: '#f0fdf4',
      desc: 'El efectivo físico coincide exactamente con el esperado por el sistema.',
    };
  }
  if (cents < 0) {
    return {
      status: 'SHORTAGE',
      label: 'FALTANTE',
      signedText: `-${absText}`,
      badgeBg: '#fee2e2',
      badgeText: '#991b1b',
      borderColor: '#fca5a5',
      cardBg: '#fef2f2',
      desc: 'Faltó efectivo en cajón respecto al monto esperado por el sistema.',
    };
  }
  return {
    status: 'SURPLUS',
    label: 'SOBRANTE',
    signedText: `+${absText}`,
    badgeBg: '#fef3c7',
    badgeText: '#92400e',
    borderColor: '#fcd34d',
    cardBg: '#fffbeb',
    desc: 'Sobró efectivo en cajón respecto al monto esperado por el sistema.',
  };
};

export const sendShiftClosedEmailToAdmins = async (shift, shareUrl) => {
  if (!process.env.BREVO_API_KEY) {
    console.warn('⚠️ No se encontró BREVO_API_KEY. Correo automático de corte omitido.');
    return;
  }

  try {
    const admins = await User.findAll({
      where: {
        role: 'Administrador',
        isActive: true,
        email: { [Op.and]: [{ [Op.ne]: null }, { [Op.ne]: '' }] },
      },
      attributes: ['email', 'fullName'],
    });

    const recipients = admins
      .map((a) => ({ email: String(a.email || '').trim(), name: a.fullName || 'Administrador' }))
      .filter((r) => r.email.includes('@'));

    if (recipients.length === 0) return;

    const diff = getDiffSummary(shift.difference);
    const opener = shift.opener?.fullName || shift.opener?.username || 'N/A';
    const closer = shift.closer?.fullName || shift.closer?.username || 'N/A';
    const participants = Array.isArray(shift.auditSnapshot?.byUser)
      ? shift.auditSnapshot.byUser
      : [];

    const participantsHtml =
      participants.length > 0
        ? `
          <div style="margin-top: 16px; padding: 12px 14px; background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 10px;">
            <p style="margin: 0 0 8px 0; font-size: 11px; font-weight: bold; text-transform: uppercase; color: #64748b;">Participación en cobros</p>
            ${participants
              .map(
                (p) =>
                  `<p style="margin: 4px 0; font-size: 13px; color: #334155;"><b>${escapeHtml(p.fullName)}</b>: ${p.operationsCount} cobro(s) · Efec: ${formatMXN(p.cashNet)} · Transf: ${formatMXN(p.transfers)}</p>`
              )
              .join('')}
          </div>
        `
        : '';

    const notesHtml = shift.closingNotes
      ? `<p style="margin: 14px 0 0 0; font-size: 13px; color: #475569; background: #f8fafc; padding: 10px 12px; border-radius: 8px; border: 1px solid #e2e8f0;"><b>Observaciones:</b> ${escapeHtml(shift.closingNotes)}</p>`
      : '';

    const subject = `Corte de Caja ${shift.folio} · ${diff.label} (${diff.signedText}) — 𝓛𝔂𝓪`;

    const htmlContent = `
      <div style="font-family: Arial, sans-serif; max-width: 540px; margin: 0 auto; padding: 22px; border: 1px solid #e2e8f0; border-radius: 16px; background: #ffffff;">
        <div style="text-align: center; margin-bottom: 16px;">
          <h2 style="margin: 0; color: #3E2723; font-size: 22px;">Corte de Caja · <span style="font-family: serif; font-style: italic;">𝓛𝔂𝓪</span></h2>
          <p style="margin: 4px 0 0 0; font-size: 12px; color: #64748b;">Reporte automático e inmutable enviado directamente desde el servidor</p>
        </div>

        <div style="padding: 14px 16px; border-radius: 12px; background: ${diff.cardBg}; border: 1px solid ${diff.borderColor}; text-align: center; margin-bottom: 16px;">
          <span style="display: inline-block; padding: 4px 10px; border-radius: 999px; background: ${diff.badgeBg}; color: ${diff.badgeText}; font-size: 11px; font-weight: bold;">${diff.label}</span>
          <p style="margin: 8px 0 2px 0; font-size: 28px; font-weight: 900; color: ${diff.badgeText};">${diff.signedText}</p>
          <p style="margin: 0; font-size: 12px; color: #475569;">Esperado: <b>${formatMXN(shift.expectedCash)}</b> · Contado: <b>${formatMXN(shift.countedAmount)}</b></p>
        </div>

        <div style="background: #f8fafc; padding: 14px; border-radius: 12px; border: 1px solid #e2e8f0; font-size: 13px; color: #334155; line-height: 1.6;">
          <p style="margin: 2px 0;"><b>Folio:</b> ${escapeHtml(shift.folio)}</p>
          <p style="margin: 2px 0;"><b>Apertura:</b> ${formatMexicoDateTime(shift.openedAt)} (${escapeHtml(opener)})</p>
          <p style="margin: 2px 0;"><b>Cierre:</b> ${formatMexicoDateTime(shift.closedAt)} (${escapeHtml(closer)})</p>
          <hr style="border: none; border-top: 1px solid #e2e8f0; margin: 10px 0;" />
          <p style="margin: 2px 0;"><b>Fondo Inicial:</b> ${formatMXN(shift.openingAmount)}</p>
          <p style="margin: 2px 0;"><b>+ Cobros en Efectivo:</b> ${formatMXN(shift.cashSalesTotal)}</p>
          <p style="margin: 2px 0;"><b>- Devoluciones Efectivo:</b> ${formatMXN(shift.cashRefundsTotal)}</p>
          <p style="margin: 6px 0 2px 0;"><b>Transferencias (Verificar en banco):</b> ${formatMXN(shift.transferTotal)} <span style="color: #64748b;">(Caf: ${formatMXN(shift.transferCafeteriaTotal)} · Pas: ${formatMXN(shift.transferPasteleriaTotal)})</span></p>
          <p style="margin: 2px 0;"><b>Cancelaciones / Devoluciones:</b> ${shift.cancelledCount || 0} cancel. (${formatMXN(shift.cancelledAmount)}) · ${shift.refundsCount || 0} devol. (${formatMXN(shift.refundsAmount)})</p>
        </div>

        ${participantsHtml}
        ${notesHtml}

        ${
          shareUrl
            ? `
          <div style="text-align: center; margin-top: 22px;">
            <a href="${escapeHtml(shareUrl)}" target="_blank" rel="noopener noreferrer" style="display: inline-block; padding: 13px 22px; background: #78350F; color: #ffffff; text-decoration: none; font-weight: bold; font-size: 13px; border-radius: 12px;">
              Ver Reporte Oficial / Descargar PDF (Carta)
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
        sender: { name: 'Punto de Venta 𝓛𝔂𝓪', email: 'poscafpastlya@gmail.com' },
        to: recipients,
        subject,
        htmlContent,
      }),
    });

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}));
      console.error('🔴 Error enviando correo de corte vía Brevo:', errorData);
    } else {
      console.log(`✅ Reporte de corte ${shift.folio} enviado por correo a ${recipients.length} administrador(es).`);
    }
  } catch (error) {
    console.error('🔴 Error de red enviando correo de corte:', error.message);
  }
};

/**
 * Envío manual del reporte de corte vía Brevo (desde el modal de Comprobante Digital):
 * - Si viene targetEmail: envía a ese correo específico (dueño / contador).
 * - Si viene vacío: envía a todos los Administradores activos con correo registrado.
 */
export const sendShiftEmailManual = async ({ shift, shareUrl, targetEmail = '' }) => {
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

  const diff = getDiffSummary(shift.difference);
  const opener = shift.opener?.fullName || shift.opener?.username || 'N/A';
  const closer = shift.closer?.fullName || shift.closer?.username || 'N/A';
  const participants = Array.isArray(shift.auditSnapshot?.byUser)
    ? shift.auditSnapshot.byUser
    : [];

  const participantsHtml =
    participants.length > 0
      ? `
        <div style="margin-top: 16px; padding: 12px 14px; background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 10px;">
          <p style="margin: 0 0 8px 0; font-size: 11px; font-weight: bold; text-transform: uppercase; color: #64748b;">Participación en cobros</p>
          ${participants
            .map(
              (p) =>
                `<p style="margin: 4px 0; font-size: 13px; color: #334155;"><b>${escapeHtml(p.fullName)}</b>: ${p.operationsCount} cobro(s) · Efec: ${formatMXN(p.cashNet)} · Transf: ${formatMXN(p.transfers)}</p>`
            )
            .join('')}
        </div>
      `
      : '';

  const notesHtml = shift.closingNotes
    ? `<p style="margin: 14px 0 0 0; font-size: 13px; color: #475569; background: #f8fafc; padding: 10px 12px; border-radius: 8px; border: 1px solid #e2e8f0;"><b>Observaciones:</b> ${escapeHtml(shift.closingNotes)}</p>`
    : '';

  const subject = `Corte de Caja ${shift.folio} · ${diff.label} (${diff.signedText}) — 𝓛𝔂𝓪`;

  const htmlContent = `
    <div style="font-family: Arial, sans-serif; max-width: 540px; margin: 0 auto; padding: 22px; border: 1px solid #DEC6A7; border-radius: 16px; background: #ffffff;">
      <div style="text-align: center; padding: 14px; border-radius: 12px; background: #FAF6F0; border: 1px solid #DEC6A7; margin-bottom: 16px;">
        <h2 style="margin: 0; color: #3E2723; font-size: 21px;">Corte de Caja · <span style="font-family: serif; font-style: italic;">𝓛𝔂𝓪</span></h2>
        <p style="margin: 4px 0 0 0; font-size: 12px; color: #6D3B1A;">Reporte oficial e inmutable de cierre de turno</p>
      </div>

      <div style="padding: 14px 16px; border-radius: 12px; background: ${diff.cardBg}; border: 1px solid ${diff.borderColor}; text-align: center; margin-bottom: 16px;">
        <span style="display: inline-block; padding: 4px 10px; border-radius: 999px; background: ${diff.badgeBg}; color: ${diff.badgeText}; font-size: 11px; font-weight: bold;">${diff.label}</span>
        <p style="margin: 8px 0 2px 0; font-size: 28px; font-weight: 900; color: ${diff.badgeText};">${diff.signedText}</p>
        <p style="margin: 0; font-size: 12px; color: #475569;">Esperado: <b>${formatMXN(shift.expectedCash)}</b> · Contado: <b>${formatMXN(shift.countedAmount)}</b></p>
      </div>

      <div style="background: #f8fafc; padding: 14px; border-radius: 12px; border: 1px solid #e2e8f0; font-size: 13px; color: #334155; line-height: 1.6;">
        <p style="margin: 2px 0;"><b>Folio:</b> ${escapeHtml(shift.folio)}</p>
        <p style="margin: 2px 0;"><b>Apertura:</b> ${formatMexicoDateTime(shift.openedAt)} (${escapeHtml(opener)})</p>
        <p style="margin: 2px 0;"><b>Cierre:</b> ${formatMexicoDateTime(shift.closedAt)} (${escapeHtml(closer)})</p>
        <hr style="border: none; border-top: 1px solid #e2e8f0; margin: 10px 0;" />
        <p style="margin: 2px 0;"><b>Fondo Inicial:</b> ${formatMXN(shift.openingAmount)}</p>
        <p style="margin: 2px 0;"><b>+ Cobros en Efectivo:</b> ${formatMXN(shift.cashSalesTotal)}</p>
        <p style="margin: 2px 0;"><b>- Devoluciones Efectivo:</b> ${formatMXN(shift.cashRefundsTotal)}</p>
        <p style="margin: 6px 0 2px 0;"><b>Transferencias (Verificar en banco):</b> ${formatMXN(shift.transferTotal)} <span style="color: #64748b;">(Caf: ${formatMXN(shift.transferCafeteriaTotal)} · Pas: ${formatMXN(shift.transferPasteleriaTotal)})</span></p>
        <p style="margin: 2px 0;"><b>Cancelaciones / Devoluciones:</b> ${shift.cancelledCount || 0} cancel. (${formatMXN(shift.cancelledAmount)}) · ${shift.refundsCount || 0} devol. (${formatMXN(shift.refundsAmount)})</p>
      </div>

      ${participantsHtml}
      ${notesHtml}

      ${
        shareUrl
          ? `
        <div style="text-align: center; margin-top: 22px;">
          <a href="${escapeHtml(shareUrl)}" target="_blank" rel="noopener noreferrer" style="display: inline-block; padding: 13px 22px; background: #78350F; color: #ffffff; text-decoration: none; font-weight: bold; font-size: 13px; border-radius: 12px;">
            Ver Reporte Oficial / Descargar PDF (Carta)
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
      sender: { name: 'Punto de Venta 𝓛𝔂𝓪', email: 'poscafpastlya@gmail.com' },
      to: recipients,
      subject,
      htmlContent,
    }),
  });

  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}));
    console.error('🔴 Error enviando corte manual vía Brevo:', errorData);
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
 * Renderiza el Reporte Oficial del Corte de Caja (vista web + PDF vectorial Carta multicolor homologado con Reportes).
 */
export const renderShiftTicketHtml = (shift) => {
  const diff = getDiffSummary(shift.difference);
  const folio = String(shift.folio || '').trim().toUpperCase();
  const opener = shift.opener?.fullName || shift.opener?.username || 'N/A';
  const closer = shift.closer?.fullName || shift.closer?.username || 'N/A';
  const openedAtStr = formatMexicoDateTime(shift.openedAt);
  const closedAtStr = formatMexicoDateTime(shift.closedAt);
  const emittedStr = formatEmittedTimestamp(new Date());

  const cashNetTotal = Number(
    (Number(shift.cashSalesTotal || 0) - Number(shift.cashRefundsTotal || 0)).toFixed(2)
  );

  const participants = Array.isArray(shift.auditSnapshot?.byUser)
    ? shift.auditSnapshot.byUser
    : [];
  const activeIncomeCount = shift.auditSnapshot?.activeIncomeCount ?? 0;

  const denomsUsed = Array.isArray(shift.denominations)
    ? shift.denominations.filter((d) => Number(d.count) > 0)
    : [];
  const totalPieces = denomsUsed.reduce((sum, d) => sum + (Number(d.count) || 0), 0);

  const diffStyles =
    diff.status === 'BALANCED'
      ? {
          box: 'bg-emerald-50 border-emerald-200 text-emerald-950',
          badge: 'bg-emerald-600 text-white',
          amount: 'text-emerald-700',
        }
      : diff.status === 'SHORTAGE'
      ? {
          box: 'bg-red-50 border-red-200 text-red-950',
          badge: 'bg-red-600 text-white',
          amount: 'text-red-700',
        }
      : {
          box: 'bg-amber-50 border-amber-200 text-amber-950',
          badge: 'bg-amber-500 text-white',
          amount: 'text-amber-700',
        };

  const safeShiftPayload = {
    folio,
    opener,
    closer,
    openedAtStr,
    closedAtStr,
    emittedStr,
    openingAmount: Number(shift.openingAmount || 0),
    expectedCash: Number(shift.expectedCash || 0),
    countedAmount: Number(shift.countedAmount || 0),
    difference: Number(shift.difference || 0),
    cashSalesTotal: Number(shift.cashSalesTotal || 0),
    cashRefundsTotal: Number(shift.cashRefundsTotal || 0),
    cashNetTotal,
    cafeteriaCashTotal: Number(shift.cafeteriaCashTotal || 0),
    pasteleriaCashTotal: Number(shift.pasteleriaCashTotal || 0),
    transferTotal: Number(shift.transferTotal || 0),
    transferCafeteriaTotal: Number(shift.transferCafeteriaTotal || 0),
    transferPasteleriaTotal: Number(shift.transferPasteleriaTotal || 0),
    cancelledCount: Number(shift.cancelledCount || 0),
    cancelledAmount: Number(shift.cancelledAmount || 0),
    refundsCount: Number(shift.refundsCount || 0),
    refundsAmount: Number(shift.refundsAmount || 0),
    activeIncomeCount: Number(activeIncomeCount || 0),
    openingNotes: shift.openingNotes ? String(shift.openingNotes).trim() : '',
    closingNotes: shift.closingNotes ? String(shift.closingNotes).trim() : '',
    participants: participants.map((p) => ({
      fullName: p.fullName || p.username || 'Sistema',
      operationsCount: Number(p.operationsCount || 0),
      cashNet: Number(p.cashNet || 0),
      transfers: Number(p.transfers || 0),
      cancelledCount: Number(p.cancelledCount || 0),
    })),
    denomsUsed: denomsUsed.map((d) => ({
      denom: Number(d.denom),
      count: Number(d.count),
      subtotal: Number(d.subtotal || 0),
    })),
    totalPieces,
  };

  const serializedPayload = JSON.stringify(safeShiftPayload).replace(/</g, '\\u003c');

  return `<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Reporte Oficial de Corte de Caja - 𝓛𝔂𝓪</title>

  <link rel="icon" type="image/png" href="https://menu-lya.vercel.app/logo.jpeg" />
  <meta property="og:title" content="Reporte Oficial de Corte de Caja - 𝓛𝔂𝓪" />
  <meta property="og:description" content="Documento inmutable de corte de turno · ${diff.label} (${diff.signedText})" />
  <meta property="og:image" content="https://menu-lya.vercel.app/logo.jpeg" />
  <meta property="og:type" content="website" />

  <script src="https://cdn.tailwindcss.com"></script>
  <script>
    tailwind.config = { corePlugins: { preflight: true } }
  </script>
  <script src="https://cdn.jsdelivr.net/npm/jsbarcode@3.11.6/dist/JsBarcode.all.min.js"></script>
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
    #shift-barcode {
      max-width: 240px;
      width: 100%;
      height: auto;
      display: block;
      margin: 0 auto;
      image-rendering: pixelated;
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

    <!-- ENCABEZADO ESTILO REPORTES -->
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
            Reporte Oficial de Corte de Caja
          </h1>
          <p class="text-xs font-semibold mt-1" style="color:#6D3B1A;">
            Turno: ${escapeHtml(openedAtStr)} al ${escapeHtml(closedAtStr)}
          </p>
        </div>
      </div>

      <p class="text-xs font-medium text-slate-500 sm:self-end shrink-0">
        Emitido: ${escapeHtml(emittedStr)}
      </p>
    </section>

    <!-- RESPONSABLES DEL TURNO (Café LyA) -->
    <section class="overflow-x-auto">
      <table class="w-full text-left border-collapse text-xs border border-slate-200">
        <thead>
          <tr class="text-white font-bold" style="background:#78350F;">
            <th class="px-4 py-2.5 border-r border-white/25 w-1/2">Responsable de Apertura</th>
            <th class="px-4 py-2.5 w-1/2">Responsable de Cierre</th>
          </tr>
        </thead>
        <tbody>
          <tr class="bg-white font-extrabold text-slate-900">
            <td class="px-4 py-3 border-r border-slate-200 break-words">${escapeHtml(opener)}</td>
            <td class="px-4 py-3 break-words">${escapeHtml(closer)}</td>
          </tr>
        </tbody>
      </table>
    </section>

    <!-- RESULTADO DEL ARQUEO -->
    <section class="rounded-2xl p-5 border-2 ${diffStyles.box}">
      <div class="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <span class="inline-block px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-widest ${diffStyles.badge}">
            Resultado del Arqueo: ${diff.label}
          </span>
          <p class="text-3xl sm:text-4xl font-black tracking-tight mt-2 ${diffStyles.amount} tabular-nums">
            ${diff.signedText}
          </p>
          <p class="text-xs font-semibold opacity-85 mt-1">${diff.desc}</p>
        </div>

        <div class="grid grid-cols-3 gap-2.5 w-full md:w-auto shrink-0">
          <div class="bg-white/90 rounded-xl px-3.5 py-3 border border-black/10 text-center">
            <p class="text-[9px] font-black uppercase tracking-wider text-slate-400">Fondo Inicial</p>
            <p class="text-sm font-black text-slate-900 mt-0.5 tabular-nums">${formatMXN(shift.openingAmount)}</p>
          </div>
          <div class="bg-white/90 rounded-xl px-3.5 py-3 border border-black/10 text-center">
            <p class="text-[9px] font-black uppercase tracking-wider text-slate-400">Esperado</p>
            <p class="text-sm font-black text-slate-900 mt-0.5 tabular-nums">${formatMXN(shift.expectedCash)}</p>
          </div>
          <div class="bg-white/90 rounded-xl px-3.5 py-3 border border-black/10 text-center">
            <p class="text-[9px] font-black uppercase tracking-wider text-slate-400">Contado</p>
            <p class="text-sm font-black text-slate-900 mt-0.5 tabular-nums">${formatMXN(shift.countedAmount)}</p>
          </div>
        </div>
      </div>
    </section>

    <!-- RESUMEN DE CAJÓN FÍSICO (Verde Esmeralda) -->
    <section class="space-y-2">
      <h2 class="text-sm font-black" style="color:#3E2723;">Resumen de Cajón Físico (Efectivo)</h2>
      <div class="overflow-x-auto">
        <table class="w-full text-left border-collapse text-xs border border-slate-200">
          <thead>
            <tr class="text-white font-bold" style="background:#10B981;">
              <th class="px-4 py-2.5 border-r border-white/30">Concepto de Efectivo</th>
              <th class="px-4 py-2.5 text-right w-40">Monto ($)</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-slate-200">
            <tr class="bg-white">
              <td class="px-4 py-2.5 border-r border-slate-200 font-bold text-slate-900">Fondo Inicial de Apertura</td>
              <td class="px-4 py-2.5 text-right font-bold text-slate-900 tabular-nums">${formatMXN(shift.openingAmount)}</td>
            </tr>
            <tr class="bg-slate-50">
              <td class="px-4 py-2.5 border-r border-slate-200 font-bold text-slate-900">(+) Cobros en Efectivo</td>
              <td class="px-4 py-2.5 text-right font-bold text-emerald-700 tabular-nums">+${formatMXN(shift.cashSalesTotal)}</td>
            </tr>
            <tr class="bg-white">
              <td class="px-4 py-2.5 border-r border-slate-200 font-bold text-slate-900">(-) Devoluciones en Efectivo</td>
              <td class="px-4 py-2.5 text-right font-bold text-red-700 tabular-nums">-${formatMXN(shift.cashRefundsTotal)}</td>
            </tr>
            <tr class="bg-slate-100 font-bold text-slate-900">
              <td class="px-4 py-2.5 border-r border-slate-200">(=) Efectivo Esperado en Cajón</td>
              <td class="px-4 py-2.5 text-right tabular-nums">${formatMXN(shift.expectedCash)}</td>
            </tr>
            <tr class="bg-slate-100 font-bold text-slate-900">
              <td class="px-4 py-2.5 border-r border-slate-200">Efectivo Contado Físico Declarado</td>
              <td class="px-4 py-2.5 text-right tabular-nums">${formatMXN(shift.countedAmount)}</td>
            </tr>
            <tr class="${diffStyles.box} font-black">
              <td class="px-4 py-2.5 border-r border-slate-200">Diferencia del Arqueo (${diff.label})</td>
              <td class="px-4 py-2.5 text-right tabular-nums ${diffStyles.amount}">${diff.signedText}</td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>

    <!-- DESGLOSE POR DEPARTAMENTO Y TRANSFERENCIAS (Azul) -->
    <section class="space-y-2">
      <h2 class="text-sm font-black" style="color:#3E2723;">Desglose por Departamento y Transferencias</h2>
      <div class="overflow-x-auto">
        <table class="w-full text-left border-collapse text-xs border border-slate-200">
          <thead>
            <tr class="text-white font-bold" style="background:#3B82F6;">
              <th class="px-4 py-2.5 border-r border-white/30">Método de Pago</th>
              <th class="px-4 py-2.5 text-right border-r border-white/30">Cafetería ($)</th>
              <th class="px-4 py-2.5 text-right border-r border-white/30">Pastelería ($)</th>
              <th class="px-4 py-2.5 text-right">Total ($)</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-slate-200">
            <tr class="bg-white">
              <td class="px-4 py-2.5 border-r border-slate-200 font-bold text-slate-900">Efectivo Neto del Turno</td>
              <td class="px-4 py-2.5 text-right border-r border-slate-200 tabular-nums">${formatMXN(shift.cafeteriaCashTotal)}</td>
              <td class="px-4 py-2.5 text-right border-r border-slate-200 tabular-nums">${formatMXN(shift.pasteleriaCashTotal)}</td>
              <td class="px-4 py-2.5 text-right font-black text-emerald-700 tabular-nums">${formatMXN(cashNetTotal)}</td>
            </tr>
            <tr class="bg-blue-50/70">
              <td class="px-4 py-2.5 border-r border-slate-200 font-bold text-slate-900">Transferencias Bancarias (Solo Banco)</td>
              <td class="px-4 py-2.5 text-right border-r border-slate-200 tabular-nums">${formatMXN(shift.transferCafeteriaTotal)}</td>
              <td class="px-4 py-2.5 text-right border-r border-slate-200 tabular-nums">${formatMXN(shift.transferPasteleriaTotal)}</td>
              <td class="px-4 py-2.5 text-right font-black text-blue-700 tabular-nums">${formatMXN(shift.transferTotal)}</td>
            </tr>
          </tbody>
        </table>
      </div>
      <p class="text-[11px] italic text-slate-500">
        * Las transferencias no se suman al cajón físico; verificar depósitos directamente en la app bancaria.
      </p>
    </section>

    <!-- AUDITORÍA DE OPERACIONES (Rojo) -->
    <section class="space-y-2">
      <h2 class="text-sm font-black" style="color:#3E2723;">Auditoría de Operaciones y Cancelaciones</h2>
      <div class="overflow-x-auto">
        <table class="w-full text-left border-collapse text-xs border border-slate-200">
          <thead>
            <tr class="text-white font-bold" style="background:#EF4444;">
              <th class="px-4 py-2.5 border-r border-white/30">Indicador de Auditoría</th>
              <th class="px-4 py-2.5 text-center border-r border-white/30 w-32">Movimientos</th>
              <th class="px-4 py-2.5 text-right w-36">Monto ($)</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-slate-200">
            <tr class="bg-white">
              <td class="px-4 py-2.5 border-r border-slate-200 font-bold text-slate-900">Cobros Activos Procesados en el Turno</td>
              <td class="px-4 py-2.5 text-center border-r border-slate-200 font-bold text-slate-900">${activeIncomeCount}</td>
              <td class="px-4 py-2.5 text-right font-bold text-slate-400">—</td>
            </tr>
            <tr class="bg-slate-50">
              <td class="px-4 py-2.5 border-r border-slate-200 font-bold text-slate-900">Cancelaciones Registradas</td>
              <td class="px-4 py-2.5 text-center border-r border-slate-200 font-bold text-slate-900">${shift.cancelledCount || 0}</td>
              <td class="px-4 py-2.5 text-right font-bold ${Number(shift.cancelledAmount || 0) > 0 ? 'text-red-700' : 'text-slate-900'} tabular-nums">${formatMXN(shift.cancelledAmount)}</td>
            </tr>
            <tr class="bg-white">
              <td class="px-4 py-2.5 border-r border-slate-200 font-bold text-slate-900">Devoluciones Aplicadas</td>
              <td class="px-4 py-2.5 text-center border-r border-slate-200 font-bold text-slate-900">${shift.refundsCount || 0}</td>
              <td class="px-4 py-2.5 text-right font-bold ${Number(shift.refundsAmount || 0) > 0 ? 'text-red-700' : 'text-slate-900'} tabular-nums">${formatMXN(shift.refundsAmount)}</td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>

    ${
      participants.length > 0
        ? `
    <!-- PARTICIPACIÓN (Morado) -->
    <section class="space-y-2">
      <h2 class="text-sm font-black" style="color:#3E2723;">Participación en Cobros del Turno (${participants.length})</h2>
      <div class="overflow-x-auto">
        <table class="w-full text-left border-collapse text-xs border border-slate-200">
          <thead>
            <tr class="text-white font-bold" style="background:#8B5CF6;">
              <th class="px-4 py-2.5 border-r border-white/30">Personal</th>
              <th class="px-3 py-2.5 text-center border-r border-white/30">Cobros</th>
              <th class="px-3 py-2.5 text-right border-r border-white/30">Efectivo Neto ($)</th>
              <th class="px-3 py-2.5 text-right border-r border-white/30">Transferencias ($)</th>
              <th class="px-3 py-2.5 text-center">Cancel.</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-slate-200">
            ${participants
              .map(
                (p, i) => `
            <tr class="${i % 2 === 0 ? 'bg-white' : 'bg-slate-50'}">
              <td class="px-4 py-2.5 border-r border-slate-200 font-bold text-slate-900">${escapeHtml(p.fullName)}</td>
              <td class="px-3 py-2.5 text-center border-r border-slate-200 font-bold">${p.operationsCount}</td>
              <td class="px-3 py-2.5 text-right border-r border-slate-200 font-black text-emerald-700 tabular-nums">${formatMXN(p.cashNet)}</td>
              <td class="px-3 py-2.5 text-right border-r border-slate-200 font-black text-blue-700 tabular-nums">${formatMXN(p.transfers)}</td>
              <td class="px-3 py-2.5 text-center font-bold ${Number(p.cancelledCount) > 0 ? 'text-red-600' : 'text-slate-500'}">${p.cancelledCount || 0}</td>
            </tr>`
              )
              .join('')}
          </tbody>
        </table>
      </div>
    </section>`
        : ''
    }

    <!-- DENOMINACIONES (Ámbar) -->
    <section class="space-y-2">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <h2 class="text-sm font-black" style="color:#3E2723;">Desglose de Denominaciones Declaradas (${totalPieces} piezas)</h2>
        <span class="text-xs font-bold" style="color:#6D3B1A;">Total Contado: ${formatMXN(shift.countedAmount)}</span>
      </div>
      ${
        denomsUsed.length === 0
          ? `<div class="bg-slate-50 border border-slate-200 rounded-xl px-4 py-3 text-xs italic text-slate-500">Se declararon $0.00 en efectivo físico (0 piezas registradas).</div>`
          : `<div class="overflow-x-auto">
              <table class="w-full text-left border-collapse text-xs border border-slate-200">
                <thead>
                  <tr class="text-white font-bold" style="background:#D97706;">
                    <th class="px-4 py-2.5 border-r border-white/30">Tipo</th>
                    <th class="px-4 py-2.5 text-right border-r border-white/30">Denominación</th>
                    <th class="px-4 py-2.5 text-center border-r border-white/30">Piezas</th>
                    <th class="px-4 py-2.5 text-right">Subtotal ($)</th>
                  </tr>
                </thead>
                <tbody class="divide-y divide-slate-200">
                  ${denomsUsed
                    .map(
                      (d, i) => `
                  <tr class="${i % 2 === 0 ? 'bg-white' : 'bg-slate-50'}">
                    <td class="px-4 py-2 border-r border-slate-200 font-bold text-slate-900">${Number(d.denom) >= 20 ? 'Billete' : 'Moneda'}</td>
                    <td class="px-4 py-2 text-right border-r border-slate-200 font-bold tabular-nums">$${Number(d.denom) < 1 ? '0.50' : d.denom}</td>
                    <td class="px-4 py-2 text-center border-r border-slate-200 font-bold">${d.count}</td>
                    <td class="px-4 py-2 text-right font-black text-emerald-700 tabular-nums">${formatMXN(d.subtotal)}</td>
                  </tr>`
                    )
                    .join('')}
                  <tr class="font-black" style="background:#FEF3C7; color:#78350F;">
                    <td class="px-4 py-2.5 border-r border-amber-200">TOTAL DECLARADO</td>
                    <td class="px-4 py-2.5 text-right border-r border-amber-200">${denomsUsed.length} denom.</td>
                    <td class="px-4 py-2.5 text-center border-r border-amber-200">${totalPieces} pzas</td>
                    <td class="px-4 py-2.5 text-right tabular-nums">${formatMXN(shift.countedAmount)}</td>
                  </tr>
                </tbody>
              </table>
            </div>`
      }
    </section>

    ${
      shift.openingNotes || shift.closingNotes
        ? `
    <!-- OBSERVACIONES (Café Espresso) -->
    <section class="space-y-2">
      <h2 class="text-sm font-black" style="color:#3E2723;">Observaciones del Turno</h2>
      <div class="overflow-x-auto">
        <table class="w-full text-left border-collapse text-xs border border-slate-200">
          <thead>
            <tr class="text-white font-bold" style="background:#4A2B29;">
              <th class="px-4 py-2.5 border-r border-white/25 w-44">Tipo de Nota</th>
              <th class="px-4 py-2.5">Detalle</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-slate-200">
            ${shift.openingNotes ? `<tr class="bg-white"><td class="px-4 py-2.5 border-r border-slate-200 font-bold bg-slate-50 text-slate-900">Nota de Apertura</td><td class="px-4 py-2.5 break-words">${escapeHtml(shift.openingNotes)}</td></tr>` : ''}
            ${shift.closingNotes ? `<tr class="bg-white"><td class="px-4 py-2.5 border-r border-slate-200 font-bold bg-slate-50 text-slate-900">Observaciones de Cierre</td><td class="px-4 py-2.5 break-words">${escapeHtml(shift.closingNotes)}</td></tr>` : ''}
          </tbody>
        </table>
      </div>
    </section>`
        : ''
    }

    <!-- FIRMAS Y CÓDIGO DE BARRAS (Única ubicación del Folio) -->
    <section class="pt-4 border-t border-slate-200">
      <div class="grid grid-cols-1 md:grid-cols-[1.45fr_1fr] gap-5 items-center">
        <div class="grid grid-cols-2 gap-6 pt-6">
          <div class="text-center">
            <div class="border-t border-slate-400 pt-2">
              <p class="text-[11px] font-black text-slate-800 break-words">${escapeHtml(closer)}</p>
              <p class="text-[9px] font-bold uppercase tracking-wider text-slate-400 mt-0.5">Entregó · Responsable de Cierre</p>
            </div>
          </div>
          <div class="text-center">
            <div class="border-t border-slate-400 pt-2">
              <p class="text-[11px] font-black text-slate-800">Administración / Dueño</p>
              <p class="text-[9px] font-bold uppercase tracking-wider text-slate-400 mt-0.5">Revisó y Validó</p>
            </div>
          </div>
        </div>

        <div class="rounded-2xl p-3 text-center border" style="background:#FAF6F0; border-color:#DEC6A7;">
          <p class="text-[9px] font-black uppercase tracking-widest mb-1.5" style="color:#78350F;">Folio de Auditoría</p>
          <canvas id="shift-barcode"></canvas>
          <p class="text-[9px] font-semibold text-slate-500 mt-1">Documento inmutable verificado</p>
        </div>
      </div>
    </section>

    <!-- PIE DE PÁGINA LIMPIO -->
    <footer class="pt-3 border-t border-slate-200 flex items-center justify-between text-[11px] text-slate-500">
      <span>Lya Pastelería &amp; Cafetería · Reporte Confidencial</span>
      <span>Documento Oficial</span>
    </footer>
  </div>

  <!-- BOTÓN FLOTANTE DE DESCARGA PDF NATIVO -->
  <div class="fixed bottom-5 left-0 right-0 flex justify-center px-4 no-print z-50">
    <div class="w-full max-w-md flex gap-2.5">
      <button
        id="btn-descargar"
        onclick="descargarPDFVectorial()"
        class="flex-1 text-white font-black py-4 px-5 rounded-2xl shadow-xl active:scale-95 transition-all flex items-center justify-center gap-2 text-xs sm:text-sm uppercase tracking-wider"
        style="background:#78350F;"
      >
        📥 Descargar Reporte PDF (Carta)
      </button>
    </div>
  </div>

  <script>
    const SHIFT_DATA = ${serializedPayload};

    const LYA = {
      headerBg: [250, 246, 240],
      headerBorder: [222, 198, 167],
      brandEyebrow: [120, 53, 15],
      titleDark: [62, 39, 35],
      subtitleWarm: [109, 59, 26],
      gridLine: [226, 232, 240],
      rowAlt: [248, 250, 252],
      textMain: [30, 41, 59],
      textStrong: [15, 23, 42],
      textMuted: [100, 116, 139],
      brownHead: [120, 53, 15],
      brownLine: [160, 100, 62],
      emeraldHead: [16, 185, 129],
      emeraldLine: [110, 231, 183],
      blueHead: [59, 130, 246],
      blueLine: [147, 197, 253],
      redHead: [239, 68, 68],
      redLine: [252, 165, 165],
      purpleHead: [139, 92, 246],
      purpleLine: [196, 181, 253],
      amberHead: [217, 119, 6],
      amberLine: [252, 211, 77],
      espressoHead: [74, 43, 41],
      espressoLine: [130, 96, 93]
    };

    function fmtMXN(amount) {
      return new Intl.NumberFormat('es-MX', {
        style: 'currency',
        currency: 'MXN',
        minimumFractionDigits: 2,
        maximumFractionDigits: 2
      }).format(Number(amount || 0));
    }

    function makeHeadStyles(fillColor, lineColor) {
      return {
        fillColor: fillColor,
        textColor: [255, 255, 255],
        fontStyle: 'bold',
        fontSize: 8.5,
        cellPadding: { top: 2.8, right: 3.5, bottom: 2.8, left: 3.5 },
        lineColor: lineColor,
        lineWidth: 0.22
      };
    }

    function renderScreenBarcode() {
      const canvas = document.getElementById('shift-barcode');
      if (!canvas || typeof window.JsBarcode !== 'function') return;
      try {
        window.JsBarcode(canvas, SHIFT_DATA.folio, {
          format: 'CODE128',
          width: 1.9,
          height: 46,
          displayValue: true,
          font: 'monospace',
          fontOptions: 'bold',
          fontSize: 13,
          textMargin: 4,
          margin: 6,
          background: '#FFFFFF',
          lineColor: '#0f172a'
        });
      } catch (e) {
        console.error('Error pintando código de barras:', e);
      }
    }

    document.addEventListener('DOMContentLoaded', renderScreenBarcode);
    renderScreenBarcode();

    function loadCircularLogo(url) {
      return new Promise((resolve) => {
        const img = new Image();
        img.crossOrigin = 'anonymous';
        img.onload = () => {
          try {
            const size = 240;
            const radius = size / 2 - 6;
            const c = document.createElement('canvas');
            c.width = size;
            c.height = size;
            const ctx = c.getContext('2d');
            ctx.clearRect(0, 0, size, size);
            ctx.save();
            ctx.beginPath();
            ctx.arc(size / 2, size / 2, radius, 0, Math.PI * 2);
            ctx.closePath();
            ctx.clip();
            ctx.fillStyle = '#ffffff';
            ctx.fillRect(0, 0, size, size);
            const scale = Math.max((radius * 2) / img.width, (radius * 2) / img.height);
            const w = img.width * scale;
            const h = img.height * scale;
            ctx.drawImage(img, (size - w) / 2, (size - h) / 2, w, h);
            ctx.restore();
            ctx.beginPath();
            ctx.arc(size / 2, size / 2, radius, 0, Math.PI * 2);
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

    function buildBarcodeDataUrl(value) {
      try {
        const c = document.createElement('canvas');
        window.JsBarcode(c, value, {
          format: 'CODE128',
          width: 2.2,
          height: 50,
          displayValue: true,
          font: 'monospace',
          fontOptions: 'bold',
          fontSize: 14,
          textMargin: 4,
          margin: 8,
          background: '#ffffff',
          lineColor: '#0f172a'
        });
        return { dataUrl: c.toDataURL('image/png'), width: c.width, height: c.height };
      } catch {
        return null;
      }
    }

    async function descargarPDFVectorial() {
      const btn = document.getElementById('btn-descargar');
      const originalText = btn.innerHTML;
      btn.innerHTML = '⏳ Generando PDF Carta...';
      btn.style.opacity = '0.7';
      btn.style.pointerEvents = 'none';

      try {
        const s = SHIFT_DATA;
        const cents = Math.round((Number(s.difference) || 0) * 100);
        const absText = fmtMXN(Math.abs(cents) / 100);
        const diffTheme =
          cents === 0
            ? {
                label: 'CUADRADO',
                signedText: '$0.00',
                desc: 'El efectivo físico coincide exactamente con el esperado por el sistema.',
                bg: [240, 253, 244],
                border: [134, 239, 172],
                badgeBg: [22, 163, 74],
                accent: [21, 128, 61]
              }
            : cents < 0
            ? {
                label: 'FALTANTE',
                signedText: '-' + absText,
                desc: 'Faltó efectivo en cajón respecto al monto esperado por el sistema.',
                bg: [254, 242, 242],
                border: [252, 165, 165],
                badgeBg: [220, 38, 38],
                accent: [185, 28, 28]
              }
            : {
                label: 'SOBRANTE',
                signedText: '+' + absText,
                desc: 'Sobró efectivo en cajón respecto al monto esperado por el sistema.',
                bg: [255, 251, 235],
                border: [252, 211, 77],
                badgeBg: [217, 119, 6],
                accent: [180, 83, 9]
              };

        const logoDataUrl = await loadCircularLogo('https://menu-lya.vercel.app/logo.jpeg');
        const barcodeObj = buildBarcodeDataUrl(s.folio);

        const { jsPDF } = window.jspdf;
        const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'letter' });

        const pageWidth = doc.internal.pageSize.getWidth();
        const pageHeight = doc.internal.pageSize.getHeight();
        const marginX = 14;
        const marginTop = 12;
        const marginBottom = 18;
        const usableWidth = pageWidth - marginX * 2;
        const maxY = pageHeight - marginBottom;

        let cursorY = marginTop;

        const ensureSpace = (neededMm) => {
          if (cursorY + neededMm > maxY && cursorY > marginTop) {
            doc.addPage();
            cursorY = 16;
          }
        };

        const drawSectionTitle = (title, rightHint) => {
          ensureSpace(18);
          doc.setFont('helvetica', 'bold');
          doc.setFontSize(11);
          doc.setTextColor(...LYA.titleDark);
          doc.text(title, marginX, cursorY);

          if (rightHint) {
            doc.setFont('helvetica', 'bold');
            doc.setFontSize(8.5);
            doc.setTextColor(...LYA.subtitleWarm);
            doc.text(rightHint, pageWidth - marginX, cursorY, { align: 'right' });
          }
          cursorY += 3.5;
        };

        const baseBodyStyles = {
          fontSize: 8.5,
          textColor: LYA.textMain,
          cellPadding: { top: 2.5, right: 3.5, bottom: 2.5, left: 3.5 },
          lineColor: LYA.gridLine,
          lineWidth: 0.25,
          valign: 'middle',
          overflow: 'linebreak'
        };

        // 1. Encabezado estilo Reportes
        const headerH = 24;
        doc.setFillColor(...LYA.headerBg);
        doc.setDrawColor(...LYA.headerBorder);
        doc.setLineWidth(0.35);
        doc.roundedRect(marginX, cursorY, usableWidth, headerH, 3.5, 3.5, 'FD');

        const logoSize = 18;
        const logoX = marginX + 4;
        const logoY = cursorY + (headerH - logoSize) / 2;
        if (logoDataUrl) {
          doc.addImage(logoDataUrl, 'PNG', logoX, logoY, logoSize, logoSize);
        } else {
          doc.setFillColor(...LYA.brownHead);
          doc.circle(logoX + logoSize / 2, logoY + logoSize / 2, logoSize / 2, 'F');
          doc.setFont('times', 'bolditalic');
          doc.setFontSize(13);
          doc.setTextColor(255, 255, 255);
          doc.text('LyA', logoX + logoSize / 2, logoY + logoSize / 2 + 1.5, { align: 'center' });
        }

        const textX = logoX + logoSize + 4;
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(8);
        doc.setTextColor(...LYA.brandEyebrow);
        doc.text('LYA PASTELERÍA & CAFETERÍA', textX, cursorY + 7);

        doc.setFont('helvetica', 'bold');
        doc.setFontSize(15.5);
        doc.setTextColor(...LYA.titleDark);
        doc.text('Reporte Oficial de Corte de Caja', textX, cursorY + 13.8);

        doc.setFont('helvetica', 'normal');
        doc.setFontSize(8.2);
        doc.setTextColor(...LYA.subtitleWarm);
        doc.text('Turno: ' + s.openedAtStr + ' al ' + s.closedAtStr, textX, cursorY + 19.6);

        doc.setFont('helvetica', 'normal');
        doc.setFontSize(7.8);
        doc.setTextColor(...LYA.textMuted);
        doc.text('Emitido: ' + s.emittedStr, pageWidth - marginX - 4, cursorY + 19.6, { align: 'right' });

        cursorY += headerH + 6;

        // 2. Responsables (Café LyA)
        doc.autoTable({
          startY: cursorY,
          margin: { left: marginX, right: marginX },
          tableWidth: usableWidth,
          theme: 'grid',
          head: [['Responsable de Apertura', 'Responsable de Cierre']],
          body: [[s.opener, s.closer]],
          headStyles: makeHeadStyles(LYA.brownHead, LYA.brownLine),
          bodyStyles: { ...baseBodyStyles, fontStyle: 'bold', fontSize: 9, textColor: LYA.textStrong },
          columnStyles: { 0: { cellWidth: usableWidth / 2 }, 1: { cellWidth: usableWidth / 2 } }
        });
        cursorY = doc.lastAutoTable.finalY + 5.5;

        // 3. Resultado del Arqueo
        const heroH = 24.5;
        ensureSpace(heroH + 4);
        doc.setFillColor(...diffTheme.bg);
        doc.setDrawColor(...diffTheme.border);
        doc.setLineWidth(0.45);
        doc.roundedRect(marginX, cursorY, usableWidth, heroH, 3.5, 3.5, 'FD');

        const pillText = 'RESULTADO DEL ARQUEO: ' + diffTheme.label;
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(7.4);
        const pillW = doc.getTextWidth(pillText) + 8;
        doc.setFillColor(...diffTheme.badgeBg);
        doc.roundedRect(marginX + 4.5, cursorY + 3.2, pillW, 5.4, 2.5, 2.5, 'F');
        doc.setTextColor(255, 255, 255);
        doc.text(pillText, marginX + 4.5 + pillW / 2, cursorY + 6.8, { align: 'center' });

        doc.setFont('helvetica', 'bold');
        doc.setFontSize(18.5);
        doc.setTextColor(...diffTheme.accent);
        doc.text(diffTheme.signedText, marginX + 4.5, cursorY + 16.5);

        doc.setFont('helvetica', 'normal');
        doc.setFontSize(7.7);
        doc.setTextColor(71, 85, 105);
        doc.text(doc.splitTextToSize(diffTheme.desc, 86), marginX + 4.5, cursorY + 21.2);

        const kpiGap = 2.5;
        const kpiW = 28.5;
        const kpiH = 16;
        const kpiY = cursorY + (heroH - kpiH) / 2;
        const kpiStartX = pageWidth - marginX - 4.5 - (kpiW * 3 + kpiGap * 2);

        [
          { label: 'FONDO INICIAL', val: fmtMXN(s.openingAmount) },
          { label: 'ESPERADO', val: fmtMXN(s.expectedCash) },
          { label: 'CONTADO', val: fmtMXN(s.countedAmount) }
        ].forEach((k, idx) => {
          const x = kpiStartX + idx * (kpiW + kpiGap);
          doc.setFillColor(255, 255, 255);
          doc.setDrawColor(...LYA.gridLine);
          doc.setLineWidth(0.3);
          doc.roundedRect(x, kpiY, kpiW, kpiH, 2.5, 2.5, 'FD');

          doc.setFont('helvetica', 'bold');
          doc.setFontSize(6.5);
          doc.setTextColor(...LYA.textMuted);
          doc.text(k.label, x + kpiW / 2, kpiY + 5.4, { align: 'center' });

          doc.setFont('helvetica', 'bold');
          doc.setFontSize(9.4);
          doc.setTextColor(...LYA.textStrong);
          doc.text(k.val, x + kpiW / 2, kpiY + 12, { align: 'center' });
        });
        cursorY += heroH + 7;

        // 4. Cajón Físico (Verde Esmeralda)
        drawSectionTitle('Resumen de Cajón Físico (Efectivo)');
        doc.autoTable({
          startY: cursorY,
          margin: { left: marginX, right: marginX },
          tableWidth: usableWidth,
          theme: 'grid',
          head: [['Concepto de Efectivo', 'Monto ($)']],
          body: [
            ['Fondo Inicial de Apertura', fmtMXN(s.openingAmount)],
            ['(+) Cobros en Efectivo', '+' + fmtMXN(s.cashSalesTotal)],
            ['(-) Devoluciones en Efectivo', '-' + fmtMXN(s.cashRefundsTotal)],
            ['(=) Efectivo Esperado en Cajón', fmtMXN(s.expectedCash)],
            ['Efectivo Contado Físico Declarado', fmtMXN(s.countedAmount)],
            ['Diferencia del Arqueo (' + diffTheme.label + ')', diffTheme.signedText]
          ],
          headStyles: makeHeadStyles(LYA.emeraldHead, LYA.emeraldLine),
          bodyStyles: baseBodyStyles,
          alternateRowStyles: { fillColor: LYA.rowAlt },
          columnStyles: {
            0: { cellWidth: usableWidth * 0.72, fontStyle: 'bold', textColor: LYA.textStrong },
            1: { cellWidth: usableWidth * 0.28, halign: 'right', fontStyle: 'bold', textColor: LYA.textStrong }
          },
          didParseCell: (data) => {
            if (data.section === 'head' && data.column.index === 1) data.cell.styles.halign = 'right';
            if (data.section !== 'body') return;
            if (data.row.index === 1 && data.column.index === 1) data.cell.styles.textColor = [21, 128, 61];
            if (data.row.index === 2 && data.column.index === 1) data.cell.styles.textColor = [185, 28, 28];
            if (data.row.index === 3 || data.row.index === 4) {
              data.cell.styles.fillColor = [241, 245, 249];
              data.cell.styles.fontStyle = 'bold';
              data.cell.styles.textColor = LYA.textStrong;
            }
            if (data.row.index === 5) {
              data.cell.styles.fillColor = diffTheme.bg;
              data.cell.styles.fontStyle = 'bold';
              data.cell.styles.textColor = diffTheme.accent;
            }
          }
        });
        cursorY = doc.lastAutoTable.finalY + 7;

        // 5. Desglose por Departamento y Transferencias (Azul)
        drawSectionTitle('Desglose por Departamento y Transferencias');
        doc.autoTable({
          startY: cursorY,
          margin: { left: marginX, right: marginX },
          tableWidth: usableWidth,
          theme: 'grid',
          head: [['Método de Pago', 'Cafetería ($)', 'Pastelería ($)', 'Total ($)']],
          body: [
            ['Efectivo Neto del Turno', fmtMXN(s.cafeteriaCashTotal), fmtMXN(s.pasteleriaCashTotal), fmtMXN(s.cashNetTotal)],
            ['Transferencias Bancarias (Solo Banco)', fmtMXN(s.transferCafeteriaTotal), fmtMXN(s.transferPasteleriaTotal), fmtMXN(s.transferTotal)]
          ],
          headStyles: makeHeadStyles(LYA.blueHead, LYA.blueLine),
          bodyStyles: baseBodyStyles,
          alternateRowStyles: { fillColor: LYA.rowAlt },
          columnStyles: {
            0: { cellWidth: usableWidth * 0.43, fontStyle: 'bold', textColor: LYA.textStrong },
            1: { cellWidth: usableWidth * 0.19, halign: 'right' },
            2: { cellWidth: usableWidth * 0.19, halign: 'right' },
            3: { cellWidth: usableWidth * 0.19, halign: 'right', fontStyle: 'bold', textColor: [21, 128, 61] }
          },
          didParseCell: (data) => {
            if (data.section === 'head' && data.column.index >= 1) data.cell.styles.halign = 'right';
            if (data.section === 'body' && data.row.index === 1) {
              data.cell.styles.fillColor = [239, 246, 255];
              if (data.column.index === 3) data.cell.styles.textColor = [29, 78, 216];
            }
          }
        });
        cursorY = doc.lastAutoTable.finalY + 2;
        doc.setFont('helvetica', 'italic');
        doc.setFontSize(7.3);
        doc.setTextColor(...LYA.textMuted);
        doc.text('* Las transferencias no se suman al cajón físico; verificar depósitos directamente en la app bancaria.', marginX, cursorY + 2);
        cursorY += 7.5;

        // 6. Auditoría (Rojo)
        drawSectionTitle('Auditoría de Operaciones y Cancelaciones');
        doc.autoTable({
          startY: cursorY,
          margin: { left: marginX, right: marginX },
          tableWidth: usableWidth,
          theme: 'grid',
          head: [['Indicador de Auditoría', 'Movimientos', 'Monto ($)']],
          body: [
            ['Cobros Activos Procesados en el Turno', String(s.activeIncomeCount), '—'],
            ['Cancelaciones Registradas', String(s.cancelledCount), fmtMXN(s.cancelledAmount)],
            ['Devoluciones Aplicadas', String(s.refundsCount), fmtMXN(s.refundsAmount)]
          ],
          headStyles: makeHeadStyles(LYA.redHead, LYA.redLine),
          bodyStyles: baseBodyStyles,
          alternateRowStyles: { fillColor: LYA.rowAlt },
          columnStyles: {
            0: { cellWidth: usableWidth * 0.56, fontStyle: 'bold', textColor: LYA.textStrong },
            1: { cellWidth: usableWidth * 0.20, halign: 'center', fontStyle: 'bold', textColor: LYA.textStrong },
            2: { cellWidth: usableWidth * 0.24, halign: 'right', fontStyle: 'bold', textColor: LYA.textStrong }
          },
          didParseCell: (data) => {
            if (data.section === 'head') {
              if (data.column.index === 1) data.cell.styles.halign = 'center';
              if (data.column.index === 2) data.cell.styles.halign = 'right';
            }
            if (data.section === 'body' && (data.row.index === 1 || data.row.index === 2) && data.column.index === 2) {
              const val = data.row.index === 1 ? Number(s.cancelledAmount || 0) : Number(s.refundsAmount || 0);
              if (val > 0) data.cell.styles.textColor = [185, 28, 28];
            }
          }
        });
        cursorY = doc.lastAutoTable.finalY + 7;

        // 7. Participación (Morado)
        if (s.participants.length > 0) {
          drawSectionTitle('Participación en Cobros del Turno (' + s.participants.length + ')');
          doc.autoTable({
            startY: cursorY,
            margin: { left: marginX, right: marginX },
            tableWidth: usableWidth,
            theme: 'grid',
            head: [['Personal', 'Cobros', 'Efectivo Neto ($)', 'Transferencias ($)', 'Cancel.']],
            body: s.participants.map((p) => [
              p.fullName,
              String(p.operationsCount),
              fmtMXN(p.cashNet),
              fmtMXN(p.transfers),
              String(p.cancelledCount)
            ]),
            headStyles: makeHeadStyles(LYA.purpleHead, LYA.purpleLine),
            bodyStyles: baseBodyStyles,
            alternateRowStyles: { fillColor: LYA.rowAlt },
            columnStyles: {
              0: { cellWidth: usableWidth * 0.38, fontStyle: 'bold', textColor: LYA.textStrong },
              1: { cellWidth: usableWidth * 0.13, halign: 'center', fontStyle: 'bold' },
              2: { cellWidth: usableWidth * 0.19, halign: 'right', fontStyle: 'bold', textColor: [21, 128, 61] },
              3: { cellWidth: usableWidth * 0.19, halign: 'right', fontStyle: 'bold', textColor: [29, 78, 216] },
              4: { cellWidth: usableWidth * 0.11, halign: 'center', fontStyle: 'bold' }
            },
            didParseCell: (data) => {
              if (data.section === 'head') {
                if (data.column.index === 1 || data.column.index === 4) data.cell.styles.halign = 'center';
                if (data.column.index === 2 || data.column.index === 3) data.cell.styles.halign = 'right';
              }
            }
          });
          cursorY = doc.lastAutoTable.finalY + 7;
        }

        // 8. Denominaciones (Ámbar)
        drawSectionTitle(
          'Desglose de Denominaciones Declaradas (' + s.totalPieces + ' piezas)',
          'Total Contado: ' + fmtMXN(s.countedAmount)
        );
        if (s.denomsUsed.length === 0) {
          ensureSpace(10);
          doc.setFillColor(...LYA.rowAlt);
          doc.setDrawColor(...LYA.gridLine);
          doc.roundedRect(marginX, cursorY, usableWidth, 9, 2, 2, 'FD');
          doc.setFont('helvetica', 'italic');
          doc.setFontSize(8.5);
          doc.setTextColor(...LYA.textMuted);
          doc.text('Se declararon $0.00 en efectivo físico (0 piezas registradas).', marginX + 4, cursorY + 5.7);
          cursorY += 14;
        } else {
          const denomRows = s.denomsUsed.map((d) => [
            d.denom >= 20 ? 'Billete' : 'Moneda',
            '$' + (d.denom < 1 ? '0.50' : d.denom.toLocaleString('es-MX')),
            String(d.count),
            fmtMXN(d.subtotal)
          ]);
          denomRows.push(['TOTAL DECLARADO', s.denomsUsed.length + ' denom.', s.totalPieces + ' pzas', fmtMXN(s.countedAmount)]);

          doc.autoTable({
            startY: cursorY,
            margin: { left: marginX, right: marginX },
            tableWidth: usableWidth,
            theme: 'grid',
            head: [['Tipo', 'Denominación', 'Piezas', 'Subtotal ($)']],
            body: denomRows,
            headStyles: makeHeadStyles(LYA.amberHead, LYA.amberLine),
            bodyStyles: baseBodyStyles,
            alternateRowStyles: { fillColor: LYA.rowAlt },
            columnStyles: {
              0: { cellWidth: usableWidth * 0.28, fontStyle: 'bold', textColor: LYA.textStrong },
              1: { cellWidth: usableWidth * 0.24, halign: 'right', fontStyle: 'bold' },
              2: { cellWidth: usableWidth * 0.20, halign: 'center', fontStyle: 'bold' },
              3: { cellWidth: usableWidth * 0.28, halign: 'right', fontStyle: 'bold', textColor: [21, 128, 61] }
            },
            didParseCell: (data) => {
              if (data.section === 'head') {
                if (data.column.index === 1 || data.column.index === 3) data.cell.styles.halign = 'right';
                if (data.column.index === 2) data.cell.styles.halign = 'center';
              }
              if (data.section === 'body' && data.row.index === denomRows.length - 1) {
                data.cell.styles.fillColor = [254, 243, 199];
                data.cell.styles.fontStyle = 'bold';
                data.cell.styles.textColor = [120, 53, 15];
              }
            }
          });
          cursorY = doc.lastAutoTable.finalY + 7;
        }

        // 9. Observaciones (Café Espresso)
        if (s.openingNotes || s.closingNotes) {
          drawSectionTitle('Observaciones del Turno');
          const noteRows = [];
          if (s.openingNotes) noteRows.push(['Nota de Apertura', s.openingNotes]);
          if (s.closingNotes) noteRows.push(['Observaciones de Cierre', s.closingNotes]);
          doc.autoTable({
            startY: cursorY,
            margin: { left: marginX, right: marginX },
            tableWidth: usableWidth,
            theme: 'grid',
            head: [['Tipo de Nota', 'Detalle']],
            body: noteRows,
            headStyles: makeHeadStyles(LYA.espressoHead, LYA.espressoLine),
            bodyStyles: baseBodyStyles,
            columnStyles: {
              0: { cellWidth: 46, fontStyle: 'bold', fillColor: LYA.rowAlt, textColor: LYA.textStrong },
              1: { cellWidth: usableWidth - 46 }
            }
          });
          cursorY = doc.lastAutoTable.finalY + 7;
        }

        // 10. Firmas + Código de Barras (única ubicación del folio)
        ensureSpace(36);
        doc.setDrawColor(...LYA.gridLine);
        doc.setLineWidth(0.35);
        doc.line(marginX, cursorY, pageWidth - marginX, cursorY);
        cursorY += 5;

        const sigAreaWidth = 114;
        const sigGap = 8;
        const singleSigW = (sigAreaWidth - sigGap) / 2;
        const sigLineY = cursorY + 15.5;

        doc.setDrawColor(148, 163, 184);
        doc.setLineWidth(0.4);
        doc.line(marginX, sigLineY, marginX + singleSigW, sigLineY);
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(8.5);
        doc.setTextColor(...LYA.textStrong);
        const closerLines = doc.splitTextToSize(s.closer, singleSigW);
        doc.text(closerLines, marginX + singleSigW / 2, sigLineY + 4.2, { align: 'center' });
        doc.setFontSize(6.8);
        doc.setTextColor(...LYA.textMuted);
        doc.text('ENTREGÓ · RESPONSABLE DE CIERRE', marginX + singleSigW / 2, sigLineY + 4.2 + closerLines.length * 3.8 + 0.5, { align: 'center' });

        const sig2X = marginX + singleSigW + sigGap;
        doc.setDrawColor(148, 163, 184);
        doc.line(sig2X, sigLineY, sig2X + singleSigW, sigLineY);
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(8.5);
        doc.setTextColor(...LYA.textStrong);
        doc.text('Administración / Dueño', sig2X + singleSigW / 2, sigLineY + 4.2, { align: 'center' });
        doc.setFontSize(6.8);
        doc.setTextColor(...LYA.textMuted);
        doc.text('REVISÓ Y VALIDÓ', sig2X + singleSigW / 2, sigLineY + 8.5, { align: 'center' });

        const bcBoxW = 66;
        const bcBoxH = 28;
        const bcBoxX = pageWidth - marginX - bcBoxW;
        doc.setFillColor(...LYA.headerBg);
        doc.setDrawColor(...LYA.headerBorder);
        doc.setLineWidth(0.35);
        doc.roundedRect(bcBoxX, cursorY, bcBoxW, bcBoxH, 3, 3, 'FD');
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(6.8);
        doc.setTextColor(...LYA.brandEyebrow);
        doc.text('FOLIO DE AUDITORÍA', bcBoxX + bcBoxW / 2, cursorY + 4.3, { align: 'center' });

        if (barcodeObj && barcodeObj.dataUrl) {
          const maxBcW = bcBoxW - 8;
          const maxBcH = 16;
          const ratio = barcodeObj.width / barcodeObj.height;
          let drawW = maxBcW;
          let drawH = drawW / ratio;
          if (drawH > maxBcH) { drawH = maxBcH; drawW = drawH * ratio; }
          doc.addImage(barcodeObj.dataUrl, 'PNG', bcBoxX + (bcBoxW - drawW) / 2, cursorY + 6.2, drawW, drawH);
        }

        doc.setFont('helvetica', 'normal');
        doc.setFontSize(6.5);
        doc.setTextColor(...LYA.textMuted);
        doc.text('Documento inmutable verificado', bcBoxX + bcBoxW / 2, cursorY + 25.6, { align: 'center' });

        // 11. Pie de página minimalista (idéntico a Reportes)
        const totalPages = doc.internal.getNumberOfPages();
        for (let i = 1; i <= totalPages; i++) {
          doc.setPage(i);
          doc.setDrawColor(...LYA.gridLine);
          doc.setLineWidth(0.25);
          doc.line(marginX, pageHeight - 12.5, pageWidth - marginX, pageHeight - 12.5);
          doc.setFont('helvetica', 'normal');
          doc.setFontSize(8);
          doc.setTextColor(...LYA.textMuted);
          doc.text('Lya Pastelería & Cafetería · Reporte Confidencial', marginX, pageHeight - 7.8);
          doc.text('Página ' + i + ' de ' + totalPages, pageWidth - marginX, pageHeight - 7.8, { align: 'right' });
        }

        doc.save('Corte_Caja_LyA_' + s.folio + '.pdf');
      } catch (err) {
        console.error('Error generando PDF vectorial del corte:', err);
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