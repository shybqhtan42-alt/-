import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  setDoc,
  updateDoc,
  where,
  Unsubscribe,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';
import {
  ExamQuestionBank,
  SchoolConfig,
  SelfQuiz,
  SelfQuizAttempt,
  Student,
  SummaryItem,
} from '../types';

const CONFIG_KEYS = new Set<string>([
  'platformTitle',
  'schoolName',
  'authorName',
  'studentSchoolCode',
  'managerSchoolCode',
  'yearGregorian',
  'yearHijri',
  'studentLoginMode',
  'isManagerConfigured',
  'lastUpdatedTimestamp',
  'configRevision',
  'customShareUrl',
  'customLogoUrl',
  'customBannerUrl',
  'customBannerTitle',
  'customBannerSubtitle',
  'isGamesTabEnabled',
  'gameDefaultWeather',
  'gameDefaultTime',
  'isAppBackgroundEnabled',
  'appBackgroundUrl',
  'appBackgroundOpacity',
  'appBackgroundBlur',
  'appBackgroundTheme',
  'madrasatiUrl',
  'isFilePreviewEnabled',
  'isLatestSpotlightEnabled',
  'isHomeNavButtonsEnabled',
  'defaultGrade',
  'requireStudentInfoOnDownload',
  'downloadStampPlacement',
  'defaultTeacherName',
  'isLiveMonitoringEnabled',
  'isExplanationsEnabled',
  'isDeleted',
  'updatedAtMs',
]);

function stripUndefinedDeep<T>(value: T): T {
  if (Array.isArray(value)) {
    return value.map((item) => stripUndefinedDeep(item)) as unknown as T;
  }
  if (value !== null && typeof value === 'object') {
    const out: Record<string, any> = {};
    for (const [k, v] of Object.entries(value as Record<string, any>)) {
      if (v !== undefined) {
        out[k] = stripUndefinedDeep(v);
      }
    }
    return out as T;
  }
  return value;
}

export function isValidFirestoreId(id: string): boolean {
  return typeof id === 'string' && id.length >= 1 && id.length <= 128 && /^[a-zA-Z0-9_\-]+$/.test(id);
}

