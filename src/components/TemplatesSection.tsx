import { useMemo, useState } from 'react';
import {
  Briefcase,
  Check,
  Copy,
  ExternalLink,
  FileText,
  Info,
  Search,
} from 'lucide-react';
import { FLASHBAK_SEND_RULES, isTemplateAllowedForGroup } from '../data/defaultTemplates';
import {
  getAudienceLabel,
  getWorkerGroupLabel,
  type PortfolioSettings,
  type TextTemplate,
  type WorkerGroup,
} from '../types';
import { isSafeHttpUrl } from '../utils/videoUrl';

interface TemplatesSectionProps {
  workerGroup: WorkerGroup;
  templates: TextTemplate[];
  portfolio: PortfolioSettings | null;
  loading: boolean;
}

export function TemplatesSection({
  workerGroup,
  templates,
  portfolio,
  loading,
}: TemplatesSectionProps) {
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [portfolioCopied, setPortfolioCopied] = useState(false);

  const groupLabel = getWorkerGroupLabel(workerGroup);
  const safePortfolioUrl =
    portfolio?.url && isSafeHttpUrl(portfolio.url) ? portfolio.url.trim() : '';

  // Strict guard: Group 1 never sees Б-items; Group 2 never sees А-items
  // (applies even when "Все разделы" is selected)
  const allowedTemplates = useMemo(() => {
    return templates.filter((item) => isTemplateAllowedForGroup(item, workerGroup));
  }, [templates, workerGroup]);

  const categories = useMemo(() => {
    const set = new Set<string>();
    for (const item of allowedTemplates) {
      if (item.category.trim()) set.add(item.category.trim());
    }
    return Array.from(set);
  }, [allowedTemplates]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return allowedTemplates.filter((item) => {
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
  }, [allowedTemplates, search, categoryFilter]);

  const copyText = async (text: string, onDone: () => void) => {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const textarea = document.createElement('textarea');
      textarea.value = text;
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand('copy');
      document.body.removeChild(textarea);
    }
    onDone();
  };

  const handleCopy = (template: TextTemplate) => {
    void copyText(template.content, () => {
      setCopiedId(template.id);
      window.setTimeout(() => {
        setCopiedId((prev) => (prev === template.id ? null : prev));
      }, 2000);
    });
  };

  const handleCopyPortfolio = () => {
    if (!safePortfolioUrl) return;
    void copyText(safePortfolioUrl, () => {
      setPortfolioCopied(true);
      window.setTimeout(() => setPortfolioCopied(false), 2000);
    });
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
      {/* Portfolio Link Card */}
      {safePortfolioUrl && (
        <div className="bg-[#0F172A] text-white rounded-xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-lg bg-[#1D4ED8] flex items-center justify-center shrink-0">
              <Briefcase className="w-5 h-5 text-white" />
            </div>
            <div className="min-w-0">
              <div className="text-sm font-bold truncate">
                {portfolio?.label || 'Портфолио компании FLASHBAK'}
              </div>
              <div className="text-xs text-[#CBD5E1] truncate">
                {safePortfolioUrl}
              </div>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleCopyPortfolio}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-white/10 hover:bg-white/20 rounded-lg transition-colors whitespace-nowrap"
            >
              {portfolioCopied ? (
                <>
                  <Check className="w-3.5 h-3.5" />
                  Скопировано
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" />
                  Копировать ссылку
                </>
              )}
            </button>
            <a
              href={safePortfolioUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#0F172A] bg-white hover:bg-[#F1F5F9] rounded-lg transition-colors whitespace-nowrap"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              Открыть
            </a>
          </div>
        </div>
      )}

      {/* Header + Search + Category Filter */}
      <div className="bg-white border border-[#E2E8F0] rounded-xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h2 className="text-base font-semibold text-[#0F172A]">
            Информация и шаблоны · {groupLabel}
          </h2>
          <p className="text-xs text-[#64748B] mt-0.5">
            Вам показаны только тексты вашей группы и общие шаблоны (В1–В8)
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

      {/* Sending Rules Reminder */}
      <div className="bg-[#EFF6FF] border border-[#BFDBFE] rounded-xl p-4 flex gap-3">
        <Info className="w-4 h-4 text-[#1D4ED8] shrink-0 mt-0.5" />
        <div className="space-y-1 text-xs text-[#1E3A8A]">
          <div className="font-semibold">Правила отправки сообщений</div>
          <ul className="list-disc pl-4 space-y-0.5 leading-relaxed">
            {FLASHBAK_SEND_RULES.map((rule) => (
              <li key={rule}>{rule}</li>
            ))}
          </ul>
        </div>
      </div>

      {/* Template Cards */}
      {filtered.length === 0 ? (
        <div className="bg-white border border-[#E2E8F0] rounded-xl p-10 text-center space-y-2">
          <FileText className="w-8 h-8 text-[#94A3B8] mx-auto" />
          <p className="text-sm font-medium text-[#475569]">
            Ничего не найдено по вашему запросу
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filtered.map((item) => {
            const isCopied = copiedId === item.id;
            return (
              <article
                key={item.id}
                className="bg-white border border-[#E2E8F0] rounded-xl p-5 space-y-3 flex flex-col"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="space-y-1 min-w-0">
                    <h3 className="text-sm font-bold text-[#0F172A] leading-snug">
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
                    className={`inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border transition-colors whitespace-nowrap shrink-0 ${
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
                        Копировать
                      </>
                    )}
                  </button>
                </div>

                <div className="flex-1 p-3.5 bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg text-sm text-[#1E293B] leading-relaxed whitespace-pre-wrap select-all">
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
