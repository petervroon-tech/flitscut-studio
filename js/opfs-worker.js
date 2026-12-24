/* OPFS SyncAccessHandle Worker — schrijft export-chunks direct naar iPad/desktop schijfruimte zonder RAM op te vullen */
let fh = null;
let access = null;

self.onmessage = async (e) => {
  const { id, cmd, name, data, position } = e.data;
  try {
    if (cmd === 'open') {
      const root = await navigator.storage.getDirectory();
      try { await root.removeEntry(name); } catch (_) {}
      fh = await root.getFileHandle(name, { create: true });
      if (typeof fh.createSyncAccessHandle !== 'function') {
        throw new Error('createSyncAccessHandle niet ondersteund');
      }
      access = await fh.createSyncAccessHandle();
      access.truncate(0);
      self.postMessage({ id, ok: true });
    } else if (cmd === 'write') {
      const buf = new Uint8Array(data);
      access.write(buf, { at: position });
      self.postMessage({ id, ok: true });
    } else if (cmd === 'close') {
      if (access) {
        access.flush();
        access.close();
        access = null;
      }
      self.postMessage({ id, ok: true });
    } else if (cmd === 'remove') {
      if (access) { try { access.close(); } catch (_) {} access = null; }
      const root = await navigator.storage.getDirectory();
      try { await root.removeEntry(name); } catch (_) {}
      self.postMessage({ id, ok: true });
    }
  } catch (err) {
    self.postMessage({ id, ok: false, error: err ? err.message : 'OPFS fout' });
  }
};
