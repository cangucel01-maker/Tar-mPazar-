import { useState } from 'react';
import { Citrus, Store, ClipboardList, Truck, UserCircle, LogOut, BadgeCheck, Loader2 } from 'lucide-react';
import { useAuth } from '@/lib/auth';
import type { UserRole } from '@/lib/types';
import Marketplace from '@/components/Marketplace';
import Orders from '@/components/Orders';
import Shipments from '@/components/Shipments';
import type { Listing } from '@/lib/types';
import OfferModal from '@/components/OfferModal';

type Tab = 'market' | 'orders' | 'shipments' | 'profile';

export default function AppShell() {
  const { profile, signOut } = useAuth();
  const [tab, setTab] = useState<Tab>('market');
  const [refreshKey, setRefreshKey] = useState(0);
  const [offerListing, setOfferListing] = useState<Listing | null>(null);

  const bumpRefresh = () => setRefreshKey((k) => k + 1);

  const role: UserRole = profile?.role ?? 'buyer';

  const tabs: { id: Tab; label: string; icon: typeof Store; show: boolean }[] = [
    { id: 'market', label: 'Pazar Yeri', icon: Store, show: true },
    { id: 'orders', label: 'Siparişlerim', icon: ClipboardList, show: role !== 'driver' },
    { id: 'shipments', label: 'Sevkiyatlar', icon: Truck, show: true },
    { id: 'profile', label: 'Profilim', icon: UserCircle, show: true },
  ];
  const visible = tabs.filter((t) => t.show);

  return (
    <div className="min-h-screen bg-gray-50">
      <header className="sticky top-0 z-40 bg-white/95 backdrop-blur border-b border-gray-200">
        <div className="max-w-6xl mx-auto px-4 h-16 flex items-center justify-between gap-4">
          <button onClick={() => setTab('market')} className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-brand-600 text-white flex items-center justify-center">
              <Citrus className="w-5 h-5" />
            </div>
            <span className="font-extrabold text-gray-900 text-lg tracking-tight">TarımPazar</span>
          </button>

          <nav className="hidden md:flex items-center gap-1">
            {visible.map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                onClick={() => setTab(id)}
                className={`flex items-center gap-1.5 px-4 py-2 rounded-xl text-sm font-medium transition-colors ${
                  tab === id ? 'bg-brand-50 text-brand-700' : 'text-gray-500 hover:text-gray-900 hover:bg-gray-100'
                }`}
              >
                <Icon className="w-4 h-4" /> {label}
              </button>
            ))}
          </nav>

          <div className="flex items-center gap-3">
            <div className="hidden sm:block text-right">
              <p className="text-sm font-semibold text-gray-900 leading-tight">{profile?.full_name}</p>
              <p className="text-[11px] text-gray-400 leading-tight">{roleLabel(role)}</p>
            </div>
            <button
              onClick={() => void signOut()}
              title="Çıkış Yap"
              className="p-2 rounded-xl text-gray-400 hover:text-red-600 hover:bg-red-50 transition-colors"
            >
              <LogOut className="w-5 h-5" />
            </button>
          </div>
        </div>

        <nav className="md:hidden flex border-t border-gray-100 overflow-x-auto">
          {visible.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              onClick={() => setTab(id)}
              className={`flex-1 min-w-max flex items-center gap-1.5 px-4 py-2.5 text-xs font-medium transition-colors ${
                tab === id ? 'text-brand-700 border-b-2 border-brand-600' : 'text-gray-400'
              }`}
            >
              <Icon className="w-4 h-4" /> {label}
            </button>
          ))}
        </nav>
      </header>

      <main className="max-w-6xl mx-auto px-4 py-6 pb-24 md:pb-6">
        {tab === 'market' && <Marketplace onOffer={setOfferListing} />}
        {tab === 'orders' && role !== 'driver' && <Orders refreshKey={refreshKey} bumpRefresh={bumpRefresh} />}
        {tab === 'shipments' && <Shipments refreshKey={refreshKey} />}
        {tab === 'profile' && <ProfileTab />}
      </main>

      {offerListing && <OfferModal listing={offerListing} onClose={() => { setOfferListing(null); bumpRefresh(); }} />}
    </div>
  );
}

function ProfileTab() {
  const { profile } = useAuth();
  if (!profile) return null;

  return (
    <div className="max-w-xl mx-auto space-y-6">
      <div className="bg-white rounded-2xl border border-gray-200 p-6">
        <div className="flex items-center gap-4">
          <div className="w-16 h-16 rounded-2xl bg-brand-100 text-brand-700 flex items-center justify-center text-2xl font-extrabold">
            {profile.full_name.charAt(0)}
          </div>
          <div className="flex-1">
            <div className="flex items-center gap-2">
              <h2 className="text-xl font-bold text-gray-900">{profile.full_name}</h2>
              {profile.is_verified && <BadgeCheck className="w-5 h-5 text-sky-500" />}
            </div>
            <p className="text-sm text-gray-500">{profile.company_name || roleLabel(profile.role)}</p>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3 mt-6">
          <Stat label="Güven Puanı" value={`${Number(profile.trust_score).toFixed(1)} / 5`} />
          <Stat label="Tamamlanan İşlem" value={String(profile.total_trades ?? 0)} />
          <Stat label="İl / İlçe" value={`${profile.city}${profile.district ? ' / ' + profile.district : ''}`} />
          <Stat label="Rol" value={roleLabel(profile.role)} />
        </div>
      </div>

      <div className="bg-brand-50 border border-brand-100 rounded-2xl p-5 text-sm text-brand-900 leading-relaxed">
        <p className="font-semibold mb-1">Havuz (Escrow) Güvencesi</p>
        Ödemeler teslim onayına kadar havuzda tutulur. Yükleme anında okunan mühür ile teslim
        anındaki mühür karşılaştırılır; sıcaklık kayıtları hedef bandın dışına çıkarsa taraflar
        uyarılır.
      </div>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="bg-gray-50 rounded-xl px-4 py-3">
      <p className="text-[11px] text-gray-400">{label}</p>
      <p className="font-bold text-gray-900">{value}</p>
    </div>
  );
}

function roleLabel(r: UserRole): string {
  return { farmer: 'Çiftçi / Üretici', buyer: 'Alıcı / Toptancı', driver: 'Şoför / Nakliyeci', admin: 'Yönetici' }[r];
}
