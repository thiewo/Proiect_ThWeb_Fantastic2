import { hashPassword } from './security.js';




/*export async function seedData(context) {
  const { Event } = context.models;

  await context.write(async transaction => {
    const count = await Event.count({ transaction });
    if (count !== 0) return;

    await Event.create({
      title: 'Eveniment demonstrativ',
      date: '2027-05-15',
      capacity: 25,
      allocated: 0,
      published: true
    }, { transaction });
  });
}*/

export async function seedData({ models }) {
  if (await models.User.count() === 0) {
    for (const [email, role] of [
      ['student1@example.test', 'student'],
      ['student2@example.test', 'student'],
      ['organizator@example.test', 'organizer']
    ]) {
      await models.User.create({ email, role, passwordHash: hashPassword('DemoParola123!') });
    }
  }
  if (await models.Event.count() === 0) {
    await models.Event.bulkCreate([
      { title: 'Atelier olarit', date: '2026-12-10', capacity: 5, published: true },
      { title: 'Atelier pictura', date: '2027-03-12', capacity: 10, published: true },
      { title: 'Concert caritabil', date: '2027-04-02', capacity: 20, published: true },
      { title: 'Eveniment în pregătire', date: '2027-11-22', capacity: 8, published: false }
    ]);
  }
}
