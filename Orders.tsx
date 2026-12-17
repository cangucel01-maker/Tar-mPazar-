import { useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/lib/auth';
import {
  ORDER_STATUS_LABELS, STATUS_COLORS, formatKg, formatTL,
} from '@/lib/types';
import type { Order, OrderStatus } from '@/lib/types';
import { ErrorBox, Modal, SubmitBtn, inputCls, Field } from '@/components/Marketplace';
import { CheckCircle2, Clock, XCircle, Wallet, Truck as TruckIcon, PackageCheck, MessageSquareWarning, Loader2 } from 'lucide-react';

interface Props {
  refreshKey: number;
  bumpRefresh: () => void;
}

export default function Orders({ refreshKey, bumpRefresh }: Props) {
  const { profile } = useAuth();
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [payOrder, setPayOrder] = useState<Order | null>(null);
  const [disputeOrder, setDisputeOrder] = useState<Order | null>(null);

  const fetchOrders = async () => {
    if (!profile) return;
    setLoading(true);
    const { data, error: err } = await supabase
      .from('orders')
      .select(`*,
        listing:listings(id, product_type, variety, caliber, location_city, location_district),
        farmer:public_profiles!orders_farmer_id_fkey(id, full_name, company_name, trust_score, is_verified, role, city, district),
        buyer:public_profiles!orders_buyer_id_fkey(id, full_name, company_name, trust_score, is_verified, role, city, district)`)
      .or(`buyer_id.eq.${profile.id},farmer_id.eq.${profile.id}`)
      .order('created_at', { ascending: false });
    if (err) setError('Siparişler yüklenemedi: ' + err.message);
    else setOrders((data ?? []) as unknown as Order[]);
    setLoading(false);
  };

  useEffect(() => { void fetchOrders(); }, [profile, refreshKey]);

  const setStatus = async (order: Order, status: OrderStatus) => {
    const { error: err } = await supabase
      .from('orders')
      .update({ status })
      .eq('id', order.id);
    if (err) setError('Durum güncellenemedi: ' + err.message);
    else bumpRefresh();
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Siparişlerim</h1>
        <p className="text-sm text-gray-500 mt-0.5">
          {profile?.role === 'farmer' ? 'Gelen teklifler ve satışlarınız' : 'Verdiğiniz teklifler ve alımlarınız'}
        </p>
      </div>

      {error && <ErrorBox message={error} />}
      {loading ? (
        <div className="flex items-center justify-center py-20 text-gray-400">
          <Loader2 className="w-6 h-6 animate-spin" />
        </div>
      ) : orders.length === 0 ? (
        <div className="text-center py-20 text-gray-400">
          <Clock className="w-10 h-10 mx-auto mb-3" />
          <p className="text-sm">Henüz siparişiniz yok.</p>
        </div>
      ) : (
        <div className="space-y-4">
          {orders.map((o) => (
            <OrderCard
              key={o.id}
              order={o}
              onPay={() => setPayOrder(o)}
              onApprove={() => void setStatus(o, 'awaiting_payment')}
              onReject={() => void setStatus(o, 'disputed')}
              onConfirm={() => void setStatus(o, 'completed')}
              onDispute={() => setDisputeOrder(o)}
            />
          ))}
        </div>
      )}

      {payOrder && (
        <PaymentModal
          order={payOrder}
          onClose={() => { setPayOrder(null); bumpRefresh(); }}
        />
      )}
      {disputeOrder && (
        <Modal title="İtiraz Bildir" onClose={() => setDisputeOrder(null)}>
          <p className="text-sm text-gray-600 mb-4">
            İtirazınız kaydedilecek ve platform hakemliğine alınacaktır. Emin misiniz?
          </p>
          <div className="flex gap-3">
            <button
              onClick={() => { void setStatus(disputeOrder, 'disputed'); setDisputeOrder(null); }}
              className="flex-1 bg-red-600 hover:bg-red-700 text-white font-semibold py-2.5 rounded-xl text-sm transition-colors"
            >
              Evet, İtiraz Ediyorum
            </button>
            <button
              onClick={() => setDisputeOrder(null)}
              className="flex-1 bg-gray-100 hover:bg-gray-200 text-gray-700 font-semibold py-2.5 rounded-xl text-sm transition-colors"
            >
              Vazgeç
            </button>
          </div>
        </Modal>
      )}
    </div>
  );
}

function OrderCard({ order: o, onPay, onApprove, onReject, onConfirm, onDispute }: {
  order: Order;
  onPay: () => void;
  onApprove: () => void;
  onReject: () => void;
  onConfirm: () => void;
  onDispute: () => void;
}) {
  const { profile } = useAuth();
  const isFarmer = profile?.id === o.farmer_id;
  const counterparty = isFarmer ? o.buyer : o.farmer;
  const product = o.listing;

  return (
    <div className="bg-white rounded-2xl border border-gray-200 p-5 hover:shadow-md transition-shadow">
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <h3 className="font-bold text-gray-900">
              {product?.product_type ?? 'Ürün'}
              {product?.variety ? ` · ${product.variety}` : ''}
            </h3>
            <StatusBadge status={o.status} />
          </div>
          <p className="text-sm text-gray-500 mt-1">
            {isFarmer ? 'Alıcı' : 'Çiftçi'}: {counterparty?.company_name || counterparty?.full_name || '—'}
            {' · '}{formatKg(o.quantity_kg)} × {formatTL(o.unit_price)}
          </p>
          <p className="text-xs text-gray-400 mt-1">
            Teslimat: {o.delivery_city} — {o.delivery_address}
          </p>
          {o.payment_ref_id && (
            <p className="text-xs text-gray-400 mt-0.5">Ödeme ref: {o.payment_ref_id}</p>
          )}
        </div>
        <div className="text-left sm:text-right shrink-0">
          <p className="text-xl font-extrabold text-gray-900">{formatTL(o.grand_total)}</p>
          <p className="text-[11px] text-gray-400">
            Ürün {formatTL(o.product_total)} · Navlun {formatTL(o.freight_fee)} · Kom. {formatTL(o.platform_fee)}
          </p>
        </div>
      </div>

      <ActionRow
        order={o}
        isFarmer={isFarmer}
        onPay={onPay}
        onApprove={onApprove}
        onReject={onReject}
        onConfirm={onConfirm}
        onDispute={onDispute}
      />
    </div>
  );
}

function StatusBadge({ status }: { status: OrderStatus }) {
  return (
    <span className={`text-[11px] font-semibold rounded-full px-2.5 py-1 border ${STATUS_COLORS[status]}`}>
      {ORDER_STATUS_LABELS[status]}
    </span>
  );
}

function ActionRow({ order: o, isFarmer, onPay, onApprove, onReject, onConfirm, onDispute }: {
  order: Order;
  isFarmer: boolean;
  onPay: () => void;
  onApprove: () => void;
  onReject: () => void;
  onConfirm: () => void;
  onDispute: () => void;
}) {
  const buttons: React.ReactNode[] = [];

  if (o.status === 'pending_approval' && isFarmer) {
    buttons.push(
      <ActionBtn key="appr" onClick={onApprove} tone="primary" icon={CheckCircle2}>Onayla</ActionBtn>,
      <ActionBtn key="rej" onClick={onReject} tone="danger" icon={XCircle}>Reddet</ActionBtn>,
    );
  }
  if (o.status === 'awaiting_payment' && !isFarmer) {
    buttons.push(
      <ActionBtn key="pay" onClick={onPay} tone="primary" icon={Wallet}>Havuza Yatır</ActionBtn>,
    );
  }
  if (o.status === 'in_transit' && !isFarmer) {
    buttons.push(
      <ActionBtn key="wait" tone="muted" icon={TruckIcon} disabled>Araç yolda, teslim bekleniyor</ActionBtn>,
    );
  }
  if (o.status === 'delivered' && !isFarmer) {
    buttons.push(
      <ActionBtn key="conf" onClick={onConfirm} tone="primary" icon={PackageCheck}>Ürünü Onayla</ActionBtn>,
      <ActionBtn key="disp" onClick={onDispute} tone="danger" icon={MessageSquareWarning}>İtiraz</ActionBtn>,
    );
  }
  if (o.status === 'paid_in_escrow') {
    buttons.push(
      <ActionBtn key="esc" tone="muted" icon={Wallet} disabled>Ödeme havuzda, nakliye atanıyor</ActionBtn>,
    );
  }
  if (o.status === 'completed') {
    buttons.push(<ActionBtn key="done" tone="muted" icon={CheckCircle2} disabled>İşlem tamamlandı</ActionBtn>);
  }
  if (o.status === 'disputed') {
    buttons.push(<ActionBtn key="disp" tone="muted" icon={MessageSquareWarning} disabled>İtiraz incelemede</ActionBtn>);
  }

  if (buttons.length === 0) return null;
  return <div className="flex flex-wrap gap-2 mt-4 pt-4 border-t border-gray-100">{buttons}</div>;
}

function ActionBtn({ onClick, tone, icon: Icon, children, disabled }: {
  onClick?: () => void;
  tone: 'primary' | 'danger' | 'muted';
  icon: typeof CheckCircle2;
  children: React.ReactNode;
  disabled?: boolean;
}) {
  const tones = {
    primary: 'bg-brand-600 hover:bg-brand-700 text-white',
    danger: 'bg-red-50 hover:bg-red-100 text-red-700 border border-red-200',
    muted: 'bg-gray-100 text-gray-500 cursor-default',
  };
  return (
    <button
      onClick={disabled ? undefined : onClick}
      disabled={disabled}
      className={`inline-flex items-center gap-1.5 text-sm font-semibold px-4 py-2 rounded-xl transition-colors ${tones[tone]}`}
    >
      <Icon className="w-4 h-4" /> {children}
    </button>
  );
}

function PaymentModal({ order, onClose }: { order: Order; onClose: () => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [card, setCard] = useState({ number: '', name: '', exp: '', cvc: '' });

  const pay = async () => {
    setBusy(true);
    setError(null);
    const ref = 'IYZ-' + Math.random().toString(36).slice(2, 10).toUpperCase();
    const { error: err } = await supabase
      .from('orders')
      .update({ status: 'paid_in_escrow', payment_ref_id: ref })
      .eq('id', order.id);
    setBusy(false);
    if (err) setError('Ödeme kaydedilemedi: ' + err.message);
    else onClose();
  };

  return (
    <Modal title="Güvenli Havuz Ödemesi (Escrow)" onClose={onClose}>
      <form onSubmit={(e) => { e.preventDefault(); void pay(); }}>
        <div className="bg-brand-50 border border-brand-100 rounded-xl px-4 py-3 mb-4 text-sm">
          <div className="flex justify-between text-gray-600">
            <span>Ödenecek tutar</span>
            <span className="font-bold text-brand-700 text-base">{formatTL(order.grand_total)}</span>
          </div>
          <p className="text-xs text-gray-500 mt-1">
            Tutar, teslim onayına kadar bloke edilir. (Demo ortamı — gerçek tahsilat yapılmaz.)
          </p>
        </div>
        <div className="space-y-3">
          <Field label="Kart Numarası">
            <input required className={inputCls} value={card.number} onChange={(e) => setCard({ ...card, number: e.target.value })} placeholder="•••• •••• •••• ••••" />
          </Field>
          <Field label="Kart Üzerindeki İsim">
            <input required className={inputCls} value={card.name} onChange={(e) => setCard({ ...card, name: e.target.value })} placeholder="AD SOYAD" />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Son Kullanma">
              <input required className={inputCls} value={card.exp} onChange={(e) => setCard({ ...card, exp: e.target.value })} placeholder="AA/YY" />
            </Field>
            <Field label="CVC">
              <input required className={inputCls} value={card.cvc} onChange={(e) => setCard({ ...card, cvc: e.target.value })} placeholder="•••" />
            </Field>
          </div>
          {error && <p className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">{error}</p>}
          <SubmitBtn busy={busy} label="Ödemeyi Havuza Yatır" />
        </div>
      </form>
    </Modal>
  );
}
