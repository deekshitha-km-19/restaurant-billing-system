import { useMemo, useState } from 'react';
import { Plus, Search, Pencil, Trash2, X, CheckCircle2, Ban } from 'lucide-react';
import type { Category, MenuItem, RestaurantSettings, UserRole } from '../types/pos';
import { DishVisual } from './DishVisual';

interface MenuViewProps {
  menuItems: MenuItem[];
  categories: Category[];
  settings: RestaurantSettings | null;
  userRole: UserRole;
  onAddDish: (payload: Partial<MenuItem>) => Promise<void>;
  onUpdateDish: (id: number, payload: Partial<MenuItem>) => Promise<void>;
  onDeleteDish: (id: number) => Promise<void>;
}

export function MenuView({
  menuItems,
  categories,
  settings,
  userRole,
  onAddDish,
  onUpdateDish,
  onDeleteDish,
}: MenuViewProps) {
  const currency = settings?.currencySymbol ?? '₹';
  const [search, setSearch] = useState('');
  const [activeCategory, setActiveCategory] = useState<string>('All');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<MenuItem | null>(null);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [formState, setFormState] = useState({
    name: '',
    categoryName: 'Starters',
    description: '',
    price: '',
    imageUrl: '',
    isAvailable: true,
    isVeg: false,
    prepTimeMinutes: 15,
  });

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return menuItems.filter((item) => {
      const matchesCat = activeCategory === 'All' || item.categoryName === activeCategory;
      const matchesQuery =
        !q ||
        item.name.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q) ||
        item.categoryName.toLowerCase().includes(q);
      return matchesCat && matchesQuery;
    });
  }, [menuItems, activeCategory, search]);

  const openCreateModal = () => {
    setEditing(null);
    setErrorMsg(null);
    setFormState({
      name: '',
      categoryName: categories[0]?.name ?? 'Starters',
      description: '',
      price: '',
      imageUrl: '',
      isAvailable: true,
      isVeg: false,
      prepTimeMinutes: 15,
    });
    setModalOpen(true);
  };

  const openEditModal = (item: MenuItem) => {
    setEditing(item);
    setErrorMsg(null);
    setFormState({
      name: item.name,
      categoryName: item.categoryName,
      description: item.description,
      price: item.price,
      imageUrl: item.imageUrl,
      isAvailable: item.isAvailable,
      isVeg: item.isVeg,
      prepTimeMinutes: item.prepTimeMinutes,
    });
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSaving(true);
    try {
      if (editing) {
        await onUpdateDish(editing.id, formState);
      } else {
        await onAddDish(formState);
      }
      setModalOpen(false);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to save dish');
    } finally {
      setSaving(false);
    }
  };

  const categoryTabs = ['All', ...categories.map((c) => c.name)];

  return (
    <div className="animate-panel-in space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-bold text-white">Culinary Menu Catalog</h1>
          <p className="mt-1 text-sm text-slate-400">
            Browse dishes, filter by course or dietary type, and manage availability
          </p>
        </div>

        {userRole === 'ADMIN' && (
          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex h-10 items-center gap-2 rounded-lg bg-[#D4AF37] px-4 text-sm font-semibold text-[#070C17] transition-colors hover:bg-[#E5C158] whitespace-nowrap shrink-0"
          >
            <Plus className="h-4 w-4" />
            <span>Add Dish</span>
          </button>
        )}
      </div>

      {/* Filter & Search Bar */}
      <div className="flex flex-col gap-4 border-b border-slate-800/80 pb-5 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-1 rounded-lg border border-slate-800 bg-[#0D1526] p-1">
          {categoryTabs.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setActiveCategory(cat)}
              className={`h-8 rounded-md px-3 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                activeCategory === cat
                  ? 'bg-[#D4AF37] text-[#070C17]'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>

        <div className="relative w-full lg:w-72">
          <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-500" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search menu items..."
            className="h-10 w-full rounded-lg border border-slate-800 bg-[#0D1526] pr-3.5 pl-10 text-sm text-white placeholder-slate-500 outline-none focus:border-[#D4AF37]"
          />
        </div>
      </div>

      {/* Food Cards Grid */}
      {filteredItems.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-800 bg-[#0D1526] p-12 text-center">
          <p className="text-sm text-slate-300">No menu items match the selected filter.</p>
          <button
            type="button"
            onClick={() => {
              setActiveCategory('All');
              setSearch('');
            }}
            className="mt-3 text-xs font-medium text-[#D4AF37] hover:underline"
          >
            Reset menu filters
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {filteredItems.map((item) => (
            <article
              key={item.id}
              className="group flex flex-col overflow-hidden rounded-xl border border-slate-800/80 bg-[#0D1526] transition-colors hover:border-slate-700"
            >
              <DishVisual
                imageUrl={item.imageUrl}
                name={item.name}
                categoryName={item.categoryName}
                className="h-44 w-full"
              />

              <div className="flex flex-1 flex-col justify-between p-5">
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <h3 className="text-base font-semibold text-white">{item.name}</h3>
                    <span className="font-mono-tabular shrink-0 text-base font-semibold text-[#D4AF37]">
                      {currency}{Number(item.price).toFixed(2)}
                    </span>
                  </div>

                  {/* Clean unboxed metadata (Zero-Pill Discipline) */}
                  <p className="mt-1.5 text-xs text-slate-400">
                    {item.categoryName} · {item.isVeg ? 'Vegetarian' : 'Non-Veg'} · {item.prepTimeMinutes} min
                  </p>

                  <p className="mt-3 line-clamp-2 text-xs leading-relaxed text-slate-300">
                    {item.description}
                  </p>
                </div>

                <div className="mt-5 flex items-center justify-between border-t border-slate-800/80 pt-3.5">
                  <span
                    className={`inline-flex items-center gap-1.5 text-xs font-medium ${
                      item.isAvailable ? 'text-emerald-400' : 'text-rose-400'
                    }`}
                  >
                    {item.isAvailable ? (
                      <CheckCircle2 className="h-3.5 w-3.5" />
                    ) : (
                      <Ban className="h-3.5 w-3.5" />
                    )}
                    <span>{item.isAvailable ? 'Available' : 'Sold Out'}</span>
                  </span>

                  {userRole === 'ADMIN' && (
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => openEditModal(item)}
                        className="inline-flex h-8 items-center gap-1 rounded-md border border-slate-800 px-2.5 text-xs text-slate-300 transition-colors hover:border-slate-700 hover:text-white"
                      >
                        <Pencil className="h-3 w-3" />
                        <span>Edit</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteDish(item.id)}
                        className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-slate-800 text-slate-400 transition-colors hover:border-rose-500/40 hover:text-rose-300"
                        title="Remove dish"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  )}
                </div>
              </div>
            </article>
          ))}
        </div>
      )}

      {/* Add / Edit Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-xs">
          <div className="w-full max-w-lg rounded-xl border border-slate-800 bg-[#0A1120] p-6 text-slate-100 shadow-2xl">
            <div className="mb-5 flex items-center justify-between border-b border-slate-800 pb-4">
              <h2 className="font-display text-2xl font-bold text-white">
                {editing ? 'Edit Menu Item' : 'Add New Menu Item'}
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-800 text-slate-400 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSave} className="space-y-4">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <label className="block sm:col-span-2">
                  <span className="mb-1.5 block text-xs font-medium text-slate-300">Dish Name</span>
                  <input
                    required
                    type="text"
                    value={formState.name}
                    onChange={(e) => setFormState((s) => ({ ...s, name: e.target.value }))}
                    className="h-10 w-full rounded-lg border border-slate-800 bg-[#0F182D] px-3 text-sm text-white outline-none focus:border-[#D4AF37]"
                  />
                </label>

                <label className="block">
                  <span className="mb-1.5 block text-xs font-medium text-slate-300">Category</span>
                  <select
                    value={formState.categoryName}
                    onChange={(e) => setFormState((s) => ({ ...s, categoryName: e.target.value }))}
                    className="h-10 w-full rounded-lg border border-slate-800 bg-[#0F182D] px-3 text-sm text-white outline-none focus:border-[#D4AF37]"
                  >
                    {categories.map((c) => (
                      <option key={c.id} value={c.name}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block">
                  <span className="mb-1.5 block text-xs font-medium text-slate-300">Price ({currency})</span>
                  <input
                    required
                    type="number"
                    step="0.01"
                    min="0.01"
                    value={formState.price}
                    onChange={(e) => setFormState((s) => ({ ...s, price: e.target.value }))}
                    className="font-mono-tabular h-10 w-full rounded-lg border border-slate-800 bg-[#0F182D] px-3 text-sm text-white outline-none focus:border-[#D4AF37]"
                  />
                </label>

                <label className="block sm:col-span-2">
                  <span className="mb-1.5 block text-xs font-medium text-slate-300">Description</span>
                  <textarea
                    required
                    rows={3}
                    value={formState.description}
                    onChange={(e) => setFormState((s) => ({ ...s, description: e.target.value }))}
                    className="w-full rounded-lg border border-slate-800 bg-[#0F182D] p-3 text-sm text-white outline-none focus:border-[#D4AF37]"
                  />
                </label>

                <label className="block">
                  <span className="mb-1.5 block text-xs font-medium text-slate-300">Prep Time (min)</span>
                  <input
                    type="number"
                    min="1"
                    value={formState.prepTimeMinutes}
                    onChange={(e) =>
                      setFormState((s) => ({ ...s, prepTimeMinutes: Number(e.target.value) || 15 }))
                    }
                    className="font-mono-tabular h-10 w-full rounded-lg border border-slate-800 bg-[#0F182D] px-3 text-sm text-white outline-none focus:border-[#D4AF37]"
                  />
                </label>

                <div className="flex items-center gap-5 pt-5">
                  <label className="flex items-center gap-2 text-xs text-slate-300">
                    <input
                      type="checkbox"
                      checked={formState.isVeg}
                      onChange={(e) => setFormState((s) => ({ ...s, isVeg: e.target.checked }))}
                      className="h-4 w-4 accent-[#D4AF37]"
                    />
                    <span>Vegetarian</span>
                  </label>
                  <label className="flex items-center gap-2 text-xs text-slate-300">
                    <input
                      type="checkbox"
                      checked={formState.isAvailable}
                      onChange={(e) =>
                        setFormState((s) => ({ ...s, isAvailable: e.target.checked }))
                      }
                      className="h-4 w-4 accent-[#D4AF37]"
                    />
                    <span>Available</span>
                  </label>
                </div>
              </div>

              {errorMsg && (
                <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-200">
                  {errorMsg}
                </div>
              )}

              <div className="flex items-center justify-end gap-3 border-t border-slate-800 pt-4">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="h-10 rounded-lg border border-slate-800 px-4 text-sm text-slate-300 hover:text-white"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="h-10 rounded-lg bg-[#D4AF37] px-5 text-sm font-semibold text-[#070C17] hover:bg-[#E5C158] disabled:opacity-60"
                >
                  {saving ? 'Saving...' : editing ? 'Update Dish' : 'Save Dish'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
