import crypto from 'crypto';
import fs from 'fs';
import { execFile } from 'child_process';
import { promisify } from 'util';
import {
  PDFArray,
  PDFBool,
  PDFContext,
  PDFDict,
  PDFDocument,
  PDFHexString,
  PDFName,
  PDFNumber,
  PDFObject,
  PDFObjectParser,
  PDFObjectStreamParser,
  PDFParser,
  PDFRawStream,
  PDFRef,
  PDFString,
  PDFWriter,
} from 'pdf-lib';

const execFileAsync = promisify(execFile);

const PDF_PADDING = Buffer.from(
  '28bf4e5e4e758a4164004e56fffa01082e2e00b6d0683e802f0ca9fe6453697a',
  'hex'
);

type CipherKind = 'RC4' | 'AESV2' | 'AESV3' | 'IDENTITY';

export interface PdfInspectSummary {
  pageCount: number | null;
  isEncrypted: boolean;
  requiresPassword: boolean;
  readable: boolean;
}

export interface PdfUnlockOutcome {
  ok: boolean;
  status: number;
  pdfBuffer?: Buffer;
  engine?: 'native' | 'gs-legacy';
  error?: string;
}

let cachedPdfJsPromise: Promise<any> | null = null;
async function getPdfJs() {
  if (!cachedPdfJsPromise) {
    cachedPdfJsPromise = import('pdfjs-dist/legacy/build/pdf.mjs');
  }
  return cachedPdfJsPromise;
}

export function buildPasswordCandidates(rawPassword: string): string[] {
  const candidates: string[] = [];
  const pushUnique = (val: string) => {
    if (!candidates.includes(val)) candidates.push(val);
  };
  pushUnique(rawPassword);
  const nfkc = rawPassword.normalize('NFKC');
  if (nfkc !== rawPassword) pushUnique(nfkc);
  const trimmed = rawPassword.trim();
  if (trimmed.length > 0 && trimmed !== rawPassword) {
    pushUnique(trimmed);
    const trimmedNfkc = trimmed.normalize('NFKC');
    if (trimmedNfkc !== trimmed) pushUnique(trimmedNfkc);
  }
  return candidates;
}

export async function inspectPdfWithPdfJs(
  pdfBytes: Buffer,
  password: string
): Promise<{ ok: boolean; pageCount: number | null; needPassword: boolean; incorrectPassword: boolean }> {
  let loadingTask: any = null;
  try {
    const pdfjs = await getPdfJs();
    loadingTask = pdfjs.getDocument({
      data: new Uint8Array(pdfBytes),
      password,
      verbosity: 0,
      isEvalSupported: false,
      useSystemFonts: true,
    });
    const doc = await loadingTask.promise;
    const pageCount = typeof doc?.numPages === 'number' ? doc.numPages : null;
    await loadingTask.destroy().catch(() => undefined);
    return { ok: true, pageCount, needPassword: false, incorrectPassword: false };
  } catch (err: any) {
    if (loadingTask) {
      await loadingTask.destroy().catch(() => undefined);
    }
    const isPasswordErr =
      err?.name === 'PasswordException' || typeof err?.code === 'number';
    if (isPasswordErr && err?.code === 1) {
      return { ok: false, pageCount: null, needPassword: true, incorrectPassword: false };
    }
    if (isPasswordErr && err?.code === 2) {
      return { ok: false, pageCount: null, needPassword: false, incorrectPassword: true };
    }
    return { ok: false, pageCount: null, needPassword: false, incorrectPassword: false };
  }
}

