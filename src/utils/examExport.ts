import { ExamQuestion, ExamQuestionType, SchoolConfig } from '../types';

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
  platformTitle: string;
  sections: ExamSectionSelection[];
  totalQuestions: number;
  totalMarks: number;
  includeAnswers?: boolean;
}

export const QUESTION_TYPE_META: Record<
  ExamQuestionType,
  { label: string; instruction: string }
> = {
  mcq: {
    label: 'اختيار من متعدد',
    instruction: 'اختر الإجابة الصحيحة فيما يلي:',
  },
  true_false: {
    label: 'صح / خطأ',
    instruction: 'ضع علامة ( ✓ ) أمام العبارة الصحيحة وعلامة ( ✗ ) أمام العبارة الخاطئة:',
  },
  matching: {
    label: 'مزاوجة',
    instruction: 'صل العبارة في العمود (أ) بما يناسبها في العمود (ب):',
  },
  fill_blank: {
    label: 'أكمل الفراغ',
    instruction: 'أكمل الفراغات التالية بما يناسبها:',
  },
  essay: {
    label: 'مقالي',
    instruction: 'أجب عن الأسئلة التالية بوضوح:',
  },
  ordering: {
    label: 'ترتيب',
    instruction: 'رتب العناصر التالية بالترتيب الصحيح:',
  },
  word_bank: {
    label: 'صندوق الكلمات',
    instruction: 'اختر الكلمة المناسبة مما بين القوسين لملء الفراغ:',
  },
};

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

