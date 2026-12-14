import { useCallback, useEffect, useState } from 'react';
import { onAuthStateChanged, type User as FirebaseUser } from 'firebase/auth';
import {
  LayoutDashboard,
  UtensilsCrossed,
  ShoppingBag,
  Receipt,
  BarChart3,
  Settings,
  Languages,
  LogOut,
  Menu,
  X,
} from 'lucide-react';
import { auth, authFetch, logOut } from './lib/firebase';
import type {
  Category,
  DashboardPayload,
  DiscountPreset,
  DiscountType,
  MenuItem,
  OrderRecord,
  OrderType,
  PaymentMethod,
  ReportsPayload,
  RestaurantSettings,
  StaffUser,
  UserRole,
} from './types/pos';
import { AuthGate } from './components/AuthGate';
import { DashboardView } from './components/DashboardView';
import { MenuView } from './components/MenuView';
import { CreateOrderView } from './components/CreateOrderView';
import { InvoicesAndBillingView } from './components/InvoicesAndBillingView';
import { ReportsView } from './components/ReportsView';
import { SettingsAndUsersView } from './components/SettingsAndUsersView';
import { LiveTranslatorDrawer } from './components/LiveTranslatorDrawer';

type NavTab =
  | 'dashboard'
  | 'menu'
  | 'order'
  | 'billing'
  | 'reports'
  | 'settings';

