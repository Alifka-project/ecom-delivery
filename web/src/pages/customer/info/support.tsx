import { useState } from 'react';
import { MessageCircle } from 'lucide-react';
import { useAuth } from '@/store/auth';
import { loginPath } from '@/routes/guards';
import { useStartChat } from '@/components/common/ChatPanel';
import { Button, LinkButton } from '@/components/ui';

/** "Chat with support" for signed-in customers; guests are sent to sign in first and come back here. */
export function SupportActions({ next, full }: { next: string; full?: boolean }) {
  const token = useAuth((s) => s.token);
  const startChat = useStartChat('/account/chat');
  const [busy, setBusy] = useState(false);
  if (!token) {
    return (
      <LinkButton to={loginPath(next)} full={full} leftIcon={<MessageCircle className="h-4 w-4" />}>
        Sign in to chat with us
      </LinkButton>
    );
  }
  return (
    <Button
      full={full}
      loading={busy}
      leftIcon={<MessageCircle className="h-4 w-4" />}
      onClick={async () => {
        setBusy(true);
        try {
          await startChat({ support: true });
        } finally {
          setBusy(false);
        }
      }}
    >
      Chat with support
    </Button>
  );
}
