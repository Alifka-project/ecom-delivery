import { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { Check, X } from 'lucide-react';
import { toast } from 'sonner';
import { api, errorMessage } from '@/lib/api';
import { currencySymbol, money } from '@/lib/format';
import { invalidateOrderData } from '@/lib/queryClient';
import { Button, Field, Input, Modal, prompt, Textarea, type ButtonSize } from '@/components/ui';

const REJECT_REASONS = [
  'The order was delivered as described',
  'Not enough evidence of the problem',
  'Requested outside the refund window',
  'Duplicate request',
  'Other',
];

/** Approve (with an optional partial amount and note) / reject buttons for a pending refund request. */
export function RefundDecision({
  refundId,
  amount,
  orderTotal,
  orderCode,
  size = 'sm',
  full,
}: {
  refundId: number;
  amount: number;
  orderTotal: number;
  orderCode: string;
  size?: ButtonSize;
  full?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [value, setValue] = useState(String(amount));
  const [note, setNote] = useState('');
  const n = Number(value);
  const invalid = !value.trim() || !Number.isFinite(n) || n <= 0 || n > orderTotal + 0.001;

  const approve = useMutation({
    mutationFn: () => api.post(`/admin/refunds/${refundId}/approve`, { amount: n, adminNote: note.trim().slice(0, 300) || undefined }),
    onSuccess: () => {
      toast.success(`Refund approved — ${money(n)} credited to the customer's wallet`);
      setOpen(false);
      invalidateOrderData();
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  const reject = useMutation({
    mutationFn: (adminNote: string) => api.post(`/admin/refunds/${refundId}/reject`, { adminNote: adminNote.slice(0, 300) }),
    onSuccess: () => {
      toast.success('Refund request rejected');
      invalidateOrderData();
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  const onReject = async () => {
    const reason = await prompt({
      title: `Reject the refund for #${orderCode}?`,
      message: 'The customer sees your reason and the order goes back to Delivered.',
      inputLabel: 'Reason',
      options: REJECT_REASONS,
      required: true,
      tone: 'danger',
      confirmText: 'Reject refund',
    });
    if (reason) reject.mutate(reason);
  };

  return (
    <>
      <div className={full ? 'grid grid-cols-2 gap-2' : 'flex flex-wrap gap-2'}>
        <Button
          size={size}
          full={full}
          leftIcon={<Check className="h-4 w-4" />}
          onClick={() => {
            setValue(String(amount));
            setNote('');
            setOpen(true);
          }}
        >
          Approve
        </Button>
        <Button size={size} full={full} variant="danger-soft" leftIcon={<X className="h-4 w-4" />} loading={reject.isPending} onClick={onReject}>
          Reject
        </Button>
      </div>
      <Modal
        open={open}
        onClose={() => !approve.isPending && setOpen(false)}
        size="sm"
        title={`Approve refund for #${orderCode}`}
        description="The amount is credited to the customer's wallet right away and the store's earning for this order is reversed."
        footer={
          <>
            <Button variant="ghost" onClick={() => setOpen(false)} disabled={approve.isPending}>
              Cancel
            </Button>
            <Button onClick={() => approve.mutate()} loading={approve.isPending} disabled={invalid}>
              Approve {Number.isFinite(n) && n > 0 ? money(n) : ''}
            </Button>
          </>
        }
      >
        <div className="space-y-4 pt-2">
          <Field
            label="Refund amount"
            hint={`Requested ${money(amount)} · order total ${money(orderTotal)}`}
            error={value.trim() && invalid ? `Enter an amount between ${money(0.01)} and ${money(orderTotal)}` : undefined}
          >
            <Input inputMode="decimal" value={value} onChange={(e) => setValue(e.target.value)} icon={<span className="text-sm font-semibold">{currencySymbol()}</span>} />
          </Field>
          <Field label="Note to the customer" hint="Optional">
            <Textarea rows={2} maxLength={300} value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. Sorry about the missing item — refunded in full." />
          </Field>
        </div>
      </Modal>
    </>
  );
}
