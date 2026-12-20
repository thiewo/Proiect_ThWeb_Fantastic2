import { Sequelize, DataTypes } from 'sequelize';
import path from 'node:path';

const storagePath = process.env.DATABASE_PATH || path.join(process.cwd(), 'data', 'app.sqlite');

export const sequelize = new Sequelize({
  dialect: 'sqlite',
  storage: storagePath,
  logging: false,
  transactionType: 'IMMEDIATE',
});

export const User = sequelize.define(
  'User',
  {
    id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
    email: { type: DataTypes.STRING, allowNull: false, unique: true },
    name: { type: DataTypes.STRING, allowNull: false },
    passwordHash: { type: DataTypes.STRING, allowNull: false },
    role: {
      type: DataTypes.ENUM('student', 'organizer'),
      allowNull: false,
      defaultValue: 'student',
    },
  },
  { tableName: 'users' }
);

export const Event = sequelize.define(
  'Event',
  {
    id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
    title: { type: DataTypes.STRING, allowNull: false },
    description: { type: DataTypes.TEXT, allowNull: false, defaultValue: '' },
    startsAt: { type: DataTypes.DATE, allowNull: false },
    capacity: {
      type: DataTypes.INTEGER,
      allowNull: false,
      validate: { min: 1 },
    },
    status: {
      type: DataTypes.ENUM('DRAFT', 'PUBLISHED', 'CANCELLED'),
      allowNull: false,
      defaultValue: 'PUBLISHED',
    },
    organizerId: { type: DataTypes.INTEGER, allowNull: false },
  },
  { tableName: 'events' }
);

export const Reservation = sequelize.define(
  'Reservation',
  {
    id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
    eventId: { type: DataTypes.INTEGER, allowNull: false },
    userId: { type: DataTypes.INTEGER, allowNull: false },
    quantity: {
      type: DataTypes.INTEGER,
      allowNull: false,
      validate: { min: 1 },
    },
    status: {
      type: DataTypes.ENUM('PENDING', 'CONFIRMED', 'CANCELLED', 'EXPIRED'),
      allowNull: false,
      defaultValue: 'PENDING',
    },
    expiresAt: { type: DataTypes.DATE, allowNull: false },
  },
  {
    tableName: 'reservations',
    indexes: [{ fields: ['eventId', 'status', 'expiresAt'] }],
  }
);

export const Ticket = sequelize.define(
  'Ticket',
  {
    id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
    code: { type: DataTypes.STRING, allowNull: false, unique: true },
    eventId: { type: DataTypes.INTEGER, allowNull: false },
    reservationId: { type: DataTypes.INTEGER, allowNull: false, unique: true },
    userId: { type: DataTypes.INTEGER, allowNull: false },
    quantity: { type: DataTypes.INTEGER, allowNull: false, validate: { min: 1 } },
    status: {
      type: DataTypes.ENUM('VALID', 'CANCELLED'),
      allowNull: false,
      defaultValue: 'VALID',
    },
  },
  { tableName: 'tickets' }
);

export const AuditLog = sequelize.define(
  'AuditLog',
  {
    id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
    entityType: {
      type: DataTypes.ENUM('EVENT', 'RESERVATION', 'TICKET'),
      allowNull: false,
    },
    entityId: { type: DataTypes.INTEGER, allowNull: false },
    action: { type: DataTypes.STRING, allowNull: false },
    actorId: { type: DataTypes.INTEGER, allowNull: true },
    previousState: { type: DataTypes.JSON, allowNull: true },
    newState: { type: DataTypes.JSON, allowNull: false },
    reason: { type: DataTypes.STRING, allowNull: true },
  },
  {
    tableName: 'audit_logs',
    updatedAt: false, // append-only
    indexes: [{ fields: ['entityType', 'entityId', 'createdAt'] }],
  }
);

User.hasMany(Event, { foreignKey: 'organizerId', as: 'organizedEvents' });
Event.belongsTo(User, { foreignKey: 'organizerId', as: 'organizer' });

Event.hasMany(Reservation, { foreignKey: 'eventId', as: 'reservations' });
Reservation.belongsTo(Event, { foreignKey: 'eventId', as: 'event' });

User.hasMany(Reservation, { foreignKey: 'userId', as: 'reservations' });
Reservation.belongsTo(User, { foreignKey: 'userId', as: 'user' });

Reservation.hasOne(Ticket, { foreignKey: 'reservationId', as: 'ticket' });
Ticket.belongsTo(Reservation, { foreignKey: 'reservationId', as: 'reservation' });

export async function initDatabase({ force = false } = {}) {
  await sequelize.authenticate();
  await sequelize.query('PRAGMA foreign_keys = ON;');
  await sequelize.query('PRAGMA busy_timeout = 5000;');
  await sequelize.sync({ force });
}
