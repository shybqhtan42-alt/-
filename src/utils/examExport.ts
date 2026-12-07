import { ExamQuestion, ExamQuestionType, SchoolConfig } from '../types';

export type ExamPaperTemplate = 'modern' | 'classic' | 'simple' | 'blue' | 'green' | 'official';
export type ExamFontScale = 'small' | 'medium' | 'large' | 'huge';
export type ExamColumnsCount = 1 | 2 | 3;
export type ExamLanguageMode = 'ar' | 'en';

export interface ExamSectionSelection {
  questionType: ExamQuestionType;
  label: string;
  instruction: string;
  pointsPerQuestion: number;
  questions: ExamQuestion[];
}

export interface ExamExportOptions {
  examTitle: string;
  grade: string;
  subject: string;
  semester: string;
  durationMinutes: string;
  teacherName: string;
  schoolName: string;
  educationDept?: string;
  educationOffice?: string;
  period?: string;
  platformTitle: string;
  sections: ExamSectionSelection[];
  totalQuestions: number;
  totalMarks: number;
  includeAnswers?: boolean;
  columns?: ExamColumnsCount;
  fontSize?: ExamFontScale;
  template?: ExamPaperTemplate;
  language?: ExamLanguageMode;
  arabicDigits?: boolean;
  showMirrorCover?: boolean;
}

export const QUESTION_TYPE_META: Record<
  ExamQuestionType,
  { label: string; instruction: string; instructionEn: string }
> = {
  mcq: {
    label: 'اختيار من متعدد',
    instruction: 'اختر الإجابة الصحيحة فيما يلي:',
    instructionEn: 'Choose the correct answer:',
  },
  true_false: {
    label: 'صح / خطأ',
    instruction: 'ضع علامة ( ✓ ) أمام العبارة الصحيحة وعلامة ( ✗ ) أمام العبارة الخاطئة:',
    instructionEn: 'Put ( ✓ ) for true and ( ✗ ) for false:',
  },
  matching: {
    label: 'مزاوجة',
    instruction: 'صل العبارة في العمود (أ) بما يناسبها في العمود (ب):',
    instructionEn: 'Match Column (A) with Column (B):',
  },
  fill_blank: {
    label: 'أكمل الفراغ',
    instruction: 'أكمل الفراغات التالية بما يناسبها:',
    instructionEn: 'Fill in the blanks:',
  },
  essay: {
    label: 'مقالي',
    instruction: 'أجب عن الأسئلة التالية بوضوح:',
    instructionEn: 'Answer the following questions:',
  },
  ordering: {
    label: 'ترتيب',
    instruction: 'رتب العناصر التالية بالترتيب الصحيح:',
    instructionEn: 'Order the following items correctly:',
  },
  word_bank: {
    label: 'صندوق الكلمات',
    instruction: 'اختر الكلمة المناسبة مما بين القوسين لملء الفراغ:',
    instructionEn: 'Choose the right word from the word bank:',
  },
};

const WESTERN_TO_ARABIC_DIGITS: Record<string, string> = {
  '0': '٠',
  '1': '١',
  '2': '٢',
  '3': '٣',
  '4': '٤',
  '5': '٥',
  '6': '٦',
  '7': '٧',
  '8': '٨',
  '9': '٩',
};

function formatDisplayDigits(input: string | number, useArabicDigits?: boolean): string {
  const str = String(input ?? '');
  if (!useArabicDigits) return str;
  return str.replace(/[0-9]/g, (d) => WESTERN_TO_ARABIC_DIGITS[d] || d);
}

function sanitizePart(str: string, fallback = 'اختبار'): string {
  return (str || fallback).replace(/[/\\?%*:|"<>]/g, '_').replace(/\s+/g, '_').trim() || fallback;
}

function triggerDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}

function wrapLines(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const paragraphs = (text || '').replace(/\r\n/g, '\n').split('\n');
  const lines: string[] = [];

  for (const para of paragraphs) {
    const trimmed = para.trim();
    if (!trimmed) {
      lines.push('');
      continue;
    }
    const words = trimmed.split(/\s+/);
    let currentLine = '';

    for (const word of words) {
      const candidate = currentLine ? `${currentLine} ${word}` : word;
      if (ctx.measureText(candidate).width <= maxWidth) {
        currentLine = candidate;
      } else {
        if (currentLine) lines.push(currentLine);
        if (ctx.measureText(word).width > maxWidth) {
          let part = '';
          for (const ch of word) {
            if (ctx.measureText(part + ch).width <= maxWidth) {
              part += ch;
            } else {
              if (part) lines.push(part);
              part = ch;
            }
          }
          currentLine = part;
        } else {
          currentLine = word;
        }
      }
    }
    if (currentLine) lines.push(currentLine);
  }
  return lines;
}

function buildPdfFromJpegPages(pages: Array<{ jpegBytes: Uint8Array; width: number; height: number }>): Blob {
  const encoder = new TextEncoder();
  const chunks: Uint8Array[] = [];
  let currentOffset = 0;

  const pushBytes = (bytes: Uint8Array) => {
    chunks.push(bytes);
    currentOffset += bytes.length;
  };
  const pushStr = (str: string) => {
    pushBytes(encoder.encode(str));
  };

  pushBytes(new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x34, 0x0a, 0xe2, 0xe3, 0xcf, 0xd3, 0x0a]));

  const offsets: number[] = [0];
  const pageObjNums: number[] = [];
  const nextBaseObj = 3;
  pages.forEach((_, idx) => pageObjNums.push(nextBaseObj + idx * 3));

  offsets[1] = currentOffset;
  pushStr('1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n');

  offsets[2] = currentOffset;
  pushStr(`2 0 obj\n<< /Type /Pages /Kids [${pageObjNums.map((n) => `${n} 0 R`).join(' ')}] /Count ${pages.length} >>\nendobj\n`);

  const pdfW = 595.28;
  const pdfH = 841.89;

  pages.forEach((page, idx) => {
    const pageObj = nextBaseObj + idx * 3;
    const imgObj = pageObj + 1;
    const contentObj = pageObj + 2;

    const contentStream = `q\n${pdfW.toFixed(2)} 0 0 ${pdfH.toFixed(2)} 0 0 cm\n/Im0 Do\nQ\n`;
    const contentBytes = encoder.encode(contentStream);

    offsets[pageObj] = currentOffset;
    pushStr(
      `${pageObj} 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pdfW.toFixed(2)} ${pdfH.toFixed(2)}] /Resources << /XObject << /Im0 ${imgObj} 0 R >> >> /Contents ${contentObj} 0 R >>\nendobj\n`
    );

    offsets[imgObj] = currentOffset;
    pushStr(
      `${imgObj} 0 obj\n<< /Type /XObject /Subtype /Image /Width ${page.width} /Height ${page.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${page.jpegBytes.length} >>\nstream\n`
    );
    pushBytes(page.jpegBytes);
    pushStr('\nendstream\nendobj\n');

    offsets[contentObj] = currentOffset;
    pushStr(`${contentObj} 0 obj\n<< /Length ${contentBytes.length} >>\nstream\n`);
    pushBytes(contentBytes);
    pushStr('\nendstream\nendobj\n');
  });

  const xrefOffset = currentOffset;
  const totalObjects = 2 + pages.length * 3;
  pushStr(`xref\n0 ${totalObjects + 1}\n`);
  pushStr('0000000000 65535 f \n');
  for (let objId = 1; objId <= totalObjects; objId++) {
    const offStr = String(offsets[objId] || 0).padStart(10, '0');
    pushStr(`${offStr} 00000 n \n`);
  }
  pushStr(`trailer\n<< /Size ${totalObjects + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`);

  const totalLength = chunks.reduce((acc, c) => acc + c.length, 0);
  const merged = new Uint8Array(totalLength);
  let pos = 0;
  for (const chunk of chunks) {
    merged.set(chunk, pos);
    pos += chunk.length;
  }
  return new Blob([merged], { type: 'application/pdf' });
}

const ORDINAL_ARABIC = ['الأول', 'الثاني', 'الثالث', 'الرابع', 'الخامس', 'السادس', 'السابع', 'الثامن'];
const OPTION_LETTERS_AR = ['أ', 'ب', 'ج', 'د', 'هـ', 'و'];
const OPTION_LETTERS_EN = ['A', 'B', 'C', 'D', 'E', 'F'];

function formatMarksLabel(marks: number, lang: ExamLanguageMode, arabicDigits?: boolean): string {
  const rounded = Math.round(marks * 10) / 10;
  const numStr = formatDisplayDigits(rounded, arabicDigits);
  if (lang === 'en') {
    return `${numStr} ${rounded === 1 ? 'Mark' : 'Marks'}`;
  }
  if (rounded === 1) return `${numStr} درجة`;
  if (rounded === 2) return 'درجتان';
  if (rounded >= 3 && rounded <= 10) return `${numStr} درجات`;
  return `${numStr} درجة`;
}

const MATCH_DIGIT_MAP: Record<string, string> = {
  '٠': '0', '١': '1', '٢': '2', '٣': '3', '٤': '4',
  '٥': '5', '٦': '6', '٧': '7', '٨': '8', '٩': '9',
  '۰': '0', '۱': '1', '۲': '2', '۳': '3', '۴': '4',
  '۵': '5', '۶': '6', '۷': '7', '۸': '8', '۹': '9',
};

