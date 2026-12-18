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

['student1@example.test', 'student'],
['student2@example.test', 'student'],
['organizator@example.test', 'organizer']