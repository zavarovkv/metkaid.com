'use strict';

const pdfLimits = Object.freeze({ bytes: 100 * 1024 * 1024, markLength: 254 });

function markLength(value) {
  let length = 0;
  for (const character of value.trim()) length++;
  return length;
}

function markIssue(value) {
  if (typeof value !== 'string') return 'invalidText';
  const text = value.trim();
  if (!text) return 'missingText';
  if (markLength(text) > pdfLimits.markLength) return 'tooLong';
  if (!/[^\s\u2800\p{Default_Ignorable_Code_Point}\p{M}\p{Cf}]/u.test(text)) return 'invisible';
  // Keep the mark on one line and reject unpaired surrogates and direction overrides.
  if (/[\u0000-\u001f\u007f-\u009f\u2028-\u202e\u2066-\u2069\ud800-\udfff]/u.test(text)) return 'invalidText';
}

function pdfFileIssue(bytes) {
  if (bytes.length > pdfLimits.bytes) return 'tooLarge';
  const decoder = new TextDecoder('latin1');
  if (!/%PDF-\d\.\d/.test(decoder.decode(bytes.subarray(0, 1024)))) return 'notPDF';
  if (!decoder.decode(bytes.subarray(-4096)).includes('%%EOF')) return 'damaged';
}

