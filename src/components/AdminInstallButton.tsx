import { useState } from 'react';
import { Download, Share2, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface InstallAppButtonProps {
  variant?: 'sidebar' | 'header';
}

export function InstallAppButton({ variant = 'sidebar' }: InstallAppButtonProps) {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  // Hide when already launched as an installed standalone app
  if (isInstalled) {
    return null;
  }

  const handleClick = async () => {
    if (isInstallable) {
      await install();
      return;
    }
    setShowGuide(true);
  };

  return (
    <>
      {variant === 'header' ? (
        <button
          type="button"
          onClick={handleClick}
          aria-label="Установить приложение"
          title="Установить FLASHBAK CRM на устройство"
          className="inline-flex items-center justify-center gap-1.5 px-2.5 sm:px-3 py-1.5 sm:py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 text-[#1D4ED8] bg-[#EFF6FF] hover:bg-[#DBEAFE] border border-[#BFDBFE]"
        >
          <Download className="w-3.5 h-3.5 shrink-0" />
          <span className="hidden sm:inline">Установить</span>
        </button>
      ) : (
        <button
          type="button"
          onClick={handleClick}
          title="Установить FLASHBAK CRM на устройство"
          className="flex items-center justify-between gap-2.5 px-3 py-2.5 text-sm font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 text-[#1D4ED8] bg-[#EFF6FF]/60 hover:bg-[#EFF6FF] border border-[#BFDBFE]"
        >
          <span className="flex items-center gap-2.5">
            <Download className="w-4 h-4 shrink-0" />
            Установить
          </span>
        </button>
      )}

      {showGuide && (
        <div
          className="fixed inset-0 z-50 bg-[#0F172A]/45 flex items-center justify-center p-4"
          onClick={() => setShowGuide(false)}
        >
          <div
            className="w-full max-w-sm bg-white border border-[#E2E8F0] rounded-xl overflow-hidden shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 border-b border-[#E2E8F0] flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Smartphone className="w-4 h-4 text-[#1D4ED8]" />
                <h3 className="text-sm font-bold text-[#0F172A]">
                  Установка FLASHBAK CRM
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                aria-label="Закрыть подсказку"
                className="p-1 text-[#64748B] hover:text-[#0F172A]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-3 text-xs text-[#334155] leading-relaxed">
              {isIOS ? (
                <>
                  <p className="font-medium text-[#0F172A]">
                    Чтобы установить приложение на iPhone или iPad:
                  </p>
                  <ol className="list-decimal pl-4 space-y-1.5">
                    <li>
                      Нажмите кнопку{' '}
                      <span className="inline-flex items-center gap-1 font-semibold text-[#1D4ED8]">
                        <Share2 className="w-3.5 h-3.5" />
                        Поделиться
                      </span>{' '}
                      внизу или вверху экрана Safari.
                    </li>
                    <li>
                      Прокрутите меню вниз и выберите{' '}
                      <strong>«На экран „Домой“»</strong>.
                    </li>
                    <li>Нажмите <strong>«Добавить»</strong> в правом верхнем углу.</li>
                  </ol>
                </>
              ) : (
                <>
                  <p className="font-medium text-[#0F172A]">
                    Чтобы установить приложение на телефон или компьютер:
                  </p>
                  <ol className="list-decimal pl-4 space-y-1.5">
                    <li>
                      Откройте меню браузера (<strong>⋮</strong> в правом верхнем углу Chrome / Edge).
                    </li>
                    <li>
                      Выберите <strong>«Установить приложение»</strong> или{' '}
                      <strong>«Добавить на главный экран»</strong>.
                    </li>
                    <li>Подтвердите установку — иконка FLASHBAK появится рядом с другими приложениями.</li>
                  </ol>
                </>
              )}
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="w-full mt-2 px-4 py-2 text-xs font-semibold text-white bg-[#0F172A] hover:bg-[#1E293B] rounded-lg"
              >
                Понятно
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

export function AdminInstallButton() {
  return <InstallAppButton variant="sidebar" />;
}
