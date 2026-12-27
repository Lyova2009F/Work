import { useEffect, useRef, useState, type FormEvent } from 'react';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import {
  Briefcase,
  Edit3,
  ExternalLink,
  FileText,
  Play,
  Plus,
  Save,
  Sparkles,
  Trash2,
  Video,
  X,
} from 'lucide-react';
import {
  DEFAULT_FLASHBAK_TEMPLATES,
  getDefaultTemplateDocId,
  sortTemplatesByCode,
} from '../data/defaultTemplates';
import { db, handleFirestoreError, OperationType } from '../firebase';
import {
  clampText,
  createEmptyTrainingGroup,
  FIELD_LIMITS,
  getAudienceLabel,
  getWorkerGroupLabel,
  WORKER_GROUPS,
  type PortfolioSettings,
  type TemplateAudience,
  type TextTemplate,
  type TrainingGroupDoc,
  type WorkerGroup,
} from '../types';
import { isSafeHttpUrl, parseVideoUrl } from '../utils/videoUrl';

interface AdminTrainingManagerProps {
  onToast: (message: string) => void;
}

export function AdminTrainingManager({ onToast }: AdminTrainingManagerProps) {
  const [selectedVideoGroup, setSelectedVideoGroup] = useState<WorkerGroup>('group_1');
  const [group1, setGroup1] = useState<TrainingGroupDoc>(() =>
    createEmptyTrainingGroup('group_1')
  );
  const [group2, setGroup2] = useState<TrainingGroupDoc>(() =>
    createEmptyTrainingGroup('group_2')
  );
  const [savingGroup, setSavingGroup] = useState<WorkerGroup | null>(null);
  const [videoError, setVideoError] = useState<Record<WorkerGroup, string>>({
    group_1: '',
    group_2: '',
  });

  // Portfolio settings
  const [portfolioUrl, setPortfolioUrl] = useState('');
  const [portfolioLabel, setPortfolioLabel] = useState('Портфолио компании FLASHBAK');
  const [savingPortfolio, setSavingPortfolio] = useState(false);
  const [portfolioError, setPortfolioError] = useState('');

  // Templates
  const [templates, setTemplates] = useState<TextTemplate[]>([]);
  const [templateFilter, setTemplateFilter] = useState<'all' | TemplateAudience>('all');
  const [newTitle, setNewTitle] = useState('');
  const [newCategory, setNewCategory] = useState('');
  const [newAudience, setNewAudience] = useState<TemplateAudience>('group_1');
  const [newContent, setNewContent] = useState('');
  const [addingTemplate, setAddingTemplate] = useState(false);
  const [seedingTemplates, setSeedingTemplates] = useState(false);
  const autoSeedAttemptedRef = useRef(false);

  const [editingTemplate, setEditingTemplate] = useState<TextTemplate | null>(null);
  const [editForm, setEditForm] = useState({
    title: '',
    category: '',
    audience: 'all' as TemplateAudience,
    content: '',
  });
  const [savingEdit, setSavingEdit] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  useEffect(() => {
    const unsubPortfolio = onSnapshot(
      doc(db, 'settings', 'portfolio'),
      (snap) => {
        if (snap.exists()) {
          const data = snap.data() as PortfolioSettings;
          setPortfolioUrl(data.url || '');
          setPortfolioLabel(data.label || 'Портфолио компании FLASHBAK');
        }
      },
      (err) => handleFirestoreError(err, OperationType.GET, 'settings/portfolio')
    );

    const unsubGroup1 = onSnapshot(
      doc(db, 'trainingGroups', 'group_1'),
      (snap) => {
        if (snap.exists()) {
          setGroup1({
            ...createEmptyTrainingGroup('group_1'),
            ...(snap.data() as Partial<TrainingGroupDoc>),
          });
        }
      },
      (err) => handleFirestoreError(err, OperationType.GET, 'trainingGroups/group_1')
    );

    const unsubGroup2 = onSnapshot(
      doc(db, 'trainingGroups', 'group_2'),
      (snap) => {
        if (snap.exists()) {
          setGroup2({
            ...createEmptyTrainingGroup('group_2'),
            ...(snap.data() as Partial<TrainingGroupDoc>),
          });
        }
      },
      (err) => handleFirestoreError(err, OperationType.GET, 'trainingGroups/group_2')
    );

    const unsubTemplates = onSnapshot(
      query(collection(db, 'templates'), limit(150)),
      (snap) => {
        const list: TextTemplate[] = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<TextTemplate, 'id'>),
        }));
        const sorted = sortTemplatesByCode(list);
        setTemplates(sorted);

        // Automatically configure all 24 FLASHBAK templates once if Firestore is empty:
        // A1-A8 -> group_1, B1-B8 -> group_2, V1-V8 -> all (both groups)
        if (
          sorted.length === 0 &&
          !autoSeedAttemptedRef.current &&
          window.localStorage.getItem('flashbak_templates_autoseeded_v1') !== '1'
        ) {
          autoSeedAttemptedRef.current = true;
          void (async () => {
            try {
              await Promise.all(
                DEFAULT_FLASHBAK_TEMPLATES.map((item) =>
                  setDoc(doc(db, 'templates', getDefaultTemplateDocId(item.code)), {
                    title: item.title,
                    category: item.category,
                    content: item.content,
                    audience: item.audience,
                    createdAt: serverTimestamp(),
                    updatedAt: serverTimestamp(),
                  })
                )
              );
              window.localStorage.setItem('flashbak_templates_autoseeded_v1', '1');
              onToast('Шаблоны А1–А8 (Гр. 1), Б1–Б8 (Гр. 2) и В1–В8 (общие) настроены автоматически');
            } catch {
              // Admin can still trigger seeding manually if network failed
            }
          })();
        }
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'templates')
    );

    return () => {
      unsubPortfolio();
      unsubGroup1();
      unsubGroup2();
      unsubTemplates();
    };
  }, []);

  const handleSavePortfolio = async (e: FormEvent) => {
    e.preventDefault();
    const url = portfolioUrl.trim();
    const label = clampText(portfolioLabel || 'Портфолио компании FLASHBAK', 120);

    if (url && !isSafeHttpUrl(url)) {
      setPortfolioError('Ссылка должна начинаться с https:// или http://');
      return;
    }

    setPortfolioError('');
    setSavingPortfolio(true);
    try {
      await setDoc(doc(db, 'settings', 'portfolio'), {
        url: clampText(url, FIELD_LIMITS.videoUrlMax),
        label: label || 'Портфолио компании FLASHBAK',
        updatedAt: serverTimestamp(),
      });
      onToast(url ? 'Ссылка на портфолио сохранена' : 'Ссылка на портфолио очищена');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'settings/portfolio');
    } finally {
      setSavingPortfolio(false);
    }
  };

  const handleSaveGroupVideos = async (group: WorkerGroup, data: TrainingGroupDoc) => {
    const url1 = data.video1Url.trim();
    const url2 = data.video2Url.trim();

    if (url1 && !isSafeHttpUrl(url1)) {
      setVideoError((prev) => ({
        ...prev,
        [group]: 'Ссылка на видео 1 должна начинаться с https:// или http://',
      }));
      return;
    }
    if (url2 && !isSafeHttpUrl(url2)) {
      setVideoError((prev) => ({
        ...prev,
        [group]: 'Ссылка на видео 2 должна начинаться с https:// или http://',
      }));
      return;
    }

    setVideoError((prev) => ({ ...prev, [group]: '' }));
    setSavingGroup(group);
    try {
      await setDoc(doc(db, 'trainingGroups', group), {
        groupTitle: clampText(data.groupTitle || getWorkerGroupLabel(group), 80),
        video1Title: clampText(data.video1Title, FIELD_LIMITS.videoTitleMax),
        video1Url: clampText(url1, FIELD_LIMITS.videoUrlMax),
        video1Description: clampText(data.video1Description, FIELD_LIMITS.videoDescMax),
        video2Title: clampText(data.video2Title, FIELD_LIMITS.videoTitleMax),
        video2Url: clampText(url2, FIELD_LIMITS.videoUrlMax),
        video2Description: clampText(data.video2Description, FIELD_LIMITS.videoDescMax),
        updatedAt: serverTimestamp(),
      });
      onToast(`Видеоуроки для «${getWorkerGroupLabel(group)}» сохранены`);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `trainingGroups/${group}`);
    } finally {
      setSavingGroup(null);
    }
  };

  const handleAddTemplate = async (e: FormEvent) => {
    e.preventDefault();
    const title = clampText(newTitle, FIELD_LIMITS.templateTitleMax);
    const category = clampText(newCategory, FIELD_LIMITS.templateCategoryMax);
    const content = clampText(newContent, FIELD_LIMITS.templateContentMax);
    if (!title || !content) return;

    setAddingTemplate(true);
    try {
      await addDoc(collection(db, 'templates'), {
        title,
        category,
        content,
        audience: newAudience,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setNewTitle('');
      setNewCategory('');
      setNewContent('');
      onToast(`Шаблон «${title}» добавлен`);
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'templates');
    } finally {
      setAddingTemplate(false);
    }
  };

  const handleSeedAllTemplates = async () => {
    setSeedingTemplates(true);
    try {
      const existingTitles = new Set(templates.map((t) => t.title.trim()));
      const existingIds = new Set(templates.map((t) => t.id));
      let addedCount = 0;
      for (const item of DEFAULT_FLASHBAK_TEMPLATES) {
        const docId = getDefaultTemplateDocId(item.code);
        if (existingIds.has(docId) || existingTitles.has(item.title.trim())) continue;
        await setDoc(doc(db, 'templates', docId), {
          title: item.title,
          category: item.category,
          content: item.content,
          audience: item.audience,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        addedCount += 1;
      }
      window.localStorage.setItem('flashbak_templates_autoseeded_v1', '1');
      onToast(
        addedCount > 0
          ? `Загружено шаблонов FLASHBAK: ${addedCount} шт.`
          : 'Все 24 шаблона FLASHBAK уже добавлены'
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'templates');
    } finally {
      setSeedingTemplates(false);
    }
  };

  const handleSaveEditTemplate = async (e: FormEvent) => {
    e.preventDefault();
    if (!editingTemplate) return;
    const title = clampText(editForm.title, FIELD_LIMITS.templateTitleMax);
    const category = clampText(editForm.category, FIELD_LIMITS.templateCategoryMax);
    const content = clampText(editForm.content, FIELD_LIMITS.templateContentMax);
    if (!title || !content) return;

    setSavingEdit(true);
    try {
      await updateDoc(doc(db, 'templates', editingTemplate.id), {
        title,
        category,
        content,
        audience: editForm.audience,
        updatedAt: serverTimestamp(),
      });
      setEditingTemplate(null);
      onToast('Шаблон обновлён');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `templates/${editingTemplate.id}`);
    } finally {
      setSavingEdit(false);
    }
  };

  const handleDeleteTemplate = async (id: string) => {
    try {
      await deleteDoc(doc(db, 'templates', id));
      setConfirmDeleteId(null);
      onToast('Шаблон удалён');
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `templates/${id}`);
    }
  };

  const activeGroupData = selectedVideoGroup === 'group_1' ? group1 : group2;
  const setActiveGroupData =
    selectedVideoGroup === 'group_1' ? setGroup1 : setGroup2;
  const activeGroupMeta =
    WORKER_GROUPS.find((g) => g.value === selectedVideoGroup) ?? WORKER_GROUPS[0];

  const renderVideoPreview = (url: string, title: string) => {
    const parsed = parseVideoUrl(url);
    if (parsed.kind === 'empty') return null;

    return (
      <div className="mt-2 flex items-center gap-3 p-2 bg-white border border-[#E2E8F0] rounded-lg">
        <div className="w-24 aspect-video rounded bg-[#0F172A] overflow-hidden relative shrink-0 flex items-center justify-center">
          {parsed.thumbnailUrl ? (
            <img
              src={parsed.thumbnailUrl}
              alt={`Превью: ${title}`}
              className="w-full h-full object-cover"
            />
          ) : parsed.kind === 'direct' ? (
            <video src={parsed.src} preload="metadata" className="w-full h-full object-cover" />
          ) : (
            <Play className="w-4 h-4 text-white" />
          )}
        </div>
        <div className="min-w-0 flex-1 text-xs">
          <div className="font-semibold text-[#0F172A] truncate">
            {parsed.thumbnailUrl
              ? 'Обложка загружена автоматически'
              : parsed.kind === 'direct'
                ? 'Будет показан кадр из видео'
                : 'Видео откроется по ссылке'}
          </div>
          <a
            href={parsed.originalUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 text-[#1D4ED8] hover:underline mt-0.5"
          >
            <ExternalLink className="w-3 h-3" />
            Проверить ссылку
          </a>
        </div>
      </div>
    );
  };

  const displayedTemplates = templates.filter((t) =>
    templateFilter === 'all' ? true : t.audience === templateFilter
  );

  return (
    <div className="space-y-6">
      {/* Portfolio Link Manager */}
      <form
        onSubmit={handleSavePortfolio}
        className="bg-white border border-[#E2E8F0] rounded-xl p-5 space-y-4"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h3 className="text-base font-semibold text-[#0F172A] flex items-center gap-2">
              <Briefcase className="w-4 h-4 text-[#1D4ED8]" />
              Портфолио компании FLASHBAK
            </h3>
            <p className="text-xs text-[#64748B] mt-0.5">
              Эта ссылка появится у всех работников в разделах «Обучение» и «Информация» для быстрого перехода и отправки клиентам
            </p>
          </div>
          <button
            type="submit"
            disabled={savingPortfolio}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#0F172A] hover:bg-[#1E293B] disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap"
          >
            <Save className="w-3.5 h-3.5" />
            {savingPortfolio ? 'Сохранение...' : 'Сохранить портфолио'}
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <div>
            <label className="block text-xs font-medium text-[#475569] mb-1">
              Подпись рядом со ссылкой
            </label>
            <input
              type="text"
              maxLength={120}
              value={portfolioLabel}
              onChange={(e) => setPortfolioLabel(e.target.value)}
              placeholder="Портфолио компании FLASHBAK"
              className="w-full px-3.5 py-2 text-sm bg-white border border-[#CBD5E1] rounded-lg focus:outline-none focus:border-[#1D4ED8]"
            />
          </div>
          <div className="md:col-span-2">
            <label className="block text-xs font-medium text-[#475569] mb-1">
              Ссылка на портфолио
            </label>
            <input
              type="url"
              maxLength={FIELD_LIMITS.videoUrlMax}
              value={portfolioUrl}
              onChange={(e) => setPortfolioUrl(e.target.value)}
              placeholder="https://..."
              className="w-full px-3.5 py-2 text-sm bg-white border border-[#CBD5E1] rounded-lg focus:outline-none focus:border-[#1D4ED8]"
            />
          </div>
        </div>

        {portfolioError && (
          <p className="text-xs text-[#B91C1C]">{portfolioError}</p>
        )}
      </form>

      {/* Group Video Manager with Explicit Group Selector */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void handleSaveGroupVideos(selectedVideoGroup, activeGroupData);
        }}
        className="bg-white border border-[#E2E8F0] rounded-xl p-5 space-y-4"
      >
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pb-4 border-b border-[#E2E8F0]">
          <div>
            <h3 className="text-base font-semibold text-[#0F172A] flex items-center gap-2">
              <Video className="w-4 h-4 text-[#1D4ED8]" />
              Обучающие видеоролики по группам
            </h3>
            <p className="text-xs text-[#64748B] mt-0.5">
              Выберите группу ниже — для каждой группы настраиваются свои 2 видео с автоматической обложкой
            </p>
          </div>

          <button
            type="submit"
            disabled={savingGroup === selectedVideoGroup}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#1D4ED8] hover:bg-[#1E40AF] disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap"
          >
            <Save className="w-3.5 h-3.5" />
            {savingGroup === selectedVideoGroup
              ? 'Сохранение...'
              : `Сохранить для: ${activeGroupMeta.label}`}
          </button>
        </div>

        {/* Group Picker */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {WORKER_GROUPS.map((g) => {
            const active = selectedVideoGroup === g.value;
            return (
              <button
                key={g.value}
                type="button"
                onClick={() => setSelectedVideoGroup(g.value)}
                className={`p-3.5 rounded-xl border text-left transition-colors ${
                  active
                    ? 'bg-[#EFF6FF] border-[#1D4ED8]'
                    : 'bg-[#F8FAFC] border-[#E2E8F0] hover:bg-[#F1F5F9]'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={`text-sm font-bold ${
                      active ? 'text-[#1D4ED8]' : 'text-[#0F172A]'
                    }`}
                  >
                    {g.label}
                  </span>
                  <span className="text-[11px] font-mono text-[#64748B]">
                    {g.codesHint}
                  </span>
                </div>
                <p className="text-xs text-[#475569] mt-1">{g.description}</p>
              </button>
            );
          })}
        </div>

        {/* Video 1 */}
        <div className="p-4 bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg space-y-3">
          <div className="text-xs font-semibold text-[#0F172A]">
            Видеоролик 1 ({activeGroupMeta.label})
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-[#475569] mb-1">Название</label>
              <input
                type="text"
                maxLength={FIELD_LIMITS.videoTitleMax}
                value={activeGroupData.video1Title}
                onChange={(e) =>
                  setActiveGroupData({ ...activeGroupData, video1Title: e.target.value })
                }
                placeholder="Например: Как искать клиентов"
                className="w-full px-3 py-2 text-sm bg-white border border-[#CBD5E1] rounded-lg focus:outline-none focus:border-[#1D4ED8]"
              />
            </div>
            <div>
              <label className="block text-xs text-[#475569] mb-1">
                Ссылка (YouTube, Vimeo, Google Drive или MP4)
              </label>
              <input
                type="url"
                maxLength={FIELD_LIMITS.videoUrlMax}
                value={activeGroupData.video1Url}
                onChange={(e) =>
                  setActiveGroupData({ ...activeGroupData, video1Url: e.target.value })
                }
                placeholder="https://www.youtube.com/watch?v=..."
                className="w-full px-3 py-2 text-sm bg-white border border-[#CBD5E1] rounded-lg focus:outline-none focus:border-[#1D4ED8]"
              />
            </div>
          </div>
          {renderVideoPreview(activeGroupData.video1Url, activeGroupData.video1Title)}
          <div>
            <label className="block text-xs text-[#475569] mb-1">Краткое описание</label>
            <textarea
              rows={2}
              maxLength={FIELD_LIMITS.videoDescMax}
              value={activeGroupData.video1Description}
              onChange={(e) =>
                setActiveGroupData({
                  ...activeGroupData,
                  video1Description: e.target.value,
                })
              }
              placeholder="О чём этот урок и на что обратить внимание..."
              className="w-full px-3 py-2 text-sm bg-white border border-[#CBD5E1] rounded-lg focus:outline-none focus:border-[#1D4ED8]"
            />
          </div>
        </div>

        {/* Video 2 */}
        <div className="p-4 bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg space-y-3">
          <div className="text-xs font-semibold text-[#0F172A]">
            Видеоролик 2 ({activeGroupMeta.label})
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-[#475569] mb-1">Название</label>
              <input
                type="text"
                maxLength={FIELD_LIMITS.videoTitleMax}
                value={activeGroupData.video2Title}
                onChange={(e) =>
                  setActiveGroupData({ ...activeGroupData, video2Title: e.target.value })
                }
                placeholder="Например: Как передавать заявку админу"
                className="w-full px-3 py-2 text-sm bg-white border border-[#CBD5E1] rounded-lg focus:outline-none focus:border-[#1D4ED8]"
              />
            </div>
            <div>
              <label className="block text-xs text-[#475569] mb-1">
                Ссылка (YouTube, Vimeo, Google Drive или MP4)
              </label>
              <input
                type="url"
                maxLength={FIELD_LIMITS.videoUrlMax}
                value={activeGroupData.video2Url}
                onChange={(e) =>
                  setActiveGroupData({ ...activeGroupData, video2Url: e.target.value })
                }
                placeholder="https://www.youtube.com/watch?v=..."
                className="w-full px-3 py-2 text-sm bg-white border border-[#CBD5E1] rounded-lg focus:outline-none focus:border-[#1D4ED8]"
              />
            </div>
          </div>
          {renderVideoPreview(activeGroupData.video2Url, activeGroupData.video2Title)}
          <div>
            <label className="block text-xs text-[#475569] mb-1">Краткое описание</label>
            <textarea
              rows={2}
              maxLength={FIELD_LIMITS.videoDescMax}
              value={activeGroupData.video2Description}
              onChange={(e) =>
                setActiveGroupData({
                  ...activeGroupData,
                  video2Description: e.target.value,
                })
              }
              placeholder="Основные тезисы видеоурока..."
              className="w-full px-3 py-2 text-sm bg-white border border-[#CBD5E1] rounded-lg focus:outline-none focus:border-[#1D4ED8]"
            />
          </div>
        </div>

        {videoError[selectedVideoGroup] && (
          <p className="text-xs text-[#B91C1C]">{videoError[selectedVideoGroup]}</p>
        )}
      </form>

      {/* Text Templates Management */}
      <form
        onSubmit={handleAddTemplate}
        className="bg-white border border-[#E2E8F0] rounded-xl p-5 space-y-4"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h3 className="text-base font-semibold text-[#0F172A] flex items-center gap-2">
              <FileText className="w-4 h-4 text-[#1D4ED8]" />
              Текстовые шаблоны (А1–А8, Б1–Б8, В1–В8)
            </h3>
            <p className="text-xs text-[#64748B] mt-0.5">
              Первая группа видит только А1–А8 и В1–В8, вторая группа — только Б1–Б8 и В1–В8
            </p>
          </div>
          <button
            type="button"
            disabled={seedingTemplates}
            onClick={handleSeedAllTemplates}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#1D4ED8] bg-[#EFF6FF] hover:bg-[#DBEAFE] disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap"
          >
            <Sparkles className="w-3.5 h-3.5" />
            {seedingTemplates
              ? 'Загрузка...'
              : 'Загрузить все 24 шаблона FLASHBAK'}
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <div>
            <label className="block text-xs font-medium text-[#475569] mb-1">
              Название шаблона *
            </label>
            <input
              type="text"
              required
              maxLength={FIELD_LIMITS.templateTitleMax}
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              placeholder="Например: А9. Новое сообщение"
              className="w-full px-3.5 py-2 text-sm bg-white border border-[#CBD5E1] rounded-lg focus:outline-none focus:border-[#1D4ED8]"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#475569] mb-1">
              Категория (необязательно)
            </label>
            <input
              type="text"
              maxLength={FIELD_LIMITS.templateCategoryMax}
              value={newCategory}
              onChange={(e) => setNewCategory(e.target.value)}
              placeholder="Первое сообщение, Цены..."
              className="w-full px-3.5 py-2 text-sm bg-white border border-[#CBD5E1] rounded-lg focus:outline-none focus:border-[#1D4ED8]"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#475569] mb-1">
              Кому показывать
            </label>
            <select
              value={newAudience}
              onChange={(e) => setNewAudience(e.target.value as TemplateAudience)}
              className="w-full px-3.5 py-2 text-sm bg-white border border-[#CBD5E1] rounded-lg focus:outline-none focus:border-[#1D4ED8]"
            >
              <option value="group_1">Только Первая группа (А)</option>
              <option value="group_2">Только Вторая группа (Б)</option>
              <option value="all">Обе группы (В)</option>
            </select>
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium text-[#475569] mb-1">
            Текст шаблона *
          </label>
          <textarea
            rows={3}
            required
            maxLength={FIELD_LIMITS.templateContentMax}
            value={newContent}
            onChange={(e) => setNewContent(e.target.value)}
            placeholder="Введите готовый текст, который сотрудник сможет скопировать одним нажатием..."
            className="w-full px-3.5 py-2 text-sm bg-white border border-[#CBD5E1] rounded-lg focus:outline-none focus:border-[#1D4ED8]"
          />
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={addingTemplate || !newTitle.trim() || !newContent.trim()}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-semibold text-white bg-[#0F172A] hover:bg-[#1E293B] disabled:opacity-50 rounded-lg transition-colors"
          >
            <Plus className="w-4 h-4" />
            {addingTemplate ? 'Добавление...' : 'Добавить шаблон'}
          </button>
        </div>
      </form>

      {/* Saved Templates List */}
      <div className="bg-white border border-[#E2E8F0] rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-[#E2E8F0] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <h3 className="text-base font-semibold text-[#0F172A]">
            Сохранённые в базе шаблоны ({displayedTemplates.length})
          </h3>
          <div className="flex items-center gap-1 p-1 bg-[#F1F5F9] rounded-lg overflow-x-auto">
            {(
              [
                ['all', `Все (${templates.length})`],
                ['group_1', 'Первая группа'],
                ['group_2', 'Вторая группа'],
              ] as const
            ).map(([val, label]) => (
              <button
                key={val}
                type="button"
                onClick={() => setTemplateFilter(val)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  templateFilter === val
                    ? 'bg-white text-[#0F172A] shadow-sm'
                    : 'text-[#475569] hover:text-[#0F172A]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {displayedTemplates.length === 0 ? (
          <div className="p-10 text-center text-sm text-[#64748B] space-y-2">
            <p>
              В базе пока нет собственных записей — сотрудникам уже автоматически показаны встроенные тексты А1–А8, Б1–Б8 и В1–В8 строго по их группе.
            </p>
            <p className="text-xs">
              Нажмите «Загрузить все 24 шаблона FLASHBAK», чтобы при желании редактировать их прямо здесь.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-[#E2E8F0]">
            {displayedTemplates.map((item) => (
              <div key={item.id} className="p-5 space-y-2.5">
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                  <div className="space-y-1 min-w-0">
                    <div className="text-sm font-bold text-[#0F172A]">
                      {item.title}
                    </div>
                    <div className="flex flex-wrap items-center gap-2 text-xs text-[#64748B]">
                      {item.category && (
                        <>
                          <span>{item.category}</span>
                          <span aria-hidden="true">·</span>
                        </>
                      )}
                      <span>Видят: {getAudienceLabel(item.audience)}</span>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingTemplate(item);
                        setEditForm({
                          title: item.title,
                          category: item.category,
                          audience: item.audience,
                          content: item.content,
                        });
                      }}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-[#334155] bg-[#F8FAFC] hover:bg-[#F1F5F9] border border-[#E2E8F0] rounded-lg"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      Изменить
                    </button>

                    {confirmDeleteId === item.id ? (
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => handleDeleteTemplate(item.id)}
                          className="px-2.5 py-1.5 text-xs font-semibold text-white bg-[#DC2626] rounded-lg"
                        >
                          Удалить
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="px-2 py-1.5 text-xs text-[#64748B]"
                        >
                          Нет
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(item.id)}
                        aria-label="Удалить шаблон"
                        className="p-1.5 text-[#94A3B8] hover:text-[#B91C1C]"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>

                <p className="text-xs text-[#334155] bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg p-3 whitespace-pre-wrap leading-relaxed">
                  {item.content}
                </p>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Edit Template Modal */}
      {editingTemplate && (
        <div className="fixed inset-0 z-50 bg-[#0F172A]/40 flex items-center justify-center p-4">
          <div className="w-full max-w-lg bg-white border border-[#E2E8F0] rounded-xl overflow-hidden shadow-lg">
            <div className="px-5 py-4 border-b border-[#E2E8F0] flex items-center justify-between">
              <h3 className="text-base font-semibold text-[#0F172A]">
                Редактировать шаблон
              </h3>
              <button
                type="button"
                onClick={() => setEditingTemplate(null)}
                className="p-1.5 text-[#64748B] hover:text-[#0F172A]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSaveEditTemplate} className="p-5 space-y-3.5">
              <div>
                <label className="block text-xs font-medium text-[#475569] mb-1">
                  Название *
                </label>
                <input
                  type="text"
                  required
                  maxLength={FIELD_LIMITS.templateTitleMax}
                  value={editForm.title}
                  onChange={(e) => setEditForm((f) => ({ ...f, title: e.target.value }))}
                  className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#475569] mb-1">
                    Категория
                  </label>
                  <input
                    type="text"
                    maxLength={FIELD_LIMITS.templateCategoryMax}
                    value={editForm.category}
                    onChange={(e) => setEditForm((f) => ({ ...f, category: e.target.value }))}
                    className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#475569] mb-1">
                    Кому показывать
                  </label>
                  <select
                    value={editForm.audience}
                    onChange={(e) =>
                      setEditForm((f) => ({ ...f, audience: e.target.value as TemplateAudience }))
                    }
                    className="w-full px-3 py-2 text-sm bg-white border border-[#CBD5E1] rounded-lg"
                  >
                    <option value="group_1">Только Первая группа (А)</option>
                    <option value="group_2">Только Вторая группа (Б)</option>
                    <option value="all">Обе группы (В)</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#475569] mb-1">
                  Текст шаблона *
                </label>
                <textarea
                  rows={5}
                  required
                  maxLength={FIELD_LIMITS.templateContentMax}
                  value={editForm.content}
                  onChange={(e) => setEditForm((f) => ({ ...f, content: e.target.value }))}
                  className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg"
                />
              </div>

              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setEditingTemplate(null)}
                  className="px-4 py-2 text-sm text-[#475569]"
                >
                  Отмена
                </button>
                <button
                  type="submit"
                  disabled={savingEdit}
                  className="px-4 py-2 text-sm font-semibold text-white bg-[#1D4ED8] hover:bg-[#1E40AF] disabled:opacity-50 rounded-lg"
                >
                  {savingEdit ? 'Сохранение...' : 'Сохранить'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
