import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const ROOT = process.cwd();
const RELEASES_DIR = path.join(ROOT, 'releases');
const WEB_DOWNLOADS_DIR = path.join(ROOT, 'website', 'public', 'downloads');

// Standard IEEE 802.3 CRC-32 lookup table
const CRC_TABLE = new Uint32Array(256);
for (let i = 0; i < 256; i++) {
  let c = i;
  for (let k = 0; k < 8; k++) {
    c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  }
  CRC_TABLE[i] = c >>> 0;
}

function crc32(buf) {
  let crc = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    crc = CRC_TABLE[(crc ^ buf[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function collectFiles(dir, baseDir = dir) {
  const entries = [];
  for (const item of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, item.name);
    if (item.isDirectory()) {
      entries.push(...collectFiles(full, baseDir));
    } else if (item.isFile()) {
      const relPosix = path.relative(baseDir, full).split(path.sep).join('/');
      entries.push({ full, name: relPosix });
    }
  }
  entries.sort((a, b) => a.name.localeCompare(b.name));
  return entries;
}

function toDosTimeDate(date) {
  const yr = Math.max(1980, date.getFullYear());
  const dosTime =
    ((date.getHours() & 0x1f) << 11) |
    ((date.getMinutes() & 0x3f) << 5) |
    ((date.getSeconds() >> 1) & 0x1f);
  const dosDate =
    (((yr - 1980) & 0x7f) << 9) |
    (((date.getMonth() + 1) & 0x0f) << 5) |
    (date.getDate() & 0x1f);
  return { dosTime, dosDate };
}

/**
 * Builds a clean, POSIX-compatible ZIP archive (forward slashes, standard DEFLATE,
 * zero Zip64/Windows-backslash quirks) so Android, iOS, macOS, Linux, Chrome,
 * and Firefox extract it without corruption errors.
 */
function buildPosixZip(sourceDir, outZipPath) {
  const files = collectFiles(sourceDir);
  const localChunks = [];
  const centralChunks = [];
  let offset = 0;

  for (const file of files) {
    const raw = fs.readFileSync(file.full);
    const stat = fs.statSync(file.full);
    const { dosTime, dosDate } = toDosTimeDate(stat.mtime);
    const nameBuf = Buffer.from(file.name, 'utf8');
    const fileCrc = crc32(raw);
    const deflated = zlib.deflateRawSync(raw, { level: 9 });
    const useDeflate = deflated.length < raw.length;
    const payload = useDeflate ? deflated : raw;
    const method = useDeflate ? 8 : 0;

    // Local File Header (30 bytes + filename)
    const lfh = Buffer.alloc(30);
    lfh.writeUInt32LE(0x04034b50, 0);
    lfh.writeUInt16LE(20, 4); // version needed to extract (2.0)
    lfh.writeUInt16LE(0x0800, 6); // UTF-8 filename flag
    lfh.writeUInt16LE(method, 8);
    lfh.writeUInt16LE(dosTime, 10);
    lfh.writeUInt16LE(dosDate, 12);
    lfh.writeUInt32LE(fileCrc, 14);
    lfh.writeUInt32LE(payload.length, 18);
    lfh.writeUInt32LE(raw.length, 22);
    lfh.writeUInt16LE(nameBuf.length, 26);
    lfh.writeUInt16LE(0, 28); // extra len

    localChunks.push(lfh, nameBuf, payload);

    // Central Directory File Header (46 bytes + filename)
    const cdh = Buffer.alloc(46);
    cdh.writeUInt32LE(0x02014b50, 0);
    cdh.writeUInt16LE(0x031e, 4); // version made by: Unix
    cdh.writeUInt16LE(20, 6); // version needed: 2.0
    cdh.writeUInt16LE(0x0800, 8); // UTF-8 flag
    cdh.writeUInt16LE(method, 10);
    cdh.writeUInt16LE(dosTime, 12);
    cdh.writeUInt16LE(dosDate, 14);
    cdh.writeUInt32LE(fileCrc, 16);
    cdh.writeUInt32LE(payload.length, 20);
    cdh.writeUInt32LE(raw.length, 24);
    cdh.writeUInt16LE(nameBuf.length, 28);
    cdh.writeUInt16LE(0, 30); // extra len
    cdh.writeUInt16LE(0, 32); // comment len
    cdh.writeUInt16LE(0, 34); // disk start
    cdh.writeUInt16LE(0, 36); // internal attrs
    cdh.writeUInt32LE((0o100644 << 16) >>> 0, 38); // external Unix file attrs
    cdh.writeUInt32LE(offset, 42);

    centralChunks.push(cdh, nameBuf);
    offset += lfh.length + nameBuf.length + payload.length;
  }

  const centralBuf = Buffer.concat(centralChunks);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(0, 4);
  eocd.writeUInt16LE(0, 6);
  eocd.writeUInt16LE(files.length, 8);
  eocd.writeUInt16LE(files.length, 10);
  eocd.writeUInt32LE(centralBuf.length, 12);
  eocd.writeUInt32LE(offset, 16);
  eocd.writeUInt16LE(0, 20);

  fs.mkdirSync(path.dirname(outZipPath), { recursive: true });
  fs.writeFileSync(outZipPath, Buffer.concat([...localChunks, centralBuf, eocd]));
  return { count: files.length, bytes: offset + centralBuf.length + eocd.length };
}

fs.mkdirSync(RELEASES_DIR, { recursive: true });
fs.mkdirSync(WEB_DOWNLOADS_DIR, { recursive: true });

for (const [distSub, zipName] of [
  ['chromium', 'screenly-chromium.zip'],
  ['firefox', 'screenly-firefox.zip'],
]) {
  const srcDir = path.join(ROOT, 'dist', distSub);
  if (!fs.existsSync(srcDir)) {
    throw new Error(`Missing build directory: ${srcDir}`);
  }
  const relOut = path.join(RELEASES_DIR, zipName);
  const webOut = path.join(WEB_DOWNLOADS_DIR, zipName);
  const info = buildPosixZip(srcDir, relOut);
  fs.copyFileSync(relOut, webOut);
  console.log(`Packaged ${zipName}: ${info.count} files, ${Math.round(info.bytes / 1024)} KB`);
}
