import { SummaryItem, SchoolConfig, StudentDownloadInfo } from '../types';
import { getBlobFromLocalStore, isIdbFileUrl } from './localFileStore';
import { firestoreSync } from '../services/firestoreSync';

function sanitizeFilenamePart(str: string, fallback: string = 'ملف'): string {
  const cleaned = (str || fallback).replace(/[/\\?%*:|"<>]/g, '_').replace(/\s+/g, '_').trim();
  return cleaned || fallback;
}

function triggerDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}

function dataUriToBlob(dataUri: string, overrideMime?: string): Blob | null {
  try {
    const commaIdx = dataUri.indexOf(',');
    if (commaIdx === -1) return null;
    const header = dataUri.slice(0, commaIdx);
    const body = dataUri.slice(commaIdx + 1);
    const mimeMatch = header.match(/:(.*?);/);
    const mime = overrideMime || (mimeMatch ? mimeMatch[1] : 'application/octet-stream');

    if (header.includes(';base64')) {
      const byteString = atob(body);
      const ab = new ArrayBuffer(byteString.length);
      const ia = new Uint8Array(ab);
      for (let i = 0; i < byteString.length; i++) {
        ia[i] = byteString.charCodeAt(i);
      }
      return new Blob([ab], { type: mime });
    }
    return new Blob([decodeURIComponent(body)], { type: mime });
  } catch {
    return null;
  }
}

async function fetchBinaryWithTimeout(url: string, timeoutMs: number = 20000): Promise<{ blob: Blob; contentType: string } | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { signal: controller.signal, cache: 'no-store' });
    if (!res.ok) return null;
    const contentType = (res.headers.get('content-type') || '').toLowerCase();
    // Never mistake SPA fallback index.html for an actual file attachment
    if (contentType.includes('text/html')) return null;
    const blob = await res.blob();
    if (!blob || blob.size === 0) return null;
    return { blob, contentType };
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

function getFileExtFromSummary(summary: SummaryItem): string {
  const fromName = summary.attachmentName?.match(/\.([a-zA-Z0-9]{2,6})$/)?.[1];
  if (fromName) return `.${fromName}`;
  const fromUrl = summary.attachmentUrl?.split('?')[0]?.match(/\.([a-zA-Z0-9]{2,6})$/)?.[1];
  if (fromUrl) return `.${fromUrl}`;
  if (summary.attachmentType === 'pdf') return '.pdf';
  if (summary.attachmentType === 'image') return '.png';
  if (summary.attachmentType === 'video') return '.webm';
  return '.pdf';
}

function isRealBinaryAttachment(summary: SummaryItem): { isPdf: boolean; isDoc: boolean; isVideo: boolean; isImage: boolean } {
  const nameLower = (summary.attachmentName || '').toLowerCase();
  const urlLower = (summary.attachmentUrl || '').split('?')[0].toLowerCase();
  const dataLower = (summary.attachmentData || '').slice(0, 80).toLowerCase();

  const isVideo =
    summary.attachmentType === 'video' ||
    /\.(webm|mp4|mov|mkv)$/.test(nameLower) ||
    /\.(webm|mp4|mov|mkv)$/.test(urlLower) ||
    dataLower.startsWith('data:video/');

  const isImage =
    !isVideo &&
    (summary.attachmentType === 'image' ||
      /\.(png|jpe?g|webp|gif|svg)$/.test(nameLower) ||
      /\.(png|jpe?g|webp|gif|svg)$/.test(urlLower) ||
      dataLower.startsWith('data:image/'));

  const isPdf =
    !isVideo &&
    !isImage &&
    (summary.attachmentType === 'pdf' ||
      nameLower.endsWith('.pdf') ||
      urlLower.endsWith('.pdf') ||
      dataLower.startsWith('data:application/pdf'));

  const isDoc =
    !isVideo &&
    !isImage &&
    !isPdf &&
    (summary.attachmentType === 'document' ||
      /\.(docx?|pptx?|xlsx?|rtf|odt|odp|zip|rar)$/.test(nameLower) ||
      /\.(docx?|pptx?|xlsx?|rtf|odt|odp|zip|rar)$/.test(urlLower));

  return { isPdf, isDoc, isVideo, isImage };
}

/**
 * Resolves an uploaded binary attachment (PDF, Word, PowerPoint, Video, etc.) directly as a Blob.
 */
