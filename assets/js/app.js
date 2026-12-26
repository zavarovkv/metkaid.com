(function () {
  'use strict';

  const get = id => document.getElementById(id);
  const form = get('document-form');
  const input = get('file');
  const drop = get('drop');
  const action = get('action');
  const mark = get('mark');
  const result = get('result');
  const download = get('download');
  const clear = get('clear');
  const limits = { limit: pdfLimits.bytes / 1048576, length: pdfLimits.markLength };
  const t = i18n.text;
  let state = workspace.empty();
  let busy = true;
  let problem = '';
  let storageProblem = '';
  let notice = '';
  let copyTimer;
  let downloadUrl;

  // The two storage slots remain readable for people returning from the tabbed UI.
  function selected() {
    return state.files[state.mode];
  }

  function canMark() {
    const file = selected();
    return file?.unmarked && !file.issue && !state.result;
  }

  function renderFile() {
    const file = selected();
    drop.classList.toggle('filled', Boolean(file));
    drop.classList.toggle('checked', ['created', 'marked'].includes(state.result?.status));
    get('empty').hidden = Boolean(file);
    get('selection').hidden = !file;
    filenameView(file?.name || '');
    get('filesize').textContent = file ? formatSize(file.size) : '';
    const checking = file && !file.issue && !state.result && !file.unmarked;
    get('file-status').textContent = checking ? t('checking') : canMark() ? t('unmarked') : '';
    get('remove').title = t('remove');
  }

  function formatSize(size) {
    if (size < 1048576) return Math.max(1, Math.ceil(size / 1024)) + ' ' + t('kb');
    const number = (size / 1048576).toLocaleString(document.documentElement.lang, { maximumFractionDigits: 1 });
    return number + ' ' + t('mb');
  }

  function renderMessages() {
    get('error').hidden = !problem;
    get('error').textContent = problem ? t(problem, limits) : '';
    const status = storageProblem || notice;
    get('storage-error').hidden = !status;
    get('storage-error').textContent = status ? t(status) : '';
  }

  function error(code = '', field = input, focus = true) {
    problem = code;
    renderMessages();
    for (const control of [input, mark]) {
      const invalid = code && field === control;
      const hint = control === input ? 'hint' : 'file-status mark-hint';
      control.setAttribute('aria-describedby', invalid ? hint + ' error' : hint);
      if (invalid) control.setAttribute('aria-invalid', 'true');
      else control.removeAttribute('aria-invalid');
    }
    if (!code || !focus) return;
    if (field === input && get('empty').hidden) get('error').focus();
    else field.focus();
  }

  function renderCount() {
    const count = get('mark-count');
    const length = markLength(state.text);
    count.hidden = length < limits.length - 30;
    count.classList.toggle('over', length > limits.length);
    count.textContent = length + ' / ' + limits.length;
  }

  function updateClear() {
    const hasData = state.text || state.files.mark || state.files.inspect || storageProblem || notice;
    clear.hidden = !hasData;
    clear.disabled = busy || !hasData;
  }

  async function save(change = 'all') {
    const current = state;
    const file = selected();
    updateClear();
    try {
      await workspace.save(state, change);
      if (state !== current) return;
      if (change !== 'draft') {
        if (file) delete file.bytes;
        storageProblem = '';
      }
      notice = '';
    } catch (reason) {
      if (state !== current) return;
      if (reason.message === 'changed') return restore('changed');
      storageProblem = change === 'reset' ? 'clearError' : 'storageError';
    }
    updateClear();
    renderMessages();
  }

  function setBusy(value) {
    busy = value;
    for (const control of form.elements) control.disabled = busy;
    updateClear();
    mark.disabled = action.disabled = busy || !canMark();
    form.setAttribute('aria-busy', busy);
    if (busy) action.setAttribute('aria-label', t('process'));
    else action.removeAttribute('aria-label');
  }

  function revokeDownload() {
    if (downloadUrl) URL.revokeObjectURL(downloadUrl);
    downloadUrl = null;
  }

  async function downloadCopy() {
    const data = state.result;
    if (!data?.copy) return;
    try {
      if (!downloadUrl) {
        const bytes = await workspace.bytes('copy', data.copy);
        if (data !== state.result) return;
        downloadUrl = URL.createObjectURL(new Blob([bytes], { type: 'application/pdf' }));
        if (!storageProblem) delete data.copy.bytes;
      }
      const link = document.createElement('a');
      link.href = downloadUrl;
      link.download = data.copy.name;
      // Browsers expose the download request, not completion of the disk write.
      let click;
      link.onclick = event => { click = event; };
      link.click();
      if (click && !click.defaultPrevented) window.metkaGoal?.('marked_file_download_success');
    } catch (reason) {
      if (data !== state.result) return;
      if (reason.message === 'changed') return restore('changed');
      error('failed');
    }
  }

  function renderResult() {
    const data = state.result;
    clearTimeout(copyTimer);
    copyFeedback();
    result.hidden = !data;
    get('editor').hidden = action.hidden = !canMark();
    get('again').hidden = !(selected()?.issue || (data && !data.copy));
    get('mark-text').textContent = data?.mark || '';
    download.hidden = !data?.copy;
    get('mark-result').hidden = !data?.mark;
    get('outcome').textContent = data ? t(data.status) : '';
    if (!data) get('detail').textContent = '';
  }

  function render() {
    get('hint').textContent = t('hint', limits);
    renderCount();
    renderFile();
    renderMessages();
    renderResult();
    setBusy(busy);
  }

  function translate() {
    i18n.translatePage();
    render();
  }

  function resetFile(file = null) {
    revokeDownload();
    // Preserve only the user's draft, never a mark detected in someone else's PDF.
    const text = state.result?.copy ? state.result.mark : state.text;
    state = workspace.empty();
    state.files.mark = file;
    mark.value = state.text = text;
    error();
    render();
  }

  async function choose(list) {
    if (busy || !list.length) return;
    const current = state;
    const file = list[0];
    const message = list.length === 1 ? pdfClient.fileError(file) : 'oneFile';
    input.value = '';
    if (message) return error(message);
    error();
    setBusy(true);
    let source;
    try {
      source = await pdfClient.read(file);
    } catch (reason) {
      if (current !== state) return;
      setBusy(false);
      return error(reason.message === 'notPDF' ? 'notPDF' : 'damaged');
    }
    if (current !== state) return;
    resetFile(source);
    await inspect('select');
  }

  async function inspect(change) {
    const current = state;
    const file = selected();
    try {
      // Keep the source intact when the worker takes ownership of the buffer.
      file.bytes ??= await workspace.bytes(state.mode, file);
      if (current !== state) return;
      const data = await pdfClient.process('inspect', file, undefined, file.bytes.slice());
      if (current !== state) return;
      if (data.status === 'unmarked' && !data.signed) {
        file.unmarked = true;
        state.mode = 'mark';
      } else {
        state.result = data;
        state.mode = 'inspect';
      }
    } catch (reason) {
      if (current !== state) return;
      if (reason.message === 'changed') return restore('changed');
      file.issue = reason.message || 'failed';
    }
    state.files = { mark: null, inspect: null };
    state.files[state.mode] = file;
    await save(change);
    if (current !== state || change !== 'select') return;
    busy = false;
    render();
    if (file.issue) return error(file.issue);
    window.metkaGoal?.('pdf_check_success');
    if (canMark()) mark.focus();
    else result.focus();
  }

  async function submit(event) {
    event.preventDefault();
    if (busy || !canMark()) return;
    const current = state;
    const file = selected();
    const message = markIssue(state.text);
    if (message) return error(message, mark);
    error();
    setBusy(true);
    try {
      const bytes = file.bytes ? file.bytes.slice() : await workspace.bytes('mark', file);
      if (current !== state) return;
      const data = await pdfClient.process('mark', file, state.text, bytes);
      if (current !== state) return;
      state.result = data;
      mark.value = state.text = '';
      await save();
      if (current !== state) return;
      renderFile();
      renderResult();
      result.focus({ preventScroll: true });
      if (data.copy) {
        window.metkaGoal?.('pdf_mark_success');
        await downloadCopy();
      }
    } catch (reason) {
      if (current !== state) return;
      if (reason.message === 'changed') return restore('changed');
      if (['notPDF', 'damaged', 'empty', 'encrypted', 'signed', 'invalidMark', 'alreadyMarked', 'tooComplex'].includes(reason.message)) {
        file.issue = reason.message;
        await save();
        if (current !== state) return;
        render();
      }
      error(reason.message);
    } finally {
      if (current === state) setBusy(false);
    }
  }

  function copyFeedback(status = '') {
    const button = get('copy');
    button.classList.toggle('copied', status === 'copied');
    button.title = t(status || 'copy');
    button.setAttribute('aria-label', button.title);
    get('copy-status').textContent = status ? t(status) : '';
    if (state.result) {
      get('detail').textContent = status === 'manual' ? t(status) : i18n.resultDetail(state.result);
    }
  }

  async function copyMark() {
    const data = state.result;
    try {
      await navigator.clipboard.writeText(data.mark);
      if (state.result !== data) return;
      copyFeedback('copied');
    } catch {
      if (state.result !== data) return;
      window.getSelection().selectAllChildren(get('mark-text'));
      copyFeedback('manual');
    }
    clearTimeout(copyTimer);
    copyTimer = setTimeout(() => copyFeedback(), 2000);
  }

  form.onsubmit = submit;
  mark.oninput = () => {
    state.text = mark.value;
    renderCount();
    if (markLength(state.text) > limits.length) error('tooLong', mark, false);
    else error();
    save('draft');
  };
  input.onchange = () => choose(input.files);
  get('remove').onclick = () => {
    resetFile();
    save();
    input.focus();
  };
  download.onclick = downloadCopy;
  get('copy').onclick = copyMark;
  get('again').onclick = () => input.click();
  clear.onclick = () => {
    revokeDownload();
    state = workspace.empty();
    form.reset();
    error();
    render();
    save('reset');
    input.focus();
  };

  for (const type of ['dragover', 'drop']) {
    window.addEventListener(type, event => {
      if (event.dataTransfer.types.includes('Files')) event.preventDefault();
    });
  }
  drop.ondragover = event => {
    if (event.dataTransfer.types.includes('Files')) drop.classList.add('over');
  };
  drop.ondragleave = event => {
    if (!drop.contains(event.relatedTarget)) drop.classList.remove('over');
  };
  drop.ondrop = event => {
    event.preventDefault();
    drop.classList.remove('over');
    choose(event.dataTransfer.files);
  };

  async function restore(message = '') {
    revokeDownload();
    const pending = workspace.empty();
    state = pending;
    notice = message;
    busy = true;
    form.reset();
    render();
    try {
      const saved = await workspace.restore(() => restore('changed'));
      if (pending !== state) return;
      state = saved;
      const file = selected();
      // Older drafts and negative results predate the signature check.
      const unchecked = !state.result && !file?.unmarked;
      const legacyResult = state.result?.status === 'unmarked' && !state.result.signed;
      if (file && !file.issue && (unchecked || legacyResult)) {
        const current = state;
        state.result = null;
        await inspect('all');
        if (state !== current) return;
      }
      if (state.pendingReview) notice = 'recheck';
    } catch {
      if (pending !== state) return;
      storageProblem = 'storageError';
    }
    mark.value = state.text;
    busy = false;
    error(selected()?.issue, input, false);
    render();
  }

  async function start() {
    preferences.init(translate);
    i18n.translatePage();
    await restore();
    preferences.ready();
  }

  start().catch(preferences.failed);
})();
