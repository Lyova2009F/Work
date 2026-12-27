import { useEffect, useRef, useState } from 'react';
import {
  Briefcase,
  Check,
  Copy,
  ExternalLink,
  Hand,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  RotateCw,
  Video,
  Volume2,
  VolumeX,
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

function formatSeconds(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) return '0:00';
  const total = Math.floor(sec);
  const mins = Math.floor(total / 60);
  const rem = total % 60;
  return `${mins}:${rem.toString().padStart(2, '0')}`;
}

export function TrainingSection({
  workerGroup,
  training,
  templates,
  portfolio,
  loading,
  onOpenTemplatesTab,
}: TrainingSectionProps) {
  const [expandedSlot, setExpandedSlot] = useState<number | null>(null);
  const [pointedSlot, setPointedSlot] = useState<number | null>(null);
  const [isPortrait, setIsPortrait] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return window.matchMedia('(orientation: portrait)').matches;
  });

  // Custom player state for direct MP4 videos inside expanded modal
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const lastTapRef = useRef<number>(0);
  const flashTimerRef = useRef<number | null>(null);
  const pointerTimerRef = useRef<number | null>(null);

  const [isPlaying, setIsPlaying] = useState(true);
  const [isMuted, setIsMuted] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [tapFlash, setTapFlash] = useState<'play' | 'pause' | null>(null);

  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [portfolioCopied, setPortfolioCopied] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const mq = window.matchMedia('(orientation: portrait)');
    const handleChange = () => setIsPortrait(mq.matches);
    mq.addEventListener?.('change', handleChange);
    return () => mq.removeEventListener?.('change', handleChange);
  }, []);

  useEffect(() => {
    if (expandedSlot === null) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setExpandedSlot(null);
      if (e.key === ' ' && videoRef.current) {
        e.preventDefault();
        toggleDirectPlayPause();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [expandedSlot]);

  useEffect(() => {
    return () => {
      if (flashTimerRef.current) window.clearTimeout(flashTimerRef.current);
      if (pointerTimerRef.current) window.clearTimeout(pointerTimerRef.current);
    };
  }, []);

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

  // Trigger pointing finger toward "Увеличить" button when tapping preview directly
  const handleBlockedPreviewTap = (slotIndex: number) => {
    setPointedSlot(slotIndex);
    if (pointerTimerRef.current) window.clearTimeout(pointerTimerRef.current);
    pointerTimerRef.current = window.setTimeout(() => {
      setPointedSlot((prev) => (prev === slotIndex ? null : prev));
    }, 3500);
  };

  // Video ONLY opens and starts playing when the user clicks "Увеличить"
  const handleOpenExpanded = (slot: VideoSlot) => {
    const parsed = parseVideoUrl(slot.url);
    if (parsed.kind === 'empty') return;
    if (parsed.kind === 'link') {
      window.open(parsed.originalUrl, '_blank', 'noopener,noreferrer');
      return;
    }

    setPointedSlot(null);
    setCurrentTime(0);
    setDuration(0);
    setIsPlaying(true);
    setTapFlash(null);
    setExpandedSlot(slot.index);
  };

  const showTapFeedback = (nextState: 'play' | 'pause') => {
    setTapFlash(nextState);
    if (flashTimerRef.current) window.clearTimeout(flashTimerRef.current);
    flashTimerRef.current = window.setTimeout(() => {
      setTapFlash(null);
    }, 650);
  };

  const toggleDirectPlayPause = () => {
    const el = videoRef.current;
    if (!el) return;
    if (el.paused) {
      void el.play();
      setIsPlaying(true);
      showTapFeedback('play');
    } else {
      el.pause();
      setIsPlaying(false);
      showTapFeedback('pause');
    }
  };

  // Double-tap handler for mobile touchscreens & double-click for desktop
  const handleVideoSurfaceTouchEnd = () => {
    const now = Date.now();
    if (now - lastTapRef.current < 320) {
      lastTapRef.current = 0;
      toggleDirectPlayPause();
    } else {
      lastTapRef.current = now;
    }
  };

  const handleToggleMute = () => {
    const el = videoRef.current;
    if (!el) return;
    el.muted = !el.muted;
    setIsMuted(el.muted);
  };

  const handleSeek = (value: number) => {
    const el = videoRef.current;
    if (!el) return;
    el.currentTime = value;
    setCurrentTime(value);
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
          2 обучающих видео · нажмите «Увеличить» для запуска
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

      {/* Main Split View: 2 Video Previews (locked until "Увеличить") + Templates */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        {/* Left: 2 Video Lessons */}
        <div className="xl:col-span-7 space-y-5">
          {slots.map((slot) => {
            const parsed = parseVideoUrl(slot.url);
            const isPointed = pointedSlot === slot.index;

            return (
              <article
                key={slot.index}
                className="bg-white border border-[#E2E8F0] rounded-xl overflow-hidden"
              >
                <div className="aspect-video bg-[#0F172A] relative flex items-center justify-center overflow-hidden">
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

                  {(parsed.kind === 'embed' || parsed.kind === 'direct') && (
                    <>
                      {/* Preview area: tapping here does NOT start playback; shows pointing finger toward "Увеличить" */}
                      <div
                        role="button"
                        tabIndex={0}
                        onClick={() => handleBlockedPreviewTap(slot.index)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            handleBlockedPreviewTap(slot.index);
                          }
                        }}
                        aria-label={`Сначала нажмите кнопку Увеличить для урока ${slot.index}`}
                        className="group w-full h-full relative flex items-center justify-center bg-[#0F172A] cursor-pointer select-none"
                      >
                        {parsed.kind === 'embed' && parsed.thumbnailUrl ? (
                          <img
                            src={parsed.thumbnailUrl}
                            alt={`Обложка видео: ${slot.title}`}
                            className="w-full h-full object-cover opacity-85"
                          />
                        ) : parsed.kind === 'direct' ? (
                          <video
                            preload="metadata"
                            muted
                            playsInline
                            src={parsed.src}
                            className="w-full h-full object-cover opacity-85 pointer-events-none"
                          />
                        ) : (
                          <div className="w-full h-full bg-gradient-to-br from-[#0F172A] via-[#1E293B] to-[#1D4ED8]/80" />
                        )}

                        <div
                          className={`absolute inset-0 transition-colors flex flex-col items-center justify-center gap-2.5 p-4 ${
                            isPointed ? 'bg-[#0F172A]/60' : 'bg-[#0F172A]/40'
                          }`}
                        >
                          {!isPointed ? (
                            <>
                              <span className="w-14 h-14 rounded-full bg-white/20 backdrop-blur-sm border border-white/40 text-white flex items-center justify-center">
                                <Play className="w-6 h-6 fill-white/90 ml-0.5" />
                              </span>
                              <span className="px-3 py-1 rounded-md bg-[#0F172A]/85 text-white text-xs font-medium text-center">
                                Урок {slot.index} · Для запуска нажмите «Увеличить»
                              </span>
                            </>
                          ) : (
                            <div className="px-4 py-2.5 rounded-xl bg-[#0F172A]/95 border border-[#60A5FA]/70 text-white text-xs sm:text-sm font-semibold shadow-xl text-center">
                              Сначала нажмите «Увеличить» справа внизу
                            </div>
                          )}
                        </div>
                      </div>

                      {/* Animated pointing finger pointing down-right straight at the "Увеличить" button */}
                      {isPointed && (
                        <div
                          aria-hidden="true"
                          className="pointer-events-none absolute bottom-14 right-7 z-20 flex flex-col items-center animate-bounce"
                        >
                          <div className="w-10 h-10 rounded-full bg-[#FACC15] text-[#0F172A] shadow-xl flex items-center justify-center border-2 border-white">
                            <Hand className="w-5 h-5 rotate-[145deg]" />
                          </div>
                        </div>
                      )}

                      {/* ONLY button that opens and starts the video */}
                      <button
                        type="button"
                        onClick={() => handleOpenExpanded(slot)}
                        aria-label={`Увеличить и включить видео: ${slot.title}`}
                        className={`absolute bottom-3 right-3 z-20 inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-white text-xs font-semibold shadow-lg transition-all cursor-pointer ${
                          isPointed
                            ? 'bg-[#1D4ED8] ring-4 ring-[#FACC15] scale-105'
                            : 'bg-[#1D4ED8] hover:bg-[#2563EB]'
                        }`}
                      >
                        <Maximize2 className="w-4 h-4 shrink-0" />
                        Увеличить
                      </button>
                    </>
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
                            onClick={() => handleOpenExpanded(slot)}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold text-[#1D4ED8] bg-[#EFF6FF] hover:bg-[#DBEAFE] border border-[#BFDBFE] rounded-lg transition-colors whitespace-nowrap"
                          >
                            <Maximize2 className="w-3.5 h-3.5" />
                            Увеличить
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

      {/* Expanded Full-Viewport Video Player Modal */}
      {expandedVideoSlot && expandedParsed && expandedParsed.kind !== 'empty' && (
        <div className="fixed inset-0 z-50 h-[100dvh] bg-black text-white flex flex-col justify-between">
          {/* Top Bar */}
          <div className="px-4 py-3 bg-[#0F172A] border-b border-white/10 flex items-center justify-between gap-3 shrink-0">
            <div className="min-w-0">
              <div className="text-sm font-semibold truncate">
                Урок {expandedVideoSlot.index}. {expandedVideoSlot.title}
              </div>
              {isPortrait && (
                <div className="text-[11px] text-[#FCD34D] flex items-center gap-1.5 mt-0.5">
                  <RotateCw className="w-3 h-3 shrink-0" />
                  Поверните телефон горизонтально для крупного просмотра
                </div>
              )}
            </div>
            <button
              type="button"
              onClick={() => setExpandedSlot(null)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-white/15 hover:bg-white/25 rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Minimize2 className="w-4 h-4" />
              Свернуть
            </button>
          </div>

          {/* Center Video Stage */}
          <div className="flex-1 min-h-0 relative flex items-center justify-center bg-black overflow-hidden">
            {expandedParsed.kind === 'direct' ? (
              <div
                className="relative w-full h-full flex items-center justify-center select-none"
                onDoubleClick={toggleDirectPlayPause}
                onTouchEnd={handleVideoSurfaceTouchEnd}
              >
                <video
                  ref={videoRef}
                  autoPlay
                  playsInline
                  src={expandedParsed.src}
                  onPlay={() => setIsPlaying(true)}
                  onPause={() => setIsPlaying(false)}
                  onLoadedMetadata={(e) => {
                    const el = e.currentTarget;
                    setDuration(Number.isFinite(el.duration) ? el.duration : 0);
                  }}
                  onDurationChange={(e) => {
                    const el = e.currentTarget;
                    setDuration(Number.isFinite(el.duration) ? el.duration : 0);
                  }}
                  onTimeUpdate={(e) => {
                    setCurrentTime(e.currentTarget.currentTime);
                  }}
                  onEnded={() => setIsPlaying(false)}
                  className="max-w-full max-h-full w-auto h-auto object-contain"
                />

                {/* Brief visual indicator on double-tap pause/play */}
                {tapFlash && (
                  <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                    <div className="w-16 h-16 rounded-full bg-black/65 border border-white/30 flex items-center justify-center">
                      {tapFlash === 'pause' ? (
                        <Pause className="w-8 h-8 text-white" />
                      ) : (
                        <Play className="w-8 h-8 text-white ml-1" />
                      )}
                    </div>
                  </div>
                )}
              </div>
            ) : (
              /* Fixed 16:9 aspect-video without h-full so YouTube/Vimeo controls ALWAYS stay at the bottom in vertical mode */
              <div className="w-full max-w-5xl max-h-full px-0 sm:px-4 flex items-center justify-center">
                <iframe
                  src={expandedParsed.src}
                  title={expandedVideoSlot.title}
                  className="w-full aspect-video max-h-[calc(100dvh-130px)] border-0 bg-black"
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen"
                  allowFullScreen
                  referrerPolicy="strict-origin-when-cross-origin"
                />
              </div>
            )}
          </div>

          {/* Strictly Bottom-Pinned Progress & Controls Bar */}
          {expandedParsed.kind === 'direct' ? (
            <div className="shrink-0 bg-[#0F172A] border-t border-white/10 px-4 pt-3 pb-[max(0.85rem,env(safe-area-inset-bottom))] space-y-2.5">
              {/* Scrubbable timeline strictly at the bottom */}
              <div className="flex items-center gap-3">
                <span className="text-[11px] font-mono tabular-nums text-[#CBD5E1] w-10 text-right shrink-0">
                  {formatSeconds(currentTime)}
                </span>
                <input
                  type="range"
                  min={0}
                  max={duration > 0 ? duration : 1}
                  step={0.1}
                  value={Math.min(currentTime, duration > 0 ? duration : 1)}
                  onChange={(e) => handleSeek(Number(e.target.value))}
                  aria-label="Позиция воспроизведения"
                  className="flex-1 h-1.5 accent-[#3B82F6] bg-white/25 rounded-full cursor-pointer"
                />
                <span className="text-[11px] font-mono tabular-nums text-[#CBD5E1] w-10 shrink-0">
                  {formatSeconds(duration)}
                </span>
              </div>

              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={toggleDirectPlayPause}
                    aria-label={isPlaying ? 'Пауза' : 'Воспроизвести'}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-[#1D4ED8] hover:bg-[#2563EB] text-white rounded-lg cursor-pointer"
                  >
                    {isPlaying ? (
                      <>
                        <Pause className="w-4 h-4" />
                        Пауза
                      </>
                    ) : (
                      <>
                        <Play className="w-4 h-4" />
                        Играть
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={handleToggleMute}
                    aria-label={isMuted ? 'Включить звук' : 'Выключить звук'}
                    className="inline-flex items-center justify-center w-8 h-8 rounded-lg bg-white/10 hover:bg-white/20 text-white cursor-pointer"
                  >
                    {isMuted ? (
                      <VolumeX className="w-4 h-4" />
                    ) : (
                      <Volume2 className="w-4 h-4" />
                    )}
                  </button>
                </div>
                <span className="text-[11px] text-[#94A3B8] text-right">
                  Два нажатия по видео — пауза / запуск
                </span>
              </div>
            </div>
          ) : (
            <div className="shrink-0 bg-[#0F172A] border-t border-white/10 px-4 py-2.5 pb-[max(0.75rem,env(safe-area-inset-bottom))] flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#CBD5E1]">
              <span>Панель времени и пауза находятся снизу видео</span>
              <a
                href={expandedParsed.originalUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 font-semibold text-[#60A5FA] hover:underline whitespace-nowrap"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                Открыть в приложении
              </a>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