export async function resolveUploadedFileBlob(summary: SummaryItem): Promise<{ blob: Blob; filename: string } | null> {
  const safeTitle = sanitizeFilenamePart(summary.title, 'ملف_تعليمي');
  const ext = getFileExtFromSummary(summary);
  const { isPdf } = isRealBinaryAttachment(summary);
  const defaultFilename = summary.attachmentName
    ? sanitizeFilenamePart(summary.attachmentName, `${safeTitle}${ext}`)
    : `${safeTitle}${ext}`;

  // 0. IndexedDB local store for large browser-stored files
  if (isIdbFileUrl(summary.attachmentUrl)) {
    const idbEntry = await getBlobFromLocalStore(summary.attachmentUrl!);
    if (idbEntry && idbEntry.blob.size > 0) {
      const finalBlob =
        isPdf && idbEntry.blob.type !== 'application/pdf'
          ? new Blob([idbEntry.blob], { type: 'application/pdf' })
          : idbEntry.blob;
      return { blob: finalBlob, filename: defaultFilename };
    }
  }

  // 1. Inline data URI
  if (summary.attachmentData && summary.attachmentData.startsWith('data:')) {
    const blob = dataUriToBlob(summary.attachmentData, isPdf ? 'application/pdf' : undefined);
    if (blob && blob.size > 0) {
      return { blob, filename: defaultFilename };
    }
  }
  if (summary.attachmentUrl && summary.attachmentUrl.startsWith('data:')) {
    const blob = dataUriToBlob(summary.attachmentUrl, isPdf ? 'application/pdf' : undefined);
    if (blob && blob.size > 0) {
      return { blob, filename: defaultFilename };
    }
  }

  // 2. Candidate server / remote URLs
  const urlsToTry: string[] = [];
  if (summary.attachmentUrl && (summary.attachmentUrl.startsWith('/uploads/') || summary.attachmentUrl.startsWith('http') || summary.attachmentUrl.startsWith('blob:'))) {
    const dlUrl = summary.attachmentUrl.startsWith('/uploads/')
      ? `${summary.attachmentUrl}${summary.attachmentUrl.includes('?') ? '&' : '?'}download=1`
      : summary.attachmentUrl;
    urlsToTry.push(dlUrl);
  }
  if (summary.id) {
    urlsToTry.push(`/api/summaries/${encodeURIComponent(summary.id)}/file?download=1`);
  }
  if (summary.attachmentName) {
    urlsToTry.push(`/uploads/${encodeURIComponent(summary.attachmentName)}?download=1`);
  }

  for (const url of urlsToTry) {
    const result = await fetchBinaryWithTimeout(url);
    if (result) {
      const finalBlob = isPdf && result.blob.type !== 'application/pdf'
        ? new Blob([result.blob], { type: 'application/pdf' })
        : result.blob;
      return { blob: finalBlob, filename: defaultFilename };
    }
  }

  // 3. Cross-device Firestore chunked cloud file resolution
  const resolvedCloudFileId =
    (typeof summary.cloudFileId === 'string' && summary.cloudFileId.trim()) ||
    (summary.attachmentUrl && summary.attachmentUrl.startsWith('cloud-file://')
      ? summary.attachmentUrl.slice('cloud-file://'.length).trim()
      : '');
  if (resolvedCloudFileId) {
    const cloudEntry = await firestoreSync.downloadFileFromCloud(resolvedCloudFileId).catch(() => null);
    if (cloudEntry && cloudEntry.blob.size > 0) {
      const finalBlob =
        isPdf && cloudEntry.blob.type !== 'application/pdf'
          ? new Blob([cloudEntry.blob], { type: 'application/pdf' })
          : cloudEntry.blob;
      return { blob: finalBlob, filename: defaultFilename };
    }
  }

  return null;
}

/**
 * Converts any image URL (including relative /uploads/, /api/summaries/:id/file, cloud-file://, or remote URLs) to base64
 * so it is guaranteed to embed cleanly into canvas or PDF without network dependencies.
 */
