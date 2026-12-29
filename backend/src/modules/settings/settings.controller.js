// backend/src/modules/settings/settings.controller.js
import BusinessConfig from './BusinessConfig.model.js';
import { getIO } from '../../config/socket.js';

const JSON_CONFIG_KEYS = [
  'bank_accounts',
  'printer_config',
  'barcode_config',
  'disabled_qrs',
  'pasteleria_config',
];

const BOOLEAN_CONFIG_KEYS = ['cash_employee_view_enabled'];

export const getConfig = async (req, res) => {
  try {
    const configs = await BusinessConfig.findAll();

    // 🔥 Objeto con valores predeterminados seguros blindado
    const result = {
      bank_accounts: [],
      whatsapp_number: '',
      printer_config: { enabled: false, type: 'usb', interface: '' },
      barcode_config: { autoAdd: true },
      disabled_qrs: [],
      pasteleria_config: { categorias: [], tamanos: [], sabores: [] },
      cash_employee_view_enabled: false,
    };

    configs.forEach((config) => {
      if (JSON_CONFIG_KEYS.includes(config.key)) {
        try {
          result[config.key] = JSON.parse(config.value);
        } catch (e) {
          result[config.key] =
            config.key === 'bank_accounts' || config.key === 'disabled_qrs' ? [] : {};
        }
      } else if (BOOLEAN_CONFIG_KEYS.includes(config.key)) {
        result[config.key] = config.value === 'true' || config.value === true;
      } else {
        result[config.key] = config.value;
      }
    });

    res.json(result);
  } catch (error) {
    console.error('Error al obtener ajustes:', error);
    res.status(500).json({ message: 'Error al obtener configuración' });
  }
};

export const updateConfig = async (req, res) => {
  try {
    const updates = { ...(req.body || {}) };

    // Candado: solo un Administrador puede activar/desactivar la vista de movimientos para Empleados
    if (
      Object.prototype.hasOwnProperty.call(updates, 'cash_employee_view_enabled') &&
      req.user?.role !== 'Administrador'
    ) {
      return res.status(403).json({
        message: 'Solo un Administrador puede cambiar los permisos de visualización de Caja.',
      });
    }

    const normalizedUpdates = {};

    for (const [key, value] of Object.entries(updates)) {
      let valueToSave = value;
      let emitValue = value;

      if (BOOLEAN_CONFIG_KEYS.includes(key)) {
        const boolVal = value === true || value === 'true';
        valueToSave = String(boolVal);
        emitValue = boolVal;
      } else if (JSON_CONFIG_KEYS.includes(key) || (typeof value === 'object' && value !== null)) {
        valueToSave = JSON.stringify(value);
      }

      await BusinessConfig.upsert({
        key,
        value: String(valueToSave),
      });

      normalizedUpdates[key] = emitValue;
    }

    const io = getIO();
    if (io) {
      io.emit('config:update', normalizedUpdates);
      io.emit('business_config_updated');
      io.emit('pos:update');
    }

    res.json({
      message: 'Configuración guardada exitosamente',
      updates: normalizedUpdates,
    });
  } catch (error) {
    console.error('Error al guardar ajustes:', error);
    res.status(500).json({ message: 'Error al actualizar la configuración' });
  }
};

export const getQrStatus = async (req, res) => {
  try {
    const config = await BusinessConfig.findOne({ where: { key: 'qr_service_active' } });
    res.json({ active: config ? config.value === 'true' : true });
  } catch (error) {
    res.status(500).json({ message: 'Error al obtener estado del QR' });
  }
};

export const setQrStatus = async (req, res) => {
  try {
    const { active } = req.body;
    const [config, created] = await BusinessConfig.findOrCreate({
      where: { key: 'qr_service_active' },
      defaults: { value: String(active) },
    });

    if (!created) {
      config.value = String(active);
      await config.save();
    }

    const io = getIO();
    if (io) {
      io.emit('config:update', { qr_service_active: String(active) });
      io.emit('qr:status_changed', active);
      io.emit('pos:update');
    }

    res.json({ active: config.value === 'true' });
  } catch (error) {
    console.error('Error al actualizar estado del QR:', error);
    res.status(500).json({ message: 'Error al actualizar estado del QR' });
  }
};