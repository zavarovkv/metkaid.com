import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { compileFunction } from 'node:vm';

function loadScript(path, binding) {
  const script = readFileSync(new URL('../' + path, import.meta.url), 'utf8');
  return compileFunction(script + '\nreturn ' + binding, [], { filename: path })();
}

const pdfLib = loadScript('vendor/pdf-lib.min.js', 'PDFLib');
const { PDFDocument, PDFName, PDFString, PDFHexString } = pdfLib;
const createProcessor = loadScript('assets/js/pdf.js', 'createPDFProcessor');
const processPDF = createProcessor(pdfLib);
const label = 'reader+42@example.org';
const mark = (bytes, text = label) => processPDF({ action: 'mark', bytes, mark: text });
const inspect = bytes => processPDF({ action: 'inspect', bytes });
const pieceInfo = PDFName.of('PieceInfo');
const contents = PDFName.of('Contents');
const namespace = PDFName.of('MTKA_MetkaID');

async function selectPages(bytes, indexes, embed = false) {
  const source = await PDFDocument.load(bytes);
  const target = await PDFDocument.create();
  for (const index of indexes) {
    if (embed) {
      const page = await target.embedPage(source.getPage(index));
      target.addPage([page.width, page.height]).drawPage(page);
    } else {
      const [copy] = await target.copyPages(source, [index]);
      target.addPage(copy);
    }
  }
  return target.save();
}

async function sample() {
  const pdf = await PDFDocument.create();
  const first = pdf.addPage([340, 420]);
  first.drawText('Report', { x: 30, y: 380 });
  first.node.set(pieceInfo, pdf.context.obj({
    OtherApp: { LastModified: PDFString.of('D:20260101000000Z'), Private: PDFString.of('keep') },
  }));
  pdf.addPage([420, 340]); // A blank page has no /Contents.
  return pdf.save();
}

test('ordinary PDF with unrelated private data has no MetkaID', async () => {
  const source = await sample();
  assert.equal((await PDFDocument.load(source)).getPage(1).node.has(contents), false);
  const result = await inspect(source);
  assert.deepEqual(result, { status: 'unmarked', pages: 2, markedPages: 0 });
});

test('the same email appears on every page and the original stays intact', async () => {
  const source = await sample();
  const original = source.slice();
  const copy = await mark(source);
  assert.deepEqual(source, original);
  assert.equal(copy.mark, label);
  assert.equal(copy.pages, 2);
  assert.equal(copy.status, 'created');
  const result = await inspect(copy.bytes);
  assert.deepEqual(result, { status: 'marked', mark: label, pages: 2, markedPages: 2 });
  const pdf = await PDFDocument.load(copy.bytes);
  assert.match(pdf.getPage(0).node.lookup(pieceInfo).toString(), /OtherApp[\s\S]*keep/);
  await assert.rejects(mark(copy.bytes), { message: 'alreadyMarked' });
});

test('either hidden layer can identify the copy on its own', async () => {
  const copy = await mark(await sample());
  const pdf = await PDFDocument.load(copy.bytes);
  pdf.getPage(0).node.delete(pieceInfo);
  pdf.getPage(1).node.delete(contents);
  const result = await inspect(await pdf.save());
  assert.deepEqual(result, { status: 'marked', mark: label, pages: 2, markedPages: 2 });
});

test('a stripped page cannot count as marked', async () => {
  const copy = await mark(await sample());
  const pdf = await PDFDocument.load(copy.bytes);
  pdf.getPage(1).node.delete(pieceInfo);
  pdf.getPage(1).node.delete(contents);
  const bytes = await pdf.save();
  const result = await inspect(bytes);
  assert.deepEqual(result, { status: 'partial', mark: label, pages: 2, markedPages: 1 });
  await assert.rejects(mark(bytes), { message: 'alreadyMarked' });
});

test('a disagreement between layers on one page is a conflict', async () => {
  const copy = await mark(await sample());
  const pdf = await PDFDocument.load(copy.bytes);
  const info = pdf.getPage(0).node.lookup(pieceInfo);
  const other = PDFHexString.fromText('other@example.org');
  info.lookup(PDFName.of('MTKA_MetkaID')).set(PDFName.of('Private'), other);
  const bytes = await pdf.save();
  assert.deepEqual(await inspect(bytes), { status: 'conflict', pages: 2, markedPages: 2 });
  await assert.rejects(mark(bytes), { message: 'alreadyMarked' });
});

