import { useEffect, useState, type FormEvent } from 'react';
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
  Edit3,
  FileText,
  Plus,
  Save,
  Sparkles,
  Trash2,
  Video,
  X,
} from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../firebase';
import {
  clampText,
  createEmptyTrainingGroup,
  FIELD_LIMITS,
  getAudienceLabel,
  getWorkerGroupLabel,
  type TemplateAudience,
  type TextTemplate,
  type TrainingGroupDoc,
  type WorkerGroup,
} from '../types';
import { isSafeHttpUrl } from '../utils/videoUrl';

interface AdminTrainingManagerProps {
  onToast: (message: string) => void;
}

const STARTER_TEMPLATES: {
  title: string;
  category: string;
  audience: TemplateAudience;
  content: string;
}[] = [
  {
    title: 'Первое сообщение клиенту',
    category: 'Знакомство',
    audience: 'all',
    content:
      'Здравствуйте! Представляю компанию FLASHBAK. Мы разрабатываем Telegram-ботов, веб-платформы, сайты, мобильные приложения и 2D игры под ключ. Подскажите, рассматриваете ли вы сейчас запуск или обновление цифрового продукта для вашего бизнеса?',
  },
  {
    title: 'Передача контакта руководителю',
    category: 'Закрытие',
    audience: 'all',
    content:
      'Отлично! Чтобы рассчитать точную стоимость и сроки именно под вашу задачу, я передам ваш запрос нашему руководителю. Подскажите, как и в какое время вам удобнее, чтобы он с вами связался (звонок, Telegram или WhatsApp)?',
  },
  {
    title: 'Ответ на вопрос о стоимости',
    category: 'Возражения',
    audience: 'all',
    content:
      'Стоимость зависит от функционала и сроков. Наш руководитель проведёт короткую бесплатную консультацию, разберёт вашу задачу и подготовит прозрачное предложение с фиксированной ценой и этапами работы.',
  },
];

