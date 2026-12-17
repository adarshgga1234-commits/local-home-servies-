import { useEffect, useState, type FormEvent } from 'react';
import QRCode from 'qrcode';
import {
  CheckCircle2,
  CreditCard,
  Landmark,
  QrCode,
  ShieldCheck,
  Smartphone,
  Wallet,
  X,
} from 'lucide-react';
import type { PaymentMethod } from '../types';
import {
  isValidCardExpiry,
  isValidCardNumber,
  isValidCvv,
  isValidUpiId,
} from '../utils/validation';

interface PaymentOrderResponse {
  orderId: string;
  amount: number;
  currency: string;
  razorpayEnabled: boolean;
  razorpayKeyId: string | null;
  razorpayOrderId: string | null;
  upiVpa: string;
  upiUri: string;
}

export interface PaymentSuccessResult {
  paymentMethod: PaymentMethod;
  paymentRef: string;
  paidAt: string;
}

interface PaymentModalProps {
  open: boolean;
  initialTab?: 'upi' | 'card' | 'netbanking' | 'wallet';
  amount: number;
  serviceTitle: string;
  customerName: string;
  customerPhone: string;
  bookingId?: string;
  onClose: () => void;
  onPaymentSuccess: (result: PaymentSuccessResult) => Promise<void> | void;
}

const NETBANKING_BANKS = [
  'State Bank of India (SBI)',
  'HDFC Bank',
  'ICICI Bank',
  'Axis Bank',
  'Kotak Mahindra Bank',
  'Punjab National Bank',
];

const DIGITAL_WALLETS = [
  'Paytm Wallet',
  'PhonePe Wallet',
  'Amazon Pay Balance',
  'MobiKwik Wallet',
];

