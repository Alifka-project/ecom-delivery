import { useEffect, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, Headset, ImagePlus, Loader2, MessageCircle, Send, Store as StoreIcon, Bike, User as UserIcon } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { api, assetUrl, errorMessage } from '@/lib/api';
import { cn } from '@/lib/cn';
import { timeAgo, timeOnly } from '@/lib/format';
import { emitTyping, useSocketEvent } from '@/lib/socket';
import type { ChatMessage, ChatParticipant, Conversation } from '@/lib/types';
import { useAuth } from '@/store/auth';
import { Avatar, EmptyState, Spinner } from '@/components/ui';

/** The conversation currently open on screen (used to suppress chat toasts). */
export let activeConversationId: number | null = null;

export type ChatTarget = { storeId?: number; deliveryManId?: number; userId?: number; support?: boolean };

/** Starts (or reopens) a conversation and navigates to the portal's chat page. */
export function useStartChat(chatPath: string) {
  const navigate = useNavigate();
  const qc = useQueryClient();
  return async (target: ChatTarget) => {
    try {
      const conv = await api.post<Conversation>('/chat/conversations', target);
      qc.setQueryData(['chat', 'pending'], conv);
      navigate(`${chatPath}?c=${conv.id}`);
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };
}

const kindIcon = (k: string) => (k === 'store' ? <StoreIcon /> : k === 'driver' ? <Bike /> : k === 'support' ? <Headset /> : <UserIcon />);

function ParticipantAvatar({ p, size = 40 }: { p: ChatParticipant; size?: number }) {
  if (p.avatar) return <Avatar src={p.avatar} name={p.name} size={size} rounded={p.kind === 'store' ? 'xl' : 'full'} />;
  return (
    <span
      style={{ width: size, height: size }}
      className={cn(
        'flex shrink-0 items-center justify-center [&_svg]:h-[45%] [&_svg]:w-[45%]',
        p.kind === 'store' ? 'rounded-xl' : 'rounded-full',
        p.kind === 'support' ? 'bg-brand-600 text-white' : p.kind === 'driver' ? 'bg-orange-50 text-orange-600' : 'bg-slate-100 text-slate-600',
      )}
    >
      {kindIcon(p.kind)}
    </span>
  );
}

/**
 * Two-pane messenger (list + thread). Works for customers, vendors, riders and admins.
 * Pass `initialId` (e.g. from ?c=) to open a conversation directly.
 */
export function ChatPanel({ initialId, className, emptyHint }: { initialId?: number | null; className?: string; emptyHint?: string }) {
  const qc = useQueryClient();
  const me = useAuth((s) => s.user);
  const [selected, setSelected] = useState<number | null>(initialId ?? null);
  const list = useQuery({ queryKey: ['chat', 'conversations'], queryFn: () => api.get<Conversation[]>('/chat/conversations'), refetchInterval: 60_000 });

  useEffect(() => {
    if (initialId) setSelected(initialId);
  }, [initialId]);

  useSocketEvent<{ conversationId: number; message: ChatMessage }>('chat:message', (e) => {
    qc.invalidateQueries({ queryKey: ['chat', 'conversations'] });
    qc.setQueryData<{ conversation: { id: number; other: ChatParticipant }; messages: ChatMessage[] }>(['chat', 'messages', e.conversationId], (old) =>
      old && !old.messages.some((m) => m.id === e.message.id) ? { ...old, messages: [...old.messages, e.message] } : old,
    );
    if (e.conversationId === selected && e.message.senderId !== me?.id) {
      api
        .post(`/chat/conversations/${e.conversationId}/read`)
        .then(() => qc.invalidateQueries({ queryKey: ['chat', 'unread'] }))
        .catch(() => {});
    }
  });

  const pending = qc.getQueryData<Conversation>(['chat', 'pending']);
  const conversations = [...(list.data || [])];
  if (pending && !conversations.some((c) => c.id === pending.id)) conversations.unshift(pending);

  return (
    <div className={cn('flex h-[calc(100vh-11rem)] min-h-[480px] overflow-hidden rounded-2xl border border-line bg-white shadow-soft', className)}>
      <aside className={cn('w-full shrink-0 flex-col border-r border-line md:flex md:w-80', selected ? 'hidden' : 'flex')}>
        <div className="border-b border-line px-4 py-3.5">
          <p className="text-base font-bold">Messages</p>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto">
          {list.isLoading && (
            <div className="flex justify-center py-10">
              <Spinner />
            </div>
          )}
          {!list.isLoading && conversations.length === 0 && (
            <EmptyState icon={<MessageCircle />} title="No conversations yet" description={emptyHint || 'Messages with stores, riders and support will appear here.'} />
          )}
          {conversations.map((c) => (
            <button
              key={c.id}
              onClick={() => setSelected(c.id)}
              className={cn('flex w-full items-center gap-3 border-b border-line/60 px-4 py-3 text-left transition hover:bg-slate-50', selected === c.id && 'bg-brand-50/50')}
            >
              <ParticipantAvatar p={c.other} size={44} />
              <span className="min-w-0 flex-1">
                <span className="flex items-center gap-2">
                  <span className="flex-1 truncate text-sm font-semibold text-ink">{c.other.name}</span>
                  <span className="shrink-0 text-[11px] text-slate-400">{c.lastMessageAt ? timeAgo(c.lastMessageAt) : ''}</span>
                </span>
                <span className="mt-0.5 flex items-center gap-2">
                  <span className={cn('flex-1 truncate text-xs', c.unread ? 'font-semibold text-ink' : 'text-muted')}>{c.lastMessage || c.other.subtitle || 'Say hello 👋'}</span>
                  {c.unread > 0 && <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-brand-600 px-1.5 text-[10px] font-bold text-white">{c.unread}</span>}
                </span>
              </span>
            </button>
          ))}
        </div>
      </aside>
      <section className={cn('min-w-0 flex-1 flex-col', selected ? 'flex' : 'hidden md:flex')}>
        {selected ? (
          <Thread key={selected} id={selected} onBack={() => setSelected(null)} />
        ) : (
          <EmptyState icon={<MessageCircle />} title="Select a conversation" description="Choose a chat from the list to start messaging." className="my-auto" />
        )}
      </section>
    </div>
  );
}

function Thread({ id, onBack }: { id: number; onBack: () => void }) {
  const qc = useQueryClient();
  const me = useAuth((s) => s.user);
  const [text, setText] = useState('');
  const [typing, setTyping] = useState(false);
  const [uploading, setUploading] = useState(false);
  const bottom = useRef<HTMLDivElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const lastTyping = useRef(0);
  const typingTimer = useRef<number | undefined>(undefined);
  const q = useQuery({
    queryKey: ['chat', 'messages', id],
    queryFn: () => api.get<{ conversation: { id: number; other: ChatParticipant }; messages: ChatMessage[] }>(`/chat/conversations/${id}/messages`),
  });

  useEffect(() => {
    activeConversationId = id;
    api
      .post(`/chat/conversations/${id}/read`)
      .then(() => {
        qc.invalidateQueries({ queryKey: ['chat', 'conversations'] });
        qc.invalidateQueries({ queryKey: ['chat', 'unread'] });
      })
      .catch(() => {});
    return () => {
      activeConversationId = null;
    };
  }, [id, qc]);

  useEffect(() => {
    bottom.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [q.data?.messages.length, typing]);

  useSocketEvent<{ conversationId: number; userId: number }>('chat:typing', (e) => {
    if (e.conversationId !== id || e.userId === me?.id) return;
    setTyping(true);
    window.clearTimeout(typingTimer.current);
    typingTimer.current = window.setTimeout(() => setTyping(false), 3000);
  });

  const send = useMutation({
    mutationFn: (body: { body?: string; image?: string }) => api.post<ChatMessage>(`/chat/conversations/${id}/messages`, body),
    onSuccess: (m) => {
      qc.setQueryData<{ conversation: { id: number; other: ChatParticipant }; messages: ChatMessage[] }>(['chat', 'messages', id], (old) =>
        old && !old.messages.some((x) => x.id === m.id) ? { ...old, messages: [...old.messages, m] } : old,
      );
      qc.invalidateQueries({ queryKey: ['chat', 'conversations'] });
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  const submit = () => {
    const body = text.trim();
    if (!body) return;
    setText('');
    send.mutate({ body });
  };

  const attach = async (file?: File) => {
    if (!file) return;
    setUploading(true);
    try {
      const { url } = await api.upload(file);
      send.mutate({ image: url });
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  const other = q.data?.conversation.other;
  return (
    <>
      <header className="flex items-center gap-3 border-b border-line px-4 py-3">
        <button onClick={onBack} className="-ml-1 rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 md:hidden" aria-label="Back">
          <ArrowLeft className="h-5 w-5" />
        </button>
        {other && <ParticipantAvatar p={other} />}
        <div className="min-w-0">
          <p className="truncate text-sm font-bold">{other?.name || '…'}</p>
          <p className="truncate text-xs text-muted">{typing ? <span className="font-medium text-brand-600">typing…</span> : other?.subtitle}</p>
        </div>
      </header>
      <div className="min-h-0 flex-1 space-y-2 overflow-y-auto bg-slate-50/60 px-4 py-4">
        {q.isLoading && (
          <div className="flex justify-center py-10">
            <Spinner />
          </div>
        )}
        {q.data?.messages.length === 0 && <p className="py-10 text-center text-sm text-muted">No messages yet — say hello 👋</p>}
        {q.data?.messages.map((m, i) => {
          const mine = m.senderId === me?.id;
          const prev = q.data!.messages[i - 1];
          const gap = !prev || new Date(m.createdAt).getTime() - new Date(prev.createdAt).getTime() > 15 * 60000;
          return (
            <div key={m.id}>
              {gap && <p className="my-3 text-center text-[11px] font-medium text-slate-400">{timeAgo(m.createdAt)}</p>}
              <div className={cn('flex', mine ? 'justify-end' : 'justify-start')}>
                <div
                  className={cn(
                    'max-w-[78%] rounded-2xl px-3.5 py-2 text-sm shadow-sm',
                    mine ? 'rounded-br-md bg-brand-600 text-white' : 'rounded-bl-md border border-line bg-white text-ink',
                  )}
                >
                  {m.image && (
                    <a href={assetUrl(m.image)} target="_blank" rel="noreferrer">
                      <img src={assetUrl(m.image)} alt="" className="mb-1 max-h-60 rounded-xl object-cover" />
                    </a>
                  )}
                  {m.body && <p className="whitespace-pre-wrap break-words">{m.body}</p>}
                  <p className={cn('mt-0.5 text-right text-[10px]', mine ? 'text-white/70' : 'text-slate-400')}>{timeOnly(m.createdAt)}</p>
                </div>
              </div>
            </div>
          );
        })}
        <div ref={bottom} />
      </div>
      <form
        className="flex items-end gap-2 border-t border-line bg-white p-3 pb-safe"
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        <button type="button" onClick={() => fileRef.current?.click()} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100" aria-label="Send photo">
          {uploading ? <Loader2 className="h-5 w-5 animate-spin" /> : <ImagePlus className="h-5 w-5" />}
        </button>
        <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={(e) => attach(e.target.files?.[0])} />
        <textarea
          rows={1}
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            if (other && Date.now() - lastTyping.current > 2000) {
              lastTyping.current = Date.now();
              emitTyping(id, other.id);
            }
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault();
              submit();
            }
          }}
          placeholder="Write a message…"
          className="max-h-32 min-h-11 flex-1 resize-none rounded-xl border border-line bg-white px-3.5 py-2.5 text-sm focus:border-brand-500 focus:outline-none focus:ring-4 focus:ring-brand-500/10"
        />
        <button type="submit" disabled={!text.trim() || send.isPending} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-brand-600 text-white transition hover:bg-brand-700 disabled:opacity-40" aria-label="Send">
          <Send className="h-4.5 w-4.5" />
        </button>
      </form>
    </>
  );
}
