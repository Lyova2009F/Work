import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bell,
  BellRing,
  CheckCheck,
  MessageSquare,
  Volume2,
  VolumeX,
  Wallet,
  X,
} from 'lucide-react';
import { formatDateTime, getProductTypeLabel, type ChatMessage, type Lead, type ProductRate } from '../types';

const SEEN_LEADS_STORAGE_KEY = 'flashbak_admin_seen_leads_v1';
const SOUND_PREF_KEY = 'flashbak_admin_sound_enabled_v1';

interface AdminNotificationItem {
  id: string;
  kind: 'lead' | 'message';
  title: string;
  subtitle: string;
  timestampMs: number;
  timeLabel: string;
  workerId: string;
  leadId?: string;
}

interface AdminNotificationsBellProps {
  leads: Lead[];
  messages: ChatMessage[];
  products: ProductRate[];
  leadsLoaded: boolean;
  messagesLoaded: boolean;
  onOpenLeads: (leadId?: string) => void;
  onOpenChat: (workerId: string) => void;
  onMarkMessagesRead: (workerId?: string) => Promise<void>;
  onToast: (message: string) => void;
}

function loadSeenLeadIds(): Set<string> {
  try {
    const raw = window.localStorage.getItem(SEEN_LEADS_STORAGE_KEY);
    if (!raw) return new Set();
    const arr = JSON.parse(raw);
    return Array.isArray(arr) ? new Set(arr.filter((v): v is string => typeof v === 'string')) : new Set();
  } catch {
    return new Set();
  }
}

function saveSeenLeadIds(ids: Set<string>) {
  try {
    const latest = Array.from(ids).slice(-400);
    window.localStorage.setItem(SEEN_LEADS_STORAGE_KEY, JSON.stringify(latest));
  } catch {
    // ignore storage quota errors
  }
}

function playNotificationTone() {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;

    const osc1 = ctx.createOscillator();
    const gain1 = ctx.createGain();
    osc1.type = 'sine';
    osc1.frequency.setValueAtTime(587.33, now);
    osc1.frequency.setValueAtTime(880, now + 0.09);
    gain1.gain.setValueAtTime(0.08, now);
    gain1.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
    osc1.connect(gain1);
    gain1.connect(ctx.destination);
    osc1.start(now);
    osc1.stop(now + 0.3);
  } catch {
    // ignore autoplay restriction errors
  }
}

function tryBrowserNotification(title: string, body: string) {
  if (typeof window === 'undefined' || !('Notification' in window)) return;
  if (window.Notification.permission !== 'granted') return;
  try {
    new window.Notification(title, { body });
  } catch {
    // ignore browser notification failures
  }
}

