import { useState } from 'react';
import { useApp } from '../context/AppContext';
import { withAppBase } from '../utils/routes';

/**
 * Single-viewport landing page for logged-out visitors with Login, Sign up,
 * and Become a Provider call-to-action buttons.
 */
export function LandingPage() {
  const { selectedCity, openAuthModal, navigate } = useApp();
  const [imageReady, setImageReady] = useState(false);

  return (
    <section
      aria-label="Welcome to Service Company"
      className="relative flex-1 min-h-0 w-full flex items-center justify-center overflow-hidden bg-slate-900"
    >
      <img
        src={withAppBase('/src/assets/images/hero_service_worker_1797464098308.jpg')}
        alt="Service Company uniformed technician wearing a protective mask and holding a Service Company tool bag"
        loading="eager"
        decoding="async"
        referrerPolicy="no-referrer"
        onLoad={() => setImageReady(true)}
        onError={() => setImageReady(false)}
        className={`absolute inset-0 w-full h-full object-cover object-[50%_22%] transition-opacity duration-300 motion-reduce:transition-none ${
          imageReady ? 'opacity-100' : 'opacity-0'
        }`}
      />

      <div
        aria-hidden="true"
        className="absolute inset-0 bg-gradient-to-b from-slate-950/75 via-slate-950/60 to-slate-950/85"
      />

      <div className="relative z-10 w-full max-w-4xl mx-auto px-5 sm:px-8 text-center space-y-6">
        <div className="space-y-4">
          <h1 className="font-display text-4xl sm:text-5xl lg:text-6xl font-extrabold tracking-tight text-white text-balance leading-[1.1]">
            Home Services on Demand
          </h1>
          <p className="text-base sm:text-lg lg:text-xl text-slate-200 max-w-xl mx-auto leading-relaxed">
            Trusted home professionals at your doorstep in {selectedCity} for repairs, cleaning, salon, and personal care.
          </p>
        </div>

        <div className="flex flex-col sm:flex-row flex-wrap items-center justify-center gap-3.5 pt-2">
          <button
            type="button"
            onClick={() => openAuthModal('login')}
            className="w-full sm:w-auto min-w-[160px] min-h-[52px] px-7 py-3.5 rounded-xl border-2 border-white/85 bg-white/10 hover:bg-white/20 backdrop-blur-xs text-white text-base font-semibold transition-colors cursor-pointer whitespace-nowrap"
          >
            Login
          </button>
          <button
            type="button"
            onClick={() => openAuthModal('signup')}
            className="w-full sm:w-auto min-w-[160px] min-h-[52px] px-7 py-3.5 rounded-xl bg-blue-700 hover:bg-blue-600 text-white text-base font-semibold shadow-lg transition-colors cursor-pointer whitespace-nowrap"
          >
            Sign up
          </button>
          <button
            type="button"
            onClick={() => navigate('/become-provider')}
            className="w-full sm:w-auto min-w-[180px] min-h-[52px] px-7 py-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-base font-semibold shadow-lg transition-colors cursor-pointer whitespace-nowrap"
          >
            Become a Provider
          </button>
        </div>
      </div>
    </section>
  );
}
