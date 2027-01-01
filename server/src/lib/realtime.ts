import type { Server as HttpServer } from 'node:http';
import { Server, type Socket } from 'socket.io';
import { prisma } from '../db.js';
import { verifyToken } from '../middleware/auth.js';

let io: Server | null = null;

export const rooms = {
  user: (id: number) => `user:${id}`,
  store: (id: number) => `store:${id}`,
  driver: (id: number) => `driver:${id}`,
  order: (id: number) => `order:${id}`,
  zoneDrivers: (id: number) => `zone:${id}:drivers`,
  admin: 'admin',
};

export function emitTo(room: string | string[], event: string, payload: unknown) {
  if (!io) return;
  io.to(room).emit(event, payload);
}

const lastLocationWrite = new Map<number, number>();

export async function canAccessOrder(userId: number, orderId: number) {
  const [user, order] = await Promise.all([
    prisma.user.findUnique({ where: { id: userId }, include: { store: true, deliveryMan: true } }),
    prisma.order.findUnique({ where: { id: orderId }, select: { userId: true, storeId: true, deliveryManId: true } }),
  ]);
  if (!user || !order) return false;
  if (user.role === 'admin') return true;
  if (order.userId === userId) return true;
  if (user.store && order.storeId === user.store.id) return true;
  if (user.deliveryMan && order.deliveryManId === user.deliveryMan.id) return true;
  return false;
}

/** Persist a rider location and fan it out to the rooms of their active orders + admins. */
export async function publishDriverLocation(deliveryManId: number, lat: number, lng: number) {
  const now = Date.now();
  const last = lastLocationWrite.get(deliveryManId) || 0;
  if (now - last > 2000) {
    lastLocationWrite.set(deliveryManId, now);
    await prisma.deliveryMan.update({
      where: { id: deliveryManId },
      data: { lat, lng, locationUpdatedAt: new Date() },
    });
  }
  const active = await prisma.order.findMany({
    where: { deliveryManId, status: { in: ['pending', 'confirmed', 'processing', 'handover', 'picked_up'] } },
    select: { id: true },
  });
  const payload = { deliveryManId, lat, lng, at: new Date().toISOString() };
  for (const o of active) emitTo(rooms.order(o.id), 'driver:location', { ...payload, orderId: o.id });
  emitTo(rooms.admin, 'driver:location', payload);
}

export function initRealtime(server: HttpServer) {
  io = new Server(server, { cors: { origin: true, credentials: true }, path: '/socket.io' });

  io.use(async (socket, next) => {
    const token = (socket.handshake.auth?.token as string) || '';
    const userId = token ? verifyToken(token) : null;
    if (!userId) return next(new Error('unauthorized'));
    socket.data.userId = userId;
    next();
  });

  io.on('connection', async (socket: Socket) => {
    const userId = socket.data.userId as number;
    const user = await prisma.user.findUnique({
      where: { id: userId },
      include: { store: { select: { id: true, status: true } }, deliveryMan: { select: { id: true, zoneId: true, status: true } } },
    });
    if (!user || user.status !== 'active') {
      socket.disconnect(true);
      return;
    }
    socket.join(rooms.user(userId));
    if (user.role === 'admin') socket.join(rooms.admin);
    if (user.store) socket.join(rooms.store(user.store.id));
    if (user.deliveryMan && user.deliveryMan.status === 'approved') {
      socket.data.deliveryManId = user.deliveryMan.id;
      socket.join(rooms.driver(user.deliveryMan.id));
      socket.join(rooms.zoneDrivers(user.deliveryMan.zoneId));
    }

    socket.on('order:subscribe', async (orderId: number, ack?: (ok: boolean) => void) => {
      const id = Number(orderId);
      const ok = Number.isInteger(id) && (await canAccessOrder(userId, id));
      if (ok) socket.join(rooms.order(id));
      ack?.(ok);
    });

    socket.on('order:unsubscribe', (orderId: number) => {
      socket.leave(rooms.order(Number(orderId)));
    });

    socket.on('driver:location', async (data: { lat: number; lng: number }) => {
      const dmId = socket.data.deliveryManId as number | undefined;
      if (!dmId || typeof data?.lat !== 'number' || typeof data?.lng !== 'number') return;
      try {
        await publishDriverLocation(dmId, data.lat, data.lng);
      } catch (e) {
        console.error('driver:location failed', e);
      }
    });

    socket.on('chat:typing', (data: { conversationId: number; toUserId: number }) => {
      if (data?.toUserId) emitTo(rooms.user(Number(data.toUserId)), 'chat:typing', { conversationId: data.conversationId, userId });
    });
  });

  return io;
}
