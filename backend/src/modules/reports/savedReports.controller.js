// backend/src/modules/reports/savedReports.controller.js
import { Op } from 'sequelize';
import SavedReport from './SavedReport.model.js';
import User from '../users/User.model.js';
import { getIO } from '../../config/socket.js';
import {
  signReportShare,
  verifyReportShare,
  buildPublicReportShareUrl,
  sendSavedReportEmail,
  renderSavedReportHtml,
} from './savedReport.share.js';

const emitSocketSafe = (event, payload) => {
  try {
    const io = getIO();
    if (io) io.emit(event, payload);
  } catch (err) {
    console.warn(`⚠️ Socket.io no está listo para emitir ${event}:`, err.message);
  }
};

const getMexicoLocalParts = (date = new Date()) => {
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Mexico_City',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  const parts = Object.fromEntries(formatter.formatToParts(date).map((p) => [p.type, p.value]));
  return {
    year: parts.year,
    month: parts.month,
    day: parts.day,
    dateStr: `${parts.year}-${parts.month}-${parts.day}`,
  };
};

const generateReportFolio = async () => {
  const { year, month, day, dateStr } = getMexicoLocalParts();
  const startOfDay = new Date(`${dateStr}T00:00:00.000-06:00`);
  const endOfDay = new Date(`${dateStr}T23:59:59.999-06:00`);

  const todayCount = await SavedReport.count({
    where: { createdAt: { [Op.between]: [startOfDay, endOfDay] } },
  });

  const seq = String(todayCount + 1).padStart(2, '0');
  const suffix = Date.now().toString().slice(-3);
  return `REP-${year.slice(-2)}${month}${day}-${seq}-${suffix}`;
};

const attachShareMeta = (reportInstance) => {
  if (!reportInstance) return reportInstance;
  const plain =
    typeof reportInstance.toJSON === 'function' ? reportInstance.toJSON() : { ...reportInstance };
  if (plain.id) {
    plain.shareSig = signReportShare(plain.id);
  }
  return plain;
};

/**
 * GET /api/reports/saved
 * Lista ligera del historial de reportes guardados (sin el JSON completo del snapshot).
 */
export const getSavedReports = async (req, res) => {
  try {
    const { startDate, endDate } = req.query;
    const whereClause = {};

    if (startDate && endDate) {
      const start = new Date(`${startDate}T00:00:00.000-06:00`);
      const end = new Date(`${endDate}T23:59:59.999-06:00`);
      whereClause.createdAt = { [Op.between]: [start, end] };
    } else if (startDate) {
      whereClause.createdAt = { [Op.gte]: new Date(`${startDate}T00:00:00.000-06:00`) };
    } else if (endDate) {
      whereClause.createdAt = { [Op.lte]: new Date(`${endDate}T23:59:59.999-06:00`) };
    }

    const reports = await SavedReport.findAll({
      where: whereClause,
      attributes: { exclude: ['snapshot'] },
      include: [{ model: User, as: 'creator', attributes: ['id', 'fullName', 'username', 'role'] }],
      order: [['createdAt', 'DESC']],
    });

    return res.json(reports.map(attachShareMeta));
  } catch (error) {
    console.error('❌ ERROR EN getSavedReports:', error);
    return res.status(500).json({ message: 'Error al obtener reportes guardados', error: error.message });
  }
};

/**
 * POST /api/reports/saved
 * Archiva una foto inmutable del reporte financiero actual.
 */
export const createSavedReport = async (req, res) => {
  try {
    const { title, notes, startDate, endDate, periodLabel, productFilter, snapshot } = req.body || {};

    const cleanTitle = String(title || '').trim();
    if (!cleanTitle) {
      return res.status(400).json({ message: 'Escribe un nombre para identificar este reporte.' });
    }
    if (!startDate || !endDate || !snapshot || !snapshot.kpis) {
      return res.status(400).json({ message: 'Faltan datos del periodo o métricas para guardar el reporte.' });
    }

    const folio = await generateReportFolio();
    const kpis = snapshot.kpis || {};

    const created = await SavedReport.create({
      folio,
      title: cleanTitle.slice(0, 120),
      notes: notes ? String(notes).trim().slice(0, 600) : null,
      startDate: String(startDate).trim(),
      endDate: String(endDate).trim(),
      periodLabel: String(periodLabel || `${startDate} al ${endDate}`).trim(),
      productFilter: String(productFilter || 'ALL').trim(),
      totalIncome: Number(kpis.totalIncome || 0),
      totalOpex: Number(kpis.totalOpex || 0),
      totalMermas: Number(kpis.totalMermas || 0),
      netProfit: Number(kpis.netProfit || 0),
      ticketPromedio: Number(kpis.ticketPromedio || 0),
      snapshot,
      createdBy: req.user?.id || null,
    });

    const fullReport = await SavedReport.findByPk(created.id, {
      include: [{ model: User, as: 'creator', attributes: ['id', 'fullName', 'username', 'role'] }],
    });

    const withShare = attachShareMeta(fullReport);
    emitSocketSafe('reports:saved_updated', { action: 'created', reportId: created.id });

    return res.status(201).json({
      message: 'Reporte archivado correctamente.',
      report: withShare,
    });
  } catch (error) {
    console.error('❌ ERROR EN createSavedReport:', error);
    return res.status(500).json({ message: 'Error al guardar el reporte', error: error.message });
  }
};