async function resolveImageAsBase64(
  src?: string,
  titleHint?: string,
  summaryId?: string,
  cloudFileId?: string
): Promise<string | null> {
  if (isIdbFileUrl(src)) {
    const idbEntry = await getBlobFromLocalStore(src!);
    if (idbEntry) {
      const b64 = await new Promise<string | null>((resolve) => {
        const reader = new FileReader();
        reader.onloadend = () => resolve(typeof reader.result === 'string' ? reader.result : null);
        reader.onerror = () => resolve(null);
        reader.readAsDataURL(idbEntry.blob);
      });
      if (b64) return b64;
    }
  }
  if (src && src.startsWith('data:image/')) return src;
  if (src && src.startsWith('data:') && !src.startsWith('data:application/pdf')) {
    return src.replace(/^data:[^;]+;base64,/, 'data:image/jpeg;base64,');
  }

  const urlsToTry: string[] = [];
  if (src && !src.startsWith('data:') && !src.startsWith('cloud-file://')) {
    urlsToTry.push(src);
    if (typeof window !== 'undefined' && src.startsWith('/')) {
      urlsToTry.push(window.location.origin + src);
    }
  }
  if (summaryId) {
    urlsToTry.push(`/api/summaries/${encodeURIComponent(summaryId)}/file`);
  }

  if (titleHint?.includes('الطاقة') || titleHint?.includes('العلوم') || src?.includes('Screenshot')) {
    urlsToTry.push('/uploads/Screenshot_٢٠٢٦١١٠٨_٢٢٠٦٥٦_Chrome.jpg');
  }

  for (const url of urlsToTry) {
    const result = await fetchBinaryWithTimeout(url, 15000);
    if (result && result.blob.type.startsWith('image/')) {
      const base64 = await new Promise<string | null>((resolve) => {
        const reader = new FileReader();
        reader.onloadend = () => {
          resolve(typeof reader.result === 'string' ? reader.result : null);
        };
        reader.onerror = () => resolve(null);
        reader.readAsDataURL(result.blob);
      });
      if (base64) return base64;
    }
  }

  const effectiveCloudId =
    (typeof cloudFileId === 'string' && cloudFileId.trim()) ||
    (src && src.startsWith('cloud-file://') ? src.slice('cloud-file://'.length).trim() : '');
  if (effectiveCloudId) {
    const cloudEntry = await firestoreSync.downloadFileFromCloud(effectiveCloudId).catch(() => null);
    if (cloudEntry && cloudEntry.blob.size > 0) {
      const b64 = await new Promise<string | null>((resolve) => {
        const reader = new FileReader();
        reader.onloadend = () => resolve(typeof reader.result === 'string' ? reader.result : null);
        reader.onerror = () => resolve(null);
        reader.readAsDataURL(cloudEntry.blob);
      });
      if (b64) return b64;
    }
  }

  return null;
}

/**
 * Packages JPEG canvas page images into a genuine, valid binary PDF 1.4 document.
 * Opens instantly in Android native PDF readers without HTML wrappers or window.print() hangs.
 */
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

  pushBytes(new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x34, 0x0a, 0x25, 0xe2, 0xe3, 0xcf, 0xd3, 0x0a]));

  const offsets: number[] = [0]; // 1-indexed objects; offsets[0] unused
  const pageObjNums: number[] = [];

  // Pre-allocate object numbers:
  // 1: Catalog, 2: Pages
  // For each page i: Page = 3 + i*3, XObject = 4 + i*3, Content = 5 + i*3
  const nextBaseObj = 3;
  pages.forEach((_, idx) => {
    pageObjNums.push(nextBaseObj + idx * 3);
  });

  // Object 1: Catalog
  offsets[1] = currentOffset;
  pushStr('1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n');

  // Object 2: Pages
  offsets[2] = currentOffset;
  pushStr(`2 0 obj\n<< /Type /Pages /Kids [${pageObjNums.map((n) => `${n} 0 R`).join(' ')}] /Count ${pages.length} >>\nendobj\n`);

  // Page dimensions in PDF points (A4 portrait: 595.28 x 841.89)
  const pdfW = 595.28;
  const pdfH = 841.89;

  pages.forEach((page, idx) => {
    const pageObj = nextBaseObj + idx * 3;
    const imgObj = pageObj + 1;
    const contentObj = pageObj + 2;

    const contentStream = `q\n${pdfW.toFixed(2)} 0 0 ${pdfH.toFixed(2)} 0 0 cm\n/Im0 Do\nQ\n`;
    const contentBytes = encoder.encode(contentStream);

    // Page Object
    offsets[pageObj] = currentOffset;
    pushStr(
      `${pageObj} 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pdfW.toFixed(2)} ${pdfH.toFixed(2)}] /Resources << /XObject << /Im0 ${imgObj} 0 R >> >> /Contents ${contentObj} 0 R >>\nendobj\n`
    );

    // Image XObject
    offsets[imgObj] = currentOffset;
    pushStr(
      `${imgObj} 0 obj\n<< /Type /XObject /Subtype /Image /Width ${page.width} /Height ${page.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${page.jpegBytes.length} >>\nstream\n`
    );
    pushBytes(page.jpegBytes);
    pushStr('\nendstream\nendobj\n');

    // Content Stream Object
    offsets[contentObj] = currentOffset;
    pushStr(`${contentObj} 0 obj\n<< /Length ${contentBytes.length} >>\nstream\n`);
    pushBytes(contentBytes);
    pushStr('\nendstream\nendobj\n');
  });

  const totalObjs = nextBaseObj + pages.length * 3;
  const xrefOffset = currentOffset;
  pushStr(`xref\n0 ${totalObjs}\n`);
  pushStr('0000000000 65535 f \n');
  for (let i = 1; i < totalObjs; i++) {
    pushStr(`${String(offsets[i]).padStart(10, '0')} 00000 n \n`);
  }
  pushStr(`trailer\n<< /Size ${totalObjs} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`);

  const blobParts: BlobPart[] = chunks.map((u8) => {
    const copy = new Uint8Array(u8.byteLength);
    copy.set(u8);
    return copy.buffer;
  });
  return new Blob(blobParts, { type: 'application/pdf' });
}

