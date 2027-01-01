import { useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { api, errorMessage } from '@/lib/api';
import { confirm, prompt } from '@/components/ui';
import type { PartnerStatus } from './types';

type Kind = 'stores' | 'drivers';

const REASONS: Record<Kind, Record<'rejected' | 'suspended', string[]>> = {
  stores: {
    rejected: ['Incomplete or unclear business details', 'Location is outside our service area', 'Duplicate application', 'Products not allowed on the platform', 'Other'],
    suspended: ['Too many canceled or late orders', 'Repeated customer complaints', 'Unpaid cash balance', 'Policy violation', 'Other'],
  },
  drivers: {
    rejected: ['Identity document is unclear or invalid', 'Vehicle details are missing', 'Duplicate application', 'Other'],
    suspended: ['Repeated late or failed deliveries', 'Repeated customer complaints', 'Unpaid cash balance', 'Policy violation', 'Other'],
  },
};

/**
 * Approve / reject / suspend / reactivate a store or rider with the right confirmation or reason prompt.
 * Resolves true when the status changed.
 */
export function usePartnerStatus(kind: Kind) {
  const qc = useQueryClient();
  const noun = kind === 'stores' ? 'store' : 'rider';
  return async (target: { id: number; name?: string | null; status: string }, status: PartnerStatus): Promise<boolean> => {
    const name = target.name || `this ${noun}`;
    let reason: string | undefined;
    if (status === 'approved') {
      const reactivating = target.status === 'suspended';
      const ok = await confirm({
        title: reactivating ? `Reactivate ${name}?` : `Approve ${name}?`,
        message:
          kind === 'stores'
            ? reactivating
              ? 'The store becomes visible to customers again and can receive orders.'
              : 'The store goes live for customers and the owner is notified.'
            : reactivating
              ? 'The rider can go online and take deliveries again.'
              : 'The rider can go online and start accepting deliveries. They will be notified.',
        confirmText: reactivating ? 'Reactivate' : 'Approve',
      });
      if (!ok) return false;
    } else if (status === 'rejected' || status === 'suspended') {
      const r = await prompt({
        title: status === 'rejected' ? `Reject ${name}?` : `Suspend ${name}?`,
        message:
          status === 'rejected'
            ? `The applicant is notified with the reason below.`
            : kind === 'stores'
              ? 'The store is hidden from customers until you reactivate it. The owner sees the reason.'
              : 'The rider is taken offline and cannot take deliveries until reactivated. They see the reason.',
        inputLabel: 'Reason',
        options: REASONS[kind][status],
        required: true,
        placeholder: 'Explain briefly',
        confirmText: status === 'rejected' ? 'Reject' : 'Suspend',
        tone: 'danger',
      });
      if (r === null) return false;
      reason = r;
    }
    try {
      await api.post(`/admin/${kind}/${target.id}/status`, { status, reason });
      await Promise.all([qc.invalidateQueries({ queryKey: ['admin', kind] }), qc.invalidateQueries({ queryKey: ['admin', 'dashboard'] })]);
      const done: Record<PartnerStatus, string> = {
        approved: target.status === 'suspended' ? `${name} is active again` : `${name} is approved`,
        rejected: `${name} was rejected`,
        suspended: `${name} is suspended`,
        pending: `${name} moved back to review`,
      };
      toast.success(done[status]);
      return true;
    } catch (e) {
      toast.error(errorMessage(e));
      return false;
    }
  };
}

/** Random, readable temporary password for accounts created by the admin. */
export function tempPassword(len = 10) {
  const chars = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKMNPQRSTUVWXYZ23456789';
  return Array.from({ length: len }, () => chars[Math.floor(Math.random() * chars.length)]).join('');
}

export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