export async function inspectPdfLockStatus(
  pdfBytes: Buffer,
  srcPath: string
): Promise<PdfInspectSummary> {
  let pdfLibEncrypted = false;
  let pageCount: number | null = null;
  let pdfLibParsed = false;

  try {
    const loaded = await PDFDocument.load(pdfBytes, {
      ignoreEncryption: true,
      updateMetadata: false,
    });
    pdfLibEncrypted = loaded.isEncrypted;
    pageCount = loaded.getPageCount();
    pdfLibParsed = true;
  } catch {
    // Some AES-256 / compressed PDFs cannot be loaded directly via PDFDocument.load.
  }

  const hasEncryptMarker = pdfBytes.includes('/Encrypt');
  const pdfJsCheck = await inspectPdfWithPdfJs(pdfBytes, '');

  if (pdfJsCheck.ok) {
    return {
      pageCount: pdfJsCheck.pageCount ?? pageCount,
      isEncrypted: pdfLibEncrypted || hasEncryptMarker,
      requiresPassword: false,
      readable: true,
    };
  }

  if (pdfJsCheck.needPassword || pdfJsCheck.incorrectPassword) {
    return {
      pageCount,
      isEncrypted: true,
      requiresPassword: true,
      readable: true,
    };
  }

  // Fallback check via Ghostscript nullpage (stable PS engine)
  let gsPassedWithoutPassword = false;
  try {
    await execFileAsync(
      'gs',
      [
        '-q',
        '-dNOPAUSE',
        '-dBATCH',
        '-dSAFER',
        '-sDEVICE=nullpage',
        '-sPDFPassword=',
        srcPath,
      ],
      { timeout: 15_000, maxBuffer: 4 * 1024 * 1024 }
    );
    gsPassedWithoutPassword = true;
  } catch {
    gsPassedWithoutPassword = false;
  }

  const isEncrypted = pdfLibEncrypted || hasEncryptMarker || !gsPassedWithoutPassword;
  const requiresPassword = !gsPassedWithoutPassword && isEncrypted;
  const readable = gsPassedWithoutPassword || pdfLibParsed || hasEncryptMarker;

  return {
    pageCount,
    isEncrypted,
    requiresPassword,
    readable,
  };
}

// --- Native Node.js Lossless PDF Decryption (ISO 32000-1 & ISO 32000-2 R=2..6) ---

function md5(data: Buffer): Buffer {
  return crypto.createHash('md5').update(data).digest();
}

function sha256(data: Buffer): Buffer {
  return crypto.createHash('sha256').update(data).digest();
}

function rc4(key: Buffer, data: Buffer): Buffer {
  const s = new Uint8Array(256);
  for (let i = 0; i < 256; i++) s[i] = i;
  let j = 0;
  for (let i = 0; i < 256; i++) {
    j = (j + s[i] + key[i % key.length]) & 255;
    const tmp = s[i];
    s[i] = s[j];
    s[j] = tmp;
  }
  const out = Buffer.allocUnsafe(data.length);
  let i = 0;
  j = 0;
  for (let k = 0; k < data.length; k++) {
    i = (i + 1) & 255;
    j = (j + s[i]) & 255;
    const tmp = s[i];
    s[i] = s[j];
    s[j] = tmp;
    out[k] = data[k] ^ s[(s[i] + s[j]) & 255];
  }
  return out;
}

function padPreR5Password(pwBytes: Buffer): Buffer {
  if (pwBytes.length >= 32) return pwBytes.subarray(0, 32);
  return Buffer.concat([pwBytes, PDF_PADDING.subarray(0, 32 - pwBytes.length)]);
}

function computeFileKeyPreR5(
  paddedPw: Buffer,
  O: Buffer,
  pBuf: Buffer,
  id0: Buffer,
  R: number,
  keyLen: number,
  encryptMetadata: boolean
): Buffer {
  const parts = [paddedPw, O, pBuf, id0];
  if (R >= 4 && !encryptMetadata) {
    parts.push(Buffer.from([0xff, 0xff, 0xff, 0xff]));
  }
  let digest = md5(Buffer.concat(parts)).subarray(0, keyLen);
  if (R >= 3) {
    for (let i = 0; i < 50; i++) {
      digest = md5(digest.subarray(0, keyLen)).subarray(0, keyLen);
    }
  }
  return digest.subarray(0, keyLen);
}

function computeUPreR5(fileKey: Buffer, id0: Buffer, R: number): Buffer {
  if (R === 2) {
    return rc4(fileKey, PDF_PADDING);
  }
  let u = rc4(fileKey, md5(Buffer.concat([PDF_PADDING, id0])));
  for (let i = 1; i <= 19; i++) {
    const k = Buffer.allocUnsafe(fileKey.length);
    for (let b = 0; b < fileKey.length; b++) k[b] = fileKey[b] ^ i;
    u = rc4(k, u);
  }
  return u;
}

