import { useState } from 'react';
import { Shield, Tag, Store } from 'lucide-react';
import type {
  DiscountPreset,
  DiscountType,
  RestaurantSettings,
  StaffUser,
  UserRole,
} from '../types/pos';

interface SettingsAndUsersViewProps {
  currentUser: StaffUser;
  staffUsers: StaffUser[];
  settings: RestaurantSettings | null;
  discounts: DiscountPreset[];
  onUpdateUserRole: (userId: number, roleName: UserRole, isActive: boolean) => Promise<void>;
  onUpdateSettings: (payload: Partial<RestaurantSettings>) => Promise<void>;
  onCreateDiscount: (payload: {
    code: string;
    name: string;
    type: DiscountType;
    value: string;
  }) => Promise<void>;
}

export function SettingsAndUsersView({
  currentUser,
  staffUsers,
  settings,
  discounts,
  onUpdateUserRole,
  onUpdateSettings,
  onCreateDiscount,
}: SettingsAndUsersViewProps) {
  const isAdmin = currentUser.roleName === 'ADMIN';
  const [savingSettings, setSavingSettings] = useState(false);
  const [settingsMsg, setSettingsMsg] = useState<string | null>(null);

  const [formSettings, setFormSettings] = useState({
    name: settings?.name ?? 'Aurelia Bistro & Grill',
    address: settings?.address ?? '',
    phone: settings?.phone ?? '',
    gstNumber: settings?.gstNumber ?? '',
    defaultTaxPercent: settings?.defaultTaxPercent ?? '5.00',
    defaultServiceChargePercent: settings?.defaultServiceChargePercent ?? '5.00',
  });

  const [newDiscount, setNewDiscount] = useState({
    code: '',
    name: '',
    type: 'PERCENTAGE' as DiscountType,
    value: '10',
  });

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingSettings(true);
    setSettingsMsg(null);
    try {
      await onUpdateSettings(formSettings);
      setSettingsMsg('Restaurant settings updated.');
    } finally {
      setSavingSettings(false);
    }
  };

  const handleAddDiscount = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newDiscount.code.trim() || !newDiscount.name.trim()) return;
    await onCreateDiscount(newDiscount);
    setNewDiscount({ code: '', name: '', type: 'PERCENTAGE', value: '10' });
  };

  return (
    <div className="animate-panel-in space-y-6">
      <div>
        <h1 className="font-display text-3xl font-bold text-white">Staff Roles &amp; Configuration</h1>
        <p className="mt-1 text-sm text-slate-400">
          Manage Admin/Cashier role access, tax rules, and promotional discount codes
        </p>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Staff Users */}
        <section className="rounded-xl border border-slate-800/80 bg-[#0D1526] p-6 lg:col-span-7">
          <div className="mb-4 flex items-center gap-2.5">
            <Shield className="h-4 w-4 text-[#D4AF37]" />
            <h2 className="text-base font-semibold text-white">Registered Terminal Staff</h2>
          </div>

          <div className="divide-y divide-slate-800/60">
            {staffUsers.map((member) => (
              <div
                key={member.id}
                className="flex flex-wrap items-center justify-between gap-3 py-3.5"
              >
                <div>
                  <p className="text-sm font-medium text-white">
                    {member.fullName}{' '}
                    {member.id === currentUser.id && (
                      <span className="text-xs text-[#D4AF37]">(You)</span>
                    )}
                  </p>
                  <p className="text-xs text-slate-400">
                    {member.email} · {member.staffCode}
                  </p>
                </div>

                {isAdmin ? (
                  <div className="flex items-center gap-2">
                    <select
                      value={member.roleName}
                      onChange={(e) =>
                        onUpdateUserRole(member.id, e.target.value as UserRole, member.isActive)
                      }
                      className="h-9 rounded-lg border border-slate-800 bg-[#070C17] px-2.5 text-xs text-white outline-none focus:border-[#D4AF37]"
                    >
                      <option value="ADMIN">ADMIN</option>
                      <option value="CASHIER">CASHIER</option>
                    </select>
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateUserRole(member.id, member.roleName, !member.isActive)
                      }
                      className={`h-9 rounded-lg border px-3 text-xs font-medium ${
                        member.isActive
                          ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
                          : 'border-rose-500/30 bg-rose-500/10 text-rose-300'
                      }`}
                    >
                      {member.isActive ? 'Active' : 'Suspended'}
                    </button>
                  </div>
                ) : (
                  <span className="font-mono-tabular text-xs text-[#D4AF37]">{member.roleName}</span>
                )}
              </div>
            ))}
          </div>
        </section>

        {/* Restaurant Tax & Billing Settings */}
        <section className="rounded-xl border border-slate-800/80 bg-[#0D1526] p-6 lg:col-span-5">
          <div className="mb-4 flex items-center gap-2.5">
            <Store className="h-4 w-4 text-[#D4AF37]" />
            <h2 className="text-base font-semibold text-white">Restaurant &amp; GST Settings</h2>
          </div>

          <form onSubmit={handleSaveSettings} className="space-y-3.5">
            <label className="block">
              <span className="mb-1 block text-xs text-slate-400">Restaurant Name</span>
              <input
                type="text"
                disabled={!isAdmin}
                value={formSettings.name}
                onChange={(e) => setFormSettings((s) => ({ ...s, name: e.target.value }))}
                className="h-10 w-full rounded-lg border border-slate-800 bg-[#070C17] px-3 text-sm text-white outline-none focus:border-[#D4AF37] disabled:opacity-60"
              />
            </label>
            <label className="block">
              <span className="mb-1 block text-xs text-slate-400">GST / Tax Registration</span>
              <input
                type="text"
                disabled={!isAdmin}
                value={formSettings.gstNumber}
                onChange={(e) => setFormSettings((s) => ({ ...s, gstNumber: e.target.value }))}
                className="font-mono-tabular h-10 w-full rounded-lg border border-slate-800 bg-[#070C17] px-3 text-sm text-white outline-none focus:border-[#D4AF37] disabled:opacity-60"
              />
            </label>
            <div className="grid grid-cols-2 gap-3">
              <label className="block">
                <span className="mb-1 block text-xs text-slate-400">Default GST (%)</span>
                <input
                  type="number"
                  step="0.1"
                  disabled={!isAdmin}
                  value={formSettings.defaultTaxPercent}
                  onChange={(e) =>
                    setFormSettings((s) => ({ ...s, defaultTaxPercent: e.target.value }))
                  }
                  className="font-mono-tabular h-10 w-full rounded-lg border border-slate-800 bg-[#070C17] px-3 text-sm text-white outline-none focus:border-[#D4AF37] disabled:opacity-60"
                />
              </label>
              <label className="block">
                <span className="mb-1 block text-xs text-slate-400">Service Charge (%)</span>
                <input
                  type="number"
                  step="0.1"
                  disabled={!isAdmin}
                  value={formSettings.defaultServiceChargePercent}
                  onChange={(e) =>
                    setFormSettings((s) => ({
                      ...s,
                      defaultServiceChargePercent: e.target.value,
                    }))
                  }
                  className="font-mono-tabular h-10 w-full rounded-lg border border-slate-800 bg-[#070C17] px-3 text-sm text-white outline-none focus:border-[#D4AF37] disabled:opacity-60"
                />
              </label>
            </div>

            {settingsMsg && <p className="text-xs text-emerald-400">{settingsMsg}</p>}

            {isAdmin && (
              <button
                type="submit"
                disabled={savingSettings}
                className="h-10 w-full rounded-lg bg-[#D4AF37] text-sm font-semibold text-[#070C17] hover:bg-[#E5C158] disabled:opacity-60"
              >
                {savingSettings ? 'Saving...' : 'Update Billing Defaults'}
              </button>
            )}
          </form>
        </section>
      </div>

      {/* Discount Codes */}
      <section className="rounded-xl border border-slate-800/80 bg-[#0D1526] p-6">
        <div className="mb-4 flex items-center gap-2.5">
          <Tag className="h-4 w-4 text-[#D4AF37]" />
          <h2 className="text-base font-semibold text-white">Active Discount Presets</h2>
        </div>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="divide-y divide-slate-800/60 lg:col-span-7">
            {discounts.map((d) => (
              <div key={d.id} className="flex items-center justify-between py-3 text-sm">
                <div>
                  <p className="font-mono-tabular font-semibold text-[#D4AF37]">{d.code}</p>
                  <p className="text-xs text-slate-400">{d.name}</p>
                </div>
                <span className="font-mono-tabular text-xs text-white">
                  {d.type === 'PERCENTAGE' ? `${d.value}% Off` : `₹${d.value} Fixed Off`}
                </span>
              </div>
            ))}
          </div>

          {isAdmin && (
            <form onSubmit={handleAddDiscount} className="space-y-3 lg:col-span-5">
              <div className="grid grid-cols-2 gap-3">
                <input
                  required
                  type="text"
                  value={newDiscount.code}
                  onChange={(e) => setNewDiscount((d) => ({ ...d, code: e.target.value }))}
                  placeholder="Code (e.g. DINE20)"
                  className="h-10 rounded-lg border border-slate-800 bg-[#070C17] px-3 text-xs text-white placeholder-slate-500 outline-none focus:border-[#D4AF37]"
                />
                <input
                  required
                  type="text"
                  value={newDiscount.name}
                  onChange={(e) => setNewDiscount((d) => ({ ...d, name: e.target.value }))}
                  placeholder="Promo Title"
                  className="h-10 rounded-lg border border-slate-800 bg-[#070C17] px-3 text-xs text-white placeholder-slate-500 outline-none focus:border-[#D4AF37]"
                />
                <select
                  value={newDiscount.type}
                  onChange={(e) =>
                    setNewDiscount((d) => ({ ...d, type: e.target.value as DiscountType }))
                  }
                  className="h-10 rounded-lg border border-slate-800 bg-[#070C17] px-3 text-xs text-white outline-none focus:border-[#D4AF37]"
                >
                  <option value="PERCENTAGE">Percentage (%)</option>
                  <option value="FIXED">Fixed (₹)</option>
                </select>
                <input
                  required
                  type="number"
                  step="0.01"
                  value={newDiscount.value}
                  onChange={(e) => setNewDiscount((d) => ({ ...d, value: e.target.value }))}
                  className="font-mono-tabular h-10 rounded-lg border border-slate-800 bg-[#070C17] px-3 text-xs text-white outline-none focus:border-[#D4AF37]"
                />
              </div>
              <button
                type="submit"
                className="h-10 w-full rounded-lg border border-[#D4AF37]/40 bg-[#D4AF37]/10 text-xs font-semibold text-[#D4AF37] hover:bg-[#D4AF37]/20"
              >
                Add Discount Code
              </button>
            </form>
          )}
        </div>
      </section>
    </div>
  );
}