export function sanitizeFirestoreId(raw: string, prefix: string): string {
  const cleaned = String(raw || '')
    .trim()
    .replace(/[^a-zA-Z0-9_\-]/g, '_');
  if (cleaned.length >= 1 && cleaned.length <= 128) {
    return cleaned;
  }
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`.slice(0, 128);
}

function clampString(val: unknown, maxLen: number, fallback = ''): string {
  const s = typeof val === 'string' ? val : fallback;
  return s.length > maxLen ? s.slice(0, maxLen) : s;
}

function sanitizeConfigForFirestore(
  cfg: SchoolConfig,
  existingTimestamp?: number
): Record<string, any> {
  const now = Date.now();
  const ts = Math.max(
    typeof cfg.lastUpdatedTimestamp === 'number' ? cfg.lastUpdatedTimestamp : 1000,
    typeof existingTimestamp === 'number' ? existingTimestamp : 0
  );

  const rawLogo = typeof cfg.customLogoUrl === 'string' ? cfg.customLogoUrl : '';
  const rawBanner = typeof cfg.customBannerUrl === 'string' ? cfg.customBannerUrl : '';
  const rawBg = typeof cfg.appBackgroundUrl === 'string' ? cfg.appBackgroundUrl : '';

  const payload: Record<string, any> = {
    platformTitle: clampString(cfg.platformTitle || 'البشير التعليمي', 150, 'البشير التعليمي') || 'البشير التعليمي',
    schoolName: clampString(cfg.schoolName || 'مدرسة عبد الملك بن مروان', 200, 'مدرسة عبد الملك بن مروان') || 'مدرسة عبد الملك بن مروان',
    authorName: clampString(cfg.authorName ?? 'صهيب القحطاني', 150),
    studentSchoolCode: clampString(String(cfg.studentSchoolCode || '27274').trim() || '27274', 64, '27274'),
    managerSchoolCode: clampString(String(cfg.managerSchoolCode || '67890').trim() || '67890', 64, '67890'),
    yearGregorian: clampString(cfg.yearGregorian || '2026', 20),
    yearHijri: clampString(cfg.yearHijri || '1448', 20),
    studentLoginMode: cfg.studentLoginMode === 'code_only' ? 'code_only' : 'full_credentials',
    isManagerConfigured: Boolean(cfg.isManagerConfigured),
    lastUpdatedTimestamp: ts,
    configRevision: typeof (cfg as any).configRevision === 'number' ? (cfg as any).configRevision : 1,
    customShareUrl: clampString(cfg.customShareUrl || '', 1000),
    customLogoUrl: rawLogo.length <= 480000 ? rawLogo : '',
    customBannerUrl: rawBanner.length <= 480000 ? rawBanner : '',
    customBannerTitle: clampString(cfg.customBannerTitle || '', 300),
    customBannerSubtitle: clampString(cfg.customBannerSubtitle || '', 300),
    isGamesTabEnabled: Boolean(cfg.isGamesTabEnabled),
    gameDefaultWeather:
      cfg.gameDefaultWeather === 'clear' ||
      cfg.gameDefaultWeather === 'rain' ||
      cfg.gameDefaultWeather === 'dust' ||
      cfg.gameDefaultWeather === 'night'
        ? cfg.gameDefaultWeather
        : 'night',
    gameDefaultTime: cfg.gameDefaultTime === 'day' ? 'day' : 'night',
    isAppBackgroundEnabled: cfg.isAppBackgroundEnabled !== false,
    appBackgroundUrl: rawBg.length <= 480000 ? rawBg : '/images/calm_study_window_books.jpg',
    appBackgroundOpacity: typeof cfg.appBackgroundOpacity === 'number' ? cfg.appBackgroundOpacity : 0.9,
    appBackgroundBlur: typeof cfg.appBackgroundBlur === 'number' ? cfg.appBackgroundBlur : 0,
    appBackgroundTheme: clampString(cfg.appBackgroundTheme || 'calm_study', 64),
    madrasatiUrl: clampString(cfg.madrasatiUrl || 'https://schools.madrasati.sa/login?Language=1', 1000),
    isFilePreviewEnabled: cfg.isFilePreviewEnabled !== false,
    isLatestSpotlightEnabled: Boolean(cfg.isLatestSpotlightEnabled),
    isHomeNavButtonsEnabled: cfg.isHomeNavButtonsEnabled !== false,
    defaultGrade: clampString(cfg.defaultGrade || 'ثاني متوسط', 64),
    requireStudentInfoOnDownload: cfg.requireStudentInfoOnDownload !== false,
    downloadStampPlacement:
      cfg.downloadStampPlacement === 'footer' ||
      cfg.downloadStampPlacement === 'watermark' ||
      cfg.downloadStampPlacement === 'both' ||
      cfg.downloadStampPlacement === 'header'
        ? cfg.downloadStampPlacement
        : 'header',
    defaultTeacherName: clampString(cfg.defaultTeacherName || 'صهيب القحطاني', 150),
    isLiveMonitoringEnabled: cfg.isLiveMonitoringEnabled !== false,
    isExplanationsEnabled: cfg.isExplanationsEnabled !== false,
    isDeleted: false,
    updatedAtMs: now,
  };

  for (const key of Object.keys(payload)) {
    if (!CONFIG_KEYS.has(key)) delete payload[key];
  }
  return stripUndefinedDeep(payload);
}

function sanitizeSummaryForFirestore(item: SummaryItem, isDeleted: boolean = false): Record<string, any> {
  const id = sanitizeFirestoreId(item.id, 'sum');
  const rawUrl = typeof item.attachmentUrl === 'string' ? item.attachmentUrl : '';
  const rawData = typeof item.attachmentData === 'string' ? item.attachmentData : '';
  const cloudFileId =
    typeof item.cloudFileId === 'string' && isValidFirestoreId(item.cloudFileId)
      ? item.cloudFileId
      : rawUrl.startsWith('cloud-file://') && isValidFirestoreId(rawUrl.slice('cloud-file://'.length))
      ? rawUrl.slice('cloud-file://'.length)
      : '';

  const safeAttachmentUrl =
    rawUrl.length <= 390000
      ? rawUrl
      : cloudFileId
      ? `cloud-file://${cloudFileId}`
      : '';
  const safeAttachmentData = rawData.length <= 350000 ? rawData : '';

  const out: Record<string, any> = {
    id,
    title: clampString(item.title || 'ملخص دراسي', 500, 'ملخص دراسي') || 'ملخص دراسي',
    grade: clampString(item.grade || 'ثاني متوسط', 64, 'ثاني متوسط') || 'ثاني متوسط',
    subject: clampString(item.subject || 'العلوم', 100, 'العلوم') || 'العلوم',
    category: clampString(item.category || 'الملخصات', 100, 'الملخصات') || 'الملخصات',
    summaryText: clampString(item.summaryText || '', 145000),
    attachmentUrl: safeAttachmentUrl,
    attachmentData: safeAttachmentData,
    cloudFileId,
    attachmentType: clampString(item.attachmentType || 'none', 32),
    attachmentName: clampString(item.attachmentName || '', 300),
    dateAdded: clampString(item.dateAdded || '1448 هـ / 2026 م', 100),
    isImportant: Boolean(item.isImportant),
    isExclusive: Boolean(item.isExclusive),
    requiresStudentInfo: item.requiresStudentInfo !== false,
    isDeleted,
    updatedAtMs: Date.now(),
  };

  return stripUndefinedDeep(out);
}

