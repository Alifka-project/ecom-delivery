import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { Bike, Car, Motorbike, Scooter } from 'lucide-react';
import { toast } from 'sonner';
import { api, errorMessage } from '@/lib/api';
import type { DeliveryMan } from '@/lib/types';
import { Button, Field, ImageUpload, Input, Modal, RadioCards, Select } from '@/components/ui';
import { AccountFields, accountBody, accountErrors, blankAccount, type AccountForm } from './AccountFields';
import { useAdminZones } from './hooks';
import { FormSection } from './ui';

export type VehicleType = 'bicycle' | 'bike' | 'scooter' | 'car';
export type IdentityType = 'national_id' | 'passport' | 'driving_license';

export const VEHICLES: Array<{ value: VehicleType; label: string; icon: ReactNode }> = [
  { value: 'bicycle', label: 'Bicycle', icon: <Bike className="h-5 w-5" /> },
  { value: 'bike', label: 'Motorbike', icon: <Motorbike className="h-5 w-5" /> },
  { value: 'scooter', label: 'Scooter', icon: <Scooter className="h-5 w-5" /> },
  { value: 'car', label: 'Car', icon: <Car className="h-5 w-5" /> },
];

export const IDENTITY_LABEL: Record<IdentityType, string> = {
  national_id: 'National ID card',
  passport: 'Passport',
  driving_license: 'Driving license',
};

/** Creates a rider account + approved delivery profile (POST /admin/drivers). */
export function AddRiderModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const zonesQ = useAdminZones();
  const [account, setAccount] = useState<AccountForm>(blankAccount);
  const [rider, setRider] = useState({
    zoneId: '',
    vehicleType: 'bike' as VehicleType,
    vehicleNumber: '',
    identityType: 'national_id' as IdentityType,
    identityNumber: '',
    identityImage: null as string | null,
  });
  const [touched, setTouched] = useState(false);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!open) return;
    setAccount(blankAccount());
    setRider({ zoneId: '', vehicleType: 'bike', vehicleNumber: '', identityType: 'national_id', identityNumber: '', identityImage: null });
    setTouched(false);
  }, [open]);
  const set = <K extends keyof typeof rider>(k: K, v: (typeof rider)[K]) => setRider((r) => ({ ...r, [k]: v }));

  const errors = {
    zoneId: !rider.zoneId ? 'Choose the zone they deliver in' : undefined,
    identityNumber: rider.identityNumber.trim().length < 3 ? 'Enter the document number' : undefined,
  };
  const valid = [...Object.values(accountErrors(account)), ...Object.values(errors)].every((e) => !e);
  const err = (k: keyof typeof errors) => (touched ? errors[k] : undefined);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setTouched(true);
    if (!valid) {
      toast.error('Check the highlighted fields');
      return;
    }
    setBusy(true);
    try {
      const created = await api.post<DeliveryMan>('/admin/drivers', {
        account: accountBody(account),
        zoneId: Number(rider.zoneId),
        vehicleType: rider.vehicleType,
        vehicleNumber: rider.vehicleNumber.trim() || null,
        identityType: rider.identityType,
        identityNumber: rider.identityNumber.trim(),
        identityImage: rider.identityImage,
      });
      await Promise.all([qc.invalidateQueries({ queryKey: ['admin', 'drivers'] }), qc.invalidateQueries({ queryKey: ['admin', 'zones'] }), qc.invalidateQueries({ queryKey: ['admin', 'customers'] })]);
      toast.success(`${created.name || 'Rider'} can start delivering`, { description: 'They sign in to the rider app with the phone or email and the temporary password.' });
      onClose();
      navigate(`/admin/drivers/${created.id}`);
    } catch (e2) {
      toast.error(errorMessage(e2));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="xl"
      title="Add a rider"
      description="Creates the rider's sign-in and an approved delivery profile."
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form="add-rider-form" loading={busy}>
            Create rider
          </Button>
        </>
      }
    >
      <form id="add-rider-form" onSubmit={submit} className="grid grid-cols-1 gap-6 pt-2 lg:grid-cols-2">
        <FormSection title="Account" className="min-w-0">
          <AccountFields value={account} onChange={setAccount} showErrors={touched} />
        </FormSection>
        <div className="min-w-0 space-y-6">
          <FormSection title="Delivery">
            <Field label="Zone" required error={err('zoneId')}>
              <Select
                value={rider.zoneId}
                onChange={(e) => set('zoneId', e.target.value)}
                options={(zonesQ.data || []).map((z) => ({ value: z.id, label: z.status ? z.name : `${z.name} (disabled)` }))}
                placeholder={zonesQ.isLoading ? 'Loading…' : 'Choose zone'}
                invalid={!!err('zoneId')}
              />
            </Field>
            <Field label="Vehicle">
              <RadioCards columns={2} value={rider.vehicleType} onChange={(v) => set('vehicleType', v)} options={VEHICLES.map((v) => ({ value: v.value, label: v.label, icon: v.icon }))} />
            </Field>
            <Field label="Plate number" hint="Leave empty for bicycles">
              <Input value={rider.vehicleNumber} onChange={(e) => set('vehicleNumber', e.target.value)} maxLength={30} placeholder="e.g. NY-4821" />
            </Field>
          </FormSection>
          <FormSection title="Identity" description="Keep a copy of the document you checked.">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Field label="Document type">
                <Select value={rider.identityType} onChange={(e) => set('identityType', e.target.value as IdentityType)} options={Object.entries(IDENTITY_LABEL).map(([value, label]) => ({ value, label }))} />
              </Field>
              <Field label="Document number" required error={err('identityNumber')}>
                <Input value={rider.identityNumber} onChange={(e) => set('identityNumber', e.target.value)} maxLength={40} />
              </Field>
            </div>
            <Field label="Document photo">
              <ImageUpload value={rider.identityImage} onChange={(v) => set('identityImage', v)} aspect="wide" accept="image/*,application/pdf" label="Upload a photo or PDF" />
            </Field>
          </FormSection>
        </div>
      </form>
    </Modal>
  );
}
