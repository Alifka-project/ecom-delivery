import { useEffect } from 'react';
import { toast } from 'sonner';
import { initSocket, useSocketEvent } from '@/lib/socket';
import { invalidateOrderData, queryClient } from '@/lib/queryClient';
import type { AppNotification, ChatMessage, ChatParticipant } from '@/lib/types';
import { useAuth } from '@/store/auth';
import { activeConversationId } from './ChatPanel';

let audioCtx: AudioContext | null = null;
/** Short two-tone chime for new orders (vendors) and new jobs (riders). */
export function playChime() {
  try {
    audioCtx = audioCtx || new AudioContext();
    const t = audioCtx.currentTime;
    [880, 1320].forEach((f, i) => {
      const o = audioCtx!.createOscillator();
      const g = audioCtx!.createGain();
      o.type = 'sine';
      o.frequency.value = f;
      g.gain.setValueAtTime(0.0001, t + i * 0.16);
      g.gain.exponentialRampToValueAtTime(0.25, t + i * 0.16 + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t + i * 0.16 + 0.3);
      o.connect(g).connect(audioCtx!.destination);
      o.start(t + i * 0.16);
      o.stop(t + i * 0.16 + 0.32);
    });
  } catch {
    /* audio not available */
  }
}

/** App-wide realtime wiring: keeps caches fresh and shows toasts. Mount once inside the router. */
export function RealtimeBridge() {
  useEffect(() => initSocket(), []);

  useSocketEvent<AppNotification>('notification', (n) => {
    queryClient.invalidateQueries({ queryKey: ['notifications'] });
    if (n.type === 'system') queryClient.invalidateQueries({ queryKey: ['me'] });
    toast(n.title, { description: n.body });
  });
  useSocketEvent('order:update', () => invalidateOrderData());
  useSocketEvent('order:new', () => {
    playChime();
    invalidateOrderData();
  });
  useSocketEvent('order:available', () => {
    playChime();
    invalidateOrderData();
  });
  useSocketEvent('order:taken', () => invalidateOrderData());
  useSocketEvent<{ conversationId: number; message: ChatMessage; sender: ChatParticipant }>('chat:message', (e) => {
    queryClient.invalidateQueries({ queryKey: ['chat'] });
    const mine = e.message.senderId === useAuth.getState().user?.id;
    if (e.conversationId !== activeConversationId && !mine) {
      toast(`💬 ${e.sender.name}`, { description: e.message.body || 'Sent a photo' });
    }
  });
  return null;
}
