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
  getProductPercentForGroup,
  getProductsForGroup,
  getWorkerGroupLabel,
  WORKER_GROUPS,
  type ProductAudience,
  type ProductRate,
  type WorkerGroup,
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
  const [activeGroup, setActiveGroup] = useState<WorkerGroup>('group_1');
  const [fallbackPercentInput, setFallbackPercentInput] = useState(String(defaultPercent));
  const [savingFallback, setSavingFallback] = useState(false);

  // Add new product / game form
  const [newName, setNewName] = useState('');
  const [newCategory, setNewCategory] = useState('Игры');
  const [newScope, setNewScope] = useState<'current' | 'all'>('current');
  const [newPercent, setNewPercent] = useState(String(defaultPercent));
  const [newOtherGroupPercent, setNewOtherGroupPercent] = useState(String(defaultPercent));
  const [adding, setAdding] = useState(false);
  const [seeding, setSeeding] = useState(false);

  // Quick inline rate edit keyed by `${productId}:${group}`
  const [rateDrafts, setRateDrafts] = useState<Record<string, string>>({});
  const [savingKey, setSavingKey] = useState<string | null>(null);

  // Full edit modal
  const [editing, setEditing] = useState<ProductRate | null>(null);
  const [editForm, setEditForm] = useState({
    name: '',
    category: '',
    group: 'all' as ProductAudience,
    percentGroup1: String(DEFAULT_COMMISSION_PERCENT),
    percentGroup2: String(DEFAULT_COMMISSION_PERCENT),
    active: true,
  });

  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const isSeeded = remoteProducts.length > 0;
  const allProducts = isSeeded
    ? remoteProducts
    : DEFAULT_PRODUCT_RATES.map((p) => ({
        ...p,
        groupPercents: { ...p.groupPercents },
      }));

  const displayedProducts = getProductsForGroup(allProducts, activeGroup, true);
  const group1Count = getProductsForGroup(allProducts, 'group_1', true).length;
  const group2Count = getProductsForGroup(allProducts, 'group_2', true).length;
  const otherGroup: WorkerGroup = activeGroup === 'group_1' ? 'group_2' : 'group_1';

  const getGroupScopeLabel = (group?: ProductAudience): string => {
    if (group === 'group_1') return 'Только Первая группа';
    if (group === 'group_2') return 'Только Вторая группа';
    return 'Обе группы (свой % у каждой)';
  };

  const buildBaseGroupPercents = (
    product: ProductRate,
    overrideGroup?: WorkerGroup,
    overridePercent?: number
  ): Record<WorkerGroup, number> => {
    const g1 = getProductPercentForGroup(product, 'group_1', defaultPercent);
    const g2 = getProductPercentForGroup(product, 'group_2', defaultPercent);
    return {
      group_1: overrideGroup === 'group_1' && overridePercent !== undefined ? overridePercent : g1,
      group_2: overrideGroup === 'group_2' && overridePercent !== undefined ? overridePercent : g2,
    };
  };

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
          group: 'all',
          groupPercents: {
            group_1: item.percent,
            group_2: item.percent,
          },
          active: true,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        added += 1;
      }
      onToast(
        added > 0
          ? `Сохранены базовые продукты для обеих групп (${added} шт.)`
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
    const currentPct = Number(newPercent);
    const otherPct = newScope === 'all' ? Number(newOtherGroupPercent) : currentPct;

    if (!name || !Number.isFinite(currentPct) || currentPct < 0 || currentPct > 100) return;
    if (!Number.isFinite(otherPct) || otherPct < 0 || otherPct > 100) return;

    const targetAudience: ProductAudience = newScope === 'all' ? 'all' : activeGroup;
    const groupPercents: Record<WorkerGroup, number> =
      newScope === 'all'
        ? {
            group_1: activeGroup === 'group_1' ? currentPct : otherPct,
            group_2: activeGroup === 'group_2' ? currentPct : otherPct,
          }
        : {
            group_1: activeGroup === 'group_1' ? currentPct : defaultPercent,
            group_2: activeGroup === 'group_2' ? currentPct : defaultPercent,
          };

    setAdding(true);
    try {
      if (!isSeeded) {
        for (const item of DEFAULT_PRODUCT_RATES) {
          await setDoc(doc(db, 'products', item.id), {
            name: item.name,
            category: item.category,
            percent: item.percent,
            group: 'all',
            groupPercents: {
              group_1: item.percent,
              group_2: item.percent,
            },
            active: true,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
      }

      await addDoc(collection(db, 'products'), {
        name,
        category,
        percent: currentPct,
        group: targetAudience,
        groupPercents,
        active: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setNewName('');
      onToast(
        targetAudience === 'all'
          ? `«${name}» добавлен (Гр. 1: ${groupPercents.group_1}%, Гр. 2: ${groupPercents.group_2}%)`
          : `«${name}» добавлен для «${getWorkerGroupLabel(activeGroup)}» (${currentPct}%)`
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'products');
    } finally {
      setAdding(false);
    }
  };

  const handleQuickSavePercent = async (product: ProductRate) => {
    const draftKey = `${product.id}:${activeGroup}`;
    const currentGroupPercent = getProductPercentForGroup(product, activeGroup, defaultPercent);
    const raw = rateDrafts[draftKey];
    const nextPercent = Number(raw !== undefined ? raw : currentGroupPercent);
    if (!Number.isFinite(nextPercent) || nextPercent < 0 || nextPercent > 100) return;

    setSavingKey(draftKey);
    try {
      if (!isSeeded) {
        for (const item of DEFAULT_PRODUCT_RATES) {
          const base = {
            group_1: item.percent,
            group_2: item.percent,
          };
          const nextGroupPercents =
            item.id === product.id ? { ...base, [activeGroup]: nextPercent } : base;
          await setDoc(doc(db, 'products', item.id), {
            name: item.name,
            category: item.category,
            percent: item.id === product.id ? nextPercent : item.percent,
            group: 'all',
            groupPercents: nextGroupPercents,
            active: true,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
      } else {
        const nextGroupPercents = buildBaseGroupPercents(product, activeGroup, nextPercent);
        await updateDoc(doc(db, 'products', product.id), {
          groupPercents: nextGroupPercents,
          percent: product.group === activeGroup ? nextPercent : product.percent,
          updatedAt: serverTimestamp(),
        });
      }

      setRateDrafts((prev) => {
        const copy = { ...prev };
        delete copy[draftKey];
        return copy;
      });
      onToast(
        `${getWorkerGroupLabel(activeGroup)} · «${product.name}»: ${nextPercent}%`
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `products/${product.id}`);
    } finally {
      setSavingKey(null);
    }
  };

  const handleSaveEdit = async (e: FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    const name = clampText(editForm.name, FIELD_LIMITS.productNameMax);
    const category = clampText(editForm.category, FIELD_LIMITS.productCategoryMax);
    const g1 = Number(editForm.percentGroup1);
    const g2 = Number(editForm.percentGroup2);
    if (!name || !Number.isFinite(g1) || g1 < 0 || g1 > 100) return;
    if (!Number.isFinite(g2) || g2 < 0 || g2 > 100) return;

    const fallbackMainPercent = editForm.group === 'group_2' ? g2 : g1;
    const groupPercents: Record<WorkerGroup, number> = {
      group_1: g1,
      group_2: g2,
    };

    try {
      if (!isSeeded) {
        for (const item of DEFAULT_PRODUCT_RATES) {
          const isTarget = item.id === editing.id;
          await setDoc(doc(db, 'products', item.id), {
            name: isTarget ? name : item.name,
            category: isTarget ? category : item.category,
            percent: isTarget ? fallbackMainPercent : item.percent,
            group: isTarget ? editForm.group : 'all',
            groupPercents: isTarget
              ? groupPercents
              : { group_1: item.percent, group_2: item.percent },
            active: isTarget ? editForm.active : true,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
      } else {
        await updateDoc(doc(db, 'products', editing.id), {
          name,
          category,
          group: editForm.group,
          percent: fallbackMainPercent,
          groupPercents,
          active: editForm.active,
          updatedAt: serverTimestamp(),
        });
      }
      setEditing(null);
      onToast(`Продукт «${name}» обновлён (Гр. 1: ${g1}%, Гр. 2: ${g2}%)`);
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
      {/* Group Selector Switcher */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {WORKER_GROUPS.map((group) => {
          const active = activeGroup === group.value;
          const count = group.value === 'group_1' ? group1Count : group2Count;
          return (
            <button
              key={group.value}
              type="button"
              onClick={() => {
                setActiveGroup(group.value);
                setConfirmDeleteId(null);
              }}
              className={`text-left p-4 rounded-xl border transition-all ${
                active
                  ? 'bg-[#EFF6FF] border-[#1D4ED8] shadow-sm'
                  : 'bg-white border-[#E2E8F0] hover:border-[#CBD5E1] hover:bg-[#F8FAFC]'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span
                  className={`text-sm font-bold ${
                    active ? 'text-[#1D4ED8]' : 'text-[#0F172A]'
                  }`}
                >
                  {group.label}
                </span>
                <span
                  className={`text-xs font-mono font-semibold tabular-nums ${
                    active ? 'text-[#1D4ED8]' : 'text-[#64748B]'
                  }`}
                >
                  {count} поз.
                </span>
              </div>
              <p className="text-xs text-[#64748B] mt-1">{group.description}</p>
            </button>
          );
        })}
      </div>

      {/* Add New Product / Game */}
      <form
        onSubmit={handleAddProduct}
        className="bg-white border border-[#E2E8F0] rounded-xl p-5 space-y-4"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-[#0F172A] flex items-center gap-2">
              <Layers className="w-4 h-4 text-[#1D4ED8]" />
              Добавить продукт для: {getWorkerGroupLabel(activeGroup)}
            </h2>
            <p className="text-xs text-[#64748B] mt-0.5">
              У каждой группы свой список услуг и свои личные проценты — при оплате ставка подставляется по группе сотрудника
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

        <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
          <div className="md:col-span-5">
            <label className="block text-xs font-medium text-[#475569] mb-1">
              Название цифрового продукта / игры *
            </label>
            <input
              type="text"
              required
              maxLength={FIELD_LIMITS.productNameMax}
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="Например: 2D платформер, Telegram-бот с оплатой, Сайт"
              className="w-full px-3.5 py-2 text-sm bg-white border border-[#CBD5E1] rounded-lg focus:outline-none focus:border-[#1D4ED8]"
            />
          </div>

          <div className="md:col-span-3">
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

          <div className="md:col-span-4">
            <label className="block text-xs font-medium text-[#475569] mb-1">
              Для каких групп
            </label>
            <select
              value={newScope}
              onChange={(e) => setNewScope(e.target.value as 'current' | 'all')}
              className="w-full px-3 py-2 text-sm bg-white border border-[#CBD5E1] rounded-lg focus:outline-none focus:border-[#1D4ED8]"
            >
              <option value="current">
                Только «{getWorkerGroupLabel(activeGroup)}»
              </option>
              <option value="all">Для обеих групп (раздельные %)</option>
            </select>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 pt-1">
          <div className="flex flex-wrap items-end gap-3">
            <div>
              <label className="block text-xs font-medium text-[#475569] mb-1">
                % для «{getWorkerGroupLabel(activeGroup)}» *
              </label>
              <div className="relative w-32">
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
            </div>

            {newScope === 'all' && (
              <div>
                <label className="block text-xs font-medium text-[#475569] mb-1">
                  % для «{getWorkerGroupLabel(otherGroup)}» *
                </label>
                <div className="relative w-32">
                  <input
                    type="number"
                    required
                    min={0}
                    max={100}
                    step={0.5}
                    value={newOtherGroupPercent}
                    onChange={(e) => setNewOtherGroupPercent(e.target.value)}
                    className="w-full pl-3 pr-7 py-2 text-sm font-mono tabular-nums bg-white border border-[#CBD5E1] rounded-lg focus:outline-none focus:border-[#1D4ED8]"
                  />
                  <Percent className="w-3.5 h-3.5 text-[#64748B] absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                </div>
              </div>
            )}
          </div>

          <button
            type="submit"
            disabled={adding || !newName.trim()}
            className="inline-flex items-center justify-center gap-1.5 px-5 py-2 text-sm font-semibold text-white bg-[#0F172A] hover:bg-[#1E293B] disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            Добавить продукт
          </button>
        </div>
      </form>

      {/* Product Rates List for Active Group */}
      <div className="bg-white border border-[#E2E8F0] rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-[#E2E8F0] flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h3 className="text-base font-semibold text-[#0F172A]">
              {getWorkerGroupLabel(activeGroup)} — продукты и проценты ({displayedProducts.length})
            </h3>
            <p className="text-xs text-[#64748B] mt-0.5">
              Изменяйте процент прямо в строке и нажимайте «Ок» — ставка обновится только для этой группы
            </p>
          </div>
        </div>

        {displayedProducts.length === 0 ? (
          <div className="p-8 text-center text-sm text-[#64748B]">
            Для этой группы пока нет продуктов. Добавьте первую позицию выше.
          </div>
        ) : (
          <div className="divide-y divide-[#E2E8F0]">
            {displayedProducts.map((product) => {
              const groupPercent = getProductPercentForGroup(product, activeGroup, defaultPercent);
              const otherPercent = getProductPercentForGroup(product, otherGroup, defaultPercent);
              const draftKey = `${product.id}:${activeGroup}`;
              const draftValue =
                rateDrafts[draftKey] !== undefined ? rateDrafts[draftKey] : String(groupPercent);
              const hasUnsavedRate =
                rateDrafts[draftKey] !== undefined && Number(rateDrafts[draftKey]) !== groupPercent;
              const isShared = (product.group ?? 'all') === 'all';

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
                    <div className="flex flex-wrap items-center gap-2 text-xs text-[#64748B]">
                      <span>{product.category || 'Без категории'}</span>
                      <span aria-hidden="true">·</span>
                      <span>{getGroupScopeLabel(product.group)}</span>
                      {isShared && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono tabular-nums text-[#475569]">
                            {otherGroup === 'group_1' ? 'Гр. 1' : 'Гр. 2'}: {otherPercent}%
                          </span>
                        </>
                      )}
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
                              [draftKey]: e.target.value,
                            }))
                          }
                          aria-label={`Процент для ${product.name} (${getWorkerGroupLabel(activeGroup)})`}
                          className="w-full pl-3 pr-7 py-1.5 text-sm font-mono font-semibold tabular-nums bg-white border border-[#CBD5E1] rounded-lg focus:outline-none focus:border-[#1D4ED8]"
                        />
                        <Percent className="w-3 h-3 text-[#64748B] absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      </div>

                      <button
                        type="button"
                        disabled={savingKey === draftKey}
                        onClick={() => handleQuickSavePercent(product)}
                        title={`Сохранить процент для ${getWorkerGroupLabel(activeGroup)}`}
                        className={`inline-flex items-center justify-center gap-1 px-2.5 py-1.5 text-xs font-semibold rounded-lg transition-colors ${
                          hasUnsavedRate
                            ? 'bg-[#16A34A] hover:bg-[#15803D] text-white'
                            : 'bg-[#F1F5F9] hover:bg-[#E2E8F0] text-[#334155]'
                        }`}
                      >
                        <Check className="w-3.5 h-3.5" />
                        {savingKey === draftKey ? '...' : 'Ок'}
                      </button>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        setEditing(product);
                        setEditForm({
                          name: product.name,
                          category: product.category || '',
                          group: product.group ?? 'all',
                          percentGroup1: String(
                            getProductPercentForGroup(product, 'group_1', defaultPercent)
                          ),
                          percentGroup2: String(
                            getProductPercentForGroup(product, 'group_2', defaultPercent)
                          ),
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
        )}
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
                Редактировать продукт и проценты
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
                    Доступность
                  </label>
                  <select
                    value={editForm.group}
                    onChange={(e) =>
                      setEditForm((f) => ({ ...f, group: e.target.value as ProductAudience }))
                    }
                    className="w-full px-3 py-2 text-sm bg-white border border-[#CBD5E1] rounded-lg"
                  >
                    <option value="all">Обе группы</option>
                    <option value="group_1">Только Первая группа</option>
                    <option value="group_2">Только Вторая группа</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#475569] mb-1">
                    Первая группа (%)
                  </label>
                  <input
                    type="number"
                    required={editForm.group !== 'group_2'}
                    disabled={editForm.group === 'group_2'}
                    min={0}
                    max={100}
                    step={0.5}
                    value={editForm.percentGroup1}
                    onChange={(e) =>
                      setEditForm((f) => ({ ...f, percentGroup1: e.target.value }))
                    }
                    className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-[#CBD5E1] rounded-lg disabled:bg-[#F1F5F9] disabled:text-[#94A3B8]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#475569] mb-1">
                    Вторая группа (%)
                  </label>
                  <input
                    type="number"
                    required={editForm.group !== 'group_1'}
                    disabled={editForm.group === 'group_1'}
                    min={0}
                    max={100}
                    step={0.5}
                    value={editForm.percentGroup2}
                    onChange={(e) =>
                      setEditForm((f) => ({ ...f, percentGroup2: e.target.value }))
                    }
                    className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-[#CBD5E1] rounded-lg disabled:bg-[#F1F5F9] disabled:text-[#94A3B8]"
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
