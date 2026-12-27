'use strict';

function installPDFWorker(library) {
  const processPDF = createPDFProcessor(library);
  // Generate and read a real PDF in memory, independent of the user's workspace.
  async function sample() {
    const doc = await library.PDFDocument.create();
    doc.addPage().drawText('Metka / Sample PDF');
    const copy = await processPDF({ action: 'mark', bytes: await doc.save(), mark: 'READER-42' });
    const result = await processPDF({ action: 'inspect', bytes: copy.bytes });
    return { ...result, size: copy.bytes.length };
  }

  self.onmessage = async ({ data }) => {
    try {
      const result = data.action === 'sample' ? await sample() : await processPDF(data);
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
