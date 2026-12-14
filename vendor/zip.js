/**
 * Local zero-dependency ZIP reader/writer for Horagai Bay Viewer
 * Supports Store (0) and Deflate (8) via Web CompressionStream / DecompressionStream
 * Supports ZIP64 end-of-central-directory fallback and streaming entry extraction.
 */
(function (global) {
  'use strict';

  // CRC32 table
  const CRC_TABLE = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) {
      c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
    }
    CRC_TABLE[i] = c >>> 0;
  }

  function crc32(bytes) {
    let crc = 0xffffffff;
    for (let i = 0; i < bytes.length; i++) {
      crc = CRC_TABLE[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
    }
    return (crc ^ 0xffffffff) >>> 0;
  }

  const textDecoderUtf8 = new TextDecoder('utf-8', { fatal: false });
  const textEncoder = new TextEncoder();

  function decodeFilename(bytes, flags) {
    // Bit 11 = UTF-8
    if (flags & 0x0800) {
      return textDecoderUtf8.decode(bytes);
    }
    try {
      return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    } catch {
      try {
        return new TextDecoder('shift_jis').decode(bytes);
      } catch {
        return textDecoderUtf8.decode(bytes);
      }
    }
  }

  async function decompressRaw(compressedBytes) {
    if (typeof DecompressionStream === 'undefined') {
      throw new Error('このブラウザは Deflate 展開 (DecompressionStream) に対応していません');
    }
    const ds = new DecompressionStream('deflate-raw');
    const writer = ds.writable.getWriter();
    const reader = ds.readable.getReader();
    const chunks = [];
    let total = 0;

    const writePromise = (async () => {
      await writer.write(compressedBytes);
      await writer.close();
    })();

    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      if (value) {
        chunks.push(value);
        total += value.byteLength;
      }
    }
    await writePromise;

    const out = new Uint8Array(total);
    let offset = 0;
    for (const c of chunks) {
      out.set(c, offset);
      offset += c.byteLength;
    }
    return out;
  }

  async function compressRaw(rawBytes) {
    if (typeof CompressionStream === 'undefined') {
      return { method: 0, data: rawBytes };
    }
    const cs = new CompressionStream('deflate-raw');
    const writer = cs.writable.getWriter();
    const reader = cs.readable.getReader();
    const chunks = [];
    let total = 0;

    const writePromise = (async () => {
      await writer.write(rawBytes);
      await writer.close();
    })();

    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      if (value) {
        chunks.push(value);
        total += value.byteLength;
      }
    }
    await writePromise;

    const out = new Uint8Array(total);
    let offset = 0;
    for (const c of chunks) {
      out.set(c, offset);
      offset += c.byteLength;
    }
    return { method: 8, data: out };
  }

  class ZipEntry {
    constructor(blob, meta) {
      this._blob = blob;
      this.filename = meta.filename;
      this.directory = meta.filename.endsWith('/');
      this.compressedSize = meta.compressedSize;
      this.uncompressedSize = meta.uncompressedSize;
      this.compressionMethod = meta.compressionMethod;
      this.localHeaderOffset = meta.localHeaderOffset;
      this.crc = meta.crc;
      this.lastModDate = meta.lastModDate;
    }

    async getBytes() {
      if (this.directory) return new Uint8Array(0);
      // Read local file header (30 bytes + name + extra)
      const headerSlice = this._blob.slice(this.localHeaderOffset, this.localHeaderOffset + 30);
      const headerBuf = await headerSlice.arrayBuffer();
      const view = new DataView(headerBuf);
      if (view.byteLength < 30 || view.getUint32(0, true) !== 0x04034b50) {
        throw new Error(`ローカルヘッダーが破損しています: ${this.filename}`);
      }
      const nameLen = view.getUint16(26, true);
      const extraLen = view.getUint16(28, true);
      const dataStart = this.localHeaderOffset + 30 + nameLen + extraLen;
      const dataEnd = dataStart + this.compressedSize;
      const compBuf = await this._blob.slice(dataStart, dataEnd).arrayBuffer();
      const compBytes = new Uint8Array(compBuf);

      if (this.compressionMethod === 0) {
        return compBytes;
      }
      if (this.compressionMethod === 8) {
        return await decompressRaw(compBytes);
      }
      throw new Error(`未対応の圧縮方式です (${this.compressionMethod}): ${this.filename}`);
    }
  }

  class ZipReader {
    constructor(blob) {
      if (!(blob instanceof Blob)) {
        throw new Error('ZipReader expects a Blob or File');
      }
      this.blob = blob;
    }

    async getEntries() {
      const size = this.blob.size;
      if (size < 22) {
        throw new Error('ZIPファイルサイズが小さすぎます（破損しています）');
      }
      // Search EOCD in last 65557 bytes
      const tailLen = Math.min(size, 65557);
      const tailStart = size - tailLen;
      const tailBuf = await this.blob.slice(tailStart, size).arrayBuffer();
      const tailBytes = new Uint8Array(tailBuf);
      const tailView = new DataView(tailBuf);

      let eocdPos = -1;
      for (let i = tailBytes.length - 22; i >= 0; i--) {
        if (tailView.getUint32(i, true) === 0x06054b50) {
          const commentLen = tailView.getUint16(i + 20, true);
          if (i + 22 + commentLen === tailBytes.length) {
            eocdPos = i;
            break;
          }
        }
      }
      if (eocdPos === -1) {
        throw new Error('ZIPの終端レコード (EOCD) が見つかりません（ZIP破損）');
      }

      let totalEntries = tailView.getUint16(eocdPos + 10, true);
      let cdSize = tailView.getUint32(eocdPos + 12, true);
      let cdOffset = tailView.getUint32(eocdPos + 16, true);

      // ZIP64 check
      if (cdOffset === 0xffffffff || cdSize === 0xffffffff || totalEntries === 0xffff) {
        const locPos = eocdPos - 20;
        if (locPos >= 0 && tailView.getUint32(locPos, true) === 0x07064b50) {
          const z64Offset = Number(tailView.getBigUint64(locPos + 8, true));
          const z64Buf = await this.blob.slice(z64Offset, z64Offset + 56).arrayBuffer();
          const z64View = new DataView(z64Buf);
          if (z64View.getUint32(0, true) === 0x06064b50) {
            totalEntries = Number(z64View.getBigUint64(32, true));
            cdSize = Number(z64View.getBigUint64(40, true));
            cdOffset = Number(z64View.getBigUint64(48, true));
          }
        }
      }

      if (cdOffset + cdSize > size) {
        throw new Error('Central Directory がファイルサイズを超えています（ZIP破損）');
      }

      const cdBuf = await this.blob.slice(cdOffset, cdOffset + cdSize).arrayBuffer();
      const cdView = new DataView(cdBuf);
      const cdBytes = new Uint8Array(cdBuf);
      const entries = [];
      let ptr = 0;

      while (ptr + 46 <= cdBytes.length) {
        const sig = cdView.getUint32(ptr, true);
        if (sig !== 0x02014b50) break;

        const flags = cdView.getUint16(ptr + 8, true);
        const method = cdView.getUint16(ptr + 10, true);
        const modTime = cdView.getUint16(ptr + 12, true);
        const modDate = cdView.getUint16(ptr + 14, true);
        const crc = cdView.getUint32(ptr + 16, true);
        let compSize = cdView.getUint32(ptr + 20, true);
        let uncompSize = cdView.getUint32(ptr + 24, true);
        const nameLen = cdView.getUint16(ptr + 28, true);
        const extraLen = cdView.getUint16(ptr + 30, true);
        const commentLen = cdView.getUint16(ptr + 32, true);
        let localOffset = cdView.getUint32(ptr + 42, true);

        const nameBytes = cdBytes.subarray(ptr + 46, ptr + 46 + nameLen);
        const filename = decodeFilename(nameBytes, flags);

        // Parse ZIP64 extra field if needed
        if (compSize === 0xffffffff || uncompSize === 0xffffffff || localOffset === 0xffffffff) {
          let exPtr = ptr + 46 + nameLen;
          const exEnd = exPtr + extraLen;
          while (exPtr + 4 <= exEnd) {
            const tag = cdView.getUint16(exPtr, true);
            const len = cdView.getUint16(exPtr + 2, true);
            if (tag === 0x0001) {
              let fPtr = exPtr + 4;
              if (uncompSize === 0xffffffff && fPtr + 8 <= exPtr + 4 + len) {
                uncompSize = Number(cdView.getBigUint64(fPtr, true));
                fPtr += 8;
              }
              if (compSize === 0xffffffff && fPtr + 8 <= exPtr + 4 + len) {
                compSize = Number(cdView.getBigUint64(fPtr, true));
                fPtr += 8;
              }
              if (localOffset === 0xffffffff && fPtr + 8 <= exPtr + 4 + len) {
                localOffset = Number(cdView.getBigUint64(fPtr, true));
              }
              break;
            }
            exPtr += 4 + len;
          }
        }

        const year = ((modDate >> 9) & 0x7f) + 1980;
        const month = ((modDate >> 5) & 0x0f) - 1;
        const day = modDate & 0x1f;
        const hours = (modTime >> 11) & 0x1f;
        const mins = (modTime >> 5) & 0x3f;
        const secs = (modTime & 0x1f) * 2;
        const lastModDate = new Date(year, month, day, hours, mins, secs);

        entries.push(new ZipEntry(this.blob, {
          filename,
          compressedSize: compSize,
          uncompressedSize: uncompSize,
          compressionMethod: method,
          localHeaderOffset: localOffset,
          crc,
          lastModDate
        }));

        ptr += 46 + nameLen + extraLen + commentLen;
      }

      return entries;
    }

    async close() {
      // No-op for Blob-based reader
    }
  }

  class ZipWriter {
    constructor() {
      this._files = [];
    }

    async add(filename, content) {
      let rawBytes;
      if (typeof content === 'string') {
        rawBytes = textEncoder.encode(content);
      } else if (content instanceof Uint8Array) {
        rawBytes = content;
      } else if (content instanceof ArrayBuffer) {
        rawBytes = new Uint8Array(content);
      } else if (content instanceof Blob) {
        rawBytes = new Uint8Array(await content.arrayBuffer());
      } else {
        throw new Error('Unsupported content type for ZipWriter.add');
      }

      const nameBytes = textEncoder.encode(filename);
      const crc = crc32(rawBytes);
      const compressed = rawBytes.length > 64 ? await compressRaw(rawBytes) : { method: 0, data: rawBytes };

      this._files.push({
        nameBytes,
        crc,
        uncompressedSize: rawBytes.length,
        compressedSize: compressed.data.length,
        method: compressed.method,
        data: compressed.data,
        date: new Date()
      });
    }

    async close() {
      const parts = [];
      const cdParts = [];
      let offset = 0;

      for (const f of this._files) {
        const dosTime = ((f.date.getHours() & 0x1f) << 11) | ((f.date.getMinutes() & 0x3f) << 5) | ((f.date.getSeconds() >> 1) & 0x1f);
        const dosDate = (((Math.max(1980, f.date.getFullYear()) - 1980) & 0x7f) << 9) | (((f.date.getMonth() + 1) & 0x0f) << 5) | (f.date.getDate() & 0x1f);

        const lh = new ArrayBuffer(30);
        const lhv = new DataView(lh);
        lhv.setUint32(0, 0x04034b50, true);
        lhv.setUint16(4, 20, true);
        lhv.setUint16(6, 0x0800, true); // UTF-8
        lhv.setUint16(8, f.method, true);
        lhv.setUint16(10, dosTime, true);
        lhv.setUint16(12, dosDate, true);
        lhv.setUint32(14, f.crc, true);
        lhv.setUint32(18, f.compressedSize, true);
        lhv.setUint32(22, f.uncompressedSize, true);
        lhv.setUint16(26, f.nameBytes.length, true);
        lhv.setUint16(28, 0, true);

        parts.push(new Uint8Array(lh), f.nameBytes, f.data);

        const cd = new ArrayBuffer(46);
        const cdv = new DataView(cd);
        cdv.setUint32(0, 0x02014b50, true);
        cdv.setUint16(4, 20, true);
        cdv.setUint16(6, 20, true);
        cdv.setUint16(8, 0x0800, true);
        cdv.setUint16(10, f.method, true);
        cdv.setUint16(12, dosTime, true);
        cdv.setUint16(14, dosDate, true);
        cdv.setUint32(16, f.crc, true);
        cdv.setUint32(20, f.compressedSize, true);
        cdv.setUint32(24, f.uncompressedSize, true);
        cdv.setUint16(28, f.nameBytes.length, true);
        cdv.setUint16(30, 0, true);
        cdv.setUint16(32, 0, true);
        cdv.setUint16(34, 0, true);
        cdv.setUint16(36, 0, true);
        cdv.setUint32(38, 0, true);
        cdv.setUint32(42, offset, true);

        cdParts.push(new Uint8Array(cd), f.nameBytes);
        offset += 30 + f.nameBytes.length + f.compressedSize;
      }

      let cdSize = 0;
      for (const p of cdParts) cdSize += p.length;

      const eocd = new ArrayBuffer(22);
      const ev = new DataView(eocd);
      ev.setUint32(0, 0x06054b50, true);
      ev.setUint16(4, 0, true);
      ev.setUint16(6, 0, true);
      ev.setUint16(8, this._files.length, true);
      ev.setUint16(10, this._files.length, true);
      ev.setUint32(12, cdSize, true);
      ev.setUint32(16, offset, true);
      ev.setUint16(20, 0, true);

      return new Blob([...parts, ...cdParts, new Uint8Array(eocd)], { type: 'application/zip' });
    }
  }

  global.HoragaiZip = {
    ZipReader,
    ZipWriter
  };
})(typeof self !== 'undefined' ? self : window);
