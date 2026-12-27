import type { TemplateAudience, TextTemplate, WorkerGroup } from '../types';

export interface DefaultTemplateSeed {
  code: string;
  title: string;
  category: string;
  audience: TemplateAudience;
  content: string;
}

export const FLASHBAK_SEND_RULES = [
  'Перед отправкой замените всё в [квадратных скобках]. Цены у групп разные — берите текст о цене только из своего раздела.',
  'Одно первое сообщение и без массовой рассылки: в каждом тексте должна быть деталь о конкретном клиенте.',
  'После прямого отказа не пишите и не звоните снова.',
  'Не обещайте сроки, функции и точную цену без подтверждения администрации.',
];

export const DEFAULT_FLASHBAK_TEMPLATES: DefaultTemplateSeed[] = [
  // Группа 1: переписка в интернете (А1–А8)
  {
    code: 'А1',
    title: 'А1. Первое сообщение: игровой или тематический канал',
    category: 'Первое сообщение',
    audience: 'group_1',
    content:
      'Здравствуйте! Меня зовут [имя], я из FLASHBAK. Посмотрел ваш канал [название] и подумал, что вашим подписчикам мог бы подойти Telegram-бот: [идея, например рейтинги и достижения]. Интересно обсудить?',
  },
  {
    code: 'А2',
    title: 'А2. Первое сообщение: YouTube-блогер',
    category: 'Первое сообщение',
    audience: 'group_1',
    content:
      'Здравствуйте! Меня зовут [имя], я из FLASHBAK. Посмотрел ваши видео о [тема]. Вам мог бы пригодиться свой сайт с проектами, контактами и [идея]. Рассказать подробнее?',
  },
  {
    code: 'А3',
    title: 'А3. Человек сам ищет разработчика',
    category: 'Первое сообщение',
    audience: 'group_1',
    content:
      'Здравствуйте! Увидел, что вы ищете разработчика. Я из команды FLASHBAK: мы делаем сайты, Telegram-ботов, мобильные приложения и 2D-игры. Расскажите, пожалуйста, что должен уметь ваш проект?',
  },
  {
    code: 'А4',
    title: 'А4. Бот пока не нужен',
    category: 'Ответы и возражения',
    audience: 'group_1',
    content:
      'Понимаю. Может быть, в будущем вам пригодятся другие функции: автоматизация, рейтинги или интерактив для подписчиков?',
  },
  {
    code: 'А5',
    title: 'А5. У клиента уже всё есть',
    category: 'Ответы и возражения',
    audience: 'group_1',
    content:
      'Отлично! Если появится идея доработать то, что уже есть, мы можем передать её специалисту для оценки.',
  },
  {
    code: 'А6',
    title: 'А6. Пока не планирует разработку',
    category: 'Ответы и возражения',
    audience: 'group_1',
    content:
      'Понимаю, спасибо за ответ. Если появится идея или задача, будем рады обсудить.',
  },
  {
    code: 'А7',
    title: 'А7. Вопрос о цене',
    category: 'Цены и условия',
    audience: 'group_1',
    content:
      'Начальные цены: Telegram-боты от 1 000 ₽, сайты и веб-платформы от 2 000 ₽, мобильные приложения от 3 000 ₽, 2D-игры от 2 000 ₽. Итоговая стоимость зависит от функций, дизайна и сложности, её определит специалист.',
  },
  {
    code: 'А8',
    title: 'А8. Размещение проекта и ссылка',
    category: 'Цены и условия',
    audience: 'group_1',
    content:
      'Обратите внимание: размещение готового проекта и настройка ссылки оплачиваются отдельно и не входят в стоимость разработки.',
  },

  // Группа 2: звонки и сообщения после них (Б1–Б8)
  {
    code: 'Б1',
    title: 'Б1. Начало звонка (устно)',
    category: 'Звонок (устно)',
    audience: 'group_2',
    content:
      'Здравствуйте! Меня зовут [имя], я представляю компанию FLASHBAK. Мы создаём сайты и цифровые решения для бизнеса. Подскажите, пожалуйста, можно ли поговорить с администратором или управляющим о сайте и онлайн-инструментах?',
  },
  {
    code: 'Б2',
    title: 'Б2. Разговор с ответственным (устно)',
    category: 'Звонок (устно)',
    audience: 'group_2',
    content:
      'Здравствуйте! Я из FLASHBAK. Посмотрел, чем занимается ваша компания, и вижу, что вам может пригодиться [решение]: оно поможет [выгода]. Удобно сейчас коротко обсудить?',
  },
  {
    code: 'Б3',
    title: 'Б3. Портфолио после разговора',
    category: 'После звонка',
    audience: 'group_2',
    content:
      'Здравствуйте, [имя клиента]! Это [имя] из FLASHBAK, мы говорили по телефону. Как договорились, отправляю примеры наших работ: [ссылка]. Посмотрите в удобное время, это ни к чему вас не обязывает.',
  },
  {
    code: 'Б4',
    title: 'Б4. Предложение ресторану или кафе',
    category: 'Ниши',
    audience: 'group_2',
    content:
      'Для [название] мы можем сделать сайт с меню, фотографиями, контактами и бронированием столов, чтобы гости заранее знакомились с заведением.',
  },
  {
    code: 'Б5',
    title: 'Б5. Предложение салону красоты',
    category: 'Ниши',
    audience: 'group_2',
    content:
      'Для [название] мы можем сделать сайт с услугами, ценами, фотографиями работ и онлайн-записью, чтобы клиенты записывались без звонка администратору.',
  },
  {
    code: 'Б6',
    title: 'Б6. Предложение магазину',
    category: 'Ниши',
    audience: 'group_2',
    content:
      'Для [название] мы можем сделать интернет-каталог или интернет-магазин с поиском товаров и оформлением заказа.',
  },
  {
    code: 'Б7',
    title: 'Б7. Предложение образовательному центру',
    category: 'Ниши',
    audience: 'group_2',
    content:
      'Для [название] мы можем сделать сайт с курсами, расписанием и приёмом заявок от учеников.',
  },
  {
    code: 'Б8',
    title: 'Б8. Вопрос о цене',
    category: 'Цены и условия',
    audience: 'group_2',
    content:
      'Начальные цены: Telegram-боты от 2 000 ₽ (от 8 000 драмов), сайты и веб-платформы от 4 000 ₽ (от 15 000 драмов), мобильные приложения от 6 000 ₽ (от 25 000 драмов), 2D-игры от 4 000 ₽ (от 15 000 драмов). Это начальные цены. Окончательную стоимость определит администрация после обсуждения задачи.',
  },

  // Общие тексты для обеих групп (В1–В8)
  {
    code: 'В1',
    title: 'В1. Уточнить задачу',
    category: 'Общие',
    audience: 'all',
    content:
      'Расскажите, пожалуйста, какую задачу должен решить проект и какие функции для вас самые важные? Если есть примеры или описание, пришлите их.',
  },
  {
    code: 'В2',
    title: 'В2. Вопрос о механиках',
    category: 'Общие',
    audience: 'all',
    content:
      'Я не занимаюсь разработкой и не могу точно сказать, какие механики подойдут вашему проекту. Я передам вашу идею специалисту, и он даст точный ответ.',
  },
  {
    code: 'В3',
    title: 'В3. Вопрос о сроках',
    category: 'Общие',
    audience: 'all',
    content:
      'Срок зависит от объёма проекта. Я не хочу называть его наугад, поэтому уточню у администрации.',
  },
  {
    code: 'В4',
    title: 'В4. Вопрос о 3D-играх',
    category: 'Общие',
    audience: 'all',
    content:
      'К сожалению, 3D-игры мы пока не разрабатываем. Мы делаем 2D-игры, сайты, Telegram-ботов и мобильные приложения.',
  },
  {
    code: 'В5',
    title: 'В5. Согласие на передачу контактов',
    category: 'Общие',
    audience: 'all',
    content:
      'Чтобы администрация могла с вами связаться, мне нужно передать ей ваши контакты. Вы согласны? Как удобнее связаться: Telegram, WhatsApp или электронная почта?',
  },
  {
    code: 'В6',
    title: 'В6. Заявка отправлена',
    category: 'Общие',
    audience: 'all',
    content:
      'Спасибо! Я передал вашу заявку администрации FLASHBAK. С вами свяжутся выбранным способом: [способ связи].',
  },
  {
    code: 'В7',
    title: 'В7. Напоминание, если клиент разрешил написать снова',
    category: 'Общие',
    audience: 'all',
    content:
      'Здравствуйте, [имя клиента]! Вы разрешили вернуться к разговору о [проект]. Актуально ли это сейчас? Если нет, просто напишите, и я не буду беспокоить.',
  },
  {
    code: 'В8',
    title: 'В8. Ответ на отказ',
    category: 'Общие',
    audience: 'all',
    content:
      'Понял вас. Спасибо за уделённое время, всего доброго!',
  },
];

