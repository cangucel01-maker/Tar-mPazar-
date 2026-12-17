import { useState } from 'react';
import type { FormEvent } from 'react';
import { Sprout, Truck, ShoppingBasket, ShieldCheck, Loader2, Citrus } from 'lucide-react';
import { useAuth } from '@/lib/auth';
import type { UserRole } from '@/lib/types';

const ROLE_OPTIONS: { value: UserRole; label: string; desc: string; icon: typeof Sprout }[] = [
  { value: 'farmer', label: 'Çiftçi / Üretici', desc: 'Ürünlerimi listelerim, teklifleri onaylarım', icon: Sprout },
  { value: 'buyer', label: 'Alıcı / Toptancı', desc: 'Ürün ararım, havuza para yatırırım', icon: ShoppingBasket },
  { value: 'driver', label: 'Şoför / Nakliyeci', desc: 'Yük alırım, mühür ve sıcaklık kaydı tutarım', icon: Truck },
];

export default function AuthScreen() {
  const { signIn, signUp } = useAuth();
  const [mode, setMode] = useState<'signin' | 'signup'>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<UserRole>('buyer');
  const [fullName, setFullName] = useState('');
  const [companyName, setCompanyName] = useState('');
  const [phone, setPhone] = useState('');
  const [city, setCity] = useState('');
  const [district, setDistrict] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      if (mode === 'signin') {
        const { error: err } = await signIn(email.trim(), password);
        if (err) setError(err);
      } else {
        if (!fullName.trim() || !phone.trim() || !city.trim()) {
          setError('Lütfen zorunlu alanları doldurun (Ad Soyad, Telefon, İl).');
          return;
        }
        const { error: err } = await signUp({
          email: email.trim(),
          password,
          role,
          fullName: fullName.trim(),
          companyName: companyName.trim(),
          phone: phone.trim(),
          city: city.trim(),
          district: district.trim(),
        });
        if (err) setError(err);
      }
    } finally {
      setBusy(false);
    }
  };

  const fillDemo = (demoEmail: string) => {
    setMode('signin');
    setEmail(demoEmail);
    setPassword('demo1234');
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-brand-900 via-brand-800 to-brand-950 flex items-center justify-center p-4">
      <div className="w-full max-w-md">
        <div className="text-center mb-8">
          <div className="inline-flex items-center justify-center w-16 h-16 rounded-2xl bg-citrus-300 text-brand-900 mb-4 shadow-lg">
            <Citrus className="w-9 h-9" />
          </div>
          <h1 className="text-3xl font-bold text-white tracking-tight">TarımPazar</h1>
          <p className="text-brand-200 mt-2 text-sm">
            Güvenli havuz ödemeli narenciye alım-satım platformu
          </p>
        </div>

        <div className="bg-white rounded-2xl shadow-2xl p-6 sm:p-8">
          <div className="flex gap-1 p-1 bg-gray-100 rounded-xl mb-6">
            {(['signin', 'signup'] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => { setMode(m); setError(null); }}
                className={`flex-1 py-2 rounded-lg text-sm font-semibold transition-all ${
                  mode === m ? 'bg-white shadow text-brand-700' : 'text-gray-500 hover:text-gray-700'
                }`}
              >
                {m === 'signin' ? 'Giriş Yap' : 'Kayıt Ol'}
              </button>
            ))}
          </div>

          <form onSubmit={submit} className="space-y-4">
            {mode === 'signup' && (
              <>
                <div className="grid grid-cols-3 gap-2">
                  {ROLE_OPTIONS.map(({ value, label, icon: Icon }) => (
                    <button
                      key={value}
                      type="button"
                      onClick={() => setRole(value)}
                      className={`flex flex-col items-center gap-1.5 p-3 rounded-xl border-2 text-xs font-medium transition-all ${
                        role === value
                          ? 'border-brand-500 bg-brand-50 text-brand-700'
                          : 'border-gray-200 text-gray-500 hover:border-gray-300'
                      }`}
                    >
                      <Icon className="w-5 h-5" />
                      {label.split(' ')[0]}
                    </button>
                  ))}
                </div>
                <Field label="Ad Soyad *">
                  <input className={inputCls} value={fullName} onChange={(e) => setFullName(e.target.value)} placeholder="Ahmet Çelik" />
                </Field>
                <div className="grid grid-cols-2 gap-3">
                  <Field label="Firma (opsiyonel)">
                    <input className={inputCls} value={companyName} onChange={(e) => setCompanyName(e.target.value)} placeholder="Çelik Tarım Ltd." />
                  </Field>
                  <Field label="Telefon *">
                    <input className={inputCls} value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="0532 000 00 00" />
                  </Field>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <Field label="İl *">
                    <input className={inputCls} value={city} onChange={(e) => setCity(e.target.value)} placeholder="Mersin" />
                  </Field>
                  <Field label="İlçe">
                    <input className={inputCls} value={district} onChange={(e) => setDistrict(e.target.value)} placeholder="Tarsus" />
                  </Field>
                </div>
              </>
            )}

            <Field label="E-posta">
              <input type="email" required className={inputCls} value={email} onChange={(e) => setEmail(e.target.value)} placeholder="ornek@mail.com" />
            </Field>
            <Field label="Şifre">
              <input type="password" required minLength={6} className={inputCls} value={password} onChange={(e) => setPassword(e.target.value)} placeholder="••••••••" />
            </Field>

            {error && (
              <div className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={busy}
              className="w-full flex items-center justify-center gap-2 bg-brand-600 hover:bg-brand-700 disabled:opacity-60 text-white font-semibold py-2.5 rounded-xl transition-colors"
            >
              {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <ShieldCheck className="w-4 h-4" />}
              {mode === 'signin' ? 'Giriş Yap' : 'Hesap Oluştur'}
            </button>
          </form>

          <div className="mt-6 pt-5 border-t border-gray-100">
            <p className="text-xs text-gray-400 mb-2 text-center">Demo hesapları (şifre: demo1234)</p>
            <div className="grid grid-cols-3 gap-2">
              <DemoBtn label="Çiftçi" email="ciftci@demo.com" onClick={fillDemo} />
              <DemoBtn label="Alıcı" email="alici@demo.com" onClick={fillDemo} />
              <DemoBtn label="Şoför" email="sofor@demo.com" onClick={fillDemo} />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

const inputCls =
  'w-full px-3 py-2 rounded-lg border border-gray-300 focus:ring-2 focus:ring-brand-500 focus:border-brand-500 outline-none text-sm transition-shadow';

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="block text-xs font-medium text-gray-600 mb-1">{label}</span>
      {children}
    </label>
  );
}

function DemoBtn({ label, email, onClick }: { label: string; email: string; onClick: (e: string) => void }) {
  return (
    <button
      type="button"
      onClick={() => onClick(email)}
      className="text-xs font-medium py-2 rounded-lg bg-gray-100 hover:bg-brand-50 hover:text-brand-700 text-gray-600 transition-colors"
    >
      {label}
    </button>
  );
}
