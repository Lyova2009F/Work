import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { addDoc, collection, doc, serverTimestamp, updateDoc } from 'firebase/firestore';
import { MessageSquare, Send } from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../firebase';
import {
  clampText,
  FIELD_LIMITS,
  formatDateTime,
  type ChatMessage,
  type Worker,
} from '../types';

interface ChatPanelProps {
  role: 'admin' | 'worker';
  messages: ChatMessage[];
  workers?: Worker[];
  selectedWorkerId: string;
  onSelectWorker?: (workerId: string) => void;
  workerDisplayName?: string;
}

export function ChatPanel({
  role,
  messages,
  workers = [],
  selectedWorkerId,
  onSelectWorker,
  workerDisplayName,
}: ChatPanelProps) {
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState('');
  const markedReadIdsRef = useRef<Set<string>>(new Set());
  const bottomRef = useRef<HTMLDivElement | null>(null);

  const threadMessages = useMemo(() => {
    return messages
      .filter((m) => m.workerId === selectedWorkerId)
      .sort((a, b) => {
        const ta = a.createdAt?.toMillis() ?? Date.now();
        const tb = b.createdAt?.toMillis() ?? Date.now();
        return ta - tb;
      });
  }, [messages, selectedWorkerId]);

  const unreadByWorkerId = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const msg of messages) {
      if (role === 'admin' && !msg.readByAdmin && msg.senderRole === 'worker') {
        counts[msg.workerId] = (counts[msg.workerId] || 0) + 1;
      }
    }
    return counts;
  }, [messages, role]);

  useEffect(() => {
    if (!selectedWorkerId) return;
    const unread = threadMessages.filter((msg) => {
      if (markedReadIdsRef.current.has(msg.id)) return false;
      return role === 'admin' ? !msg.readByAdmin : !msg.readByWorker;
    });

    if (unread.length === 0) return;

    for (const msg of unread) {
      markedReadIdsRef.current.add(msg.id);
      const patch = role === 'admin' ? { readByAdmin: true } : { readByWorker: true };
      updateDoc(doc(db, 'messages', msg.id), patch).catch((err) => {
        markedReadIdsRef.current.delete(msg.id);
        handleFirestoreError(err, OperationType.UPDATE, `messages/${msg.id}`);
      });
    }
  }, [threadMessages, selectedWorkerId, role]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [threadMessages.length, selectedWorkerId]);

  const activeWorkerName = useMemo(() => {
    if (role === 'worker') return 'Администратор';
    const found = workers.find((w) => w.id === selectedWorkerId);
    return found ? found.name : 'Выберите сотрудника';
  }, [role, workers, selectedWorkerId]);

  const handleSend = async (e: FormEvent) => {
    e.preventDefault();
    const cleaned = clampText(text, FIELD_LIMITS.messageTextMax);
    if (!cleaned || !selectedWorkerId) return;

    setSendError('');
    setSending(true);
    try {
      const senderName =
        role === 'admin'
          ? 'Администратор'
          : clampText(workerDisplayName || 'Сотрудник', FIELD_LIMITS.workerNameMax);

      await addDoc(collection(db, 'messages'), {
        workerId: selectedWorkerId,
        senderRole: role,
        senderName,
        text: cleaned,
        readByAdmin: role === 'admin',
        readByWorker: role === 'worker',
        createdAt: serverTimestamp(),
      });
      setText('');
    } catch (err) {
      setSendError('Не удалось отправить сообщение. Проверьте соединение.');
      handleFirestoreError(err, OperationType.CREATE, 'messages');
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="bg-white border border-[#E2E8F0] rounded-xl overflow-hidden flex flex-col md:flex-row min-h-[540px] max-h-[680px]">
      {role === 'admin' && (
        <aside className="w-full md:w-64 border-b md:border-b-0 md:border-r border-[#E2E8F0] bg-[#F8FAFC] flex flex-col">
          <div className="px-4 py-3 border-b border-[#E2E8F0]">
            <h3 className="text-sm font-semibold text-[#0F172A]">Сотрудники</h3>
          </div>
          <div className="divide-y divide-[#E2E8F0] overflow-y-auto flex-1">
            {workers.length === 0 ? (
              <div className="p-4 text-xs text-[#64748B]">
                Добавьте рабочих во вкладке «Рабочие и процент», чтобы начать переписку.
              </div>
            ) : (
              workers.map((w) => {
                const isSelected = w.id === selectedWorkerId;
                const unreadCount = unreadByWorkerId[w.id] || 0;
                return (
                  <button
                    key={w.id}
                    type="button"
                    onClick={() => onSelectWorker?.(w.id)}
                    className={`w-full text-left px-4 py-3 flex items-center justify-between gap-2 transition-colors ${
                      isSelected
                        ? 'bg-white text-[#0F172A] font-semibold'
                        : 'text-[#334155] hover:bg-white/70'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="text-sm truncate">{w.name}</div>
                      <div className="text-xs text-[#64748B] font-mono tabular-nums">
                        Код: {w.codeHint} · {w.active ? 'Активен' : 'Отключён'}
                      </div>
                    </div>
                    {unreadCount > 0 && (
                      <span className="text-xs font-mono font-semibold text-[#1D4ED8] tabular-nums shrink-0">
                        +{unreadCount}
                      </span>
                    )}
                  </button>
                );
              })
            )}
          </div>
        </aside>
      )}

      <div className="flex-1 flex flex-col min-w-0 bg-white">
        <div className="px-5 py-3.5 border-b border-[#E2E8F0] flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5 min-w-0">
            <MessageSquare className="w-4 h-4 text-[#1D4ED8] shrink-0" />
            <div className="min-w-0">
              <h3 className="text-sm font-semibold text-[#0F172A] truncate">
                {role === 'admin' ? `Диалог: ${activeWorkerName}` : 'Чат с администратором'}
              </h3>
              <p className="text-xs text-[#64748B]">
                {role === 'admin'
                  ? 'Сообщения доставляются сотруднику в реальном времени'
                  : 'Вопросы по заявкам, оплатам и указания от администратора'}
              </p>
            </div>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-3 bg-[#F8FAFC]/50">
          {!selectedWorkerId ? (
            <div className="h-full flex items-center justify-center text-sm text-[#64748B]">
              Выберите сотрудника в списке слева для начала переписки.
            </div>
          ) : threadMessages.length === 0 ? (
            <div className="h-full flex items-center justify-center text-sm text-[#64748B] text-center px-4">
              Сообщений пока нет. Напишите первое сообщение ниже.
            </div>
          ) : (
            threadMessages.map((msg) => {
              const isMine = msg.senderRole === role;
              return (
                <div
                  key={msg.id}
                  className={`flex flex-col ${isMine ? 'items-end' : 'items-start'}`}
                >
                  <div
                    className={`max-w-[82%] sm:max-w-[70%] rounded-xl px-4 py-2.5 border ${
                      isMine
                        ? 'bg-[#EFF6FF] border-[#BFDBFE] text-[#0F172A]'
                        : 'bg-white border-[#E2E8F0] text-[#0F172A]'
                    }`}
                  >
                    <div className="flex items-center gap-2 text-[11px] text-[#64748B] mb-1">
                      <span className="font-medium text-[#334155]">{msg.senderName}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">{formatDateTime(msg.createdAt)}</span>
                    </div>
                    <p className="text-sm whitespace-pre-wrap break-words leading-relaxed">
                      {msg.text}
                    </p>
                  </div>
                </div>
              );
            })
          )}
          <div ref={bottomRef} />
        </div>

        <form onSubmit={handleSend} className="p-4 border-t border-[#E2E8F0] bg-white space-y-2">
          {sendError && <p className="text-xs text-[#B91C1C]">{sendError}</p>}
          <div className="flex items-center gap-2">
            <input
              type="text"
              value={text}
              onChange={(e) => setText(e.target.value)}
              disabled={!selectedWorkerId || sending}
              maxLength={FIELD_LIMITS.messageTextMax}
              placeholder={
                selectedWorkerId ? 'Введите сообщение...' : 'Сначала выберите сотрудника'
              }
              className="flex-1 px-3.5 py-2.5 text-sm bg-white border border-[#CBD5E1] rounded-lg text-[#0F172A] placeholder:text-[#94A3B8] focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/20 focus:border-[#1D4ED8] disabled:bg-[#F1F5F9]"
            />
            <button
              type="submit"
              disabled={!selectedWorkerId || sending || text.trim().length === 0}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-[#1D4ED8] hover:bg-[#1E40AF] disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              <Send className="w-4 h-4" />
              Отправить
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