function computeOwnerKeyPreR5(paddedOwnerPw: Buffer, R: number, keyLen: number): Buffer {
  let digest = md5(paddedOwnerPw).subarray(0, keyLen);
  if (R >= 3) {
    for (let i = 0; i < 50; i++) {
      digest = md5(digest).subarray(0, keyLen);
    }
  }
  return digest.subarray(0, keyLen);
}

function verifyPreR5Password(
  pwBytes: Buffer,
  O: Buffer,
  U: Buffer,
  pBuf: Buffer,
  id0: Buffer,
  R: number,
  keyLen: number,
  encryptMetadata: boolean
): Buffer | null {
  // 1) Try as User password
  const userFileKey = computeFileKeyPreR5(
    padPreR5Password(pwBytes),
    O,
    pBuf,
    id0,
    R,
    keyLen,
    encryptMetadata
  );
  const expectedU = computeUPreR5(userFileKey, id0, R);
  const checkLen = R === 2 ? 32 : 16;
  if (
    U.length >= checkLen &&
    expectedU.length >= checkLen &&
    crypto.timingSafeEqual(expectedU.subarray(0, checkLen), U.subarray(0, checkLen))
  ) {
    return userFileKey;
  }

  // 2) Try as Owner password
  const ownerKey = computeOwnerKeyPreR5(padPreR5Password(pwBytes), R, keyLen);
  let decryptedUserPw: Buffer;
  if (R === 2) {
    decryptedUserPw = rc4(ownerKey, O);
  } else {
    let cur = O;
    for (let i = 19; i >= 0; i--) {
      const k = Buffer.allocUnsafe(ownerKey.length);
      for (let b = 0; b < ownerKey.length; b++) k[b] = ownerKey[b] ^ i;
      cur = rc4(k, cur);
    }
    decryptedUserPw = cur;
  }

  const ownerDerivedFileKey = computeFileKeyPreR5(
    padPreR5Password(decryptedUserPw),
    O,
    pBuf,
    id0,
    R,
    keyLen,
    encryptMetadata
  );
  const ownerExpectedU = computeUPreR5(ownerDerivedFileKey, id0, R);
  if (
    U.length >= checkLen &&
    ownerExpectedU.length >= checkLen &&
    crypto.timingSafeEqual(ownerExpectedU.subarray(0, checkLen), U.subarray(0, checkLen))
  ) {
    return ownerDerivedFileKey;
  }

  return null;
}

function algo2B(pwBytes: Buffer, salt: Buffer, uKey48: Buffer): Buffer {
  let k: Buffer = sha256(Buffer.concat([pwBytes, salt, uKey48]));
  let i = 0;
  let lastByte = 0;
  while (i < 64 || lastByte > i - 32) {
    const k1 = Buffer.concat([pwBytes, k, uKey48]);
    const k1x64 = Buffer.concat(Array(64).fill(k1));
    const cipher = crypto.createCipheriv('aes-128-cbc', k.subarray(0, 16), k.subarray(16, 32));
    cipher.setAutoPadding(false);
    const e = cipher.update(k1x64);
    let mod3 = 0;
    for (let b = 0; b < 16; b++) mod3 += e[b];
    const hashName = mod3 % 3 === 0 ? 'sha256' : mod3 % 3 === 1 ? 'sha384' : 'sha512';
    k = crypto.createHash(hashName).update(e).digest();
    lastByte = e[e.length - 1];
    i++;
    if (i > 4096) break; // safety guard
  }
  return k.subarray(0, 32);
}

function aes256CbcZeroIvNoPadDecrypt(key: Buffer, data: Buffer): Buffer {
  const cipher = crypto.createDecipheriv('aes-256-cbc', key.subarray(0, 32), Buffer.alloc(16, 0));
  cipher.setAutoPadding(false);
  return Buffer.concat([cipher.update(data), cipher.final()]);
}

function verifyPermsR5R6(fileKey: Buffer, perms: Buffer | null): boolean {
  if (!perms || perms.length < 16) return true;
  try {
    const decipher = crypto.createDecipheriv('aes-256-ecb', fileKey.subarray(0, 32), null);
    decipher.setAutoPadding(false);
    const dec = Buffer.concat([decipher.update(perms.subarray(0, 16)), decipher.final()]);
    return dec.subarray(9, 12).toString('ascii') === 'adb';
  } catch {
    return false;
  }
}

