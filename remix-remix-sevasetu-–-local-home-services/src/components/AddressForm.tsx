import React, { useEffect, useState } from 'react';
import { Briefcase, Home, Loader2, MapPin, Navigation } from 'lucide-react';
import { getCityCoordinates, normalizeIndianCityName, normalizeIndianStateName } from '../data/indianCities';
import type { AddressType, SavedAddress } from '../types';
import { validateAddressFields } from '../utils/location';
import { normalizeIndianPhone } from '../utils/validation';
import { LocationMapPicker, type MapPickedLocation } from './LocationMapPicker';
import { LocationSelector } from './LocationSelector';

export interface AddressFormValues {
  label: AddressType;
  customLabel: string;
  fullName: string;
  phone: string;
  houseNo: string;
  buildingName: string;
  street: string;
  area: string;
  landmark: string;
  state: string;
  city: string;
  pincode: string;
  lat: number;
  lng: number;
  isDefault: boolean;
  instructions: string;
}

interface AddressFormProps {
  initialValues?: Partial<SavedAddress> | Partial<AddressFormValues>;
  onChange?: (values: AddressFormValues, errors: Record<string, string>) => void;
  onSubmit?: (values: AddressFormValues) => Promise<void> | void;
  onCancel?: () => void;
  submitLabel?: string;
  submitting?: boolean;
  showSaveActions?: boolean;
  showDefaultCheckbox?: boolean;
  showMap?: boolean;
  defaultCheckboxLabel?: string;
}

