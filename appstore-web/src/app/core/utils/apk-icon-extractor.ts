export interface ExtractedApkIconResult {
  file: File;
  formattedSize: string;
  sizeBytes: number;
}

const PNG_SIG = [0x89, 0x50, 0x4e, 0x47];

interface ZipCandidate {
  name: string;
  score: number;
  method: number;
  compressedSize: number;
  localOffset: number;
}

export function formatPackageSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes >= 1024 ** 3) return `${(bytes / 1024 ** 3).toFixed(2)} GB`;
  if (bytes >= 1024 ** 2) return `${(bytes / 1024 ** 2).toFixed(1)} MB`;
  if (bytes >= 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${bytes} B`;
}

export async function extractIconFromApk(file: File): Promise<ExtractedApkIconResult | null> {
  if (!file || !file.name.toLowerCase().endsWith('.apk') || file.size < 64) {
    return null;
  }

  const tailSize = Math.min(file.size, 65558);
  const tailOffset = file.size - tailSize;
  const tailBuf = new Uint8Array(await file.slice(tailOffset, file.size).arrayBuffer());

  let eocdPos = -1;
  for (let i = tailBuf.length - 22; i >= 0; i--) {
    if (tailBuf[i] === 0x50 && tailBuf[i + 1] === 0x4b && tailBuf[i + 2] === 0x05 && tailBuf[i + 3] === 0x06) {
      eocdPos = i;
      break;
    }
  }
  if (eocdPos < 0) return null;

  const eocdView = new DataView(tailBuf.buffer, tailBuf.byteOffset + eocdPos, 22);
  const cdSize = eocdView.getUint32(12, true);
  const cdOffset = eocdView.getUint32(16, true);
  if (cdSize === 0 || cdOffset + cdSize > file.size || cdSize > 32 * 1024 * 1024) {
    return null;
  }

  const cdBytes = new Uint8Array(await file.slice(cdOffset, cdOffset + cdSize).arrayBuffer());
  const cdView = new DataView(cdBytes.buffer, cdBytes.byteOffset, cdBytes.byteLength);
  const decoder = new TextDecoder('utf-8', { fatal: false });
  const candidates: ZipCandidate[] = [];

  let pos = 0;
  while (pos + 46 <= cdBytes.length) {
    const sig = cdView.getUint32(pos, true);
    if (sig !== 0x02014b50) break;

    const method = cdView.getUint16(pos + 10, true);
    const compressedSize = cdView.getUint32(pos + 20, true);
    const uncompressedSize = cdView.getUint32(pos + 24, true);
    const nameLen = cdView.getUint16(pos + 28, true);
    const extraLen = cdView.getUint16(pos + 30, true);
    const commentLen = cdView.getUint16(pos + 32, true);
    const localOffset = cdView.getUint32(pos + 42, true);

    const nameEnd = pos + 46 + nameLen;
    if (nameEnd > cdBytes.length) break;
    const rawName = decoder.decode(cdBytes.subarray(pos + 46, nameEnd)).replace(/\\/g, '/');
    pos = nameEnd + extraLen + commentLen;

    if (compressedSize <= 64 || uncompressedSize <= 64 || uncompressedSize > 5 * 1024 * 1024) continue;
    if (method !== 0 && method !== 8) continue;

    const lower = rawName.toLowerCase();
    if (!lower.startsWith('res/')) continue;
    if (lower.endsWith('.9.png')) continue;
    if (!/\.(png|webp|jpg|jpeg)$/.test(lower)) continue;

    let score = 0;
    if (lower.includes('ic_launcher')) score += 1000;
    else if (lower.includes('app_icon') || lower.includes('launcher')) score += 800;
    else if (lower.includes('icon') || lower.includes('logo')) score += 500;
    if (lower.includes('ic_launcher.png') || lower.includes('ic_launcher_foreground')) score += 200;
    if (lower.includes('round')) score += 50;
    if (lower.includes('_bg') || lower.includes('background')) score -= 600;
    if (lower.includes('xxxhdpi')) score += 400;
    else if (lower.includes('xxhdpi')) score += 320;
    else if (lower.includes('xhdpi')) score += 240;
    else if (lower.includes('hdpi')) score += 160;
    else if (lower.includes('mdpi')) score += 80;
    score += Math.min(Math.floor(uncompressedSize / 128), 120);

    candidates.push({ name: rawName, score, method, compressedSize, localOffset });
  }

  candidates.sort((a, b) => b.score - a.score);

  for (const item of candidates.slice(0, 8)) {
    const lhBuf = new Uint8Array(await file.slice(item.localOffset, item.localOffset + 30).arrayBuffer());
    if (lhBuf.length < 30) continue;
    const lhView = new DataView(lhBuf.buffer, lhBuf.byteOffset, lhBuf.byteLength);
    if (lhView.getUint32(0, true) !== 0x04034b50) continue;

    const lNameLen = lhView.getUint16(26, true);
    const lExtraLen = lhView.getUint16(28, true);
    const dataStart = item.localOffset + 30 + lNameLen + lExtraLen;
    const compBuf = new Uint8Array(await file.slice(dataStart, dataStart + item.compressedSize).arrayBuffer());

    let rawBytes: Uint8Array;
    if (item.method === 0) {
      rawBytes = compBuf;
    } else if (typeof DecompressionStream !== 'undefined') {
      try {
        const ds = new DecompressionStream('deflate-raw');
        const outBuf = await new Response(new Blob([compBuf]).stream().pipeThrough(ds)).arrayBuffer();
        rawBytes = new Uint8Array(outBuf);
      } catch {
        continue;
      }
    } else {
      continue;
    }

    if (!isValidImageSignature(rawBytes)) continue;

    const lowerName = item.name.toLowerCase();
    const ext = lowerName.endsWith('.webp')
      ? '.webp'
      : lowerName.endsWith('.jpg') || lowerName.endsWith('.jpeg')
        ? '.jpg'
        : '.png';
    const mime = ext === '.webp' ? 'image/webp' : ext === '.jpg' ? 'image/jpeg' : 'image/png';
    const outFile = new File([rawBytes as BlobPart], `extracted-icon${ext}`, { type: mime });
    return {
      file: outFile,
      formattedSize: formatPackageSize(file.size),
      sizeBytes: file.size,
    };
  }

  return null;
}

function isValidImageSignature(b: Uint8Array): boolean {
  if (b.length < 12) return false;
  if (b[0] === PNG_SIG[0] && b[1] === PNG_SIG[1] && b[2] === PNG_SIG[2] && b[3] === PNG_SIG[3]) return true;
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return true;
  if (b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46 && b[8] === 0x57 && b[9] === 0x45 && b[10] === 0x42 && b[11] === 0x50) {
    return true;
  }
  return false;
}
