import { useState, type FormEvent } from 'react';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import {
  Check,
  Edit3,
  Layers,
  Percent,
  Plus,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../firebase';
import {
  clampText,
  DEFAULT_COMMISSION_PERCENT,
  DEFAULT_PRODUCT_RATES,
  FIELD_LIMITS,
  type ProductRate,
} from '../types';

interface AdminProductsManagerProps {
  remoteProducts: ProductRate[];
  defaultPercent: number;
  onSaveDefaultPercent: (nextPercent: number) => Promise<void>;
  onToast: (message: string) => void;
}

export function AdminProductsManager({
  remoteProducts,
  defaultPercent,
  onSaveDefaultPercent,
  onToast,
}: AdminProductsManagerProps) {
  const [fallbackPercentInput, setFallbackPercentInput] = useState(String(defaultPercent));
  const [savingFallback, setSavingFallback] = useState(false);

  // Add new product / game form
  const [newName, setNewName] = useState('');
  const [newCategory, setNewCategory] = useState('Игры');
  const [newPercent, setNewPercent] = useState(String(defaultPercent));
  const [adding, setAdding] = useState(false);
  const [seeding, setSeeding] = useState(false);

  // Quick inline rate edit
  const [rateDrafts, setRateDrafts] = useState<Record<string, string>>({});
  const [savingId, setSavingId] = useState<string | null>(null);

  // Full edit modal
  const [editing, setEditing] = useState<ProductRate | null>(null);
  const [editForm, setEditForm] = useState({
    name: '',
    category: '',
    percent: '20',
    active: true,
  });

  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const isSeeded = remoteProducts.length > 0;
  const displayedProducts = isSeeded
    ? remoteProducts
    : DEFAULT_PRODUCT_RATES.map((p) => ({ ...p }));

  const handleSaveFallback = async (e: FormEvent) => {
    e.preventDefault();
    const val = Number(fallbackPercentInput);
    if (!Number.isFinite(val) || val < 0 || val > 100) return;
    setSavingFallback(true);
    try {
      await onSaveDefaultPercent(val);
    } finally {
      setSavingFallback(false);
    }
  };

  const handleSeedDefaults = async () => {
    setSeeding(true);
    try {
      const existingIds = new Set(remoteProducts.map((p) => p.id));
      let added = 0;
      for (const item of DEFAULT_PRODUCT_RATES) {
        if (existingIds.has(item.id)) continue;
        await setDoc(doc(db, 'products', item.id), {
          name: item.name,
          category: item.category,
          percent: item.percent,
          active: true,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        added += 1;
      }
      onToast(
        added > 0
          ? `Загружены базовые продукты и ставки (${added} шт.)`
          : 'Все базовые продукты уже добавлены'
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'products');
    } finally {
      setSeeding(false);
    }
  };

  const handleAddProduct = async (e: FormEvent) => {
    e.preventDefault();
    const name = clampText(newName, FIELD_LIMITS.productNameMax);
    const category = clampText(newCategory, FIELD_LIMITS.productCategoryMax);
    const percent = Number(newPercent);
    if (!name || !Number.isFinite(percent) || percent < 0 || percent > 100) return;

    setAdding(true);
    try {
      // Ensure base 4 exist first when adding the first custom product so nothing disappears
      if (!isSeeded) {
        for (const item of DEFAULT_PRODUCT_RATES) {
          await setDoc(doc(db, 'products', item.id), {
            name: item.name,
            category: item.category,
            percent: item.percent,
            active: true,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
      }

      await addDoc(collection(db, 'products'), {
        name,
        category,
        percent,
        active: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setNewName('');
      onToast(`Продукт «${name}» добавлен (${percent}%)`);
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'products');
    } finally {
      setAdding(false);
    }
  };

  const handleQuickSavePercent = async (product: ProductRate) => {
    const raw = rateDrafts[product.id];
    const nextPercent = Number(raw !== undefined ? raw : product.percent);
    if (!Number.isFinite(nextPercent) || nextPercent < 0 || nextPercent > 100) return;

    setSavingId(product.id);
    try {
      if (!isSeeded) {
        // Persist all 4 defaults with the edited percent applied
        for (const item of DEFAULT_PRODUCT_RATES) {
          await setDoc(doc(db, 'products', item.id), {
            name: item.name,
            category: item.category,
            percent: item.id === product.id ? nextPercent : item.percent,
            active: true,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
      } else {
        await updateDoc(doc(db, 'products', product.id), {
          percent: nextPercent,
          updatedAt: serverTimestamp(),
        });
      }

      setRateDrafts((prev) => {
        const copy = { ...prev };
        delete copy[product.id];
        return copy;
      });
      onToast(`Ставка для «${product.name}»: ${nextPercent}%`);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `products/${product.id}`);
    } finally {
      setSavingId(null);
    }
  };

  const handleSaveEdit = async (e: FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    const name = clampText(editForm.name, FIELD_LIMITS.productNameMax);
    const category = clampText(editForm.category, FIELD_LIMITS.productCategoryMax);
    const percent = Number(editForm.percent);
    if (!name || !Number.isFinite(percent) || percent < 0 || percent > 100) return;

    try {
      if (!isSeeded) {
        for (const item of DEFAULT_PRODUCT_RATES) {
          const isTarget = item.id === editing.id;
          await setDoc(doc(db, 'products', item.id), {
            name: isTarget ? name : item.name,
            category: isTarget ? category : item.category,
            percent: isTarget ? percent : item.percent,
            active: isTarget ? editForm.active : true,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
      } else {
        await updateDoc(doc(db, 'products', editing.id), {
          name,
          category,
          percent,
          active: editForm.active,
          updatedAt: serverTimestamp(),
        });
      }
      setEditing(null);
      onToast(`Продукт «${name}» обновлён (${percent}%)`);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `products/${editing.id}`);
    }
  };

  const handleDelete = async (product: ProductRate) => {
    if (!isSeeded) return;
    try {
      await deleteDoc(doc(db, 'products', product.id));
      setConfirmDeleteId(null);
      onToast(`Продукт «${product.name}» удалён`);
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `products/${product.id}`);
    }
  };

  return (
    <div className="space-y-6">
      {/* Add New Product / Game */}
      <form
        onSubmit={handleAddProduct}
        className="bg-white border border-[#E2E8F0] rounded-xl p-5 space-y-4"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-[#0F172A] flex items-center gap-2">
              <Layers className="w-4 h-4 text-[#1D4ED8]" />
              Добавить вид продукта или игру
            </h2>
            <p className="text-xs text-[#64748B] mt-0.5">
              Для каждой позиции задаётся свой процент — при подтверждении оплаты ставка подставляется автоматически
            </p>
          </div>
          {!isSeeded && (
            <button
              type="button"
              disabled={seeding}
              onClick={handleSeedDefaults}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#1D4ED8] bg-[#EFF6FF] hover:bg-[#DBEAFE] rounded-lg transition-colors whitespace-nowrap"
            >
              <Sparkles className="w-3.5 h-3.5" />
              {seeding ? 'Сохранение...' : 'Сохранить базовые 4 позиции'}
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
          <div className="md:col-span-2">
            <label className="block text-xs font-medium text-[#475569] mb-1">
              Название продукта / игры *
            </label>
            <input
              type="text"
              required
              maxLength={FIELD_LIMITS.productNameMax}
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="Например: 2D платформер, Кликер игра, Интернет-магазин"
              className="w-full px-3.5 py-2 text-sm bg-white border border-[#CBD5E1] rounded-lg focus:outline-none focus:border-[#1D4ED8]"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[#475569] mb-1">
              Категория
            </label>
            <input
              type="text"
              maxLength={FIELD_LIMITS.productCategoryMax}
              value={newCategory}
              onChange={(e) => setNewCategory(e.target.value)}
              placeholder="Игры, Веб, Боты..."
              className="w-full px-3.5 py-2 text-sm bg-white border border-[#CBD5E1] rounded-lg focus:outline-none focus:border-[#1D4ED8]"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[#475569] mb-1">
              Процент сотруднику (%) *
            </label>
            <div className="flex gap-2">
              <div className="relative flex-1 min-w-0">
                <input
                  type="number"
                  required
                  min={0}
                  max={100}
                  step={0.5}
                  value={newPercent}
                  onChange={(e) => setNewPercent(e.target.value)}
                  className="w-full pl-3 pr-7 py-2 text-sm font-mono tabular-nums bg-white border border-[#CBD5E1] rounded-lg focus:outline-none focus:border-[#1D4ED8]"
                />
                <Percent className="w-3.5 h-3.5 text-[#64748B] absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              </div>
              <button
                type="submit"
                disabled={adding || !newName.trim()}
                className="inline-flex items-center gap-1 px-4 py-2 text-sm font-semibold text-white bg-[#0F172A] hover:bg-[#1E293B] disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap shrink-0"
              >
                <Plus className="w-4 h-4" />
                Добавить
              </button>
            </div>
          </div>
        </div>
      </form>

      {/* Product Rates List */}
      <div className="bg-white border border-[#E2E8F0] rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-[#E2E8F0] flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h3 className="text-base font-semibold text-[#0F172A]">
              Действующие продукты и проценты ({displayedProducts.length})
            </h3>
            <p className="text-xs text-[#64748B] mt-0.5">
              Меняйте процент прямо в строке и нажимайте галочку — ставка сразу обновится для всех
            </p>
          </div>
        </div>

        <div className="divide-y divide-[#E2E8F0]">
          {displayedProducts.map((product) => {
            const draftValue =
              rateDrafts[product.id] !== undefined
                ? rateDrafts[product.id]
                : String(product.percent);
            const hasUnsavedRate =
              rateDrafts[product.id] !== undefined &&
              Number(rateDrafts[product.id]) !== product.percent;

            return (
              <div
                key={product.id}
                className="p-4 sm:px-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-[#F8FAFC]/60 transition-colors"
              >
                <div className="min-w-0 space-y-0.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-bold text-[#0F172A]">
                      {product.name}
                    </span>
                    {!product.active && (
                      <span className="text-xs font-medium text-[#B91C1C]">
                        · Скрыто от сотрудников
                      </span>
                    )}
                  </div>
                  <div className="text-xs text-[#64748B]">
                    {product.category || 'Без категории'}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <div className="flex items-center gap-1.5">
                    <div className="relative w-24">
                      <input
                        type="number"
                        min={0}
                        max={100}
                        step={0.5}
                        value={draftValue}
                        onChange={(e) =>
                          setRateDrafts((prev) => ({
                            ...prev,
                            [product.id]: e.target.value,
                          }))
                        }
                        aria-label={`Процент для ${product.name}`}
                        className="w-full pl-3 pr-7 py-1.5 text-sm font-mono font-semibold tabular-nums bg-white border border-[#CBD5E1] rounded-lg focus:outline-none focus:border-[#1D4ED8]"
                      />
                      <Percent className="w-3 h-3 text-[#64748B] absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    </div>

                    <button
                      type="button"
                      disabled={savingId === product.id}
                      onClick={() => handleQuickSavePercent(product)}
                      title="Сохранить процент"
                      className={`inline-flex items-center justify-center gap-1 px-2.5 py-1.5 text-xs font-semibold rounded-lg transition-colors ${
                        hasUnsavedRate
                          ? 'bg-[#16A34A] hover:bg-[#15803D] text-white'
                          : 'bg-[#F1F5F9] hover:bg-[#E2E8F0] text-[#334155]'
                      }`}
                    >
                      <Check className="w-3.5 h-3.5" />
                      {savingId === product.id ? '...' : 'Ок'}
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      setEditing(product);
                      setEditForm({
                        name: product.name,
                        category: product.category || '',
                        percent: String(product.percent),
                        active: product.active !== false,
                      });
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-[#334155] bg-[#F8FAFC] hover:bg-[#F1F5F9] border border-[#E2E8F0] rounded-lg"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                    Ред.
                  </button>

                  {isSeeded &&
                    (confirmDeleteId === product.id ? (
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => handleDelete(product)}
                          className="px-2.5 py-1.5 text-xs font-semibold text-white bg-[#DC2626] rounded-lg"
                        >
                          Удалить
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="px-2 py-1.5 text-xs text-[#64748B]"
                        >
                          Нет
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(product.id)}
                        aria-label={`Удалить ${product.name}`}
                        className="p-1.5 text-[#94A3B8] hover:text-[#B91C1C]"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    ))}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Fallback Global Rate */}
      <form
        onSubmit={handleSaveFallback}
        className="bg-white border border-[#E2E8F0] rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
      >
        <div className="space-y-0.5">
          <div className="text-sm font-semibold text-[#0F172A]">
            Резервная ставка (если продукт не выбран)
          </div>
          <p className="text-xs text-[#64748B]">
            Используется только когда в заявке не указан конкретный вид продукта или игры (по умолчанию {DEFAULT_COMMISSION_PERCENT}%)
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <div className="relative w-24">
            <input
              type="number"
              min={0}
              max={100}
              step={0.5}
              value={fallbackPercentInput}
              onChange={(e) => setFallbackPercentInput(e.target.value)}
              className="w-full pl-3 pr-7 py-2 text-sm font-mono tabular-nums bg-white border border-[#CBD5E1] rounded-lg focus:outline-none focus:border-[#1D4ED8]"
            />
            <Percent className="w-3.5 h-3.5 text-[#64748B] absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          </div>
          <button
            type="submit"
            disabled={savingFallback}
            className="px-4 py-2 text-sm font-semibold text-white bg-[#1D4ED8] hover:bg-[#1E40AF] disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap"
          >
            {savingFallback ? 'Сохранение...' : 'Сохранить'}
          </button>
        </div>
      </form>

      {/* Edit Product Modal */}
      {editing && (
        <div className="fixed inset-0 z-50 bg-[#0F172A]/40 flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-white border border-[#E2E8F0] rounded-xl overflow-hidden shadow-lg">
            <div className="px-5 py-4 border-b border-[#E2E8F0] flex items-center justify-between">
              <h3 className="text-base font-semibold text-[#0F172A]">
                Редактировать продукт
              </h3>
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="p-1.5 text-[#64748B] hover:text-[#0F172A]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSaveEdit} className="p-5 space-y-3.5">
              <div>
                <label className="block text-xs font-medium text-[#475569] mb-1">
                  Название *
                </label>
                <input
                  type="text"
                  required
                  maxLength={FIELD_LIMITS.productNameMax}
                  value={editForm.name}
                  onChange={(e) => setEditForm((f) => ({ ...f, name: e.target.value }))}
                  className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#475569] mb-1">
                    Категория
                  </label>
                  <input
                    type="text"
                    maxLength={FIELD_LIMITS.productCategoryMax}
                    value={editForm.category}
                    onChange={(e) => setEditForm((f) => ({ ...f, category: e.target.value }))}
                    className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#475569] mb-1">
                    Процент (%) *
                  </label>
                  <input
                    type="number"
                    required
                    min={0}
                    max={100}
                    step={0.5}
                    value={editForm.percent}
                    onChange={(e) => setEditForm((f) => ({ ...f, percent: e.target.value }))}
                    className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-[#CBD5E1] rounded-lg"
                  />
                </div>
              </div>

              <label className="inline-flex items-center gap-2 text-xs text-[#334155] cursor-pointer">
                <input
                  type="checkbox"
                  checked={editForm.active}
                  onChange={(e) => setEditForm((f) => ({ ...f, active: e.target.checked }))}
                />
                Показывать сотрудникам при отправке заявки
              </label>

              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setEditing(null)}
                  className="px-4 py-2 text-sm text-[#475569]"
                >
                  Отмена
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-sm font-semibold text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-lg"
                >
                  Сохранить
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
