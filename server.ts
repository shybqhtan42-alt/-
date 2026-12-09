import 'dotenv/config';
import express from 'express';
import path from 'path';
import fs from 'fs';
import zlib from 'zlib';
import { GoogleGenAI, Type, ThinkingLevel } from '@google/genai';

const PORT = process.env.PORT ? parseInt(process.env.PORT, 10) : 3000;
const DATA_DIR = path.resolve(process.cwd(), 'data');
const DB_FILE = path.join(DATA_DIR, 'database.json');
const BACKUP_DB_FILE = path.join('/tmp', 'al_basheer_database.json');

// Ensure data, uploads, and backups directories exist
const UPLOADS_DIR = path.resolve(DATA_DIR, 'uploads');
const BACKUPS_DIR = path.resolve(DATA_DIR, 'backups');
if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}
if (!fs.existsSync(UPLOADS_DIR)) {
  fs.mkdirSync(UPLOADS_DIR, { recursive: true });
}
if (!fs.existsSync(BACKUPS_DIR)) {
  fs.mkdirSync(BACKUPS_DIR, { recursive: true });
}

const DEFAULT_CONFIG = {
  platformTitle: 'البشير التعليمي',
  schoolName: 'مدرسة عبد الملك بن مروان',
  authorName: 'صهيب القحطاني',
  studentSchoolCode: '27274',
  managerSchoolCode: '67890',
  yearGregorian: '2026',
  yearHijri: '1448',
  studentLoginMode: 'full_credentials' as 'code_only' | 'full_credentials',
  configRevision: 0,
  isManagerConfigured: false,
  lastUpdatedTimestamp: 1000,
  customShareUrl: '',
  customLogoUrl: '',
  customBannerUrl: '',
  customBannerTitle: 'ملخصات وافية وشاملة لكل مواد الفصل',
  customBannerSubtitle: 'مدرسة عبد الملك بن مروان',
  isGamesTabEnabled: false,
  gameDefaultWeather: 'night' as const,
  gameDefaultTime: 'night' as const,
  isAppBackgroundEnabled: true,
  appBackgroundUrl: '/images/calm_study_window_books.jpg',
  appBackgroundOpacity: 0.9,
  appBackgroundBlur: 0,
  appBackgroundTheme: 'calm_study' as const,
  madrasatiUrl: 'https://schools.madrasati.sa/login?Language=1',
  isFilePreviewEnabled: true,
  isLatestSpotlightEnabled: false,
  isHomeNavButtonsEnabled: true,
  defaultGrade: 'ثاني متوسط',
  requireStudentInfoOnDownload: true,
  downloadStampPlacement: 'header' as const,
  defaultTeacherName: 'صهيب القحطاني',
  isLiveMonitoringEnabled: true,
  isExplanationsEnabled: true,
};

const INITIAL_SUMMARIES = [
  {
    id: 'sum-1',
    title: 'ملخص شامل: الجهاز العصبي والغدد الصماء',
    grade: 'ثاني متوسط',
    subject: 'العلوم',
    category: 'الملخصات',
    summaryText: `• يتكون الجهاز العصبي المركزي من الدماغ والحبل الشوكي.\n• الوحدة البنائية الأساسية للجهاز العصبي هي الخلية العصبية (العصبون).\n• يتكون العصبون من: جسم الخلية، والزوائد الشجيرية، والمحور العصبي.\n• الغدد الصماء تفرز الهرمونات مباشرة في مجرى الدم لتنظيم وظائف الجسم الحيوية.\n• الغدة النخامية تسمى "سيدة الغدد" لأنها تفرز هرمونات تنظم عمل الغدد الصماء الأخرى.`,
    attachmentType: 'text',
    attachmentName: 'ملخص_العلوم_ثاني_متوسط.pdf',
    dateAdded: '1448 هـ / 2026 م',
    isImportant: true,
    isExclusive: true,
  },
  {
    id: 'sum-2',
    title: 'ملخص نظرية فيثاغورس والأعداد الحقيقية',
    grade: 'ثاني متوسط',
    subject: 'الرياضيات',
    category: 'الملخصات',
    summaryText: `• تنص نظرية فيثاغورس على: في أي مثلث قائم الزاوية، مربع طول الوتر يساوي مجموع مربعي طولي الضلعين الآخرين (ج² = أ² + ب²).\n• الوتر هو الضلع المقابل للزاوية القائمة وهو أطول أضلاع المثلث القائم.\n• الأعداد الحقيقية تتضمن الأعداد النسبية (الكسور والأعداد العشرية المنتهية أو الدورية) والأعداد غير النسبية (الجذور التربيعية للأعداد غير المربعة مثل √2).\n• أمثلة مشهورة لثلاثيات فيثاغورس: (3، 4، 5) و (5، 12، 13).`,
    attachmentType: 'text',
    attachmentName: 'قوانين_الرياضيات_الفصل_الأول.pdf',
    dateAdded: '1448 هـ / 2026 م',
    isImportant: true,
    isExclusive: true,
  },
  {
    id: 'sum-3',
    title: 'ملخص قواعد لغتي: الفاعل ونائب الفاعل والمفعول به',
    grade: 'ثاني متوسط',
    subject: 'لغتي الخالدة',
    category: 'الملخصات',
    summaryText: `• الفاعل: اسم مرفوع يدل على من قام بالفعل أو اتصف به (علامات رفعه: الضمة للمفرد وجمع التكسير وجمع المؤنث السالم، الألف للمثنى، الواو لجمع المذكر السالم والأسماء الخمسة).\n• نائب الفاعل: اسم مرفوع يحل محل الفاعل بعد حذفه وبناء الفعل للمجهول (يُضم أول الفعل الماضي ويُكسر ما قبل آخره، ويُضم أول الفعل المضارع ويُفتح ما قبل آخره).\n• المفعول به: اسم منصوب يدل على من وقع عليه فعل الفاعل.`,
    attachmentType: 'text',
    attachmentName: 'ملخص_قواعد_لغتي_الخالدة.pdf',
    dateAdded: '1448 هـ / 2026 م',
    isImportant: false,
    isExclusive: false,
  },
  {
    id: 'sum-4',
    title: 'ورقة عمل مادة الدراسات الاجتماعية - محلول',
    grade: 'ثاني متوسط',
    subject: 'الاجتماعيات',
    category: 'أوراق عمل',
    summaryText: `• ورقة عمل مادة الدراسات الاجتماعية لصف ثاني متوسط مع الحل والنموذج الرسمي المعتمد.
• تشمل أسئلة الاختيار من متعدد، وضع علامة صح أو خطأ، وإكمال الفراغات والأسئلة المقالية لجميع وحدات الفصل.
• متاح كملف PDF رسمي كامل جاهز للتصفح والتحميل المباشر.`,
    attachmentType: 'pdf',
    attachmentName: 'ورقة_عمل_الدراسات_الاجتماعية_محلول.pdf',
    attachmentUrl: '/uploads/social_studies_worksheet_solved.pdf',
    dateAdded: '1448 هـ / 2026 م',
    isImportant: true,
    isExclusive: true,
  },
  {
    id: 'sum-5',
    title: 'ملخص التوحيد والفقه: أصول الإيمان ومقاصد الشريعة',
    grade: 'ثاني متوسط',
    subject: 'الدراسات الإسلامية',
    category: 'الملخصات',
    summaryText: `• أركان الإيمان ستة: الإيمان بالله، وملائكته، وكتبه، ورسله، واليوم الآخر، والقدر خيره وشره.\n• أحكام الصيام وأعذار الفطر المبيحة في السفر والمرض.\n• أهمية بر الوالدين وحسن الخلق في المعاملات اليومية.`,
    attachmentType: 'text',
    attachmentName: 'ملخص_الدراسات_الإسلامية.pdf',
    dateAdded: '1448 هـ / 2026 م',
    isImportant: false,
    isExclusive: false,
  },
];

interface DatabaseSchema {
  config: typeof DEFAULT_CONFIG;
  students: any[];
  summaries: any[];
  examBanks?: any[];
  selfQuizzes?: any[];
  selfQuizAttempts?: any[];
  deletedSummaryIds?: string[];
  deletedStudentIds?: string[];
  deletedExamBankIds?: string[];
  deletedExamQuestionIds?: string[];
  deletedSelfQuizIds?: string[];
  deletedSelfQuizAttemptIds?: string[];
  version: number;
  lastUpdated: string;
  lastUpdatedTimestamp: number;
  isManagerConfigured: boolean;
}

function loadDatabase(): DatabaseSchema {
  // Scan all persisted DB copies and select the valid one with the highest (lastUpdatedTimestamp, version)
  const candidateFiles = [
    DB_FILE,
    BACKUP_DB_FILE,
    path.join(BACKUPS_DIR, 'latest-backup.json'),
  ];

  let bestCandidate: { data: any; ts: number; ver: number } | null = null;

  for (const file of candidateFiles) {
    try {
      if (fs.existsSync(file)) {
        const content = fs.readFileSync(file, 'utf-8');
        const data = JSON.parse(content);
        if (data && typeof data === 'object') {
          const ts = typeof data.lastUpdatedTimestamp === 'number'
            ? data.lastUpdatedTimestamp
            : (typeof data.config?.lastUpdatedTimestamp === 'number' ? data.config.lastUpdatedTimestamp : 1000);
          const ver = typeof data.version === 'number' ? data.version : 1;
          if (
            !bestCandidate ||
            ts > bestCandidate.ts ||
            (ts === bestCandidate.ts && ver > bestCandidate.ver)
          ) {
            bestCandidate = { data, ts, ver };
          }
        }
      }
    } catch (err) {
      console.error(`Error reading ${file}:`, err);
    }
  }

  if (bestCandidate) {
    const data = bestCandidate.data;
    const deletedSummaryIds = Array.isArray(data.deletedSummaryIds) ? data.deletedSummaryIds : [];
    const deletedStudentIds = Array.isArray(data.deletedStudentIds) ? data.deletedStudentIds : [];
    const deletedExamBankIds = Array.isArray(data.deletedExamBankIds) ? data.deletedExamBankIds : [];
    const deletedExamQuestionIds = Array.isArray(data.deletedExamQuestionIds) ? data.deletedExamQuestionIds : [];
    const deletedSelfQuizIds = Array.isArray(data.deletedSelfQuizIds) ? data.deletedSelfQuizIds : [];
    const deletedSelfQuizAttemptIds = Array.isArray(data.deletedSelfQuizAttemptIds) ? data.deletedSelfQuizAttemptIds : [];
    const deletedBankSet = new Set<string>(deletedExamBankIds);
    const deletedQuestionSet = new Set<string>(deletedExamQuestionIds);
    const deletedQuizSet = new Set<string>(deletedSelfQuizIds);
    const deletedQuizAttemptSet = new Set<string>(deletedSelfQuizAttemptIds);

    const deletedSumSet = new Set<string>(deletedSummaryIds);
    const loadedSummaries = Array.isArray(data.summaries) ? data.summaries : INITIAL_SUMMARIES;
    const seenSumIds = new Set<string>();
    const seenSumKeys = new Set<string>();
    const activeSummaries = loadedSummaries.filter((s: any) => {
      if (!s || !s.id || deletedSumSet.has(s.id)) return false;
      const key = `${(s.title || '').trim()}_${(s.subject || '').trim()}_${(s.grade || '').trim()}_${(s.category || '').trim()}_${(s.attachmentName || '').trim()}_${(s.attachmentUrl || '').trim()}_${(s.summaryText || '').trim().slice(0, 80)}`;
      if (seenSumIds.has(s.id) || seenSumKeys.has(key)) return false;
      seenSumIds.add(s.id);
      seenSumKeys.add(key);
      return true;
    });
    const loadedStudents = Array.isArray(data.students) ? data.students : [];
    const activeStudents = loadedStudents.filter((s: any) => s && s.id && !deletedStudentIds.includes(s.id));

    const loadedExamBanks = Array.isArray(data.examBanks) ? data.examBanks : [];
    const activeExamBanks = loadedExamBanks
      .filter((b: any) => {
        if (!b || !b.id || deletedBankSet.has(b.id) || b.isTransientQuiz) return false;
        const qs = Array.isArray(b.questions) ? b.questions : [];
        if (b.extractionComplete === false && qs.length === 0) return false;
        return true;
      })
      .map((b: any) => {
        const bankDeletedQs = new Set<string>([
          ...deletedQuestionSet,
          ...(Array.isArray(b.deletedQuestionIds) ? b.deletedQuestionIds : []),
        ]);
        return {
          ...b,
          questions: (Array.isArray(b.questions) ? b.questions : []).filter(
            (q: any) => q && q.id && !bankDeletedQs.has(q.id)
          ),
        };
      });

    const loadedQuizzes = Array.isArray(data.selfQuizzes) ? data.selfQuizzes : [];
    const activeQuizzes = loadedQuizzes.filter((qz: any) => qz && qz.id && !deletedQuizSet.has(qz.id));

    const loadedQuizAttempts = Array.isArray(data.selfQuizAttempts) ? data.selfQuizAttempts : [];
    const activeQuizAttempts = loadedQuizAttempts.filter((at: any) => at && at.id && !deletedQuizAttemptSet.has(at.id));

    const { serverVersion: _sv, ...cleanStoredConfig } = (data.config && typeof data.config === 'object') ? data.config : {};

    return {
      config: { ...DEFAULT_CONFIG, ...cleanStoredConfig },
      students: activeStudents,
      // CRITICAL FIX: If data.summaries is an array, respect it even if empty! (Never re-inject INITIAL_SUMMARIES if manager deleted them)
      summaries: activeSummaries,
      examBanks: activeExamBanks,
      selfQuizzes: activeQuizzes,
      selfQuizAttempts: activeQuizAttempts,
      deletedSummaryIds,
      deletedStudentIds,
      deletedExamBankIds,
      deletedExamQuestionIds,
      deletedSelfQuizIds,
      deletedSelfQuizAttemptIds,
      version: typeof data.version === 'number' ? data.version : 1,
      lastUpdated: data.lastUpdated || new Date().toISOString(),
      lastUpdatedTimestamp: bestCandidate.ts,
      isManagerConfigured: Boolean(data.isManagerConfigured || data.config?.isManagerConfigured),
    };
  }

  const initialData: DatabaseSchema = {
    config: DEFAULT_CONFIG,
    students: [],
    summaries: INITIAL_SUMMARIES,
    examBanks: [],
    selfQuizzes: [],
    selfQuizAttempts: [],
    deletedSummaryIds: [],
    deletedStudentIds: [],
    deletedExamBankIds: [],
    deletedExamQuestionIds: [],
    deletedSelfQuizIds: [],
    deletedSelfQuizAttemptIds: [],
    version: 1,
    lastUpdated: new Date().toISOString(),
    lastUpdatedTimestamp: 1000,
    isManagerConfigured: false,
  };

  try {
    fs.writeFileSync(DB_FILE, JSON.stringify(initialData, null, 2), 'utf-8');
    fs.writeFileSync(BACKUP_DB_FILE, JSON.stringify(initialData, null, 2), 'utf-8');
  } catch (err) {
    console.error('Error creating initial database file:', err);
  }

  return initialData;
}

let db = loadDatabase();

function saveDatabase() {
  db.version += 1;
  db.lastUpdated = new Date().toISOString();
  db.lastUpdatedTimestamp = Math.max(Date.now(), (db.lastUpdatedTimestamp || 0) + 1);
  db.isManagerConfigured = true;
  db.config.isManagerConfigured = true;
  db.config.lastUpdatedTimestamp = db.lastUpdatedTimestamp;

  const payload = JSON.stringify(db, null, 2);
  try {
    fs.writeFileSync(DB_FILE, payload, 'utf-8');
  } catch (err) {
    console.error('Error saving main database file:', err);
  }
  try {
    fs.writeFileSync(BACKUP_DB_FILE, payload, 'utf-8');
  } catch (err) {
    console.error('Error saving backup database file:', err);
  }
  try {
    if (!fs.existsSync(BACKUPS_DIR)) fs.mkdirSync(BACKUPS_DIR, { recursive: true });
    fs.writeFileSync(path.join(BACKUPS_DIR, 'latest-backup.json'), payload, 'utf-8');
  } catch (err) {
    console.error('Error saving latest-backup file in backups directory:', err);
  }
}

