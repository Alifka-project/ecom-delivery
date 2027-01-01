import { useSearchParams } from 'react-router-dom';
import { ChatPanel } from '@/components/common/ChatPanel';

/**
 * ChatPanel switches to a two-pane layout from the `md` viewport width, but the rider app is a
 * phone-width column even on desktop — keep it single-pane (list OR thread, with a back button).
 */
const SINGLE_PANE_CSS = `
@media (min-width: 768px) {
  .rider-chat aside { width: 100% !important; border-right-width: 0 !important; }
  .rider-chat aside.hidden, .rider-chat section.hidden { display: none !important; }
  .rider-chat section > header > button:first-child { display: inline-flex !important; }
}`;

export default function ChatPage() {
  const [sp] = useSearchParams();
  return (
    // Full-bleed: cancel the shell's padding so the panel fills the space between the header and the tab bar.
    <div className="rider-chat -mx-4 -mb-12 -mt-4">
      <style>{SINGLE_PANE_CSS}</style>
      <ChatPanel
        initialId={Number(sp.get('c')) || null}
        emptyHint="Chats with customers, stores and support will appear here."
        className="h-[calc(100dvh-130px-env(safe-area-inset-top)-env(safe-area-inset-bottom))]! min-h-[320px]! rounded-none! border-0! shadow-none!"
      />
    </div>
  );
}
