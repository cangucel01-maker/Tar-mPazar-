import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import {
  Truck, Thermometer, ScanLine, PackageOpen, ShieldCheck, ShieldAlert, Loader2, Snowflake, CheckCircle2,
} from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/lib/auth';
import { ORDER_STATUS_LABELS, formatKg, formatTL } from '@/lib/types';
import type { Shipment, TempLog, Order } from '@/lib/types';
import { ErrorBox, Field, Modal, SubmitBtn, inputCls } from '@/components/Marketplace';

export default function Shipments({ refreshKey }: { refreshKey: number }) {
  const { profile } = useAuth();
  const [shipments, setShipments] = useState<Shipment[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [detail, setDetail] = useState<Shipment | null>(null);
  const [takeOrder, setTakeOrder] = useState<Shipment | null>(null);
  const [loadOrder, setLoadOrder] = useState<Shipment | null>(null);
  const [deliverOrder, setDeliverOrder] = useState<Shipment | null>(null);

  const fetchShipments = async () => {
    if (!profile) return;
    setLoading(true);
    const { data, error: err } = await supabase
      .from('shipments')
      .select(`*,
        driver:public_profiles!shipments_driver_id_fkey(id, full_name, company_name, trust_score, is_verified, role, city, district),
        order:orders(
          *,
          listing:listings(id, product_type, variety, caliber, location_city, location_district),
          farmer:public_profiles!orders_farmer_id_fkey(id, full_name, company_name, trust_score, is_verified, role, city, district),
          buyer:public_profiles!orders_buyer_id_fkey(id, full_name, company_name, trust_score, is_verified, role, city, district)
        )`)
      .order('created_at', { ascending: false });
    if (err) setError('Sevkiyatlar yüklenemedi: ' + err.message);
    else setShipments((data ?? []) as unknown as Shipment[]);
    setLoading(false);
  };

  useEffect(() => { void fetchShipments(); }, [profile, refreshKey]);

  const isDriver = profile?.role === 'driver';

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Sevkiyatlar</h1>
        <p className="text-sm text-gray-500 mt-0.5">Mühür ve soğuk zincir doğrulamalı lojistik akışı</p>
      </div>

      {error && <ErrorBox message={error} />}
      {loading ? (
        <div className="flex items-center justify-center py-20 text-gray-400">
          <Loader2 className="w-6 h-6 animate-spin" />
        </div>
      ) : shipments.length === 0 ? (
        <div className="text-center py-20 text-gray-400">
          <Truck className="w-10 h-10 mx-auto mb-3" />
          <p className="text-sm">Henüz sevkiyat yok. Havuzda ödemesi tamamlanan siparişler burada görünür.</p>
        </div>
      ) : (
        <div className="space-y-4">
          {shipments.map((s) => (
            <ShipmentCard
              key={s.id}
              shipment={s}
              isDriver={isDriver}
              onDetail={() => setDetail(s)}
              onTake={() => setTakeOrder(s)}
              onLoad={() => setLoadOrder(s)}
              onDeliver={() => setDeliverOrder(s)}
            />
          ))}
        </div>
      )}

      {detail && <DetailModal shipment={detail} onClose={() => { setDetail(null); void fetchShipments(); }} />}
      {takeOrder && <TakeLoadModal shipment={takeOrder} mode="take" onClose={() => { setTakeOrder(null); bump(); }} />}
      {loadOrder && <TakeLoadModal shipment={loadOrder} mode="load" onClose={() => { setLoadOrder(null); bump(); }} />}
      {deliverOrder && <DeliverModal shipment={deliverOrder} onClose={() => { setDeliverOrder(null); bump(); }} />}
    </div>
  );

  function bump() {
    void fetchShipments();
  }
}

