import { useEffect, useMemo, useState } from 'react';
import type { FormEvent } from 'react';
import {
  Search, MapPin, BadgeCheck, ScanEye, Plus, X, Loader2, PlayCircle, Package,
} from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/lib/auth';
import { formatKg, formatTL } from '@/lib/types';
import type { Listing, PublicProfile } from '@/lib/types';

export default function Marketplace({ onOffer }: { onOffer: (l: Listing) => void }) {
  const { profile } = useAuth();
  const [listings, setListings] = useState<Listing[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [cityFilter, setCityFilter] = useState('');
  const [showNew, setShowNew] = useState(false);

  const fetchData = async () => {
    setLoading(true);
    const { data, error: err } = await supabase
      .from('listings')
      .select('*, farmer:public_profiles!listings_farmer_id_fkey(*)')
      .eq('status', 'active')
      .order('created_at', { ascending: false });
    if (err) setError('İlanlar yüklenemedi: ' + err.message);
    else setListings((data ?? []) as unknown as Listing[]);
    setLoading(false);
  };

  useEffect(() => { void fetchData(); }, []);

  const cities = useMemo(
    () => Array.from(new Set(listings.map((l) => l.location_city))).sort(),
    [listings],
  );

  const filtered = listings.filter((l) => {
    const q = search.trim().toLowerCase();
    const matches =
      !q ||
      l.product_type.toLowerCase().includes(q) ||
      (l.variety ?? '').toLowerCase().includes(q);
    return matches && (!cityFilter || l.location_city === cityFilter);
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Pazar Yeri</h1>
          <p className="text-sm text-gray-500 mt-0.5">
            {filtered.length} aktif narenciye ilanı
          </p>
        </div>
        {profile?.role === 'farmer' && (
          <button
            onClick={() => setShowNew(true)}
            className="inline-flex items-center gap-2 bg-brand-600 hover:bg-brand-700 text-white text-sm font-semibold px-4 py-2.5 rounded-xl shadow-sm transition-colors"
          >
            <Plus className="w-4 h-4" /> Yeni İlan Ver
          </button>
        )}
      </div>

      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Ürün ara: Mandalina, Limon, Murcott..."
            className="w-full pl-9 pr-3 py-2.5 rounded-xl border border-gray-300 text-sm focus:ring-2 focus:ring-brand-500 focus:border-brand-500 outline-none"
          />
        </div>
        <select
          value={cityFilter}
          onChange={(e) => setCityFilter(e.target.value)}
          className="px-3 py-2.5 rounded-xl border border-gray-300 text-sm bg-white focus:ring-2 focus:ring-brand-500 outline-none"
        >
          <option value="">Tüm iller</option>
          {cities.map((c) => <option key={c} value={c}>{c}</option>)}
        </select>
      </div>

      {error && <ErrorBox message={error} />}
      {loading ? (
        <div className="flex items-center justify-center py-20 text-gray-400">
          <Loader2 className="w-6 h-6 animate-spin" />
        </div>
      ) : filtered.length === 0 ? (
        <div className="text-center py-20 text-gray-400">
          <Package className="w-10 h-10 mx-auto mb-3" />
          <p className="text-sm">Aramanıza uyan ilan bulunamadı.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
          {filtered.map((l) => (
            <ListingCard key={l.id} listing={l} onOffer={() => onOffer(l)} />
          ))}
        </div>
      )}

      {showNew && <NewListingModal onClose={() => { setShowNew(false); void fetchData(); }} />}
    </div>
  );
}

function ListingCard({ listing: l, onOffer }: { listing: Listing; onOffer: () => void }) {
  const [videoOpen, setVideoOpen] = useState(false);

  return (
    <div className="bg-white rounded-2xl border border-gray-200 overflow-hidden hover:shadow-lg hover:border-brand-300 transition-all duration-200 flex flex-col">
      <button
        type="button"
        onClick={() => setVideoOpen(true)}
        className="relative h-40 bg-brand-900 group"
      >
        <div className="absolute inset-0 bg-gradient-to-br from-brand-800 to-brand-950" />
        <PlayCircle className="absolute inset-0 m-auto w-12 h-12 text-white/70 group-hover:text-white group-hover:scale-110 transition-all" />
        <div className="absolute bottom-3 left-3 flex items-center gap-2">
          <span className="text-xs font-medium text-brand-100 bg-black/40 rounded-full px-3 py-1 backdrop-blur-sm">
            10 sn Kalite Videosu
          </span>
          {l.ai_quality_verified && (
            <span className="flex items-center gap-1 text-xs font-semibold text-brand-900 bg-citrus-300 rounded-full px-2.5 py-1">
              <ScanEye className="w-3.5 h-3.5" /> AI Onaylı
            </span>
          )}
        </div>
      </button>

      {videoOpen && (
        <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4" onClick={() => setVideoOpen(false)}>
          <div className="w-full max-w-lg" onClick={(e) => e.stopPropagation()}>
            <video src={l.video_url} controls autoPlay className="w-full rounded-xl shadow-2xl" />
            <button onClick={() => setVideoOpen(false)} className="mt-3 flex items-center gap-1.5 text-white/80 hover:text-white text-sm mx-auto">
              <X className="w-4 h-4" /> Kapat
            </button>
          </div>
        </div>
      )}

      <div className="p-5 flex flex-col flex-1">
        <div className="flex items-start justify-between gap-2">
          <div>
            <h3 className="font-bold text-gray-900 text-lg leading-tight">{l.product_type}</h3>
            <p className="text-xs text-gray-500 mt-0.5">
              {[l.variety, l.caliber].filter(Boolean).join(' · ') || 'Standart'}
            </p>
          </div>
          <div className="text-right shrink-0">
            <p className="text-xl font-extrabold text-brand-700">{formatTL(l.price_per_kg)}</p>
            <p className="text-[11px] text-gray-400">kg başına</p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 text-sm text-gray-600 mt-3">
          <MapPin className="w-4 h-4 text-gray-400" />
          {l.location_city} / {l.location_district}
        </div>

        <div className="flex flex-wrap gap-2 mt-3 text-xs">
          <span className="bg-gray-100 text-gray-700 rounded-full px-2.5 py-1">
            Stok: {formatKg(l.total_kg)}
          </span>
          <span className="bg-gray-100 text-gray-700 rounded-full px-2.5 py-1">
            Min: {formatKg(l.min_order_kg)}
          </span>
        </div>

        {l.farmer && (
          <div className="flex items-center gap-2 mt-4 pt-4 border-t border-gray-100">
            <div className="w-8 h-8 rounded-full bg-brand-100 text-brand-700 flex items-center justify-center text-xs font-bold">
              {l.farmer.full_name.charAt(0)}
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-sm font-medium text-gray-900 truncate">
                {l.farmer.company_name || l.farmer.full_name}
              </p>
              <p className="text-[11px] text-gray-400">Güven puanı: {Number(l.farmer.trust_score).toFixed(1)} / 5</p>
            </div>
            {l.farmer.is_verified && <BadgeCheck className="w-5 h-5 text-sky-500 shrink-0" />}
          </div>
        )}

        <button
          onClick={onOffer}
          className="mt-4 w-full bg-brand-600 hover:bg-brand-700 text-white text-sm font-semibold py-2.5 rounded-xl transition-colors"
        >
          Teklif Ver
        </button>
      </div>
    </div>
  );
}

function NewListingModal({ onClose }: { onClose: () => void }) {
  const { profile } = useAuth();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [form, setForm] = useState({
    product_type: '', variety: '', caliber: '',
    total_kg: '', min_order_kg: '1000', price_per_kg: '',
    location_city: profile?.city ?? '', location_district: profile?.district ?? '',
    video_url: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerMeltdowns.mp4',
  });

  const set = (k: keyof typeof form) => (e: { target: { value: string } }) =>
    setForm((f) => ({ ...f, [k]: e.target.value }));

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!profile) return;
    setBusy(true);
    setError(null);
    const { error: err } = await supabase.from('listings').insert({
      farmer_id: profile.id,
      product_type: form.product_type.trim(),
      variety: form.variety.trim() || null,
      caliber: form.caliber.trim() || null,
      total_kg: Number(form.total_kg),
      min_order_kg: Number(form.min_order_kg || '1000'),
      price_per_kg: Number(form.price_per_kg),
      location_city: form.location_city.trim(),
      location_district: form.location_district.trim() || form.location_city.trim(),
      video_url: form.video_url,
      ai_quality_verified: false,
      ai_quality_notes: 'AI video taraması kuyrukta.',
    });
    setBusy(false);
    if (err) setError('İlan kaydedilemedi: ' + err.message);
    else onClose();
  };

  return (
    <Modal title="Yeni Ürün İlanı" onClose={onClose}>
      <form onSubmit={submit} className="space-y-4">
        <div className="grid grid-cols-2 gap-3">
          <Field label="Ürün *">
            <input required className={inputCls} value={form.product_type} onChange={set('product_type')} placeholder="Mandalina" />
          </Field>
          <Field label="Çeşit">
            <input className={inputCls} value={form.variety} onChange={set('variety')} placeholder="Murcott" />
          </Field>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Kalibre">
            <input className={inputCls} value={form.caliber} onChange={set('caliber')} placeholder="1-2-3 İri" />
          </Field>
          <Field label="Fiyat (₺/kg) *">
            <input required type="number" step="0.01" min="0.01" className={inputCls} value={form.price_per_kg} onChange={set('price_per_kg')} placeholder="24.50" />
          </Field>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Toplam Stok (kg) *">
            <input required type="number" step="1" min="1" className={inputCls} value={form.total_kg} onChange={set('total_kg')} placeholder="18000" />
          </Field>
          <Field label="Min. Sipariş (kg)">
            <input type="number" step="1" min="1" className={inputCls} value={form.min_order_kg} onChange={set('min_order_kg')} />
          </Field>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Field label="İl *">
            <input required className={inputCls} value={form.location_city} onChange={set('location_city')} />
          </Field>
          <Field label="İlçe *">
            <input required className={inputCls} value={form.location_district} onChange={set('location_district')} />
          </Field>
        </div>
        <p className="text-xs text-gray-500 bg-brand-50 border border-brand-100 rounded-lg px-3 py-2">
          10 saniyelik kalite videonuz ilandan sonra yüklenebilir; şimdilik örnek video atanır.
        </p>
        {error && <p className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">{error}</p>}
        <SubmitBtn busy={busy} label="İlanı Yayınla" />
      </form>
    </Modal>
  );
}

export const inputCls =
  'w-full px-3 py-2 rounded-lg border border-gray-300 focus:ring-2 focus:ring-brand-500 focus:border-brand-500 outline-none text-sm';

export function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="block text-xs font-medium text-gray-600 mb-1">{label}</span>
      {children}
    </label>
  );
}

export function Modal({ title, onClose, children, wide }: { title: string; onClose: () => void; children: React.ReactNode; wide?: boolean }) {
  return (
    <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4" onClick={onClose}>
      <div
        className={`bg-white rounded-2xl shadow-2xl w-full ${wide ? 'max-w-2xl' : 'max-w-md'} max-h-[90vh] overflow-y-auto p-6`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between mb-5">
          <h2 className="text-lg font-bold text-gray-900">{title}</h2>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600 p-1 rounded-lg hover:bg-gray-100 transition-colors">
            <X className="w-5 h-5" />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

export function SubmitBtn({ busy, label }: { busy: boolean; label: string }) {
  return (
    <button
      type="submit"
      disabled={busy}
      className="w-full flex items-center justify-center gap-2 bg-brand-600 hover:bg-brand-700 disabled:opacity-60 text-white font-semibold py-2.5 rounded-xl transition-colors"
    >
      {busy && <Loader2 className="w-4 h-4 animate-spin" />}
      {label}
    </button>
  );
}

export function ErrorBox({ message }: { message: string }) {
  return (
    <div className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-xl px-4 py-3">
      {message}
    </div>
  );
}
