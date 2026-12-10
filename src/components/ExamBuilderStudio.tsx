import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  AVAILABLE_GRADES,
  ExamQuestion,
  ExamQuestionBank,
  ExamQuestionType,
  SchoolConfig,
} from '../types';
import { firestoreSync } from '../services/firestoreSync';
import {
  QUESTION_TYPE_META,
  ExamSectionSelection,
  ExamColumnsCount,
  ExamFontScale,
  ExamPaperTemplate,
  ExamLanguageMode,
  buildExamExportPayload,
  downloadExamPdf,
  shareExamPdf,
  downloadExamWordDoc,
  renderExamPreviewDataUrls,
  findWinningOptionIndex,
} from '../utils/examExport';
import {
  extractTextFromDocxFileBrowser,
  extractTextFromPdfFileBrowser,
  parseQuestionsFromText,
  applyManualAnswerKeyToQuestions,
} from '../utils/clientExamParser';
import {
  ClipboardList,
  Upload,
  Sparkles,
  Download,
  FileText,
  CheckCircle2,
  AlertCircle,
  Trash2,
  Eye,
  Plus,
  Minus,
  RefreshCw,
  BookOpen,
  Star,
  CheckSquare,
  ListChecks,
  Link2,
  AlignRight,
  ListOrdered,
  Package,
  Shuffle,
  ShieldCheck,
  Search,
  Edit3,
  X,
  FolderOpen,
  StopCircle,
  FileDown,
  Share2,
  SlidersHorizontal,
  Columns3,
  Type as TypeIcon,
  Palette,
  Wand2,
  KeyRound,
  Save,
} from 'lucide-react';

interface ExamBuilderStudioProps {
  config: SchoolConfig;
}

const SUBJECTS_LIST = [
  'العلوم',
  'الرياضيات',
  'لغتي الخالدة',
  'الدراسات الإسلامية',
  'الاجتماعيات',
  'اللغة الإنجليزية',
  'المهارات الرقمية',
  'المهارات الحياتية',
  'التربية الفنية',
  'توجيه وإرشاد',
];

const CARD_ORDER: ExamQuestionType[] = [
  'mcq',
  'true_false',
  'matching',
  'ordering',
  'fill_blank',
  'word_bank',
  'essay',
];

const TYPE_ICONS: Record<ExamQuestionType, React.ReactNode> = {
  mcq: <ListChecks className="w-6 h-6 text-amber-600" />,
  true_false: <CheckSquare className="w-6 h-6 text-slate-700" />,
  matching: <Link2 className="w-6 h-6 text-indigo-600" />,
  fill_blank: <AlignRight className="w-6 h-6 text-teal-700" />,
  essay: <FileText className="w-6 h-6 text-emerald-700" />,
  ordering: <ListOrdered className="w-6 h-6 text-sky-600" />,
  word_bank: <Package className="w-6 h-6 text-amber-700" />,
};

const TEMPLATE_OPTIONS: Array<{
  id: ExamPaperTemplate;
  label: string;
  headerBg: string;
  accentBar: string;
  frameBorder: string;
}> = [
  { id: 'modern', label: 'حديث', headerBg: 'bg-slate-900', accentBar: 'bg-sky-500', frameBorder: 'border-slate-300' },
  { id: 'classic', label: 'كلاسيكي', headerBg: 'bg-slate-200', accentBar: 'bg-slate-700', frameBorder: 'border-slate-700' },
  { id: 'simple', label: 'بسيط', headerBg: 'bg-white border-b border-slate-300', accentBar: 'bg-slate-400', frameBorder: 'border-slate-300' },
  { id: 'blue', label: 'أزرق', headerBg: 'bg-blue-900', accentBar: 'bg-blue-500', frameBorder: 'border-blue-400' },
  { id: 'green', label: 'أخضر', headerBg: 'bg-emerald-900', accentBar: 'bg-emerald-500', frameBorder: 'border-emerald-400' },
  { id: 'official', label: 'رسمي', headerBg: 'bg-emerald-50 border-b-2 border-slate-700', accentBar: 'bg-emerald-700', frameBorder: 'border-slate-800' },
];

const FONT_SIZE_OPTIONS: Array<{ id: ExamFontScale; label: string }> = [
  { id: 'small', label: 'صغير' },
  { id: 'medium', label: 'متوسط' },
  { id: 'large', label: 'كبير' },
  { id: 'huge', label: 'ضخم' },
];

const COLUMN_OPTIONS: Array<{ id: ExamColumnsCount; label: string }> = [
  { id: 1, label: 'عمود واحد' },
  { id: 2, label: 'عمودين' },
  { id: 3, label: '٣ أعمدة' },
];

const LOCAL_EXAM_BANKS_KEY = 'al_basheer_exam_banks_cache_v1';
const LOCAL_DELETED_BANK_IDS_KEY = 'al_basheer_deleted_exam_bank_ids_v1';
const LOCAL_DELETED_QUESTION_IDS_KEY = 'al_basheer_deleted_exam_question_ids_v1';

function readLocalDeletedSet(storageKey: string): Set<string> {
  try {
    const raw = localStorage.getItem(storageKey);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        return new Set(parsed.map((x) => String(x)).filter(Boolean));
      }
    }
  } catch (_) {}
  return new Set<string>();
}

function addLocalDeletedIds(storageKey: string, ids: string[]): Set<string> {
  const nextSet = readLocalDeletedSet(storageKey);
  for (const id of ids) {
    if (id) nextSet.add(String(id));
  }
  try {
    localStorage.setItem(storageKey, JSON.stringify(Array.from(nextSet)));
  } catch (_) {}
  return nextSet;
}

function sanitizeClientBanks(
  rawBanks: ExamQuestionBank[],
  deletedBankSet: Set<string>,
  deletedQuestionSet: Set<string>
): ExamQuestionBank[] {
  const seenIds = new Set<string>();
  const output: ExamQuestionBank[] = [];
  for (const b of rawBanks || []) {
    if (!b || !b.id || deletedBankSet.has(b.id) || seenIds.has(b.id)) continue;
    const rawQs = Array.isArray(b.questions) ? b.questions : [];
    if (b.extractionComplete === false && rawQs.length === 0) continue;
    const bankDeletedQs = new Set<string>([
      ...deletedQuestionSet,
      ...(Array.isArray((b as any).deletedQuestionIds) ? (b as any).deletedQuestionIds : []),
    ]);
    seenIds.add(b.id);
    output.push({
      ...b,
      questions: rawQs.filter((q) => q && q.id && !bankDeletedQs.has(q.id)),
    });
  }
  return output;
}

const DEFAULT_COUNTS: Record<ExamQuestionType, number> = {
  mcq: 10,
  true_false: 10,
  matching: 0,
  fill_blank: 0,
  essay: 0,
  ordering: 0,
  word_bank: 0,
};

const DEFAULT_MARKS: Record<ExamQuestionType, number> = {
  mcq: 1,
  true_false: 1,
  matching: 1,
  fill_blank: 1,
  essay: 2,
  ordering: 1,
  word_bank: 1,
};

function readFileAsBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const res = typeof reader.result === 'string' ? reader.result : '';
      const commaIdx = res.indexOf(',');
      resolve(commaIdx >= 0 ? res.slice(commaIdx + 1) : res);
    };
    reader.onerror = () => reject(new Error(`تعذر قراءة الملف: ${file.name}`));
    reader.readAsDataURL(file);
  });
}

function readFileAsText(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : '');
    reader.onerror = () => reject(new Error(`تعذر قراءة الملف النصي: ${file.name}`));
    reader.readAsText(file, 'utf-8');
  });
}