export function PaymentModal({
  open,
  initialTab = 'upi',
  amount,
  serviceTitle,
  customerName,
  customerPhone,
  bookingId,
  onClose,
  onPaymentSuccess,
}: PaymentModalProps) {
  const [tab, setTab] = useState<'upi' | 'card' | 'netbanking' | 'wallet'>(initialTab);
  const [order, setOrder] = useState<PaymentOrderResponse | null>(null);
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [loadingOrder, setLoadingOrder] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [error, setError] = useState('');

  // UPI fields
  const [upiMode, setUpiMode] = useState<'qr' | 'vpa'>('qr');
  const [upiId, setUpiId] = useState('');

  // Card fields
  const [cardNumber, setCardNumber] = useState('');
  const [cardExpiry, setCardExpiry] = useState('');
  const [cardCvv, setCardCvv] = useState('');
  const [cardName, setCardName] = useState(customerName);

  // Netbanking & Wallet
  const [bankName, setBankName] = useState(NETBANKING_BANKS[0]);
  const [walletName, setWalletName] = useState(DIGITAL_WALLETS[0]);

  useEffect(() => {
    if (open) {
      setTab(initialTab);
    }
  }, [open, initialTab]);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setError('');
    setCardName(customerName);
    setLoadingOrder(true);

    fetch('/api/payments/create-order', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        amount,
        serviceTitle,
        customerName,
        customerPhone,
        bookingId,
      }),
    })
      .then(async (resp) => {
        const json = await resp.json();
        if (!resp.ok) throw new Error(json.error || 'Could not initialize payment order');
        return json as PaymentOrderResponse;
      })
      .then(async (createdOrder) => {
        if (cancelled) return;
        setOrder(createdOrder);
        if (createdOrder.upiUri) {
          const dataUrl = await QRCode.toDataURL(createdOrder.upiUri, {
            width: 220,
            margin: 1,
            color: { dark: '#0f172a', light: '#ffffff' },
          });
          if (!cancelled) setQrDataUrl(dataUrl);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Unable to start payment session');
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingOrder(false);
      });

    return () => {
      cancelled = true;
    };
  }, [open, amount, serviceTitle, customerName, customerPhone, bookingId]);

  if (!open) return null;

  const formatCardInput = (raw: string) => {
    const digits = raw.replace(/\D/g, '').slice(0, 16);
    return digits.replace(/(.{4})/g, '$1 ').trim();
  };

  const formatExpiryInput = (raw: string) => {
    const digits = raw.replace(/\D/g, '').slice(0, 4);
    if (digits.length >= 3) return `${digits.slice(0, 2)}/${digits.slice(2)}`;
    return digits;
  };

  const completeVerification = async (payload: Record<string, unknown>) => {
    if (!order) return;
    setVerifying(true);
    setError('');
    try {
      const resp = await fetch('/api/payments/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          orderId: order.orderId,
          bookingId,
          ...payload,
        }),
      });
      const json = await resp.json();
      if (!resp.ok) throw new Error(json.error || 'Payment verification failed');
      await onPaymentSuccess({
        paymentMethod: json.paymentMethod as PaymentMethod,
        paymentRef: json.paymentRef as string,
        paidAt: json.paidAt as string,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Payment could not be verified');
    } finally {
      setVerifying(false);
    }
  };

  const handleUpiSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (upiMode === 'vpa' && !isValidUpiId(upiId)) {
      setError('Enter a valid UPI ID such as yourname@okicici or 9876543210@ybl.');
      return;
    }
    await completeVerification({
      method: 'online_upi',
      qrConfirmed: upiMode === 'qr',
      upiId: upiMode === 'vpa' ? upiId.trim() : undefined,
    });
  };

  const handleCardSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!isValidCardNumber(cardNumber)) {
      setError('Enter a valid 16-digit debit or credit card number.');
      return;
    }
    if (!isValidCardExpiry(cardExpiry)) {
      setError('Enter a valid card expiry in MM/YY format.');
      return;
    }
    if (!isValidCvv(cardCvv)) {
      setError('Enter a valid 3 or 4 digit CVV.');
      return;
    }
    if (!cardName.trim()) {
      setError('Enter cardholder name.');
      return;
    }
    await completeVerification({
      method: 'online_card',
      cardNumber,
      cardExpiry,
      cardCvv,
    });
  };

  const handleNetBankingSubmit = async (e: FormEvent) => {
    e.preventDefault();
    await completeVerification({
      method: 'online_netbanking',
      bankName,
    });
  };

  const handleWalletSubmit = async (e: FormEvent) => {
    e.preventDefault();
    await completeVerification({
      method: 'online_wallet',
      walletName,
    });
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="payment-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-xs p-4 overflow-y-auto"
    >
      <div className="w-full max-w-lg rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="px-6 py-4 bg-slate-900 dark:bg-slate-950 text-white flex items-center justify-between gap-4">
          <div>
            <p className="text-xs text-slate-300 flex items-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" aria-hidden="true" />
              <span>Service Company Secure Checkout</span>
            </p>
            <h2 id="payment-modal-title" className="font-display text-lg font-bold mt-0.5">
              Pay ₹{amount} · {serviceTitle}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close payment window"
            className="p-2 rounded-lg hover:bg-white/10 text-slate-300 hover:text-white"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Method Tabs */}
        <div className="px-6 pt-4">
          <div className="grid grid-cols-4 gap-1.5 p-1 rounded-xl bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
            <button
              type="button"
              onClick={() => {
                setTab('upi');
                setError('');
              }}
              className={`min-h-[40px] px-2 py-2 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1 transition-colors ${
                tab === 'upi'
                  ? 'bg-white dark:bg-slate-800 text-blue-700 dark:text-blue-400 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              <QrCode className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>UPI</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setTab('card');
                setError('');
              }}
              className={`min-h-[40px] px-2 py-2 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1 transition-colors ${
                tab === 'card'
                  ? 'bg-white dark:bg-slate-800 text-blue-700 dark:text-blue-400 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              <CreditCard className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>Card</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setTab('wallet');
                setError('');
              }}
              className={`min-h-[40px] px-2 py-2 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1 transition-colors ${
                tab === 'wallet'
                  ? 'bg-white dark:bg-slate-800 text-blue-700 dark:text-blue-400 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              <Wallet className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>Wallet</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setTab('netbanking');
                setError('');
              }}
              className={`min-h-[40px] px-2 py-2 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1 transition-colors ${
                tab === 'netbanking'
                  ? 'bg-white dark:bg-slate-800 text-blue-700 dark:text-blue-400 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              <Landmark className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>Bank</span>
            </button>
          </div>
        </div>

        <div className="p-6 space-y-4">
          {error && (
            <div
              role="alert"
              className="p-3 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-xs text-red-700 dark:text-red-300"
            >
              {error}
            </div>
          )}

          {loadingOrder ? (
            <div className="py-10 text-center text-sm text-slate-600 dark:text-slate-400">
              Creating encrypted payment order...
            </div>
          ) : tab === 'upi' ? (
            <form onSubmit={handleUpiSubmit} className="space-y-4">
              <div className="flex gap-2 text-xs">
                <button
                  type="button"
                  onClick={() => setUpiMode('qr')}
                  className={`flex-1 min-h-[38px] px-3 py-2 rounded-xl border font-semibold ${
                    upiMode === 'qr'
                      ? 'border-blue-600 bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300'
                      : 'border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-400'
                  }`}
                >
                  Scan UPI QR Code
                </button>
                <button
                  type="button"
                  onClick={() => setUpiMode('vpa')}
                  className={`flex-1 min-h-[38px] px-3 py-2 rounded-xl border font-semibold ${
                    upiMode === 'vpa'
                      ? 'border-blue-600 bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300'
                      : 'border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-400'
                  }`}
                >
                  Pay via UPI ID
                </button>
              </div>

              {upiMode === 'qr' ? (
                <div className="rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-4 flex flex-col items-center text-center space-y-3">
                  {qrDataUrl && (
                    <img
                      src={qrDataUrl}
                      alt={`UPI QR code to pay Rs ${amount}`}
                      className="w-44 h-44 rounded-xl border border-slate-200 bg-white p-2"
                    />
                  )}
                  <div className="space-y-1">
                    <p className="text-xs font-semibold text-slate-900 dark:text-white">
                      Scan with GPay, PhonePe, Paytm or BHIM
                    </p>
                    <p className="text-xs font-mono text-slate-500 dark:text-slate-400">
                      UPI ID: {order?.upiVpa || 'servicecompany@upi'} · Order: {order?.orderId}
                    </p>
                  </div>
                  {order?.upiUri && (
                    <a
                      href={order.upiUri}
                      className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-700 dark:text-blue-400 hover:underline"
                    >
                      <Smartphone className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Open installed UPI app</span>
                    </a>
                  )}
                </div>
              ) : (
                <div className="space-y-1.5">
                  <label htmlFor="pay-upi-id" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Enter UPI ID (VPA) *
                  </label>
                  <input
                    id="pay-upi-id"
                    type="text"
                    value={upiId}
                    onChange={(e) => setUpiId(e.target.value)}
                    placeholder="yourname@okicici or 9876543210@ybl"
                    className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm font-mono"
                  />
                </div>
              )}

              <button
                type="submit"
                disabled={verifying || !order}
                className="w-full min-h-[48px] px-5 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-sm inline-flex items-center justify-center gap-2 disabled:opacity-60"
              >
                <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                <span>
                  {verifying
                    ? 'Verifying Payment...'
                    : upiMode === 'qr'
                    ? `Confirm UPI Payment of ₹${amount}`
                    : `Verify & Pay ₹${amount} via UPI`}
                </span>
              </button>
            </form>
          ) : tab === 'card' ? (
            <form onSubmit={handleCardSubmit} className="space-y-4">
              <div className="space-y-1.5">
                <label htmlFor="pay-card-num" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Card Number *
                </label>
                <input
                  id="pay-card-num"
                  type="text"
                  inputMode="numeric"
                  value={cardNumber}
                  onChange={(e) => setCardNumber(formatCardInput(e.target.value))}
                  placeholder="4111 1111 1111 1111"
                  className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm font-mono"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label htmlFor="pay-card-exp" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Expiry (MM/YY) *
                  </label>
                  <input
                    id="pay-card-exp"
                    type="text"
                    inputMode="numeric"
                    value={cardExpiry}
                    onChange={(e) => setCardExpiry(formatExpiryInput(e.target.value))}
                    placeholder="12/28"
                    maxLength={5}
                    className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm font-mono"
                  />
                </div>
                <div className="space-y-1.5">
                  <label htmlFor="pay-card-cvv" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    CVV *
                  </label>
                  <input
                    id="pay-card-cvv"
                    type="password"
                    inputMode="numeric"
                    value={cardCvv}
                    onChange={(e) => setCardCvv(e.target.value.replace(/\D/g, '').slice(0, 4))}
                    placeholder="123"
                    maxLength={4}
                    className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm font-mono"
                  />
                </div>
              </div>
              <div className="space-y-1.5">
                <label htmlFor="pay-card-name" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Name on Card *
                </label>
                <input
                  id="pay-card-name"
                  type="text"
                  value={cardName}
                  onChange={(e) => setCardName(e.target.value)}
                  placeholder="Cardholder full name"
                  className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm"
                />
              </div>

              <button
                type="submit"
                disabled={verifying || !order}
                className="w-full min-h-[48px] px-5 py-3 rounded-xl bg-blue-700 hover:bg-blue-800 text-white font-semibold text-sm disabled:opacity-60"
              >
                {verifying ? 'Authorizing Card...' : `Pay ₹${amount} Securely`}
              </button>
            </form>
          ) : tab === 'wallet' ? (
            <form onSubmit={handleWalletSubmit} className="space-y-4">
              <fieldset className="space-y-2">
                <legend className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Select Digital Wallet *
                </legend>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {DIGITAL_WALLETS.map((w) => (
                    <label
                      key={w}
                      className={`p-3 rounded-xl border cursor-pointer text-xs font-semibold flex items-center gap-2.5 ${
                        walletName === w
                          ? 'border-blue-600 bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300'
                          : 'border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300'
                      }`}
                    >
                      <input
                        type="radio"
                        name="wallet-choice"
                        checked={walletName === w}
                        onChange={() => setWalletName(w)}
                        className="accent-blue-700"
                      />
                      <span>{w}</span>
                    </label>
                  ))}
                </div>
              </fieldset>
              <button
                type="submit"
                disabled={verifying || !order}
                className="w-full min-h-[48px] px-5 py-3 rounded-xl bg-blue-700 hover:bg-blue-800 text-white font-semibold text-sm disabled:opacity-60"
              >
                {verifying ? 'Verifying Wallet...' : `Pay ₹${amount} via ${walletName}`}
              </button>
            </form>
          ) : (
            <form onSubmit={handleNetBankingSubmit} className="space-y-4">
              <div className="space-y-1.5">
                <label htmlFor="pay-bank" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Select Your Bank *
                </label>
                <select
                  id="pay-bank"
                  value={bankName}
                  onChange={(e) => setBankName(e.target.value)}
                  className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm"
                >
                  {NETBANKING_BANKS.map((bank) => (
                    <option key={bank} value={bank}>
                      {bank}
                    </option>
                  ))}
                </select>
              </div>
              <button
                type="submit"
                disabled={verifying || !order}
                className="w-full min-h-[48px] px-5 py-3 rounded-xl bg-blue-700 hover:bg-blue-800 text-white font-semibold text-sm disabled:opacity-60"
              >
                {verifying ? 'Verifying NetBanking...' : `Pay ₹${amount} via ${bankName.split(' ')[0]}`}
              </button>
            </form>
          )}

          <p className="text-[11px] text-slate-500 dark:text-slate-400 text-center">
            Order ID: <span className="font-mono">{order?.orderId || '...'}</span> · Encrypted server-verified checkout
          </p>
        </div>
      </div>
    </div>
  );
}