function wrapRtlLines(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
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

const ORDINAL_ARABIC = [
  'الأول',
  'الثاني',
  'الثالث',
  'الرابع',
  'الخامس',
  'السادس',
  'السابع',
  'الثامن',
];

const OPTION_LETTERS = ['أ', 'ب', 'ج', 'د', 'هـ', 'و'];

function formatMarksLabel(marks: number): string {
  const rounded = Math.round(marks * 10) / 10;
  if (rounded === 1) return 'درجة واحدة';
  if (rounded === 2) return 'درجتان';
  if (rounded >= 3 && rounded <= 10) return `${rounded} درجات`;
  return `${rounded} درجة`;
}

export async function downloadExamPdf(opts: ExamExportOptions): Promise<void> {
  const pageW = 1240;
  const pageH = 1754;
  const marginX = 64;
  const contentW = pageW - marginX * 2;
  const maxBodyY = pageH - 84;
  const isAnswerKey = Boolean(opts.includeAnswers);

  const pageCanvases: HTMLCanvasElement[] = [];

  const createNewPage = () => {
    const c = document.createElement('canvas');
    c.width = pageW;
    c.height = pageH;
    const x = c.getContext('2d')!;
    x.fillStyle = '#ffffff';
    x.fillRect(0, 0, pageW, pageH);
    x.direction = 'rtl';
    x.textAlign = 'right';
    return { canvas: c, ctx: x };
  };

  let { canvas, ctx } = createNewPage();
  pageCanvases.push(canvas);

  const hasTeacherName = Boolean(opts.teacherName && opts.teacherName.trim());
  const headerHeight = isAnswerKey ? (hasTeacherName ? 228 : 196) : (hasTeacherName ? 276 : 246);

  // Page 1 Official Formal Saudi Ministry Exam Header Box
  ctx.strokeStyle = '#1e293b';
  ctx.lineWidth = 3;
  ctx.strokeRect(marginX, 38, contentW, headerHeight);
  ctx.strokeStyle = '#64748b';
  ctx.lineWidth = 1;
  ctx.strokeRect(marginX + 5, 43, contentW - 10, headerHeight - 10);

  // Top Header Row (3 official sections: Right = Ministry & School, Center = Exam Title, Left = Grade Box)
  const topBandH = 112;
  ctx.strokeStyle = '#cbd5e1';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(marginX + 5, 38 + topBandH);
  ctx.lineTo(pageW - marginX - 5, 38 + topBandH);
  ctx.stroke();

  // Vertical dividers inside top band
  const colRightX = pageW - marginX - 360;
  const colLeftX = marginX + 270;
  ctx.beginPath();
  ctx.moveTo(colRightX, 43);
  ctx.lineTo(colRightX, 38 + topBandH);
  ctx.moveTo(colLeftX, 43);
  ctx.lineTo(colLeftX, 38 + topBandH);
  ctx.stroke();

  // Right Box: Kingdom & Ministry & School
  ctx.fillStyle = '#0f172a';
  ctx.textAlign = 'right';
  ctx.font = '900 20px "Cairo", Tahoma, Arial, sans-serif';
  ctx.fillText('المملكة العربية السعودية', pageW - marginX - 22, 72);
  ctx.font = 'bold 19px "Cairo", Tahoma, Arial, sans-serif';
  ctx.fillStyle = '#334155';
  ctx.fillText('وزارة التعليم', pageW - marginX - 22, 102);
  ctx.font = 'bold 18px "Cairo", Tahoma, Arial, sans-serif';
  ctx.fillStyle = '#065f46';
  ctx.fillText(opts.schoolName || 'مدرسة عبد الملك بن مروان', pageW - marginX - 22, 132);

  // Center Box: Official Exam Title + Subject/Grade
  ctx.textAlign = 'center';
  ctx.fillStyle = isAnswerKey ? '#065f46' : '#0f172a';
  ctx.font = '900 27px "Cairo", Tahoma, Arial, sans-serif';
  ctx.fillText(
    isAnswerKey ? `نموذج إجابة: ${opts.examTitle}` : opts.examTitle,
    pageW / 2 + 45,
    88
  );
  ctx.fillStyle = '#475569';
  ctx.font = 'bold 19px "Cairo", Tahoma, Arial, sans-serif';
  ctx.fillText(`${opts.semester}`, pageW / 2 + 45, 126);

  // Left Box: Total Marks & Duration
  ctx.textAlign = 'center';
  ctx.fillStyle = '#0f172a';
  ctx.font = '900 21px "Cairo", Tahoma, Arial, sans-serif';
  ctx.fillText(`الدرجة الكلية: ${opts.totalMarks}`, marginX + 135, 82);
  ctx.fillStyle = '#334155';
  ctx.font = 'bold 18px "Cairo", Tahoma, Arial, sans-serif';
  ctx.fillText(`الزمن: ${opts.durationMinutes} دقيقة`, marginX + 135, 122);

  // Middle Row: Subject & Grade
  ctx.textAlign = 'center';
  ctx.fillStyle = '#0f172a';
  ctx.font = 'bold 21px "Cairo", Tahoma, Arial, sans-serif';
  ctx.fillText(
    `المادة: ${opts.subject}      |      الصف الدراسي: ${opts.grade}`,
    pageW / 2,
    182
  );

  // Student Info / Optional Teacher Name Row
  if (!isAnswerKey) {
    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(marginX + 5, 200);
    ctx.lineTo(pageW - marginX - 5, 200);
    ctx.stroke();

    ctx.textAlign = 'right';
    ctx.fillStyle = '#0f172a';
    ctx.font = 'bold 20px "Cairo", Tahoma, Arial, sans-serif';
    ctx.fillText('اسم الطالب: ...........................................................', pageW - marginX - 24, 240);
    ctx.fillText('الفصل / الشعبة: ...................', marginX + 390, 240);

    if (hasTeacherName) {
      ctx.fillStyle = '#334155';
      ctx.font = 'bold 18px "Cairo", Tahoma, Arial, sans-serif';
      ctx.fillText(`معلم المادة: ${opts.teacherName.trim()}`, pageW - marginX - 24, 282);
    }
  } else if (hasTeacherName) {
    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(marginX + 5, 200);
    ctx.lineTo(pageW - marginX - 5, 200);
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.fillStyle = '#334155';
    ctx.font = 'bold 19px "Cairo", Tahoma, Arial, sans-serif';
    ctx.fillText(`معلم المادة: ${opts.teacherName.trim()}`, pageW / 2, 236);
  }

  let cursorY = 38 + headerHeight + 34;

  const ensureSpace = (neededHeight: number) => {
    if (cursorY + neededHeight > maxBodyY) {
      ({ canvas, ctx } = createNewPage());
      pageCanvases.push(canvas);
      cursorY = 74;
    }
  };

  opts.sections.forEach((section, secIdx) => {
    if (!section.questions || section.questions.length === 0) return;

    const sectionMarks = Math.round(section.questions.length * section.pointsPerQuestion * 10) / 10;
    const ord = ORDINAL_ARABIC[secIdx] || `رقم ${secIdx + 1}`;

    ensureSpace(120);

    // Section Header Bar
    ctx.fillStyle = '#ecfdf5';
    ctx.strokeStyle = '#059669';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(marginX, cursorY, contentW, 56, 10);
    ctx.fill();
    ctx.stroke();

    ctx.textAlign = 'right';
    ctx.fillStyle = '#064e3b';
    ctx.font = '900 23px "Cairo", Tahoma, Arial, sans-serif';
    ctx.fillText(`السؤال ${ord}: ${section.instruction}`, pageW - marginX - 20, cursorY + 36);

    ctx.textAlign = 'left';
    ctx.fillStyle = '#047857';
    ctx.font = 'bold 20px "Cairo", Tahoma, Arial, sans-serif';
    ctx.fillText(`(${formatMarksLabel(sectionMarks)})`, marginX + 20, cursorY + 36);
    ctx.textAlign = 'right';

    cursorY += 80;

    section.questions.forEach((q, qIdx) => {
      const qPrefix = `${qIdx + 1}- `;
      ctx.font = 'bold 22px "Cairo", Tahoma, Arial, sans-serif';
      const promptLines = wrapRtlLines(ctx, `${qPrefix}${q.prompt}`, contentW - 30);

      // Estimate height for clean pagination
      const optCount = q.options?.length || 0;
      const estHeight =
        promptLines.length * 36 +
        (optCount > 0 ? Math.ceil(optCount / 2) * 38 + 14 : 0) +
        (section.questionType === 'essay' && !isAnswerKey ? 72 : 0) +
        (isAnswerKey && q.correctAnswer ? 44 : 0) +
        20;

      ensureSpace(Math.min(estHeight, 360));

      ctx.fillStyle = '#0f172a';
      ctx.font = 'bold 22px "Cairo", Tahoma, Arial, sans-serif';
      for (const line of promptLines) {
        ensureSpace(40);
        if (line) {
          const suffix =
            section.questionType === 'true_false' && line === promptLines[promptLines.length - 1]
              ? '        (          )'
              : '';
          ctx.fillText(line + suffix, pageW - marginX - 10, cursorY);
        }
        cursorY += 36;
      }

      // Options for MCQ / Ordering / Word Bank
      if (q.options && q.options.length > 0) {
        ctx.font = '20px "Cairo", Tahoma, Arial, sans-serif';
        if (section.questionType === 'mcq' && q.options.length <= 4 && q.options.every((o) => o.length <= 28)) {
          // Compact 2-column grid for short MCQ options
          for (let i = 0; i < q.options.length; i += 2) {
            ensureSpace(40);
            const opt1 = `${OPTION_LETTERS[i] || i + 1}) ${q.options[i]}`;
            const opt2 = q.options[i + 1] ? `${OPTION_LETTERS[i + 1] || i + 2}) ${q.options[i + 1]}` : '';
            ctx.fillStyle = '#1e293b';
            ctx.fillText(opt1, pageW - marginX - 42, cursorY);
            if (opt2) {
              ctx.fillText(opt2, pageW - marginX - contentW * 0.52, cursorY);
            }
            cursorY += 36;
          }
        } else {
          for (let i = 0; i < q.options.length; i++) {
            const optText = `${OPTION_LETTERS[i] || i + 1}) ${q.options[i]}`;
            const optLines = wrapRtlLines(ctx, optText, contentW - 60);
            for (const ol of optLines) {
              ensureSpace(36);
              ctx.fillStyle = '#1e293b';
              ctx.fillText(ol, pageW - marginX - 42, cursorY);
              cursorY += 32;
            }
          }
        }
      }

      // Matching right column items if provided
      if (q.matchingRight && q.matchingRight.length > 0) {
        ensureSpace(40);
        ctx.fillStyle = '#334155';
        ctx.font = '20px "Cairo", Tahoma, Arial, sans-serif';
        ctx.fillText(`العمود (ب): ${q.matchingRight.join('   •   ')}`, pageW - marginX - 42, cursorY);
        cursorY += 34;
      }

      // Writing lines for essay questions in non-answer-key sheet
      if (section.questionType === 'essay' && !isAnswerKey) {
        ensureSpace(74);
        ctx.strokeStyle = '#cbd5e1';
        ctx.lineWidth = 1.2;
        for (let l = 0; l < 2; l++) {
          ctx.beginPath();
          ctx.moveTo(marginX + 30, cursorY + 18 + l * 32);
          ctx.lineTo(pageW - marginX - 30, cursorY + 18 + l * 32);
          ctx.stroke();
        }
        cursorY += 68;
      }

      // Show Answer Key if requested
      if (isAnswerKey && q.correctAnswer) {
        ensureSpace(44);
        ctx.fillStyle = '#065f46';
        ctx.font = 'bold 20px "Cairo", Tahoma, Arial, sans-serif';
        const ansLines = wrapRtlLines(ctx, `✓ الإجابة: ${q.correctAnswer}`, contentW - 50);
        for (const al of ansLines) {
          ensureSpace(34);
          ctx.fillText(al, pageW - marginX - 36, cursorY);
          cursorY += 32;
        }
      }

      cursorY += 14;
    });

    cursorY += 16;
  });

  // Footer on every page
  const jpegPages: Array<{ jpegBytes: Uint8Array; width: number; height: number }> = [];
  for (let i = 0; i < pageCanvases.length; i++) {
    const pCanvas = pageCanvases[i];
    const pCtx = pCanvas.getContext('2d')!;
    pCtx.save();
    pCtx.strokeStyle = '#e2e8f0';
    pCtx.lineWidth = 1.5;
    pCtx.beginPath();
    pCtx.moveTo(marginX, pageH - 60);
    pCtx.lineTo(pageW - marginX, pageH - 60);
    pCtx.stroke();

    pCtx.direction = 'rtl';
    pCtx.fillStyle = '#64748b';
    pCtx.font = 'bold 18px "Cairo", Tahoma, Arial, sans-serif';
    pCtx.textAlign = 'right';
    pCtx.fillText(
      `${opts.schoolName} • ${opts.subject} (${opts.grade})`,
      pageW - marginX,
      pageH - 28
    );
    pCtx.textAlign = 'left';
    pCtx.fillText(`صفحة ${i + 1} من ${pageCanvases.length}`, marginX, pageH - 28);
    pCtx.restore();

    const jpegBlob = await new Promise<Blob>((resolve, reject) => {
      pCanvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Failed page conversion'))), 'image/jpeg', 0.9);
    });
    const arrBuf = await jpegBlob.arrayBuffer();
    jpegPages.push({ jpegBytes: new Uint8Array(arrBuf), width: pageW, height: pageH });
  }

  const pdfBlob = buildPdfFromJpegPages(jpegPages);
  const prefix = isAnswerKey ? 'نموذج_إجابة' : 'اختبار';
  const filename = `${prefix}_${sanitizePart(opts.subject)}_${sanitizePart(opts.grade)}.pdf`;
  triggerDownload(pdfBlob, filename);
}

export function downloadExamWordDoc(opts: ExamExportOptions): void {
  const isAnswerKey = Boolean(opts.includeAnswers);
  const esc = (s: string) =>
    (s || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');

  let sectionsHtml = '';
  opts.sections.forEach((section, secIdx) => {
    if (!section.questions.length) return;
    const sectionMarks = Math.round(section.questions.length * section.pointsPerQuestion * 10) / 10;
    const ord = ORDINAL_ARABIC[secIdx] || `رقم ${secIdx + 1}`;
    sectionsHtml += `
      <div style="margin-top:18px;border:1.5px solid #059669;border-radius:8px;overflow:hidden;">
        <div style="background:#ecfdf5;padding:8px 12px;font-weight:bold;color:#064e3b;border-bottom:1px solid #a7f3d0;">
          <span>السؤال ${ord}: ${esc(section.instruction)}</span>
          <span style="float:left;color:#047857;">(${esc(formatMarksLabel(sectionMarks))})</span>
        </div>
        <div style="padding:10px 14px;">`;

    section.questions.forEach((q, qIdx) => {
      const suffix = section.questionType === 'true_false' ? ' &nbsp;&nbsp;&nbsp; ( &nbsp;&nbsp;&nbsp; )' : '';
      sectionsHtml += `<p style="margin:8px 0 4px 0;font-weight:bold;">${qIdx + 1}- ${esc(q.prompt)}${suffix}</p>`;
      if (q.options && q.options.length > 0) {
        sectionsHtml += `<p style="margin:2px 18px 6px 0;color:#1e293b;">${q.options
          .map((o, i) => `${OPTION_LETTERS[i] || i + 1}) ${esc(o)}`)
          .join(' &nbsp;&nbsp;&nbsp; ')}</p>`;
      }
      if (q.matchingRight && q.matchingRight.length > 0) {
        sectionsHtml += `<p style="margin:2px 18px 6px 0;color:#334155;">العمود (ب): ${q.matchingRight.map(esc).join(' • ')}</p>`;
      }
      if (section.questionType === 'essay' && !isAnswerKey) {
        sectionsHtml += `<p style="margin:8px 18px;color:#94a3b8;">................................................................................................</p>`;
      }
      if (isAnswerKey && q.correctAnswer) {
        sectionsHtml += `<p style="margin:2px 18px 6px 0;color:#047857;font-weight:bold;">✓ الإجابة: ${esc(q.correctAnswer)}</p>`;
      }
    });

    sectionsHtml += `</div></div>`;
  });

  const hasTeacherName = Boolean(opts.teacherName && opts.teacherName.trim());
  const htmlDoc = `<!DOCTYPE html>
<html dir="rtl" lang="ar">
<head>
<meta charset="UTF-8" />
<title>${esc(opts.examTitle)}</title>
<style>
  body { font-family: 'Cairo', 'Traditional Arabic', Tahoma, Arial, sans-serif; direction: rtl; color: #0f172a; line-height: 1.7; padding: 24px; }
  .header-table { width: 100%; border-collapse: collapse; border: 2px solid #1e293b; margin-bottom: 16px; }
  .header-table td { padding: 8px 12px; border: 1px solid #94a3b8; }
</style>
</head>
<body>
  <table class="header-table">
    <tr>
      <td style="font-weight:bold;width:32%;">المملكة العربية السعودية<br/>وزارة التعليم<br/><span style="color:#065f46;">${esc(opts.schoolName)}</span></td>
      <td style="text-align:center;font-weight:bold;font-size:18px;width:44%;">${esc(isAnswerKey ? `نموذج إجابة: ${opts.examTitle}` : opts.examTitle)}<br/><span style="font-size:13px;color:#475569;">${esc(opts.semester)}</span></td>
      <td style="text-align:center;font-weight:bold;width:24%;">الدرجة الكلية: ${opts.totalMarks}<br/><span style="font-size:13px;color:#334155;">الزمن: ${esc(opts.durationMinutes)} دقيقة</span></td>
    </tr>
    <tr>
      <td colspan="3" style="text-align:center;font-weight:bold;">المادة: ${esc(opts.subject)} &nbsp;&nbsp;|&nbsp;&nbsp; الصف الدراسي: ${esc(opts.grade)}</td>
    </tr>
    ${
      !isAnswerKey
        ? `<tr><td colspan="2">اسم الطالب: ....................................................</td><td>الفصل / الشعبة: ................</td></tr>`
        : ''
    }
    ${
      hasTeacherName
        ? `<tr><td colspan="3" style="font-weight:bold;color:#334155;">معلم المادة: ${esc(opts.teacherName.trim())}</td></tr>`
        : ''
    }
  </table>
  ${sectionsHtml}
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
    config: SchoolConfig;
    includeAnswers?: boolean;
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
    durationMinutes: meta.durationMinutes || '45',
    teacherName: (meta.teacherName || '').trim(),
    schoolName: meta.config.schoolName || 'مدرسة عبد الملك بن مروان',
    platformTitle: meta.config.platformTitle || 'منصة البشير التعليمية',
    sections: activeSections,
    totalQuestions,
    totalMarks,
    includeAnswers: meta.includeAnswers,
  };
}
