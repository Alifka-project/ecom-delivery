import { useSearchParams } from 'react-router-dom';
import { ChatPanel } from '@/components/common/ChatPanel';
import { PageHeader } from '@/components/ui';

/** Support inbox. Conversations are opened from order, store, rider and customer pages (?c=<id>). */
export default function ChatPage() {
  const [sp] = useSearchParams();
  return (
    <>
      <PageHeader title="Support chat" subtitle="Messages with customers, stores and riders." />
      <ChatPanel
        initialId={Number(sp.get('c')) || null}
        emptyHint="Customer support conversations appear here."
        className="h-[calc(100dvh-12.5rem-env(safe-area-inset-top))]! lg:h-[calc(100dvh-13.5rem)]!"
      />
    </>
  );
}
