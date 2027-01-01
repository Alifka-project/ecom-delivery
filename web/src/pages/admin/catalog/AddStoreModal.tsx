import { useEffect, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { api, errorMessage } from '@/lib/api';
import type { PrivateStore } from '@/lib/types';
import { LocationPicker, type PickedLocation } from '@/components/map/LocationPicker';
import { Button, Field, ImageUpload, Input, Modal, Select } from '@/components/ui';
import { AccountFields, accountBody, accountErrors, blankAccount, type AccountForm } from './AccountFields';
import { numOrNull, useAdminModules } from './hooks';
import { EMAIL_RE } from './partners';
import { FormSection, NumberInput, TextareaField } from './ui';

const blankStore = () => ({
  name: '',
  moduleId: '',
  phone: '',
  email: '',
  address: '',
  description: '',
  cuisine: '',
  logo: null as string | null,
  cover: null as string | null,
  minDeliveryTime: '20',
  maxDeliveryTime: '40',
});

/** Creates an owner account plus an approved store (POST /admin/stores). */
export function AddStoreModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const modulesQ = useAdminModules();
  const [account, setAccount] = useState<AccountForm>(blankAccount);
  const [store, setStore] = useState(blankStore);
  const [loc, setLoc] = useState<PickedLocation | null>(null);
  const [addressEdited, setAddressEdited] = useState(false);
  const [touched, setTouched] = useState(false);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!open) return;
    setAccount(blankAccount());
    setStore(blankStore());
    setLoc(null);
    setAddressEdited(false);
    setTouched(false);
  }, [open]);
  const set = <K extends keyof ReturnType<typeof blankStore>>(k: K, v: ReturnType<typeof blankStore>[K]) => setStore((s) => ({ ...s, [k]: v }));

  const modules = (modulesQ.data || []).filter((m) => m.type !== 'parcel');
  const module = modules.find((m) => String(m.id) === store.moduleId);
  const minT = numOrNull(store.minDeliveryTime);
  const maxT = numOrNull(store.maxDeliveryTime);
  const accErr = accountErrors(account);
  const storeErr = {
    name: store.name.trim().length < 2 ? 'Enter the store name' : undefined,
    moduleId: !module ? 'Choose a business type' : undefined,
    phone: store.phone.trim() && store.phone.replace(/[^\d+]/g, '').length < 6 ? 'Enter a valid phone number' : undefined,
    email: store.email.trim() && !EMAIL_RE.test(store.email.trim()) ? 'Enter a valid email' : undefined,
    address: store.address.trim().length < 3 ? 'Enter the street address' : undefined,
    location: !loc ? 'Drop the pin on the store' : !loc.zone ? 'The pin is outside every delivery zone' : undefined,
    times:
      minT === null || maxT === null || !Number.isInteger(minT) || !Number.isInteger(maxT) || minT < 5 || maxT > 300 || minT > maxT
        ? 'Use whole minutes between 5 and 300, minimum first'
        : undefined,
  };
  const valid = [...Object.values(accErr), ...Object.values(storeErr)].every((e) => !e);
  const err = (k: keyof typeof storeErr) => (touched ? storeErr[k] : undefined);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setTouched(true);
    if (!valid || !loc) {
      toast.error('Check the highlighted fields');
      return;
    }
    setBusy(true);
    try {
      const created = await api.post<PrivateStore>('/admin/stores', {
        owner: accountBody(account),
        store: {
          name: store.name.trim(),
          moduleId: Number(store.moduleId),
          address: store.address.trim(),
          lat: loc.lat,
          lng: loc.lng,
          phone: store.phone.trim() || account.phone.trim(),
          email: store.email.trim(),
          logo: store.logo,
          cover: store.cover,
          description: store.description.trim() || null,
          cuisine: module?.type === 'food' ? store.cuisine.trim() || null : null,
          minDeliveryTime: minT,
          maxDeliveryTime: maxT,
        },
      });
      await Promise.all([
        qc.invalidateQueries({ queryKey: ['admin', 'stores'] }),
        qc.invalidateQueries({ queryKey: ['admin', 'modules'] }),
        qc.invalidateQueries({ queryKey: ['admin', 'zones'] }),
        qc.invalidateQueries({ queryKey: ['admin', 'customers'] }),
      ]);
      toast.success(`${created.name} is live`, { description: 'The owner can sign in to the seller center with the phone or email and the temporary password.' });
      onClose();
      navigate(`/admin/stores/${created.id}`);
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
      title="Add a store"
      description="Creates the owner's sign-in and an approved store in one step."
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form="add-store-form" loading={busy}>
            Create store
          </Button>
        </>
      }
    >
      <form id="add-store-form" onSubmit={submit} className="grid grid-cols-1 gap-6 pt-2 lg:grid-cols-2">
        <div className="min-w-0 space-y-6">
          <FormSection title="Owner account" description="The owner signs in to the seller center with these details.">
            <AccountFields value={account} onChange={setAccount} showErrors={touched} />
          </FormSection>
          <FormSection title="Store details">
            <Field label="Store name" required error={err('name')}>
              <Input value={store.name} onChange={(e) => set('name', e.target.value)} maxLength={80} placeholder="e.g. Green Basket Market" />
            </Field>
            <Field label="Business type" required error={err('moduleId')}>
              <Select value={store.moduleId} onChange={(e) => set('moduleId', e.target.value)} options={modules.map((m) => ({ value: m.id, label: `${m.icon || ''} ${m.name}`.trim() }))} placeholder="Choose module" invalid={!!err('moduleId')} />
            </Field>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Field label="Store phone" hint="Defaults to the owner's phone" error={err('phone')}>
                <Input type="tel" value={store.phone} onChange={(e) => set('phone', e.target.value)} maxLength={20} placeholder={account.phone || 'Same as owner'} />
              </Field>
              <Field label="Store email" error={err('email')}>
                <Input type="email" value={store.email} onChange={(e) => set('email', e.target.value)} placeholder="Optional" />
              </Field>
            </div>
            <Field label="Delivery time (minutes)" required error={err('times')}>
              <div className="flex items-center gap-2">
                <NumberInput value={store.minDeliveryTime} onChange={(e) => set('minDeliveryTime', e.target.value)} min={5} max={240} step={1} />
                <span className="text-sm text-muted">to</span>
                <NumberInput value={store.maxDeliveryTime} onChange={(e) => set('maxDeliveryTime', e.target.value)} min={5} max={300} step={1} />
              </div>
            </Field>
            {module?.type === 'food' && (
              <Field label="Cuisine" hint="Comma separated, e.g. Italian, Pizza">
                <Input value={store.cuisine} onChange={(e) => set('cuisine', e.target.value)} maxLength={120} />
              </Field>
            )}
            <TextareaField label="About the store" value={store.description} onChange={(v) => set('description', v)} max={500} rows={3} />
          </FormSection>
        </div>
        <div className="min-w-0 space-y-6">
          <FormSection title="Location" description="Move the map so the pin sits on the store entrance.">
            <LocationPicker
              value={loc}
              mapClassName="h-64"
              onChange={(p) => {
                setLoc(p);
                if (!addressEdited) setStore((s) => ({ ...s, address: p.address }));
              }}
            />
            {err('location') && <p className="text-xs font-medium text-rose-600">{err('location')}</p>}
            <Field label="Street address" required error={err('address')} hint="Filled from the pin — adjust if needed">
              <Input
                value={store.address}
                onChange={(e) => {
                  setAddressEdited(true);
                  set('address', e.target.value);
                }}
              />
            </Field>
          </FormSection>
          <FormSection title="Branding">
            <div className="grid grid-cols-[110px_1fr] gap-3">
              <Field label="Logo">
                <ImageUpload value={store.logo} onChange={(v) => set('logo', v)} label="Logo" />
              </Field>
              <Field label="Cover">
                <ImageUpload value={store.cover} onChange={(v) => set('cover', v)} aspect="wide" label="Cover photo" />
              </Field>
            </div>
          </FormSection>
        </div>
      </form>
    </Modal>
  );
}
