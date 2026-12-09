import { Student, SummaryItem, SchoolConfig, StudentLiveSession, StudentSuspension, StudentActivityLog, SelfQuiz } from '../types';

const STORAGE_KEYS = {
  STUDENTS: 'al_basheer_students_v1',
  CONFIG: 'al_basheer_config_v1',
  SUMMARIES: 'al_basheer_summaries_v1',
  SESSION: 'al_basheer_session_v1',
  FAVORITES: 'al_basheer_favorites_v1',
  VERSION: 'al_basheer_version_v1',
  TIMESTAMP: 'al_basheer_timestamp_v1',
  MANAGER_CUSTOMIZED: 'al_basheer_manager_customized_v1',
  VAULT: 'al_basheer_manager_vault_v1',
  DELETED_SUMMARIES: 'al_basheer_deleted_summaries_v1',
  DELETED_STUDENTS: 'al_basheer_deleted_students_v1',
  PENDING_CONFIG_PATCH: 'al_basheer_pending_config_patch_v1',
  PENDING_CREATE_SUMMARIES: 'al_basheer_pending_create_summaries_v1',
  PENDING_DELETE_SUMMARIES: 'al_basheer_pending_delete_summaries_v1',
  SELF_QUIZZES: 'al_basheer_self_quizzes_v1',
  MANAGER_SELF_QUIZZES_FULL: 'al_basheer_manager_self_quizzes_full_v1',
  DELETED_SELF_QUIZZES: 'al_basheer_deleted_self_quizzes_v1',
};

export const DEFAULT_CONFIG: SchoolConfig = {
  platformTitle: 'البشير التعليمي',
  schoolName: 'مدرسة عبد الملك بن مروان',
  authorName: 'صهيب القحطاني',
  studentSchoolCode: '27274',
  managerSchoolCode: '67890',
  yearGregorian: '2026',
  yearHijri: '1448',
  studentLoginMode: 'full_credentials',
  customShareUrl: '',
  customLogoUrl: '',
  customBannerUrl: '',
  customBannerTitle: 'ملخصات وافية وشاملة لكل مواد الفصل',
  customBannerSubtitle: 'مدرسة عبد الملك بن مروان',
  isManagerConfigured: false,
  lastUpdatedTimestamp: 1000,
  isGamesTabEnabled: false,
  gameDefaultWeather: 'night',
  gameDefaultTime: 'night',
  isAppBackgroundEnabled: true,
  appBackgroundUrl: '/images/calm_study_window_books.jpg',
  appBackgroundOpacity: 0.9,
  appBackgroundBlur: 0,
  appBackgroundTheme: 'calm_study',
  madrasatiUrl: 'https://schools.madrasati.sa/login?Language=1',
  isFilePreviewEnabled: true,
  isLatestSpotlightEnabled: false,
  isHomeNavButtonsEnabled: true,
  defaultGrade: 'ثاني متوسط',
  requireStudentInfoOnDownload: true,
  downloadStampPlacement: 'header',
  defaultTeacherName: 'صهيب القحطاني',
  isLiveMonitoringEnabled: true,
  isExplanationsEnabled: true,
};

// High quality initial educational summaries specifically prepared for ثاني متوسط
export const INITIAL_SUMMARIES: SummaryItem[] = [
  {
    id: 'sum-1',
    title: 'ملخص شامل: الجهاز العصبي والغدد الصماء',
    grade: 'ثاني متوسط',
    subject: 'العلوم',
    category: 'الملخصات',
    summaryText: `• يتكون الجهاز العصبي المركزي من الدماغ والحبل الشوكي.
• الوحدة البنائية الأساسية للجهاز العصبي هي الخلية العصبية (العصبون).
• يتكون العصبون من: جسم الخلية، والزوائد الشجيرية، والمحور العصبي.
• الغدد الصماء تفرز الهرمونات مباشرة في مجرى الدم لتنظيم وظائف الجسم الحيوية.
• الغدة النخامية تسمى "سيدة الغدد" لأنها تفرز هرمونات تنظم عمل الغدد الصماء الأخرى.`,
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
    summaryText: `• تنص نظرية فيثاغورس على: في أي مثلث قائم الزاوية، مربع طول الوتر يساوي مجموع مربعي طولي الضلعين الآخرين (ج² = أ² + ب²).
• الوتر هو الضلع المقابل للزاوية القائمة وهو أطول أضلاع المثلث القائم.
• الأعداد الحقيقية تتضمن الأعداد النسبية (الكسور والأعداد العشرية المنتهية أو الدورية) والأعداد غير النسبية (الجذور التربيعية للأعداد غير المربعة مثل √2).
• أمثلة مشهورة لثلاثيات فيثاغورس: (3، 4، 5) و (5، 12، 13).`,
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
    summaryText: `• الفاعل: اسم مرفوع يدل على من قام بالفعل أو اتصف به (علامات رفعه: الضمة للمفرد وجمع التكسير وجمع المؤنث السالم، الألف للمثنى، الواو لجمع المذكر السالم والأسماء الخمسة).
• نائب الفاعل: اسم مرفوع يحل محل الفاعل بعد حذفه وبناء الفعل للمجهول (يُضم أول الفعل الماضي ويُكسر ما قبل آخره، ويُضم أول الفعل المضارع ويُفتح ما قبل آخره).
• المفعول به: اسم منصوب يدل على من وقع عليه فعل الفاعل.`,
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
    summaryText: `• أركان الإيمان ستة: الإيمان بالله، وملائكته، وكتبه، ورسله، واليوم الآخر، والقدر خيره وشره.
• أحكام الصيام وأعذار الفطر المبيحة في السفر والمرض.
• أهمية بر الوالدين وحسن الخلق في المعاملات اليومية.`,
    attachmentType: 'text',
    attachmentName: 'ملخص_الدراسات_الإسلامية.pdf',
    dateAdded: '1448 هـ / 2026 م',
    isImportant: false,
    isExclusive: false,
  },
];

const pendingDeleteSummaryIds = new Set<string>();
const pendingDeleteStudentIds = new Set<string>();
const pendingCreateSummaryIds = new Set<string>();
const pendingCreateStudentIds = new Set<string>();
const pendingCreateSelfQuizIds = new Set<string>();
const pendingDeleteSelfQuizIds = new Set<string>();
let inFlightMutations = 0;
let lastLocalMutationAt = 0;
let configSaveQueue: Promise<any> = Promise.resolve();
let hasPendingConfigSync = false;

function getStoredPendingConfigPatch(): Partial<SchoolConfig> {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.PENDING_CONFIG_PATCH);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') return parsed;
    }
  } catch {
    // ignore
  }
  return {};
}

function setStoredPendingConfigPatch(patch: Partial<SchoolConfig> | null): void {
  try {
    if (!patch || Object.keys(patch).length === 0) {
      localStorage.removeItem(STORAGE_KEYS.PENDING_CONFIG_PATCH);
      hasPendingConfigSync = false;
    } else {
      localStorage.setItem(STORAGE_KEYS.PENDING_CONFIG_PATCH, JSON.stringify(patch));
      hasPendingConfigSync = true;
    }
  } catch {
    // ignore
  }
}

if (Object.keys(getStoredPendingConfigPatch()).length > 0) {
  hasPendingConfigSync = true;
}

function readStoredStringArray(key: string): string[] {
  try {
    const raw = localStorage.getItem(key);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed.map(String).filter(Boolean);
    }
  } catch {
    // ignore
  }
  return [];
}

function writeStoredStringArray(key: string, values: Iterable<string>): void {
  try {
    const arr = Array.from(new Set(Array.from(values).filter(Boolean)));
    if (arr.length === 0) {
      localStorage.removeItem(key);
    } else {
      localStorage.setItem(key, JSON.stringify(arr));
    }
  } catch {
    // ignore
  }
}