function ShipmentCard({ shipment: s, isDriver, onDetail, onTake, onLoad, onDeliver }: {
  shipment: Shipment;
  isDriver: boolean;
  onDetail: () => void;
  onTake: () => void;
  onLoad: () => void;
  onDeliver: () => void;
}) {
  const { profile } = useAuth();
  const o = s.order;
  if (!o) return null;
  const mine = isDriver && s.driver_id === profile?.id;
  const unassigned = !s.driver_id;
  const status = o.status;

  const step = status === 'paid_in_escrow' ? 1
    : status === 'in_transit' ? 2
    : status === 'delivered' ? 3
    : status === 'completed' ? 4 : 0;

  return (
    <div className="bg-white rounded-2xl border border-gray-200 p-5 hover:shadow-md transition-shadow">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <h3 className="font-bold text-gray-900">
              {o.listing?.product_type ?? 'Ürün'}
              {o.listing?.variety ? ` · ${o.listing.variety}` : ''}
            </h3>
            <span className="text-[11px] font-semibold rounded-full px-2.5 py-1 border bg-blue-100 text-blue-800 border-blue-200">
              {ORDER_STATUS_LABELS[status]}
            </span>
            {mine && (
              <span className="text-[11px] font-semibold rounded-full px-2.5 py-1 bg-brand-100 text-brand-700">
                Sizin yükünüz
              </span>
            )}
          </div>
          <p className="text-sm text-gray-500 mt-1">
            {formatKg(o.quantity_kg)} · {o.delivery_city} · Araç: {s.vehicle_plate || 'Atanmadı'}
          </p>
          {s.seal_number_loading && (
            <p className="text-xs text-gray-400 mt-1 flex items-center gap-1">
              <ScanLine className="w-3.5 h-3.5" /> Mühür: {s.seal_number_loading}
              {s.seal_match_verified === true && <span className="text-green-600 font-medium"> (eşleşti)</span>}
              {s.seal_match_verified === false && <span className="text-red-600 font-medium"> (EŞLEŞMİYOR!)</span>}
            </p>
          )}
        </div>

        <div className="flex flex-wrap gap-2 shrink-0">
          <button onClick={onDetail} className="text-sm font-medium px-3 py-2 rounded-xl bg-gray-100 hover:bg-gray-200 text-gray-700 transition-colors">
            Detay & Sıcaklık
          </button>
          {isDriver && unassigned && status === 'paid_in_escrow' && (
            <button onClick={onTake} className="text-sm font-semibold px-3 py-2 rounded-xl bg-brand-600 hover:bg-brand-700 text-white transition-colors">
              Yükü Al
            </button>
          )}
          {isDriver && mine && status === 'paid_in_escrow' && (
            <button onClick={onLoad} className="text-sm font-semibold px-3 py-2 rounded-xl bg-brand-600 hover:bg-brand-700 text-white transition-colors">
              Yükleme Kaydı
            </button>
          )}
          {isDriver && mine && status === 'in_transit' && (
            <button onClick={onDeliver} className="text-sm font-semibold px-3 py-2 rounded-xl bg-brand-600 hover:bg-brand-700 text-white transition-colors">
              Teslim Kaydı
            </button>
          )}
        </div>
      </div>

      {step > 0 && (
        <div className="flex items-center gap-1 mt-4 pt-4 border-t border-gray-100">
          {['Ödendi', 'Yüklendi', 'Yolda', 'Teslim'].map((label, i) => (
            <div key={label} className="flex-1 flex items-center gap-1">
              <div className={`h-1.5 flex-1 rounded-full ${i < step ? 'bg-brand-500' : 'bg-gray-200'}`} />
              <span className={`text-[10px] font-medium ${i < step ? 'text-brand-600' : 'text-gray-400'} hidden sm:inline`}>{label}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function TakeLoadModal({ shipment: s, mode, onClose }: { shipment: Shipment; mode: 'take' | 'load'; onClose: () => void }) {
  const { profile } = useAuth();
  const [plate, setPlate] = useState(s.vehicle_plate ?? '');
  const [sealNo, setSealNo] = useState('');
  const [loggerOk, setLoggerOk] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!profile) return;
    setBusy(true);
    setError(null);

    const patch: Partial<Shipment> = { vehicle_plate: plate.trim().toUpperCase() };
    if (mode === 'take') {
      patch.driver_id = profile.id;
    } else {
      patch.seal_number_loading = sealNo.trim().toUpperCase();
      patch.seal_photo_loading_url = 'simulated://seal-loading/' + Date.now();
      patch.loading_photo_url = 'simulated://loading/' + Date.now();
      patch.logger_active_verified = loggerOk;
      patch.logger_photo_url = loggerOk ? 'simulated://logger/' + Date.now() : null;
      patch.departed_at = new Date().toISOString();
    }

    const { error: err } = await supabase.from('shipments').update(patch).eq('id', s.id);
    if (err) {
      setBusy(false);
      setError('Kaydedilemedi: ' + err.message);
      return;
    }

    if (mode === 'load') {
      const { error: rpcErr } = await supabase.rpc('advance_order_by_driver', {
        p_order_id: s.order_id,
        p_status: 'in_transit',
      });
      if (rpcErr) {
        setError('Sipariş durumu güncellenemedi: ' + rpcErr.message);
        setBusy(false);
        return;
      }
      await simulateTempLogs(s.id, Number(s.target_temp_min), Number(s.target_temp_max));
    }

    setBusy(false);
    onClose();
  };

  return (
    <Modal title={mode === 'take' ? 'Yükü Al' : 'Yükleme Kaydı (AI Mühür)'} onClose={onClose}>
      <form onSubmit={submit} className="space-y-4">
        <Field label="Araç Plakası *">
          <input required className={inputCls} value={plate} onChange={(e) => setPlate(e.target.value)} placeholder="33 ABC 123" />
        </Field>

        {mode === 'load' && (
          <>
            <Field label="Mühür Numarası (Gemini Vision OCR) *">
              <div className="flex gap-2">
                <input required className={inputCls} value={sealNo} onChange={(e) => setSealNo(e.target.value)} placeholder="TR-849201" />
                <button
                  type="button"
                  onClick={() => setSealNo('TR-' + Math.floor(100000 + Math.random() * 899999))}
                  className="shrink-0 inline-flex items-center gap-1.5 text-sm font-medium px-3 rounded-lg bg-gray-100 hover:bg-gray-200 text-gray-700 transition-colors"
                >
                  <ScanLine className="w-4 h-4" /> Tara
                </button>
              </div>
            </Field>
            <button
              type="button"
              onClick={() => setLoggerOk(!loggerOk)}
              className={`w-full flex items-center gap-3 rounded-xl border-2 p-3 text-left transition-colors ${
                loggerOk ? 'border-brand-500 bg-brand-50' : 'border-gray-200 hover:border-gray-300'
              }`}
            >
              {loggerOk
                ? <ShieldCheck className="w-6 h-6 text-brand-600 shrink-0" />
                : <ShieldAlert className="w-6 h-6 text-gray-300 shrink-0" />}
              <span className="text-sm">
                <span className="font-semibold text-gray-900 block">Data Logger Aktif</span>
                <span className="text-gray-500 text-xs">Cihaz takıldı ve kayda başladı (fotoğraf çekildi)</span>
              </span>
            </button>
            <p className="text-xs text-gray-500 bg-brand-50 border border-brand-100 rounded-lg px-3 py-2">
              Yükleme fotoğrafı ve mühür fotoğrafı kaydedilir; sipariş "Yolda" durumuna geçer ve sıcaklık simülasyonu başlar.
            </p>
          </>
        )}

        {error && <p className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">{error}</p>}
        <SubmitBtn busy={busy} label={mode === 'take' ? 'Yükü Üstlen' : 'Yola Çık'} />
      </form>
    </Modal>
  );
}

function DeliverModal({ shipment: s, onClose }: { shipment: Shipment; onClose: () => void }) {
  const [sealNo, setSealNo] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const match = sealNo.trim().toUpperCase() === (s.seal_number_loading ?? '').toUpperCase();
    const { error: err } = await supabase.from('shipments').update({
      seal_number_delivery: sealNo.trim().toUpperCase(),
      seal_photo_delivery_url: 'simulated://seal-delivery/' + Date.now(),
      seal_match_verified: match,
      delivered_at: new Date().toISOString(),
    }).eq('id', s.id);
    if (err) {
      setError('Kaydedilemedi: ' + err.message);
      setBusy(false);
      return;
    }
    const { error: rpcErr } = await supabase.rpc('advance_order_by_driver', {
      p_order_id: s.order_id,
      p_status: 'delivered',
    });
    if (rpcErr) {
      setError('Sipariş durumu güncellenemedi: ' + rpcErr.message);
      setBusy(false);
      return;
    }
    setBusy(false);
    onClose();
  };

  return (
    <Modal title="Teslim Kaydı (Mühür Doğrulama)" onClose={onClose}>
      <form onSubmit={submit} className="space-y-4">
        <div className="text-sm text-gray-600 bg-gray-50 rounded-xl px-4 py-3">
          Yükleme mührü: <span className="font-bold text-gray-900">{s.seal_number_loading}</span>
        </div>
        <Field label="Teslim Alınan Mühür No *">
          <div className="flex gap-2">
            <input required className={inputCls} value={sealNo} onChange={(e) => setSealNo(e.target.value)} placeholder="Mührü okutun" />
            <button
              type="button"
              onClick={() => setSealNo('TR-' + Math.floor(100000 + Math.random() * 899999))}
              className="shrink-0 inline-flex items-center gap-1.5 text-sm font-medium px-3 rounded-lg bg-gray-100 hover:bg-gray-200 text-gray-700 transition-colors"
            >
              <ScanLine className="w-4 h-4" /> Tara
            </button>
          </div>
        </Field>
        <p className="text-xs text-gray-500 leading-relaxed">
          Okunan numara yükleme mührüyle karşılaştırılır. Eşleşmezse alıcıya itiraz hakkı doğar ve ödeme havuzda tutulur.
        </p>
        {error && <p className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">{error}</p>}
        <SubmitBtn busy={busy} label="Teslim Edildi" />
      </form>
    </Modal>
  );
}

function DetailModal({ shipment: s, onClose }: { shipment: Shipment; onClose: () => void }) {
  const [logs, setLogs] = useState<TempLog[]>([]);
  const [loading, setLoading] = useState(true);
  const o = s.order as Order | null;

  useEffect(() => {
    const load = async () => {
      const { data, error } = await supabase
        .from('temp_logs')
        .select('*')
        .eq('shipment_id', s.id)
        .order('recorded_at', { ascending: false })
        .limit(30);
      if (!error) setLogs((data ?? []) as TempLog[]);
      setLoading(false);
    };
    void load();
  }, [s.id]);

  const alerts = logs.filter((l) => l.is_alert).length;
  const latest = logs[0];

  return (
    <Modal title="Sevkiyat Detayı & Soğuk Zincir" onClose={onClose} wide>
      {o && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm mb-5">
          <Info label="Ürün" value={`${o.listing?.product_type ?? ''} ${o.listing?.variety ?? ''}`} />
          <Info label="Miktar" value={formatKg(o.quantity_kg)} />
          <Info label="Alıcı" value={o.buyer?.company_name || o.buyer?.full_name || '—'} />
          <Info label="Çiftçi" value={o.farmer?.company_name || o.farmer?.full_name || '—'} />
          <Info label="Şoför" value={s.driver?.company_name || s.driver?.full_name || 'Atanmadı'} />
          <Info label="Araç" value={s.vehicle_plate || '—'} />
          <Info label="Yükleme mührü" value={s.seal_number_loading || '—'} />
          <Info label="Teslim mührü" value={s.seal_number_delivery || '—'} />
          <Info
            label="Mühür eşleşmesi"
            value={
              s.seal_match_verified === true ? 'Eşleşti' :
              s.seal_match_verified === false ? 'EŞLEŞMEDİ' : 'Bekleniyor'
            }
          />
          <Info label="Durum" value={ORDER_STATUS_LABELS[o.status]} />
        </div>
      )}

      <div className="rounded-xl border border-gray-200 overflow-hidden mb-5">
        <div className="flex items-center justify-between bg-sky-50 px-4 py-3">
          <div className="flex items-center gap-2 text-sky-800 font-semibold text-sm">
            <Thermometer className="w-4 h-4" /> Sıcaklık Kayıtları
          </div>
          <div className="flex items-center gap-2 text-xs text-sky-700">
            <Snowflake className="w-4 h-4" />
            Hedef: {Number(s.target_temp_min)}°C – {Number(s.target_temp_max)}°C
          </div>
        </div>
        {latest && (
          <div className={`px-4 py-2 text-xs font-medium flex items-center gap-1.5 ${
            latest.is_alert ? 'bg-red-50 text-red-700' : 'bg-brand-50 text-brand-700'
          }`}>
            {latest.is_alert ? <ShieldAlert className="w-3.5 h-3.5" /> : <CheckCircle2 className="w-3.5 h-3.5" />}
            Son ölçüm: {Number(latest.temperature)}°C / {latest.humidity ? `%${Number(latest.humidity)} nem` : ''} —
            {latest.is_alert ? ' hedef aralık DIŞINDA' : ' hedef aralıkta'}
          </div>
        )}
        <div className="divide-y divide-gray-100 max-h-64 overflow-y-auto">
          {loading ? (
            <div className="flex justify-center py-6"><Loader2 className="w-5 h-5 animate-spin text-gray-300" /></div>
          ) : logs.length === 0 ? (
            <div className="text-center py-6 text-xs text-gray-400 flex items-center justify-center gap-2">
              <PackageOpen className="w-4 h-4" /> Henüz sıcaklık kaydı yok (yükleme sonrası oluşur).
            </div>
          ) : (
            logs.map((l) => (
              <div key={l.id} className="flex items-center justify-between px-4 py-2 text-sm">
                <span className={`font-medium ${l.is_alert ? 'text-red-600' : 'text-gray-800'}`}>
                  {Number(l.temperature)}°C {l.humidity ? `· %${Number(l.humidity)}` : ''}
                </span>
                <span className="text-xs text-gray-400">
                  {new Date(l.recorded_at).toLocaleString('tr-TR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}
                </span>
              </div>
            ))
          )}
        </div>
        {alerts > 0 && (
          <div className="bg-red-50 border-t border-red-100 px-4 py-2 text-xs text-red-700 font-medium">
            {alerts} uyarı kaydı: zincir kırılma riski var, alıcı bilgilendirildi.
          </div>
        )}
      </div>
    </Modal>
  );
}

function Info({ label, value }: { label: string; value: string }) {
  return (
    <div className="bg-gray-50 rounded-lg px-3 py-2">
      <p className="text-[11px] text-gray-400">{label}</p>
      <p className="font-medium text-gray-900">{value}</p>
    </div>
  );
}

async function simulateTempLogs(shipmentId: string, min: number, max: number) {
  const now = Date.now();
  const rows = Array.from({ length: 6 }, (_, i) => {
    const normal = i === 2;
    const temp = normal ? min + 0.5 + Math.random() * (max - min - 1) : 8 + Math.random() * 2;
    return {
      shipment_id: shipmentId,
      temperature: Number(temp.toFixed(2)),
      humidity: Number((80 + Math.random() * 10).toFixed(2)),
      is_alert: temp < min || temp > max,
      lat: 36.8 + Math.random() * 0.1,
      lng: 34.6 + Math.random() * 0.1,
      recorded_at: new Date(now + i * 90_000).toISOString(),
    };
  });
  await supabase.from('temp_logs').insert(rows);
}
