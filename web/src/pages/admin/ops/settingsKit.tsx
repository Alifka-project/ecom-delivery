import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowDown, ArrowUp, Plus, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { api, errorMessage } from '@/lib/api';
import { cn } from '@/lib/cn';
import type { AdminSettings, Faq } from '@/lib/types';
import { Button, Input, Switch, Textarea } from '@/components/ui';

export type SettingKey = keyof AdminSettings;

const pick = (src: AdminSettings, keys: SettingKey[]) => Object.fromEntries(keys.map((k) => [k, src[k]])) as Partial<AdminSettings>;
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/** Cleans list values before saving: trims, drops empty rows and duplicates. */
function sanitize(patch: Partial<AdminSettings>): Partial<AdminSettings> {
  const out: Record<string, unknown> = { ...patch };
  for (const [k, v] of Object.entries(out)) {
    if (k === 'faqs' && Array.isArray(v)) {
      out[k] = (v as Faq[]).map((f) => ({ q: f.q.trim(), a: f.a.trim() })).filter((f) => f.q || f.a);
    } else if (Array.isArray(v)) {
      const seen = new Set<string>();
      out[k] = (v as string[])
        .map((s) => String(s).trim())
        .filter((s) => s && !seen.has(s.toLowerCase()) && seen.add(s.toLowerCase()));
    } else if (typeof v === 'string') {
      out[k] = v.trim();
    }
  }
  return out as Partial<AdminSettings>;
}

/**
 * Loads GET /admin/settings into an editable draft shared by every tab. `save(keys)` sends only those keys
 * (PUT accepts a partial object), refreshes the cache and invalidates the public config so the storefront updates.
 */