function createPDFProcessor({
  PDFDocument, PDFArray, PDFDict, PDFName, PDFString, PDFHexString,
  PDFRawStream, decodePDFRawStream, EncryptedPDFError,
}) {
  const name = key => PDFName.of(key);
  const namespace = 'MTKA_MetkaID';
  const encodedName = new RegExp('/' + Array.from(namespace, ch =>
    '(?:' + ch + '|#' + ch.charCodeAt(0).toString(16) + ')').join(''), 'i');
  const maxStream = 8 * 1024 * 1024;
  const maxDecoded = 128 * 1024 * 1024;
  // Two BOM bytes, up to four bytes per code point, up to four characters
  // per byte when a writer uses octal escapes in a PDF literal string.
  const maxLiteral = 4 * (2 + 4 * pdfLimits.markLength);
  const recordKeys = ['V', 'Copy', 'Page', 'Pages'];
  const decoder = new TextDecoder('latin1');

  class FileError extends Error {}

  async function load(bytes) {
    const issue = pdfFileIssue(bytes);
    if (issue) throw new FileError(issue);
    const doc = await PDFDocument.load(bytes, { updateMetadata: false, throwOnInvalidObject: true });
    if (!doc.getPageCount()) throw new FileError('empty');
    return doc;
  }

  function signature(object) {
    return object instanceof PDFDict && (
      object.lookup(name('Type')) === name('Sig') ||
      object.lookup(name('FT')) === name('Sig') ||
      (object.has(name('ByteRange')) && object.has(name('Contents')))
    );
  }

  function signed(doc) {
    if (doc.catalog.has(name('Perms'))) return true;
    if (doc.context.enumerateIndirectObjects().some(([, object]) => signature(object))) return true;

    // Inline fields and their children are absent from the indirect object table.
    const form = doc.catalog.lookupMaybe(name('AcroForm'), PDFDict);
    const fields = form?.lookupMaybe(name('Fields'), PDFArray);
    const pending = fields ? [fields] : [];
    const seen = new Set();
    while (pending.length) {
      const list = pending.pop();
      if (seen.has(list)) continue;
      seen.add(list);
      for (const ref of list.asArray()) {
        const field = doc.context.lookup(ref, PDFDict);
        if (signature(field)) return true;
        const kids = field.lookupMaybe(name('Kids'), PDFArray);
        if (kids) pending.push(kids);
      }
    }
    return false;
  }

  function streams(page) {
    const contents = page.node.Contents();
    if (!contents) return [];
    if (contents instanceof PDFArray) return contents.asArray().map(item => page.doc.context.lookup(item));
    return [contents];
  }

  function readMark(value) {
    if (!value) throw new FileError('invalidMark');
    // Some writers serialize the same UTF-16 bytes as a literal string.
    if (value instanceof PDFString) {
      if (value.asString().length > maxLiteral) throw new FileError('invalidMark');
      const bytes = value.asBytes();
      if (bytes[0] === 0xfe && bytes[1] === 0xff) {
        value = PDFHexString.of(Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join(''));
      }
    }
    if (value instanceof PDFHexString) {
      const hex = value.asString().replace(/\s/g, '').toUpperCase();
      // One Unicode code point takes up to two UTF-16 units, plus the BOM.
      if (hex.length > 8 * pdfLimits.markLength + 4) throw new FileError('invalidMark');
      value = PDFHexString.of(hex);
      if (hex.startsWith('FEFF')) {
        const text = value.decodeText();
        if (!markIssue(text) && text.trim() === text && PDFHexString.fromText(text).asString() === hex) return text;
        throw new FileError('invalidMark');
      }
      if (!/^[0-9A-F]{64}$/.test(hex)) throw new FileError('invalidMark');
    }
    // Older copies contain a 32-character ASCII ID, either literal or hex encoded.
    const id = value.decodeText();
    if (!/^[a-f0-9]{32}$/.test(id)) throw new FileError('invalidMark');
    return id;
  }

  // Both layers use the same fields. An incomplete new record must never
  // fall back to the text-only format used by earlier copies.
  function record(mark, fields) {
    if (!recordKeys.some(key => Object.hasOwn(fields, key))) return { mark };
    const { V, Copy, Page, Pages } = fields;
    const id = /^\/([a-f0-9]{32})$/i.exec(Copy);
    const page = Number(Page);
    const total = Number(Pages);
    if (V !== '2' || !id || !/^\d+$/.test(Page) || !/^\d+$/.test(Pages) ||
        !Number.isSafeInteger(page) || !Number.isSafeInteger(total) || page < 1 || page > total) {
      throw new FileError('invalidMark');
    }
    return { mark, id: id[1].toUpperCase(), page, total };
  }

  function privateRecord(dict) {
    const info = dict.lookupMaybe(name('PieceInfo'), PDFDict);
    const entry = info?.lookupMaybe(name(namespace), PDFDict);
    if (!entry) return;
    const value = entry.lookupMaybe(name('Private'), PDFString, PDFHexString);
    const fields = {};
    for (const key of recordKeys) {
      if (!entry.has(name(key))) continue;
      const field = entry.lookup(name(key));
      if (key === 'Copy' ? !(field instanceof PDFName) : typeof field?.asNumber !== 'function') {
        throw new FileError('invalidMark');
      }
      fields[key] = String(field);
    }
    return record(readMark(value), fields);
  }

  function pointRecord(next) {
    if (next() !== '<<') throw new FileError('invalidMark');
    const fields = {};
    for (let key = next(); key !== '>>'; key = next()) {
      if (!key?.startsWith('/')) throw new FileError('invalidMark');
      const field = key.slice(1);
      if ((field !== 'ID' && !recordKeys.includes(field)) || Object.hasOwn(fields, field)) {
        throw new FileError('invalidMark');
      }
      fields[field] = next(field === 'ID');
    }
    if (next() !== 'DP') throw new FileError('invalidMark');
    const value = fields.ID;
    if (value?.startsWith('(') && value.endsWith(')')) return record(readMark(PDFString.of(value.slice(1, -1))), fields);
    if (/^<[a-fA-F0-9\s]+>$/.test(value)) return record(readMark(PDFHexString.of(value.slice(1, -1))), fields);
    throw new FileError('invalidMark');
  }

  // Tokenization owns byte offsets. The operator scanner never reads image bytes.
  function contentTokens(data, source) {
    let pos = 0;
    const space = /[\0\t\n\f\r ]/;
    const boundary = /[\0\t\n\f\r ()<>[\]{}\/%]/;
    const invalid = () => { throw new FileError('invalidMark'); };

    function next(raw = false) {
      while (pos < source.length) {
        if (space.test(source[pos])) pos++;
        else if (source[pos] === '%') {
          while (pos < source.length && !/[\r\n]/.test(source[pos])) pos++;
        } else break;
      }
      if (pos >= source.length) return null;
      const start = pos;
      const first = source[pos++];
      if (first === '(') {
        let depth = 1;
        while (pos < source.length && depth) {
          const ch = source[pos++];
          if (ch === '\\') pos++;
          else if (ch === '(') depth++;
          else if (ch === ')') depth--;
        }
        if (depth) invalid();
        if (raw) {
          // A Latin-1 TextDecoder may map bytes 0x80–0x9F to other characters.
          // Use the original bytes for a literal mark.
          if (pos - start > maxLiteral + 2) invalid();
          return String.fromCharCode(...data.subarray(start, pos));
        }
      } else if ((first === '<' || first === '>') && source[pos] === first) {
        pos++;
      } else if (first === '<') {
        pos = source.indexOf('>', pos) + 1;
        if (!pos) invalid();
      } else if (first === '/' || !boundary.test(first)) {
        while (pos < source.length && !boundary.test(source[pos])) pos++;
      }
      const token = source.slice(start, pos);
      if (first !== '/') return token;
      return token.replace(/#([\da-f]{2})/gi, (_, hex) => String.fromCharCode(parseInt(hex, 16)));
    }

    // Consume a complete operand so nested values cannot become operators or image keys.
    function nextObject(filter = false) {
      const token = next();
      if (token === ']' || token === '>>') invalid();
      if (token !== '[' && token !== '<<') return token;

      const closing = [token === '[' ? ']' : '>>'];
      let first;
      while (closing.length) {
        const part = next();
        if (part === null) invalid();
        first ??= part;
        if (part === '[' || part === '<<') closing.push(part === '[' ? ']' : '>>');
        else if ((part === ']' || part === '>>') && closing.pop() !== part) invalid();
      }
      // The first decoder determines the end marker of the encoded bytes.
      return filter && token === '[' ? first : token;
    }

    function skipImage() {
      const fields = new Map();
      for (let key = next(); key !== 'ID'; key = next()) {
        if (!key?.startsWith('/')) invalid();
        const value = nextObject(key === '/F' || key === '/Filter');
        if (value === null || value === 'ID') invalid();
        fields.set(key, value);
      }
      if (!space.test(source[pos])) invalid();
      pos += source.startsWith('\r\n', pos) ? 2 : 1;
      const field = (short, full) => fields.get(short) ?? fields.get(full);
      const color = field('/CS', '/ColorSpace');
      const mask = field('/IM', '/ImageMask') === 'true';
      const components = mask ? 1 : {
        '/G': 1, '/DeviceGray': 1, '/RGB': 3, '/DeviceRGB': 3, '/CMYK': 4, '/DeviceCMYK': 4,
      }[color];
      const bits = mask ? 1 : Number(field('/BPC', '/BitsPerComponent'));
      const width = Number(field('/W', '/Width'));
      const height = Number(field('/H', '/Height'));
      const size = Math.ceil(width * components * bits / 8) * height;
      const filter = field('/F', '/Filter');
      if (!filter && Number.isSafeInteger(size) && size > 0) {
        pos += size;
        if (next() !== 'EI') invalid();
        return;
      }
      // These filters have explicit end markers. A later EI belongs to another image.
      const marker = { '/AHx': '>', '/ASCIIHexDecode': '>', '/A85': '~>', '/ASCII85Decode': '~>' }[filter];
      if (marker) {
        const end = source.indexOf(marker, pos);
        if (end < 0) invalid();
        pos = end + marker.length;
        if (next() !== 'EI') invalid();
        return;
      }
      // An encoded inline image can contain apparent EI operators. Only use
      // an unambiguous end boundary when the encoded length is unknown.
      const end = /[\0\t\n\f\r ]EI(?=[\0\t\n\f\r ]|$)/g;
      end.lastIndex = pos;
      if (!end.exec(source)) invalid();
      pos = end.lastIndex;
      if (end.exec(source)) invalid();
    }

    return { next, nextObject, skipImage };
  }

  // Only top-level DP and Do operators matter. Text, comments, dictionaries
  // and image bytes may contain identical sequences with unrelated meanings.
  function scanContent(data, source, onPoint, onForm, operand) {
    const { next, nextObject, skipImage } = contentTokens(data, source);
    for (let token = nextObject(); token !== null; token = nextObject()) {
      if (token === 'BI') skipImage();
      else if (token === '/' + namespace) {
        onPoint(pointRecord(next));
        operand = null;
        continue;
      } else if (token === 'Do' && operand) onForm(operand);
      operand = token.startsWith('/') ? token : null;
    }
    return operand;
  }

  function scanBudget() {
    return { left: maxDecoded, objects: 100000, forms: new WeakMap() };
  }

  // A resource dictionary may also list unused artwork. Only descend into
  // Form XObjects invoked with Do, and never interpret image data as content.
  function formsFor(resources, budget) {
    const objects = resources?.lookupMaybe(name('XObject'), PDFDict);
    if (!objects) return;
    if (budget.forms.has(objects)) return budget.forms.get(objects);
    const forms = new Map();
    for (const [key, ref] of objects.entries()) {
      if (--budget.objects < 0) throw new FileError('tooComplex');
      const object = objects.context.lookup(ref);
      if (object instanceof PDFRawStream && object.dict.lookup(name('Subtype')) === name('Form')) {
        forms.set('/' + key.decodeText(), object);
      }
    }
    budget.forms.set(objects, forms);
    return forms;
  }

  function readPage(page, budget, visit) {
    const info = privateRecord(page.node);
    if (info) visit(info, 'private');
    const active = new Set();
    const seen = new Map();

    function scan(stream, forms, depth, operand) {
      if (!(stream instanceof PDFRawStream)) throw new FileError('damaged');
      if (depth > 32 || --budget.objects < 0) throw new FileError('tooComplex');
      const limit = Math.min(maxStream, budget.left);
      const data = decodePDFRawStream(stream).getBytes(limit + 1);
      if (data.length > limit) throw new FileError('tooComplex');
      budget.left -= data.length;
      const source = decoder.decode(data);
      if (!forms?.size && !encodedName.test(source)) return;

      function onForm(key) {
        const form = forms?.get(key);
        if (!form) return;
        if (active.has(form)) throw new FileError('tooComplex');
        const resources = form.dict.lookupMaybe(name('Resources'), PDFDict);
        const nested = resources ? formsFor(resources, budget) : forms;
        if (seen.has(form) && seen.get(form) === nested) return;
        seen.set(form, nested);
        active.add(form);
        const entry = privateRecord(form.dict);
        if (entry) visit(entry, 'nested');
        scan(form, nested, depth + 1);
        active.delete(form);
      }

      return scanContent(data, source, value => visit(value, depth ? 'nested' : 'point'), onForm, operand);
    }

    const forms = formsFor(page.node.Resources(), budget);
    let operand;
    for (const stream of streams(page)) operand = scan(stream, forms, 0, operand);
  }

  function sameCopy(a, b) {
    return a.mark === b.mark && a.id === b.id && a.total === b.total;
  }

  function inspect(doc, budget = scanBudget()) {
    const pages = doc.getPageCount();
    const numbers = new Set();
    let first;
    let markedPages = 0;
    let conflict = false;
    let previous = 0;
    let reordered = false;
    let repeated = false;
    let combined = false;

    for (const page of doc.getPages()) {
      const current = new Set();
      let direct;
      readPage(page, budget, (value, layer) => {
        first ??= value;
        if (!sameCopy(value, first)) conflict = true;
        if (layer !== 'nested') {
          if (direct && direct.page !== value.page) conflict = true;
          direct = value;
        }
        // Count each source page once even if both records survived.
        current.add(value.page);
      });
      if (!current.size) continue;
      markedPages++;
      if (current.size > 1) combined = true;
      for (const number of current) {
        if (!number) continue;
        if (numbers.has(number)) {
          repeated = true;
          continue;
        }
        if (number < previous) reordered = true;
        numbers.add(number);
        previous = number;
      }
    }

    if (!first) return { status: 'unmarked', pages, markedPages };
    if (conflict) return { status: 'conflict', pages, markedPages };
    const { mark, total } = first;
    const partial = markedPages < pages;
    if (total && (pages !== total || reordered || repeated || combined)) {
      return {
        status: partial ? 'partial' : 'pagesChanged', mark, pages, markedPages,
        originalPages: total, identifiedPages: numbers.size, reordered, repeated, combined,
      };
    }
    return { status: partial ? 'partial' : 'marked', mark, pages, markedPages };
  }

  function markPage(page, fields, encoded, date, budget) {
    const { context } = page.doc;
    const info = page.node.lookupMaybe(name('PieceInfo'), PDFDict)?.clone() || context.obj({});
    info.set(name(namespace), context.obj({ LastModified: date, Private: encoded, ...fields }));
    page.node.set(name('PieceInfo'), info);
    page.node.set(name('LastModified'), date);

    // All tokens are ASCII, including the hex-encoded user text. Reserve the
    // decoded size of this page's point before writing a separate stream.
    const point = '\n/' + namespace + ' ' + context.obj({ ID: encoded, ...fields }) + ' DP\n';
    budget.left -= point.length;
    if (budget.left < 0 || --budget.objects < 0) throw new FileError('tooComplex');
    const previous = page.node.Contents();
    const items = previous instanceof PDFArray ? previous.clone() : context.obj([]);
    if (previous instanceof PDFRawStream) items.push(page.node.get(name('Contents')));
    items.push(context.register(context.flateStream(point)));
    page.node.set(name('Contents'), items);
  }

  async function createCopy(doc, mark) {
    if (signed(doc)) throw new FileError('signed');
    const budget = scanBudget();
    const { status, pages } = inspect(doc, budget);
    if (status !== 'unmarked') throw new FileError('alreadyMarked');
    const encoded = PDFHexString.fromText(mark);
    const date = PDFString.fromDate(new Date());
    const id = crypto.randomUUID().replaceAll('-', '').toUpperCase();
    // A name survives writers that switch binary strings between hex and literal notation.
    const copy = name(id);
    for (const [index, page] of doc.getPages().entries()) {
      markPage(page, { V: 2, Copy: copy, Page: index + 1, Pages: pages }, encoded, date, budget);
    }
    const bytes = await doc.save({
      updateFieldAppearances: false, addDefaultPage: false, useObjectStreams: false,
    });
    if (bytes.length > pdfLimits.bytes) throw new FileError('outputTooLarge');
    return { bytes, mark, id, total: pages };
  }

  // Verify the exact serialized download. Ordinary inspection can recover
  // from one lost record, but a newly issued copy must contain both.
  async function verifyCopy(copy) {
    try {
      const doc = await load(copy.bytes);
      if (doc.getPageCount() !== copy.total) return false;
      const budget = scanBudget();
      for (const [index, page] of doc.getPages().entries()) {
        const required = new Set(['private', 'point']);
        readPage(page, budget, (value, layer) => {
          if (!sameCopy(value, copy) || value.page !== index + 1 || !required.delete(layer)) {
            throw new FileError('verificationFailed');
          }
        });
        if (required.size) return false;
      }
      return true;
    } catch {
      return false;
    }
  }

  return async function processPDF({ action, bytes, mark }) {
    try {
      if (action === 'inspect') {
        const doc = await load(bytes);
        const result = inspect(doc);
        if (result.status === 'unmarked' && signed(doc)) result.signed = true;
        return result;
      }
      if (action !== 'mark') throw new FileError('unknownAction');
      if (markIssue(mark)) throw new FileError('invalidText');
      const copy = await createCopy(await load(bytes), mark.trim());
      if (!await verifyCopy(copy)) throw new FileError('verificationFailed');
      return { status: 'created', mark: copy.mark, pages: copy.total, bytes: copy.bytes };
    } catch (error) {
      if (error instanceof FileError) throw error;
      if (error instanceof EncryptedPDFError) throw new FileError('encrypted');
      throw new FileError('damaged', { cause: error });
    }
  };
}
