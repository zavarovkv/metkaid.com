'use strict';

const workspace = (() => {
  const name = 'metkaid-workspace';
  const pendingKey = name + '-pending';
  const writer = crypto.randomUUID();
  const modes = ['mark', 'inspect'];
  let db;
  let revision = 0;
  let epoch = 0;
  let channel;
  let pending;

  function empty() {
    return { mode: 'mark', files: { mark: null, inspect: null }, text: '', result: null };
  }

  // Version 1 had no way to prove which source a saved result belonged to.
  // Keep the sources and draft, but never offer an unbound download.
  function upgrade(store) {
    const state = empty();
    for (const mode of modes) {
      store.get(mode).onsuccess = event => {
        const file = event.target.result;
        if (!file?.bytes) return;
        const id = crypto.randomUUID();
        const issue = pdfFileIssue(file.bytes);
        state.files[mode] = { id, name: file.name, size: file.bytes.length, issue };
        store.put({ id, bytes: file.bytes }, mode);
      };
    }
    store.get('mode').onsuccess = event => {
      if (event.target.result === 'inspect') state.mode = 'inspect';
    };
    store.get('draft').onsuccess = event => {
      state.text = event.target.result || '';
    };
    store.getKey('result').onsuccess = event => {
      state.pendingReview = Boolean(event.target.result);
      for (const key of ['mode', 'draft', 'result']) store.delete(key);
      store.put({ ...state, revision: 1, epoch: 0 }, 'state');
    };
  }

  function open() {
    return new Promise((resolve, reject) => {
      const request = indexedDB.open(name, 2);
      request.onupgradeneeded = event => {
        if (event.oldVersion === 0) request.result.createObjectStore('workspace');
        else upgrade(request.transaction.objectStore('workspace'));
      };
      request.onerror = () => reject(request.error);
      request.onblocked = () => reject(new Error('storageError'));
      request.onsuccess = () => resolve(request.result);
    });
  }

  function read(key) {
    return new Promise((resolve, reject) => {
      const request = db.transaction('workspace').objectStore('workspace').get(key);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  }

  function listen(onClear) {
    function receive(nextEpoch) {
      if (nextEpoch <= epoch) return;
      epoch = nextEpoch;
      pending = null;
      onClear();
    }
    if (typeof BroadcastChannel === 'function') {
      channel = new BroadcastChannel(name);
      channel.onmessage = event => receive(event.data);
    }
    window.addEventListener('storage', event => {
      if (event.key === name) receive(Number(event.newValue));
    });
    window.addEventListener('pageshow', async event => {
      if (event.persisted) receive((await read('state').catch(() => null))?.epoch || 0);
    });
    // Reload can interrupt the asynchronous revision check. Preserve only
    // unfinished edits in this tab, never document bytes or download URLs.
    window.addEventListener('pagehide', event => {
      if (event.persisted || !pending) return;
      try {
        sessionStorage.setItem(pendingKey, JSON.stringify({ ...pending, revision, epoch, writer }));
      } catch {}
    });
  }

  async function recover(saved) {
    let edit;
    try {
      edit = JSON.parse(sessionStorage.getItem(pendingKey));
      sessionStorage.removeItem(pendingKey);
    } catch {}
    if (!edit || edit.epoch !== epoch || !modes.includes(edit.mode) || typeof edit.text !== 'string') return saved;
    if (edit.revision !== revision && edit.writer !== saved.writer) return saved;
    const state = empty();
    if (!edit.reset) {
      for (const mode of modes) {
        if (!edit[mode]) continue;
        if (saved.files[mode]?.id !== edit[mode]) return saved;
        state.files[mode] = saved.files[mode];
      }
      state.mode = edit.mode;
      state.text = edit.text;
    }
    await save(state, edit.reset ? 'reset' : 'all');
    return state;
  }

  function matches(result, mode, file) {
    if (!file?.id || !result.id || result.mode !== mode || result.source !== file.id) return false;
    if (mode === 'mark') return result.status === 'created' && result.copy?.id === result.id;
    return !result.copy && ['marked', 'partial', 'pagesChanged', 'conflict', 'unmarked'].includes(result.status);
  }

  async function restore(onClear) {
    if (!db) {
      db = await open();
      db.onversionchange = () => db.close();
      listen(onClear);
    }
    const saved = await read('state') || { ...empty(), revision: 0, epoch: 0 };
    revision = saved.revision;
    epoch = saved.epoch;
    const { mode, files, text, result } = saved;
    if (result && !matches(result, mode, files[mode])) {
      return { mode, files, text, result: null, pendingReview: true };
    }
    return recover(saved);
  }

  // Only materialize the selected source or the copy that was requested.
  async function bytes(slot, file) {
    if (file.bytes) return file.bytes;
    const payload = await read(slot);
    if (!payload || payload.id !== file.id) throw new Error('changed');
    return payload.bytes;
  }

  function metadata(file) {
    if (!file) return null;
    const { bytes, ...info } = file;
    return info;
  }

  function writePayload(store, slot, before, after) {
    if (before?.id === after?.id) return;
    if (!after) {
      store.delete(slot);
      return;
    }
    if (!after.bytes) throw new Error('changed');
    store.put({ id: after.id, bytes: after.bytes }, slot);
  }

  function save(state, change) {
    const { mode, text, result } = state;
    const files = { ...state.files };
    const copy = result?.copy;
    const snapshot = {
      mode, text, writer,
      files: { mark: metadata(files.mark), inspect: metadata(files.inspect) },
      result: result && { ...result, copy: metadata(copy) },
    };

    // The revision check and the write share a transaction. A draft can never
    // attach an old result to a new source, even with two simultaneous tabs.
    return new Promise((resolve, reject) => {
      const tx = db.transaction('workspace', 'readwrite');
      const expectedEpoch = epoch;
      const edit = result ? null : {
        mode, text, mark: files.mark?.id, inspect: files.inspect?.id, reset: change === 'reset',
      };
      pending = edit;
      const store = tx.objectStore('workspace');
      let failure;
      tx.onabort = () => {
        if (pending === edit) pending = null;
        reject(failure || tx.error);
      };
      tx.oncomplete = () => {
        if (pending === edit) pending = null;
        revision = snapshot.revision;
        epoch = snapshot.epoch;
        if (change === 'reset') {
          channel?.postMessage(epoch);
          try { localStorage.setItem(name, String(epoch)); } catch {}
        }
        resolve();
      };
      store.get('state').onsuccess = event => {
        try {
          const previous = event.target.result || { revision: 0, epoch: 0, files: {} };
          snapshot.epoch = previous.epoch;
          snapshot.revision = previous.revision + 1;
          if (change === 'reset') {
            store.clear();
            snapshot.epoch++;
          } else {
            if (previous.epoch !== expectedEpoch) throw new Error('changed');
            if (previous.revision !== revision) {
              // Selecting a fresh PDF is an explicit replacement. Preserve the
              // other mode from the current transaction, never a stale snapshot.
              if (change !== 'select') throw new Error('changed');
              const other = mode === 'mark' ? 'inspect' : 'mark';
              files[other] = previous.files[other];
              state.files[other] = files[other];
              snapshot.files[other] = files[other];
            }
            if (result && !matches(result, mode, files[mode])) throw new Error('changed');
            for (const slot of modes) writePayload(store, slot, previous.files[slot], files[slot]);
            writePayload(store, 'copy', previous.result?.copy, copy);
          }
          store.put(snapshot, 'state');
          tx.commit?.();
        } catch (error) {
          failure = error;
          tx.abort();
        }
      };
    });
  }

  return { empty, restore, save, bytes };
})();