export function AdminTrainingManager({ onToast }: AdminTrainingManagerProps) {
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

  const [templates, setTemplates] = useState<TextTemplate[]>([]);
  const [newTitle, setNewTitle] = useState('');
  const [newCategory, setNewCategory] = useState('');
  const [newAudience, setNewAudience] = useState<TemplateAudience>('all');
  const [newContent, setNewContent] = useState('');
  const [addingTemplate, setAddingTemplate] = useState(false);
  const [seedingTemplates, setSeedingTemplates] = useState(false);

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
      query(collection(db, 'templates'), limit(100)),
      (snap) => {
        const list: TextTemplate[] = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<TextTemplate, 'id'>),
        }));
        list.sort(
          (a, b) =>
            (a.createdAt?.toMillis() ?? 0) - (b.createdAt?.toMillis() ?? 0)
        );
        setTemplates(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'templates')
    );

    return () => {
      unsubGroup1();
      unsubGroup2();
      unsubTemplates();
    };
  }, []);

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
      setNewAudience('all');
      onToast(`Шаблон «${title}» добавлен`);
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'templates');
    } finally {
      setAddingTemplate(false);
    }
  };

  const handleSeedTemplates = async () => {
    setSeedingTemplates(true);
    try {
      for (const item of STARTER_TEMPLATES) {
        await addDoc(collection(db, 'templates'), {
          ...item,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      onToast('Добавлено 3 готовых стартовых шаблона');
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

  const renderGroupEditor = (
    group: WorkerGroup,
    state: TrainingGroupDoc,
    setState: (next: TrainingGroupDoc) => void
  ) => (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        void handleSaveGroupVideos(group, state);
      }}
      className="bg-white border border-[#E2E8F0] rounded-xl p-5 space-y-4"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-[#E2E8F0]">
        <div>
          <h3 className="text-sm font-bold text-[#0F172A] flex items-center gap-2">
            <Video className="w-4 h-4 text-[#1D4ED8]" />
            {getWorkerGroupLabel(group)} — 2 обучающих видео
          </h3>
          <p className="text-xs text-[#64748B] mt-0.5">
            Эти ролики видят только сотрудники из {getWorkerGroupLabel(group).toLowerCase()}
          </p>
        </div>
        <button
          type="submit"
          disabled={savingGroup === group}
          className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#1D4ED8] hover:bg-[#1E40AF] disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap"
        >
          <Save className="w-3.5 h-3.5" />
          {savingGroup === group ? 'Сохранение...' : 'Сохранить видео'}
        </button>
      </div>

      {/* Video 1 */}
      <div className="p-4 bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg space-y-3">
        <div className="text-xs font-semibold text-[#334155]">Видеоролик 1</div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs text-[#475569] mb-1">Название</label>
            <input
              type="text"
              maxLength={FIELD_LIMITS.videoTitleMax}
              value={state.video1Title}
              onChange={(e) => setState({ ...state, video1Title: e.target.value })}
              placeholder="Например: Введение в работу"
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
              value={state.video1Url}
              onChange={(e) => setState({ ...state, video1Url: e.target.value })}
              placeholder="https://www.youtube.com/watch?v=..."
              className="w-full px-3 py-2 text-sm bg-white border border-[#CBD5E1] rounded-lg focus:outline-none focus:border-[#1D4ED8]"
            />
          </div>
        </div>
        <div>
          <label className="block text-xs text-[#475569] mb-1">Краткое описание</label>
          <textarea
            rows={2}
            maxLength={FIELD_LIMITS.videoDescMax}
            value={state.video1Description}
            onChange={(e) => setState({ ...state, video1Description: e.target.value })}
            placeholder="О чём этот урок и на что обратить внимание..."
            className="w-full px-3 py-2 text-sm bg-white border border-[#CBD5E1] rounded-lg focus:outline-none focus:border-[#1D4ED8]"
          />
        </div>
      </div>

      {/* Video 2 */}
      <div className="p-4 bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg space-y-3">
        <div className="text-xs font-semibold text-[#334155]">Видеоролик 2</div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs text-[#475569] mb-1">Название</label>
            <input
              type="text"
              maxLength={FIELD_LIMITS.videoTitleMax}
              value={state.video2Title}
              onChange={(e) => setState({ ...state, video2Title: e.target.value })}
              placeholder="Например: Как правильно передавать заявку"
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
              value={state.video2Url}
              onChange={(e) => setState({ ...state, video2Url: e.target.value })}
              placeholder="https://www.youtube.com/watch?v=..."
              className="w-full px-3 py-2 text-sm bg-white border border-[#CBD5E1] rounded-lg focus:outline-none focus:border-[#1D4ED8]"
            />
          </div>
        </div>
        <div>
          <label className="block text-xs text-[#475569] mb-1">Краткое описание</label>
          <textarea
            rows={2}
            maxLength={FIELD_LIMITS.videoDescMax}
            value={state.video2Description}
            onChange={(e) => setState({ ...state, video2Description: e.target.value })}
            placeholder="Основные тезисы видеоурока..."
            className="w-full px-3 py-2 text-sm bg-white border border-[#CBD5E1] rounded-lg focus:outline-none focus:border-[#1D4ED8]"
          />
        </div>
      </div>

      {videoError[group] && (
        <p className="text-xs text-[#B91C1C]">{videoError[group]}</p>
      )}
    </form>
  );

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-5">
        {renderGroupEditor('group_1', group1, setGroup1)}
        {renderGroupEditor('group_2', group2, setGroup2)}
      </div>

      {/* Text Templates Management */}
      <form
        onSubmit={handleAddTemplate}
        className="bg-white border border-[#E2E8F0] rounded-xl p-5 space-y-4"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h3 className="text-base font-semibold text-[#0F172A] flex items-center gap-2">
              <FileText className="w-4 h-4 text-[#1D4ED8]" />
              Добавить шаблон текста для работы с клиентом
            </h3>
            <p className="text-xs text-[#64748B] mt-0.5">
              Сотрудники смогут скопировать эти тексты в разделе «Информация»
            </p>
          </div>
          {templates.length === 0 && (
            <button
              type="button"
              disabled={seedingTemplates}
              onClick={handleSeedTemplates}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#1D4ED8] bg-[#EFF6FF] hover:bg-[#DBEAFE] rounded-lg transition-colors whitespace-nowrap"
            >
              <Sparkles className="w-3.5 h-3.5" />
              {seedingTemplates ? 'Добавление...' : 'Добавить стартовые шаблоны'}
            </button>
          )}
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
              placeholder="Например: Первое сообщение клиенту"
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
              placeholder="Знакомство, Скрипт, Возражения..."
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
              <option value="all">Все сотрудники</option>
              <option value="group_1">Только Группа 1</option>
              <option value="group_2">Только Группа 2</option>
            </select>
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium text-[#475569] mb-1">
            Текст шаблона *
          </label>
          <textarea
            rows={4}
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

      {/* Templates List */}
      <div className="bg-white border border-[#E2E8F0] rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-[#E2E8F0]">
          <h3 className="text-base font-semibold text-[#0F172A]">
            Сохранённые шаблоны ({templates.length})
          </h3>
        </div>

        {templates.length === 0 ? (
          <div className="p-10 text-center text-sm text-[#64748B]">
            Шаблонов пока нет. Создайте первый выше или нажмите «Добавить стартовые шаблоны».
          </div>
        ) : (
          <div className="divide-y divide-[#E2E8F0]">
            {templates.map((item) => (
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
                    <option value="all">Все сотрудники</option>
                    <option value="group_1">Только Группа 1</option>
                    <option value="group_2">Только Группа 2</option>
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
