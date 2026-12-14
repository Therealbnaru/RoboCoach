window.RoboCoachArchive = (() => {
  const encoder = new TextEncoder();
  const magic = 'ROBOCOACH-REVIEW-1\n';
  const headerSize = magic.length + 4;
  const maxManifest = 32 * 1024 * 1024;
  const invalid = () => new Error('Invalid RoboCoach review file.');
  const safeName = name => name.replace(/[<>:"/\\|?*\u0000-\u001f]/g, '_').trim().replace(/^\.+$|\.+$/g, '') || 'match';

  function reviewFile(entries) {
    const manifest = encoder.encode(JSON.stringify(entries.map(({name, blob, review}) => ({
      name, type: blob.type, size: blob.size, review,
    }))));
    if (manifest.length > maxManifest) throw new Error('The review annotations are too large.');
    const header = new Uint8Array(headerSize);
    header.set(encoder.encode(magic));
    new DataView(header.buffer).setUint32(magic.length, manifest.length, true);
    return new Blob([header, manifest, ...entries.map(entry => entry.blob)]);
  }

  function validReview(review) {
    const validTimeline = (items, predicate) => Array.isArray(items) && items.every(item =>
      Array.isArray(item) && item.length === 2 && Number.isFinite(item[0]) && item[0] >= 0
      && predicate(item[1]));
    const validStroke = stroke => stroke && /^#[a-f0-9]{6}$/i.test(stroke.color)
      && Array.isArray(stroke.points) && stroke.points.every(point => point
        && [point.x, point.y].every(value => Number.isFinite(value) && value >= 0 && value <= 1));
    return review && validTimeline(review.notes, note => typeof note === 'string')
      && validTimeline(review.drawings, strokes => Array.isArray(strokes) && strokes.every(validStroke));
  }

  async function readReview(file) {
    if (file.size < headerSize) throw invalid();
    const decoder = new TextDecoder();
    const header = await file.slice(0, headerSize).arrayBuffer();
    if (decoder.decode(header.slice(0, magic.length)) !== magic) throw invalid();
    const length = new DataView(header).getUint32(magic.length, true);
    let offset = headerSize + length;
    if (!length || length > maxManifest || offset > file.size) throw invalid();
    let manifest;
    try { manifest = JSON.parse(await file.slice(headerSize, offset).text()); }
    catch { throw invalid(); }
    if (!Array.isArray(manifest) || !manifest.length) throw invalid();
    const entries = manifest.map(entry => {
      if (!entry || typeof entry.name !== 'string' || !entry.name.trim()
        || typeof entry.type !== 'string' || !/^(video\/[\w.+-]+|application\/octet-stream|)$/i.test(entry.type)
        || !Number.isSafeInteger(entry.size) || entry.size <= 0 || entry.size > file.size - offset
        || !validReview(entry.review)) throw invalid();
      const blob = file.slice(offset, offset + entry.size, entry.type);
      offset += entry.size;
      return {name: entry.name, blob, review: entry.review};
    });
    if (offset !== file.size) throw invalid();
    return entries;
  }

  const crcTable = Uint32Array.from({length: 256}, (_, value) => {
    for (let bit = 0; bit < 8; bit++) value = (value >>> 1) ^ (value & 1 ? 0xedb88320 : 0);
    return value;
  });
  async function checksum(blob) {
    const reader = blob.stream().getReader();
    let crc = 0xffffffff;
    try {
      while (true) {
        const {done, value} = await reader.read();
        if (done) return (crc ^ 0xffffffff) >>> 0;
        for (const byte of value) crc = (crc >>> 8) ^ crcTable[(crc ^ byte) & 255];
      }
    } finally { reader.releaseLock(); }
  }

  async function zipVideos(entries) {
    const tooLarge = () => new Error('This ZIP exceeds 4 GB. Download a smaller selection.');
    const seen = new Set();
    const files = entries.map(({name, blob}) => {
      const base = safeName(name);
      const extension = base.match(/\.[a-z0-9]+$/i)?.[0] || '';
      let unique = base;
      for (let i = 2; seen.has(unique.toLowerCase()); i++) {
        unique = base.slice(0, base.length - extension.length) + ' (' + i + ')' + extension;
      }
      seen.add(unique.toLowerCase());
      return {name: encoder.encode(unique), blob};
    });
    if (files.length >= 65535 || files.some(file => file.name.length > 65535)
      || files.reduce((size, file) => size + file.blob.size + 76 + 2 * file.name.length, 22) >= 0xffffffff) throw tooLarge();

    const local = [];
    const central = [];
    let offset = 0;
    let directorySize = 0;
    for (const {name, blob} of files) {
      const crc = await checksum(blob);
      const header = new DataView(new ArrayBuffer(30));
      header.setUint32(0, 0x04034b50, true);
      header.setUint16(4, 20, true);
      header.setUint16(6, 0x800, true);
      header.setUint16(12, 33, true);
      header.setUint32(14, crc, true);
      header.setUint32(18, blob.size, true);
      header.setUint32(22, blob.size, true);
      header.setUint16(26, name.length, true);
      const entry = new DataView(new ArrayBuffer(46));
      entry.setUint32(0, 0x02014b50, true);
      entry.setUint16(4, 20, true);
      new Uint8Array(entry.buffer, 6, 26).set(new Uint8Array(header.buffer, 4, 26));
      entry.setUint32(42, offset, true);
      local.push(header.buffer, name, blob);
      central.push(entry.buffer, name);
      offset += 30 + name.length + blob.size;
      directorySize += 46 + name.length;
    }
    const footer = new DataView(new ArrayBuffer(22));
    footer.setUint32(0, 0x06054b50, true);
    footer.setUint16(8, files.length, true);
    footer.setUint16(10, files.length, true);
    footer.setUint32(12, directorySize, true);
    footer.setUint32(16, offset, true);
    return new Blob([...local, ...central, footer.buffer], {type: 'application/zip'});
  }

  return {reviewFile, readReview, zipVideos, safeName};
})();