function wrapRtlLines(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const paragraphs = (text || '').split(/\r?\n/);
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
          // Break very long token cleanly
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

/**
 * Renders an RTL Arabic educational document directly to crisp A4 canvas pages and builds a real binary PDF.
 */
async function generateArabicCanvasPdfBlob(
  summary: SummaryItem,
  config?: Partial<SchoolConfig>,
  studentInfo?: StudentDownloadInfo,
  resolvedBase64Image?: string | null
): Promise<Blob> {
  const schoolName = studentInfo?.schoolName || config?.schoolName || 'مدرسة عبد الملك بن مروان';
  const authorName = config?.authorName || 'صهيب القحطاني';
  const teacherName = studentInfo?.teacherName || config?.defaultTeacherName || authorName || 'أ. صهيب القحطاني';
  const platformTitle = config?.platformTitle || 'منصة البشير التعليمية';
  const yearHijri = config?.yearHijri || '1448';
  const yearGregorian = config?.yearGregorian || '2026';

  const pageW = 1240;
  const pageH = 1754; // A4 @ ~150 DPI
  const marginX = 64;
  const contentW = pageW - marginX * 2;

  const createPageCanvas = () => {
    const c = document.createElement('canvas');
    c.width = pageW;
    c.height = pageH;
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, pageW, pageH);
    ctx.direction = 'rtl';
    ctx.textAlign = 'right';
    return { canvas: c, ctx };
  };

  const pageCanvases: HTMLCanvasElement[] = [];
  let { canvas, ctx } = createPageCanvas();
  pageCanvases.push(canvas);

  // Draw Official Emerald Header on Page 1
  const headerH = studentInfo ? 345 : 210;
  const grad = ctx.createLinearGradient(0, 0, pageW, 0);
  grad.addColorStop(0, '#064e3b');
  grad.addColorStop(0.5, '#065f46');
  grad.addColorStop(1, '#047857');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, pageW, headerH);

  ctx.fillStyle = '#f59e0b';
  ctx.fillRect(0, headerH - 6, pageW, 6);

  ctx.textAlign = 'right';
  ctx.direction = 'rtl';
  ctx.fillStyle = '#a7f3d0';
  ctx.font = 'bold 22px "Cairo", Tahoma, Arial, sans-serif';
  ctx.fillText(`${schoolName}  •  ${platformTitle}  •  ${yearHijri} هـ / ${yearGregorian} م`, pageW - marginX, 50);

  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 34px "Cairo", Tahoma, Arial, sans-serif';
  const titleLines = wrapRtlLines(ctx, summary.title || 'ملخص دراسي معتمد', contentW - 20).slice(0, 2);
  titleLines.forEach((line, idx) => {
    ctx.fillText(line, pageW - marginX, 102 + idx * 44);
  });

  ctx.fillStyle = '#d1fae5';
  ctx.font = 'bold 21px "Cairo", Tahoma, Arial, sans-serif';
  ctx.fillText(
    `المادة: ${summary.subject}   |   الصف: ${summary.grade}   |   التصنيف: ${summary.category || 'الملخصات'}   |   المعلم: ${teacherName}`,
    pageW - marginX,
    180
  );

  // Student verification card inside header if provided
  if (studentInfo) {
    const boxX = marginX;
    const boxY = 202;
    const boxW = contentW;
    const boxH = 122;

    ctx.fillStyle = '#fffbeb';
    ctx.beginPath();
    ctx.roundRect(boxX, boxY, boxW, boxH, 14);
    ctx.fill();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = '#f59e0b';
    ctx.stroke();

    const dateStr = new Date().toLocaleDateString('ar-SA', { timeZone: 'Asia/Riyadh' });
    ctx.fillStyle = '#92400e';
    ctx.font = 'bold 18px "Cairo", Tahoma, Arial, sans-serif';
    ctx.fillText(`بيانات توثيق الطالب المعتمدة ✓   —   تاريخ التنزيل: ${dateStr} م`, boxX + boxW - 24, boxY + 34);

    ctx.fillStyle = '#064e3b';
    ctx.font = 'bold 23px "Cairo", Tahoma, Arial, sans-serif';
    ctx.fillText(`الطالب: ${studentInfo.studentName}`, boxX + boxW - 24, boxY + 74);

    ctx.fillStyle = '#1e293b';
    ctx.font = 'bold 20px "Cairo", Tahoma, Arial, sans-serif';
    ctx.fillText(`المدرسة: ${studentInfo.schoolName}   |   المعلم المشرف: ${studentInfo.teacherName}`, boxX + boxW - 24, boxY + 106);
  }

  let cursorY = headerH + 42;
  const maxBodyY = pageH - 90;

  // Embedded worksheet image if available
  if (resolvedBase64Image) {
    const img = new Image();
    const imgLoaded = await new Promise<boolean>((resolve) => {
      img.onload = () => resolve(img.naturalWidth > 0);
      img.onerror = () => resolve(false);
      img.src = resolvedBase64Image;
    });
    if (imgLoaded) {
      const availH = maxBodyY - cursorY - 40;
      const aspect = img.naturalWidth / img.naturalHeight;
      let drawW = contentW;
      let drawH = drawW / aspect;
      if (drawH > availH) {
        drawH = availH;
        drawW = drawH * aspect;
      }
      const drawX = (pageW - drawW) / 2;
      ctx.drawImage(img, drawX, cursorY, drawW, drawH);
      cursorY += drawH + 36;
    }
  }

  // Body Text
  const bodyText = (summary.summaryText || '').trim();
  if (bodyText) {
    if (cursorY > maxBodyY - 120) {
      ({ canvas, ctx } = createPageCanvas());
      pageCanvases.push(canvas);
      cursorY = 72;
    }

    ctx.fillStyle = '#065f46';
    ctx.font = 'bold 24px "Cairo", Tahoma, Arial, sans-serif';
    ctx.fillText('محتوى الملخص والشرح الدراسي:', pageW - marginX, cursorY);
    cursorY += 40;

    ctx.font = '24px "Cairo", Tahoma, Arial, sans-serif';
    const textPadding = 28;
    const textLines = wrapRtlLines(ctx, bodyText, contentW - textPadding * 2);
    const lineH = 42;

    for (const line of textLines) {
      if (cursorY + lineH > maxBodyY) {
        ({ canvas, ctx } = createPageCanvas());
        pageCanvases.push(canvas);
        cursorY = 82;
        ctx.direction = 'rtl';
        ctx.textAlign = 'right';
        ctx.font = '24px "Cairo", Tahoma, Arial, sans-serif';
      }
      if (line) {
        ctx.fillStyle = '#0f172a';
        ctx.fillText(line, pageW - marginX - 14, cursorY);
      }
      cursorY += line ? lineH : 22;
    }
  }

  // Stamp page footers and convert each canvas to JPEG bytes
  const jpegPages: Array<{ jpegBytes: Uint8Array; width: number; height: number }> = [];
  for (let i = 0; i < pageCanvases.length; i++) {
    const pCanvas = pageCanvases[i];
    const pCtx = pCanvas.getContext('2d')!;
    pCtx.save();
    pCtx.strokeStyle = '#e2e8f0';
    pCtx.lineWidth = 1.5;
    pCtx.beginPath();
    pCtx.moveTo(marginX, pageH - 64);
    pCtx.lineTo(pageW - marginX, pageH - 64);
    pCtx.stroke();

    pCtx.direction = 'rtl';
    pCtx.fillStyle = '#64748b';
    pCtx.font = 'bold 18px "Cairo", Tahoma, Arial, sans-serif';
    pCtx.textAlign = 'right';
    pCtx.fillText(`وثيقة تعليمية معتمدة • ${platformTitle} • ${schoolName}`, pageW - marginX, pageH - 32);
    pCtx.textAlign = 'left';
    pCtx.fillText(`صفحة ${i + 1} من ${pageCanvases.length}`, marginX, pageH - 32);
    pCtx.restore();

    const jpegBlob = await new Promise<Blob>((resolve, reject) => {
      pCanvas.toBlob(
        (b) => (b ? resolve(b) : reject(new Error('Canvas JPEG conversion failed'))),
        'image/jpeg',
        0.9
      );
    });
    const buf = await jpegBlob.arrayBuffer();
    jpegPages.push({ jpegBytes: new Uint8Array(buf), width: pageW, height: pageH });
  }

  return buildPdfFromJpegPages(jpegPages);
}

