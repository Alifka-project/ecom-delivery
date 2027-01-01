import { useEffect, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { ChevronDown } from 'lucide-react';
import { api, errorMessage } from '@/lib/api';
import { cn } from '@/lib/cn';
import { money } from '@/lib/format';
import type { Order } from '@/lib/types';
import { useSettings } from '@/hooks/useConfig';
import { Avatar, Button, Field, ImageUpload, Img, Modal, RadioCards, RatingInput, Textarea } from '@/components/ui';

const RATING_WORDS = ['', 'Terrible', 'Bad', 'Okay', 'Good', 'Excellent'];

function RatingBlock({ title, subtitle, avatar, value, onChange, comment, onComment, placeholder }: {
  title: string;
  subtitle?: string;
  avatar: React.ReactNode;
  value: number;
  onChange: (v: number) => void;
  comment: string;
  onComment: (v: string) => void;
  placeholder: string;
}) {
  return (
    <div className="rounded-2xl border border-line p-4">
      <div className="flex items-center gap-3">
        {avatar}
        <div className="min-w-0">
          <p className="truncate font-bold text-ink">{title}</p>
          {subtitle && <p className="truncate text-xs text-muted">{subtitle}</p>}
        </div>
      </div>
      <div className="mt-3 flex items-center gap-3">
        <RatingInput value={value} onChange={onChange} size={32} />
        <span className="text-sm font-semibold text-slate-600">{RATING_WORDS[value]}</span>
      </div>
      {value > 0 && <Textarea className="mt-3" rows={2} maxLength={500} value={comment} onChange={(e) => onComment(e.target.value)} placeholder={placeholder} />}
    </div>
  );
}

/** Rate the store, the rider and (optionally) each item of a delivered order — one review per order. */
export function ReviewModal({ order, open, onClose }: { order: Order; open: boolean; onClose: () => void }) {
  const qc = useQueryClient();
  const [store, setStore] = useState(0);
  const [storeComment, setStoreComment] = useState('');
  const [driver, setDriver] = useState(0);
  const [driverComment, setDriverComment] = useState('');
  const [items, setItems] = useState<Record<number, number>>({});
  const [showItems, setShowItems] = useState(false);
  const [busy, setBusy] = useState(false);
  const rateable = (order.items ?? []).filter((i) => i.itemId);
  const hasStore = !!order.store && order.orderType !== 'parcel';
  const hasDriver = !!order.deliveryMan;

  useEffect(() => {
    if (!open) return;
    setStore(0);
    setStoreComment('');
    setDriver(0);
    setDriverComment('');
    setItems({});
  }, [open]);

  const nothing = !store && !driver && !Object.values(items).some(Boolean);
  const submit = async () => {
    setBusy(true);
    try {
      await api.post(`/orders/${order.id}/review`, {
        storeRating: hasStore && store ? store : undefined,
        storeComment: hasStore && store && storeComment.trim() ? storeComment.trim() : undefined,
        driverRating: hasDriver && driver ? driver : undefined,
        driverComment: hasDriver && driver && driverComment.trim() ? driverComment.trim() : undefined,
        items: Object.entries(items)
          .filter(([, r]) => r > 0)
          .map(([itemId, rating]) => ({ itemId: Number(itemId), rating })),
      });
      toast.success('Thanks for your feedback!');
      void qc.invalidateQueries({ queryKey: ['order', String(order.id)] });
      void qc.invalidateQueries({ queryKey: ['orders'] });
      onClose();
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="How was your order?"
      description="Your rating helps other customers and helps partners improve."
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Later
          </Button>
          <Button loading={busy} disabled={nothing} onClick={submit}>
            Submit review
          </Button>
        </>
      }
    >
      <div className="space-y-3">
        {hasStore && (
          <RatingBlock
            title={order.store!.name}
            subtitle="Rate the store"
            avatar={<Img src={order.store!.logo} alt="" className="h-11 w-11 shrink-0 rounded-xl border border-line" />}
            value={store}
            onChange={setStore}
            comment={storeComment}
            onComment={setStoreComment}
            placeholder="What did you like? What could be better?"
          />
        )}
        {hasDriver && (
          <RatingBlock
            title={order.deliveryMan!.name || 'Your rider'}
            subtitle="Rate the delivery"
            avatar={<Avatar src={order.deliveryMan!.avatar} name={order.deliveryMan!.name} size={44} />}
            value={driver}
            onChange={setDriver}
            comment={driverComment}
            onComment={setDriverComment}
            placeholder="Was the rider friendly and on time?"
          />
        )}
        {rateable.length > 0 && (
          <div className="rounded-2xl border border-line">
            <button onClick={() => setShowItems((v) => !v)} className="flex w-full items-center justify-between px-4 py-3 text-sm font-semibold text-ink">
              Rate individual items <span className="font-normal text-muted">(optional)</span>
              <ChevronDown className={cn('ml-auto h-4 w-4 text-slate-400 transition', showItems && 'rotate-180')} />
            </button>
            {showItems && (
              <ul className="divide-y divide-line border-t border-line">
                {rateable.map((i) => (
                  <li key={i.id} className="flex items-center gap-3 px-4 py-3">
                    <Img src={i.image} alt="" className="h-10 w-10 shrink-0 rounded-lg" />
                    <p className="min-w-0 flex-1 truncate text-sm font-medium">{i.name}</p>
                    <RatingInput value={items[i.itemId!] ?? 0} onChange={(v) => setItems((s) => ({ ...s, [i.itemId!]: v }))} size={22} />
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </div>
    </Modal>
  );
}

/** Ask for a refund of a delivered order (paid back to the wallet once an admin approves). */
export function RefundModal({ order, open, onClose }: { order: Order; open: boolean; onClose: () => void }) {
  const qc = useQueryClient();
  const settings = useSettings();
  const reasons = settings.refundReasons.length ? settings.refundReasons : ['Other'];
  const [reason, setReason] = useState(reasons[0]);
  const [note, setNote] = useState('');
  const [image, setImage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open) return;
    setReason(reasons[0]);
    setNote('');
    setImage(null);
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  const needsNote = reason.toLowerCase() === 'other';
  const submit = async () => {
    setBusy(true);
    try {
      await api.post(`/orders/${order.id}/refund`, { reason, note: note.trim() || undefined, image: image || undefined });
      toast.success('Refund requested', { description: 'We will review it and update you shortly.' });
      void qc.invalidateQueries({ queryKey: ['order', String(order.id)] });
      void qc.invalidateQueries({ queryKey: ['orders'] });
      onClose();
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Request a refund"
      description={`If approved, ${money(order.total)} is returned to your ${settings.businessName} wallet.`}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button loading={busy} disabled={needsNote && note.trim().length < 3} onClick={submit}>
            Submit request
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <Field label="What went wrong?">
          <RadioCards value={reason} onChange={setReason} options={reasons.map((r) => ({ value: r, label: r }))} columns={2} />
        </Field>
        <Field label={needsNote ? 'Tell us more' : 'Details (optional)'}>
          <Textarea rows={3} maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Describe the problem so we can resolve it quickly" />
        </Field>
        <Field label="Photo (optional)" hint="A photo of the damaged or wrong item speeds up the review.">
          <ImageUpload value={image} onChange={setImage} label="Add photo" aspect="wide" className="max-w-xs" />
        </Field>
      </div>
    </Modal>
  );
}
