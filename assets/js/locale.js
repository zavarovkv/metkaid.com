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
    hint: 'One file up to {limit} MB',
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
    unmarkedDetail: 'MetkaID can only read its own marks.',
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
    title: 'MetkaID — невидимые метки для PDF',
    description: 'Добавьте невидимую метку с номером заказа на каждую страницу PDF или прочитайте метку в готовой копии. Файлы остаются на вашем устройстве.',
    menu: 'Меню',
    toggleMenu: 'Открыть или закрыть меню',
    contact: 'Контакты',
    home: 'MetkaID, главная',
    help: 'Как это работает',
    heading: 'Невидимая метка для PDF',
    intro: 'Если ваш PDF попадёт в сеть, метка поможет найти заказ.',
    modes: 'Действие с PDF',
    markMode: 'Поставить метку',
    inspectMode: 'Проверить PDF',
    select: 'Выберите PDF',
    drop: 'или перетащите его сюда',
    remove: 'Убрать файл',
    mark: 'Метка',
    placeholder: 'Номер заказа, email или имя',
    inspectTitle: 'Что проверяем',
    inspectBody: 'Ищем метки MetkaID на всех страницах и сверяем номера в метках.',
    download: 'Скачать ещё раз',
    clear: 'Очистить данные',
    clearShort: 'Очистить',
    privacy: 'PDF остаётся на вашем устройстве. Браузер запоминает файл и метку.',
    uses: 'Для кого',
    salesProtection: 'Для авторов и издателей, которые продают книги, гайды и материалы курсов в PDF.',
    salesProtectionUse: 'Чтобы снизить риск пересылки, предупредите покупателя о метке. Например, добавьте в письмо фразу «Это ваша личная копия с номером заказа. Пожалуйста, не делитесь ею».',
    changed: 'В другой вкладке данные изменились. Показана последняя сохранённая версия.',
    recheck: 'Не удалось связать сохранённый результат с этим PDF. Обработайте документ заново.',
    showName: 'Показать полное имя файла',
    hideName: 'Свернуть имя файла',
    tooLong: 'Сократите метку до {length} символов.',
    invisible: 'Добавьте в метку хотя бы один видимый символ.',
    storageError: 'Браузер не смог сохранить изменения. Скачайте копию перед закрытием страницы.',
    clearError: 'Не удалось очистить данные. Проверьте настройки браузера.',
    originalTitle: 'Выберите PDF, который продаёте',
    originalBody: 'Для каждого покупателя берите один и тот же оригинал. MetkaID поставит метку только на копии.',
    createTitle: 'Добавьте номер заказа',
    createBody: 'Введите его в поле «Метка» и скачайте копию для покупателя. Номер сохранится на каждой странице. При чтении он незаметен.',
    checkTitle: 'Найдите заказ по метке',
    checkBody: 'Нашли свой PDF в сети? Откройте его во вкладке «Проверить PDF» и сверьте метку со списком заказов.',
    switchLanguage: 'Переключить на английский (EN)',
    switchDark: 'Включить тёмную тему',
    switchLight: 'Включить светлую тему',
    hint: 'Один файл до {limit} МБ',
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
    unmarkedDetail: 'MetkaID распознаёт только свои метки.',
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

  function translatePage() {
    for (const link of document.querySelectorAll('.heading-scroll')) link.title = text('scrollHeading');
    for (const node of labels) {
      const { i18n: key, attr } = node.dataset;
      if (attr) node.setAttribute(attr, text(key));
      else node.textContent = text(key);
    }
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

  return { text, translatePage, resultDetail };
})();
