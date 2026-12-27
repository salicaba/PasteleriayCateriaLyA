// backend/src/config/associations.js
import Order from '../modules/pos/Order.model.js';
import OrderItem from '../modules/pos/OrderItem.model.js';
import Product from '../modules/menu/Product.model.js';
import Promotion from '../modules/menu/Promotion.model.js';
import Table from '../modules/pos/Table.model.js';
import Category from '../modules/menu/Category.model.js';
import Variant from '../modules/menu/Variant.model.js';
import PasteleriaOrder from '../modules/pasteleria/PasteleriaOrder.model.js';
import Transaction from '../modules/cash/Transaction.model.js';
import CashShift from '../modules/cash/CashShift.model.js';
import SavedReport from '../modules/reports/SavedReport.model.js';
import User from '../modules/users/User.model.js';

// Módulo de Inventario
import InventoryItem from '../modules/inventory/InventoryItem.model.js';
import InventoryTransaction from '../modules/inventory/InventoryTransaction.model.js';
import InventoryReconciliation from '../modules/inventory/InventoryReconciliation.model.js';
import InventoryReconciliationDetail from '../modules/inventory/InventoryReconciliationDetail.model.js';

export const setupAssociations = () => {
  // ==========================================
  // RELACIONES ACTUALES (POS, MENÚ Y CAJA)
  // ==========================================
  Order.hasMany(OrderItem, { foreignKey: 'orderId', as: 'items' });
  OrderItem.belongsTo(Order, { foreignKey: 'orderId', as: 'order' });

  Table.hasMany(Order, { foreignKey: 'tableId', as: 'orders' });
  Order.belongsTo(Table, { foreignKey: 'tableId', as: 'table' });

  Category.hasMany(Product, { foreignKey: 'categoryId', as: 'products' });
  Product.belongsTo(Category, { foreignKey: 'categoryId', as: 'category' });

  Product.hasMany(OrderItem, { foreignKey: 'productId', as: 'orderItems' });
  OrderItem.belongsTo(Product, { foreignKey: 'productId', as: 'product' });

  Product.hasMany(Variant, { foreignKey: 'productId', as: 'variants' });
  Variant.belongsTo(Product, { foreignKey: 'productId', as: 'product' });

  Transaction.belongsTo(User, { foreignKey: 'createdBy', as: 'creator' });
  Transaction.belongsTo(User, { foreignKey: 'cancelledBy', as: 'canceller' });

  // ==========================================
  // RELACIONES: TURNOS Y CORTE DE CAJA
  // ==========================================
  CashShift.belongsTo(User, { foreignKey: 'openedBy', as: 'opener' });
  CashShift.belongsTo(User, { foreignKey: 'closedBy', as: 'closer' });
  CashShift.belongsTo(User, { foreignKey: 'closingStartedBy', as: 'closingStarter' });
  User.hasMany(CashShift, { foreignKey: 'openedBy', as: 'openedShifts' });
  User.hasMany(CashShift, { foreignKey: 'closedBy', as: 'closedShifts' });

  CashShift.hasMany(Transaction, { foreignKey: 'shiftId', as: 'transactions' });
  Transaction.belongsTo(CashShift, { foreignKey: 'shiftId', as: 'shift' });

  // ==========================================
  // RELACIONES: REPORTES GUARDADOS (CIERRES)
  // ==========================================
  SavedReport.belongsTo(User, { foreignKey: 'createdBy', as: 'creator' });
  User.hasMany(SavedReport, { foreignKey: 'createdBy', as: 'savedReports' });

  // ==========================================
  // RELACIONES: PROMOCIONES (MOTOR GLOBAL Y ESPECÍFICO)
  // ==========================================
  Product.hasMany(Promotion, { foreignKey: 'productId', as: 'promotions' });
  Promotion.belongsTo(Product, { foreignKey: 'productId', as: 'product', constraints: false });

  // ==========================================
  // RELACIONES: CONTROL DE INVENTARIO
  // ==========================================
  InventoryItem.hasMany(InventoryTransaction, { foreignKey: 'inventoryItemId', as: 'transactions' });
  InventoryTransaction.belongsTo(InventoryItem, { foreignKey: 'inventoryItemId', as: 'item' });

  User.hasMany(InventoryTransaction, { foreignKey: 'userId', as: 'inventoryMovements' });
  InventoryTransaction.belongsTo(User, { foreignKey: 'userId', as: 'user' });

  // ==========================================
  // RELACIONES: ARQUEO DE INVENTARIO
  // ==========================================
  User.hasMany(InventoryReconciliation, { foreignKey: 'userId', as: 'reconciliations' });
  InventoryReconciliation.belongsTo(User, { foreignKey: 'userId', as: 'user' });

  InventoryReconciliation.hasMany(InventoryReconciliationDetail, { foreignKey: 'reconciliationId', as: 'details' });
  InventoryReconciliationDetail.belongsTo(InventoryReconciliation, { foreignKey: 'reconciliationId', as: 'reconciliation' });

  InventoryItem.hasMany(InventoryReconciliationDetail, { foreignKey: 'inventoryItemId', as: 'reconciliationDetails' });
  InventoryReconciliationDetail.belongsTo(InventoryItem, { foreignKey: 'inventoryItemId', as: 'inventoryItem' });

  console.log('🔗 Asociaciones de Sequelize configuradas correctamente.');
};