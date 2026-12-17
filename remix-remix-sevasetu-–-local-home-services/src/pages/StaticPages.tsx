import { useState, type FormEvent } from 'react';
import { CheckCircle2, Globe, Mail, MapPin, Phone, SearchCheck } from 'lucide-react';
import { useApp } from '../context/AppContext';

export function AboutPage() {
  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-12 space-y-8">
      <div className="space-y-3">
        <h1 className="font-display text-3xl sm:text-4xl font-bold text-slate-900 dark:text-white">
          About Service Company
        </h1>
        <p className="text-base text-slate-600 dark:text-slate-300 leading-relaxed">
          Service Company connects homeowners and families across India with skilled, background-verified local plumbers, electricians, AC technicians, home cleaners, painters, and carpenters.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-2">
          <h2 className="font-display font-bold text-lg text-slate-900 dark:text-white">
            Verified Professionals
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-300">
            Every technician completes identity screening and skill checks and stays Pending until reviewed by our city operations team.
          </p>
        </div>
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-2">
          <h2 className="font-display font-bold text-lg text-slate-900 dark:text-white">
            Transparent Pricing
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-300">
            Inspection visit charges and fixed service packages are shown upfront with zero surprise surcharges.
          </p>
        </div>
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-2">
          <h2 className="font-display font-bold text-lg text-slate-900 dark:text-white">
            Real WhatsApp Updates
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-300">
            Customers, technicians, and city admins receive instant WhatsApp/SMS notifications at every booking milestone.
          </p>
        </div>
      </div>
    </div>
  );
}

export function ContactPage() {
  const { pushToast } = useApp();
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [message, setMessage] = useState('');
  const [sent, setSent] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    try {
      const resp = await fetch('/api/contact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, phone, email, message }),
      });
      const json = await resp.json();
      if (!resp.ok) throw new Error(json.error || 'Could not send message');
      setSent(true);
      setName('');
      setPhone('');
      setEmail('');
      setMessage('');
      pushToast('success', 'Message received! Our city support team will call you shortly.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to send message');
    }
  };

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-12 grid grid-cols-1 md:grid-cols-2 gap-8">
      <div className="space-y-5">
        <h1 className="font-display text-3xl font-bold text-slate-900 dark:text-white">
          Contact City Support
        </h1>
        <p className="text-sm sm:text-base text-slate-600 dark:text-slate-300">
          Questions about a booking, provider onboarding, or bulk society maintenance? Reach our Service Company support desk.
        </p>
        <div className="space-y-3 text-sm text-slate-700 dark:text-slate-300 pt-2">
          <p className="flex items-center gap-2.5">
            <Phone className="w-4 h-4 text-blue-700" aria-hidden="true" />
            <span className="font-mono">+91 98260-00000</span>
          </p>
          <p className="flex items-center gap-2.5">
            <Mail className="w-4 h-4 text-blue-700" aria-hidden="true" />
            <span>support@servicecompany.in</span>
          </p>
          <p className="flex items-center gap-2.5">
            <MapPin className="w-4 h-4 text-blue-700" aria-hidden="true" />
            <span>Service Company Support Hub, India</span>
          </p>
        </div>
      </div>

      <form
        onSubmit={handleSubmit}
        className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-4"
      >
        {sent && (
          <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900 text-xs sm:text-sm text-emerald-700 dark:text-emerald-300 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>Thank you! Your inquiry has been logged.</span>
          </div>
        )}
        {error && (
          <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-xs sm:text-sm text-red-700 dark:text-red-300">
            {error}
          </div>
        )}
        <div className="space-y-1.5">
          <label htmlFor="c-name" className="block text-xs font-semibold">Full Name</label>
          <input
            id="c-name"
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm"
          />
        </div>
        <div className="space-y-1.5">
          <label htmlFor="c-phone" className="block text-xs font-semibold">10-Digit Mobile</label>
          <input
            id="c-phone"
            type="tel"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm font-mono"
          />
        </div>
        <div className="space-y-1.5">
          <label htmlFor="c-email" className="block text-xs font-semibold">Email (optional)</label>
          <input
            id="c-email"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm"
          />
        </div>
        <div className="space-y-1.5">
          <label htmlFor="c-msg" className="block text-xs font-semibold">Message</label>
          <textarea
            id="c-msg"
            rows={3}
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            className="w-full p-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm"
          />
        </div>
        <button
          type="submit"
          className="w-full min-h-[44px] px-5 py-2.5 rounded-xl bg-blue-700 text-white text-sm font-semibold"
        >
          Send Message
        </button>
      </form>
    </div>
  );
}