export function AdminNotificationsBell({
  leads,
  messages,
  products,
  leadsLoaded,
  messagesLoaded,
  onOpenLeads,
  onOpenChat,
  onMarkMessagesRead,
  onToast,
}: AdminNotificationsBellProps) {
  const [open, setOpen] = useState(false);
  const [seenLeadIds, setSeenLeadIds] = useState<Set<string>>(() => loadSeenLeadIds());
  const [soundEnabled, setSoundEnabled] = useState<boolean>(() => {
    try {
      const saved = window.localStorage.getItem(SOUND_PREF_KEY);
      return saved === null ? true : saved === '1';
    } catch {
      return true;
    }
  });
  const [browserPermission, setBrowserPermission] = useState<string>(() => {
    if (typeof window === 'undefined' || !('Notification' in window)) return 'unsupported';
    return window.Notification.permission;
  });

  const panelRef = useRef<HTMLDivElement | null>(null);
  const knownLeadIdsRef = useRef<Set<string> | null>(null);
  const knownMsgIdsRef = useRef<Set<string> | null>(null);
  const soundEnabledRef = useRef(soundEnabled);
  soundEnabledRef.current = soundEnabled;

  // Close dropdown on outside click
  useEffect(() => {
    if (!open) return;
    const handleOutside = (e: MouseEvent) => {
      if (panelRef.current && !panelRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [open]);

  // Real-time arrival detector for new leads
  useEffect(() => {
    if (!leadsLoaded) return;
    const currentIds = new Set(leads.map((l) => l.id));
    if (knownLeadIdsRef.current === null) {
      knownLeadIdsRef.current = currentIds;
      return;
    }

    const newlyArrived = leads.filter(
      (l) => !knownLeadIdsRef.current!.has(l.id) && l.adminStatus === 'new'
    );
    knownLeadIdsRef.current = currentIds;

    if (newlyArrived.length > 0) {
      const latest = newlyArrived[0];
      const productLabel = latest.productType
        ? ` · ${getProductTypeLabel(latest.productType, products)}`
        : '';
      const msg = `Новая заявка от ${latest.workerName}${productLabel}`;
      onToast(msg);
      if (soundEnabledRef.current) playNotificationTone();
      tryBrowserNotification(
        'FLASHBAK — Новая заявка',
        `${latest.workerName}: ${latest.organization || latest.contactPreference || 'клиент'}`
      );
    }
  }, [leads, leadsLoaded, products, onToast]);

  // Real-time arrival detector for unread worker messages
  useEffect(() => {
    if (!messagesLoaded) return;
    const unreadWorkerMsgs = messages.filter(
      (m) => m.senderRole === 'worker' && !m.readByAdmin
    );
    const currentIds = new Set(unreadWorkerMsgs.map((m) => m.id));
    if (knownMsgIdsRef.current === null) {
      knownMsgIdsRef.current = currentIds;
      return;
    }

    const newlyArrived = unreadWorkerMsgs.filter((m) => !knownMsgIdsRef.current!.has(m.id));
    knownMsgIdsRef.current = currentIds;

    if (newlyArrived.length > 0) {
      const latest = newlyArrived[0];
      onToast(`Новое сообщение от ${latest.senderName}: ${latest.text.slice(0, 60)}`);
      if (soundEnabledRef.current) playNotificationTone();
      tryBrowserNotification(`FLASHBAK — ${latest.senderName}`, latest.text.slice(0, 100));
    }
  }, [messages, messagesLoaded, onToast]);

  const notifications = useMemo<AdminNotificationItem[]>(() => {
    const items: AdminNotificationItem[] = [];

    for (const lead of leads) {
      if (lead.adminStatus === 'new' && !seenLeadIds.has(lead.id)) {
        const productText = lead.productType
          ? getProductTypeLabel(lead.productType, products)
          : '';
        items.push({
          id: `lead:${lead.id}`,
          kind: 'lead',
          title: `Новая заявка: ${lead.organization || 'Клиент'}`,
          subtitle: `${lead.workerName}${productText ? ` · ${productText}` : ''}${
            lead.contactPreference ? ` · ${lead.contactPreference}` : ''
          }`,
          timestampMs: lead.createdAt?.toMillis() ?? Date.now(),
          timeLabel: formatDateTime(lead.createdAt),
          workerId: lead.workerId,
          leadId: lead.id,
        });
      }
    }

    // Group unread worker messages by worker so the list stays clean
    const msgByWorker = new Map<string, ChatMessage[]>();
    for (const m of messages) {
      if (m.senderRole === 'worker' && !m.readByAdmin) {
        const arr = msgByWorker.get(m.workerId) ?? [];
        arr.push(m);
        msgByWorker.set(m.workerId, arr);
      }
    }

    for (const [workerId, msgs] of msgByWorker.entries()) {
      msgs.sort((a, b) => (b.createdAt?.toMillis() ?? 0) - (a.createdAt?.toMillis() ?? 0));
      const latest = msgs[0];
      items.push({
        id: `msg:${workerId}`,
        kind: 'message',
        title:
          msgs.length > 1
            ? `${latest.senderName} (${msgs.length} новых сообщ.)`
            : `Сообщение от ${latest.senderName}`,
        subtitle: latest.text,
        timestampMs: latest.createdAt?.toMillis() ?? Date.now(),
        timeLabel: formatDateTime(latest.createdAt),
        workerId,
      });
    }

    items.sort((a, b) => b.timestampMs - a.timestampMs);
    return items;
  }, [leads, messages, products, seenLeadIds]);

  const unreadCount = notifications.length;

  const markLeadSeen = (leadId: string) => {
    setSeenLeadIds((prev) => {
      const next = new Set(prev);
      next.add(leadId);
      saveSeenLeadIds(next);
      return next;
    });
  };

  const handleMarkAllRead = async () => {
    const nextSeen = new Set(seenLeadIds);
    for (const lead of leads) {
      if (lead.adminStatus === 'new') nextSeen.add(lead.id);
    }
    setSeenLeadIds(nextSeen);
    saveSeenLeadIds(nextSeen);
    await onMarkMessagesRead();
    setOpen(false);
    onToast('Все уведомления отмечены прочитанными');
  };

  const handleToggleSound = () => {
    setSoundEnabled((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(SOUND_PREF_KEY, next ? '1' : '0');
      } catch {
        // ignore
      }
      if (next) playNotificationTone();
      return next;
    });
  };

  const handleRequestBrowserPermission = async () => {
    if (typeof window === 'undefined' || !('Notification' in window)) return;
    try {
      const result = await window.Notification.requestPermission();
      setBrowserPermission(result);
      if (result === 'granted') {
        onToast('Уведомления браузера включены');
        tryBrowserNotification('FLASHBAK', 'Уведомления администратора успешно подключены');
      }
    } catch {
      // ignore
    }
  };

  const handleItemClick = async (item: AdminNotificationItem) => {
    setOpen(false);
    if (item.kind === 'lead') {
      if (item.leadId) markLeadSeen(item.leadId);
      onOpenLeads(item.leadId);
    } else {
      await onMarkMessagesRead(item.workerId);
      onOpenChat(item.workerId);
    }
  };

  return (
    <div className="relative" ref={panelRef}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label="Уведомления администратора"
        className={`relative inline-flex items-center justify-center w-9 h-9 rounded-lg border transition-colors ${
          open
            ? 'bg-[#EFF6FF] border-[#1D4ED8] text-[#1D4ED8]'
            : 'bg-[#F8FAFC] hover:bg-[#F1F5F9] border-[#E2E8F0] text-[#334155]'
        }`}
      >
        <Bell className="w-4 h-4" />
        {unreadCount > 0 && (
          <span className="absolute -top-1.5 -right-1.5 min-w-[18px] h-[18px] px-1 rounded-full bg-[#DC2626] text-white text-[10px] font-mono font-bold tabular-nums flex items-center justify-center shadow-sm">
            {unreadCount > 99 ? '99+' : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div className="fixed sm:absolute right-4 sm:right-0 top-16 sm:top-11 w-[calc(100vw-2rem)] sm:w-96 max-h-[75vh] bg-white border border-[#E2E8F0] rounded-xl shadow-xl z-40 flex flex-col overflow-hidden">
          <div className="px-4 py-3 border-b border-[#E2E8F0] flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <span className="text-sm font-semibold text-[#0F172A]">Уведомления</span>
              {unreadCount > 0 && (
                <span className="text-xs font-mono font-semibold tabular-nums text-[#DC2626]">
                  {unreadCount}
                </span>
              )}
            </div>
            <div className="flex items-center gap-1.5">
              {unreadCount > 0 && (
                <button
                  type="button"
                  onClick={handleMarkAllRead}
                  className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-[#1D4ED8] hover:bg-[#EFF6FF] rounded-md whitespace-nowrap"
                >
                  <CheckCheck className="w-3.5 h-3.5" />
                  Прочитать все
                </button>
              )}
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Закрыть уведомления"
                className="p-1 text-[#64748B] hover:text-[#0F172A]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="px-4 py-2 bg-[#F8FAFC] border-b border-[#E2E8F0] flex flex-wrap items-center justify-between gap-2 text-[11px]">
            <button
              type="button"
              onClick={handleToggleSound}
              className="inline-flex items-center gap-1.5 font-medium text-[#334155] hover:text-[#0F172A]"
            >
              {soundEnabled ? (
                <Volume2 className="w-3.5 h-3.5 text-[#16A34A]" />
              ) : (
                <VolumeX className="w-3.5 h-3.5 text-[#94A3B8]" />
              )}
              Звук: {soundEnabled ? 'вкл.' : 'выкл.'}
            </button>

            {browserPermission === 'default' && (
              <button
                type="button"
                onClick={handleRequestBrowserPermission}
                className="inline-flex items-center gap-1 font-medium text-[#1D4ED8] hover:underline"
              >
                <BellRing className="w-3.5 h-3.5" />
                Включить push в браузере
              </button>
            )}
            {browserPermission === 'granted' && (
              <span className="inline-flex items-center gap-1 text-[#15803D] font-medium">
                <BellRing className="w-3.5 h-3.5" />
                Push в браузере активен
              </span>
            )}
            {browserPermission === 'denied' && (
              <span className="text-[#64748B]">Push запрещён в браузере</span>
            )}
          </div>

          <div className="overflow-y-auto divide-y divide-[#E2E8F0] flex-1">
            {notifications.length === 0 ? (
              <div className="p-8 text-center text-xs text-[#64748B]">
                Новых заявок и непрочитанных сообщений пока нет.
              </div>
            ) : (
              notifications.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleItemClick(item)}
                  className="w-full text-left px-4 py-3 hover:bg-[#F8FAFC] transition-colors flex items-start gap-3"
                >
                  <div
                    className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 mt-0.5 ${
                      item.kind === 'lead'
                        ? 'bg-[#EFF6FF] text-[#1D4ED8]'
                        : 'bg-[#ECFDF5] text-[#15803D]'
                    }`}
                  >
                    {item.kind === 'lead' ? (
                      <Wallet className="w-4 h-4" />
                    ) : (
                      <MessageSquare className="w-4 h-4" />
                    )}
                  </div>
                  <div className="min-w-0 flex-1 space-y-0.5">
                    <div className="flex items-start justify-between gap-2">
                      <span className="text-xs font-semibold text-[#0F172A] truncate">
                        {item.title}
                      </span>
                      <span className="text-[10px] font-mono tabular-nums text-[#94A3B8] shrink-0">
                        {item.timeLabel}
                      </span>
                    </div>
                    <p className="text-xs text-[#475569] line-clamp-2">{item.subtitle}</p>
                  </div>
                </button>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}