export function normalizeArabicForMatch(text: string): string {
  return (text || '')
    .normalize('NFKC')
    .replace(/[\u200B-\u200F\u202A-\u202E\u2066-\u2069\u061C\uFEFF]/g, '')
    .replace(/[٠-٩۰-۹]/g, (ch) => MATCH_DIGIT_MAP[ch] || ch)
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

function stripMcqPrefixForMatch(text: string): string {
  return (text || '')
    .normalize('NFKC')
    .replace(/[\u200B-\u200F\u202A-\u202E\u2066-\u2069\u061C\uFEFF]/g, '')
    .trim()
    .replace(/^(?:الاجابه(?:\s*الصحيحه)?|الإجابة(?:\s*الصحيحة)?|الجواب|الحل|الخيار(?:\s*الصحيح)?)\s*[:\-]\s*/i, '')
    .replace(/^[\(\[]?\s*(?:[أابجدهوa-fA-F]|هـ|[1-6١-٦])\s*[\)\.\-\:\/\]]\s*/, '')
    .trim();
}

function compactNormalizedForMatch(text: string): string {
  return normalizeArabicForMatch(text).replace(/[\s\(\)\[\]\{\}\.\-\:\;\,\،\_\/\\\+\*\%\"\'`]+/g, '');
}

function classifyTrueFalseAnswer(raw?: string): 'true' | 'false' | null {
  const s = (raw || '').normalize('NFKC').trim();
  if (!s) return null;
  const cleanedPrefix = s.replace(/^(?:الإجابة(?:\s*الصحيحة)?|الجواب|الحل)\s*[:\-]\s*/i, '').trim();
  const norm = normalizeArabicForMatch(cleanedPrefix).replace(/[\(\)\[\]\.\-\:\s]/g, '');
  const hasTrueWord = /(?:^|[\s\(\)\[\]\.\-\:\،,])(?:صح|صواب|صحيح|صحيحة|true|✓|✔|√)(?=$|[\s\(\)\[\]\.\-\:\،,])/i.test(cleanedPrefix);
  const hasFalseWord = /(?:^|[\s\(\)\[\]\.\-\:\،,])(?:خطأ|خطا|خاطئ|خاطئة|غير\s*صحيح|false|✗|✘|×)(?=$|[\s\(\)\[\]\.\-\:\،,])/i.test(cleanedPrefix);
  if (
    /^(صح|صواب|صحيح|صحيحه|العبارهصحيحه|true|t|✓|✔|√|نعم|ص|أ|ا|1)$/i.test(norm) ||
    (hasTrueWord && !hasFalseWord)
  ) {
    return 'true';
  }
  if (
    /^(خطأ|خطا|خاطئ|خاطئه|العبارهخاطئه|غيرصحيح|غيرصحيحه|false|f|✗|✘|×|لا|خ|ب|2)$/i.test(norm) ||
    hasFalseWord
  ) {
    return 'false';
  }
  return null;
}

export function findWinningOptionIndex(options: string[] | undefined, correctAnswer?: string): number {
  if (!options || options.length === 0 || !correctAnswer) return -1;
  const rawAnsClean = correctAnswer
    .normalize('NFKC')
    .replace(/[\u200B-\u200F\u202A-\u202E\u2066-\u2069\u061C\uFEFF]/g, '')
    .replace(/^(?:الإجابة(?:\s*الصحيحة)?|الجواب|الحل|الخيار(?:\s*الصحيح)?(?:\s*هو)?)\s*[:\-]?\s*/i, '')
    .trim();
  if (!rawAnsClean) return -1;

  const cleanAns = normalizeArabicForMatch(stripMcqPrefixForMatch(rawAnsClean));
  const fullAnsNorm = normalizeArabicForMatch(rawAnsClean);
  const compactAns = compactNormalizedForMatch(stripMcqPrefixForMatch(rawAnsClean));
  const compactFullAns = compactNormalizedForMatch(rawAnsClean);

  const normOpts = options.map((opt) => normalizeArabicForMatch(stripMcqPrefixForMatch(opt)));
  const fullNormOpts = options.map((opt) => normalizeArabicForMatch(opt));
  const compactOpts = options.map((opt) => compactNormalizedForMatch(stripMcqPrefixForMatch(opt)));

  // 1. Exact text match first (normalized with digits & directional marks unified)
  const exactIdx = normOpts.findIndex(
    (no, i) =>
      (no && (no === cleanAns || no === fullAnsNorm)) ||
      (fullNormOpts[i] && (fullNormOpts[i] === cleanAns || fullNormOpts[i] === fullAnsNorm))
  );
  if (exactIdx >= 0) return exactIdx;

  // 1b. Compact alphanumeric match (e.g. "5 سم" vs "٥سم", "50%" vs "٥٠ %")
  if (compactAns) {
    const compactIdx = compactOpts.findIndex(
      (co) => co && (co === compactAns || co === compactFullAns)
    );
    if (compactIdx >= 0) return compactIdx;
  }

  // 2. Numeric exact-value match (when answer is numeric like "60" or "5 سم" and one option has the exact same numeric value)
  const ansNumMatch = cleanAns.match(/^([+\-]?\d+(?:\.\d+)?)\s*([^\d]*)$/);
  if (ansNumMatch) {
    const ansNumVal = Number(ansNumMatch[1]);
    const ansUnit = compactNormalizedForMatch(ansNumMatch[2] || '');
    const numericCandidates: number[] = [];
    normOpts.forEach((no, idx) => {
      const optNumMatch = no.match(/^([+\-]?\d+(?:\.\d+)?)\s*([^\d]*)$/);
      if (optNumMatch && Number(optNumMatch[1]) === ansNumVal) {
        const optUnit = compactNormalizedForMatch(optNumMatch[2] || '');
        if (!ansUnit || !optUnit || ansUnit === optUnit) {
          numericCandidates.push(idx);
        }
      }
    });
    if (numericCandidates.length === 1) {
      return numericCandidates[0];
    }
  }

  // 3. Exact option letter or index ("أ", "(ب)", "الخيار ج", "a"-"f")
  const letters = ['أ', 'ب', 'ج', 'د', 'هـ', 'و'];
  const altLetters = ['ا', 'ب', 'ج', 'د', 'ه', 'و'];
  const enLetters = ['a', 'b', 'c', 'd', 'e', 'f'];
  const strippedLetter = normalizeArabicForMatch(rawAnsClean)
    .replace(/^(?:الخيار(?:\s*الصحيح)?|حرف|الحرف|رقم)\s*(?:هو)?\s*/i, '')
    .replace(/[\(\)\[\]\.\-\:\s]/g, '');
  const optionsHaveDigits = normOpts.some((no) => /\d/.test(no));
  for (let i = 0; i < options.length; i++) {
    if (
      strippedLetter === letters[i] ||
      strippedLetter === altLetters[i] ||
      strippedLetter === 'ا' && i === 0 ||
      strippedLetter === 'ه' && i === 4 ||
      strippedLetter === enLetters[i] ||
      (!optionsHaveDigits && strippedLetter === String(i + 1))
    ) {
      return i;
    }
  }

  // 4. Unique substring inclusion match (with digit & space normalization)
  if (cleanAns.length >= 2 || compactAns.length >= 2) {
    const subMatches: number[] = [];
    normOpts.forEach((no, idx) => {
      const co = compactOpts[idx];
      if (
        (no && (cleanAns.includes(no) || (no.length >= 2 && no.includes(cleanAns)))) ||
        (co && compactAns && (compactAns.includes(co) || (co.length >= 2 && co.includes(compactAns))))
      ) {
        subMatches.push(idx);
      }
    });
    if (subMatches.length === 1) return subMatches[0];
    // If multiple matched substring (e.g. "5" inside "15"), prefer exact number/word boundary or longest match
    if (subMatches.length > 1) {
      const boundaryIdx = subMatches.find((idx) => {
        const no = normOpts[idx];
        return new RegExp(`(?:^|\\s)${cleanAns.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?:$|\\s)`).test(no);
      });
      if (boundaryIdx !== undefined) return boundaryIdx;
    }
  }

  // 5. Token-overlap fuzzy match
  const ansTokens = new Set(cleanAns.split(/\s+/).filter((t) => t.length >= 1));
  if (ansTokens.size > 0) {
    let bestIdx = -1;
    let bestScore = 0;
    let secondScore = 0;
    normOpts.forEach((no, idx) => {
      const optTokens = no.split(/\s+/).filter((t) => t.length >= 1);
      if (optTokens.length === 0) return;
      const overlap = optTokens.filter((t) => ansTokens.has(t)).length;
      const score = overlap / Math.max(ansTokens.size, optTokens.length);
      if (score > bestScore) {
        secondScore = bestScore;
        bestScore = score;
        bestIdx = idx;
      } else if (score > secondScore) {
        secondScore = score;
      }
    });
    if (bestIdx >= 0 && bestScore >= 0.4 && bestScore > secondScore) {
      return bestIdx;
    }
  }

  return -1;
}

interface MatchingRowEntry {
  colA: string;
  colB: string;
  answerNumber?: number;
}

interface MatchingGroupBlock {
  subTitle?: string;
  rows: MatchingRowEntry[];
  fallbackAnswerNote?: string;
}

function buildMatchingTableGroups(questions: ExamQuestion[]): MatchingGroupBlock[] {
  const groups: MatchingGroupBlock[] = [];
  let singleBuffer: ExamQuestion[] = [];

  const flushSingleBuffer = () => {
    if (singleBuffer.length === 0) return;
    const n = singleBuffer.length;
    const rawPairs = singleBuffer.map((q) => {
      const a = (q.prompt || '').replace(/^(?:س\s*|Q\s*)?[\(\[]?[\d٠-٩]{1,4}[\)\]]?\s*[\-\.\:\)\/]\s*/gi, '').trim();
      const mr = q.matchingRight && q.matchingRight[0] ? q.matchingRight[0].trim() : '';
      const opt = q.options && q.options[0] ? q.options[0].trim() : '';
      const ans = (q.correctAnswer || '').trim();
      return { a, mr, opt, ans };
    });

    // Check if source already provided an unaligned/shuffled Column B distinct from correctAnswer
    const hasDistinctShuffledMr =
      rawPairs.every((p) => Boolean(p.mr)) &&
      rawPairs.some((p) => p.ans && normalizeArabicForMatch(p.mr) !== normalizeArabicForMatch(p.ans));

    const allBlankAnswers = rawPairs.every((p) => !p.ans && Boolean(p.mr));

    let rows: MatchingRowEntry[] = [];
    if (allBlankAnswers) {
      rows = rawPairs.map((p) => ({
        colA: p.a,
        colB: p.mr,
        answerNumber: undefined,
      }));
    } else if (hasDistinctShuffledMr) {
      rows = rawPairs.map((p) => {
        let matchNum: number | undefined;
        if (p.mr) {
          const mrNorm = normalizeArabicForMatch(p.mr);
          let ownerIdx = rawPairs.findIndex((cand) => cand.ans && normalizeArabicForMatch(cand.ans) === mrNorm);
          if (ownerIdx === -1) {
            ownerIdx = rawPairs.findIndex((cand) => {
              if (!cand.ans) return false;
              const candNorm = normalizeArabicForMatch(cand.ans);
              return candNorm.length >= 2 && (candNorm.includes(mrNorm) || mrNorm.includes(candNorm));
            });
          }
          if (ownerIdx >= 0) matchNum = ownerIdx + 1;
        }
        return { colA: p.a, colB: p.mr, answerNumber: matchNum };
      });
    } else {
      const colBSource = rawPairs.map((p) => p.mr || p.ans || p.opt || '......');
      // Deterministic non-trivial derangement so row i does not sit directly opposite its own answer when n >= 2
      const perm: number[] = Array.from({ length: n }, (_, i) => i);
      if (n >= 2) {
        const shift = n === 2 ? 1 : n === 3 ? 2 : Math.floor(n / 2);
        for (let i = 0; i < n; i++) {
          perm[i] = (i + shift) % n;
        }
        if (n >= 4) {
          // Swap two elements safely without creating fixed points
          const a = perm[0];
          const b = perm[1];
          if (a !== 1 && b !== 0) {
            perm[0] = b;
            perm[1] = a;
          }
        }
      }
      rows = rawPairs.map((p, i) => {
        const srcIdx = perm[i];
        const hasRealAnswer = Boolean(rawPairs[srcIdx].ans);
        return {
          colA: p.a,
          colB: colBSource[srcIdx],
          answerNumber: hasRealAnswer ? srcIdx + 1 : undefined,
        };
      });
    }

    groups.push({ rows });
    singleBuffer = [];
  };

  for (const q of questions) {
    if (q.options && q.options.length >= 2) {
      flushSingleBuffer();
      const colA = q.options;
      const colB = q.matchingRight && q.matchingRight.length > 0 ? q.matchingRight : [];
      const rowCount = Math.max(colA.length, colB.length);
      const ansMap = new Map<number, number>();
      let hasParsedMap = false;

      if (q.correctAnswer) {
        const letterToIdx: Record<string, number> = {
          أ: 0, ا: 0, a: 0,
          ب: 1, b: 1,
          ج: 2, c: 2,
          د: 3, d: 3,
          'هـ': 4, ه: 4, e: 4,
          و: 5, f: 5,
        };
        const normAnsStr = q.correctAnswer
          .normalize('NFKC')
          .replace(/[٠-٩۰-۹]/g, (ch) => MATCH_DIGIT_MAP[ch] || ch);
        const matches = [
          ...normAnsStr.matchAll(
            /[\(\[]?\s*(\d+|[أابجدهوa-fA-F])\s*[\)\]]?\s*[\-\:\=\→>]+\s*[\(\[]?([^\n،,;]+?)[\)\]]?(?=\s*(?:[،,;]|$|\n))/g
          ),
        ];
        for (const m of matches) {
          const lhsRaw = m[1].trim().toLowerCase();
          const aNum = /^\d+$/.test(lhsRaw) ? parseInt(lhsRaw, 10) : (lhsRaw in letterToIdx ? letterToIdx[lhsRaw] + 1 : NaN);
          if (Number.isNaN(aNum) || aNum < 1 || aNum > rowCount) continue;
          const rhs = m[2].trim();
          const rhsLetter = rhs.replace(/[\(\)\.\s]/g, '').toLowerCase();
          const numRhs = parseInt(rhs.replace(/[^\d]/g, ''), 10);
          if (!Number.isNaN(numRhs) && numRhs >= 1 && numRhs <= rowCount) {
            ansMap.set(numRhs - 1, aNum);
            hasParsedMap = true;
          } else if (rhsLetter in letterToIdx && letterToIdx[rhsLetter] < rowCount) {
            ansMap.set(letterToIdx[rhsLetter], aNum);
            hasParsedMap = true;
          } else {
            const rhsNorm = normalizeArabicForMatch(rhs);
            const bMatchIdx = colB.findIndex((b) => {
              const bNorm = normalizeArabicForMatch(b);
              return bNorm === rhsNorm || (rhsNorm.length >= 2 && (bNorm.includes(rhsNorm) || rhsNorm.includes(bNorm)));
            });
            if (bMatchIdx >= 0) {
              ansMap.set(bMatchIdx, aNum);
              hasParsedMap = true;
            }
          }
        }
      }

      const rows: MatchingRowEntry[] = [];
      for (let i = 0; i < rowCount; i++) {
        rows.push({
          colA: colA[i] || '',
          colB: colB[i] || '',
          answerNumber: ansMap.get(i),
        });
      }

      const cleanTitle = (q.prompt || '').trim();
      const isGenericTitle = /^(صل|طابق|زاوج)\s*(بين\s*العمود|العمود|من\s*العمود)/i.test(cleanTitle);
      groups.push({
        subTitle: cleanTitle && !isGenericTitle ? cleanTitle : undefined,
        rows,
        fallbackAnswerNote: !hasParsedMap && q.correctAnswer ? q.correctAnswer : undefined,
      });
    } else {
      singleBuffer.push(q);
    }
  }
  flushSingleBuffer();
  return groups;
}

interface TemplateTheme {
  headerBg: string;
  headerText: string;
  subText: string;
  accent: string;
  sectionBg: string;
  sectionBorder: string;
  sectionText: string;
  borderColor: string;
  doubleFrame: boolean;
  ministryStyle: boolean;
}

function getTemplateTheme(template: ExamPaperTemplate): TemplateTheme {
  switch (template) {
    case 'modern':
      return {
        headerBg: '#0f172a',
        headerText: '#ffffff',
        subText: '#cbd5e1',
        accent: '#0284c7',
        sectionBg: '#0f172a',
        sectionBorder: '#0f172a',
        sectionText: '#ffffff',
        borderColor: '#94a3b8',
        doubleFrame: false,
        ministryStyle: false,
      };
    case 'classic':
      return {
        headerBg: '#f8fafc',
        headerText: '#0f172a',
        subText: '#334155',
        accent: '#1e293b',
        sectionBg: '#f1f5f9',
        sectionBorder: '#1e293b',
        sectionText: '#0f172a',
        borderColor: '#334155',
        doubleFrame: true,
        ministryStyle: false,
      };
    case 'simple':
      return {
        headerBg: '#ffffff',
        headerText: '#0f172a',
        subText: '#475569',
        accent: '#475569',
        sectionBg: '#f8fafc',
        sectionBorder: '#cbd5e1',
        sectionText: '#0f172a',
        borderColor: '#cbd5e1',
        doubleFrame: false,
        ministryStyle: false,
      };
    case 'blue':
      return {
        headerBg: '#1e3a8a',
        headerText: '#ffffff',
        subText: '#dbeafe',
        accent: '#1d4ed8',
        sectionBg: '#eff6ff',
        sectionBorder: '#1d4ed8',
        sectionText: '#1e3a8a',
        borderColor: '#93c5fd',
        doubleFrame: false,
        ministryStyle: false,
      };
    case 'green':
      return {
        headerBg: '#064e3b',
        headerText: '#ffffff',
        subText: '#d1fae5',
        accent: '#059669',
        sectionBg: '#ecfdf5',
        sectionBorder: '#059669',
        sectionText: '#064e3b',
        borderColor: '#6ee7b7',
        doubleFrame: false,
        ministryStyle: false,
      };
    case 'official':
    default:
      return {
        headerBg: '#ffffff',
        headerText: '#0f172a',
        subText: '#334155',
        accent: '#047857',
        sectionBg: '#f1f5f9',
        sectionBorder: '#334155',
        sectionText: '#0f172a',
        borderColor: '#475569',
        doubleFrame: true,
        ministryStyle: true,
      };
  }
}

let cachedMoeLogoPromise: Promise<HTMLImageElement | null> | null = null;
let cachedMoeDataUrlPromise: Promise<string | null> | null = null;

function loadMinistryLogoDataUrl(): Promise<string | null> {
  if (cachedMoeDataUrlPromise) return cachedMoeDataUrlPromise;
  cachedMoeDataUrlPromise = (async () => {
    try {
      const res = await fetch('/images/moe_logo.png', { cache: 'force-cache' });
      if (!res.ok) return null;
      const blob = await res.blob();
      return await new Promise<string | null>((resolve) => {
        const reader = new FileReader();
        reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : null);
        reader.onerror = () => resolve(null);
        reader.readAsDataURL(blob);
      });
    } catch {
      return null;
    }
  })();
  return cachedMoeDataUrlPromise;
}

function loadMinistryLogoImage(): Promise<HTMLImageElement | null> {
  if (cachedMoeLogoPromise) return cachedMoeLogoPromise;
  cachedMoeLogoPromise = new Promise((resolve) => {
    try {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => resolve(null);
      img.src = '/images/moe_logo.png';
    } catch {
      resolve(null);
    }
  });
  return cachedMoeLogoPromise;
}

function drawMinistryEmblem(ctx: CanvasRenderingContext2D, cx: number, cy: number) {
  ctx.save();
  // Fallback stylized Ministry waves/rays + book emblem if raster logo hasn't loaded
  ctx.strokeStyle = '#0d9488';
  ctx.fillStyle = '#0d9488';
  ctx.lineWidth = 2.6;
  const dots = [
    [-24, -10], [-16, -15], [-8, -18], [0, -19], [8, -18], [16, -15], [24, -10],
    [-20, -2], [-12, -7], [-4, -10], [4, -10], [12, -7], [20, -2],
    [-12, 4], [-4, 0], [4, 0], [12, 4],
  ];
  for (const [dx, dy] of dots) {
    ctx.beginPath();
    ctx.arc(cx + dx, cy + dy, 2.5, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.beginPath();
  ctx.moveTo(cx, cy + 16);
  ctx.quadraticCurveTo(cx - 14, cy + 8, cx - 28, cy + 13);
  ctx.moveTo(cx, cy + 16);
  ctx.quadraticCurveTo(cx + 14, cy + 8, cx + 28, cy + 13);
  ctx.stroke();

  ctx.textAlign = 'center';
  ctx.fillStyle = '#0f766e';
  ctx.font = 'bold 15px "Cairo", Tahoma, Arial, sans-serif';
  ctx.fillText('وزارة التعليم', cx, cy + 34);
  ctx.fillStyle = '#64748b';
  ctx.font = '10px Tahoma, Arial, sans-serif';
  ctx.fillText('Ministry of Education', cx, cy + 47);
  ctx.restore();
}

export async function renderExamPagesToCanvases(opts: ExamExportOptions): Promise<HTMLCanvasElement[]> {
  if (typeof document !== 'undefined' && document.fonts?.ready) {
    await document.fonts.ready.catch(() => {});
  }
  const moeLogoImg = await loadMinistryLogoImage();
  const DPI_SCALE = 2; // 2480 x 3508 backing resolution (true 300 DPI print crispness without altering layout)
  const pageW = 1240;
  const pageH = 1754;
  const marginX = 52;
  const contentW = pageW - marginX * 2;
  const maxBodyY = pageH - 86;

  const lang: ExamLanguageMode = opts.language === 'en' ? 'en' : 'ar';
  const isRtl = lang === 'ar';
  const columns: ExamColumnsCount = opts.columns === 2 || opts.columns === 3 ? opts.columns : 1;
  const template: ExamPaperTemplate = opts.template || 'official';
  const fontScale: ExamFontScale = opts.fontSize || 'medium';
  const useArDigits = Boolean(opts.arabicDigits) && lang === 'ar';
  const isAnswerKey = Boolean(opts.includeAnswers);
  const theme = getTemplateTheme(template);

  const scaleFactor =
    fontScale === 'small' ? 0.85 : fontScale === 'large' ? 1.15 : fontScale === 'huge' ? 1.3 : 1.0;

  const qFontSize = Math.round((columns === 3 ? 17 : columns === 2 ? 19 : 21) * scaleFactor);
  const optFontSize = Math.round((columns === 3 ? 15 : columns === 2 ? 17 : 19) * scaleFactor);
  const lineStep = Math.round(qFontSize * 1.55);
  const optLineStep = Math.round(optFontSize * 1.55);

  const d = (val: string | number) => formatDisplayDigits(val, useArDigits);
  const letters = lang === 'en' ? OPTION_LETTERS_EN : OPTION_LETTERS_AR;

  const pageCanvases: HTMLCanvasElement[] = [];

  const drawPageFrame = (c: CanvasRenderingContext2D) => {
    if (theme.doubleFrame) {
      c.strokeStyle = theme.borderColor;
      c.lineWidth = 2.5;
      c.strokeRect(28, 28, pageW - 56, pageH - 56);
      c.lineWidth = 1;
      c.strokeRect(34, 34, pageW - 72, pageH - 72);
    }
  };

  const createNewPage = () => {
    const c = document.createElement('canvas');
    c.width = pageW * DPI_SCALE;
    c.height = pageH * DPI_SCALE;
    const x = c.getContext('2d')!;
    x.setTransform(DPI_SCALE, 0, 0, DPI_SCALE, 0, 0);
    x.imageSmoothingEnabled = true;
    x.imageSmoothingQuality = 'high';
    x.fillStyle = '#ffffff';
    x.fillRect(0, 0, pageW, pageH);
    x.direction = isRtl ? 'rtl' : 'ltr';
    x.textAlign = isRtl ? 'right' : 'left';
    drawPageFrame(x);
    return { canvas: c, ctx: x };
  };

  let { canvas, ctx } = createNewPage();
  pageCanvases.push(canvas);

  const hasTeacherName = Boolean(opts.teacherName && opts.teacherName.trim());
  let cursorY = 50;

  // --- DRAW HEADER BLOCK ON PAGE 1 ---
  const drawPageOneHeader = () => {
    const startX = marginX;
    const startY = 48;

    if (template === 'official' || template === 'classic') {
      // Official 3-Column Header Table (Matching Saudi Ministry Exam Template)
      const topH = 128;
      ctx.fillStyle = theme.headerBg;
      ctx.fillRect(startX, startY, contentW, topH);
      ctx.strokeStyle = theme.borderColor;
      ctx.lineWidth = 2;
      ctx.strokeRect(startX, startY, contentW, topH);

      // Right Info Column Lines
      const rightEdge = pageW - marginX - 18;
      const leftEdge = marginX + 18;
      ctx.textAlign = isRtl ? 'right' : 'left';
      ctx.fillStyle = theme.headerText;
      ctx.font = '900 19px "Cairo", Tahoma, Arial, sans-serif';
      const rightLines: string[] = [];
      if (lang === 'ar') {
        rightLines.push('المملكة العربية السعودية');
        rightLines.push('وزارة التعليم');
        if (opts.educationDept?.trim()) rightLines.push(opts.educationDept.trim());
        if (opts.educationOffice?.trim()) rightLines.push(opts.educationOffice.trim());
        if (opts.schoolName?.trim()) rightLines.push(opts.schoolName.trim());
      } else {
        rightLines.push('Kingdom of Saudi Arabia');
        rightLines.push('Ministry of Education');
        if (opts.schoolName?.trim()) rightLines.push(opts.schoolName.trim());
      }

      const rStep = rightLines.length > 4 ? 22 : rightLines.length === 4 ? 26 : 31;
      rightLines.slice(0, 5).forEach((ln, idx) => {
        ctx.font = idx < 2 ? '900 18px "Cairo", Tahoma, Arial, sans-serif' : 'bold 16px "Cairo", Tahoma, Arial, sans-serif';
        ctx.fillStyle = idx < 2 ? '#0f172a' : '#334155';
        ctx.fillText(ln, isRtl ? rightEdge : leftEdge, startY + 28 + idx * rStep);
      });

      // Center Emblem (Official Ministry of Education PNG Logo)
      if (template === 'official') {
        if (moeLogoImg && moeLogoImg.naturalWidth > 0) {
          const maxLogoH = 114;
          const maxLogoW = 160;
          const ratio = Math.min(maxLogoW / moeLogoImg.naturalWidth, maxLogoH / moeLogoImg.naturalHeight);
          const drawW = Math.round(moeLogoImg.naturalWidth * ratio);
          const drawH = Math.round(moeLogoImg.naturalHeight * ratio);
          ctx.drawImage(moeLogoImg, pageW / 2 - drawW / 2, startY + (topH - drawH) / 2, drawW, drawH);
        } else {
          drawMinistryEmblem(ctx, pageW / 2, startY + 46);
        }
      } else {
        ctx.textAlign = 'center';
        ctx.fillStyle = '#0f172a';
        ctx.font = '900 22px "Cairo", Tahoma, Arial, sans-serif';
        ctx.fillText(opts.examTitle, pageW / 2, startY + 56);
        ctx.fillStyle = '#475569';
        ctx.font = 'bold 17px "Cairo", Tahoma, Arial, sans-serif';
        ctx.fillText(opts.semester, pageW / 2, startY + 90);
      }

      // Left / Opposite Metadata Lines (Subject, Grade, Time, Period)
      const metaX = isRtl ? leftEdge + 260 : pageW - marginX - 270;
      ctx.textAlign = isRtl ? 'right' : 'left';
      const periodText = opts.period?.trim() || opts.semester;
      const metaLines =
        lang === 'ar'
          ? [
              `المادة: ${opts.subject}`,
              `الصف: ${opts.grade}`,
              `الزمن: ${d(opts.durationMinutes)}`,
              `الفترة: ${d(periodText)}`,
            ]
          : [
              `Subject: ${opts.subject}`,
              `Grade: ${opts.grade}`,
              `Time: ${opts.durationMinutes}`,
              `Term: ${periodText}`,
            ];

      metaLines.forEach((ln, idx) => {
        ctx.fillStyle = '#0f172a';
        ctx.font = 'bold 17px "Cairo", Tahoma, Arial, sans-serif';
        ctx.fillText(ln, metaX, startY + 29 + idx * 27);
      });

      // Centered Title Strip directly under Header Box
      cursorY = startY + topH + 14;
      ctx.textAlign = 'center';
      ctx.fillStyle = isAnswerKey ? '#065f46' : '#0f172a';
      ctx.font = '900 25px "Cairo", Tahoma, Arial, sans-serif';
      const titleDisplay = isAnswerKey
        ? lang === 'en'
          ? `Answer Key: ${opts.examTitle}`
          : `نموذج إجابة: ${opts.examTitle}`
        : opts.examTitle;
      ctx.fillText(titleDisplay, pageW / 2, cursorY + 24);
      cursorY += 42;
    } else {
      // Colored Banner Templates (modern, blue, green, simple)
      const bannerH = 122;
      ctx.fillStyle = theme.headerBg;
      ctx.strokeStyle = theme.borderColor;
      ctx.lineWidth = template === 'simple' ? 1.5 : 2;
      ctx.beginPath();
      ctx.roundRect(startX, startY, contentW, bannerH, 10);
      ctx.fill();
      if (template === 'simple') ctx.stroke();

      ctx.textAlign = isRtl ? 'right' : 'left';
      ctx.fillStyle = theme.headerText;
      ctx.font = '900 25px "Cairo", Tahoma, Arial, sans-serif';
      const titleText = isAnswerKey
        ? lang === 'en'
          ? `Answer Key: ${opts.examTitle}`
          : `نموذج إجابة: ${opts.examTitle}`
        : opts.examTitle;
      ctx.fillText(titleText, isRtl ? pageW - marginX - 24 : marginX + 24, startY + 46);

      ctx.fillStyle = theme.subText;
      ctx.font = 'bold 18px "Cairo", Tahoma, Arial, sans-serif';
      const subLine =
        lang === 'en'
          ? `${opts.schoolName}  •  ${opts.subject}  •  ${opts.grade}`
          : `${opts.schoolName}  •  المادة: ${opts.subject}  •  الصف: ${opts.grade}`;
      ctx.fillText(subLine, isRtl ? pageW - marginX - 24 : marginX + 24, startY + 86);

      ctx.textAlign = isRtl ? 'left' : 'right';
      ctx.fillStyle = theme.headerText;
      ctx.font = 'bold 17px "Cairo", Tahoma, Arial, sans-serif';
      const rightMeta1 = lang === 'en' ? `Marks: ${opts.totalMarks}` : `الدرجة: ${d(opts.totalMarks)}`;
      const rightMeta2 = lang === 'en' ? `Time: ${opts.durationMinutes}` : `الزمن: ${d(opts.durationMinutes)}`;
      ctx.fillText(rightMeta1, isRtl ? marginX + 24 : pageW - marginX - 24, startY + 46);
      ctx.fillText(rightMeta2, isRtl ? marginX + 24 : pageW - marginX - 24, startY + 86);

      cursorY = startY + bannerH + 16;
    }

    // Student Name + Seat Number + Grade Strip (in Non-Answer Key mode)
    if (!isAnswerKey) {
      const stripH = 44;
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = theme.borderColor;
      ctx.lineWidth = 1.6;
      ctx.strokeRect(marginX, cursorY, contentW, stripH);

      // Dividers matching Student Name | Box | Seat | Box | Score | Total
      const cells = isRtl
        ? [
            { w: 120, text: 'اسم الطالب', bg: '#f8fafc', bold: true },
            { w: 420, text: '', bg: '#ffffff', bold: false },
            { w: 125, text: 'رقم الجلوس', bg: '#f8fafc', bold: true },
            { w: 185, text: '', bg: '#ffffff', bold: false },
            { w: 95, text: 'الدرجة', bg: '#f8fafc', bold: true },
            { w: 95, text: '', bg: '#ffffff', bold: false },
            { w: contentW - 1040, text: `من ${d(opts.totalMarks)}`, bg: '#f8fafc', bold: true },
          ]
        : [
            { w: 140, text: 'Student Name', bg: '#f8fafc', bold: true },
            { w: 410, text: '', bg: '#ffffff', bold: false },
            { w: 115, text: 'Seat No.', bg: '#f8fafc', bold: true },
            { w: 175, text: '', bg: '#ffffff', bold: false },
            { w: 95, text: 'Score', bg: '#f8fafc', bold: true },
            { w: 95, text: '', bg: '#ffffff', bold: false },
            { w: contentW - 1030, text: `/ ${opts.totalMarks}`, bg: '#f8fafc', bold: true },
          ];

      let cx = isRtl ? pageW - marginX : marginX;
      for (const cell of cells) {
        const cellX = isRtl ? cx - cell.w : cx;
        ctx.fillStyle = cell.bg;
        ctx.fillRect(cellX, cursorY, cell.w, stripH);
        ctx.strokeRect(cellX, cursorY, cell.w, stripH);
        if (cell.text) {
          ctx.fillStyle = '#0f172a';
          ctx.font = `${cell.bold ? 'bold' : ''} 17px "Cairo", Tahoma, Arial, sans-serif`;
          ctx.textAlign = 'center';
          ctx.fillText(cell.text, cellX + cell.w / 2, cursorY + 29);
        }
        cx = isRtl ? cx - cell.w : cx + cell.w;
      }

      cursorY += stripH + 14;
    }

    // Optional Mirror Grade Tally Table at Top of Exam (مرآية في أول الاختبار)
    if (opts.showMirrorCover && !isAnswerKey) {
      const activeSecs = opts.sections.filter((s) => s.questions.length > 0);
      if (activeSecs.length > 0) {
        const rowH = 38;
        const headers =
          lang === 'en'
            ? ['Question', 'Max Mark', 'Written Mark', 'Grader', 'Reviewer']
            : ['السؤال', 'الدرجة رقماً', 'الدرجة كتابة', 'المصحح', 'المراجع'];
        const colWidths = [contentW * 0.24, contentW * 0.16, contentW * 0.24, contentW * 0.18, contentW * 0.18];

        // Header Row
        let cx = isRtl ? pageW - marginX : marginX;
        ctx.strokeStyle = theme.borderColor;
        ctx.lineWidth = 1.4;
        for (let i = 0; i < headers.length; i++) {
          const w = colWidths[i];
          const x = isRtl ? cx - w : cx;
          ctx.fillStyle = '#e2e8f0';
          ctx.fillRect(x, cursorY, w, rowH);
          ctx.strokeRect(x, cursorY, w, rowH);
          ctx.fillStyle = '#0f172a';
          ctx.font = '900 16px "Cairo", Tahoma, Arial, sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText(headers[i], x + w / 2, cursorY + 25);
          cx = isRtl ? cx - w : cx + w;
        }
        cursorY += rowH;

        activeSecs.forEach((sec, idx) => {
          const secMarks = Math.round(sec.questions.length * sec.pointsPerQuestion * 10) / 10;
          const qLabel =
            lang === 'en' ? `Q${idx + 1} (${secMarks})` : `السؤال ${ORDINAL_ARABIC[idx] || d(idx + 1)} (${d(secMarks)})`;
          const vals = [qLabel, '', '', '', ''];
          let rx = isRtl ? pageW - marginX : marginX;
          for (let i = 0; i < vals.length; i++) {
            const w = colWidths[i];
            const x = isRtl ? rx - w : rx;
            ctx.fillStyle = i === 0 ? '#f8fafc' : '#ffffff';
            ctx.fillRect(x, cursorY, w, rowH);
            ctx.strokeRect(x, cursorY, w, rowH);
            if (vals[i]) {
              ctx.fillStyle = '#0f172a';
              ctx.font = 'bold 15px "Cairo", Tahoma, Arial, sans-serif';
              ctx.textAlign = 'center';
              ctx.fillText(vals[i], x + w / 2, cursorY + 24);
            }
            rx = isRtl ? rx - w : rx + w;
          }
          cursorY += rowH;
        });

        // Total Row
        let tx = isRtl ? pageW - marginX : marginX;
        const totLabel =
          lang === 'en' ? `Total (${opts.totalMarks})` : `المجموع الكلي (${d(opts.totalMarks)} درجة)`;
        for (let i = 0; i < 5; i++) {
          const w = colWidths[i];
          const x = isRtl ? tx - w : tx;
          ctx.fillStyle = '#f1f5f9';
          ctx.fillRect(x, cursorY, w, rowH);
          ctx.strokeRect(x, cursorY, w, rowH);
          if (i === 0) {
            ctx.fillStyle = '#0f172a';
            ctx.font = '900 16px "Cairo", Tahoma, Arial, sans-serif';
            ctx.textAlign = 'center';
            ctx.fillText(totLabel, x + w / 2, cursorY + 25);
          }
          tx = isRtl ? tx - w : tx + w;
        }
        cursorY += rowH + 18;
      }
    }
  };

  drawPageOneHeader();

  const startFreshPage = (continuationTitle?: string) => {
    ({ canvas, ctx } = createNewPage());
    pageCanvases.push(canvas);
    cursorY = 58;
    if (continuationTitle) {
      ctx.textAlign = isRtl ? 'right' : 'left';
      ctx.fillStyle = '#475569';
      ctx.font = 'bold 16px "Cairo", Tahoma, Arial, sans-serif';
      ctx.fillText(continuationTitle, isRtl ? pageW - marginX - 6 : marginX + 6, cursorY);
      cursorY += 22;
    }
  };

  const ensureSpace = (neededHeight: number, continuationTitle?: string) => {
    if (cursorY + neededHeight > maxBodyY) {
      startFreshPage(continuationTitle);
    }
  };

  // --- DRAW QUESTIONS SECTION BY SECTION ---
  let globalQuestionNumber = 1;

  opts.sections.forEach((section, secIdx) => {
    if (!section.questions || section.questions.length === 0) return;

    const sectionMarks = Math.round(section.questions.length * section.pointsPerQuestion * 10) / 10;
    const ord = ORDINAL_ARABIC[secIdx] || `${secIdx + 1}`;
    const meta = QUESTION_TYPE_META[section.questionType];
    const secInstr = lang === 'en' ? meta.instructionEn : section.instruction;
    const secHeaderTitle =
      lang === 'en' ? `Question ${secIdx + 1}: ${secInstr}` : `السؤال ${ord}: ${secInstr}`;
    const continuationLabel =
      lang === 'en' ? `Continued: Question ${secIdx + 1}` : `تابع السؤال ${ord}`;

    ensureSpace(125);

    // Section Header Bar (Full Width Table Row)
    const secHeaderH = 44;
    ctx.fillStyle = theme.sectionBg;
    ctx.strokeStyle = theme.sectionBorder;
    ctx.lineWidth = 1.8;
    ctx.fillRect(marginX, cursorY, contentW, secHeaderH);
    ctx.strokeRect(marginX, cursorY, contentW, secHeaderH);

    // Marks badge cell on opposite end
    const marksBoxW = 148;
    const marksBoxX = isRtl ? marginX : pageW - marginX - marksBoxW;
    ctx.strokeRect(marksBoxX, cursorY, marksBoxW, secHeaderH);

    ctx.textAlign = isRtl ? 'right' : 'left';
    ctx.fillStyle = theme.sectionText;
    ctx.font = '900 20px "Cairo", Tahoma, Arial, sans-serif';
    ctx.fillText(secHeaderTitle, isRtl ? pageW - marginX - 14 : marginX + 14, cursorY + 29);

    ctx.textAlign = 'center';
    ctx.fillText(formatMarksLabel(sectionMarks, lang, useArDigits), marksBoxX + marksBoxW / 2, cursorY + 29);

    cursorY += secHeaderH;

    // Special Official 2-Column Matching Table Layout (( أ ) | [......] + ( ب ))
    if (section.questionType === 'matching') {
      const matchingGroups = buildMatchingTableGroups(section.questions);
      const colAW = Math.round(contentW * 0.46);
      const colBW = contentW - colAW;
      const colAX = isRtl ? marginX + colBW : marginX;
      const colBX = isRtl ? marginX : marginX + colAW;
      const colHeaderH = 34;

      const drawMatchingColHeaders = () => {
        ctx.fillStyle = '#f8fafc';
        ctx.fillRect(colAX, cursorY, colAW, colHeaderH);
        ctx.fillRect(colBX, cursorY, colBW, colHeaderH);
        ctx.strokeStyle = '#64748b';
        ctx.lineWidth = 1.4;
        ctx.strokeRect(colAX, cursorY, colAW, colHeaderH);
        ctx.strokeRect(colBX, cursorY, colBW, colHeaderH);
        ctx.fillStyle = '#0f172a';
        ctx.font = `900 ${qFontSize}px "Cairo", Tahoma, Arial, sans-serif`;
        ctx.textAlign = 'center';
        ctx.fillText(lang === 'en' ? '( A )' : '( أ )', colAX + colAW / 2, cursorY + Math.round(colHeaderH * 0.68));
        ctx.fillText(lang === 'en' ? '( B )' : '( ب )', colBX + colBW / 2, cursorY + Math.round(colHeaderH * 0.68));
        cursorY += colHeaderH;
      };

      matchingGroups.forEach((grp, gIdx) => {
        if (gIdx > 0 || grp.subTitle) {
          if (gIdx > 0) cursorY += 10;
          if (grp.subTitle) {
            ensureSpace(46, continuationLabel);
            ctx.fillStyle = theme.sectionBg;
            ctx.strokeStyle = theme.sectionBorder;
            ctx.lineWidth = 1.5;
            ctx.fillRect(marginX, cursorY, contentW, 38);
            ctx.strokeRect(marginX, cursorY, contentW, 38);
            ctx.textAlign = isRtl ? 'right' : 'left';
            ctx.fillStyle = theme.sectionText;
            ctx.font = '900 18px "Cairo", Tahoma, Arial, sans-serif';
            ctx.fillText(d(grp.subTitle), isRtl ? pageW - marginX - 14 : marginX + 14, cursorY + 25);
            cursorY += 38;
          }
        }

        ensureSpace(colHeaderH + 46, continuationLabel);
        drawMatchingColHeaders();

        grp.rows.forEach((row, rIdx) => {
          const aStr = row.colA ? `${d(rIdx + 1)}. ${d(row.colA)}` : '';
          const bStr = row.colB ? d(row.colB) : '';

          ctx.font = `bold ${optFontSize}px "Cairo", Tahoma, Arial, sans-serif`;
          const aLines = aStr ? wrapLines(ctx, aStr, colAW - 26) : [''];
          const bLines = bStr ? wrapLines(ctx, bStr, colBW - 84) : [''];
          const rowH = Math.max(42, Math.max(aLines.length, bLines.length) * optLineStep + 16);

          const pagesBefore = pageCanvases.length;
          ensureSpace(rowH + 4, continuationLabel);
          if (pageCanvases.length > pagesBefore) {
            drawMatchingColHeaders();
          }

          // Row Cells
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(colAX, cursorY, colAW, rowH);
          ctx.fillRect(colBX, cursorY, colBW, rowH);
          ctx.strokeStyle = '#94a3b8';
          ctx.lineWidth = 1.2;
          ctx.strokeRect(colAX, cursorY, colAW, rowH);
          ctx.strokeRect(colBX, cursorY, colBW, rowH);

          // Column (A) Numbered Item
          ctx.fillStyle = '#0f172a';
          ctx.font = `bold ${optFontSize}px "Cairo", Tahoma, Arial, sans-serif`;
          ctx.textAlign = isRtl ? 'right' : 'left';
          const aTotalTextH = aLines.length * optLineStep;
          let ay = cursorY + Math.max(Math.round(optFontSize * 1.15) + 4, (rowH - aTotalTextH) / 2 + optFontSize);
          for (const ln of aLines) {
            if (ln) {
              ctx.fillText(ln, isRtl ? colAX + colAW - 14 : colAX + 14, ay);
            }
            ay += optLineStep;
          }

          // Column (B) Small [ ...... ] Answer Box + Text
          if (row.colB || row.answerNumber !== undefined) {
            const boxW = 46;
            const boxH = 26;
            const boxX = isRtl ? colBX + colBW - boxW - 12 : colBX + 12;
            const boxY = cursorY + Math.round((rowH - boxH) / 2);
            const showNum = isAnswerKey && row.answerNumber !== undefined;

            ctx.save();
            ctx.fillStyle = showNum ? '#bbf7d0' : '#ffffff';
            ctx.strokeStyle = showNum ? '#16a34a' : '#64748b';
            ctx.lineWidth = showNum ? 1.6 : 1.2;
            ctx.beginPath();
            ctx.roundRect(boxX, boxY, boxW, boxH, 5);
            ctx.fill();
            ctx.stroke();

            ctx.fillStyle = showNum ? '#065f46' : '#64748b';
            ctx.font = `${showNum ? '900' : 'bold'} ${Math.max(14, optFontSize - 2)}px "Cairo", Tahoma, Arial, sans-serif`;
            ctx.textAlign = 'center';
            ctx.fillText(
              showNum ? d(row.answerNumber!) : '......',
              boxX + boxW / 2,
              boxY + Math.round(boxH * 0.68)
            );
            ctx.restore();

            ctx.fillStyle = '#1e293b';
            ctx.font = `600 ${optFontSize}px "Cairo", Tahoma, Arial, sans-serif`;
            ctx.textAlign = isRtl ? 'right' : 'left';
            const bTotalTextH = bLines.length * optLineStep;
            let by = cursorY + Math.max(Math.round(optFontSize * 1.15) + 4, (rowH - bTotalTextH) / 2 + optFontSize);
            const bTextX = isRtl ? boxX - 12 : boxX + boxW + 12;
            for (const ln of bLines) {
              if (ln) {
                ctx.fillText(ln, bTextX, by);
              }
              by += optLineStep;
            }
          }

          cursorY += rowH;
        });

        if (isAnswerKey && grp.fallbackAnswerNote) {
          ctx.font = `bold ${optFontSize}px "Cairo", Tahoma, Arial, sans-serif`;
          const noteLines = wrapLines(ctx, `${lang === 'en' ? '✓ Answer: ' : '✓ الإجابة: '}${d(grp.fallbackAnswerNote)}`, contentW - 28);
          const noteH = Math.max(36, noteLines.length * optLineStep + 14);
          ensureSpace(noteH + 4, continuationLabel);
          ctx.fillStyle = '#dcfce7';
          ctx.fillRect(marginX, cursorY, contentW, noteH);
          ctx.strokeStyle = '#86efac';
          ctx.strokeRect(marginX, cursorY, contentW, noteH);
          ctx.fillStyle = '#065f46';
          ctx.textAlign = isRtl ? 'right' : 'left';
          let ny = cursorY + Math.round(optFontSize * 1.15) + 4;
          for (const ln of noteLines) {
            if (ln) ctx.fillText(ln, isRtl ? pageW - marginX - 14 : marginX + 14, ny);
            ny += optLineStep;
          }
          cursorY += noteH;
        }
      });

      globalQuestionNumber += section.questions.length;
      cursorY += 18;
      return;
    }

    // Helper to measure & draw a single question box cleanly inside (colX, colW)
    const measureQuestionBlock = (q: ExamQuestion, qNum: number, boxW: number) => {
      ctx.font = `bold ${qFontSize}px "Cairo", Tahoma, Arial, sans-serif`;
      const qTitle = `${d(qNum)}- ${d(q.prompt)}`;
      const promptLines = wrapLines(ctx, qTitle, boxW - 24);

      const hasOpts = Boolean(q.options && q.options.length > 0);
      const opts = q.options || [];
      let optRowMode: '4col' | '2col' | '1col' = '1col';
      if (hasOpts && section.questionType === 'mcq') {
        if (columns === 1 && opts.length <= 4 && opts.every((o) => o.length <= 26)) {
          optRowMode = '4col';
        } else if (columns <= 2 && opts.length <= 4 && opts.every((o) => o.length <= 34)) {
          optRowMode = '2col';
        }
      }

      const promptH = promptLines.length * lineStep + 14;
      let optsH = 0;
      if (hasOpts) {
        if (optRowMode === '4col') {
          optsH = Math.max(40, optLineStep + 14);
        } else if (optRowMode === '2col') {
          optsH = Math.ceil(opts.length / 2) * Math.max(36, optLineStep + 12);
        } else {
          optsH = opts.length * Math.max(32, optLineStep + 8);
        }
      }

      const tfBarH = section.questionType === 'true_false' ? 38 : 0;
      const matchH = q.matchingRight && q.matchingRight.length > 0 ? 34 : 0;
      const essayH = section.questionType === 'essay' && !isAnswerKey ? 62 : 0;
      const winOptIdx = isAnswerKey ? findWinningOptionIndex(opts, q.correctAnswer) : -1;
      const tfAnsClass = isAnswerKey && section.questionType === 'true_false' ? classifyTrueFalseAnswer(q.correctAnswer) : null;
      const needsExplicitAnswerBox =
        Boolean(isAnswerKey && q.correctAnswer && String(q.correctAnswer).trim()) &&
        ((section.questionType !== 'mcq' && section.questionType !== 'true_false') ||
          (section.questionType === 'mcq' && winOptIdx === -1) ||
          (section.questionType === 'true_false' && tfAnsClass === null));

      let ansLines: string[] = [];
      let ansKeyNonMcqH = 0;
      if (needsExplicitAnswerBox && q.correctAnswer) {
        ctx.font = `bold ${optFontSize}px "Cairo", Tahoma, Arial, sans-serif`;
        const ansPrefix = lang === 'en' ? '✓ Answer: ' : '✓ الإجابة: ';
        ansLines = wrapLines(ctx, `${ansPrefix}${d(q.correctAnswer)}`, boxW - 28);
        ansKeyNonMcqH = Math.max(36, ansLines.length * optLineStep + 14);
      }

      const totalH = promptH + optsH + tfBarH + matchH + essayH + ansKeyNonMcqH + 6;
      return { promptLines, optRowMode, promptH, optsH, tfBarH, matchH, essayH, ansKeyNonMcqH, ansLines, totalH, winOptIdx, tfAnsClass, needsExplicitAnswerBox };
    };

    const drawQuestionBlock = (
      q: ExamQuestion,
      qNum: number,
      boxX: number,
      boxY: number,
      boxW: number,
      measured: ReturnType<typeof measureQuestionBlock>
    ) => {
      // Draw subtle bordered card / table row
      ctx.strokeStyle = '#94a3b8';
      ctx.lineWidth = 1.2;
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(boxX, boxY, boxW, measured.totalH);
      ctx.strokeRect(boxX, boxY, boxW, measured.totalH);

      let y = boxY + Math.round(qFontSize * 1.2) + 4;
      ctx.fillStyle = '#0f172a';
      ctx.font = `bold ${qFontSize}px "Cairo", Tahoma, Arial, sans-serif`;
      ctx.textAlign = isRtl ? 'right' : 'left';

      for (const ln of measured.promptLines) {
        if (ln) {
          ctx.fillText(ln, isRtl ? boxX + boxW - 14 : boxX + 14, y);
        }
        y += lineStep;
      }

      // True / False inline clean choice cells
      if (section.questionType === 'true_false') {
        const tfY = boxY + measured.promptH;
        const tfH = measured.tfBarH;
        const halfW = boxW / 2;
        const isTrueAns = isAnswerKey && measured.tfAnsClass === 'true';
        const isFalseAns = isAnswerKey && measured.tfAnsClass === 'false';

        const cell1X = isRtl ? boxX + halfW : boxX;
        const cell2X = isRtl ? boxX : boxX + halfW;

        ctx.fillStyle = isTrueAns ? '#bbf7d0' : '#f8fafc';
        ctx.fillRect(cell1X, tfY, halfW, tfH);
        ctx.strokeRect(cell1X, tfY, halfW, tfH);
        ctx.fillStyle = isTrueAns ? '#065f46' : '#1e293b';
        ctx.font = `${isTrueAns ? '900' : 'bold'} ${optFontSize}px "Cairo", Tahoma, Arial, sans-serif`;
        ctx.textAlign = 'center';
        ctx.fillText(lang === 'en' ? '(  ✓  )  True' : '(  ✓  )  صح', cell1X + halfW / 2, tfY + 25);

        ctx.fillStyle = isFalseAns ? '#bbf7d0' : '#f8fafc';
        ctx.fillRect(cell2X, tfY, halfW, tfH);
        ctx.strokeRect(cell2X, tfY, halfW, tfH);
        ctx.fillStyle = isFalseAns ? '#065f46' : '#1e293b';
        ctx.font = `${isFalseAns ? '900' : 'bold'} ${optFontSize}px "Cairo", Tahoma, Arial, sans-serif`;
        ctx.fillText(lang === 'en' ? '(  ✗  )  False' : '(  ✗  )  خطأ', cell2X + halfW / 2, tfY + 25);
      }

      // MCQ / WordBank / Ordering Options inside crisp bordered grid cells (just like Tahdeeri PDF!)
      if (q.options && q.options.length > 0) {
        const opts = q.options;
        const optStartY = boxY + measured.promptH;
        ctx.font = `${optFontSize}px "Cairo", Tahoma, Arial, sans-serif`;

        if (measured.optRowMode === '4col') {
          const cellW = boxW / opts.length;
          const cellH = measured.optsH;
          opts.forEach((opt, oIdx) => {
            const cellX = isRtl ? boxX + boxW - (oIdx + 1) * cellW : boxX + oIdx * cellW;
            const win = isAnswerKey && measured.winOptIdx === oIdx;
            ctx.fillStyle = win ? '#bbf7d0' : '#ffffff';
            ctx.fillRect(cellX, optStartY, cellW, cellH);
            ctx.strokeStyle = '#94a3b8';
            ctx.strokeRect(cellX, optStartY, cellW, cellH);

            ctx.fillStyle = win ? '#065f46' : '#1e293b';
            ctx.font = `${win ? '900' : '600'} ${optFontSize}px "Cairo", Tahoma, Arial, sans-serif`;
            ctx.textAlign = isRtl ? 'right' : 'left';
            const labelStr = `(${letters[oIdx] || oIdx + 1}) ${d(opt)}`;
            ctx.fillText(labelStr, isRtl ? cellX + cellW - 10 : cellX + 10, optStartY + Math.round(cellH * 0.65));
          });
        } else if (measured.optRowMode === '2col') {
          const cellW = boxW / 2;
          const rowH = Math.max(36, optLineStep + 12);
          opts.forEach((opt, oIdx) => {
            const row = Math.floor(oIdx / 2);
            const col = oIdx % 2;
            const cellY = optStartY + row * rowH;
            const cellX = isRtl ? boxX + (1 - col) * cellW : boxX + col * cellW;
            const win = isAnswerKey && measured.winOptIdx === oIdx;
            ctx.fillStyle = win ? '#bbf7d0' : '#ffffff';
            ctx.fillRect(cellX, cellY, cellW, rowH);
            ctx.strokeStyle = '#94a3b8';
            ctx.strokeRect(cellX, cellY, cellW, rowH);

            ctx.fillStyle = win ? '#065f46' : '#1e293b';
            ctx.font = `${win ? '900' : '600'} ${optFontSize}px "Cairo", Tahoma, Arial, sans-serif`;
            ctx.textAlign = isRtl ? 'right' : 'left';
            const labelStr = `(${letters[oIdx] || oIdx + 1}) ${d(opt)}`;
            ctx.fillText(labelStr, isRtl ? cellX + cellW - 10 : cellX + 10, cellY + Math.round(rowH * 0.66));
          });
        } else {
          const rowH = Math.max(32, optLineStep + 8);
          opts.forEach((opt, oIdx) => {
            const cellY = optStartY + oIdx * rowH;
            const win = isAnswerKey && measured.winOptIdx === oIdx;
            ctx.fillStyle = win ? '#bbf7d0' : '#ffffff';
            ctx.fillRect(boxX, cellY, boxW, rowH);
            ctx.strokeStyle = '#94a3b8';
            ctx.strokeRect(boxX, cellY, boxW, rowH);

            ctx.fillStyle = win ? '#065f46' : '#1e293b';
            ctx.font = `${win ? '900' : '600'} ${optFontSize}px "Cairo", Tahoma, Arial, sans-serif`;
            ctx.textAlign = isRtl ? 'right' : 'left';
            ctx.fillText(
              `(${letters[oIdx] || oIdx + 1}) ${d(opt)}`,
              isRtl ? boxX + boxW - 14 : boxX + 14,
              cellY + Math.round(rowH * 0.68)
            );
          });
        }
      }

      if (q.matchingRight && q.matchingRight.length > 0) {
        const mY = boxY + measured.promptH + measured.optsH + 22;
        ctx.fillStyle = '#334155';
        ctx.font = `bold ${optFontSize}px "Cairo", Tahoma, Arial, sans-serif`;
        ctx.textAlign = isRtl ? 'right' : 'left';
        ctx.fillText(
          `${lang === 'en' ? 'Column (B)' : 'العمود (ب)'}: ${q.matchingRight.map((r) => d(r)).join('  •  ')}`,
          isRtl ? boxX + boxW - 14 : boxX + 14,
          mY
        );
      }

      if (section.questionType === 'essay' && !isAnswerKey) {
        const lStart = boxY + measured.promptH + 14;
        ctx.strokeStyle = '#cbd5e1';
        ctx.lineWidth = 1.2;
        for (let l = 0; l < 2; l++) {
          ctx.beginPath();
          ctx.moveTo(boxX + 18, lStart + l * 26);
          ctx.lineTo(boxX + boxW - 18, lStart + l * 26);
          ctx.stroke();
        }
      }

      if (measured.needsExplicitAnswerBox && q.correctAnswer) {
        const ansBoxY = boxY + measured.promptH + measured.optsH + measured.tfBarH + measured.matchH;
        const ansBoxH = measured.ansKeyNonMcqH;
        ctx.fillStyle = '#dcfce7';
        ctx.fillRect(boxX + 4, ansBoxY + 2, boxW - 8, Math.max(30, ansBoxH - 4));
        ctx.strokeStyle = '#86efac';
        ctx.strokeRect(boxX + 4, ansBoxY + 2, boxW - 8, Math.max(30, ansBoxH - 4));

        ctx.fillStyle = '#065f46';
        ctx.font = `bold ${optFontSize}px "Cairo", Tahoma, Arial, sans-serif`;
        ctx.textAlign = isRtl ? 'right' : 'left';
        const linesToDraw =
          measured.ansLines && measured.ansLines.length > 0
            ? measured.ansLines
            : [`${lang === 'en' ? '✓ Answer' : '✓ الإجابة'}: ${d(q.correctAnswer)}`];
        let ay = ansBoxY + Math.round(optFontSize * 1.15) + 4;
        for (const aLn of linesToDraw) {
          if (aLn) {
            ctx.fillText(aLn, isRtl ? boxX + boxW - 14 : boxX + 14, ay);
          }
          ay += optLineStep;
        }
      }
    };

    // Layout questions in 1, 2, or 3 columns
    const gap = columns > 1 ? 10 : 0;
    const colW = (contentW - gap * (columns - 1)) / columns;

    for (let i = 0; i < section.questions.length; i += columns) {
      const rowSlice = section.questions.slice(i, i + columns);
      const measuredList = rowSlice.map((q, cIdx) => measureQuestionBlock(q, globalQuestionNumber + cIdx, colW));
      const rowMaxH = Math.max(...measuredList.map((m) => m.totalH));

      ensureSpace(rowMaxH + 6, continuationLabel);

      rowSlice.forEach((q, cIdx) => {
        const colX = isRtl
          ? pageW - marginX - (cIdx + 1) * colW - cIdx * gap
          : marginX + cIdx * (colW + gap);
        drawQuestionBlock(q, globalQuestionNumber + cIdx, colX, cursorY, colW, {
          ...measuredList[cIdx],
          totalH: rowMaxH,
        });
      });

      globalQuestionNumber += rowSlice.length;
      cursorY += rowMaxH + (columns > 1 ? 8 : 0);
    }

    cursorY += 18;
  });

  // Optional Teacher Name ONLY if explicitly provided by manager (printed at end of last page)
  if (hasTeacherName) {
    ensureSpace(54);
    ctx.textAlign = isRtl ? 'left' : 'right';
    ctx.fillStyle = '#0f172a';
    ctx.font = '900 19px "Cairo", Tahoma, Arial, sans-serif';
    const teacherLabel =
      lang === 'en' ? `Subject Teacher: ${opts.teacherName.trim()}` : `معلم/ة المادة: ${opts.teacherName.trim()}`;
    ctx.fillText(teacherLabel, isRtl ? marginX + 12 : pageW - marginX - 12, cursorY + 26);
  }

  // Footer on every page
  pageCanvases.forEach((pCanvas, i) => {
    const pCtx = pCanvas.getContext('2d')!;
    pCtx.save();
    pCtx.setTransform(DPI_SCALE, 0, 0, DPI_SCALE, 0, 0);
    pCtx.direction = isRtl ? 'rtl' : 'ltr';
    pCtx.fillStyle = '#475569';
    pCtx.font = 'bold 17px "Cairo", Tahoma, Arial, sans-serif';

    const pageStr =
      lang === 'en'
        ? `Page ${i + 1} of ${pageCanvases.length}`
        : `صفحة ${d(i + 1)} من ${d(pageCanvases.length)}`;
    const nextStr =
      i < pageCanvases.length - 1
        ? lang === 'en'
          ? 'Continued on next page'
          : 'يتبع في الصفحة التالية'
        : lang === 'en'
        ? 'End of Questions'
        : 'انتهت الأسئلة - مع تمنياتنا لكم بالتوفيق';

    pCtx.textAlign = isRtl ? 'right' : 'left';
    pCtx.fillText(pageStr, isRtl ? pageW - marginX : marginX, pageH - 42);

    pCtx.textAlign = isRtl ? 'left' : 'right';
    pCtx.fillText(nextStr, isRtl ? marginX : pageW - marginX, pageH - 42);
    pCtx.restore();
  });

  return pageCanvases;
}

export async function renderExamPreviewDataUrls(opts: ExamExportOptions): Promise<string[]> {
  const canvases = await renderExamPagesToCanvases(opts);
  return canvases.map((c) => c.toDataURL('image/png'));
}

export async function createExamPdfBlob(opts: ExamExportOptions): Promise<{ blob: Blob; filename: string }> {
  const pageCanvases = await renderExamPagesToCanvases(opts);
  const jpegPages: Array<{ jpegBytes: Uint8Array; width: number; height: number }> = [];

  for (const pCanvas of pageCanvases) {
    const jpegBlob = await new Promise<Blob>((resolve, reject) => {
      pCanvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Failed page conversion'))), 'image/jpeg', 0.97);
    });
    const arrBuf = await jpegBlob.arrayBuffer();
    jpegPages.push({ jpegBytes: new Uint8Array(arrBuf), width: pCanvas.width, height: pCanvas.height });
  }

  const blob = buildPdfFromJpegPages(jpegPages);
  const prefix = opts.includeAnswers ? 'نموذج_إجابة' : 'اختبار';
  const filename = `${prefix}_${sanitizePart(opts.subject)}_${sanitizePart(opts.grade)}.pdf`;
  return { blob, filename };
}

export async function downloadExamPdf(opts: ExamExportOptions): Promise<void> {
  const { blob, filename } = await createExamPdfBlob(opts);
  triggerDownload(blob, filename);
}

export async function shareExamPdf(opts: ExamExportOptions): Promise<'shared' | 'downloaded'> {
  const { blob, filename } = await createExamPdfBlob(opts);
  try {
    const file = new File([blob], filename, { type: 'application/pdf' });
    if (typeof navigator !== 'undefined' && navigator.share && navigator.canShare?.({ files: [file] })) {
      await navigator.share({
        title: opts.includeAnswers ? `نموذج إجابة - ${opts.examTitle}` : opts.examTitle,
        files: [file],
      });
      return 'shared';
    }
  } catch (err: any) {
    if (err?.name === 'AbortError') return 'shared';
  }
  triggerDownload(blob, filename);
  return 'downloaded';
}

export async function downloadExamWordDoc(opts: ExamExportOptions): Promise<void> {
  const logoDataUrl = await loadMinistryLogoDataUrl();
  const isAnswerKey = Boolean(opts.includeAnswers);
  const lang: ExamLanguageMode = opts.language === 'en' ? 'en' : 'ar';
  const isRtl = lang === 'ar';
  const useArDigits = Boolean(opts.arabicDigits) && isRtl;
  const d = (val: string | number) => formatDisplayDigits(val, useArDigits);
  const letters = isRtl ? OPTION_LETTERS_AR : OPTION_LETTERS_EN;

  const esc = (s: string) =>
    (s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

  let sectionsHtml = '';
  let qCounter = 1;

  opts.sections.forEach((section, secIdx) => {
    if (!section.questions.length) return;
    const sectionMarks = Math.round(section.questions.length * section.pointsPerQuestion * 10) / 10;
    const ord = ORDINAL_ARABIC[secIdx] || d(secIdx + 1);
    const meta = QUESTION_TYPE_META[section.questionType];
    const secTitle = isRtl ? `السؤال ${ord}: ${section.instruction}` : `Question ${secIdx + 1}: ${meta.instructionEn}`;

    if (section.questionType === 'matching') {
      const mGroups = buildMatchingTableGroups(section.questions);
      mGroups.forEach((grp, gIdx) => {
        const hdrText = grp.subTitle ? `${secTitle} — ${d(grp.subTitle)}` : secTitle;
        sectionsHtml += `
      <table style="width:100%;border-collapse:collapse;margin-top:${gIdx === 0 ? 14 : 10}px;border:1.5px solid #334155;">
        <tr style="background:#f1f5f9;">
          <td style="padding:8px 12px;font-weight:bold;color:#0f172a;border:1px solid #64748b;width:46%;">${esc(gIdx === 0 ? secTitle : hdrText)}</td>
          <td style="padding:8px 12px;font-weight:bold;color:#0f172a;border:1px solid #64748b;width:54%;text-align:left;">
            <span style="display:inline-block;padding:2px 10px;border:1px solid #64748b;background:#ffffff;border-radius:4px;">${esc(formatMarksLabel(sectionMarks, lang, useArDigits))}</span>
          </td>
        </tr>
        <tr style="background:#f8fafc;font-weight:bold;text-align:center;">
          <td style="padding:6px 10px;border:1px solid #94a3b8;width:46%;">${isRtl ? '( أ )' : '( A )'}</td>
          <td style="padding:6px 10px;border:1px solid #94a3b8;width:54%;">${isRtl ? '( ب )' : '( B )'}</td>
        </tr>
        ${grp.rows
          .map((row, rIdx) => {
            const showNum = isAnswerKey && row.answerNumber !== undefined;
            const boxHtml = `<span style="display:inline-block;min-width:34px;text-align:center;padding:1px 6px;margin-${isRtl ? 'left' : 'right'}:8px;border:1px solid ${
              showNum ? '#16a34a' : '#64748b'
            };border-radius:4px;background:${showNum ? '#bbf7d0' : '#ffffff'};color:${
              showNum ? '#065f46' : '#64748b'
            };font-weight:bold;">${showNum ? esc(d(row.answerNumber!)) : '......'}</span>`;
            return `
        <tr>
          <td style="padding:7px 12px;border:1px solid #94a3b8;font-weight:bold;">${row.colA ? `${esc(d(rIdx + 1))}. ${esc(d(row.colA))}` : ''}</td>
          <td style="padding:7px 12px;border:1px solid #94a3b8;">${boxHtml}${esc(d(row.colB))}</td>
        </tr>`;
          })
          .join('')}
        ${
          isAnswerKey && grp.fallbackAnswerNote
            ? `<tr><td colspan="2" style="padding:6px 14px;background:#ecfdf5;color:#065f46;font-weight:bold;border:1px solid #94a3b8;">✓ ${
                isRtl ? 'الإجابة' : 'Answer'
              }: ${esc(d(grp.fallbackAnswerNote))}</td></tr>`
            : ''
        }
      </table>`;
      });
      qCounter += section.questions.length;
      return;
    }

    sectionsHtml += `
      <table style="width:100%;border-collapse:collapse;margin-top:14px;border:1.5px solid #334155;">
        <tr style="background:#f1f5f9;">
          <td style="padding:8px 12px;font-weight:bold;color:#0f172a;border:1px solid #64748b;">${esc(secTitle)}</td>
          <td style="padding:8px 12px;font-weight:bold;color:#0f172a;border:1px solid #64748b;width:120px;text-align:center;">${esc(formatMarksLabel(sectionMarks, lang, useArDigits))}</td>
        </tr>`;

    section.questions.forEach((q) => {
      const qNumStr = d(qCounter++);
      sectionsHtml += `
        <tr>
          <td colspan="2" style="padding:8px 12px;border:1px solid #94a3b8;font-weight:bold;">
            ${qNumStr}- ${esc(d(q.prompt))}
          </td>
        </tr>`;

      const tfAnsWord =
        isAnswerKey && section.questionType === 'true_false' ? classifyTrueFalseAnswer(q.correctAnswer) : null;
      const winOptWordIdx =
        isAnswerKey && q.options && q.options.length > 0
          ? findWinningOptionIndex(q.options, q.correctAnswer)
          : -1;

      if (section.questionType === 'true_false') {
        const isT = isAnswerKey && tfAnsWord === 'true';
        const isF = isAnswerKey && tfAnsWord === 'false';
        sectionsHtml += `
          <tr>
            <td colspan="2" style="padding:0;border:1px solid #94a3b8;">
              <table style="width:100%;border-collapse:collapse;">
                <tr>
                  <td style="width:50%;padding:6px;text-align:center;border-left:1px solid #cbd5e1;${isT ? 'background:#bbf7d0;color:#065f46;font-weight:bold;' : ''}">( ✓ ) ${isRtl ? 'صح' : 'True'}</td>
                  <td style="width:50%;padding:6px;text-align:center;${isF ? 'background:#bbf7d0;color:#065f46;font-weight:bold;' : ''}">( ✗ ) ${isRtl ? 'خطأ' : 'False'}</td>
                </tr>
              </table>
            </td>
          </tr>`;
      } else if (q.options && q.options.length > 0) {
        const cellW = Math.floor(100 / Math.min(4, q.options.length));
        sectionsHtml += `
          <tr>
            <td colspan="2" style="padding:0;border:1px solid #94a3b8;">
              <table style="width:100%;border-collapse:collapse;"><tr>`;
        q.options.forEach((opt, oIdx) => {
          const win = isAnswerKey && winOptWordIdx === oIdx;
          sectionsHtml += `<td style="width:${cellW}%;padding:6px 8px;border:1px solid #cbd5e1;${
            win ? 'background:#bbf7d0;color:#065f46;font-weight:bold;' : ''
          }">(${letters[oIdx] || oIdx + 1}) ${esc(d(opt))}</td>`;
        });
        sectionsHtml += `</tr></table></td></tr>`;
      }

      if (q.matchingRight && q.matchingRight.length > 0) {
        sectionsHtml += `<tr><td colspan="2" style="padding:6px 14px;border:1px solid #cbd5e1;">${isRtl ? 'العمود (ب)' : 'Column (B)'}: ${q.matchingRight.map((r) => esc(d(r))).join(' • ')}</td></tr>`;
      }

      if (section.questionType === 'essay' && !isAnswerKey) {
        sectionsHtml += `<tr><td colspan="2" style="padding:14px;border:1px solid #cbd5e1;color:#94a3b8;">................................................................................................</td></tr>`;
      }

      const needsWordAnswerBox =
        Boolean(isAnswerKey && q.correctAnswer && String(q.correctAnswer).trim()) &&
        ((section.questionType !== 'mcq' && section.questionType !== 'true_false') ||
          (section.questionType === 'mcq' && winOptWordIdx === -1) ||
          (section.questionType === 'true_false' && tfAnsWord === null));

      if (needsWordAnswerBox && q.correctAnswer) {
        sectionsHtml += `<tr><td colspan="2" style="padding:6px 14px;background:#ecfdf5;color:#065f46;font-weight:bold;border:1px solid #94a3b8;">✓ ${isRtl ? 'الإجابة' : 'Answer'}: ${esc(d(q.correctAnswer))}</td></tr>`;
      }
    });

    sectionsHtml += `</table>`;
  });

  let mirrorHtml = '';
  if (opts.showMirrorCover && !isAnswerKey) {
    const activeSecs = opts.sections.filter((s) => s.questions.length > 0);
    if (activeSecs.length > 0) {
      mirrorHtml = `
        <table class="header-table" style="margin-bottom:14px;text-align:center;">
          <tr style="background:#e2e8f0;font-weight:bold;">
            <td>${isRtl ? 'السؤال' : 'Question'}</td>
            <td>${isRtl ? 'الدرجة رقماً' : 'Mark'}</td>
            <td>${isRtl ? 'الدرجة كتابة' : 'Written'}</td>
            <td>${isRtl ? 'المصحح' : 'Grader'}</td>
            <td>${isRtl ? 'المراجع' : 'Reviewer'}</td>
          </tr>
          ${activeSecs
            .map((s, i) => {
              const sm = Math.round(s.questions.length * s.pointsPerQuestion * 10) / 10;
              return `<tr><td style="font-weight:bold;">${
                isRtl ? `السؤال ${ORDINAL_ARABIC[i] || d(i + 1)} (${d(sm)})` : `Q${i + 1} (${sm})`
              }</td><td></td><td></td><td></td><td></td></tr>`;
            })
            .join('')}
          <tr style="background:#f1f5f9;font-weight:bold;">
            <td>${isRtl ? `المجموع الكلي (${d(opts.totalMarks)})` : `Total (${opts.totalMarks})`}</td>
            <td></td><td></td><td></td><td></td>
          </tr>
        </table>`;
    }
  }

  const hasTeacherName = Boolean(opts.teacherName && opts.teacherName.trim());
  const periodText = opts.period?.trim() || opts.semester;

  const htmlDoc = `<!DOCTYPE html>
<html dir="${isRtl ? 'rtl' : 'ltr'}" lang="${lang}">
<head>
<meta charset="UTF-8" />
<title>${esc(opts.examTitle)}</title>
<style>
  body { font-family: 'Cairo', 'Traditional Arabic', Tahoma, Arial, sans-serif; direction: ${isRtl ? 'rtl' : 'ltr'}; color: #0f172a; line-height: 1.6; padding: 20px; }
  .header-table { width: 100%; border-collapse: collapse; border: 2px solid #1e293b; margin-bottom: 12px; }
  .header-table td { padding: 7px 10px; border: 1px solid #64748b; }
</style>
</head>
<body>
  <table class="header-table">
    <tr>
      <td style="font-weight:bold;width:36%;">
        ${isRtl ? 'المملكة العربية السعودية<br/>وزارة التعليم' : 'Kingdom of Saudi Arabia<br/>Ministry of Education'}
        ${opts.educationDept?.trim() ? `<br/>${esc(opts.educationDept.trim())}` : ''}
        ${opts.educationOffice?.trim() ? `<br/>${esc(opts.educationOffice.trim())}` : ''}
        ${opts.schoolName?.trim() ? `<br/><span style="color:#065f46;">${esc(opts.schoolName.trim())}</span>` : ''}
      </td>
      <td style="text-align:center;font-weight:bold;font-size:16px;width:34%;">
        ${logoDataUrl ? `<img src="${logoDataUrl}" width="76" height="76" style="display:block;margin:0 auto 4px;" alt="شعار وزارة التعليم" />` : ''}
        <div>${esc(isAnswerKey ? `${isRtl ? 'نموذج إجابة: ' : 'Answer Key: '}${opts.examTitle}` : opts.examTitle)}</div>
      </td>
      <td style="font-weight:bold;width:30%;">
        ${isRtl ? 'المادة' : 'Subject'}: ${esc(opts.subject)}<br/>
        ${isRtl ? 'الصف' : 'Grade'}: ${esc(opts.grade)}<br/>
        ${isRtl ? 'الزمن' : 'Time'}: ${esc(d(opts.durationMinutes))}<br/>
        ${isRtl ? 'الفترة' : 'Term'}: ${esc(d(periodText))}
      </td>
    </tr>
    ${
      !isAnswerKey
        ? `<tr>
             <td colspan="2">${isRtl ? 'اسم الطالب:' : 'Student Name:'} ....................................................</td>
             <td>${isRtl ? 'رقم الجلوس:' : 'Seat No.:'} ................ | ${isRtl ? `من ${d(opts.totalMarks)}` : `/ ${opts.totalMarks}`}</td>
           </tr>`
        : ''
    }
  </table>
  ${mirrorHtml}
  ${sectionsHtml}
  ${
    hasTeacherName
      ? `<p style="margin-top:24px;text-align:${isRtl ? 'left' : 'right'};font-weight:bold;font-size:15px;">${
          isRtl ? 'معلم/ة المادة:' : 'Subject Teacher:'
        } ${esc(opts.teacherName.trim())}</p>`
      : ''
  }
</body>
</html>`;

  const blob = new Blob(['\uFEFF', htmlDoc], { type: 'application/msword;charset=utf-8' });
  const prefix = isAnswerKey ? 'نموذج_إجابة' : 'اختبار';
  triggerDownload(blob, `${prefix}_${sanitizePart(opts.subject)}_${sanitizePart(opts.grade)}.doc`);
}

