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
        .replace(/<w:tab[^>]*\/>/g, ' ')
        .replace(/<[^>]+>/g, '')
    )
      .replace(/[ \t]{2,}/g, ' ')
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
 * Extracts readable Arabic/English text from text-based PDF files directly in the browser.
 */
export async function extractTextFromPdfFileBrowser(file: File): Promise<string> {
  try {
    const ab = await file.arrayBuffer();
    const bytes = new Uint8Array(ab);
    const latin1 = new TextDecoder('latin1').decode(bytes);
    const cmapDict = new Map<string, string>();
    const streamContents: string[] = [];

    const streamRegex = /stream\r?\n([\s\S]*?)\r?\nendstream/g;
    let match: RegExpExecArray | null;
    while ((match = streamRegex.exec(latin1)) !== null) {
      const startIdx = match.index + match[0].indexOf(match[1]);
      const endIdx = startIdx + match[1].length;
      const rawSlice = bytes.subarray(startIdx, endIdx);

      const headerContext = latin1.slice(Math.max(0, match.index - 240), match.index);
      let decodedStr = '';

      if (/\/FlateDecode/i.test(headerContext)) {
        const inflated = await inflateStreamBytes(rawSlice, 'deflate');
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
      const tokenRegex = /(\((?:\\.|[^\\)])*\)|<[0-9a-fA-F\s]+>)\s*(Tj|'|")|\[((?:[^\]])*)\]\s*TJ|\bT\*|\bET/g;
      let tok: RegExpExecArray | null;
      while ((tok = tokenRegex.exec(content)) !== null) {
        if (tok[0] === 'T*' || tok[0] === 'ET') {
          if (currentLine.trim()) lines.push(currentLine.trim());
          currentLine = '';
          continue;
        }
        if (tok[1]) {
          const piece = tok[1].startsWith('<')
            ? decodePdfHexString(tok[1].slice(1, -1), cmapDict)
            : decodePdfLiteralString(tok[1].slice(1, -1));
          currentLine += piece;
        } else if (tok[3]) {
          const arrItems = tok[3].matchAll(/\((?:\\.|[^\\)])*\)|<[0-9a-fA-F\s]+>/g);
          for (const it of arrItems) {
            const rawItem = it[0];
            currentLine += rawItem.startsWith('<')
              ? decodePdfHexString(rawItem.slice(1, -1), cmapDict)
              : decodePdfLiteralString(rawItem.slice(1, -1));
          }
        }
      }
      if (currentLine.trim()) lines.push(currentLine.trim());
    }

    const joined = lines.join('\n').replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g, '').trim();
    // Require meaningful Arabic/Latin letters so image-only PDFs aren't mistaken for text
    const meaningfulChars = (joined.match(/[\u0600-\u06FFa-zA-Z]/g) || []).length;
    return meaningfulChars >= 20 ? joined : '';
  } catch (err) {
    console.warn('Browser PDF extraction error:', err);
    return '';
  }
}

function detectSectionTypeHint(line: string): ExamQuestionType | null {
  const clean = line.trim();
  if (clean.length > 110) return null;
  if (/(اختر\s*الإجابة|اختيار\s*من\s*متعدد|ظلل|ضع\s*دائرة)/i.test(clean)) return 'mcq';
  if (/(صح\s*(أو|و|\/)\s*خطأ|صواب\s*(أو|و|\/)\s*خطأ|ضع\s*علامة)/i.test(clean)) return 'true_false';
  if (/(صل\s*العمود|مزاوجة|طابق|اربط\s*بين)/i.test(clean)) return 'matching';
  if (/(صندوق\s*الكلمات|الكلمات\s*التالية|اختر\s*من\s*القوسين)/i.test(clean)) return 'word_bank';
  if (/(رتب\s*(ما\s*يلي|الأحداث|الكلمات|الخطوات|تصاعديا|تنازليا)|الترتيب)/i.test(clean)) return 'ordering';
  if (/(أكمل\s*(الفراغ|العبارات|الجمل)|املأ\s*الفراغ)/i.test(clean)) return 'fill_blank';
  if (/(أسئلة\s*مقالية|أجب\s*عن|علل|عرف|اشرح|اذكر|قارن|ما\s*الفرق)/i.test(clean)) return 'essay';
  return null;
}

function isOptionLine(line: string): string | null {
  const m = line.match(/^\s*(?:[\(\[]?\s*([أبجدهوa-dA-D])\s*[\)\.\-\:\/\]])\s+(.+)$/);
  if (m) return m[2].trim();
  return null;
}