function sanitizeStudentForFirestore(student: Student, isDeleted: boolean = false): Record<string, any> {
  const id = sanitizeFirestoreId(student.id, 'std');
  const out: Record<string, any> = {
    id,
    fullName: clampString(student.fullName || 'طالب', 200, 'طالب') || 'طالب',
    username: clampString(student.username || id, 120, id) || id,
    password: clampString(student.password || '1234', 120, '1234') || '1234',
    grade: clampString(student.grade || 'ثاني متوسط', 64, 'ثاني متوسط') || 'ثاني متوسط',
    registeredAt: clampString(student.registeredAt || '', 100),
    notes: clampString(student.notes || '', 1000),
    isDeleted,
    updatedAtMs: Date.now(),
  };
  if (typeof student.lastSeenTimestamp === 'number') {
    out.lastSeenTimestamp = student.lastSeenTimestamp;
  }
  if (typeof student.lastSeenFormatted === 'string') {
    out.lastSeenFormatted = clampString(student.lastSeenFormatted, 100);
  }
  return stripUndefinedDeep(out);
}

function sanitizeSelfQuizForFirestore(quiz: SelfQuiz, existingCreatedAt?: string, isDeleted: boolean = false): Record<string, any> {
  const id = sanitizeFirestoreId(quiz.id, 'quiz');
  const nowIso = new Date().toISOString();
  const safeQuestions = (Array.isArray(quiz.questions) ? quiz.questions : [])
    .slice(0, 500)
    .map((q, idx) =>
      stripUndefinedDeep({
        id: sanitizeFirestoreId(q.id || `sq_${idx}`, 'sq'),
        questionType: q.questionType || 'mcq',
        prompt: String(q.prompt || ''),
        options: Array.isArray(q.options) ? q.options.map(String) : [],
        matchingRight: Array.isArray(q.matchingRight) ? q.matchingRight.map(String) : [],
        correctAnswer: q.correctAnswer !== undefined ? String(q.correctAnswer) : '',
        points: typeof q.points === 'number' && q.points > 0 ? q.points : 1,
      })
    );

  return stripUndefinedDeep({
    id,
    title: clampString(quiz.title || 'اختبار', 400, 'اختبار') || 'اختبار',
    subject: clampString(quiz.subject || 'العلوم', 100, 'العلوم') || 'العلوم',
    grade: clampString(quiz.grade || 'ثاني متوسط', 64, 'ثاني متوسط') || 'ثاني متوسط',
    accessMode: quiz.accessMode === 'registered_only' ? 'registered_only' : 'public',
    isPublished: quiz.isPublished !== false,
    questions: safeQuestions,
    createdAt: clampString(existingCreatedAt || quiz.createdAt || nowIso, 100),
    updatedAt: clampString(quiz.updatedAt || nowIso, 100),
    isDeleted,
    updatedAtMs: Date.now(),
  });
}