test('a damaged private mark cannot be hidden by a readable content mark', async () => {
  const copy = await mark(await sample());
  const pdf = await PDFDocument.load(copy.bytes);
  const info = pdf.getPage(0).node.lookup(pieceInfo);
  info.lookup(PDFName.of('MTKA_MetkaID')).set(PDFName.of('Private'), PDFString.of('invalid'));
  const bytes = await pdf.save();
  await assert.rejects(inspect(bytes), { message: 'invalidMark' });
  await assert.rejects(mark(bytes), { message: 'invalidMark' });
});

test('merged pages from different copies never return a single mark', async () => {
  const source = await sample();
  const merged = await PDFDocument.create();
  for (let index = 0; index < 2; index++) {
    const copy = await mark(source, `reader${index}@example.org`);
    const [page] = await merged.copyPages(await PDFDocument.load(copy.bytes), [index]);
    merged.addPage(page);
  }
  const bytes = await merged.save();
  assert.deepEqual(await inspect(bytes), { status: 'conflict', pages: 2, markedPages: 2 });
  await assert.rejects(mark(bytes), { message: 'alreadyMarked' });
});

test('rejects non-PDF data and a PDF with no page tree', async () => {
  for (const input of ['not a PDF', '%PDF-1.7\ntruncated\n%%EOF']) {
    const bytes = new TextEncoder().encode(input);
    await assert.rejects(inspect(bytes));
    await assert.rejects(mark(bytes));
  }
});

test('refuses to rewrite a document containing a signature dictionary', async () => {
  const pdf = await PDFDocument.load(await sample());
  const signature = pdf.context.register(pdf.context.obj({
    Type: 'Sig', ByteRange: [0, 100, 120, 400], Contents: PDFString.of('example'),
  }));
  const field = pdf.context.register(pdf.context.obj({ FT: 'Sig', V: signature }));
  pdf.catalog.set(PDFName.of('AcroForm'), pdf.context.obj({ Fields: [field] }));
  const bytes = await pdf.save();
  assert.deepEqual(await inspect(bytes), { status: 'unmarked', pages: 2, markedPages: 0, signed: true });
  await assert.rejects(mark(bytes), { message: 'signed' });
});

test('refuses a damaged content mark even if the private layer is valid', async () => {
  const copy = await mark(await sample());
  const pdf = await PDFDocument.load(copy.bytes);
  const point = pdf.context.flateStream('/MTKA_MetkaID << /ID (broken) >> DP');
  pdf.getPage(1).node.set(contents, pdf.context.register(point));
  const bytes = await pdf.save();
  await assert.rejects(inspect(bytes), { message: 'invalidMark' });
  await assert.rejects(mark(bytes), { message: 'invalidMark' });
});

test('rejects unknown actions before parsing the input', async () => {
  await assert.rejects(processPDF({ action: 'constructor' }), { message: 'unknownAction' });
});

test('validates input at 100 MiB and rejects one byte more before parsing', async () => {
  const bytes = new Uint8Array(100 * 1024 * 1024 + 1);
  for (const process of [mark, inspect]) {
    await assert.rejects(process(bytes.subarray(0, -1)), { message: 'notPDF' });
    await assert.rejects(process(bytes), { message: 'tooLarge' });
  }
});

test('marks round-trip Unicode, PDF delimiters and the maximum length', async () => {
  const source = await sample();
  for (const text of ['Заказ № 77 (Рига) 🚀', ' ) >> DP /MTKA_MetkaID <>& % \\ ', 'x'.repeat(254)]) {
    const copy = await mark(source, text);
    const result = await inspect(copy.bytes);
    assert.deepEqual(result, { status: 'marked', mark: text.trim(), pages: 2, markedPages: 2 });
  }
});

test('rejects empty, multiline, invalid Unicode and oversized marks', async () => {
  const source = await sample();
  for (const text of ['', '   ', null, 'a\nb', 'a\0b', 'a\u202eb', '\ud800', 'a'.repeat(255)]) {
    await assert.rejects(mark(source, text), { message: 'invalidText' });
  }
  await assert.rejects(processPDF({ action: 'mark', bytes: source }), { message: 'invalidText' });
});

