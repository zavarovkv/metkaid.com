'use strict';

function installPDFWorker(library) {
  const processPDF = createPDFProcessor(library);
  self.onmessage = async ({ data }) => {
    try {
      const result = await processPDF(data);
      self.postMessage({ result }, result.bytes ? [result.bytes.buffer] : []);
    } catch (error) {
      self.postMessage({ error: error.message });
    }
  };
}

// Direct HTML access uses the same processor and entry point without a server.
function localWorkerScript() {
  const source = [
    "'use strict';", 'const pdfLimits = ' + JSON.stringify(pdfLimits) + ';',
    markLength, markIssue, pdfFileIssue, createPDFProcessor, installPDFWorker, loadPDFLibrary,
    'installPDFWorker(loadPDFLibrary());',
  ].join('\n');
  return new Blob([source], { type: 'text/javascript' });
}

if (typeof document === 'undefined') {
  importScripts('../../vendor/pdf-lib.min.js' + self.location.search, 'pdf.js' + self.location.search);
  installPDFWorker(PDFLib);
}