function sanitizeAttemptForFirestore(attempt: SelfQuizAttempt, isDeleted: boolean = false): Record<string, any> {
  const id = sanitizeFirestoreId(attempt.id, 'qat');
  const quizId = sanitizeFirestoreId(attempt.quizId, 'quiz');
  const out: Record<string, any> = {
    id,
    quizId,
    quizTitle: clampString(attempt.quizTitle || '', 400),
    subject: clampString(attempt.subject || '', 100),
    grade: clampString(attempt.grade || '', 64),
    studentFullName: clampString(attempt.studentFullName || 'طالب', 200, 'طالب') || 'طالب',
    accessMode: attempt.accessMode === 'registered_only' ? 'registered_only' : 'public',
    score: Math.max(0, Number(attempt.score) || 0),
    totalPoints: Math.max(0, Number(attempt.totalPoints) || 0),
    correctCount: Math.max(0, Number(attempt.correctCount) || 0),
    totalQuestions: Math.max(0, Number(attempt.totalQuestions) || 0),
    percentage: Math.min(100, Math.max(0, Number(attempt.percentage) || 0)),
    answers: (Array.isArray(attempt.answers) ? attempt.answers : []).slice(0, 300).map((a) => stripUndefinedDeep(a)),
    submittedAt: clampString(attempt.submittedAt || new Date().toISOString(), 100),
    submittedAtFormatted: clampString(attempt.submittedAtFormatted || '', 120),
    isDeleted,
    updatedAtMs: Date.now(),
  };
  if (attempt.studentId) out.studentId = clampString(attempt.studentId, 128);
  if (attempt.studentUsername) out.studentUsername = clampString(attempt.studentUsername, 120);
  return stripUndefinedDeep(out);
}

function sanitizeExamBankForFirestore(
  bank: ExamQuestionBank & { deletedQuestionIds?: string[] },
  existingCreatedAt?: string,
  isDeleted: boolean = false
): Record<string, any> {
  const id = sanitizeFirestoreId(bank.id, 'bank');
  const nowIso = new Date().toISOString();
  const safeQuestions = (Array.isArray(bank.questions) ? bank.questions : [])
    .slice(0, 500)
    .map((q) => stripUndefinedDeep(q));
  const out: Record<string, any> = {
    id,
    title: clampString(bank.title || 'بنك أسئلة', 400, 'بنك أسئلة') || 'بنك أسئلة',
    grade: clampString(bank.grade || 'ثاني متوسط', 64, 'ثاني متوسط') || 'ثاني متوسط',
    subject: clampString(bank.subject || 'العلوم', 100, 'العلوم') || 'العلوم',
    sourceFileName: clampString(bank.sourceFileName || '', 300),
    createdAt: clampString(existingCreatedAt || bank.createdAt || nowIso, 100),
    updatedAt: clampString(bank.updatedAt || nowIso, 100),
    questions: safeQuestions,
    extractionComplete: Boolean(bank.extractionComplete),
    isDeleted,
    updatedAtMs: Date.now(),
  };
  if (Array.isArray(bank.deletedQuestionIds)) {
    out.deletedQuestionIds = bank.deletedQuestionIds.map(String).slice(0, 500);
  }
  return stripUndefinedDeep(out);
}

function stripInternalDocFields<T>(data: Record<string, any>): T {
  const { isDeleted: _d, updatedAtMs: _u, ...rest } = data;
  return rest as T;
}

// Track known timestamps & createdAt locally so updates never fail timestamp or immutability invariants
let latestCloudConfigTs = 0;
let bootstrapPromise: Promise<void> | null = null;
const selfQuizCreatedAtCache = new Map<string, string>();
const examBankCreatedAtCache = new Map<string, string>();