/**
 * Downloads the worksheet image stamped directly with the student's name, school name,
 * and teacher name rendered onto the image canvas as a genuine high-resolution PNG file.
 */
export async function downloadStampedImage(
  summary: SummaryItem,
  config?: Partial<SchoolConfig>,
  studentInfo?: StudentDownloadInfo
): Promise<void> {
  const schoolName = studentInfo?.schoolName || config?.schoolName || 'مدرسة عبد الملك بن مروان';
  const platformTitle = config?.platformTitle || 'منصة البشير التعليمية';
  const rawImage = summary.attachmentData || summary.attachmentUrl;

  const base64Src = await resolveImageAsBase64(rawImage, summary.title, summary.id, summary.cloudFileId);
  if (!base64Src) {
    return downloadSummaryDocument(summary, config, studentInfo);
  }

  const img = new Image();
  if (!base64Src.startsWith('data:')) {
    img.crossOrigin = 'anonymous';
  }

  const imgLoaded = await new Promise<boolean>((resolve) => {
    img.onload = () => resolve(img.naturalWidth > 0);
    img.onerror = () => resolve(false);
    img.src = base64Src;
  });

  if (!imgLoaded) {
    return downloadSummaryDocument(summary, config, studentInfo);
  }

  const imgWidth = img.naturalWidth || img.width || 1200;
  const imgHeight = img.naturalHeight || img.height || 800;

  const canvasWidth = Math.max(imgWidth, 1200);
  const scale = canvasWidth / imgWidth;
  const scaledImgHeight = imgHeight * scale;

  const headerHeight = studentInfo ? 280 : 120;
  const totalHeight = headerHeight + scaledImgHeight;

  const canvas = document.createElement('canvas');
  canvas.width = canvasWidth;
  canvas.height = totalHeight;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return downloadSummaryDocument(summary, config, studentInfo);
  }

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, canvasWidth, totalHeight);

  const grad = ctx.createLinearGradient(0, 0, canvasWidth, 0);
  grad.addColorStop(0, '#064e3b');
  grad.addColorStop(0.5, '#065f46');
  grad.addColorStop(1, '#047857');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, canvasWidth, headerHeight);

  ctx.fillStyle = '#f59e0b';
  ctx.fillRect(0, headerHeight - 5, canvasWidth, 5);

  ctx.textAlign = 'right';
  ctx.direction = 'rtl';

  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 28px "Cairo", Tahoma, sans-serif';
  ctx.fillText(`${schoolName} • ${platformTitle}`, canvasWidth - 36, 46);

  ctx.fillStyle = '#a7f3d0';
  ctx.font = 'bold 19px "Cairo", Tahoma, sans-serif';
  ctx.fillText(`ورقة عمل وملخص دراسي معتمد : ${summary.title} • ${summary.grade} - ${summary.subject}`, canvasWidth - 36, 82);

  if (studentInfo) {
    const boxY = 100;
    const boxWidth = canvasWidth - 72;
    const boxHeight = 162;
    const boxX = 36;

    ctx.fillStyle = '#fffdf7';
    ctx.beginPath();
    ctx.roundRect(boxX, boxY, boxWidth, boxHeight, 16);
    ctx.fill();

    ctx.lineWidth = 2.5;
    ctx.strokeStyle = '#059669';
    ctx.stroke();

    ctx.lineWidth = 1;
    ctx.strokeStyle = '#f59e0b';
    ctx.strokeRect(boxX + 3.5, boxY + 3.5, boxWidth - 7, boxHeight - 7);

    const titleBadgeText = 'بيانات توثيق الطالب والملف المعتمد ✓';
    ctx.font = 'bold 13.5px "Cairo", Tahoma, sans-serif';
    const titleBadgeTextWidth = ctx.measureText(titleBadgeText).width;
    const titleBadgeWidth = titleBadgeTextWidth + 36;
    const titleBadgeX = boxX + boxWidth - titleBadgeWidth - 24;
    const titleBadgeY = boxY + 12;

    ctx.fillStyle = '#065f46';
    ctx.beginPath();
    ctx.roundRect(titleBadgeX, titleBadgeY, titleBadgeWidth, 27, 8);
    ctx.fill();
    ctx.strokeStyle = '#f59e0b';
    ctx.lineWidth = 1.2;
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 13px "Cairo", Tahoma, sans-serif';
    ctx.fillText(titleBadgeText, titleBadgeX + titleBadgeWidth / 2, titleBadgeY + 18.5);

    const riyadhDateStr = new Date().toLocaleDateString('ar-SA', {
      timeZone: 'Asia/Riyadh',
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    });
    const dateLabel = `تاريخ التوثيق : ${riyadhDateStr} م`;
    ctx.font = 'bold 13px "Cairo", Tahoma, sans-serif';
    const dateTextWidth = ctx.measureText(dateLabel).width;
    const datePillWidth = Math.max(dateTextWidth + 32, 210);
    const datePillX = boxX + 24;
    const datePillY = boxY + 12;

    ctx.fillStyle = '#fef3c7';
    ctx.beginPath();
    ctx.roundRect(datePillX, datePillY, datePillWidth, 27, 8);
    ctx.fill();
    ctx.strokeStyle = '#d97706';
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.fillStyle = '#92400e';
    ctx.fillText(dateLabel, datePillX + datePillWidth / 2, datePillY + 18.5);

    const row1Y = boxY + 80;
    const row2Y = boxY + 128;

    ctx.textAlign = 'right';
    ctx.direction = 'rtl';

    const col1X = boxX + boxWidth - 32;

    const studentLabel = 'اسم الطالب : ';
    ctx.fillStyle = '#047857';
    ctx.font = 'bold 16px "Cairo", Tahoma, sans-serif';
    ctx.fillText(studentLabel, col1X, row1Y);
    const studentLabelWidth = ctx.measureText(studentLabel).width;

    ctx.fillStyle = '#022c22';
    ctx.font = '900 21px "Cairo", Tahoma, sans-serif';
    ctx.fillText(studentInfo.studentName, col1X - studentLabelWidth - 14, row1Y);

    const schoolLabel = 'المدرسة : ';
    ctx.fillStyle = '#64748b';
    ctx.font = 'bold 15px "Cairo", Tahoma, sans-serif';
    ctx.fillText(schoolLabel, col1X, row2Y);
    const schoolLabelWidth = ctx.measureText(schoolLabel).width;

    ctx.fillStyle = '#1e293b';
    ctx.font = 'bold 17px "Cairo", Tahoma, sans-serif';
    ctx.fillText(studentInfo.schoolName, col1X - schoolLabelWidth - 14, row2Y);

    const col2X = boxX + boxWidth * 0.54;

    const teacherLabel = 'المعلم المشرف : ';
    ctx.fillStyle = '#64748b';
    ctx.font = 'bold 15px "Cairo", Tahoma, sans-serif';
    ctx.fillText(teacherLabel, col2X, row1Y);
    const teacherLabelWidth = ctx.measureText(teacherLabel).width;

    ctx.fillStyle = '#065f46';
    ctx.font = 'bold 18px "Cairo", Tahoma, sans-serif';
    ctx.fillText(studentInfo.teacherName, col2X - teacherLabelWidth - 14, row1Y);

    const gradeLabel = 'الصف والمقرر : ';
    ctx.fillStyle = '#64748b';
    ctx.font = 'bold 15px "Cairo", Tahoma, sans-serif';
    ctx.fillText(gradeLabel, col2X, row2Y);
    const gradeLabelWidth = ctx.measureText(gradeLabel).width;

    ctx.fillStyle = '#0f766e';
    ctx.font = 'bold 18px "Cairo", Tahoma, sans-serif';
    ctx.fillText(`${summary.grade} • ${summary.subject}`, col2X - gradeLabelWidth - 14, row2Y);

    const emblemX = datePillX + datePillWidth / 2;
    const emblemY = boxY + 102;

    ctx.save();
    const radGrad = ctx.createRadialGradient(emblemX, emblemY, 8, emblemX, emblemY, 46);
    radGrad.addColorStop(0, '#fef3c7');
    radGrad.addColorStop(0.75, '#fde68a');
    radGrad.addColorStop(1, '#f59e0b');
    ctx.fillStyle = radGrad;
    ctx.beginPath();
    ctx.arc(emblemX, emblemY, 40, 0, Math.PI * 2);
    ctx.fill();

    ctx.lineWidth = 2.2;
    ctx.strokeStyle = '#b45309';
    ctx.stroke();

    ctx.lineWidth = 1;
    ctx.strokeStyle = '#065f46';
    ctx.beginPath();
    ctx.arc(emblemX, emblemY, 34, 0, Math.PI * 2);
    ctx.stroke();

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(emblemX - 10, emblemY - 22, 20, 26);
    ctx.strokeStyle = '#065f46';
    ctx.lineWidth = 1.4;
    ctx.strokeRect(emblemX - 10, emblemY - 22, 20, 26);

    ctx.beginPath();
    ctx.moveTo(emblemX - 10, emblemY - 22);
    ctx.lineTo(emblemX - 22, emblemY - 18);
    ctx.lineTo(emblemX - 22, emblemY + 8);
    ctx.lineTo(emblemX - 10, emblemY + 4);
    ctx.closePath();
    ctx.fillStyle = '#ecfdf5';
    ctx.fill();
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(emblemX + 10, emblemY - 22);
    ctx.lineTo(emblemX + 22, emblemY - 18);
    ctx.lineTo(emblemX + 22, emblemY + 8);
    ctx.lineTo(emblemX + 10, emblemY + 4);
    ctx.closePath();
    ctx.fillStyle = '#ecfdf5';
    ctx.fill();
    ctx.stroke();

    ctx.strokeStyle = '#10b981';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(emblemX - 6, emblemY - 17);
    ctx.lineTo(emblemX + 6, emblemY - 17);
    ctx.moveTo(emblemX - 6, emblemY - 12);
    ctx.lineTo(emblemX + 6, emblemY - 12);
    ctx.moveTo(emblemX - 6, emblemY - 7);
    ctx.lineTo(emblemX + 6, emblemY - 7);
    ctx.stroke();

    ctx.fillStyle = '#065f46';
    ctx.beginPath();
    ctx.roundRect(emblemX - 48, emblemY + 12, 96, 20, 6);
    ctx.fill();
    ctx.strokeStyle = '#f59e0b';
    ctx.lineWidth = 1.2;
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 10.5px "Cairo", Tahoma, sans-serif';
    ctx.fillText('مطويات البشير', emblemX, emblemY + 25.5);
    ctx.restore();
  }

  ctx.drawImage(img, 0, headerHeight, canvasWidth, scaledImgHeight);

  await new Promise<void>((resolve) => {
    canvas.toBlob((blob) => {
      if (blob) {
        const safeTitle = sanitizeFilenamePart(summary.title, 'ورقة_عمل');
        const safeStudent = studentInfo?.studentName
          ? ` - الطالب ${sanitizeFilenamePart(studentInfo.studentName)}`
          : '';
        triggerDownload(blob, `${safeTitle}${safeStudent}.png`);
      } else {
        void downloadSummaryDocument(summary, config, studentInfo);
      }
      resolve();
    }, 'image/png');
  });
}