async function startServer() {
  const app = express();

  // Middleware for parsing JSON with generous limit for images/files/videos
  app.use(express.json({ limit: '150mb' }));
  app.use(express.urlencoded({ extended: true, limit: '150mb' }));

  // High-performance file cache to ensure all uploaded images and documents remain available across restarts
  const uploadedFilesCache = new Map<string, { buffer: Buffer; contentType: string }>();

  // Function to register a file into cache and ensure it exists on disk
  const registerFileInCacheAndDisk = (urlOrName: string, mime: string, buffer: Buffer) => {
    const rawName = urlOrName.replace(/^\/uploads\//, '');
    const decoded = decodeURIComponent(rawName);
    uploadedFilesCache.set(rawName, { buffer, contentType: mime });
    uploadedFilesCache.set(decoded, { buffer, contentType: mime });

    try {
      if (!fs.existsSync(UPLOADS_DIR)) fs.mkdirSync(UPLOADS_DIR, { recursive: true });
      fs.writeFileSync(path.join(UPLOADS_DIR, decoded), buffer);
    } catch (_) {}
  };

  // Helper to store file buffer in memory cache and UPLOADS_DIR (data/uploads)
  const persistUploadedFile = (fileName: string, mimeType: string, buffer: Buffer): string => {
    const ext =
      path.extname(fileName) ||
      (mimeType.includes('pdf')
        ? '.pdf'
        : mimeType.includes('webm')
        ? '.webm'
        : mimeType.includes('mp4')
        ? '.mp4'
        : mimeType.includes('png')
        ? '.png'
        : '.jpg');
    const baseRaw = path.basename(fileName, ext);
    const safeBase = baseRaw.replace(/[^a-zA-Z0-9_\u0600-\u06FF-]/g, '_');
    const uniqueName = `${Date.now()}-${safeBase}${ext}`;

    // Cache in memory
    uploadedFilesCache.set(uniqueName, { buffer, contentType: mimeType });
    uploadedFilesCache.set(encodeURIComponent(uniqueName), { buffer, contentType: mimeType });

    // Write to UPLOADS_DIR
    try {
      if (!fs.existsSync(UPLOADS_DIR)) fs.mkdirSync(UPLOADS_DIR, { recursive: true });
      fs.writeFileSync(path.join(UPLOADS_DIR, uniqueName), buffer);
    } catch (e) {
      console.warn('Could not write to UPLOADS_DIR:', e);
    }

    return `/uploads/${encodeURIComponent(uniqueName)}`;
  };

  // Pre-seed uploadedFilesCache and disk from existing db.summaries on startup
  if (Array.isArray(db.summaries)) {
    for (const s of db.summaries) {
      const rawData = s.attachmentData || (s.attachmentUrl?.startsWith('data:') ? s.attachmentUrl : null);
      if (rawData && rawData.startsWith('data:')) {
        try {
          const parts = rawData.split(',');
          const mime =
            parts[0].match(/:(.*?);/)?.[1] ||
            (s.attachmentType === 'image'
              ? 'image/png'
              : s.attachmentType === 'video'
              ? 'video/webm'
              : 'application/pdf');
          const buffer = Buffer.from(parts[1], 'base64');
          if (s.attachmentUrl && s.attachmentUrl.startsWith('/uploads/')) {
            registerFileInCacheAndDisk(s.attachmentUrl, mime, buffer);
          } else {
            const ext = mime.includes('pdf')
              ? '.pdf'
              : mime.includes('webm')
              ? '.webm'
              : mime.includes('mp4')
              ? '.mp4'
              : mime.includes('png')
              ? '.png'
              : '.jpg';
            const cleanTitle = (s.title || 'file').replace(/[^a-zA-Z0-9_\u0600-\u06FF-]/g, '_');
            const fileName = s.attachmentName || `${cleanTitle}${ext}`;
            const fileUrl = persistUploadedFile(fileName, mime, buffer);
            s.attachmentUrl = fileUrl;
          }
        } catch (e) {
          console.warn('Could not pre-seed summary attachment into file cache:', e);
        }
      }
    }
  }

  // Helper to serve binary buffers (especially videos) with full HTTP Range (206 Partial Content) support for mobile & desktop players
  const sendBufferWithRange = (
    req: express.Request,
    res: express.Response,
    buffer: Buffer,
    contentType: string,
    decodedName: string,
    isDownload: boolean
  ) => {
    const total = buffer.length;
    res.setHeader('Content-Type', contentType);
    res.setHeader('Accept-Ranges', 'bytes');
    res.setHeader('Cache-Control', 'public, max-age=31536000');
    if (isDownload) {
      res.setHeader('Content-Disposition', `attachment; filename="${encodeURIComponent(decodedName)}"`);
    } else {
      res.setHeader('Content-Disposition', 'inline');
    }

    const rangeHeader = req.headers.range;
    if (!isDownload && rangeHeader && rangeHeader.startsWith('bytes=')) {
      const parts = rangeHeader.replace(/bytes=/, '').split('-');
      const start = parseInt(parts[0], 10);
      const end = parts[1] ? parseInt(parts[1], 10) : total - 1;
      if (!isNaN(start) && start >= 0 && start < total) {
        const safeEnd = !isNaN(end) && end >= start && end < total ? end : total - 1;
        const chunk = buffer.subarray(start, safeEnd + 1);
        res.status(206);
        res.setHeader('Content-Range', `bytes ${start}-${safeEnd}/${total}`);
        res.setHeader('Content-Length', String(chunk.length));
        return res.send(chunk);
      }
      res.status(416).setHeader('Content-Range', `bytes */${total}`);
      return res.end();
    }

    res.setHeader('Content-Length', String(total));
    return res.send(buffer);
  };

  const inferMimeFromExt = (filePathOrName: string): string => {
    const ext = path.extname(filePathOrName).toLowerCase();
    const map: Record<string, string> = {
      '.pdf': 'application/pdf',
      '.webm': 'video/webm',
      '.mp4': 'video/mp4',
      '.mov': 'video/quicktime',
      '.mkv': 'video/x-matroska',
      '.png': 'image/png',
      '.jpg': 'image/jpeg',
      '.jpeg': 'image/jpeg',
      '.webp': 'image/webp',
      '.gif': 'image/gif',
      '.svg': 'image/svg+xml',
      '.doc': 'application/msword',
      '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      '.ppt': 'application/vnd.ms-powerpoint',
      '.pptx': 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
      '.xls': 'application/vnd.ms-excel',
      '.xlsx': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      '.txt': 'text/plain; charset=utf-8',
      '.csv': 'text/csv; charset=utf-8',
      '.zip': 'application/zip',
    };
    return map[ext] || 'application/octet-stream';
  };

  const findUploadedFileOnDisk = (rawName: string): { path: string; mime: string } | null => {
    const safeRaw = path.basename(rawName);
    let safeDecoded = safeRaw;
    try {
      safeDecoded = path.basename(decodeURIComponent(rawName));
    } catch (_) {}

    const searchDirs = [
      UPLOADS_DIR,
      path.resolve(process.cwd(), 'public', 'uploads'),
      path.resolve(process.cwd(), 'dist', 'uploads'),
    ];

    for (const dir of searchDirs) {
      if (!fs.existsSync(dir)) continue;
      const candidates = [
        path.join(dir, safeRaw),
        path.join(dir, safeDecoded),
        (safeDecoded.includes('ورقة_عمل_الدراسات_الاجتماعية') || safeDecoded.includes('social_studies'))
          ? path.join(dir, 'social_studies_worksheet_solved.pdf')
          : null,
        (safeDecoded.includes('Screenshot') || safeDecoded.includes('٢٢٠٦٥٦') || safeDecoded.includes('الطاقة'))
          ? path.join(dir, 'Screenshot_٢٠٢٦١١٠٨_٢٢٠٦٥٦_Chrome.jpg')
          : null,
      ].filter(Boolean) as string[];

      for (const cand of candidates) {
        if (fs.existsSync(cand) && fs.statSync(cand).isFile()) {
          return { path: cand, mime: inferMimeFromExt(cand) };
        }
      }
    }
    return null;
  };

  // Dedicated file delivery endpoint for /uploads/:filename with explicit Content-Type & Range headers
  app.get('/uploads/:filename', (req, res) => {
    const rawParam = path.basename(req.params.filename || '');
    let decoded = rawParam;
    try {
      decoded = path.basename(decodeURIComponent(rawParam));
    } catch (_) {}
    const isDownload = req.query.download === '1' || req.query.dl === '1';

    // 1. Check in-memory cache first
    if (uploadedFilesCache.has(rawParam) || uploadedFilesCache.has(decoded)) {
      const cached = uploadedFilesCache.get(rawParam) || uploadedFilesCache.get(decoded)!;
      return sendBufferWithRange(req, res, cached.buffer, cached.contentType, decoded, isDownload);
    }

    // 2. Check disk directories
    const diskHit = findUploadedFileOnDisk(rawParam);
    if (diskHit) {
      res.setHeader('Content-Type', diskHit.mime);
      res.setHeader('Accept-Ranges', 'bytes');
      res.setHeader('Cache-Control', 'public, max-age=31536000');
      if (isDownload) {
        res.setHeader('Content-Disposition', `attachment; filename="${encodeURIComponent(decoded)}"`);
      } else {
        res.setHeader('Content-Disposition', 'inline');
      }
      return res.sendFile(diskHit.path);
    }

    // 3. Fallback: Search in db.summaries for any matching attachment data and resurrect it immediately
    if (Array.isArray(db.summaries)) {
      for (const s of db.summaries) {
        const matchUrl = s.attachmentUrl && (s.attachmentUrl.includes(rawParam) || s.attachmentUrl.includes(decoded));
        const matchName = s.attachmentName && (s.attachmentName === rawParam || s.attachmentName === decoded);
        const matchEnergy = (s.title?.includes('الطاقة') || s.title?.includes('العلوم')) && (decoded.includes('Screenshot') || decoded.includes('٢٢٠٦٥٦'));
        if (matchUrl || matchName || matchEnergy) {
          const raw = s.attachmentData || (s.attachmentUrl?.startsWith('data:') ? s.attachmentUrl : null);
          if (raw && raw.startsWith('data:')) {
            try {
              const parts = raw.split(',');
              const mime =
                parts[0].match(/:(.*?);/)?.[1] ||
                (s.attachmentType === 'image'
                  ? 'image/jpeg'
                  : s.attachmentType === 'video'
                  ? 'video/webm'
                  : 'application/pdf');
              const buffer = Buffer.from(parts[1], 'base64');
              registerFileInCacheAndDisk(rawParam, mime, buffer);
              return sendBufferWithRange(req, res, buffer, mime, decoded, isDownload);
            } catch (err) {
              console.warn('Error resurrecting file from db.summaries:', err);
            }
          }
        }
      }
    }

    // 4. CRITICAL: Never fall back to index.html for uploads!
    res.status(404).send('File not found');
  });

  // Dedicated endpoint to stream/download any summary's attached file reliably by summary ID
  app.get('/api/summaries/:id/file', (req, res) => {
    const { id } = req.params;
    const isDownload = req.query.download === '1' || req.query.dl === '1';
    const summary = (db.summaries || []).find((s: any) => s && s.id === id);
    if (!summary) {
      return res.status(404).json({ error: 'Summary not found' });
    }

    const fallbackExt = summary.attachmentType === 'image' ? '.png' : summary.attachmentType === 'video' ? '.webm' : '.pdf';
    const downloadName = summary.attachmentName || `${(summary.title || 'file').replace(/[/\\?%*:|"<>]/g, '_')}${fallbackExt}`;

    // 1. Check inline base64 data
    const rawData = summary.attachmentData || (summary.attachmentUrl?.startsWith('data:') ? summary.attachmentUrl : null);
    if (rawData && rawData.startsWith('data:')) {
      try {
        const parts = rawData.split(',');
        const mime =
          parts[0].match(/:(.*?);/)?.[1] ||
          (summary.attachmentName ? inferMimeFromExt(summary.attachmentName) : 'application/pdf');
        const buffer = Buffer.from(parts[1], 'base64');
        return sendBufferWithRange(req, res, buffer, mime, downloadName, isDownload);
      } catch (err) {
        console.warn('Error decoding summary base64 attachment:', err);
      }
    }

    // 2. Check cache & disk via attachmentUrl or attachmentName
    const candidateNames: string[] = [];
    if (summary.attachmentUrl && summary.attachmentUrl.startsWith('/uploads/')) {
      candidateNames.push(summary.attachmentUrl.replace(/^\/uploads\//, ''));
    }
    if (summary.attachmentName) {
      candidateNames.push(summary.attachmentName);
    }

    for (const candName of candidateNames) {
      const safeRaw = path.basename(candName);
      let safeDecoded = safeRaw;
      try {
        safeDecoded = path.basename(decodeURIComponent(candName));
      } catch (_) {}

      if (uploadedFilesCache.has(safeRaw) || uploadedFilesCache.has(safeDecoded)) {
        const cached = uploadedFilesCache.get(safeRaw) || uploadedFilesCache.get(safeDecoded)!;
        return sendBufferWithRange(req, res, cached.buffer, cached.contentType, downloadName, isDownload);
      }

      const diskHit = findUploadedFileOnDisk(candName);
      if (diskHit) {
        res.setHeader('Content-Type', diskHit.mime);
        res.setHeader('Accept-Ranges', 'bytes');
        res.setHeader('Cache-Control', 'public, max-age=31536000');
        if (isDownload) {
          res.setHeader('Content-Disposition', `attachment; filename="${encodeURIComponent(downloadName)}"`);
        } else {
          res.setHeader('Content-Disposition', 'inline');
        }
        return res.sendFile(diskHit.path);
      }
    }

    return res.status(404).json({ error: 'Attachment file not found' });
  });

  // Terminal fallback for any /uploads path that didn't match
  app.use('/uploads', (req, res) => {
    res.status(404).send('File not found');
  });

  // Raw Binary File Upload Endpoint: accepts arbitrarily large files (PDFs, videos, docs) directly without base64 overhead
  app.post(
    '/api/upload-raw',
    express.raw({ type: '*/*', limit: '500mb' }),
    (req, res) => {
      try {
        const rawHeaderName = String(req.headers['x-file-name'] || req.query.fileName || 'uploaded_file.bin');
        let fileName = rawHeaderName;
        try {
          fileName = decodeURIComponent(rawHeaderName);
        } catch (_) {}
        const buffer = Buffer.isBuffer(req.body) ? req.body : Buffer.from(req.body || '');
        if (!buffer || buffer.length === 0) {
          return res.status(400).json({ error: 'Empty file upload payload' });
        }

        const contentTypeHeader = String(req.headers['content-type'] || req.query.fileType || '');
        const computedType =
          (contentTypeHeader && !contentTypeHeader.includes('octet-stream') ? contentTypeHeader.split(';')[0].trim() : '') ||
          inferMimeFromExt(fileName);

        const fileUrl = persistUploadedFile(fileName, computedType, buffer);
        console.log(`Saved raw uploaded file: ${fileName} (${buffer.length} bytes) -> ${fileUrl}`);

        res.json({
          success: true,
          url: fileUrl,
          fileName,
          fileType: computedType,
          fileSize: buffer.length,
        });
      } catch (err: any) {
        console.error('Error handling upload in /api/upload-raw:', err);
        res.status(500).json({ error: 'Failed to save file: ' + (err?.message || 'error') });
      }
    }
  );

  // File Upload Endpoint: saves file buffer and returns clean URL
  app.post('/api/upload', (req, res) => {
    try {
      const { fileName, fileType, fileData } = req.body || {};
      if (!fileData || !fileName) {
        return res.status(400).json({ error: 'Missing file data or file name' });
      }

      // Extract raw base64 data
      const base64Data = fileData.replace(/^data:[^;]+;base64,/, '');
      const buffer = Buffer.from(base64Data, 'base64');
      const isImg = fileType?.startsWith('image/') || fileName.match(/\.(png|jpe?g|webp|gif|svg)$/i);
      const isVid = fileType?.startsWith('video/') || fileName.match(/\.(webm|mp4|mov)$/i);
      const computedType =
        fileType ||
        (isVid ? (fileName.endsWith('.mp4') ? 'video/mp4' : 'video/webm') : isImg ? 'image/png' : 'application/pdf');

      const fileUrl = persistUploadedFile(fileName, computedType, buffer);
      console.log(`Saved uploaded file: ${fileName} (${buffer.length} bytes) -> ${fileUrl}`);

      res.json({
        success: true,
        url: fileUrl,
        fileName,
        fileType: computedType,
        fileSize: buffer.length,
      });
    } catch (err: any) {
      console.error('Error handling upload in /api/upload:', err);
      res.status(500).json({ error: 'Failed to save file: ' + err.message });
    }
  });

  // Cache-Control middleware for all API endpoints to guarantee immediate cross-device sync
  app.use('/api', (req, res, next) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Expires', '0');
    next();
  });

  // Real-time Server-Sent Events (SSE) channel to notify all open phones & Chrome tabs instantly
  const syncEventClients = new Set<express.Response>();
  const broadcastSyncUpdate = (reason: string = 'update') => {
    const payload = `event: sync\ndata: ${JSON.stringify({ reason, version: db.version, timestamp: db.lastUpdatedTimestamp })}\n\n`;
    for (const clientRes of syncEventClients) {
      try {
        clientRes.write(payload);
      } catch {
        syncEventClients.delete(clientRes);
      }
    }
  };

  app.get('/api/events', (req, res) => {
    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders?.();
    res.write(`event: connected\ndata: ${JSON.stringify({ version: db.version, timestamp: db.lastUpdatedTimestamp })}\n\n`);
    syncEventClients.add(res);
    const keepAlive = setInterval(() => {
      try {
        res.write(': ping\n\n');
      } catch {
        clearInterval(keepAlive);
        syncEventClients.delete(res);
      }
    }, 20000);
    req.on('close', () => {
      clearInterval(keepAlive);
      syncEventClients.delete(res);
    });
  });

  // Health check endpoints for deployment probes (Cloud Run / load balancers)
  app.get(['/health', '/api/health', '/healthz'], (req, res) => {
    res.status(200).send('OK');
  });

  // Online students presence & live CCTV telemetry tracking
  interface LiveStudentSession {
    studentId: string;
    studentName: string;
    grade?: string;
    currentSection?: string;
    currentSubject?: string;
    currentAction?: string;
    deviceType?: string;
    lastSeen: number;
    lastSeenFormatted?: string;
    cameraCode?: string;
    isSuspended?: boolean;
    suspensionExpiresAt?: number;
    suspensionReason?: string;
    snapshotTheme?: 'home' | 'portal' | 'summary' | 'game' | 'login' | 'download' | 'materials';
    activityCount?: number;
    recentActivities?: StudentActivityLog[];
  }

  interface StudentSuspension {
    studentId: string;
    studentName: string;
    kickedAt: number;
    durationMinutes: number; // 0 = permanent until manager unlocks
    expiresAt: number; // 0 = permanent until manager unlocks
    reason?: string;
    kickedBy: string;
  }

  interface StudentActivityLog {
    id: string;
    studentId: string;
    studentName: string;
    action: string;
    section: string;
    subject?: string;
    timestamp: number;
    timeFormatted: string;
    deviceType?: string;
    type?: 'enter' | 'navigate' | 'view_summary' | 'download_file' | 'game' | 'exit' | 'kicked';
  }

  const liveSessionsMap = new Map<string, LiveStudentSession>();
  const studentSuspensionsMap = new Map<string, StudentSuspension>();
  const studentActivityLogs: StudentActivityLog[] = [];

  // Heartbeat endpoint for active students with live CCTV telemetry
  app.post('/api/presence/heartbeat', (req, res) => {
    const { studentId, studentName, grade, currentSection, currentSubject, currentAction, deviceType, snapshotTheme } = req.body || {};
    if (studentId && typeof studentId === 'string') {
      const existing = liveSessionsMap.get(studentId);
      let cameraCode = existing?.cameraCode;
      if (!cameraCode) {
        const count = liveSessionsMap.size + 1;
        cameraCode = `CAM-${count < 10 ? '0' + count : count}`;
      }

      // Check suspension expiration
      const suspension = studentSuspensionsMap.get(studentId);
      let isSuspended = false;
      let suspensionExpiresAt = 0;
      let suspensionReason = '';
      if (suspension) {
        if (suspension.expiresAt > 0 && Date.now() > suspension.expiresAt) {
          studentSuspensionsMap.delete(studentId);
        } else {
          isSuspended = true;
          suspensionExpiresAt = suspension.expiresAt;
          suspensionReason = suspension.reason || 'بأمر من إدارة المدرسة';
        }
      }

      // Log activity if action or section changed
      if (currentAction && existing && existing.currentAction !== currentAction) {
        const logItem: StudentActivityLog = {
          id: `log-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          studentId,
          studentName: studentName || existing.studentName,
          action: currentAction,
          section: currentSection || existing.currentSection || 'الصفحة الرئيسية',
          subject: currentSubject || existing.currentSubject,
          timestamp: Date.now(),
          timeFormatted: new Date().toLocaleTimeString('ar-SA', { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: true, timeZone: 'Asia/Riyadh' }),
          deviceType: deviceType || existing.deviceType,
          type: currentAction.includes('تنزيل') ? 'download_file' : currentAction.includes('ملخص') ? 'view_summary' : 'navigate',
        };
        studentActivityLogs.push(logItem);
        if (studentActivityLogs.length > 300) studentActivityLogs.shift();
      } else if (!existing) {
        // Initial entry log
        studentActivityLogs.push({
          id: `log-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          studentId,
          studentName: studentName || 'طالب جديد',
          action: 'دخل إلى المنصة المدرسية',
          section: currentSection || 'الصفحة الرئيسية',
          subject: currentSubject,
          timestamp: Date.now(),
          timeFormatted: new Date().toLocaleTimeString('ar-SA', { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: true, timeZone: 'Asia/Riyadh' }),
          deviceType,
          type: 'enter',
        });
      }

      const recentStudentLogs = studentActivityLogs
        .filter(l => l.studentId === studentId)
        .slice(-8)
        .reverse();

      const now = Date.now();
      const lastSeenFormatted = new Date(now).toLocaleString('ar-SA', {
        weekday: 'long',
        year: 'numeric',
        month: 'long',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hour12: true,
        timeZone: 'Asia/Riyadh',
      });

      // Update student persistent lastSeen if registered
      if (Array.isArray(db.students)) {
        const sIdx = db.students.findIndex(
          (s) => s.id === studentId || (studentName && s.fullName.toLowerCase() === studentName.toLowerCase())
        );
        if (sIdx !== -1) {
          db.students[sIdx].lastSeenTimestamp = now;
          db.students[sIdx].lastSeenFormatted = lastSeenFormatted;
        }
      }

      liveSessionsMap.set(studentId, {
        studentId,
        studentName: studentName || existing?.studentName || 'طالب متصل',
        grade: grade || existing?.grade || 'ثاني متوسط',
        currentSection: currentSection || existing?.currentSection || 'الصفحة الرئيسية',
        currentSubject: currentSubject || existing?.currentSubject || 'عام',
        currentAction: currentAction || existing?.currentAction || 'تصفح المنصة',
        deviceType: deviceType || existing?.deviceType || 'جوال (Android/iOS)',
        lastSeen: now,
        lastSeenFormatted,
        cameraCode,
        isSuspended,
        suspensionExpiresAt,
        suspensionReason,
        snapshotTheme: snapshotTheme || 'home',
        activityCount: recentStudentLogs.length,
        recentActivities: recentStudentLogs,
      });

      return res.json({
        success: true,
        timestamp: Date.now(),
        isSuspended,
        suspension: isSuspended ? suspension : null,
      });
    }
    res.json({ success: true, timestamp: Date.now() });
  });

  // Kick / Suspend student endpoint
  app.post('/api/presence/kick', (req, res) => {
    const { studentId, studentName, durationMinutes = 5, reason = 'بأمر من إدارة المدرسة لمتابعة النشاط' } = req.body || {};
    if (!studentId) return res.status(400).json({ error: 'Missing studentId' });

    const duration = Number(durationMinutes) || 0;
    const kickedAt = Date.now();
    const expiresAt = duration > 0 ? kickedAt + duration * 60 * 1000 : 0;

    const suspension: StudentSuspension = {
      studentId,
      studentName: studentName || 'طالب مسجل',
      kickedAt,
      durationMinutes: duration,
      expiresAt,
      reason,
      kickedBy: 'إدارة المدرسة',
    };

    studentSuspensionsMap.set(studentId, suspension);

    // Update active session if present
    const existing = liveSessionsMap.get(studentId);
    if (existing) {
      existing.isSuspended = true;
      existing.suspensionExpiresAt = expiresAt;
      existing.suspensionReason = reason;
    }

    // Log kick activity
    studentActivityLogs.push({
      id: `log-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      studentId,
      studentName: suspension.studentName,
      action: `قام المدير بإخراج الطالب مؤقتاً ${duration > 0 ? `لمدة (${duration} دقيقة)` : 'حتى يقوم المدير بفتح الموقع له يدوياً'}`,
      section: 'إجراء أمني - إخراج الطالب',
      timestamp: Date.now(),
      timeFormatted: new Date().toLocaleTimeString('ar-SA', { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: true, timeZone: 'Asia/Riyadh' }),
      type: 'kicked',
    });

    res.json({ success: true, suspension });
  });

  // Unkick / Reopen platform for student
  app.post('/api/presence/unkick', (req, res) => {
    const { studentId } = req.body || {};
    if (studentId) {
      const prev = studentSuspensionsMap.get(studentId);
      studentSuspensionsMap.delete(studentId);

      const existing = liveSessionsMap.get(studentId);
      if (existing) {
        existing.isSuspended = false;
        existing.suspensionExpiresAt = 0;
      }

      studentActivityLogs.push({
        id: `log-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        studentId,
        studentName: prev?.studentName || 'طالب مسجل',
        action: 'قام المدير بفك الحظر وإعادة فتح الموقع للطالب فوراً',
        section: 'إجراء أمني - فك الإيقاف',
        timestamp: Date.now(),
        timeFormatted: new Date().toLocaleTimeString('ar-SA', { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: true, timeZone: 'Asia/Riyadh' }),
        type: 'enter',
      });
    }
    res.json({ success: true });
  });

  // Get student activity logs
  app.get('/api/presence/logs', (req, res) => {
    const { studentId } = req.query;
    const logs = studentId && typeof studentId === 'string'
      ? studentActivityLogs.filter(l => l.studentId === studentId)
      : studentActivityLogs;
    res.json({ logs: logs.slice(-150).reverse() });
  });

  // Explicit logout / offline endpoint
  app.post('/api/presence/offline', (req, res) => {
    let rawBody = req.body;
    if (typeof rawBody === 'string') {
      try { rawBody = JSON.parse(rawBody); } catch (_) {}
    }
    const { studentId } = rawBody || {};
    if (studentId && typeof studentId === 'string') {
      const existing = liveSessionsMap.get(studentId);
      const studentName = existing?.studentName;

      studentActivityLogs.push({
        id: `log-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        studentId,
        studentName: studentName || 'طالب',
        action: 'خرج من المنصة المدرسية',
        section: 'الصفحة الرئيسية',
        timestamp: Date.now(),
        timeFormatted: new Date().toLocaleTimeString('ar-SA', { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: true, timeZone: 'Asia/Riyadh' }),
        type: 'exit',
      });

      liveSessionsMap.delete(studentId);

      // Clean up any other device keys with the same student name
      if (studentName) {
        for (const [sKey, sVal] of liveSessionsMap.entries()) {
          if (sVal.studentName && sVal.studentName.trim().toLowerCase() === studentName.trim().toLowerCase()) {
            liveSessionsMap.delete(sKey);
          }
        }
      }
    }
    res.json({ success: true });
  });

  // Dedicated CCTV live camera feeds endpoint
  app.get('/api/presence/cameras', (req, res) => {
    const now = Date.now();
    const activeThreshold = 8000;
    const activeFeeds: LiveStudentSession[] = [];
    liveSessionsMap.forEach((session, id) => {
      // Check suspension expiry
      const susp = studentSuspensionsMap.get(id);
      if (susp && susp.expiresAt > 0 && now > susp.expiresAt) {
        studentSuspensionsMap.delete(id);
        session.isSuspended = false;
      }
      if (now - session.lastSeen <= activeThreshold) {
        activeFeeds.push(session);
      }
    });
    res.json({
      cameras: activeFeeds,
      suspensions: Array.from(studentSuspensionsMap.values()),
      totalActive: activeFeeds.length,
      timestamp: now,
    });
  });

  // --- API ROUTES ---

  // 1. Full state sync endpoint (used by all devices to sync on load and poll)
  app.get('/api/sync', (req, res) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Expires', '0');
    const now = Date.now();
    // Student is considered online only if heartbeat was received within the last 8 seconds
    const activeThreshold = 8000;
    const onlineStudentIds: string[] = [];
    const onlineSessions: LiveStudentSession[] = [];

    liveSessionsMap.forEach((session, id) => {
      if (now - session.lastSeen <= activeThreshold) {
        onlineStudentIds.push(id);
        onlineSessions.push(session);
      } else if (now - session.lastSeen > 20000) {
        // cleanup stale records after 20 seconds
        liveSessionsMap.delete(id);
      }
    });

    // Provide lean summaries over /api/sync so payload is tiny fast (< 30ms),
    // never includes deleted tombstones, and never exceeds mobile phone localStorage quotas
    const deletedSummarySet = new Set<string>(db.deletedSummaryIds || []);
    const leanSummaries = (db.summaries || [])
      .filter((s: any) => s && s.id && !deletedSummarySet.has(s.id))
      .map((s: any) => {
        const { attachmentData, ...rest } = s;
        return rest;
      });

    const deletedStudentIds = db.deletedStudentIds || [];
    const activeStudents = (db.students || []).filter(
      (s: any) => s && s.id && !deletedStudentIds.includes(s.id)
    );

    const deletedQuizIds = new Set<string>(db.deletedSelfQuizIds || []);
    const publicQuizzes = (db.selfQuizzes || [])
      .filter((qz: any) => qz && qz.id && !deletedQuizIds.has(qz.id) && qz.isPublished !== false)
      .map((qz: any) => ({
        ...qz,
        questions: (Array.isArray(qz.questions) ? qz.questions : []).map((q: any) => {
          const { correctAnswer: _hidden, ...restQ } = q;
          return restQ;
        }),
      }));

    res.json({
      config: db.config,
      students: activeStudents,
      summaries: leanSummaries,
      selfQuizzes: publicQuizzes,
      deletedSummaryIds: db.deletedSummaryIds || [],
      deletedStudentIds: db.deletedStudentIds || [],
      deletedSelfQuizIds: db.deletedSelfQuizIds || [],
      onlineStudentIds,
      onlineSessions,
      suspensions: Array.from(studentSuspensionsMap.values()),
      version: db.version,
      lastUpdated: db.lastUpdated,
      lastUpdatedTimestamp: db.lastUpdatedTimestamp,
      isManagerConfigured: db.isManagerConfigured,
    });
  });

  // 2. Rehydration endpoint: Safe merge that preserves existing server config, students, summaries, and self-quizzes
  app.post('/api/rehydrate', (req, res) => {
    const {
      config,
      students,
      summaries,
      selfQuizzes,
      deletedSummaryIds,
      deletedStudentIds,
      deletedSelfQuizIds,
      lastUpdatedTimestamp,
    } = req.body || {};
    const clientTimestamp = typeof lastUpdatedTimestamp === 'number' ? lastUpdatedTimestamp : 0;
    let changed = false;

    console.log('Processing rehydration request...');
    // NEVER overwrite already configured server config from client rehydration
    if (
      config &&
      typeof config === 'object' &&
      !db.isManagerConfigured &&
      config.isManagerConfigured === true &&
      clientTimestamp > (db.lastUpdatedTimestamp || 0)
    ) {
      const { serverVersion: _sv, ...cleanIncoming } = config;
      const nextStudentCode =
        typeof cleanIncoming.studentSchoolCode === 'string' && cleanIncoming.studentSchoolCode.trim()
          ? cleanIncoming.studentSchoolCode.trim()
          : db.config.studentSchoolCode;
      const nextManagerCode =
        typeof cleanIncoming.managerSchoolCode === 'string' && cleanIncoming.managerSchoolCode.trim()
          ? cleanIncoming.managerSchoolCode.trim()
          : db.config.managerSchoolCode;
      const nextLoginMode =
        cleanIncoming.studentLoginMode === 'code_only' || cleanIncoming.studentLoginMode === 'full_credentials'
          ? cleanIncoming.studentLoginMode
          : db.config.studentLoginMode;

      db.config = {
        ...DEFAULT_CONFIG,
        ...cleanIncoming,
        studentSchoolCode: nextStudentCode,
        managerSchoolCode: nextManagerCode,
        studentLoginMode: nextLoginMode,
        isGamesTabEnabled: Boolean(cleanIncoming.isGamesTabEnabled),
        isLatestSpotlightEnabled: Boolean(cleanIncoming.isLatestSpotlightEnabled),
        isExplanationsEnabled: cleanIncoming.isExplanationsEnabled !== undefined ? Boolean(cleanIncoming.isExplanationsEnabled) : true,
        isManagerConfigured: true,
      };
      db.isManagerConfigured = true;
      changed = true;
    }

    if (Array.isArray(deletedStudentIds) && deletedStudentIds.length > 0) {
      const deletedStudentSet = new Set(db.deletedStudentIds || []);
      const prevSize = deletedStudentSet.size;
      deletedStudentIds.forEach((id: string) => deletedStudentSet.add(id));
      if (deletedStudentSet.size !== prevSize) {
        db.deletedStudentIds = Array.from(deletedStudentSet);
        changed = true;
      }
    }

    const activeDeletedStudents = new Set(db.deletedStudentIds || []);

    // NEVER blindly overwrite existing students! Merge missing ones while strictly excluding deleted students:
    if (Array.isArray(students) && students.length > 0) {
      const existingMap = new Map<string, any>();
      db.students.forEach((s) => {
        if (s && s.id && !activeDeletedStudents.has(s.id)) existingMap.set(s.id, s);
      });
      students.forEach((s) => {
        if (s && s.id && !activeDeletedStudents.has(s.id) && !existingMap.has(s.id)) {
          existingMap.set(s.id, {
            ...s,
            fullName: typeof s.fullName === 'string' ? s.fullName.trim() : s.fullName,
            username: typeof s.username === 'string' ? s.username.trim() : s.username,
            password: typeof s.password === 'string' ? s.password.trim() : s.password,
          });
          changed = true;
        }
      });
      if (changed) {
        db.students = Array.from(existingMap.values());
      }
    }

    if (Array.isArray(deletedSummaryIds) && deletedSummaryIds.length > 0) {
      const deletedSet = new Set(db.deletedSummaryIds || []);
      const prevSize = deletedSet.size;
      deletedSummaryIds.forEach((id: string) => deletedSet.add(id));
      if (deletedSet.size !== prevSize) {
        db.deletedSummaryIds = Array.from(deletedSet);
        changed = true;
      }
    }

    if (Array.isArray(summaries) && summaries.length > 0) {
      const deletedSet = new Set(db.deletedSummaryIds || []);
      const existingMap = new Map<string, any>();
      db.summaries.forEach((s) => {
        if (s && s.id && !deletedSet.has(s.id)) existingMap.set(s.id, s);
      });
      let summaryChanged = false;
      for (const s of summaries) {
        if (s && s.id && !deletedSet.has(s.id) && !existingMap.has(s.id)) {
          const merged = { ...s };
          existingMap.set(s.id, merged);
          summaryChanged = true;

          // Rehydrate files into cache and disk immediately
          const raw = merged.attachmentData || (merged.attachmentUrl?.startsWith('data:') ? merged.attachmentUrl : null);
          if (raw && raw.startsWith('data:')) {
            try {
              const parts = raw.split(',');
              const mime = parts[0].match(/:(.*?);/)?.[1] || (merged.attachmentType === 'image' ? 'image/png' : 'application/pdf');
              const buffer = Buffer.from(parts[1], 'base64');
              if (merged.attachmentUrl && merged.attachmentUrl.startsWith('/uploads/')) {
                registerFileInCacheAndDisk(merged.attachmentUrl, mime, buffer);
              }
            } catch (_) {}
          }
        }
      }
      if (summaryChanged) {
        db.summaries = Array.from(existingMap.values());
        changed = true;
      }
    }

    if (Array.isArray(deletedSelfQuizIds) && deletedSelfQuizIds.length > 0) {
      const delQuizSet = new Set(db.deletedSelfQuizIds || []);
      const prevSize = delQuizSet.size;
      deletedSelfQuizIds.forEach((id: string) => delQuizSet.add(id));
      if (delQuizSet.size !== prevSize) {
        db.deletedSelfQuizIds = Array.from(delQuizSet);
        changed = true;
      }
    }

    if (Array.isArray(selfQuizzes) && selfQuizzes.length > 0) {
      const delQuizSet = new Set(db.deletedSelfQuizIds || []);
      if (!Array.isArray(db.selfQuizzes)) db.selfQuizzes = [];
      const existingQuizMap = new Map<string, any>();
      db.selfQuizzes.forEach((qz: any) => {
        if (qz && qz.id && !delQuizSet.has(qz.id)) existingQuizMap.set(qz.id, qz);
      });
      let quizChanged = false;
      for (const qz of selfQuizzes) {
        if (qz && qz.id && !delQuizSet.has(qz.id) && !existingQuizMap.has(qz.id)) {
          const qs = Array.isArray(qz.questions) ? qz.questions : [];
          // Only rehydrate full quiz objects that retain valid questions
          if (qs.length > 0) {
            existingQuizMap.set(qz.id, qz);
            quizChanged = true;
          }
        }
      }
      if (quizChanged) {
        db.selfQuizzes = Array.from(existingQuizMap.values());
        changed = true;
      }
    }

    if (changed) {
      db.isManagerConfigured = true;
      db.lastUpdatedTimestamp = Math.max(clientTimestamp, (db.lastUpdatedTimestamp || 0) + 1, Date.now());
      saveDatabase();
      broadcastSyncUpdate('rehydrate');
    }
    return res.json({ success: true, message: 'Server synced successfully', version: db.version, changed });
  });

  // 3. Config endpoints
  app.get('/api/config', (req, res) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
    res.json({
      ...DEFAULT_CONFIG,
      ...db.config,
      isManagerConfigured: db.isManagerConfigured,
      lastUpdatedTimestamp: db.lastUpdatedTimestamp,
      serverVersion: db.version,
    });
  });

  app.post('/api/config', (req, res) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Expires', '0');
    const { serverVersion: _sv, ...incoming } = (req.body || {}) as Record<string, any>;
    const timestamp = Math.max(incoming.lastUpdatedTimestamp || 0, (db.lastUpdatedTimestamp || 0) + 1, Date.now());
    const nextStudentCode =
      typeof incoming.studentSchoolCode === 'string' && incoming.studentSchoolCode.trim()
        ? incoming.studentSchoolCode.trim()
        : db.config.studentSchoolCode;
    const nextManagerCode =
      typeof incoming.managerSchoolCode === 'string' && incoming.managerSchoolCode.trim()
        ? incoming.managerSchoolCode.trim()
        : db.config.managerSchoolCode;
    const nextLoginMode =
      incoming.studentLoginMode === 'code_only' || incoming.studentLoginMode === 'full_credentials'
        ? incoming.studentLoginMode
        : (db.config.studentLoginMode || 'full_credentials');
    const nextConfigRevision = (typeof (db.config as any).configRevision === 'number' ? (db.config as any).configRevision : 0) + 1;

    db.config = {
      ...DEFAULT_CONFIG,
      ...db.config,
      ...incoming,
      studentSchoolCode: nextStudentCode,
      managerSchoolCode: nextManagerCode,
      studentLoginMode: nextLoginMode,
      configRevision: nextConfigRevision,
      isGamesTabEnabled: incoming.isGamesTabEnabled !== undefined ? Boolean(incoming.isGamesTabEnabled) : Boolean(db.config.isGamesTabEnabled),
      isLatestSpotlightEnabled: incoming.isLatestSpotlightEnabled !== undefined ? Boolean(incoming.isLatestSpotlightEnabled) : Boolean(db.config.isLatestSpotlightEnabled),
      defaultGrade: incoming.defaultGrade || db.config.defaultGrade || 'ثاني متوسط',
      requireStudentInfoOnDownload: incoming.requireStudentInfoOnDownload !== undefined ? Boolean(incoming.requireStudentInfoOnDownload) : Boolean(db.config.requireStudentInfoOnDownload ?? true),
      downloadStampPlacement: incoming.downloadStampPlacement || db.config.downloadStampPlacement || 'header',
      defaultTeacherName: incoming.defaultTeacherName || db.config.defaultTeacherName || 'صهيب القحطاني',
      isLiveMonitoringEnabled: incoming.isLiveMonitoringEnabled !== undefined ? Boolean(incoming.isLiveMonitoringEnabled) : Boolean(db.config.isLiveMonitoringEnabled ?? true),
      isExplanationsEnabled: incoming.isExplanationsEnabled !== undefined ? Boolean(incoming.isExplanationsEnabled) : Boolean(db.config.isExplanationsEnabled ?? true),
      isManagerConfigured: true,
      lastUpdatedTimestamp: timestamp,
    };
    db.isManagerConfigured = true;
    db.lastUpdatedTimestamp = timestamp;
    saveDatabase();
    broadcastSyncUpdate('config');
    res.json({ success: true, config: db.config, version: db.version });
  });

  // 4. Students endpoints
  app.get('/api/students', (req, res) => {
    res.json(db.students);
  });

  app.post('/api/students', (req, res) => {
    const studentData = req.body;
    if (!studentData || !studentData.fullName) {
      return res.status(400).json({ error: 'بيانات الطالب غير مكتملة' });
    }

    const cleanStudentData = {
      ...studentData,
      fullName: typeof studentData.fullName === 'string' ? studentData.fullName.trim() : studentData.fullName,
      username: typeof studentData.username === 'string' ? studentData.username.trim() : studentData.username,
      password: typeof studentData.password === 'string' ? studentData.password.trim() : studentData.password,
    };

    const newStudent = {
      ...cleanStudentData,
      id: cleanStudentData.id || 'std-' + Date.now() + '-' + Math.random().toString(36).substring(2, 6),
      registeredAt: cleanStudentData.registeredAt || new Date().toLocaleDateString('ar-SA'),
    };

    // Ensure this student ID is NOT marked as deleted
    if (Array.isArray(db.deletedStudentIds)) {
      db.deletedStudentIds = db.deletedStudentIds.filter((id) => id !== newStudent.id);
    }

    // Merge or insert without duplicates
    const existingIndex = db.students.findIndex(
      (s) => s.id === newStudent.id || (s.username && newStudent.username && s.username.trim().toLowerCase() === newStudent.username.trim().toLowerCase())
    );
    if (existingIndex !== -1) {
      db.students[existingIndex] = { ...db.students[existingIndex], ...newStudent };
    } else {
      db.students.unshift(newStudent);
    }

    saveDatabase();
    broadcastSyncUpdate('students');
    res.json({ success: true, student: existingIndex !== -1 ? db.students[existingIndex] : newStudent, version: db.version });
  });

  app.put('/api/students/:id', (req, res) => {
    const { id } = req.params;
    const incoming = req.body || {};
    const cleanPatch = {
      ...incoming,
      ...(typeof incoming.fullName === 'string' ? { fullName: incoming.fullName.trim() } : {}),
      ...(typeof incoming.username === 'string' ? { username: incoming.username.trim() } : {}),
      ...(typeof incoming.password === 'string' ? { password: incoming.password.trim() } : {}),
    };

    let idx = db.students.findIndex((s) => s.id === id);
    if (idx === -1 && cleanPatch.username) {
      idx = db.students.findIndex(
        (s) => s.username && s.username.trim().toLowerCase() === String(cleanPatch.username).toLowerCase()
      );
    }

    if (idx !== -1) {
      db.students[idx] = { ...db.students[idx], ...cleanPatch };
      saveDatabase();
      broadcastSyncUpdate('students');
      return res.json({ success: true, student: db.students[idx], version: db.version });
    }

    // Safe upsert fallback if student exists locally on client after a fresh restart
    if (!(db.deletedStudentIds || []).includes(id) && cleanPatch.fullName && cleanPatch.username) {
      const restoredStudent = {
        ...cleanPatch,
        id,
        registeredAt: cleanPatch.registeredAt || new Date().toLocaleDateString('ar-SA'),
      };
      db.students.unshift(restoredStudent);
      saveDatabase();
      broadcastSyncUpdate('students');
      return res.json({ success: true, student: restoredStudent, version: db.version });
    }

    return res.status(404).json({ error: 'Student not found' });
  });

  app.delete('/api/students/:id', (req, res) => {
    const { id } = req.params;
    if (!db.deletedStudentIds) db.deletedStudentIds = [];
    if (!db.deletedStudentIds.includes(id)) {
      db.deletedStudentIds.push(id);
    }
    db.students = db.students.filter((s) => s.id !== id);
    saveDatabase();
    broadcastSyncUpdate('students');
    res.json({ success: true, version: db.version, deletedStudentIds: db.deletedStudentIds });
  });

  // 4.5. Dedicated Backup & Restore endpoints (نسخة احتياطية للبرنامج)
  app.get('/api/backup/export', (req, res) => {
    const backupData = {
      platform: 'Al-Basheer Educational Platform',
      version: db.version,
      exportedAt: new Date().toISOString(),
      exportedAtArabic: new Date().toLocaleDateString('ar-SA', { dateStyle: 'full' }),
      config: db.config,
      studentsCount: db.students.length,
      students: db.students,
      summariesCount: db.summaries.length,
      summaries: db.summaries,
      examBanks: Array.isArray(db.examBanks) ? db.examBanks : [],
      selfQuizzes: Array.isArray(db.selfQuizzes) ? db.selfQuizzes : [],
      selfQuizAttempts: Array.isArray(db.selfQuizAttempts) ? db.selfQuizAttempts : [],
      deletedSummaryIds: db.deletedSummaryIds || [],
      deletedStudentIds: db.deletedStudentIds || [],
      deletedExamBankIds: db.deletedExamBankIds || [],
      deletedExamQuestionIds: db.deletedExamQuestionIds || [],
      deletedSelfQuizIds: db.deletedSelfQuizIds || [],
      deletedSelfQuizAttemptIds: db.deletedSelfQuizAttemptIds || [],
    };

    res.setHeader('Content-Type', 'application/json');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="al_basheer_backup_${Date.now()}.json"`
    );
    res.send(JSON.stringify(backupData, null, 2));
  });

  app.post('/api/backup/restore', (req, res) => {
    try {
      const backup = req.body;
      if (!backup || typeof backup !== 'object') {
        return res.status(400).json({ error: 'ملف النسخة الاحتياطية غير صالح' });
      }

      if (backup.config && typeof backup.config === 'object') {
        db.config = { ...DEFAULT_CONFIG, ...backup.config, isManagerConfigured: true };
      }

      if (Array.isArray(backup.students)) {
        db.students = backup.students;
      }

      if (Array.isArray(backup.summaries)) {
        db.summaries = backup.summaries;
      }

      if (Array.isArray(backup.deletedSummaryIds)) {
        db.deletedSummaryIds = backup.deletedSummaryIds;
      }

      if (Array.isArray(backup.deletedStudentIds)) {
        db.deletedStudentIds = backup.deletedStudentIds;
      }

      if (Array.isArray(backup.deletedExamBankIds)) {
        db.deletedExamBankIds = backup.deletedExamBankIds;
      }

      if (Array.isArray(backup.deletedExamQuestionIds)) {
        db.deletedExamQuestionIds = backup.deletedExamQuestionIds;
      }

      if (Array.isArray(backup.deletedSelfQuizIds)) {
        db.deletedSelfQuizIds = backup.deletedSelfQuizIds;
      }

      if (Array.isArray(backup.deletedSelfQuizAttemptIds)) {
        db.deletedSelfQuizAttemptIds = backup.deletedSelfQuizAttemptIds;
      }

      if (Array.isArray(backup.selfQuizzes)) {
        const delQ = new Set<string>(db.deletedSelfQuizIds || []);
        db.selfQuizzes = backup.selfQuizzes.filter((qz: any) => qz && qz.id && !delQ.has(qz.id));
      }

      if (Array.isArray(backup.selfQuizAttempts)) {
        const delAt = new Set<string>(db.deletedSelfQuizAttemptIds || []);
        db.selfQuizAttempts = backup.selfQuizAttempts.filter((at: any) => at && at.id && !delAt.has(at.id));
      }

      if (Array.isArray(backup.examBanks)) {
        const delBankSet = new Set<string>(db.deletedExamBankIds || []);
        const delQSet = new Set<string>(db.deletedExamQuestionIds || []);
        db.examBanks = backup.examBanks
          .filter((b: any) => b && b.id && !delBankSet.has(b.id))
          .map((b: any) => ({
            ...b,
            questions: (Array.isArray(b.questions) ? b.questions : []).filter(
              (q: any) => q && q.id && !delQSet.has(q.id)
            ),
          }));
      }

      db.isManagerConfigured = true;
      saveDatabase();
      broadcastSyncUpdate('restore');

      res.json({
        success: true,
        message: 'تمت استعادة النسخة الاحتياطية بنجاح!',
        studentsCount: db.students.length,
        summariesCount: db.summaries.length,
        config: db.config,
        version: db.version,
      });
    } catch (err: any) {
      console.error('Error restoring backup:', err);
      res.status(500).json({ error: 'فشل استعادة النسخة الاحتياطية: ' + err.message });
    }
  });

  // 5. Summaries endpoints
  app.get('/api/summaries', (req, res) => {
    const deletedSet = new Set<string>(db.deletedSummaryIds || []);
    const active = (db.summaries || []).filter((s: any) => s && s.id && !deletedSet.has(s.id));
    res.json(active);
  });

  app.post('/api/summaries', (req, res) => {
    const summaryData = req.body;
    if (!summaryData || typeof summaryData !== 'object') {
      return res.status(400).json({ error: 'No data provided' });
    }

    const id = summaryData.id || 'sum-' + Date.now() + '-' + Math.random().toString(36).substring(2, 6);

    // CRITICAL: Never allow a previously deleted summary ID to resurrect via stale POST!
    if (Array.isArray(db.deletedSummaryIds) && db.deletedSummaryIds.includes(id)) {
      return res.status(410).json({ success: false, deleted: true, version: db.version, error: 'Summary was permanently deleted' });
    }

    // Auto-extract and persist any inline base64 attachments to ensure they are served as real files
    const rawAttachmentData =
      summaryData.attachmentData ||
      (summaryData.attachmentUrl && String(summaryData.attachmentUrl).startsWith('data:') ? summaryData.attachmentUrl : null);
    if (rawAttachmentData && String(rawAttachmentData).startsWith('data:')) {
      try {
        const parts = String(rawAttachmentData).split(',');
        const mime =
          parts[0].match(/:(.*?);/)?.[1] ||
          (summaryData.attachmentType === 'image' ? 'image/png' : 'application/pdf');
        const buffer = Buffer.from(parts[1], 'base64');
        if (summaryData.attachmentUrl && String(summaryData.attachmentUrl).startsWith('/uploads/')) {
          registerFileInCacheAndDisk(summaryData.attachmentUrl, mime, buffer);
        } else {
          const fileName =
            summaryData.attachmentName ||
            `${summaryData.title || 'file'}.${mime.includes('pdf') ? 'pdf' : mime.includes('png') ? 'png' : 'jpg'}`;
          const savedUrl = persistUploadedFile(fileName, mime, buffer);
          summaryData.attachmentUrl = savedUrl;
          console.log(`Auto-persisted base64 summary attachment for "${summaryData.title}" -> ${savedUrl}`);
        }
        summaryData.attachmentData = rawAttachmentData; // Keep base64 in database.json so files survive container restarts!
      } catch (err) {
        console.warn('Could not auto-persist base64 summary attachment:', err);
      }
    }

    // 1. Check if an item with this exact ID already exists -> update cleanly
    const existingIndex = db.summaries.findIndex((s) => s && s.id === id);
    if (existingIndex !== -1) {
      db.summaries[existingIndex] = { ...db.summaries[existingIndex], ...summaryData, id };
      saveDatabase();
      broadcastSyncUpdate('summaries');
      const { attachmentData: _ad, ...lean } = db.summaries[existingIndex];
      return res.json({ success: true, summary: lean, version: db.version });
    }

    // 2. Check if an exact duplicate submission (double-tap of same title, subject, grade, category, attachment, and text) already exists
    const incomingUrl = String(summaryData.attachmentUrl || '').trim();
    const duplicateIndex = db.summaries.findIndex((s) => {
      if (!s) return false;
      const existingUrl = String(s.attachmentUrl || '').trim();
      if (incomingUrl && existingUrl && incomingUrl !== existingUrl) {
        return false;
      }
      return (
        (s.title || '').trim() === (summaryData.title || '').trim() &&
        (s.subject || '').trim() === (summaryData.subject || '').trim() &&
        (s.grade || '').trim() === (summaryData.grade || '').trim() &&
        (s.category || '').trim() === (summaryData.category || '').trim() &&
        (s.attachmentName || '').trim() === (summaryData.attachmentName || '').trim() &&
        (s.summaryText || '').trim().slice(0, 80) === (summaryData.summaryText || '').trim().slice(0, 80)
      );
    });
    if (duplicateIndex !== -1) {
      console.log(`Prevented duplicate double-tap summary in /api/summaries: "${summaryData.title}"`);
      db.summaries[duplicateIndex] = { ...db.summaries[duplicateIndex], ...summaryData, id: db.summaries[duplicateIndex].id };
      saveDatabase();
      broadcastSyncUpdate('summaries');
      const { attachmentData: _ad, ...lean } = db.summaries[duplicateIndex];
      return res.json({ success: true, summary: lean, version: db.version });
    }

    const newSummary = {
      ...summaryData,
      id,
      dateAdded: summaryData.dateAdded || `${db.config.yearHijri} هـ / ${db.config.yearGregorian} م`,
    };
    db.summaries.unshift(newSummary);
    saveDatabase();
    broadcastSyncUpdate('summaries');
    const { attachmentData: _ad, ...leanNew } = newSummary;
    res.json({ success: true, summary: leanNew, version: db.version });
  });

  app.put('/api/summaries/:id', (req, res) => {
    const { id } = req.params;
    if (Array.isArray(db.deletedSummaryIds) && db.deletedSummaryIds.includes(id)) {
      return res.status(410).json({ success: false, deleted: true, version: db.version, error: 'Summary was permanently deleted' });
    }
    const idx = db.summaries.findIndex((s) => s && s.id === id);
    if (idx !== -1) {
      db.summaries[idx] = { ...db.summaries[idx], ...req.body, id };
      saveDatabase();
      broadcastSyncUpdate('summaries');
      const { attachmentData: _ad, ...lean } = db.summaries[idx];
      res.json({ success: true, summary: lean, version: db.version });
    } else {
      res.status(404).json({ error: 'Summary not found' });
    }
  });

  app.delete('/api/summaries/:id', (req, res) => {
    const { id } = req.params;
    if (!db.deletedSummaryIds) {
      db.deletedSummaryIds = [];
    }
    const deletedSet = new Set<string>(db.deletedSummaryIds);
    deletedSet.add(id);

    db.summaries = db.summaries.filter((s) => {
      if (!s) return false;
      if (s.id === id) {
        deletedSet.add(s.id);
        return false;
      }
      return true;
    });

    db.deletedSummaryIds = Array.from(deletedSet);
    saveDatabase();
    broadcastSyncUpdate('summaries');
    res.json({ success: true, version: db.version, deletedId: id, deletedSummaryIds: db.deletedSummaryIds });
  });

  // 6. Manager-only Free Flexible-Duration AI Video Script & Voiceover Generator (Server-side Gemini)
  app.post('/api/ai/generate-video', async (req, res) => {
    try {
      const apiKey = process.env.GEMINI_API_KEY;
      if (!apiKey) {
        return res.status(500).json({
          error: 'مفتاح خدمة الذكاء الاصطناعي غير مضبوط على الخادم (GEMINI_API_KEY).',
        });
      }

      const {
        topic,
        grade = db.config?.defaultGrade || 'ثاني متوسط',
        subject = 'العلوم',
        style = 'تعليمي احترافي',
        durationSeconds = 30,
        voiceName = 'Charon',
        includeVoiceover = true,
      } = req.body || {};

      if (!topic || typeof topic !== 'string' || topic.trim().length < 3) {
        return res.status(400).json({
          error: 'يرجى كتابة موضوع أو فكرة الفيديو (3 أحرف على الأقل).',
        });
      }

      const requestedTotalDuration = Math.max(15, Math.min(60, Math.round(Number(durationSeconds) || 30)));
      const sceneCount = requestedTotalDuration <= 20 ? 4 : requestedTotalDuration <= 35 ? 5 : 6;
      const baseSceneSec = Math.floor(requestedTotalDuration / sceneCount);
      const remainderSec = requestedTotalDuration % sceneCount;
      const sceneDurations = Array.from({ length: sceneCount }, (_, idx) =>
        baseSceneSec + (idx < remainderSec ? 1 : 0)
      );

      const safeVoiceName = ['Charon', 'Kore', 'Puck', 'Fenrir', 'Zephyr'].includes(voiceName)
        ? voiceName
        : 'Charon';

      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
      });

      const schoolName = db.config?.schoolName || 'مدرسة عبد الملك بن مروان';
      const platformTitle = db.config?.platformTitle || 'البشير التعليمي';

      const prompt = `أنت معلم خبير ومخرج فيديو تعليمي عربي محترف.
المطلوب: تصميم سيناريو فيديو تعليمي منظم ومرتب باللغة العربية الفصحى الواضحة مدته الإجمالية ${requestedTotalDuration} ثانية بالضبط، مقسمة إلى ${sceneCount} مشاهد تعليمية مترابطة (${sceneDurations.join(' + ')} ثوانٍ).

بيانات الفيديو:
- الموضوع المطلوب: "${topic.trim()}"
- الصف الدراسي: ${grade}
- المادة الدراسية: ${subject}
- أسلوب العرض: ${style}
- المدرسة والمنصة: ${schoolName} • ${platformTitle}

شروط التنظيم والوضوح:
1. أنشئ ${sceneCount} مشاهد بالضبط مرتبة بتسلسل تعليمي منطقي: (المقدمة والتشويق -> شرح المفهوم الأساسي -> أمثلة وتطبيقات -> الفائدة والاختبار السريع / الخلاصة).
2. اجعل عنوان كل مشهد مختصراً ومركّزاً (3 إلى 6 كلمات واضحة).
3. اجعل النقاط داخل كل مشهد (2 إلى 3 نقاط قصيرة ومرتبة لا تتجاوز 8 كلمات لكل نقطة) بحيث لا تتداخل أو تزدحم على الشاشة.
4. اكتب لكل مشهد نص شرح صوتي (narrationText) يشرح الفكرة بوضوح للمشاهد كأن معلماً يشرح الدرس بصوت هادئ ومفهوم، ويتناسب مع مدة المشهد (~${Math.max(4, baseSceneSec - 1)} ثوانٍ لكل مشهد).
5. اختر رمزاً بصرياً مناسباً من القائمة المحددة فقط لكل مشهد.`;

      const runScriptWithRetry = async () => {
        let lastErr: any;
        for (let attempt = 0; attempt < 3; attempt++) {
          try {
            return await ai.models.generateContent({
              model: 'gemini-4-hydrogen',
              contents: prompt,
              config: {
                responseMimeType: 'application/json',
                responseSchema: {
                  type: Type.OBJECT,
                  properties: {
                    videoTitle: {
                      type: Type.STRING,
                      description: 'عنوان رئيسي جذاب ومرتب للفيديو بالعربية لا يتجاوز 8 كلمات',
                    },
                    subtitle: {
                      type: Type.STRING,
                      description: 'وصف مختصر يظهر أسفل العنوان مثل المادة والصف',
                    },
                    scenes: {
                      type: Type.ARRAY,
                      description: `مصفوفة من ${sceneCount} مشاهد تعليمية مرتبة`,
                      items: {
                        type: Type.OBJECT,
                        properties: {
                          sceneNumber: { type: Type.INTEGER },
                          highlightBadge: {
                            type: Type.STRING,
                            description: 'شارة قصيرة للمشهد مثل: المقدمة، الشرح، مثال تطبيقي، الخلاصة',
                          },
                          heading: {
                            type: Type.STRING,
                            description: 'عنوان المشهد بالعربية من 3 إلى 6 كلمات',
                          },
                          bodyPoints: {
                            type: Type.ARRAY,
                            items: { type: Type.STRING },
                            description: 'نقطتان أو ثلاث نقاط مركزة ومرتبة بالعربية',
                          },
                          narrationText: {
                            type: Type.STRING,
                            description: 'شرح صوتي تعليمي واضح بالعربية يشرح مضمون المشهد للطلاب',
                          },
                          visualMotif: {
                            type: Type.STRING,
                            enum: ['sparkles', 'geometry', 'science', 'book', 'rocket', 'award'],
                          },
                        },
                        required: [
                          'sceneNumber',
                          'highlightBadge',
                          'heading',
                          'bodyPoints',
                          'narrationText',
                          'visualMotif',
                        ],
                      },
                    },
                  },
                  required: ['videoTitle', 'subtitle', 'scenes'],
                },
              },
            });
          } catch (attemptErr: any) {
            lastErr = attemptErr;
            const msg = String(attemptErr?.message || '');
            const isTransient = msg.includes('503') || msg.includes('UNAVAILABLE') || msg.includes('429');
            if (!isTransient || attempt === 2) break;
            await new Promise((r) => setTimeout(r, 1200 * (attempt + 1)));
          }
        }
        throw lastErr;
      };

      const scriptResponse = await runScriptWithRetry();

      const rawText = scriptResponse.text;
      if (!rawText) {
        return res.status(502).json({ error: 'لم يستجب نموذج الذكاء الاصطناعي بمحتوى صالح.' });
      }

      const plan = JSON.parse(rawText);
      const scenes = Array.isArray(plan.scenes) ? plan.scenes.slice(0, sceneCount) : [];
      if (scenes.length === 0) {
        return res.status(502).json({ error: 'تعذر توليد مشاهد الفيديو، يرجى المحاولة مرة أخرى.' });
      }

      while (scenes.length < sceneCount) {
        const last = scenes[scenes.length - 1];
        scenes.push({
          ...last,
          sceneNumber: scenes.length + 1,
          highlightBadge: 'الخلاصة',
        });
      }

      const normalizedScenes = scenes.map((sc: any, idx: number) => ({
        sceneNumber: idx + 1,
        durationSeconds: sceneDurations[idx],
        highlightBadge: String(sc.highlightBadge || `المشهد ${idx + 1}`),
        heading: String(sc.heading || plan.videoTitle || topic.trim()),
        bodyPoints: Array.isArray(sc.bodyPoints)
          ? sc.bodyPoints.slice(0, 3).map((p: any) => String(p))
          : [String(sc.narrationText || topic.trim())],
        narrationText: String(sc.narrationText || sc.heading || topic.trim()),
        visualMotif: ['sparkles', 'geometry', 'science', 'book', 'rocket', 'award'].includes(
          sc.visualMotif
        )
          ? sc.visualMotif
          : 'sparkles',
      }));

      // Generate continuous Arabic AI teacher voiceover explanation with multi-tier fallback
      let fullAudio: string | null = null;
      const sceneAudios: (string | null)[] = Array(sceneCount).fill(null);
      let voiceoverWarning: string | undefined;
      let lastTtsErrorMsg = '';

      const sanitizeForTts = (raw: string): string => {
        return raw
          .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/gu, ' ')
          .replace(/\.{2,}/g, '، ')
          .replace(/[•*#_~`<>|[\]{}]/g, ' ')
          .replace(/\s+/g, ' ')
          .trim();
      };

      const extractAudioFromResponse = (ttsRes: any): string | null => {
        const parts = ttsRes?.candidates?.[0]?.content?.parts;
        if (!Array.isArray(parts)) return null;
        for (const part of parts) {
          if (part?.inlineData?.data && typeof part.inlineData.data === 'string') {
            return part.inlineData.data;
          }
        }
        return null;
      };

      const parseWavPcmData = (wavBuf: Buffer): { sampleRate: number; channels: number; bitsPerSample: number; pcm: Buffer } | null => {
        if (wavBuf.length < 44 || wavBuf.toString('ascii', 0, 4) !== 'RIFF') {
          return null;
        }
        const channels = wavBuf.readUInt16LE(22) || 1;
        const sampleRate = wavBuf.readUInt32LE(24) || 24000;
        const bitsPerSample = wavBuf.readUInt16LE(34) || 16;
        let offset = 12;
        while (offset + 8 <= wavBuf.length) {
          const chunkId = wavBuf.toString('ascii', offset, offset + 4);
          const chunkSize = wavBuf.readUInt32LE(offset + 4);
          if (chunkId === 'data') {
            const start = offset + 8;
            const end = Math.min(wavBuf.length, start + chunkSize);
            return { sampleRate, channels, bitsPerSample, pcm: wavBuf.subarray(start, end) };
          }
          offset += 8 + chunkSize + (chunkSize % 2);
        }
        return { sampleRate, channels, bitsPerSample, pcm: wavBuf.subarray(44) };
      };

      const concatWavBuffers = (wavBuffers: Buffer[]): Buffer | null => {
        const parsedClips = wavBuffers.map(parseWavPcmData).filter(Boolean) as Array<{
          sampleRate: number;
          channels: number;
          bitsPerSample: number;
          pcm: Buffer;
        }>;
        if (parsedClips.length === 0) return null;
        const { sampleRate, channels, bitsPerSample } = parsedClips[0];
        const pauseSamples = Math.round(sampleRate * 0.28);
        const pauseBytes = pauseSamples * channels * (bitsPerSample / 8);
        const silenceGap = Buffer.alloc(pauseBytes);
        const segments: Buffer[] = [];
        parsedClips.forEach((clip, idx) => {
          segments.push(clip.pcm);
          if (idx < parsedClips.length - 1) segments.push(silenceGap);
        });
        const totalPcm = Buffer.concat(segments);
        const header = Buffer.alloc(44);
        header.write('RIFF', 0);
        header.writeUInt32LE(36 + totalPcm.length, 4);
        header.write('WAVE', 8);
        header.write('fmt ', 12);
        header.writeUInt32LE(16, 16);
        header.writeUInt16LE(1, 20);
        header.writeUInt16LE(channels, 22);
        header.writeUInt32LE(sampleRate, 24);
        header.writeUInt32LE(sampleRate * channels * (bitsPerSample / 8), 28);
        header.writeUInt16LE(channels * (bitsPerSample / 8), 32);
        header.writeUInt16LE(bitsPerSample, 34);
        header.write('data', 36);
        header.writeUInt32LE(totalPcm.length, 40);
        return Buffer.concat([header, totalPcm]);
      };

      const callSingleTts = async (
        model: 'gemini-3.8-flash-lite-tts' | 'gemini-3.8-flash-tts',
        textInput: string,
        withStyle: boolean
      ): Promise<string | null> => {
        const cleaned = sanitizeForTts(textInput);
        if (!cleaned) return null;
        const partPayload: any = withStyle
          ? {
              text: cleaned,
              speechMetadata: {
                style: 'Clear, warm, articulate Arabic teacher explaining a lesson smoothly',
              },
            }
          : { text: cleaned };

        const ttsRes = await ai.models.generateContent({
          model,
          contents: [
            {
              role: 'user',
              parts: [partPayload],
            },
          ],
          config: {
            responseModalities: ['AUDIO'],
            speechConfig: {
              voiceConfig: {
                prebuiltVoiceConfig: { voiceName: safeVoiceName },
              },
            },
          },
        });
        return extractAudioFromResponse(ttsRes);
      };

      if (includeVoiceover) {
        try {
          const cleanNarrations = normalizedScenes.map((sc: any) => sanitizeForTts(sc.narrationText || sc.heading));
          const fullNarrationScript = cleanNarrations.filter(Boolean).join('، ');

          const fullTtsStrategies: Array<{
            model: 'gemini-3.8-flash-lite-tts' | 'gemini-3.8-flash-tts';
            withStyle: boolean;
            delayMs: number;
          }> = [
            { model: 'gemini-3.8-flash-lite-tts', withStyle: true, delayMs: 0 },
            { model: 'gemini-3.8-flash-lite-tts', withStyle: false, delayMs: 600 },
            { model: 'gemini-3.8-flash-tts', withStyle: false, delayMs: 900 },
            { model: 'gemini-3.8-flash-lite-tts', withStyle: false, delayMs: 1400 },
          ];

          for (const strat of fullTtsStrategies) {
            if (strat.delayMs > 0) {
              await new Promise((r) => setTimeout(r, strat.delayMs));
            }
            try {
              const b64 = await callSingleTts(strat.model, fullNarrationScript, strat.withStyle);
              if (b64) {
                fullAudio = b64;
                break;
              }
            } catch (ttsAttemptErr: any) {
              lastTtsErrorMsg = String(ttsAttemptErr?.message || ttsAttemptErr);
              console.warn(`TTS strategy (${strat.model}, style=${strat.withStyle}) failed:`, lastTtsErrorMsg);
            }
          }

          // Fallback: if unified script failed, synthesize scene-by-scene sequentially and stitch WAV cleanly
          if (!fullAudio) {
            const wavClips: Buffer[] = [];
            for (let sIdx = 0; sIdx < cleanNarrations.length; sIdx++) {
              const line = cleanNarrations[sIdx];
              if (!line) continue;
              let clipB64: string | null = null;
              for (const model of ['gemini-3.8-flash-lite-tts', 'gemini-3.8-flash-tts'] as const) {
                try {
                  clipB64 = await callSingleTts(model, line, false);
                  if (clipB64) break;
                } catch (sceneErr: any) {
                  lastTtsErrorMsg = String(sceneErr?.message || sceneErr);
                  console.warn(`Scene ${sIdx + 1} TTS (${model}) failed:`, lastTtsErrorMsg);
                  await new Promise((r) => setTimeout(r, 400));
                }
              }
              if (clipB64) {
                sceneAudios[sIdx] = clipB64;
                wavClips.push(Buffer.from(clipB64, 'base64'));
              }
              await new Promise((r) => setTimeout(r, 200));
            }

            if (wavClips.length > 0) {
              const merged = concatWavBuffers(wavClips);
              if (merged) {
                fullAudio = merged.toString('base64');
              }
            }
          }

          if (!fullAudio && !sceneAudios.some(Boolean)) {
            voiceoverWarning =
              'تعذر توليد الصوت التلقائي في هذه اللحظة بسبب ضغط الخادم، سيتم إنتاج الفيديو بنغمات هادئة مع عرض الشرح النصي داخل الفيديو.';
          }
        } catch (ttsErr: any) {
          lastTtsErrorMsg = String(ttsErr?.message || ttsErr);
          console.warn('Optional TTS voiceover warning:', lastTtsErrorMsg);
          voiceoverWarning =
            'تعذر توليد الصوت التلقائي في هذه اللحظة، سيتم إنتاج الفيديو مع عرض الشرح النصي والموسيقى الهادئة.';
        }
      }

      return res.json({
        success: true,
        totalDurationSeconds: requestedTotalDuration,
        plan: {
          videoTitle: String(plan.videoTitle || topic.trim()),
          subtitle: String(plan.subtitle || `${subject} • ${grade}`),
          schoolName,
          platformTitle,
          totalDurationSeconds: requestedTotalDuration,
          scenes: normalizedScenes,
        },
        fullAudio,
        sceneAudios,
        voiceoverWarning,
        ttsDebug: !fullAudio ? lastTtsErrorMsg : undefined,
      });
    } catch (err: any) {
      console.error('Error in /api/ai/generate-video:', err);
      const rawMsg = String(err?.message || '');
      const isOverloaded =
        rawMsg.includes('503') ||
        rawMsg.includes('UNAVAILABLE') ||
        rawMsg.includes('high demand') ||
        rawMsg.includes('429');
      return res.status(isOverloaded ? 503 : 500).json({
        error: isOverloaded
          ? 'خادم الذكاء الاصطناعي مزدحم مؤقتاً في هذه اللحظة، يرجى إعادة المحاولة بعد ثوانٍ قليلة.'
          : 'تعذر إتمام الطلب عبر خادم الذكاء الاصطناعي حالياً، يرجى المحاولة مرة أخرى.',
      });
    }
  });

  // --- MANAGER-ONLY AI EXAM QUESTION BANK & EXTRACTION API ---
  const extractTextFromDocxBuffer = (buf: Buffer): string => {
    try {
      // Locate End of Central Directory record (PK\x05\x06)
      let eocdOffset = -1;
      for (let i = buf.length - 22; i >= Math.max(0, buf.length - 65558); i--) {
        if (buf.readUInt32LE(i) === 0x06054b50) {
          eocdOffset = i;
          break;
        }
      }
      if (eocdOffset === -1) return '';

      const totalEntries = buf.readUInt16LE(eocdOffset + 10);
      const cdOffset = buf.readUInt32LE(eocdOffset + 16);
      let cursor = cdOffset;
      const xmlSegments: string[] = [];

      for (let idx = 0; idx < totalEntries && cursor + 46 <= buf.length; idx++) {
        if (buf.readUInt32LE(cursor) !== 0x02014b50) break;
        const compressionMethod = buf.readUInt16LE(cursor + 10);
        const compressedSize = buf.readUInt32LE(cursor + 20);
        const fileNameLen = buf.readUInt16LE(cursor + 28);
        const extraLen = buf.readUInt16LE(cursor + 30);
        const commentLen = buf.readUInt16LE(cursor + 32);
        const localHeaderOffset = buf.readUInt32LE(cursor + 42);
        const fileName = buf.toString('utf-8', cursor + 46, cursor + 46 + fileNameLen);
        cursor += 46 + fileNameLen + extraLen + commentLen;

        if (fileName === 'word/document.xml' || /^word\/(footnotes|endnotes)\.xml$/i.test(fileName)) {
          if (localHeaderOffset + 30 <= buf.length && buf.readUInt32LE(localHeaderOffset) === 0x04034b50) {
            const lhNameLen = buf.readUInt16LE(localHeaderOffset + 26);
            const lhExtraLen = buf.readUInt16LE(localHeaderOffset + 28);
            const dataStart = localHeaderOffset + 30 + lhNameLen + lhExtraLen;
            const rawSlice = buf.subarray(dataStart, dataStart + compressedSize);
            let xmlBuffer: Buffer | null = null;
            if (compressionMethod === 8) {
              xmlBuffer = zlib.inflateRawSync(rawSlice);
            } else if (compressionMethod === 0) {
              xmlBuffer = rawSlice;
            }
            if (xmlBuffer) {
              xmlSegments.push(xmlBuffer.toString('utf-8'));
            }
          }
        }
      }

      if (xmlSegments.length === 0) return '';
      const combinedXml = xmlSegments.join('\n');
      return combinedXml
        .replace(/<\/w:p>/g, '\n')
        .replace(/<\/w:tr>/g, '\n')
        .replace(/<w:br[^>]*\/>/g, '\n')
        .replace(/<w:tab[^>]*\/>/g, '\t')
        .replace(/<[^>]+>/g, '')
        .replace(/&amp;/g, '&')
        .replace(/&lt;/g, '<')
        .replace(/&gt;/g, '>')
        .replace(/&quot;/g, '"')
        .replace(/&apos;/g, "'")
        .replace(/&#(\d+);/g, (_, code) => String.fromCharCode(Number(code)))
        .replace(/[ ]{2,}/g, ' ')
        .replace(/\t{2,}/g, '\t')
        .replace(/\n{3,}/g, '\n\n')
        .trim();
    } catch (e) {
      console.warn('DOCX extraction error:', e);
      return '';
    }
  };

  // Fast server-side PDF text extractor for text-based PDFs (avoids re-sending huge PDFs per batch)
  const extractTextFromPdfBuffer = (buf: Buffer): string => {
    try {
      const latin1 = buf.toString('latin1');
      const cmapDict = new Map<string, string>();
      const streamContents: string[] = [];

      const parseCMap = (cmapStr: string) => {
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
      };

      const decodeHex = (hex: string): string => {
        const clean = hex.replace(/\s+/g, '').toUpperCase();
        if (!clean) return '';
        if (clean.startsWith('FEFF')) {
          let out = '';
          for (let i = 4; i + 3 < clean.length; i += 4) {
            out += String.fromCharCode(parseInt(clean.slice(i, i + 4), 16));
          }
          return out;
        }
        if (cmapDict.size > 0 && clean.length % 4 === 0) {
          let mapped = '';
          let hits = 0;
          for (let i = 0; i < clean.length; i += 4) {
            const key = clean.slice(i, i + 4);
            const val = cmapDict.get(key) ?? cmapDict.get(key.slice(2));
            if (val !== undefined) {
              mapped += val;
              hits++;
            }
          }
          if (hits > 0) return mapped;
        }
        let out = '';
        for (let i = 0; i + 1 < clean.length; i += 2) {
          const bHex = clean.slice(i, i + 2);
          if (cmapDict.has(bHex)) {
            out += cmapDict.get(bHex);
          } else {
            const b = parseInt(bHex, 16);
            if (b >= 32 && b <= 126) out += String.fromCharCode(b);
          }
        }
        return out;
      };

      const decodeLit = (raw: string): string =>
        raw
          .replace(/\\n/g, '\n')
          .replace(/\\r/g, '\r')
          .replace(/\\t/g, ' ')
          .replace(/\\\(/g, '(')
          .replace(/\\\)/g, ')')
          .replace(/\\\\/g, '\\')
          .replace(/\\([0-7]{1,3})/g, (_, oct) => String.fromCharCode(parseInt(oct, 8)));

      const streamRegex = /stream(?:\r\n|\r|\n)([\s\S]*?)(?:\r\n|\r|\n)?endstream/g;
      let match: RegExpExecArray | null;
      while ((match = streamRegex.exec(latin1)) !== null) {
        const prefixLen = match[0].indexOf(match[1]);
        const startIdx = match.index + prefixLen;
        const endIdx = startIdx + match[1].length;
        const rawSlice = buf.subarray(startIdx, endIdx);
        const headerContext = latin1.slice(Math.max(0, match.index - 240), match.index);
        let decodedStr = '';

        if (/\/FlateDecode/i.test(headerContext)) {
          try {
            decodedStr = zlib.inflateSync(rawSlice).toString('latin1');
          } catch {
            try {
              decodedStr = zlib.inflateRawSync(rawSlice).toString('latin1');
            } catch {
              decodedStr = '';
            }
          }
        } else {
          decodedStr = match[1];
        }

        if (!decodedStr) continue;
        if (decodedStr.includes('beginbfchar') || decodedStr.includes('beginbfrange')) {
          parseCMap(decodedStr);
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
            currentLine += tok[1].startsWith('<') ? decodeHex(tok[1].slice(1, -1)) : decodeLit(tok[1].slice(1, -1));
          } else if (tok[3]) {
            const arrParts = tok[3].matchAll(/\((?:\\.|[^\\)])*\)|<[0-9a-fA-F\s]+>|-?\d+(?:\.\d+)?/g);
            for (const it of arrParts) {
              const rawItem = it[0];
              if (rawItem.startsWith('(') || rawItem.startsWith('<')) {
                currentLine += rawItem.startsWith('<') ? decodeHex(rawItem.slice(1, -1)) : decodeLit(rawItem.slice(1, -1));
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

      // Reject Identity-H encoded glyph gibberish streams (e.g. "Q@<y+3;U_l7u!pW%kZ") while keeping short-word PDFs
      const nonWs = joined.replace(/\s+/g, '');
      if (nonWs.length < 4) return '';
      const arabicCount = (nonWs.match(/[\u0600-\u06FF]/g) || []).length;
      const weirdSymbols = (nonWs.match(/[@#$%^&*~\\`|_=+<>]/g) || []).length;
      const tokens = joined.split(/\s+/).filter(Boolean);
      let gibberishTokens = 0;
      for (const tok of tokens) {
        if (/[a-zA-Z]/.test(tok) && /[@#$%^&*<>~`|_=+!?;{}\[\]]/.test(tok) && !/^https?:\/\//i.test(tok)) {
          gibberishTokens++;
        }
      }
      if (tokens.length > 0 && gibberishTokens / tokens.length > 0.14) return '';
      if (weirdSymbols / nonWs.length > 0.08 && arabicCount / nonWs.length < 0.35) return '';

      // Reject spaced single Arabic letters (تباعد حروف مثل: "ب ا ل ق ص ي م" أو "ع ب د ال ع ز ي ز")
      const spacedArabicRuns = joined.match(/(?:^|\s)[\u0621-\u064A](?:\s+[\u0621-\u064A]){2,}(?=\s|$)/g) || [];
      const arabicWordTokens = tokens.filter((t) => /^[\u0621-\u064A\u064B-\u065F]+$/.test(t));
      const singleLetterArabicTokens = arabicWordTokens.filter((t) => t.length === 1);
      if (
        spacedArabicRuns.length >= 3 ||
        (arabicWordTokens.length >= 16 && singleLetterArabicTokens.length / arabicWordTokens.length > 0.25)
      ) {
        return '';
      }

      // Reject visually reversed RTL Arabic lines (e.g. "ى لوألا ةيدوعسلا ةلودلا سيسأت مت ماع يأ يف")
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

      const meaningful = (joined.match(/[\u0600-\u06FFa-zA-Z0-9]/g) || []).length;
      return meaningful >= 4 ? joined : '';
    } catch {
      return '';
    }
  };

  const countPdfPagesInBuffer = (buf: Buffer): number => {
    try {
      const latin1 = buf.toString('latin1');
      const matches = latin1.match(/\/Type\s*\/Page(?!s)\b/g);
      return matches ? matches.length : 0;
    } catch {
      return 0;
    }
  };

  const ARABIC_DIGITS_MAP: Record<string, string> = {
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
    '۰': '0',
    '۱': '1',
    '۲': '2',
    '۳': '3',
    '۴': '4',
    '۵': '5',
    '۶': '6',
    '۷': '7',
    '۸': '8',
    '۹': '9',
  };

  const normalizeDigitsServer = (str: string): string =>
    (str || '').replace(/[٠-٩۰-۹]/g, (d) => ARABIC_DIGITS_MAP[d] || d);

  const normalizeArabicCompareServer = (str: string): string =>
    normalizeDigitsServer((str || '').normalize('NFKC'))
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

  const splitExamTextIntoChunks = (text: string, maxChars = 6500): string[] => {
    const clean = text.replace(/\r\n/g, '\n').trim();
    if (!clean) return [];
    const lines = clean.split('\n');
    const chunks: string[] = [];
    let current = '';

    const isQuestionStart = (line: string): boolean =>
      /^\s*(?:س\s*|Q\s*)?[\(\[]?[\d٠-٩]{1,4}[\)\]]?\s*[\-\.\:\)\/]\s*\S/i.test(line);

    for (const line of lines) {
      const nextLen = current.length + line.length + 1;
      const shouldSplitHere =
        (nextLen > maxChars && current.trim().length > 500 && (isQuestionStart(line) || line.trim() === '')) ||
        nextLen > maxChars + 2200;

      if (shouldSplitHere) {
        chunks.push(current.trim());
        current = line;
      } else {
        current = current ? `${current}\n${line}` : line;
      }
    }
    if (current.trim()) {
      chunks.push(current.trim());
    }
    return chunks;
  };

  const normalizeExamPromptKey = (prompt: string, options?: string[], matchingRight?: string[]): string => {
    const base = normalizeArabicCompareServer(
      (prompt || '').replace(/^(?:س\s*|Q\s*)?[\(\[]?[\d٠-٩]{1,4}[\)\]]?\s*[\-\.\:\)\/]\s*/gi, '')
    );
    const optsKey =
      Array.isArray(options) && options.length > 0
        ? '::' + options.map((o) => normalizeArabicCompareServer(o)).join('|')
        : '';
    const matchKey =
      Array.isArray(matchingRight) && matchingRight.length > 0
        ? '::M:' + matchingRight.map((r) => normalizeArabicCompareServer(r)).join('|')
        : '';
    return base + optsKey + matchKey;
  };

  const isBlankOrPlaceholderAnswerServer = (val: any): boolean => {
    const s = normalizeDigitsServer(String(val ?? '').normalize('NFKC')).trim();
    if (!s) return true;
    return /^(?:[\.\-_—\s؟?]+|غير\s*محدد|غير\s*معروف|لا\s*يوجد|لم\s*يحدد|N\/A)$/i.test(s);
  };

  const resolveAnswerForQuestionObject = (q: any, rawAns: string): string => {
    const ans = normalizeDigitsServer(String(rawAns || '').normalize('NFKC')).trim();
    if (!ans || isBlankOrPlaceholderAnswerServer(ans)) return '';
    if (q.questionType === 'true_false') {
      const cleanedPrefix = ans.replace(/^(?:الإجابة(?:\s*الصحيحة)?|الجواب|الحل)\s*[:\-]\s*/i, '').trim();
      const strippedTf = normalizeArabicCompareServer(cleanedPrefix).replace(/[\(\)\[\]\.\-\:\s]/g, '');
      const hasTrueWord = /(?:^|[\s\(\)\[\]\.\-\:\،,])(?:صح|صواب|صحيح|صحيحه|صحيحة|true|✓|✔|√)(?=$|[\s\(\)\[\]\.\-\:\،,])/i.test(cleanedPrefix);
      const hasFalseWord = /(?:^|[\s\(\)\[\]\.\-\:\،,])(?:خطأ|خطا|خاطئ|خاطئه|خاطئة|غير\s*صحيح|false|✗|✘|×)(?=$|[\s\(\)\[\]\.\-\:\،,])/i.test(cleanedPrefix);
      if (
        /^(صح|صواب|صحيح|صحيحه|العبارهصحيحه|true|t|✓|✔|√|نعم|ص|أ|ا|1)$/i.test(strippedTf) ||
        (hasTrueWord && !hasFalseWord)
      ) {
        return 'صح';
      }
      if (
        /^(خطأ|خطا|خاطئ|خاطئه|العبارهخاطئه|غيرصحيح|غيرصحيحه|false|f|✗|✘|×|لا|خ|ب|2)$/i.test(strippedTf) ||
        hasFalseWord
      ) {
        return 'خطأ';
      }
    }
    if (q.questionType === 'mcq' && Array.isArray(q.options) && q.options.length >= 2) {
      const stripOptPrefix = (s: string) =>
        (s || '')
          .normalize('NFKC')
          .replace(/[\u200B-\u200F\u202A-\u202E\u2066-\u2069\u061C\uFEFF]/g, '')
          .replace(/^[\(\[]?\s*(?:[أابجدهوa-fA-F]|هـ|[1-6١-٦])\s*[\)\.\-\:\/\]]\s*/, '')
          .trim();
      const compactServer = (s: string) =>
        normalizeArabicCompareServer(stripOptPrefix(s)).replace(/[\s\(\)\[\]\{\}\.\-\:\;\,\_\/\\\+\*\%]+/g, '');

      const sansLabel = ans
        .replace(/[\u200B-\u200F\u202A-\u202E\u2066-\u2069\u061C\uFEFF]/g, '')
        .replace(/^(?:الإجابة(?:\s*الصحيحة)?|الجواب|الحل|الخيار(?:\s*الصحيح)?(?:\s*هو)?)\s*[:\-]?\s*/i, '')
        .trim();
      const strippedPrefix = stripOptPrefix(sansLabel);
      const normStripped = normalizeArabicCompareServer(strippedPrefix);

      // 1. Exact text match first (with unified digits)
      const exactMatch = q.options.find(
        (opt: string) =>
          normalizeArabicCompareServer(stripOptPrefix(opt)) === normStripped ||
          normalizeArabicCompareServer(opt) === normalizeArabicCompareServer(sansLabel)
      );
      if (exactMatch) return exactMatch;

      // 1b. Compact alphanumeric match (e.g. "5 سم" vs "٥سم")
      const compactAns = compactServer(strippedPrefix);
      if (compactAns) {
        const compactMatch = q.options.find((opt: string) => compactServer(opt) === compactAns);
        if (compactMatch) return compactMatch;
      }

      // 2. Option letter or index match
      const cleanLetter = normalizeArabicCompareServer(sansLabel)
        .replace(/^(?:الخيار(?:\s*الصحيح)?|حرف|الحرف|رقم)\s*(?:هو)?\s*/i, '')
        .replace(/[\(\)\[\]\.\-\:\s]/g, '');
      const letterMap: Record<string, number> = {
        أ: 0, ا: 0, a: 0,
        ب: 1, b: 1,
        ج: 2, c: 2,
        د: 3, d: 3,
        'هـ': 4, ه: 4, e: 4,
        و: 5, f: 5,
      };
      const optsHaveDigits = q.options.some((opt: string) => /\d/.test(normalizeArabicCompareServer(opt)));
      if (!optsHaveDigits && /^[1-6]$/.test(cleanLetter)) {
        const idx = parseInt(cleanLetter, 10) - 1;
        if (q.options[idx]) return q.options[idx];
      }
      if (cleanLetter in letterMap && q.options[letterMap[cleanLetter]]) {
        return q.options[letterMap[cleanLetter]];
      }

      // 3. Unique substring inclusion match
      const partialMatches = q.options.filter((opt: string) => {
        const nOpt = normalizeArabicCompareServer(stripOptPrefix(opt));
        return nOpt.length >= 2 && normStripped.length >= 2 && (nOpt.includes(normStripped) || normStripped.includes(nOpt));
      });
      if (partialMatches.length === 1) return partialMatches[0];

      // 4. Token-overlap fuzzy match against q.options
      const ansTokens = new Set(normStripped.split(/\s+/).filter((t) => t.length >= 1));
      if (ansTokens.size > 0) {
        let bestOpt = '';
        let bestScore = 0;
        let secondScore = 0;
        for (const opt of q.options) {
          const optTokens = normalizeArabicCompareServer(stripOptPrefix(opt)).split(/\s+/).filter((t) => t.length >= 1);
          if (optTokens.length === 0) continue;
          const overlap = optTokens.filter((t) => ansTokens.has(t)).length;
          const score = overlap / Math.max(ansTokens.size, optTokens.length);
          if (score > bestScore) {
            secondScore = bestScore;
            bestScore = score;
            bestOpt = opt;
          } else if (score > secondScore) {
            secondScore = score;
          }
        }
        if (bestOpt && bestScore >= 0.45 && bestScore > secondScore) {
          return bestOpt;
        }
      }

      const embeddedLetter = sansLabel.match(/^[\s]*(?:الخيار|حرف|الحرف)?\s*[\(\[]?\s*([أابجدهوa-fA-F])\s*[\)\]]?$/i);
      if (embeddedLetter) {
        const key = embeddedLetter[1].toLowerCase();
        if (key in letterMap && q.options[letterMap[key]]) {
          return q.options[letterMap[key]];
        }
      }

      return strippedPrefix || sansLabel;
    }
    return ans;
  };

  const splitOptionSegmentsServer = (rawTail: string): string[] => {
    const normTail = rawTail.normalize('NFKC').trim();
    if (!normTail) return [];
    return normTail
      .split(/\s+(?=[\(\[]?\s*[أابجدهوa-fA-F]\s*[\)\.\-\:\/\]](?:\s|$))/)
      .map((seg) => seg.replace(/^[\(\[]?\s*[أابجدهوa-fA-F]\s*[\)\.\-\:\/\]](?:\s+|$)/, '').trim())
      .filter(Boolean);
  };

  const normalizeAndClassifyQuestion = (rawQ: any) => {
    const validTypes = new Set(['mcq', 'true_false', 'matching', 'fill_blank', 'essay', 'ordering', 'word_bank']);
    let qType = validTypes.has(String(rawQ?.questionType)) ? String(rawQ.questionType) : 'essay';

    let prompt = String(rawQ?.prompt || '')
      .replace(/^(?:س\s*|Q\s*)?[\(\[]?[\d٠-٩]{1,4}[\)\]]?\s*[\-\.\:\)\/]\s*/gi, '')
      .replace(/\s+/g, ' ')
      .trim();

    if (!prompt || !/[A-Za-z0-9\u0600-\u06FF]/.test(prompt)) return null;

    let options: string[] = Array.isArray(rawQ?.options)
      ? rawQ.options
          .map((o: any) =>
            String(o || '')
              .replace(/^[\(\[]?\s*[أابجدهوa-dA-D]\s*[\)\.\-\:\/\]]\s*/, '')
              .trim()
          )
          .filter(Boolean)
      : [];

    let matchingRight: string[] = Array.isArray(rawQ?.matchingRight)
      ? rawQ.matchingRight.map((o: any) => String(o || '').trim()).filter(Boolean)
      : [];

    let rawAnswer = String(rawQ?.correctAnswer || '').trim();

    // Extract inline options if stuck in prompt for MCQ
    if ((qType === 'mcq' || options.length === 0) && options.length < 2) {
      const idx = prompt.search(/\s+[\(\[]?\s*[أاaA]\s*[\)\.\-\:\/\]]\s*/);
      if (idx >= 1 && /\s+[\(\[]?\s*[بbB]\s*[\)\.\-\:\/\]]\s*/.test(prompt.slice(idx))) {
        const inlineOpts = splitOptionSegmentsServer(prompt.slice(idx));
        if (inlineOpts.length >= 2) {
          prompt = prompt.slice(0, idx).trim();
          options = inlineOpts;
          qType = 'mcq';
        }
      }
    }

    // Detect True/False misclassified as MCQ or Essay
    const isTfOptions =
      options.length === 2 &&
      options.some((o) => /^(صح|صواب|true|✓|✔|√|ص)$/i.test(o)) &&
      options.some((o) => /^(خطأ|خطا|false|✗|✘|×|خ)$/i.test(o));

    if (
      isTfOptions ||
      qType === 'true_false' ||
      (/[\(\[]\s*[✓✗✔✘√×]?\s*[\)\]]\s*$/.test(prompt) && options.length === 0) ||
      /[\(\[]?\s*(?:(?:صح|صواب)\s*[/\\أوامو]+\s*(?:خطأ|خطا)|[✓✔√]\s*[/\\أو\-]+\s*[✗✘×]|ص\s*[/\\\-]\s*خ|T\s*[/\\]\s*F|True\s*(?:or|\/)\s*False)\s*[\)\]]?/i.test(prompt) ||
      (options.length === 0 && /^(صح|صواب|خطأ|خطا|true|false|✓|✗|√|×)$/i.test(rawAnswer))
    ) {
      qType = 'true_false';
      options = [];
      prompt = prompt
        .replace(/[\(\[]\s*[✓✗✔✘√×]?\s*[\)\]]\s*$/g, '')
        .replace(/[\(\[]?\s*(?:(?:صح|صواب)\s*[/\\أوامو]+\s*(?:خطأ|خطا)|[✓✔√]\s*[/\\أو\-]+\s*[✗✘×]|ص\s*[/\\\-]\s*خ|T\s*[/\\]\s*F|True\s*(?:or|\/)\s*False)\s*[\)\]]?\s*$/gi, '')
        .trim();
    }

    const correctAnswer = resolveAnswerForQuestionObject({ questionType: qType, options }, rawAnswer);

    if (qType === 'mcq' && options.length < 2) {
      qType = /_{2,}|\.{3,}|…{2,}|[أا]كمل/.test(prompt) ? 'fill_blank' : 'essay';
    }
    if (qType === 'fill_blank' && options.length >= 2) {
      qType = 'word_bank';
    }
    if (qType === 'essay' && /_{3,}|\.{4,}/.test(prompt) && options.length === 0) {
      qType = 'fill_blank';
    }

    return {
      id: `q_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
      questionType: qType,
      prompt,
      options: options.length > 0 ? options : undefined,
      matchingRight: matchingRight.length > 0 ? matchingRight : undefined,
      correctAnswer,
      sourceNumber: typeof rawQ?.sourceNumber === 'number' ? rawQ.sourceNumber : undefined,
    };
  };

  /**
   * 100% Verbatim deterministic parser on server for manager-written / pasted / DOCX / text-PDF exams.
   * Preserves exact author wording and accurately classifies MCQ, True/False, Essay, Fill-in-Blank, Matching, Ordering, and Word Bank.
   */
  const parseExamQuestionsVerbatimServer = (rawText: string) => {
    const detectHint = (line: string): string | null => {
      const clean = line.trim();
      if (!clean || clean.length > 180) return null;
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
    };

    // Preprocess table cells: join orphan numbers ("1", "(1)") & standalone T/F checkbox tokens ("( )", "(✓)")
    const rawSplit = (rawText || '')
      .replace(/\r\n/g, '\n')
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean);

    const lines: string[] = [];
    for (let i = 0; i < rawSplit.length; i++) {
      const line = rawSplit[i];
      const norm = normalizeDigitsServer(line.normalize('NFKC'));
      const orphanNum = norm.match(/^(?:س\s*|Q\s*)?[\(\[]?(\d{1,4})[\)\]]?\s*[\-\.\:\)\/]?\s*$/i);
      if (orphanNum && i + 1 < rawSplit.length) {
        const nextLine = rawSplit[i + 1];
        if (!detectHint(normalizeDigitsServer(nextLine.normalize('NFKC')))) {
          lines.push(`${orphanNum[1]}- ${nextLine}`);
          i += 1;
          continue;
        }
      }
      const orphanTfBox = norm.match(
        /^[\(\[]\s*(?:[✓✗✔✘√×]|صح|خطأ|صواب|خطا|ص|خ|T|F|صح\s*[/\\أو]+\s*خطأ|[✓✔√]\s*[/\\]\s*[✗✘×])?\s*[\)\]]$/i
      );
      if (orphanTfBox && lines.length > 0 && !detectHint(normalizeDigitsServer(lines[lines.length - 1].normalize('NFKC')))) {
        lines[lines.length - 1] = `${lines[lines.length - 1]} ${line}`;
        continue;
      }
      lines.push(line);
    }

    const isMarksBadgeLineServer = (normLine: string): boolean =>
      /^(?:\d+(?:[\.,]\d+)?\s*(?:درجة|درجات|marks?|pts?)|درجتان|درجة\s*واحدة|الدرجات?)\s*$/i.test(
        normLine.trim()
      );

    const isMatchingColumnHeaderServer = (normLine: string): boolean => {
      const clean = normLine.trim();
      const singleCol =
        /^[\(\[\{]?\s*(?:العمود|القائمة|المجموعة)?\s*[\(\[]?\s*(?:أ|ب|الأول|الثاني|A|B)\s*[\)\]\}]?\s*[:\-]?\s*$/i;
      const pairCol =
        /^(?:[\(\[]?\s*(?:العمود|القائمة|المجموعة)?\s*[\(\[]?\s*(?:أ|الأول|A)\s*[\)\]]?)\s*[\t\s\|]+\s*(?:[\(\[]?\s*(?:العمود|القائمة|المجموعة)?\s*[\(\[]?\s*(?:ب|الثاني|B)\s*[\)\]]?)\s*$/i;
      return singleCol.test(clean) || pairCol.test(clean);
    };

    const isPureBoxOrDotsServer = (normLine: string): boolean =>
      /^[\.\s\[\]\(\)_…\-]+$/.test(normLine.trim());

    const cleanMatchingSideServer = (text: string): string =>
      (text || '')
        .replace(/^[\(\[]\s*[\._…\s]{2,}\s*[\)\]]\s*/g, '')
        .replace(/^\.{3,}\s*/g, '')
        .replace(/\s*[\(\[]\s*[\._…\s]{2,}\s*[\)\]]$/g, '')
        .replace(/\s*\.{3,}$/g, '')
        .trim();

    const splitMatchingPairServer = (raw: string): { left: string; right: string } | null => {
      const trimmed = (raw || '').trim();
      if (!trimmed) return null;

      if (trimmed.includes('\t')) {
        const parts = trimmed
          .split(/\t+/)
          .map((p) => cleanMatchingSideServer(p))
          .filter((p) => p.length > 0 && !isPureBoxOrDotsServer(p));
        if (parts.length >= 2) {
          return { left: parts[0], right: parts.slice(1).join(' ') };
        }
      }

      const sepMatch = trimmed.match(
        /^(.+?)\s*(?:[\(\[]\s*[\._…\s]{2,}\s*[\)\]]|\.{3,}|_{3,}|[↔←→]|->|=>|—|–)\s*(.+)$/
      );
      if (sepMatch) {
        const left = cleanMatchingSideServer(sepMatch[1]);
        const right = cleanMatchingSideServer(sepMatch[2]);
        if (left.length >= 1 && right.length >= 2 && !isPureBoxOrDotsServer(left) && !isPureBoxOrDotsServer(right)) {
          return { left, right };
        }
      }

      return null;
    };

    let currentHint: string | null = null;
    let currentPrompt = '';
    let currentOptions: string[] = [];
    let currentMatchingRight: string[] = [];
    let currentAnswer = '';
    let currentSourceNumber: number | undefined;
    const seen = new Set<string>();
    const results: any[] = [];

    const flushCurrent = () => {
      let working = currentPrompt.trim();
      if (working.length >= 1 && /[A-Za-z0-9\u0600-\u06FF]/.test(working)) {
        let ans = currentAnswer;
        const inlineAnsMatch = working.match(/[\(\[]\s*(?:الإجابة|الجواب|الحل)\s*[:\-]\s*([^\)\]]+)[\)\]]\s*$/i);
        if (inlineAnsMatch) {
          if (!ans) ans = inlineAnsMatch[1].trim();
          working = working.slice(0, inlineAnsMatch.index).trim();
        }

        let opts = [...currentOptions];
        if (opts.length === 0 && currentHint !== 'matching') {
          const idx = working.search(/\s+[\(\[]?\s*[أاaA]\s*[\)\.\-\:\/\]]\s*/);
          if (idx >= 1 && /\s+[\(\[]?\s*[بbB]\s*[\)\.\-\:\/\]]\s*/.test(working.slice(idx))) {
            const parsedOpts = splitOptionSegmentsServer(working.slice(idx));
            if (parsedOpts.length >= 2) {
              working = working.slice(0, idx).trim();
              opts = parsedOpts;
            }
          }
        }

        let tfAns = '';
        let isTf = false;
        if (opts.length === 0 && currentHint !== 'matching') {
          const tfBracket = working.match(/[\(\[]\s*([✓✗✔✘√×]|صح|خطأ|صواب|خطا|ص|خ|T|F)?\s*[\)\]]\s*$/i);
          if (tfBracket) {
            isTf = true;
            const mark = (tfBracket[1] || '').trim();
            if (/^(✓|✔|√|صح|صواب|ص|T)$/i.test(mark)) tfAns = 'صح';
            else if (/^(✗|✘|×|خطأ|خطا|خ|F)$/i.test(mark)) tfAns = 'خطأ';
            working = working.slice(0, tfBracket.index).trim();
          }
          const tfChoice = working.match(
            /[\(\[]?\s*(?:(?:صح|صواب)\s*[/\\أوامو]+\s*(?:خطأ|خطا)|[✓✔√]\s*[/\\أو\-]+\s*[✗✘×]|ص\s*[/\\\-]\s*خ|T\s*[/\\]\s*F|True\s*(?:or|\/)\s*False)\s*[\)\]]?\s*$/i
          );
          if (tfChoice) {
            isTf = true;
            working = working.slice(0, tfChoice.index).trim();
          }
        }

        if (!ans && tfAns) ans = tfAns;

        let qType = currentHint || 'essay';
        if (opts.length >= 2) {
          const tfOpts =
            opts.length === 2 &&
            opts.some((o) => /^(صح|صواب|true|✓|✔|√|ص)$/i.test(o.trim())) &&
            opts.some((o) => /^(خطأ|خطا|false|✗|✘|×|خ)$/i.test(o.trim()));
          qType = tfOpts ? 'true_false' : currentHint === 'word_bank' ? 'word_bank' : 'mcq';
        } else if (currentHint === 'matching') {
          qType = 'matching';
        } else if (isTf || /^(صح|صواب|خطأ|خطا|true|false|✓|✗|√|×)$/i.test(ans.trim())) {
          qType = 'true_false';
        } else if (!currentHint || currentHint === 'mcq') {
          if (/_{3,}|\.{4,}|…{2,}|[أا]كمل/.test(working)) qType = 'fill_blank';
          else if (/^(رت[ّب]ب?|ما ترتيب)/.test(working)) qType = 'ordering';
          else if (/^(صل|طابق|زاوج)/.test(working)) qType = 'matching';
          else if (/صندوق الكلمات|مما بين القوسين/.test(working)) qType = 'word_bank';
          else qType = 'essay';
        }

        const finalOpts = qType === 'true_false' ? [] : opts;
        const finalMatchingRight =
          qType === 'matching' && currentMatchingRight.length > 0 ? [...currentMatchingRight] : [];
        const dedupeKey = normalizeExamPromptKey(working, finalOpts, finalMatchingRight);
        if (!seen.has(dedupeKey) && working.length >= 1 && /[A-Za-z0-9\u0600-\u06FF]/.test(working)) {
          seen.add(dedupeKey);
          results.push({
            id: `q_${Date.now()}_${results.length}_${Math.random().toString(36).slice(2, 6)}`,
            questionType: qType,
            prompt: working,
            options: finalOpts.length > 0 ? finalOpts : undefined,
            matchingRight: finalMatchingRight.length > 0 ? finalMatchingRight : undefined,
            correctAnswer: resolveAnswerForQuestionObject({ questionType: qType, options: finalOpts }, ans) || '',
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
      const normLine = normalizeDigitsServer(rawLine.normalize('NFKC'));
      const hint = detectHint(normLine);
      if (hint) {
        flushCurrent();
        currentHint = hint === 'section_break' ? null : hint;
        continue;
      }

      if (currentHint !== null && isMarksBadgeLineServer(normLine)) {
        continue;
      }
      if (currentHint === 'matching') {
        if (isMatchingColumnHeaderServer(normLine) || isPureBoxOrDotsServer(normLine)) {
          continue;
        }
      }

      const ansMatch = rawLine.match(/^(?:الإجابة(?:\s*الصحيحة)?|الجواب|الحل|Answer)\s*[:\-]\s*(.+)$/i);
      if (ansMatch && currentPrompt) {
        currentAnswer = ansMatch[1].trim();
        continue;
      }

      const optMatch = currentHint !== 'matching' ? normLine.match(/^[\(\[]?\s*([أابجدهوa-fA-F])\s*[\)\.\-\:\/\]](?:\s*(.+))$/) : null;
      if (optMatch && optMatch[2].trim().length > 0 && currentPrompt) {
        const segs = splitOptionSegmentsServer(normLine);
        currentOptions.push(...(segs.length > 0 ? segs : [optMatch[2].trim()]));
        continue;
      }

      const numMatch = normLine.match(/^(?:س\s*|Q\s*)?[\(\[]?(\d{1,4})[\)\]]?\s*[\-\.\:\)\/]\s*(.+)$/i);
      if (numMatch) {
        const rawSep = rawLine.match(/^(?:س\s*|Q\s*)?[\(\[]?[\d٠-٩]{1,4}[\)\]]?\s*[\-\.\:\)\/]\s*(.+)$/i);
        const afterNum = (rawSep ? rawSep[1] : numMatch[2]).trim();
        flushCurrent();
        currentSourceNumber = parseInt(numMatch[1], 10);
        if (currentHint === 'matching') {
          const pair = splitMatchingPairServer(afterNum);
          if (pair) {
            currentPrompt = pair.left;
            currentMatchingRight = [pair.right];
          } else {
            currentPrompt = cleanMatchingSideServer(afterNum);
          }
        } else {
          currentPrompt = afterNum;
        }
        continue;
      }

      if (currentHint === 'matching') {
        const cleanedLine = cleanMatchingSideServer(rawLine);
        if (!cleanedLine || isPureBoxOrDotsServer(cleanedLine)) continue;

        if (!currentPrompt) {
          const pair = splitMatchingPairServer(rawLine);
          if (pair) {
            currentPrompt = pair.left;
            currentMatchingRight = [pair.right];
          } else if (cleanedLine.length >= 2) {
            currentPrompt = cleanedLine;
          }
        } else if (currentMatchingRight.length === 0) {
          currentMatchingRight.push(cleanedLine);
        } else {
          flushCurrent();
          const pair = splitMatchingPairServer(rawLine);
          if (pair) {
            currentPrompt = pair.left;
            currentMatchingRight = [pair.right];
          } else if (cleanedLine.length >= 2) {
            currentPrompt = cleanedLine;
          }
        }
        continue;
      }

      if (/^[•\-\*]\s+/.test(rawLine) && rawLine.replace(/^[•\-\*]\s+/, '').trim().length >= 1) {
        flushCurrent();
        currentPrompt = rawLine.replace(/^[•\-\*]\s+/, '').trim();
        continue;
      }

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
  };

  /**
   * Deterministic server-side manual answer key matcher.
   * Aligns strictly with `targetQuestionIds` (the exact 1..N questions in preview) if provided.
   */
  const applyManualAnswerKeyServer = (
    questions: any[],
    answerKeyText: string,
    targetQuestionIds?: string[]
  ): { updatedQuestions: any[]; matchedCount: number } => {
    const norm = normalizeDigitsServer((answerKeyText || '').normalize('NFKC'))
      .replace(/[،,;]+/g, '\n')
      .replace(/\r\n/g, '\n')
      .trim();

    if (!norm || !Array.isArray(questions) || questions.length === 0) {
      return { updatedQuestions: questions || [], matchedCount: 0 };
    }

    const orderedTargets: any[] =
      Array.isArray(targetQuestionIds) && targetQuestionIds.length > 0
        ? targetQuestionIds.map((id) => questions.find((q) => q.id === id)).filter(Boolean)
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
        const resolved = resolveAnswerForQuestionObject(q, candidate);
        if (!resolved) return q;
        matchedCount++;
        return { ...q, correctAnswer: resolved };
      });
      return { updatedQuestions, matchedCount };
    }

    // Sequential line-by-line mapping only when lines look like compact choices or line counts match closely
    const rawLines = norm.split('\n').map((l) => l.trim()).filter(Boolean);
    const looksDirectLines = rawLines.every(
      (l) =>
        l.length <= 60 ||
        /^(?:[أابجدهوa-fA-F]|صح|خطأ|صواب|خطا|true|false|✓|✗|[1-6])$/i.test(l.replace(/[\(\)\.\-\:\s]/g, ''))
    );

    if (looksDirectLines && rawLines.length > 0) {
      const lineById = new Map<string, string>();
      effectiveTargets.forEach((q, idx) => {
        const cand = rawLines[idx];
        if (!cand) return;
        const resolved = resolveAnswerForQuestionObject(q, cand);
        if (resolved) lineById.set(q.id, resolved);
      });
      const updatedQuestions = questions.map((q) => {
        const resolved = lineById.get(q.id);
        if (!resolved) return q;
        matchedCount++;
        return { ...q, correctAnswer: resolved };
      });
      return { updatedQuestions, matchedCount };
    }

    return { updatedQuestions: questions, matchedCount: 0 };
  };

  const examAiModelCooldownUntil = new Map<string, number>();

  const parseExamAiJsonSafe = (rawText: string): { questions: any[]; hasMore: boolean; lastQuestionSnippet?: string } => {
    const cleaned = (rawText || '')
      .replace(/^```json\s*/i, '')
      .replace(/^```\s*/i, '')
      .replace(/```$/i, '')
      .trim();

    if (!cleaned) {
      return { questions: [], hasMore: false };
    }

    try {
      const parsed = JSON.parse(cleaned);
      return {
        questions: Array.isArray(parsed?.questions) ? parsed.questions : [],
        hasMore: Boolean(parsed?.hasMore),
        lastQuestionSnippet: typeof parsed?.lastQuestionSnippet === 'string' ? parsed.lastQuestionSnippet : undefined,
      };
    } catch {
      // Salvage partial valid question objects if output JSON was truncated mid-stream
      let cursor = cleaned.length;
      for (let attempt = 0; attempt < 10; attempt++) {
        const lastBrace = cleaned.lastIndexOf('}', cursor - 1);
        if (lastBrace <= 0) break;
        const candidateSlice = cleaned.slice(0, lastBrace + 1).replace(/,\s*$/, '');
        try {
          const recovered = JSON.parse(`${candidateSlice}],"hasMore":true}`);
          if (Array.isArray(recovered?.questions) && recovered.questions.length > 0) {
            return {
              questions: recovered.questions,
              hasMore: true,
              lastQuestionSnippet:
                typeof recovered?.lastQuestionSnippet === 'string' ? recovered.lastQuestionSnippet : undefined,
            };
          }
        } catch {
          // try an earlier closing brace
        }
        cursor = lastBrace;
      }
      return { questions: [], hasMore: false };
    }
  };

  /**
   * Calls Gemini using primary 'gemini-4-hydrogen' (fast-fail on quota/cooldown) and
   * resiliently falls back to 'gemini-3.1-flash-lite' with per-attempt timeout so extraction never hangs or stalls.
   */
  const generateExamAiContentWithFallback = async (
    ai: GoogleGenAI,
    opts: {
      contents: any;
      systemInstruction?: string;
      responseSchema: any;
      timeoutMs?: number;
    }
  ) => {
    const modelPlans: Array<{ model: string; useThinkingLow: boolean; attempts: number }> = [
      { model: 'gemini-4-hydrogen', useThinkingLow: true, attempts: 1 },
      { model: 'gemini-3.1-flash-lite', useThinkingLow: false, attempts: 3 },
    ];

    const perAttemptTimeoutMs = opts.timeoutMs ?? 38000;
    let lastErr: any;

    for (const plan of modelPlans) {
      const cooldownUntil = examAiModelCooldownUntil.get(plan.model) || 0;
      if (Date.now() < cooldownUntil) {
        continue;
      }

      for (let attempt = 0; attempt < plan.attempts; attempt++) {
        let timer: ReturnType<typeof setTimeout> | null = null;
        try {
          const configObj: any = {
            responseMimeType: 'application/json',
            responseSchema: opts.responseSchema,
          };
          if (opts.systemInstruction) {
            configObj.systemInstruction = opts.systemInstruction;
          }
          if (plan.useThinkingLow) {
            configObj.thinkingConfig = { thinkingLevel: ThinkingLevel.LOW };
          }

          const generatePromise = ai.models.generateContent({
            model: plan.model,
            contents: opts.contents,
            config: configObj,
          });

          const timeoutPromise = new Promise<never>((_, reject) => {
            timer = setTimeout(() => {
              reject(new Error(`AI_TIMEOUT_${perAttemptTimeoutMs}MS`));
            }, perAttemptTimeoutMs);
          });

          return await Promise.race([generatePromise, timeoutPromise]);
        } catch (err: any) {
          lastErr = err;
          const msg = String(err?.message || err || '');
          const isDailyOrMissingModel =
            msg.includes('PerDay') ||
            msg.includes('GenerateRequestsPerDay') ||
            msg.includes('limit: 0') ||
            msg.includes('limit: 20') ||
            msg.includes('NOT_FOUND') ||
            msg.includes('404');

          const isQuota429 = msg.includes('429') || msg.includes('RESOURCE_EXHAUSTED');
          const retryable =
            isDailyOrMissingModel ||
            isQuota429 ||
            msg.includes('503') ||
            msg.includes('UNAVAILABLE') ||
            msg.includes('AI_TIMEOUT_') ||
            msg.includes('ECONNRESET') ||
            msg.includes('ETIMEDOUT') ||
            msg.includes('fetch failed');

          console.error(`Exam AI call failed [${plan.model}] attempt ${attempt + 1}:`, msg.slice(0, 220));

          if (isDailyOrMissingModel) {
            // Put exhausted/unavailable model on 30-min cooldown and fail over immediately
            examAiModelCooldownUntil.set(plan.model, Date.now() + 30 * 60 * 1000);
            break;
          }

          if (!retryable) {
            throw err;
          }

          if (attempt < plan.attempts - 1) {
            const backoffMs = isQuota429 ? 1200 * (attempt + 1) : 650 * (attempt + 1);
            await new Promise((r) => setTimeout(r, backoffMs));
          }
        } finally {
          if (timer) clearTimeout(timer);
        }
      }
    }
    throw lastErr || new Error('503 AI fallback exhausted');
  };

  interface ExamExtractionJob {
    jobId: string;
    bankId: string;
    pendingBank?: any;
    mode: 'text_chunks' | 'file_iterative' | 'image_batches';
    textChunks?: string[];
    files?: Array<{ mimeType: string; base64Data: string; fileName: string }>;
    uploadedFileParts?: Array<{ fileUri: string; mimeType: string; fileName?: string }>;
    pageRanges?: Array<{ startPage: number; endPage: number }>;
    totalPages?: number;
    nextIndex: number;
    completedSteps: number;
    totalStepsEstimated: number;
    lastQuestionHint: string;
    recentPrompts: string[];
    consecutiveEmpty: number;
    seenPrompts: Set<string>;
    createdAt: number;
  }

  const examExtractionJobs = new Map<string, ExamExtractionJob>();

  const getDeletedExamBankSet = (): Set<string> =>
    new Set<string>(Array.isArray(db.deletedExamBankIds) ? db.deletedExamBankIds : []);

  const getDeletedExamQuestionSet = (): Set<string> =>
    new Set<string>(Array.isArray(db.deletedExamQuestionIds) ? db.deletedExamQuestionIds : []);

  const sanitizeBankQuestions = (bank: any): any => {
    const deletedQSet = new Set<string>([
      ...getDeletedExamQuestionSet(),
      ...(Array.isArray(bank?.deletedQuestionIds) ? bank.deletedQuestionIds : []),
    ]);
    return {
      ...bank,
      questions: (Array.isArray(bank?.questions) ? bank.questions : []).filter(
        (q: any) => q && q.id && !deletedQSet.has(String(q.id))
      ),
    };
  };

  const getActiveExamBanks = (): any[] => {
    if (!Array.isArray(db.examBanks)) db.examBanks = [];
    const deletedBankSet = getDeletedExamBankSet();
    return db.examBanks
      .filter((b: any) => {
        if (!b || !b.id || deletedBankSet.has(String(b.id))) return false;
        const qs = Array.isArray(b.questions) ? b.questions : [];
        if (b.extractionComplete === false && qs.length === 0) return false;
        return true;
      })
      .map((b: any) => sanitizeBankQuestions(b));
  };

  const requireManagerExamAuth = (req: express.Request, res: express.Response): boolean => {
    const rawHdr = String(req.headers['x-manager-code'] || '').trim();
    let decodedHdr = rawHdr;
    try {
      decodedHdr = decodeURIComponent(rawHdr);
    } catch {}
    const providedCode = normalizeDigitsServer(decodedHdr);
    const expectedCode = normalizeDigitsServer(String(db.config?.managerSchoolCode || '67890').trim());
    if (!providedCode || providedCode !== expectedCode) {
      res.status(401).json({ error: 'هذه الخدمة حصرية لمدير المنصة فقط.' });
      return false;
    }
    return true;
  };

  // Fetch all saved Question Banks (Manager Only)
  app.get('/api/exams/banks', (req, res) => {
    if (!requireManagerExamAuth(req, res)) return;
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
    const cleanBanks = getActiveExamBanks();
    res.json({
      banks: cleanBanks,
      deletedBankIds: Array.isArray(db.deletedExamBankIds) ? db.deletedExamBankIds : [],
      deletedQuestionIds: Array.isArray(db.deletedExamQuestionIds) ? db.deletedExamQuestionIds : [],
    });
  });

  // Save/update a Question Bank manually (Manager Only)
  app.post('/api/exams/banks', (req, res) => {
    if (!requireManagerExamAuth(req, res)) return;
    try {
      const { bank, deletedQuestionIds } = req.body || {};
      if (!bank || !bank.id) {
        return res.status(400).json({ error: 'بيانات بنك الأسئلة غير صالحة.' });
      }
      if (!Array.isArray(db.deletedExamBankIds)) db.deletedExamBankIds = [];
      if (!Array.isArray(db.deletedExamQuestionIds)) db.deletedExamQuestionIds = [];

      if (db.deletedExamBankIds.includes(String(bank.id))) {
        return res.status(410).json({
          deleted: true,
          error: 'تم حذف هذا البنك نهائياً ولا يمكن استعادته.',
        });
      }

      if (Array.isArray(deletedQuestionIds) && deletedQuestionIds.length > 0) {
        const qSet = new Set<string>(db.deletedExamQuestionIds);
        deletedQuestionIds.forEach((qid: any) => {
          if (qid) qSet.add(String(qid));
        });
        db.deletedExamQuestionIds = Array.from(qSet);
      }

      if (!Array.isArray(db.examBanks)) db.examBanks = [];
      const existingIdx = db.examBanks.findIndex((b: any) => b.id === bank.id);
      const existingBank = existingIdx >= 0 ? db.examBanks[existingIdx] : null;
      const sanitizedIncoming = sanitizeBankQuestions({
        ...(existingBank || {}),
        ...bank,
        deletedQuestionIds: Array.from(
          new Set<string>([
            ...(Array.isArray(existingBank?.deletedQuestionIds) ? existingBank.deletedQuestionIds : []),
            ...(Array.isArray(bank?.deletedQuestionIds) ? bank.deletedQuestionIds : []),
          ])
        ),
        updatedAt: new Date().toISOString(),
      });

      if (existingIdx >= 0) {
        db.examBanks[existingIdx] = sanitizedIncoming;
      } else {
        db.examBanks.unshift(sanitizedIncoming);
      }
      saveDatabase();
      return res.json({
        success: true,
        bank: sanitizedIncoming,
        deletedBankIds: db.deletedExamBankIds,
        deletedQuestionIds: db.deletedExamQuestionIds,
      });
    } catch (err) {
      console.error('Error saving exam bank:', err);
      return res.status(500).json({ error: 'تعذر حفظ بنك الأسئلة.' });
    }
  });

  // Atomically delete a single Question from a Bank and tombstone it permanently (Manager Only)
  app.delete('/api/exams/banks/:bankId/questions/:questionId', (req, res) => {
    if (!requireManagerExamAuth(req, res)) return;
    const bankId = String(req.params.bankId || '');
    const questionId = String(req.params.questionId || '');
    if (!questionId) {
      return res.status(400).json({ error: 'معرف السؤال غير صالح.' });
    }
    if (!Array.isArray(db.deletedExamQuestionIds)) db.deletedExamQuestionIds = [];
    if (!db.deletedExamQuestionIds.includes(questionId)) {
      db.deletedExamQuestionIds.push(questionId);
    }
    if (!Array.isArray(db.examBanks)) db.examBanks = [];
    const idx = db.examBanks.findIndex((b: any) => b.id === bankId);
    let updatedBank: any = null;
    if (idx >= 0) {
      const bank = db.examBanks[idx];
      const bankDeletedQs = Array.isArray(bank.deletedQuestionIds) ? bank.deletedQuestionIds : [];
      if (!bankDeletedQs.includes(questionId)) bankDeletedQs.push(questionId);
      updatedBank = sanitizeBankQuestions({
        ...bank,
        deletedQuestionIds: bankDeletedQs,
        questions: (Array.isArray(bank.questions) ? bank.questions : []).filter(
          (q: any) => q && String(q.id) !== questionId
        ),
        updatedAt: new Date().toISOString(),
      });
      db.examBanks[idx] = updatedBank;
    }
    saveDatabase();
    return res.json({
      success: true,
      bank: updatedBank,
      deletedQuestionId: questionId,
      deletedQuestionIds: db.deletedExamQuestionIds,
    });
  });

  // Delete a Question Bank permanently and tombstone it (Manager Only)
  app.delete('/api/exams/banks/:id', (req, res) => {
    if (!requireManagerExamAuth(req, res)) return;
    const bankId = String(req.params.id || '');
    if (!Array.isArray(db.deletedExamBankIds)) db.deletedExamBankIds = [];
    if (bankId && !db.deletedExamBankIds.includes(bankId)) {
      db.deletedExamBankIds.push(bankId);
    }
    for (const [jKey, jVal] of examExtractionJobs.entries()) {
      if (jVal.bankId === bankId) {
        examExtractionJobs.delete(jKey);
      }
    }
    if (!Array.isArray(db.examBanks)) db.examBanks = [];
    db.examBanks = db.examBanks.filter((b: any) => b && b.id !== bankId);
    saveDatabase();
    return res.json({
      success: true,
      deletedBankId: bankId,
      banks: getActiveExamBanks(),
      deletedBankIds: db.deletedExamBankIds,
    });
  });

  // Step 1: Initialize fast extraction job (supports exact verbatim text mode + native PDF/image AI mode)
  app.post('/api/exams/start-extraction', (req, res) => {
    if (!requireManagerExamAuth(req, res)) return;
    try {
      const now = Date.now();
      for (const [k, j] of examExtractionJobs.entries()) {
        if (now - j.createdAt > 45 * 60 * 1000) {
          examExtractionJobs.delete(k);
        }
      }

      const {
        title,
        grade = 'ثاني متوسط',
        subject = 'العلوم',
        sourceFileName = 'ملف_أسئلة',
        rawText = '',
        files = [],
        appendToBankId = '',
        parseMode = 'ai',
      } = req.body || {};

      const uploadedFiles: Array<{ fileName: string; mimeType: string; base64Data: string }> = Array.isArray(files)
        ? files
        : [];

      let combinedExtractedText = String(rawText || '').trim();
      const nonTextBinaryFiles: Array<{ mimeType: string; base64Data: string; fileName: string }> = [];
      let detectedTotalPdfPages = 0;

      for (const f of uploadedFiles) {
        if (!f || !f.base64Data) continue;
        const fName = String(f.fileName || 'file');
        const mime = String(f.mimeType || '').toLowerCase();
        const b64Clean = String(f.base64Data).includes(',') ? String(f.base64Data).split(',')[1] : String(f.base64Data);
        const buf = Buffer.from(b64Clean, 'base64');

        if (fName.toLowerCase().endsWith('.docx') || mime.includes('wordprocessingml')) {
          const docxText = extractTextFromDocxBuffer(buf);
          if (docxText) {
            combinedExtractedText = combinedExtractedText ? `${combinedExtractedText}\n\n${docxText}` : docxText;
          } else {
            return res.status(400).json({
              error: `تعذر قراءة ملف الوورد (${fName}). تأكد أنه بصيغة .docx صالحة أو احفظه بصيغة PDF ثم أعد المحاولة.`,
            });
          }
        } else if (mime.startsWith('text/') || /\.(txt|csv|md|json)$/i.test(fName)) {
          const decoded = buf.toString('utf-8').trim();
          if (decoded) {
            combinedExtractedText = combinedExtractedText ? `${combinedExtractedText}\n\n${decoded}` : decoded;
          }
        } else if (mime === 'application/pdf' || fName.toLowerCase().endsWith('.pdf')) {
          const pageCount = countPdfPagesInBuffer(buf);
          const pdfText = extractTextFromPdfBuffer(buf);
          const verbatimCount = pdfText ? parseExamQuestionsVerbatimServer(pdfText).length : 0;
          const hasEmbeddedImages = /\/Subtype\s*\/Image\b/.test(buf.toString('latin1'));
          const lowTextForMultiPage = pageCount >= 2 && pdfText.length / pageCount < 220;

          // Only use raw PDF text stream in explicit verbatim mode when PDF has clean, complete, non-image logical text;
          // otherwise send the real PDF to Gemini Vision page-by-page so ALL questions, tables & Arabic letters render cleanly!
          if (
            parseMode === 'verbatim' &&
            pdfText &&
            verbatimCount > 0 &&
            !(hasEmbeddedImages && lowTextForMultiPage)
          ) {
            combinedExtractedText = combinedExtractedText ? `${combinedExtractedText}\n\n${pdfText}` : pdfText;
          } else {
            detectedTotalPdfPages += pageCount;
            nonTextBinaryFiles.push({
              mimeType: 'application/pdf',
              base64Data: b64Clean,
              fileName: fName,
            });
          }
        } else if (mime.startsWith('image/') || /\.(png|jpe?g|webp|gif)$/i.test(fName)) {
          nonTextBinaryFiles.push({
            mimeType: mime.startsWith('image/') ? mime : 'image/png',
            base64Data: b64Clean,
            fileName: fName,
          });
        }
      }

      if (!combinedExtractedText && nonTextBinaryFiles.length === 0) {
        return res.status(400).json({
          error: 'يرجى رفع ملف أسئلة (PDF أو Word .docx أو TXT أو صور صفحات) أو لصق نص الأسئلة.',
        });
      }

      if (nonTextBinaryFiles.length > 0 && !process.env.GEMINI_API_KEY) {
        return res.status(500).json({
          error: 'مفتاح الذكاء الاصطناعي غير مضبوط على الخادم. يرجى التحقق من Settings > Secrets.',
        });
      }

      if (!Array.isArray(db.examBanks)) db.examBanks = [];
      const deletedBankSet = getDeletedExamBankSet();
      let bank: any =
        appendToBankId && !deletedBankSet.has(String(appendToBankId))
          ? db.examBanks.find((b: any) => b.id === appendToBankId)
          : null;
      const isAppending = Boolean(bank);
      const seenPrompts = new Set<string>();

      if (bank) {
        for (const existingQ of bank.questions || []) {
          seenPrompts.add(normalizeExamPromptKey(existingQ.prompt, existingQ.options, existingQ.matchingRight));
        }
        bank.extractionComplete = false;
        bank.updatedAt = new Date().toISOString();
      } else {
        const cleanTitle =
          String(title || '').trim() ||
          String(sourceFileName || '').replace(/\.[^.]+$/, '') ||
          `بنك أسئلة ${subject} - ${grade}`;
        bank = {
          id: `bank_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
          title: cleanTitle,
          grade: String(grade),
          subject: String(subject),
          sourceFileName: String(sourceFileName || 'ملف_أسئلة'),
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
          questions: [],
          extractionComplete: false,
        };
      }

      // Immediate 100% Verbatim Text Parsing mode (preserves exact wording/options of pasted/DOCX/TXT text)
      if (parseMode === 'verbatim' && combinedExtractedText && nonTextBinaryFiles.length === 0) {
        const parsedQs = parseExamQuestionsVerbatimServer(combinedExtractedText);
        if (parsedQs.length === 0) {
          return res.status(400).json({
            error: 'لم يتم التعرف على أسئلة واضحة في النص. تأكد من كتابة الأسئلة بشكل واضح أو استخدم وضع الذكاء الاصطناعي.',
          });
        }
        for (const q of parsedQs) {
          const key = normalizeExamPromptKey(q.prompt, q.options, q.matchingRight);
          if (!seenPrompts.has(key)) {
            seenPrompts.add(key);
            bank.questions.push(q);
          }
        }
        bank.extractionComplete = true;
        bank.updatedAt = new Date().toISOString();
        if (!isAppending) {
          db.examBanks.unshift(bank);
        }
        saveDatabase();
        return res.json({
          success: true,
          immediateComplete: true,
          jobId: null,
          bankId: bank.id,
          bank,
          mode: 'verbatim',
          totalStepsEstimated: 1,
        });
      }

      if (!process.env.GEMINI_API_KEY) {
        return res.status(500).json({
          error: 'مفتاح الذكاء الاصطناعي غير مضبوط على الخادم. يرجى التحقق من Settings > Secrets.',
        });
      }

      if (isAppending) saveDatabase();
      const jobId = `job_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;

      if (combinedExtractedText && nonTextBinaryFiles.length === 0) {
        const textChunks = splitExamTextIntoChunks(combinedExtractedText, 2600);
        examExtractionJobs.set(jobId, {
          jobId,
          bankId: bank.id,
          pendingBank: isAppending ? undefined : bank,
          mode: 'text_chunks',
          textChunks,
          nextIndex: 0,
          completedSteps: 0,
          totalStepsEstimated: Math.max(1, textChunks.length),
          lastQuestionHint: '',
          recentPrompts: [],
          consecutiveEmpty: 0,
          seenPrompts,
          createdAt: now,
        });
        return res.json({
          success: true,
          jobId,
          bankId: bank.id,
          bank,
          mode: 'text_chunks',
          totalStepsEstimated: textChunks.length,
        });
      }

      const allImages = nonTextBinaryFiles.every((f) => f.mimeType.startsWith('image/'));
      if (allImages) {
        const totalSteps = Math.max(1, Math.ceil(nonTextBinaryFiles.length / 2));
        examExtractionJobs.set(jobId, {
          jobId,
          bankId: bank.id,
          pendingBank: isAppending ? undefined : bank,
          mode: 'image_batches',
          files: nonTextBinaryFiles,
          nextIndex: 0,
          completedSteps: 0,
          totalStepsEstimated: totalSteps,
          lastQuestionHint: '',
          recentPrompts: [],
          consecutiveEmpty: 0,
          seenPrompts,
          createdAt: now,
        });
        return res.json({
          success: true,
          jobId,
          bankId: bank.id,
          bank,
          mode: 'image_batches',
          totalStepsEstimated: totalSteps,
        });
      }

      // PDF deterministic page-by-page extraction (1 page/batch for <= 12 pages, 2 pages/batch for > 12 pages)
      const isSinglePdfJob =
        nonTextBinaryFiles.length === 1 && nonTextBinaryFiles[0].mimeType === 'application/pdf';
      const buildPageRanges = (totalPages: number): Array<{ startPage: number; endPage: number }> => {
        const ranges: Array<{ startPage: number; endPage: number }> = [];
        const step = totalPages <= 12 ? 1 : 2;
        for (let p = 1; p <= totalPages; p += step) {
          ranges.push({ startPage: p, endPage: Math.min(totalPages, p + step - 1) });
        }
        return ranges;
      };

      const initialPageRanges =
        isSinglePdfJob && detectedTotalPdfPages >= 1 ? buildPageRanges(detectedTotalPdfPages) : undefined;
      const pdfSizeMb = nonTextBinaryFiles.reduce((sum, f) => sum + (f.base64Data.length * 0.75) / (1024 * 1024), 0);
      const estimatedPdfBatches = initialPageRanges
        ? initialPageRanges.length
        : Math.max(2, Math.min(18, Math.ceil(pdfSizeMb * 3) + 2));

      examExtractionJobs.set(jobId, {
        jobId,
        bankId: bank.id,
        pendingBank: isAppending ? undefined : bank,
        mode: 'file_iterative',
        textChunks: combinedExtractedText ? splitExamTextIntoChunks(combinedExtractedText, 2600) : undefined,
        files: nonTextBinaryFiles,
        pageRanges: initialPageRanges,
        totalPages: detectedTotalPdfPages > 0 ? detectedTotalPdfPages : undefined,
        nextIndex: 0,
        completedSteps: 0,
        totalStepsEstimated: estimatedPdfBatches,
        lastQuestionHint: '',
        recentPrompts: [],
        consecutiveEmpty: 0,
        seenPrompts,
        createdAt: now,
      });

      return res.json({
        success: true,
        jobId,
        bankId: bank.id,
        bank,
        mode: 'file_iterative',
        totalStepsEstimated: estimatedPdfBatches,
      });
    } catch (err: any) {
      console.error('Error in /api/exams/start-extraction:', err);
      return res.status(500).json({ error: 'حدث خطأ أثناء تجهيز الملف للاستخراج.' });
    }
  });

  // Step 2: Process a batch cleanly (uses model fallback gemini-4-hydrogen -> gemini-3.1-flash-lite)
  app.post('/api/exams/extract-next-batch', async (req, res) => {
    if (!requireManagerExamAuth(req, res)) return;
    try {
      const apiKey = process.env.GEMINI_API_KEY;
      if (!apiKey) {
        return res.status(500).json({ error: 'مفتاح الذكاء الاصطناعي غير متوفر.' });
      }

      const { jobId, batchIndex } = req.body || {};
      const job = examExtractionJobs.get(String(jobId || ''));
      if (!job) {
        return res.status(404).json({ error: 'انتهت جلسة الاستخراج أو لم يتم العثور عليها.' });
      }

      if (getDeletedExamBankSet().has(job.bankId)) {
        examExtractionJobs.delete(job.jobId);
        return res.status(410).json({ error: 'تم حذف بنك الأسئلة نهائياً.' });
      }

      if (!Array.isArray(db.examBanks)) db.examBanks = [];
      const bank = db.examBanks.find((b: any) => b.id === job.bankId) || job.pendingBank;
      if (!bank) {
        examExtractionJobs.delete(job.jobId);
        return res.status(404).json({ error: 'لم يتم العثور على بنك الأسئلة المرتبط.' });
      }

      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
      });

      const responseSchema = {
        type: Type.OBJECT,
        properties: {
          questions: {
            type: Type.ARRAY,
            description: 'قائمة الأسئلة المستخرجة حرفياً دون أي اختصار أو إعادة صياغة',
            items: {
              type: Type.OBJECT,
              properties: {
                questionType: {
                  type: Type.STRING,
                  enum: ['mcq', 'true_false', 'matching', 'fill_blank', 'essay', 'ordering', 'word_bank'],
                  description:
                    'mcq: اختيار من متعدد | true_false: صح وخطأ | matching: مزاوجة/توصيل | fill_blank: أكمل الفراغ | essay: مقالي/علل/اشرح/مسألة | ordering: ترتيب | word_bank: صندوق الكلمات',
                },
                prompt: {
                  type: Type.STRING,
                  description: 'نص السؤال حرفياً بالضبط كلمة بكلمة كما ورد في الملف (فقط احذف رقم السؤال من البداية)',
                },
                options: {
                  type: Type.ARRAY,
                  items: { type: Type.STRING },
                  description: 'جميع خيارات الاختيار من متعدد حرفياً بالضبط (بدون حرف أ، ب، ج، د) أو كلمات الصندوق أو الترتيب أو العمود الأول للمزاوجة',
                },
                matchingRight: {
                  type: Type.ARRAY,
                  items: { type: Type.STRING },
                  description: 'عناصر العمود الثاني إذا كان السؤال من نوع مزاوجة',
                },
                correctAnswer: {
                  type: Type.STRING,
                  description:
                    'الإجابة الصحيحة: للاختيار من متعدد اكتب النص الكامل للخيار الصحيح كما في options، ولصح/خطأ اكتب "صح" أو "خطأ" فقط، وللمقالي والفراغ اكتب الإجابة النموذجية المختصرة.',
                },
                sourceNumber: {
                  type: Type.INTEGER,
                  description: 'رقم السؤال الأصلي في الملف إن وُجد',
                },
              },
              required: ['questionType', 'prompt'],
            },
          },
          hasMore: {
            type: Type.BOOLEAN,
            description: 'هل لا تزال هناك أسئلة تالية في الملف لم تُستخرج في هذه الدفعة بعد؟',
          },
          totalPagesInDocument: {
            type: Type.INTEGER,
            description: 'إجمالي عدد صفحات ملف PDF المرفق',
          },
          lastQuestionSnippet: {
            type: Type.STRING,
            description: 'نص مختصر لآخر سؤال تم استخراجه في هذه الدفعة',
          },
        },
        required: ['questions', 'hasMore'],
      };

      const systemInstruction = `أنت نظام متخصص في نسخ واستخراج أسئلة الاختبارات المدرسية (${bank.subject} - ${bank.grade}) بدقة حرفية 100% من الملفات والنصوص العربية والإنجليزية.
القواعد الصارمة:
1. النسخ الحرفي التام وسلامة الحروف: انقل نص كل سؤال (prompt) وجميع خياراته (options) حرفياً كلمة بكلمة بالضبط كما تُقرأ بالعين في الملف! اكتب الكلمات العربية متصلة وسليمة الإملاء تماماً، ويُمنع منعاً باتاً تقطيع الكلمات إلى حروف متباعدة (مثل: ب ا ل ق ص ي م) أو قلب ترتيب الحروف والكلمات (مثل: ى لوألا ةيدوعسلا). احذف فقط رقم السؤال الخارجي في بداية السطر وأحرف الخيارات (أ/ب/ج/د).
2. استخرج جميع أنواع الأسئلة الموجودة في الملف ولا تقتصر أبداً على الاختيار من متعدد! صنّف كل سؤال بدقة في نوعه الصحيح:
   - mcq: أسئلة الاختيار من متعدد فقط (ضع جميع الخيارات كاملة في options).
   - true_false: أسئلة الصواب والخطأ فقط (اترك options فارغة [] واكتب "صح" أو "خطأ" في correctAnswer).
   - matching: أسئلة التوصيل / المزاوجة (ضع العمود الأول في options والعمود الثاني في matchingRight).
   - fill_blank: أسئلة إكمال الفراغ بدون خيارات.
   - word_bank: أسئلة اختيار الكلمة من القوسين أو صندوق الكلمات (ضع الكلمات في options).
   - ordering: أسئلة الترتيب.
   - essay: الأسئلة المقالية (عرف، علل، اذكر، اشرح، قارن، وضح، مسألة، المصطلح العلمي، أجب).
3. حقل correctAnswer:
   - إذا وُجدت الإجابة أو التظليل في الملف فانقلها بالضبط، وإلا فقم بحل السؤال بدقة علمية مختصرة.
   - في mcq اكتب نص الخيار الصحيح حرفياً كما في options، وفي true_false اكتب "صح" أو "خطأ" فقط.
4. لا تخترع أي سؤال من عندك أبداً — استخرج فقط الأسئلة الموجودة فعلياً في المصدر المرسل، ولا تترك أو تسقط أي سؤال في الجداول أو الأعمدة الجانبية أو نهاية الصفحات.
5. استخرج جميع الأسئلة والفقرات بما فيها الكلمات الصغيرة والفقرات القصيرة جداً (من كلمة واحدة أو حرفين مثل: لم، لن، ما، ذا، من، كم...) والخطوط الصغيرة دون إغفال أو حذف أي عنصر.`;

      let contentsPayload: any;
      let hasMoreDeterministic: boolean | null = null;
      let usedPageRangeBatch = false;

      if (job.mode === 'text_chunks' && job.textChunks) {
        const targetIdx = typeof batchIndex === 'number' ? batchIndex : job.nextIndex++;
        const chunkText = job.textChunks[targetIdx] || '';
        if (!chunkText) {
          return res.json({
            success: true,
            bank,
            addedCount: 0,
            totalCount: bank.questions.length,
            hasMore: false,
            stepCurrent: job.completedSteps,
            stepTotal: job.totalStepsEstimated,
          });
        }
        contentsPayload = `استخرج جميع الأسئلة الموجودة في النص التالي بجميع أنواعها (الاختيار من متعدد والصح والخطأ والمقالي والمزاوجة وأكمل الفراغ والترتيب) حرفياً كلمة بكلمة دون أي تغيير في الصياغة (الدفعة ${targetIdx + 1} من ${job.textChunks.length}):\n\n${chunkText}`;
        hasMoreDeterministic = true;
      } else if (job.mode === 'image_batches' && job.files) {
        const targetStep = typeof batchIndex === 'number' ? batchIndex : Math.floor(job.nextIndex / 2);
        const startOffset = targetStep * 2;
        if (typeof batchIndex !== 'number') job.nextIndex += 2;
        const batchFiles = job.files.slice(startOffset, startOffset + 2);
        const parts: any[] = batchFiles.map((f) => ({
          inlineData: { mimeType: f.mimeType, data: f.base64Data },
        }));
        parts.push({
          text: 'اقرأ كل صورة بالكامل من الأعلى للأسفل واستخرج جميع الأسئلة الموجودة فيها بجميع أنواعها (الاختيار من متعدد، صح وخطأ، مقالي، أكمل الفراغ، مزاوجة) حرفياً كلمة بكلمة مع كتابة النص العربي متصلاً سليماً دون تباعد حروف أو قلب للكلمات.',
        });
        contentsPayload = { parts };
        hasMoreDeterministic = true;
      } else {
        // Upload PDFs once via Gemini File API so subsequent page batches run quickly without re-uploading bytes
        if (!job.uploadedFileParts && Array.isArray(job.files) && job.files.length > 0) {
          const totalBytes = job.files.reduce((acc, f) => acc + Math.floor((f.base64Data.length * 3) / 4), 0);
          if (totalBytes > 512 * 1024) {
            try {
              const uploadedParts: Array<{ fileUri: string; mimeType: string; fileName?: string }> = [];
              for (const f of job.files) {
                const buf = Buffer.from(f.base64Data, 'base64');
                const blob = new Blob([buf], { type: f.mimeType || 'application/pdf' });
                const upRes = await ai.files.upload({
                  file: blob,
                  config: { mimeType: f.mimeType || 'application/pdf', displayName: f.fileName || 'exam.pdf' },
                });
                if (upRes?.uri && (!upRes.state || upRes.state === 'ACTIVE')) {
                  uploadedParts.push({
                    fileUri: upRes.uri,
                    mimeType: f.mimeType || 'application/pdf',
                    fileName: upRes.name,
                  });
                } else {
                  uploadedParts.length = 0;
                  break;
                }
              }
              if (uploadedParts.length === job.files.length) {
                job.uploadedFileParts = uploadedParts;
              }
            } catch (uploadErr) {
              console.warn('Gemini File API upload skipped, falling back to inlineData:', (uploadErr as any)?.message || uploadErr);
            }
          }
        }

        const parts: any[] = job.uploadedFileParts && job.uploadedFileParts.length > 0
          ? job.uploadedFileParts.map((u) => ({
              fileData: { fileUri: u.fileUri, mimeType: u.mimeType },
            }))
          : (job.files || []).map((f) => ({
              inlineData: { mimeType: f.mimeType, data: f.base64Data },
            }));

        if (job.pageRanges && job.pageRanges.length > 0 && job.nextIndex < job.pageRanges.length) {
          const range = job.pageRanges[job.nextIndex];
          const totalPages = job.totalPages || job.pageRanges[job.pageRanges.length - 1].endPage;
          const pageLabel =
            range.startPage === range.endPage
              ? `الصفحة رقم ${range.startPage} فقط`
              : `الصفحات من رقم ${range.startPage} إلى رقم ${range.endPage} فقط`;
          parts.push({
            text: `اقرأ ${pageLabel} (من أصل ${totalPages} صفحات) في الملف المرفق، واستخرج **جميع الأسئلة الموجودة في ${pageLabel} بالكامل من أولها إلى آخرها دون إسقاط أو ترك أي سؤال أو قسم** (اختيار من متعدد، صح وخطأ، مزاوجة، أكمل الفراغ، صندوق الكلمات، ترتيب، مقالي...). اكتب النص العربي متصلاً وسليماً تماماً كما يُقرأ بالعين دون قلب أو تباعد حروف. لا تستخرج أسئلة من صفحات أخرى خارج هذا النطاق.`,
          });
          contentsPayload = { parts };
          job.nextIndex += 1;
          usedPageRangeBatch = true;
          hasMoreDeterministic = true;
        } else {
          const isFirst = job.nextIndex === 0;
          const isSinglePdfUnverifiedPages = isFirst && job.files?.length === 1 && !job.totalPages;
          const recentContext =
            job.recentPrompts.length > 0
              ? `\nآخر أسئلة تم استخراجها بالفعل (تجاوزها ولا تكررها): ${job.recentPrompts.map((p) => `«${p}»`).join(' ، ')}`
              : '';
          const batchPrompt = isSinglePdfUnverifiedPages
            ? `اقرأ الصفحة رقم 1 فقط من الملف المرفق واستخرج جميع الأسئلة الموجودة في الصفحة رقم 1 بالكامل دون استثناء أي سؤال، وأرجع أيضاً العدد الكلي لصفحات الملف في حقل totalPagesInDocument. اكتب النص العربي متصلاً وسليماً دون تباعد حروف أو قلب للكلمات.`
            : isFirst
            ? `هذه الدفعة الأولى: اقرأ الملف المرفق واستخرج أول 16 سؤالاً بالترتيب فقط بجميع أنواعها (اختيار من متعدد، صح وخطأ، مزاوجة، أكمل الفراغ، مقالي...) منسوخة حرفياً كلمة بكلمة دون تباعد حروف أو قلب كلمات. إذا كان يوجد أسئلة أخرى بعدها فاجعل hasMore = true، واجعل hasMore = false فقط عند انتهاء آخر سؤال في آخر صفحة من الملف.`
            : `أكمل استخراج الأسئلة من الملف المرفق. الدفعة السابقة توقفت عند السؤال: «${job.lastQuestionHint}».${recentContext}
استخرج الآن الدفعة التالية من الأسئلة التي تأتي مباشرة بعد ذلك السؤال (حتى 16 سؤالاً فقط بجميع أنواعها) منسوخة حرفياً كلمة بكلمة دون تكرار ودون تباعد حروف أو قلب كلمات. لا تجعل hasMore = false إلا بعد انتهاء آخر سؤال في آخر صفحة من الملف.`;
          parts.push({ text: batchPrompt });
          contentsPayload = { parts };
          job.nextIndex += 1;
        }
      }

      const aiRes = await generateExamAiContentWithFallback(ai, {
        contents: contentsPayload,
        systemInstruction,
        responseSchema,
      });

      const parsed = parseExamAiJsonSafe(aiRes.text || '{"questions":[],"hasMore":false}') as {
        questions: any[];
        hasMore: boolean;
        totalPagesInDocument?: number;
        lastQuestionSnippet?: string;
      };
      // Also parse raw totalPagesInDocument if valid JSON
      try {
        const rawClean = (aiRes.text || '').replace(/^```json\s*/i, '').replace(/```$/i, '').trim();
        const rawObj = JSON.parse(rawClean);
        if (typeof rawObj?.totalPagesInDocument === 'number' && rawObj.totalPagesInDocument > 1 && !job.pageRanges) {
          const tp = Math.min(40, Math.max(2, Math.floor(rawObj.totalPagesInDocument)));
          const step = tp <= 12 ? 1 : 2;
          const ranges: Array<{ startPage: number; endPage: number }> = [{ startPage: 1, endPage: 1 }];
          for (let p = 2; p <= tp; p += step) {
            ranges.push({ startPage: p, endPage: Math.min(tp, p + step - 1) });
          }
          job.pageRanges = ranges;
          job.totalPages = tp;
          job.totalStepsEstimated = ranges.length;
          usedPageRangeBatch = true;
          hasMoreDeterministic = true;
        }
      } catch {}

      const incoming = Array.isArray(parsed.questions) ? parsed.questions : [];
      const newlyAdded: any[] = [];

      if (getDeletedExamBankSet().has(job.bankId)) {
        examExtractionJobs.delete(job.jobId);
        return res.status(410).json({ error: 'تم حذف بنك الأسئلة نهائياً.' });
      }

      for (const rawQ of incoming) {
        const cleanedQ = normalizeAndClassifyQuestion(rawQ);
        if (!cleanedQ) continue;
        const key = normalizeExamPromptKey(cleanedQ.prompt, cleanedQ.options, cleanedQ.matchingRight);
        if (job.seenPrompts.has(key)) continue;
        job.seenPrompts.add(key);
        newlyAdded.push(cleanedQ);
      }

      job.completedSteps += 1;
      if (newlyAdded.length > 0) {
        if (!db.examBanks.some((b: any) => b.id === bank.id)) {
          db.examBanks.unshift(bank);
          job.pendingBank = undefined;
        }
        const liveBank = db.examBanks.find((b: any) => b.id === bank.id) || bank;
        liveBank.questions.push(...newlyAdded);
        job.consecutiveEmpty = 0;
        const lastQ = newlyAdded[newlyAdded.length - 1];
        job.lastQuestionHint = String(parsed.lastQuestionSnippet || lastQ.prompt).slice(0, 140);
        job.recentPrompts = newlyAdded.slice(-3).map((q) => String(q.prompt).slice(0, 80));
      } else {
        job.consecutiveEmpty += 1;
      }

      let hasMore = false;
      if (usedPageRangeBatch && job.pageRanges) {
        hasMore = job.completedSteps < job.pageRanges.length;
        job.totalStepsEstimated = job.pageRanges.length;
      } else if (hasMoreDeterministic !== null) {
        hasMore = job.completedSteps < job.totalStepsEstimated;
      } else {
        const maxPdfBatches = 30;
        hasMore = Boolean(parsed.hasMore) && job.consecutiveEmpty < 3 && job.nextIndex < maxPdfBatches;
      }

      const activeBankRef = db.examBanks.find((b: any) => b.id === bank.id) || bank;
      activeBankRef.extractionComplete = !hasMore;
      activeBankRef.updatedAt = new Date().toISOString();

      if (db.examBanks.some((b: any) => b.id === bank.id)) {
        saveDatabase();
      }

      if (!hasMore) {
        if (Array.isArray(job.uploadedFileParts)) {
          for (const u of job.uploadedFileParts) {
            if (u.fileName) {
              ai.files.delete({ name: u.fileName }).catch(() => {});
            }
          }
        }
        examExtractionJobs.delete(job.jobId);
      }

      return res.json({
        success: true,
        bank: activeBankRef,
        addedCount: newlyAdded.length,
        totalCount: activeBankRef.questions.length,
        hasMore,
        stepCurrent: job.completedSteps,
        stepTotal: Math.max(job.totalStepsEstimated, job.completedSteps),
      });
    } catch (err: any) {
      console.error('Error in /api/exams/extract-next-batch:', err);
      const rawMsg = String(err?.message || '');
      const isKeyError =
        rawMsg.includes('API_KEY_INVALID') || rawMsg.includes('PERMISSION_DENIED') || rawMsg.includes('403');
      const isDailyQuota = rawMsg.includes('429') || rawMsg.includes('RESOURCE_EXHAUSTED');
      const isTransientOverload = rawMsg.includes('503') || rawMsg.includes('UNAVAILABLE');
      const status = isDailyQuota ? 429 : isTransientOverload ? 503 : 500;
      return res.status(status).json({
        error: isKeyError
          ? 'يرجى التحقق من مفتاح Gemini API في Settings > Secrets.'
          : isDailyQuota
          ? 'تم استنفاد الحصة اليومية المجانية لخادم الذكاء الاصطناعي (20 طلباً يومياً). يمكنك تفعيل مفتاح مدفوع في Settings > Secrets لزيادة الحصة، أو استخدام وضع النسخ الحرفي المباشر ولصق الإجابات فوراً.'
          : isTransientOverload
          ? 'خادم الذكاء الاصطناعي مزدحم مؤقتاً، تم حفظ الأسئلة المستخرجة حتى الآن. يمكنك إعادة المحاولة بعد ثوانٍ.'
          : 'تعذر إكمال الدفعة الحالية من الاستخراج، تم حفظ الأسئلة السابقة بأمان.',
      });
    }
  });

  // Step 3: Solve unanswered questions OR map manager-pasted answer key instantly
  app.post('/api/exams/solve-answers', async (req, res) => {
    if (!requireManagerExamAuth(req, res)) return;
    try {
      const { bankId, pastedAnswerKey = '', overwriteExisting = false, questionIds } = req.body || {};
      if (!Array.isArray(db.examBanks)) db.examBanks = [];
      const bank = db.examBanks.find((b: any) => b.id === String(bankId || ''));
      if (!bank || !Array.isArray(bank.questions)) {
        return res.status(404).json({ error: 'لم يتم العثور على بنك الأسئلة.' });
      }

      const targetIds: string[] | undefined =
        Array.isArray(questionIds) && questionIds.length > 0 ? questionIds.map(String) : undefined;
      const manualKeyTrimmed = String(pastedAnswerKey || '').trim();

      // 1. Always attempt instant deterministic matching FIRST when manager pasted answers!
      if (manualKeyTrimmed) {
        const directRes = applyManualAnswerKeyServer(bank.questions, manualKeyTrimmed, targetIds);
        if (directRes.matchedCount > 0) {
          bank.questions = directRes.updatedQuestions;
          bank.updatedAt = new Date().toISOString();
          saveDatabase();
          return res.json({ success: true, bank, updatedCount: directRes.matchedCount });
        }
      }

      const apiKey = process.env.GEMINI_API_KEY;
      if (!apiKey) {
        return res.status(500).json({
          error: 'مفتاح الذكاء الاصطناعي غير مضبوط على الخادم. يمكنك كتابة الإجابات بصيغة (1- أ، 2- صح) لاعتمادها فوراً.',
        });
      }

      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
      });

      const answerSchema = {
        type: Type.OBJECT,
        properties: {
          answers: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                questionNumber: {
                  type: Type.INTEGER,
                  description: 'الرقم التسلسلي للسؤال داخل القائمة المرسلة (من 1 إلى عدد الأسئلة).',
                },
                correctAnswer: {
                  type: Type.STRING,
                  description:
                    'للصح والخطأ اكتب "صح" أو "خطأ" فقط. للاختيار من متعدد اكتب النص الكامل للخيار الصحيح كما هو في options. للمزاوجة وأكمل الفراغ والمقالي اكتب الإجابة الدقيقة المختصرة دون تركها فارغة.',
                },
              },
              required: ['questionNumber', 'correctAnswer'],
            },
          },
        },
        required: ['answers'],
      };

      const targetPool: any[] = targetIds
        ? targetIds.map((id) => bank.questions.find((q: any) => q.id === id)).filter(Boolean)
        : bank.questions;

      const targetQuestions =
        manualKeyTrimmed || overwriteExisting
          ? targetPool
          : targetPool.filter((q: any) => isBlankOrPlaceholderAnswerServer(q.correctAnswer));

      if (targetQuestions.length === 0) {
        return res.json({ success: true, bank, updatedCount: 0 });
      }

      const parseSolveAnswersJsonSafe = (rawText: string): any[] => {
        const cleaned = (rawText || '')
          .replace(/^```json\s*/i, '')
          .replace(/^```\s*/i, '')
          .replace(/```$/i, '')
          .trim();
        if (!cleaned) return [];
        try {
          const parsed = JSON.parse(cleaned);
          return Array.isArray(parsed?.answers) ? parsed.answers : [];
        } catch {
          let cursor = cleaned.length;
          for (let attempt = 0; attempt < 12; attempt++) {
            const lastBrace = cleaned.lastIndexOf('}', cursor - 1);
            if (lastBrace <= 0) break;
            const candidateSlice = cleaned.slice(0, lastBrace + 1).replace(/,\s*$/, '');
            try {
              const recovered = JSON.parse(`${candidateSlice}]}`);
              if (Array.isArray(recovered?.answers) && recovered.answers.length > 0) {
                return recovered.answers;
              }
            } catch {
              // keep scanning earlier closing brace
            }
            cursor = lastBrace;
          }
          return [];
        }
      };

      const answerMap = new Map<string, string>();
      const letters = ['أ', 'ب', 'ج', 'د', 'هـ', 'و'];
      let lastBatchErr: any = null;

      const solveBatchWithAi = async (batch: any[], isStrictRetry: boolean) => {
        const singleRowMatchingCount = batch.filter(
          (q: any) => q.questionType === 'matching' && (!Array.isArray(q.options) || q.options.length < 2)
        ).length;

        const qSummaryText = batch
          .map((q: any, bIdx: number) => {
            const optsStr =
              Array.isArray(q.options) && q.options.length > 0
                ? `\n  ${q.questionType === 'matching' ? 'العمود (أ)' : 'الخيارات'}: ` +
                  q.options.map((o: string, oi: number) => `(${letters[oi] || oi + 1}) ${o}`).join(' | ')
                : '';
            const showMatchRight =
              Array.isArray(q.matchingRight) &&
              q.matchingRight.length > 0 &&
              (Array.isArray(q.options) && q.options.length >= 2 || singleRowMatchingCount <= 1);
            const matchRightStr = showMatchRight
              ? '\n  العمود (ب): ' +
                q.matchingRight.map((r: string, ri: number) => `(${ri + 1}) ${r}`).join(' | ')
              : '';
            return `[سؤال رقم ${bIdx + 1}] (${q.questionType}): ${q.prompt}${optsStr}${matchRightStr}`;
          })
          .join('\n');

        const mustSolveLine = isStrictRetry
          ? `تنبيه إلزامي: أجب على جميع الأسئلة من رقم 1 إلى رقم ${batch.length} بالكامل دون ترك أي سؤال أو تخطيه أبداً (يجب أن يكون عدد الإجابات ${batch.length} بالضبط).`
          : `تنبيه مهم: أعد إجابة لكل سؤال من رقم 1 إلى رقم ${batch.length} بالترتيب دون ترك أي سؤال ناقص.`;

        const promptText = manualKeyTrimmed
          ? `طابق الإجابات المرفقة من المدير مع الأسئلة التالية بدقة تامة.
${mustSolveLine}
نموذج الإجابات المرسل من المدير:
"""
${manualKeyTrimmed}
"""

قائمة الأسئلة:
${qSummaryText}

قاعدة مهمة: إذا أعطى المدير حرف خيار مثل (أ أو ب أو ج أو د) فاكتب النص الكامل لذلك الخيار من السؤال في correctAnswer، وإذا كان صح/خطأ فاكتب "صح" أو "خطأ" فقط.`
          : `أجب بدقة علمية عن جميع الأسئلة المدرسية التالية لمادة (${bank.subject} - ${bank.grade}):
${mustSolveLine}

${qSummaryText}

قواعد الإجابة الصارمة:
- لأسئلة اختيار من متعدد (mcq): اختر الإجابة الصحيحة واكتب نص الخيار بالضبط كما هو مذكور في الخيارات.
- لأسئلة صح وخطأ (true_false): اكتب "صح" أو "خطأ" فقط.
- لأسئلة المزاوجة (matching): إذا وُجد عمود (أ) وعمود (ب) متعددا الصفوف فاكتب أزواج التوصيل واضحة مثل (1-3، 2-1، ...)، وإذا كان سؤال مزاوجة بصف واحد فاكتب المعنى أو المقابل الصحيح الدقيق له دون تركه فارغاً.
- لأسئلة أكمل الفراغ والمقالي والترتيب وبنك الكلمات: اكتب الإجابة النموذجية المختصرة والدقيقة دون ترك أي سؤال فارغاً.`;

        const aiRes = await generateExamAiContentWithFallback(ai, {
          contents: promptText,
          responseSchema: answerSchema,
        });

        const parsedAnswers = parseSolveAnswersJsonSafe(aiRes.text || '');
        if (parsedAnswers.length > 0) {
          parsedAnswers.forEach((item: any, arrIdx: number) => {
            if (!item || isBlankOrPlaceholderAnswerServer(item.correctAnswer)) return;
            const rawNum = Number(item.questionNumber);
            let targetQ: any = null;
            if (!Number.isNaN(rawNum) && rawNum >= 1 && rawNum <= batch.length) {
              targetQ = batch[rawNum - 1];
            } else if (item.questionId) {
              targetQ = batch.find((q) => String(q.id) === String(item.questionId));
            } else if (parsedAnswers.length === batch.length) {
              targetQ = batch[arrIdx];
            }
            if (!targetQ) return;
            const resolved = resolveAnswerForQuestionObject(targetQ, String(item.correctAnswer));
            if (resolved && !isBlankOrPlaceholderAnswerServer(resolved)) {
              answerMap.set(String(targetQ.id), resolved);
            }
          });
        }
      };

      const runBatchesSequentially = async (questionsList: any[], batchSize: number, isStrictRetry: boolean) => {
        for (let i = 0; i < questionsList.length; i += batchSize) {
          const batch = questionsList.slice(i, i + batchSize);
          try {
            await solveBatchWithAi(batch, isStrictRetry);
          } catch (batchErr: any) {
            lastBatchErr = batchErr;
            console.warn(`Solve batch (${batch.length} qs, retry=${isStrictRetry}) encountered error:`, batchErr?.message || batchErr);
            const msg = String(batchErr?.message || '');
            // Stop issuing further retry calls immediately on hard daily quota exhaustion
            if (msg.includes('API_KEY_INVALID') || msg.includes('PERMISSION_DENIED') || msg.includes('403') || msg.includes('429') || msg.includes('RESOURCE_EXHAUSTED')) {
              break;
            }
          }
          if (i + batchSize < questionsList.length) {
            await new Promise((r) => setTimeout(r, 120));
          }
        }
      };

      // Pass 1: clean sequential batches of 10 (prevents 503 burst drops & truncation)
      await runBatchesSequentially(targetQuestions, 10, false);

      // Targeted sequential retry passes if ANY question was skipped or unresolved
      const retryBatchSizes = [4, 1];
      for (const rSize of retryBatchSizes) {
        const stillMissing = targetQuestions.filter((q: any) => !answerMap.has(String(q.id)));
        if (stillMissing.length === 0) break;
        const errMsg = String(lastBatchErr?.message || '');
        if (errMsg.includes('API_KEY_INVALID') || errMsg.includes('429') || errMsg.includes('RESOURCE_EXHAUSTED')) {
          break;
        }
        await runBatchesSequentially(stillMissing, rSize, true);
      }

      if (getDeletedExamBankSet().has(bank.id)) {
        return res.status(410).json({ error: 'تم حذف بنك الأسئلة.' });
      }
      const liveBank = db.examBanks.find((b: any) => b.id === bank.id);
      if (!liveBank) {
        return res.status(404).json({ error: 'لم يتم العثور على بنك الأسئلة.' });
      }
      const deletedQSet = new Set<string>([
        ...getDeletedExamQuestionSet(),
        ...(Array.isArray(liveBank.deletedQuestionIds) ? liveBank.deletedQuestionIds : []),
      ]);

      let updatedCount = 0;
      liveBank.questions = (Array.isArray(liveBank.questions) ? liveBank.questions : [])
        .filter((q: any) => q && q.id && !deletedQSet.has(String(q.id)))
        .map((q: any) => {
          const rawAns = answerMap.get(String(q.id));
          if (!rawAns) return q;
          const cleanedAns = resolveAnswerForQuestionObject(q, rawAns);
          if (!cleanedAns || isBlankOrPlaceholderAnswerServer(cleanedAns)) return q;
          updatedCount++;
          return { ...q, correctAnswer: cleanedAns };
        });

      if (updatedCount > 0) {
        liveBank.updatedAt = new Date().toISOString();
        saveDatabase();
      } else if (lastBatchErr) {
        throw lastBatchErr;
      }

      const remainingUnansweredCount = targetQuestions.filter((q: any) => !answerMap.has(String(q.id))).length;
      return res.json({ success: true, bank: liveBank, updatedCount, remainingUnansweredCount });
    } catch (err: any) {
      console.error('Error in /api/exams/solve-answers:', err);
      const rawMsg = String(err?.message || '');
      const isKeyError =
        rawMsg.includes('API_KEY_INVALID') || rawMsg.includes('PERMISSION_DENIED') || rawMsg.includes('403');
      const isDailyQuota = rawMsg.includes('429') || rawMsg.includes('RESOURCE_EXHAUSTED');
      const isTransientOverload = rawMsg.includes('503') || rawMsg.includes('UNAVAILABLE');
      const status = isDailyQuota ? 429 : isTransientOverload ? 503 : 500;
      return res.status(status).json({
        error: isKeyError
          ? 'يرجى التحقق من مفتاح Gemini API في Settings > Secrets.'
          : isDailyQuota
          ? 'تم استنفاد الحصة اليومية المجانية لخادم الذكاء الاصطناعي (20 طلباً يومياً). يمكنك تفعيل مفتاح مدفوع في Settings > Secrets أو استخدام «إعطاء / لصق الإجابات» يدوياً لاعتمادها فوراً.'
          : isTransientOverload
          ? 'خادم الذكاء الاصطناعي مزدحم مؤقتاً. يمكنك استخدام «إعطاء / لصق الإجابات» يدوياً أو إعادة المحاولة بعد ثوانٍ.'
          : 'تعذر إكمال حل الإجابات حالياً، يرجى المحاولة مرة أخرى.',
      });
    }
  });

  // =========================================================================
  // SELF-QUIZ SYSTEM ("اختبر نفسك") — STUDENT TAKING, ACCESS CONTROL & MANAGER RESULTS
  // =========================================================================

  const sanitizeQuizQuestionServer = (q: any, fallbackIdx = 0) => {
    const allowedTypes = new Set(['mcq', 'true_false', 'matching', 'fill_blank', 'essay', 'ordering', 'word_bank']);
    const rawType = String(q?.questionType || q?.type || '').trim();
    const qType = allowedTypes.has(rawType) ? rawType : 'mcq';
    const prompt = String(q?.prompt || '').trim();
    if (!prompt) return null;
    const rawOpts = Array.isArray(q?.options)
      ? q.options.map((o: any) => String(o || '').trim()).filter(Boolean)
      : [];
    const rawMatchRight = Array.isArray(q?.matchingRight)
      ? q.matchingRight.map((o: any) => String(o || '').trim()).filter(Boolean)
      : [];
    const points = typeof q?.points === 'number' && q.points > 0 ? Math.min(100, q.points) : 1;
    const id = String(q?.id || `sq_${Date.now()}_${fallbackIdx}_${Math.random().toString(36).slice(2, 6)}`);
    const rawAns = String(q?.correctAnswer || '').trim();
    const resolvedAns = rawAns
      ? resolveAnswerForQuestionObject({ questionType: qType, options: rawOpts, matchingRight: rawMatchRight }, rawAns) || rawAns
      : '';
    return {
      id,
      questionType: qType,
      prompt,
      options: qType === 'true_false' ? ['صح', 'خطأ'] : rawOpts,
      matchingRight: rawMatchRight,
      correctAnswer: resolvedAns,
      points,
    };
  };

  const toPublicQuizDto = (qz: any) => ({
    id: qz.id,
    title: qz.title,
    subject: qz.subject,
    grade: qz.grade,
    accessMode: qz.accessMode === 'registered_only' ? 'registered_only' : 'public',
    isPublished: qz.isPublished !== false,
    createdAt: qz.createdAt,
    updatedAt: qz.updatedAt,
    questions: (Array.isArray(qz.questions) ? qz.questions : []).map((q: any) => {
      const { correctAnswer: _secret, ...rest } = q;
      return rest;
    }),
  });

  const verifyQuizAccessServer = (
    quiz: any,
    payload: { studentId?: string; username?: string; password?: string; studentFullName?: string },
    managerHeaderCode?: string
  ): { allowed: boolean; resolvedName: string; student?: any; reason?: string } => {
    const cleanFullName = String(payload.studentFullName || '').trim();
    const expectedMgr = normalizeDigitsServer(String(db.config?.managerSchoolCode || '67890').trim());
    let decodedMgrHeader = String(managerHeaderCode || '').trim();
    try {
      decodedMgrHeader = decodeURIComponent(decodedMgrHeader);
    } catch {}
    if (decodedMgrHeader && normalizeDigitsServer(decodedMgrHeader) === expectedMgr) {
      return {
        allowed: true,
        resolvedName: cleanFullName || 'مدير المنصة (معاينة)',
      };
    }

    if (!cleanFullName || cleanFullName.length < 2) {
      return { allowed: false, resolvedName: '', reason: 'يرجى كتابة اسمك الكامل قبل بدء الاختبار.' };
    }

    if (quiz.accessMode !== 'registered_only') {
      return { allowed: true, resolvedName: cleanFullName };
    }

    const deletedStdSet = new Set<string>(db.deletedStudentIds || []);
    const activeStudents = (db.students || []).filter((s: any) => s && s.id && !deletedStdSet.has(s.id));
    if (activeStudents.length === 0) {
      return {
        allowed: false,
        resolvedName: cleanFullName,
        reason: 'هذا الاختبار مخصص للطلاب المسجلين لدى الإدارة، ولا يوجد طلاب مسجلون حالياً.',
      };
    }

    const providedId = String(payload.studentId || '').trim();
    const providedUser = String(payload.username || '').trim();
    const providedPass = normalizeDigitsServer(String(payload.password || '').trim());

    let matchedStudent: any = null;
    if (providedId && providedId !== 'std-school-code') {
      matchedStudent = activeStudents.find((s: any) => String(s.id) === providedId) || null;
    }

    if (!matchedStudent && providedUser && providedPass) {
      const normUser = normalizeArabicCompareServer(providedUser);
      matchedStudent =
        activeStudents.find((s: any) => {
          const unameMatch = String(s.username || '').trim().toLowerCase() === providedUser.toLowerCase();
          const nameMatch = normalizeArabicCompareServer(String(s.fullName || '')) === normUser;
          const passMatch = normalizeDigitsServer(String(s.password || '').trim()) === providedPass;
          return (unameMatch || nameMatch) && passMatch;
        }) || null;
    }

    if (!matchedStudent) {
      return {
        allowed: false,
        resolvedName: cleanFullName,
        reason: 'هذا الاختبار خاص بالطلاب المسجلين لدى المدير فقط. يرجى إدخال اسم المستخدم وكلمة المرور المسجلة لك.',
      };
    }

    return {
      allowed: true,
      resolvedName: cleanFullName || String(matchedStudent.fullName || '').trim(),
      student: matchedStudent,
    };
  };

  const gradeSelfQuizQuestion = (q: any, rawUserAns: string): { isCorrect: boolean; normalizedUser: string; displayCorrect: string } => {
    const userRaw = String(rawUserAns || '').trim();
    const corrRaw = String(q?.correctAnswer || '').trim();
    if (!corrRaw) {
      return { isCorrect: false, normalizedUser: userRaw, displayCorrect: 'لم تُضبط إجابة نموذجية' };
    }

    if (q.questionType === 'true_false') {
      const uNorm = resolveAnswerForQuestionObject(q, userRaw) || userRaw;
      const cNorm = resolveAnswerForQuestionObject(q, corrRaw) || corrRaw;
      return {
        isCorrect: Boolean(uNorm) && uNorm === cNorm,
        normalizedUser: uNorm || userRaw,
        displayCorrect: cNorm || corrRaw,
      };
    }

    if (q.questionType === 'mcq') {
      const uRes = resolveAnswerForQuestionObject(q, userRaw) || userRaw;
      const cRes = resolveAnswerForQuestionObject(q, corrRaw) || corrRaw;
      const isMatch =
        Boolean(uRes) &&
        (normalizeArabicCompareServer(uRes) === normalizeArabicCompareServer(cRes) ||
          normalizeArabicCompareServer(userRaw) === normalizeArabicCompareServer(corrRaw));
      return {
        isCorrect: isMatch,
        normalizedUser: uRes || userRaw,
        displayCorrect: cRes || corrRaw,
      };
    }

    if (q.questionType === 'matching') {
      // Compare either JSON map/array or pair string
      const normPairs = (val: string) =>
        normalizeArabicCompareServer(val).replace(/[\(\)\[\]\s،,;]+/g, ' ').trim();
      const uNorm = normPairs(userRaw);
      const cNorm = normPairs(corrRaw);
      let isMatch = Boolean(uNorm && cNorm && uNorm === cNorm);
      if (!isMatch && Array.isArray(q.options) && Array.isArray(q.matchingRight) && q.options.length > 0) {
        try {
          const parsedUser = JSON.parse(userRaw);
          if (parsedUser && typeof parsedUser === 'object') {
            // Check against parsed pairs from corrRaw e.g. "أ-2، ب-1" or "1-2، 2-1"
            const letterToIdx: Record<string, number> = { أ: 1, ا: 1, ب: 2, ج: 3, د: 4, 'هـ': 5, ه: 5, و: 6, a: 1, b: 2, c: 3, d: 4 };
            const normCorrStr = normalizeDigitsServer(corrRaw);
            const expectedMap = new Map<number, string>();
            for (const m of normCorrStr.matchAll(/[\(\[]?\s*(\d+|[أابجدهوa-fA-F])\s*[\)\]]?\s*[\-\:\=\→>]+\s*[\(\[]?([^\n،,;]+?)[\)\]]?(?=\s*(?:[،,;]|$|\n))/g)) {
              const lhs = m[1].trim().toLowerCase();
              const rowIdx = /^\d+$/.test(lhs) ? parseInt(lhs, 10) - 1 : (letterToIdx[lhs] ? letterToIdx[lhs] - 1 : -1);
              if (rowIdx >= 0 && rowIdx < q.options.length) {
                const rhs = m[2].trim();
                const rhsNum = parseInt(rhs.replace(/[^\d]/g, ''), 10);
                if (!Number.isNaN(rhsNum) && rhsNum >= 1 && rhsNum <= q.matchingRight.length) {
                  expectedMap.set(rowIdx, q.matchingRight[rhsNum - 1]);
                } else {
                  expectedMap.set(rowIdx, rhs);
                }
              }
            }
            if (expectedMap.size > 0) {
              let allOk = true;
              for (const [rIdx, expText] of expectedMap.entries()) {
                const chosenText = String(parsedUser[String(rIdx)] || '').trim();
                if (normalizeArabicCompareServer(chosenText) !== normalizeArabicCompareServer(expText)) {
                  allOk = false;
                  break;
                }
              }
              isMatch = allOk;
            }
          }
        } catch {}
      }
      return {
        isCorrect: isMatch,
        normalizedUser: userRaw,
        displayCorrect: corrRaw,
      };
    }

    // fill_blank, word_bank, ordering, essay
    const uClean = normalizeArabicCompareServer(userRaw).replace(/[\.\،,;:\-_!\؟\?\s]+/g, ' ').trim();
    const cVariants = corrRaw
      .split(/\s*(?:\/|\||أو)\s*/i)
      .map((v) => normalizeArabicCompareServer(v).replace(/[\.\،,;:\-_!\؟\?\s]+/g, ' ').trim())
      .filter(Boolean);
    const isMatch =
      Boolean(uClean) &&
      cVariants.some(
        (cv) =>
          uClean === cv ||
          (cv.length >= 4 && uClean.length >= 4 && (uClean.includes(cv) || cv.includes(uClean)))
      );
    return {
      isCorrect: isMatch,
      normalizedUser: userRaw,
      displayCorrect: corrRaw,
    };
  };

  // Student-facing: list active quizzes without answers
  app.get('/api/quizzes', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Expires', '0');
    const delSet = new Set<string>(db.deletedSelfQuizIds || []);
    const active = (db.selfQuizzes || [])
      .filter((qz: any) => qz && qz.id && !delSet.has(qz.id) && qz.isPublished !== false)
      .map((qz: any) => toPublicQuizDto(qz));
    res.json({ quizzes: active });
  });

  // Student-facing: verify name and access rights (public vs registered_only) before starting quiz
  app.post('/api/quizzes/:id/verify-access', (req, res) => {
    const quizId = String(req.params.id || '');
    const delSet = new Set<string>(db.deletedSelfQuizIds || []);
    if (delSet.has(quizId)) {
      return res.status(404).json({ allowed: false, error: 'لم يتم العثور على هذا الاختبار.' });
    }
    const quiz = (db.selfQuizzes || []).find((qz: any) => qz && qz.id === quizId && qz.isPublished !== false);
    if (!quiz) {
      return res.status(404).json({ allowed: false, error: 'الاختبار غير متاح حالياً.' });
    }
    const mgrHeader = String(req.headers['x-manager-code'] || '');
    const check = verifyQuizAccessServer(quiz, req.body || {}, mgrHeader);
    if (!check.allowed) {
      return res.status(403).json({ allowed: false, error: check.reason || 'غير مصرح لك بدخول هذا الاختبار.' });
    }
    return res.json({
      allowed: true,
      resolvedFullName: check.resolvedName,
      studentId: check.student?.id,
      studentUsername: check.student?.username,
      quiz: toPublicQuizDto(quiz),
    });
  });

  // Student-facing: submit quiz answers, grade server-side, persist result, and notify manager
  app.post('/api/quizzes/:id/submit', (req, res) => {
    const quizId = String(req.params.id || '');
    const delSet = new Set<string>(db.deletedSelfQuizIds || []);
    if (delSet.has(quizId)) {
      return res.status(404).json({ error: 'لم يتم العثور على هذا الاختبار.' });
    }
    const quiz = (db.selfQuizzes || []).find((qz: any) => qz && qz.id === quizId && qz.isPublished !== false);
    if (!quiz) {
      return res.status(404).json({ error: 'الاختبار غير متاح حالياً.' });
    }
    const body = req.body || {};
    const mgrHeader = String(req.headers['x-manager-code'] || '');
    const check = verifyQuizAccessServer(quiz, body, mgrHeader);
    if (!check.allowed) {
      return res.status(403).json({ error: check.reason || 'غير مصرح لك بتسليم هذا الاختبار.' });
    }

    const answersPayload: Record<string, string> =
      body.answers && typeof body.answers === 'object' ? body.answers : {};

    const questions: any[] = Array.isArray(quiz.questions) ? quiz.questions : [];
    let score = 0;
    let totalPoints = 0;
    let correctCount = 0;
    const details: any[] = [];

    for (const q of questions) {
      const pts = typeof q.points === 'number' && q.points > 0 ? q.points : 1;
      totalPoints += pts;
      const userAns = String(answersPayload[q.id] || '').trim();
      const graded = gradeSelfQuizQuestion(q, userAns);
      if (graded.isCorrect) {
        score += pts;
        correctCount += 1;
      }
      details.push({
        questionId: q.id,
        prompt: q.prompt,
        questionType: q.questionType,
        userAnswer: graded.normalizedUser || 'لم يتم الإجابة',
        correctAnswer: graded.displayCorrect,
        isCorrect: graded.isCorrect,
        pointsEarned: graded.isCorrect ? pts : 0,
        pointsPossible: pts,
      });
    }

    const totalQuestions = questions.length;
    const percentage = totalPoints > 0 ? Math.round((score / totalPoints) * 100) : 0;
    const now = new Date();
    const attempt = {
      id: `qat_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      quizId: quiz.id,
      quizTitle: quiz.title,
      subject: quiz.subject,
      grade: quiz.grade,
      studentFullName: check.resolvedName,
      studentId: check.student?.id || (body.studentId ? String(body.studentId) : undefined),
      studentUsername: check.student?.username,
      accessMode: quiz.accessMode === 'registered_only' ? 'registered_only' : 'public',
      score,
      totalPoints,
      correctCount,
      totalQuestions,
      percentage,
      answers: details,
      submittedAt: now.toISOString(),
      submittedAtFormatted: now.toLocaleString('ar-SA', { dateStyle: 'short', timeStyle: 'short' }),
    };

    if (!Array.isArray(db.selfQuizAttempts)) db.selfQuizAttempts = [];
    db.selfQuizAttempts.unshift(attempt);
    saveDatabase();
    broadcastSyncUpdate('quizzes');

    return res.json({ success: true, attempt });
  });

  // Manager-only: list all self-quizzes (with answers) & all student attempts
  app.get('/api/manager/quizzes', (req, res) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Expires', '0');
    if (!requireManagerExamAuth(req, res)) return;
    const delQuizSet = new Set<string>(db.deletedSelfQuizIds || []);
    const delAttemptSet = new Set<string>(db.deletedSelfQuizAttemptIds || []);
    const quizzes = (db.selfQuizzes || []).filter((qz: any) => qz && qz.id && !delQuizSet.has(qz.id));
    const attempts = (db.selfQuizAttempts || []).filter((at: any) => at && at.id && !delAttemptSet.has(at.id));
    return res.json({ quizzes, attempts });
  });

  // Manager-only: create or update a self-quiz
  app.post('/api/manager/quizzes', (req, res) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Expires', '0');
    if (!requireManagerExamAuth(req, res)) return;
    try {
      const payload = req.body?.quiz || req.body;
      if (!payload || !String(payload.title || '').trim()) {
        return res.status(400).json({ error: 'يرجى كتابة عنوان الاختبار.' });
      }
      if (!Array.isArray(db.selfQuizzes)) db.selfQuizzes = [];
      if (!Array.isArray(db.deletedSelfQuizIds)) db.deletedSelfQuizIds = [];

      const id = String(payload.id || `quiz_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`);
      if (db.deletedSelfQuizIds.includes(id)) {
        return res.status(410).json({ deleted: true, error: 'تم حذف هذا الاختبار نهائياً.' });
      }

      const rawQuestions = Array.isArray(payload.questions) ? payload.questions : [];
      const cleanQuestions = rawQuestions
        .map((q: any, i: number) => sanitizeQuizQuestionServer(q, i))
        .filter(Boolean);

      if (cleanQuestions.length === 0) {
        return res.status(400).json({ error: 'يرجى إضافة سؤال واحد على الأقل قبل حفظ الاختبار.' });
      }

      const nowIso = new Date().toISOString();
      const idx = db.selfQuizzes.findIndex((qz: any) => qz && qz.id === id);
      const existing = idx >= 0 ? db.selfQuizzes[idx] : null;
      const savedQuiz = {
        id,
        title: String(payload.title).trim(),
        subject: String(payload.subject || 'العلوم').trim(),
        grade: String(payload.grade || 'ثاني متوسط').trim(),
        accessMode: payload.accessMode === 'registered_only' ? 'registered_only' : 'public',
        isPublished: payload.isPublished !== false,
        questions: cleanQuestions,
        createdAt: existing?.createdAt || payload.createdAt || nowIso,
        updatedAt: nowIso,
      };

      if (idx >= 0) {
        db.selfQuizzes[idx] = savedQuiz;
      } else {
        db.selfQuizzes.unshift(savedQuiz);
      }
      saveDatabase();
      broadcastSyncUpdate('quizzes');
      return res.json({ success: true, quiz: savedQuiz });
    } catch (err: any) {
      console.error('Error saving self quiz:', err);
      return res.status(500).json({ error: 'تعذر حفظ الاختبار.' });
    }
  });

  // Manager-only: delete a self-quiz permanently
  app.delete('/api/manager/quizzes/:id', (req, res) => {
    if (!requireManagerExamAuth(req, res)) return;
    const id = String(req.params.id || '');
    if (!Array.isArray(db.deletedSelfQuizIds)) db.deletedSelfQuizIds = [];
    if (id && !db.deletedSelfQuizIds.includes(id)) db.deletedSelfQuizIds.push(id);
    if (!Array.isArray(db.selfQuizzes)) db.selfQuizzes = [];
    db.selfQuizzes = db.selfQuizzes.filter((qz: any) => qz && qz.id !== id);
    saveDatabase();
    broadcastSyncUpdate('quizzes');
    return res.json({ success: true, deletedId: id });
  });

  // Manager-only: delete a student attempt result permanently
  app.delete('/api/manager/quiz-attempts/:id', (req, res) => {
    if (!requireManagerExamAuth(req, res)) return;
    const id = String(req.params.id || '');
    if (!Array.isArray(db.deletedSelfQuizAttemptIds)) db.deletedSelfQuizAttemptIds = [];
    if (id && !db.deletedSelfQuizAttemptIds.includes(id)) db.deletedSelfQuizAttemptIds.push(id);
    if (!Array.isArray(db.selfQuizAttempts)) db.selfQuizAttempts = [];
    db.selfQuizAttempts = db.selfQuizAttempts.filter((at: any) => at && at.id !== id);
    saveDatabase();
    broadcastSyncUpdate('quizzes');
    return res.json({ success: true, deletedId: id });
  });

  // Manager-only: extract questions directly for a Self-Quiz without adding to Exam Banks
  app.post('/api/manager/quizzes/extract', async (req, res) => {
    if (!requireManagerExamAuth(req, res)) return;
    try {
      const { subject = 'العلوم', grade = 'ثاني متوسط', rawText = '', files = [], parseMode = 'ai' } = req.body || {};
      const uploadedFiles: Array<{ fileName: string; mimeType: string; base64Data: string }> = Array.isArray(files) ? files : [];
      let combinedText = String(rawText || '').trim();
      const binaryFiles: Array<{ mimeType: string; base64Data: string; fileName: string }> = [];

      for (const f of uploadedFiles) {
        if (!f || !f.base64Data) continue;
        const fName = String(f.fileName || 'file');
        const mime = String(f.mimeType || '').toLowerCase();
        const b64Clean = String(f.base64Data).includes(',') ? String(f.base64Data).split(',')[1] : String(f.base64Data);
        const buf = Buffer.from(b64Clean, 'base64');

        if (fName.toLowerCase().endsWith('.docx') || mime.includes('wordprocessingml')) {
          const docxText = extractTextFromDocxBuffer(buf);
          if (docxText) combinedText = combinedText ? `${combinedText}\n\n${docxText}` : docxText;
          else {
            return res.status(400).json({ error: `تعذر قراءة ملف الوورد (${fName}). تأكد أنه بصيغة .docx صالحة.` });
          }
        } else if (mime.startsWith('text/') || /\.(txt|csv|md|json)$/i.test(fName)) {
          const decoded = buf.toString('utf-8').trim();
          if (decoded) combinedText = combinedText ? `${combinedText}\n\n${decoded}` : decoded;
        } else if (mime === 'application/pdf' || fName.toLowerCase().endsWith('.pdf')) {
          const pageCount = countPdfPagesInBuffer(buf);
          const pdfText = extractTextFromPdfBuffer(buf);
          const verbatimCount = pdfText ? parseExamQuestionsVerbatimServer(pdfText).length : 0;
          const hasEmbeddedImages = /\/Subtype\s*\/Image\b/.test(buf.toString('latin1'));
          const lowTextForMultiPage = pageCount >= 2 && pdfText.length / pageCount < 220;
          if (parseMode === 'verbatim' && pdfText && verbatimCount > 0 && !(hasEmbeddedImages && lowTextForMultiPage)) {
            combinedText = combinedText ? `${combinedText}\n\n${pdfText}` : pdfText;
          } else {
            binaryFiles.push({ mimeType: 'application/pdf', base64Data: b64Clean, fileName: fName });
          }
        } else if (mime.startsWith('image/') || /\.(png|jpe?g|webp|gif)$/i.test(fName)) {
          binaryFiles.push({ mimeType: mime.startsWith('image/') ? mime : 'image/png', base64Data: b64Clean, fileName: fName });
        }
      }

      if (!combinedText && binaryFiles.length === 0) {
        return res.status(400).json({ error: 'يرجى رفع ملف (PDF أو Word .docx أو TXT أو صور) أو لصق نص الأسئلة.' });
      }

      const collectedQuestions: any[] = [];
      const seenKeys = new Set<string>();
      const pushUniqueQuestion = (q: any) => {
        const cleaned = normalizeAndClassifyQuestion(q);
        if (!cleaned) return;
        const k = normalizeExamPromptKey(cleaned.prompt, cleaned.options, cleaned.matchingRight);
        if (seenKeys.has(k)) return;
        seenKeys.add(k);
        collectedQuestions.push(cleaned);
      };

      if (parseMode === 'verbatim' && combinedText && binaryFiles.length === 0) {
        const parsedQs = parseExamQuestionsVerbatimServer(combinedText);
        for (const q of parsedQs) pushUniqueQuestion(q);
      }

      if (collectedQuestions.length === 0) {
        const apiKey = process.env.GEMINI_API_KEY;
        if (!apiKey) {
          if (combinedText) {
            for (const q of parseExamQuestionsVerbatimServer(combinedText)) pushUniqueQuestion(q);
          }
          if (collectedQuestions.length === 0) {
            return res.status(500).json({ error: 'مفتاح الذكاء الاصطناعي غير مضبوط على الخادم.' });
          }
        } else {
          const ai = new GoogleGenAI({ apiKey, httpOptions: { headers: { 'User-Agent': 'aistudio-build' } } });
          const quizExtractSchema = {
            type: Type.OBJECT,
            properties: {
              questions: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    questionType: {
                      type: Type.STRING,
                      enum: ['mcq', 'true_false', 'matching', 'fill_blank', 'essay', 'ordering', 'word_bank'],
                    },
                    prompt: { type: Type.STRING },
                    options: { type: Type.ARRAY, items: { type: Type.STRING } },
                    matchingRight: { type: Type.ARRAY, items: { type: Type.STRING } },
                    correctAnswer: { type: Type.STRING },
                  },
                  required: ['questionType', 'prompt', 'correctAnswer'],
                },
              },
            },
            required: ['questions'],
          };
          const sysInst = `أنت مستخرج اختبارات مدرسية دقيق لمادة (${subject} - ${grade}).
استخرج جميع الأسئلة الموجودة في الملف أو النص حرفياً بكلمات عربية سليمة متصلة (دون تقطيع أو قلب للحروف) مع تصنيف نوع السؤال بدقة وتحديد الإجابة الصحيحة لكل سؤال:
- mcq: اكتب الخيارات كاملة في options، واكتب النص الكامل للخيار الصحيح في correctAnswer.
- true_false: اجعل options = ["صح", "خطأ"]، واكتب "صح" أو "خطأ" فقط في correctAnswer.
- matching: العمود (أ) في options والعمود (ب) في matchingRight وأزواج التوصيل مثل (1-2، 2-1) في correctAnswer.
- fill_blank / essay / ordering / word_bank: استخرج السؤال واكتب الإجابة الصحيحة المختصرة والدقيقة في correctAnswer.`;

          if (combinedText) {
            const chunks = splitExamTextIntoChunks(combinedText, 2600);
            for (const chunk of chunks) {
              const aiRes = await generateExamAiContentWithFallback(ai, {
                contents: `استخرج جميع الأسئلة من النص التالي مع تحديد إجاباتها الصحيحة:\n\n${chunk}`,
                systemInstruction: sysInst,
                responseSchema: quizExtractSchema,
              });
              const parsed = parseExamAiJsonSafe(aiRes.text || '{"questions":[]}');
              for (const q of parsed.questions || []) pushUniqueQuestion(q);
            }
          }
          if (binaryFiles.length > 0) {
            // For PDFs/Images, inspect page-by-page or batch cleanly
            for (const f of binaryFiles) {
              if (f.mimeType === 'application/pdf') {
                const buf = Buffer.from(f.base64Data, 'base64');
                const pagesCount = Math.min(20, Math.max(1, countPdfPagesInBuffer(buf)));
                if (pagesCount <= 2) {
                  const aiRes = await generateExamAiContentWithFallback(ai, {
                    contents: {
                      parts: [
                        { inlineData: { mimeType: 'application/pdf', data: f.base64Data } },
                        { text: 'اقرأ الملف بالكامل واستخرج جميع الأسئلة الموجودة فيه حرفياً مع الإجابة الصحيحة لكل سؤال.' },
                      ],
                    },
                    systemInstruction: sysInst,
                    responseSchema: quizExtractSchema,
                  });
                  const parsed = parseExamAiJsonSafe(aiRes.text || '{"questions":[]}');
                  for (const q of parsed.questions || []) pushUniqueQuestion(q);
                } else {
                  for (let p = 1; p <= pagesCount; p++) {
                    const aiRes = await generateExamAiContentWithFallback(ai, {
                      contents: {
                        parts: [
                          { inlineData: { mimeType: 'application/pdf', data: f.base64Data } },
                          { text: `اقرأ الصفحة رقم ${p} فقط من أصل ${pagesCount} صفحات واستخرج جميع الأسئلة الموجودة فيها حرفياً مع الإجابة الصحيحة لكل سؤال.` },
                        ],
                      },
                      systemInstruction: sysInst,
                      responseSchema: quizExtractSchema,
                    });
                    const parsed = parseExamAiJsonSafe(aiRes.text || '{"questions":[]}');
                    for (const q of parsed.questions || []) pushUniqueQuestion(q);
                  }
                }
              } else {
                const aiRes = await generateExamAiContentWithFallback(ai, {
                  contents: {
                    parts: [
                      { inlineData: { mimeType: f.mimeType, data: f.base64Data } },
                      { text: 'اقرأ الصورة بالكامل واستخرج جميع الأسئلة الموجودة فيها حرفياً مع الإجابة الصحيحة لكل سؤال.' },
                    ],
                  },
                  systemInstruction: sysInst,
                  responseSchema: quizExtractSchema,
                });
                const parsed = parseExamAiJsonSafe(aiRes.text || '{"questions":[]}');
                for (const q of parsed.questions || []) pushUniqueQuestion(q);
              }
            }
          }
        }
      }

      if (collectedQuestions.length === 0) {
        return res.status(400).json({ error: 'لم يتم العثور على أسئلة واضحة في الملف أو النص المرفق.' });
      }

      const finalQuestions = collectedQuestions.map((q, idx) => sanitizeQuizQuestionServer(q, idx)).filter(Boolean);
      return res.json({ success: true, questions: finalQuestions });
    } catch (err: any) {
      console.error('Error in /api/manager/quizzes/extract:', err);
      return res.status(500).json({ error: err?.message || 'حدث خطأ أثناء استخراج الأسئلة من الملف.' });
    }
  });

  // Never serve HTML for unknown /api/* endpoints
  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'API endpoint not found' });
  });

  // --- VITE DEV OR PRODUCTION STATIC SERVING ---
  const distPath = path.resolve(process.cwd(), 'dist');
  const distIndex = path.join(distPath, 'index.html');
  const hasDist = fs.existsSync(distIndex);
  const isProd = process.env.NODE_ENV === 'production' || hasDist;

  if (isProd && hasDist) {
    console.log('Serving production static build from dist/');
    app.use('/assets', express.static(path.join(distPath, 'assets'), { maxAge: '1y', immutable: true }));
    app.use(
      express.static(distPath, {
        setHeaders: (res, filePath) => {
          const base = path.basename(filePath);
          if (
            base === 'index.html' ||
            base === 'sw.js' ||
            base === 'registerSW.js' ||
            base === 'manifest.webmanifest' ||
            base.startsWith('workbox-')
          ) {
            res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
            res.setHeader('Pragma', 'no-cache');
            res.setHeader('Expires', '0');
          } else {
            res.setHeader('Cache-Control', 'public, max-age=300');
          }
        },
      })
    );
    app.get('*', (req, res) => {
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
      res.setHeader('Pragma', 'no-cache');
      res.setHeader('Expires', '0');
      res.sendFile(distIndex);
    });
  } else {
    console.log('Starting Vite development mode...');
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: process.env.DISABLE_HMR !== 'true',
        watch: process.env.DISABLE_HMR === 'true' ? null : {},
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  const server = app.listen(PORT, '0.0.0.0', () => {
    console.log(`Al-Basheer Fullstack Server is active on port ${PORT}`);
  });

  const shutdown = () => {
    console.log('Closing Al-Basheer HTTP server gracefully...');
    server.close(() => {
      console.log('HTTP server closed');
      process.exit(0);
    });
  };

  process.on('SIGTERM', shutdown);
  process.on('SIGINT', shutdown);
}

startServer().catch((err) => {
  console.error('Fatal server startup error:', err);
  process.exit(1);
});