export const firestoreSync = {
  async fetchConfig(): Promise<SchoolConfig | null> {
    const path = 'platformState/config';
    try {
      const snap = await getDoc(doc(db, 'platformState', 'config'));
      if (!snap.exists()) return null;
      const data = snap.data();
      if (!data) return null;
      if (typeof data.lastUpdatedTimestamp === 'number') {
        latestCloudConfigTs = Math.max(latestCloudConfigTs, data.lastUpdatedTimestamp);
      }
      return stripInternalDocFields<SchoolConfig>(data);
    } catch (error) {
      handleFirestoreError(error, OperationType.GET, path);
    }
  },

  async saveConfig(cfg: SchoolConfig): Promise<SchoolConfig | null> {
    const path = 'platformState/config';
    try {
      const ref = doc(db, 'platformState', 'config');
      let existingTs = latestCloudConfigTs;
      try {
        const snap = await getDoc(ref);
        if (snap.exists()) {
          const exTs = snap.data()?.lastUpdatedTimestamp;
          if (typeof exTs === 'number') existingTs = Math.max(existingTs, exTs);
        }
      } catch {
        // proceed with cached ts
      }

      const payload = sanitizeConfigForFirestore(
        {
          ...cfg,
          isManagerConfigured: true,
          lastUpdatedTimestamp: Math.max(Date.now(), (cfg.lastUpdatedTimestamp || 0) + 1, existingTs + 1),
        },
        existingTs
      );

      await setDoc(ref, payload);
      latestCloudConfigTs = payload.lastUpdatedTimestamp;
      return stripInternalDocFields<SchoolConfig>(payload);
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, path);
    }
  },

  subscribeConfig(onData: (cfg: SchoolConfig) => void): Unsubscribe {
    const path = 'platformState/config';
    const ref = doc(db, 'platformState', 'config');
    return onSnapshot(
      ref,
      (snap) => {
        if (!snap.exists()) return;
        const data = snap.data();
        if (!data || data.isDeleted === true) return;
        if (typeof data.lastUpdatedTimestamp === 'number') {
          latestCloudConfigTs = Math.max(latestCloudConfigTs, data.lastUpdatedTimestamp);
        }
        onData(stripInternalDocFields<SchoolConfig>(data));
      },
      (error) => {
        handleFirestoreError(error, OperationType.GET, path);
      }
    );
  },

  async saveSummary(summary: SummaryItem): Promise<void> {
    const id = sanitizeFirestoreId(summary.id, 'sum');
    const path = `summaries/${id}`;
    try {
      const payload = sanitizeSummaryForFirestore({ ...summary, id }, false);
      await setDoc(doc(db, 'summaries', id), payload);
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, path);
    }
  },

  async deleteSummary(id: string, existingItem?: SummaryItem): Promise<void> {
    const cleanId = sanitizeFirestoreId(id, 'sum');
    const path = `summaries/${cleanId}`;
    try {
      const ref = doc(db, 'summaries', cleanId);
      const snap = await getDoc(ref);
      if (snap.exists()) {
        await updateDoc(ref, {
          isDeleted: true,
          updatedAtMs: Date.now(),
        });
      } else {
        const fallback: SummaryItem = existingItem || {
          id: cleanId,
          title: 'محذوف',
          grade: 'ثاني متوسط',
          subject: 'العلوم',
          category: 'الملخصات',
          summaryText: '',
          dateAdded: '1448 هـ',
        };
        await setDoc(ref, sanitizeSummaryForFirestore({ ...fallback, id: cleanId }, true));
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, path);
    }
  },

  async fetchSummaries(): Promise<SummaryItem[]> {
    const path = 'summaries';
    try {
      const q = query(collection(db, path), where('isDeleted', '==', false), limit(500));
      const snap = await getDocs(q);
      return snap.docs
        .map((d) => stripInternalDocFields<SummaryItem>(d.data()))
        .sort((a: any, b: any) => (b.updatedAtMs || 0) - (a.updatedAtMs || 0));
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  },

  subscribeSummaries(onData: (summaries: SummaryItem[]) => void): Unsubscribe {
    const path = 'summaries';
    const q = query(collection(db, path), where('isDeleted', '==', false), limit(500));
    return onSnapshot(
      q,
      (snap) => {
        const items = snap.docs
          .map((d) => ({
            item: stripInternalDocFields<SummaryItem>(d.data()),
            updatedAtMs: Number(d.data().updatedAtMs || 0),
          }))
          .sort((a, b) => b.updatedAtMs - a.updatedAtMs)
          .map((x) => x.item);
        onData(items);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, path);
      }
    );
  },

  async saveStudent(student: Student): Promise<void> {
    const id = sanitizeFirestoreId(student.id, 'std');
    const path = `students/${id}`;
    try {
      await setDoc(doc(db, 'students', id), sanitizeStudentForFirestore({ ...student, id }, false));
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, path);
    }
  },

  async deleteStudent(id: string, existingStudent?: Student): Promise<void> {
    const cleanId = sanitizeFirestoreId(id, 'std');
    const path = `students/${cleanId}`;
    try {
      const ref = doc(db, 'students', cleanId);
      const snap = await getDoc(ref);
      if (snap.exists()) {
        await updateDoc(ref, {
          isDeleted: true,
          updatedAtMs: Date.now(),
        });
      } else if (existingStudent) {
        await setDoc(ref, sanitizeStudentForFirestore({ ...existingStudent, id: cleanId }, true));
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, path);
    }
  },

  async fetchStudents(): Promise<Student[]> {
    const path = 'students';
    try {
      const q = query(collection(db, path), where('isDeleted', '==', false), limit(500));
      const snap = await getDocs(q);
      return snap.docs.map((d) => stripInternalDocFields<Student>(d.data()));
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  },

  subscribeStudents(onData: (students: Student[]) => void): Unsubscribe {
    const path = 'students';
    const q = query(collection(db, path), where('isDeleted', '==', false), limit(500));
    return onSnapshot(
      q,
      (snap) => {
        const items = snap.docs
          .map((d) => ({
            item: stripInternalDocFields<Student>(d.data()),
            updatedAtMs: Number(d.data().updatedAtMs || 0),
          }))
          .sort((a, b) => b.updatedAtMs - a.updatedAtMs)
          .map((x) => x.item);
        onData(items);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, path);
      }
    );
  },

  async saveSelfQuiz(quiz: SelfQuiz): Promise<void> {
    const id = sanitizeFirestoreId(quiz.id, 'quiz');
    const path = `selfQuizzes/${id}`;
    try {
      const ref = doc(db, 'selfQuizzes', id);
      let existingCreatedAt = selfQuizCreatedAtCache.get(id);
      if (!existingCreatedAt) {
        const snap = await getDoc(ref);
        const rawCreatedAt = snap.data()?.createdAt;
        if (snap.exists() && typeof rawCreatedAt === 'string') {
          existingCreatedAt = rawCreatedAt;
          selfQuizCreatedAtCache.set(id, rawCreatedAt);
        }
      }
      const payload = sanitizeSelfQuizForFirestore({ ...quiz, id }, existingCreatedAt, false);
      selfQuizCreatedAtCache.set(id, payload.createdAt);
      await setDoc(ref, payload);
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, path);
    }
  },

  async deleteSelfQuiz(id: string): Promise<void> {
    const cleanId = sanitizeFirestoreId(id, 'quiz');
    const path = `selfQuizzes/${cleanId}`;
    try {
      const ref = doc(db, 'selfQuizzes', cleanId);
      const snap = await getDoc(ref);
      if (snap.exists()) {
        await updateDoc(ref, {
          isDeleted: true,
          updatedAtMs: Date.now(),
        });
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, path);
    }
  },

  async fetchSelfQuizzes(): Promise<SelfQuiz[]> {
    const path = 'selfQuizzes';
    try {
      const q = query(collection(db, path), where('isDeleted', '==', false), limit(300));
      const snap = await getDocs(q);
      return snap.docs.map((d) => {
        const data = d.data();
        if (typeof data.createdAt === 'string') selfQuizCreatedAtCache.set(d.id, data.createdAt);
        return stripInternalDocFields<SelfQuiz>(data);
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  },

  subscribeSelfQuizzes(onData: (quizzes: SelfQuiz[]) => void): Unsubscribe {
    const path = 'selfQuizzes';
    const q = query(collection(db, path), where('isDeleted', '==', false), limit(300));
    return onSnapshot(
      q,
      (snap) => {
        const items = snap.docs
          .map((d) => {
            const data = d.data();
            if (typeof data.createdAt === 'string') selfQuizCreatedAtCache.set(d.id, data.createdAt);
            return {
              item: stripInternalDocFields<SelfQuiz>(data),
              updatedAtMs: Number(data.updatedAtMs || 0),
            };
          })
          .sort((a, b) => b.updatedAtMs - a.updatedAtMs)
          .map((x) => x.item);
        onData(items);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, path);
      }
    );
  },

  async saveSelfQuizAttempt(attempt: SelfQuizAttempt): Promise<void> {
    const id = sanitizeFirestoreId(attempt.id, 'qat');
    const path = `selfQuizAttempts/${id}`;
    try {
      await setDoc(doc(db, 'selfQuizAttempts', id), sanitizeAttemptForFirestore({ ...attempt, id }, false));
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, path);
    }
  },

  async deleteSelfQuizAttempt(id: string): Promise<void> {
    const cleanId = sanitizeFirestoreId(id, 'qat');
    const path = `selfQuizAttempts/${cleanId}`;
    try {
      const ref = doc(db, 'selfQuizAttempts', cleanId);
      const snap = await getDoc(ref);
      if (snap.exists()) {
        await updateDoc(ref, {
          isDeleted: true,
          updatedAtMs: Date.now(),
        });
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, path);
    }
  },

  subscribeSelfQuizAttempts(onData: (attempts: SelfQuizAttempt[]) => void): Unsubscribe {
    const path = 'selfQuizAttempts';
    const q = query(collection(db, path), where('isDeleted', '==', false), limit(500));
    return onSnapshot(
      q,
      (snap) => {
        const items = snap.docs
          .map((d) => ({
            item: stripInternalDocFields<SelfQuizAttempt>(d.data()),
            updatedAtMs: Number(d.data().updatedAtMs || 0),
          }))
          .sort((a, b) => b.updatedAtMs - a.updatedAtMs)
          .map((x) => x.item);
        onData(items);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, path);
      }
    );
  },

  async saveExamBank(bank: ExamQuestionBank & { deletedQuestionIds?: string[] }): Promise<void> {
    const id = sanitizeFirestoreId(bank.id, 'bank');
    const path = `examBanks/${id}`;
    try {
      const ref = doc(db, 'examBanks', id);
      let existingCreatedAt = examBankCreatedAtCache.get(id);
      if (!existingCreatedAt) {
        const snap = await getDoc(ref);
        const rawCreatedAt = snap.data()?.createdAt;
        if (snap.exists() && typeof rawCreatedAt === 'string') {
          existingCreatedAt = rawCreatedAt;
          examBankCreatedAtCache.set(id, rawCreatedAt);
        }
      }
      const payload = sanitizeExamBankForFirestore({ ...bank, id }, existingCreatedAt, false);
      examBankCreatedAtCache.set(id, payload.createdAt);
      await setDoc(ref, payload);
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, path);
    }
  },

  async deleteExamBank(id: string): Promise<void> {
    const cleanId = sanitizeFirestoreId(id, 'bank');
    const path = `examBanks/${cleanId}`;
    try {
      const ref = doc(db, 'examBanks', cleanId);
      const snap = await getDoc(ref);
      if (snap.exists()) {
        await updateDoc(ref, {
          isDeleted: true,
          updatedAtMs: Date.now(),
        });
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, path);
    }
  },

  async fetchExamBanks(): Promise<ExamQuestionBank[]> {
    const path = 'examBanks';
    try {
      const q = query(collection(db, path), where('isDeleted', '==', false), limit(200));
      const snap = await getDocs(q);
      return snap.docs.map((d) => {
        const data = d.data();
        if (typeof data.createdAt === 'string') examBankCreatedAtCache.set(d.id, data.createdAt);
        return stripInternalDocFields<ExamQuestionBank>(data);
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  },

  subscribeExamBanks(onData: (banks: ExamQuestionBank[]) => void): Unsubscribe {
    const path = 'examBanks';
    const q = query(collection(db, path), where('isDeleted', '==', false), limit(200));
    return onSnapshot(
      q,
      (snap) => {
        const items = snap.docs
          .map((d) => {
            const data = d.data();
            if (typeof data.createdAt === 'string') examBankCreatedAtCache.set(d.id, data.createdAt);
            return {
              item: stripInternalDocFields<ExamQuestionBank>(data),
              updatedAtMs: Number(data.updatedAtMs || 0),
            };
          })
          .sort((a, b) => b.updatedAtMs - a.updatedAtMs)
          .map((x) => x.item);
        onData(items);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, path);
      }
    );
  },

  async uploadFileToCloud(blob: Blob, fileName: string, mimeType: string): Promise<string> {
    const fileId = sanitizeFirestoreId(`file_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`, 'file');
    const dataUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : '');
      reader.onerror = () => reject(new Error('تعذر قراءة الملف للرفع السحابي'));
      reader.readAsDataURL(blob);
    });
    const commaIdx = dataUrl.indexOf(',');
    const rawBase64 = commaIdx >= 0 ? dataUrl.slice(commaIdx + 1) : dataUrl;
    if (!rawBase64) throw new Error('بيانات الملف فارغة');

    const CHUNK_SIZE = 450000;
    const chunks: string[] = [];
    for (let i = 0; i < rawBase64.length; i += CHUNK_SIZE) {
      chunks.push(rawBase64.slice(i, i + CHUNK_SIZE));
    }
    if (chunks.length > 40) {
      throw new Error('حجم الملف يتجاوز الحد الأقصى المسموح للمزامنة السحابية (15 ميجابايت).');
    }

    const metaPath = `uploadedFiles/${fileId}`;
    try {
      await setDoc(doc(db, 'uploadedFiles', fileId), {
        id: fileId,
        fileName: clampString(fileName || 'file', 300, 'file'),
        mimeType: clampString(mimeType || blob.type || 'application/octet-stream', 120, 'application/octet-stream'),
        totalChunks: chunks.length,
        totalBytes: Math.max(1, blob.size || rawBase64.length),
        isDeleted: false,
        updatedAtMs: Date.now(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, metaPath);
    }

    // Upload chunks in small parallel batches after parent exists (Master Gate satisfied)
    for (let i = 0; i < chunks.length; i += 4) {
      const batch = chunks.slice(i, i + 4);
      await Promise.all(
        batch.map(async (chunkStr, offset) => {
          const idx = i + offset;
          const chunkId = `chunk_${idx}`;
          const chunkPath = `uploadedFiles/${fileId}/chunks/${chunkId}`;
          try {
            await setDoc(doc(db, 'uploadedFiles', fileId, 'chunks', chunkId), {
              fileId,
              index: idx,
              data: chunkStr,
            });
          } catch (error) {
            handleFirestoreError(error, OperationType.CREATE, chunkPath);
          }
        })
      );
    }

    return fileId;
  },

  async downloadFileFromCloud(fileId: string): Promise<{ blob: Blob; fileName: string; mimeType: string } | null> {
    if (!isValidFirestoreId(fileId)) return null;
    const metaPath = `uploadedFiles/${fileId}`;
    try {
      const metaSnap = await getDoc(doc(db, 'uploadedFiles', fileId));
      if (!metaSnap.exists()) return null;
      const meta = metaSnap.data();
      if (!meta || meta.isDeleted === true) return null;

      const chunksPath = `uploadedFiles/${fileId}/chunks`;
      const chunksSnap = await getDocs(
        query(collection(db, 'uploadedFiles', fileId, 'chunks'), where('fileId', '==', fileId), limit(40))
      );
      const ordered = chunksSnap.docs
        .map((d) => d.data())
        .sort((a, b) => Number(a.index || 0) - Number(b.index || 0));

      if (ordered.length === 0) return null;
      const fullBase64 = ordered.map((c) => String(c.data || '')).join('');
      const byteString = atob(fullBase64);
      const ab = new ArrayBuffer(byteString.length);
      const ia = new Uint8Array(ab);
      for (let i = 0; i < byteString.length; i++) {
        ia[i] = byteString.charCodeAt(i);
      }
      const mimeType = String(meta.mimeType || 'application/octet-stream');
      return {
        blob: new Blob([ab], { type: mimeType }),
        fileName: String(meta.fileName || 'file'),
        mimeType,
      };
    } catch (error) {
      handleFirestoreError(error, OperationType.GET, metaPath);
    }
  },

  async bootstrapIfNeeded(params: {
    localConfig: SchoolConfig;
    isLocalCustomized: boolean;
    localStudents: Student[];
    localSummaries: SummaryItem[];
    localSelfQuizzes: SelfQuiz[];
    initialSummaries: SummaryItem[];
    defaultConfig: SchoolConfig;
  }): Promise<void> {
    if (bootstrapPromise) return bootstrapPromise;
    bootstrapPromise = (async () => {
      try {
        const configRef = doc(db, 'platformState', 'config');
        const seedRef = doc(db, 'platformState', 'seedMeta');
        const [configSnap, seedSnap] = await Promise.all([getDoc(configRef), getDoc(seedRef)]);

        if (!configSnap.exists()) {
          const baseCfg = params.isLocalCustomized ? params.localConfig : params.defaultConfig;
          const payload = sanitizeConfigForFirestore({
            ...params.defaultConfig,
            ...baseCfg,
            isManagerConfigured: Boolean(params.isLocalCustomized || baseCfg.isManagerConfigured),
            lastUpdatedTimestamp: Math.max(
              1000,
              typeof baseCfg.lastUpdatedTimestamp === 'number' ? baseCfg.lastUpdatedTimestamp : 1000
            ),
          });
          await setDoc(configRef, payload);
        }

        if (!seedSnap.exists()) {
          await setDoc(seedRef, {
            summariesSeeded: true,
            seededAtMs: Date.now(),
            isDeleted: false,
          });

          const summariesToSeed =
            params.isLocalCustomized && params.localSummaries.length > 0
              ? params.localSummaries
              : params.initialSummaries;

          for (const item of summariesToSeed) {
            if (item && item.id) {
              await this.saveSummary(item);
            }
          }

          if (params.isLocalCustomized && params.localStudents.length > 0) {
            for (const st of params.localStudents) {
              if (st && st.id) await this.saveStudent(st);
            }
          }

          if (params.isLocalCustomized && params.localSelfQuizzes.length > 0) {
            for (const qz of params.localSelfQuizzes) {
              if (qz && qz.id) await this.saveSelfQuiz(qz);
            }
          }
        }
      } catch (err) {
        console.warn('Firestore bootstrap check skipped or deferred:', err);
        bootstrapPromise = null;
      }
    })();
    return bootstrapPromise;
  },
};
