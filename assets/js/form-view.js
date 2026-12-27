'use strict';

const formView = (() => {
  const get = id => document.getElementById(id);
  const form = get('document-form');
  const input = get('file');
  const drop = get('drop');
  const action = get('action');
  const mark = get('mark');
  const result = get('result');
  const download = get('download');
  const limits = { limit: pdfLimits.bytes / 1048576, length: pdfLimits.markLength };
  const t = i18n.text;
  const messages = { error: '', 'mark-error': '', 'storage-error': '' };
  let copyTimer;
  let currentResult;

  function renderFile(file, phase, editing) {
    drop.classList.toggle('filled', Boolean(file));
    get('empty').hidden = Boolean(file);
    get('selection').hidden = !file;
    filenameView(file?.name || '');
    get('filesize').textContent = file ? formatSize(file.size) : '';
    get('file-status').textContent = phase === 'checking' ? t('checking') : editing ? t('unmarked') : '';
    get('remove').title = t('remove');
  }

  function formatSize(size) {
    if (size < 1048576) return Math.max(1, Math.ceil(size / 1024)) + ' ' + t('kb');
    const number = (size / 1048576).toLocaleString(document.documentElement.lang, { maximumFractionDigits: 1 });
    return number + ' ' + t('mb');
  }

  function renderMessages() {
    for (const [id, code] of Object.entries(messages)) {
      const node = get(id);
      const text = code ? t(code, limits) : '';
      node.hidden = !code;
      if (node.textContent !== text) node.textContent = text;
    }
  }

  function storage(message) {
    messages['storage-error'] = message;
    renderMessages();
  }

  function error(code = '', field = input, focus = true) {
    for (const control of [input, mark]) {
      const hint = control === input ? 'hint' : 'file-status mark-hint';
      const message = control === input ? 'error' : 'mark-error';
      messages[message] = field === control ? code : '';
      control.setAttribute('aria-describedby', messages[message] ? hint + ' ' + message : hint);
      if (messages[message]) control.setAttribute('aria-invalid', 'true');
      else control.removeAttribute('aria-invalid');
    }
    renderMessages();
    if (!code || !focus) return;
    if (field === input && get('empty').hidden) get('error').focus();
    else field.focus();
  }

  function renderCount() {
    const count = get('mark-count');
    const length = markLength(mark.value);
    count.hidden = length < limits.length - 30;
    count.classList.toggle('over', length > limits.length);
    count.textContent = length + ' / ' + limits.length;
    return length;
  }

  function renderResult(data) {
    currentResult = data;
    clearTimeout(copyTimer);
    copyFeedback();
    result.hidden = !data;
    get('mark-text').textContent = data?.mark || '';
    download.hidden = !data?.copy;
    get('mark-result').hidden = !data?.mark;
    get('outcome-text').textContent = data ? t(data.status) : '';
    get('result-check').toggleAttribute('hidden', !['created', 'marked'].includes(data?.status));
    if (!data) get('detail').textContent = '';
  }

  function render(state, phase) {
    const busy = ['loading', 'checking', 'marking'].includes(phase);
    const editing = phase === 'ready' || phase === 'marking';
    get('picker-note').hidden = Boolean(state.file);
    get('sample').hidden = false;
    if (mark.value !== state.draft) mark.value = state.draft;
    get('editor').hidden = action.hidden = !editing;
    renderCount();
    renderFile(state.file, phase, editing);
    renderMessages();
    renderResult(state.result);
    for (const control of form.elements) control.disabled = busy;
    mark.disabled = action.disabled = busy || !editing;
    form.setAttribute('aria-busy', busy);
    if (phase === 'marking') action.setAttribute('aria-label', t('process'));
    else action.removeAttribute('aria-label');
  }

  function copyFeedback(status = '') {
    const button = get('copy');
    button.classList.toggle('copied', status === 'copied');
    button.title = t(status || 'copy');
    button.setAttribute('aria-label', button.title);
    get('copy-status').textContent = status ? t(status) : '';
    if (currentResult) {
      get('detail').textContent = status === 'manual' ? t(status) : i18n.resultDetail(currentResult);
    }
  }

  async function copyMark() {
    const data = currentResult;
    try {
      await navigator.clipboard.writeText(data.mark);
      if (currentResult !== data) return;
      copyFeedback('copied');
    } catch {
      if (currentResult !== data) return;
      window.getSelection().selectAllChildren(get('mark-text'));
      copyFeedback('manual');
    }
    clearTimeout(copyTimer);
    copyTimer = setTimeout(() => copyFeedback(), 2000);
  }

  get('copy').onclick = copyMark;
  return { render, renderCount, error, storage };
})();
