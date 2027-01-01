import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Briefcase, Home, MapPin } from 'lucide-react';
import { toast } from 'sonner';
import { api, errorMessage } from '@/lib/api';
import { cn } from '@/lib/cn';
import type { Address } from '@/lib/types';
import { useAuth } from '@/store/auth';
import { LocationPicker, type PickedLocation } from '@/components/map/LocationPicker';
import { Button, Checkbox, Field, Input, Modal } from '@/components/ui';

const PRESETS = [
  { label: 'Home', icon: <Home className="h-3.5 w-3.5" /> },
  { label: 'Office', icon: <Briefcase className="h-3.5 w-3.5" /> },
  { label: 'Other', icon: <MapPin className="h-3.5 w-3.5" /> },
];

/**
 * Create or edit a saved address: pin on the map (search / GPS / drag), label, contact and details.
 * Saves to /customer/addresses and returns the saved address.
 */
export function AddressFormModal({
  open,
  onClose,
  address,
  onSaved,
  initial,
}: {
  open: boolean;
  onClose: () => void;
  /** Address to edit (omit to create). */
  address?: Address | null;
  onSaved?: (a: Address) => void;
  /** Starting pin for a new address (e.g. the current delivery location). */
  initial?: { lat: number; lng: number; address?: string } | null;
}) {
  if (!open) return null;
  return <AddressForm key={address?.id ?? 'new'} onClose={onClose} address={address} onSaved={onSaved} initial={initial} />;
}

function AddressForm({ onClose, address, onSaved, initial }: { onClose: () => void; address?: Address | null; onSaved?: (a: Address) => void; initial?: { lat: number; lng: number; address?: string } | null }) {
  const user = useAuth((s) => s.user);
  const qc = useQueryClient();
  const start = address ? { lat: address.lat, lng: address.lng } : initial ? { lat: initial.lat, lng: initial.lng } : null;
  const [loc, setLoc] = useState<PickedLocation | null>(null);
  const [text, setText] = useState(address?.address ?? initial?.address ?? '');
  const [textTouched, setTextTouched] = useState(!!address);
  const isPreset = (l: string) => PRESETS.some((p) => p.label === l);
  const [label, setLabel] = useState(address ? (isPreset(address.label) ? address.label : 'Other') : 'Home');
  const [customLabel, setCustomLabel] = useState(address && !isPreset(address.label) ? address.label : '');
  const [contactName, setContactName] = useState(address?.contactName ?? user?.name ?? '');
  const [contactPhone, setContactPhone] = useState(address?.contactPhone ?? user?.phone ?? '');
  const [details, setDetails] = useState(address?.details ?? '');
  const [isDefault, setIsDefault] = useState(address?.isDefault ?? false);
  const [saving, setSaving] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});

  const onPick = (p: PickedLocation) => {
    setLoc(p);
    if (!textTouched && p.address) setText(p.address);
  };

  const save = async () => {
    const e: Record<string, string> = {};
    if (!loc && !start) e.map = 'Move the map to your location';
    if (text.trim().length < 3) e.address = 'Enter the street address';
    if (contactName.trim().length < 2) e.contactName = 'Enter a contact name';
    if (contactPhone.trim().length < 6) e.contactPhone = 'Enter a valid phone number';
    setErrors(e);
    if (Object.keys(e).length) return;
    const point = loc ?? start!;
    const body = {
      label: label === 'Other' ? customLabel.trim() || 'Other' : label,
      contactName: contactName.trim(),
      contactPhone: contactPhone.trim(),
      address: text.trim(),
      details: details.trim() || null,
      lat: point.lat,
      lng: point.lng,
      isDefault,
    };
    setSaving(true);
    try {
      const saved = address ? await api.put<Address>(`/customer/addresses/${address.id}`, body) : await api.post<Address>('/customer/addresses', body);
      await qc.invalidateQueries({ queryKey: ['addresses'] });
      toast.success(address ? 'Address updated' : 'Address saved');
      onSaved?.(saved);
      onClose();
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open
      onClose={onClose}
      size="lg"
      title={address ? 'Edit address' : 'Add a new address'}
      description="Drag the map so the pin sits on your door, or search for your street."
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button loading={saving} onClick={save}>
            {address ? 'Save changes' : 'Save address'}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <LocationPicker value={start} onChange={onPick} mapClassName="h-56 sm:h-64" />
        {errors.map && <p className="text-xs font-medium text-rose-600">{errors.map}</p>}
        <Field label="Street address" required error={errors.address}>
          <Input
            value={text}
            onChange={(e) => {
              setText(e.target.value);
              setTextTouched(true);
            }}
            placeholder="123 Main St, New York"
            invalid={!!errors.address}
          />
        </Field>
        <Field label="Apartment, floor, landmark" hint="Helps the rider find you faster">
          <Input value={details} onChange={(e) => setDetails(e.target.value)} placeholder="Apt 4B, ring the bell twice" />
        </Field>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="Contact name" required error={errors.contactName}>
            <Input value={contactName} onChange={(e) => setContactName(e.target.value)} invalid={!!errors.contactName} autoComplete="name" />
          </Field>
          <Field label="Phone number" required error={errors.contactPhone}>
            <Input value={contactPhone} onChange={(e) => setContactPhone(e.target.value)} invalid={!!errors.contactPhone} type="tel" autoComplete="tel" />
          </Field>
        </div>
        <Field label="Save as">
          <div className="flex flex-wrap gap-2">
            {PRESETS.map((p) => (
              <button
                key={p.label}
                type="button"
                onClick={() => setLabel(p.label)}
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-sm font-medium transition',
                  label === p.label ? 'border-brand-600 bg-brand-600 text-white' : 'border-line bg-white text-slate-700 hover:border-slate-300',
                )}
              >
                {p.icon}
                {p.label}
              </button>
            ))}
          </div>
          {label === 'Other' && <Input className="mt-2" value={customLabel} onChange={(e) => setCustomLabel(e.target.value)} placeholder="e.g. Mom's place" maxLength={30} />}
        </Field>
        <Checkbox checked={isDefault} onChange={setIsDefault} label="Use as my default address" />
      </div>
    </Modal>
  );
}
