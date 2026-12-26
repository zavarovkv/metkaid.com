'use strict';

const pdfClient = (() => {
  // Resolve once from this script, independent of in-page language changes.
  const workerURL = new URL('worker.js', document.currentScript.src);
  workerURL.search = new URL(document.currentScript.src).search;

  function fileError(file) {
    if (!/\.pdf$/i.test(file.name)) return 'notPDF';
    if (!file.size) return 'emptyFile';
    if (file.size > pdfLimits.bytes) return 'tooLarge';
  }

  // Store plain bytes because some browsers cannot persist File objects.
  async function read(file) {
    const bytes = new Uint8Array(await file.arrayBuffer());
    const issue = pdfFileIssue(bytes);
    if (issue) throw new Error(issue);
    return { id: crypto.randomUUID(), name: file.name, size: bytes.byteLength, bytes };
  }

  function loadScript(src) {
    return new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = src;
      script.onload = resolve;
      script.onerror = () => reject(new Error('unavailable'));
      document.head.append(script);
    });
  }

  // A file: page cannot start a worker from another file: URL in Chromium.
  // Bundle only local code into the worker. PDF bytes still go via postMessage.
  let localWorkerURL;
  async function localWorker() {
    if (!localWorkerURL) {
      await Promise.all([loadScript(new URL('../../vendor/pdf-lib.min.js', workerURL)), loadScript(workerURL)]);
      const code = [
        "'use strict';", 'const pdfLimits = ' + JSON.stringify(pdfLimits) + ';',
        markLength, markIssue, pdfFileIssue, createPDFProcessor, installPDFWorker, loadPDFLibrary,
        'installPDFWorker(loadPDFLibrary());',
      ].join('\n');
      localWorkerURL = URL.createObjectURL(new Blob([code], { type: 'text/javascript' }));
    }
    return localWorkerURL;
  }

  async function runWorker(request) {
    const url = location.protocol === 'file:' ? await localWorker() : workerURL;
    const worker = new Worker(url);
    let timer;
    try {
      return await new Promise((resolve, reject) => {
        timer = setTimeout(() => reject(new Error('timeout')), 60000);
        worker.onerror = worker.onmessageerror = () => reject(new Error('unavailable'));
        worker.onmessage = ({ data }) => data.error ? reject(new Error(data.error)) : resolve(data.result);
        worker.postMessage(request, [request.bytes.buffer]);
      });
    } finally {
      clearTimeout(timer);
      worker.terminate();
    }
  }

  async function process(action, file, mark, bytes) {
    const error = fileError(file);
    if (error) throw new Error(error);
    const result = await runWorker({ action, bytes, mark });
    const id = crypto.randomUUID();
    const identity = { id, source: file.id, mode: action };
    if (result.status !== 'created') return { ...result, ...identity };

    // Never use the mark as a filename. Persist the download, not a temporary URL.
    const name = file.name.slice(0, -4) + '-' + id.slice(0, 8) + '.pdf';
    const copy = { id, name, bytes: result.bytes };
    return { ...identity, status: result.status, mark: result.mark, pages: result.pages, copy };
  }

  return Object.freeze({ fileError, read, process });
})();