export function AddressForm({
  initialValues,
  onChange,
  onSubmit,
  onCancel,
  submitLabel = 'Save Address',
  submitting = false,
  showSaveActions = true,
  showDefaultCheckbox = true,
  showMap = true,
  defaultCheckboxLabel = 'Set as default address',
}: AddressFormProps) {
  const initCity = normalizeIndianCityName(initialValues?.city || 'Delhi', initialValues?.state);
  const initState = normalizeIndianStateName(initialValues?.state || 'Delhi (NCT)');
  const fallbackCoords = getCityCoordinates(initCity, initState);

  const [form, setForm] = useState<AddressFormValues>({
    label: (initialValues?.label as AddressType) || 'Home',
    customLabel: initialValues?.customLabel || '',
    fullName: initialValues?.fullName || '',
    phone: normalizeIndianPhone(initialValues?.phone || ''),
    houseNo: initialValues?.houseNo || '',
    buildingName: initialValues?.buildingName || '',
    street: initialValues?.street || '',
    area: initialValues?.area || '',
    landmark: initialValues?.landmark || '',
    state: initState,
    city: initCity,
    pincode: initialValues?.pincode || '',
    lat: typeof initialValues?.lat === 'number' ? initialValues.lat : fallbackCoords.lat,
    lng: typeof initialValues?.lng === 'number' ? initialValues.lng : fallbackCoords.lng,
    isDefault: Boolean(initialValues?.isDefault),
    instructions: initialValues?.instructions || '',
  });

  const [touched, setTouched] = useState<Record<string, boolean>>({});
  const [submitted, setSubmitted] = useState(false);
  const [pincodeMismatchError, setPincodeMismatchError] = useState<string | undefined>(undefined);

  const validationErrors = validateAddressFields(form);
  if (pincodeMismatchError && !validationErrors.pincode) {
    validationErrors.pincode = pincodeMismatchError;
  }

  useEffect(() => {
    onChange?.(form, validationErrors);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [form, pincodeMismatchError]);

  const updateField = <K extends keyof AddressFormValues>(key: K, val: AddressFormValues[K]) => {
    setForm((prev) => ({ ...prev, [key]: val }));
    setTouched((prev) => ({ ...prev, [key]: true }));
  };

  const handleMapPicked = (picked: MapPickedLocation) => {
    setForm((prev) => ({
      ...prev,
      lat: picked.lat,
      lng: picked.lng,
      state: picked.state ? normalizeIndianStateName(picked.state) : prev.state,
      city: picked.city ? normalizeIndianCityName(picked.city, picked.state || prev.state) : prev.city,
      pincode: picked.pincode || prev.pincode,
      area: picked.area || prev.area,
      street: picked.street || prev.street,
    }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitted(true);
    if (Object.keys(validationErrors).length > 0) return;
    await onSubmit?.(form);
  };

  const showErr = (field: string) => (submitted || touched[field]) ? validationErrors[field] : undefined;

  const Wrapper = showSaveActions ? 'form' : 'div';

  return (
    <Wrapper
      onSubmit={showSaveActions ? handleSubmit : undefined}
      className="space-y-4"
    >
      {/* Recipient & Contact */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
        <div>
          <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
            Full Name <span className="text-red-500">*</span>
          </label>
          <input
            type="text"
            value={form.fullName}
            onChange={(e) => updateField('fullName', e.target.value)}
            placeholder="e.g. Rohan Mehta"
            className={`w-full px-3.5 py-2.5 rounded-xl border text-sm bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white outline-none ${
              showErr('fullName') ? 'border-red-400' : 'border-slate-300 dark:border-slate-700 focus:border-blue-600'
            }`}
          />
          {showErr('fullName') && (
            <p className="mt-1 text-[11px] text-red-600 dark:text-red-400">{showErr('fullName')}</p>
          )}
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
            Mobile Number (+91) <span className="text-red-500">*</span>
          </label>
          <div className="relative">
            <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-xs font-mono font-semibold text-slate-500">
              +91
            </span>
            <input
              type="tel"
              inputMode="numeric"
              maxLength={10}
              value={form.phone}
              onChange={(e) => updateField('phone', e.target.value.replace(/\D/g, '').slice(0, 10))}
              placeholder="98XXXXXXXX"
              className={`w-full pl-11 pr-3.5 py-2.5 rounded-xl border text-sm font-mono bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white outline-none ${
                showErr('phone') ? 'border-red-400' : 'border-slate-300 dark:border-slate-700 focus:border-blue-600'
              }`}
            />
          </div>
          {showErr('phone') && (
            <p className="mt-1 text-[11px] text-red-600 dark:text-red-400">{showErr('phone')}</p>
          )}
        </div>
      </div>

      {/* House, Building, Street */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
        <div>
          <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
            House / Flat / Floor No. <span className="text-red-500">*</span>
          </label>
          <input
            type="text"
            value={form.houseNo}
            onChange={(e) => updateField('houseNo', e.target.value)}
            placeholder="e.g. Flat 402, Tower B"
            className={`w-full px-3.5 py-2.5 rounded-xl border text-sm bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white outline-none ${
              showErr('houseNo') ? 'border-red-400' : 'border-slate-300 dark:border-slate-700 focus:border-blue-600'
            }`}
          />
          {showErr('houseNo') && (
            <p className="mt-1 text-[11px] text-red-600 dark:text-red-400">{showErr('houseNo')}</p>
          )}
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
            Building / Society Name
          </label>
          <input
            type="text"
            value={form.buildingName}
            onChange={(e) => updateField('buildingName', e.target.value)}
            placeholder="e.g. Emerald Residency"
            className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm text-slate-900 dark:text-white outline-none focus:border-blue-600"
          />
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
        <div>
          <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
            Street / Road
          </label>
          <input
            type="text"
            value={form.street}
            onChange={(e) => updateField('street', e.target.value)}
            placeholder="e.g. Link Road, Sector 18"
            className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm text-slate-900 dark:text-white outline-none focus:border-blue-600"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
            Area / Locality <span className="text-red-500">*</span>
          </label>
          <input
            type="text"
            value={form.area}
            onChange={(e) => updateField('area', e.target.value)}
            placeholder="e.g. Indiranagar / Sector 62"
            className={`w-full px-3.5 py-2.5 rounded-xl border text-sm bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white outline-none ${
              showErr('area') ? 'border-red-400' : 'border-slate-300 dark:border-slate-700 focus:border-blue-600'
            }`}
          />
          {showErr('area') && (
            <p className="mt-1 text-[11px] text-red-600 dark:text-red-400">{showErr('area')}</p>
          )}
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
            Landmark
          </label>
          <input
            type="text"
            value={form.landmark}
            onChange={(e) => updateField('landmark', e.target.value)}
            placeholder="e.g. Near City Mall"
            className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm text-slate-900 dark:text-white outline-none focus:border-blue-600"
          />
        </div>
      </div>

      {/* Cascading State > City > Pincode */}
      <LocationSelector
        required
        value={{
          state: form.state,
          city: form.city,
          pincode: form.pincode,
          area: form.area,
          lat: form.lat,
          lng: form.lng,
        }}
        onChange={(next) => {
          setForm((prev) => ({
            ...prev,
            state: next.state,
            city: next.city,
            pincode: next.pincode,
            area: next.area && !prev.area ? next.area : prev.area,
            lat: typeof next.lat === 'number' ? next.lat : prev.lat,
            lng: typeof next.lng === 'number' ? next.lng : prev.lng,
          }));
          setTouched((prev) => ({ ...prev, state: true, city: true, pincode: true }));
        }}
        onPincodeValidityChange={(valid, msg) => {
          setPincodeMismatchError(valid ? undefined : msg);
        }}
        errors={{
          state: showErr('state'),
          city: showErr('city'),
          pincode: showErr('pincode'),
        }}
      />

      {/* Interactive Map Picker */}
      {showMap && (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-3.5 bg-slate-50/60 dark:bg-slate-900/40">
          <div className="flex items-center gap-2 mb-2.5">
            <Navigation className="w-4 h-4 text-blue-700 dark:text-blue-400" />
            <p className="text-xs font-bold text-slate-800 dark:text-slate-200">
              Pinpoint Address on Map (Optional GPS Auto-Fill)
            </p>
          </div>
          <LocationMapPicker
            lat={form.lat}
            lng={form.lng}
            city={form.city}
            state={form.state}
            onLocationPicked={handleMapPicked}
            heightClass="h-52"
          />
        </div>
      )}

      {/* Address Type & Delivery Instructions */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 items-start">
        <div>
          <span className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
            Address Type
          </span>
          <div className="flex flex-wrap gap-2">
            {(
              [
                { id: 'Home', icon: Home, text: 'Home' },
                { id: 'Work', icon: Briefcase, text: 'Work' },
                { id: 'Other', icon: MapPin, text: 'Other' },
              ] as const
            ).map((opt) => {
              const Icon = opt.icon;
              const active = form.label === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => updateField('label', opt.id)}
                  className={`px-3.5 py-2 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 transition-colors ${
                    active
                      ? 'bg-blue-700 border-blue-700 text-white'
                      : 'bg-white dark:bg-slate-800 border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:border-blue-400'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{opt.text}</span>
                </button>
              );
            })}
          </div>
          {form.label === 'Other' && (
            <input
              type="text"
              value={form.customLabel}
              onChange={(e) => updateField('customLabel', e.target.value)}
              placeholder="Custom label (e.g. Parents Home)"
              className="mt-2 w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs text-slate-900 dark:text-white outline-none focus:border-blue-600"
            />
          )}
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
            Instructions for the Professional (Optional)
          </label>
          <input
            type="text"
            value={form.instructions}
            onChange={(e) => updateField('instructions', e.target.value)}
            placeholder="e.g. Ring bell twice, visitor parking near Gate 2"
            className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm text-slate-900 dark:text-white outline-none focus:border-blue-600"
          />
        </div>
      </div>

      {showDefaultCheckbox && (
        <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-300 cursor-pointer select-none">
          <input
            type="checkbox"
            checked={form.isDefault}
            onChange={(e) => updateField('isDefault', e.target.checked)}
            className="w-4 h-4 accent-blue-700 rounded"
          />
          <span>{defaultCheckboxLabel}</span>
        </label>
      )}

      {showSaveActions && (
        <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-end gap-2.5">
          {onCancel && (
            <button
              type="button"
              onClick={onCancel}
              className="px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              Cancel
            </button>
          )}
          <button
            type="submit"
            disabled={submitting}
            className="px-5 py-2.5 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold inline-flex items-center gap-2 disabled:opacity-60"
          >
            {submitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            <span>{submitting ? 'Saving...' : submitLabel}</span>
          </button>
        </div>
      )}
    </Wrapper>
  );
}