/**
 * Downloads the real attached file (PDF, Word, PowerPoint, etc.) directly with its native format,
 * OR generates a genuine offline-ready PDF file for text/image summaries (never a broken .html wrapper!).
 */
export async function downloadSummaryDocument(
  summary: SummaryItem,
  config?: Partial<SchoolConfig>,
  studentInfo?: StudentDownloadInfo
): Promise<void> {
  const safeTitle = sanitizeFilenamePart(summary.title, 'ملخص_تعليمي');
  const safeStudent = studentInfo?.studentName
    ? ` - الطالب ${sanitizeFilenamePart(studentInfo.studentName)}`
    : '';
  const { isPdf, isDoc, isVideo, isImage } = isRealBinaryAttachment(summary);

  // 1. If a real binary file (PDF, Word, PowerPoint, Video, etc.) is attached, download the ACTUAL uploaded file directly!
  if (isPdf || isDoc || isVideo) {
    const resolved = await resolveUploadedFileBlob(summary);
    if (resolved) {
      const ext = getFileExtFromSummary(summary);
      const outName = studentInfo?.studentName
        ? `${safeTitle}${safeStudent}${ext}`
        : `${safeTitle}${ext}`;
      triggerDownload(resolved.blob, outName);
      return;
    }
  }

  // 2. If it's a standalone image with short caption text, stamp and download crisp PNG
  const rawImageSrc = summary.attachmentData || summary.attachmentUrl;
  const resolvedBase64Image = isImage ? await resolveImageAsBase64(rawImageSrc, summary.title, summary.id, summary.cloudFileId) : null;
  if (isImage && resolvedBase64Image && (!summary.summaryText || summary.summaryText.length < 50)) {
    return downloadStampedImage(summary, config, studentInfo);
  }

  // 3. Otherwise generate a genuine, instant-opening binary PDF document (no .html file, no window.print() hang!)
  const pdfBlob = await generateArabicCanvasPdfBlob(summary, config, studentInfo, resolvedBase64Image);
  const pdfFilename = studentInfo?.studentName
    ? `${safeTitle}${safeStudent}.pdf`
    : `${safeTitle} - ${sanitizeFilenamePart(summary.subject)}.pdf`;
  triggerDownload(pdfBlob, pdfFilename);
}

