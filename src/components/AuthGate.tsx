import { useState } from 'react';
import { UtensilsCrossed, ShieldCheck, UserCheck, ArrowRight } from 'lucide-react';
import { signInWithGoogle } from '../lib/firebase';
import type { UserRole } from '../types/pos';

interface AuthGateProps {
  onSynced: (fullName: string, requestedRole: UserRole) => Promise<void>;
  authError: string | null;
}

export function AuthGate({ onSynced, authError }: AuthGateProps) {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [fullName, setFullName] = useState('');
  const [requestedRole, setRequestedRole] = useState<UserRole>('CASHIER');
  const [submitting, setSubmitting] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);

  const handleGoogleAuth = async () => {
    setLocalError(null);
    setSubmitting(true);
    try {
      const cred = await signInWithGoogle();
      const resolvedName = fullName.trim() || cred.user.displayName || cred.user.email?.split('@')[0] || 'Staff Member';
      await onSynced(resolvedName, requestedRole);
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : 'Sign-in failed. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#070C17] text-slate-100 lg:grid lg:grid-cols-12">
      {/* Left showcase panel */}
      <div className="relative flex flex-col justify-between border-b border-slate-800/80 bg-[#0A1120] p-8 lg:col-span-7 lg:border-r lg:border-b-0 lg:p-14">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-lg border border-[#D4AF37]/40 bg-[#D4AF37]/10 text-[#D4AF37]">
            <UtensilsCrossed className="h-5 w-5" />
          </div>
          <span className="font-display text-2xl font-bold tracking-tight text-white">
            Aurelia Bistro
          </span>
        </div>

        <div className="my-12 max-w-2xl space-y-6">
          <p className="text-sm font-medium tracking-wide text-[#D4AF37]">
            Hospitality Point of Sale & Billing Ledger
          </p>
          <h1 className="font-display text-4xl leading-tight font-bold text-white sm:text-5xl [text-wrap:balance]">
            Precision dining operations, from table order to verified tax invoice.
          </h1>
          <p className="max-w-xl text-base leading-relaxed text-slate-400">
            Manage culinary catalogs, compute exact decimal bills with percentage or fixed discounts, settle Cash, UPI, and Card transactions, and assist international guests with live counter speech translation.
          </p>

          <div className="grid grid-cols-1 gap-4 pt-4 sm:grid-cols-3">
            <div className="border-t border-slate-800 pt-4">
              <p className="font-mono-tabular text-xl font-semibold text-white">12 Tables</p>
              <p className="mt-1 text-xs text-slate-400">Normalized relational billing schema</p>
            </div>
            <div className="border-t border-slate-800 pt-4">
              <p className="font-mono-tabular text-xl font-semibold text-white">HALF_UP</p>
              <p className="mt-1 text-xs text-slate-400">Exact decimal tax & discount math</p>
            </div>
            <div className="border-t border-slate-800 pt-4">
              <p className="font-mono-tabular text-xl font-semibold text-white">70+ Langs</p>
              <p className="mt-1 text-xs text-slate-400">Live speech-to-speech counter bridge</p>
            </div>
          </div>
        </div>

        <div className="overflow-hidden rounded-xl border border-slate-800/90">
          <img
            src="/src/assets/images/dish_herb_salmon_1797209459092.jpg"
            alt="Signature herb-crusted salmon plated at Aurelia Bistro"
            referrerPolicy="no-referrer"
            className="h-44 w-full object-cover"
          />
        </div>
      </div>

      {/* Right Auth Panel */}
      <div className="flex items-center justify-center p-8 lg:col-span-5 lg:p-14">
        <div className="w-full max-w-md space-y-7">
          <div className="space-y-2">
            <div className="inline-flex rounded-lg border border-slate-800 bg-[#0D1526] p-1">
              <button
                type="button"
                onClick={() => setMode('login')}
                className={`h-9 rounded-md px-4 text-xs font-medium transition-colors whitespace-nowrap ${
                  mode === 'login'
                    ? 'bg-[#D4AF37] text-[#070C17]'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                Staff Login
              </button>
              <button
                type="button"
                onClick={() => setMode('register')}
                className={`h-9 rounded-md px-4 text-xs font-medium transition-colors whitespace-nowrap ${
                  mode === 'register'
                    ? 'bg-[#D4AF37] text-[#070C17]'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                Register Staff
              </button>
            </div>

            <h2 className="font-display pt-3 text-3xl font-bold text-white">
              {mode === 'login' ? 'Sign in to terminal' : 'Create staff workspace'}
            </h2>
            <p className="text-sm text-slate-400">
              {mode === 'login'
                ? 'Authenticate with your staff Google account to open your POS shift.'
                : 'Register your staff profile and role. First workspace member receives Admin privileges.'}
            </p>
          </div>

          {mode === 'register' && (
            <div className="space-y-4">
              <label className="block">
                <span className="mb-1.5 block text-xs font-medium text-slate-300">
                  Full Staff Name
                </span>
                <input
                  type="text"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="e.g. Julian Mercer"
                  className="h-11 w-full rounded-lg border border-slate-800 bg-[#0D1526] px-3.5 text-sm text-white placeholder-slate-500 outline-none focus:border-[#D4AF37]"
                />
              </label>

              <div>
                <span className="mb-2 block text-xs font-medium text-slate-300">
                  Requested Terminal Role
                </span>
                <div className="grid grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => setRequestedRole('CASHIER')}
                    className={`flex h-12 items-center justify-center gap-2 rounded-lg border px-3 text-sm font-medium transition-colors ${
                      requestedRole === 'CASHIER'
                        ? 'border-[#D4AF37] bg-[#D4AF37]/10 text-[#D4AF37]'
                        : 'border-slate-800 bg-[#0D1526] text-slate-400 hover:text-white'
                    }`}
                  >
                    <UserCheck className="h-4 w-4" />
                    <span>Cashier</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setRequestedRole('ADMIN')}
                    className={`flex h-12 items-center justify-center gap-2 rounded-lg border px-3 text-sm font-medium transition-colors ${
                      requestedRole === 'ADMIN'
                        ? 'border-[#D4AF37] bg-[#D4AF37]/10 text-[#D4AF37]'
                        : 'border-slate-800 bg-[#0D1526] text-slate-400 hover:text-white'
                    }`}
                  >
                    <ShieldCheck className="h-4 w-4" />
                    <span>Admin</span>
                  </button>
                </div>
              </div>
            </div>
          )}

          {(localError || authError) && (
            <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-xs text-rose-200">
              {localError || authError}
            </div>
          )}

          <button
            type="button"
            disabled={submitting}
            onClick={handleGoogleAuth}
            className="flex h-12 w-full items-center justify-center gap-3 rounded-lg bg-[#D4AF37] px-5 text-sm font-semibold text-[#070C17] transition-colors hover:bg-[#E5C158] disabled:opacity-60"
          >
            <span>
              {submitting
                ? 'Verifying session...'
                : mode === 'login'
                  ? 'Continue with Google'
                  : 'Register & Open Terminal'}
            </span>
            <ArrowRight className="h-4 w-4" />
          </button>

          <p className="border-t border-slate-800/80 pt-5 text-xs leading-relaxed text-slate-500">
            Role-based access controls govern menu mutations, tax rate configuration, and staff permissions. Every transaction is persisted in Cloud SQL PostgreSQL.
          </p>
        </div>
      </div>
    </div>
  );
}
