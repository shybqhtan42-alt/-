import { ExamQuestion, ExamQuestionType } from '../types';

const ARABIC_TO_WESTERN_DIGITS: Record<string, string> = {
  '٠': '0',
  '١': '1',
  '٢': '2',
  '٣': '3',
  '٤': '4',
  '٥': '5',
  '٦': '6',
  '٧': '7',
  '٨': '8',
  '٩': '9',
};

function normalizeDigits(str: string): string {
  return (str || '').replace(/[٠-٩]/g, (d) => ARABIC_TO_WESTERN_DIGITS[d] || d);
}

function decodeXmlEntities(str: string): string {
  return (str || '')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, code) => String.fromCodePoint(Number(code)));
}

async function inflateStreamBytes(slice: Uint8Array, format: 'deflate-raw' | 'deflate'): Promise<Uint8Array | null> {
  try {
    if (typeof DecompressionStream === 'undefined') return null;
    const exactCopy = new Uint8Array(slice.byteLength);
    exactCopy.set(slice);
    const stream = new Blob([exactCopy]).stream().pipeThrough(new DecompressionStream(format));
    const buf = await new Response(stream).arrayBuffer();
    return new Uint8Array(buf);
  } catch {
    return null;
  }
}

/**
 * Extracts UTF-8 paragraphs cleanly from a Word (.docx) ZIP archive directly inside the browser.
 */
export async function extractTextFromDocxFileBrowser(file: File): Promise<string> {
  try {
    const ab = await file.arrayBuffer();
    const bytes = new Uint8Array(ab);
    const view = new DataView(ab);

    let eocdOffset = -1;
    for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 65558); i--) {
      if (view.getUint32(i, true) === 0x06054b50) {
        eocdOffset = i;
        break;
      }
    }
    if (eocdOffset === -1) return '';

    const totalEntries = view.getUint16(eocdOffset + 10, true);
    const cdOffset = view.getUint32(eocdOffset + 16, true);
    let cursor = cdOffset;
    const decoder = new TextDecoder('utf-8');
    const xmlParts: string[] = [];

    for (let idx = 0; idx < totalEntries && cursor + 46 <= bytes.length; idx++) {
      if (view.getUint32(cursor, true) !== 0x02014b50) break;
      const compressionMethod = view.getUint16(cursor + 10, true);
      const compressedSize = view.getUint32(cursor + 20, true);
      const fileNameLen = view.getUint16(cursor + 28, true);
      const extraLen = view.getUint16(cursor + 30, true);
      const commentLen = view.getUint16(cursor + 32, true);
      const localHeaderOffset = view.getUint32(cursor + 42, true);
      const fileName = decoder.decode(bytes.subarray(cursor + 46, cursor + 46 + fileNameLen));
      cursor += 46 + fileNameLen + extraLen + commentLen;

      if (fileName === 'word/document.xml' || /^word\/(footnotes|endnotes)\.xml$/i.test(fileName)) {
        if (localHeaderOffset + 30 <= bytes.length && view.getUint32(localHeaderOffset, true) === 0x04034b50) {
          const lhNameLen = view.getUint16(localHeaderOffset + 26, true);
          const lhExtraLen = view.getUint16(localHeaderOffset + 28, true);
          const dataStart = localHeaderOffset + 30 + lhNameLen + lhExtraLen;
          const rawSlice = bytes.subarray(dataStart, dataStart + compressedSize);
          let xmlBytes: Uint8Array | null = null;
          if (compressionMethod === 8) {
            xmlBytes = await inflateStreamBytes(rawSlice, 'deflate-raw');
          } else if (compressionMethod === 0) {
            xmlBytes = rawSlice;
          }
          if (xmlBytes) {
            xmlParts.push(decoder.decode(xmlBytes));
          }
        }
      }
    }

    if (xmlParts.length === 0) return '';
    return decodeXmlEntities(
      xmlParts
        .join('\n')
        .replace(/<\/w:p>/g, '\n')
        .replace(/<\/w:tr>/g, '\n')
        .replace(/<w:br[^>]*\/>/g, '\n')
        .replace(/<w:tab[^>]*\/>/g, '\t')
        .replace(/<[^>]+>/g, '')
    )
      .replace(/[ ]{2,}/g, ' ')
      .replace(/\t{2,}/g, '\t')
      .replace(/\n{3,}/g, '\n\n')
      .trim();
  } catch (err) {
    console.warn('Browser DOCX extraction error:', err);
    return '';
  }
}

function parseCMapText(cmapStr: string, cmapDict: Map<string, string>) {
  // Parse beginbfchar ... endbfchar
  const charBlocks = cmapStr.match(/beginbfchar([\s\S]*?)endbfchar/g) || [];
  for (const blk of charBlocks) {
    const pairs = blk.matchAll(/<([0-9a-fA-F]+)>\s*<([0-9a-fA-F]+)>/g);
    for (const m of pairs) {
      const src = m[1].toUpperCase();
      const dstHex = m[2];
      let decoded = '';
      for (let i = 0; i < dstHex.length; i += 4) {
        const code = parseInt(dstHex.slice(i, i + 4), 16);
        if (!Number.isNaN(code) && code > 0) decoded += String.fromCharCode(code);
      }
      if (decoded) cmapDict.set(src, decoded);
    }
  }

  // Parse beginbfrange ... endbfrange
  const rangeBlocks = cmapStr.match(/beginbfrange([\s\S]*?)endbfrange/g) || [];
  for (const blk of rangeBlocks) {
    const lines = blk.split(/\r?\n/);
    for (const line of lines) {
      const m = line.match(/<([0-9a-fA-F]+)>\s*<([0-9a-fA-F]+)>\s*<([0-9a-fA-F]+)>/);
      if (m) {
        const start = parseInt(m[1], 16);
        const end = parseInt(m[2], 16);
        const hexLen = m[1].length;
        let dstStart = parseInt(m[3], 16);
        for (let code = start; code <= end && code - start < 512; code++, dstStart++) {
          const srcKey = code.toString(16).toUpperCase().padStart(hexLen, '0');
          cmapDict.set(srcKey, String.fromCharCode(dstStart));
        }
      }
    }
  }
}

