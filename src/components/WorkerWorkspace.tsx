import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  updateDoc,
  where,
} from 'firebase/firestore';
import {
  Check,
  Clock,
  FileText,
  GraduationCap,
  LogOut,
  MessageSquare,
  PhoneCall,
  Plus,
  Search,
  Send,
  Trash2,
  X,
} from 'lucide-react';
import { getTemplatesForGroup } from '../data/defaultTemplates';
import { auth, db, handleFirestoreError, OperationType } from '../firebase';
import {
  clampText,
  DEFAULT_COMMISSION_PERCENT,
  FIELD_LIMITS,
  formatAMD,
  formatDateTime,
  getProductPercentForGroup,
  getProductRatePercent,
  getProductsForGroup,
  getProductTypeLabel,
  getWorkerGroupLabel,
  normalizeWorkerGroup,
  resolveProducts,
  type CallRecord,
  type CallStatus,
  type ChatMessage,
  type CommissionSettings,
  type Lead,
  type LeadProductType,
  type PortfolioSettings,
  type ProductRate,
  type TextTemplate,
  type TrainingGroupDoc,
  type WorkerGroup,
} from '../types';
import { InstallAppButton } from './AdminInstallButton';
import { BrandMark } from './BrandMark';
import { ChatPanel } from './ChatPanel';
import { TemplatesSection } from './TemplatesSection';
import { TrainingSection } from './TrainingSection';

interface WorkerWorkspaceProps {
  workerId: string;
  workerName: string;
  initialWorkerGroup: WorkerGroup;
  onSwitchCode: (notice?: string) => void;
}

type WorkerTab = 'calls' | 'leads' | 'training' | 'templates' | 'chat';

interface LeadDraft {
  callId: string;
  organization: string;
  address: string;
  clientPhone: string;
  clientEmail: string;
  productType: LeadProductType | '';
  contactPreference: string;
  clientQuestions: string;
}

const EMPTY_LEAD_DRAFT: LeadDraft = {
  callId: '',
  organization: '',
  address: '',
  clientPhone: '',
  clientEmail: '',
  productType: '',
  contactPreference: '',
  clientQuestions: '',
};

function isPermissionDeniedError(err: unknown): boolean {
  const code = (err as { code?: string })?.code ?? '';
  const message = (err as { message?: string })?.message ?? '';
  return code === 'permission-denied' || message.includes('Missing or insufficient permissions');
}

