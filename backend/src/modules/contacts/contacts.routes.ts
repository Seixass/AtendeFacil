import { Router } from 'express';
import { z } from 'zod';
import { conflict, notFound } from '../../shared/errors';
import { getPrisma } from '../../shared/prisma';
import { auth, authenticate } from '../auth/auth.middleware';

export const contactsRouter = Router();
contactsRouter.use('/contacts', authenticate);

const idParam = z.object({ id: z.string().uuid() });
// Telefone internacional só com dígitos (E.164 sem "+"), 8 a 15 dígitos.
const waId = z
  .string()
  .transform((v) => v.replace(/\D/g, ''))
  .pipe(z.string().regex(/^\d{8,15}$/, 'Telefone inválido'));
const name = z.string().trim().min(1).max(100);

function searchConditions(search: string) {
  const digits = search.replace(/\D/g, '');
  return [
    { name: { contains: search, mode: 'insensitive' as const } },
    ...(digits ? [{ waId: { contains: digits } }] : []),
    { bsuid: { contains: search, mode: 'insensitive' as const } },
  ];
}

const select = { id: true, waId: true, bsuid: true, name: true, createdAt: true } as const;

contactsRouter.get('/contacts', async (req, res) => {
  const { tenantId } = auth(req);
  const { search, limit } = z
    .object({
      search: z.string().trim().max(100).optional(),
      limit: z.coerce.number().int().min(1).max(100).default(50),
    })
    .parse(req.query);
  const contacts = await getPrisma().contact.findMany({
    where: {
      tenantId,
      ...(search ? { OR: searchConditions(search) } : {}),
    },
    orderBy: { createdAt: 'desc' },
    take: limit,
    select,
  });
  res.json({ contacts });
});

contactsRouter.post('/contacts', async (req, res) => {
  const { tenantId } = auth(req);
  const input = z.object({ waId, name: name.optional() }).parse(req.body);
  try {
    const contact = await getPrisma().contact.create({
      data: { tenantId, waId: input.waId, name: input.name },
      select,
    });
    res.status(201).json(contact);
  } catch (err) {
    if ((err as { code?: string }).code === 'P2002') throw conflict('Contato já cadastrado');
    throw err;
  }
});

contactsRouter.get('/contacts/:id', async (req, res) => {
  const { id } = idParam.parse(req.params);
  const contact = await getPrisma().contact.findFirst({
    where: { id, tenantId: auth(req).tenantId },
    select,
  });
  if (!contact) throw notFound('Contato não encontrado');
  res.json(contact);
});

contactsRouter.patch('/contacts/:id', async (req, res) => {
  const { tenantId } = auth(req);
  const { id } = idParam.parse(req.params);
  const { name: newName } = z.object({ name }).parse(req.body);
  const result = await getPrisma().contact.updateMany({
    where: { id, tenantId },
    data: { name: newName },
  });
  if (result.count === 0) throw notFound('Contato não encontrado');
  res.json(await getPrisma().contact.findFirstOrThrow({ where: { id, tenantId }, select }));
});