function verifyR5OrR6Password(
  pwBytes: Buffer,
  R: number,
  U: Buffer,
  O: Buffer,
  UE: Buffer,
  OE: Buffer,
  Perms: Buffer | null
): Buffer | null {
  if (U.length < 48 || O.length < 48 || UE.length < 32 || OE.length < 32) return null;
  const u48 = U.subarray(0, 48);

  if (R === 5) {
    // Owner check
    const oHash = sha256(Buffer.concat([pwBytes, O.subarray(32, 40), u48]));
    if (crypto.timingSafeEqual(oHash, O.subarray(0, 32))) {
      const key = sha256(Buffer.concat([pwBytes, O.subarray(40, 48), u48]));
      const fk = aes256CbcZeroIvNoPadDecrypt(key, OE.subarray(0, 32));
      if (verifyPermsR5R6(fk, Perms)) return fk;
    }
    // User check
    const uHash = sha256(Buffer.concat([pwBytes, U.subarray(32, 40)]));
    if (crypto.timingSafeEqual(uHash, U.subarray(0, 32))) {
      const key = sha256(Buffer.concat([pwBytes, U.subarray(40, 48)]));
      const fk = aes256CbcZeroIvNoPadDecrypt(key, UE.subarray(0, 32));
      if (verifyPermsR5R6(fk, Perms)) return fk;
    }
    return null;
  }

  // R === 6
  const oHash = algo2B(pwBytes, O.subarray(32, 40), u48);
  if (crypto.timingSafeEqual(oHash, O.subarray(0, 32))) {
    const key = algo2B(pwBytes, O.subarray(40, 48), u48);
    const fk = aes256CbcZeroIvNoPadDecrypt(key, OE.subarray(0, 32));
    if (verifyPermsR5R6(fk, Perms)) return fk;
  }
  const uHash = algo2B(pwBytes, U.subarray(32, 40), Buffer.alloc(0));
  if (crypto.timingSafeEqual(uHash, U.subarray(0, 32))) {
    const key = algo2B(pwBytes, U.subarray(40, 48), Buffer.alloc(0));
    const fk = aes256CbcZeroIvNoPadDecrypt(key, UE.subarray(0, 32));
    if (verifyPermsR5R6(fk, Perms)) return fk;
  }
  return null;
}

function decryptDataWithKind(kind: CipherKind, key: Buffer, data: Buffer): Buffer {
  if (kind === 'IDENTITY' || data.length === 0) return data;
  if (kind === 'RC4') {
    return rc4(key, data);
  }
  if (data.length < 16) return Buffer.alloc(0);
  const iv = data.subarray(0, 16);
  const ct = data.subarray(16);
  if (ct.length === 0) return Buffer.alloc(0);
  const alg = kind === 'AESV2' ? 'aes-128-cbc' : 'aes-256-cbc';
  const k = kind === 'AESV2' ? key.subarray(0, 16) : key.subarray(0, 32);
  // Align to 16 bytes defensively if non-compliant trailer bytes exist
  const usableLen = ct.length - (ct.length % 16);
  if (usableLen === 0) return Buffer.alloc(0);
  const slice = ct.subarray(0, usableLen);
  try {
    const dec = crypto.createDecipheriv(alg, k, iv);
    return Buffer.concat([dec.update(slice), dec.final()]);
  } catch {
    const dec = crypto.createDecipheriv(alg, k, iv);
    dec.setAutoPadding(false);
    const raw = Buffer.concat([dec.update(slice), dec.final()]);
    const pad = raw[raw.length - 1];
    if (pad >= 1 && pad <= 16) {
      let valid = true;
      for (let i = 1; i <= pad; i++) {
        if (raw[raw.length - i] !== pad) {
          valid = false;
          break;
        }
      }
      if (valid) return raw.subarray(0, raw.length - pad);
    }
    return raw;
  }
}

