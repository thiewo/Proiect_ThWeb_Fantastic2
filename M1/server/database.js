import { Sequelize, DataTypes } from 'sequelize';
import { mkdir } from 'node:fs/promises';
import path from 'node:path'

export async function createDatabase(storage = process.env.DB_PATH || 'data/app.sqlite') {
if (storage !== ':memory:') await mkdir(path.dirname(storage), { recursive: true });
const db = new Sequelize({ dialect: 'sqlite', storage, logging: false });
const options = { timestamps: false, freezeTableName: true } ;

const User = db.define('User', {
email: { type: DataTypes.STRING, allowNull: false, unique: true },
passwordHash: { type: DataTypes.STRING, allowNull: false },
role: { type: DataTypes.STRING, allowNull: false }
}, options);
const Session = db.define('Session', {
tokenHash: { type: DataTypes.STRING, allowNull: false, unique: true },
expiresAt: { type: DataTypes.BIGINT, allowNull: false }
}, options);


const Event = db.define('Event', {
title: { type: DataTypes.STRING, allowNull: false },
date: { type: DataTypes.STRING, allowNull: false },
capacity: { type: DataTypes.INTEGER, allowNull: false },
allocated: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
published: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false }
}, options);

const Reservation = db.define('Reservation', {
status: { type: DataTypes.STRING, allowNull: false },
expiresAt: { type: DataTypes.BIGINT, allowNull: false }
}, options);
const Ticket = db.define('Ticket', {
status: { type: DataTypes.STRING, allowNull: false },
reservationId: { type: DataTypes.INTEGER, allowNull: false, unique: true }
}, options);

const Audit = db.define('Audit', {
actorId: { type: DataTypes.INTEGER, allowNull: true },
time: { type: DataTypes.BIGINT, allowNull: false },
objectType: { type: DataTypes.STRING, allowNull: false },
objectId: { type: DataTypes.INTEGER, allowNull: false },
action: { type: DataTypes.STRING, allowNull: false },
result: { type: DataTypes.STRING, allowNull: false },
reservationId: { type: DataTypes.INTEGER, allowNull: true },
ticketId: { type: DataTypes.INTEGER, allowNull: true }
}, options);

Session.belongsTo(User, { foreignKey: { name: 'userId', allowNull: false } });
Reservation.belongsTo(User, { foreignKey: { name: 'userId', allowNull: false } });
Reservation.belongsTo(Event, { foreignKey: { name: 'eventId', allowNull: false } });
Ticket.belongsTo(Reservation, { foreignKey: 'reservationId' });
const models = { User, Session, Event, Reservation, Ticket, Audit };
await db.sync();

// SQLite also rejects an invalid counter when a query bypasses the API.
await db.query(`CREATE TRIGGER IF NOT EXISTS event_capacity_insert
BEFORE INSERT ON Event WHEN NEW.capacity < 1 OR NEW.allocated < 0
OR NEW.allocated > NEW.capacity
BEGIN SELECT RAISE(ABORT, 'invalid capacity'); END`);
await db.query(`CREATE TRIGGER IF NOT EXISTS event_capacity_update
BEFORE UPDATE ON Event WHEN NEW.capacity < 1 OR NEW.allocated < 0
OR NEW.allocated > NEW.capacity 
BEGIN SELECT RAISE(ABORT, 'invalid capacity'); END`);

let tail = Promise.resolve();
function write(work) {
const next = tail.then(() => db.transaction({ type: 'IMMEDIATE' }, work));
tail = next.catch(() => {});
return next;
}
return { db, models, write };

}