export default function App() {
  const [authReady, setAuthReady] = useState(false);
  const [fbUser, setFbUser] = useState<FirebaseUser | null>(null);
  const [staffUser, setStaffUser] = useState<StaffUser | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState<NavTab>('dashboard');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [translatorOpen, setTranslatorOpen] = useState(false);

  const [settings, setSettings] = useState<RestaurantSettings | null>(null);
  const [categories, setCategories] = useState<Category[]>([]);
  const [menuItems, setMenuItems] = useState<MenuItem[]>([]);
  const [discounts, setDiscounts] = useState<DiscountPreset[]>([]);
  const [dashboard, setDashboard] = useState<DashboardPayload | null>(null);
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [reports, setReports] = useState<ReportsPayload | null>(null);
  const [staffUsers, setStaffUsers] = useState<StaffUser[]>([]);
  const [selectedOrderId, setSelectedOrderId] = useState<number | null>(null);
  const [loadingData, setLoadingData] = useState(false);

  const loadWorkspaceData = useCallback(async () => {
    setLoadingData(true);
    try {
      const [bootRes, dashRes, ordRes, repRes, usrRes] = await Promise.all([
        authFetch('/api/bootstrap'),
        authFetch('/api/dashboard'),
        authFetch('/api/orders'),
        authFetch('/api/reports'),
        authFetch('/api/users'),
      ]);

      if (!bootRes.ok) {
        const err = await bootRes.json().catch(() => ({}));
        throw new Error(err.error || 'Failed to load workspace');
      }

      const boot = await bootRes.json();
      setStaffUser(boot.user);
      setSettings(boot.settings);
      setCategories(boot.categories ?? []);
      setMenuItems(boot.menuItems ?? []);
      setDiscounts(boot.discounts ?? []);

      if (dashRes.ok) setDashboard(await dashRes.json());
      if (ordRes.ok) {
        const ordData = await ordRes.json();
        setOrders(ordData.orders ?? []);
      }
      if (repRes.ok) setReports(await repRes.json());
      if (usrRes.ok) {
        const usrData = await usrRes.json();
        setStaffUsers(usrData.users ?? []);
      }
      setAuthError(null);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Unable to connect to server');
    } finally {
      setLoadingData(false);
    }
  }, []);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (user) => {
      setFbUser(user);
      setAuthReady(true);
      if (user) {
        await loadWorkspaceData();
      } else {
        setStaffUser(null);
      }
    });
    return () => unsub();
  }, [loadWorkspaceData]);

  const handleAuthSynced = async (fullName: string, requestedRole: UserRole) => {
    const res = await authFetch('/api/auth/sync', {
      method: 'POST',
      body: JSON.stringify({ fullName, requestedRole }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Registration sync failed');
    }
    await loadWorkspaceData();
  };

  const handleAddDish = async (payload: Partial<MenuItem>) => {
    const res = await authFetch('/api/menu', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Failed to add dish');
    }
    await loadWorkspaceData();
  };

  const handleUpdateDish = async (id: number, payload: Partial<MenuItem>) => {
    const res = await authFetch(`/api/menu/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Failed to update dish');
    }
    await loadWorkspaceData();
  };

  const handleDeleteDish = async (id: number) => {
    const res = await authFetch(`/api/menu/${id}`, { method: 'DELETE' });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Failed to delete dish');
    }
    await loadWorkspaceData();
  };

  const handleSubmitOrder = async (payload: {
    customerName: string;
    customerPhone: string;
    orderType: OrderType;
    tableNumber: string;
    notes: string;
    items: Array<{ menuItemId: number; quantity: number }>;
    discountType: DiscountType;
    discountValue: string;
    taxPercent: string;
    serviceChargePercent: string;
    payNow: boolean;
    paymentMethod: PaymentMethod;
    transactionRef: string;
  }): Promise<OrderRecord> => {
    const res = await authFetch('/api/orders', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Order creation failed');
    }
    const data = await res.json();
    await loadWorkspaceData();
    return data.order;
  };

  const handleSettleOrder = async (
    orderId: number,
    payload: {
      discountType: DiscountType;
      discountValue: string;
      taxPercent: string;
      serviceChargePercent: string;
      paymentMethod: PaymentMethod;
      transactionRef: string;
    },
  ): Promise<OrderRecord> => {
    const res = await authFetch(`/api/orders/${orderId}/settle`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Settlement failed');
    }
    const data = await res.json();
    await loadWorkspaceData();
    return data.order;
  };

  const handleUpdateUserRole = async (userId: number, roleName: UserRole, isActive: boolean) => {
    const res = await authFetch(`/api/users/${userId}/role`, {
      method: 'PATCH',
      body: JSON.stringify({ roleName, isActive }),
    });
    if (res.ok) {
      await loadWorkspaceData();
    }
  };

  const handleUpdateSettings = async (payload: Partial<RestaurantSettings>) => {
    const res = await authFetch('/api/settings', {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
    if (res.ok) {
      await loadWorkspaceData();
    }
  };

  const handleCreateDiscount = async (payload: {
    code: string;
    name: string;
    type: DiscountType;
    value: string;
  }) => {
    const res = await authFetch('/api/discounts', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    if (res.ok) {
      await loadWorkspaceData();
    }
  };

  if (!authReady) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#070C17] text-slate-300">
        <span className="font-display text-2xl text-[#D4AF37]">Aurelia Bistro POS</span>
      </div>
    );
  }

  if (!fbUser || !staffUser) {
    return <AuthGate onSynced={handleAuthSynced} authError={authError} />;
  }

  const navItems: Array<{ id: NavTab; label: string; icon: typeof LayoutDashboard }> = [
    { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { id: 'order', label: 'Create Order', icon: ShoppingBag },
    { id: 'menu', label: 'Menu Catalog', icon: UtensilsCrossed },
    { id: 'billing', label: 'Billing & Invoices', icon: Receipt },
    { id: 'reports', label: 'Reports & Export', icon: BarChart3 },
    { id: 'settings', label: 'Staff & Settings', icon: Settings },
  ];

  const activeLabel = navItems.find((n) => n.id === activeTab)?.label ?? 'Dashboard';

  return (
    <div className="flex min-h-screen bg-[#070C17] text-slate-100">
      {/* Sidebar */}
      <aside
        className={`no-print fixed inset-y-0 left-0 z-40 flex w-64 flex-col border-r border-slate-800/80 bg-[#0A1120] transition-transform duration-200 lg:static lg:translate-x-0 ${
          mobileMenuOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex h-16 items-center justify-between border-b border-slate-800/80 px-6">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#D4AF37]/40 bg-[#D4AF37]/10 text-[#D4AF37]">
              <UtensilsCrossed className="h-4 w-4" />
            </div>
            <span className="font-display text-xl font-bold text-white whitespace-nowrap">
              Aurelia Bistro
            </span>
          </div>
          <button
            type="button"
            onClick={() => setMobileMenuOpen(false)}
            className="text-slate-400 hover:text-white lg:hidden"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <nav className="flex-1 space-y-1 p-4">
          {navItems.map(({ id, label, icon: Icon }) => {
            const active = activeTab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => {
                  setActiveTab(id);
                  setMobileMenuOpen(false);
                }}
                className={`flex h-11 w-full items-center gap-3 rounded-lg px-3.5 text-sm font-medium transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-[#D4AF37] text-[#070C17] font-semibold'
                    : 'text-slate-400 hover:bg-[#131E36] hover:text-white'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span>{label}</span>
              </button>
            );
          })}
        </nav>

        <div className="border-t border-slate-800/80 p-4">
          <div className="mb-3 px-2">
            <p className="truncate text-sm font-medium text-white">{staffUser.fullName}</p>
            <p className="text-xs text-slate-400">
              {staffUser.roleName} · {staffUser.staffCode}
            </p>
          </div>
          <button
            type="button"
            onClick={() => logOut()}
            className="flex h-10 w-full items-center justify-center gap-2 rounded-lg border border-slate-800 bg-[#070C17] text-xs font-medium text-slate-300 transition-colors hover:border-slate-700 hover:text-white"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span>Sign Out</span>
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top Bar Contract: 3 zones */}
        <header className="no-print flex h-16 items-center justify-between gap-8 border-b border-slate-800/80 bg-[#0A1120]/80 px-6 backdrop-blur-xs">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-800 text-slate-300 lg:hidden"
            >
              <Menu className="h-4 w-4" />
            </button>
            <span className="text-sm font-medium text-slate-300 whitespace-nowrap shrink-0">
              {settings?.name ?? 'Aurelia Bistro'} / <span className="text-white">{activeLabel}</span>
            </span>
          </div>

          <div className="hidden items-center gap-6 text-xs text-slate-400 md:flex">
            <span className="whitespace-nowrap">
              Tax {settings?.defaultTaxPercent ?? '5.00'}% · Service {settings?.defaultServiceChargePercent ?? '5.00'}%
            </span>
          </div>

          <div className="shrink-0">
            <button
              type="button"
              onClick={() => setTranslatorOpen(true)}
              className="inline-flex h-10 items-center gap-2 rounded-lg border border-[#D4AF37]/40 bg-[#D4AF37]/10 px-4 text-xs font-semibold text-[#D4AF37] transition-colors hover:bg-[#D4AF37] hover:text-[#070C17] whitespace-nowrap shrink-0"
            >
              <Languages className="h-4 w-4" />
              <span>Live Counter Translator</span>
            </button>
          </div>
        </header>

        <main className="mx-auto w-full max-w-[1360px] flex-1 p-6 lg:p-8">
          {activeTab === 'dashboard' && (
            <DashboardView
              data={dashboard}
              loading={loadingData}
              settings={settings}
              onCreateOrder={() => setActiveTab('order')}
              onInspectOrder={(orderId) => {
                setSelectedOrderId(orderId);
                setActiveTab('billing');
              }}
            />
          )}

          {activeTab === 'menu' && (
            <MenuView
              menuItems={menuItems}
              categories={categories}
              settings={settings}
              userRole={staffUser.roleName}
              onAddDish={handleAddDish}
              onUpdateDish={handleUpdateDish}
              onDeleteDish={handleDeleteDish}
            />
          )}

          {activeTab === 'order' && (
            <CreateOrderView
              menuItems={menuItems}
              categories={categories}
              discounts={discounts}
              settings={settings}
              onSubmitOrder={handleSubmitOrder}
              onOrderCreated={(order) => {
                setSelectedOrderId(order.id);
                setActiveTab('billing');
              }}
            />
          )}

          {activeTab === 'billing' && (
            <InvoicesAndBillingView
              orders={orders}
              settings={settings}
              selectedOrderId={selectedOrderId}
              onSelectOrderId={setSelectedOrderId}
              onSettleOrder={handleSettleOrder}
            />
          )}

          {activeTab === 'reports' && (
            <ReportsView reports={reports} loading={loadingData} settings={settings} />
          )}

          {activeTab === 'settings' && (
            <SettingsAndUsersView
              currentUser={staffUser}
              staffUsers={staffUsers}
              settings={settings}
              discounts={discounts}
              onUpdateUserRole={handleUpdateUserRole}
              onUpdateSettings={handleUpdateSettings}
              onCreateDiscount={handleCreateDiscount}
            />
          )}
        </main>
      </div>

      <LiveTranslatorDrawer
        isOpen={translatorOpen}
        onClose={() => setTranslatorOpen(false)}
      />
    </div>
  );
}