test('reads earlier ASCII IDs from either layer and refuses to overwrite them', async () => {
  const pdf = await PDFDocument.load(await sample());
  const id = '0123456789abcdef'.repeat(2);
  pdf.getPage(0).node.lookup(pieceInfo).set(PDFName.of('MTKA_MetkaID'), pdf.context.obj({
    Private: PDFString.of(id),
  }));
  const point = pdf.context.flateStream(`/MTKA_MetkaID << /ID (${id}) >> DP`);
  pdf.getPage(1).node.set(contents, pdf.context.register(point));
  const bytes = await pdf.save();
  assert.deepEqual(await inspect(bytes), { status: 'marked', mark: id, pages: 2, markedPages: 2 });
  await assert.rejects(mark(bytes), { message: 'alreadyMarked' });
});

async function withContent(content, pages = 1) {
  const pdf = await PDFDocument.create();
  const stream = pdf.context.register(pdf.context.stream(content));
  for (let i = 0; i < pages; i++) pdf.addPage().node.set(contents, stream);
  return pdf.save({ useObjectStreams: false });
}

const point = '/MTKA_MetkaID << /ID ' + PDFHexString.fromText('example-42') + ' >> DP';

test('examples in strings, comments, dictionaries and inline image data are not marks', async () => {
  const raw = ' EI ' + point;
  for (const stream of [
    '% ' + point + '\r\nq Q',
    'BT (nested (sample) \\( ' + point + ') Tj ET',
    '% See /MTKA_MetkaID in the documentation\n',
    '/Span << /ActualText (' + point + ') >> BDC EMC',
    'BI /W ' + raw.length + ' /H 1 /BPC 8 /CS /G ID ' + raw + ' EI',
    'BI /W 7 /H 1 /BPC 8 /CS /G /F /Fl ID ' + point + ' EI',
  ]) {
    const source = await withContent(stream);
    assert.equal((await inspect(source)).status, 'unmarked');
    assert.equal((await inspect((await mark(source)).bytes)).mark, label);
  }
});

test('only an unambiguous DP operator can contribute a mark', async () => {
  const source = await withContent('% ' + point + '\n' + point.replace('/ID', '% note\n/ID'));
  assert.equal((await inspect(source)).mark, 'example-42');
  const escaped = await withContent(point.replace('MTKA', '#4DTKA'));
  assert.equal((await inspect(escaped)).mark, 'example-42');
  for (const stream of [point.slice(0, -2), '(' + point, 'BI /F /Fl ID a EI ' + point + ' EI']) {
    await assert.rejects(inspect(await withContent(stream)), { message: 'invalidMark' });
  }
});

test('the processing limit counts code points and excludes invisible-only values', async () => {
  const source = await sample();
  for (const text of ['😀'.repeat(254), '👩‍💻', 'тест\u0301']) {
    assert.equal((await inspect((await mark(source, text)).bytes)).mark, text);
  }
  for (const text of ['😀'.repeat(255), '\u200b', '\u2060\u200d', '\u0301', '\u2800']) {
    await assert.rejects(mark(source, text), { message: 'invalidText' });
  }
});

test('a copy cannot exceed the decoded budget of its own reader', async () => {
  const max = 8 * 1024 * 1024;
  const full = await withContent(new Uint8Array(max).fill(32), 16);
  assert.equal((await inspect(full)).status, 'unmarked');
  await assert.rejects(mark(full), { message: 'tooComplex' });
  const narrow = await withContent(new Uint8Array(max - 128).fill(32), 16);
  await assert.rejects(mark(narrow), { message: 'tooComplex' });
  const near = await withContent(new Uint8Array(max - 256).fill(32), 16);
  const copy = await mark(near);
  assert.equal((await inspect(copy.bytes)).markedPages, 16);
});

test('marks inside nested pages remain readable and prevent double marking', async () => {
  let { bytes } = await mark(await sample());
  for (let depth = 1; depth <= 3; depth++) {
    bytes = await selectPages(bytes, [0, 1], true);
    assert.deepEqual(await inspect(bytes), { status: 'marked', mark: label, pages: 2, markedPages: 2 });
    await assert.rejects(mark(bytes), { message: 'alreadyMarked' });
  }
});