function decodePdfHexString(hex: string, cmapDict: Map<string, string>): string {
  const clean = hex.replace(/\s+/g, '').toUpperCase();
  if (!clean) return '';

  // Direct UTF-16BE BOM check
  if (clean.startsWith('FEFF')) {
    let out = '';
    for (let i = 4; i + 3 < clean.length; i += 4) {
      out += String.fromCharCode(parseInt(clean.slice(i, i + 4), 16));
    }
    return out;
  }

  // Try 4-digit glyph CMap lookup first (standard for Arabic PDFs)
  if (cmapDict.size > 0 && clean.length % 4 === 0) {
    let mapped = '';
    let hits = 0;
    for (let i = 0; i < clean.length; i += 4) {
      const key = clean.slice(i, i + 4);
      const val = cmapDict.get(key);
      if (val !== undefined) {
        mapped += val;
        hits++;
      } else {
        const key2 = key.slice(2);
        if (cmapDict.has(key2)) {
          mapped += cmapDict.get(key2);
          hits++;
        }
      }
    }
    if (hits > 0) return mapped;
  }

  // Try 2-digit glyph CMap or ASCII
  let out = '';
  for (let i = 0; i + 1 < clean.length; i += 2) {
    const byteHex = clean.slice(i, i + 2);
    if (cmapDict.has(byteHex)) {
      out += cmapDict.get(byteHex);
    } else {
      const b = parseInt(byteHex, 16);
      if (b >= 32 && b <= 126) out += String.fromCharCode(b);
    }
  }
  return out;
}

function decodePdfLiteralString(raw: string): string {
  return raw
    .replace(/\\n/g, '\n')
    .replace(/\\r/g, '\r')
    .replace(/\\t/g, ' ')
    .replace(/\\\(/g, '(')
    .replace(/\\\)/g, ')')
    .replace(/\\\\/g, '\\')
    .replace(/\\([0-7]{1,3})/g, (_, oct) => String.fromCharCode(parseInt(oct, 8)));
}

/**
 * Detects encoded/Identity-H PDF glyph streams (e.g. "Q@<y+3;U_l7u!pW%kZ") so corrupted text is rejected cleanly.
 */
