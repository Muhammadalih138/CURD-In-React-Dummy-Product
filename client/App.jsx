// src/App.jsx  — drop into a Vite + Tailwind project
// Or run: npm create vite@latest frontend -- --template react
// Then: npm install, replace src/App.jsx with this file, run dev

import { useState, useEffect, useCallback, useRef, createContext, useContext } from "react";

// ─── API SERVICE ──────────────────────────────────────────────────────────────
const BASE_URL = "http://localhost:5000";

const api = {
  async request(url, options = {}) {
    const res = await fetch(`${BASE_URL}${url}`, {
      headers: { "Content-Type": "application/json" },
      ...options,
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.details?.join(" ") || data.error || "Request failed");
    return data;
  },
  getProducts: (params = {}) => {
    const qs = new URLSearchParams(
      Object.fromEntries(Object.entries(params).filter(([, v]) => v !== "" && v != null))
    ).toString();
    return api.request(`/products${qs ? "?" + qs : ""}`);
  },
  getProduct: (id) => api.request(`/products/${id}`),
  createProduct: (body) => api.request("/products", { method: "POST", body: JSON.stringify(body) }),
  updateProduct: (id, body) => api.request(`/products/${id}`, { method: "PUT", body: JSON.stringify(body) }),
  deleteProduct: (id) => api.request(`/products/${id}`, { method: "DELETE" }),
  getStats: () => api.request("/stats/summary"),
};

// ─── TOAST CONTEXT ────────────────────────────────────────────────────────────
const ToastContext = createContext(null);

function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);
  const addToast = useCallback((message, type = "success") => {
    const id = Date.now();
    setToasts((t) => [...t, { id, message, type }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 3500);
  }, []);
  return (
    <ToastContext.Provider value={addToast}>
      {children}
      <div className="fixed top-4 right-4 z-50 flex flex-col gap-2 pointer-events-none">
        {toasts.map((t) => (
          <div
            key={t.id}
            className={`px-4 py-3 rounded-lg shadow-lg text-sm font-medium text-white flex items-center gap-2 animate-slide-in pointer-events-auto ${
              t.type === "success"
                ? "bg-emerald-600"
                : t.type === "error"
                ? "bg-red-600"
                : "bg-blue-600"
            }`}
          >
            {t.type === "success" ? "✓" : t.type === "error" ? "✕" : "ℹ"}
            {t.message}
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}
const useToast = () => useContext(ToastContext);

// ─── PRODUCT CONTEXT (Global State) ──────────────────────────────────────────
const ProductContext = createContext(null);

function ProductProvider({ children }) {
  const [products, setProducts] = useState([]);
  const [meta, setMeta] = useState({ total: 0, page: 1, limit: 8, totalPages: 1, categories: [] });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [query, setQuery] = useState({ search: "", category: "", page: 1, limit: 8, sortBy: "createdAt", order: "desc" });
  const [stats, setStats] = useState(null);
  const toast = useToast();

  const fetchProducts = useCallback(async (params) => {
    setLoading(true);
    setError(null);
    try {
      const result = await api.getProducts(params || query);
      setProducts(result.data);
      setMeta(result.meta);
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }, [query]);

  const fetchStats = useCallback(async () => {
    try {
      const s = await api.getStats();
      setStats(s);
    } catch (_) {}
  }, []);

  useEffect(() => { fetchProducts(query); fetchStats(); }, [query]);

  const updateQuery = (patch) => setQuery((q) => ({ ...q, ...patch, page: patch.page ?? 1 }));

  const addProduct = async (data) => {
    const created = await api.createProduct(data);
    toast("Product created successfully!", "success");
    fetchProducts(query);
    fetchStats();
    return created;
  };

  const editProduct = async (id, data) => {
    const updated = await api.updateProduct(id, data);
    toast("Product updated!", "success");
    fetchProducts(query);
    return updated;
  };

  const removeProduct = async (id) => {
    await api.deleteProduct(id);
    toast("Product deleted.", "success");
    fetchProducts(query);
    fetchStats();
  };

  return (
    <ProductContext.Provider value={{ products, meta, loading, error, query, updateQuery, addProduct, editProduct, removeProduct, stats, refetch: fetchProducts }}>
      {children}
    </ProductContext.Provider>
  );
}
const useProducts = () => useContext(ProductContext);

// ─── STAT CARD ─────────────────────────────────────────────────────────────────
function StatCard({ label, value, sub, color }) {
  return (
    <div className={`rounded-xl p-4 border ${color} bg-white shadow-sm`}>
      <p className="text-xs font-semibold uppercase tracking-widest text-gray-400 mb-1">{label}</p>
      <p className="text-2xl font-bold text-gray-800">{value}</p>
      {sub && <p className="text-xs text-gray-400 mt-1">{sub}</p>}
    </div>
  );
}

// ─── PRODUCT FORM MODAL ───────────────────────────────────────────────────────
const EMPTY_FORM = { name: "", category: "", price: "", stock: "", description: "" };

function ProductModal({ open, onClose, initial }) {
  const [form, setForm] = useState(EMPTY_FORM);
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const { addProduct, editProduct, meta } = useProducts();
  const toast = useToast();
  const firstRef = useRef();

  useEffect(() => {
    if (open) {
      setForm(initial ? { ...initial, price: String(initial.price), stock: String(initial.stock) } : EMPTY_FORM);
      setErrors({});
      setTimeout(() => firstRef.current?.focus(), 50);
    }
  }, [open, initial]);

  const validate = () => {
    const e = {};
    if (!form.name.trim() || form.name.trim().length < 2) e.name = "At least 2 characters required.";
    if (!form.category.trim()) e.category = "Category is required.";
    if (!form.price || isNaN(form.price) || Number(form.price) < 0) e.price = "Valid non-negative price required.";
    if (!form.stock || isNaN(form.stock) || Number(form.stock) < 0) e.stock = "Valid non-negative stock required.";
    setErrors(e);
    return Object.keys(e).length === 0;
  };

  const handleSubmit = async () => {
    if (!validate()) return;
    setSaving(true);
    try {
      const payload = { ...form, price: Number(form.price), stock: Number(form.stock) };
      if (initial) await editProduct(initial.id, payload);
      else await addProduct(payload);
      onClose();
    } catch (e) {
      toast(e.message, "error");
    } finally {
      setSaving(false);
    }
  };

  if (!open) return null;

  const field = (key, label, type = "text", extra = {}) => (
    <div>
      <label className="block text-xs font-semibold text-gray-500 uppercase tracking-wider mb-1">{label}</label>
      {type === "textarea" ? (
        <textarea
          className={`w-full border rounded-lg px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-indigo-400 resize-none ${errors[key] ? "border-red-400 bg-red-50" : "border-gray-200"}`}
          rows={3}
          value={form[key]}
          onChange={(e) => setForm((f) => ({ ...f, [key]: e.target.value }))}
          {...extra}
        />
      ) : (
        <input
          ref={key === "name" ? firstRef : undefined}
          type={type}
          className={`w-full border rounded-lg px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-indigo-400 ${errors[key] ? "border-red-400 bg-red-50" : "border-gray-200"}`}
          value={form[key]}
          onChange={(e) => setForm((f) => ({ ...f, [key]: e.target.value }))}
          {...extra}
        />
      )}
      {errors[key] && <p className="text-xs text-red-500 mt-1">{errors[key]}</p>}
    </div>
  );

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/40 backdrop-blur-sm p-4" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md animate-modal">
        <div className="flex items-center justify-between px-6 py-4 border-b">
          <h2 className="text-base font-bold text-gray-800">{initial ? "Edit Product" : "Add New Product"}</h2>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-700 text-xl leading-none">×</button>
        </div>
        <div className="p-6 flex flex-col gap-4">
          {field("name", "Product Name")}
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-gray-500 uppercase tracking-wider mb-1">Category</label>
              <input
                list="cat-list"
                className={`w-full border rounded-lg px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-indigo-400 ${errors.category ? "border-red-400 bg-red-50" : "border-gray-200"}`}
                value={form.category}
                onChange={(e) => setForm((f) => ({ ...f, category: e.target.value }))}
                placeholder="e.g. Electronics"
              />
              <datalist id="cat-list">
                {meta.categories.map((c) => <option key={c} value={c} />)}
              </datalist>
              {errors.category && <p className="text-xs text-red-500 mt-1">{errors.category}</p>}
            </div>
            {field("price", "Price ($)", "number", { min: "0", step: "0.01", placeholder: "0.00" })}
          </div>
          {field("stock", "Stock Qty", "number", { min: "0", step: "1", placeholder: "0" })}
          {field("description", "Description", "textarea", { placeholder: "Optional product description…" })}
        </div>
        <div className="flex gap-3 px-6 pb-5">
          <button onClick={onClose} className="flex-1 py-2 rounded-lg border border-gray-200 text-sm font-medium text-gray-600 hover:bg-gray-50 transition">Cancel</button>
          <button
            onClick={handleSubmit}
            disabled={saving}
            className="flex-1 py-2 rounded-lg bg-indigo-600 text-white text-sm font-semibold hover:bg-indigo-700 active:scale-95 transition disabled:opacity-50"
          >
            {saving ? "Saving…" : initial ? "Update Product" : "Create Product"}
          </button>
        </div>
      </div>
    </div>
  );
}

// ─── DELETE CONFIRM ───────────────────────────────────────────────────────────
function DeleteConfirm({ product, onClose }) {
  const { removeProduct } = useProducts();
  const toast = useToast();
  const [busy, setBusy] = useState(false);

  const confirm = async () => {
    setBusy(true);
    try { await removeProduct(product.id); onClose(); }
    catch (e) { toast(e.message, "error"); setBusy(false); }
  };

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/40 backdrop-blur-sm p-4">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-sm p-6 animate-modal text-center">
        <div className="w-12 h-12 rounded-full bg-red-100 flex items-center justify-center mx-auto mb-3">
          <span className="text-red-500 text-xl">🗑</span>
        </div>
        <h3 className="font-bold text-gray-800 mb-1">Delete Product?</h3>
        <p className="text-sm text-gray-500 mb-5">
          <span className="font-semibold text-gray-700">"{product.name}"</span> will be permanently removed.
        </p>
        <div className="flex gap-3">
          <button onClick={onClose} className="flex-1 py-2 rounded-lg border text-sm font-medium text-gray-600 hover:bg-gray-50 transition">Cancel</button>
          <button onClick={confirm} disabled={busy} className="flex-1 py-2 rounded-lg bg-red-600 text-white text-sm font-semibold hover:bg-red-700 transition disabled:opacity-50">
            {busy ? "Deleting…" : "Delete"}
          </button>
        </div>
      </div>
    </div>
  );
}

// ─── CATEGORY BADGE ───────────────────────────────────────────────────────────
const BADGE_COLORS = {
  Electronics: "bg-blue-100 text-blue-700",
  Furniture: "bg-amber-100 text-amber-700",
  Kitchen: "bg-green-100 text-green-700",
  Sports: "bg-orange-100 text-orange-700",
  Clothing: "bg-purple-100 text-purple-700",
  Books: "bg-pink-100 text-pink-700",
};
function Badge({ cat }) {
  const cls = BADGE_COLORS[cat] || "bg-gray-100 text-gray-600";
  return <span className={`px-2 py-0.5 rounded-full text-xs font-semibold ${cls}`}>{cat}</span>;
}

// ─── PRODUCT TABLE ────────────────────────────────────────────────────────────
function ProductTable({ onEdit, onDelete }) {
  const { products, loading, error, query, updateQuery, meta } = useProducts();

  const SortBtn = ({ field, label }) => {
    const active = query.sortBy === field;
    return (
      <button
        onClick={() => updateQuery({ sortBy: field, order: active && query.order === "asc" ? "desc" : "asc", page: 1 })}
        className={`flex items-center gap-1 group ${active ? "text-indigo-600" : "text-gray-400 hover:text-gray-700"}`}
      >
        {label}
        <span className="text-[10px]">{active ? (query.order === "asc" ? "▲" : "▼") : "⇅"}</span>
      </button>
    );
  };

  if (error) return (
    <div className="flex flex-col items-center justify-center py-20 text-center">
      <p className="text-4xl mb-3">⚠️</p>
      <p className="font-semibold text-gray-700">Failed to load products</p>
      <p className="text-sm text-gray-400 mt-1">{error}</p>
      <p className="text-xs text-gray-300 mt-2">Make sure your backend is running at http://localhost:5000</p>
    </div>
  );

  if (loading) return (
    <div className="flex items-center justify-center py-24 gap-3">
      <div className="w-5 h-5 border-2 border-indigo-400 border-t-transparent rounded-full animate-spin" />
      <span className="text-sm text-gray-400">Loading products…</span>
    </div>
  );

  if (!products.length) return (
    <div className="flex flex-col items-center justify-center py-20 text-center">
      <p className="text-5xl mb-3">📦</p>
      <p className="font-semibold text-gray-700">No products found</p>
      <p className="text-sm text-gray-400 mt-1">Try adjusting your search or add a new product.</p>
    </div>
  );

  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-gray-100 bg-gray-50/70">
            <th className="text-left px-4 py-3 font-semibold text-gray-500 text-xs uppercase tracking-wider">
              <SortBtn field="name" label="Product" />
            </th>
            <th className="text-left px-4 py-3 font-semibold text-gray-500 text-xs uppercase tracking-wider">Category</th>
            <th className="text-left px-4 py-3 font-semibold text-gray-500 text-xs uppercase tracking-wider">
              <SortBtn field="price" label="Price" />
            </th>
            <th className="text-left px-4 py-3 font-semibold text-gray-500 text-xs uppercase tracking-wider">
              <SortBtn field="stock" label="Stock" />
            </th>
            <th className="text-left px-4 py-3 font-semibold text-gray-500 text-xs uppercase tracking-wider hidden md:table-cell">Description</th>
            <th className="px-4 py-3" />
          </tr>
        </thead>
        <tbody>
          {products.map((p, i) => (
            <tr key={p.id} className={`border-b border-gray-50 hover:bg-indigo-50/40 transition group ${i % 2 === 0 ? "" : "bg-gray-50/30"}`}>
              <td className="px-4 py-3">
                <span className="font-semibold text-gray-800">{p.name}</span>
              </td>
              <td className="px-4 py-3"><Badge cat={p.category} /></td>
              <td className="px-4 py-3 font-mono font-medium text-gray-700">${p.price.toFixed(2)}</td>
              <td className="px-4 py-3">
                <span className={`font-semibold ${p.stock < 20 ? "text-red-500" : p.stock < 50 ? "text-amber-500" : "text-emerald-600"}`}>
                  {p.stock}
                  {p.stock < 20 && <span className="ml-1 text-[10px] bg-red-100 text-red-500 rounded px-1">Low</span>}
                </span>
              </td>
              <td className="px-4 py-3 text-gray-400 text-xs max-w-[180px] truncate hidden md:table-cell">{p.description || "—"}</td>
              <td className="px-4 py-3">
                <div className="flex gap-2 justify-end opacity-0 group-hover:opacity-100 transition">
                  <button
                    onClick={() => onEdit(p)}
                    className="p-1.5 rounded-lg hover:bg-indigo-100 text-indigo-500 hover:text-indigo-700 transition text-base"
                    title="Edit"
                  >✎</button>
                  <button
                    onClick={() => onDelete(p)}
                    className="p-1.5 rounded-lg hover:bg-red-100 text-red-400 hover:text-red-600 transition text-base"
                    title="Delete"
                  >🗑</button>
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      {/* Pagination */}
      <div className="flex items-center justify-between px-4 py-3 border-t border-gray-100 mt-1">
        <p className="text-xs text-gray-400">
          Showing {Math.min((meta.page - 1) * meta.limit + 1, meta.total)}–{Math.min(meta.page * meta.limit, meta.total)} of {meta.total} products
        </p>
        <div className="flex gap-1">
          <button
            disabled={meta.page <= 1}
            onClick={() => updateQuery({ page: meta.page - 1 })}
            className="px-3 py-1.5 rounded-lg text-xs font-medium border border-gray-200 hover:bg-gray-50 disabled:opacity-40 disabled:cursor-not-allowed transition"
          >← Prev</button>
          {Array.from({ length: meta.totalPages }, (_, i) => i + 1).slice(
            Math.max(0, meta.page - 3),
            Math.min(meta.totalPages, meta.page + 2)
          ).map((n) => (
            <button
              key={n}
              onClick={() => updateQuery({ page: n })}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition ${n === meta.page ? "bg-indigo-600 text-white border-indigo-600" : "border-gray-200 hover:bg-gray-50"}`}
            >{n}</button>
          ))}
          <button
            disabled={meta.page >= meta.totalPages}
            onClick={() => updateQuery({ page: meta.page + 1 })}
            className="px-3 py-1.5 rounded-lg text-xs font-medium border border-gray-200 hover:bg-gray-50 disabled:opacity-40 disabled:cursor-not-allowed transition"
          >Next →</button>
        </div>
      </div>
    </div>
  );
}

// ─── MAIN APP ─────────────────────────────────────────────────────────────────
function App() {
  const [modal, setModal] = useState({ open: false, product: null });
  const [deleteTarget, setDeleteTarget] = useState(null);
  const { stats, query, updateQuery, meta } = useProducts();
  const searchRef = useRef();

  // Debounced search
  const debounce = useRef(null);
  const handleSearch = (val) => {
    clearTimeout(debounce.current);
    debounce.current = setTimeout(() => updateQuery({ search: val, page: 1 }), 300);
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 via-indigo-50/30 to-white font-sans">
      {/* Header */}
      <header className="bg-white border-b border-gray-100 sticky top-0 z-30 shadow-sm">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="text-xl">📦</span>
            <span className="font-black text-gray-800 tracking-tight text-base">ProductHub</span>
            <span className="hidden sm:inline text-xs bg-indigo-100 text-indigo-600 font-semibold px-2 py-0.5 rounded-full ml-1">v1.0</span>
          </div>
          <button
            onClick={() => setModal({ open: true, product: null })}
            className="flex items-center gap-1.5 bg-indigo-600 text-white text-sm font-semibold px-4 py-2 rounded-lg hover:bg-indigo-700 active:scale-95 transition shadow-sm"
          >
            <span className="text-base leading-none">+</span> Add Product
          </button>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 py-6 flex flex-col gap-5">
        {/* Stats */}
        {stats && (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <StatCard label="Total Products" value={stats.total} sub="in catalog" color="border-indigo-100" />
            <StatCard label="Inventory Value" value={`$${stats.totalValue.toLocaleString()}`} sub="across all stock" color="border-emerald-100" />
            <StatCard label="Low Stock" value={stats.lowStock} sub="items below 20 units" color="border-red-100" />
            <StatCard label="Categories" value={stats.categories} sub="distinct categories" color="border-amber-100" />
          </div>
        )}

        {/* Filters */}
        <div className="bg-white rounded-xl border border-gray-100 shadow-sm p-4 flex flex-wrap gap-3 items-center">
          {/* Search */}
          <div className="flex-1 min-w-[180px] relative">
            <span className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-300 text-sm">🔍</span>
            <input
              ref={searchRef}
              type="search"
              placeholder="Search products…"
              defaultValue={query.search}
              onChange={(e) => handleSearch(e.target.value)}
              className="w-full pl-8 pr-3 py-2 border border-gray-200 rounded-lg text-sm outline-none focus:ring-2 focus:ring-indigo-300"
            />
          </div>

          {/* Category */}
          <select
            value={query.category}
            onChange={(e) => updateQuery({ category: e.target.value, page: 1 })}
            className="border border-gray-200 rounded-lg px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-indigo-300 bg-white"
          >
            <option value="">All Categories</option>
            {meta.categories.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>

          {/* Per page */}
          <select
            value={query.limit}
            onChange={(e) => updateQuery({ limit: Number(e.target.value), page: 1 })}
            className="border border-gray-200 rounded-lg px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-indigo-300 bg-white"
          >
            {[5, 8, 10, 20].map((n) => <option key={n} value={n}>{n} per page</option>)}
          </select>

          {(query.search || query.category) && (
            <button
              onClick={() => { updateQuery({ search: "", category: "", page: 1 }); if (searchRef.current) searchRef.current.value = ""; }}
              className="text-xs text-indigo-500 hover:text-indigo-700 font-medium border border-indigo-200 rounded-lg px-3 py-2 hover:bg-indigo-50 transition"
            >
              Clear filters ×
            </button>
          )}
        </div>

        {/* Table Card */}
        <div className="bg-white rounded-xl border border-gray-100 shadow-sm overflow-hidden">
          <ProductTable onEdit={(p) => setModal({ open: true, product: p })} onDelete={setDeleteTarget} />
        </div>
      </main>

      {/* Modals */}
      <ProductModal
        open={modal.open}
        initial={modal.product}
        onClose={() => setModal({ open: false, product: null })}
      />
      {deleteTarget && <DeleteConfirm product={deleteTarget} onClose={() => setDeleteTarget(null)} />}
    </div>
  );
}

// ─── ROOT ──────────────────────────────────────────────────────────────────────
export default function Root() {
  return (
    <ToastProvider>
      <ProductProvider>
        <App />
      </ProductProvider>
    </ToastProvider>
  );
}
