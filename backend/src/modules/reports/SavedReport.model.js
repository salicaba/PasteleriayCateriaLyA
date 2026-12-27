// backend/src/modules/reports/SavedReport.model.js
import { DataTypes } from 'sequelize';
import sequelize from '../../config/database.js';

const SavedReport = sequelize.define('SavedReport', {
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
  title: {
    type: DataTypes.STRING,
    allowNull: false,
  },
  notes: {
    type: DataTypes.TEXT,
    allowNull: true,
  },
  startDate: {
    type: DataTypes.STRING(20),
    allowNull: false,
  },
  endDate: {
    type: DataTypes.STRING(20),
    allowNull: false,
  },
  periodLabel: {
    type: DataTypes.STRING,
    allowNull: false,
  },
  productFilter: {
    type: DataTypes.STRING(50),
    allowNull: false,
    defaultValue: 'ALL',
  },
  totalIncome: {
    type: DataTypes.DECIMAL(12, 2),
    allowNull: false,
    defaultValue: 0,
  },
  totalOpex: {
    type: DataTypes.DECIMAL(12, 2),
    allowNull: false,
    defaultValue: 0,
  },
  totalMermas: {
    type: DataTypes.DECIMAL(12, 2),
    allowNull: false,
    defaultValue: 0,
  },
  netProfit: {
    type: DataTypes.DECIMAL(12, 2),
    allowNull: false,
    defaultValue: 0,
  },
  ticketPromedio: {
    type: DataTypes.DECIMAL(12, 2),
    allowNull: false,
    defaultValue: 0,
  },
  snapshot: {
    type: DataTypes.JSONB,
    allowNull: false,
  },
  createdBy: {
    type: DataTypes.UUID,
    allowNull: true,
  },
}, {
  timestamps: true,
  tableName: 'SavedReports',
});

export default SavedReport;