// Rehydrate pending create/delete queues from localStorage across reloads
for (const pid of readStoredStringArray(STORAGE_KEYS.PENDING_CREATE_SUMMARIES)) {
  pendingCreateSummaryIds.add(pid);
}
for (const did of readStoredStringArray(STORAGE_KEYS.PENDING_DELETE_SUMMARIES)) {
  pendingDeleteSummaryIds.add(did);
  pendingCreateSummaryIds.delete(did);
}

function markSummaryPendingCreate(id: string): void {
  pendingDeleteSummaryIds.delete(id);
  writeStoredStringArray(STORAGE_KEYS.PENDING_DELETE_SUMMARIES, pendingDeleteSummaryIds);
  pendingCreateSummaryIds.add(id);
  writeStoredStringArray(STORAGE_KEYS.PENDING_CREATE_SUMMARIES, pendingCreateSummaryIds);
}

function clearSummaryPendingCreate(id: string): void {
  pendingCreateSummaryIds.delete(id);
  writeStoredStringArray(STORAGE_KEYS.PENDING_CREATE_SUMMARIES, pendingCreateSummaryIds);
}

function markSummaryPendingDelete(id: string): void {
  pendingCreateSummaryIds.delete(id);
  writeStoredStringArray(STORAGE_KEYS.PENDING_CREATE_SUMMARIES, pendingCreateSummaryIds);
  pendingDeleteSummaryIds.add(id);
  writeStoredStringArray(STORAGE_KEYS.PENDING_DELETE_SUMMARIES, pendingDeleteSummaryIds);
}

function clearSummaryPendingDelete(id: string): void {
  pendingDeleteSummaryIds.delete(id);
  writeStoredStringArray(STORAGE_KEYS.PENDING_DELETE_SUMMARIES, pendingDeleteSummaryIds);
}

function isJsonResponse(res: Response): boolean {
  if (!res.ok) return false;
  const ct = (res.headers.get('content-type') || '').toLowerCase();
  return ct.includes('application/json');
}

function isStaticMissingEndpoint(res: Response): boolean {
  const ct = (res.headers.get('content-type') || '').toLowerCase();
  return res.status === 404 || res.status === 405 || (res.ok && ct.includes('text/html'));
}

