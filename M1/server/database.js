import { Sequelize, DataTypes } from 'sequelize';
import { mkdirSync } from 'node:fs';
import path from 'node:path';

export async function createDatabase(storagePath = process.env.DB_PATH || 'data/app.sqlite') {
  if (storagePath !== ':memory:') {
    mkdirSync(path.dirname(storagePath), { recursive: true });
  }

  const db = new Sequelize({
    dialect: 'sqlite',
    storage: storagePath,
    logging: false,
    transactionType: 'IMMEDIATE',
  });

  const User = db.define(
    'User',
    {
      id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
      email: { type: DataTypes.STRING, allowNull: false, unique: true },
      role: {
        type: DataTypes.ENUM('student', 'organizer'),
        allowNull: false,
        defaultValue: 'student',
      },
      passwordHash: { type: DataTypes.STRING, allowNull: false },
    },
    { tableName: 'users' }
  );

  const Session = db.define(
    'Session',
    {
      id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
      tokenHash: { type: DataTypes.STRING, allowNull: false, unique: true },
      userId: { type: DataTypes.INTEGER, allowNull: false },
      expiresAt: { type: DataTypes.DATE, allowNull: false },
    },
    { tableName: 'sessions' }
  );

  const Event = db.define(
    'Event',
    {
      id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
      title: { type: DataTypes.STRING, allowNull: false },
      date: { type: DataTypes.STRING, allowNull: false },
      capacity: { type: DataTypes.INTEGER, allowNull: false, validate: { min: 1 } },
      allocated: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0, validate: { min: 0 } },
      published: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
    },
    { tableName: 'events' }
  );

  const Reservation = db.define(
    'Reservation',
    {
      id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
      eventId: { type: DataTypes.INTEGER, allowNull: false },
      userId: { type: DataTypes.INTEGER, allowNull: false },
      quantity: { type: DataTypes.INTEGER, allowNull: false, validate: { min: 1 } },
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

  const Ticket = db.define(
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

  const AuditEvent = db.define(
    'AuditEvent',
    {
      id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
      actorId: { type: DataTypes.INTEGER, allowNull: true },
      action: { type: DataTypes.STRING, allowNull: false },
      objectType: { type: DataTypes.STRING, allowNull: false },
      objectId: { type: DataTypes.INTEGER, allowNull: false },
      details: { type: DataTypes.JSON, allowNull: true },
    },
    {
      tableName: 'audit_events',
      updatedAt: false,
      indexes: [{ fields: ['objectType', 'objectId', 'createdAt'] }],
    }
  );

  User.hasMany(Session, { foreignKey: 'userId' });
  Session.belongsTo(User, { foreignKey: 'userId' });

  Event.hasMany(Reservation, { foreignKey: 'eventId' });
  Reservation.belongsTo(Event, { foreignKey: 'eventId' });

  User.hasMany(Reservation, { foreignKey: 'userId' });
  Reservation.belongsTo(User, { foreignKey: 'userId' });

  Reservation.hasOne(Ticket, { foreignKey: 'reservationId' });
  Ticket.belongsTo(Reservation, { foreignKey: 'reservationId' });

  await db.authenticate();
  await db.query('PRAGMA foreign_keys = ON;');
  await db.query('PRAGMA busy_timeout = 5000;');
  await db.sync();

  async function write(work) {
    return db.transaction({ type: 'IMMEDIATE' }, work);
  }

  return {
    db,
    models: { User, Session, Event, Reservation, Ticket, AuditEvent },
    write,
  };
}
