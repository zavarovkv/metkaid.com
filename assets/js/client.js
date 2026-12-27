'use strict';

const pdfClient = (() => {
  // Resolve once from this script, independent of in-page language changes.
  const script = new URL(document.currentScript.src);
  const workerURL = new URL('worker.js' + script.search, script);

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

  // Chromium cannot start a worker directly from a file: URL.
  let localURL;
  async function workerSource() {
    if (location.protocol !== 'file:') return workerURL;
    if (!localURL) {
      await Promise.all([loadScript(new URL('../../vendor/pdf-lib.min.js', workerURL)), loadScript(workerURL)]);
      localURL = URL.createObjectURL(localWorkerScript());
    }
    return localURL;
  }

  async function runWorker(request) {
    const url = await workerSource();
    let worker;
    try {
      worker = new Worker(url);
    } catch {
      throw new Error('unavailable');
    }
    let timer;
    try {
      return await new Promise((resolve, reject) => {
        timer = setTimeout(() => reject(new Error('timeout')), 60000);
        worker.onerror = worker.onmessageerror = () => reject(new Error('unavailable'));
        worker.onmessage = ({ data }) => data.error ? reject(new Error(data.error)) : resolve(data.result);
        worker.postMessage(request, request.bytes ? [request.bytes.buffer] : []);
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
    const identity = { id, source: file.id };
    if (result.status !== 'created') return { ...result, ...identity };

    // Never use the mark as a filename. Persist the download, not a temporary URL.
    const name = file.name.slice(0, -4) + '-' + id.slice(0, 8) + '.pdf';
    const copy = { id, name, bytes: result.bytes };
    return { ...identity, status: result.status, mark: result.mark, pages: result.pages, copy };
  }

  function sample() {
    return runWorker({ action: 'sample' });
  }

  return Object.freeze({ fileError, read, process, sample });
})();