export const storageService = {
  // Sync version tracking
  getLocalVersion(): number {
    try {
      const v = localStorage.getItem(STORAGE_KEYS.VERSION);
      return v ? parseInt(v, 10) : 0;
    } catch {
      return 0;
    }
  },

  getSelfQuizzes(): SelfQuiz[] {
    const deletedIds = new Set(this.getDeletedSelfQuizIds());
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.SELF_QUIZZES);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          return parsed.filter((qz: any) => qz && qz.id && !deletedIds.has(String(qz.id)));
        }
      }
    } catch {
      // ignore
    }
    return [];
  },

  getDeletedSelfQuizIds(): string[] {
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.DELETED_SELF_QUIZZES);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) return parsed.map(String).filter(Boolean);
      }
    } catch {
      // ignore
    }
    return [];
  },

  recordDeletedSelfQuizId(id: string): void {
    if (!id) return;
    pendingCreateSelfQuizIds.delete(id);
    pendingDeleteSelfQuizIds.add(id);
    try {
      const list = this.getDeletedSelfQuizIds();
      if (!list.includes(id)) {
        list.push(id);
        localStorage.setItem(STORAGE_KEYS.DELETED_SELF_QUIZZES, JSON.stringify(list));
      }
    } catch {
      // ignore
    }
  },

  getManagerSelfQuizzesBackup(): SelfQuiz[] {
    const deletedIds = new Set(this.getDeletedSelfQuizIds());
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.MANAGER_SELF_QUIZZES_FULL);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          return parsed.filter((qz: any) => qz && qz.id && !deletedIds.has(String(qz.id)));
        }
      }
    } catch {
      // ignore
    }
    return [];
  },

  saveManagerSelfQuizzesBackup(quizzes: SelfQuiz[]): void {
    try {
      const deletedIds = new Set(this.getDeletedSelfQuizIds());
      const clean = (Array.isArray(quizzes) ? quizzes : []).filter(
        (qz) => qz && qz.id && !deletedIds.has(String(qz.id))
      );
      localStorage.setItem(STORAGE_KEYS.MANAGER_SELF_QUIZZES_FULL, JSON.stringify(clean));
      if (clean.length > 0) {
        this.setManagerCustomized(true);
      }
    } catch {
      // ignore
    }
  },

  upsertSelfQuizLocally(quiz: SelfQuiz): SelfQuiz[] {
    lastLocalMutationAt = Date.now();
    pendingDeleteSelfQuizIds.delete(quiz.id);
    pendingCreateSelfQuizIds.add(quiz.id);
    try {
      const nextDeleted = this.getDeletedSelfQuizIds().filter((id) => id !== quiz.id);
      localStorage.setItem(STORAGE_KEYS.DELETED_SELF_QUIZZES, JSON.stringify(nextDeleted));
    } catch {}

    // Update full manager backup
    const fullList = this.getManagerSelfQuizzesBackup();
    const fullIdx = fullList.findIndex((q) => q.id === quiz.id);
    if (fullIdx >= 0) fullList[fullIdx] = quiz;
    else fullList.unshift(quiz);
    this.saveManagerSelfQuizzesBackup(fullList);

    // Update public selfQuizzes list (strip correctAnswer on student cache)
    const { ...publicCopy } = quiz;
    const publicList = this.getSelfQuizzes();
    if (quiz.isPublished === false) {
      const filtered = publicList.filter((q) => q.id !== quiz.id);
      this.safeSetItem(STORAGE_KEYS.SELF_QUIZZES, JSON.stringify(filtered));
      this.notifySelfQuizUpdate();
      return filtered;
    }
    const pubIdx = publicList.findIndex((q) => q.id === quiz.id);
    if (pubIdx >= 0) publicList[pubIdx] = publicCopy;
    else publicList.unshift(publicCopy);
    this.safeSetItem(STORAGE_KEYS.SELF_QUIZZES, JSON.stringify(publicList));
    this.notifySelfQuizUpdate();
    return publicList;
  },

  removeSelfQuizLocally(id: string): SelfQuiz[] {
    lastLocalMutationAt = Date.now();
    this.recordDeletedSelfQuizId(id);

    const nextFull = this.getManagerSelfQuizzesBackup().filter((q) => q.id !== id);
    this.saveManagerSelfQuizzesBackup(nextFull);

    const nextPub = this.getSelfQuizzes().filter((q) => q.id !== id);
    this.safeSetItem(STORAGE_KEYS.SELF_QUIZZES, JSON.stringify(nextPub));
    this.notifySelfQuizUpdate();
    return nextPub;
  },

  notifySelfQuizUpdate(): void {
    try {
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new Event('al_basheer_self_quiz_updated'));
      }
    } catch (_) {}
  },

  setLocalVersion(v: number): void {
    try {
      localStorage.setItem(STORAGE_KEYS.VERSION, String(v));
    } catch {
      // ignore
    }
  },

  getLocalTimestamp(): number {
    try {
      const t = localStorage.getItem(STORAGE_KEYS.TIMESTAMP);
      return t ? parseInt(t, 10) : 1000;
    } catch {
      return 1000;
    }
  },

  setLocalTimestamp(t: number): void {
    try {
      localStorage.setItem(STORAGE_KEYS.TIMESTAMP, String(t));
    } catch {
      // ignore
    }
  },

  isManagerCustomized(): boolean {
    try {
      return localStorage.getItem(STORAGE_KEYS.MANAGER_CUSTOMIZED) === 'true';
    } catch {
      return false;
    }
  },

  setManagerCustomized(val: boolean): void {
    try {
      localStorage.setItem(STORAGE_KEYS.MANAGER_CUSTOMIZED, val ? 'true' : 'false');
    } catch {
      // ignore
    }
  },

  getDeletedSummaryIds(): string[] {
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.DELETED_SUMMARIES);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {
      // ignore
    }
    return [];
  },

  recordDeletedSummaryId(id: string): void {
    try {
      const list = this.getDeletedSummaryIds();
      if (!list.includes(id)) {
        list.push(id);
        localStorage.setItem(STORAGE_KEYS.DELETED_SUMMARIES, JSON.stringify(list));
      }
    } catch {
      // ignore
    }
  },

  getDeletedStudentIds(): string[] {
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.DELETED_STUDENTS);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {
      // ignore
    }
    return [];
  },

  recordDeletedStudentId(id: string): void {
    try {
      const list = this.getDeletedStudentIds();
      if (!list.includes(id)) {
        list.push(id);
        localStorage.setItem(STORAGE_KEYS.DELETED_STUDENTS, JSON.stringify(list));
      }
    } catch {
      // ignore
    }
  },

  // Save full manager state into a safe vault
  backupToVault(config: SchoolConfig, students: Student[], summaries: SummaryItem[], timestamp: number): void {
    try {
      const payload = {
        config,
        students,
        summaries,
        timestamp,
        isManagerConfigured: true,
      };
      this.safeSetItem(STORAGE_KEYS.VAULT, JSON.stringify(payload));
      this.setManagerCustomized(true);
      this.setLocalTimestamp(timestamp);
    } catch {
      // ignore
    }
  },

  getVaultData(): { config: SchoolConfig; students: Student[]; summaries: SummaryItem[]; timestamp: number } | null {
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.VAULT);
      if (raw) {
        return JSON.parse(raw);
      }
    } catch {
      // ignore
    }
    return null;
  },

  deduplicateSummaries(list: SummaryItem[]): SummaryItem[] {
    if (!Array.isArray(list)) return [];
    const seenIds = new Set<string>();
    const seenKeys = new Set<string>();
    const result: SummaryItem[] = [];

    for (const item of list) {
      if (!item || !item.id) continue;
      const key = `${(item.title || '').trim()}_${(item.subject || '').trim()}_${(item.grade || '').trim()}_${(item.category || '').trim()}_${(item.attachmentName || '').trim()}_${(item.attachmentUrl || '').trim()}_${(item.summaryText || '').trim().slice(0, 80)}`;
      if (!seenIds.has(item.id) && !seenKeys.has(key)) {
        seenIds.add(item.id);
        seenKeys.add(key);
        result.push(item);
      }
    }
    return result;
  },

  safeSetItem(key: string, value: string): void {
    try {
      localStorage.setItem(key, value);
    } catch (e) {
      console.warn(`localStorage quota warning for key ${key}, saving trimmed fallback...`, e);
      try {
        if (key === STORAGE_KEYS.SUMMARIES || key === STORAGE_KEYS.VAULT) {
          const parsed = JSON.parse(value);
          const sanitizeList = (list: any[]) =>
            list.map((item) => {
              // Keep /uploads/ URLs and reasonably sized attachments intact
              const isUploadUrl = typeof item.attachmentUrl === 'string' && (item.attachmentUrl.startsWith('/uploads/') || item.attachmentUrl.startsWith('http'));
              return {
                ...item,
                attachmentUrl: isUploadUrl ? item.attachmentUrl : (item.attachmentUrl && item.attachmentUrl.length > 1500000 ? undefined : item.attachmentUrl),
                attachmentData: item.attachmentData && item.attachmentData.length > 1500000 ? undefined : item.attachmentData,
              };
            });

          if (Array.isArray(parsed)) {
            localStorage.setItem(key, JSON.stringify(sanitizeList(parsed)));
          } else if (parsed && Array.isArray(parsed.summaries)) {
            parsed.summaries = sanitizeList(parsed.summaries);
            localStorage.setItem(key, JSON.stringify(parsed));
          }
        }
      } catch (innerErr) {
        console.warn('Could not persist to localStorage:', innerErr);
      }
    }
  },

  // Send heartbeat for online student presence & live CCTV telemetry
  sendHeartbeat(studentId: string, metadata?: Partial<StudentLiveSession>): void {
    if (!studentId) return;
    try {
      fetch('/api/presence/heartbeat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ studentId, ...(metadata || {}) }),
      }).catch(() => {});
    } catch (_) {}
  },

  // Manager action: Kick/suspend a student for specified duration or indefinitely
  async kickStudent(studentId: string, studentName: string, durationMinutes: number = 5, reason?: string): Promise<boolean> {
    try {
      const res = await fetch('/api/presence/kick', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ studentId, studentName, durationMinutes, reason }),
      });
      return res.ok;
    } catch (e) {
      console.error('Error kicking student:', e);
      return false;
    }
  },

  // Manager action: Reopen the platform / unkick the student immediately
  async unkickStudent(studentId: string): Promise<boolean> {
    try {
      const res = await fetch('/api/presence/unkick', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ studentId }),
      });
      return res.ok;
    } catch (e) {
      console.error('Error unkicking student:', e);
      return false;
    }
  },

  // Fetch student activity logs from server
  async getStudentActivityLogs(studentId?: string): Promise<StudentActivityLog[]> {
    try {
      const url = studentId ? `/api/presence/logs?studentId=${encodeURIComponent(studentId)}` : '/api/presence/logs';
      const res = await fetch(url);
      if (res.ok) {
        const data = await res.json();
        return Array.isArray(data.logs) ? data.logs : [];
      }
    } catch (e) {
      console.warn('Error fetching activity logs:', e);
    }
    return [];
  },

  // Notify server when student logs out or leaves
  sendOffline(studentId: string): void {
    if (!studentId) return;
    try {
      if (navigator.sendBeacon) {
        const blob = new Blob([JSON.stringify({ studentId })], { type: 'application/json' });
        navigator.sendBeacon('/api/presence/offline', blob);
      } else {
        fetch('/api/presence/offline', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ studentId }),
          keepalive: true,
        }).catch(() => {});
      }
    } catch (_) {}
  },

  // Central Server Fetch & Sync - connects all phones in real-time
  async fetchServerState(): Promise<{
    config: SchoolConfig;
    students: Student[];
    summaries: SummaryItem[];
    selfQuizzes?: SelfQuiz[];
    onlineStudentIds: string[];
    onlineSessions?: StudentLiveSession[];
    suspensions?: StudentSuspension[];
    version: number;
  } | null> {
    // Never fetch or apply server snapshot while a local write is in flight or just completed
    const nowCheck = Date.now();
    if (lastLocalMutationAt > nowCheck) lastLocalMutationAt = nowCheck;
    if (inFlightMutations > 0 || nowCheck - lastLocalMutationAt < 4000) {
      return null;
    }

    const syncStartedAt = Date.now();
    try {
      // Flush any pending deletions that haven't settled on the server yet
      if (pendingDeleteSummaryIds.size > 0) {
        for (const pendingId of Array.from(pendingDeleteSummaryIds)) {
          try {
            const delRes = await fetch(`/api/summaries/${encodeURIComponent(pendingId)}`, {
              method: 'DELETE',
              cache: 'no-store',
            });
            if (isJsonResponse(delRes)) {
              clearSummaryPendingDelete(pendingId);
            }
          } catch (_) {}
        }
      }

      // Flush any pending local summary additions/updates that haven't confirmed on the server yet
      if (pendingCreateSummaryIds.size > 0) {
        const localBeforeSync = this.getSummaries();
        for (const pendingId of Array.from(pendingCreateSummaryIds)) {
          if (pendingDeleteSummaryIds.has(pendingId)) {
            clearSummaryPendingCreate(pendingId);
            continue;
          }
          const pendingItem = localBeforeSync.find((s) => s.id === pendingId);
          if (!pendingItem) {
            clearSummaryPendingCreate(pendingId);
            continue;
          }
          try {
            const upRes = await fetch('/api/summaries', {
              method: 'POST',
              cache: 'no-store',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify(pendingItem),
            });
            if (upRes.status === 410) {
              clearSummaryPendingCreate(pendingId);
              this.recordDeletedSummaryId(pendingId);
            } else if (isJsonResponse(upRes)) {
              const upData = await upRes.json().catch(() => null);
              if (upData?.success === true) {
                clearSummaryPendingCreate(pendingId);
              }
            }
          } catch (_) {}
        }
      }

      if (pendingDeleteStudentIds.size > 0) {
        for (const pendingId of Array.from(pendingDeleteStudentIds)) {
          try {
            const delRes = await fetch(`/api/students/${encodeURIComponent(pendingId)}`, { method: 'DELETE' });
            if (isJsonResponse(delRes)) {
              pendingDeleteStudentIds.delete(pendingId);
            }
          } catch (_) {}
        }
      }

      const res = await fetch(`/api/sync?_t=${Date.now()}`, {
        cache: 'no-store',
        headers: {
          'Cache-Control': 'no-cache, no-store, must-revalidate',
          'Pragma': 'no-cache',
        },
      });
      if (isJsonResponse(res)) {
        const data = await res.json();

        // If a local mutation occurred while this sync request was in-flight, do not overwrite with stale snapshot
        const afterSyncMs = Date.now();
        if (lastLocalMutationAt > afterSyncMs) lastLocalMutationAt = afterSyncMs;
        if (inFlightMutations > 0 || lastLocalMutationAt > syncStartedAt || afterSyncMs - lastLocalMutationAt < 4000) {
          return null;
        }

        // Sync deleted summary IDs from server across all devices
        if (Array.isArray(data.deletedSummaryIds) && data.deletedSummaryIds.length > 0) {
          const currentDeleted = this.getDeletedSummaryIds();
          const mergedDeleted = Array.from(new Set([...currentDeleted, ...data.deletedSummaryIds]));
          try {
            localStorage.setItem(STORAGE_KEYS.DELETED_SUMMARIES, JSON.stringify(mergedDeleted));
          } catch (_) {}
        }

        // Sync deleted student IDs from server across all devices
        if (Array.isArray(data.deletedStudentIds) && data.deletedStudentIds.length > 0) {
          const currentDeletedStudents = this.getDeletedStudentIds();
          const mergedDeletedStudents = Array.from(new Set([...currentDeletedStudents, ...data.deletedStudentIds]));
          try {
            localStorage.setItem(STORAGE_KEYS.DELETED_STUDENTS, JSON.stringify(mergedDeletedStudents));
          } catch (_) {}
        }

        const activeDeletedIds = this.getDeletedSummaryIds();
        const activeDeletedStudentIds = this.getDeletedStudentIds();
        const localStudents = this.getStudents();
        const localSummaries = this.getSummaries();
        const localConfig = this.getConfig();

        const localSelfQuizzes = this.getManagerSelfQuizzesBackup();
        const localDeletedQuizIds = this.getDeletedSelfQuizIds();

        // One-time emergency seed ONLY if the server is completely fresh/unconfigured and local has custom manager data
        if (
          this.isManagerCustomized() &&
          !data.isManagerConfigured &&
          (localStudents.length > 0 || localSummaries.length > INITIAL_SUMMARIES.length || localSelfQuizzes.length > 0)
        ) {
          const canSendConfig = this.getLocalTimestamp() > (data.lastUpdatedTimestamp || 0);
          fetch('/api/rehydrate', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              ...(canSendConfig ? { config: localConfig } : {}),
              students: localStudents.filter((s) => s && s.id && !activeDeletedStudentIds.includes(s.id) && !pendingDeleteStudentIds.has(s.id)),
              summaries: localSummaries.filter((s) => s && s.id && !activeDeletedIds.includes(s.id) && !pendingDeleteSummaryIds.has(s.id)),
              selfQuizzes: localSelfQuizzes,
              deletedSummaryIds: activeDeletedIds,
              deletedStudentIds: activeDeletedStudentIds,
              deletedSelfQuizIds: localDeletedQuizIds,
              lastUpdatedTimestamp: Date.now(),
            }),
          }).catch(() => {});
        }

        // If an offline/unconfirmed config patch hasn't been confirmed by server yet, push ONLY the pending patch first
        let activePendingPatch = getStoredPendingConfigPatch();
        if (hasPendingConfigSync || Object.keys(activePendingPatch).length > 0) {
          try {
            const payloadPatch = Object.keys(activePendingPatch).length > 0
              ? activePendingPatch
              : {
                  studentLoginMode: localConfig.studentLoginMode,
                  studentSchoolCode: localConfig.studentSchoolCode,
                  managerSchoolCode: localConfig.managerSchoolCode,
                };
            const retryRes = await fetch('/api/config', {
              method: 'POST',
              cache: 'no-store',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                ...payloadPatch,
                isManagerConfigured: true,
                lastUpdatedTimestamp: Math.max(Date.now(), this.getLocalTimestamp()),
              }),
            });
            if (isJsonResponse(retryRes)) {
              const retryData = await retryRes.json();
              if (retryData?.config) {
                // Only clear pending patch keys that server explicitly confirmed
                const remainingPatch: Partial<SchoolConfig> = {};
                (Object.keys(payloadPatch) as (keyof SchoolConfig)[]).forEach((k) => {
                  if ((retryData.config as any)[k] !== (payloadPatch as any)[k]) {
                    (remainingPatch as any)[k] = (payloadPatch as any)[k];
                  }
                });
                setStoredPendingConfigPatch(Object.keys(remainingPatch).length > 0 ? remainingPatch : null);
                activePendingPatch = remainingPatch;

                const syncedCfg: SchoolConfig = { ...DEFAULT_CONFIG, ...retryData.config, ...remainingPatch };
                this.safeSetItem(STORAGE_KEYS.CONFIG, JSON.stringify(syncedCfg));
                data.config = syncedCfg;
                data.isManagerConfigured = true;
              }
              if (typeof retryData?.version === 'number') {
                data.version = retryData.version;
              }
            }
          } catch (_) {}
        }

        // Adopt authoritative server config cleanly, ALWAYS preserving any unconfirmed manager patch fields
        const serverVersion = typeof data.version === 'number' ? data.version : 0;
        const localVersion = this.getLocalVersion();
        const shouldAdoptServerConfig = Boolean(data.config) && !hasPendingConfigSync && Object.keys(activePendingPatch).length === 0 && (
          Boolean(data.isManagerConfigured) ||
          !this.isManagerCustomized() ||
          serverVersion >= localVersion
        );

        const resolvedConfig: SchoolConfig = shouldAdoptServerConfig
          ? { ...DEFAULT_CONFIG, ...data.config, ...activePendingPatch }
          : { ...localConfig, ...activePendingPatch };

        if (shouldAdoptServerConfig && data.config) {
          this.safeSetItem(STORAGE_KEYS.CONFIG, JSON.stringify(resolvedConfig));
        }

        // Preserve any locally created students still syncing, and never let an unconfigured empty server wipe customized local students
        const serverStudents: Student[] = Array.isArray(data.students)
          ? data.students.filter(
              (s: any) =>
                s &&
                s.id &&
                !activeDeletedStudentIds.includes(s.id) &&
                !pendingDeleteStudentIds.has(s.id)
            )
          : [];

        let finalStudents: Student[];
        if (!data.isManagerConfigured && this.isManagerCustomized() && localStudents.length > 0 && serverStudents.length === 0) {
          finalStudents = localStudents;
        } else {
          const serverStudentIdSet = new Set(serverStudents.map((s) => s.id));
          const pendingLocalStudents = localStudents.filter(
            (s) => s && s.id && pendingCreateStudentIds.has(s.id) && !serverStudentIdSet.has(s.id) && !activeDeletedStudentIds.includes(s.id)
          );
          finalStudents = [...pendingLocalStudents, ...serverStudents];
        }

        this.safeSetItem(STORAGE_KEYS.STUDENTS, JSON.stringify(finalStudents));

        // Preserve any locally created summaries still syncing, and never resurrect deleted summaries
        const serverSummaries: SummaryItem[] = Array.isArray(data.summaries)
          ? data.summaries.filter((s: any) => {
              if (!s || !s.id) return false;
              if (activeDeletedIds.includes(s.id) || pendingDeleteSummaryIds.has(s.id)) {
                // Ensure any stale deleted item still sitting on server is purged across all devices
                void fetch(`/api/summaries/${encodeURIComponent(s.id)}`, {
                  method: 'DELETE',
                  cache: 'no-store',
                }).catch(() => {});
                return false;
              }
              return true;
            })
          : [];

        const serverSummaryIdSet = new Set(serverSummaries.map((s) => s.id));
        const pendingLocalSummaries: SummaryItem[] = [];
        for (const s of localSummaries) {
          if (!s || !s.id) continue;
          if (activeDeletedIds.includes(s.id) || pendingDeleteSummaryIds.has(s.id)) continue;
          if (serverSummaryIdSet.has(s.id)) {
            if (pendingCreateSummaryIds.has(s.id)) clearSummaryPendingCreate(s.id);
          } else if (pendingCreateSummaryIds.has(s.id)) {
            pendingLocalSummaries.push(s);
          }
        }
        const dedupedSummaries = this.deduplicateSummaries([...pendingLocalSummaries, ...serverSummaries]);
        this.safeSetItem(STORAGE_KEYS.SUMMARIES, JSON.stringify(dedupedSummaries));

        if (typeof data.version === 'number') {
          this.setLocalVersion(data.version);
        }
        if (typeof data.lastUpdatedTimestamp === 'number' && shouldAdoptServerConfig) {
          this.setLocalTimestamp(data.lastUpdatedTimestamp);
        }

        const serverDeletedQuizzes = Array.isArray(data.deletedSelfQuizIds)
          ? data.deletedSelfQuizIds.map(String)
          : [];
        if (serverDeletedQuizzes.length > 0) {
          try {
            const mergedDelQ = Array.from(new Set([...this.getDeletedSelfQuizIds(), ...serverDeletedQuizzes]));
            localStorage.setItem(STORAGE_KEYS.DELETED_SELF_QUIZZES, JSON.stringify(mergedDelQ));
          } catch (_) {}
        }
        const deletedQuizSet = new Set<string>(this.getDeletedSelfQuizIds());
        const serverQuizzes: SelfQuiz[] = Array.isArray(data.selfQuizzes)
          ? data.selfQuizzes.filter((qz: any) => qz && qz.id && !deletedQuizSet.has(String(qz.id)) && !pendingDeleteSelfQuizIds.has(String(qz.id)))
          : [];
        const serverQuizIdSet = new Set(serverQuizzes.map((qz) => String(qz.id)));
        const localCachedQuizzes = this.getSelfQuizzes();
        const pendingLocalQuizzes: SelfQuiz[] = [];
        for (const qz of localCachedQuizzes) {
          if (!qz || !qz.id) continue;
          const qid = String(qz.id);
          if (deletedQuizSet.has(qid) || pendingDeleteSelfQuizIds.has(qid)) continue;
          if (serverQuizIdSet.has(qid)) {
            pendingCreateSelfQuizIds.delete(qid);
          } else if (pendingCreateSelfQuizIds.has(qid)) {
            pendingLocalQuizzes.push(qz);
          }
        }
        const mergedQuizzes = [...pendingLocalQuizzes, ...serverQuizzes];
        this.safeSetItem(STORAGE_KEYS.SELF_QUIZZES, JSON.stringify(mergedQuizzes));

        return {
          config: resolvedConfig,
          students: finalStudents,
          summaries: dedupedSummaries,
          selfQuizzes: mergedQuizzes,
          onlineStudentIds: Array.isArray(data.onlineStudentIds) ? data.onlineStudentIds : [],
          onlineSessions: Array.isArray(data.onlineSessions) ? data.onlineSessions : [],
          suspensions: Array.isArray(data.suspensions) ? data.suspensions : [],
          version: data.version || 0,
        };
      }
    } catch (err) {
      console.warn('Network sync offline, using local storage state', err);
    }
    return null;
  },

  // Fetch latest config directly from server with no-store (used immediately when opening LoginModal or validating credentials)
  async fetchLiveConfig(timeoutMs: number = 3000): Promise<SchoolConfig | null> {
    const nowLive = Date.now();
    if (lastLocalMutationAt > nowLive) lastLocalMutationAt = nowLive;
    const pendingPatch = getStoredPendingConfigPatch();
    if (hasPendingConfigSync || Object.keys(pendingPatch).length > 0 || inFlightMutations > 0 || nowLive - lastLocalMutationAt < 4000) {
      return this.getConfig();
    }
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;
    try {
      const res = await fetch(`/api/config?_t=${Date.now()}`, {
        cache: 'no-store',
        signal: controller?.signal,
        headers: {
          'Cache-Control': 'no-cache, no-store, must-revalidate',
          'Pragma': 'no-cache',
        },
      });
      if (isJsonResponse(res)) {
        const data = await res.json();
        const latestPending = getStoredPendingConfigPatch();
        if (inFlightMutations > 0 || hasPendingConfigSync || Object.keys(latestPending).length > 0 || Date.now() - lastLocalMutationAt < 4000) {
          return this.getConfig();
        }
        if (data && typeof data === 'object' && (data.studentSchoolCode || data.managerSchoolCode)) {
          const { serverVersion: _sv, ...cleanData } = data;
          const merged: SchoolConfig = { ...DEFAULT_CONFIG, ...cleanData };
          this.safeSetItem(STORAGE_KEYS.CONFIG, JSON.stringify(merged));
          if (typeof data.serverVersion === 'number') {
            this.setLocalVersion(data.serverVersion);
          }
          if (typeof data.lastUpdatedTimestamp === 'number') {
            this.setLocalTimestamp(data.lastUpdatedTimestamp);
          }
          return merged;
        }
      }
    } catch {
      // ignore offline timeout and allow fallback to local config
    } finally {
      if (timer) clearTimeout(timer);
    }
    return null;
  },

  // Config
  getConfig(): SchoolConfig {
    try {
      const data = localStorage.getItem(STORAGE_KEYS.CONFIG);
      if (data) {
        const parsed = JSON.parse(data);
        return { ...DEFAULT_CONFIG, ...parsed };
      }
    } catch {
      // fallback
    }
    return DEFAULT_CONFIG;
  },

  async saveConfig(config: SchoolConfig): Promise<SchoolConfig> {
    const current = this.getConfig();
    const diffPatch: Partial<SchoolConfig> = {};
    (Object.keys(config) as (keyof SchoolConfig)[]).forEach((key) => {
      if (key === 'lastUpdatedTimestamp' || key === 'isManagerConfigured') return;
      if (JSON.stringify((config as any)[key]) !== JSON.stringify((current as any)[key])) {
        (diffPatch as any)[key] = (config as any)[key];
      }
    });
    if (Object.keys(diffPatch).length === 0) {
      return current;
    }
    return this.updateConfigFields(diffPatch);
  },

  async updateConfigFields(patch: Partial<SchoolConfig>): Promise<SchoolConfig> {
    // Synchronously guard against any concurrent/in-flight sync poll overwriting this update
    lastLocalMutationAt = Date.now();
    inFlightMutations++;

    const immediatePatch: Partial<SchoolConfig> = { ...patch };
    if (typeof immediatePatch.studentSchoolCode === 'string') {
      const trimmed = immediatePatch.studentSchoolCode.trim();
      if (trimmed) immediatePatch.studentSchoolCode = trimmed;
      else delete immediatePatch.studentSchoolCode;
    }
    if (typeof immediatePatch.managerSchoolCode === 'string') {
      const trimmed = immediatePatch.managerSchoolCode.trim();
      if (trimmed) immediatePatch.managerSchoolCode = trimmed;
      else delete immediatePatch.managerSchoolCode;
    }

    const prevPendingSync = getStoredPendingConfigPatch();
    setStoredPendingConfigPatch({ ...prevPendingSync, ...immediatePatch });

    const run = configSaveQueue.then(async () => {
      const base = this.getConfig();
      const currentLocalTs = this.getLocalTimestamp();
      const timestamp = Math.max(Date.now(), (base.lastUpdatedTimestamp || 0) + 1, currentLocalTs + 1);
      lastLocalMutationAt = Date.now();

      const cleanPatch = immediatePatch;
      const finalConfig: SchoolConfig = {
        ...base,
        ...cleanPatch,
        isManagerConfigured: true,
        lastUpdatedTimestamp: timestamp,
      };

      this.safeSetItem(STORAGE_KEYS.CONFIG, JSON.stringify(finalConfig));
      this.setManagerCustomized(true);
      this.setLocalTimestamp(timestamp);
      this.backupToVault(finalConfig, this.getStudents(), this.getSummaries(), timestamp);

      const serverPayload: Partial<SchoolConfig> = {
        ...cleanPatch,
        isManagerConfigured: true,
        lastUpdatedTimestamp: timestamp,
      };

      try {
        const res = await fetch('/api/config', {
          method: 'POST',
          cache: 'no-store',
          headers: {
            'Content-Type': 'application/json',
            'Cache-Control': 'no-cache, no-store, must-revalidate',
          },
          body: JSON.stringify(serverPayload),
        });
        if (isJsonResponse(res)) {
          const data = await res.json();
          if (data && typeof data.version === 'number') {
            this.setLocalVersion(data.version);
          }
          if (data && data.config) {
            // Verify every field in latest pending patch was confirmed by server; keep any newer queued edits
            const latestPending = getStoredPendingConfigPatch();
            const remaining: Partial<SchoolConfig> = {};
            (Object.keys(latestPending) as (keyof SchoolConfig)[]).forEach((k) => {
              if ((data.config as any)[k] !== (latestPending as any)[k]) {
                (remaining as any)[k] = (latestPending as any)[k];
              }
            });
            setStoredPendingConfigPatch(Object.keys(remaining).length > 0 ? remaining : null);

            const mergedServerConfig: SchoolConfig = {
              ...DEFAULT_CONFIG,
              ...data.config,
              ...remaining,
              lastUpdatedTimestamp: Math.max(timestamp, data.config.lastUpdatedTimestamp || 0),
            };
            this.safeSetItem(STORAGE_KEYS.CONFIG, JSON.stringify(mergedServerConfig));
            this.setLocalTimestamp(mergedServerConfig.lastUpdatedTimestamp || timestamp);
            this.backupToVault(mergedServerConfig, this.getStudents(), this.getSummaries(), mergedServerConfig.lastUpdatedTimestamp || timestamp);
            return mergedServerConfig;
          }
        }
        // Keep pending patch sticky so background sync keeps pushing it until server confirms
        const prevPending = getStoredPendingConfigPatch();
        setStoredPendingConfigPatch({ ...prevPending, ...cleanPatch });
      } catch (err) {
        const prevPending = getStoredPendingConfigPatch();
        setStoredPendingConfigPatch({ ...prevPending, ...cleanPatch });
        console.error('Failed to sync config patch to server:', err);
      } finally {
        inFlightMutations = Math.max(0, inFlightMutations - 1);
        lastLocalMutationAt = Date.now();
        this.notifyLocalUpdate();
      }
      return finalConfig;
    });
    configSaveQueue = run.catch(() => {});
    return run;
  },

  // Students
  getStudents(): Student[] {
    const deletedStudentIds = this.getDeletedStudentIds();
    try {
      const data = localStorage.getItem(STORAGE_KEYS.STUDENTS);
      if (data) {
        const parsed = JSON.parse(data);
        if (Array.isArray(parsed)) {
          return parsed.filter((s: any) => s && s.id && !deletedStudentIds.includes(s.id));
        }
      }
    } catch {
      // fallback
    }
    return [];
  },

  notifyLocalUpdate(): void {
    try {
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new Event('al_basheer_data_updated'));
      }
    } catch (_) {}
  },

  saveStudents(students: Student[], silent: boolean = false): void {
    const timestamp = Date.now();
    lastLocalMutationAt = timestamp;
    this.safeSetItem(STORAGE_KEYS.STUDENTS, JSON.stringify(students));
    this.setManagerCustomized(true);
    this.setLocalTimestamp(timestamp);
    this.backupToVault(this.getConfig(), students, this.getSummaries(), timestamp);
    if (!silent) {
      this.notifyLocalUpdate();
    }
  },

  async addStudent(student: Omit<Student, 'id' | 'registeredAt'>): Promise<Student> {
    lastLocalMutationAt = Date.now();
    inFlightMutations++;
    const students = this.getStudents();
    const newStudent: Student = {
      ...student,
      id: 'std-' + Date.now() + '-' + Math.random().toString(36).substring(2, 6),
      registeredAt: new Date().toLocaleDateString('ar-SA', { timeZone: 'Asia/Riyadh' }),
    };
    pendingCreateStudentIds.add(newStudent.id);
    students.unshift(newStudent);
    // Save silently BEFORE server POST completes so notifyLocalUpdate doesn't trigger doSync mid-flight!
    this.saveStudents(students, true);

    // Publish to server for cross-device visibility immediately
    try {
      const res = await fetch('/api/students', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(newStudent),
      });
      if (isJsonResponse(res)) {
        const data = await res.json();
        if (data && typeof data.version === 'number') {
          this.setLocalVersion(data.version);
        }
        if (data && data.student) {
          const list = this.getStudents();
          const idx = list.findIndex((s) => s.id === newStudent.id);
          if (idx !== -1) {
            list[idx] = data.student;
            this.safeSetItem(STORAGE_KEYS.STUDENTS, JSON.stringify(list));
          }
          pendingCreateStudentIds.delete(newStudent.id);
        }
      } else if (!isStaticMissingEndpoint(res)) {
        console.warn('Server returned non-OK status on addStudent:', res.status);
      }
    } catch (err) {
      console.error('Failed to sync student to server:', err);
    } finally {
      inFlightMutations = Math.max(0, inFlightMutations - 1);
      lastLocalMutationAt = Date.now();
      this.notifyLocalUpdate();
    }

    return newStudent;
  },

  async updateStudent(id: string, updatedFields: Partial<Student>): Promise<boolean> {
    const students = this.getStudents();
    const idx = students.findIndex((s) => s.id === id);
    if (idx !== -1) {
      lastLocalMutationAt = Date.now();
      inFlightMutations++;
      pendingCreateStudentIds.add(id);
      const updatedStudent: Student = { ...students[idx], ...updatedFields };
      students[idx] = updatedStudent;
      this.saveStudents(students, true);

      try {
        const res = await fetch(`/api/students/${encodeURIComponent(id)}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(updatedStudent),
        });
        if (isJsonResponse(res)) {
          pendingCreateStudentIds.delete(id);
          const data = await res.json();
          if (data && typeof data.version === 'number') {
            this.setLocalVersion(data.version);
          }
        } else if (!isStaticMissingEndpoint(res) || res.status === 404) {
          // If server restarted or missed the student record, upsert via POST /api/students
          const postRes = await fetch('/api/students', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(updatedStudent),
          });
          if (isJsonResponse(postRes)) {
            pendingCreateStudentIds.delete(id);
            const postData = await postRes.json();
            if (postData && typeof postData.version === 'number') {
              this.setLocalVersion(postData.version);
            }
          }
        }
      } catch (err) {
        console.error('Failed to update student on server:', err);
      } finally {
        inFlightMutations = Math.max(0, inFlightMutations - 1);
        lastLocalMutationAt = Date.now();
        this.notifyLocalUpdate();
      }

      return true;
    }
    return false;
  },

  async deleteStudent(id: string): Promise<boolean> {
    lastLocalMutationAt = Date.now();
    inFlightMutations++;
    pendingCreateStudentIds.delete(id);
    pendingDeleteStudentIds.add(id);
    this.recordDeletedStudentId(id);
    const students = this.getStudents();
    const filtered = students.filter((s) => s.id !== id);
    this.safeSetItem(STORAGE_KEYS.STUDENTS, JSON.stringify(filtered));
    this.setLocalTimestamp(lastLocalMutationAt);
    this.backupToVault(this.getConfig(), filtered, this.getSummaries(), lastLocalMutationAt);

    try {
      const res = await fetch(`/api/students/${encodeURIComponent(id)}`, {
        method: 'DELETE',
      });
      if (isJsonResponse(res)) {
        pendingDeleteStudentIds.delete(id);
        const data = await res.json();
        if (data && typeof data.version === 'number') {
          this.setLocalVersion(data.version);
        }
      }
    } catch (err) {
      console.error('Failed to delete student on server:', err);
    } finally {
      inFlightMutations = Math.max(0, inFlightMutations - 1);
      lastLocalMutationAt = Date.now();
      this.notifyLocalUpdate();
    }

    return true;
  },

  // Summaries
  getSummaries(): SummaryItem[] {
    const deletedIds = this.getDeletedSummaryIds();
    try {
      const data = localStorage.getItem(STORAGE_KEYS.SUMMARIES);
      if (data !== null) {
        const parsed = JSON.parse(data);
        if (Array.isArray(parsed)) {
          return this.deduplicateSummaries(
            parsed.filter((s) => s && s.id && !deletedIds.includes(s.id) && !pendingDeleteSummaryIds.has(s.id))
          );
        }
      }
    } catch {
      // fallback
    }
    // Brand new device or uninitialized storage: provide INITIAL_SUMMARIES filtered by deletedIds
    return INITIAL_SUMMARIES.filter((s) => !deletedIds.includes(s.id) && !pendingDeleteSummaryIds.has(s.id));
  },

  saveSummaries(summaries: SummaryItem[], silent: boolean = false): void {
    const timestamp = Date.now();
    lastLocalMutationAt = timestamp;
    const deduped = this.deduplicateSummaries(summaries);
    this.safeSetItem(STORAGE_KEYS.SUMMARIES, JSON.stringify(deduped));
    this.setManagerCustomized(true);
    this.setLocalTimestamp(timestamp);
    this.backupToVault(this.getConfig(), this.getStudents(), deduped, timestamp);
    if (!silent) {
      this.notifyLocalUpdate();
    }
  },

  async addSummary(summary: Omit<SummaryItem, 'id' | 'dateAdded'>): Promise<SummaryItem> {
    lastLocalMutationAt = Date.now();
    inFlightMutations++;

    const summaries = this.getSummaries();
    const config = this.getConfig();

    // Check if an exact-matching existing summary (double-tap of same title, subject, grade, category, attachment, and text) exists
    const incomingUrl = String(summary.attachmentUrl || '').trim();
    const existingIndex = summaries.findIndex((s) => {
      const existingUrl = String(s.attachmentUrl || '').trim();
      if (incomingUrl && existingUrl && incomingUrl !== existingUrl) {
        return false;
      }
      return (
        (s.title || '').trim().toLowerCase() === (summary.title || '').trim().toLowerCase() &&
        s.subject === summary.subject &&
        s.grade === summary.grade &&
        (s.category || '') === (summary.category || '') &&
        (s.attachmentName || '') === (summary.attachmentName || '') &&
        (s.summaryText || '').trim().slice(0, 80) === (summary.summaryText || '').trim().slice(0, 80)
      );
    });

    if (existingIndex !== -1) {
      const existing = summaries[existingIndex];
      const updatedItem: SummaryItem = {
        ...existing,
        ...summary,
        dateAdded: existing.dateAdded || `${config.yearHijri} هـ / ${config.yearGregorian} م`,
      };
      summaries[existingIndex] = updatedItem;
      markSummaryPendingCreate(updatedItem.id);

      // Remove from deleted list
      try {
        const deletedList = this.getDeletedSummaryIds().filter((dId) => dId !== existing.id);
        localStorage.setItem(STORAGE_KEYS.DELETED_SUMMARIES, JSON.stringify(deletedList));
      } catch (_) {}

      // Save silently while server PUT completes
      this.saveSummaries(summaries, true);

      try {
        const putRes = await fetch(`/api/summaries/${encodeURIComponent(existing.id)}`, {
          method: 'PUT',
          cache: 'no-store',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(updatedItem),
        });
        const putCt = (putRes.headers.get('content-type') || '').toLowerCase();
        if (isJsonResponse(putRes)) {
          const putData = await putRes.json().catch(() => null);
          if (putData?.success === true) {
            clearSummaryPendingCreate(existing.id);
            if (typeof putData.version === 'number') this.setLocalVersion(putData.version);
          }
        } else if (putRes.status === 410 || putRes.status === 404 || putCt.includes('application/json') || !isStaticMissingEndpoint(putRes)) {
          // Server didn't have that ID (or it was previously deleted on server) -> create cleanly under a fresh/valid record via POST
          const fallbackPayload: SummaryItem =
            putRes.status === 410
              ? { ...updatedItem, id: 'sum-' + Date.now() + '-' + Math.random().toString(36).substring(2, 6) }
              : updatedItem;
          if (fallbackPayload.id !== updatedItem.id) {
            clearSummaryPendingCreate(existing.id);
            markSummaryPendingCreate(fallbackPayload.id);
            const cur = this.getSummaries().map((s) => (s.id === existing.id ? fallbackPayload : s));
            this.saveSummaries(cur, true);
          }
          const postFallback = await fetch('/api/summaries', {
            method: 'POST',
            cache: 'no-store',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(fallbackPayload),
          });
          if (isJsonResponse(postFallback)) {
            const postData = await postFallback.json().catch(() => null);
            if (postData?.success === true) {
              clearSummaryPendingCreate(fallbackPayload.id);
              if (typeof postData.version === 'number') this.setLocalVersion(postData.version);
              if (postData.summary) {
                const list = this.getSummaries().map((s) => (s.id === fallbackPayload.id ? postData.summary : s));
                this.safeSetItem(STORAGE_KEYS.SUMMARIES, JSON.stringify(list));
              }
            }
          } else if (!isStaticMissingEndpoint(postFallback)) {
            throw new Error('تعذر تحديث المحتوى على الخادم الرئيسي.');
          }
        }
      } finally {
        inFlightMutations = Math.max(0, inFlightMutations - 1);
        lastLocalMutationAt = Date.now();
        this.notifyLocalUpdate();
      }

      return updatedItem;
    }

    const newId = 'sum-' + Date.now() + '-' + Math.random().toString(36).substring(2, 6);
    const newSummary: SummaryItem = {
      ...summary,
      id: newId,
      dateAdded: `${config.yearHijri} هـ / ${config.yearGregorian} م`,
    };
    markSummaryPendingCreate(newSummary.id);

    // Ensure this summary ID is not in deleted summary IDs
    try {
      const deletedList = this.getDeletedSummaryIds().filter((dId) => dId !== newSummary.id);
      localStorage.setItem(STORAGE_KEYS.DELETED_SUMMARIES, JSON.stringify(deletedList));
    } catch (_) {}

    summaries.unshift(newSummary);
    // Save silently BEFORE server POST so notifyLocalUpdate does not race doSync!
    this.saveSummaries(summaries, true);

    // Publish to server for cross-device visibility immediately (with automatic single retry)
    try {
      const postOnce = () =>
        fetch('/api/summaries', {
          method: 'POST',
          cache: 'no-store',
          headers: {
            'Content-Type': 'application/json',
            'Cache-Control': 'no-cache, no-store, must-revalidate',
          },
          body: JSON.stringify(newSummary),
        });

      let res: Response;
      try {
        res = await postOnce();
      } catch (netErr) {
        await new Promise((r) => setTimeout(r, 350));
        res = await postOnce();
      }

      if (isJsonResponse(res)) {
        const data = await res.json();
        if (data && typeof data.version === 'number') {
          this.setLocalVersion(data.version);
        }
        if (data?.success === true && data?.summary) {
          const list = this.getSummaries();
          const idx = list.findIndex((s) => s.id === newSummary.id);
          if (idx !== -1) {
            list[idx] = data.summary;
            this.safeSetItem(STORAGE_KEYS.SUMMARIES, JSON.stringify(list));
          }
          clearSummaryPendingCreate(newSummary.id);
        } else if (data?.deleted) {
          throw new Error('تعذر حفظ الملخص لأن المعرف محذوف سابقاً.');
        }
      } else if (!isStaticMissingEndpoint(res)) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData?.error || 'تعذر حفظ ونشر المحتوى على الخادم لجميع الجوالات.');
      }
    } finally {
      inFlightMutations = Math.max(0, inFlightMutations - 1);
      lastLocalMutationAt = Date.now();
      this.notifyLocalUpdate();
    }

    return newSummary;
  },

  async deleteSummary(id: string): Promise<boolean> {
    lastLocalMutationAt = Date.now();
    inFlightMutations++;
    markSummaryPendingDelete(id);
    this.recordDeletedSummaryId(id);

    const summaries = this.getSummaries();
    const filtered = summaries.filter((s) => s.id !== id);

    // Update local storage and vault silently BEFORE server DELETE completes so an early sync cannot resurrect it
    this.saveSummaries(filtered, true);

    // Publish deletion to server immediately
    try {
      const res = await fetch(`/api/summaries/${encodeURIComponent(id)}`, {
        method: 'DELETE',
        cache: 'no-store',
      });
      if (isJsonResponse(res)) {
        clearSummaryPendingDelete(id);
        const data = await res.json();
        if (Array.isArray(data?.deletedSummaryIds)) {
          try {
            const merged = Array.from(new Set([...this.getDeletedSummaryIds(), ...data.deletedSummaryIds]));
            localStorage.setItem(STORAGE_KEYS.DELETED_SUMMARIES, JSON.stringify(merged));
          } catch (_) {}
        }
        if (data && typeof data.version === 'number') {
          this.setLocalVersion(data.version);
        }
      }
    } catch (err) {
      console.error('Failed to delete summary on server:', err);
    } finally {
      inFlightMutations = Math.max(0, inFlightMutations - 1);
      lastLocalMutationAt = Date.now();
      this.notifyLocalUpdate();
    }

    return true;
  },

  async updateSummary(id: string, updatedFields: Partial<SummaryItem>): Promise<boolean> {
    const summaries = this.getSummaries();
    const idx = summaries.findIndex((s) => s.id === id);
    if (idx !== -1) {
      lastLocalMutationAt = Date.now();
      inFlightMutations++;
      const updatedObj = { ...summaries[idx], ...updatedFields };
      summaries[idx] = updatedObj;
      markSummaryPendingCreate(id);
      this.saveSummaries(summaries, true);

      // Publish update to server
      try {
        const res = await fetch(`/api/summaries/${encodeURIComponent(id)}`, {
          method: 'PUT',
          cache: 'no-store',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(updatedFields),
        });
        if (isJsonResponse(res)) {
          clearSummaryPendingCreate(id);
          const data = await res.json();
          if (data && typeof data.version === 'number') {
            this.setLocalVersion(data.version);
          }
        } else if (res.status === 404) {
          const postRes = await fetch('/api/summaries', {
            method: 'POST',
            cache: 'no-store',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(updatedObj),
          });
          if (isJsonResponse(postRes)) {
            clearSummaryPendingCreate(id);
          }
        }
      } catch (err) {
        console.error('Failed to update summary on server:', err);
      } finally {
        inFlightMutations = Math.max(0, inFlightMutations - 1);
        lastLocalMutationAt = Date.now();
        this.notifyLocalUpdate();
      }

      return true;
    }
    return false;
  },

  // Student Favorites (Kept on student device)
  getFavorites(): string[] {
    try {
      const data = localStorage.getItem(STORAGE_KEYS.FAVORITES);
      if (data) return JSON.parse(data);
    } catch {
      // fallback
    }
    return [];
  },

  toggleFavorite(id: string): boolean {
    const favs = this.getFavorites();
    const exists = favs.includes(id);
    const updated = exists ? favs.filter((f) => f !== id) : [...favs, id];
    localStorage.setItem(STORAGE_KEYS.FAVORITES, JSON.stringify(updated));
    return !exists;
  },

  // Full System Backup Export & Restore (نسخة احتياطية للبرنامج)
  async downloadBackupFile(): Promise<{ success: boolean; filename: string }> {
    try {
      // First attempt to get the authoritative export from server
      const res = await fetch('/api/backup/export');
      let backupBlob: Blob;
      const dateStr = new Date().toISOString().split('T')[0];
      const filename = `نسخة_احتياطية_منصة_البشير_${dateStr}.json`;

      if (res.ok) {
        backupBlob = await res.blob();
      } else {
        // Fallback: construct comprehensive backup from local storage & vault
        const backupData = {
          platform: 'Al-Basheer Educational Platform',
          version: this.getLocalVersion(),
          exportedAt: new Date().toISOString(),
          exportedAtArabic: new Date().toLocaleDateString('ar-SA', { dateStyle: 'full' }),
          config: this.getConfig(),
          studentsCount: this.getStudents().length,
          students: this.getStudents(),
          summariesCount: this.getSummaries().length,
          summaries: this.getSummaries(),
          deletedSummaryIds: this.getDeletedSummaryIds(),
          deletedStudentIds: this.getDeletedStudentIds(),
        };
        backupBlob = new Blob([JSON.stringify(backupData, null, 2)], { type: 'application/json' });
      }

      const url = URL.createObjectURL(backupBlob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);

      return { success: true, filename };
    } catch (err) {
      console.error('Backup download error:', err);
      throw err;
    }
  },

  async restoreBackupFromFile(fileContent: string): Promise<{ success: boolean; message: string; studentsCount: number; summariesCount: number }> {
    try {
      const parsed = JSON.parse(fileContent);
      if (!parsed || typeof parsed !== 'object') {
        throw new Error('محتوى الملف غير صالح');
      }

      // 1. Post to server
      const res = await fetch('/api/backup/restore', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(parsed),
      });

      // 2. Also update local storage immediately
      if (parsed.config) {
        this.safeSetItem(STORAGE_KEYS.CONFIG, JSON.stringify(parsed.config));
      }
      if (Array.isArray(parsed.students)) {
        this.safeSetItem(STORAGE_KEYS.STUDENTS, JSON.stringify(parsed.students));
      }
      if (Array.isArray(parsed.summaries)) {
        this.safeSetItem(STORAGE_KEYS.SUMMARIES, JSON.stringify(parsed.summaries));
      }
      if (Array.isArray(parsed.deletedSummaryIds)) {
        this.safeSetItem(STORAGE_KEYS.DELETED_SUMMARIES, JSON.stringify(parsed.deletedSummaryIds));
      }
      if (Array.isArray(parsed.deletedStudentIds)) {
        this.safeSetItem(STORAGE_KEYS.DELETED_STUDENTS, JSON.stringify(parsed.deletedStudentIds));
      }

      const stdCount = Array.isArray(parsed.students) ? parsed.students.length : 0;
      const sumCount = Array.isArray(parsed.summaries) ? parsed.summaries.length : 0;

      if (res.ok) {
        const data = await res.json();
        return {
          success: true,
          message: data.message || 'تمت استعادة النسخة الاحتياطية بنجاح!',
          studentsCount: data.studentsCount ?? stdCount,
          summariesCount: data.summariesCount ?? sumCount,
        };
      }

      return {
        success: true,
        message: 'تمت استعادة النسخة الاحتياطية محلياً بنجاح!',
        studentsCount: stdCount,
        summariesCount: sumCount,
      };
    } catch (err: any) {
      console.error('Backup restore error:', err);
      throw new Error(err.message || 'فشلت قراءة ملف النسخة الاحتياطية');
    }
  },
};