const CODE_PREFIX_ORDER: Record<string, number> = {
  А: 1,
  Б: 2,
  В: 3,
};

export function getDefaultTemplateDocId(code: string): string {
  const slug = code
    .replace('А', 'a')
    .replace('Б', 'b')
    .replace('В', 'v')
    .toLowerCase()
    .replace(/[^a-z0-9_-]/g, '');
  return `flashbak-${slug}`;
}

export function sortTemplatesByCode(items: TextTemplate[]): TextTemplate[] {
  const parseRank = (title: string): [number, number] => {
    const match = title.trim().match(/^([АБВ])(\d+)/);
    if (!match) return [99, 999];
    return [CODE_PREFIX_ORDER[match[1]] ?? 99, Number(match[2]) || 999];
  };
  return [...items].sort((a, b) => {
    const [ap, an] = parseRank(a.title);
    const [bp, bn] = parseRank(b.title);
    if (ap !== bp) return ap - bp;
    if (an !== bn) return an - bn;
    return (a.createdAt?.toMillis() ?? 0) - (b.createdAt?.toMillis() ?? 0);
  });
}

export function isTemplateAllowedForGroup(
  item: Pick<TextTemplate, 'audience' | 'title'>,
  workerGroup: WorkerGroup
): boolean {
  if (item.audience !== 'all' && item.audience !== workerGroup) {
    return false;
  }
  const trimmedTitle = item.title.trim();
  // Strict prefix isolation:
  // Group 1 (А1–А8 + В1–В8) must NEVER see Б-items, even if marked as "all".
  // Group 2 (Б1–Б8 + В1–В8) must NEVER see А-items, even if marked as "all".
  if (workerGroup === 'group_1' && /^[БB]\d+/i.test(trimmedTitle)) {
    return false;
  }
  if (workerGroup === 'group_2' && /^[АA]\d+/i.test(trimmedTitle)) {
    return false;
  }
  return true;
}

export function getTemplatesForGroup(
  remoteTemplates: TextTemplate[],
  workerGroup: WorkerGroup
): TextTemplate[] {
  const allowedRemote = remoteTemplates.filter((item) =>
    isTemplateAllowedForGroup(item, workerGroup)
  );
  if (allowedRemote.length > 0) {
    return sortTemplatesByCode(allowedRemote);
  }
  const defaults = DEFAULT_FLASHBAK_TEMPLATES.filter((item) =>
    isTemplateAllowedForGroup(item, workerGroup)
  ).map((item) => ({
    id: getDefaultTemplateDocId(item.code),
    title: item.title,
    category: item.category,
    content: item.content,
    audience: item.audience,
  }));
  return sortTemplatesByCode(defaults);
}