export function isGarbageExtractedText(text: string): boolean {
  const clean = (text || '').trim();
  if (!clean) return true;
  const nonWs = clean.replace(/\s+/g, '');
  if (nonWs.length < 4) return true;

  const arabicCount = (nonWs.match(/[\u0600-\u06FF]/g) || []).length;
  const weirdSymbolsCount = (nonWs.match(/[@#$%^&*~\\`|_=+<>]/g) || []).length;

  // Check tokens mixing ASCII letters with punctuation/symbols like Q@<y+3;U_l7u!
  const tokens = clean.split(/\s+/).filter(Boolean);
  let gibberishTokens = 0;
  for (const tok of tokens) {
    if (/[a-zA-Z]/.test(tok) && /[@#$%^&*<>~`|_=+!?;{}\[\]]/.test(tok) && !/^https?:\/\//i.test(tok)) {
      gibberishTokens++;
    }
  }

  if (tokens.length > 0 && gibberishTokens / tokens.length > 0.14) return true;
  if (weirdSymbolsCount / nonWs.length > 0.08 && arabicCount / nonWs.length < 0.35) return true;

  const meaningfulChars = (clean.match(/[\u0600-\u06FFa-zA-Z0-9]/g) || []).length;
  if (meaningfulChars < 4) return true;

  return false;
}

/**
 * Extracts readable Arabic/English text from text-based PDF files directly in the browser.
 */
export async function extractTextFromPdfFileBrowser(file: File): Promise<string> {
  try {
    const ab = await file.arrayBuffer();
    const bytes = new Uint8Array(ab);
    const latin1 = new TextDecoder('latin1').decode(bytes);
    const cmapDict = new Map<string, string>();
    const streamContents: string[] = [];

    const streamRegex = /stream(?:\r\n|\r|\n)([\s\S]*?)(?:\r\n|\r|\n)?endstream/g;
    let match: RegExpExecArray | null;
    while ((match = streamRegex.exec(latin1)) !== null) {
      const startIdx = match.index + match[0].indexOf(match[1]);
      const endIdx = startIdx + match[1].length;
      const rawSlice = bytes.subarray(startIdx, endIdx);

      const headerContext = latin1.slice(Math.max(0, match.index - 240), match.index);
      let decodedStr = '';

      if (/\/FlateDecode/i.test(headerContext)) {
        const inflated =
          (await inflateStreamBytes(rawSlice, 'deflate')) ||
          (await inflateStreamBytes(rawSlice, 'deflate-raw'));
        if (inflated) {
          decodedStr = new TextDecoder('latin1').decode(inflated);
        }
      } else {
        decodedStr = match[1];
      }

      if (!decodedStr) continue;
      if (decodedStr.includes('beginbfchar') || decodedStr.includes('beginbfrange')) {
        parseCMapText(decodedStr, cmapDict);
      } else if (decodedStr.includes('BT') && (decodedStr.includes('Tj') || decodedStr.includes('TJ'))) {
        streamContents.push(decodedStr);
      }
    }

    const lines: string[] = [];
    for (const content of streamContents) {
      let currentLine = '';
      let lastY: number | null = null;
      const tokenRegex =
        /(\((?:\\.|[^\\)])*\)|<[0-9a-fA-F\s]+>)\s*(Tj|'|")|\[((?:[^\]])*)\]\s*TJ|(-?\d+(?:\.\d+)?)\s+(-?\d+(?:\.\d+)?)\s+(?:Td|TD)|-?\d+(?:\.\d+)?\s+-?\d+(?:\.\d+)?\s+-?\d+(?:\.\d+)?\s+-?\d+(?:\.\d+)?\s+(-?\d+(?:\.\d+)?)\s+(-?\d+(?:\.\d+)?)\s+Tm|\bT\*|\bET/g;
      let tok: RegExpExecArray | null;
      while ((tok = tokenRegex.exec(content)) !== null) {
        if (tok[0] === 'T*' || tok[0] === 'ET') {
          if (currentLine.trim()) lines.push(currentLine.trim());
          currentLine = '';
          if (tok[0] === 'ET') lastY = null;
          continue;
        }
        if (tok[4] !== undefined && tok[5] !== undefined) {
          const dx = parseFloat(tok[4]);
          const dy = parseFloat(tok[5]);
          if (Math.abs(dy) >= 2) {
            if (currentLine.trim()) lines.push(currentLine.trim());
            currentLine = '';
          } else if (Math.abs(dx) >= 4 && currentLine && !currentLine.endsWith(' ')) {
            currentLine += ' ';
          }
          continue;
        }
        if (tok[6] !== undefined && tok[7] !== undefined) {
          const yVal = parseFloat(tok[7]);
          if (lastY !== null && Math.abs(yVal - lastY) >= 2) {
            if (currentLine.trim()) lines.push(currentLine.trim());
            currentLine = '';
          } else if (lastY !== null && currentLine && !currentLine.endsWith(' ')) {
            currentLine += ' ';
          }
          lastY = yVal;
          continue;
        }
        if (tok[1]) {
          const piece = tok[1].startsWith('<')
            ? decodePdfHexString(tok[1].slice(1, -1), cmapDict)
            : decodePdfLiteralString(tok[1].slice(1, -1));
          currentLine += piece;
        } else if (tok[3]) {
          const arrItems = tok[3].matchAll(/\((?:\\.|[^\\)])*\)|<[0-9a-fA-F\s]+>|-?\d+(?:\.\d+)?/g);
          for (const it of arrItems) {
            const rawItem = it[0];
            if (rawItem.startsWith('(') || rawItem.startsWith('<')) {
              currentLine += rawItem.startsWith('<')
                ? decodePdfHexString(rawItem.slice(1, -1), cmapDict)
                : decodePdfLiteralString(rawItem.slice(1, -1));
            } else {
              const kern = parseFloat(rawItem);
              if (!Number.isNaN(kern) && kern <= -120 && currentLine && !currentLine.endsWith(' ')) {
                currentLine += ' ';
              }
            }
          }
        }
      }
      if (currentLine.trim()) lines.push(currentLine.trim());
    }

    const rawJoined = lines
      .join('\n')
      .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g, '')
      .trim();

    // Reject Arabic Presentation Forms (FE70-FEFC / FB50-FDFF) before NFKC because PDF visual glyph streams emit reversed/disconnected Arabic
    const presentationFormMatches = rawJoined.match(/[\uFB50-\uFDFF\uFE70-\uFEFC]/g) || [];
    const rawArabicLetters = (rawJoined.match(/[\u0600-\u06FF\uFB50-\uFDFF\uFE70-\uFEFC]/g) || []).length;
    if (
      presentationFormMatches.length >= 6 ||
      (rawArabicLetters > 20 && presentationFormMatches.length / rawArabicLetters > 0.02)
    ) {
      return '';
    }

    const joined = rawJoined.normalize('NFKC').trim();
    if (!joined || isGarbageExtractedText(joined)) {
      return '';
    }

    const tokens = joined.split(/\s+/).filter(Boolean);
    const nonWs = joined.replace(/\s+/g, '');
    const arabicCount = (nonWs.match(/[\u0600-\u06FF]/g) || []).length;

    // Reject spaced single Arabic letters (تباعد حروف)
    const spacedArabicRuns = joined.match(/(?:^|\s)[\u0621-\u064A](?:\s+[\u0621-\u064A]){2,}(?=\s|$)/g) || [];
    const arabicWordTokens = tokens.filter((t) => /^[\u0621-\u064A\u064B-\u065F]+$/.test(t));
    const singleLetterArabicTokens = arabicWordTokens.filter((t) => t.length === 1);
    if (
      spacedArabicRuns.length >= 3 ||
      (arabicWordTokens.length >= 16 && singleLetterArabicTokens.length / arabicWordTokens.length > 0.25)
    ) {
      return '';
    }

    // Reject visually reversed RTL Arabic lines
    if (arabicCount >= 20) {
      const reversedHints = (
        joined.match(
          /(?:^|\s)(?:يف|نم|ىلع|ىلإ|ىلا|ام|وه|يه|لاؤسلا|ةباجإلا|ةباجالا|رتخا|ححص|أطخ|اطخ|ةلودلا|ةيدوعسلا|ىلوألا|ىلولا|مامإلا|مامالا|زيزعلادبع|دمحم|دوعس|ماع|ىتم|نيب)(?=\s|$)/g
        ) || []
      ).length;
      const forwardHints = (
        joined.match(
          /(?:^|\s)(?:في|من|على|إلى|الى|ما|هو|هي|السؤال|الإجابة|الاجابة|اختر|صح|خطأ|خطا|الدولة|السعودية|الأولى|الاولى|الإمام|الامام|عبدالعزيز|محمد|سعود|عام|متى|بين)(?=\s|$)/g
        ) || []
      ).length;
      if (reversedHints >= 3 && reversedHints >= Math.max(3, Math.floor(forwardHints * 0.6))) {
        return '';
      }
    }

    return joined;
  } catch (err) {
    console.warn('Browser PDF extraction error:', err);
    return '';
  }
}

function detectSectionTypeHint(line: string): ExamQuestionType | 'section_break' | null {
  const clean = line.trim();
  if (!clean || clean.length > 180) return null;
  // Never treat numbered items (except explicit section headers), blanks, or inline options as section headers
  const startsSectionWord =
    /^(?:السؤال\s*(?:الأول|الثاني|الثالث|الرابع|الخامس|السادس|السابع|الثامن)|أولاً|ثانياً|ثالثاً|رابعاً|خامساً|سادساً|سابعاً|ثامناً|القسم|نوع|[A-Z]\.|Section\s*\d)/i.test(
      clean
    );
  if (/^(?:س\s*|Q\s*)?[\(\[]?\d+[\)\]]?\s*[\-\.\:\)\/]/i.test(clean) && !startsSectionWord) return null;
  if (/[؟?]/.test(clean) && !startsSectionWord) return null;
  if (/_{3,}|\.{4,}|…{2,}/.test(clean)) return null;
  if (
    !startsSectionWord &&
    !/(?:صل|طابق|زاوج|اربط|العمود)/i.test(clean) &&
    /[\(\[]?\s*[أاaA]\s*[\)\.\-\:\/\]].+[\(\[]?\s*[بbB]\s*[\)\.\-\:\]/]/.test(clean)
  ) {
    return null;
  }

  // Standalone ordinal-only heading line (e.g. "السؤال الثاني:") acts as section divider
  if (
    /^(?:السؤال\s*(?:الأول|الثاني|الثالث|الرابع|الخامس|السادس|السابع|الثامن)|أولاً|ثانياً|ثالثاً|رابعاً|خامساً|سادساً|سابعاً|ثامناً)\s*[:\-]?\s*$/i.test(
      clean
    )
  ) {
    return 'section_break';
  }

  const looksHeader = startsSectionWord || clean.endsWith(':') || clean.length <= 135;
  if (!looksHeader) return null;

  if (/(صح\s*(?:أو|او|و|أم|ام|\/|\\)\s*خط[أا]|صواب\s*(?:أو|او|و|أم|ام|\/|\\)\s*خط[أا]|الصح\s*والخط[أا]|الصواب\s*والخط[أا]|ضع\s*علامة.*(?:صح|صواب|خط[أا]|✓|✗|✔|✘|√|×|\(|\[)|[أا]جب\s*ب[ـ\s]*\(?\s*صح|عبارات\s*صحيحة|True\s*(?:or|\/)\s*False)/i.test(clean)) {
    return 'true_false';
  }
  if (/(اختر\s*ال[إا]جابة|اختيار\s*من\s*متعدد|اختر\s*الصحيح|اختر\s*الحرف|ضع\s*دائرة|ظلل|Multiple\s*Choice|Choose\s*the\s*correct)/i.test(clean)) {
    return 'mcq';
  }
  if (/((?:^|[\s:\-])صل\s*(?:العمود|من|بين|كل|ما|الكلمات?|العبارات?|الجمل|[^\s]+)|مزاوجة|زاوج|طابق|اربط\s*بين|العمود\s*\(\s*أ\s*\)|Match)/i.test(clean)) {
    return 'matching';
  }
  if (/(صندوق\s*الكلمات|اختر\s*(?:الكلمة|مما|من)\s*(?:بين\s*القوسين|القوسين|الصندوق|الكلمات)|بنك\s*الكلمات|Word\s*Bank)/i.test(clean)) {
    return 'word_bank';
  }
  if (/(رت[ّب]ب?\s*(?:ما\s*يلي|ما\s*يأتي|الأحداث|الكلمات|الخطوات|تصاعديا|تنازليا|العبارات)|الترتيب|Order|Arrange)/i.test(clean)) {
    return 'ordering';
  }
  if (/([أا]كمل\s*(?:الفراغ|الفراغات|العبارات|الجمل|ما\s*يلي|ما\s*يأتي)|امل[أا]\s*الفراغ|Fill\s*in)/i.test(clean)) {
    return 'fill_blank';
  }
  if (/(ال?[أا]سئلة\s*(?:ال)?مقالية|(?:ال)?مقالي(?:ة)?|[أا]جب\s*(?:عن\s*(?:ال[أا]سئلة|السؤال)|عما\s*يلي|عما\s*يأتي)|علل\s*(?:لما\s*يأتي|ما\s*يلي)|اذكر\s*(?:ما\s*يلي|أهم|كل)|قارن\s*بين|عرف\s*(?:المصطلح|المفاهيم|ما\s*يلي|كلا)|وضح\s*(?:المقصود|ما\s*يلي)|المصطلح\s*العلمي|Short\s*Answer|Essay)/i.test(clean)) {
    return 'essay';
  }
  return null;
}

function splitOptionSegments(rawTail: string): string[] {
  const normalizedTail = rawTail.normalize('NFKC').trim();
  if (!normalizedTail) return [];
  const parts = normalizedTail
    .split(/\s+(?=[\(\[]?\s*[أابجدهوa-fA-F]\s*[\)\.\-\:\/\]](?:\s|$))/)
    .map((segment) =>
      segment
        .replace(/^[\(\[]?\s*[أابجدهوa-fA-F]\s*[\)\.\-\:\/\]](?:\s+|$)/, '')
        .trim()
    )
    .filter(Boolean);
  return parts;
}

function isOptionLine(line: string): string[] | null {
  const norm = normalizeDigits(line.normalize('NFKC')).trim();
  const singleMatch = norm.match(/^[\(\[]?\s*([أابجدهوa-fA-F])\s*[\)\.\-\:\/\]](?:\s*(.+))$/);
  if (singleMatch && singleMatch[2].trim().length > 0) {
    const parts = splitOptionSegments(norm);
    return parts.length > 0 ? parts : [singleMatch[2].trim()];
  }
  return null;
}

function extractInlineOptions(text: string): { prompt: string; options: string[] } {
  const normText = text.normalize('NFKC');
  const optStartRegex = /\s+[\(\[]?\s*[أاaA]\s*[\)\.\-\:\/\]]\s*/;
  const idx = normText.search(optStartRegex);
  if (idx < 1) {
    return { prompt: text.trim(), options: [] };
  }
  const tail = normText.slice(idx);
  const hasSecond = /\s+[\(\[]?\s*[بbB]\s*[\)\.\-\:\/\]]\s*/.test(tail);
  if (!hasSecond) {
    return { prompt: text.trim(), options: [] };
  }
  const promptPart = text.slice(0, idx).trim();
  const opts = splitOptionSegments(tail);
  return opts.length >= 2 ? { prompt: promptPart, options: opts } : { prompt: text.trim(), options: [] };
}

function extractInlineTrueFalseInfo(text: string): {
  prompt: string;
  isTrueFalse: boolean;
  detectedAnswer: string;
} {
  let clean = text.trim();
  let isTrueFalse = false;
  let detectedAnswer = '';

  const tfBracketEnd = clean.match(/[\(\[]\s*([✓✗✔✘√×]|صح|خطأ|صواب|خطا|ص|خ|T|F)?\s*[\)\]]\s*$/i);
  if (tfBracketEnd) {
    isTrueFalse = true;
    const mark = (tfBracketEnd[1] || '').trim();
    if (/^(✓|✔|√|صح|صواب|ص|T)$/i.test(mark)) detectedAnswer = 'صح';
    else if (/^(✗|✘|×|خطأ|خطا|خ|F)$/i.test(mark)) detectedAnswer = 'خطأ';
    clean = clean.slice(0, tfBracketEnd.index).trim();
  }

  const tfInlineChoice = clean.match(
    /[\(\[]?\s*(?:(?:صح|صواب)\s*[/\\أوامو]+\s*(?:خطأ|خطا)|[✓✔√]\s*[/\\أو\-]+\s*[✗✘×]|ص\s*[/\\\-]\s*خ|T\s*[/\\]\s*F|True\s*(?:or|\/)\s*False)\s*[\)\]]?\s*$/i
  );
  if (tfInlineChoice) {
    isTrueFalse = true;
    clean = clean.slice(0, tfInlineChoice.index).trim();
  }

  return { prompt: clean, isTrueFalse, detectedAnswer };
}

function classifyQuestion(
  prompt: string,
  options: string[],
  sectionHint: ExamQuestionType | null
): ExamQuestionType {
  if (options.length >= 2) {
    const normalizedOpts = options.map((o) => o.trim());
    if (
      normalizedOpts.length === 2 &&
      normalizedOpts.some((o) => /^(صح|صواب|true|✓|✔|√|ص)$/i.test(o)) &&
      normalizedOpts.some((o) => /^(خطأ|خطا|false|✗|✘|×|خ)$/i.test(o))
    ) {
      return 'true_false';
    }
    return sectionHint === 'word_bank' ? 'word_bank' : 'mcq';
  }
  if (
    /[\(\[]?\s*(?:صح|صواب)\s*[/\\أوامو]+\s*(?:خطأ|خطا)\s*[\)\]]?|[\(\[]\s*[✓✗✔✘√×]?\s*[\)\]]\s*$/i.test(prompt)
  ) {
    return 'true_false';
  }
  if (sectionHint && sectionHint !== 'mcq') return sectionHint;
  if (/_{3,}|\.{4,}|…{2,}|[أا]كمل/.test(prompt)) return 'fill_blank';
  if (/^(رت[ّب]ب?|ما ترتيب)/.test(prompt)) return 'ordering';
  if (/^(صل|طابق|زاوج)/.test(prompt)) return 'matching';
  if (/صندوق الكلمات|مما بين القوسين/.test(prompt)) return 'word_bank';
  return 'essay';
}

function normalizeArabicComparison(str: string): string {
  return normalizeDigits((str || '').normalize('NFKC'))
    .replace(/[\u200B-\u200F\u202A-\u202E\u2066-\u2069\u061C\uFEFF]/g, '')
    .replace(/٪/g, '%')
    .replace(/٫/g, '.')
    .replace(/[٬،]/g, ',')
    .replace(/[\u064B-\u065F\u0670\u0640]/g, '')
    .replace(/[أإآ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

function resolveCleanAnswer(qType: ExamQuestionType, rawAnswer: string, options: string[]): string {
  const clean = normalizeDigits((rawAnswer || '').normalize('NFKC'))
    .replace(/[\u200B-\u200F\u202A-\u202E\u2066-\u2069\u061C\uFEFF]/g, '')
    .trim();
  if (!clean) return '';
  if (qType === 'true_false') {
    if (/^(صح|صواب|true|t|✓|✔|√|نعم|ص|أ|ا|1)$/i.test(clean.replace(/[\(\)\.\-\:\s]/g, ''))) return 'صح';
    if (/^(خطأ|خطا|false|f|✗|✘|×|لا|خ|ب|2)$/i.test(clean.replace(/[\(\)\.\-\:\s]/g, ''))) return 'خطأ';
  }
  if (qType === 'mcq' && options.length >= 2) {
    const stripped = clean.replace(/^[\(\[]?\s*[أابجدهوa-fA-F1-6]\s*[\)\.\-\:\/\]]\s*/, '').trim();
    const normStripped = normalizeArabicComparison(stripped);
    const exactMatch = options.find((opt) => normalizeArabicComparison(opt) === normStripped);
    if (exactMatch) return exactMatch;

    const compact = (s: string) => normalizeArabicComparison(s).replace(/[\s\(\)\[\]\{\}\.\-\:\;\,\_\/\%]+/g, '');
    const compactStripped = compact(stripped);
    if (compactStripped) {
      const compactMatch = options.find((opt) => compact(opt) === compactStripped);
      if (compactMatch) return compactMatch;
    }

    const letter = clean.replace(/[\(\)\.\-\:\s]/g, '').toLowerCase();
    const map: Record<string, number> = {
      أ: 0, ا: 0, a: 0,
      ب: 1, b: 1,
      ج: 2, c: 2,
      د: 3, d: 3,
      'هـ': 4, ه: 4, e: 4,
      و: 5, f: 5,
    };
    const optsHaveDigits = options.some((opt) => /\d/.test(normalizeArabicComparison(opt)));
    if (!optsHaveDigits && /^[1-6]$/.test(letter)) {
      const idx = parseInt(letter, 10) - 1;
      if (options[idx]) return options[idx];
    }
    if (letter in map && options[map[letter]]) {
      return options[map[letter]];
    }
    const partialMatch = options.find((opt) => {
      const nOpt = normalizeArabicComparison(opt);
      return nOpt.length >= 2 && normStripped.length >= 2 && (nOpt.includes(normStripped) || normStripped.includes(nOpt));
    });
    return partialMatch || stripped;
  }
  return clean;
}

/**
 * Normalizes orphan table-cell numbers and standalone True/False checkboxes onto their adjacent lines.
 */
function preprocessExamLines(rawText: string): string[] {
  const rawLines = (rawText || '')
    .replace(/\r\n/g, '\n')
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);

  const merged: string[] = [];
  for (let i = 0; i < rawLines.length; i++) {
    const line = rawLines[i];
    const normLine = normalizeDigits(line.normalize('NFKC'));

    // Standalone number token from a Word/PDF table cell e.g. "1" or "1-" or "(1)" -> join onto next line
    const orphanNum = normLine.match(/^(?:س\s*|Q\s*)?[\(\[]?(\d{1,4})[\)\]]?\s*[\-\.\:\)\/]?\s*$/i);
    if (orphanNum && i + 1 < rawLines.length) {
      const nextLine = rawLines[i + 1];
      if (!detectSectionTypeHint(normalizeDigits(nextLine.normalize('NFKC')))) {
        merged.push(`${orphanNum[1]}- ${nextLine}`);
        i += 1;
        continue;
      }
    }

    // Standalone T/F checkbox cell e.g. "( )", "( ✓ )", "( √ )", "( صح / خطأ )" -> attach to previous line
    const orphanTfBox = normLine.match(
      /^[\(\[]\s*(?:[✓✗✔✘√×]|صح|خطأ|صواب|خطا|ص|خ|T|F|صح\s*[/\\أو]+\s*خطأ|[✓✔√]\s*[/\\]\s*[✗✘×])?\s*[\)\]]$/i
    );
    if (orphanTfBox && merged.length > 0 && !detectSectionTypeHint(normalizeDigits(merged[merged.length - 1].normalize('NFKC')))) {
      merged[merged.length - 1] = `${merged[merged.length - 1]} ${line}`;
      continue;
    }

    merged.push(line);
  }
  return merged;
}

function isMarksBadgeLine(normLine: string): boolean {
  return /^(?:\d+(?:[\.,]\d+)?\s*(?:درجة|درجات|marks?|pts?)|درجتان|درجة\s*واحدة|الدرجات?)\s*$/i.test(
    normLine.trim()
  );
}

function isMatchingColumnHeaderLine(normLine: string): boolean {
  const clean = normLine.trim();
  const singleCol =
    /^[\(\[\{]?\s*(?:العمود|القائمة|المجموعة)?\s*[\(\[]?\s*(?:أ|ب|الأول|الثاني|A|B)\s*[\)\]\}]?\s*[:\-]?\s*$/i;
  const pairCol =
    /^(?:[\(\[]?\s*(?:العمود|القائمة|المجموعة)?\s*[\(\[]?\s*(?:أ|الأول|A)\s*[\)\]]?)\s*[\t\s\|]+\s*(?:[\(\[]?\s*(?:العمود|القائمة|المجموعة)?\s*[\(\[]?\s*(?:ب|الثاني|B)\s*[\)\]]?)\s*$/i;
  return singleCol.test(clean) || pairCol.test(clean);
}

function isPureBoxOrDotsLine(normLine: string): boolean {
  return /^[\.\s\[\]\(\)_…\-]+$/.test(normLine.trim());
}

function cleanMatchingSideText(text: string): string {
  return (text || '')
    .replace(/^[\(\[]\s*[\._…\s]{2,}\s*[\)\]]\s*/g, '')
    .replace(/^\.{3,}\s*/g, '')
    .replace(/\s*[\(\[]\s*[\._…\s]{2,}\s*[\)\]]$/g, '')
    .replace(/\s*\.{3,}$/g, '')
    .trim();
}

function splitMatchingPairLine(raw: string): { left: string; right: string } | null {
  const trimmed = (raw || '').trim();
  if (!trimmed) return null;

  if (trimmed.includes('\t')) {
    const parts = trimmed
      .split(/\t+/)
      .map((p) => cleanMatchingSideText(p))
      .filter((p) => p.length > 0 && !isPureBoxOrDotsLine(p));
    if (parts.length >= 2) {
      return { left: parts[0], right: parts.slice(1).join(' ') };
    }
  }

  const sepMatch = trimmed.match(
    /^(.+?)\s*(?:[\(\[]\s*[\._…\s]{2,}\s*[\)\]]|\.{3,}|_{3,}|[↔←→]|->|=>|—|–)\s*(.+)$/
  );
  if (sepMatch) {
    const left = cleanMatchingSideText(sepMatch[1]);
    const right = cleanMatchingSideText(sepMatch[2]);
    if (left.length >= 1 && right.length >= 1 && !isPureBoxOrDotsLine(left) && !isPureBoxOrDotsLine(right)) {
      return { left, right };
    }
  }

  return null;
}

/**
 * Parses raw Arabic/English document text into structured, verbatim ExamQuestions
 * preserving the author's exact wording character-for-character while classifying accurately.
 */
export function parseQuestionsFromText(rawText: string): ExamQuestion[] {
  const lines = preprocessExamLines(rawText);

  let currentHint: ExamQuestionType | null = null;
  let currentPrompt = '';
  let currentOptions: string[] = [];
  let currentMatchingRight: string[] = [];
  let currentAnswer = '';
  let currentSourceNumber: number | undefined;
  const seen = new Set<string>();
  const results: ExamQuestion[] = [];

  const flushCurrent = () => {
    const rawPrompt = currentPrompt.trim();
    if (rawPrompt.length >= 1 && /[A-Za-z0-9\u0600-\u06FF]/.test(rawPrompt)) {
      let workingPrompt = rawPrompt;
      let inlineAns = currentAnswer;
      const inlineAnsMatch = workingPrompt.match(/[\(\[]\s*(?:الإجابة|الجواب|الحل)\s*[:\-]\s*([^\)\]]+)[\)\]]\s*$/i);
      if (inlineAnsMatch) {
        if (!inlineAns) inlineAns = inlineAnsMatch[1].trim();
        workingPrompt = workingPrompt.slice(0, inlineAnsMatch.index).trim();
      }

      const { prompt: extractedPrompt, options: extractedOpts } =
        currentOptions.length === 0 && currentHint !== 'matching'
          ? extractInlineOptions(workingPrompt)
          : { prompt: workingPrompt, options: currentOptions };

      const tfInfo =
        extractedOpts.length === 0 && currentHint !== 'matching'
          ? extractInlineTrueFalseInfo(extractedPrompt)
          : { prompt: extractedPrompt, isTrueFalse: false, detectedAnswer: '' };

      if (!inlineAns && tfInfo.detectedAnswer) {
        inlineAns = tfInfo.detectedAnswer;
      }

      let qType: ExamQuestionType =
        currentHint === 'matching' && extractedOpts.length < 2
          ? 'matching'
          : tfInfo.isTrueFalse && extractedOpts.length === 0
            ? 'true_false'
            : classifyQuestion(tfInfo.prompt, extractedOpts, currentHint);

      if (qType === 'essay' && /^(صح|صواب|خطأ|خطا|true|false|✓|✗|√|×)$/i.test(inlineAns.trim())) {
        qType = 'true_false';
      }

      const finalOptions = qType === 'true_false' ? [] : extractedOpts;
      const finalMatchingRight = qType === 'matching' && currentMatchingRight.length > 0 ? [...currentMatchingRight] : [];
      const finalPrompt = (qType === 'true_false' ? tfInfo.prompt : extractedPrompt).trim();

      const dedupeKey = `${normalizeArabicComparison(finalPrompt)}::${finalOptions
        .map((o) => normalizeArabicComparison(o))
        .join('|')}::${finalMatchingRight.map((r) => normalizeArabicComparison(r)).join('|')}`;

      if (!seen.has(dedupeKey) && finalPrompt.length >= 1 && /[A-Za-z0-9\u0600-\u06FF]/.test(finalPrompt)) {
        seen.add(dedupeKey);
        const cleanAns = resolveCleanAnswer(qType, inlineAns, finalOptions);
        results.push({
          id: `q_${Date.now()}_${results.length}_${Math.random().toString(36).slice(2, 6)}`,
          questionType: qType,
          prompt: finalPrompt,
          options: finalOptions.length > 0 ? finalOptions : undefined,
          matchingRight: finalMatchingRight.length > 0 ? finalMatchingRight : undefined,
          correctAnswer: cleanAns || undefined,
          sourceNumber: currentSourceNumber,
        });
      }
    }
    currentPrompt = '';
    currentOptions = [];
    currentMatchingRight = [];
    currentAnswer = '';
    currentSourceNumber = undefined;
  };

  for (const rawLine of lines) {
    const normLine = normalizeDigits(rawLine.normalize('NFKC'));

    // 1. Standalone section header / break line
    const hint = detectSectionTypeHint(normLine);
    if (hint) {
      flushCurrent();
      currentHint = hint === 'section_break' ? null : hint;
      continue;
    }

    // 1b. Skip marks badges and matching column headers / placeholder box lines
    if (currentHint !== null && isMarksBadgeLine(normLine)) {
      continue;
    }
    if (currentHint === 'matching') {
      if (isMatchingColumnHeaderLine(normLine) || isPureBoxOrDotsLine(normLine)) {
        continue;
      }
    }

    // 2. Explicit answer line belonging to current question
    const ansMatch = rawLine.match(/^(?:الإجابة(?:\s*الصحيحة)?|الجواب|الحل|Answer)\s*[:\-]\s*(.+)$/i);
    if (ansMatch && currentPrompt) {
      currentAnswer = ansMatch[1].trim();
      continue;
    }

    // 3. Option line (supports single option or 2-4 options on the same line!)
    const optParts = currentHint !== 'matching' ? isOptionLine(rawLine) : null;
    if (optParts && currentPrompt) {
      currentOptions.push(...optParts);
      continue;
    }

    // 4. Numbered question prefix (supports 1- / 1. / (1) / س1: / ١- / Q1.)
    const numMatch = normLine.match(/^(?:س\s*|Q\s*)?[\(\[]?(\d{1,4})[\)\]]?\s*[\-\.\:\)\/]\s*(.+)$/i);
    if (numMatch) {
      const rawSepMatch = rawLine.match(/^(?:س\s*|Q\s*)?[\(\[]?[\d٠-٩]{1,4}[\)\]]?\s*[\-\.\:\)\/]\s*(.+)$/i);
      const afterNum = (rawSepMatch ? rawSepMatch[1] : numMatch[2]).trim();
      flushCurrent();
      currentSourceNumber = parseInt(numMatch[1], 10);
      if (currentHint === 'matching') {
        const pair = splitMatchingPairLine(afterNum);
        if (pair) {
          currentPrompt = pair.left;
          currentMatchingRight = [pair.right];
        } else {
          currentPrompt = cleanMatchingSideText(afterNum);
        }
      } else {
        currentPrompt = afterNum;
      }
      continue;
    }

    // 5. Dedicated matching section flow for two-line or same-line rows without leading numbers
    if (currentHint === 'matching') {
      const cleanedLine = cleanMatchingSideText(rawLine);
      if (!cleanedLine || isPureBoxOrDotsLine(cleanedLine)) continue;

      if (!currentPrompt) {
        const pair = splitMatchingPairLine(rawLine);
        if (pair) {
          currentPrompt = pair.left;
          currentMatchingRight = [pair.right];
        } else if (cleanedLine.length >= 1 && /[A-Za-z0-9\u0600-\u06FF]/.test(cleanedLine)) {
          currentPrompt = cleanedLine;
        }
      } else if (currentMatchingRight.length === 0) {
        currentMatchingRight.push(cleanedLine);
      } else {
        flushCurrent();
        const pair = splitMatchingPairLine(rawLine);
        if (pair) {
          currentPrompt = pair.left;
          currentMatchingRight = [pair.right];
        } else if (cleanedLine.length >= 1 && /[A-Za-z0-9\u0600-\u06FF]/.test(cleanedLine)) {
          currentPrompt = cleanedLine;
        }
      }
      continue;
    }

    // 6. Bulleted question line
    if (/^[•\-\*]\s+/.test(rawLine) && rawLine.replace(/^[•\-\*]\s+/, '').trim().length >= 1) {
      flushCurrent();
      currentPrompt = rawLine.replace(/^[•\-\*]\s+/, '').trim();
      continue;
    }

    // 7. Unnumbered line after options already finished
    if (currentPrompt && currentOptions.length > 0) {
      flushCurrent();
      currentPrompt = rawLine;
      continue;
    }

    if (currentPrompt) {
      const prevComplete =
        /[\.؟\?\)\]\!]$/.test(currentPrompt.trim()) ||
        /_{3,}|\.{3,}$/.test(currentPrompt.trim()) ||
        (currentHint !== null && currentHint !== 'mcq' && currentPrompt.length >= 20);
      const nextStartsQuestion =
        /^(?:علل|اذكر|عرف|قارن|وضح|فسر|اشرح|برهن|احسب|أوجد|ما\s|ماذا|متى|أين|كيف|لماذا|كم\s|هل\s|رتب|صل\s|أكمل|اكمل|تعد\s|تعتبر|يعد\s|يعتبر|Choose|Explain|Define|Compare|Why|What|How)\b/i.test(
          rawLine
        );
      const endsWithQuestionOrBox =
        rawLine.endsWith('؟') ||
        rawLine.endsWith('?') ||
        /[\(\[]\s*[✓✗✔✘√×]?\s*[\)\]]\s*$/.test(rawLine);

      if (
        (endsWithQuestionOrBox && (prevComplete || currentPrompt.length > 28)) ||
        (prevComplete && (currentHint === 'true_false' || currentHint === 'fill_blank' || currentHint === 'ordering' || currentHint === 'essay' || nextStartsQuestion)) ||
        (nextStartsQuestion && currentPrompt.length >= 16)
      ) {
        flushCurrent();
        currentPrompt = rawLine;
      } else {
        currentPrompt += ' ' + rawLine;
      }
    } else if (rawLine.length >= 1 && /[A-Za-z0-9\u0600-\u06FF]/.test(rawLine)) {
      currentPrompt = rawLine;
    }
  }

  flushCurrent();
  return results;
}

/**
 * Applies a manager-provided answer key (e.g. "1- أ\n2- ب\n3- صح" or "1. أ 2. ج 3. خطأ" or line-by-line)
 * directly to a question array cleanly in-browser. When `targetQuestionIds` is passed (ordered 1..N exam questions),
 * numbering applies strictly to those selected questions in exact preview order!
 */
export function applyManualAnswerKeyToQuestions(
  questions: ExamQuestion[],
  answerKeyText: string,
  targetQuestionIds?: string[]
): { updatedQuestions: ExamQuestion[]; matchedCount: number } {
  const norm = normalizeDigits((answerKeyText || '').normalize('NFKC'))
    .replace(/[،,;]+/g, '\n')
    .replace(/\r\n/g, '\n')
    .trim();

  if (!norm || questions.length === 0) {
    return { updatedQuestions: questions, matchedCount: 0 };
  }

  const orderedTargets: ExamQuestion[] =
    Array.isArray(targetQuestionIds) && targetQuestionIds.length > 0
      ? targetQuestionIds
          .map((id) => questions.find((q) => q.id === id))
          .filter((q): q is ExamQuestion => Boolean(q))
      : questions;

  const effectiveTargets = orderedTargets.length > 0 ? orderedTargets : questions;
  const targetIndexById = new Map<string, number>();
  effectiveTargets.forEach((q, i) => targetIndexById.set(q.id, i + 1));

  const numberedMap = new Map<number, string>();
  const stdRegex = /(?:^|\s|(?<=[\u0600-\u06FFa-zA-Z✓✗✔✘]))(?:س\s*|Q\s*)?[\(\[]?(\d{1,4})[\)\]]?\s*[\-\.\:\)\/]\s*([^\n]+?)(?=(?:(?:\s+|(?<=[\u0600-\u06FFa-zA-Z✓✗✔✘]))(?:س\s*|Q\s*)?[\(\[]?\d{1,4}[\)\]]?\s*[\-\.\:\)\/])|\n|$)/gi;
  let m: RegExpExecArray | null;
  while ((m = stdRegex.exec(norm)) !== null) {
    const qNum = parseInt(m[1], 10);
    const val = m[2].trim();
    if (!Number.isNaN(qNum) && qNum >= 1 && val) {
      numberedMap.set(qNum, val);
    }
  }

  // Fallback compact space-separated format without separator e.g. "1 أ 2 ب 3 صح"
  if (numberedMap.size === 0) {
    const compactRegex = /(?:^|\s)(?:س\s*|Q\s*)?[\(\[]?(\d{1,4})[\)\]]?\s+(?=[أابجدهواa-fA-F]|صح|خطأ|صواب|خطا|true|false|✓|✗|[1-6])([^\s\n]+(?:\s+[^\s\n\d]+)*)/gi;
    while ((m = compactRegex.exec(norm)) !== null) {
      const qNum = parseInt(m[1], 10);
      const val = m[2].trim();
      if (!Number.isNaN(qNum) && qNum >= 1 && val) {
        numberedMap.set(qNum, val);
      }
    }
  }

  let matchedCount = 0;

  if (numberedMap.size > 0) {
    const updatedQuestions = questions.map((q) => {
      const posNum = targetIndexById.get(q.id);
      const candidate =
        (posNum !== undefined ? numberedMap.get(posNum) : undefined) ??
        (typeof q.sourceNumber === 'number' && !targetQuestionIds?.length ? numberedMap.get(q.sourceNumber) : undefined);
      if (!candidate) return q;
      const resolved = resolveCleanAnswer(q.questionType, candidate, q.options || []);
      if (!resolved) return q;
      matchedCount++;
      return { ...q, correctAnswer: resolved };
    });
    return { updatedQuestions, matchedCount };
  }

  // Sequential line-by-line mapping (1 answer per line aligned with orderedTargets)
  const rawLines = norm
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);

  const lineAnswerById = new Map<string, string>();
  effectiveTargets.forEach((q, idx) => {
    const candidate = rawLines[idx];
    if (!candidate) return;
    const resolved = resolveCleanAnswer(q.questionType, candidate, q.options || []);
    if (resolved) {
      lineAnswerById.set(q.id, resolved);
    }
  });

  const updatedQuestions = questions.map((q) => {
    const resolved = lineAnswerById.get(q.id);
    if (!resolved) return q;
    matchedCount++;
    return { ...q, correctAnswer: resolved };
  });

  return { updatedQuestions, matchedCount };
}