function extractInlineOptions(text: string): { prompt: string; options: string[] } {
  const splitMatch = text.match(/(?:^|\s)[أا]\s*[\)\.\-\:]\s*.+?\s+ب\s*[\)\.\-\:]\s*.+/);
  if (!splitMatch) return { prompt: text.trim(), options: [] };
  const idx = text.search(/\s+[أا]\s*[\)\.\-\:]\s*/);
  if (idx <= 3) return { prompt: text.trim(), options: [] };
  const promptPart = text.slice(0, idx).trim();
  const optsPart = text.slice(idx).trim();
  const opts = optsPart
    .split(/\s+(?=[أابجدهو]\s*[\)\.\-\:])/)
    .map((o) => o.replace(/^[أابجدهو]\s*[\)\.\-\:]\s*/, '').trim())
    .filter(Boolean);
  return opts.length >= 2 ? { prompt: promptPart, options: opts } : { prompt: text.trim(), options: [] };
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
      normalizedOpts.some((o) => /^(صح|صواب|true)$/i.test(o)) &&
      normalizedOpts.some((o) => /^(خطأ|خطا|false)$/i.test(o))
    ) {
      return 'true_false';
    }
    return 'mcq';
  }
  if (/(صح|صواب)\s*[/\\أو]*\s*(خطأ|خطا)|\(\s*[✓✗✔✘]?\s*\)\s*$/i.test(prompt)) {
    return 'true_false';
  }
  if (sectionHint) return sectionHint;
  if (/_{3,}|\.{4,}|…{2,}|أكمل/.test(prompt)) return 'fill_blank';
  if (/^(رتب|ما ترتيب)/.test(prompt)) return 'ordering';
  if (/^(صل|طابق|زاوج)/.test(prompt)) return 'matching';
  if (/صندوق الكلمات|مما بين القوسين/.test(prompt)) return 'word_bank';
  return 'essay';
}

/**
 * Parses raw Arabic/English document text into structured, deduplicated ExamQuestions
 * supporting 185-300+ questions cleanly in the browser when offline or on static hosting.
 */
export function parseQuestionsFromText(rawText: string): ExamQuestion[] {
  const lines = normalizeDigits(rawText)
    .replace(/\r\n/g, '\n')
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);

  let currentHint: ExamQuestionType | null = null;
  let currentPrompt = '';
  let currentOptions: string[] = [];
  let currentAnswer = '';
  let currentSourceNumber: number | undefined;
  const seen = new Set<string>();
  const results: ExamQuestion[] = [];

  const flushCurrent = () => {
    const cleanPrompt = currentPrompt.trim();
    if (cleanPrompt.length >= 6) {
      const { prompt: finalPrompt, options: inlineOpts } =
        currentOptions.length === 0 ? extractInlineOptions(cleanPrompt) : { prompt: cleanPrompt, options: currentOptions };
      const dedupeKey = `${finalPrompt}::${inlineOpts.join('|')}`
        .replace(/[\u064B-\u065F\u0670]/g, '')
        .replace(/\s+/g, ' ')
        .trim()
        .toLowerCase();
      if (!seen.has(dedupeKey)) {
        seen.add(dedupeKey);
        const qType = classifyQuestion(finalPrompt, inlineOpts, currentHint);
        results.push({
          id: `q_${Date.now()}_${results.length}_${Math.random().toString(36).slice(2, 6)}`,
          questionType: qType,
          prompt: finalPrompt,
          options: inlineOpts.length > 0 ? inlineOpts : undefined,
          correctAnswer: currentAnswer.trim() || undefined,
          sourceNumber: currentSourceNumber,
        });
      }
    }
    currentPrompt = '';
    currentOptions = [];
    currentAnswer = '';
    currentSourceNumber = undefined;
  };

  for (const line of lines) {
    // Check if it's a section title
    const hint = detectSectionTypeHint(line);
    if (hint && !/^\d+/.test(line) && line.length < 95 && !line.includes('؟')) {
      flushCurrent();
      currentHint = hint;
      continue;
    }

    // Check answer line
    const ansMatch = line.match(/^(?:الإجابة|الجواب|الحل|الإجابة الصحيحة|Answer)\s*[:\-]\s*(.+)$/i);
    if (ansMatch && currentPrompt) {
      currentAnswer = ansMatch[1].trim();
      continue;
    }

    // Check option line
    const optVal = isOptionLine(line);
    if (optVal && currentPrompt) {
      currentOptions.push(optVal);
      continue;
    }

    // Check numbered question start: 1- / 1. / (1) / س1: / Q1.
    const numMatch = line.match(/^(?:س\s*|Q\s*)?[\(\[]?(\d{1,4})[\)\]]?\s*[\-\.\:\)\/]\s*(.+)$/i);
    if (numMatch) {
      flushCurrent();
      currentSourceNumber = parseInt(numMatch[1], 10);
      currentPrompt = numMatch[2].trim();
      continue;
    }

    // Bullet or standalone question ending with ؟ or ?
    if (/^[•\-\*]\s+/.test(line) && (line.includes('؟') || line.includes('?') || line.length > 20)) {
      flushCurrent();
      currentPrompt = line.replace(/^[•\-\*]\s+/, '').trim();
      continue;
    }

    if ((line.endsWith('؟') || line.endsWith('?')) && !currentPrompt) {
      currentPrompt = line;
      continue;
    }

    // Continuation line of active question
    if (currentPrompt) {
      if ((line.endsWith('؟') || line.endsWith('?')) && currentPrompt.length > 25 && currentOptions.length === 0) {
        flushCurrent();
        currentPrompt = line;
      } else {
        currentPrompt += ' ' + line;
      }
    } else if (line.length > 16) {
      currentPrompt = line;
    }
  }

  flushCurrent();
  return results;
}
