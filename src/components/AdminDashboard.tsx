import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import {
  Check,
  Clock,
  Copy,
  Download,
  Edit3,
  FileSpreadsheet,
  GraduationCap,
  Layers,
  LogOut,
  MessageSquare,
  Percent,
  PhoneCall,
  Plus,
  Search,
  Settings,
  Trash2,
  UserPlus,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../firebase';
import {
  ADMIN_ACCESS_CODE,
  clampText,
  computeWorkerEarning,
  DEFAULT_COMMISSION_PERCENT,
  FIELD_LIMITS,
  formatAMD,
  formatDateTime,
  generateWorkerCode,
  getProductPercentForGroup,
  getProductRatePercent,
  getProductsForGroup,
  getProductTypeLabel,
  getWorkerGroupLabel,
  hashAccessCode,
  normalizeWorkerGroup,
  resolveProducts,
  WORKER_GROUPS,
  type CallRecord,
  type CallStatus,
  type ChatMessage,
  type CommissionSettings,
  type Lead,
  type LeadAdminStatus,
  type LeadProductType,
  type ProductRate,
  type Worker,
  type WorkerGroup,
} from '../types';
import { exportLeadsToCSV, exportLeadsToExcel } from '../utils/exportLeads';
import { AdminInstallButton } from './AdminInstallButton';
import { AdminNotificationsBell } from './AdminNotificationsBell';
import { AdminProductsManager } from './AdminProductsManager';
import { AdminTrainingManager } from './AdminTrainingManager';
import { BrandMark } from './BrandMark';
import { ChatPanel } from './ChatPanel';

interface AdminDashboardProps {
  onSwitchCode: () => void;
}

type AdminSection = 'leads' | 'calls' | 'workers' | 'products' | 'content' | 'chat';

export function AdminDashboard({ onSwitchCode }: AdminDashboardProps) {
  const [section, setSection] = useState<AdminSection>('leads');
  const [workers, setWorkers] = useState<Worker[]>([]);
  const [calls, setCalls] = useState<CallRecord[]>([]);
  const [leads, setLeads] = useState<Lead[]>([]);
  const [leadsLoaded, setLeadsLoaded] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [messagesLoaded, setMessagesLoaded] = useState(false);
  const [commissionSettings, setCommissionSettings] = useState<CommissionSettings>({
    defaultPercent: DEFAULT_COMMISSION_PERCENT,
    currency: 'AMD',
  });
  const [remoteProducts, setRemoteProducts] = useState<ProductRate[]>([]);

  // Filters
  const [leadStatusFilter, setLeadStatusFilter] = useState<'all' | LeadAdminStatus>('all');
  const [leadProductFilter, setLeadProductFilter] = useState<'all' | LeadProductType>('all');
  const [leadWorkerFilter, setLeadWorkerFilter] = useState<string>('all');
  const [leadSearch, setLeadSearch] = useState('');

  const [callWorkerFilter, setCallWorkerFilter] = useState<string>('all');
  const [callStatusFilter, setCallStatusFilter] = useState<'all' | CallStatus>('all');
  const [callSearch, setCallSearch] = useState('');

  const [workerGroupFilter, setWorkerGroupFilter] = useState<'all' | WorkerGroup>('all');

  // Chat selection
  const [chatWorkerId, setChatWorkerId] = useState<string>('');

  // Payment modal (when clicking ✓)
  const [payingLead, setPayingLead] = useState<Lead | null>(null);
  const [payProductType, setPayProductType] = useState<string>('');
  const [payAmountInput, setPayAmountInput] = useState('');
  const [payPercentInput, setPayPercentInput] = useState('20');
  const [payAdminNote, setPayAdminNote] = useState('');
  const [savingPay, setSavingPay] = useState(false);

  // Full Lead Edit modal
  const [editingLead, setEditingLead] = useState<Lead | null>(null);
  const [editLeadForm, setEditLeadForm] = useState({
    organization: '',
    address: '',
    clientPhone: '',
    clientEmail: '',
    productType: '' as LeadProductType | '',
    contactPreference: '',
    clientQuestions: '',
    adminStatus: 'new' as LeadAdminStatus,
    checkAmount: '0',
    commissionPercent: '20',
    adminNote: '',
  });
  const [savingLeadEdit, setSavingLeadEdit] = useState(false);

  // Call Edit modal
  const [editingCall, setEditingCall] = useState<CallRecord | null>(null);
  const [editCallForm, setEditCallForm] = useState({
    organization: '',
    address: '',
    callStatus: 'pending' as CallStatus,
    notes: '',
  });

  // Commission setting form
  const [percentInput, setPercentInput] = useState('20');
  const [savingPercent, setSavingPercent] = useState(false);

  // Add Worker form
  const [newWorkerName, setNewWorkerName] = useState('');
  const [newWorkerCode, setNewWorkerCode] = useState(() => generateWorkerCode(4));
  const [newWorkerGroup, setNewWorkerGroup] = useState<WorkerGroup>('group_1');
  const [newWorkerUseDefault, setNewWorkerUseDefault] = useState(true);
  const [newWorkerCustomPercent, setNewWorkerCustomPercent] = useState('20');
  const [addingWorker, setAddingWorker] = useState(false);
  const [workerFormError, setWorkerFormError] = useState('');

  // Edit Worker modal
  const [editingWorker, setEditingWorker] = useState<Worker | null>(null);
  const [editWorkerForm, setEditWorkerForm] = useState({
    name: '',
    codeHint: '',
    workerGroup: 'group_1' as WorkerGroup,
    useDefaultPercent: true,
    customPercent: '20',
  });
  const [editWorkerError, setEditWorkerError] = useState('');

  // Inline delete confirmations (no window.confirm)
  const [confirmDeleteLeadId, setConfirmDeleteLeadId] = useState<string | null>(null);
  const [confirmDeleteCallId, setConfirmDeleteCallId] = useState<string | null>(null);
  const [confirmDeleteWorkerId, setConfirmDeleteWorkerId] = useState<string | null>(null);

  const [toast, setToast] = useState('');

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((prev) => (prev === msg ? '' : prev));
    }, 3500);
  }, []);

  useEffect(() => {
    const unsubSettings = onSnapshot(
      doc(db, 'settings', 'commission'),
      (snap) => {
        if (snap.exists()) {
          const data = snap.data() as CommissionSettings;
          setCommissionSettings(data);
          setPercentInput(String(data.defaultPercent ?? DEFAULT_COMMISSION_PERCENT));
        }
      },
      (err) => handleFirestoreError(err, OperationType.GET, 'settings/commission')
    );

    const unsubWorkers = onSnapshot(
      query(collection(db, 'workers'), limit(100)),
      (snap) => {
        const list: Worker[] = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<Worker, 'id'>),
        }));
        list.sort(
          (a, b) => (a.createdAt?.toMillis() ?? 0) - (b.createdAt?.toMillis() ?? 0)
        );
        setWorkers(list);
        setChatWorkerId((prev) => (prev && list.some((w) => w.id === prev) ? prev : list[0]?.id || ''));
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'workers')
    );

    const unsubCalls = onSnapshot(
      query(collection(db, 'calls'), limit(300)),
      (snap) => {
        const list: CallRecord[] = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<CallRecord, 'id'>),
        }));
        list.sort(
          (a, b) => (b.createdAt?.toMillis() ?? Date.now()) - (a.createdAt?.toMillis() ?? Date.now())
        );
        setCalls(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'calls')
    );

    const unsubLeads = onSnapshot(
      query(collection(db, 'leads'), limit(300)),
      (snap) => {
        const list: Lead[] = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<Lead, 'id'>),
        }));
        list.sort(
          (a, b) => (b.createdAt?.toMillis() ?? Date.now()) - (a.createdAt?.toMillis() ?? Date.now())
        );
        setLeads(list);
        setLeadsLoaded(true);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'leads')
    );

    const unsubMessages = onSnapshot(
      query(collection(db, 'messages'), limit(400)),
      (snap) => {
        const list: ChatMessage[] = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<ChatMessage, 'id'>),
        }));
        setMessages(list);
        setMessagesLoaded(true);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'messages')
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
      (err) => handleFirestoreError(err, OperationType.LIST, 'products')
    );

    return () => {
      unsubSettings();
      unsubWorkers();
      unsubCalls();
      unsubLeads();
      unsubMessages();
      unsubProducts();
    };
  }, []);

  const unreadMessagesCount = useMemo(
    () => messages.filter((m) => m.senderRole === 'worker' && !m.readByAdmin).length,
    [messages]
  );

  const workerMap = useMemo(() => {
    const map: Record<string, Worker> = {};
    for (const w of workers) map[w.id] = w;
    return map;
  }, [workers]);

  const products = useMemo(() => resolveProducts(remoteProducts), [remoteProducts]);

  const getWorkerGroup = (workerId: string): WorkerGroup => {
    return normalizeWorkerGroup(workerMap[workerId]?.workerGroup);
  };

  const getEffectivePercentForLead = (workerId: string, productType?: string): number => {
    const w = workerMap[workerId];
    if (w && !w.useDefaultPercent) {
      return w.customPercent;
    }
    return getProductRatePercent(
      productType,
      products,
      commissionSettings.defaultPercent ?? DEFAULT_COMMISSION_PERCENT,
      normalizeWorkerGroup(w?.workerGroup)
    );
  };

  const handleMarkMessagesRead = useCallback(
    async (workerId?: string) => {
      const targets = messages.filter(
        (m) =>
          m.senderRole === 'worker' &&
          !m.readByAdmin &&
          (!workerId || m.workerId === workerId)
      );
      if (targets.length === 0) return;
      try {
        await Promise.all(
          targets.map((m) => updateDoc(doc(db, 'messages', m.id), { readByAdmin: true }))
        );
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, 'messages');
      }
    },
    [messages]
  );

  const leadStats = useMemo(() => {
    const paid = leads.filter((l) => l.adminStatus === 'paid');
    const inProgress = leads.filter((l) => l.adminStatus === 'in_progress');
    const newLeads = leads.filter((l) => l.adminStatus === 'new');
    const totalRevenue = paid.reduce((sum, l) => sum + (l.checkAmount || 0), 0);
    const totalPayouts = paid.reduce((sum, l) => sum + (l.workerEarning || 0), 0);
    return {
      totalRevenue,
      totalPayouts,
      inProgressCount: inProgress.length,
      newCount: newLeads.length,
    };
  }, [leads]);

  const filteredLeads = useMemo(() => {
    const q = leadSearch.trim().toLowerCase();
    return leads.filter((l) => {
      if (leadStatusFilter !== 'all' && l.adminStatus !== leadStatusFilter) return false;
      if (leadProductFilter !== 'all' && l.productType !== leadProductFilter) return false;
      if (leadWorkerFilter !== 'all' && l.workerId !== leadWorkerFilter) return false;
      if (!q) return true;
      return (
        l.organization.toLowerCase().includes(q) ||
        l.address.toLowerCase().includes(q) ||
        l.clientPhone.toLowerCase().includes(q) ||
        l.clientEmail.toLowerCase().includes(q) ||
        l.workerName.toLowerCase().includes(q) ||
        getProductTypeLabel(l.productType, products).toLowerCase().includes(q)
      );
    });
  }, [leads, leadStatusFilter, leadProductFilter, leadWorkerFilter, leadSearch, products]);

  const filteredWorkers = useMemo(() => {
    if (workerGroupFilter === 'all') return workers;
    return workers.filter((w) => normalizeWorkerGroup(w.workerGroup) === workerGroupFilter);
  }, [workers, workerGroupFilter]);

  const filteredCalls = useMemo(() => {
    const q = callSearch.trim().toLowerCase();
    return calls.filter((c) => {
      if (callWorkerFilter !== 'all' && c.workerId !== callWorkerFilter) return false;
      if (callStatusFilter !== 'all' && c.callStatus !== callStatusFilter) return false;
      if (!q) return true;
      return (
        c.organization.toLowerCase().includes(q) ||
        c.address.toLowerCase().includes(q) ||
        c.workerName.toLowerCase().includes(q)
      );
    });
  }, [calls, callWorkerFilter, callStatusFilter, callSearch]);

  // --- Lead Actions ---
  const openPayModal = (lead: Lead) => {
    const effectivePercent = getEffectivePercentForLead(lead.workerId, lead.productType);
    setPayingLead(lead);
    setPayProductType(lead.productType || '');
    setPayAmountInput(lead.checkAmount > 0 ? String(lead.checkAmount) : '');
    setPayPercentInput(String(lead.checkAmount > 0 ? lead.commissionPercent : effectivePercent));
    setPayAdminNote(lead.adminNote || '');
  };

  const handleConfirmPaid = async (e: FormEvent) => {
    e.preventDefault();
    if (!payingLead) return;
    const amount = Number(payAmountInput);
    const percent = Number(payPercentInput);
    if (!Number.isFinite(amount) || amount <= 0 || amount > FIELD_LIMITS.maxAmount) return;
    if (!Number.isFinite(percent) || percent < 0 || percent > 100) return;

    const earning = computeWorkerEarning(amount, percent);
    setSavingPay(true);
    try {
      await updateDoc(doc(db, 'leads', payingLead.id), {
        productType: payProductType,
        adminStatus: 'paid',
        checkAmount: Math.round(amount),
        commissionPercent: percent,
        workerEarning: earning,
        adminNote: clampText(payAdminNote, FIELD_LIMITS.adminNoteMax),
        updatedAt: serverTimestamp(),
      });
      setPayingLead(null);
      showToast(`Оплата подтверждена: чек ${formatAMD(amount)}, рабочему +${formatAMD(earning)}`);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `leads/${payingLead.id}`);
    } finally {
      setSavingPay(false);
    }
  };

  const handleQuickLeadStatus = async (lead: Lead, status: 'in_progress' | 'refused') => {
    try {
      await updateDoc(doc(db, 'leads', lead.id), {
        adminStatus: status,
        checkAmount: 0,
        workerEarning: 0,
        updatedAt: serverTimestamp(),
      });
      showToast(status === 'in_progress' ? 'Статус изменён: В процессе' : 'Статус изменён: Отказ');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `leads/${lead.id}`);
    }
  };

  const openEditLeadModal = (lead: Lead) => {
    setEditingLead(lead);
    setEditLeadForm({
      organization: lead.organization,
      address: lead.address,
      clientPhone: lead.clientPhone,
      clientEmail: lead.clientEmail,
      productType: lead.productType || '',
      contactPreference: lead.contactPreference,
      clientQuestions: lead.clientQuestions,
      adminStatus: lead.adminStatus,
      checkAmount: String(lead.checkAmount),
      commissionPercent: String(
        lead.commissionPercent || getEffectivePercentForLead(lead.workerId, lead.productType)
      ),
      adminNote: lead.adminNote,
    });
  };

  const handleSaveLeadEdit = async (e: FormEvent) => {
    e.preventDefault();
    if (!editingLead) return;
    const rawAmount = Number(editLeadForm.checkAmount) || 0;
    const safeAmount = Math.max(0, Math.min(FIELD_LIMITS.maxAmount, Math.round(rawAmount)));
    const rawPercent = Number(editLeadForm.commissionPercent);
    const safePercent = Number.isFinite(rawPercent)
      ? Math.max(0, Math.min(100, rawPercent))
      : DEFAULT_COMMISSION_PERCENT;

    const isPaid = editLeadForm.adminStatus === 'paid';
    const finalAmount = isPaid ? safeAmount : 0;
    const finalEarning = isPaid ? computeWorkerEarning(finalAmount, safePercent) : 0;

    setSavingLeadEdit(true);
    try {
      await updateDoc(doc(db, 'leads', editingLead.id), {
        organization: clampText(editLeadForm.organization, FIELD_LIMITS.organizationMax),
        address: clampText(editLeadForm.address, FIELD_LIMITS.addressMax),
        clientPhone: clampText(editLeadForm.clientPhone, FIELD_LIMITS.clientPhoneMax),
        clientEmail: clampText(editLeadForm.clientEmail, FIELD_LIMITS.clientEmailMax),
        productType: editLeadForm.productType,
        contactPreference: clampText(
          editLeadForm.contactPreference,
          FIELD_LIMITS.contactPreferenceMax
        ),
        clientQuestions: clampText(editLeadForm.clientQuestions, FIELD_LIMITS.clientQuestionsMax),
        adminStatus: editLeadForm.adminStatus,
        checkAmount: finalAmount,
        commissionPercent: safePercent,
        workerEarning: finalEarning,
        adminNote: clampText(editLeadForm.adminNote, FIELD_LIMITS.adminNoteMax),
        updatedAt: serverTimestamp(),
      });
      setEditingLead(null);
      showToast('Заявка обновлена');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `leads/${editingLead.id}`);
    } finally {
      setSavingLeadEdit(false);
    }
  };

  const handleDeleteLead = async (leadId: string) => {
    try {
      await deleteDoc(doc(db, 'leads', leadId));
      setConfirmDeleteLeadId(null);
      showToast('Заявка удалена');
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `leads/${leadId}`);
    }
  };

  // --- Call Actions ---
  const handleSaveCallEdit = async (e: FormEvent) => {
    e.preventDefault();
    if (!editingCall) return;
    const org = clampText(editCallForm.organization, FIELD_LIMITS.organizationMax);
    const addr = clampText(editCallForm.address, FIELD_LIMITS.addressMax);
    if (!org || !addr) return;
    try {
      await updateDoc(doc(db, 'calls', editingCall.id), {
        organization: org,
        address: addr,
        callStatus: editCallForm.callStatus,
        notes: clampText(editCallForm.notes, FIELD_LIMITS.notesMax),
        updatedAt: serverTimestamp(),
      });
      setEditingCall(null);
      showToast('Запись обзвона обновлена');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `calls/${editingCall.id}`);
    }
  };

  const handleDeleteCall = async (callId: string) => {
    try {
      await deleteDoc(doc(db, 'calls', callId));
      setConfirmDeleteCallId(null);
      showToast('Запись обзвона удалена');
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `calls/${callId}`);
    }
  };

  // --- Commission & Worker Actions ---
  const handleSaveCommission = async (e: FormEvent) => {
    e.preventDefault();
    const val = Number(percentInput);
    if (!Number.isFinite(val) || val < 0 || val > 100) return;
    setSavingPercent(true);
    try {
      await setDoc(doc(db, 'settings', 'commission'), {
        defaultPercent: val,
        currency: 'AMD',
        updatedAt: serverTimestamp(),
      });
      showToast(`Базовая комиссия обновлена: ${val}%`);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'settings/commission');
    } finally {
      setSavingPercent(false);
    }
  };

  const handleAddWorker = async (e: FormEvent) => {
    e.preventDefault();
    setWorkerFormError('');
    const name = clampText(newWorkerName, FIELD_LIMITS.workerNameMax);
    const code = newWorkerCode.trim();
    const customPercent = Number(newWorkerCustomPercent);

    if (!name) {
      setWorkerFormError('Укажите имя сотрудника.');
      return;
    }
    if (code.length < FIELD_LIMITS.codeHintMin || code.length > FIELD_LIMITS.codeHintMax) {
      setWorkerFormError('Код доступа должен содержать от 2 до 32 символов.');
      return;
    }
    if (code === ADMIN_ACCESS_CODE) {
      setWorkerFormError('Этот код зарезервирован для администратора. Выберите другой код.');
      return;
    }
    if (workers.some((w) => w.codeHint === code)) {
      setWorkerFormError('Такой код уже используется другим сотрудником.');
      return;
    }
    if (!Number.isFinite(customPercent) || customPercent < 0 || customPercent > 100) {
      setWorkerFormError('Процент должен быть от 0 до 100.');
      return;
    }

    setAddingWorker(true);
    try {
      const codeHash = await hashAccessCode(code);
      const workerRef = await addDoc(collection(db, 'workers'), {
        name,
        codeHint: code,
        active: true,
        workerGroup: newWorkerGroup,
        useDefaultPercent: newWorkerUseDefault,
        customPercent: newWorkerUseDefault ? commissionSettings.defaultPercent : customPercent,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      await setDoc(doc(db, 'accessGrants', codeHash), {
        workerId: workerRef.id,
        workerName: name,
        workerGroup: newWorkerGroup,
        active: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      setNewWorkerName('');
      setNewWorkerCode(generateWorkerCode(4));
      setNewWorkerGroup('group_1');
      setNewWorkerUseDefault(true);
      showToast(
        `Сотрудник «${name}» добавлен (${getWorkerGroupLabel(newWorkerGroup)}, код: ${code})`
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'workers / accessGrants');
    } finally {
      setAddingWorker(false);
    }
  };

  const handleToggleWorkerActive = async (worker: Worker) => {
    const nextActive = !worker.active;
    try {
      await updateDoc(doc(db, 'workers', worker.id), {
        active: nextActive,
        updatedAt: serverTimestamp(),
      });
      const codeHash = await hashAccessCode(worker.codeHint);
      await updateDoc(doc(db, 'accessGrants', codeHash), {
        active: nextActive,
        updatedAt: serverTimestamp(),
      });
      showToast(nextActive ? `Доступ для ${worker.name} включён` : `Доступ для ${worker.name} отключён`);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `workers/${worker.id}`);
    }
  };

  const handleSaveWorkerEdit = async (e: FormEvent) => {
    e.preventDefault();
    if (!editingWorker) return;
    setEditWorkerError('');
    const name = clampText(editWorkerForm.name, FIELD_LIMITS.workerNameMax);
    const nextCode = editWorkerForm.codeHint.trim();
    const customPercent = Number(editWorkerForm.customPercent);

    if (!name) {
      setEditWorkerError('Имя обязательно.');
      return;
    }
    if (nextCode.length < FIELD_LIMITS.codeHintMin || nextCode.length > FIELD_LIMITS.codeHintMax) {
      setEditWorkerError('Код от 2 до 32 символов.');
      return;
    }
    if (nextCode === ADMIN_ACCESS_CODE) {
      setEditWorkerError('Код 2278 зарезервирован для администратора.');
      return;
    }
    if (workers.some((w) => w.id !== editingWorker.id && w.codeHint === nextCode)) {
      setEditWorkerError('Этот код уже назначен другому сотруднику.');
      return;
    }
    if (!Number.isFinite(customPercent) || customPercent < 0 || customPercent > 100) {
      setEditWorkerError('Процент от 0 до 100.');
      return;
    }

    try {
      const oldHash = await hashAccessCode(editingWorker.codeHint);
      const newHash = await hashAccessCode(nextCode);

      await updateDoc(doc(db, 'workers', editingWorker.id), {
        name,
        codeHint: nextCode,
        workerGroup: editWorkerForm.workerGroup,
        useDefaultPercent: editWorkerForm.useDefaultPercent,
        customPercent: editWorkerForm.useDefaultPercent
          ? commissionSettings.defaultPercent
          : customPercent,
        updatedAt: serverTimestamp(),
      });

      if (oldHash !== newHash) {
        await deleteDoc(doc(db, 'accessGrants', oldHash));
        await setDoc(doc(db, 'accessGrants', newHash), {
          workerId: editingWorker.id,
          workerName: name,
          workerGroup: editWorkerForm.workerGroup,
          active: editingWorker.active,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } else {
        await updateDoc(doc(db, 'accessGrants', newHash), {
          workerName: name,
          workerGroup: editWorkerForm.workerGroup,
          updatedAt: serverTimestamp(),
        });
      }

      // Sync active sessions for this worker so group changes take effect immediately
      const sessionsSnap = await getDocs(
        query(collection(db, 'workerSessions'), where('workerId', '==', editingWorker.id))
      );
      if (oldHash !== newHash) {
        await Promise.all(sessionsSnap.docs.map((s) => deleteDoc(s.ref)));
      } else {
        await Promise.all(
          sessionsSnap.docs.map((s) =>
            updateDoc(s.ref, {
              workerName: name,
              workerGroup: editWorkerForm.workerGroup,
              updatedAt: serverTimestamp(),
            })
          )
        );
      }

      setEditingWorker(null);
      showToast('Данные сотрудника обновлены');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `workers/${editingWorker.id}`);
    }
  };

  const handleDeleteWorker = async (worker: Worker) => {
    try {
      const codeHash = await hashAccessCode(worker.codeHint);
      await deleteDoc(doc(db, 'accessGrants', codeHash));

      // Revoke all active sessions so the worker is logged out immediately
      const sessionsSnap = await getDocs(
        query(collection(db, 'workerSessions'), where('workerId', '==', worker.id))
      );
      await Promise.all(sessionsSnap.docs.map((s) => deleteDoc(s.ref)));

      await deleteDoc(doc(db, 'workers', worker.id));
      setConfirmDeleteWorkerId(null);
      showToast(`Код «${worker.codeHint}» (${worker.name}) удалён — вход заблокирован`);
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `workers/${worker.id}`);
    }
  };

  const handleCopyCode = async (code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      showToast(`Код ${code} скопирован`);
    } catch {
      showToast(`Код сотрудника: ${code}`);
    }
  };

  const renderLeadStatusLabel = (status: LeadAdminStatus) => {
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
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#1D4ED8]">
            Новая заявка
          </span>
        );
    }
  };

  const navItems: { id: AdminSection; label: string; icon: typeof Wallet; badge?: number }[] = [
    { id: 'leads', label: 'Заявки и оплаты', icon: Wallet, badge: leadStats.newCount },
    { id: 'calls', label: 'Журнал обзвона', icon: PhoneCall },
    { id: 'workers', label: 'Рабочие и коды', icon: Users },
    { id: 'products', label: 'Услуги и %', icon: Layers },
    { id: 'content', label: 'Обучение и шаблоны', icon: GraduationCap },
    { id: 'chat', label: 'Сообщения рабочим', icon: MessageSquare, badge: unreadMessagesCount },
  ];

  return (
    <div className="min-h-screen bg-flashbak-canvas text-[#0F172A] flex flex-col lg:flex-row">
      {/* Sidebar Navigation (256px) */}
      <aside className="w-full lg:w-64 bg-white border-b lg:border-b-0 lg:border-r border-[#E2E8F0] flex flex-col shrink-0">
        <div className="h-16 px-5 border-b border-[#E2E8F0] flex items-center justify-between">
          <BrandMark subtitle="Админ-панель" />
          <span className="text-xs font-mono tabular-nums text-[#64748B]">
            {commissionSettings.defaultPercent}%
          </span>
        </div>

        <nav className="p-3 flex lg:flex-col gap-1 overflow-x-auto">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = section === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setSection(item.id)}
                className={`flex items-center justify-between gap-2.5 px-3 py-2.5 text-sm font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-[#EFF6FF] text-[#1D4ED8]'
                    : 'text-[#475569] hover:bg-[#F8FAFC] hover:text-[#0F172A]'
                }`}
              >
                <span className="flex items-center gap-2.5">
                  <Icon className="w-4 h-4 shrink-0" />
                  {item.label}
                </span>
                {item.badge !== undefined && item.badge > 0 && (
                  <span className="text-xs font-mono font-semibold tabular-nums text-[#1D4ED8]">
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
          <AdminInstallButton />
        </nav>

        <div className="hidden lg:block mt-auto p-4 border-t border-[#E2E8F0]">
          <button
            type="button"
            onClick={onSwitchCode}
            className="w-full inline-flex items-center justify-center gap-2 px-3.5 py-2 text-xs font-medium text-[#334155] bg-[#F8FAFC] hover:bg-[#F1F5F9] border border-[#E2E8F0] rounded-lg transition-colors"
          >
            <LogOut className="w-3.5 h-3.5" />
            Сменить код / Выйти
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="h-16 bg-white/95 backdrop-blur-sm border-b border-[#E2E8F0] px-4 sm:px-6 flex items-center justify-between gap-4 sticky top-0 z-20">
          <div className="min-w-0">
            <h1 className="text-base sm:text-lg font-semibold text-[#0F172A] truncate">
              {navItems.find((n) => n.id === section)?.label}
            </h1>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <span className="hidden md:inline text-xs text-[#64748B] font-mono tabular-nums">
              База: {commissionSettings.defaultPercent}% · AMD (֏)
            </span>
            <AdminNotificationsBell
              leads={leads}
              messages={messages}
              products={products}
              leadsLoaded={leadsLoaded}
              messagesLoaded={messagesLoaded}
              onOpenLeads={() => {
                setSection('leads');
                setLeadStatusFilter('new');
              }}
              onOpenChat={(wId) => {
                setChatWorkerId(wId);
                setSection('chat');
              }}
              onMarkMessagesRead={handleMarkMessagesRead}
              onToast={showToast}
            />
            <button
              type="button"
              onClick={onSwitchCode}
              className="lg:hidden inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#334155] bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg whitespace-nowrap"
            >
              <LogOut className="w-3.5 h-3.5" />
              Выйти
            </button>
          </div>
        </header>

        <main className="p-4 sm:p-6 max-w-6xl w-full mx-auto space-y-6">
          {toast && (
            <div className="px-4 py-3 bg-[#ECFDF5] border border-[#A7F3D0] text-[#065F46] text-sm font-medium rounded-lg">
              {toast}
            </div>
          )}

          {/* SECTION 1: LEADS & PAYMENTS */}
          {section === 'leads' && (
            <div className="space-y-6">
              <section className="grid grid-cols-2 lg:grid-cols-4 bg-white border border-[#E2E8F0] rounded-xl divide-y lg:divide-y-0 lg:divide-x divide-[#E2E8F0]">
                <div className="p-4 sm:p-5 space-y-1">
                  <div className="text-xs font-medium text-[#64748B]">Оплачено всего (чек)</div>
                  <div className="text-xl sm:text-2xl font-bold font-mono tabular-nums text-[#15803D]">
                    {formatAMD(leadStats.totalRevenue)}
                  </div>
                </div>
                <div className="p-4 sm:p-5 space-y-1">
                  <div className="text-xs font-medium text-[#64748B]">Начислено рабочим</div>
                  <div className="text-xl sm:text-2xl font-bold font-mono tabular-nums text-[#0F172A]">
                    {formatAMD(leadStats.totalPayouts)}
                  </div>
                </div>
                <div className="p-4 sm:p-5 space-y-1">
                  <div className="text-xs font-medium text-[#64748B]">В процессе (не оплачено)</div>
                  <div className="text-xl sm:text-2xl font-bold font-mono tabular-nums text-[#B45309]">
                    {leadStats.inProgressCount}
                  </div>
                </div>
                <div className="p-4 sm:p-5 space-y-1">
                  <div className="text-xs font-medium text-[#64748B]">Новых заявок</div>
                  <div className="text-xl sm:text-2xl font-bold font-mono tabular-nums text-[#1D4ED8]">
                    {leadStats.newCount}
                  </div>
                </div>
              </section>

              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <p className="text-xs text-[#64748B]">
                  Выгрузка учитывает активные фильтры списка ({filteredLeads.length} из {leads.length} записей)
                </p>
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    disabled={filteredLeads.length === 0}
                    onClick={() => {
                      exportLeadsToCSV(filteredLeads, products);
                      showToast(`Экспортировано в CSV: ${filteredLeads.length} записей`);
                    }}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#334155] bg-white hover:bg-[#F8FAFC] disabled:opacity-50 border border-[#CBD5E1] rounded-lg transition-colors whitespace-nowrap"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Экспорт CSV
                  </button>
                  <button
                    type="button"
                    disabled={filteredLeads.length === 0}
                    onClick={() => {
                      exportLeadsToExcel(filteredLeads, products);
                      showToast(`Экспортировано в Excel: ${filteredLeads.length} записей`);
                    }}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#0F172A] hover:bg-[#1E293B] disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap"
                  >
                    <FileSpreadsheet className="w-3.5 h-3.5" />
                    Экспорт Excel (.xlsx)
                  </button>
                </div>
              </div>

              <div className="bg-white border border-[#E2E8F0] rounded-xl overflow-hidden">
                <div className="p-4 border-b border-[#E2E8F0] flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                  <div className="flex items-center gap-1 p-1 bg-[#F1F5F9] rounded-lg overflow-x-auto">
                    {(
                      [
                        ['all', 'Все'],
                        ['new', 'Новые'],
                        ['in_progress', 'В процессе'],
                        ['paid', 'Оплачено'],
                        ['refused', 'Отказы'],
                      ] as const
                    ).map(([val, label]) => (
                      <button
                        key={val}
                        type="button"
                        onClick={() => setLeadStatusFilter(val)}
                        className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                          leadStatusFilter === val
                            ? 'bg-white text-[#0F172A] shadow-sm'
                            : 'text-[#475569] hover:text-[#0F172A]'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>

                  <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 flex-wrap">
                    <select
                      value={leadProductFilter}
                      onChange={(e) => setLeadProductFilter(e.target.value as 'all' | LeadProductType)}
                      className="px-3 py-1.5 text-sm bg-white border border-[#CBD5E1] rounded-lg text-[#0F172A] focus:outline-none focus:border-[#1D4ED8]"
                    >
                      <option value="all">Все продукты</option>
                      {products.map((opt) => {
                        const fallback = commissionSettings.defaultPercent ?? DEFAULT_COMMISSION_PERCENT;
                        const g1 = getProductPercentForGroup(opt, 'group_1', fallback);
                        const g2 = getProductPercentForGroup(opt, 'group_2', fallback);
                        const label =
                          opt.group === 'group_1'
                            ? `${opt.name} (Гр. 1: ${g1}%)`
                            : opt.group === 'group_2'
                            ? `${opt.name} (Гр. 2: ${g2}%)`
                            : `${opt.name} (Гр. 1: ${g1}% / Гр. 2: ${g2}%)`;
                        return (
                          <option key={opt.id} value={opt.id}>
                            {label}
                          </option>
                        );
                      })}
                    </select>

                    <select
                      value={leadWorkerFilter}
                      onChange={(e) => setLeadWorkerFilter(e.target.value)}
                      className="px-3 py-1.5 text-sm bg-white border border-[#CBD5E1] rounded-lg text-[#0F172A] focus:outline-none focus:border-[#1D4ED8]"
                    >
                      <option value="all">Все сотрудники</option>
                      {workers.map((w) => (
                        <option key={w.id} value={w.id}>
                          {w.name}
                        </option>
                      ))}
                    </select>

                    <div className="relative w-full sm:w-56">
                      <Search className="w-4 h-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type="text"
                        value={leadSearch}
                        onChange={(e) => setLeadSearch(e.target.value)}
                        placeholder="Поиск по клиенту / тел."
                        className="w-full pl-9 pr-3 py-1.5 text-sm bg-white border border-[#CBD5E1] rounded-lg text-[#0F172A] placeholder:text-[#94A3B8] focus:outline-none focus:border-[#1D4ED8]"
                      />
                    </div>
                  </div>
                </div>

                {filteredLeads.length === 0 ? (
                  <div className="p-10 text-center text-sm text-[#64748B]">
                    {leads.length === 0
                      ? 'Заявок от рабочих пока нет. Как только сотрудник отправит согласившегося клиента, он появится здесь.'
                      : 'По выбранным фильтрам заявок не найдено.'}
                  </div>
                ) : (
                  <div className="divide-y divide-[#E2E8F0]">
                    {filteredLeads.map((lead) => (
                      <div key={lead.id} className="p-5 space-y-3 hover:bg-[#F8FAFC]/60 transition-colors">
                        <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-3">
                          <div className="space-y-1 min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-sm font-bold text-[#0F172A]">
                                {lead.organization || 'Организация не указана'}
                              </span>
                              {lead.address && (
                                <>
                                  <span aria-hidden="true" className="text-[#CBD5E1]">·</span>
                                  <span className="text-sm text-[#334155]">{lead.address}</span>
                                </>
                              )}
                            </div>
                            <div className="flex flex-wrap items-center gap-2 text-xs text-[#64748B]">
                              <span>
                                Рабочий: <strong className="text-[#0F172A]">{lead.workerName}</strong>{' '}
                                <span className="text-[#64748B]">
                                  ({getWorkerGroupLabel(getWorkerGroup(lead.workerId))})
                                </span>
                              </span>
                              <span aria-hidden="true">·</span>
                              <span className="font-mono tabular-nums">{formatDateTime(lead.createdAt)}</span>
                              <span aria-hidden="true">·</span>
                              {renderLeadStatusLabel(lead.adminStatus)}
                            </div>
                          </div>

                          {/* Three core Admin decision buttons + Edit/Delete */}
                          <div className="flex flex-wrap items-center gap-2 shrink-0">
                            <button
                              type="button"
                              onClick={() => openPayModal(lead)}
                              title="Клиент согласился и оплатил полностью"
                              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border transition-colors whitespace-nowrap ${
                                lead.adminStatus === 'paid'
                                  ? 'bg-[#16A34A] border-[#16A34A] text-white'
                                  : 'bg-white border-[#CBD5E1] text-[#15803D] hover:bg-[#ECFDF5] hover:border-[#16A34A]'
                              }`}
                            >
                              <Check className="w-3.5 h-3.5" />
                              Оплатил (Чек)
                            </button>

                            <button
                              type="button"
                              onClick={() => handleQuickLeadStatus(lead, 'in_progress')}
                              title="В процессе, но ещё не оплачено"
                              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border transition-colors whitespace-nowrap ${
                                lead.adminStatus === 'in_progress'
                                  ? 'bg-[#D97706] border-[#D97706] text-white'
                                  : 'bg-white border-[#CBD5E1] text-[#B45309] hover:bg-[#FFFBEB] hover:border-[#D97706]'
                              }`}
                            >
                              <Clock className="w-3.5 h-3.5" />
                              В процессе
                            </button>

                            <button
                              type="button"
                              onClick={() => handleQuickLeadStatus(lead, 'refused')}
                              title="Клиент отказался"
                              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border transition-colors whitespace-nowrap ${
                                lead.adminStatus === 'refused'
                                  ? 'bg-[#DC2626] border-[#DC2626] text-white'
                                  : 'bg-white border-[#CBD5E1] text-[#B91C1C] hover:bg-[#FEF2F2] hover:border-[#DC2626]'
                              }`}
                            >
                              <X className="w-3.5 h-3.5" />
                              Отказался
                            </button>

                            <button
                              type="button"
                              onClick={() => openEditLeadModal(lead)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-[#334155] bg-[#F8FAFC] hover:bg-[#F1F5F9] border border-[#E2E8F0] rounded-lg transition-colors whitespace-nowrap"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                              Ред.
                            </button>

                            {confirmDeleteLeadId === lead.id ? (
                              <div className="inline-flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => handleDeleteLead(lead.id)}
                                  className="px-2.5 py-1.5 text-xs font-semibold text-white bg-[#DC2626] rounded-lg"
                                >
                                  Удалить
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteLeadId(null)}
                                  className="px-2 py-1.5 text-xs text-[#64748B]"
                                >
                                  Нет
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteLeadId(lead.id)}
                                aria-label="Удалить заявку"
                                className="p-1.5 text-[#94A3B8] hover:text-[#B91C1C]"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            )}
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-xs text-[#334155]">
                          {lead.productType && (
                            <span>
                              Желает приобрести:{' '}
                              <strong className="text-[#1D4ED8]">
                                {getProductTypeLabel(lead.productType, products)}
                              </strong>
                            </span>
                          )}
                          <span>
                            Телефон: <strong className="font-mono">{lead.clientPhone || 'не указан'}</strong>
                          </span>
                          <span>
                            Почта: <strong>{lead.clientEmail || 'не указана'}</strong>
                          </span>
                          {lead.contactPreference && (
                            <span>Как связаться: <strong>{lead.contactPreference}</strong></span>
                          )}
                        </div>

                        {lead.clientQuestions && (
                          <p className="text-xs text-[#334155] bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg px-3 py-2">
                            Вопросы клиента: {lead.clientQuestions}
                          </p>
                        )}

                        {lead.adminNote && (
                          <p className="text-xs text-[#1E3A8A] bg-[#EFF6FF] border border-[#BFDBFE] rounded-lg px-3 py-2">
                            Заметка администратора: {lead.adminNote}
                          </p>
                        )}

                        {lead.adminStatus === 'paid' && (
                          <div className="flex flex-wrap items-center gap-3 text-xs font-mono tabular-nums pt-1">
                            <span className="text-[#475569]">
                              Сумма чека: <strong className="text-[#0F172A]">{formatAMD(lead.checkAmount)}</strong>
                            </span>
                            <span aria-hidden="true" className="text-[#CBD5E1]">·</span>
                            <span className="text-[#475569]">
                              Процент: <strong className="text-[#0F172A]">{lead.commissionPercent}%</strong>
                            </span>
                            <span aria-hidden="true" className="text-[#CBD5E1]">·</span>
                            <span className="text-[#15803D] font-semibold">
                              Рабочему начислено: {formatAMD(lead.workerEarning)}
                            </span>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* SECTION 2: ALL WORKERS CALL LOG */}
          {section === 'calls' && (
            <div className="bg-white border border-[#E2E8F0] rounded-xl overflow-hidden">
              <div className="p-4 border-b border-[#E2E8F0] flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                <div className="flex items-center gap-1 p-1 bg-[#F1F5F9] rounded-lg overflow-x-auto">
                  {(
                    [
                      ['all', 'Все звонки'],
                      ['pending', 'Ожидают'],
                      ['agreed', 'Согласились'],
                      ['refused', 'Отказались'],
                    ] as const
                  ).map(([val, label]) => (
                    <button
                      key={val}
                      type="button"
                      onClick={() => setCallStatusFilter(val)}
                      className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                        callStatusFilter === val
                          ? 'bg-white text-[#0F172A] shadow-sm'
                          : 'text-[#475569] hover:text-[#0F172A]'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>

                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
                  <select
                    value={callWorkerFilter}
                    onChange={(e) => setCallWorkerFilter(e.target.value)}
                    className="px-3 py-1.5 text-sm bg-white border border-[#CBD5E1] rounded-lg text-[#0F172A] focus:outline-none focus:border-[#1D4ED8]"
                  >
                    <option value="all">Все сотрудники</option>
                    {workers.map((w) => (
                      <option key={w.id} value={w.id}>
                        {w.name}
                      </option>
                    ))}
                  </select>

                  <div className="relative w-full sm:w-60">
                    <Search className="w-4 h-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      value={callSearch}
                      onChange={(e) => setCallSearch(e.target.value)}
                      placeholder="Поиск адреса / орг."
                      className="w-full pl-9 pr-3 py-1.5 text-sm bg-white border border-[#CBD5E1] rounded-lg text-[#0F172A] placeholder:text-[#94A3B8] focus:outline-none focus:border-[#1D4ED8]"
                    />
                  </div>
                </div>
              </div>

              {filteredCalls.length === 0 ? (
                <div className="p-10 text-center text-sm text-[#64748B]">
                  Записей обзвона пока нет.
                </div>
              ) : (
                <div className="divide-y divide-[#E2E8F0]">
                  {filteredCalls.map((callItem) => (
                    <div
                      key={callItem.id}
                      className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-[#F8FAFC]/60"
                    >
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-semibold text-[#0F172A]">
                            {callItem.organization}
                          </span>
                          <span aria-hidden="true" className="text-[#CBD5E1]">·</span>
                          <span className="text-sm text-[#334155]">{callItem.address}</span>
                        </div>
                        <div className="flex flex-wrap items-center gap-2 text-xs text-[#64748B]">
                          <span>Рабочий: <strong className="text-[#0F172A]">{callItem.workerName}</strong></span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono tabular-nums">{formatDateTime(callItem.createdAt)}</span>
                          <span aria-hidden="true">·</span>
                          <span
                            className={`font-semibold ${
                              callItem.callStatus === 'agreed'
                                ? 'text-[#15803D]'
                                : callItem.callStatus === 'refused'
                                  ? 'text-[#B91C1C]'
                                  : 'text-[#64748B]'
                            }`}
                          >
                            {callItem.callStatus === 'agreed'
                              ? 'Согласился'
                              : callItem.callStatus === 'refused'
                                ? 'Отказался'
                                : 'Не отмечен'}
                          </span>
                          {callItem.notes && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span>{callItem.notes}</span>
                            </>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingCall(callItem);
                            setEditCallForm({
                              organization: callItem.organization,
                              address: callItem.address,
                              callStatus: callItem.callStatus,
                              notes: callItem.notes,
                            });
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-[#334155] bg-[#F8FAFC] hover:bg-[#F1F5F9] border border-[#E2E8F0] rounded-lg"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                          Ред.
                        </button>

                        {confirmDeleteCallId === callItem.id ? (
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => handleDeleteCall(callItem.id)}
                              className="px-2.5 py-1.5 text-xs font-semibold text-white bg-[#DC2626] rounded-lg"
                            >
                              Удалить
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteCallId(null)}
                              className="px-2 py-1.5 text-xs text-[#64748B]"
                            >
                              Нет
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteCallId(callItem.id)}
                            aria-label="Удалить запись обзвона"
                            className="p-1.5 text-[#94A3B8] hover:text-[#B91C1C]"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* SECTION 3: WORKERS & COMMISSION */}
          {section === 'workers' && (
            <div className="space-y-6">
              {/* Global Commission Settings */}
              <form
                onSubmit={handleSaveCommission}
                className="bg-white border border-[#E2E8F0] rounded-xl p-5 flex flex-col sm:flex-row sm:items-end justify-between gap-4"
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-2 text-sm font-semibold text-[#0F172A]">
                    <Settings className="w-4 h-4 text-[#1D4ED8]" />
                    Процент вознаграждения сотрудников по умолчанию
                  </div>
                  <p className="text-xs text-[#64748B]">
                    Изначально установлено 20%. При подтверждении полной оплаты чек умножается на указанный процент.
                  </p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <div className="relative w-28">
                    <input
                      type="number"
                      min={0}
                      max={100}
                      step={0.5}
                      value={percentInput}
                      onChange={(e) => setPercentInput(e.target.value)}
                      className="w-full pl-3 pr-7 py-2 text-sm font-mono tabular-nums bg-white border border-[#CBD5E1] rounded-lg focus:outline-none focus:border-[#1D4ED8]"
                    />
                    <Percent className="w-3.5 h-3.5 text-[#64748B] absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  </div>
                  <button
                    type="submit"
                    disabled={savingPercent}
                    className="px-4 py-2 text-sm font-semibold text-white bg-[#1D4ED8] hover:bg-[#1E40AF] disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap"
                  >
                    {savingPercent ? 'Сохранение...' : 'Сохранить'}
                  </button>
                </div>
              </form>

              {/* Add Worker Form */}
              <form
                onSubmit={handleAddWorker}
                className="bg-white border border-[#E2E8F0] rounded-xl p-5 space-y-4"
              >
                <div className="flex items-center gap-2 text-base font-semibold text-[#0F172A]">
                  <UserPlus className="w-4 h-4 text-[#1D4ED8]" />
                  Добавить нового рабочего и выдать личный код
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-[#475569] mb-1">
                      Имя сотрудника *
                    </label>
                    <input
                      type="text"
                      required
                      maxLength={FIELD_LIMITS.workerNameMax}
                      value={newWorkerName}
                      onChange={(e) => setNewWorkerName(e.target.value)}
                      placeholder="Например: Артур"
                      className="w-full px-3.5 py-2 text-sm bg-white border border-[#CBD5E1] rounded-lg focus:outline-none focus:border-[#1D4ED8]"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-[#475569] mb-1">
                      Личный код для входа *
                    </label>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        required
                        minLength={FIELD_LIMITS.codeHintMin}
                        maxLength={FIELD_LIMITS.codeHintMax}
                        value={newWorkerCode}
                        onChange={(e) => setNewWorkerCode(e.target.value)}
                        className="flex-1 min-w-0 px-3.5 py-2 text-sm font-mono tabular-nums bg-white border border-[#CBD5E1] rounded-lg focus:outline-none focus:border-[#1D4ED8]"
                      />
                      <button
                        type="button"
                        onClick={() => setNewWorkerCode(generateWorkerCode(4))}
                        className="px-3 py-2 text-xs font-medium text-[#334155] bg-[#F8FAFC] hover:bg-[#F1F5F9] border border-[#E2E8F0] rounded-lg whitespace-nowrap"
                      >
                        Новый
                      </button>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-[#475569] mb-1">
                      Группа обучения *
                    </label>
                    <select
                      value={newWorkerGroup}
                      onChange={(e) => setNewWorkerGroup(e.target.value as WorkerGroup)}
                      className="w-full px-3.5 py-2 text-sm bg-white border border-[#CBD5E1] rounded-lg focus:outline-none focus:border-[#1D4ED8]"
                    >
                      {WORKER_GROUPS.map((g) => (
                        <option key={g.value} value={g.value}>
                          {g.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-[#475569] mb-1">
                      Ставка процента
                    </label>
                    <div className="flex items-center gap-2 h-[38px]">
                      <label className="inline-flex items-center gap-2 text-xs text-[#334155] cursor-pointer">
                        <input
                          type="checkbox"
                          checked={newWorkerUseDefault}
                          onChange={(e) => setNewWorkerUseDefault(e.target.checked)}
                          className="rounded border-[#CBD5E1]"
                        />
                        Общая ({commissionSettings.defaultPercent}%)
                      </label>
                      {!newWorkerUseDefault && (
                        <input
                          type="number"
                          min={0}
                          max={100}
                          step={0.5}
                          value={newWorkerCustomPercent}
                          onChange={(e) => setNewWorkerCustomPercent(e.target.value)}
                          className="w-20 px-2.5 py-1.5 text-sm font-mono tabular-nums border border-[#CBD5E1] rounded-lg"
                        />
                      )}
                    </div>
                  </div>
                </div>

                {workerFormError && (
                  <p className="text-xs text-[#B91C1C]">{workerFormError}</p>
                )}

                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={addingWorker}
                    className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-[#0F172A] hover:bg-[#1E293B] disabled:opacity-50 rounded-lg transition-colors"
                  >
                    <Plus className="w-4 h-4" />
                    {addingWorker ? 'Создание...' : 'Создать сотрудника'}
                  </button>
                </div>
              </form>

              {/* Workers Table */}
              <div className="bg-white border border-[#E2E8F0] rounded-xl overflow-hidden">
                <div className="px-5 py-4 border-b border-[#E2E8F0] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <h2 className="text-base font-semibold text-[#0F172A]">
                    Список рабочих и кодов ({filteredWorkers.length})
                  </h2>
                  <div className="flex items-center gap-1 p-1 bg-[#F1F5F9] rounded-lg overflow-x-auto">
                    {(
                      [
                        ['all', `Все (${workers.length})`],
                        [
                          'group_1',
                          `Группа 1 (${workers.filter((w) => normalizeWorkerGroup(w.workerGroup) === 'group_1').length})`,
                        ],
                        [
                          'group_2',
                          `Группа 2 (${workers.filter((w) => normalizeWorkerGroup(w.workerGroup) === 'group_2').length})`,
                        ],
                      ] as const
                    ).map(([val, label]) => (
                      <button
                        key={val}
                        type="button"
                        onClick={() => setWorkerGroupFilter(val)}
                        className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                          workerGroupFilter === val
                            ? 'bg-white text-[#0F172A] shadow-sm'
                            : 'text-[#475569] hover:text-[#0F172A]'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>

                {filteredWorkers.length === 0 ? (
                  <div className="p-10 text-center text-sm text-[#64748B]">
                    {workers.length === 0
                      ? 'Рабочих пока нет. Добавьте первого сотрудника в форме выше, чтобы выдать ему личный код.'
                      : 'В этой группе пока нет сотрудников.'}
                  </div>
                ) : (
                  <div className="divide-y divide-[#E2E8F0]">
                    {filteredWorkers.map((w) => {
                      const wCalls = calls.filter((c) => c.workerId === w.id);
                      const wLeads = leads.filter((l) => l.workerId === w.id);
                      const wPaid = wLeads.filter((l) => l.adminStatus === 'paid');
                      const wEarned = wPaid.reduce((s, l) => s + (l.workerEarning || 0), 0);
                      const wGroup = normalizeWorkerGroup(w.workerGroup);
                      const effectiveRate = w.useDefaultPercent
                        ? `${commissionSettings.defaultPercent}% (общая)`
                        : `${w.customPercent}% (личная)`;

                      return (
                        <div
                          key={w.id}
                          className="p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                        >
                          <div className="space-y-1.5">
                            <div className="flex flex-wrap items-center gap-2.5">
                              <span className="text-sm font-bold text-[#0F172A]">{w.name}</span>
                              <span aria-hidden="true" className="text-[#CBD5E1]">·</span>
                              <span className="text-xs font-semibold text-[#1D4ED8]">
                                {getWorkerGroupLabel(wGroup)}
                              </span>
                              <span aria-hidden="true" className="text-[#CBD5E1]">·</span>
                              <button
                                type="button"
                                onClick={() => handleCopyCode(w.codeHint)}
                                className="inline-flex items-center gap-1 text-xs font-mono tabular-nums text-[#0F172A] hover:text-[#1D4ED8] hover:underline"
                                title="Нажмите, чтобы скопировать код"
                              >
                                Код: {w.codeHint}
                                <Copy className="w-3 h-3" />
                              </button>
                              <span aria-hidden="true" className="text-[#CBD5E1]">·</span>
                              <span
                                className={`text-xs font-medium ${
                                  w.active ? 'text-[#15803D]' : 'text-[#B91C1C]'
                                }`}
                              >
                                {w.active ? 'Активен' : 'Отключён'}
                              </span>
                            </div>

                            <div className="flex flex-wrap items-center gap-2.5 text-xs text-[#64748B] font-mono tabular-nums">
                              <span>Ставка: {effectiveRate}</span>
                              <span aria-hidden="true">·</span>
                              <span>Звонков: {wCalls.length}</span>
                              <span aria-hidden="true">·</span>
                              <span>Заявок: {wLeads.length}</span>
                              <span aria-hidden="true">·</span>
                              <span>Оплачено: {wPaid.length}</span>
                              <span aria-hidden="true">·</span>
                              <span className="text-[#15803D] font-semibold">
                                Баланс: {formatAMD(wEarned)}
                              </span>
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center gap-2 shrink-0">
                            <button
                              type="button"
                              onClick={() => {
                                setChatWorkerId(w.id);
                                setSection('chat');
                              }}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#1D4ED8] bg-[#EFF6FF] hover:bg-[#DBEAFE] rounded-lg transition-colors"
                            >
                              <MessageSquare className="w-3.5 h-3.5" />
                              Написать
                            </button>

                            <button
                              type="button"
                              onClick={() => {
                                setEditingWorker(w);
                                setEditWorkerForm({
                                  name: w.name,
                                  codeHint: w.codeHint,
                                  workerGroup: wGroup,
                                  useDefaultPercent: w.useDefaultPercent,
                                  customPercent: String(w.customPercent),
                                });
                                setEditWorkerError('');
                              }}
                              className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-[#334155] bg-[#F8FAFC] hover:bg-[#F1F5F9] border border-[#E2E8F0] rounded-lg"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                              Изменить
                            </button>

                            <button
                              type="button"
                              onClick={() => handleToggleWorkerActive(w)}
                              className="px-3 py-1.5 text-xs font-medium text-[#334155] bg-white hover:bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg"
                            >
                              {w.active ? 'Отключить' : 'Включить'}
                            </button>

                            {confirmDeleteWorkerId === w.id ? (
                              <div className="inline-flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => handleDeleteWorker(w)}
                                  className="px-2.5 py-1.5 text-xs font-semibold text-white bg-[#DC2626] rounded-lg whitespace-nowrap"
                                >
                                  Удалить код
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteWorkerId(null)}
                                  className="px-2 py-1.5 text-xs text-[#64748B]"
                                >
                                  Нет
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteWorkerId(w.id)}
                                title="Удалить код — сотрудник больше не сможет войти"
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-[#B91C1C] bg-[#FEF2F2] hover:bg-[#FEE2E2] border border-[#FECACA] rounded-lg transition-colors whitespace-nowrap"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                                Удалить код
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* SECTION 4: PRODUCTS, GAMES & COMMISSION RATES */}
          {section === 'products' && (
            <AdminProductsManager
              remoteProducts={remoteProducts}
              defaultPercent={commissionSettings.defaultPercent ?? DEFAULT_COMMISSION_PERCENT}
              onSaveDefaultPercent={async (nextPercent) => {
                await setDoc(doc(db, 'settings', 'commission'), {
                  defaultPercent: nextPercent,
                  currency: 'AMD',
                  updatedAt: serverTimestamp(),
                });
                showToast(`Резервная ставка обновлена: ${nextPercent}%`);
              }}
              onToast={showToast}
            />
          )}

          {/* SECTION 5: TRAINING VIDEOS & TEMPLATES */}
          {section === 'content' && <AdminTrainingManager onToast={showToast} />}

          {/* SECTION 6: CHAT WITH WORKERS */}
          {section === 'chat' && (
            <ChatPanel
              role="admin"
              messages={messages}
              workers={workers}
              selectedWorkerId={chatWorkerId}
              onSelectWorker={setChatWorkerId}
            />
          )}
        </main>
      </div>

      {/* Modal: Mark Lead as Paid & Enter Check Amount */}
      {payingLead && (
        <div className="fixed inset-0 z-50 bg-[#0F172A]/40 flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-white border border-[#E2E8F0] rounded-xl overflow-hidden shadow-lg">
            <div className="px-5 py-4 border-b border-[#E2E8F0] flex items-center justify-between">
              <div>
                <h2 className="text-base font-semibold text-[#0F172A]">
                  Подтверждение оплаты чека
                </h2>
                <p className="text-xs text-[#64748B]">
                  {payingLead.organization || 'Клиент'} · Сотрудник: {payingLead.workerName} ({getWorkerGroupLabel(getWorkerGroup(payingLead.workerId))})
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPayingLead(null)}
                className="p-1.5 text-[#64748B] hover:text-[#0F172A]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleConfirmPaid} className="p-5 space-y-4">
              <div>
                <label className="block text-xs font-medium text-[#475569] mb-1">
                  Сумма чека (армянский драм, ֏) *
                </label>
                <input
                  type="number"
                  required
                  min={1}
                  max={FIELD_LIMITS.maxAmount}
                  value={payAmountInput}
                  onChange={(e) => setPayAmountInput(e.target.value)}
                  placeholder="Например: 150000"
                  className="w-full px-3.5 py-2.5 text-sm font-mono tabular-nums bg-white border border-[#CBD5E1] rounded-lg focus:outline-none focus:border-[#16A34A]"
                  autoFocus
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#475569] mb-1">
                  Вид продукта / игры ({getWorkerGroupLabel(getWorkerGroup(payingLead.workerId))})
                </label>
                {(() => {
                  const payingGroup = getWorkerGroup(payingLead.workerId);
                  const fallback = commissionSettings.defaultPercent ?? DEFAULT_COMMISSION_PERCENT;
                  const groupProducts = getProductsForGroup(products, payingGroup, true);
                  const w = workerMap[payingLead.workerId];
                  return (
                    <>
                      <select
                        value={payProductType}
                        onChange={(e) => {
                          const nextProduct = e.target.value;
                          setPayProductType(nextProduct);
                          const nextRate = getProductRatePercent(
                            nextProduct,
                            products,
                            fallback,
                            payingGroup
                          );
                          setPayPercentInput(String(nextRate));
                        }}
                        className="w-full px-3.5 py-2 text-sm bg-white border border-[#CBD5E1] rounded-lg focus:outline-none focus:border-[#1D4ED8]"
                      >
                        <option value="">
                          Не указано (базовая ставка {commissionSettings.defaultPercent}%)
                        </option>
                        {groupProducts.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.name} — {getProductPercentForGroup(p, payingGroup, fallback)}%
                          </option>
                        ))}
                      </select>
                      {w && !w.useDefaultPercent && (
                        <p className="text-[11px] text-[#1D4ED8] mt-1">
                          У сотрудника задана личная ставка {w.customPercent}% (при выборе продукта подставится ставка продукта для этой группы).
                        </p>
                      )}
                    </>
                  );
                })()}
              </div>

              <div>
                <label className="block text-xs font-medium text-[#475569] mb-1">
                  Процент сотрудника (%)
                </label>
                <input
                  type="number"
                  required
                  min={0}
                  max={100}
                  step={0.5}
                  value={payPercentInput}
                  onChange={(e) => setPayPercentInput(e.target.value)}
                  className="w-full px-3.5 py-2 text-sm font-mono tabular-nums bg-white border border-[#CBD5E1] rounded-lg focus:outline-none focus:border-[#1D4ED8]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#475569] mb-1">
                  Комментарий (необязательно)
                </label>
                <input
                  type="text"
                  maxLength={FIELD_LIMITS.adminNoteMax}
                  value={payAdminNote}
                  onChange={(e) => setPayAdminNote(e.target.value)}
                  placeholder="Заметка по оплате"
                  className="w-full px-3.5 py-2 text-sm bg-white border border-[#CBD5E1] rounded-lg focus:outline-none focus:border-[#1D4ED8]"
                />
              </div>

              <div className="p-3 bg-[#ECFDF5] border border-[#A7F3D0] rounded-lg flex items-center justify-between text-sm">
                <span className="text-[#065F46]">Начисление сотруднику:</span>
                <strong className="font-mono tabular-nums text-[#15803D]">
                  {formatAMD(
                    computeWorkerEarning(Number(payAmountInput) || 0, Number(payPercentInput) || 0)
                  )}
                </strong>
              </div>

              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setPayingLead(null)}
                  className="px-4 py-2 text-sm font-medium text-[#475569] hover:text-[#0F172A]"
                >
                  Отмена
                </button>
                <button
                  type="submit"
                  disabled={savingPay || !(Number(payAmountInput) > 0)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-semibold text-white bg-[#16A34A] hover:bg-[#15803D] disabled:opacity-50 rounded-lg"
                >
                  <Check className="w-4 h-4" />
                  {savingPay ? 'Сохранение...' : 'Подтвердить оплату'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Full Lead Edit */}
      {editingLead && (
        <div className="fixed inset-0 z-50 bg-[#0F172A]/40 flex items-center justify-center p-4">
          <div className="w-full max-w-lg bg-white border border-[#E2E8F0] rounded-xl overflow-hidden shadow-lg">
            <div className="px-5 py-4 border-b border-[#E2E8F0] flex items-center justify-between">
              <h2 className="text-base font-semibold text-[#0F172A]">
                Редактирование заявки ({editingLead.workerName})
              </h2>
              <button
                type="button"
                onClick={() => setEditingLead(null)}
                className="p-1.5 text-[#64748B] hover:text-[#0F172A]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form
              onSubmit={handleSaveLeadEdit}
              className="p-5 space-y-3 max-h-[80vh] overflow-y-auto"
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#475569] mb-1">
                    Организация
                  </label>
                  <input
                    type="text"
                    maxLength={FIELD_LIMITS.organizationMax}
                    value={editLeadForm.organization}
                    onChange={(e) =>
                      setEditLeadForm((f) => ({ ...f, organization: e.target.value }))
                    }
                    className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#475569] mb-1">Адрес</label>
                  <input
                    type="text"
                    maxLength={FIELD_LIMITS.addressMax}
                    value={editLeadForm.address}
                    onChange={(e) =>
                      setEditLeadForm((f) => ({ ...f, address: e.target.value }))
                    }
                    className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#475569] mb-1">Телефон</label>
                  <input
                    type="text"
                    maxLength={FIELD_LIMITS.clientPhoneMax}
                    value={editLeadForm.clientPhone}
                    onChange={(e) =>
                      setEditLeadForm((f) => ({ ...f, clientPhone: e.target.value }))
                    }
                    className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#475569] mb-1">Email</label>
                  <input
                    type="text"
                    maxLength={FIELD_LIMITS.clientEmailMax}
                    value={editLeadForm.clientEmail}
                    onChange={(e) =>
                      setEditLeadForm((f) => ({ ...f, clientEmail: e.target.value }))
                    }
                    className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#475569] mb-1">
                  Что желает приобрести клиент ({getWorkerGroupLabel(getWorkerGroup(editingLead.workerId))})
                </label>
                {(() => {
                  const editGroup = getWorkerGroup(editingLead.workerId);
                  const fallback = commissionSettings.defaultPercent ?? DEFAULT_COMMISSION_PERCENT;
                  const groupProducts = getProductsForGroup(products, editGroup, true);
                  return (
                    <select
                      value={editLeadForm.productType}
                      onChange={(e) => {
                        const nextProduct = e.target.value;
                        const nextRate = getProductRatePercent(
                          nextProduct,
                          products,
                          fallback,
                          editGroup
                        );
                        setEditLeadForm((f) => ({
                          ...f,
                          productType: nextProduct,
                          commissionPercent: String(nextRate),
                        }));
                      }}
                      className="w-full px-3 py-2 text-sm bg-white border border-[#CBD5E1] rounded-lg"
                    >
                      <option value="">
                        Не указано (базовая {commissionSettings.defaultPercent}%)
                      </option>
                      {groupProducts.map((opt) => (
                        <option key={opt.id} value={opt.id}>
                          {opt.name} — {getProductPercentForGroup(opt, editGroup, fallback)}%
                        </option>
                      ))}
                    </select>
                  );
                })()}
              </div>

              <div>
                <label className="block text-xs font-medium text-[#475569] mb-1">
                  Как связаться с покупателем
                </label>
                <input
                  type="text"
                  maxLength={FIELD_LIMITS.contactPreferenceMax}
                  value={editLeadForm.contactPreference}
                  onChange={(e) =>
                    setEditLeadForm((f) => ({ ...f, contactPreference: e.target.value }))
                  }
                  className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#475569] mb-1">
                  Вопросы клиента
                </label>
                <textarea
                  rows={2}
                  maxLength={FIELD_LIMITS.clientQuestionsMax}
                  value={editLeadForm.clientQuestions}
                  onChange={(e) =>
                    setEditLeadForm((f) => ({ ...f, clientQuestions: e.target.value }))
                  }
                  className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#475569] mb-1">Статус</label>
                  <select
                    value={editLeadForm.adminStatus}
                    onChange={(e) =>
                      setEditLeadForm((f) => ({
                        ...f,
                        adminStatus: e.target.value as LeadAdminStatus,
                      }))
                    }
                    className="w-full px-3 py-2 text-sm bg-white border border-[#CBD5E1] rounded-lg"
                  >
                    <option value="new">Новая</option>
                    <option value="in_progress">В процессе</option>
                    <option value="paid">Оплачено</option>
                    <option value="refused">Отказ</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#475569] mb-1">
                    Чек (֏)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={FIELD_LIMITS.maxAmount}
                    disabled={editLeadForm.adminStatus !== 'paid'}
                    value={editLeadForm.checkAmount}
                    onChange={(e) =>
                      setEditLeadForm((f) => ({ ...f, checkAmount: e.target.value }))
                    }
                    className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-[#CBD5E1] rounded-lg disabled:bg-[#F1F5F9]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#475569] mb-1">
                    Процент (%)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    step={0.5}
                    value={editLeadForm.commissionPercent}
                    onChange={(e) =>
                      setEditLeadForm((f) => ({ ...f, commissionPercent: e.target.value }))
                    }
                    className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-[#CBD5E1] rounded-lg"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#475569] mb-1">
                  Заметка администратора
                </label>
                <input
                  type="text"
                  maxLength={FIELD_LIMITS.adminNoteMax}
                  value={editLeadForm.adminNote}
                  onChange={(e) =>
                    setEditLeadForm((f) => ({ ...f, adminNote: e.target.value }))
                  }
                  className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg"
                />
              </div>

              <div className="pt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setEditingLead(null)}
                  className="px-4 py-2 text-sm text-[#475569]"
                >
                  Отмена
                </button>
                <button
                  type="submit"
                  disabled={savingLeadEdit}
                  className="px-4 py-2 text-sm font-semibold text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-lg"
                >
                  {savingLeadEdit ? 'Сохранение...' : 'Сохранить изменения'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Edit Call Record */}
      {editingCall && (
        <div className="fixed inset-0 z-50 bg-[#0F172A]/40 flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-white border border-[#E2E8F0] rounded-xl overflow-hidden shadow-lg">
            <div className="px-5 py-4 border-b border-[#E2E8F0] flex items-center justify-between">
              <h2 className="text-base font-semibold text-[#0F172A]">Редактировать звонок</h2>
              <button
                type="button"
                onClick={() => setEditingCall(null)}
                className="p-1.5 text-[#64748B]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSaveCallEdit} className="p-5 space-y-3.5">
              <div>
                <label className="block text-xs font-medium text-[#475569] mb-1">
                  Организация *
                </label>
                <input
                  type="text"
                  required
                  maxLength={FIELD_LIMITS.organizationMax}
                  value={editCallForm.organization}
                  onChange={(e) =>
                    setEditCallForm((f) => ({ ...f, organization: e.target.value }))
                  }
                  className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#475569] mb-1">
                  Адрес / контакт *
                </label>
                <input
                  type="text"
                  required
                  maxLength={FIELD_LIMITS.addressMax}
                  value={editCallForm.address}
                  onChange={(e) =>
                    setEditCallForm((f) => ({ ...f, address: e.target.value }))
                  }
                  className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#475569] mb-1">Статус</label>
                <select
                  value={editCallForm.callStatus}
                  onChange={(e) =>
                    setEditCallForm((f) => ({
                      ...f,
                      callStatus: e.target.value as CallStatus,
                    }))
                  }
                  className="w-full px-3 py-2 text-sm bg-white border border-[#CBD5E1] rounded-lg"
                >
                  <option value="pending">Ожидает звонка</option>
                  <option value="agreed">Согласился</option>
                  <option value="refused">Отказался</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-[#475569] mb-1">Заметка</label>
                <input
                  type="text"
                  maxLength={FIELD_LIMITS.notesMax}
                  value={editCallForm.notes}
                  onChange={(e) =>
                    setEditCallForm((f) => ({ ...f, notes: e.target.value }))
                  }
                  className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg"
                />
              </div>
              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setEditingCall(null)}
                  className="px-4 py-2 text-sm text-[#475569]"
                >
                  Отмена
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-sm font-semibold text-white bg-[#1D4ED8] rounded-lg"
                >
                  Сохранить
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Edit Worker */}
      {editingWorker && (
        <div className="fixed inset-0 z-50 bg-[#0F172A]/40 flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-white border border-[#E2E8F0] rounded-xl overflow-hidden shadow-lg">
            <div className="px-5 py-4 border-b border-[#E2E8F0] flex items-center justify-between">
              <h2 className="text-base font-semibold text-[#0F172A]">
                Настройки сотрудника
              </h2>
              <button
                type="button"
                onClick={() => setEditingWorker(null)}
                className="p-1.5 text-[#64748B]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveWorkerEdit} className="p-5 space-y-3.5">
              <div>
                <label className="block text-xs font-medium text-[#475569] mb-1">Имя *</label>
                <input
                  type="text"
                  required
                  maxLength={FIELD_LIMITS.workerNameMax}
                  value={editWorkerForm.name}
                  onChange={(e) =>
                    setEditWorkerForm((f) => ({ ...f, name: e.target.value }))
                  }
                  className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#475569] mb-1">
                  Личный код доступа *
                </label>
                <input
                  type="text"
                  required
                  minLength={FIELD_LIMITS.codeHintMin}
                  maxLength={FIELD_LIMITS.codeHintMax}
                  value={editWorkerForm.codeHint}
                  onChange={(e) =>
                    setEditWorkerForm((f) => ({ ...f, codeHint: e.target.value }))
                  }
                  className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-[#CBD5E1] rounded-lg"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#475569] mb-1">
                  Группа обучения *
                </label>
                <select
                  value={editWorkerForm.workerGroup}
                  onChange={(e) =>
                    setEditWorkerForm((f) => ({
                      ...f,
                      workerGroup: e.target.value as WorkerGroup,
                    }))
                  }
                  className="w-full px-3 py-2 text-sm bg-white border border-[#CBD5E1] rounded-lg"
                >
                  {WORKER_GROUPS.map((g) => (
                    <option key={g.value} value={g.value}>
                      {g.label} — {g.description}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-2">
                <label className="inline-flex items-center gap-2 text-xs text-[#334155] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={editWorkerForm.useDefaultPercent}
                    onChange={(e) =>
                      setEditWorkerForm((f) => ({
                        ...f,
                        useDefaultPercent: e.target.checked,
                      }))
                    }
                  />
                  Использовать общую ставку ({commissionSettings.defaultPercent}%)
                </label>
                {!editWorkerForm.useDefaultPercent && (
                  <div>
                    <label className="block text-xs font-medium text-[#475569] mb-1">
                      Индивидуальный процент (%)
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={100}
                      step={0.5}
                      value={editWorkerForm.customPercent}
                      onChange={(e) =>
                        setEditWorkerForm((f) => ({ ...f, customPercent: e.target.value }))
                      }
                      className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-[#CBD5E1] rounded-lg"
                    />
                  </div>
                )}
              </div>

              {editWorkerError && (
                <p className="text-xs text-[#B91C1C]">{editWorkerError}</p>
              )}

              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setEditingWorker(null)}
                  className="px-4 py-2 text-sm text-[#475569]"
                >
                  Отмена
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-sm font-semibold text-white bg-[#1D4ED8] rounded-lg"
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