/**
 * GET /api/reports/saved/:id
 * Obtiene el reporte completo (incluyendo snapshot) para ver en detalle o exportar PDF/Excel.
 */
export const getSavedReportById = async (req, res) => {
  try {
    const { id } = req.params;
    const report = await SavedReport.findByPk(id, {
      include: [{ model: User, as: 'creator', attributes: ['id', 'fullName', 'username', 'role'] }],
    });

    if (!report) {
      return res.status(404).json({ message: 'Reporte guardado no encontrado.' });
    }

    return res.json(attachShareMeta(report));
  } catch (error) {
    console.error('❌ ERROR EN getSavedReportById:', error);
    return res.status(500).json({ message: 'Error al obtener el detalle del reporte', error: error.message });
  }
};

/**
 * POST /api/reports/saved/:id/email
 * Envía el reporte guardado por correo vía Brevo (a un correo específico o a todos los Administradores).
 */
export const emailSavedReport = async (req, res) => {
  try {
    const { id } = req.params;
    const { targetEmail } = req.body || {};

    const report = await SavedReport.findByPk(id, {
      include: [{ model: User, as: 'creator', attributes: ['id', 'fullName', 'username', 'role'] }],
    });

    if (!report) {
      return res.status(404).json({ message: 'Reporte guardado no encontrado.' });
    }

    const shareUrl = buildPublicReportShareUrl(req, report.id);
    const result = await sendSavedReportEmail({ report, shareUrl, targetEmail });

    return res.json({
      message: targetEmail
        ? `Reporte enviado correctamente a ${String(targetEmail).trim()}`
        : `Reporte enviado correctamente a ${result.sentCount} administrador(es)`,
      ...result,
    });
  } catch (error) {
    if (error.statusCode) {
      return res.status(error.statusCode).json({ message: error.message });
    }
    console.error('❌ ERROR EN emailSavedReport:', error);
    return res.status(500).json({ message: 'Error al enviar el reporte por correo', error: error.message });
  }
};

/**
 * DELETE /api/reports/saved/:id
 * Elimina un reporte guardado del archivo (solo Administrador).
 */
export const deleteSavedReport = async (req, res) => {
  try {
    const { id } = req.params;
    const report = await SavedReport.findByPk(id);
    if (!report) {
      return res.status(404).json({ message: 'Reporte guardado no encontrado.' });
    }

    await report.destroy();
    emitSocketSafe('reports:saved_updated', { action: 'deleted', reportId: id });

    return res.json({ message: 'Reporte eliminado del historial.', id });
  } catch (error) {
    console.error('❌ ERROR EN deleteSavedReport:', error);
    return res.status(500).json({ message: 'Error al eliminar el reporte guardado', error: error.message });
  }
};

/**
 * GET /api/reports/saved/:id/share?sig=...
 * PÚBLICO CON FIRMA HMAC: Vista web oficial e inmutable + descarga PDF Carta.
 */
export const shareSavedReport = async (req, res) => {
  try {
    const { id } = req.params;
    const { sig } = req.query;

    if (!verifyReportShare(id, sig)) {
      return res
        .status(403)
        .send('<h2 style="font-family:sans-serif;text-align:center;margin-top:40px;">Enlace de reporte inválido o no autorizado.</h2>');
    }

    const report = await SavedReport.findByPk(id, {
      include: [{ model: User, as: 'creator', attributes: ['id', 'fullName', 'username', 'role'] }],
    });

    if (!report) {
      return res
        .status(404)
        .send('<h2 style="font-family:sans-serif;text-align:center;margin-top:40px;">Reporte no encontrado o eliminado.</h2>');
    }

    return res.status(200).send(renderSavedReportHtml(report));
  } catch (error) {
    console.error('❌ ERROR EN shareSavedReport:', error);
    return res
      .status(500)
      .send('<h3 style="font-family:sans-serif;text-align:center;margin-top:40px;">Error al renderizar el reporte financiero.</h3>');
  }
};