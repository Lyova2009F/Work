import { ExternalLink, PlayCircle, Video } from 'lucide-react';
import {
  getWorkerGroupLabel,
  type TrainingGroupDoc,
  type WorkerGroup,
} from '../types';
import { parseVideoUrl } from '../utils/videoUrl';

interface TrainingSectionProps {
  workerGroup: WorkerGroup;
  training: TrainingGroupDoc | null;
  loading: boolean;
}

interface VideoSlot {
  index: number;
  title: string;
  url: string;
  description: string;
}

export function TrainingSection({
  workerGroup,
  training,
  loading,
}: TrainingSectionProps) {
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

  if (loading) {
    return (
      <div className="bg-white border border-[#E2E8F0] rounded-xl p-6 space-y-4 animate-pulse">
        <div className="h-5 bg-[#E2E8F0] rounded w-48" />
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <div className="aspect-video bg-[#F1F5F9] rounded-xl" />
          <div className="aspect-video bg-[#F1F5F9] rounded-xl" />
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="bg-white border border-[#E2E8F0] rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h2 className="text-base font-semibold text-[#0F172A]">
            Обучающие материалы
          </h2>
          <p className="text-xs text-[#64748B] mt-0.5">
            Персональная подборка из 2 видеороликов для вашей группы ({groupLabel})
          </p>
        </div>
        <span className="text-xs font-mono font-medium text-[#1D4ED8] tabular-nums">
          {groupLabel} · 2 урока
        </span>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {slots.map((slot) => {
          const parsed = parseVideoUrl(slot.url);
          return (
            <article
              key={slot.index}
              className="bg-white border border-[#E2E8F0] rounded-xl overflow-hidden flex flex-col"
            >
              <div className="aspect-video bg-[#0F172A] relative flex items-center justify-center">
                {parsed.kind === 'embed' && (
                  <iframe
                    src={parsed.src}
                    title={slot.title}
                    className="w-full h-full border-0"
                    allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                    allowFullScreen
                    referrerPolicy="strict-origin-when-cross-origin"
                  />
                )}

                {parsed.kind === 'direct' && (
                  <video
                    controls
                    preload="metadata"
                    src={parsed.src}
                    className="w-full h-full object-contain bg-black"
                  >
                    Ваш браузер не поддерживает воспроизведение видео.
                  </video>
                )}

                {parsed.kind === 'link' && (
                  <div className="p-6 text-center space-y-3 bg-[#0F172A] text-white">
                    <PlayCircle className="w-10 h-10 mx-auto text-[#60A5FA]" />
                    <p className="text-sm font-medium">
                      Видео доступно по внешней ссылке
                    </p>
                    <a
                      href={parsed.originalUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-[#1D4ED8] hover:bg-[#1E40AF] text-white rounded-lg transition-colors"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      Открыть видео
                    </a>
                  </div>
                )}

                {parsed.kind === 'empty' && (
                  <div className="p-6 text-center space-y-2 bg-[#F8FAFC] text-[#64748B] w-full h-full flex flex-col items-center justify-center border-b border-[#E2E8F0]">
                    <Video className="w-9 h-9 text-[#94A3B8]" />
                    <p className="text-sm font-medium text-[#475569]">
                      Видеоролик ещё не добавлен
                    </p>
                    <p className="text-xs text-[#64748B]">
                      Администратор загрузит ссылку на урок {slot.index} для {groupLabel.toLowerCase()}
                    </p>
                  </div>
                )}
              </div>

              <div className="p-5 flex-1 flex flex-col justify-between gap-3">
                <div className="space-y-1.5">
                  <div className="flex items-start justify-between gap-3">
                    <h3 className="text-sm font-bold text-[#0F172A]">
                      Урок {slot.index}. {slot.title}
                    </h3>
                  </div>
                  {slot.description && (
                    <p className="text-xs text-[#475569] leading-relaxed whitespace-pre-line">
                      {slot.description}
                    </p>
                  )}
                </div>

                {parsed.kind !== 'empty' && (
                  <div className="pt-2 border-t border-[#F1F5F9] flex justify-end">
                    <a
                      href={parsed.originalUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 text-xs font-medium text-[#1D4ED8] hover:underline"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      Открыть в отдельной вкладке
                    </a>
                  </div>
                )}
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
}