export function PrivacyPage() {
  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-12 space-y-5">
      <h1 className="font-display text-3xl font-bold text-slate-900 dark:text-white">
        Privacy Policy
      </h1>
      <p className="text-sm sm:text-base text-slate-600 dark:text-slate-300 leading-relaxed">
        Service Company collects your name, verified mobile number, email, and structured service addresses strictly to schedule home and personal care appointments, match you with nearby verified professionals, and dispatch booking status updates.
      </p>
      <p className="text-sm sm:text-base text-slate-600 dark:text-slate-300 leading-relaxed">
        When you save an address, pin a spot on the map, or use current location detection, Service Company stores your latitude and longitude coordinates alongside state, city, and pincode details only to accurately route your assigned professional and calculate nearby availability. Pincode verification uses the India Post lookup service and OpenStreetMap geocoding without sharing your phone number or name.
      </p>
      <p className="text-sm sm:text-base text-slate-600 dark:text-slate-300 leading-relaxed">
        Live arrival tracking activates solely when a Service Provider explicitly consents to share their location while a booking status is &ldquo;On the Way&rdquo; or active. Live location sharing stops automatically as soon as the job is marked completed or cancelled, and continuous historical location trails are never retained.
      </p>
      <p className="text-sm sm:text-base text-slate-600 dark:text-slate-300 leading-relaxed">
        For Service Provider verification, we collect only the last 4 digits of your Aadhaar number (stored masked as XXXX XXXX 1234), front/back card images, and a live selfie with your explicit consent. We never store full Aadhaar numbers in plain text. Verification images are encrypted at rest and accessible solely to authorized platform administrators for internal trust screening.
      </p>
      <p className="text-sm sm:text-base text-slate-600 dark:text-slate-300 leading-relaxed">
        Personal details, saved addresses, and provider verification documents are isolated in role-protected records and are never sold or shared with third-party advertisers.
      </p>
    </div>
  );
}

export function TermsPage() {
  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-12 space-y-5">
      <h1 className="font-display text-3xl font-bold text-slate-900 dark:text-white">
        Terms of Service
      </h1>
      <p className="text-sm sm:text-base text-slate-600 dark:text-slate-300 leading-relaxed">
        All bookings placed on Service Company include transparent base visit or package charges. Spare parts or additional custom work beyond the selected package require customer approval before execution.
      </p>
      <p className="text-sm sm:text-base text-slate-600 dark:text-slate-300 leading-relaxed">
        Service professionals must maintain accurate availability, valid identification, and professional conduct. Service Company reserves the right to suspend or block accounts that violate quality or safety standards.
      </p>
    </div>
  );
}

export function SeoGuidePage() {
  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-12 space-y-8">
      <div className="space-y-2">
        <h1 className="font-display text-3xl font-bold text-slate-900 dark:text-white">
          Google Listing, Custom Domain & Notifications Setup Guide
        </h1>
        <p className="text-sm sm:text-base text-slate-600 dark:text-slate-300">
          Follow these steps to take your city home services website live on Google Search and Google Maps.
        </p>
      </div>

      <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-3">
        <h2 className="font-display text-lg font-bold flex items-center gap-2">
          <Globe className="w-5 h-5 text-blue-700" aria-hidden="true" />
          <span>01. Connect Your Custom Domain</span>
        </h2>
        <ol className="list-decimal list-inside space-y-2 text-sm text-slate-600 dark:text-slate-300">
          <li>Purchase your domain (e.g. servicecompany.in) from Google Domains, Namecheap, or GoDaddy.</li>
          <li>In Vercel or Firebase Hosting, open Project Settings → Domains and add your custom domain.</li>
          <li>Copy the provided A record (IPv4) and CNAME (`www`) into your domain registrar’s DNS panel.</li>
          <li>Wait 10–30 minutes for automatic HTTPS SSL provisioning, then add the domain to Firebase Auth → Authorized Domains.</li>
        </ol>
      </section>

      <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-3">
        <h2 className="font-display text-lg font-bold flex items-center gap-2">
          <SearchCheck className="w-5 h-5 text-blue-700" aria-hidden="true" />
          <span>02. Add to Google Search Console</span>
        </h2>
        <ol className="list-decimal list-inside space-y-2 text-sm text-slate-600 dark:text-slate-300">
          <li>Visit search.google.com/search-console and choose Add Property (Domain or URL prefix).</li>
          <li>Verify ownership by pasting the TXT record into your DNS settings.</li>
          <li>Open Sitemaps and submit <code className="font-mono">https://yourdomain.com/sitemap.xml</code>.</li>
          <li>Use URL Inspection on your homepage and `/services` to request immediate indexing.</li>
        </ol>
      </section>

      <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-3">
        <h2 className="font-display text-lg font-bold">
          03. Create a Google Business Profile (Local Pack & Maps)
        </h2>
        <ol className="list-decimal list-inside space-y-2 text-sm text-slate-600 dark:text-slate-300">
          <li>Go to business.google.com and register your brand under "Home Repair & Maintenance Service".</li>
          <li>Add your city service areas (e.g., Vijay Nagar, Palasia, Saket Nagar), phone number, and website URL.</li>
          <li>Complete video or postcard verification and publish photos of your uniformed technicians.</li>
          <li>Share your Google review link with customers after booking completion to rank higher locally.</li>
        </ol>
      </section>
    </div>
  );
}
