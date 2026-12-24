/**
 * Opent een tijdelijk exportbestand op de schijfruimte van de browser (OPFS).
 * Claimt persistente opslagruimte indien mogelijk, zodat lange 1080p/4K exports
 * niet in het RAM-geheugen hoeven te blijven staan.
 */
window.VC=window.VC||{}; VC.openDiskExportStream=async function(workerUrl, filename = 'export_tmp.mp4') {
  if (!navigator.storage || typeof navigator.storage.getDirectory !== 'function' || typeof Worker === 'undefined') {
    return null;
  }
  try {
    if (navigator.storage.persist) await navigator.storage.persist().catch(() => false);
    const est = navigator.storage.estimate ? await navigator.storage.estimate().catch(() => null) : null;
    if (est && est.quota && est.usage != null && (est.quota - est.usage) < 60 * 1024 * 1024) {
      return null; // te weinig vrije browser-opslagruimte
    }

    const tempName = `vc_tmp_${Date.now()}.mp4`;
    const worker = new Worker(workerUrl);
    let seq = 0;
    const call = (msg, transfer) => new Promise((resolve, reject) => {
      const id = ++seq;
      const onMsg = (ev) => {
        if (!ev.data || ev.data.id !== id) return;
        worker.removeEventListener('message', onMsg);
        if (ev.data.ok) resolve(ev.data);
        else reject(new Error(ev.data.error || 'OPFS fout'));
      };
      worker.addEventListener('message', onMsg);
      worker.postMessage(Object.assign({ id }, msg), transfer || []);
    });

    await call({ cmd: 'open', name: tempName });
    const root = await navigator.storage.getDirectory();
    const fh = await root.getFileHandle(tempName);
    let chain = Promise.resolve();

    return {
      isDisk: true,
      write(data, position) {
        const copy = new Uint8Array(data);
        chain = chain.then(() => call({ cmd: 'write', data: copy.buffer, position }, [copy.buffer]));
      },
      async finalizeFile(outName) {
        await chain;
        await call({ cmd: 'close' });
        const diskFile = await fh.getFile();
        return new File([diskFile], outName || filename, { type: 'video/mp4' });
      },
      async cleanup() {
        try { await chain; } catch (_) {}
        try { await call({ cmd: 'remove', name: tempName }); } catch (_) {}
        worker.terminate();
      }
    };
  } catch (e) {
    return null;
  }
}
