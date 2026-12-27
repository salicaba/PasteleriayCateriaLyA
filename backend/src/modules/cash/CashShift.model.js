// backend/src/modules/cash/CashShift.model.js
import { DataTypes } from 'sequelize';
import sequelize from '../../config/database.js';

const CashShift = sequelize.define('CashShift', {
  id: {
    type: DataTypes.UUID,
    defaultValue: DataTypes.UUIDV4,
    primaryKey: true,
  },
  folio: {
    type: DataTypes.STRING,
    allowNull: false,
    unique: true,
  },
  status: {
    type: DataTypes.ENUM('OPEN', 'CLOSING', 'CLOSED'),
    allowNull: false,
    defaultValue: 'OPEN',
  },

  // Apertura
  openedBy: {
    type: DataTypes.UUID,
    allowNull: false,
  },
  openedAt: {
    type: DataTypes.DATE,
    allowNull: false,
    defaultValue: DataTypes.NOW,
  },
  openingAmount: {
    type: DataTypes.DECIMAL(10, 2),
    allowNull: false,
    defaultValue: 0,
  },
  openingNotes: {
    type: DataTypes.TEXT,
    allowNull: true,
  },

  // Proceso intermedio de corte (conteo ciego en curso)
  closingStartedBy: {
    type: DataTypes.UUID,
    allowNull: true,
  },
  closingStartedAt: {
    type: DataTypes.DATE,
    allowNull: true,
  },

  // Cierre ciego definitivo
  closedBy: {
    type: DataTypes.UUID,
    allowNull: true,
  },
  closedAt: {
    type: DataTypes.DATE,
    allowNull: true,
  },
  countedAmount: {
    type: DataTypes.DECIMAL(10, 2),
    allowNull: true,
  },
  denominations: {
    type: DataTypes.JSONB,
    allowNull: true,
  },
  closingNotes: {
    type: DataTypes.TEXT,
    allowNull: true,
  },

  // Snapshot inmutable calculado al cerrar
  expectedCash: {
    type: DataTypes.DECIMAL(10, 2),
    allowNull: true,
  },
  difference: {
    type: DataTypes.DECIMAL(10, 2),
    allowNull: true,
  },
  cashSalesTotal: {
    type: DataTypes.DECIMAL(10, 2),
    allowNull: false,
    defaultValue: 0,
  },
  cashRefundsTotal: {
    type: DataTypes.DECIMAL(10, 2),
    allowNull: false,
    defaultValue: 0,
  },
  cafeteriaCashTotal: {
    type: DataTypes.DECIMAL(10, 2),
    allowNull: false,
    defaultValue: 0,
  },
  pasteleriaCashTotal: {
    type: DataTypes.DECIMAL(10, 2),
    allowNull: false,
    defaultValue: 0,
  },
  transferTotal: {
    type: DataTypes.DECIMAL(10, 2),
    allowNull: false,
    defaultValue: 0,
  },
  transferCafeteriaTotal: {
    type: DataTypes.DECIMAL(10, 2),
    allowNull: false,
    defaultValue: 0,
  },
  transferPasteleriaTotal: {
    type: DataTypes.DECIMAL(10, 2),
    allowNull: false,
    defaultValue: 0,
  },
  cardTotal: {
    type: DataTypes.DECIMAL(10, 2),
    allowNull: false,
    defaultValue: 0,
  },
  cancelledCount: {
    type: DataTypes.INTEGER,
    allowNull: false,
    defaultValue: 0,
  },
  cancelledAmount: {
    type: DataTypes.DECIMAL(10, 2),
    allowNull: false,
    defaultValue: 0,
  },
  refundsCount: {
    type: DataTypes.INTEGER,
    allowNull: false,
    defaultValue: 0,
  },
  refundsAmount: {
    type: DataTypes.DECIMAL(10, 2),
    allowNull: false,
    defaultValue: 0,
  },
  auditSnapshot: {
    type: DataTypes.JSONB,
    allowNull: true,
  },
}, {
  timestamps: true,
  tableName: 'CashShifts',
});

export default CashShift;