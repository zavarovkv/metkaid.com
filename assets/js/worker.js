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

if (typeof document === 'undefined') {
  importScripts('../../vendor/pdf-lib.min.js' + self.location.search, 'pdf.js' + self.location.search);
  installPDFWorker(PDFLib);
}
