import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Award, Building2, CheckCircle2, MapPin, PlusCircle, ShieldCheck, Star, Users } from 'lucide-react';
import { useApp } from '../context/AppContext';

export function SocietyPage() {
  const {
    user,
    societies,
    providers,
    categories,
    selectedLocation,
    authorizedFetch,
    setUserSociety,
    refreshSocieties,
    pushToast,
    navigate,
  } = useApp();

  const [selectedSocId, setSelectedSocId] = useState(user?.societyId || '');
  const [joinCode, setJoinCode] = useState('');
  const [joining, setJoining] = useState(false);

  const [newName, setNewName] = useState('');
  const [newArea, setNewArea] = useState(user?.area || selectedLocation.area || '');
  const [newCity, setNewCity] = useState(user?.city || selectedLocation.city);
  const [newPincode, setNewPincode] = useState(user?.pincode || selectedLocation.pincode || '');
  const [creating, setCreating] = useState(false);

  const [activeCategory, setActiveCategory] = useState('all');
  const [stats, setStats] = useState<{
    statsByProvider: Record<string, { bookedCount: number; recommendedCount: number }>;
    totalSocietyBookings: number;
    totalRecommendations: number;
  }>({
    statsByProvider: {},
    totalSocietyBookings: 0,
    totalRecommendations: 0,
  });

  const activeSociety = useMemo(
    () => societies.find((s) => s.id === (user?.societyId || selectedSocId)),
    [selectedSocId, societies, user?.societyId]
  );

  useEffect(() => {
    if (user?.societyId) setSelectedSocId(user.societyId);
    else if (!selectedSocId && societies.length > 0) setSelectedSocId(societies[0].id);
  }, [selectedSocId, societies, user?.societyId]);

  useEffect(() => {
    const id = user?.societyId || selectedSocId;
    if (!id) return;
    fetch(`/api/societies/${encodeURIComponent(id)}/providers`)
      .then((r) => (r.ok ? r.json() : null))
      .then((json) => {
        if (json?.statsByProvider) {
          setStats({
            statsByProvider: json.statsByProvider,
            totalSocietyBookings: json.totalSocietyBookings || 0,
            totalRecommendations: json.totalRecommendations || 0,
          });
        }
      })
      .catch(() => {});
  }, [selectedSocId, user?.societyId]);

  const handleJoin = async (e: FormEvent) => {
    e.preventDefault();
    if (!selectedSocId) return;
    setJoining(true);
    try {
      await setUserSociety(selectedSocId, joinCode.trim() || undefined);
      pushToast('success', 'You have joined this Society / Mohalla!');
      setJoinCode('');
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Could not join society');
    } finally {
      setJoining(false);
    }
  };

  const handleCreateSociety = async (e: FormEvent) => {
    e.preventDefault();
    setCreating(true);
    try {
      const resp = await authorizedFetch('/api/societies', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: newName.trim(),
          area: newArea.trim(),
          city: newCity.trim(),
          state: user?.state || selectedLocation.state,
          pincode: newPincode.trim(),
        }),
      });
      const json = await resp.json();
      if (!resp.ok) throw new Error(json.error || 'Could not submit society request');
      pushToast(
        'success',
        json.society.status === 'approved'
          ? `${json.society.name} is live!`
          : `Submitted "${json.society.name}" for Admin approval.`
      );
      setNewName('');
      await refreshSocieties();
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Could not create society');
    } finally {
      setCreating(false);
    }
  };

  const societyProviders = useMemo(() => {
    return providers
      .filter((p) => (activeCategory === 'all' ? true : p.categories.includes(activeCategory)))
      .map((p) => {
        const st = stats.statsByProvider[p.uid] || { bookedCount: 0, recommendedCount: 0 };
        return { provider: p, bookedCount: st.bookedCount, recommendedCount: st.recommendedCount };
      })
      .filter((item) => item.bookedCount > 0 || item.recommendedCount > 0 || (activeSociety && (item.provider.cities || []).includes(activeSociety.city)))
      .sort((a, b) => (b.bookedCount + b.recommendedCount * 2) - (a.bookedCount + a.recommendedCount * 2) || b.provider.ratingAvg - a.provider.ratingAvg);
  }, [activeCategory, activeSociety, providers, stats.statsByProvider]);

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8 space-y-8">
      <div className="rounded-2xl bg-gradient-to-br from-blue-800 to-slate-900 text-white p-6 sm:p-8 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
        <div className="space-y-2 max-w-2xl">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-lg bg-white/10 text-xs font-semibold">
            <Building2 className="w-4 h-4 text-emerald-300" />
            Mohalla / Society Mode · Privacy-Safe Neighbour Trust
          </div>
          <h1 className="font-display text-2xl sm:text-3xl font-extrabold">
            {user?.societyName ? user.societyName : 'Connect With Your Society & Mohalla'}
          </h1>
          <p className="text-sm text-blue-100">
            See which technicians your neighbours book and recommend most — using strictly aggregated society counts with zero personal resident details shared.
          </p>
        </div>

        <div className="grid grid-cols-3 gap-3 shrink-0">
          <div className="p-3.5 rounded-xl bg-white/10 border border-white/15 text-center">
            <div className="font-mono text-xl font-bold">{activeSociety?.memberCount || 0}</div>
            <div className="text-[11px] text-blue-100">Neighbours</div>
          </div>
          <div className="p-3.5 rounded-xl bg-white/10 border border-white/15 text-center">
            <div className="font-mono text-xl font-bold">{stats.totalSocietyBookings}</div>
            <div className="text-[11px] text-blue-100">Society Jobs</div>
          </div>
          <div className="p-3.5 rounded-xl bg-white/10 border border-white/15 text-center">
            <div className="font-mono text-xl font-bold">{stats.totalRecommendations}</div>
            <div className="text-[11px] text-blue-100">Endorsements</div>
          </div>
        </div>
      </div>

      {/* Join or Request Society */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <form onSubmit={handleJoin} className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-4 shadow-xs">
          <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Users className="w-5 h-5 text-blue-700 dark:text-blue-400" />
            Select or Switch Your Society
          </h2>
          <div className="space-y-3">
            <div>
              <label className="text-xs font-semibold text-slate-600 dark:text-slate-300 block mb-1">
                Approved Societies & RWAs
              </label>
              <select
                value={selectedSocId}
                onChange={(e) => setSelectedSocId(e.target.value)}
                className="w-full h-10 px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
              >
                {societies
                  .filter((s) => s.status === 'approved')
                  .map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} ({s.area}, {s.city} - {s.pincode})
                    </option>
                  ))}
              </select>
            </div>
            <div>
              <label className="text-xs font-semibold text-slate-600 dark:text-slate-300 block mb-1">
                Society Join Code (Optional if open)
              </label>
              <input
                type="text"
                value={joinCode}
                onChange={(e) => setJoinCode(e.target.value)}
                placeholder="e.g. CP1101 or PALM50"
                className="w-full h-10 px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm uppercase font-mono"
              />
            </div>
            <button
              type="submit"
              disabled={joining || !selectedSocId}
              className="min-h-[40px] px-5 py-2 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-sm font-semibold inline-flex items-center gap-2"
            >
              <CheckCircle2 className="w-4 h-4" />
              {joining ? 'Joining...' : user?.societyId === selectedSocId ? 'Active Society Selected' : 'Join Selected Society'}
            </button>
          </div>
        </form>

        <form onSubmit={handleCreateSociety} className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-4 shadow-xs">
          <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <PlusCircle className="w-5 h-5 text-emerald-600" />
            Register a New Society / Mohalla
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="sm:col-span-2">
              <label className="text-xs font-semibold text-slate-600 dark:text-slate-300 block mb-1">Society / RWA Name *</label>
              <input
                type="text"
                required
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="e.g. Green Valley Pocket C RWA"
                className="w-full h-10 px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
              />
            </div>
            <div>
              <label className="text-xs font-semibold text-slate-600 dark:text-slate-300 block mb-1">Area / Locality *</label>
              <input
                type="text"
                required
                value={newArea}
                onChange={(e) => setNewArea(e.target.value)}
                className="w-full h-10 px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
              />
            </div>
            <div>
              <label className="text-xs font-semibold text-slate-600 dark:text-slate-300 block mb-1">6-Digit Pincode *</label>
              <input
                type="text"
                required
                maxLength={6}
                value={newPincode}
                onChange={(e) => setNewPincode(e.target.value)}
                placeholder="110001"
                className="w-full h-10 px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm font-mono"
              />
            </div>
          </div>
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs text-slate-500">New societies go live once approved by Admin.</span>
            <button
              type="submit"
              disabled={creating}
              className="min-h-[40px] px-4 py-2 rounded-xl border border-emerald-600 text-emerald-700 dark:text-emerald-400 hover:bg-emerald-50 text-sm font-semibold"
            >
              {creating ? 'Submitting...' : 'Submit for Approval'}
            </button>
          </div>
        </form>
      </div>

      {/* Top Trusted Pros in Society */}
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white">
              Trusted Professionals in {activeSociety?.name || 'Your Society'}
            </h2>
            <p className="text-xs text-slate-500 flex items-center gap-1 mt-0.5">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
              Zero resident names, flat numbers, or phone numbers are ever shown here.
            </p>
          </div>
          <select
            value={activeCategory}
            onChange={(e) => setActiveCategory(e.target.value)}
            className="h-9 px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold"
          >
            <option value="all">All Categories</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.nameEn}
              </option>
            ))}
          </select>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {societyProviders.map(({ provider, bookedCount, recommendedCount }) => (
            <div
              key={provider.uid}
              className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 flex flex-col justify-between gap-4 shadow-xs"
            >
              <div className="space-y-3">
                <div className="flex items-start gap-3">
                  <img
                    src={provider.photoUrl}
                    alt={provider.fullName}
                    className="w-12 h-12 rounded-xl object-cover shrink-0 border border-slate-200 dark:border-slate-700"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="font-bold text-slate-900 dark:text-white truncate">{provider.fullName}</div>
                    <div className="text-xs text-slate-500 flex items-center gap-2 mt-0.5">
                      <span className="inline-flex items-center gap-0.5 text-amber-600 font-semibold">
                        <Star className="w-3.5 h-3.5 fill-amber-500 text-amber-500" />
                        {provider.ratingAvg}
                      </span>
                      <span>· ₹{provider.pricePerVisit} visit</span>
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {bookedCount > 0 && (
                    <span className="px-2.5 py-1 rounded-lg bg-blue-50 dark:bg-blue-950/40 text-blue-800 dark:text-blue-300 text-xs font-semibold">
                      Booked {bookedCount} time{bookedCount === 1 ? '' : 's'} in your society
                    </span>
                  )}
                  {recommendedCount > 0 && (
                    <span className="px-2.5 py-1 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300 text-xs font-semibold inline-flex items-center gap-1">
                      <Award className="w-3.5 h-3.5" />
                      Recommended by {recommendedCount} neighbour{recommendedCount === 1 ? '' : 's'}
                    </span>
                  )}
                </div>

                <div className="text-xs text-slate-500 flex items-center gap-1">
                  <MapPin className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">{provider.areas.slice(0, 3).join(', ')}</span>
                </div>
              </div>

              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => navigate(`/provider/${encodeURIComponent(provider.uid)}`)}
                  className="flex-1 min-h-[38px] rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold"
                >
                  Skill Passport
                </button>
                <button
                  type="button"
                  onClick={() => navigate(`/book/${encodeURIComponent(provider.uid)}`)}
                  className="flex-1 min-h-[38px] rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold"
                >
                  Book Now
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
