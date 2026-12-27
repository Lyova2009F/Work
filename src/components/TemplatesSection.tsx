import { useMemo, useState } from 'react';
import { Check, Copy, FileText, Search } from 'lucide-react';
import { getAudienceLabel, type TextTemplate } from '../types';

interface TemplatesSectionProps {
  templates: TextTemplate[];
  loading: boolean;
}

export function TemplatesSection({ templates, loading }: TemplatesSectionProps) {
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const categories = useMemo(() => {
    const set = new Set<string>();
    for (const item of templates) {
      if (item.category.trim()) set.add(item.category.trim());
    }
    return Array.from(set);
  }, [templates]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return templates.filter((item) => {
      if (categoryFilter !== 'all' && item.category.trim() !== categoryFilter) {
        return false;
      }
      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        item.content.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q)
      );
    });
  }, [templates, search, categoryFilter]);

  const handleCopy = async (template: TextTemplate) => {
    try {
      await navigator.clipboard.writeText(template.content);
    } catch {
      const textarea = document.createElement('textarea');
      textarea.value = template.content;
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand('copy');
      document.body.removeChild(textarea);
    }
    setCopiedId(template.id);
    window.setTimeout(() => {
      setCopiedId((prev) => (prev === template.id ? null : prev));
    }, 2000);
  };

  if (loading) {
    return (
      <div className="bg-white border border-[#E2E8F0] rounded-xl p-6 space-y-4 animate-pulse">
        <div className="h-5 bg-[#E2E8F0] rounded w-48" />
        <div className="h-28 bg-[#F1F5F9] rounded-xl" />
        <div className="h-28 bg-[#F1F5F9] rounded-xl" />
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="bg-white border border-[#E2E8F0] rounded-xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h2 className="text-base font-semibold text-[#0F172A]">
            Информация и готовые шаблоны
          </h2>
          <p className="text-xs text-[#64748B] mt-0.5">
            Нажмите «Копировать», чтобы мгновенно вставить текст в сообщение клиенту
          </p>
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
          {categories.length > 0 && (
            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="px-3 py-1.5 text-sm bg-white border border-[#CBD5E1] rounded-lg text-[#0F172A] focus:outline-none focus:border-[#1D4ED8]"
            >
              <option value="all">Все разделы</option>
              {categories.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          )}
          <div className="relative w-full sm:w-64">
            <Search className="w-4 h-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Поиск шаблона..."
              className="w-full pl-9 pr-3 py-1.5 text-sm bg-white border border-[#CBD5E1] rounded-lg text-[#0F172A] placeholder:text-[#94A3B8] focus:outline-none focus:border-[#1D4ED8]"
            />
          </div>
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="bg-white border border-[#E2E8F0] rounded-xl p-10 text-center space-y-2">
          <FileText className="w-8 h-8 text-[#94A3B8] mx-auto" />
          <p className="text-sm font-medium text-[#475569]">
            {templates.length === 0
              ? 'Шаблоны для работы с клиентами пока не добавлены'
              : 'Ничего не найдено по вашему запросу'}
          </p>
          {templates.length === 0 && (
            <p className="text-xs text-[#64748B]">
              Администратор скоро разместит здесь готовые тексты и скрипты общения.
            </p>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4">
          {filtered.map((item) => {
            const isCopied = copiedId === item.id;
            return (
              <article
                key={item.id}
                className="bg-white border border-[#E2E8F0] rounded-xl p-5 space-y-3"
              >
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                  <div className="space-y-1 min-w-0">
                    <h3 className="text-sm font-bold text-[#0F172A]">
                      {item.title}
                    </h3>
                    <div className="flex flex-wrap items-center gap-2 text-xs text-[#64748B]">
                      {item.category && (
                        <>
                          <span>{item.category}</span>
                          <span aria-hidden="true">·</span>
                        </>
                      )}
                      <span>{getAudienceLabel(item.audience)}</span>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => handleCopy(item)}
                    className={`inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg border transition-colors whitespace-nowrap shrink-0 ${
                      isCopied
                        ? 'bg-[#ECFDF5] border-[#16A34A] text-[#15803D]'
                        : 'bg-[#0F172A] hover:bg-[#1E293B] border-[#0F172A] text-white'
                    }`}
                  >
                    {isCopied ? (
                      <>
                        <Check className="w-3.5 h-3.5" />
                        Скопировано
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        Копировать текст
                      </>
                    )}
                  </button>
                </div>

                <div className="p-4 bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg text-sm text-[#1E293B] leading-relaxed whitespace-pre-wrap select-all">
                  {item.content}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