export function WorkerWorkspace({
  workerId,
  workerName,
  initialWorkerGroup,
  onSwitchCode,
}: WorkerWorkspaceProps) {
  const [activeTab, setActiveTab] = useState<WorkerTab>('calls');
  const [workerGroup, setWorkerGroup] = useState<WorkerGroup>(initialWorkerGroup);
  const [calls, setCalls] = useState<CallRecord[]>([]);
  const [leads, setLeads] = useState<Lead[]>([]);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [training, setTraining] = useState<TrainingGroupDoc | null>(null);
  const [loadingTraining, setLoadingTraining] = useState(true);
  const [templates, setTemplates] = useState<TextTemplate[]>([]);
  const [loadingTemplates, setLoadingTemplates] = useState(true);
  const [commissionSettings, setCommissionSettings] = useState<CommissionSettings>({
    defaultPercent: DEFAULT_COMMISSION_PERCENT,
    currency: 'AMD',
  });
  const [remoteProducts, setRemoteProducts] = useState<ProductRate[]>([]);
  const [portfolio, setPortfolio] = useState<PortfolioSettings | null>(null);
  const [loadingData, setLoadingData] = useState(true);

  const revokedRef = useRef(false);
  const onSwitchCodeRef = useRef(onSwitchCode);
  onSwitchCodeRef.current = onSwitchCode;

  const handleRevoked = () => {
    if (revokedRef.current) return;
    revokedRef.current = true;
    onSwitchCodeRef.current(
      'Ваш код доступа был удалён или отключён администратором.'
    );
  };

  // Add call form
  const [addressInput, setAddressInput] = useState('');
  const [orgInput, setOrgInput] = useState('');
  const [notesInput, setNotesInput] = useState('');
  const [addingCall, setAddingCall] = useState(false);

  // Call filtering
  const [callFilter, setCallFilter] = useState<'all' | CallStatus>('all');
  const [callSearch, setCallSearch] = useState('');

  // Send lead modal
  const [leadModalOpen, setLeadModalOpen] = useState(false);
  const [leadDraft, setLeadDraft] = useState<LeadDraft>(EMPTY_LEAD_DRAFT);
  const [leadError, setLeadError] = useState('');
  const [sendingLead, setSendingLead] = useState(false);
  const [toastMessage, setToastMessage] = useState('');

  // Monitor session doc so admin deletion/group change takes effect immediately
  useEffect(() => {
    const uid = auth.currentUser?.uid;
    if (!uid) return;

    const unsubSession = onSnapshot(
      doc(db, 'workerSessions', uid),
      (snap) => {
        if (!snap.exists()) {
          handleRevoked();
          return;
        }
        const data = snap.data() as { workerGroup?: string; workerId?: string };
        if (data.workerId && data.workerId !== workerId) {
          handleRevoked();
          return;
        }
        const nextGroup = normalizeWorkerGroup(data.workerGroup);
        setWorkerGroup((prev) => (prev === nextGroup ? prev : nextGroup));
      },
      (err) => {
        if (isPermissionDeniedError(err)) {
          handleRevoked();
          return;
        }
        handleFirestoreError(err, OperationType.GET, `workerSessions/${uid}`);
      }
    );

    return () => {
      unsubSession();
    };
  }, [workerId]);

  // Subscribe to core worker collections
  useEffect(() => {
    const callsQuery = query(
      collection(db, 'calls'),
      where('workerId', '==', workerId),
      limit(200)
    );
    const unsubCalls = onSnapshot(
      callsQuery,
      (snap) => {
        const list: CallRecord[] = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<CallRecord, 'id'>),
        }));
        list.sort(
          (a, b) =>
            (b.createdAt?.toMillis() ?? Date.now()) -
            (a.createdAt?.toMillis() ?? Date.now())
        );
        setCalls(list);
        setLoadingData(false);
      },
      (err) => {
        if (isPermissionDeniedError(err)) {
          handleRevoked();
          return;
        }
        handleFirestoreError(err, OperationType.LIST, 'calls');
      }
    );

    const leadsQuery = query(
      collection(db, 'leads'),
      where('workerId', '==', workerId),
      limit(200)
    );
    const unsubLeads = onSnapshot(
      leadsQuery,
      (snap) => {
        const list: Lead[] = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<Lead, 'id'>),
        }));
        list.sort(
          (a, b) =>
            (b.createdAt?.toMillis() ?? Date.now()) -
            (a.createdAt?.toMillis() ?? Date.now())
        );
        setLeads(list);
      },
      (err) => {
        if (isPermissionDeniedError(err)) {
          handleRevoked();
          return;
        }
        handleFirestoreError(err, OperationType.LIST, 'leads');
      }
    );

    const messagesQuery = query(
      collection(db, 'messages'),
      where('workerId', '==', workerId),
      limit(200)
    );
    const unsubMessages = onSnapshot(
      messagesQuery,
      (snap) => {
        const list: ChatMessage[] = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<ChatMessage, 'id'>),
        }));
        setMessages(list);
      },
      (err) => {
        if (isPermissionDeniedError(err)) {
          handleRevoked();
          return;
        }
        handleFirestoreError(err, OperationType.LIST, 'messages');
      }
    );

    const unsubSettings = onSnapshot(
      doc(db, 'settings', 'commission'),
      (snap) => {
        if (snap.exists()) {
          setCommissionSettings(snap.data() as CommissionSettings);
        }
      },
      (err) => {
        if (isPermissionDeniedError(err)) {
          handleRevoked();
          return;
        }
        handleFirestoreError(err, OperationType.GET, 'settings/commission');
      }
    );

    const unsubPortfolio = onSnapshot(
      doc(db, 'settings', 'portfolio'),
      (snap) => {
        if (snap.exists()) {
          setPortfolio(snap.data() as PortfolioSettings);
        } else {
          setPortfolio(null);
        }
      },
      (err) => {
        if (isPermissionDeniedError(err)) {
          setPortfolio(null);
          return;
        }
        handleFirestoreError(err, OperationType.GET, 'settings/portfolio');
      }
    );

    const unsubProducts = onSnapshot(
      query(collection(db, 'products'), limit(100)),
      (snap) => {
        const list: ProductRate[] = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<ProductRate, 'id'>),
        }));
        list.sort(
          (a, b) => (a.createdAt?.toMillis() ?? 0) - (b.createdAt?.toMillis() ?? 0)
        );
        setRemoteProducts(list);
      },
      (err) => {
        if (isPermissionDeniedError(err)) {
          setRemoteProducts([]);
          return;
        }
        handleFirestoreError(err, OperationType.LIST, 'products');
      }
    );

    return () => {
      unsubCalls();
      unsubLeads();
      unsubMessages();
      unsubSettings();
      unsubPortfolio();
      unsubProducts();
    };
  }, [workerId]);

  // Subscribe to group-specific training videos and templates
  useEffect(() => {
    setLoadingTraining(true);
    setLoadingTemplates(true);

    const unsubTraining = onSnapshot(
      doc(db, 'trainingGroups', workerGroup),
      (snap) => {
        setTraining(snap.exists() ? (snap.data() as TrainingGroupDoc) : null);
        setLoadingTraining(false);
      },
      (err) => {
        setLoadingTraining(false);
        if (isPermissionDeniedError(err)) {
          setTraining(null);
          return;
        }
        handleFirestoreError(err, OperationType.GET, `trainingGroups/${workerGroup}`);
      }
    );

    const templatesQuery = query(
      collection(db, 'templates'),
      where('audience', 'in', ['all', workerGroup]),
      limit(100)
    );
    const unsubTemplates = onSnapshot(
      templatesQuery,
      (snap) => {
        const list: TextTemplate[] = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<TextTemplate, 'id'>),
        }));
        list.sort(
          (a, b) => (a.createdAt?.toMillis() ?? 0) - (b.createdAt?.toMillis() ?? 0)
        );
        setTemplates(list);
        setLoadingTemplates(false);
      },
      (err) => {
        setLoadingTemplates(false);
        if (isPermissionDeniedError(err)) {
          setTemplates([]);
          return;
        }
        handleFirestoreError(err, OperationType.LIST, 'templates');
      }
    );

    return () => {
      unsubTraining();
      unsubTemplates();
    };
  }, [workerGroup]);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    window.setTimeout(() => {
      setToastMessage((prev) => (prev === msg ? '' : prev));
    }, 3500);
  };

  const effectiveTemplates = useMemo(
    () => getTemplatesForGroup(templates, workerGroup),
    [templates, workerGroup]
  );

  const products = useMemo(() => resolveProducts(remoteProducts), [remoteProducts]);
  const activeProducts = useMemo(
    () => getProductsForGroup(products, workerGroup),
    [products, workerGroup]
  );

  const unreadChatCount = useMemo(() => {
    return messages.filter((m) => m.senderRole === 'admin' && !m.readByWorker).length;
  }, [messages]);

  const stats = useMemo(() => {
    const paidLeads = leads.filter((l) => l.adminStatus === 'paid');
    const inProgressLeads = leads.filter(
      (l) => l.adminStatus === 'new' || l.adminStatus === 'in_progress'
    );
    const totalEarned = paidLeads.reduce((sum, l) => sum + (l.workerEarning || 0), 0);
    const agreedCalls = calls.filter((c) => c.callStatus === 'agreed').length;
    return {
      totalEarned,
      paidCount: paidLeads.length,
      inProgressCount: inProgressLeads.length,
      totalCalls: calls.length,
      agreedCalls,
    };
  }, [calls, leads]);

  const filteredCalls = useMemo(() => {
    const q = callSearch.trim().toLowerCase();
    return calls.filter((c) => {
      if (callFilter !== 'all' && c.callStatus !== callFilter) return false;
      if (!q) return true;
      return (
        c.organization.toLowerCase().includes(q) ||
        c.address.toLowerCase().includes(q) ||
        c.notes.toLowerCase().includes(q)
      );
    });
  }, [calls, callFilter, callSearch]);

  const handleAddCall = async (e: FormEvent) => {
    e.preventDefault();
    const address = clampText(addressInput, FIELD_LIMITS.addressMax);
    const organization = clampText(orgInput, FIELD_LIMITS.organizationMax);
    const notes = clampText(notesInput, FIELD_LIMITS.notesMax);
    if (!address || !organization) return;

    setAddingCall(true);
    try {
      await addDoc(collection(db, 'calls'), {
        workerId,
        workerName: clampText(workerName, FIELD_LIMITS.workerNameMax),
        address,
        organization,
        callStatus: 'pending',
        notes,
        leadId: '',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setAddressInput('');
      setOrgInput('');
      setNotesInput('');
      showToast('Контакт добавлен в журнал обзвона');
    } catch (err) {
      if (isPermissionDeniedError(err)) {
        handleRevoked();
        return;
      }
      handleFirestoreError(err, OperationType.CREATE, 'calls');
    } finally {
      setAddingCall(false);
    }
  };

  const handleSetCallStatus = async (callItem: CallRecord, status: CallStatus) => {
    try {
      await updateDoc(doc(db, 'calls', callItem.id), {
        callStatus: status,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      if (isPermissionDeniedError(err)) {
        handleRevoked();
        return;
      }
      handleFirestoreError(err, OperationType.UPDATE, `calls/${callItem.id}`);
    }
  };

  const handleDeleteCall = async (callId: string) => {
    try {
      await deleteDoc(doc(db, 'calls', callId));
    } catch (err) {
      if (isPermissionDeniedError(err)) {
        handleRevoked();
        return;
      }
      handleFirestoreError(err, OperationType.DELETE, `calls/${callId}`);
    }
  };

  const openLeadModalFromCall = (callItem?: CallRecord) => {
    setLeadError('');
    if (callItem) {
      setLeadDraft({
        callId: callItem.id,
        organization: callItem.organization,
        address: callItem.address,
        clientPhone: '',
        clientEmail: '',
        productType: '',
        contactPreference: '',
        clientQuestions: callItem.notes,
      });
    } else {
      setLeadDraft(EMPTY_LEAD_DRAFT);
    }
    setLeadModalOpen(true);
  };

  const handleSubmitLead = async (e: FormEvent) => {
    e.preventDefault();
    const contactPreference = clampText(
      leadDraft.contactPreference,
      FIELD_LIMITS.contactPreferenceMax
    );

    if (!contactPreference) {
      setLeadError('Обязательно укажите, как именно админ должен связаться с покупателем.');
      return;
    }

    setLeadError('');
    setSendingLead(true);
    try {
      const leadCommissionPercent = getProductRatePercent(
        leadDraft.productType,
        products,
        commissionSettings.defaultPercent ?? DEFAULT_COMMISSION_PERCENT,
        workerGroup
      );

      const leadDoc = await addDoc(collection(db, 'leads'), {
        workerId,
        workerName: clampText(workerName, FIELD_LIMITS.workerNameMax),
        callId: clampText(leadDraft.callId, FIELD_LIMITS.idMax),
        organization: clampText(leadDraft.organization, FIELD_LIMITS.organizationMax),
        address: clampText(leadDraft.address, FIELD_LIMITS.addressMax),
        clientPhone: clampText(leadDraft.clientPhone, FIELD_LIMITS.clientPhoneMax),
        clientEmail: clampText(leadDraft.clientEmail, FIELD_LIMITS.clientEmailMax),
        productType: leadDraft.productType,
        contactPreference,
        clientQuestions: clampText(leadDraft.clientQuestions, FIELD_LIMITS.clientQuestionsMax),
        adminStatus: 'new',
        checkAmount: 0,
        commissionPercent: leadCommissionPercent,
        workerEarning: 0,
        adminNote: '',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      if (leadDraft.callId) {
        await updateDoc(doc(db, 'calls', leadDraft.callId), {
          callStatus: 'agreed',
          leadId: leadDoc.id,
          updatedAt: serverTimestamp(),
        });
      }

      setLeadModalOpen(false);
      setLeadDraft(EMPTY_LEAD_DRAFT);
      showToast('Заявка отправлена администратору');
    } catch (err) {
      if (isPermissionDeniedError(err)) {
        handleRevoked();
        return;
      }
      handleFirestoreError(err, OperationType.CREATE, 'leads');
    } finally {
      setSendingLead(false);
    }
  };

  const renderLeadStatusText = (status: Lead['adminStatus']) => {
    switch (status) {
      case 'paid':
        return (
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#15803D]">
            <Check className="w-3.5 h-3.5" />
            Оплачено полностью
          </span>
        );
      case 'in_progress':
        return (
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#B45309]">
            <Clock className="w-3.5 h-3.5" />
            В процессе (не оплачено)
          </span>
        );
      case 'refused':
        return (
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#B91C1C]">
            <X className="w-3.5 h-3.5" />
            Клиент отказался
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#1D4ED8]">
            Отправлено администратору
          </span>
        );
    }
  };

  return (
    <div className="min-h-screen bg-flashbak-canvas text-[#0F172A]">
      {/* Top Bar: desktop 3-zone row; mobile compact brand row + full-width 5-tab bar */}
      <header className="bg-white/95 backdrop-blur-sm border-b border-[#E2E8F0] sticky top-0 z-20">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-14 md:h-16 flex items-center justify-between gap-3 md:gap-6">
          <div className="shrink-0">
            <span className="md:hidden">
              <BrandMark size="sm" />
            </span>
            <span className="hidden md:inline-flex">
              <BrandMark />
            </span>
          </div>

          <nav className="hidden md:flex items-center gap-6">
            {(
              [
                { id: 'calls', label: 'Обзвон' },
                { id: 'leads', label: `Заявки (${leads.length})` },
                { id: 'training', label: 'Обучение' },
                { id: 'templates', label: 'Информация' },
                {
                  id: 'chat',
                  label: `Чат${unreadChatCount > 0 ? ` (+${unreadChatCount})` : ''}`,
                },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`text-sm font-medium py-1 border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                  activeTab === tab.id
                    ? 'border-[#1D4ED8] text-[#0F172A]'
                    : 'border-transparent text-[#475569] hover:text-[#0F172A]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            <InstallAppButton variant="header" />
            <button
              type="button"
              onClick={() => onSwitchCode()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 sm:px-3.5 sm:py-2 text-xs font-medium text-[#334155] bg-[#F8FAFC] hover:bg-[#F1F5F9] border border-[#E2E8F0] rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              <LogOut className="w-3.5 h-3.5" />
              Сменить код
            </button>
          </div>
        </div>

        {/* Dedicated mobile navigation row so nothing overlaps on phones */}
        <nav
          aria-label="Разделы кабинета"
          className="md:hidden grid grid-cols-5 border-t border-[#E2E8F0] bg-white"
        >
          {(
            [
              { id: 'calls', label: 'Обзвон', shortLabel: 'Обзвон', icon: PhoneCall, badge: 0 },
              {
                id: 'leads',
                label: 'Заявки',
                shortLabel: 'Заявки',
                icon: Send,
                badge: leads.length,
                badgeTone: 'neutral',
              },
              {
                id: 'training',
                label: 'Обучение',
                shortLabel: 'Обучение',
                icon: GraduationCap,
                badge: 0,
              },
              {
                id: 'templates',
                label: 'Информация',
                shortLabel: 'Инфо',
                icon: FileText,
                badge: 0,
              },
              {
                id: 'chat',
                label: 'Чат',
                shortLabel: 'Чат',
                icon: MessageSquare,
                badge: unreadChatCount,
                badgeTone: 'alert',
              },
            ] as const
          ).map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`relative flex flex-col items-center justify-center gap-1 py-2.5 px-1 border-b-2 transition-colors min-w-0 ${
                  active
                    ? 'border-[#1D4ED8] text-[#1D4ED8] bg-[#EFF6FF]/50'
                    : 'border-transparent text-[#64748B] hover:text-[#0F172A]'
                }`}
              >
                <span className="relative inline-flex">
                  <Icon className="w-4 h-4 shrink-0" />
                  {tab.badge > 0 && (
                    <span
                      className={`absolute -top-1.5 -right-2.5 min-w-[16px] h-[15px] px-1 rounded-full text-[9px] font-mono font-bold tabular-nums flex items-center justify-center ${
                        'badgeTone' in tab && tab.badgeTone === 'alert'
                          ? 'bg-[#DC2626] text-white'
                          : 'bg-[#E2E8F0] text-[#0F172A]'
                      }`}
                    >
                      {tab.badge > 99 ? '99+' : tab.badge}
                    </span>
                  )}
                </span>
                <span className="text-[11px] font-medium leading-none truncate max-w-full">
                  <span className="sm:hidden">{tab.shortLabel}</span>
                  <span className="hidden sm:inline">{tab.label}</span>
                </span>
              </button>
            );
          })}
        </nav>
      </header>

      <main className="max-w-6xl mx-auto px-4 sm:px-6 py-6 space-y-6">
        {/* Worker Identity & Balance KPI Strip */}
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-[#0F172A]">
              Сотрудник: {workerName}
            </h1>
            <p className="text-sm text-[#475569] mt-0.5">
              {getWorkerGroupLabel(workerGroup)} · Ставка зависит от продукта (базовая:{' '}
              <span className="font-mono font-semibold text-[#0F172A] tabular-nums">
                {commissionSettings.defaultPercent}%
              </span>
              )
            </p>
          </div>
          <button
            type="button"
            onClick={() => openLeadModalFromCall()}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            <Send className="w-4 h-4" />
            Отправить заявку админу
          </button>
        </div>

        <section className="grid grid-cols-2 lg:grid-cols-4 bg-white border border-[#E2E8F0] rounded-xl divide-y lg:divide-y-0 lg:divide-x divide-[#E2E8F0]">
          <div className="p-4 sm:p-5 space-y-1">
            <div className="text-xs font-medium text-[#64748B]">Мой баланс (оплачено)</div>
            <div className="text-xl sm:text-2xl font-bold font-mono tabular-nums text-[#15803D]">
              {formatAMD(stats.totalEarned)}
            </div>
          </div>
          <div className="p-4 sm:p-5 space-y-1">
            <div className="text-xs font-medium text-[#64748B]">Оплаченных сделок</div>
            <div className="text-xl sm:text-2xl font-bold font-mono tabular-nums text-[#0F172A]">
              {stats.paidCount}
            </div>
          </div>
          <div className="p-4 sm:p-5 space-y-1">
            <div className="text-xs font-medium text-[#64748B]">Заявок в работе</div>
            <div className="text-xl sm:text-2xl font-bold font-mono tabular-nums text-[#B45309]">
              {stats.inProgressCount}
            </div>
          </div>
          <div className="p-4 sm:p-5 space-y-1">
            <div className="text-xs font-medium text-[#64748B]">Звонков / Согласий</div>
            <div className="text-xl sm:text-2xl font-bold font-mono tabular-nums text-[#0F172A]">
              {stats.totalCalls} / {stats.agreedCalls}
            </div>
          </div>
        </section>

        {toastMessage && (
          <div className="px-4 py-3 bg-[#ECFDF5] border border-[#A7F3D0] text-[#065F46] text-sm font-medium rounded-lg">
            {toastMessage}
          </div>
        )}

        {/* Tab 1: Calls */}
        {activeTab === 'calls' && (
          <div className="space-y-6">
            <form
              onSubmit={handleAddCall}
              className="bg-white border border-[#E2E8F0] rounded-xl p-5 space-y-4"
            >
              <div className="flex items-center justify-between gap-4">
                <h2 className="text-base font-semibold text-[#0F172A]">
                  Добавить адрес и организацию для обзвона
                </h2>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#475569] mb-1">
                    Адрес / контакт для звонка *
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={FIELD_LIMITS.addressMax}
                    value={addressInput}
                    onChange={(e) => setAddressInput(e.target.value)}
                    placeholder="ул. Абовяна 14 или +374..."
                    className="w-full px-3.5 py-2 text-sm bg-white border border-[#CBD5E1] rounded-lg text-[#0F172A] placeholder:text-[#94A3B8] focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/20 focus:border-[#1D4ED8]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#475569] mb-1">
                    Название организации *
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={FIELD_LIMITS.organizationMax}
                    value={orgInput}
                    onChange={(e) => setOrgInput(e.target.value)}
                    placeholder="Например: СтройСервис ООО"
                    className="w-full px-3.5 py-2 text-sm bg-white border border-[#CBD5E1] rounded-lg text-[#0F172A] placeholder:text-[#94A3B8] focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/20 focus:border-[#1D4ED8]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#475569] mb-1">
                    Заметка (необязательно)
                  </label>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      maxLength={FIELD_LIMITS.notesMax}
                      value={notesInput}
                      onChange={(e) => setNotesInput(e.target.value)}
                      placeholder="Комментарий к звонку"
                      className="flex-1 min-w-0 px-3.5 py-2 text-sm bg-white border border-[#CBD5E1] rounded-lg text-[#0F172A] placeholder:text-[#94A3B8] focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/20 focus:border-[#1D4ED8]"
                    />
                    <button
                      type="submit"
                      disabled={addingCall || !addressInput.trim() || !orgInput.trim()}
                      className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-semibold text-white bg-[#0F172A] hover:bg-[#1E293B] disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap shrink-0"
                    >
                      <Plus className="w-4 h-4" />
                      Добавить
                    </button>
                  </div>
                </div>
              </div>
            </form>

            {/* Filter & Call List */}
            <div className="bg-white border border-[#E2E8F0] rounded-xl overflow-hidden">
              <div className="p-4 border-b border-[#E2E8F0] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-1 p-1 bg-[#F1F5F9] rounded-lg overflow-x-auto">
                  {(
                    [
                      ['all', 'Все'],
                      ['pending', 'Ожидают звонка'],
                      ['agreed', 'Согласились'],
                      ['refused', 'Отказались'],
                    ] as const
                  ).map(([val, label]) => (
                    <button
                      key={val}
                      type="button"
                      onClick={() => setCallFilter(val)}
                      className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                        callFilter === val
                          ? 'bg-white text-[#0F172A] shadow-sm'
                          : 'text-[#475569] hover:text-[#0F172A]'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>

                <div className="relative w-full sm:w-64">
                  <Search className="w-4 h-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={callSearch}
                    onChange={(e) => setCallSearch(e.target.value)}
                    placeholder="Поиск организации или адреса"
                    className="w-full pl-9 pr-3 py-1.5 text-sm bg-white border border-[#CBD5E1] rounded-lg text-[#0F172A] placeholder:text-[#94A3B8] focus:outline-none focus:border-[#1D4ED8]"
                  />
                </div>
              </div>

              {loadingData ? (
                <div className="p-6 space-y-3 animate-pulse">
                  <div className="h-12 bg-[#F1F5F9] rounded-lg" />
                  <div className="h-12 bg-[#F1F5F9] rounded-lg" />
                </div>
              ) : filteredCalls.length === 0 ? (
                <div className="p-10 text-center text-sm text-[#64748B]">
                  {calls.length === 0
                    ? 'Список обзвона пуст. Добавьте первый адрес и организацию выше.'
                    : 'Нет записей по выбранному фильтру.'}
                </div>
              ) : (
                <div className="divide-y divide-[#E2E8F0]">
                  {filteredCalls.map((item) => {
                    const isAgreed = item.callStatus === 'agreed';
                    const isRefused = item.callStatus === 'refused';
                    return (
                      <div
                        key={item.id}
                        className="p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4 hover:bg-[#F8FAFC]/70 transition-colors"
                      >
                        <div className="min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-sm font-semibold text-[#0F172A]">
                              {item.organization}
                            </span>
                            <span aria-hidden="true" className="text-[#CBD5E1]">·</span>
                            <span className="text-sm text-[#334155]">{item.address}</span>
                          </div>
                          <div className="flex flex-wrap items-center gap-2 text-xs text-[#64748B]">
                            <span className="font-mono tabular-nums">
                              {formatDateTime(item.createdAt)}
                            </span>
                            {item.notes && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span>{item.notes}</span>
                              </>
                            )}
                            {item.leadId && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="text-[#1D4ED8] font-medium">
                                  Заявка отправлена админу
                                </span>
                              </>
                            )}
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() => handleSetCallStatus(item, 'agreed')}
                            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap ${
                              isAgreed
                                ? 'bg-[#ECFDF5] border-[#16A34A] text-[#15803D]'
                                : 'bg-white border-[#E2E8F0] text-[#475569] hover:border-[#16A34A] hover:text-[#15803D]'
                            }`}
                          >
                            <Check className="w-3.5 h-3.5" />
                            Согласился
                          </button>

                          <button
                            type="button"
                            onClick={() => handleSetCallStatus(item, 'refused')}
                            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap ${
                              isRefused
                                ? 'bg-[#FEF2F2] border-[#DC2626] text-[#B91C1C]'
                                : 'bg-white border-[#E2E8F0] text-[#475569] hover:border-[#DC2626] hover:text-[#B91C1C]'
                            }`}
                          >
                            <X className="w-3.5 h-3.5" />
                            Отказался
                          </button>

                          {!item.leadId && (
                            <button
                              type="button"
                              onClick={() => openLeadModalFromCall(item)}
                              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
                                isAgreed
                                  ? 'bg-[#1D4ED8] text-white hover:bg-[#1E40AF]'
                                  : 'bg-[#F1F5F9] text-[#334155] hover:bg-[#E2E8F0]'
                              }`}
                            >
                              <Send className="w-3.5 h-3.5" />
                              Отправить админу
                            </button>
                          )}

                          <button
                            type="button"
                            onClick={() => handleDeleteCall(item.id)}
                            aria-label="Удалить запись"
                            className="p-1.5 text-[#94A3B8] hover:text-[#B91C1C] transition-colors"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}

        {/* Tab 2: My Leads */}
        {activeTab === 'leads' && (
          <div className="bg-white border border-[#E2E8F0] rounded-xl overflow-hidden">
            <div className="p-4 sm:p-5 border-b border-[#E2E8F0] flex items-center justify-between gap-4">
              <div>
                <h2 className="text-base font-semibold text-[#0F172A]">
                  Отправленные заявки администратору
                </h2>
                <p className="text-xs text-[#64748B] mt-0.5">
                  Статусы оплаты обновляются администратором в реальном времени
                </p>
              </div>
            </div>

            {leads.length === 0 ? (
              <div className="p-10 text-center space-y-3">
                <p className="text-sm text-[#64748B]">
                  Вы ещё не отправили ни одной заявки администратору.
                </p>
                <button
                  type="button"
                  onClick={() => openLeadModalFromCall()}
                  className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-lg transition-colors"
                >
                  <Send className="w-4 h-4" />
                  Отправить первую заявку
                </button>
              </div>
            ) : (
              <div className="divide-y divide-[#E2E8F0]">
                {leads.map((lead) => (
                  <div key={lead.id} className="p-5 space-y-2.5">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-semibold text-[#0F172A]">
                          {lead.organization || 'Организация не указана'}
                        </span>
                        {lead.address && (
                          <>
                            <span aria-hidden="true" className="text-[#CBD5E1]">·</span>
                            <span className="text-sm text-[#475569]">{lead.address}</span>
                          </>
                        )}
                        <span aria-hidden="true" className="text-[#CBD5E1]">·</span>
                        <span className="text-xs font-mono tabular-nums text-[#64748B]">
                          {formatDateTime(lead.createdAt)}
                        </span>
                      </div>
                      {renderLeadStatusText(lead.adminStatus)}
                    </div>

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#475569]">
                      {lead.productType && (
                        <span className="text-[#0F172A] font-medium">
                          Запрос: {getProductTypeLabel(lead.productType, products)}
                        </span>
                      )}
                      {lead.clientPhone && <span>Телефон: {lead.clientPhone}</span>}
                      {lead.clientEmail && <span>Почта: {lead.clientEmail}</span>}
                      {lead.contactPreference && (
                        <span>Как связаться: {lead.contactPreference}</span>
                      )}
                    </div>

                    {lead.clientQuestions && (
                      <p className="text-xs text-[#334155] bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg px-3 py-2">
                        Вопросы клиента: {lead.clientQuestions}
                      </p>
                    )}

                    {lead.adminNote && (
                      <p className="text-xs text-[#1E3A8A] bg-[#EFF6FF] border border-[#BFDBFE] rounded-lg px-3 py-2">
                        Комментарий админа: {lead.adminNote}
                      </p>
                    )}

                    {lead.adminStatus === 'paid' && (
                      <div className="flex flex-wrap items-center gap-3 pt-1 text-xs font-mono tabular-nums">
                        <span className="text-[#475569]">
                          Чек: <strong className="text-[#0F172A]">{formatAMD(lead.checkAmount)}</strong>
                        </span>
                        <span aria-hidden="true" className="text-[#CBD5E1]">·</span>
                        <span className="text-[#475569]">
                          Ставка: <strong className="text-[#0F172A]">{lead.commissionPercent}%</strong>
                        </span>
                        <span aria-hidden="true" className="text-[#CBD5E1]">·</span>
                        <span className="text-[#15803D] font-semibold">
                          Ваш доход: +{formatAMD(lead.workerEarning)}
                        </span>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Tab 3: Training (2 videos with covers + side-by-side templates for this group only) */}
        {activeTab === 'training' && (
          <TrainingSection
            workerGroup={workerGroup}
            training={training}
            templates={effectiveTemplates}
            portfolio={portfolio}
            loading={loadingTraining}
            onOpenTemplatesTab={() => setActiveTab('templates')}
          />
        )}

        {/* Tab 4: Information / Copyable Templates */}
        {activeTab === 'templates' && (
          <TemplatesSection
            workerGroup={workerGroup}
            templates={effectiveTemplates}
            portfolio={portfolio}
            loading={loadingTemplates}
          />
        )}

        {/* Tab 5: Chat */}
        {activeTab === 'chat' && (
          <ChatPanel
            role="worker"
            messages={messages}
            selectedWorkerId={workerId}
            workerDisplayName={workerName}
          />
        )}
      </main>

      {/* Modal: Send Lead to Admin */}
      {leadModalOpen && (
        <div className="fixed inset-0 z-50 bg-[#0F172A]/40 flex items-center justify-center p-4">
          <div className="w-full max-w-lg bg-white border border-[#E2E8F0] rounded-xl overflow-hidden shadow-lg">
            <div className="px-5 py-4 border-b border-[#E2E8F0] flex items-center justify-between">
              <div>
                <h2 className="text-base font-semibold text-[#0F172A]">
                  Отправка заявки администратору
                </h2>
                <p className="text-xs text-[#64748B]">
                  Укажите способ связи с покупателем (обязательно) и детали заказа
                </p>
              </div>
              <button
                type="button"
                onClick={() => setLeadModalOpen(false)}
                className="p-1.5 text-[#64748B] hover:text-[#0F172A]"
                aria-label="Закрыть окно"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form
              onSubmit={handleSubmitLead}
              className="p-5 space-y-3.5 max-h-[80vh] overflow-y-auto"
            >
              {/* Product Selection */}
              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-[#475569]">
                  Что желает приобрести клиент
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {activeProducts.map((option) => {
                    const selected = leadDraft.productType === option.id;
                    return (
                      <button
                        key={option.id}
                        type="button"
                        onClick={() =>
                          setLeadDraft((d) => ({
                            ...d,
                            productType: selected ? '' : option.id,
                          }))
                        }
                        className={`px-3 py-2 text-xs font-medium text-left rounded-lg border transition-colors flex items-center justify-between gap-2 ${
                          selected
                            ? 'bg-[#EFF6FF] border-[#1D4ED8] text-[#1D4ED8]'
                            : 'bg-white border-[#CBD5E1] text-[#334155] hover:bg-[#F8FAFC]'
                        }`}
                      >
                        <span className="truncate">{option.name}</span>
                        <span className="font-mono font-semibold tabular-nums shrink-0 opacity-80">
                          {getProductPercentForGroup(
                            option,
                            workerGroup,
                            commissionSettings.defaultPercent ?? DEFAULT_COMMISSION_PERCENT
                          )}%
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#475569] mb-1">
                    Организация (необязательно)
                  </label>
                  <input
                    type="text"
                    maxLength={FIELD_LIMITS.organizationMax}
                    value={leadDraft.organization}
                    onChange={(e) =>
                      setLeadDraft((d) => ({ ...d, organization: e.target.value }))
                    }
                    placeholder="Название компании"
                    className="w-full px-3 py-2 text-sm bg-white border border-[#CBD5E1] rounded-lg focus:outline-none focus:border-[#1D4ED8]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#475569] mb-1">
                    Адрес (необязательно)
                  </label>
                  <input
                    type="text"
                    maxLength={FIELD_LIMITS.addressMax}
                    value={leadDraft.address}
                    onChange={(e) =>
                      setLeadDraft((d) => ({ ...d, address: e.target.value }))
                    }
                    placeholder="Адрес объекта"
                    className="w-full px-3 py-2 text-sm bg-white border border-[#CBD5E1] rounded-lg focus:outline-none focus:border-[#1D4ED8]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#475569] mb-1">
                    Телефон покупателя (необязательно)
                  </label>
                  <input
                    type="text"
                    maxLength={FIELD_LIMITS.clientPhoneMax}
                    value={leadDraft.clientPhone}
                    onChange={(e) =>
                      setLeadDraft((d) => ({ ...d, clientPhone: e.target.value }))
                    }
                    placeholder="+374 ..."
                    className="w-full px-3 py-2 text-sm bg-white border border-[#CBD5E1] rounded-lg focus:outline-none focus:border-[#1D4ED8]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#475569] mb-1">
                    Почта / Email (необязательно)
                  </label>
                  <input
                    type="email"
                    maxLength={FIELD_LIMITS.clientEmailMax}
                    value={leadDraft.clientEmail}
                    onChange={(e) =>
                      setLeadDraft((d) => ({ ...d, clientEmail: e.target.value }))
                    }
                    placeholder="client@example.com"
                    className="w-full px-3 py-2 text-sm bg-white border border-[#CBD5E1] rounded-lg focus:outline-none focus:border-[#1D4ED8]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#0F172A] mb-1">
                  Как именно админ должен связаться с покупателем *
                </label>
                <input
                  type="text"
                  required
                  maxLength={FIELD_LIMITS.contactPreferenceMax}
                  value={leadDraft.contactPreference}
                  onChange={(e) => {
                    setLeadDraft((d) => ({ ...d, contactPreference: e.target.value }));
                    if (leadError) setLeadError('');
                  }}
                  placeholder="Например: позвонить после 16:00 или написать в Telegram/WhatsApp"
                  className="w-full px-3 py-2 text-sm bg-white border border-[#CBD5E1] rounded-lg focus:outline-none focus:border-[#1D4ED8]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#475569] mb-1">
                  Основные вопросы, которые интересуют клиента (необязательно)
                </label>
                <textarea
                  rows={3}
                  maxLength={FIELD_LIMITS.clientQuestionsMax}
                  value={leadDraft.clientQuestions}
                  onChange={(e) =>
                    setLeadDraft((d) => ({ ...d, clientQuestions: e.target.value }))
                  }
                  placeholder="Что спрашивал клиент, какие условия или цены интересуют..."
                  className="w-full px-3 py-2 text-sm bg-white border border-[#CBD5E1] rounded-lg focus:outline-none focus:border-[#1D4ED8]"
                />
              </div>

              {leadError && (
                <p className="text-xs text-[#B91C1C] bg-[#FEF2F2] border border-[#FECACA] rounded-lg px-3 py-2">
                  {leadError}
                </p>
              )}

              <div className="pt-2 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setLeadModalOpen(false)}
                  className="px-4 py-2 text-sm font-medium text-[#475569] hover:text-[#0F172A] rounded-lg"
                >
                  Отмена
                </button>
                <button
                  type="submit"
                  disabled={sendingLead || !leadDraft.contactPreference.trim()}
                  className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-[#1D4ED8] hover:bg-[#1E40AF] disabled:opacity-50 rounded-lg transition-colors"
                >
                  <Send className="w-4 h-4" />
                  {sendingLead ? 'Отправка...' : 'Отправить администратору'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