export function buildExamExportPayload(
  sections: ExamSectionSelection[],
  meta: {
    examTitle: string;
    grade: string;
    subject: string;
    semester: string;
    durationMinutes: string;
    teacherName: string;
    schoolName?: string;
    educationDept?: string;
    educationOffice?: string;
    period?: string;
    config: SchoolConfig;
    includeAnswers?: boolean;
    columns?: ExamColumnsCount;
    fontSize?: ExamFontScale;
    template?: ExamPaperTemplate;
    language?: ExamLanguageMode;
    arabicDigits?: boolean;
    showMirrorCover?: boolean;
  }
): ExamExportOptions {
  const activeSections = sections.filter((s) => s.questions.length > 0);
  const totalQuestions = activeSections.reduce((acc, s) => acc + s.questions.length, 0);
  const totalMarks =
    Math.round(
      activeSections.reduce((acc, s) => acc + s.questions.length * s.pointsPerQuestion, 0) * 10
    ) / 10;

  return {
    examTitle: meta.examTitle || `اختبار مادة ${meta.subject}`,
    grade: meta.grade,
    subject: meta.subject,
    semester: meta.semester,
    durationMinutes: meta.durationMinutes || '45 دقيقة',
    teacherName: (meta.teacherName || '').trim(),
    schoolName: (meta.schoolName !== undefined ? meta.schoolName : meta.config.schoolName) || '',
    educationDept: (meta.educationDept || '').trim(),
    educationOffice: (meta.educationOffice || '').trim(),
    period: (meta.period || '').trim(),
    platformTitle: meta.config.platformTitle || 'منصة البشير التعليمية',
    sections: activeSections,
    totalQuestions,
    totalMarks,
    includeAnswers: meta.includeAnswers,
    columns: meta.columns || 1,
    fontSize: meta.fontSize || 'medium',
    template: meta.template || 'official',
    language: meta.language || 'ar',
    arabicDigits: Boolean(meta.arabicDigits),
    showMirrorCover: Boolean(meta.showMirrorCover),
  };
}
