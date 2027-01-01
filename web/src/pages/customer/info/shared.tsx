import { Fragment, type ReactNode } from 'react';
import { NavLink } from 'react-router-dom';
import { FileText, Headset, Info, LifeBuoy, ReceiptText, ShieldCheck } from 'lucide-react';
import { cn } from '@/lib/cn';

export const INFO_LINKS = [
  { to: '/about', label: 'About us', icon: Info },
  { to: '/faq', label: 'Help & FAQ', icon: LifeBuoy },
  { to: '/contact', label: 'Contact us', icon: Headset },
  { to: '/terms', label: 'Terms & conditions', icon: FileText },
  { to: '/privacy', label: 'Privacy policy', icon: ShieldCheck },
  { to: '/refund-policy', label: 'Refund policy', icon: ReceiptText },
];

/** Page frame shared by the help and policy pages: title band, section nav and content column. */
export function InfoShell({ eyebrow, title, subtitle, children }: { eyebrow: string; title: ReactNode; subtitle?: ReactNode; children: ReactNode }) {
  return (
    <div className="page-container py-6 lg:py-8">
      <header className="relative overflow-hidden rounded-3xl border border-brand-100 bg-gradient-to-br from-brand-50 via-white to-white px-5 py-8 sm:px-8 sm:py-10">
        <span aria-hidden className="pointer-events-none absolute -right-10 -top-16 h-48 w-48 rounded-full bg-brand-100/60" />
        <span aria-hidden className="pointer-events-none absolute -bottom-20 right-24 h-40 w-40 rounded-full bg-brand-50" />
        <div className="relative">
          <p className="text-xs font-bold uppercase tracking-wider text-brand-700">{eyebrow}</p>
          <h1 className="mt-2 text-balance text-2xl font-extrabold tracking-tight text-ink sm:text-4xl">{title}</h1>
          {subtitle && <p className="mt-2 max-w-2xl text-sm leading-relaxed text-muted sm:text-base">{subtitle}</p>}
        </div>
      </header>

      <nav aria-label="Help and policies" className="no-scrollbar -mx-4 mt-4 flex gap-2 overflow-x-auto px-4 lg:hidden">
        {INFO_LINKS.map((l) => (
          <NavLink
            key={l.to}
            to={l.to}
            className={({ isActive }) =>
              cn(
                'shrink-0 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition',
                isActive ? 'border-brand-600 bg-brand-600 text-white' : 'border-line bg-white text-slate-600 hover:border-slate-300',
              )
            }
          >
            {l.label}
          </NavLink>
        ))}
      </nav>

      <div className="mt-5 grid grid-cols-1 gap-6 lg:mt-8 lg:grid-cols-[230px_minmax(0,1fr)] lg:items-start">
        <aside className="hidden lg:sticky lg:top-24 lg:block">
          <nav aria-label="Help and policies" className="rounded-2xl border border-line bg-white p-2 shadow-soft">
            {INFO_LINKS.map((l, i) => (
              <Fragment key={l.to}>
                {i === 3 && <p className="px-3 pb-1 pt-3 text-[11px] font-bold uppercase tracking-wider text-slate-400">Policies</p>}
                <NavLink
                  to={l.to}
                  className={({ isActive }) =>
                    cn(
                      'flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-medium transition',
                      isActive ? 'bg-brand-50 text-brand-700' : 'text-slate-600 hover:bg-slate-50 hover:text-ink',
                    )
                  }
                >
                  <l.icon className="h-4 w-4 shrink-0" />
                  {l.label}
                </NavLink>
              </Fragment>
            ))}
          </nav>
        </aside>
        <div className="min-w-0">{children}</div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- plain text → readable blocks

type Block = { kind: 'h'; text: string } | { kind: 'p'; lines: string[] } | { kind: 'ul' | 'ol'; items: string[] };

const BULLET = /^\s*[-*•]\s+/;
const NUMBERED = /^\s*\d+[.)]\s+/;
const HEADING = /^\s*#{1,3}\s+/;

/**
 * Admin-written page text: blank lines separate paragraphs, "## " starts a heading,
 * "- " a bullet and "1. " a numbered item. Everything else is kept as typed.
 */
export function parseBlocks(text: string): Block[] {
  const blocks: Block[] = [];
  for (const raw of text.replace(/\r\n?/g, '\n').split('\n')) {
    const line = raw.trimEnd();
    const last = blocks[blocks.length - 1];
    if (!line.trim()) {
      if (last) blocks.push({ kind: 'p', lines: [] }); // paragraph break marker, removed below
      continue;
    }
    if (HEADING.test(line)) blocks.push({ kind: 'h', text: line.replace(HEADING, '') });
    else if (BULLET.test(line) || NUMBERED.test(line)) {
      const kind = BULLET.test(line) ? 'ul' : 'ol';
      const item = line.replace(kind === 'ul' ? BULLET : NUMBERED, '');
      if (last && last.kind === kind) last.items.push(item);
      else blocks.push({ kind, items: [item] });
    } else if (last && last.kind === 'p' && last.lines.length) last.lines.push(line.trim());
    else blocks.push({ kind: 'p', lines: [line.trim()] });
  }
  return blocks.filter((b) => b.kind !== 'p' || b.lines.length);
}

export const slugId = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

const LINKABLE = /(https?:\/\/[^\s<]+[^\s<.,;:!?)]|[\w.+-]+@[\w-]+(?:\.[\w-]+)+)/g;

/** Turns e-mail addresses and web links inside plain text into links (no HTML is ever injected). */
export function Linkify({ text }: { text: string }) {
  const parts = text.split(LINKABLE);
  return (
    <>
      {parts.map((part, i) => {
        if (i % 2 === 0) return part;
        const href = part.includes('@') && !part.startsWith('http') ? `mailto:${part}` : part;
        return (
          <a key={i} href={href} target={href.startsWith('http') ? '_blank' : undefined} rel="noreferrer" className="font-medium text-brand-700 underline-offset-2 hover:underline">
            {part}
          </a>
        );
      })}
    </>
  );
}

export function RichText({ text, className }: { text: string; className?: string }) {
  const blocks = parseBlocks(text);
  return (
    <div className={cn('space-y-4 text-[15px] leading-7 text-slate-700', className)}>
      {blocks.map((b, i) => {
        if (b.kind === 'h')
          return (
            <h2 key={i} id={slugId(b.text)} className="scroll-mt-24 pt-3 text-lg font-bold tracking-tight text-ink first:pt-0">
              {b.text}
            </h2>
          );
        if (b.kind === 'p')
          return (
            <p key={i}>
              {b.lines.map((l, j) => (
                <Fragment key={j}>
                  {j > 0 && <br />}
                  <Linkify text={l} />
                </Fragment>
              ))}
            </p>
          );
        const List = b.kind === 'ul' ? 'ul' : 'ol';
        return (
          <List key={i} className={cn('space-y-1.5 pl-5', b.kind === 'ul' ? 'list-disc marker:text-brand-500' : 'list-decimal marker:font-semibold marker:text-brand-600')}>
            {b.items.map((it, j) => (
              <li key={j} className="pl-1">
                <Linkify text={it} />
              </li>
            ))}
          </List>
        );
      })}
    </div>
  );
}
