import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { disconnectPrisma, getPrisma } from '../src/shared/prisma';

const prisma = () => getPrisma();

async function seedTenant(slug: string) {
  const tenant = await prisma().tenant.create({ data: { name: slug, slug } });
  const account = await prisma().whatsAppAccount.create({
    data: { tenantId: tenant.id, wabaId: `waba-${slug}`, name: slug, accessTokenCipher: 'cipher' },
  });
  const phone = await prisma().phoneNumber.create({
    data: {
      tenantId: tenant.id,
      whatsappAccountId: account.id,
      metaPhoneNumberId: `pn-${slug}`,
      displayPhone: '+55 11 90000-0000',
    },
  });
  const contact = await prisma().contact.create({
    data: { tenantId: tenant.id, waId: '5511999990000', name: 'Cliente' },
  });
  const conversation = await prisma().conversation.create({
    data: { tenantId: tenant.id, contactId: contact.id, phoneNumberId: phone.id },
  });
  return { tenant, account, phone, contact, conversation };
}

describe('integridade do banco (multi-tenant)', () => {
  let a: Awaited<ReturnType<typeof seedTenant>>;
  let b: Awaited<ReturnType<typeof seedTenant>>;

  beforeAll(async () => {
    a = await seedTenant('empresa-a');
    b = await seedTenant('empresa-b');
  });

  afterAll(async () => {
    await disconnectPrisma();
  });

  it('permite o mesmo contato (waId) em tenants diferentes', async () => {
    expect(a.contact.waId).toBe(b.contact.waId);
    expect(a.contact.id).not.toBe(b.contact.id);
  });

  it('rejeita contato duplicado dentro do mesmo tenant', async () => {
    await expect(
      prisma().contact.create({ data: { tenantId: a.tenant.id, waId: a.contact.waId } }),
    ).rejects.toThrow();
  });

  it('rejeita Conversation apontando para Contact de outro tenant', async () => {
    await expect(
      prisma().conversation.create({
        data: { tenantId: a.tenant.id, contactId: b.contact.id, phoneNumberId: a.phone.id },
      }),
    ).rejects.toThrow();
  });

  it('rejeita Message apontando para Conversation de outro tenant', async () => {
    await expect(
      prisma().message.create({
        data: {
          tenantId: a.tenant.id,
          conversationId: b.conversation.id,
          direction: 'INBOUND',
          sender: 'CONTACT',
          status: 'RECEIVED',
          body: 'oi',
        },
      }),
    ).rejects.toThrow();
  });

  it('rejeita wamid duplicado (idempotência)', async () => {
    const data = {
      tenantId: a.tenant.id,
      conversationId: a.conversation.id,
      direction: 'INBOUND' as const,
      sender: 'CONTACT' as const,
      status: 'RECEIVED' as const,
      waMessageId: 'wamid.DUP',
    };
    await prisma().message.create({ data });
    await expect(prisma().message.create({ data })).rejects.toThrow();
  });

  it('remove em cascata os dados ao excluir o tenant', async () => {
    await prisma().tenant.delete({ where: { id: b.tenant.id } });
    expect(await prisma().contact.count({ where: { tenantId: b.tenant.id } })).toBe(0);
  });
});