test('page order, missing pages and repetitions survive either layer alone', async () => {
  const { bytes } = await mark(await sample());
  for (const layer of [pieceInfo, contents]) {
    const pdf = await PDFDocument.load(bytes);
    for (const page of pdf.getPages()) page.node.delete(layer);
    const single = await pdf.save();
    for (const [indexes, expected] of [
      [[1], { identifiedPages: 1 }],
      [[1, 0], { reordered: true }],
      [[0, 0], { repeated: true, identifiedPages: 1 }],
    ]) {
      const result = await inspect(await selectPages(single, indexes));
      assert.equal(result.status, 'pagesChanged');
      assert.equal(result.mark, label);
      assert.equal(result.originalPages, 2);
      for (const [key, value] of Object.entries(expected)) assert.equal(result[key], value);
    }
  }
});

test('different copies with identical text never count as a single source', async () => {
  const input = await sample();
  const merged = await PDFDocument.create();
  for (const index of [0, 1]) {
    const source = await PDFDocument.load((await mark(input)).bytes);
    source.getPage(index).node.delete(index ? contents : pieceInfo);
    const [page] = await merged.copyPages(source, [index]);
    merged.addPage(page);
  }
  const bytes = await merged.save();
  assert.deepEqual(await inspect(bytes), { status: 'conflict', pages: 2, markedPages: 2 });
  await assert.rejects(mark(bytes), { message: 'alreadyMarked' });
});

test('verification rejects lost records or incorrect metadata in the serialized copy', async () => {
  const input = await sample();
  for (const change of [
    pdf => pdf.getPage(1).node.delete(pieceInfo),
    pdf => pdf.getPage(0).node.delete(contents),
    pdf => pdf.removePage(0),
    pdf => {
      const entry = pdf.getPage(1).node.lookup(pieceInfo).lookup(namespace);
      entry.set(PDFName.of('Page'), pdf.context.obj(1));
    },
  ]) {
    let loads = 0;
    const processor = createProcessor({
      ...pdfLib,
      PDFDocument: {
        async load(bytes, options) {
          const doc = await PDFDocument.load(bytes, options);
          if (++loads === 1) {
            const save = doc.save.bind(doc);
            doc.save = options => {
              change(doc);
              return save(options);
            };
          }
          return doc;
        },
      },
    });
    await assert.rejects(processor({ action: 'mark', bytes: input, mark: label }), { message: 'verificationFailed' });
    assert.equal(loads, 2);
  }
});

test('page records require consistent metadata and cannot silently downgrade', async () => {
  const { bytes } = await mark(await sample());
  const doc = await PDFDocument.load(bytes);
  const entries = doc.getPages().map(page => page.node.lookup(pieceInfo).lookup(namespace));
  const field = (entry, key) => entry.lookup(PDFName.of(key));
  assert.match(field(entries[0], 'Copy').asString(), /^\/[0-9A-F]{32}$/);
  assert.equal(field(entries[0], 'Copy'), field(entries[1], 'Copy'));
  for (const [index, entry] of entries.entries()) {
    assert.equal(field(entry, 'Page').asNumber(), index + 1);
    assert.equal(field(entry, 'Pages').asNumber(), 2);
  }
  entries[0].set(PDFName.of('Page'), doc.context.obj(2));
  assert.equal((await inspect(await doc.save())).status, 'conflict');
  entries[0].delete(PDFName.of('Copy'));
  await assert.rejects(inspect(await doc.save()), { message: 'invalidMark' });
});

test('an unused Form, a drawing command inside text and an image are not nested pages', async () => {
  const doc = await PDFDocument.create();
  const page = doc.addPage();
  const form = doc.context.register(doc.context.stream(point, {
    Type: 'XObject', Subtype: 'Form', BBox: [0, 0, 100, 100],
  }));
  const image = doc.context.register(doc.context.stream(point, { Type: 'XObject', Subtype: 'Image' }));
  page.node.set(PDFName.of('Resources'), doc.context.obj({ XObject: { Art: form, Photo: image } }));
  page.node.set(contents, doc.context.register(doc.context.stream('BT (/Art Do) Tj ET\n% /Art Do\n/Photo Do')));
  const input = await doc.save();
  assert.equal((await inspect(input)).status, 'unmarked');
  assert.equal((await inspect((await mark(input)).bytes)).mark, label);
  page.node.set(contents, doc.context.obj([
    doc.context.register(doc.context.stream('/#41rt ')),
    doc.context.register(doc.context.stream('Do')),
  ]));
  assert.equal((await inspect(await doc.save())).mark, 'example-42');
});

