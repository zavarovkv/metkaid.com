'use strict';

const workspace = (() => {
  const name = 'metkaid-workspace';
  const pendingKey = name + '-pending';
  const writer = crypto.randomUUID();
  let db;
  let revision = 0;
  let epoch = 0;
  let channel;
  let pending;

  function empty() {
    return { file: null, draft: '', result: null };
  }

  // The tabbed UI had two slots. Prefer the active PDF, falling back to the
  // other slot when the selected tab was empty. Move only one payload.
  function upgrade(store, version) {
    const legacy = version === 1;
    const draft = legacy && store.get('draft');
    const resultKey = legacy && store.getKey('result');
    const mark = store.getKey('mark');
    const inspect = store.getKey('inspect');
    store.get(legacy ? 'mode' : 'state').onsuccess = event => {
      const old = event.target.result;
      const active = legacy ? old : old?.mode;
      const slot = active === 'inspect' && inspect.result ? 'inspect' : mark.result || inspect.result;
      const state = { ...empty(), revision: old?.revision || 0, epoch: old?.epoch || 0 };
      if (!slot) {
        store.clear();
        store.put(state, 'state');
        return;
      }
      store.get(slot).onsuccess = event => {
        const payload = event.target.result;
        const metadata = legacy ? payload : old.files[slot];
        const id = legacy ? crypto.randomUUID() : metadata.id;
        if (!legacy && payload.id !== id) return store.transaction.abort();
        state.file = { id, name: metadata.name, size: payload.bytes.length };
        if (slot === 'mark') state.draft = (legacy ? draft.result : old.text) || '';
        const result = old?.result;
        const expected = result?.status === 'created' ? 'mark' : 'inspect';
        if (slot === expected && result?.mode === slot && matches(result, state.file) && result.status !== 'unmarked') {
          const { mode, ...bound } = result;
          state.result = bound;
        } else {
          state.needsCheck = true;
          state.pendingReview = legacy ? Boolean(resultKey.result) : Boolean(old.pendingReview || result?.copy);
        }
        if (!state.result?.copy) store.delete('copy');
        for (const key of ['mark', 'inspect', 'mode', 'draft', 'result']) store.delete(key);
        store.put({ id, bytes: payload.bytes }, 'source');
        store.put(state, 'state');
      };
    };
  }

  function open() {
    return new Promise((resolve, reject) => {
      const request = indexedDB.open(name, 3);
      request.onupgradeneeded = event => {
        if (event.oldVersion === 0) request.result.createObjectStore('workspace');
        else upgrade(request.transaction.objectStore('workspace'), event.oldVersion);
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
    if (!edit || edit.epoch !== epoch) return saved;
    if (edit.revision !== revision && edit.writer !== saved.writer) return saved;
    if (edit.reset) {
      const state = empty();
      await save(state, 'reset');
      return state;
    }
    if (!saved.file || saved.result || edit.source !== saved.file.id || typeof edit.draft !== 'string') return saved;
    saved.draft = edit.draft;
    await save(saved, 'draft');
    return saved;
  }

  function matches(result, file) {
    if (!file?.id || !result.id || result.source !== file.id) return false;
    if (result.status === 'created') return result.copy?.id === result.id;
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
    if (saved.result && !matches(saved.result, saved.file)) {
      return { ...saved, result: null, needsCheck: true, pendingReview: true };
    }
    return recover(saved);
  }

  // Only materialize the selected source or the copy that was requested.
  async function bytes(slot, file) {
    // The worker takes ownership of its input. Keep an in-memory original intact.
    if (file.bytes) return slot === 'source' ? file.bytes.slice() : file.bytes;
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
    const { file, draft, result } = state;
    const copy = result?.copy;
    const snapshot = {
      file: metadata(file), draft, writer,
      result: result && { ...result, copy: metadata(copy) },
    };

    // The revision check and the write share a transaction. A draft can never
    // attach an old result to a new source, even with two simultaneous tabs.
    return new Promise((resolve, reject) => {
      const tx = db.transaction('workspace', 'readwrite');
      const expectedEpoch = epoch;
      const edit = change === 'reset' ? { reset: true } :
        change === 'draft' ? { source: file.id, draft } : null;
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
          const previous = event.target.result || { revision: 0, epoch: 0 };
          if (previous.epoch !== expectedEpoch) throw new Error('changed');
          // A stale tab must not clear a newer file.
          if (previous.revision !== revision && change !== 'select') throw new Error('changed');
          snapshot.epoch = previous.epoch;
          snapshot.revision = previous.revision + 1;
          if (change === 'reset') {
            store.clear();
            snapshot.epoch++;
          } else {
            if (result && !matches(result, file)) throw new Error('changed');
            writePayload(store, 'source', previous.file, file);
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