function computeObjectKey(fileKey: Buffer, ref: PDFRef, kind: CipherKind): Buffer {
  if (kind === 'AESV3' || kind === 'IDENTITY') return fileKey;
  const objNum = ref.objectNumber;
  const genNum = ref.generationNumber;
  const extra = kind === 'AESV2' ? 9 : 5;
  const buf = Buffer.allocUnsafe(fileKey.length + extra);
  fileKey.copy(buf, 0);
  buf[fileKey.length] = objNum & 0xff;
  buf[fileKey.length + 1] = (objNum >> 8) & 0xff;
  buf[fileKey.length + 2] = (objNum >> 16) & 0xff;
  buf[fileKey.length + 3] = genNum & 0xff;
  buf[fileKey.length + 4] = (genNum >> 8) & 0xff;
  if (kind === 'AESV2') {
    buf[fileKey.length + 5] = 0x73; // 's'
    buf[fileKey.length + 6] = 0x41; // 'A'
    buf[fileKey.length + 7] = 0x6c; // 'l'
    buf[fileKey.length + 8] = 0x54; // 'T'
  }
  const len = Math.min(fileKey.length + 5, 16);
  return md5(buf).subarray(0, len);
}

function readPdfBytesValue(obj: PDFObject | undefined): Buffer {
  if (obj instanceof PDFString || obj instanceof PDFHexString) {
    return Buffer.from(obj.asBytes());
  }
  return Buffer.alloc(0);
}

function resolveCipherKindFromFilter(encryptDict: PDFDict, keyName: string, R: number): CipherKind {
  if (R < 4) return 'RC4';
  const filterObj = encryptDict.lookup(PDFName.of(keyName));
  if (!(filterObj instanceof PDFName)) return 'IDENTITY';
  if (filterObj === PDFName.of('Identity')) return 'IDENTITY';
  const cfDict = encryptDict.lookup(PDFName.of('CF'));
  if (cfDict instanceof PDFDict) {
    const sub = cfDict.lookup(filterObj);
    if (sub instanceof PDFDict) {
      const cfm = sub.lookup(PDFName.of('CFM'));
      if (cfm === PDFName.of('V2')) return 'RC4';
      if (cfm === PDFName.of('AESV2')) return 'AESV2';
      if (cfm === PDFName.of('AESV3')) return 'AESV3';
      if (cfm === PDFName.of('None')) return 'IDENTITY';
    }
  }
  return R >= 5 ? 'AESV3' : 'AESV2';
}

function decryptStringsInObject(obj: PDFObject, strKind: CipherKind, objKey: Buffer): PDFObject {
  if (strKind === 'IDENTITY') return obj;
  if (obj instanceof PDFString || obj instanceof PDFHexString) {
    const plain = decryptDataWithKind(strKind, objKey, Buffer.from(obj.asBytes()));
    return PDFHexString.of(plain.toString('hex'));
  }
  if (obj instanceof PDFArray) {
    for (let i = 0; i < obj.size(); i++) {
      const child = obj.get(i);
      const updated = decryptStringsInObject(child, strKind, objKey);
      if (updated !== child) {
        obj.set(i, updated);
      }
    }
    return obj;
  }
  if (obj instanceof PDFDict) {
    for (const [k, v] of obj.entries()) {
      const updated = decryptStringsInObject(v, strKind, objKey);
      if (updated !== v) {
        obj.set(k, updated);
      }
    }
    return obj;
  }
  if (obj instanceof PDFRawStream) {
    decryptStringsInObject(obj.dict, strKind, objKey);
    return obj;
  }
  return obj;
}

function extractCompressedObjStmStreams(
  pdfBytes: Buffer,
  context: PDFContext
): Array<{ ref: PDFRef; stream: PDFRawStream }> {
  const results: Array<{ ref: PDFRef; stream: PDFRawStream }> = [];
  const seen = new Set<string>();
  const latin = pdfBytes.toString('latin1');
  const objRegex = /(\d+)\s+(\d+)\s+obj\b/g;
  let match: RegExpExecArray | null;

  while ((match = objRegex.exec(latin)) !== null) {
    const idxAfterHeader = match.index + match[0].length;
    const probe = latin.slice(idxAfterHeader, idxAfterHeader + 450);
    if (!probe.includes('/ObjStm')) continue;
    const objNum = Number(match[1]);
    const genNum = Number(match[2]);
    const ref = PDFRef.of(objNum, genNum);
    if (seen.has(ref.toString())) continue;
    try {
      const parser = PDFObjectParser.forBytes(
        pdfBytes.subarray(idxAfterHeader),
        context
      );
      const parsed = parser.parseObject();
      if (
        parsed instanceof PDFRawStream &&
        parsed.dict.lookup(PDFName.of('Type')) === PDFName.of('ObjStm')
      ) {
        seen.add(ref.toString());
        results.push({ ref, stream: parsed });
      }
    } catch {
      // Ignore false-positive matches inside binary streams
    }
  }
  return results;
}

