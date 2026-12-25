'use strict';

const i18n = (() => {
  const en = {
    scrollHeading: 'Scroll heading to top',
    storageError: 'Changes could not be saved in this browser. Download your copy before leaving.',
    changed: 'The workspace changed in another tab. The latest saved version is shown.',
    recheck: 'The saved result could not be matched to this PDF. Please process the file again.',
    showName: 'Show full filename',
    hideName: 'Collapse filename',
    tooLong: 'Shorten the mark to {length} characters or fewer.',
    invisible: 'Include at least one visible character in your mark.',
    clearError: 'Could not clear the saved workspace. Check your browser’s site data settings.',
    switchLanguage: 'Switch to Russian (RU)',
    switchDark: 'Switch to dark theme',
    switchLight: 'Switch to light theme',
    hint: 'Up to {limit} MB. Your PDF stays on this device.',
    kb: 'KB',
    mb: 'MB',
    process: 'Processing PDF…',
    markAction: 'Download marked PDF',
    inspectAction: 'Check mark',
    copy: 'Copy mark',
    copied: 'Copied',
    manual: 'Copy manually',
    created: 'Mark added',
    marked: 'Mark found',
    markedDetail: 'The mark matches on every page.',
    partial: 'Only some pages are marked',
    partialDetail: 'The mark applies to {markedPages} of {pages} pages.',
    pagesChanged: 'Mark found',
    originalPages: 'Identified {identifiedPages} of {originalPages} original pages.',
    reordered: 'The pages are out of order.',
    repeated: 'Some page numbers appear more than once.',
    combined: 'Several original page numbers appear on a single page.',
    conflict: 'Conflicting marks',
    conflictDetail: 'This PDF can’t be linked to a single copy.',
    verificationFailed: 'The new copy failed verification. Nothing was downloaded. Please try again.',
    unmarked: 'No mark found',
    unmarkedDetail: 'MetkaID only detects its own marks. Scanning or printing to a new PDF can remove them.',
    choose: 'Choose a PDF first.',
    oneFile: 'Choose just one PDF.',
    emptyFile: 'The file is empty. Choose another PDF.',
    missingText: 'Enter a mark for this copy.',
    invalidText: 'Enter a single line of up to {length} characters.',
    tooLarge: 'Choose a PDF up to {limit} MB.',
    outputTooLarge: 'The marked copy would exceed {limit} MB. Choose a smaller PDF.',
    notPDF: 'Choose a PDF file.',
    damaged: 'Could not read the PDF. Check that it opens in a PDF viewer.',
    empty: 'This PDF has no pages.',
    encrypted: 'This PDF is encrypted. Choose a copy without password protection or restrictions.',
    signed: 'Choose a PDF without signature fields.',
    tooComplex: 'This PDF is too complex. Choose a file with fewer pages or objects.',
    invalidMark: 'The mark is damaged. This copy cannot be checked reliably.',
    alreadyMarked: 'This PDF already has a MetkaID mark. Use the original for a new copy.',
    timeout: 'Processing took too long. Try another PDF.',
    unavailable: 'Could not start PDF processing. Reload the page.',
    failed: 'Could not process this PDF. Please try again.',
  };

  const ru = {
    noScript: 'Включите JavaScript для работы с PDF.',
    onePDF: 'Один файл',
    scrollHeading: 'Прокрутить заголовок к верхнему краю',
    title: 'Невидимый водяной знак в PDF — добавить или проверить | MetkaID',
    description: 'Добавьте скрытую метку на каждую страницу PDF. Если файл попадет в сеть, по метке можно узнать, кому вы отправили копию. Файлы остаются на вашем устройстве.',
    menu: 'Меню',
    toggleMenu: 'Открыть или закрыть меню',
    contact: 'Контакты',
    home: 'MetkaID, главная',
    help: 'Как это работает',
    heading: 'Невидимая метка для PDF',
    intro: 'Скрытая метка поможет выяснить, чья копия PDF попала в сеть.',
    modes: 'Действие с PDF',
    markMode: 'Поставить метку',
    inspectMode: 'Проверить PDF',
    select: 'Выберите PDF',
    drop: 'или перетащите его сюда',
    remove: 'Убрать файл',
    mark: 'Метка',
    placeholder: 'Код получателя',
    markHint: 'Метку может прочитать любой, у кого есть PDF. Не указывайте личные данные.',
    inspectTitle: 'Что проверяем',
    inspectBody: 'Сверяем метки на страницах и проверяем, все ли страницы на месте и в нужном порядке.',
    download: 'Скачать еще раз',
    clear: 'Очистить данные',
    clearShort: 'Очистить',
    privacy: 'Браузер запоминает файл и метку, пока вы не очистите данные.',
    changed: 'В другой вкладке данные изменились. Показана последняя сохранённая версия.',
    recheck: 'Не удалось связать сохранённый результат с этим PDF. Обработайте документ заново.',
    showName: 'Показать полное имя файла',
    hideName: 'Свернуть имя файла',
    tooLong: 'Сократите метку до {length} символов.',
    invisible: 'Добавьте в метку хотя бы один видимый символ.',
    storageError: 'Браузер не смог сохранить изменения. Скачайте копию перед закрытием страницы.',
    clearError: 'Не удалось очистить данные. Проверьте настройки браузера.',
    originalTitle: 'Выберите PDF',
    originalBody: 'Чтобы метку было труднее удалить, MetkaID прячет ее в двух местах на каждой странице копии. Оригинал остается без изменений.',
    createTitle: 'Скачайте копию с меткой',
    createBody: 'Для каждого получателя введите свой код. Запишите отдельно, кому какую копию отправили.',
    checkTitle: 'Проверьте копию',
    checkBody: 'Откройте файл во вкладке «Проверить PDF» и сверьте код со своими записями. По метке нельзя доказать, кто распространил файл.',
    switchLanguage: 'Переключить на английский (EN)',
    switchDark: 'Включить темную тему',
    switchLight: 'Включить светлую тему',
    hint: 'До {limit} МБ. Файл остается на устройстве.',
    kb: 'КБ',
    mb: 'МБ',
    process: 'Обрабатываем PDF…',
    markAction: 'Скачать PDF с меткой',
    inspectAction: 'Проверить метку',
    inspectAgain: 'Проверить другой PDF',
    copy: 'Скопировать метку',
    copied: 'Скопировано',
    manual: 'Скопируйте вручную',
    created: 'Метка добавлена',
    marked: 'Метка найдена',
    markedDetail: 'На всех страницах одна и та же метка.',
    partial: 'Помечена часть страниц',
    partialDetail: 'Страниц с меткой — {markedPages} из {pages}.',
    pagesChanged: 'Метка найдена',
    originalPages: 'Распознано исходных страниц — {identifiedPages} из {originalPages}.',
    reordered: 'Порядок страниц изменён.',
    repeated: 'Номера некоторых страниц повторяются.',
    combined: 'На одной странице найдены метки нескольких исходных страниц.',
    conflict: 'Метки не совпадают',
    conflictDetail: 'Нельзя связать весь PDF с одной копией.',
    verificationFailed: 'Копия не прошла проверку. Скачивание отменено. Попробуйте ещё раз.',
    unmarked: 'Метка не найдена',
    unmarkedDetail: 'MetkaID распознает только свои метки. При сканировании или печати в новый PDF они могут исчезнуть.',
    choose: 'Сначала выберите PDF.',
    oneFile: 'Выберите один PDF.',
    emptyFile: 'Файл пуст. Выберите другой PDF.',
    missingText: 'Введите метку.',
    invalidText: 'Введите метку в одну строку длиной до {length} символов.',
    tooLarge: 'Выберите PDF размером до {limit} МБ.',
    outputTooLarge: 'Копия превысит {limit} МБ. Выберите файл меньшего размера.',
    notPDF: 'Выберите файл в формате PDF.',
    damaged: 'Не удалось прочитать PDF. Проверьте, открывается ли файл.',
    empty: 'В PDF нет страниц.',
    encrypted: 'Этот PDF зашифрован. Выберите копию без пароля и ограничений.',
    signed: 'Выберите PDF без полей для электронной подписи.',
    tooComplex: 'Слишком сложная структура PDF. Выберите документ с меньшим числом страниц или объектов.',
    invalidMark: 'Метка повреждена. Проверить копию не удалось.',
    alreadyMarked: 'В файле уже есть метка MetkaID. Для новой копии выберите оригинал.',
    timeout: 'Обработка заняла слишком много времени. Выберите другой PDF.',
    unavailable: 'Не удалось запустить обработку. Обновите страницу.',
    failed: 'Не удалось обработать PDF. Попробуйте ещё раз.',
  };

  // The generated Russian page keeps the English labels for in-place navigation.
  const labels = document.querySelectorAll('[data-i18n]');
  for (const node of labels) {
    const { i18n: key, attr } = node.dataset;
    en[key] = node.dataset.en ?? (attr ? node.getAttribute(attr) : node.textContent);
  }

  function text(key, values = {}) {
    const catalog = document.documentElement.lang === 'ru' ? ru : en;
    const message = Object.hasOwn(catalog, key) ? catalog[key] : catalog.failed;
    return message.replace(/\{(\w+)\}/g, (_, name) => values[name]);
  }

  // Share the same metadata between static markup and in-page language changes.
  // Never derive a public URL from the current query, file name or form data.
  function localizeMetadata(doc) {
    const lang = doc.documentElement.lang;
    const url = doc.head.querySelector('[hreflang="' + lang + '"]').href;
    const canonical = doc.head.querySelector('[rel=canonical]');
    if (canonical.href === url) return;
    const title = doc.title;
    const description = doc.head.querySelector('meta[name=description]').content;
    const image = new URL('/assets/img/share-' + lang + '.png', url).href;
    const alt = 'MetkaID — ' + doc.querySelector('h1').textContent;
    const meta = key => doc.head.querySelector('meta[property="og:' + key + '"]');
    canonical.href = url;
    meta('url').content = url;
    meta('locale').content = lang === 'ru' ? 'ru_RU' : 'en_US';
    meta('locale:alternate').content = lang === 'ru' ? 'en_US' : 'ru_RU';
    for (const [key, value] of Object.entries({ title, description, image, 'image:alt': alt })) {
      meta(key).content = value;
      doc.head.querySelector('meta[name="twitter:' + key + '"]').content = value;
    }
    const schema = doc.head.querySelector('script[type="application/ld+json"]');
    const data = JSON.parse(schema.textContent);
    const page = data['@graph'].find(item => item['@type'] === 'WebPage');
    Object.assign(page, { url, name: title, description, image, inLanguage: lang });
    schema.textContent = JSON.stringify(data, null, 2).replaceAll('<', '\\u003c');
  }

  function translatePage() {
    for (const link of document.querySelectorAll('.heading-scroll')) link.title = text('scrollHeading');
    for (const node of labels) {
      const { i18n: key, attr } = node.dataset;
      if (attr) node.setAttribute(attr, text(key));
      else node.textContent = text(key);
    }
    localizeMetadata(document);
  }

  function resultDetail(result) {
    const messages = [];
    if (result.status !== 'created' && result.status !== 'pagesChanged') {
      messages.push(text(result.status + 'Detail', result));
    }
    if (result.originalPages > result.identifiedPages) messages.push(text('originalPages', result));
    for (const key of ['reordered', 'repeated', 'combined']) {
      if (result[key]) messages.push(text(key));
    }
    return messages.join(' ');
  }

  return { text, translatePage, localizeMetadata, resultDetail };
})();
