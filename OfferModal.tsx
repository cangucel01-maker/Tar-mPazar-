import { useState } from 'react';
import type { FormEvent } from 'react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/lib/auth';
import { formatKg, formatTL } from '@/lib/types';
import type { Listing } from '@/lib/types';
import { Field, Modal, SubmitBtn, inputCls } from '@/components/Marketplace';

const PLATFORM_RATE = 0.04;
const FREIGHT_PER_TRUCK_KG = 10000;
const FREIGHT_PER_TRUCK = 9500;

export default function OfferModal({ listing, onClose }: { listing: Listing; onClose: () => void }) {
  const { profile } = useAuth();
  const [quantity, setQuantity] = useState(String(listing.min_order_kg));
  const [address, setAddress] = useState('');
  const [city, setCity] = useState(profile?.city ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const qty = Math.max(0, Number(quantity) || 0);
  const productTotal = qty * Number(listing.price_per_kg);
  const trucks = Math.ceil(qty / FREIGHT_PER_TRUCK_KG);
  const freight = qty >= Number(listing.min_order_kg) ? trucks * FREIGHT_PER_TRUCK : 0;
  const platformFee = productTotal * PLATFORM_RATE;
  const grandTotal = productTotal + freight + platformFee;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!profile) return;
    if (qty < Number(listing.min_order_kg)) {
      setError(`Minimum sipariş ${formatKg(listing.min_order_kg)}.`);
      return;
    }
    if (qty > Number(listing.total_kg)) {
      setError('Stokta yeterli miktar yok.');
      return;
    }
    if (!address.trim() || !city.trim()) {
      setError('Teslimat adresi ve il zorunludur.');
      return;
    }
    setBusy(true);
    setError(null);
    const { error: err } = await supabase.from('orders').insert({
      listing_id: listing.id,
      buyer_id: profile.id,
      farmer_id: listing.farmer_id,
      quantity_kg: qty,
      unit_price: Number(listing.price_per_kg),
      product_total: Number(productTotal.toFixed(2)),
      freight_fee: Number(freight.toFixed(2)),
      platform_fee: Number(platformFee.toFixed(2)),
      grand_total: Number(grandTotal.toFixed(2)),
      delivery_address: address.trim(),
      delivery_city: city.trim(),
      status: 'pending_approval',
    });
    setBusy(false);
    if (err) setError('Sipariş oluşturulamadı: ' + err.message);
    else onClose();
  };

  return (
    <Modal title={`Teklif: ${listing.product_type}`} onClose={onClose}>
      <form onSubmit={submit} className="space-y-4">
        <div className="flex items-center justify-between text-sm bg-gray-50 rounded-xl px-4 py-3">
          <span className="text-gray-500">Birim fiyat</span>
          <span className="font-semibold text-gray-900">{formatTL(listing.price_per_kg)} / kg</span>
        </div>

        <Field label={`Miktar (kg) — min ${formatKg(listing.min_order_kg)}, stok ${formatKg(listing.total_kg)}`}>
          <input
            required type="number" step="1" min={listing.min_order_kg} max={listing.total_kg}
            className={inputCls} value={quantity} onChange={(e) => setQuantity(e.target.value)}
          />
        </Field>

        <Field label="Teslimat Adresi *">
          <textarea required rows={2} className={inputCls} value={address} onChange={(e) => setAddress(e.target.value)} placeholder="Mahalle, sokak, no..." />
        </Field>
        <Field label="Teslimat İli *">
          <input required className={inputCls} value={city} onChange={(e) => setCity(e.target.value)} placeholder="İstanbul" />
        </Field>

        <div className="rounded-xl border border-gray-200 divide-y divide-gray-100 text-sm">
          <Row label={`Ürün bedeli (${formatKg(qty)})`} value={formatTL(productTotal)} />
          <Row label={`Navlun (${trucks} araç)`} value={formatTL(freight)} />
          <Row label="Platform komisyonu (%4)" value={formatTL(platformFee)} />
          <div className="flex justify-between px-4 py-3 font-bold text-brand-700 bg-brand-50 rounded-b-xl">
            <span>Havuza yatırılacak</span>
            <span>{formatTL(grandTotal)}</span>
          </div>
        </div>

        <p className="text-xs text-gray-500 leading-relaxed">
          Ödeme, çiftçi onayından sonra güvenli havuza (escrow) alınır; ürün teslim edilip sizin
          onayınız verilene kadar çiftçi ve nakliyeciye aktarılmaz.
        </p>

        {error && <p className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">{error}</p>}
        <SubmitBtn busy={busy} label="Teklifi Gönder" />
      </form>
    </Modal>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between px-4 py-2.5">
      <span className="text-gray-500">{label}</span>
      <span className="font-medium text-gray-900">{value}</span>
    </div>
  );
}