export async function nativeDecryptPdfBuffer(
  pdfBytes: Buffer,
  passwordCandidates: string[]
): Promise<{ ok: true; pdfBuffer: Buffer; matchedPassword: string } | { ok: false; passwordMatched: boolean }> {
  let context: PDFContext;
  try {
    context = await PDFParser.forBytesWithOptions(pdfBytes, Infinity, false, false).parseDocument();
  } catch {
    return { ok: false, passwordMatched: false };
  }

  const encryptRaw = context.trailerInfo.Encrypt;
  if (!encryptRaw) {
    // Not encrypted at all
    const out = Buffer.from(await PDFWriter.forContext(context, Infinity).serializeToBuffer());
    return { ok: true, pdfBuffer: out, matchedPassword: '' };
  }

  const encryptRef = encryptRaw instanceof PDFRef ? encryptRaw : null;
  const encryptDict = context.lookupMaybe(encryptRaw, PDFDict);
  if (!encryptDict) {
    return { ok: false, passwordMatched: false };
  }

  const filter = encryptDict.lookup(PDFName.of('Filter'));
  if (filter !== PDFName.of('Standard')) {
    return { ok: false, passwordMatched: false };
  }

  const VObj = encryptDict.lookup(PDFName.of('V'), PDFNumber);
  const RObj = encryptDict.lookup(PDFName.of('R'), PDFNumber);
  const PObj = encryptDict.lookup(PDFName.of('P'), PDFNumber);
  const LenObj = encryptDict.lookup(PDFName.of('Length'), PDFNumber);
  const V = VObj ? VObj.asNumber() : 0;
  const R = RObj ? RObj.asNumber() : 2;
  const P = PObj ? PObj.asNumber() : -4;
  const lengthBits = LenObj ? LenObj.asNumber() : R >= 5 ? 256 : R >= 3 ? 128 : 40;
  const keyLenBytes = V === 1 ? 5 : Math.max(5, Math.floor(lengthBits / 8));

  const emObj = encryptDict.lookup(PDFName.of('EncryptMetadata'));
  const encryptMetadata = emObj instanceof PDFBool ? emObj.asBoolean() : true;

  let id0: Buffer = Buffer.alloc(0);
  const idArr = context.lookupMaybe(context.trailerInfo.ID, PDFArray);
  if (idArr && idArr.size() > 0) {
    id0 = readPdfBytesValue(idArr.lookup(0));
  }

  const O = readPdfBytesValue(encryptDict.lookup(PDFName.of('O')));
  const U = readPdfBytesValue(encryptDict.lookup(PDFName.of('U')));
  const OE = readPdfBytesValue(encryptDict.lookup(PDFName.of('OE')));
  const UE = readPdfBytesValue(encryptDict.lookup(PDFName.of('UE')));
  const PermsRaw = encryptDict.lookup(PDFName.of('Perms'));
  const Perms = PermsRaw ? readPdfBytesValue(PermsRaw) : null;

  const pBuf = Buffer.alloc(4);
  pBuf.writeInt32LE(P | 0, 0);

  let fileKey: Buffer | null = null;
  let matchedPassword = '';

  for (const cand of passwordCandidates) {
    if (R >= 2 && R <= 4) {
      const encodings: BufferEncoding[] = ['latin1', 'utf8'];
      for (const enc of encodings) {
        const key = verifyPreR5Password(
          Buffer.from(cand, enc),
          O,
          U,
          pBuf,
          id0,
          R,
          keyLenBytes,
          encryptMetadata
        );
        if (key) {
          fileKey = key;
          matchedPassword = cand;
          break;
        }
      }
    } else if (R === 5 || R === 6) {
      const pwUtf8 = Buffer.from(cand, 'utf8').subarray(0, 127);
      const key = verifyR5OrR6Password(pwUtf8, R, U, O, UE, OE, Perms);
      if (key) {
        fileKey = key;
        matchedPassword = cand;
      }
    }
    if (fileKey) break;
  }

  if (!fileKey) {
    return { ok: false, passwordMatched: false };
  }

  const strKind = resolveCipherKindFromFilter(encryptDict, 'StrF', R);
  const stmKind = resolveCipherKindFromFilter(encryptDict, 'StmF', R);

  try {
    // 1) Decrypt all top-level indirect objects already in context
    for (const [ref, obj] of context.enumerateIndirectObjects()) {
      if (encryptRef && ref === encryptRef) continue;
      if (obj instanceof PDFRawStream) {
        const streamType = obj.dict.lookup(PDFName.of('Type'));
        const isMetadata = streamType === PDFName.of('Metadata');
        const isXRef = streamType === PDFName.of('XRef');

        if (!isXRef) {
          const strKey = computeObjectKey(fileKey, ref, strKind);
          decryptStringsInObject(obj.dict, strKind, strKey);

          if (!(isMetadata && !encryptMetadata) && stmKind !== 'IDENTITY') {
            const stmKey = computeObjectKey(fileKey, ref, stmKind);
            const decBytes = decryptDataWithKind(stmKind, stmKey, Buffer.from(obj.contents));
            (obj as any).contents = new Uint8Array(decBytes);
            obj.dict.set(PDFName.of('Length'), PDFNumber.of(decBytes.length));
          }
        }
      } else {
        const strKey = computeObjectKey(fileKey, ref, strKind);
        const updated = decryptStringsInObject(obj, strKind, strKey);
        if (updated !== obj) {
          context.assign(ref, updated);
        }
      }
    }

    // 2) Decrypt and expand any compressed /ObjStm streams if present
    if (pdfBytes.includes('/ObjStm')) {
      const objStms = extractCompressedObjStmStreams(pdfBytes, context);
      for (const { ref, stream } of objStms) {
        if (stmKind !== 'IDENTITY') {
          const stmKey = computeObjectKey(fileKey, ref, stmKind);
          const decBytes = decryptDataWithKind(stmKind, stmKey, Buffer.from(stream.contents));
          (stream as any).contents = new Uint8Array(decBytes);
          stream.dict.set(PDFName.of('Length'), PDFNumber.of(decBytes.length));
        }
        await PDFObjectStreamParser.forStream(stream).parseIntoContext();
      }
    }

    // 3) Remove Encrypt entry and object
    context.trailerInfo.Encrypt = undefined;
    if (encryptRef) {
      context.delete(encryptRef);
    }

    const outUint8 = await PDFWriter.forContext(context, Infinity).serializeToBuffer();
    const outBuffer = Buffer.from(outUint8);

    // 4) Validate output PDF opens cleanly without a password
    const verifyNoPw = await inspectPdfWithPdfJs(outBuffer, '');
    if (!verifyNoPw.ok) {
      return { ok: false, passwordMatched: true };
    }

    return { ok: true, pdfBuffer: outBuffer, matchedPassword };
  } catch {
    return { ok: false, passwordMatched: true };
  }
}

