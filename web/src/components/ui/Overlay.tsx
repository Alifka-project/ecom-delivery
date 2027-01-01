import { useEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { AlertTriangle, X } from 'lucide-react';
import { create } from 'zustand';
import { cn } from '@/lib/cn';
import { Button } from './Button';
import { Select, Textarea } from './Field';

let openCount = 0;
function useBodyLock(open: boolean) {
  useEffect(() => {
    if (!open) return;
    openCount++;
    document.body.style.overflow = 'hidden';
    return () => {
      openCount--;
      if (openCount === 0) document.body.style.overflow = '';
    };
  }, [open]);
}

function useEscape(open: boolean, onClose: () => void) {
  const ref = useRef(onClose);
  ref.current = onClose;
  useEffect(() => {
    if (!open) return;
    const fn = (e: KeyboardEvent) => e.key === 'Escape' && ref.current();
    window.addEventListener('keydown', fn);
    return () => window.removeEventListener('keydown', fn);
  }, [open]);
}

export interface ModalProps {
  open: boolean;
  onClose: () => void;
  title?: ReactNode;
  description?: ReactNode;
  children?: ReactNode;
  footer?: ReactNode;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  /** Hide the close (X) button. */
  hideClose?: boolean;
  className?: string;
  bodyClassName?: string;
}

/** Centered dialog on desktop, bottom sheet on phones. */
export function Modal({ open, onClose, title, description, children, footer, size = 'md', hideClose, className, bodyClassName }: ModalProps) {
  useBodyLock(open);
  useEscape(open, onClose);
  if (!open) return null;
  return createPortal(
    <div className="fixed inset-0 z-[2000] flex items-end justify-center sm:items-center sm:p-4" role="dialog" aria-modal="true">
      <div className="absolute inset-0 animate-fade-in bg-slate-900/50 backdrop-blur-[2px]" onClick={onClose} />
      <div
        className={cn(
          'relative flex max-h-[92vh] w-full animate-slide-up flex-col overflow-hidden rounded-t-3xl bg-white shadow-lift sm:rounded-3xl',
          { sm: 'sm:max-w-sm', md: 'sm:max-w-lg', lg: 'sm:max-w-2xl', xl: 'sm:max-w-4xl' }[size],
          className,
        )}
      >
        {(title || !hideClose) && (
          <div className="flex items-start gap-3 px-5 pb-2 pt-5 sm:px-6">
            <div className="min-w-0 flex-1">
              {title && <h2 className="text-lg font-bold text-ink">{title}</h2>}
              {description && <p className="mt-1 text-sm text-muted">{description}</p>}
            </div>
            {!hideClose && (
              <button onClick={onClose} className="-mr-1 rounded-full p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700" aria-label="Close">
                <X className="h-5 w-5" />
              </button>
            )}
          </div>
        )}
        <div className={cn('min-h-0 flex-1 overflow-y-auto px-5 pb-5 pt-2 sm:px-6', bodyClassName)}>{children}</div>
        {footer && <div className="flex flex-wrap items-center justify-end gap-2 border-t border-line bg-slate-50/60 px-5 py-3.5 pb-safe sm:px-6">{footer}</div>}
      </div>
    </div>,
    document.body,
  );
}

export interface DrawerProps {
  open: boolean;
  onClose: () => void;
  title?: ReactNode;
  children?: ReactNode;
  footer?: ReactNode;
  side?: 'right' | 'left';
  width?: string;
  className?: string;
}

export function Drawer({ open, onClose, title, children, footer, side = 'right', width = 'sm:max-w-md', className }: DrawerProps) {
  useBodyLock(open);
  useEscape(open, onClose);
  if (!open) return null;
  return createPortal(
    <div className="fixed inset-0 z-[2000]" role="dialog" aria-modal="true">
      <div className="absolute inset-0 animate-fade-in bg-slate-900/40 backdrop-blur-[2px]" onClick={onClose} />
      <div
        className={cn(
          'absolute inset-y-0 flex w-full flex-col bg-white shadow-lift',
          side === 'right' ? 'right-0 animate-slide-in-right' : 'left-0',
          width,
          className,
        )}
      >
        <div className="flex items-center gap-3 border-b border-line px-5 py-4 pt-safe">
          <div className="min-w-0 flex-1 text-lg font-bold">{title}</div>
          <button onClick={onClose} className="rounded-full p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700" aria-label="Close">
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto">{children}</div>
        {footer && <div className="border-t border-line bg-white p-4 pb-safe">{footer}</div>}
      </div>
    </div>,
    document.body,
  );
}

// ----------------------------------------------------------------------------
// Imperative confirm / prompt dialogs:  if (await confirm({ title: 'Delete?' })) …

interface DialogRequest {
  kind: 'confirm' | 'prompt';
  title: ReactNode;
  message?: ReactNode;
  confirmText?: string;
  cancelText?: string;
  tone?: 'default' | 'danger';
  /** prompt only */
  inputLabel?: string;
  placeholder?: string;
  options?: string[];
  required?: boolean;
  defaultValue?: string;
  resolve: (v: unknown) => void;
}

const useDialogs = create<{ current: DialogRequest | null }>(() => ({ current: null }));

export type ConfirmOptions = Omit<DialogRequest, 'kind' | 'resolve' | 'inputLabel' | 'placeholder' | 'options' | 'required' | 'defaultValue'>;
export type PromptOptions = Omit<DialogRequest, 'kind' | 'resolve'>;

export function confirm(opts: ConfirmOptions): Promise<boolean> {
  return new Promise((resolve) => useDialogs.setState({ current: { kind: 'confirm', ...opts, resolve: (v) => resolve(Boolean(v)) } }));
}

/** Asks for a short text (or a choice from `options` with an "Other" free-text fallback). Resolves null if cancelled. */
export function prompt(opts: PromptOptions): Promise<string | null> {
  return new Promise((resolve) => useDialogs.setState({ current: { kind: 'prompt', ...opts, resolve: (v) => resolve((v as string | null) ?? null) } }));
}

/** Mount once at the app root. */
export function DialogHost() {
  const current = useDialogs((s) => s.current);
  const [value, setValue] = useState('');
  const [choice, setChoice] = useState('');
  useEffect(() => {
    setValue(current?.defaultValue || '');
    setChoice(current?.options?.[0] || '');
  }, [current]);
  if (!current) return null;
  const close = (result: unknown) => {
    current.resolve(result);
    useDialogs.setState({ current: null });
  };
  const isOther = choice.toLowerCase() === 'other';
  const promptValue = current.options && !isOther ? choice : value.trim();
  const canSubmit = current.kind === 'confirm' || !current.required || !!promptValue;
  return (
    <Modal
      open
      size="sm"
      onClose={() => close(current.kind === 'confirm' ? false : null)}
      hideClose
      footer={
        <>
          <Button variant="ghost" onClick={() => close(current.kind === 'confirm' ? false : null)}>
            {current.cancelText || 'Cancel'}
          </Button>
          <Button
            variant={current.tone === 'danger' ? 'danger' : 'primary'}
            disabled={!canSubmit}
            onClick={() => close(current.kind === 'confirm' ? true : promptValue)}
          >
            {current.confirmText || (current.kind === 'confirm' ? 'Confirm' : 'Submit')}
          </Button>
        </>
      }
    >
      <div className="flex gap-4 pt-3">
        {current.tone === 'danger' && (
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-rose-50 text-rose-600">
            <AlertTriangle className="h-5 w-5" />
          </span>
        )}
        <div className="min-w-0 flex-1">
          <h3 className="text-base font-bold text-ink">{current.title}</h3>
          {current.message && <div className="mt-1.5 text-sm text-muted">{current.message}</div>}
          {current.kind === 'prompt' && (
            <div className="mt-4 space-y-3">
              {current.inputLabel && <p className="text-[13px] font-semibold text-slate-700">{current.inputLabel}</p>}
              {current.options && <Select value={choice} onChange={(e) => setChoice(e.target.value)} options={current.options.map((o) => ({ value: o, label: o }))} />}
              {(!current.options || isOther) && (
                <Textarea autoFocus value={value} onChange={(e) => setValue(e.target.value)} placeholder={current.placeholder || 'Type here…'} rows={3} />
              )}
            </div>
          )}
        </div>
      </div>
    </Modal>
  );
}
