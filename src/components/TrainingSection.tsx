import { useEffect, useRef, useState } from 'react';
import {
  Briefcase,
  Check,
  Copy,
  ExternalLink,
  Maximize2,
  Minimize2,
  Play,
  RotateCw,
  Video,
  X,
} from 'lucide-react';
import {
  getWorkerGroupLabel,
  WORKER_GROUPS,
  type PortfolioSettings,
  type TextTemplate,
  type TrainingGroupDoc,
  type WorkerGroup,
} from '../types';
import { isSafeHttpUrl, parseVideoUrl } from '../utils/videoUrl';

interface TrainingSectionProps {
  workerGroup: WorkerGroup;
  training: TrainingGroupDoc | null;
  templates: TextTemplate[];
  portfolio: PortfolioSettings | null;
  loading: boolean;
  onOpenTemplatesTab: () => void;
}

interface VideoSlot {
  index: number;
  title: string;
  url: string;
  description: string;
}

interface FullscreenCapableElement extends HTMLElement {
  webkitRequestFullscreen?: () => Promise<void> | void;
}

interface FullscreenCapableVideo extends HTMLVideoElement {
  webkitEnterFullscreen?: () => void;
}

interface OrientationCapableScreen extends Screen {
  orientation: ScreenOrientation & {
    lock?: (orientation: string) => Promise<void>;
  };
}

