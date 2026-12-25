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
    created: 'Mark',
    createdDetail: 'Your marked copy is ready. The original PDF is unchanged.',
    marked: 'Mark found',
    markedDetail: 'Every page has the same mark. It cannot tell you who shared this file.',
    partial: 'Only some pages are marked',
    partialDetail: 'The mark appears on {markedPages} of {pages} pages. It applies only to those pages.',
    pagesChanged: 'Mark found',
    originalPages: 'Found {identifiedPages} of {originalPages} original page numbers.',
    reordered: 'The pages are out of order.',
    repeated: 'Some page numbers appear more than once.',
    combined: 'Several original page numbers appear on a single page.',
    conflict: 'Conflicting marks',
    conflictDetail: 'The marks disagree. This PDF can’t be linked to a single copy.',
    verificationFailed: 'The new copy failed verification. Nothing was downloaded. Please try again.',
    unmarked: 'No mark found',
    unmarkedDetail: 'There is no readable MetkaID mark. Printing or converting a PDF can remove its marks.',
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
    signed: 'This PDF has a signature field. Choose an unsigned original.',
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
    description: 'MetkaID сохраняет невидимую метку в двух местах на каждой странице PDF. Если одна запись исчезнет, сервис прочитает вторую. Файлы остаются на вашем устройстве.',
    menu: 'Меню',
    toggleMenu: 'Открыть или закрыть меню',
    contact: 'Контакты',
    home: 'MetkaID, главная',
    help: 'Как это работает',
    heading: 'Невидимая метка для PDF',
    intro: 'Добавьте номер заказа, чтобы узнать, какая копия попала в сеть.',
    modes: 'Действие с PDF',
    markMode: 'Поставить метку',
    inspectMode: 'Проверить PDF',
    select: 'Выберите PDF',
    drop: 'или перетащите его сюда',
    remove: 'Убрать файл',
    mark: 'Метка',
    placeholder: 'Email, имя или номер заказа',
    visibility: 'Скрытую метку может прочитать любой, у кого есть PDF.',
    inspectTitle: 'Что мы проверяем',
    inspectBody: 'MetkaID ищет метки на каждой странице. В новых копиях также проверяет номера и порядок страниц.',
    download: 'Скачать еще раз',
    clear: 'Очистить данные',
    clearShort: 'Очистить',
    privacy: 'MetkaID обрабатывает PDF на вашем устройстве. Файлы и метка сохраняются в этом браузере.',
    uses: 'Для кого',
    salesProtection: 'Для авторов и издателей, которые продают книги, гайды и учебные материалы в PDF.',
    salesProtectionUse: 'Чтобы снизить риск распространения после покупки, выдавайте каждому покупателю копию с уникальной меткой и предупредите его об этом. При чтении метка незаметна.',
    changed: 'В другой вкладке данные изменились. Показана последняя сохранённая версия.',
    recheck: 'Не удалось связать сохранённый результат с этим PDF. Обработайте документ заново.',
    showName: 'Показать полное имя файла',
    hideName: 'Свернуть имя файла',
    tooLong: 'Сократите метку до {length} символов.',
    invisible: 'Добавьте в метку хотя бы один видимый символ.',
    storageError: 'Браузер не смог сохранить изменения. Скачайте копию перед закрытием страницы.',
    clearError: 'Не удалось очистить сохраненные данные. Проверьте настройки хранения данных сайта.',
    originalTitle: 'Выберите оригинал PDF',
    originalBody: 'Подойдет документ без шифрования, электронной подписи и меток MetkaID.',
    createTitle: 'Введите метку и скачайте копию',
    createBody: 'MetkaID сохраняет метку в двух местах на каждой странице. Если одну запись удалить, вторую можно будет прочитать.',
    checkTitle: 'Проверьте метку',
    checkBody: 'Выберите «Проверить PDF» и откройте копию. MetkaID покажет текст метки. По ней нельзя установить, кто распространил файл.',
    switchLanguage: 'Переключить на английский (EN)',
    switchDark: 'Включить темную тему',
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
    created: 'Метка',
    createdDetail: 'Копия с меткой готова. Оригинал не изменился.',
    marked: 'Метка найдена',
    markedDetail: 'На всех страницах одна и та же метка. По ней нельзя установить, кто распространил файл.',
    partial: 'Метка есть не на всех страницах',
    partialDetail: 'Страниц с меткой — {markedPages} из {pages}. Результат относится только к этим страницам.',
    pagesChanged: 'Метка найдена',
    originalPages: 'По меткам найдено {identifiedPages} из {originalPages} исходных страниц.',
    reordered: 'Порядок страниц изменён.',
    repeated: 'Номера некоторых страниц повторяются.',
    combined: 'На одной странице найдены метки нескольких исходных страниц.',
    conflict: 'Метки не совпадают',
    conflictDetail: 'Данные меток расходятся. Связать весь PDF с одной копией нельзя.',
    verificationFailed: 'Копия не прошла проверку. Скачивание отменено. Попробуйте ещё раз.',
    unmarked: 'Метка не найдена',
    unmarkedDetail: 'В этом PDF нет читаемой метки MetkaID. Она могла исчезнуть при печати или преобразовании файла.',
    choose: 'Сначала выберите PDF.',
    oneFile: 'Выберите один PDF.',
    emptyFile: 'Файл пуст. Выберите другой PDF.',
    missingText: 'Введите метку для копии.',
    invalidText: 'Введите метку в одну строку длиной до {length} символов.',
    tooLarge: 'Выберите PDF размером до {limit} МБ.',
    outputTooLarge: 'Копия превысит {limit} МБ. Выберите файл меньшего размера.',
    notPDF: 'Выберите файл в формате PDF.',
    damaged: 'Не удалось прочитать PDF. Проверьте, что файл открывается в просмотрщике.',
    empty: 'В PDF нет страниц.',
    encrypted: 'Этот PDF зашифрован. Выберите копию без пароля и ограничений.',
    signed: 'В PDF есть поле электронной подписи. Используйте исходник без подписи.',
    tooComplex: 'Слишком сложная структура PDF. Выберите документ с меньшим числом страниц или объектов.',
    invalidMark: 'Метка повреждена. Надежно проверить эту копию нельзя.',
    alreadyMarked: 'В файле уже есть метка MetkaID. Для новой копии выберите оригинал.',
    timeout: 'Обработка заняла слишком много времени. Выберите другой PDF.',
    unavailable: 'Не удалось запустить обработку. Обновите страницу.',
    failed: 'Не удалось обработать PDF. Попробуйте еще раз.',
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
    if (result.status !== 'pagesChanged') messages.push(text(result.status + 'Detail', result));
    if (result.originalPages > result.identifiedPages) messages.push(text('originalPages', result));
    for (const key of ['reordered', 'repeated', 'combined']) {
      if (result[key]) messages.push(text(key));
    }
    return messages.join(' ');
  }

  return { text, translatePage, resultDetail };
})();