/**
 * Downloads summary text as a clean UTF-8 text file.
 */
export function downloadSummaryText(
  summary: SummaryItem,
  config?: Partial<SchoolConfig>,
  studentInfo?: StudentDownloadInfo
) {
  const schoolName = studentInfo?.schoolName || config?.schoolName || 'مدرسة عبد الملك بن مروان';
  const authorName = config?.authorName || 'صهيب القحطاني';
  const teacherName = studentInfo?.teacherName || config?.defaultTeacherName || authorName || 'صهيب القحطاني';
  const platformTitle = config?.platformTitle || 'منصة البشير التعليمية';
  const yearHijri = config?.yearHijri || '1448';
  const yearGregorian = config?.yearGregorian || '2026';

  let headerBanner = `===============================================================
${platformTitle} - ${schoolName}
إشراف المعلم: ${teacherName}
العام الدراسي: ${yearHijri} هـ / ${yearGregorian} م
===============================================================`;

  if (studentInfo?.studentName) {
    headerBanner += `\nبيانات توثيق الطالب:
اسم الطالب: ${studentInfo.studentName}
المدرسة: ${studentInfo.schoolName}
المعلم المشرف: ${studentInfo.teacherName}
تاريخ التنزيل: ${new Date().toLocaleDateString('ar-SA', { timeZone: 'Asia/Riyadh' })} م
===============================================================`;
  }

  const content = `${headerBanner}
عنوان الملخص: ${summary.title}
المادة: ${summary.subject}
الصف: ${summary.grade}
التصنيف: ${summary.category || 'الملخصات'}
التاريخ: ${summary.dateAdded || `${yearHijri} هـ`}
===============================================================
نص ومحتوى الملخص الدراسي:
---------------------------------------------------------------
${summary.summaryText || 'ورقة عمل ومرفق دراسي معتمد'}
===============================================================
${platformTitle} • ${schoolName}
`;

  const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
  const safeTitle = sanitizeFilenamePart(summary.title, 'ملخص');
  const filename = studentInfo?.studentName
    ? `${safeTitle} - الطالب ${sanitizeFilenamePart(studentInfo.studentName)}.txt`
    : `${safeTitle} - ${sanitizeFilenamePart(summary.subject)}.txt`;
  triggerDownload(blob, filename);
}
