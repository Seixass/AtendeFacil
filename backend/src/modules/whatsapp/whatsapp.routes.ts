import { Router } from 'express';
import { z } from 'zod';
import { encryptSecret } from '../../shared/crypto';
import { conflict } from '../../shared/errors';
import { getPrisma } from '../../shared/prisma';
import { auth, authenticate, requireRole } from '../auth/auth.middleware';

export const whatsappRouter = Router();
whatsappRouter.use('/whatsapp', authenticate);

const createSchema = z.object({
  wabaId: z.string().trim().min(1).max(64),
  name: z.string().trim().min(2).max(100),
  accessToken: z.string().trim().min(10).max(1000),
  phoneNumberId: z.string().trim().min(1).max(64),
  displayPhone: z.string().trim().min(5).max(32),
});

// Nunca devolve o token (nem criptografado).
const phoneSelect = {
  id: true,
  metaPhoneNumberId: true,
  displayPhone: true,
  isActive: true,
  whatsappAccount: { select: { id: true, name: true, wabaId: true } },
} as const;

whatsappRouter.get('/whatsapp/phone-numbers', async (req, res) => {
  const phones = await getPrisma().phoneNumber.findMany({
    where: { tenantId: auth(req).tenantId },
    select: phoneSelect,
    orderBy: { createdAt: 'asc' },
  });
  res.json({ phoneNumbers: phones });
});

/** Cadastra a conta WhatsApp Business e o número da empresa (ex.: número de teste da Meta). */
whatsappRouter.post('/whatsapp/accounts', requireRole('OWNER', 'ADMIN'), async (req, res) => {
  const { tenantId } = auth(req);
  const input = createSchema.parse(req.body);
  const accessTokenCipher = encryptSecret(input.accessToken);
  try {
    const phone = await getPrisma().$transaction(async (tx) => {
      const account = await tx.whatsAppAccount.create({
        data: { tenantId, wabaId: input.wabaId, name: input.name, accessTokenCipher },
      });
      return tx.phoneNumber.create({
        data: {
          tenantId,
          whatsappAccountId: account.id,
          metaPhoneNumberId: input.phoneNumberId,
          displayPhone: input.displayPhone,
        },
        select: phoneSelect,
      });
    });
    res.status(201).json(phone);
  } catch (err) {
    if ((err as { code?: string }).code === 'P2002') {
      throw conflict('Conta ou número de WhatsApp já cadastrado');
    }
    throw err;
  }
});
