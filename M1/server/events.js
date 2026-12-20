import { Op } from 'sequelize';
import { ApiError, positiveInteger } from './errors.js';


// Verifică datele trimise pentru un eveniment.
export function eventInput(body, partial = false) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw invalidInput('Corpul cererii trebuie să fie un obiect.');
  }

  const allowedFields = ['title', 'date', 'capacity', 'published'];
  for (const field of Object.keys(body)) {
    if (!allowedFields.includes(field)) {
      throw invalidInput('Câmpuri de eveniment nepermise.');
    }
  }

  const result = {};

  if (!partial || 'title' in body) {
    const title = body.title;

    if (typeof title !== 'string' ||
        title.trim().length < 3 ||
        title.length > 100) {
      throw invalidInput('Titlul trebuie să aibă între 3 și 100 de caractere.');
    }

    result.title = title.trim();
  }

  if (!partial || 'date' in body) {
    if (typeof body.date !== 'string' ||
        !Number.isFinite(Date.parse(body.date))) {
      throw invalidInput('Data nu este validă.');
    }

    result.date = new Date(body.date).toISOString();
  }

  if (!partial || 'capacity' in body) {
    if (typeof body.capacity !== 'number') {
      throw invalidInput('Capacitatea trebuie să fie numerică.');
    }

    result.capacity = positiveInteger(body.capacity, 'Capacitatea');

    if (result.capacity > 10000) {
      throw invalidInput('Capacitatea maximă este 10000.');
    }
  }

  if (!partial || 'published' in body) {
    if (typeof body.published !== 'boolean') {
      throw invalidInput('published trebuie să fie true sau false.');
    }

    result.published = body.published;
  }

  if (Object.keys(result).length === 0) {
    throw invalidInput('Nu ai trimis nicio modificare.');
  }

  return result;
}


function invalidInput(message) {
  return new ApiError(400, 'INVALID_INPUT', message);
}


export function eventsService({ models, write }, record = async () => {}) {
  const { Event } = models;

  async function list(query, user) {
    const allowedFields = ['q', 'sort', 'page', 'pageSize'];

    for (const field of Object.keys(query)) {
      if (!allowedFields.includes(field)) {
        throw invalidInput('Parametru de căutare nepermis.');
      }
    }

    const page = positiveInteger(query.page ?? 1, 'Pagina');
    const pageSize = positiveInteger(query.pageSize ?? 5, 'Mărimea paginii');

    if (pageSize > 50 ||
        page > 10000 ||
        (query.sort && !['date', 'title'].includes(query.sort)) ||
        (query.q && (typeof query.q !== 'string' || query.q.length > 100))) {
      throw invalidInput('Filtre sau paginare invalide.');
    }

    const where = user?.role === 'organizer'
      ? {}
      : { published: true };

    if (query.q) {
      where.title = { [Op.like]: `%${query.q}%` };
    }

    const sortField = query.sort === 'title' ? 'title' : 'date';

    const { rows, count } = await Event.findAndCountAll({
      where,
      order: [[sortField, 'ASC'], ['id', 'ASC']],
      limit: pageSize,
      offset: (page - 1) * pageSize
    });

    return {
      items: rows,
      total: count,
      page,
      pageSize
    };
  }

  async function create(body, actor) {
    const input = eventInput(body);

    return write(async transaction => {
      const event = await Event.create(input, { transaction });

      await record(
        transaction,
        actor,
        'EVENT_CREATED',
        { objectType: 'Event', objectId: event.id }
      );

      return event;
    });
  }

  async function update(id, body, actor) {
    id = positiveInteger(id);
    const input = eventInput(body, true);

    return write(async transaction => {
      const event = await Event.findByPk(id, { transaction });

      if (!event) {
        throw new ApiError(
          404,
          'NOT_FOUND',
          'Evenimentul nu există.'
        );
      }

      if (input.capacity !== undefined &&
          input.capacity < event.allocated) {
        throw new ApiError(
          409,
          'CAPACITY_CONFLICT',
          'Capacitatea este sub numărul locurilor ocupate.'
        );
      }

      await event.update(input, { transaction });

      await record(
        transaction,
        actor,
        'EVENT_UPDATED',
        { objectType: 'Event', objectId: id }
      );

      return event;
    });
  }

  return { list, create, update };
}