export function TrainingSection({
  workerGroup,
  training,
  templates,
  portfolio,
  loading,
  onOpenTemplatesTab,
}: TrainingSectionProps) {
  const [playingSlot, setPlayingSlot] = useState<number | null>(null);
  const [expandedSlot, setExpandedSlot] = useState<number | null>(null);
  const [isPortrait, setIsPortrait] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return window.matchMedia('(orientation: portrait)').matches;
  });
  const [rotateHintSlot, setRotateHintSlot] = useState<number | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [portfolioCopied, setPortfolioCopied] = useState(false);

  const playerContainerRefs = useRef<Record<number, HTMLDivElement | null>>({});
  const videoElementRefs = useRef<Record<number, HTMLVideoElement | null>>({});

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const mq = window.matchMedia('(orientation: portrait)');
    const handleChange = () => {
      setIsPortrait(mq.matches);
      if (!mq.matches) {
        setRotateHintSlot(null);
      }
    };
    mq.addEventListener?.('change', handleChange);
    return () => mq.removeEventListener?.('change', handleChange);
  }, []);

  useEffect(() => {
    if (expandedSlot === null) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setExpandedSlot(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [expandedSlot]);

  const groupMeta =
    WORKER_GROUPS.find((g) => g.value === workerGroup) ?? WORKER_GROUPS[0];
  const groupLabel = getWorkerGroupLabel(workerGroup);

  const slots: VideoSlot[] = [
    {
      index: 1,
      title: training?.video1Title?.trim() || 'Обучающее видео 1',
      url: training?.video1Url?.trim() || '',
      description: training?.video1Description?.trim() || '',
    },
    {
      index: 2,
      title: training?.video2Title?.trim() || 'Обучающее видео 2',
      url: training?.video2Url?.trim() || '',
      description: training?.video2Description?.trim() || '',
    },
  ];

  // Strict client-side guard: never show the opposite group's templates
  const visibleTemplates = templates.filter(
    (item) => item.audience === 'all' || item.audience === workerGroup
  );

  const safePortfolioUrl =
    portfolio?.url && isSafeHttpUrl(portfolio.url) ? portfolio.url.trim() : '';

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

  const handleCopyTemplate = (template: TextTemplate) => {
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

  const handleExpandVideo = async (slot: VideoSlot) => {
    const parsed = parseVideoUrl(slot.url);
    if (parsed.kind === 'empty') return;

    if (parsed.kind === 'link') {
      window.open(parsed.originalUrl, '_blank', 'noopener,noreferrer');
      return;
    }

    if (parsed.kind === 'embed' && playingSlot !== slot.index) {
      setPlayingSlot(slot.index);
    }

    // Attempt native fullscreen first (best UX on Android/Desktop/iOS direct video)
    const videoEl = videoElementRefs.current[slot.index] as FullscreenCapableVideo | null;
    const containerEl = playerContainerRefs.current[slot.index] as FullscreenCapableElement | null;

    let enteredNativeFullscreen = false;
    try {
      if (parsed.kind === 'direct' && videoEl?.webkitEnterFullscreen) {
        videoEl.webkitEnterFullscreen();
        enteredNativeFullscreen = true;
      } else if (containerEl?.requestFullscreen) {
        await containerEl.requestFullscreen();
        enteredNativeFullscreen = true;
      } else if (containerEl?.webkitRequestFullscreen) {
        await containerEl.webkitRequestFullscreen();
        enteredNativeFullscreen = true;
      }
    } catch {
      enteredNativeFullscreen = false;
    }

    if (enteredNativeFullscreen) {
      // Gently request landscape orientation when supported (e.g. Android Chrome)
      try {
        const scr = window.screen as OrientationCapableScreen;
        await scr.orientation?.lock?.('landscape');
      } catch {
        if (window.matchMedia('(orientation: portrait)').matches) {
          setRotateHintSlot(slot.index);
        }
      }
      return;
    }

    // Fallback when native fullscreen isn't allowed (e.g. iOS Safari with iframe):
    // open full-viewport in-app player with a clear rotate prompt if held vertically
    setExpandedSlot(slot.index);
    if (window.matchMedia('(orientation: portrait)').matches) {
      setRotateHintSlot(slot.index);
    }
  };

  const expandedVideoSlot =
    expandedSlot !== null ? slots.find((s) => s.index === expandedSlot) ?? null : null;
  const expandedParsed = expandedVideoSlot ? parseVideoUrl(expandedVideoSlot.url) : null;

  if (loading) {
    return (
      <div className="bg-white border border-[#E2E8F0] rounded-xl p-6 space-y-4 animate-pulse">
        <div className="h-6 bg-[#E2E8F0] rounded w-64" />
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
          <div className="xl:col-span-7 space-y-4">
            <div className="aspect-video bg-[#F1F5F9] rounded-xl" />
          </div>
          <div className="xl:col-span-5 h-72 bg-[#F1F5F9] rounded-xl" />
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Prominent Group Banner */}
      <div className="bg-white border border-[#E2E8F0] rounded-xl p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2.5">
            <h2 className="text-lg font-bold text-[#0F172A]">
              Обучение · {groupLabel}
            </h2>
            <span className="text-xs font-mono font-semibold text-[#1D4ED8] bg-[#EFF6FF] border border-[#BFDBFE] rounded-md px-2 py-0.5 tabular-nums">
              {groupMeta.codesHint}
            </span>
          </div>
          <p className="text-xs text-[#475569]">{groupMeta.description}</p>
        </div>
        <span className="text-xs font-medium text-[#64748B] whitespace-nowrap">
          2 обучающих видео · вертикально и горизонтально
        </span>
      </div>

      {/* Portfolio Bar */}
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
                  Копировать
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

      {/* Main Split View: 2 Videos with Covers + Ready-to-copy Templates Right Beside Them */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        {/* Left: 2 Video Lessons */}
        <div className="xl:col-span-7 space-y-5">
          {slots.map((slot) => {
            const parsed = parseVideoUrl(slot.url);
            const isPlaying = playingSlot === slot.index;
            const showRotateHint = rotateHintSlot === slot.index && isPortrait;

            return (
              <article
                key={slot.index}
                className="bg-white border border-[#E2E8F0] rounded-xl overflow-hidden"
              >
                <div
                  ref={(el) => {
                    playerContainerRefs.current[slot.index] = el;
                  }}
                  className="aspect-video bg-[#0F172A] relative flex items-center justify-center overflow-hidden"
                >
                  {parsed.kind === 'empty' && (
                    <div className="p-6 text-center space-y-2 bg-[#F8FAFC] text-[#64748B] w-full h-full flex flex-col items-center justify-center border-b border-[#E2E8F0]">
                      <Video className="w-9 h-9 text-[#94A3B8]" />
                      <p className="text-sm font-medium text-[#475569]">
                        Видеоролик {slot.index} ещё не добавлен
                      </p>
                      <p className="text-xs text-[#64748B]">
                        Администратор скоро добавит ссылку для {groupLabel.toLowerCase()}
                      </p>
                    </div>
                  )}

                  {parsed.kind === 'direct' && (
                    <video
                      ref={(el) => {
                        videoElementRefs.current[slot.index] = el;
                      }}
                      controls
                      playsInline
                      preload="metadata"
                      src={parsed.src}
                      className="w-full h-full object-contain bg-black"
                    >
                      Ваш браузер не поддерживает воспроизведение видео.
                    </video>
                  )}

                  {parsed.kind === 'embed' && !isPlaying && (
                    <>
                      <button
                        type="button"
                        onClick={() => setPlayingSlot(slot.index)}
                        className="group w-full h-full relative flex items-center justify-center bg-[#0F172A] cursor-pointer"
                        aria-label={`Воспроизвести: ${slot.title}`}
                      >
                        {parsed.thumbnailUrl ? (
                          <img
                            src={parsed.thumbnailUrl}
                            alt={`Обложка видео: ${slot.title}`}
                            className="w-full h-full object-cover opacity-90 group-hover:opacity-100 group-hover:scale-[1.02] transition-all duration-300"
                          />
                        ) : (
                          <div className="w-full h-full bg-gradient-to-br from-[#0F172A] via-[#1E293B] to-[#1D4ED8]/80 flex items-center justify-center" />
                        )}
                        <div className="absolute inset-0 bg-[#0F172A]/35 group-hover:bg-[#0F172A]/20 transition-colors flex flex-col items-center justify-center gap-3 p-4">
                          <span className="w-16 h-16 rounded-full bg-[#1D4ED8] group-hover:bg-[#2563EB] text-white flex items-center justify-center shadow-lg transition-transform group-hover:scale-105">
                            <Play className="w-7 h-7 fill-white ml-0.5" />
                          </span>
                          <span className="px-3 py-1 rounded-md bg-[#0F172A]/80 text-white text-xs font-semibold">
                            Урок {slot.index} · Нажмите для просмотра
                          </span>
                        </div>
                      </button>

                      {/* Bottom-right quick expand button */}
                      <button
                        type="button"
                        onClick={() => void handleExpandVideo(slot)}
                        aria-label={`Увеличить видео: ${slot.title}`}
                        title="Увеличить на весь экран"
                        className="absolute bottom-3 right-3 z-10 inline-flex items-center gap-1.5 px-2.5 py-2 rounded-lg bg-[#0F172A]/85 hover:bg-[#1D4ED8] text-white text-xs font-semibold shadow-md transition-colors"
                      >
                        <Maximize2 className="w-4 h-4" />
                        <span className="hidden sm:inline">Увеличить</span>
                      </button>
                    </>
                  )}

                  {parsed.kind === 'embed' && isPlaying && (
                    <iframe
                      src={parsed.src}
                      title={slot.title}
                      className="w-full h-full border-0"
                      allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen"
                      allowFullScreen
                      referrerPolicy="strict-origin-when-cross-origin"
                    />
                  )}

                  {parsed.kind === 'link' && (
                    <div className="w-full h-full bg-gradient-to-br from-[#0F172A] via-[#1E293B] to-[#1D4ED8]/70 p-6 text-center flex flex-col items-center justify-center gap-3 text-white">
                      <span className="w-14 h-14 rounded-full bg-white/15 flex items-center justify-center">
                        <Play className="w-6 h-6 text-white ml-0.5" />
                      </span>
                      <p className="text-sm font-semibold">{slot.title}</p>
                      <a
                        href={parsed.originalUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-[#1D4ED8] hover:bg-[#2563EB] text-white rounded-lg transition-colors"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                        Открыть видео
                      </a>
                    </div>
                  )}
                </div>

                {/* Portrait rotation banner if device stayed vertical after expand attempt */}
                {showRotateHint && (
                  <div className="px-4 py-2.5 bg-[#FFFBEB] border-b border-[#FDE68A] flex items-center justify-between gap-2 text-xs text-[#92400E]">
                    <span className="inline-flex items-center gap-2 font-medium">
                      <RotateCw className="w-4 h-4 shrink-0 text-[#D97706]" />
                      Поверните телефон горизонтально, чтобы развернуть видео крупнее.
                    </span>
                    <button
                      type="button"
                      onClick={() => setRotateHintSlot(null)}
                      aria-label="Скрыть подсказку"
                      className="p-1 text-[#92400E]"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}

                <div className="p-4 sm:p-5 space-y-2.5">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <h3 className="text-sm font-bold text-[#0F172A]">
                      Урок {slot.index}. {slot.title}
                    </h3>
                    {parsed.kind !== 'empty' && (
                      <div className="flex items-center gap-2 shrink-0">
                        <a
                          href={parsed.originalUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-xs font-medium text-[#475569] hover:text-[#1D4ED8] hover:underline whitespace-nowrap"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                          Открыть отдельно
                        </a>
                        {(parsed.kind === 'embed' || parsed.kind === 'direct') && (
                          <button
                            type="button"
                            onClick={() => void handleExpandVideo(slot)}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold text-[#1D4ED8] bg-[#EFF6FF] hover:bg-[#DBEAFE] border border-[#BFDBFE] rounded-lg transition-colors whitespace-nowrap"
                          >
                            <Maximize2 className="w-3.5 h-3.5" />
                            На весь экран
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                  {slot.description && (
                    <p className="text-xs text-[#475569] leading-relaxed whitespace-pre-line">
                      {slot.description}
                    </p>
                  )}
                </div>
              </article>
            );
          })}
        </div>

        {/* Right: Quick Ready-to-Copy Templates Panel for THIS Group Only */}
        <aside className="xl:col-span-5 bg-white border border-[#E2E8F0] rounded-xl overflow-hidden xl:sticky xl:top-20">
          <div className="p-4 border-b border-[#E2E8F0] flex items-center justify-between gap-3">
            <div className="min-w-0">
              <h3 className="text-sm font-bold text-[#0F172A] truncate">
                Готовые тексты ({groupLabel})
              </h3>
              <p className="text-xs text-[#64748B]">
                Нажмите «Копировать» и замените слова в [скобках]
              </p>
            </div>
            <button
              type="button"
              onClick={onOpenTemplatesTab}
              className="text-xs font-semibold text-[#1D4ED8] hover:underline whitespace-nowrap shrink-0"
            >
              Все ({visibleTemplates.length})
            </button>
          </div>

          <div className="divide-y divide-[#E2E8F0] max-h-[680px] overflow-y-auto">
            {visibleTemplates.map((item) => {
              const isCopied = copiedId === item.id;
              return (
                <div key={item.id} className="p-4 space-y-2 hover:bg-[#F8FAFC]/70 transition-colors">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-[#0F172A] leading-snug">
                        {item.title}
                      </div>
                      <div className="text-[11px] text-[#64748B]">
                        {item.audience === 'all' ? 'Общий текст' : groupLabel}
                        {item.category ? ` · ${item.category}` : ''}
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleCopyTemplate(item)}
                      className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold rounded-md border transition-colors whitespace-nowrap shrink-0 ${
                        isCopied
                          ? 'bg-[#ECFDF5] border-[#16A34A] text-[#15803D]'
                          : 'bg-[#0F172A] hover:bg-[#1E293B] border-[#0F172A] text-white'
                      }`}
                    >
                      {isCopied ? (
                        <>
                          <Check className="w-3 h-3" />
                          Скопировано
                        </>
                      ) : (
                        <>
                          <Copy className="w-3 h-3" />
                          Копировать
                        </>
                      )}
                    </button>
                  </div>

                  <p className="text-xs text-[#334155] leading-relaxed whitespace-pre-wrap bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg p-2.5 select-all">
                    {item.content}
                  </p>
                </div>
              );
            })}
          </div>
        </aside>
      </div>

      {/* Expanded In-App Fullscreen Video Modal (portrait & landscape fallback) */}
      {expandedVideoSlot && expandedParsed && expandedParsed.kind !== 'empty' && (
        <div className="fixed inset-0 z-50 bg-black text-white flex flex-col">
          <div className="px-4 py-3 bg-[#0F172A] border-b border-white/10 flex items-center justify-between gap-3 shrink-0">
            <div className="min-w-0">
              <div className="text-sm font-semibold truncate">
                Урок {expandedVideoSlot.index}. {expandedVideoSlot.title}
              </div>
              {isPortrait && (
                <div className="text-[11px] text-[#FCD34D] flex items-center gap-1.5 mt-0.5">
                  <RotateCw className="w-3 h-3 shrink-0" />
                  Переверните телефон горизонтально для максимального размера
                </div>
              )}
            </div>
            <button
              type="button"
              onClick={() => setExpandedSlot(null)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-white/15 hover:bg-white/25 rounded-lg whitespace-nowrap shrink-0"
            >
              <Minimize2 className="w-4 h-4" />
              Свернуть
            </button>
          </div>

          <div className="flex-1 min-h-0 flex items-center justify-center bg-black p-2">
            {expandedParsed.kind === 'direct' ? (
              <video
                controls
                autoPlay
                playsInline
                src={expandedParsed.src}
                className="w-full h-full max-h-full object-contain"
              />
            ) : (
              <iframe
                src={expandedParsed.src}
                title={expandedVideoSlot.title}
                className="w-full h-full max-h-full aspect-video border-0"
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen"
                allowFullScreen
                referrerPolicy="strict-origin-when-cross-origin"
              />
            )}
          </div>
        </div>
      )}
    </div>
  );
}
