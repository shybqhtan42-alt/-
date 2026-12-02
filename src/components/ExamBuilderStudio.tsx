import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  AVAILABLE_GRADES,
  ExamQuestion,
  ExamQuestionBank,
  ExamQuestionType,
  SchoolConfig,
} from '../types';
import {
  QUESTION_TYPE_META,
  ExamSectionSelection,
  buildExamExportPayload,
  downloadExamPdf,
  downloadExamWordDoc,
} from '../utils/examExport';
import {
  extractTextFromDocxFileBrowser,
  extractTextFromPdfFileBrowser,
  parseQuestionsFromText,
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

const LOCAL_EXAM_BANKS_KEY = 'al_basheer_exam_banks_cache_v1';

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
  const managerCode = String(config.managerSchoolCode || '67890').trim();

  const [subView, setSubView] = useState<'builder' | 'import' | 'banks'>('builder');
  const [banks, setBanks] = useState<ExamQuestionBank[]>(() => {
    try {
      const raw = localStorage.getItem(LOCAL_EXAM_BANKS_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch (_) {}
    return [];
  });
  const [isLoadingBanks, setIsLoadingBanks] = useState(false);

  // Import / Extraction Form State
  const [importGrade, setImportGrade] = useState<string>(config.defaultGrade || 'ثاني متوسط');
  const [importSubject, setImportSubject] = useState<string>('العلوم');
  const [importTitle, setImportTitle] = useState<string>('');
  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
  const [pastedText, setPastedText] = useState<string>('');
  const [showPasteBox, setShowPasteBox] = useState(false);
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

  // Exam Metadata for Official Exam Sheet (Teacher name stays empty unless manager enters it)
  const [examTitle, setExamTitle] = useState<string>('اختبار دوري');
  const [examSemester, setExamSemester] = useState<string>('الفصل الدراسي الثاني ١٤٤٨ هـ');
  const [examDuration, setExamDuration] = useState<string>('45');
  const [examTeacherName, setExamTeacherName] = useState<string>('');

  // Modals & Status
  const [statusBanner, setStatusBanner] = useState<{ type: 'success' | 'error' | 'info'; message: string } | null>(null);
  const [previewModalOpen, setPreviewModalOpen] = useState(false);
  const [previewShowAnswers, setPreviewShowAnswers] = useState(false);
  const [inspectBankId, setInspectBankId] = useState<string | null>(null);
  const [inspectTypeFilter, setInspectTypeFilter] = useState<string>('all');
  const [inspectSearch, setInspectSearch] = useState<string>('');
  const [confirmDeleteBankId, setConfirmDeleteBankId] = useState<string | null>(null);
  const [isExportingPdf, setIsExportingPdf] = useState(false);
  const [bankSearch, setBankSearch] = useState('');
  const [bankGradeFilter, setBankGradeFilter] = useState('الكل');

  const syncLocalCache = (nextBanks: ExamQuestionBank[]) => {
    try {
      localStorage.setItem(LOCAL_EXAM_BANKS_KEY, JSON.stringify(nextBanks));
    } catch (_) {}
  };

  const safeReadJsonResponse = async (
    res: Response
  ): Promise<{ isStaticHost: boolean; data: any }> => {
    const contentType = (res.headers.get('content-type') || '').toLowerCase();
    const raw = await res.text().catch(() => '');
    const looksHtml =
      contentType.includes('text/html') ||
      raw.trimStart().startsWith('<!') ||
      raw.trimStart().startsWith('<html');

    if (res.status === 404 || res.status === 405 || looksHtml) {
      return { isStaticHost: true, data: null };
    }
    if (!raw.trim()) {
      return { isStaticHost: res.status >= 400 && res.status !== 401 && res.status !== 500, data: null };
    }
    try {
      return { isStaticHost: false, data: JSON.parse(raw) };
    } catch {
      return { isStaticHost: false, data: null };
    }
  };

  const fetchBanksFromServer = async () => {
    setIsLoadingBanks(true);
    try {
      const res = await fetch('/api/exams/banks', {
        headers: { 'x-manager-code': managerCode },
        cache: 'no-store',
      });
      const parsed = await safeReadJsonResponse(res);
      if (res.ok && !parsed.isStaticHost && parsed.data && Array.isArray(parsed.data.banks)) {
        setBanks(parsed.data.banks);
        syncLocalCache(parsed.data.banks);
        if (!selectedBankId && parsed.data.banks.length > 0) {
          setSelectedBankId(parsed.data.banks[0].id);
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
  }, [managerCode]);

  // Filter banks available for the Builder dropdown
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

  // Keep selectedBankId synchronized when grade filter changes
  useEffect(() => {
    if (filteredBuilderBanks.length > 0) {
      if (!filteredBuilderBanks.some((b) => b.id === selectedBankId)) {
        setSelectedBankId(filteredBuilderBanks[0].id);
      }
    }
  }, [filteredBuilderBanks, selectedBankId]);

  // Group available questions in activeBank by type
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

  // When switching to a different bank, initialize smart counts based on what exists in that bank
  useEffect(() => {
    if (!activeBank) return;
    setTypeCounts((prev) => {
      const next = { ...prev };
      let anySelected = false;
      for (const t of CARD_ORDER) {
        const avail = availableByType[t].length;
        if (next[t] > avail) next[t] = avail;
        if (next[t] > 0 && avail > 0) anySelected = true;
      }
      if (!anySelected) {
        for (const t of CARD_ORDER) {
          const avail = availableByType[t].length;
          next[t] = avail > 0 ? Math.min(avail, t === 'essay' ? 5 : 10) : 0;
        }
      }
      return next;
    });
    setExamTitle(`اختبار مادة ${activeBank.subject}`);
  }, [activeBank?.id]);

  // Compute selected questions deterministically (or deterministically shuffled via shuffleSeed)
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

  const handleFilesSelected = (e: React.ChangeEvent<HTMLInputElement>) => {
    const list = Array.from(e.target.files || []);
    if (list.length === 0) return;
    setSelectedFiles(list);
    if (!importTitle.trim() && list[0]) {
      setImportTitle(list[0].name.replace(/\.[^.]+$/, ''));
    }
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
        statusLabel: 'جارٍ قراءة الملف وتجهيز دفعات الاستخراج بالذكاء الاصطناعي...',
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
            mimeType: file.type || (lower.endsWith('.pdf') ? 'application/pdf' : lower.endsWith('.docx') ? 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' : 'application/octet-stream'),
            base64Data: b64,
          });
        }
      }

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
          }),
        });
        startParsed = await safeReadJsonResponse(startRes);
      } catch {
        startParsed = { isStaticHost: true, data: null };
      }

      // If running on static hosting (e.g., Netlify) without a Node backend, parse files directly in browser
      let latestBank: ExamQuestionBank;
      if (!startRes || startParsed.isStaticHost) {
        setExtractProgress({
          stepCurrent: 1,
          stepTotal: 3,
          totalExtracted: 0,
          bankId: '',
          statusLabel: 'جاري قراءة واستخراج الأسئلة مباشرة في المتصفح بدون تعليق...',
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
              ? 'الملف المرفوع عبارة عن صور ممسوحة ضوئياً ويحتاج لخادم الذكاء الاصطناعي الكامل. على رابط Netlify الثابت يمكنك رفع ملف Word (.docx) أو PDF نصي أو لصق نص الأسئلة وسيتم استخراجها فوراً.'
              : 'لم يتم العثور على نص مقروء داخل الملف. جرب حفظ الملف بصيغة Word (.docx) أو لصق الأسئلة مباشرة.'
          );
        }

        setExtractProgress({
          stepCurrent: 2,
          stepTotal: 3,
          totalExtracted: 0,
          bankId: '',
          statusLabel: 'جاري تحليل وتصنيف الأسئلة واستخراج الخيارات...',
        });

        await new Promise((r) => setTimeout(r, 30));
        const extractedQs = parseQuestionsFromText(localText);
        if (extractedQs.length === 0) {
          throw new Error('لم يتم التعرف على أسئلة واضحة داخل الملف. تأكد من ترقيم الأسئلة ثم أعد المحاولة.');
        }

        const cleanTitle =
          importTitle.trim() ||
          (selectedFiles[0]?.name || '').replace(/\.[^.]+$/, '') ||
          `بنك أسئلة ${importSubject} - ${importGrade}`;

        latestBank = {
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
          const updated = [latestBank, ...prev];
          syncLocalCache(updated);
          return updated;
        });
        setSelectedBankId(latestBank.id);
        setBuilderGradeFilter('الكل');
      } else {
        if (!startRes.ok) {
          throw new Error(startParsed.data?.error || 'تعذر بدء استخراج الأسئلة من الملف.');
        }
        if (!startParsed.data || !startParsed.data.jobId) {
          throw new Error('استجابة غير مكتملة من الخادم، يرجى إعادة المحاولة.');
        }

        const jobId: string = startParsed.data.jobId;
        const newBankId: string = startParsed.data.bankId;
        latestBank = startParsed.data.bank;
        let stepTotal: number = startParsed.data.totalStepsEstimated || 1;

        setBanks((prev) => {
          const updated = [latestBank, ...prev.filter((b) => b.id !== latestBank.id)];
          syncLocalCache(updated);
          return updated;
        });
        setSelectedBankId(newBankId);
        setBuilderGradeFilter('الكل');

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

          const batchRes = await fetch('/api/exams/extract-next-batch', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'x-manager-code': managerCode,
            },
            body: JSON.stringify({ jobId }),
          });

          const batchParsed = await safeReadJsonResponse(batchRes);
          if (!batchRes.ok || batchParsed.isStaticHost || !batchParsed.data) {
            throw new Error(
              batchParsed.data?.error ||
                `توقفت العملية عند السؤال رقم ${latestBank.questions?.length || 0} وتم حفظ ما تم استخراجه.`
            );
          }

          latestBank = batchParsed.data.bank;
          hasMore = Boolean(batchParsed.data.hasMore);
          stepCurrent = Number(batchParsed.data.stepCurrent || stepCurrent + 1);
          stepTotal = Number(batchParsed.data.stepTotal || stepTotal);

          setBanks((prev) => {
            const updated = prev.map((b) => (b.id === latestBank.id ? latestBank : b));
            syncLocalCache(updated);
            return updated;
          });

          setExtractProgress({
            stepCurrent,
            stepTotal,
            totalExtracted: latestBank.questions?.length || 0,
            bankId: newBankId,
            statusLabel: hasMore
              ? `تم استخراج ${latestBank.questions?.length || 0} سؤالاً... جاري إكمال البقية دون تعليق`
              : `اكتمل استخراج جميع الأسئلة بنجاح (${latestBank.questions?.length || 0} سؤالاً)!`,
          });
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
              : `تم استخراج وحفظ ${finalCount} سؤالاً بنجاح لصف (${latestBank.grade} - ${latestBank.subject})! يمكنك الآن اختيار الأسئلة وتنزيل الاختبار.`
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
    const next = banks.filter((b) => b.id !== bankId);
    setBanks(next);
    syncLocalCache(next);
    if (selectedBankId === bankId) {
      setSelectedBankId(next[0]?.id || '');
    }
    setConfirmDeleteBankId(null);
    setStatusBanner({ type: 'success', message: 'تم حذف بنك الأسئلة نهائياً.' });
    try {
      await fetch(`/api/exams/banks/${encodeURIComponent(bankId)}`, {
        method: 'DELETE',
        headers: { 'x-manager-code': managerCode },
      });
    } catch {
      // Already deleted locally on static hosts
    }
  };

  const handleDeleteQuestionFromBank = async (bank: ExamQuestionBank, qId: string) => {
    const updatedBank: ExamQuestionBank = {
      ...bank,
      questions: bank.questions.filter((q) => q.id !== qId),
      updatedAt: new Date().toISOString(),
    };
    setBanks((prev) => {
      const next = prev.map((b) => (b.id === bank.id ? updatedBank : b));
      syncLocalCache(next);
      return next;
    });
    await fetch('/api/exams/banks', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-manager-code': managerCode,
      },
      body: JSON.stringify({ bank: updatedBank }),
    }).catch(() => {});
  };

  const handleChangeQuestionTypeInBank = async (
    bank: ExamQuestionBank,
    qId: string,
    newType: ExamQuestionType
  ) => {
    const updatedBank: ExamQuestionBank = {
      ...bank,
      questions: bank.questions.map((q) => (q.id === qId ? { ...q, questionType: newType } : q)),
      updatedAt: new Date().toISOString(),
    };
    setBanks((prev) => {
      const next = prev.map((b) => (b.id === bank.id ? updatedBank : b));
      syncLocalCache(next);
      return next;
    });
    await fetch('/api/exams/banks', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-manager-code': managerCode,
      },
      body: JSON.stringify({ bank: updatedBank }),
    }).catch(() => {});
  };

  const handleDownloadExam = async (mode: 'exam_pdf' | 'answer_pdf' | 'exam_word' | 'answer_word') => {
    if (!activeBank || selectedSections.length === 0) {
      setStatusBanner({
        type: 'error',
        message: 'اختر عدداً من الأسئلة أولاً (اضغط + في البطاقات) قبل التنزيل.',
      });
      return;
    }

    const payload = buildExamExportPayload(selectedSections, {
      examTitle,
      grade: activeBank.grade,
      subject: activeBank.subject,
      semester: examSemester,
      durationMinutes: examDuration,
      teacherName: examTeacherName,
      config,
      includeAnswers: mode === 'answer_pdf' || mode === 'answer_word',
    });

    if (mode === 'exam_word' || mode === 'answer_word') {
      downloadExamWordDoc(payload);
      setStatusBanner({
        type: 'success',
        message: mode === 'answer_word' ? 'تم تنزيل نموذج الإجابة بصيغة Word (.doc) للمدير.' : 'تم تنزيل الاختبار بصيغة Word (.doc) القابل للتعديل.',
      });
      return;
    }

    setIsExportingPdf(true);
    try {
      await downloadExamPdf(payload);
      setStatusBanner({
        type: 'success',
        message:
          mode === 'answer_pdf'
            ? 'تم تجهيز وتنزيل ملف نموذج الإجابة PDF للمدير بنجاح.'
            : `تم تجهيز وتنزيل ورقة الاختبار PDF (${totalSelectedQuestions} سؤالاً / ${totalExamMarks} درجة) بنجاح!`,
      });
    } catch (e) {
      setStatusBanner({ type: 'error', message: 'حدث خطأ أثناء تجهيز ملف الـ PDF.' });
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
                ارفع ملفاً يحتوي على 185 إلى 300+ سؤال (PDF أو Word .docx أو صور أو نص)، وسيستخرج الذكاء الاصطناعي جميع الأسئلة ويصنفها ويحفظها حسب الصف والمادة لتعود إليها في أي وقت وتختار الأنواع والدرجات وتُنزّل الاختبار جاهزاً.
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

      {/* Inline Status / Feedback Alert */}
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

      {/* VIEW 1: AI IMPORT & CHUNKED QUESTION EXTRACTION */}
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
                  يعمل بنظام الدفعات السريعة حتى لا يعلق المتصفح ويحفظ الأسئلة فورياً حسب الصف والمادة.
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

            {/* File Dropzone */}
            <div className="p-5 rounded-2xl border-2 border-dashed border-sky-300 bg-sky-50/50 space-y-3 text-center">
              <Upload className="w-8 h-8 text-sky-600 mx-auto" />
              <div className="space-y-1">
                <p className="text-xs sm:text-sm font-black text-slate-900">
                  اختر ملف الأسئلة (PDF، Word .docx، ملف نصي TXT، أو عدة صور لصفحات الأسئلة)
                </p>
                <p className="text-[11px] text-slate-500">
                  يدعم استخراج مئات الأسئلة دفعة تلو الأخرى وحفظها أوتوماتيكياً دون فقدان أي سؤال.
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
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  لصق نص الأسئلة (يمكنك لصق 185 إلى 300 سؤال دفعة واحدة)
                </label>
                <textarea
                  rows={7}
                  value={pastedText}
                  onChange={(e) => setPastedText(e.target.value)}
                  disabled={isExtracting}
                  placeholder="الصق الأسئلة هنا وسيقوم الذكاء الاصطناعي بتصنيف كل سؤال تلقائياً (اختيار من متعدد، صح وخطأ، مقالي، أكمل الفراغ، مزاوجة...)"
                  className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl text-xs leading-relaxed focus:bg-white focus:border-sky-600"
                />
              </div>
            )}

            {/* Real-Time Batch Progress Indicator */}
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
                    الدفعة: {extractProgress.stepCurrent} من {extractProgress.stepTotal}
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
                    ? 'جاري استخراج الأسئلة دفعة بدفعة...'
                    : 'بدء استخراج جميع الأسئلة وحفظها'}
                </span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* VIEW 2: SAVED QUESTION BANKS LIST */}
      {subView === 'banks' && (
        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100">
            <div>
              <h3 className="font-black text-sm sm:text-base text-slate-900">
                بنوك الأسئلة المستخرجة والمحفوظة للمدير
              </h3>
              <p className="text-[11px] text-slate-500">
                يمكنك العودة لأي ملف استخرجته مسبقاً حسب الصف والمادة وتوليد اختبار جديد منه في أي وقت.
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
            <div className="py-12 text-center text-xs text-slate-500">جاري تحميل بنوك الأسئلة...</div>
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
                      <div className="flex items-start justify-between gap-2">
                        <div className="space-y-1 min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-black">
                            <span className="px-2 py-0.5 rounded-md bg-sky-100 text-sky-900">
                              {bank.grade}
                            </span>
                            <span className="px-2 py-0.5 rounded-md bg-emerald-100 text-emerald-900">
                              {bank.subject}
                            </span>
                            <span className="px-2 py-0.5 rounded-md bg-slate-200 text-slate-800">
                              {bank.questions?.length || 0} سؤال
                            </span>
                          </div>
                          <h4 className="font-black text-sm text-slate-900 truncate">{bank.title}</h4>
                          <p className="text-[10px] text-slate-400 truncate">
                            المصدر: {bank.sourceFileName}
                          </p>
                        </div>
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
                  أرسل أي ملف (185 إلى 300+ سؤال) بصيغة PDF أو Word أو نص أو صور، واختر الصف والمادة، وستظهر لك جميع الأنواع (اختيار من متعدد، صح وخطأ، مزاوجة، أكمل الفراغ، مقالي...) جاهزة للاختيار والتنزيل في أي وقت.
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

                {/* Exam Sheet Header Customization */}
                {activeBank && (
                  <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 pt-3 border-t border-slate-100">
                    <div>
                      <label className="block text-[11px] font-bold text-slate-500 mb-1">عنوان ورقة الاختبار</label>
                      <input
                        type="text"
                        value={examTitle}
                        onChange={(e) => setExamTitle(e.target.value)}
                        className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-slate-500 mb-1">الفصل الدراسي</label>
                      <input
                        type="text"
                        value={examSemester}
                        onChange={(e) => setExamSemester(e.target.value)}
                        className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-slate-500 mb-1">الزمن (بالدقائق)</label>
                      <input
                        type="text"
                        value={examDuration}
                        onChange={(e) => setExamDuration(e.target.value)}
                        className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-slate-500 mb-1">اسم المعلم (اختياري)</label>
                      <input
                        type="text"
                        value={examTeacherName}
                        onChange={(e) => setExamTeacherName(e.target.value)}
                        placeholder="اتركه فارغاً لعدم إظهاره"
                        className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold"
                      />
                    </div>
                  </div>
                )}
              </div>

              {/* TAHDEERI-STYLE QUESTION TYPE CARDS GRID (Matching Uploaded Reference Screenshot) */}
              {activeBank && (
                <>
                  <div className="flex flex-wrap items-center justify-between gap-2 px-1">
                    <div className="text-xs font-bold text-slate-600">
                      حدد عدد الأسئلة ودرجة كل سؤال من المتوفر في <strong className="text-slate-900">{activeBank.title}</strong>:
                    </div>
                    <div className="flex items-center gap-2">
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
                        <span>{isRandomOrder ? 'ترتيب عشوائي مفعّل (اضغط لتغيير النماذج)' : 'ترتيب تسلسلي (اضغط للعشوائي)'}</span>
                      </button>
                    </div>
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
                          {/* Top Type Icon */}
                          <div className="mb-1.5 sm:mb-2">{TYPE_ICONS[qType]}</div>

                          {/* Type Name & Available Count */}
                          <h4 className="text-xs sm:text-sm font-black text-slate-900 leading-tight">{meta.label}</h4>
                          <p className="text-[11px] sm:text-xs text-slate-500 font-semibold mt-0.5">
                            {availableCount} متوفر
                          </p>

                          {/* Main Question Count Controls (+ [count] -) */}
                          <div className="flex items-center justify-center gap-1.5 sm:gap-3 my-3 sm:my-4">
                            <button
                              type="button"
                              disabled={!isAvailable || selectedCount >= availableCount}
                              onClick={() => handleAdjustCount(qType, 1)}
                              className="w-9 h-9 sm:w-11 sm:h-11 rounded-full border-2 border-sky-800 text-sky-900 hover:bg-sky-50 disabled:border-slate-200 disabled:text-slate-300 flex items-center justify-center font-black transition-all cursor-pointer active:scale-95 shrink-0"
                              aria-label={`زيادة عدد أسئلة ${meta.label}`}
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
                              aria-label={`إنقاص عدد أسئلة ${meta.label}`}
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

                          {/* Divider */}
                          <div className="w-full border-t border-slate-100 my-1.5 sm:my-2" />

                          {/* Marks Per Question Section (Orange Star + Orange Controls) */}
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
                              aria-label={`زيادة درجة ${meta.label}`}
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
                              aria-label={`إنقاص درجة ${meta.label}`}
                            >
                              <Minus className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {/* Sticky Summary & Manager-Only Export Bar */}
                  <div className="bg-slate-900 text-white p-4 sm:p-5 rounded-2xl border border-slate-700 shadow-lg flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-4">
                    <div className="flex flex-wrap items-center gap-4">
                      <div className="bg-slate-800 px-4 py-2 rounded-xl border border-slate-700">
                        <div className="text-[11px] text-slate-400">إجمالي الأسئلة المختارة</div>
                        <div className="text-lg font-black text-sky-400">{totalSelectedQuestions} سؤال</div>
                      </div>
                      <div className="bg-slate-800 px-4 py-2 rounded-xl border border-slate-700">
                        <div className="text-[11px] text-slate-400">مجموع درجات الاختبار</div>
                        <div className="text-lg font-black text-amber-400">{totalExamMarks} درجة</div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        disabled={totalSelectedQuestions === 0}
                        onClick={() => {
                          setPreviewShowAnswers(false);
                          setPreviewModalOpen(true);
                        }}
                        className="px-4 py-2.5 bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-white text-xs font-bold rounded-xl border border-slate-600 cursor-pointer flex items-center gap-1.5"
                      >
                        <Eye className="w-4 h-4 text-sky-400" />
                        <span>معاينة الاختبار</span>
                      </button>

                      <button
                        type="button"
                        disabled={totalSelectedQuestions === 0 || isExportingPdf}
                        onClick={() => handleDownloadExam('exam_pdf')}
                        className="px-4 py-2.5 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-white text-xs font-black rounded-xl shadow-sm cursor-pointer flex items-center gap-1.5"
                      >
                        <Download className="w-4 h-4" />
                        <span>{isExportingPdf ? 'جاري التجهيز...' : 'تنزيل ورقة الاختبار (PDF)'}</span>
                      </button>

                      <button
                        type="button"
                        disabled={totalSelectedQuestions === 0 || isExportingPdf}
                        onClick={() => handleDownloadExam('answer_pdf')}
                        className="px-4 py-2.5 bg-amber-500 hover:bg-amber-400 disabled:opacity-40 text-slate-950 text-xs font-black rounded-xl shadow-sm cursor-pointer flex items-center gap-1.5"
                      >
                        <CheckCircle2 className="w-4 h-4" />
                        <span>نموذج الإجابة (PDF)</span>
                      </button>

                      <button
                        type="button"
                        disabled={totalSelectedQuestions === 0}
                        onClick={() => handleDownloadExam('exam_word')}
                        className="px-4 py-2.5 bg-sky-600 hover:bg-sky-500 disabled:opacity-40 text-white text-xs font-black rounded-xl shadow-sm cursor-pointer flex items-center gap-1.5"
                      >
                        <FileDown className="w-4 h-4" />
                        <span>تنزيل Word (.doc)</span>
                      </button>
                    </div>
                  </div>
                </>
              )}
            </>
          )}
        </div>
      )}

      {/* PREVIEW EXAM MODAL (MANAGER ONLY) */}
      {previewModalOpen && activeBank && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-slate-900/70 backdrop-blur-xs"
          onClick={() => setPreviewModalOpen(false)}
        >
          <div
            className="bg-white rounded-2xl max-w-4xl w-full max-h-[90vh] flex flex-col overflow-hidden border border-slate-200 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="bg-slate-900 text-white p-4 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="font-black text-sm sm:text-base">{examTitle} — معاينة سريعة للمدير</h3>
                <p className="text-[11px] text-slate-300">
                  {activeBank.grade} · {activeBank.subject} · {totalSelectedQuestions} سؤال · {totalExamMarks} درجة
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setPreviewShowAnswers(!previewShowAnswers)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                    previewShowAnswers ? 'bg-amber-400 text-slate-950' : 'bg-slate-800 text-slate-200'
                  }`}
                >
                  {previewShowAnswers ? 'إخفاء الإجابات' : 'إظهار نموذج الإجابة'}
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewModalOpen(false)}
                  className="p-1.5 rounded-lg hover:bg-slate-800 text-slate-300 cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            <div className="p-5 overflow-y-auto space-y-5 bg-slate-50 flex-1 text-slate-900">
              {selectedSections.map((sec, secIdx) => (
                <div key={sec.questionType} className="bg-white p-4 rounded-xl border border-slate-200 space-y-3">
                  <div className="flex items-center justify-between pb-2 border-b border-emerald-200 text-emerald-900 font-black text-xs sm:text-sm">
                    <span>
                      السؤال {secIdx + 1}: {sec.instruction}
                    </span>
                    <span className="bg-emerald-100 px-2.5 py-0.5 rounded-lg text-xs">
                      ({Math.round(sec.questions.length * sec.pointsPerQuestion * 10) / 10} درجة)
                    </span>
                  </div>

                  <div className="space-y-3">
                    {sec.questions.map((q, qIdx) => (
                      <div key={q.id} className="text-xs sm:text-sm space-y-1.5 pb-2 border-b border-slate-100 last:border-0">
                        <p className="font-bold text-slate-900">
                          {qIdx + 1}- {q.prompt}
                        </p>
                        {q.options && q.options.length > 0 && (
                          <div className="flex flex-wrap gap-3 pr-4 text-xs text-slate-700">
                            {q.options.map((opt, oIdx) => (
                              <span key={oIdx} className="bg-slate-100 px-2.5 py-1 rounded-lg">
                                {['أ', 'ب', 'ج', 'د', 'هـ', 'و'][oIdx] || oIdx + 1}) {opt}
                              </span>
                            ))}
                          </div>
                        )}
                        {q.matchingRight && q.matchingRight.length > 0 && (
                          <div className="pr-4 text-xs text-indigo-800 font-semibold">
                            العمود (ب): {q.matchingRight.join(' • ')}
                          </div>
                        )}
                        {previewShowAnswers && q.correctAnswer && (
                          <div className="pr-4 text-xs font-black text-emerald-700">
                            ✓ الإجابة الصحيحة: {q.correctAnswer}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>

            <div className="p-4 bg-white border-t border-slate-200 flex flex-wrap items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => handleDownloadExam('exam_pdf')}
                className="px-4 py-2 bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-black rounded-xl cursor-pointer flex items-center gap-1.5"
              >
                <Download className="w-4 h-4" />
                <span>تنزيل ورقة الاختبار PDF</span>
              </button>
              <button
                type="button"
                onClick={() => handleDownloadExam('answer_pdf')}
                className="px-4 py-2 bg-amber-500 hover:bg-amber-600 text-slate-950 text-xs font-black rounded-xl cursor-pointer"
              >
                تنزيل نموذج الإجابة PDF
              </button>
              <button
                type="button"
                onClick={() => handleDownloadExam('exam_word')}
                className="px-4 py-2 bg-sky-600 hover:bg-sky-700 text-white text-xs font-black rounded-xl cursor-pointer"
              >
                تنزيل Word (.doc)
              </button>
            </div>
          </div>
        </div>
      )}

      {/* INSPECT / EDIT ALL QUESTIONS IN A BANK MODAL */}
      {inspectedBank && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-slate-900/70 backdrop-blur-xs"
          onClick={() => setInspectBankId(null)}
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
              <button
                type="button"
                onClick={() => setInspectBankId(null)}
                className="p-1.5 rounded-lg hover:bg-slate-800 text-slate-300 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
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
                      <p className="text-xs font-bold text-slate-900 flex-1 leading-relaxed">
                        {idx + 1}. {q.prompt}
                      </p>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <select
                          value={q.questionType}
                          onChange={(e) =>
                            handleChangeQuestionTypeInBank(
                              inspectedBank,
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
                          onClick={() => handleDeleteQuestionFromBank(inspectedBank, q.id)}
                          className="p-1.5 text-rose-600 hover:bg-rose-50 rounded-lg cursor-pointer"
                          title="حذف السؤال من البنك"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    {q.options && q.options.length > 0 && (
                      <div className="flex flex-wrap gap-2 text-[11px] text-slate-600 pr-3">
                        {q.options.map((opt, oIdx) => (
                          <span key={oIdx} className="bg-slate-100 px-2 py-0.5 rounded">
                            {opt}
                          </span>
                        ))}
                      </div>
                    )}

                    {q.correctAnswer && (
                      <div className="text-[11px] font-bold text-emerald-700 pr-3">
                        الإجابة: {q.correctAnswer}
                      </div>
                    )}
                  </div>
                ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
