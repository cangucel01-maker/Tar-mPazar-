export type UserRole = 'farmer' | 'buyer' | 'driver' | 'admin';
export type ListingStatus = 'active' | 'reserved' | 'sold' | 'cancelled';
export type OrderStatus =
  | 'pending_approval'
  | 'awaiting_payment'
  | 'paid_in_escrow'
  | 'in_transit'
  | 'delivered'
  | 'completed'
  | 'disputed';

export interface Profile {
  id: string;
  role: UserRole;
  full_name: string;
  company_name: string | null;
  phone: string;
  city: string;
  district: string | null;
  trust_score: number;
  total_trades: number;
  is_verified: boolean;
}

export interface PublicProfile {
  id: string;
  role: UserRole;
  full_name: string;
  company_name: string | null;
  city: string;
  district: string | null;
  trust_score: number;
  total_trades: number;
  is_verified: boolean;
}

export interface Listing {
  id: string;
  farmer_id: string;
  product_type: string;
  variety: string | null;
  caliber: string | null;
  total_kg: number;
  min_order_kg: number;
  price_per_kg: number;
  location_city: string;
  location_district: string;
  video_url: string;
  ai_quality_verified: boolean;
  ai_quality_notes: string | null;
  status: ListingStatus;
  created_at: string;
  farmer?: PublicProfile | null;
}

export interface Order {
  id: string;
  listing_id: string;
  buyer_id: string;
  farmer_id: string;
  quantity_kg: number;
  unit_price: number;
  product_total: number;
  freight_fee: number;
  platform_fee: number;
  grand_total: number;
  delivery_address: string;
  delivery_city: string;
  status: OrderStatus;
  payment_ref_id: string | null;
  created_at: string;
  listing?: Listing | null;
  farmer?: PublicProfile | null;
  buyer?: PublicProfile | null;
}

export interface Shipment {
  id: string;
  order_id: string;
  driver_id: string | null;
  vehicle_plate: string | null;
  loading_photo_url: string | null;
  logger_photo_url: string | null;
  logger_active_verified: boolean;
  seal_photo_loading_url: string | null;
  seal_number_loading: string | null;
  seal_photo_delivery_url: string | null;
  seal_number_delivery: string | null;
  seal_match_verified: boolean | null;
  target_temp_min: number;
  target_temp_max: number;
  current_lat: number | null;
  current_lng: number | null;
  departed_at: string | null;
  delivered_at: string | null;
  created_at: string;
  order?: Order | null;
  driver?: PublicProfile | null;
}

export interface TempLog {
  id: number;
  shipment_id: string;
  temperature: number;
  humidity: number | null;
  is_alert: boolean;
  lat: number | null;
  lng: number | null;
  recorded_at: string;
}

export const ORDER_STATUS_LABELS: Record<OrderStatus, string> = {
  pending_approval: 'Onay Bekleniyor',
  awaiting_payment: 'Ödeme Bekleniyor',
  paid_in_escrow: 'Havuzda (Escrow)',
  in_transit: 'Yolda',
  delivered: 'Teslim Edildi',
  completed: 'Tamamlandı',
  disputed: 'İtirazlı',
};

export const STATUS_COLORS: Record<OrderStatus, string> = {
  pending_approval: 'bg-amber-100 text-amber-800 border-amber-200',
  awaiting_payment: 'bg-orange-100 text-orange-800 border-orange-200',
  paid_in_escrow: 'bg-sky-100 text-sky-800 border-sky-200',
  in_transit: 'bg-blue-100 text-blue-800 border-blue-200',
  delivered: 'bg-violet-50 text-violet-700 border-violet-200',
  completed: 'bg-green-100 text-green-800 border-green-200',
  disputed: 'bg-red-100 text-red-800 border-red-200',
};

export const formatTL = (value: number | string) =>
  new Intl.NumberFormat('tr-TR', { style: 'currency', currency: 'TRY', maximumFractionDigits: 2 }).format(Number(value));

export const formatKg = (value: number | string) =>
  `${new Intl.NumberFormat('tr-TR').format(Number(value))} kg`;