export function useSettingsDraft() {
  const qc = useQueryClient();
  const query = useQuery({ queryKey: ['admin', 'settings'], queryFn: () => api.get<AdminSettings>('/admin/settings') });
  const server = query.data;
  const [draft, setDraft] = useState<AdminSettings | null>(null);

  useEffect(() => {
    if (server && !draft) setDraft(server);
  }, [server, draft]);

  const set = useCallback(<K extends SettingKey>(key: K, value: AdminSettings[K]) => {
    setDraft((d) => (d ? { ...d, [key]: value } : d));
  }, []);

  const dirtyKeys = (keys: SettingKey[]) => (draft && server ? keys.filter((k) => !same(draft[k], server[k])) : []);

  const reset = (keys: SettingKey[]) => setDraft((d) => (d && server ? { ...d, ...pick(server, keys) } : d));

  const mutation = useMutation({
    mutationFn: (patch: Partial<AdminSettings>) => api.put<AdminSettings>('/admin/settings', patch),
    onSuccess: (saved, patch) => {
      qc.setQueryData(['admin', 'settings'], saved);
      setDraft((d) => (d ? { ...d, ...pick(saved, Object.keys(patch) as SettingKey[]) } : saved));
      qc.invalidateQueries({ queryKey: ['config'] });
      toast.success('Settings saved');
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  const save = (keys: SettingKey[]) => {
    if (!draft) return;
    mutation.mutate(sanitize(pick(draft, keys)));
  };

  return { query, server, draft, set, dirtyKeys, reset, save, saving: mutation.isPending };
}

// ---------------------------------------------------------------- validation helpers

export type Errors = Partial<Record<SettingKey, string>>;

export const checkNumber = (v: number, opts: { min?: number; max?: number; integer?: boolean; positive?: boolean } = {}) => {
  if (!Number.isFinite(v)) return 'Enter a number';
  if (opts.positive && v <= 0) return 'Must be greater than 0';
  if (v < (opts.min ?? 0)) return `Must be at least ${opts.min ?? 0}`;
  if (opts.max !== undefined && v > opts.max) return `Must be ${opts.max} or less`;
  if (opts.integer && !Number.isInteger(v)) return 'Enter a whole number';
  return undefined;
};

// ---------------------------------------------------------------- inputs

/** Numeric text input that keeps partially typed values ("1.") while reporting numbers (NaN when empty). */
export function NumberInput({
  value,
  onChange,
  prefix,
  suffix,
  integer,
  invalid,
  disabled,
  placeholder,
  id,
}: {
  value: number;
  onChange: (n: number) => void;
  prefix?: ReactNode;
  suffix?: ReactNode;
  integer?: boolean;
  invalid?: boolean;
  disabled?: boolean;
  placeholder?: string;
  id?: string;
}) {
  const [text, setText] = useState(Number.isFinite(value) ? String(value) : '');
  useEffect(() => {
    const current = text.trim() === '' ? NaN : Number(text.replace(',', '.'));
    if (!(current === value || (Number.isNaN(current) && Number.isNaN(value)))) setText(Number.isFinite(value) ? String(value) : '');
  }, [value]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <Input
      id={id}
      inputMode={integer ? 'numeric' : 'decimal'}
      value={text}
      disabled={disabled}
      invalid={invalid}
      placeholder={placeholder}
      icon={prefix ? <span className="text-sm font-semibold">{prefix}</span> : undefined}
      suffix={suffix}
      onChange={(e) => {
        const t = e.target.value;
        setText(t);
        onChange(t.trim() === '' ? NaN : Number(t.replace(',', '.')));
      }}
    />
  );
}

/** Setting row with a title, description and a switch on the right. The whole row toggles. */
export function ToggleRow({ label, description, checked, onChange, disabled }: { label: ReactNode; description?: ReactNode; checked: boolean; onChange: (v: boolean) => void; disabled?: boolean }) {
  return (
    <label className={cn('flex cursor-pointer items-start justify-between gap-4 py-3.5', disabled && 'cursor-not-allowed opacity-60')}>
      <span className="min-w-0">
        <span className="block text-sm font-semibold text-ink">{label}</span>
        {description && <span className="mt-0.5 block text-sm text-muted">{description}</span>}
      </span>
      <Switch checked={checked} onChange={onChange} disabled={disabled} className="mt-0.5" />
    </label>
  );
}

const iconBtn = 'flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 disabled:pointer-events-none disabled:opacity-30';

function move<T>(list: T[], from: number, to: number) {
  const next = [...list];
  const [x] = next.splice(from, 1);
  next.splice(to, 0, x);
  return next;
}

/** Editable list of short strings (cancellation / refund reasons). */
export function ListEditor({ value, onChange, placeholder = 'Add a reason…', error }: { value: string[]; onChange: (v: string[]) => void; placeholder?: string; error?: string }) {
  const [text, setText] = useState('');
  const add = () => {
    const t = text.trim();
    if (!t) return;
    if (value.some((v) => v.trim().toLowerCase() === t.toLowerCase())) {
      toast.error('That one is already in the list');
      return;
    }
    onChange([...value, t]);
    setText('');
  };
  return (
    <div>
      {value.length === 0 ? (
        <p className="mb-3 rounded-xl border border-dashed border-slate-300 px-4 py-5 text-center text-sm text-muted">No entries yet — add the first one below.</p>
      ) : (
        <ul className="mb-3 space-y-2">
          {value.map((v, i) => (
            <li key={i} className="flex items-center gap-1.5">
              <span className="w-6 shrink-0 text-center text-xs font-semibold text-slate-400">{i + 1}</span>
              <div className="min-w-0 flex-1">
                <Input value={v} maxLength={120} onChange={(e) => onChange(value.map((x, j) => (j === i ? e.target.value : x)))} aria-label={`Entry ${i + 1}`} />
              </div>
              <button type="button" className={iconBtn} disabled={i === 0} onClick={() => onChange(move(value, i, i - 1))} aria-label="Move up">
                <ArrowUp className="h-4 w-4" />
              </button>
              <button type="button" className={iconBtn} disabled={i === value.length - 1} onClick={() => onChange(move(value, i, i + 1))} aria-label="Move down">
                <ArrowDown className="h-4 w-4" />
              </button>
              <button type="button" className={cn(iconBtn, 'hover:bg-rose-50 hover:text-rose-600')} onClick={() => onChange(value.filter((_, j) => j !== i))} aria-label="Remove">
                <Trash2 className="h-4 w-4" />
              </button>
            </li>
          ))}
        </ul>
      )}
      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          add();
        }}
      >
        <div className="min-w-0 flex-1">
          <Input value={text} maxLength={120} onChange={(e) => setText(e.target.value)} placeholder={placeholder} />
        </div>
        <Button type="submit" variant="soft" leftIcon={<Plus className="h-4 w-4" />} disabled={!text.trim()}>
          Add
        </Button>
      </form>
      {error && <p className="mt-1.5 text-xs font-medium text-rose-600">{error}</p>}
    </div>
  );
}

/** Question / answer rows for the help centre. */
export function FaqEditor({ value, onChange }: { value: Faq[]; onChange: (v: Faq[]) => void }) {
  const update = (i: number, patch: Partial<Faq>) => onChange(value.map((f, j) => (j === i ? { ...f, ...patch } : f)));
  return (
    <div className="space-y-3">
      {value.length === 0 && <p className="rounded-xl border border-dashed border-slate-300 px-4 py-6 text-center text-sm text-muted">No questions yet.</p>}
      {value.map((f, i) => {
        const incomplete = (!!f.q.trim() && !f.a.trim()) || (!f.q.trim() && !!f.a.trim());
        return (
          <div key={i} className={cn('rounded-2xl border bg-slate-50/50 p-3.5', incomplete ? 'border-rose-300' : 'border-line')}>
            <div className="flex items-start gap-2">
              <span className="mt-2.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-brand-50 text-xs font-bold text-brand-700">{i + 1}</span>
              <div className="min-w-0 flex-1 space-y-2">
                <Input value={f.q} maxLength={200} onChange={(e) => update(i, { q: e.target.value })} placeholder="Question" aria-label={`Question ${i + 1}`} />
                <Textarea rows={2} value={f.a} maxLength={1000} onChange={(e) => update(i, { a: e.target.value })} placeholder="Answer" aria-label={`Answer ${i + 1}`} />
                {incomplete && <p className="text-xs font-medium text-rose-600">Add both a question and an answer, or remove this row.</p>}
              </div>
              <div className="flex shrink-0 flex-col">
                <button type="button" className={iconBtn} disabled={i === 0} onClick={() => onChange(move(value, i, i - 1))} aria-label="Move up">
                  <ArrowUp className="h-4 w-4" />
                </button>
                <button type="button" className={iconBtn} disabled={i === value.length - 1} onClick={() => onChange(move(value, i, i + 1))} aria-label="Move down">
                  <ArrowDown className="h-4 w-4" />
                </button>
                <button type="button" className={cn(iconBtn, 'hover:bg-rose-50 hover:text-rose-600')} onClick={() => onChange(value.filter((_, j) => j !== i))} aria-label="Remove question">
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </div>
          </div>
        );
      })}
      <Button variant="soft" leftIcon={<Plus className="h-4 w-4" />} onClick={() => onChange([...value, { q: '', a: '' }])}>
        Add question
      </Button>
    </div>
  );
}

/** Sticky footer with the save state of the current form section. */
export function SaveBar({
  dirty,
  saving,
  onSave,
  onDiscard,
  blocked,
  unsavedElsewhere,
}: {
  dirty: boolean;
  saving: boolean;
  onSave: () => void;
  onDiscard: () => void;
  blocked?: string;
  /** Other sections have unsaved edits too (keeps the leave-page warning on). */
  unsavedElsewhere?: boolean;
}) {
  const guard = dirty || !!unsavedElsewhere;
  // Warn before a reload / tab close drops unsaved edits.
  useEffect(() => {
    if (!guard) return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [guard]);
  return (
    <div className="sticky bottom-0 z-20 mt-6" style={{ paddingBottom: 'max(0.75rem, env(safe-area-inset-bottom))' }}>
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-white/95 px-4 py-3 shadow-lift backdrop-blur">
        <p className="min-w-0 text-sm">
          {blocked && dirty ? (
            <span className="font-semibold text-rose-600">{blocked}</span>
          ) : dirty ? (
            <span className="inline-flex items-center gap-2 font-semibold text-amber-700">
              <span className="h-2 w-2 rounded-full bg-amber-500" />
              Unsaved changes
            </span>
          ) : (
            <span className="text-muted">All changes saved</span>
          )}
        </p>
        <div className="flex gap-2">
          <Button variant="ghost" size="sm" disabled={!dirty || saving} onClick={onDiscard}>
            Discard
          </Button>
          <Button size="sm" disabled={!dirty || !!blocked} loading={saving} onClick={onSave}>
            Save changes
          </Button>
        </div>
      </div>
    </div>
  );
}
