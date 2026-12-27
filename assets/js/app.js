(function () {
  'use strict';

  const get = id => document.getElementById(id);
  const input = get('file');
  const drop = get('drop');
  const mark = get('mark');
  const { error, storage } = formView;
  let state = workspace.empty();
  let operation = 'loading';
  let downloadUrl;

  // Only in-flight operations override the phase derived from the current document.
  function phase() {
    if (operation) return operation;
    if (!state.file) return 'idle';
    if (state.file.issue) return 'error';
    if (state.result) return state.result.status;
    return 'ready';
  }

  function render() {
    formView.render(state, phase());
  }

  function translate() {
    i18n.translatePage();
    render();
  }

  async function save(change = 'all') {
    const current = state;
    try {
      await workspace.save(current, change);
      if (state !== current) return;
      if (state.file && change !== 'draft') delete state.file.bytes;
      storage('');
    } catch (reason) {
      if (state !== current) return;
      if (reason.message === 'changed') return restore('changed');
      storage(change === 'reset' ? 'clearError' : 'storageError');
    }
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
        delete data.copy.bytes;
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

  async function choose(list) {
    if (operation || !list.length) return;
    const current = state;
    const file = list[0];
    const message = list.length === 1 ? pdfClient.fileError(file) : 'oneFile';
    input.value = '';
    if (message) return error(message);
    error();
    operation = 'loading';
    render();
    let source;
    try {
      source = await pdfClient.read(file);
    } catch (reason) {
      if (current !== state) return;
      operation = '';
      render();
      return error(reason.message === 'notPDF' ? 'notPDF' : 'damaged');
    }
    if (current !== state) return;
    await inspect({ ...workspace.empty(), file: source }, 'select');
  }

  async function inspect(candidate, change) {
    // Keep the current draft, saved copy and download URL until a replacement passes.
    const previous = state;
    const { file } = candidate;
    state = candidate;
    operation = 'checking';
    render();
    try {
      const bytes = await workspace.bytes('source', file);
      if (state !== candidate) return;
      const data = await pdfClient.process('inspect', file, undefined, bytes);
      if (state !== candidate) return;
      delete file.issue;
      if (data.status !== 'unmarked' || data.signed) {
        state.result = data;
        state.draft = '';
      }
    } catch (reason) {
      if (state !== candidate) return;
      if (reason.message === 'changed') return restore('changed');
      const issue = reason.message || 'failed';
      if (change === 'select' && previous.file) {
        state = previous;
        operation = '';
        render();
        return error(issue);
      }
      file.issue = issue;
    }
    revokeDownload();
    await save(change);
    if (state !== candidate) return;
    operation = '';
    render();
    if (file.issue) return error(file.issue, input, change === 'select');
    if (change === 'select') {
      window.metkaGoal?.('pdf_check_success');
      (state.result ? get('result') : mark).focus();
    }
  }

  async function showSample() {
    if (phase() !== 'idle') return;
    const current = state;
    error();
    operation = 'checking';
    render();
    try {
      const result = await pdfClient.sample();
      if (state !== current) return;
      state.file = { name: 'Metka-demo.pdf', size: result.size };
      state.result = { ...result, sample: true };
    } catch (reason) {
      if (state === current) error(reason.message);
    } finally {
      if (state === current) {
        operation = '';
        render();
        if (state.result) get('result').focus();
      }
    }
  }

  async function submit(event) {
    event.preventDefault();
    if (phase() !== 'ready') return;
    const current = state;
    const { file, draft } = current;
    const message = markIssue(draft);
    if (message) return error(message, mark);
    error();
    operation = 'marking';
    render();
    try {
      const bytes = await workspace.bytes('source', file);
      if (current !== state) return;
      const data = await pdfClient.process('mark', file, draft, bytes);
      if (current !== state) return;
      state.result = data;
      state.draft = '';
      await save();
      if (current !== state) return;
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
      }
      error(reason.message);
    } finally {
      if (current === state) {
        operation = '';
        render();
        if (state.result) get('result').focus({ preventScroll: true });
      }
    }
  }

  get('document-form').onsubmit = submit;
  mark.oninput = () => {
    state.draft = mark.value;
    const length = formView.renderCount();
    error(length > pdfLimits.markLength ? 'tooLong' : '', mark, false);
    save('draft');
  };
  input.onchange = () => choose(input.files);
  get('sample').onclick = showSample;
  get('remove').onclick = () => {
    const sample = state.result?.sample;
    revokeDownload();
    state = workspace.empty();
    error();
    render();
    if (!sample) save('reset');
    input.focus();
  };
  get('download').onclick = downloadCopy;

  for (const type of ['dragover', 'drop']) {
    window.addEventListener(type, event => {
      if (event.dataTransfer.types.includes('Files')) event.preventDefault();
    });
  }
  drop.ondragover = event => {
    if (event.dataTransfer.types.includes('Files')) drop.setAttribute('data-dragging', '');
  };
  drop.ondragleave = event => {
    if (!drop.contains(event.relatedTarget)) drop.removeAttribute('data-dragging');
  };
  drop.ondrop = event => {
    event.preventDefault();
    drop.removeAttribute('data-dragging');
    choose(event.dataTransfer.files);
  };

  async function restore(message = '') {
    revokeDownload();
    const pending = workspace.empty();
    state = pending;
    operation = 'loading';
    error();
    storage(message);
    render();
    try {
      const saved = await workspace.restore(() => restore('changed'));
      if (pending !== state) return;
      if (saved.file && (saved.needsCheck || ['unavailable', 'timeout', 'failed'].includes(saved.file.issue))) {
        await inspect(saved, 'all');
        if (state === saved && saved.pendingReview) storage('recheck');
        return;
      }
      state = saved;
    } catch {
      if (pending !== state) return;
      storage('storageError');
    }
    operation = '';
    error(state.file?.issue, input, false);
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