export const ExamBuilderStudio: React.FC<ExamBuilderStudioProps> = ({ config }) => {
  const managerCode = encodeURIComponent(
    String(config.managerSchoolCode || '67890')
      .trim()
      .replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
      .replace(/[۰-۹]/g, (d) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)))
  );

  const [subView, setSubView] = useState<'builder' | 'import' | 'banks'>('builder');
  const [banks, setBanks] = useState<ExamQuestionBank[]>(() => {
    try {
      const raw = localStorage.getItem(LOCAL_EXAM_BANKS_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          return sanitizeClientBanks(
            parsed,
            readLocalDeletedSet(LOCAL_DELETED_BANK_IDS_KEY),
            readLocalDeletedSet(LOCAL_DELETED_QUESTION_IDS_KEY)
          );
        }
      }
    } catch (_) {}
    return [];
  });
  const banksRef = useRef<ExamQuestionBank[]>(banks);
  const saveQueueRef = useRef<Record<string, Promise<void>>>({});
  const bankEditRevRef = useRef<Record<string, number>>({});
  const inspectSaveTimersRef = useRef<Record<string, ReturnType<typeof setTimeout>>>({});
  const [inspectSaveState, setInspectSaveState] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const [isLoadingBanks, setIsLoadingBanks] = useState(false);

  // Import / Extraction Form State
  const [importGrade, setImportGrade] = useState<string>(config.defaultGrade || 'ثاني متوسط');
  const [importSubject, setImportSubject] = useState<string>('العلوم');
  const [importTitle, setImportTitle] = useState<string>('');
  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
  const [pastedText, setPastedText] = useState<string>('');
  const [showPasteBox, setShowPasteBox] = useState(false);
  const [textParseMode, setTextParseMode] = useState<'verbatim' | 'ai'>('verbatim');
  const [isExtracting, setIsExtracting] = useState(false);
  const [extractProgress, setExtractProgress] = useState<{
    stepCurrent: number;
    stepTotal: number;
    totalExtracted: number;
    bankId: string;
    statusLabel: string;
  } | null>(null);
  const cancelExtractionRef = useRef(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Builder State ("تحضيري" style)
  const [builderGradeFilter, setBuilderGradeFilter] = useState<string>('الكل');
  const [selectedBankId, setSelectedBankId] = useState<string>('');
  const [typeCounts, setTypeCounts] = useState<Record<ExamQuestionType, number>>(DEFAULT_COUNTS);
  const [typeMarks, setTypeMarks] = useState<Record<ExamQuestionType, number>>(DEFAULT_MARKS);
  const [shuffleSeed, setShuffleSeed] = useState<number>(1);
  const [isRandomOrder, setIsRandomOrder] = useState<boolean>(false);

  // Exam Sheet Metadata & Official Formatting Controls (Tahdeeri Parity)
  // Teacher name MUST stay empty unless manager explicitly enters it
  const [showMirrorCover, setShowMirrorCover] = useState<boolean>(false);
  const [examSchoolName, setExamSchoolName] = useState<string>(config.schoolName || '');
  const [examEducationDept, setExamEducationDept] = useState<string>('');
  const [examEducationOffice, setExamEducationOffice] = useState<string>('');
  const [examGradeOverride, setExamGradeOverride] = useState<string>('');
  const [examTitle, setExamTitle] = useState<string>('ورقة عمل');
  const [examPeriod, setExamPeriod] = useState<string>('الأول ١٤٤٨');
  const [examDuration, setExamDuration] = useState<string>('ساعتان');
  const [examTeacherName, setExamTeacherName] = useState<string>('');
  const [arabicDigits, setArabicDigits] = useState<boolean>(true);

  // PDF Layout & Design Settings (shared live with "معاينة PDF" modal)
  const [pdfColumns, setPdfColumns] = useState<ExamColumnsCount>(1);
  const [pdfFontSize, setPdfFontSize] = useState<ExamFontScale>('medium');
  const [pdfTemplate, setPdfTemplate] = useState<ExamPaperTemplate>('official');
  const [pdfLanguage, setPdfLanguage] = useState<ExamLanguageMode>('ar');

  // Modals & Live Preview State
  const [statusBanner, setStatusBanner] = useState<{ type: 'success' | 'error' | 'info'; message: string } | null>(null);
  const [previewModalOpen, setPreviewModalOpen] = useState(false);
  const [previewShowAnswers, setPreviewShowAnswers] = useState(false);
  const [previewPageUrls, setPreviewPageUrls] = useState<string[]>([]);
  const [previewZoom, setPreviewZoom] = useState<'fit' | 'wide' | 'ultra'>('fit');
  const [isRenderingPreview, setIsRenderingPreview] = useState(false);
  const lastInitializedBankIdRef = useRef<string>('');

  const [inspectBankId, setInspectBankId] = useState<string | null>(null);
  const [inspectTypeFilter, setInspectTypeFilter] = useState<string>('all');
  const [inspectSearch, setInspectSearch] = useState<string>('');
  const [confirmDeleteBankId, setConfirmDeleteBankId] = useState<string | null>(null);
  const [isExportingPdf, setIsExportingPdf] = useState(false);
  const [bankSearch, setBankSearch] = useState('');
  const [bankGradeFilter, setBankGradeFilter] = useState('الكل');

  // Answer Key Management State (AI Solver & Manual Paste)
  const [answerModalOpen, setAnswerModalOpen] = useState(false);
  const [pastedAnswerKey, setPastedAnswerKey] = useState('');
  const [isSolvingAnswers, setIsSolvingAnswers] = useState(false);
  const [answerFeedback, setAnswerFeedback] = useState<{ type: 'success' | 'error' | 'info'; message: string } | null>(
    null
  );

  const syncLocalCache = (nextBanks: ExamQuestionBank[]) => {
    const clean = sanitizeClientBanks(
      nextBanks,
      readLocalDeletedSet(LOCAL_DELETED_BANK_IDS_KEY),
      readLocalDeletedSet(LOCAL_DELETED_QUESTION_IDS_KEY)
    );
    banksRef.current = clean;
    try {
      localStorage.setItem(LOCAL_EXAM_BANKS_KEY, JSON.stringify(clean));
    } catch (_) {}
  };

  useEffect(() => {
    banksRef.current = banks;
  }, [banks]);

  const safeReadJsonResponse = async (
    res: Response
  ): Promise<{ isStaticHost: boolean; data: any }> => {
    const contentType = (res.headers.get('content-type') || '').toLowerCase();
    const raw = await res.text().catch(() => '');
    const trimmed = raw.trim();
    const looksHtml =
      contentType.includes('text/html') ||
      trimmed.startsWith('<!') ||
      trimmed.startsWith('<html');

    if (trimmed && (trimmed.startsWith('{') || trimmed.startsWith('[') || contentType.includes('application/json'))) {
      try {
        return { isStaticHost: false, data: JSON.parse(trimmed) };
      } catch {
        // fall through on truncated JSON
      }
    }

    if (looksHtml || res.status === 404 || res.status === 405) {
      return { isStaticHost: true, data: null };
    }
    return { isStaticHost: false, data: null };
  };

  const enqueueBankSave = (bankToSave: ExamQuestionBank, extraDeletedQuestionIds?: string[]): Promise<boolean> => {
    const bankId = bankToSave.id;
    const deletedBankSet = readLocalDeletedSet(LOCAL_DELETED_BANK_IDS_KEY);
    if (deletedBankSet.has(bankId)) {
      return Promise.resolve(false);
    }

    const deletedQuestionSet = addLocalDeletedIds(
      LOCAL_DELETED_QUESTION_IDS_KEY,
      extraDeletedQuestionIds || []
    );
    const rev = (bankEditRevRef.current[bankId] || 0) + 1;
    bankEditRevRef.current[bankId] = rev;

    const cleanPayloadBank = sanitizeClientBanks(
      [bankToSave],
      deletedBankSet,
      deletedQuestionSet
    )[0];

    if (!cleanPayloadBank) {
      return Promise.resolve(false);
    }

    const prevTask = saveQueueRef.current[bankId] || Promise.resolve();
    let succeeded = true;

    const nextTask = prevTask
      .catch(() => {})
      .then(async () => {
        if (readLocalDeletedSet(LOCAL_DELETED_BANK_IDS_KEY).has(bankId)) {
          succeeded = false;
          return;
        }
        try {
          await firestoreSync.saveExamBank({
            ...cleanPayloadBank,
            deletedQuestionIds: Array.from(deletedQuestionSet),
          });

          const res = await fetch('/api/exams/banks', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'x-manager-code': managerCode,
            },
            body: JSON.stringify({
              bank: cleanPayloadBank,
              deletedQuestionIds: Array.from(deletedQuestionSet),
            }),
          }).catch(() => null);

          if (res) {
            const parsed = await safeReadJsonResponse(res);
            if (res.status === 410 || parsed.data?.deleted) {
              addLocalDeletedIds(LOCAL_DELETED_BANK_IDS_KEY, [bankId]);
              void firestoreSync.deleteExamBank(bankId).catch(() => {});
              setBanks((prev) => {
                const filtered = prev.filter((b) => b.id !== bankId);
                syncLocalCache(filtered);
                return filtered;
              });
              succeeded = false;
              return;
            }
            if (!parsed.isStaticHost && res.ok) {
              if (Array.isArray(parsed.data?.deletedBankIds)) {
                addLocalDeletedIds(LOCAL_DELETED_BANK_IDS_KEY, parsed.data.deletedBankIds);
              }
              if (Array.isArray(parsed.data?.deletedQuestionIds)) {
                addLocalDeletedIds(LOCAL_DELETED_QUESTION_IDS_KEY, parsed.data.deletedQuestionIds);
              }
              if (parsed.data?.bank && bankEditRevRef.current[bankId] === rev) {
                const curDeletedBanks = readLocalDeletedSet(LOCAL_DELETED_BANK_IDS_KEY);
                const curDeletedQs = readLocalDeletedSet(LOCAL_DELETED_QUESTION_IDS_KEY);
                const serverBankClean = sanitizeClientBanks([parsed.data.bank], curDeletedBanks, curDeletedQs)[0];
                if (serverBankClean) {
                  setBanks((prev) => {
                    const exists = prev.some((b) => b.id === serverBankClean.id);
                    const next = exists
                      ? prev.map((b) => (b.id === serverBankClean.id ? serverBankClean : b))
                      : [serverBankClean, ...prev];
                    syncLocalCache(next);
                    return next;
                  });
                }
              }
            }
          }
          succeeded = true;
        } catch {
          succeeded = true;
        }
      });

    saveQueueRef.current[bankId] = nextTask;
    return nextTask.then(() => succeeded);
  };

  const fetchBanksFromServer = async () => {
    setIsLoadingBanks(true);
    try {
      const [cloudBanks, res] = await Promise.all([
        firestoreSync.fetchExamBanks().catch(() => null),
        fetch('/api/exams/banks', {
          headers: { 'x-manager-code': managerCode },
          cache: 'no-store',
        }).catch(() => null),
      ]);

      const localDeletedBanksBefore = readLocalDeletedSet(LOCAL_DELETED_BANK_IDS_KEY);
      const localDeletedQsBefore = readLocalDeletedSet(LOCAL_DELETED_QUESTION_IDS_KEY);
      const parsed = res ? await safeReadJsonResponse(res) : { isStaticHost: true, data: null };
      const serverRawBanks: ExamQuestionBank[] =
        res && res.ok && !parsed.isStaticHost && parsed.data && Array.isArray(parsed.data.banks)
          ? parsed.data.banks
          : [];

      const mergedDeletedBanks = addLocalDeletedIds(
        LOCAL_DELETED_BANK_IDS_KEY,
        Array.isArray(parsed.data?.deletedBankIds) ? parsed.data.deletedBankIds : []
      );
      const mergedDeletedQuestions = addLocalDeletedIds(
        LOCAL_DELETED_QUESTION_IDS_KEY,
        Array.isArray(parsed.data?.deletedQuestionIds) ? parsed.data.deletedQuestionIds : []
      );

      for (const sb of serverRawBanks) {
        if (localDeletedBanksBefore.has(sb.id)) {
          void fetch(`/api/exams/banks/${encodeURIComponent(sb.id)}`, {
            method: 'DELETE',
            headers: { 'x-manager-code': managerCode },
          }).catch(() => {});
          void firestoreSync.deleteExamBank(sb.id).catch(() => {});
        }
      }

      const cleanCloudBanks = sanitizeClientBanks(
        Array.isArray(cloudBanks) ? cloudBanks : [],
        mergedDeletedBanks,
        mergedDeletedQuestions
      );
      const cleanServerBanks = sanitizeClientBanks(
        serverRawBanks,
        mergedDeletedBanks,
        mergedDeletedQuestions
      );

      const combinedMap = new Map<string, ExamQuestionBank>();
      for (const cb of cleanCloudBanks) {
        combinedMap.set(cb.id, cb);
      }
      for (const sb of cleanServerBanks) {
        if (!combinedMap.has(sb.id)) {
          combinedMap.set(sb.id, sb);
          if ((sb.questions?.length || 0) > 0) {
            void firestoreSync.saveExamBank(sb).catch(() => {});
          }
        }
      }

      const knownIds = new Set(combinedMap.keys());
      const unsyncedLocalBanks = sanitizeClientBanks(
        banksRef.current,
        mergedDeletedBanks,
        mergedDeletedQuestions
      ).filter((lb) => !knownIds.has(lb.id) && (lb.questions?.length || 0) > 0);

      for (const lb of unsyncedLocalBanks) {
        combinedMap.set(lb.id, lb);
        void enqueueBankSave(lb);
      }

      const merged = Array.from(combinedMap.values());
      if (merged.length > 0 || Array.isArray(cloudBanks) || (res && res.ok && !parsed.isStaticHost)) {
        setBanks(merged);
        syncLocalCache(merged);
        if ((!selectedBankId || mergedDeletedBanks.has(selectedBankId)) && merged.length > 0) {
          setSelectedBankId(merged[0].id);
        } else if (merged.length === 0) {
          setSelectedBankId('');
        }
      }
    } catch (e) {
      console.warn('Could not fetch exam banks:', e);
    } finally {
      setIsLoadingBanks(false);
    }
  };

  useEffect(() => {
    void fetchBanksFromServer();
    const unsubBanks = firestoreSync.subscribeExamBanks((cloudList) => {
      const deletedBanks = readLocalDeletedSet(LOCAL_DELETED_BANK_IDS_KEY);
      const deletedQs = readLocalDeletedSet(LOCAL_DELETED_QUESTION_IDS_KEY);
      const clean = sanitizeClientBanks(cloudList, deletedBanks, deletedQs);
      setBanks((prev) => {
        const cleanIds = new Set(clean.map((b) => b.id));
        const localOnly = prev.filter((b) => !cleanIds.has(b.id) && !deletedBanks.has(b.id) && (b.questions?.length || 0) > 0);
        const merged = [...localOnly, ...clean];
        syncLocalCache(merged);
        return merged;
      });
    });
    return () => {
      unsubBanks();
    };
  }, [managerCode]);

  const filteredBuilderBanks = useMemo(() => {
    if (builderGradeFilter === 'الكل') return banks;
    return banks.filter((b) => b.grade === builderGradeFilter);
  }, [banks, builderGradeFilter]);

  const activeBank = useMemo(() => {
    return (
      filteredBuilderBanks.find((b) => b.id === selectedBankId) ||
      filteredBuilderBanks[0] ||
      null
    );
  }, [filteredBuilderBanks, selectedBankId]);

  useEffect(() => {
    if (filteredBuilderBanks.length > 0) {
      if (!filteredBuilderBanks.some((b) => b.id === selectedBankId)) {
        setSelectedBankId(filteredBuilderBanks[0].id);
      }
    }
  }, [filteredBuilderBanks, selectedBankId]);

  const availableByType = useMemo(() => {
    const map: Record<ExamQuestionType, ExamQuestion[]> = {
      mcq: [],
      true_false: [],
      matching: [],
      fill_blank: [],
      essay: [],
      ordering: [],
      word_bank: [],
    };
    if (!activeBank) return map;
    for (const q of activeBank.questions || []) {
      const t = map[q.questionType] ? q.questionType : 'essay';
      map[t].push(q);
    }
    return map;
  }, [activeBank]);

  useEffect(() => {
    if (!activeBank) return;
    const bankChanged = lastInitializedBankIdRef.current !== activeBank.id;
    const qCount = activeBank.questions?.length || 0;
    if (bankChanged && qCount > 0) {
      lastInitializedBankIdRef.current = activeBank.id;
    }

    setTypeCounts((prev) => {
      const next = { ...prev };
      let anySelected = false;
      for (const t of CARD_ORDER) {
        const avail = availableByType[t].length;
        if (next[t] > avail) next[t] = avail;
        if (next[t] > 0 && avail > 0) anySelected = true;
      }
      if (!anySelected || (bankChanged && qCount > 0)) {
        for (const t of CARD_ORDER) {
          const avail = availableByType[t].length;
          next[t] = avail > 0 ? Math.min(avail, t === 'essay' || t === 'matching' ? 5 : 10) : 0;
        }
      }
      return next;
    });
    setExamGradeOverride(activeBank.grade);
  }, [activeBank?.id, activeBank?.questions?.length, availableByType]);

  const selectedSections: ExamSectionSelection[] = useMemo(() => {
    const seededSort = (arr: ExamQuestion[], seedOffset: number) => {
      if (!isRandomOrder) return arr;
      const copy = [...arr];
      let s = shuffleSeed * 9301 + seedOffset * 49297 + 233280;
      for (let i = copy.length - 1; i > 0; i--) {
        s = (s * 9301 + 49297) % 233280;
        const j = Math.floor((s / 233280) * (i + 1));
        [copy[i], copy[j]] = [copy[j], copy[i]];
      }
      return copy;
    };

    const displayOrder: ExamQuestionType[] = [
      'mcq',
      'true_false',
      'matching',
      'fill_blank',
      'word_bank',
      'ordering',
      'essay',
    ];

    return displayOrder
      .map((qType, idx) => {
        const pool = availableByType[qType] || [];
        const wanted = Math.min(Math.max(0, typeCounts[qType] || 0), pool.length);
        const picked = seededSort(pool, idx + 1).slice(0, wanted);
        return {
          questionType: qType,
          label: QUESTION_TYPE_META[qType].label,
          instruction: QUESTION_TYPE_META[qType].instruction,
          pointsPerQuestion: Math.max(0.5, Number(typeMarks[qType] || 1)),
          questions: picked,
        };
      })
      .filter((sec) => sec.questions.length > 0);
  }, [availableByType, typeCounts, typeMarks, isRandomOrder, shuffleSeed]);

  const totalSelectedQuestions = useMemo(
    () => selectedSections.reduce((sum, s) => sum + s.questions.length, 0),
    [selectedSections]
  );

  const totalExamMarks = useMemo(
    () =>
      Math.round(
        selectedSections.reduce((sum, s) => sum + s.questions.length * s.pointsPerQuestion, 0) * 10
      ) / 10,
    [selectedSections]
  );

  const selectedQuestionIds = useMemo(
    () => selectedSections.flatMap((s) => s.questions.map((q) => q.id)),
    [selectedSections]
  );

  const hasValidQuestionAnswer = (val?: string) => {
    const s = (val || '').trim();
    if (!s) return false;
    return !/^(?:[\.\-_—\s؟?]+|غير\s*محدد|غير\s*معروف|لا\s*يوجد|لم\s*يحدد|N\/A)$/i.test(s);
  };

  const answerCoverageStats = useMemo(() => {
    const selectedQs = selectedSections.flatMap((s) => s.questions);
    const totalSel = selectedQs.length;
    const answeredSel = selectedQs.filter((q) => hasValidQuestionAnswer(q.correctAnswer)).length;
    const bankTotal = activeBank?.questions?.length || 0;
    const bankAnswered = (activeBank?.questions || []).filter((q) =>
      hasValidQuestionAnswer(q.correctAnswer)
    ).length;
    return { totalSel, answeredSel, bankTotal, bankAnswered };
  }, [selectedSections, activeBank]);

  // Live PDF Preview Auto-Regeneration whenever preview modal is open or any PDF layout toggle changes!
  useEffect(() => {
    if (!previewModalOpen || !activeBank || selectedSections.length === 0) return;
    let cancelled = false;
    setIsRenderingPreview(true);

    const timer = setTimeout(async () => {
      try {
        const payload = buildExamExportPayload(selectedSections, {
          examTitle: examTitle.trim() || `اختبار مادة ${activeBank.subject}`,
          grade: examGradeOverride.trim() || activeBank.grade,
          subject: activeBank.subject,
          semester: examPeriod,
          period: examPeriod,
          durationMinutes: examDuration,
          teacherName: examTeacherName,
          schoolName: examSchoolName,
          educationDept: examEducationDept,
          educationOffice: examEducationOffice,
          config,
          includeAnswers: previewShowAnswers,
          columns: pdfColumns,
          fontSize: pdfFontSize,
          template: pdfTemplate,
          language: pdfLanguage,
          arabicDigits,
          showMirrorCover,
        });
        const urls = await renderExamPreviewDataUrls(payload);
        if (!cancelled) {
          setPreviewPageUrls(urls);
        }
      } catch (err) {
        console.warn('Preview render warning:', err);
      } finally {
        if (!cancelled) setIsRenderingPreview(false);
      }
    }, 80);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [
    previewModalOpen,
    previewShowAnswers,
    pdfColumns,
    pdfFontSize,
    pdfTemplate,
    pdfLanguage,
    arabicDigits,
    showMirrorCover,
    examTitle,
    examPeriod,
    examDuration,
    examTeacherName,
    examSchoolName,
    examEducationDept,
    examEducationOffice,
    examGradeOverride,
    selectedSections,
    activeBank?.id,
    activeBank?.updatedAt,
  ]);

  const handleFilesSelected = (e: React.ChangeEvent<HTMLInputElement>) => {
    const list = Array.from(e.target.files || []);
    if (list.length === 0) return;
    setSelectedFiles(list);
    if (!importTitle.trim() && list[0]) {
      setImportTitle(list[0].name.replace(/\.[^.]+$/, ''));
    }
  };

  const runBrowserExtractionFallback = async (
    combinedRawText: string
  ): Promise<ExamQuestionBank> => {
    setExtractProgress({
      stepCurrent: 1,
      stepTotal: 3,
      totalExtracted: 0,
      bankId: '',
      statusLabel: 'جارٍ قراءة واستخراج الأسئلة مباشرة...',
    });

    let localText = combinedRawText;
    let hasUnreadableImages = false;

    for (const file of selectedFiles) {
      const lower = file.name.toLowerCase();
      if (lower.endsWith('.docx')) {
        const docxTxt = await extractTextFromDocxFileBrowser(file);
        if (docxTxt) localText = localText ? `${localText}\n\n${docxTxt}` : docxTxt;
      } else if (lower.endsWith('.pdf')) {
        const pdfTxt = await extractTextFromPdfFileBrowser(file);
        if (pdfTxt) {
          localText = localText ? `${localText}\n\n${pdfTxt}` : pdfTxt;
        } else {
          hasUnreadableImages = true;
        }
      } else if (file.type.startsWith('image/') || /\.(png|jpe?g|webp|gif)$/i.test(lower)) {
        hasUnreadableImages = true;
      }
    }

    if (!localText.trim()) {
      throw new Error(
        hasUnreadableImages
          ? 'هذا الملف يحتوي على خطوط مخصصة غير قياسية أو صور ممسوحة ويحتاج لخادم الذكاء الاصطناعي النشط لقراءته بدقة. على الاستضافة الثابتة يمكنك رفع ملف Word (.docx) أو لصق نص الأسئلة مباشرة.'
          : 'لم يتم العثور على نص مقروء داخل الملف. تأكد من سلامة الملف أو الصق النص مباشرة.'
      );
    }

    setExtractProgress({
      stepCurrent: 2,
      stepTotal: 3,
      totalExtracted: 0,
      bankId: '',
      statusLabel: 'جارٍ تصنيف الأسئلة ووضع كل سؤال في قسمه الصحيح...',
    });

    await new Promise((r) => setTimeout(r, 20));
    const extractedQs = parseQuestionsFromText(localText);
    if (extractedQs.length === 0) {
      throw new Error('لم يتم التعرف على أسئلة واضحة داخل الملف. تأكد من ترقيم الأسئلة ثم أعد المحاولة.');
    }

    const cleanTitle =
      importTitle.trim() ||
      (selectedFiles[0]?.name || '').replace(/\.[^.]+$/, '') ||
      `بنك أسئلة ${importSubject} - ${importGrade}`;

    const bank: ExamQuestionBank = {
      id: `bank_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      title: cleanTitle,
      grade: importGrade,
      subject: importSubject,
      sourceFileName: selectedFiles[0]?.name || 'أسئلة_منسوخة.txt',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      questions: extractedQs,
      extractionComplete: true,
    };

    setBanks((prev) => {
      const updated = [bank, ...prev.filter((b) => b.id !== bank.id)];
      syncLocalCache(updated);
      return updated;
    });
    setSelectedBankId(bank.id);
    setBuilderGradeFilter('الكل');
    void enqueueBankSave(bank);
    return bank;
  };

  const handleStartAiExtraction = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isExtracting) return;
    if (selectedFiles.length === 0 && !pastedText.trim()) {
      setStatusBanner({
        type: 'error',
        message: 'يرجى اختيار ملف الأسئلة (PDF أو Word .docx أو نص أو صور) أو لصق الأسئلة أولاً.',
      });
      return;
    }

    setStatusBanner(null);
    setIsExtracting(true);
    cancelExtractionRef.current = false;

    try {
      setExtractProgress({
        stepCurrent: 0,
        stepTotal: 1,
        totalExtracted: 0,
        bankId: '',
        statusLabel: 'جارٍ قراءة الملف وتجهيز الاستخراج السريع بالذكاء الاصطناعي...',
      });

      const payloadFiles: Array<{ fileName: string; mimeType: string; base64Data: string }> = [];
      let combinedRawText = pastedText.trim();

      for (const file of selectedFiles) {
        const lower = file.name.toLowerCase();
        if (lower.endsWith('.txt') || lower.endsWith('.csv') || lower.endsWith('.md')) {
          const text = await readFileAsText(file);
          if (text.trim()) {
            combinedRawText = combinedRawText ? `${combinedRawText}\n\n${text.trim()}` : text.trim();
          }
        } else {
          const b64 = await readFileAsBase64(file);
          payloadFiles.push({
            fileName: file.name,
            mimeType:
              file.type ||
              (lower.endsWith('.pdf')
                ? 'application/pdf'
                : lower.endsWith('.docx')
                ? 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
                : 'application/octet-stream'),
            base64Data: b64,
          });
        }
      }

      const hasImageFilesOnly = payloadFiles.some((f) => {
        const lowerName = f.fileName.toLowerCase();
        return /\.(png|jpe?g|webp|gif|bmp)$/i.test(lowerName) || f.mimeType.startsWith('image/');
      });
      const effectiveParseMode: 'verbatim' | 'ai' =
        !hasImageFilesOnly && (combinedRawText.length > 0 || payloadFiles.length > 0) && textParseMode === 'verbatim'
          ? 'verbatim'
          : 'ai';

      let startRes: Response | null = null;
      let startParsed: { isStaticHost: boolean; data: any } = { isStaticHost: true, data: null };

      try {
        startRes = await fetch('/api/exams/start-extraction', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-manager-code': managerCode,
          },
          body: JSON.stringify({
            title: importTitle.trim(),
            grade: importGrade,
            subject: importSubject,
            sourceFileName: selectedFiles[0]?.name || 'أسئلة_منسوخة.txt',
            rawText: combinedRawText,
            files: payloadFiles,
            parseMode: effectiveParseMode,
          }),
        });
        startParsed = await safeReadJsonResponse(startRes);
      } catch {
        startParsed = { isStaticHost: true, data: null };
      }

      let latestBank: ExamQuestionBank;
      if (!startRes || startParsed.isStaticHost) {
        latestBank = await runBrowserExtractionFallback(combinedRawText);
      } else {
        if (!startRes.ok) {
          throw new Error(startParsed.data?.error || 'تعذر بدء استخراج الأسئلة من الملف.');
        }

        // Fast immediate completion (100% verbatim parsed written/DOCX/TXT bank)
        if (startParsed.data?.immediateComplete && startParsed.data?.bank) {
          latestBank = startParsed.data.bank;
          setBanks((prev) => {
            const updated = [latestBank, ...prev.filter((b) => b.id !== latestBank.id)];
            syncLocalCache(updated);
            return updated;
          });
          setSelectedBankId(latestBank.id);
          setBuilderGradeFilter('الكل');
        } else {
          if (!startParsed.data || !startParsed.data.jobId) {
            throw new Error('استجابة غير مكتملة من الخادم، يرجى إعادة المحاولة.');
          }

          const jobId: string = startParsed.data.jobId;
          const newBankId: string = startParsed.data.bankId;
          const mode: string = startParsed.data.mode || 'file_iterative';
          latestBank = startParsed.data.bank;
          let stepTotal: number = startParsed.data.totalStepsEstimated || 1;

          const upsertExtractedBankState = (candidateBank: ExamQuestionBank) => {
            if (!candidateBank || !candidateBank.id) return;
            const deletedBankSet = readLocalDeletedSet(LOCAL_DELETED_BANK_IDS_KEY);
            if (deletedBankSet.has(candidateBank.id)) return;
            if ((candidateBank.questions?.length || 0) === 0 && candidateBank.extractionComplete === false) {
              return;
            }
            const cleanCandidate = sanitizeClientBanks(
              [candidateBank],
              deletedBankSet,
              readLocalDeletedSet(LOCAL_DELETED_QUESTION_IDS_KEY)
            )[0];
            if (!cleanCandidate) return;
            setBanks((prev) => {
              const exists = prev.some((b) => b.id === cleanCandidate.id);
              const updated = exists
                ? prev.map((b) => (b.id === cleanCandidate.id ? cleanCandidate : b))
                : [cleanCandidate, ...prev];
              syncLocalCache(updated);
              return updated;
            });
            setSelectedBankId(cleanCandidate.id);
            setBuilderGradeFilter('الكل');
          };

          upsertExtractedBankState(latestBank);

          const callExtractBatchWithRetry = async (
            bIdx?: number
          ): Promise<{ batchRes: Response; batchParsed: { isStaticHost: boolean; data: any } }> => {
            const maxAttempts = 3;
            let lastBatchRes: Response | null = null;
            let lastParsed: { isStaticHost: boolean; data: any } = { isStaticHost: false, data: null };

            for (let attempt = 0; attempt < maxAttempts; attempt++) {
              try {
                const batchRes = await fetch('/api/exams/extract-next-batch', {
                  method: 'POST',
                  headers: {
                    'Content-Type': 'application/json',
                    'x-manager-code': managerCode,
                  },
                  body: JSON.stringify(
                    typeof bIdx === 'number' ? { jobId, batchIndex: bIdx } : { jobId }
                  ),
                });
                const batchParsed = await safeReadJsonResponse(batchRes);
                lastBatchRes = batchRes;
                lastParsed = batchParsed;

                if (batchRes.ok && !batchParsed.isStaticHost && batchParsed.data) {
                  return { batchRes, batchParsed };
                }

                const errMsg = String(batchParsed.data?.error || '');
                const nonRetryable =
                  batchRes.status === 401 ||
                  batchRes.status === 403 ||
                  batchRes.status === 404 ||
                  batchRes.status === 410 ||
                  errMsg.includes('الحصة اليومية') ||
                  errMsg.includes('مفتاح');

                if (nonRetryable) {
                  break;
                }
              } catch {
                // Transient network failure; retry below
              }

              if (attempt < maxAttempts - 1 && !cancelExtractionRef.current) {
                await new Promise((r) => setTimeout(r, 1000 * (attempt + 1)));
              }
            }

            if (!lastBatchRes || !lastBatchRes.ok || lastParsed.isStaticHost || !lastParsed.data) {
              throw new Error(
                lastParsed.data?.error ||
                  `توقفت العملية عند السؤال رقم ${latestBank.questions?.length || 0} وتم حفظ ما تم استخراجه.`
              );
            }
            return { batchRes: lastBatchRes, batchParsed: lastParsed };
          };

          if ((mode === 'text_chunks' || mode === 'image_batches') && stepTotal > 1) {
            // Sequential reliable batching (avoids concurrent 429 spikes and preserves every saved question)
            let completedCount = 0;
            for (let bIdx = 0; bIdx < stepTotal && !cancelExtractionRef.current; bIdx++) {
              setExtractProgress({
                stepCurrent: completedCount,
                stepTotal,
                totalExtracted: latestBank.questions?.length || 0,
                bankId: newBankId,
                statusLabel: `الذكاء الاصطناعي يستخرج الدفعة (${completedCount + 1} من ${stepTotal})...`,
              });

              const { batchParsed } = await callExtractBatchWithRetry(bIdx);
              latestBank = batchParsed.data.bank;
              completedCount = Number(batchParsed.data.stepCurrent || completedCount + 1);
              stepTotal = Number(batchParsed.data.stepTotal || stepTotal);

              upsertExtractedBankState(latestBank);

              setExtractProgress({
                stepCurrent: completedCount,
                stepTotal,
                totalExtracted: latestBank.questions?.length || 0,
                bankId: newBankId,
                statusLabel:
                  completedCount < stepTotal
                    ? `تم استخراج وتصنيف ${latestBank.questions?.length || 0} سؤالاً...`
                    : `اكتمل استخراج جميع الأسئلة (${latestBank.questions?.length || 0} سؤالاً)!`,
              });
            }
          } else {
            // Iterative continuation loop (for single chunk or PDF)
            let hasMore = true;
            let stepCurrent = 0;

            while (hasMore && !cancelExtractionRef.current) {
              setExtractProgress({
                stepCurrent,
                stepTotal,
                totalExtracted: latestBank.questions?.length || 0,
                bankId: newBankId,
                statusLabel: `الذكاء الاصطناعي يستخرج الدفعة ${stepCurrent + 1} من ${stepTotal}... (تم حفظ ${latestBank.questions?.length || 0} سؤالاً حتى الآن)`,
              });

              const { batchParsed } = await callExtractBatchWithRetry();
              latestBank = batchParsed.data.bank;
              hasMore = Boolean(batchParsed.data.hasMore);
              stepCurrent = Number(batchParsed.data.stepCurrent || stepCurrent + 1);
              stepTotal = Number(batchParsed.data.stepTotal || stepTotal);

              upsertExtractedBankState(latestBank);

              setExtractProgress({
                stepCurrent,
                stepTotal,
                totalExtracted: latestBank.questions?.length || 0,
                bankId: newBankId,
                statusLabel: hasMore
                  ? `تم استخراج ${latestBank.questions?.length || 0} سؤالاً... جارٍ إكمال البقية`
                  : `اكتمل استخراج جميع الأسئلة بنجاح (${latestBank.questions?.length || 0} سؤالاً)!`,
              });
            }
          }
        }
      }

      const finalCount = latestBank.questions?.length || 0;
      setSelectedFiles([]);
      setPastedText('');
      setImportTitle('');
      if (fileInputRef.current) fileInputRef.current.value = '';

      setStatusBanner({
        type: finalCount > 0 ? 'success' : 'error',
        message:
          finalCount > 0
            ? cancelExtractionRef.current
              ? `تم إيقاف الاستخراج وحفظ ${finalCount} سؤالاً في بنك «${latestBank.title}».`
              : `تم استخراج وتصنيف ${finalCount} سؤالاً بدقة لصف (${latestBank.grade} - ${latestBank.subject})!`
            : 'لم يتم العثور على أسئلة واضحة داخل الملف. تأكد من وضوح النص وحاول مرة أخرى.',
      });

      if (finalCount > 0) {
        setSubView('builder');
      }
    } catch (err: any) {
      setStatusBanner({
        type: 'error',
        message: err?.message || 'حدث خطأ أثناء استخراج الأسئلة.',
      });
    } finally {
      setIsExtracting(false);
    }
  };

  const handleAdjustCount = (type: ExamQuestionType, delta: number) => {
    const maxAvail = availableByType[type].length;
    setTypeCounts((prev) => {
      const curr = prev[type] || 0;
      const next = Math.max(0, Math.min(maxAvail, curr + delta));
      return { ...prev, [type]: next };
    });
  };

  const handleSetCountDirect = (type: ExamQuestionType, valStr: string) => {
    const maxAvail = availableByType[type].length;
    const parsed = parseInt(valStr.replace(/[^\d]/g, ''), 10);
    const next = Number.isNaN(parsed) ? 0 : Math.max(0, Math.min(maxAvail, parsed));
    setTypeCounts((prev) => ({ ...prev, [type]: next }));
  };

  const handleAdjustMarks = (type: ExamQuestionType, delta: number) => {
    setTypeMarks((prev) => {
      const curr = prev[type] || 1;
      const next = Math.max(0.5, Math.min(50, Math.round((curr + delta) * 10) / 10));
      return { ...prev, [type]: next };
    });
  };

  const handleSetMarksDirect = (type: ExamQuestionType, valStr: string) => {
    const parsed = parseFloat(valStr);
    const next = Number.isNaN(parsed) ? 1 : Math.max(0.5, Math.min(50, parsed));
    setTypeMarks((prev) => ({ ...prev, [type]: next }));
  };

  const handleDeleteBank = async (bankId: string) => {
    addLocalDeletedIds(LOCAL_DELETED_BANK_IDS_KEY, [bankId]);
    if (inspectBankId === bankId) {
      setInspectBankId(null);
    }
    const next = banksRef.current.filter((b) => b.id !== bankId);
    setBanks(next);
    syncLocalCache(next);
    if (selectedBankId === bankId) {
      setSelectedBankId(next[0]?.id || '');
    }
    setConfirmDeleteBankId(null);

    try {
      await firestoreSync.deleteExamBank(bankId).catch(() => {});
      const res = await fetch(`/api/exams/banks/${encodeURIComponent(bankId)}`, {
        method: 'DELETE',
        headers: { 'x-manager-code': managerCode },
      }).catch(() => null);
      if (res) {
        const parsed = await safeReadJsonResponse(res);
        if (Array.isArray(parsed.data?.deletedBankIds)) {
          addLocalDeletedIds(LOCAL_DELETED_BANK_IDS_KEY, parsed.data.deletedBankIds);
        }
      }
      setStatusBanner({ type: 'success', message: 'تم حذف بنك الأسئلة نهائياً وتعميم الحذف على جميع الأجهزة.' });
    } catch {
      setStatusBanner({ type: 'success', message: 'تم حذف بنك الأسئلة نهائياً.' });
    }
  };

  const applyLatestBankMutation = (
    bankId: string,
    mutator: (latestBank: ExamQuestionBank) => ExamQuestionBank
  ): ExamQuestionBank | null => {
    let mutatedResult: ExamQuestionBank | null = null;
    const currentList = banksRef.current;
    const target = currentList.find((b) => b.id === bankId);
    if (!target) return null;
    mutatedResult = mutator(target);
    const next = currentList.map((b) => (b.id === bankId ? mutatedResult! : b));
    setBanks(next);
    syncLocalCache(next);
    return mutatedResult;
  };

  const scheduleInspectorSave = (bankId: string, mutatedBank: ExamQuestionBank) => {
    setInspectSaveState('saving');
    if (inspectSaveTimersRef.current[bankId]) {
      clearTimeout(inspectSaveTimersRef.current[bankId]);
    }
    inspectSaveTimersRef.current[bankId] = setTimeout(async () => {
      delete inspectSaveTimersRef.current[bankId];
      const ok = await enqueueBankSave(mutatedBank);
      setInspectSaveState(ok ? 'saved' : 'error');
    }, 350);
  };

  const flushInspectorSave = async (bankId: string) => {
    if (inspectSaveTimersRef.current[bankId]) {
      clearTimeout(inspectSaveTimersRef.current[bankId]);
      delete inspectSaveTimersRef.current[bankId];
    }
    const latest = banksRef.current.find((b) => b.id === bankId);
    if (!latest) return;
    setInspectSaveState('saving');
    const ok = await enqueueBankSave(latest);
    setInspectSaveState(ok ? 'saved' : 'error');
  };

  const handleDeleteQuestionFromBank = async (bankId: string, qId: string) => {
    addLocalDeletedIds(LOCAL_DELETED_QUESTION_IDS_KEY, [qId]);
    setInspectSaveState('saving');
    applyLatestBankMutation(bankId, (latest) => ({
      ...latest,
      deletedQuestionIds: Array.from(
        new Set([...(Array.isArray((latest as any).deletedQuestionIds) ? (latest as any).deletedQuestionIds : []), qId])
      ),
      questions: latest.questions.filter((q) => q.id !== qId),
      updatedAt: new Date().toISOString(),
    }));

    try {
      const res = await fetch(
        `/api/exams/banks/${encodeURIComponent(bankId)}/questions/${encodeURIComponent(qId)}`,
        {
          method: 'DELETE',
          headers: { 'x-manager-code': managerCode },
        }
      );
      const parsed = await safeReadJsonResponse(res);
      if (Array.isArray(parsed.data?.deletedQuestionIds)) {
        addLocalDeletedIds(LOCAL_DELETED_QUESTION_IDS_KEY, parsed.data.deletedQuestionIds);
      }
      if (!parsed.isStaticHost && !res.ok) {
        setInspectSaveState('error');
        return;
      }
      setInspectSaveState('saved');
    } catch {
      setInspectSaveState('saved');
    }
  };

  const handleChangeQuestionTypeInBank = async (
    bankId: string,
    qId: string,
    newType: ExamQuestionType
  ) => {
    const updatedBank = applyLatestBankMutation(bankId, (latest) => ({
      ...latest,
      questions: latest.questions.map((q) => (q.id === qId ? { ...q, questionType: newType } : q)),
      updatedAt: new Date().toISOString(),
    }));
    if (updatedBank) {
      setInspectSaveState('saving');
      const ok = await enqueueBankSave(updatedBank);
      setInspectSaveState(ok ? 'saved' : 'error');
    }
  };

  const handleUpdateQuestionFieldsInBank = (
    bankId: string,
    qId: string,
    patch: Partial<ExamQuestion>
  ) => {
    const updatedBank = applyLatestBankMutation(bankId, (latest) => ({
      ...latest,
      questions: latest.questions.map((q) => (q.id === qId ? { ...q, ...patch } : q)),
      updatedAt: new Date().toISOString(),
    }));
    if (updatedBank) {
      scheduleInspectorSave(bankId, updatedBank);
    }
  };

  const handleUpdateQuestionAnswerInBank = async (
    bankId: string,
    qId: string,
    correctAnswer: string,
    immediate = false
  ) => {
    const updatedBank = applyLatestBankMutation(bankId, (latest) => ({
      ...latest,
      questions: latest.questions.map((q) => (q.id === qId ? { ...q, correctAnswer } : q)),
      updatedAt: new Date().toISOString(),
    }));
    if (updatedBank) {
      if (immediate) {
        setInspectSaveState('saving');
        const ok = await enqueueBankSave(updatedBank);
        setInspectSaveState(ok ? 'saved' : 'error');
      } else {
        scheduleInspectorSave(bankId, updatedBank);
      }
    }
  };

  const handleAddManualQuestionToBank = async (bankId: string) => {
    const defaultType: ExamQuestionType =
      inspectTypeFilter !== 'all' ? (inspectTypeFilter as ExamQuestionType) : 'mcq';
    const newQ: ExamQuestion = {
      id: `q_manual_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      questionType: defaultType,
      prompt: 'سؤال جديد',
      options: defaultType === 'mcq' ? ['الخيار الأول', 'الخيار الثاني', 'الخيار الثالث', 'الخيار الرابع'] : undefined,
      matchingRight: defaultType === 'matching' ? ['الإجابة المقابلة'] : undefined,
      correctAnswer: defaultType === 'true_false' ? 'صح' : '',
    };
    const updatedBank = applyLatestBankMutation(bankId, (latest) => ({
      ...latest,
      questions: [newQ, ...(latest.questions || [])],
      updatedAt: new Date().toISOString(),
    }));
    if (updatedBank) {
      setInspectSaveState('saving');
      const ok = await enqueueBankSave(updatedBank);
      setInspectSaveState(ok ? 'saved' : 'error');
    }
  };

  const handleSolveAnswersWithAi = async (
    targetBank: ExamQuestionBank,
    overwriteExisting = false,
    openPreviewAfter = true
  ): Promise<ExamQuestionBank | null> => {
    if (!targetBank || isSolvingAnswers) return null;
    setIsSolvingAnswers(true);
    setAnswerFeedback(null);
    setStatusBanner(null);
    try {
      await flushInspectorSave(targetBank.id);
      const res = await fetch('/api/exams/solve-answers', {
        method: 'POST',
        cache: 'no-store',
        headers: {
          'Content-Type': 'application/json',
          'x-manager-code': managerCode,
        },
        body: JSON.stringify({
          bankId: targetBank.id,
          overwriteExisting,
          questionIds: selectedQuestionIds.length > 0 ? selectedQuestionIds : undefined,
        }),
      });
      const parsed = await safeReadJsonResponse(res);
      if (parsed.isStaticHost) {
        throw new Error(
          'حل الأسئلة التلقائي بالذكاء الاصطناعي يتطلب الاتصال بخادم المنصة النشط. يمكنك استخدام «إعطاء / لصق الإجابات» الآن أو تعديل الإجابات مباشرة.'
        );
      }
      if (!res.ok || !parsed.data?.bank) {
        throw new Error(parsed.data?.error || 'تعذر حل الإجابات حالياً.');
      }

      const updatedBank: ExamQuestionBank = parsed.data.bank;
      setBanks((prev) => {
        const next = prev.map((b) => (b.id === updatedBank.id ? updatedBank : b));
        syncLocalCache(next);
        return next;
      });
      void firestoreSync.saveExamBank(updatedBank).catch(() => {});
      setAnswerModalOpen(false);
      setPreviewShowAnswers(true);
      if (openPreviewAfter && totalSelectedQuestions > 0) {
        setPreviewModalOpen(true);
      }
      const selectedIdSet = new Set(selectedQuestionIds);
      const solvedSelectedCount = (updatedBank.questions || [])
        .filter((q) => (selectedIdSet.size > 0 ? selectedIdSet.has(q.id) : true))
        .filter((q) => hasValidQuestionAnswer(q.correctAnswer)).length;
      const targetTotalCount = selectedIdSet.size > 0 ? selectedIdSet.size : updatedBank.questions.length;
      const missingCount = Math.max(0, targetTotalCount - solvedSelectedCount);

      const msg = {
        type: missingCount === 0 ? ('success' as const) : ('info' as const),
        message:
          missingCount === 0
            ? `تم توفير الإجابات الصحيحة لجميع الأسئلة (${solvedSelectedCount} من ${targetTotalCount}) بنجاح!`
            : `تم حل ${solvedSelectedCount} من ${targetTotalCount} سؤالاً. اضغط على «حل بالذكاء الاصطناعي» مجدداً لاستكمال الـ ${missingCount} المتبقية.`,
      };
      setAnswerFeedback(msg);
      setStatusBanner(msg);
      return updatedBank;
    } catch (err: any) {
      const errMsg = {
        type: 'error' as const,
        message: err?.message || 'حدث خطأ أثناء حل الإجابات.',
      };
      setAnswerFeedback(errMsg);
      setStatusBanner(errMsg);
      return null;
    } finally {
      setIsSolvingAnswers(false);
    }
  };

  const handleApplyPastedAnswers = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeBank || isSolvingAnswers) return;
    const rawKey = pastedAnswerKey.trim();
    if (!rawKey) {
      const msg = {
        type: 'error' as const,
        message: 'يرجى كتابة أو لصق الإجابات أولاً (مثال: 1- أ، 2- ب، 3- صح...).',
      };
      setAnswerFeedback(msg);
      setStatusBanner(msg);
      return;
    }

    setIsSolvingAnswers(true);
    setAnswerFeedback(null);
    setStatusBanner(null);
    try {
      await flushInspectorSave(activeBank.id);
      let updatedBank: ExamQuestionBank | null = null;
      let matchedCount = 0;

      // Apply instant local matching against selected exam questions first so offline/edge cases never lose answers
      const targetIds = selectedQuestionIds.length > 0 ? selectedQuestionIds : undefined;

      try {
        const res = await fetch('/api/exams/solve-answers', {
          method: 'POST',
          cache: 'no-store',
          headers: {
            'Content-Type': 'application/json',
            'x-manager-code': managerCode,
          },
          body: JSON.stringify({
            bankId: activeBank.id,
            pastedAnswerKey: rawKey,
            questionIds: targetIds,
          }),
        });
        const parsed = await safeReadJsonResponse(res);
        if (res.ok && !parsed.isStaticHost && parsed.data?.bank) {
          updatedBank = parsed.data.bank;
          matchedCount = Number(parsed.data.updatedCount || 0);
        }
      } catch {
        // fallback cleanly to instant in-browser matching
      }

      if (!updatedBank) {
        const resLocal = applyManualAnswerKeyToQuestions(activeBank.questions || [], rawKey, targetIds);
        matchedCount = resLocal.matchedCount;
        updatedBank = {
          ...activeBank,
          questions: resLocal.updatedQuestions,
          updatedAt: new Date().toISOString(),
        };
        await enqueueBankSave(updatedBank);
      }

      setBanks((prev) => {
        const next = prev.map((b) => (b.id === updatedBank!.id ? updatedBank! : b));
        syncLocalCache(next);
        return next;
      });

      if (matchedCount > 0) {
        setAnswerModalOpen(false);
        setPastedAnswerKey('');
        setPreviewShowAnswers(true);
        if (totalSelectedQuestions > 0) {
          setPreviewModalOpen(true);
        }
        const okMsg = {
          type: 'success' as const,
          message: `تم اعتماد إجابات ${matchedCount} سؤالاً فوراً وتم فتح نموذج الإجابات المظلّل بالأخضر!`,
        };
        setAnswerFeedback(okMsg);
        setStatusBanner(okMsg);
      } else {
        const warnMsg = {
          type: 'error' as const,
          message: 'لم يتم مطابقة أي إجابة — تأكد من ترقيم الإجابات مثل: 1- أ ، 2- صح ، أو سطر لكل سؤال بالترتيب.',
        };
        setAnswerFeedback(warnMsg);
        setStatusBanner(warnMsg);
      }
    } finally {
      setIsSolvingAnswers(false);
    }
  };

  const buildPayloadForMode = (includeAnswers: boolean, overrideBank?: ExamQuestionBank | null) => {
    const bankRef = overrideBank || activeBank;
    if (!bankRef) return null;
    const freshById = new Map<string, ExamQuestion>();
    (bankRef.questions || []).forEach((q) => freshById.set(q.id, q));
    const sectionsToExport = overrideBank
      ? selectedSections.map((sec) => ({
          ...sec,
          questions: sec.questions.map((q) => freshById.get(q.id) || q),
        }))
      : selectedSections;
    return buildExamExportPayload(sectionsToExport, {
      examTitle: examTitle.trim() || `اختبار مادة ${bankRef.subject}`,
      grade: examGradeOverride.trim() || bankRef.grade,
      subject: bankRef.subject,
      semester: examPeriod,
      period: examPeriod,
      durationMinutes: examDuration,
      teacherName: examTeacherName,
      schoolName: examSchoolName,
      educationDept: examEducationDept,
      educationOffice: examEducationOffice,
      config,
      includeAnswers,
      columns: pdfColumns,
      fontSize: pdfFontSize,
      template: pdfTemplate,
      language: pdfLanguage,
      arabicDigits,
      showMirrorCover,
    });
  };

  const handleExportAction = async (
    mode: 'exam_pdf' | 'answer_pdf' | 'exam_word' | 'answer_word' | 'share_pdf' | 'share_answer_pdf'
  ) => {
    if (!activeBank || selectedSections.length === 0) {
      const msg = {
        type: 'error' as const,
        message: 'اختر عدداً من الأسئلة أولاً (اضغط + في البطاقات) قبل التنزيل أو المشاركة.',
      };
      setAnswerFeedback(msg);
      setStatusBanner(msg);
      return;
    }

    const isAnswerMode = mode === 'answer_pdf' || mode === 'answer_word' || mode === 'share_answer_pdf';
    let bankForExport: ExamQuestionBank = activeBank;

    if (isAnswerMode && answerCoverageStats.answeredSel < answerCoverageStats.totalSel) {
      const solvedBank = await handleSolveAnswersWithAi(activeBank, false, false);
      if (solvedBank) {
        bankForExport = solvedBank;
      } else if (answerCoverageStats.answeredSel === 0) {
        setAnswerModalOpen(true);
        return;
      }
    }

    const payload = buildPayloadForMode(isAnswerMode, bankForExport);
    if (!payload) return;

    if (mode === 'exam_word' || mode === 'answer_word') {
      await downloadExamWordDoc(payload);
      const okMsg = {
        type: 'success' as const,
        message:
          mode === 'answer_word'
            ? 'تم تنزيل نموذج الإجابة بصيغة Word (.doc) بنجاح.'
            : 'تم تنزيل ورقة الاختبار بصيغة Word (.doc) القابل للتعديل.',
      };
      setAnswerFeedback(okMsg);
      setStatusBanner(okMsg);
      return;
    }

    setIsExportingPdf(true);
    try {
      if (mode === 'share_pdf' || mode === 'share_answer_pdf') {
        const res = await shareExamPdf(payload);
        const okMsg = {
          type: 'success' as const,
          message:
            res === 'shared'
              ? 'تمت مشاركة ملف الـ PDF بنجاح.'
              : 'تم تنزيل ملف الـ PDF على جهازك للمشاركة.',
        };
        setAnswerFeedback(okMsg);
        setStatusBanner(okMsg);
      } else {
        await downloadExamPdf(payload);
        const okMsg = {
          type: 'success' as const,
          message:
            mode === 'answer_pdf'
              ? 'تم تنزيل ملف إجابات PDF المظلّل بالإجابات الصحيحة بنجاح.'
              : `تم تنزيل ورقة الاختبار PDF (${totalSelectedQuestions} سؤالاً / ${totalExamMarks} درجة) بنجاح.`,
        };
        setAnswerFeedback(okMsg);
        setStatusBanner(okMsg);
      }
    } catch (e) {
      const errMsg = { type: 'error' as const, message: 'حدث خطأ أثناء تجهيز ملف الـ PDF.' };
      setAnswerFeedback(errMsg);
      setStatusBanner(errMsg);
    } finally {
      setIsExportingPdf(false);
    }
  };

  const inspectedBank = useMemo(
    () => banks.find((b) => b.id === inspectBankId) || null,
    [banks, inspectBankId]
  );

  return (
    <div className="space-y-5" dir="rtl">
      {/* Top Manager-Only Header Card */}
      <div className="bg-gradient-to-l from-slate-900 via-sky-950 to-slate-900 text-white p-5 rounded-2xl border border-sky-700/60 shadow-md space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="w-12 h-12 rounded-2xl bg-sky-500/20 border border-sky-400/40 flex items-center justify-center shrink-0">
              <ClipboardList className="w-6 h-6 text-sky-300" />
            </div>
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-lg sm:text-xl font-black">قسم اختبارات المدير (تحضيري الذكي)</h2>
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-400 text-slate-950 text-[11px] font-black">
                  <ShieldCheck className="w-3.5 h-3.5" />
                  <span>للمدير فقط · مخفي عن الطلاب</span>
                </span>
              </div>
              <p className="text-xs text-sky-100/85 leading-relaxed max-w-2xl">
                ارفع ملفاً يحتوي على 185 إلى 300+ سؤال (PDF أو Word .docx أو صور أو نص)، وسيستخرج الذكاء الاصطناعي كل سؤال ويضعه في نوعه الصحيح مع معاينة حية لورقة الاختبار وتنزيل Word وPDF رسمي.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setSubView('builder')}
              className={`px-3.5 py-2 rounded-xl text-xs font-black transition-all flex items-center gap-1.5 cursor-pointer ${
                subView === 'builder'
                  ? 'bg-sky-500 text-white shadow-md'
                  : 'bg-white/10 hover:bg-white/20 text-sky-100'
              }`}
            >
              <ListChecks className="w-4 h-4" />
              <span>تحديد الأسئلة والاختبار</span>
            </button>

            <button
              type="button"
              onClick={() => setSubView('import')}
              className={`px-3.5 py-2 rounded-xl text-xs font-black transition-all flex items-center gap-1.5 cursor-pointer ${
                subView === 'import'
                  ? 'bg-emerald-500 text-white shadow-md'
                  : 'bg-white/10 hover:bg-white/20 text-sky-100'
              }`}
            >
              <Upload className="w-4 h-4" />
              <span>رفع ملف أسئلة جديد</span>
            </button>

            <button
              type="button"
              onClick={() => setSubView('banks')}
              className={`px-3.5 py-2 rounded-xl text-xs font-black transition-all flex items-center gap-1.5 cursor-pointer ${
                subView === 'banks'
                  ? 'bg-amber-500 text-slate-950 shadow-md'
                  : 'bg-white/10 hover:bg-white/20 text-sky-100'
              }`}
            >
              <FolderOpen className="w-4 h-4" />
              <span>البنوك المحفوظة ({banks.length})</span>
            </button>
          </div>
        </div>
      </div>

      {/* Inline Status Alert */}
      {statusBanner && (
        <div
          className={`p-4 rounded-2xl border flex items-start justify-between gap-3 text-xs font-bold ${
            statusBanner.type === 'success'
              ? 'bg-emerald-50 border-emerald-300 text-emerald-950'
              : statusBanner.type === 'error'
              ? 'bg-rose-50 border-rose-300 text-rose-950'
              : 'bg-sky-50 border-sky-300 text-sky-950'
          }`}
        >
          <div className="flex items-start gap-2.5">
            {statusBanner.type === 'success' ? (
              <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
            ) : (
              <AlertCircle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
            )}
            <span className="leading-relaxed">{statusBanner.message}</span>
          </div>
          <button
            type="button"
            onClick={() => setStatusBanner(null)}
            className="p-1 rounded-lg hover:bg-black/5 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* VIEW 1: AI IMPORT & CHUNKED EXTRACTION */}
      {subView === 'import' && (
        <div className="bg-white p-5 sm:p-6 rounded-2xl border-2 border-sky-200 shadow-xs space-y-5">
          <div className="flex items-center justify-between gap-3 pb-3 border-b border-slate-100">
            <div className="flex items-center gap-2.5">
              <div className="w-10 h-10 rounded-xl bg-sky-100 text-sky-700 flex items-center justify-center">
                <Sparkles className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-black text-sm sm:text-base text-slate-900">
                  استخراج بنك الأسئلة من الملف بالذكاء الاصطناعي (185 إلى 300+ سؤال)
                </h3>
                <p className="text-[11px] text-slate-500">
                  استخراج سريع ومتوازي يضع كل سؤال في مكانه الصحيح دون تعليق.
                </p>
              </div>
            </div>
          </div>

          <form onSubmit={handleStartAiExtraction} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  الصف الدراسي للملف *
                </label>
                <select
                  value={importGrade}
                  onChange={(e) => setImportGrade(e.target.value)}
                  disabled={isExtracting}
                  className="w-full px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-900 focus:bg-white focus:border-sky-600"
                >
                  {AVAILABLE_GRADES.map((g) => (
                    <option key={g} value={g}>
                      {g}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  المادة الدراسية *
                </label>
                <select
                  value={importSubject}
                  onChange={(e) => setImportSubject(e.target.value)}
                  disabled={isExtracting}
                  className="w-full px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-900 focus:bg-white focus:border-sky-600"
                >
                  {SUBJECTS_LIST.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  اسم بنك الأسئلة (للرجوع إليه لاحقاً)
                </label>
                <input
                  type="text"
                  value={importTitle}
                  onChange={(e) => setImportTitle(e.target.value)}
                  disabled={isExtracting}
                  placeholder={`مثال: بنك أسئلة ${importSubject} - ${importGrade}`}
                  className="w-full px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold focus:bg-white focus:border-sky-600"
                />
              </div>
            </div>

            <div className="p-5 rounded-2xl border-2 border-dashed border-sky-300 bg-sky-50/50 space-y-3 text-center">
              <Upload className="w-8 h-8 text-sky-600 mx-auto" />
              <div className="space-y-1">
                <p className="text-xs sm:text-sm font-black text-slate-900">
                  اختر ملف الأسئلة (PDF، Word .docx، ملف نصي TXT، أو صور صفحات)
                </p>
                <p className="text-[11px] text-slate-500">
                  يستخرج جميع الأسئلة بدقة ويحفظها حسب الصف والمادة تلقائياً.
                </p>
              </div>

              <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                <input
                  ref={fileInputRef}
                  type="file"
                  multiple
                  accept=".pdf,.docx,.txt,.csv,.md,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,image/*"
                  onChange={handleFilesSelected}
                  disabled={isExtracting}
                  className="hidden"
                />
                <button
                  type="button"
                  disabled={isExtracting}
                  onClick={() => fileInputRef.current?.click()}
                  className="px-5 py-2.5 bg-sky-600 hover:bg-sky-700 disabled:opacity-50 text-white text-xs font-black rounded-xl shadow-xs cursor-pointer flex items-center gap-2"
                >
                  <Upload className="w-4 h-4" />
                  <span>اختيار الملف / الصور من الجهاز</span>
                </button>

                <button
                  type="button"
                  disabled={isExtracting}
                  onClick={() => setShowPasteBox(!showPasteBox)}
                  className="px-4 py-2.5 bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 text-xs font-bold rounded-xl cursor-pointer"
                >
                  {showPasteBox ? 'إخفاء خانة اللصق' : 'أو لصق نص الأسئلة مباشرة'}
                </button>
              </div>

              {selectedFiles.length > 0 && (
                <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
                  {selectedFiles.map((f, idx) => (
                    <span
                      key={idx}
                      className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-white border border-sky-200 text-xs font-bold text-sky-900 shadow-2xs"
                    >
                      <FileText className="w-3.5 h-3.5 text-sky-600" />
                      <span>{f.name}</span>
                      <span className="text-[10px] text-slate-400">
                        ({(f.size / (1024 * 1024)).toFixed(2)} MB)
                      </span>
                    </span>
                  ))}
                </div>
              )}
            </div>

            {showPasteBox && (
              <div className="space-y-2 bg-slate-50/90 p-3.5 rounded-2xl border border-slate-200">
                <label className="block text-xs font-bold text-slate-700">
                  كتابة أو لصق نص الأسئلة (1 إلى 300 سؤال)
                </label>
                <textarea
                  rows={7}
                  value={pastedText}
                  onChange={(e) => setPastedText(e.target.value)}
                  disabled={isExtracting}
                  placeholder={'مثال:\n1- عاصمة المملكة العربية السعودية هي:\nأ- الرياض  ب- جدة  ج- الدمام  د- مكة\n2- الشمس نجم مضيء ( صح / خطأ )'}
                  className="w-full p-3 bg-white border border-slate-200 rounded-xl text-xs leading-relaxed focus:border-sky-600 focus:outline-none"
                />
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3 bg-slate-50 p-3 rounded-2xl border border-slate-200">
              <div className="text-[11px] font-bold text-slate-700">
                طريقة الاستخراج من النص / الملفات النصية (Word و TXT و PDF النصي):
              </div>
              <div className="flex flex-wrap items-center gap-1.5 bg-white p-1 rounded-xl border border-slate-200 text-[11px]">
                <button
                  type="button"
                  disabled={isExtracting}
                  onClick={() => setTextParseMode('verbatim')}
                  className={`px-3 py-1.5 rounded-lg font-black cursor-pointer transition-all ${
                    textParseMode === 'verbatim'
                      ? 'bg-emerald-600 text-white shadow-2xs'
                      : 'text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  حرفي 100% كما هو (فوري وبدون تعديل)
                </button>
                <button
                  type="button"
                  disabled={isExtracting}
                  onClick={() => setTextParseMode('ai')}
                  className={`px-3 py-1.5 rounded-lg font-black cursor-pointer transition-all ${
                    textParseMode === 'ai'
                      ? 'bg-sky-600 text-white shadow-2xs'
                      : 'text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  استخراج وتصنيف بالذكاء الاصطناعي (للصور والـ PDF الممسوح)
                </button>
              </div>
            </div>

            {isExtracting && extractProgress && (
              <div className="bg-sky-950 text-white p-4 sm:p-5 rounded-2xl border border-sky-700 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs sm:text-sm font-black">
                    <RefreshCw className="w-4 h-4 text-sky-400 animate-spin" />
                    <span>{extractProgress.statusLabel}</span>
                  </div>
                  <span className="px-3 py-1 rounded-full bg-emerald-500 text-slate-950 text-xs font-black">
                    {extractProgress.totalExtracted} سؤال مستخرج
                  </span>
                </div>

                <div className="w-full h-3 bg-slate-800 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-gradient-to-l from-emerald-400 to-sky-400 transition-all duration-300"
                    style={{
                      width: `${Math.min(
                        100,
                        Math.max(
                          8,
                          Math.round((extractProgress.stepCurrent / Math.max(1, extractProgress.stepTotal)) * 100)
                        )
                      )}%`,
                    }}
                  />
                </div>

                <div className="flex items-center justify-between text-[11px] text-sky-200">
                  <span>
                    التقدم: {extractProgress.stepCurrent} من {extractProgress.stepTotal}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      cancelExtractionRef.current = true;
                    }}
                    className="inline-flex items-center gap-1 px-3 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-bold cursor-pointer"
                  >
                    <StopCircle className="w-3.5 h-3.5" />
                    <span>إيقاف والاحتفاظ بما تم استخراجه</span>
                  </button>
                </div>
              </div>
            )}

            <div className="flex items-center justify-end gap-3 pt-1">
              <button
                type="submit"
                disabled={isExtracting}
                className="px-6 py-3 bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 text-white text-xs sm:text-sm font-black rounded-xl shadow-sm flex items-center gap-2 cursor-pointer"
              >
                <Sparkles className="w-4 h-4" />
                <span>
                  {isExtracting
                    ? 'جارٍ الاستخراج السريع وتصنيف الأسئلة...'
                    : 'بدء استخراج جميع الأسئلة وحفظها'}
                </span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* VIEW 2: SAVED QUESTION BANKS */}
      {subView === 'banks' && (
        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100">
            <div>
              <h3 className="font-black text-sm sm:text-base text-slate-900">
                بنوك الأسئلة المستخرجة والمحفوظة للمدير
              </h3>
              <p className="text-[11px] text-slate-500">
                اختر أي ملف مرفوع حسب الصف والمادة لتعديل أسئلته أو تصميم اختبار جديد منه.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={bankSearch}
                  onChange={(e) => setBankSearch(e.target.value)}
                  placeholder="بحث باسم البنك أو المادة..."
                  className="pr-8 pl-3 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs"
                />
              </div>

              <select
                value={bankGradeFilter}
                onChange={(e) => setBankGradeFilter(e.target.value)}
                className="px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold"
              >
                <option value="الكل">كل الصفوف</option>
                {AVAILABLE_GRADES.map((g) => (
                  <option key={g} value={g}>
                    {g}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {isLoadingBanks && banks.length === 0 ? (
            <div className="py-12 text-center text-xs text-slate-500">جارٍ تحميل بنوك الأسئلة...</div>
          ) : banks.length === 0 ? (
            <div className="py-12 text-center space-y-3">
              <FolderOpen className="w-10 h-10 text-slate-300 mx-auto" />
              <p className="text-xs font-bold text-slate-600">لا توجد بنوك أسئلة محفوظة حتى الآن.</p>
              <button
                type="button"
                onClick={() => setSubView('import')}
                className="px-4 py-2 bg-sky-600 text-white text-xs font-black rounded-xl cursor-pointer"
              >
                رفع أول ملف أسئلة بالذكاء الاصطناعي
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {banks
                .filter((b) => bankGradeFilter === 'الكل' || b.grade === bankGradeFilter)
                .filter(
                  (b) =>
                    !bankSearch.trim() ||
                    b.title.includes(bankSearch) ||
                    b.subject.includes(bankSearch) ||
                    b.sourceFileName.includes(bankSearch)
                )
                .map((bank) => {
                  const typeSummary = CARD_ORDER.map((t) => ({
                    type: t,
                    count: (bank.questions || []).filter((q) => q.questionType === t).length,
                  })).filter((x) => x.count > 0);

                  return (
                    <div
                      key={bank.id}
                      className="p-4 rounded-2xl border border-slate-200 bg-slate-50/70 hover:border-sky-300 transition-all space-y-3"
                    >
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-black">
                          <span className="px-2 py-0.5 rounded-md bg-sky-100 text-sky-900">{bank.grade}</span>
                          <span className="px-2 py-0.5 rounded-md bg-emerald-100 text-emerald-900">{bank.subject}</span>
                          <span className="px-2 py-0.5 rounded-md bg-slate-200 text-slate-800">
                            {bank.questions?.length || 0} سؤال
                          </span>
                        </div>
                        <h4 className="font-black text-sm text-slate-900 truncate">{bank.title}</h4>
                        <p className="text-[10px] text-slate-400 truncate">المصدر: {bank.sourceFileName}</p>
                      </div>

                      {typeSummary.length > 0 && (
                        <div className="flex flex-wrap gap-1.5">
                          {typeSummary.map((item) => (
                            <span
                              key={item.type}
                              className="text-[10px] font-bold px-2 py-0.5 rounded-lg bg-white border border-slate-200 text-slate-700"
                            >
                              {QUESTION_TYPE_META[item.type].label}: {item.count}
                            </span>
                          ))}
                        </div>
                      )}

                      <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-200/80">
                        <button
                          type="button"
                          onClick={() => {
                            setBuilderGradeFilter('الكل');
                            setSelectedBankId(bank.id);
                            setSubView('builder');
                          }}
                          className="px-3.5 py-2 bg-sky-600 hover:bg-sky-700 text-white text-xs font-black rounded-xl cursor-pointer flex items-center gap-1.5"
                        >
                          <ListChecks className="w-3.5 h-3.5" />
                          <span>فتح في صانع الاختبار</span>
                        </button>

                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              setInspectBankId(bank.id);
                              setInspectTypeFilter('all');
                              setInspectSearch('');
                              setInspectSaveState('idle');
                            }}
                            className="px-3 py-2 bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 text-xs font-bold rounded-xl cursor-pointer flex items-center gap-1"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                            <span>استعراض وتعديل</span>
                          </button>

                          {confirmDeleteBankId === bank.id ? (
                            <button
                              type="button"
                              onClick={() => handleDeleteBank(bank.id)}
                              className="px-3 py-2 bg-rose-600 text-white text-xs font-black rounded-xl cursor-pointer"
                            >
                              تأكيد الحذف
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteBankId(bank.id)}
                              className="p-2 bg-white hover:bg-rose-50 text-rose-600 border border-slate-200 rounded-xl cursor-pointer"
                              title="حذف البنك"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
            </div>
          )}
        </div>
      )}

      {/* VIEW 3: TAHDEERI-STYLE EXAM BUILDER */}
      {subView === 'builder' && (
        <div className="space-y-5">
          {banks.length === 0 ? (
            <div className="bg-white p-8 rounded-2xl border-2 border-dashed border-sky-200 text-center space-y-4">
              <div className="w-16 h-16 rounded-2xl bg-sky-50 text-sky-600 flex items-center justify-center mx-auto border border-sky-100">
                <Upload className="w-8 h-8" />
              </div>
              <div className="space-y-1.5 max-w-md mx-auto">
                <h3 className="text-base font-black text-slate-900">
                  ابدأ برفع ملف الأسئلة ليقوم الذكاء الاصطناعي بتجهيزها
                </h3>
                <p className="text-xs text-slate-500 leading-relaxed">
                  أرسل أي ملف (185 إلى 300+ سؤال) بصيغة PDF أو Word أو نص أو صور، واختر الصف والمادة، وستظهر لك جميع الأنواع جاهزة للاختيار والمعاينة والتنزيل في أي وقت.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSubView('import')}
                className="px-6 py-3 bg-sky-600 hover:bg-sky-700 text-white text-xs sm:text-sm font-black rounded-xl shadow-sm inline-flex items-center gap-2 cursor-pointer"
              >
                <Sparkles className="w-4 h-4" />
                <span>رفع ملف الأسئلة الآن</span>
              </button>
            </div>
          ) : (
            <>
              {/* Bank & Grade Picker Bar */}
              <div className="bg-white p-4 sm:p-5 rounded-2xl border border-slate-200 shadow-xs space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
                  <div className="md:col-span-3">
                    <label className="block text-[11px] font-black text-slate-600 mb-1">
                      تصفية حسب الصف الدراسي
                    </label>
                    <select
                      value={builderGradeFilter}
                      onChange={(e) => setBuilderGradeFilter(e.target.value)}
                      className="w-full px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold"
                    >
                      <option value="الكل">جميع الصفوف ({banks.length})</option>
                      {AVAILABLE_GRADES.map((g) => (
                        <option key={g} value={g}>
                          {g}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="md:col-span-6">
                    <label className="block text-[11px] font-black text-slate-600 mb-1">
                      ملف / بنك الأسئلة المختار
                    </label>
                    <select
                      value={activeBank?.id || ''}
                      onChange={(e) => setSelectedBankId(e.target.value)}
                      className="w-full px-3 py-2.5 bg-sky-50/70 border border-sky-300 rounded-xl text-xs font-black text-slate-900"
                    >
                      {filteredBuilderBanks.length === 0 ? (
                        <option value="">لا توجد ملفات مرفوعة لهذا الصف بعد</option>
                      ) : (
                        filteredBuilderBanks.map((b) => (
                          <option key={b.id} value={b.id}>
                            {b.title} — ({b.grade} · {b.subject} · {b.questions?.length || 0} سؤال متوفر)
                          </option>
                        ))
                      )}
                    </select>
                  </div>

                  <div className="md:col-span-3 flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => activeBank && setInspectBankId(activeBank.id)}
                      disabled={!activeBank}
                      className="w-full px-3 py-2.5 bg-slate-100 hover:bg-slate-200 disabled:opacity-50 text-slate-800 text-xs font-bold rounded-xl cursor-pointer flex items-center justify-center gap-1.5"
                    >
                      <BookOpen className="w-4 h-4 text-sky-700" />
                      <span>عرض كل الأسئلة ({activeBank?.questions?.length || 0})</span>
                    </button>
                  </div>
                </div>
              </div>

              {activeBank && (
                <>
                  {/* TAHDEERI 2-COLUMN QUESTION TYPE CARDS GRID */}
                  <div className="flex flex-wrap items-center justify-between gap-2 px-1">
                    <div className="text-xs font-bold text-slate-600">
                      حدد عدد الأسئلة ودرجة كل سؤال من المتوفر في <strong className="text-slate-900">{activeBank.title}</strong>:
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setIsRandomOrder(!isRandomOrder);
                        setShuffleSeed((s) => s + 1);
                      }}
                      className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-all flex items-center gap-1.5 cursor-pointer ${
                        isRandomOrder
                          ? 'bg-sky-600 text-white border-sky-700 shadow-xs'
                          : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                      }`}
                    >
                      <Shuffle className="w-3.5 h-3.5" />
                      <span>{isRandomOrder ? 'ترتيب عشوائي مفعّل (اضغط للتغيير)' : 'ترتيب تسلسلي (اضغط للعشوائي)'}</span>
                    </button>
                  </div>

                  <div className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-2.5 sm:gap-4">
                    {CARD_ORDER.map((qType) => {
                      const availableCount = availableByType[qType].length;
                      const isAvailable = availableCount > 0;
                      const selectedCount = typeCounts[qType] || 0;
                      const pointsEach = typeMarks[qType] || 1;
                      const meta = QUESTION_TYPE_META[qType];

                      return (
                        <div
                          key={qType}
                          className={`bg-white rounded-2xl border p-3.5 sm:p-5 flex flex-col items-center text-center transition-all shadow-xs ${
                            !isAvailable
                              ? 'border-slate-100 opacity-50 bg-slate-50/70'
                              : selectedCount > 0
                              ? 'border-sky-500 ring-2 ring-sky-500/15 shadow-sm'
                              : 'border-slate-200 hover:border-sky-300'
                          }`}
                        >
                          <div className="mb-1.5 sm:mb-2">{TYPE_ICONS[qType]}</div>
                          <h4 className="text-xs sm:text-sm font-black text-slate-900 leading-tight">{meta.label}</h4>
                          <p className="text-[11px] sm:text-xs text-slate-500 font-semibold mt-0.5">
                            {availableCount} متوفر
                          </p>

                          <div className="flex items-center justify-center gap-1.5 sm:gap-3 my-3 sm:my-4">
                            <button
                              type="button"
                              disabled={!isAvailable || selectedCount >= availableCount}
                              onClick={() => handleAdjustCount(qType, 1)}
                              className="w-9 h-9 sm:w-11 sm:h-11 rounded-full border-2 border-sky-800 text-sky-900 hover:bg-sky-50 disabled:border-slate-200 disabled:text-slate-300 flex items-center justify-center font-black transition-all cursor-pointer active:scale-95 shrink-0"
                            >
                              <Plus className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                            </button>

                            <input
                              type="text"
                              inputMode="numeric"
                              disabled={!isAvailable}
                              value={selectedCount}
                              onChange={(e) => handleSetCountDirect(qType, e.target.value)}
                              className="w-11 sm:w-14 h-9 sm:h-10 text-center rounded-xl border border-slate-300 text-xs sm:text-sm font-black text-slate-900 bg-white focus:border-sky-600 focus:outline-none disabled:bg-slate-100 disabled:text-slate-400"
                            />

                            <button
                              type="button"
                              disabled={!isAvailable || selectedCount <= 0}
                              onClick={() => handleAdjustCount(qType, -1)}
                              className="w-9 h-9 sm:w-11 sm:h-11 rounded-full border-2 border-sky-800 text-sky-900 hover:bg-sky-50 disabled:border-slate-200 disabled:text-slate-300 flex items-center justify-center font-black transition-all cursor-pointer active:scale-95 shrink-0"
                            >
                              <Minus className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                            </button>
                          </div>

                          {isAvailable && (
                            <div className="flex items-center gap-2 sm:gap-3 text-[10px] sm:text-[11px] mb-1.5 sm:mb-2">
                              <button
                                type="button"
                                onClick={() => setTypeCounts((p) => ({ ...p, [qType]: availableCount }))}
                                className="text-sky-700 hover:underline font-bold cursor-pointer"
                              >
                                الكل ({availableCount})
                              </button>
                              <span className="text-slate-300">|</span>
                              <button
                                type="button"
                                onClick={() => setTypeCounts((p) => ({ ...p, [qType]: 0 }))}
                                className="text-slate-500 hover:underline font-bold cursor-pointer"
                              >
                                تصفير
                              </button>
                            </div>
                          )}

                          <div className="w-full border-t border-slate-100 my-1.5 sm:my-2" />

                          <div className="flex items-center justify-center gap-1 text-[11px] sm:text-xs font-black text-amber-600 mt-1 mb-2">
                            <span>الدرجة لكل سؤال</span>
                            <Star className="w-3 h-3 sm:w-3.5 sm:h-3.5 fill-amber-500 text-amber-500 shrink-0" />
                          </div>

                          <div className="flex items-center justify-center gap-1.5 sm:gap-3">
                            <button
                              type="button"
                              disabled={!isAvailable}
                              onClick={() => handleAdjustMarks(qType, 0.5)}
                              className="w-8 h-8 sm:w-9 sm:h-9 rounded-full border-2 border-amber-500 text-amber-600 hover:bg-amber-50 disabled:border-slate-200 disabled:text-slate-300 flex items-center justify-center transition-all cursor-pointer active:scale-95 shrink-0"
                            >
                              <Plus className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
                            </button>

                            <input
                              type="text"
                              inputMode="decimal"
                              disabled={!isAvailable}
                              value={pointsEach}
                              onChange={(e) => handleSetMarksDirect(qType, e.target.value)}
                              className="w-11 sm:w-14 h-8 sm:h-9 text-center rounded-xl border border-slate-300 text-xs sm:text-sm font-black text-slate-900 bg-white focus:border-amber-500 focus:outline-none disabled:bg-slate-100 disabled:text-slate-400"
                            />

                            <button
                              type="button"
                              disabled={!isAvailable || pointsEach <= 0.5}
                              onClick={() => handleAdjustMarks(qType, -0.5)}
                              className="w-8 h-8 sm:w-9 sm:h-9 rounded-full border-2 border-amber-500 text-amber-600 hover:bg-amber-50 disabled:border-slate-200 disabled:text-slate-300 flex items-center justify-center transition-all cursor-pointer active:scale-95 shrink-0"
                            >
                              <Minus className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {/* TAHDEERI EXTRA OPTIONS & OFFICIAL PDF CUSTOMIZATION */}
                  <div className="bg-white rounded-2xl border border-slate-200 shadow-xs p-5 space-y-5">
                    <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
                      <h3 className="text-sm sm:text-base font-black text-slate-900">خيارات إضافية</h3>
                      <div className="flex items-center gap-3 text-xs font-black">
                        <span className="px-3 py-1 rounded-xl bg-sky-50 text-sky-900 border border-sky-200">
                          {totalSelectedQuestions} سؤالاً
                        </span>
                        <span className="px-3 py-1 rounded-xl bg-amber-50 text-amber-900 border border-amber-200">
                          {totalExamMarks} درجة
                        </span>
                      </div>
                    </div>

                    {/* Mirror Cover Toggle */}
                    <label className="flex items-center justify-between gap-3 p-3.5 rounded-xl bg-slate-50 border border-slate-200 cursor-pointer hover:bg-slate-100/70">
                      <span className="text-xs sm:text-sm font-bold text-slate-800">
                        مرآية في أول الاختبار (جدول رصد الدرجات)
                      </span>
                      <input
                        type="checkbox"
                        checked={showMirrorCover}
                        onChange={(e) => setShowMirrorCover(e.target.checked)}
                        className="w-5 h-5 accent-sky-600 rounded cursor-pointer"
                      />
                    </label>

                    {/* Header Metadata Fields (Matching Tahdeeri Screenshot) */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
                      <div>
                        <label className="block text-xs font-bold text-slate-700 mb-1">اسم المدرسة</label>
                        <input
                          type="text"
                          value={examSchoolName}
                          onChange={(e) => setExamSchoolName(e.target.value)}
                          placeholder="اختياري (مثال: متوسطة ...)"
                          className="w-full px-3 py-2.5 bg-white border border-slate-200 rounded-xl text-xs font-bold focus:border-sky-600 focus:outline-none"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-bold text-slate-700 mb-1">إدارة التعليم</label>
                        <input
                          type="text"
                          value={examEducationDept}
                          onChange={(e) => setExamEducationDept(e.target.value)}
                          placeholder="اختياري (مثال: تعليم الرياض)"
                          className="w-full px-3 py-2.5 bg-white border border-slate-200 rounded-xl text-xs font-bold focus:border-sky-600 focus:outline-none"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-bold text-slate-700 mb-1">مكتب التعليم</label>
                        <input
                          type="text"
                          value={examEducationOffice}
                          onChange={(e) => setExamEducationOffice(e.target.value)}
                          placeholder="اختياري"
                          className="w-full px-3 py-2.5 bg-white border border-slate-200 rounded-xl text-xs font-bold focus:border-sky-600 focus:outline-none"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-bold text-slate-700 mb-1">الصف</label>
                        <input
                          type="text"
                          value={examGradeOverride}
                          onChange={(e) => setExamGradeOverride(e.target.value)}
                          placeholder={activeBank.grade}
                          className="w-full px-3 py-2.5 bg-white border border-slate-200 rounded-xl text-xs font-bold focus:border-sky-600 focus:outline-none"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-bold text-slate-700 mb-1">عنوان الاختبار</label>
                        <input
                          type="text"
                          value={examTitle}
                          onChange={(e) => setExamTitle(e.target.value)}
                          placeholder="ورقة عمل أو اختبار فتري أو اختبار نهائي ..."
                          className="w-full px-3 py-2.5 bg-white border border-slate-200 rounded-xl text-xs font-bold focus:border-sky-600 focus:outline-none"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-bold text-slate-700 mb-1">الفترة</label>
                        <input
                          type="text"
                          value={examPeriod}
                          onChange={(e) => setExamPeriod(e.target.value)}
                          placeholder="الأول ١٤٤٨"
                          className="w-full px-3 py-2.5 bg-white border border-slate-200 rounded-xl text-xs font-bold focus:border-sky-600 focus:outline-none"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-bold text-slate-700 mb-1">الزمن</label>
                        <input
                          type="text"
                          value={examDuration}
                          onChange={(e) => setExamDuration(e.target.value)}
                          placeholder="ساعتان"
                          className="w-full px-3 py-2.5 bg-white border border-slate-200 rounded-xl text-xs font-bold focus:border-sky-600 focus:outline-none"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-bold text-slate-700 mb-1">
                          اسم المعلم/ة (يُكتب في آخر الورقة فقط إن أدخلته)
                        </label>
                        <input
                          type="text"
                          value={examTeacherName}
                          onChange={(e) => setExamTeacherName(e.target.value)}
                          placeholder="اتركه فارغاً لعدم إظهاره"
                          className="w-full px-3 py-2.5 bg-white border border-slate-200 rounded-xl text-xs font-bold focus:border-sky-600 focus:outline-none"
                        />
                      </div>
                    </div>

                    {/* Arabic Numerals Switch (أرقام ورموز عربية ٠١٢) */}
                    <button
                      type="button"
                      onClick={() => setArabicDigits(!arabicDigits)}
                      className={`w-full flex items-center justify-between px-4 py-3 rounded-xl border transition-all cursor-pointer ${
                        arabicDigits
                          ? 'bg-emerald-50 border-emerald-400 text-emerald-950'
                          : 'bg-slate-50 border-slate-200 text-slate-700'
                      }`}
                    >
                      <div className="flex items-center gap-2.5">
                        <span className="px-2.5 py-1 rounded-lg bg-emerald-700 text-white text-xs font-black">
                          ٠١٢
                        </span>
                        <span className="text-xs sm:text-sm font-black">أرقام ورموز عربية</span>
                      </div>
                      <div
                        className={`w-11 h-6 rounded-full p-0.5 transition-colors flex items-center ${
                          arabicDigits ? 'bg-emerald-600 justify-start' : 'bg-slate-300 justify-end'
                        }`}
                      >
                        <span className="w-5 h-5 rounded-full bg-white shadow-xs" />
                      </div>
                    </button>

                    {/* PDF Settings Card (Columns + Font Size + 6 Paper Designs + Preview PDF Button) */}
                    <div className="p-4 sm:p-5 rounded-2xl border border-slate-200 bg-slate-50/80 space-y-4">
                      <div className="flex items-center justify-center gap-2 text-slate-900 font-black text-sm">
                        <SlidersHorizontal className="w-4 h-4 text-indigo-600" />
                        <span>إعدادات ملف الـ PDF</span>
                      </div>

                      {/* Columns Selector */}
                      <div className="flex flex-wrap items-center justify-between gap-2 bg-white p-2.5 rounded-xl border border-slate-200">
                        <span className="text-xs font-bold text-slate-700 flex items-center gap-1.5 px-1">
                          <Columns3 className="w-3.5 h-3.5 text-slate-500" />
                          <span>عدد الأعمدة</span>
                        </span>
                        <div className="flex items-center gap-1">
                          {COLUMN_OPTIONS.map((c) => (
                            <button
                              key={c.id}
                              type="button"
                              onClick={() => setPdfColumns(c.id)}
                              className={`px-3 py-1.5 rounded-xl text-xs font-black transition-all cursor-pointer ${
                                pdfColumns === c.id
                                  ? 'bg-indigo-600 text-white shadow-xs'
                                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                              }`}
                            >
                              {c.label}
                            </button>
                          ))}
                        </div>
                      </div>

                      {/* Font Scale Selector */}
                      <div className="flex flex-wrap items-center justify-between gap-2 bg-white p-2.5 rounded-xl border border-slate-200">
                        <span className="text-xs font-bold text-slate-700 flex items-center gap-1.5 px-1">
                          <TypeIcon className="w-3.5 h-3.5 text-slate-500" />
                          <span>الحجم في الـ PDF</span>
                        </span>
                        <div className="flex items-center gap-1">
                          {FONT_SIZE_OPTIONS.map((fs) => (
                            <button
                              key={fs.id}
                              type="button"
                              onClick={() => setPdfFontSize(fs.id)}
                              className={`px-3 py-1.5 rounded-xl text-xs font-black transition-all cursor-pointer ${
                                pdfFontSize === fs.id
                                  ? 'bg-indigo-600 text-white shadow-xs'
                                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                              }`}
                            >
                              {fs.label}
                            </button>
                          ))}
                        </div>
                      </div>

                      {/* 6 Visual Paper Design Templates */}
                      <div className="space-y-2">
                        <div className="flex items-center justify-center gap-1.5 text-xs font-bold text-slate-700">
                          <Palette className="w-3.5 h-3.5 text-indigo-600" />
                          <span>تصميم الورقة</span>
                        </div>
                        <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
                          {TEMPLATE_OPTIONS.map((tpl) => {
                            const active = pdfTemplate === tpl.id;
                            return (
                              <button
                                key={tpl.id}
                                type="button"
                                onClick={() => setPdfTemplate(tpl.id)}
                                className={`p-2 rounded-xl border-2 flex flex-col items-center gap-1.5 transition-all cursor-pointer ${
                                  active
                                    ? 'bg-indigo-600 text-white border-indigo-700 shadow-sm'
                                    : 'bg-white text-slate-800 border-slate-200 hover:border-indigo-300'
                                }`}
                              >
                                <div className={`w-10 h-12 rounded-md bg-white border ${tpl.frameBorder} overflow-hidden flex flex-col p-0.5`}>
                                  <div className={`h-2.5 w-full rounded-2xs ${tpl.headerBg}`} />
                                  <div className="mt-1 space-y-0.5 px-0.5">
                                    <div className={`h-1 w-full rounded-full ${tpl.accentBar} opacity-80`} />
                                    <div className="h-1 w-4/5 bg-slate-200 rounded-full" />
                                    <div className="h-1 w-full bg-slate-200 rounded-full" />
                                    <div className="h-1 w-3/4 bg-slate-200 rounded-full" />
                                  </div>
                                </div>
                                <span className="text-[11px] font-black">{tpl.label}</span>
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      {/* Live Preview Button */}
                      <div className="pt-1 flex justify-center">
                        <button
                          type="button"
                          disabled={totalSelectedQuestions === 0}
                          onClick={() => {
                            setPreviewShowAnswers(false);
                            setPreviewModalOpen(true);
                          }}
                          className="w-full sm:w-auto px-8 py-3 bg-sky-600 hover:bg-sky-700 disabled:opacity-40 text-white text-sm font-black rounded-xl shadow-sm flex items-center justify-center gap-2 cursor-pointer"
                        >
                          <Eye className="w-4 h-4" />
                          <span>معاينة PDF</span>
                        </button>
                      </div>
                    </div>

                    {/* Answers Coverage & Quick Provide/Solve Bar */}
                    <div className="p-4 rounded-2xl border border-emerald-200 bg-emerald-50/70 space-y-3">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div className="space-y-0.5">
                          <div className="flex flex-wrap items-center gap-2 text-xs sm:text-sm font-black text-emerald-950">
                            <KeyRound className="w-4 h-4 text-emerald-700" />
                            <span>نموذج الإجابات وإظهارها</span>
                            <span className="px-2 py-0.5 rounded-full bg-white border border-emerald-300 text-emerald-800 text-[11px]">
                              متوفر {answerCoverageStats.answeredSel} من {answerCoverageStats.totalSel} سؤال مختار
                            </span>
                          </div>
                          <p className="text-[11px] text-emerald-800/90">
                            أعطِ النظام نموذج الإجابات أو اطلب منه حل الأسئلة بالذكاء الاصطناعي لتظهر الإجابات فوراً في المعاينة والملفات.
                          </p>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          <button
                            type="button"
                            disabled={totalSelectedQuestions === 0 || isSolvingAnswers}
                            onClick={() => {
                              setPreviewShowAnswers(true);
                              setPreviewModalOpen(true);
                              if (activeBank && answerCoverageStats.answeredSel < answerCoverageStats.totalSel) {
                                void handleSolveAnswersWithAi(activeBank, false, true);
                              }
                            }}
                            className="px-3.5 py-2 bg-sky-700 hover:bg-sky-800 disabled:opacity-50 text-white text-xs font-black rounded-xl cursor-pointer flex items-center gap-1.5 shadow-2xs"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            <span>عرض الإجابات</span>
                          </button>

                          <button
                            type="button"
                            disabled={isSolvingAnswers}
                            onClick={() => handleSolveAnswersWithAi(activeBank, false, true)}
                            className="px-3.5 py-2 bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-white text-xs font-black rounded-xl cursor-pointer flex items-center gap-1.5 shadow-2xs"
                          >
                            <Wand2 className={`w-3.5 h-3.5 ${isSolvingAnswers ? 'animate-spin' : ''}`} />
                            <span>{isSolvingAnswers ? 'جارٍ الحل...' : 'حل الإجابات بالذكاء الاصطناعي'}</span>
                          </button>

                          <button
                            type="button"
                            disabled={isSolvingAnswers}
                            onClick={() => {
                              setAnswerFeedback(null);
                              setAnswerModalOpen(true);
                            }}
                            className="px-3.5 py-2 bg-white hover:bg-emerald-100 text-emerald-900 border border-emerald-300 text-xs font-black rounded-xl cursor-pointer flex items-center gap-1.5"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                            <span>إعطاء / لصق الإجابات</span>
                          </button>
                        </div>
                      </div>

                      {answerFeedback && (
                        <div
                          className={`p-3 rounded-xl border text-xs font-bold flex items-center justify-between gap-2 ${
                            answerFeedback.type === 'success'
                              ? 'bg-emerald-100 border-emerald-300 text-emerald-950'
                              : answerFeedback.type === 'error'
                              ? 'bg-rose-100 border-rose-300 text-rose-950'
                              : 'bg-sky-100 border-sky-300 text-sky-950'
                          }`}
                        >
                          <span>{answerFeedback.message}</span>
                          <button
                            type="button"
                            onClick={() => setAnswerFeedback(null)}
                            className="p-1 hover:bg-black/5 rounded-lg cursor-pointer shrink-0"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      )}
                    </div>

                    {/* Word / PDF / Share Action Buttons Grid */}
                    <div className="grid grid-cols-2 gap-2.5">
                      <button
                        type="button"
                        disabled={totalSelectedQuestions === 0}
                        onClick={() => handleExportAction('exam_word')}
                        className="px-4 py-3 bg-sky-800 hover:bg-sky-900 disabled:opacity-40 text-white text-xs sm:text-sm font-black rounded-xl shadow-xs flex items-center justify-center gap-2 cursor-pointer"
                      >
                        <FileDown className="w-4 h-4" />
                        <span>تنزيل Word</span>
                      </button>

                      <button
                        type="button"
                        disabled={totalSelectedQuestions === 0}
                        onClick={() => handleExportAction('answer_word')}
                        className="px-4 py-3 bg-emerald-700 hover:bg-emerald-800 disabled:opacity-40 text-white text-xs sm:text-sm font-black rounded-xl shadow-xs flex items-center justify-center gap-2 cursor-pointer"
                      >
                        <FileText className="w-4 h-4" />
                        <span>إجابات Word</span>
                      </button>

                      <button
                        type="button"
                        disabled={totalSelectedQuestions === 0 || isExportingPdf}
                        onClick={() => handleExportAction('exam_pdf')}
                        className="px-4 py-3 bg-rose-600 hover:bg-rose-700 disabled:opacity-40 text-white text-xs sm:text-sm font-black rounded-xl shadow-xs flex items-center justify-center gap-2 cursor-pointer"
                      >
                        <Download className="w-4 h-4" />
                        <span>{isExportingPdf ? 'جارٍ التجهيز...' : 'تنزيل PDF'}</span>
                      </button>

                      <button
                        type="button"
                        disabled={totalSelectedQuestions === 0 || isExportingPdf}
                        onClick={() => handleExportAction('answer_pdf')}
                        className="px-4 py-3 bg-sky-500 hover:bg-sky-600 disabled:opacity-40 text-white text-xs sm:text-sm font-black rounded-xl shadow-xs flex items-center justify-center gap-2 cursor-pointer"
                      >
                        <CheckCircle2 className="w-4 h-4" />
                        <span>إجابات PDF</span>
                      </button>

                      <button
                        type="button"
                        disabled={totalSelectedQuestions === 0 || isExportingPdf}
                        onClick={() => handleExportAction('share_pdf')}
                        className="px-4 py-3 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-40 text-white text-xs sm:text-sm font-black rounded-xl shadow-xs flex items-center justify-center gap-2 cursor-pointer"
                      >
                        <Share2 className="w-4 h-4" />
                        <span>مشاركة PDF</span>
                      </button>

                      <button
                        type="button"
                        disabled={totalSelectedQuestions === 0 || isExportingPdf}
                        onClick={() => handleExportAction('share_answer_pdf')}
                        className="px-4 py-3 bg-teal-600 hover:bg-teal-700 disabled:opacity-40 text-white text-xs sm:text-sm font-black rounded-xl shadow-xs flex items-center justify-center gap-2 cursor-pointer"
                      >
                        <Share2 className="w-4 h-4" />
                        <span>مشاركة إجابات PDF</span>
                      </button>
                    </div>
                  </div>
                </>
              )}
            </>
          )}
        </div>
      )}

      {/* INTERACTIVE LIVE «معاينة PDF» MODAL (EXACT VIDEO PARITY) */}
      {previewModalOpen && activeBank && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-slate-900/75 backdrop-blur-xs"
          onClick={() => setPreviewModalOpen(false)}
        >
          <div
            className="bg-white rounded-2xl max-w-4xl w-full max-h-[94vh] flex flex-col overflow-hidden border border-slate-200 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div className="px-4 py-3 bg-white border-b border-slate-200 flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => setPreviewModalOpen(false)}
                className="w-8 h-8 rounded-full bg-rose-600 hover:bg-rose-700 text-white flex items-center justify-center cursor-pointer shrink-0"
                aria-label="إغلاق المعاينة"
              >
                <X className="w-4 h-4" />
              </button>

              <div className="flex items-center gap-2">
                <span className="px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-700 text-xs font-bold">
                  {previewPageUrls.length || 1} صفحة · دقة عالية
                </span>
                <h3 className="font-black text-sm sm:text-base text-slate-900">معاينة PDF</h3>
              </div>

              <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-xl border border-slate-200 text-[11px]">
                <button
                  type="button"
                  onClick={() => setPreviewZoom('fit')}
                  className={`px-2 py-0.5 rounded-lg font-black cursor-pointer ${
                    previewZoom === 'fit' ? 'bg-indigo-600 text-white' : 'text-slate-600'
                  }`}
                >
                  ١٠٠٪
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewZoom('wide')}
                  className={`px-2 py-0.5 rounded-lg font-black cursor-pointer ${
                    previewZoom === 'wide' ? 'bg-indigo-600 text-white' : 'text-slate-600'
                  }`}
                >
                  ١٥٠٪
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewZoom('ultra')}
                  className={`px-2 py-0.5 rounded-lg font-black cursor-pointer ${
                    previewZoom === 'ultra' ? 'bg-indigo-600 text-white' : 'text-slate-600'
                  }`}
                >
                  ٢٠٠٪
                </button>
              </div>
            </div>

            {/* Interactive Controls Strip Inside Preview Modal */}
            <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 space-y-2.5 text-xs">
              {/* Row 1: Columns */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-bold text-slate-600">الأعمدة</span>
                <div className="flex items-center gap-1 bg-white p-1 rounded-xl border border-slate-200">
                  {COLUMN_OPTIONS.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => setPdfColumns(c.id)}
                      className={`px-3 py-1 rounded-lg font-black transition-all cursor-pointer ${
                        pdfColumns === c.id ? 'bg-indigo-600 text-white' : 'text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      {c.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Row 2: Font Size */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-bold text-slate-600">الحجم</span>
                <div className="flex items-center gap-1 bg-white p-1 rounded-xl border border-slate-200">
                  {FONT_SIZE_OPTIONS.map((fs) => (
                    <button
                      key={fs.id}
                      type="button"
                      onClick={() => setPdfFontSize(fs.id)}
                      className={`px-3 py-1 rounded-lg font-black transition-all cursor-pointer ${
                        pdfFontSize === fs.id ? 'bg-indigo-600 text-white' : 'text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      {fs.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Row 3: 6 Paper Templates */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-bold text-slate-600">التصميم</span>
                <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
                  {TEMPLATE_OPTIONS.map((tpl) => {
                    const active = pdfTemplate === tpl.id;
                    return (
                      <button
                        key={tpl.id}
                        type="button"
                        onClick={() => setPdfTemplate(tpl.id)}
                        className={`p-1.5 rounded-xl border-2 transition-all cursor-pointer shrink-0 ${
                          active ? 'border-indigo-600 bg-indigo-50 ring-2 ring-indigo-500/20' : 'border-slate-200 bg-white'
                        }`}
                        title={tpl.label}
                      >
                        <div className={`w-7 h-9 rounded-sm bg-white border ${tpl.frameBorder} overflow-hidden flex flex-col p-0.5`}>
                          <div className={`h-2 w-full ${tpl.headerBg}`} />
                          <div className="mt-0.5 space-y-0.5">
                            <div className={`h-0.5 w-full ${tpl.accentBar}`} />
                            <div className="h-0.5 w-4/5 bg-slate-200" />
                            <div className="h-0.5 w-full bg-slate-200" />
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Row 4: Language + Show Answers + Download / Share Buttons */}
              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <div className="flex items-center gap-2">
                  <span className="font-bold text-slate-600">اللغة</span>
                  <div className="flex items-center gap-1 bg-white p-1 rounded-xl border border-slate-200">
                    <button
                      type="button"
                      onClick={() => setPdfLanguage('ar')}
                      className={`px-3 py-1 rounded-lg font-black cursor-pointer ${
                        pdfLanguage === 'ar' ? 'bg-indigo-600 text-white' : 'text-slate-700'
                      }`}
                    >
                      العربية
                    </button>
                    <button
                      type="button"
                      onClick={() => setPdfLanguage('en')}
                      className={`px-3 py-1 rounded-lg font-black cursor-pointer ${
                        pdfLanguage === 'en' ? 'bg-indigo-600 text-white' : 'text-slate-700'
                      }`}
                    >
                      English
                    </button>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={isSolvingAnswers}
                    onClick={() => activeBank && handleSolveAnswersWithAi(activeBank, false, true)}
                    className="px-2.5 py-1 rounded-lg bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-white text-[11px] font-black cursor-pointer flex items-center gap-1"
                  >
                    <Wand2 className="w-3 h-3" />
                    <span>{isSolvingAnswers ? 'جارٍ الحل...' : 'حل بالذكاء الاصطناعي'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setAnswerFeedback(null);
                      setAnswerModalOpen(true);
                    }}
                    className="px-2.5 py-1 rounded-lg bg-white hover:bg-emerald-50 text-emerald-900 border border-emerald-300 text-[11px] font-black cursor-pointer flex items-center gap-1"
                  >
                    <Edit3 className="w-3 h-3" />
                    <span>إعطاء الإجابات</span>
                  </button>

                  <label className="flex items-center gap-2 font-black text-slate-800 cursor-pointer bg-white px-2.5 py-1 rounded-lg border border-slate-200">
                    <input
                      type="checkbox"
                      checked={previewShowAnswers}
                      onChange={async (e) => {
                        const checked = e.target.checked;
                        setPreviewShowAnswers(checked);
                        if (
                          checked &&
                          activeBank &&
                          answerCoverageStats.answeredSel < answerCoverageStats.totalSel &&
                          answerCoverageStats.totalSel > 0
                        ) {
                          await handleSolveAnswersWithAi(activeBank, false, true);
                        }
                      }}
                      className="w-4 h-4 accent-emerald-600 rounded cursor-pointer"
                    />
                    <span>إظهار الإجابات ({answerCoverageStats.answeredSel}/{answerCoverageStats.totalSel})</span>
                  </label>
                </div>
              </div>

              {answerFeedback && (
                <div
                  className={`p-2.5 rounded-xl border text-[11px] font-bold flex items-center justify-between gap-2 ${
                    answerFeedback.type === 'success'
                      ? 'bg-emerald-100 border-emerald-300 text-emerald-950'
                      : answerFeedback.type === 'error'
                      ? 'bg-rose-100 border-rose-300 text-rose-950'
                      : 'bg-sky-100 border-sky-300 text-sky-950'
                  }`}
                >
                  <span>{answerFeedback.message}</span>
                  <button
                    type="button"
                    onClick={() => setAnswerFeedback(null)}
                    className="p-0.5 hover:bg-black/5 rounded cursor-pointer shrink-0"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}

              <div className="grid grid-cols-2 gap-2 pt-1">
                <button
                  type="button"
                  disabled={isExportingPdf}
                  onClick={() => handleExportAction(previewShowAnswers ? 'answer_pdf' : 'exam_pdf')}
                  className="px-4 py-2.5 bg-sky-700 hover:bg-sky-800 disabled:opacity-40 text-white text-xs sm:text-sm font-black rounded-xl flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Download className="w-4 h-4" />
                  <span>تنزيل PDF</span>
                </button>
                <button
                  type="button"
                  disabled={isExportingPdf}
                  onClick={() => handleExportAction(previewShowAnswers ? 'share_answer_pdf' : 'share_pdf')}
                  className="px-4 py-2.5 bg-slate-100 hover:bg-slate-200 disabled:opacity-40 text-sky-900 border border-slate-300 text-xs sm:text-sm font-black rounded-xl flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Share2 className="w-4 h-4" />
                  <span>مشاركة</span>
                </button>
              </div>
            </div>

            {/* Live Rendered PDF Pages Viewer */}
            <div className="p-3 sm:p-5 overflow-auto bg-slate-200 flex-1 space-y-4">
              {isRenderingPreview ? (
                <div className="h-72 flex flex-col items-center justify-center gap-3 text-slate-600">
                  <RefreshCw className="w-7 h-7 animate-spin text-sky-600" />
                  <span className="text-xs font-black">جارٍ تجهيز المعاينة عالية الدقة...</span>
                </div>
              ) : (
                previewPageUrls.map((url, idx) => (
                  <div
                    key={idx}
                    className={`bg-white rounded-xl shadow-md overflow-hidden border border-slate-300 mx-auto transition-all ${
                      previewZoom === 'ultra'
                        ? 'w-[1280px] max-w-none'
                        : previewZoom === 'wide'
                        ? 'w-[960px] max-w-none'
                        : 'w-full max-w-2xl'
                    }`}
                  >
                    <img
                      src={url}
                      alt={`صفحة ${idx + 1}`}
                      className="w-full h-auto block select-none"
                    />
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* INSPECT / EDIT ALL QUESTIONS MODAL */}
      {inspectedBank && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-slate-900/70 backdrop-blur-xs"
          onClick={() => {
            void flushInspectorSave(inspectedBank.id);
            setInspectBankId(null);
          }}
        >
          <div
            className="bg-white rounded-2xl max-w-4xl w-full max-h-[90vh] flex flex-col overflow-hidden border border-slate-200 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="bg-slate-900 text-white p-4 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="font-black text-sm sm:text-base">{inspectedBank.title}</h3>
                <p className="text-[11px] text-slate-300">
                  {inspectedBank.grade} · {inspectedBank.subject} · إجمالي {inspectedBank.questions.length} سؤال مستخرج
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleAddManualQuestionToBank(inspectedBank.id)}
                  className="px-3 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-xs font-black flex items-center gap-1 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>إضافة سؤال</span>
                </button>
                <button
                  type="button"
                  onClick={() => flushInspectorSave(inspectedBank.id)}
                  className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black flex items-center gap-1 cursor-pointer"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>
                    {inspectSaveState === 'saving'
                      ? 'جارٍ الحفظ...'
                      : inspectSaveState === 'saved'
                        ? 'تم الحفظ ✓'
                        : 'حفظ التعديلات'}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    void flushInspectorSave(inspectedBank.id);
                    setInspectBankId(null);
                  }}
                  className="p-1.5 rounded-lg hover:bg-slate-800 text-slate-300 cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            <div className="p-3 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center gap-2">
              <div className="relative flex-1 min-w-[180px]">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={inspectSearch}
                  onChange={(e) => setInspectSearch(e.target.value)}
                  placeholder="ابحث داخل الأسئلة المستخرجة..."
                  className="w-full pr-8 pl-3 py-1.5 bg-white border border-slate-200 rounded-xl text-xs"
                />
              </div>
              <select
                value={inspectTypeFilter}
                onChange={(e) => setInspectTypeFilter(e.target.value)}
                className="px-3 py-1.5 bg-white border border-slate-200 rounded-xl text-xs font-bold"
              >
                <option value="all">جميع الأنواع ({inspectedBank.questions.length})</option>
                {CARD_ORDER.map((t) => {
                  const cnt = inspectedBank.questions.filter((q) => q.questionType === t).length;
                  return (
                    <option key={t} value={t}>
                      {QUESTION_TYPE_META[t].label} ({cnt})
                    </option>
                  );
                })}
              </select>
            </div>

            <div className="p-4 overflow-y-auto space-y-2.5 flex-1 bg-slate-50">
              {inspectedBank.questions
                .filter((q) => inspectTypeFilter === 'all' || q.questionType === inspectTypeFilter)
                .filter(
                  (q) =>
                    !inspectSearch.trim() ||
                    q.prompt.includes(inspectSearch) ||
                    (q.correctAnswer || '').includes(inspectSearch)
                )
                .map((q, idx) => (
                  <div key={q.id} className="bg-white p-3.5 rounded-xl border border-slate-200 space-y-2">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="flex items-start gap-2 flex-1 min-w-[200px]">
                        <span className="text-xs font-black text-slate-500 pt-1.5 shrink-0">{idx + 1}.</span>
                        <input
                          type="text"
                          value={q.prompt}
                          onChange={(e) =>
                            handleUpdateQuestionFieldsInBank(inspectedBank.id, q.id, {
                              prompt: e.target.value,
                            })
                          }
                          className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 bg-slate-50/70 focus:bg-white focus:border-sky-500 focus:outline-none text-xs font-bold text-slate-900 leading-relaxed"
                        />
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <select
                          value={q.questionType}
                          onChange={(e) =>
                            handleChangeQuestionTypeInBank(
                              inspectedBank.id,
                              q.id,
                              e.target.value as ExamQuestionType
                            )
                          }
                          className="px-2 py-1 rounded-lg border border-slate-200 bg-slate-50 text-[11px] font-bold"
                        >
                          {CARD_ORDER.map((t) => (
                            <option key={t} value={t}>
                              {QUESTION_TYPE_META[t].label}
                            </option>
                          ))}
                        </select>

                        <button
                          type="button"
                          onClick={() => handleDeleteQuestionFromBank(inspectedBank.id, q.id)}
                          className="p-1.5 text-rose-600 hover:bg-rose-50 rounded-lg cursor-pointer"
                          title="حذف السؤال نهائياً"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    {q.questionType === 'true_false' ? (
                      <div className="flex flex-wrap items-center gap-2 pr-3">
                        <span className="text-[11px] font-bold text-slate-500">الإجابة الصحيحة:</span>
                        {(['صح', 'خطأ'] as const).map((choice) => {
                          const isSel = (q.correctAnswer || '').trim() === choice;
                          return (
                            <button
                              key={choice}
                              type="button"
                              onClick={() =>
                                handleUpdateQuestionAnswerInBank(inspectedBank.id, q.id, choice, true)
                              }
                              className={`px-3 py-1 rounded-lg text-[11px] font-black border cursor-pointer transition-all ${
                                isSel
                                  ? 'bg-emerald-600 text-white border-emerald-700'
                                  : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-emerald-50'
                              }`}
                            >
                              {choice}
                            </button>
                          );
                        })}
                      </div>
                    ) : q.questionType === 'matching' ? (
                      <div className="space-y-2 pr-3">
                        {q.options && q.options.length > 0 ? (
                          <div className="border border-slate-200 rounded-lg overflow-hidden text-[11px]">
                            <div className="grid grid-cols-2 bg-slate-100 font-black text-slate-700 border-b border-slate-200">
                              <div className="px-2.5 py-1.5 border-l border-slate-200 text-center">العمود (أ)</div>
                              <div className="px-2.5 py-1.5 text-center">العمود (ب)</div>
                            </div>
                            {Array.from({
                              length: Math.max(q.options.length, q.matchingRight?.length || 0),
                            }).map((_, rIdx) => (
                              <div
                                key={rIdx}
                                className="grid grid-cols-2 border-b last:border-b-0 border-slate-200 bg-white"
                              >
                                <div className="px-2.5 py-1.5 border-l border-slate-200 font-bold text-slate-800">
                                  {rIdx + 1}. {q.options?.[rIdx] || '—'}
                                </div>
                                <div className="px-2.5 py-1.5 text-slate-700">
                                  {q.matchingRight?.[rIdx] || '—'}
                                </div>
                              </div>
                            ))}
                          </div>
                        ) : (
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-[11px] bg-slate-50 border border-slate-200 rounded-lg p-2">
                            <div className="flex items-center gap-1.5">
                              <span className="font-black text-slate-500 shrink-0">العمود (أ):</span>
                              <span className="font-bold text-slate-800">{q.prompt}</span>
                            </div>
                            <div className="flex items-center gap-1.5">
                              <span className="font-black text-slate-500 shrink-0">العمود (ب):</span>
                              <input
                                type="text"
                                value={q.matchingRight?.join(' • ') || ''}
                                onChange={(e) =>
                                  handleUpdateQuestionFieldsInBank(inspectedBank.id, q.id, {
                                    matchingRight: e.target.value
                                      .split('•')
                                      .map((s) => s.trim())
                                      .filter(Boolean),
                                  })
                                }
                                placeholder="الإجابة المقابلة في العمود (ب)..."
                                className="w-full px-2 py-1 rounded border border-slate-200 bg-white text-[11px] font-bold text-slate-800"
                              />
                            </div>
                          </div>
                        )}
                        <input
                          type="text"
                          value={q.correctAnswer || ''}
                          onChange={(e) =>
                            handleUpdateQuestionAnswerInBank(inspectedBank.id, q.id, e.target.value)
                          }
                          placeholder="أدخل الإجابة الصحيحة للمزاوجة (مثلاً النص المطابق أو ١-٣، ٢-١)..."
                          className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 bg-slate-50 text-[11px] font-bold text-emerald-900 focus:bg-white focus:border-emerald-500 focus:outline-none"
                        />
                      </div>
                    ) : q.options && q.options.length > 0 ? (
                      <div className="space-y-1.5 pr-3">
                        <div className="flex flex-wrap gap-1.5 text-[11px]">
                          {(() => {
                            const matchedIdx = findWinningOptionIndex(q.options, q.correctAnswer);
                            return q.options.map((opt, oIdx) => {
                              const isSelectedAns = matchedIdx === oIdx;
                              return (
                                <button
                                  key={oIdx}
                                  type="button"
                                  onClick={() =>
                                    handleUpdateQuestionAnswerInBank(inspectedBank.id, q.id, opt, true)
                                  }
                                  title="اضغط لاعتماد هذا الخيار كإجابة صحيحة"
                                  className={`px-2.5 py-1 rounded-lg border cursor-pointer transition-all ${
                                    isSelectedAns
                                      ? 'bg-emerald-600 text-white border-emerald-700 font-black'
                                      : 'bg-slate-100 text-slate-700 border-slate-200 hover:bg-emerald-50'
                                  }`}
                                >
                                  {opt}
                                </button>
                              );
                            });
                          })()}
                        </div>
                      </div>
                    ) : (
                      <div className="flex items-center gap-2 pr-3">
                        <input
                          type="text"
                          value={q.correctAnswer || ''}
                          onChange={(e) =>
                            handleUpdateQuestionAnswerInBank(inspectedBank.id, q.id, e.target.value)
                          }
                          placeholder="أدخل الإجابة النموذجية هنا (تظهر عند إظهار الإجابات)..."
                          className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 bg-slate-50 text-[11px] font-bold text-emerald-900 focus:bg-white focus:border-emerald-500 focus:outline-none"
                        />
                      </div>
                    )}

                    {q.correctAnswer && (
                      <div className="text-[11px] font-bold text-emerald-700 pr-3">
                        ✓ الإجابة المعتمدة: {q.correctAnswer}
                      </div>
                    )}
                  </div>
                ))}
            </div>
          </div>
        </div>
      )}

      {/* PASTE / GIVE ANSWER KEY MODAL */}
      {answerModalOpen && activeBank && (
        <div
          className="fixed inset-0 z-[70] flex items-center justify-center p-3 sm:p-5 bg-slate-900/75 backdrop-blur-xs"
          onClick={() => !isSolvingAnswers && setAnswerModalOpen(false)}
        >
          <div
            className="bg-white rounded-2xl max-w-xl w-full overflow-hidden border border-slate-200 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="bg-emerald-900 text-white p-4 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <KeyRound className="w-5 h-5 text-emerald-300" />
                <div>
                  <h3 className="font-black text-sm sm:text-base">إعطاء / لصق نموذج الإجابات</h3>
                  <p className="text-[11px] text-emerald-100">
                    أعطِ النظام الإجابات الآن وستظهر فوراً في صفحة المعاينة والملفات.
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={isSolvingAnswers}
                onClick={() => setAnswerModalOpen(false)}
                className="p-1.5 rounded-lg hover:bg-emerald-800 text-emerald-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleApplyPastedAnswers} className="p-4 sm:p-5 space-y-4">
              {answerFeedback && (
                <div
                  className={`p-3 rounded-xl border text-xs font-bold ${
                    answerFeedback.type === 'success'
                      ? 'bg-emerald-50 border-emerald-300 text-emerald-950'
                      : answerFeedback.type === 'error'
                      ? 'bg-rose-50 border-rose-300 text-rose-950'
                      : 'bg-sky-50 border-sky-300 text-sky-950'
                  }`}
                >
                  {answerFeedback.message}
                </div>
              )}

              <div className="text-xs text-slate-600 bg-slate-50 p-3 rounded-xl border border-slate-200 leading-relaxed">
                <strong className="text-slate-900">أمثلة للصيغ المقبولة (تُطابق مع الأسئلة المختارة 1..{totalSelectedQuestions || activeBank.questions.length}):</strong>
                <br />
                • أرقام وحروف: <span className="font-mono">1- أ ، 2- ب ، 3- صح ، 4- خطأ</span>
                <br />
                • أو كل إجابة في سطر جديد بالترتيب أو بنص الإجابة الكامل.
              </div>

              <textarea
                rows={7}
                value={pastedAnswerKey}
                onChange={(e) => setPastedAnswerKey(e.target.value)}
                disabled={isSolvingAnswers}
                placeholder={'1- أ\n2- ب\n3- ج\n4- صح\n5- خطأ'}
                className="w-full p-3 bg-slate-50 border border-slate-300 rounded-xl text-xs leading-relaxed font-bold focus:bg-white focus:border-emerald-600 focus:outline-none"
              />

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <button
                  type="button"
                  disabled={isSolvingAnswers}
                  onClick={() => handleSolveAnswersWithAi(activeBank, true, true)}
                  className="px-4 py-2.5 bg-sky-600 hover:bg-sky-700 disabled:opacity-50 text-white text-xs font-black rounded-xl cursor-pointer flex items-center gap-1.5"
                >
                  <Wand2 className="w-4 h-4" />
                  <span>أو حل الكل بالذكاء الاصطناعي</span>
                </button>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={isSolvingAnswers}
                    onClick={() => setAnswerModalOpen(false)}
                    className="px-4 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold rounded-xl cursor-pointer"
                  >
                    إلغاء
                  </button>
                  <button
                    type="submit"
                    disabled={isSolvingAnswers}
                    className="px-5 py-2.5 bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-white text-xs font-black rounded-xl cursor-pointer flex items-center gap-1.5 shadow-xs"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    <span>{isSolvingAnswers ? 'جارٍ الاعتماد...' : 'اعتماد وفتح الإجابات فوراً'}</span>
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
