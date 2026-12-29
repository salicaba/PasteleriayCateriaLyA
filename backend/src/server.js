//backend/src/server.js
import 'dotenv/config'; // 🔥 ESTA ES LA LLAVE MÁGICA
import http from 'http';
import app from './app.js';
import sequelize from './config/database.js';
import { setupAssociations } from './config/associations.js';
import { initSocket } from './config/socket.js';

import Product from './modules/menu/Product.model.js';
import GlobalOption from './modules/menu/GlobalOption.model.js';
import './modules/settings/BusinessConfig.model.js';
import './modules/users/User.model.js';
import PasteleriaOrder from './modules/pasteleria/PasteleriaOrder.model.js';
import Transaction from './modules/cash/Transaction.model.js';
import CashShift from './modules/cash/CashShift.model.js';
import OrderItem from './modules/pos/OrderItem.model.js';

const PORT = process.env.PORT || 4000;
const server = http.createServer(app);

initSocket(server);

// 🔥 CORRECCIÓN: Convertimos esto en la función principal de arranque
async function startServer() {
  try {
    // 1. Probar la conexión a Supabase
    await sequelize.authenticate();
    console.log('✅ Conexión a Supabase (PostgreSQL) establecida.');

    // 2. Ejecutar las relaciones ANTES de sincronizar
    setupAssociations();
    console.log('🔗 Asociaciones de Sequelize configuradas correctamente.');

    // 🔥 FIX QUIRÚRGICO: Forzamos a PostgreSQL a quitar el candado NOT NULL
    try {
      await sequelize.query('ALTER TABLE promotions ALTER COLUMN "productId" DROP NOT NULL;');
      console.log('🔓 Candado NOT NULL removido de productId con éxito.');
    } catch (err) {
      // Lo ignoramos silenciosamente si el candado ya no existe
    }

    // 3. Sincronizar esquemas (Bloquea hasta que termine)
    console.log('⏳ Sincronizando esquemas con la nube...');
    await sequelize.sync({ alter: true });

    // 🔥 ÍNDICE ÚNICO PARCIAL PARA SKU (solo productos activos y con SKU no vacío)
    try {
      const rawTable = Product.getTableName();
      const tableName = typeof rawTable === 'string' ? rawTable : rawTable.tableName;
      await sequelize.query(`
        CREATE UNIQUE INDEX IF NOT EXISTS products_active_sku_unique_idx
        ON "${tableName}" (UPPER(TRIM(sku)))
        WHERE sku IS NOT NULL AND TRIM(sku) <> '' AND "isActive" = true;
      `);
      console.log('🏷️ Índice único de SKU verificado correctamente.');
    } catch (err) {
      console.warn('⚠️ Aviso al verificar índice de SKU:', err.message);
    }

    // 🔒 ÍNDICE ÚNICO PARCIAL PARA TURNO ABIERTO (solo 1 OPEN; permite múltiples CLOSING en conteo)
    try {
      const rawShiftTable = CashShift.getTableName();
      const shiftTableName = typeof rawShiftTable === 'string' ? rawShiftTable : rawShiftTable.tableName;
      await sequelize.query(`
        CREATE UNIQUE INDEX IF NOT EXISTS idx_cash_shifts_single_open
        ON "${shiftTableName}" ((1))
        WHERE (status = 'OPEN'::"enum_CashShifts_status");
      `);
      console.log('🔐 Índice único de turno OPEN verificado correctamente.');
    } catch (err) {
      console.warn('⚠️ Aviso al verificar índice de CashShifts:', err.message);
    }

    console.log('✅ Base de datos lista y actualizada en Supabase.');

    // 4. 🔥 AHORA SÍ: Abrimos las puertas para que el Frontend se conecte
    server.listen(PORT, () => {
      console.log(`🚀 Servidor HTTP y WebSockets corriendo en puerto ${PORT}`);
    });

  } catch (error) {
    console.error('❌ Error crítico al arrancar el servidor:', error);
  }
}

// Iniciar el ciclo de arranque
startServer();