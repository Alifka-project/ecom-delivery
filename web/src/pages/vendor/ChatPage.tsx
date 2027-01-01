import { useSearchParams } from 'react-router-dom';
import { Headset } from 'lucide-react';
import { ChatPanel, useStartChat } from '@/components/common/ChatPanel';
import { Button, PageHeader } from '@/components/ui';

export default function ChatPage() {
  const [params] = useSearchParams();
  const startChat = useStartChat('/vendor/chat');
  return (
    <div>
      <PageHeader
        title="Messages"
        subtitle="Chat with your customers, riders and the support team."
        actions={
          <Button variant="outline" size="sm" leftIcon={<Headset className="h-4 w-4" />} onClick={() => startChat({ support: true })}>
            Contact support
          </Button>
        }
      />
      <ChatPanel initialId={Number(params.get('c')) || null} emptyHint="Open an order to message the customer or rider, or contact support." />
    </div>
  );
}