async function validateUnlockedPdfBytes(outBuf: Buffer): Promise<boolean> {
  if (!outBuf.length || outBuf.length < 32 || !outBuf.subarray(0, 1024).includes('%PDF-')) {
    return false;
  }
  const pdfJsOk = await inspectPdfWithPdfJs(outBuf, '');
  if (!pdfJsOk.ok || !pdfJsOk.pageCount || pdfJsOk.pageCount < 1) {
    return false;
  }
  try {
    const doc = await PDFDocument.load(outBuf, { ignoreEncryption: true, updateMetadata: false });
    if (doc.isEncrypted) return false;
  } catch {
    // pdfjs already verified readable unencrypted pages
  }
  return true;
}

async function runGhostscriptUnlock(
  srcPath: string,
  outPath: string,
  passwordCandidates: string[]
): Promise<{ ok: true; pdfBuffer: Buffer; engine: 'gs-legacy' } | { ok: false; passwordRejectedOnly: boolean }> {
  let sawPasswordRejection = false;
  let sawNonPasswordFailure = false;

  for (const cand of passwordCandidates) {
    // Pass password via safe PostScript hex literal (<[0-9a-f]+>) so quotes, @, and # never break gsargs.
    try {
      const pwEncodings = /[^\x00-\x7f]/.test(cand)
        ? [Buffer.from(cand, 'utf8'), Buffer.from(cand, 'latin1')]
        : [Buffer.from(cand, 'utf8')];

      for (const pwBuf of pwEncodings) {
        const gsArgs = [
          '-q',
          '-dNOPAUSE',
          '-dBATCH',
          '-dSAFER',
          '-sDEVICE=pdfwrite',
          `-sOutputFile=${outPath}`,
          ...(pwBuf.length > 0 ? ['-c', `/PDFPassword <${pwBuf.toString('hex')}> def`, '-f'] : []),
          srcPath,
        ];
        try {
          await execFileAsync('gs', gsArgs, { timeout: 60_000, maxBuffer: 8 * 1024 * 1024 });
          const outBuf = await fs.promises.readFile(outPath);
          if (await validateUnlockedPdfBytes(outBuf)) {
            return { ok: true, pdfBuffer: outBuf, engine: 'gs-legacy' };
          }
          sawNonPasswordFailure = true;
        } catch (err: any) {
          const msg = `${err?.stderr || ''}\n${err?.stdout || ''}\n${err?.message || ''}`;
          if (/password did not work|cannot decrypt|invalidfileaccess|incorrect password/i.test(msg)) {
            sawPasswordRejection = true;
          } else {
            sawNonPasswordFailure = true;
          }
        } finally {
          await fs.promises.unlink(outPath).catch(() => undefined);
        }
      }
    } catch {
      sawNonPasswordFailure = true;
    }
  }

  return {
    ok: false,
    passwordRejectedOnly: sawPasswordRejection && !sawNonPasswordFailure,
  };
}

