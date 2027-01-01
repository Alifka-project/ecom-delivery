import { Router } from 'express';
import { z } from 'zod';
import type { User } from '@prisma/client';
import { prisma } from '../db.js';
import { requireAuth } from '../middleware/auth.js';
import { badRequest, forbidden, notFound } from '../lib/errors.js';
import { emitTo, rooms } from '../lib/realtime.js';
import { idParam, validate } from '../lib/util.js';

const router = Router();
router.use('/chat', requireAuth);

/** How a participant is shown to the other side (store name for vendors, "Support" for admins, etc.). */
async function participantView(user: User) {
  if (user.role === 'admin') return { id: user.id, name: 'Customer Support', avatar: null, kind: 'support' as const, subtitle: 'Typically replies within minutes' };
  const store = await prisma.store.findUnique({ where: { ownerId: user.id } });
  if (store) return { id: user.id, name: store.name, avatar: store.logo, kind: 'store' as const, subtitle: user.name, storeId: store.id };
  const dm = await prisma.deliveryMan.findUnique({ where: { userId: user.id } });
  if (dm) return { id: user.id, name: user.name, avatar: user.avatar, kind: 'driver' as const, subtitle: 'Delivery partner', phone: user.phone };
  return { id: user.id, name: user.name, avatar: user.avatar, kind: 'customer' as const, subtitle: user.phone || 'Customer', phone: user.phone };
}

async function getOrCreateConversation(a: number, b: number) {
  const [userAId, userBId] = a < b ? [a, b] : [b, a];
  return prisma.conversation.upsert({
    where: { userAId_userBId: { userAId, userBId } },
    create: { userAId, userBId },
    update: {},
  });
}

router.get('/chat/conversations', async (req, res) => {
  const me = req.user!.id;
  const convs = await prisma.conversation.findMany({
    where: { OR: [{ userAId: me }, { userBId: me }] },
    include: { userA: true, userB: true },
    orderBy: { lastMessageAt: 'desc' },
  });
  const result = await Promise.all(
    convs.map(async (c) => {
      const other = c.userAId === me ? c.userB : c.userA;
      const unread = await prisma.message.count({ where: { conversationId: c.id, senderId: { not: me }, readAt: null } });
      return { id: c.id, lastMessage: c.lastMessage, lastMessageAt: c.lastMessageAt, unread, other: await participantView(other) };
    }),
  );
  res.json(result.filter((c) => c.lastMessage || c.unread));
});

router.get('/chat/unread', async (req, res) => {
  const me = req.user!.id;
  const count = await prisma.message.count({
    where: { readAt: null, senderId: { not: me }, conversation: { OR: [{ userAId: me }, { userBId: me }] } },
  });
  res.json({ count });
});

/** Start (or reopen) a chat with a store, a rider, a specific user or support. */
router.post('/chat/conversations', async (req, res) => {
  const body = validate(
    z.object({
      storeId: z.number().int().optional(),
      deliveryManId: z.number().int().optional(),
      userId: z.number().int().optional(),
      support: z.boolean().optional(),
    }),
    req.body,
  );
  const me = req.user!.id;
  let otherId: number | undefined;
  if (body.storeId) otherId = (await prisma.store.findUnique({ where: { id: body.storeId } }))?.ownerId;
  else if (body.deliveryManId) otherId = (await prisma.deliveryMan.findUnique({ where: { id: body.deliveryManId } }))?.userId;
  else if (body.userId) otherId = body.userId;
  else if (body.support) otherId = (await prisma.user.findFirst({ where: { role: 'admin' }, orderBy: { id: 'asc' } }))?.id;
  if (!otherId) throw notFound('Recipient not found');
  if (otherId === me) throw badRequest('You cannot chat with yourself');
  const conv = await getOrCreateConversation(me, otherId);
  const other = await prisma.user.findUniqueOrThrow({ where: { id: otherId } });
  res.json({ id: conv.id, lastMessage: conv.lastMessage, lastMessageAt: conv.lastMessageAt, unread: 0, other: await participantView(other) });
});

async function ownConversation(id: number, me: number) {
  const conv = await prisma.conversation.findUnique({ where: { id }, include: { userA: true, userB: true } });
  if (!conv) throw notFound('Conversation not found');
  if (conv.userAId !== me && conv.userBId !== me) throw forbidden();
  return conv;
}

router.get('/chat/conversations/:id/messages', async (req, res) => {
  const me = req.user!.id;
  const conv = await ownConversation(idParam(req), me);
  const before = req.query.before ? Number(req.query.before) : undefined;
  const messages = await prisma.message.findMany({
    where: { conversationId: conv.id, ...(before ? { id: { lt: before } } : {}) },
    orderBy: { id: 'desc' },
    take: 50,
  });
  await prisma.message.updateMany({ where: { conversationId: conv.id, senderId: { not: me }, readAt: null }, data: { readAt: new Date() } });
  const other = conv.userAId === me ? conv.userB : conv.userA;
  res.json({ conversation: { id: conv.id, other: await participantView(other) }, messages: messages.reverse() });
});

router.post('/chat/conversations/:id/messages', async (req, res) => {
  const me = req.user!.id;
  const body = validate(z.object({ body: z.string().trim().max(2000).optional(), image: z.string().optional() }), req.body);
  if (!body.body && !body.image) throw badRequest('Message cannot be empty');
  const conv = await ownConversation(idParam(req), me);
  const message = await prisma.message.create({ data: { conversationId: conv.id, senderId: me, body: body.body, image: body.image } });
  await prisma.conversation.update({ where: { id: conv.id }, data: { lastMessage: body.body || '📷 Photo', lastMessageAt: message.createdAt } });
  const otherId = conv.userAId === me ? conv.userBId : conv.userAId;
  const sender = await participantView(req.user!);
  emitTo([rooms.user(otherId), rooms.user(me)], 'chat:message', { conversationId: conv.id, message, sender });
  res.status(201).json(message);
});

router.post('/chat/conversations/:id/read', async (req, res) => {
  const me = req.user!.id;
  const conv = await ownConversation(idParam(req), me);
  await prisma.message.updateMany({ where: { conversationId: conv.id, senderId: { not: me }, readAt: null }, data: { readAt: new Date() } });
  res.json({ ok: true });
});

export default router;
