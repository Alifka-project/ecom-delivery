import { useEffect, useRef } from 'react';
import { io, type Socket } from 'socket.io-client';
import { create } from 'zustand';
import { API_ORIGIN } from './api';
import { useAuth } from '@/store/auth';

let socket: Socket | null = null;
let socketToken: string | null = null;

/** Bumps whenever the socket instance changes so hooks can re-bind their listeners. */
const useSocketVersion = create<{ v: number; connected: boolean }>(() => ({ v: 0, connected: false }));

function connect(token: string | null) {
  if (token === socketToken && socket) return;
  socket?.removeAllListeners();
  socket?.disconnect();
  socket = null;
  socketToken = token;
  if (token) {
    socket = io(API_ORIGIN || undefined, { auth: { token }, transports: ['websocket', 'polling'], reconnectionDelayMax: 8000 });
    socket.on('connect', () => useSocketVersion.setState({ connected: true }));
    socket.on('disconnect', () => useSocketVersion.setState({ connected: false }));
  }
  useSocketVersion.setState((s) => ({ v: s.v + 1, connected: false }));
}

/** Keeps the realtime connection in sync with the auth token. Call once at the app root. */
export function initSocket() {
  connect(useAuth.getState().token);
  return useAuth.subscribe((s) => connect(s.token));
}

export const getSocket = () => socket;
export const useSocketConnected = () => useSocketVersion((s) => s.connected);

/** Subscribes to a server event for the lifetime of the component. */
export function useSocketEvent<T = unknown>(event: string, handler: (payload: T) => void, enabled = true) {
  const ref = useRef(handler);
  ref.current = handler;
  const v = useSocketVersion((s) => s.v);
  useEffect(() => {
    const s = socket;
    if (!s || !enabled) return;
    const fn = (p: T) => ref.current(p);
    s.on(event, fn);
    return () => {
      s.off(event, fn);
    };
  }, [event, v, enabled]);
}

/** Joins the realtime room of one order (status updates + live rider location). */
export function useOrderRoom(orderId?: number | null) {
  const v = useSocketVersion((s) => s.v);
  useEffect(() => {
    const s = socket;
    if (!s || !orderId) return;
    const join = () => s.emit('order:subscribe', orderId);
    join();
    s.on('connect', join);
    return () => {
      s.off('connect', join);
      s.emit('order:unsubscribe', orderId);
    };
  }, [orderId, v]);
}

/** Rider app: streams GPS position to the server. */
export function emitDriverLocation(lat: number, lng: number) {
  socket?.emit('driver:location', { lat, lng });
}

export function emitTyping(conversationId: number, toUserId: number) {
  socket?.emit('chat:typing', { conversationId, toUserId });
}