export async function unlockPdfWorkflow(
  srcPath: string,
  outPath: string,
  pdfBytes: Buffer,
  rawPassword: string,
  requiresPassword: boolean
): Promise<PdfUnlockOutcome> {
  const candidates = rawPassword ? buildPasswordCandidates(rawPassword) : [''];

  // Step 1: Authoritative password verification via pdfjs-dist (supports R=2..6, SASLprep, UTF-8 & Latin-1)
  let pdfJsAccepted = false;
  let pdfJsRejectedAsWrong = false;
  const pdfJsOrderedCandidates: string[] = [];

  for (const cand of candidates) {
    const check = await inspectPdfWithPdfJs(pdfBytes, cand);
    if (check.ok) {
      pdfJsAccepted = true;
      pdfJsOrderedCandidates.push(cand);
      break;
    }
    if (check.incorrectPassword) {
      pdfJsRejectedAsWrong = true;
    }
  }

  const orderedCandidates =
    pdfJsOrderedCandidates.length > 0
      ? [...pdfJsOrderedCandidates, ...candidates.filter((c) => c !== pdfJsOrderedCandidates[0])]
      : candidates;

  // Step 2: Native Node.js lossless decryption (handles quotes/special chars/fonts cleanly)
  const nativeRes = await nativeDecryptPdfBuffer(pdfBytes, orderedCandidates);
  if (nativeRes.ok) {
    return {
      ok: true,
      status: 200,
      pdfBuffer: nativeRes.pdfBuffer,
      engine: 'native',
    };
  }

  // Step 3: Ghostscript dual-engine decryption (NEWPDF=true & NEWPDF=false)
  const gsRes = await runGhostscriptUnlock(srcPath, outPath, orderedCandidates);
  if (gsRes.ok) {
    return {
      ok: true,
      status: 200,
      pdfBuffer: gsRes.pdfBuffer,
      engine: gsRes.engine,
    };
  }

  // Step 4: Accurate error classification — never say "Incorrect password" if password was valid!
  if (pdfJsAccepted || nativeRes.passwordMatched) {
    return {
      ok: false,
      status: 422,
      error:
        'Your password was accepted, but this PDF uses an internal structure that could not be rewritten without encryption.',
    };
  }

  if (requiresPassword && (pdfJsRejectedAsWrong || gsRes.passwordRejectedOnly)) {
    return {
      ok: false,
      status: 401,
      error: 'Incorrect PDF password. Please check your password and try again.',
    };
  }

  return {
    ok: false,
    status: requiresPassword ? 401 : 422,
    error: requiresPassword
      ? 'Incorrect PDF password. Please check your password and try again.'
      : 'Could not unlock this PDF. If it uses an open/owner password, enter it above.',
  };
}
