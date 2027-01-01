import type { Notification } from '@prisma/client';
import { prisma } from '../db.js';
import { emitTo, rooms } from './realtime.js';
import { parseJSON } from './util.js';

export const serializeNotification = (n: Notification) => ({
  id: n.id,
  title: n.title,
  body: n.body,
  type: n.type,
  data: parseJSON<Record<string, unknown> | null>(n.data, null),
  isRead: n.isRead,
  createdAt: n.createdAt,
});

export async function notify(
  userId: number,
  input: { title: string; body: string; type?: string; data?: Record<string, unknown> },
) {
  const n = await prisma.notification.create({
    data: {
      userId,
      title: input.title,
      body: input.body,
      type: input.type || 'general',
      data: input.data ? JSON.stringify(input.data) : null,
    },
  });
  emitTo(rooms.user(userId), 'notification', serializeNotification(n));
  return n;
}

export async function notifyAdmins(input: { title: string; body: string; type?: string; data?: Record<string, unknown> }) {
  const admins = await prisma.user.findMany({ where: { role: 'admin' }, select: { id: true } });
  await Promise.all(admins.map((a) => notify(a.id, input)));
}
