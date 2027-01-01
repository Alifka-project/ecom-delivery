import { useEffect, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { Headset } from 'lucide-react';
import { toast } from 'sonner';
import { api, errorMessage } from '@/lib/api';
import type { Conversation } from '@/lib/types';
import { ChatPanel, useStartChat } from '@/components/common/ChatPanel';
import { Button } from '@/components/ui';

export default function ChatPage() {
  const [searchParams] = useSearchParams();
  const initialId = Number(searchParams.get('c')) || null;
  const wantsSupport = searchParams.get('support') === '1';
  const startChat = useStartChat('/account/chat');
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [busy, setBusy] = useState(false);
  const autoStarted = useRef(false);

  // "/account/chat?support=1" (e.g. after signing in from the help pages) opens the support thread directly.
  useEffect(() => {
    if (!wantsSupport || initialId || autoStarted.current) return;
    autoStarted.current = true;
    api
      .post<Conversation>('/chat/conversations', { support: true })
      .then((conv) => {
        qc.setQueryData(['chat', 'pending'], conv);
        navigate(`/account/chat?c=${conv.id}`, { replace: true });
      })
      .catch((e) => toast.error(errorMessage(e)));
  }, [wantsSupport, initialId, navigate, qc]);

  const contactSupport = async () => {
    setBusy(true);
    await startChat({ support: true });
    setBusy(false);
  };

  return (
    <>
      <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-2xl font-bold tracking-tight text-ink">Messages</h1>
          <p className="mt-1 text-sm text-muted">Chat with stores, riders and our support team.</p>
        </div>
        <Button variant="outline" size="sm" onClick={contactSupport} loading={busy} leftIcon={<Headset className="h-4 w-4" />}>
          Contact support
        </Button>
      </div>
      <ChatPanel
        initialId={initialId}
        emptyHint="Messages with stores, riders and support will appear here. Need a hand? Tap “Contact support”."
        className="h-[calc(100dvh-17rem)]! min-h-[420px]! lg:h-[calc(100vh-12rem)]! lg:min-h-[520px]!"
      />
    </>
  );
}