test('cyclic form references terminate without issuing a result', async () => {
  const doc = await PDFDocument.create();
  const page = doc.addPage();
  const form = doc.context.register(doc.context.stream('/Self Do', {
    Type: 'XObject', Subtype: 'Form', BBox: [0, 0, 100, 100],
  }));
  page.node.set(PDFName.of('Resources'), doc.context.obj({ XObject: { Self: form } }));
  page.node.set(contents, doc.context.register(doc.context.stream('/Self Do')));
  const bytes = await doc.save();
  await assert.rejects(inspect(bytes), { message: 'tooComplex' });
  await assert.rejects(mark(bytes), { message: 'tooComplex' });
});

test('a sheet with two embedded pages reports the original page count', async () => {
  const { bytes } = await mark(await sample());
  const doc = await PDFDocument.create();
  const page = doc.addPage([900, 600]);
  const [left, right] = await doc.embedPdf(bytes, [0, 1]);
  page.drawPage(left);
  page.drawPage(right, { x: 440 });
  const result = await inspect(await doc.save());
  assert.equal(result.status, 'pagesChanged');
  assert.equal(result.mark, label);
  assert.equal(result.combined, true);
  assert.equal(result.originalPages, 2);
  assert.equal(result.identifiedPages, 2);
  assert.equal(result.markedPages, 1);
});

test('older Unicode marks work in literal strings and inside an embedded page', async () => {
  const text = 'Заказ 123 — €';
  const encoded = PDFHexString.fromText(text);
  const literal = String.fromCharCode(...encoded.asBytes());
  const source = await withContent('/MTKA_MetkaID << /ID (' + literal + ') >> DP');
  const doc = await PDFDocument.load(source);
  doc.getPage(0).node.set(pieceInfo, doc.context.obj({
    MTKA_MetkaID: { Private: PDFString.of(literal) },
  }));
  const bytes = await doc.save();
  assert.equal((await inspect(bytes)).mark, text);
  assert.equal((await inspect(await selectPages(bytes, [0], true))).mark, text);
  await assert.rejects(mark(bytes), { message: 'alreadyMarked' });
});

test('direct and nested signature fields prevent marking even without a value', async () => {
  const signature = { FT: 'Sig', T: PDFString.of('Sign here') };
  for (const field of [signature, { Kids: [signature] }]) {
    const pdf = await PDFDocument.load(await sample());
    pdf.catalog.set(PDFName.of('AcroForm'), pdf.context.obj({ Fields: [field] }));
    const bytes = await pdf.save();
    assert.equal((await inspect(bytes)).signed, true);
    await assert.rejects(mark(bytes), { message: 'signed' });
  }
});

test('separate inline images on a page with an embedded form have independent ends', async () => {
  const doc = await PDFDocument.create();
  const [form] = await doc.embedPdf(await sample(), [0]);
  const page = doc.addPage();
  page.drawPage(form);
  const images = [
    'BI /W 1 /H 1 /BPC 8 /CS /RGB /D [0 1 0 1 0 1] ID abc EI',
    'BI /W 1 /H 1 /BPC 8 /CS /RGB /F [/AHx] /DP [<< >>] ID FF0000> EI',
    'BI /W 1 /H 1 /BPC 8 /CS /RGB /F /AHx ID FF0000> EI',
    'BI /W 1 /H 1 /BPC 8 /CS /RGB /F /A85 ID !!!!~> EI',
  ];
  page.node.addContentStream(doc.context.register(doc.context.stream(images.join('\n'))));
  const bytes = await doc.save();
  assert.equal((await inspect(bytes)).status, 'unmarked');
  assert.equal((await inspect((await mark(bytes)).bytes)).mark, label);
});

test('malformed inline image parameters stop inspection and marking', async () => {
  for (const fields of ['/D [0 1 >>', '/DP << /Columns 1', '/W']) {
    const bytes = await withContent('BI ' + fields + ' ID abc EI ' + point);
    await assert.rejects(inspect(bytes), { message: 'invalidMark' });
    await assert.rejects(mark(bytes), { message: 'invalidMark' });
  }
});
