import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { CheckCircle2, Copy, Loader2, Percent, Plus, ShieldCheck, Users, XCircle } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { withAppBase } from '../utils/routes';
import { TIME_SLOTS } from '../data/seedCatalog';
import type { GroupBooking, GroupBookingTier } from '../types';
import { getLocalDateString } from '../utils/validation';

export function GroupBookingsPage() {
  const { user, route, categories, services, selectedLocation, authorizedFetch, pushToast, navigate } = useApp();
  const codeParam = new URLSearchParams(route.split('?')[1] || '').get('code') || '';

  const [groups, setGroups] = useState<GroupBooking[]>([]);
  const [tiers, setTiers] = useState<GroupBookingTier[]>([
    { minParticipants: 3, discountPercent: 5 },
    { minParticipants: 5, discountPercent: 10 },
    { minParticipants: 10, discountPercent: 15 },
  ]);
  const [loading, setLoading] = useState(true);
  const [inviteLookup, setInviteLookup] = useState(codeParam);
  const [showCreate, setShowCreate] = useState(false);

  // Create form
  const [title, setTitle] = useState('');
  const [categoryId, setCategoryId] = useState(categories[0]?.id || 'ac-repair');
  const [serviceId, setServiceId] = useState('');
  const [startDate, setStartDate] = useState(() => getLocalDateString(new Date(Date.now() + 2 * 86400000)));
  const [endDate, setEndDate] = useState(() => getLocalDateString(new Date(Date.now() + 4 * 86400000)));
  const [minParticipants, setMinParticipants] = useState(5);
  const [address, setAddress] = useState(
    user ? `${user.houseNo || ''}, ${user.area || ''}, ${user.city || selectedLocation.city}`.replace(/^,\s*/, '') : ''
  );
  const [slot, setSlot] = useState(TIME_SLOTS[1]);
  const [submitting, setSubmitting] = useState(false);
  const [joinDraft, setJoinDraft] = useState<Record<string, { address: string; date: string; timeSlot: string }>>({});
  const [busyGroupId, setBusyGroupId] = useState<string | null>(null);

  const loadGroups = useCallback(async () => {
    try {
      const resp = await fetch('/api/group-bookings');
      if (resp.ok) {
        const json = await resp.json();
        if (Array.isArray(json.groupBookings)) setGroups(json.groupBookings);
        if (Array.isArray(json.settings?.tiers)) setTiers(json.settings.tiers);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadGroups();
    const timer = window.setInterval(() => void loadGroups(), 10000);
    return () => window.clearInterval(timer);
  }, [loadGroups]);

  const catServices = services.filter((s) => s.categoryId === categoryId && s.active);

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const resp = await authorizedFetch('/api/group-bookings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: title.trim(),
          categoryId,
          serviceId: serviceId || catServices[0]?.id,
          startDate,
          endDate,
          minParticipants,
          address: address.trim(),
          preferredTimeSlot: slot,
          city: user?.city || selectedLocation.city,
          state: user?.state || selectedLocation.state,
          pincode: user?.pincode || selectedLocation.pincode,
          area: user?.area || selectedLocation.area || selectedLocation.city,
          societyId: user?.societyId,
          societyName: user?.societyName,
        }),
      });
      const json = await resp.json();
      if (!resp.ok) throw new Error(json.error || 'Could not create group booking');
      pushToast('success', `Group booking created! Invite Code: ${json.groupBooking.inviteCode}`);
      setTitle('');
      setShowCreate(false);
      await loadGroups();
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Group booking creation failed');
    } finally {
      setSubmitting(false);
    }
  };

  const handleJoin = async (gb: GroupBooking) => {
    const draft = joinDraft[gb.id] || {
      address: user ? `${user.houseNo || ''}, ${user.area || ''}, ${user.city || selectedLocation.city}`.replace(/^,\s*/, '') : '',
      date: gb.startDate,
      timeSlot: TIME_SLOTS[1],
    };
    if (!draft.address || draft.address.trim().length < 5) {
      pushToast('error', 'Enter your flat/house address before joining.');
      return;
    }
    setBusyGroupId(gb.id);
    try {
      const resp = await authorizedFetch(`/api/group-bookings/${encodeURIComponent(gb.id)}/join`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          address: draft.address.trim(),
          preferredDate: draft.date,
          preferredTimeSlot: draft.timeSlot,
          area: user?.area || gb.area,
          pincode: user?.pincode || gb.pincode,
        }),
      });
      const json = await resp.json();
      if (!resp.ok) throw new Error(json.error || 'Could not join group booking');
      pushToast(
        'success',
        `Joined! ${json.groupBooking.participants.length} of ${json.groupBooking.minParticipants} joined (${json.groupBooking.appliedDiscountPercent}% off).`
      );
      await loadGroups();
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Could not join');
    } finally {
      setBusyGroupId(null);
    }
  };

  const handleAccept = async (gbId: string) => {
    setBusyGroupId(gbId);
    try {
      const resp = await authorizedFetch(`/api/group-bookings/${encodeURIComponent(gbId)}/accept`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      });
      const json = await resp.json();
      if (!resp.ok) throw new Error(json.error || 'Accept failed');
      pushToast('success', `Confirmed! Generated ${json.bookingsCreated} individual neighbour bookings & OTPs.`);
      await loadGroups();
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Could not confirm group booking');
    } finally {
      setBusyGroupId(null);
    }
  };

  const handleCancel = async (gbId: string) => {
    setBusyGroupId(gbId);
    try {
      const resp = await authorizedFetch(`/api/group-bookings/${encodeURIComponent(gbId)}/cancel`, { method: 'POST' });
      const json = await resp.json();
      if (!resp.ok) throw new Error(json.error || 'Cancel failed');
      pushToast('info', 'Group booking cancelled with ₹0 charge.');
      await loadGroups();
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Cancel failed');
    } finally {
      setBusyGroupId(null);
    }
  };

  const copyShareLink = (code: string) => {
    const shareUrl = `${window.location.origin}${withAppBase(`/group-bookings?code=${encodeURIComponent(code)}`)}`;
    void navigator.clipboard?.writeText(shareUrl);
    pushToast('success', `Shareable link copied (${code})!`);
  };

  const filteredGroups = inviteLookup.trim()
    ? groups.filter((g) => g.inviteCode.toLowerCase().includes(inviteLookup.trim().toLowerCase()) || g.title.toLowerCase().includes(inviteLookup.trim().toLowerCase()))
    : groups;

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8 space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
            <Users className="w-7 h-7 text-blue-700 dark:text-blue-400" />
            Society & Street Group Bookings
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            Team up with neighbours for AC servicing, chimney cleaning, or water purifier maintenance and unlock tiered bulk discounts.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowCreate((v) => !v)}
          className="min-h-[42px] px-4 py-2.5 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-sm font-semibold inline-flex items-center gap-2 shrink-0"
        >
          <Plus className="w-4 h-4" />
          Start Group Booking
        </button>
      </div>

      {/* Discount Tiers Banner */}
      <div className="rounded-2xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="text-sm font-semibold text-emerald-900 dark:text-emerald-200 flex items-center gap-2">
          <Percent className="w-4 h-4 text-emerald-600" />
          Automatic Group Discount Tiers:
        </div>
        <div className="flex flex-wrap gap-2">
          {tiers.map((t) => (
            <span
              key={t.minParticipants}
              className="px-3 py-1 rounded-xl bg-white dark:bg-slate-900 border border-emerald-300 dark:border-emerald-700 text-xs font-bold text-emerald-800 dark:text-emerald-300"
            >
              {t.minParticipants}+ homes → {t.discountPercent}% OFF
            </span>
          ))}
        </div>
      </div>

      {/* Invite Lookup */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
        <input
          type="text"
          value={inviteLookup}
          onChange={(e) => setInviteLookup(e.target.value)}
          placeholder="Filter by invite code (try GRP-AC-2026) or title..."
          className="flex-1 h-11 px-4 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
        />
        {inviteLookup && (
          <button
            type="button"
            onClick={() => setInviteLookup('')}
            className="h-11 px-4 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold"
          >
            Show All
          </button>
        )}
      </div>

      {showCreate && (
        <form onSubmit={handleCreate} className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-4 shadow-xs">
          <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">Create Neighbour Group Booking</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
            <div>
              <label className="text-xs font-semibold text-slate-600 dark:text-slate-300 block mb-1">Group Drive Title *</label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g., Block B Split AC Foam Cleaning"
                className="w-full h-10 px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
              />
            </div>
            <div>
              <label className="text-xs font-semibold text-slate-600 dark:text-slate-300 block mb-1">Category *</label>
              <select
                value={categoryId}
                onChange={(e) => {
                  setCategoryId(e.target.value);
                  setServiceId('');
                }}
                className="w-full h-10 px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
              >
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.nameEn}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="text-xs font-semibold text-slate-600 dark:text-slate-300 block mb-1">Service Package</label>
              <select
                value={serviceId || catServices[0]?.id || ''}
                onChange={(e) => setServiceId(e.target.value)}
                className="w-full h-10 px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
              >
                {catServices.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.titleEn} (₹{s.price})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="text-xs font-semibold text-slate-600 dark:text-slate-300 block mb-1">Window Start Date</label>
              <input
                type="date"
                value={startDate}
                min={getLocalDateString()}
                onChange={(e) => setStartDate(e.target.value)}
                className="w-full h-10 px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
              />
            </div>
            <div>
              <label className="text-xs font-semibold text-slate-600 dark:text-slate-300 block mb-1">Window End Date</label>
              <input
                type="date"
                value={endDate}
                min={startDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="w-full h-10 px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
              />
            </div>
            <div>
              <label className="text-xs font-semibold text-slate-600 dark:text-slate-300 block mb-1">Minimum Neighbours</label>
              <input
                type="number"
                min={2}
                max={30}
                value={minParticipants}
                onChange={(e) => setMinParticipants(Number(e.target.value) || 5)}
                className="w-full h-10 px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="text-xs font-semibold text-slate-600 dark:text-slate-300 block mb-1">Your Doorstep Address *</label>
              <input
                type="text"
                required
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                className="w-full h-10 px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
              />
            </div>
            <div>
              <label className="text-xs font-semibold text-slate-600 dark:text-slate-300 block mb-1">Preferred Slot</label>
              <select
                value={slot}
                onChange={(e) => setSlot(e.target.value)}
                className="w-full h-10 px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
              >
                {TIME_SLOTS.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowCreate(false)}
              className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold"
            >
              Close
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-5 py-2 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-sm font-semibold inline-flex items-center gap-2"
            >
              {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
              Launch Group Booking
            </button>
          </div>
        </form>
      )}

      {loading ? (
        <div className="py-10 text-center text-sm text-slate-500">Loading group bookings...</div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {filteredGroups.map((gb) => {
            const count = gb.participants.length;
            const pct = Math.min(100, Math.round((count / gb.minParticipants) * 100));
            const alreadyJoined = Boolean(user && gb.participants.some((p) => p.userId === user.uid));
            const discountedPrice = Math.max(99, Math.round(gb.basePrice * (1 - gb.appliedDiscountPercent / 100)));
            const draft = joinDraft[gb.id] || {
              address: user ? `${user.houseNo || ''}, ${user.area || ''}, ${user.city || gb.city}`.replace(/^,\s*/, '') : '',
              date: gb.startDate,
              timeSlot: TIME_SLOTS[1],
            };

            return (
              <div
                key={gb.id}
                className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-4 shadow-xs flex flex-col justify-between"
              >
                <div className="space-y-3">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-mono text-xs font-bold px-2.5 py-0.5 rounded-lg bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300">
                          {gb.inviteCode}
                        </span>
                        <span
                          className={`text-xs font-semibold px-2 py-0.5 rounded-lg capitalize ${
                            gb.status === 'confirmed'
                              ? 'bg-emerald-100 text-emerald-800'
                              : gb.status === 'ready_for_provider'
                              ? 'bg-amber-100 text-amber-800'
                              : gb.status === 'open'
                              ? 'bg-blue-100 text-blue-800'
                              : 'bg-slate-100 text-slate-600'
                          }`}
                        >
                          {gb.status.replace(/_/g, ' ')}
                        </span>
                      </div>
                      <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white mt-1.5">
                        {gb.title}
                      </h3>
                      <p className="text-xs text-slate-500">
                        {gb.serviceTitle} · {gb.societyName || `${gb.area}, ${gb.city}`}
                      </p>
                    </div>
                    <div className="text-right">
                      <div className="text-xs text-slate-400 line-through">₹{gb.basePrice}</div>
                      <div className="font-mono text-xl font-extrabold text-emerald-700 dark:text-emerald-400">
                        ₹{discountedPrice}
                      </div>
                      {gb.appliedDiscountPercent > 0 && (
                        <div className="text-[11px] font-bold text-emerald-600">{gb.appliedDiscountPercent}% OFF unlocked</div>
                      )}
                    </div>
                  </div>

                  {/* Progress bar */}
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs font-semibold">
                      <span className="text-slate-800 dark:text-slate-200">
                        {count} of {gb.minParticipants} joined
                      </span>
                      <span className="text-slate-500">
                        Window: {gb.startDate} to {gb.endDate}
                      </span>
                    </div>
                    <div className="h-2.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-emerald-600 transition-all"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                    <span>Deadline: {new Date(gb.deadline).toLocaleDateString()}</span>
                    <button
                      type="button"
                      onClick={() => copyShareLink(gb.inviteCode)}
                      className="inline-flex items-center gap-1 text-blue-700 dark:text-blue-400 font-semibold hover:underline"
                    >
                      <Copy className="w-3.5 h-3.5" />
                      Copy Shareable Link
                    </button>
                  </div>
                </div>

                {/* Actions */}
                <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-2.5">
                  {(gb.status === 'open' || gb.status === 'ready_for_provider') && !alreadyJoined && user?.role !== 'provider' && (
                    <div className="space-y-2">
                      <input
                        type="text"
                        placeholder="Your flat / house number & tower"
                        value={draft.address}
                        onChange={(e) =>
                          setJoinDraft((prev) => ({
                            ...prev,
                            [gb.id]: { ...draft, address: e.target.value },
                          }))
                        }
                        className="w-full h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
                      />
                      <div className="grid grid-cols-2 gap-2">
                        <input
                          type="date"
                          value={draft.date}
                          min={gb.startDate}
                          max={gb.endDate}
                          onChange={(e) =>
                            setJoinDraft((prev) => ({
                              ...prev,
                              [gb.id]: { ...draft, date: e.target.value },
                            }))
                          }
                          className="h-9 px-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
                        />
                        <select
                          value={draft.timeSlot}
                          onChange={(e) =>
                            setJoinDraft((prev) => ({
                              ...prev,
                              [gb.id]: { ...draft, timeSlot: e.target.value },
                            }))
                          }
                          className="h-9 px-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
                        >
                          {TIME_SLOTS.map((s) => (
                            <option key={s} value={s}>
                              {s}
                            </option>
                          ))}
                        </select>
                      </div>
                      <button
                        type="button"
                        disabled={busyGroupId === gb.id}
                        onClick={() => void handleJoin(gb)}
                        className="w-full min-h-[38px] rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5"
                      >
                        <CheckCircle2 className="w-4 h-4" />
                        Join Group Booking (1 Spot)
                      </button>
                    </div>
                  )}

                  {alreadyJoined && gb.status !== 'confirmed' && (
                    <div className="p-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 text-emerald-800 dark:text-emerald-300 text-xs font-semibold flex items-center justify-between">
                      <span>You have joined this group booking!</span>
                      {(gb.creatorId === user?.uid || user?.role === 'admin') && (
                        <button
                          type="button"
                          onClick={() => void handleCancel(gb.id)}
                          className="text-red-600 hover:underline inline-flex items-center gap-1"
                        >
                          <XCircle className="w-3.5 h-3.5" />
                          Cancel Group
                        </button>
                      )}
                    </div>
                  )}

                  {gb.status === 'ready_for_provider' && (user?.role === 'provider' || user?.role === 'admin') && (
                    <button
                      type="button"
                      disabled={busyGroupId === gb.id}
                      onClick={() => void handleAccept(gb.id)}
                      className="w-full min-h-[40px] rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5"
                    >
                      <ShieldCheck className="w-4 h-4" />
                      Accept Group & Generate {gb.participants.length} Bookings + OTPs
                    </button>
                  )}

                  {gb.status === 'confirmed' && (
                    <div className="p-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 text-emerald-800 dark:text-emerald-300 text-xs font-semibold flex items-center justify-between">
                      <span>Confirmed with {gb.acceptedProviderName}</span>
                      <button
                        type="button"
                        onClick={() => navigate('/my-bookings')}
                        className="text-blue-700 dark:text-blue-400 underline"
                      >
                        View My Booking
                      </button>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
