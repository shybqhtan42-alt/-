import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  AVAILABLE_GRADES,
  ExamQuestionType,
  SCHOOL_SUBJECTS,
  SchoolConfig,
  SelfQuiz,
  SelfQuizAccessMode,
  SelfQuizAttempt,
  SelfQuizQuestion,
} from '../types';
import { storageService } from '../services/storageService';
import { firestoreSync } from '../services/firestoreSync';
import {
  CheckCircle2,
  ClipboardCheck,
  Edit3,
  Eye,
  FileUp,
  Lock,
  Plus,
  RefreshCw,
  Save,
  Search,
  Sparkles,
  Trash2,
  Users,
  X,
  AlertCircle,
} from 'lucide-react';

interface SelfQuizManagerProps {
  config: SchoolConfig;
  onShowToast?: (msg: string) => void;
}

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

export const SelfQuizManager: React.FC<SelfQuizManagerProps> = ({ config, onShowToast }) => {
  const managerCode = encodeURIComponent(
    String(config.managerSchoolCode || '67890')
      .trim()
      .replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
      .replace(/[۰-۹]/g, (d) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)))
  );

  const [subTab, setSubTab] = useState<'quizzes' | 'results'>('quizzes');
  const [quizzes, setQuizzes] = useState<SelfQuiz[]>(() => storageService.getManagerSelfQuizzesBackup());
  const [attempts, setAttempts] = useState<SelfQuizAttempt[]>([]);
  const [isLoading, setIsLoading] = useState(false);

  // Quiz editor state
  const [isEditing, setIsEditing] = useState(false);
  const [editingQuizId, setEditingQuizId] = useState<string | null>(null);
  const [quizTitle, setQuizTitle] = useState('');
  const [quizSubject, setQuizSubject] = useState<string>('العلوم');
  const [quizGrade, setQuizGrade] = useState<string>('عام لجميع الصفوف');
  const [quizAccessMode, setQuizAccessMode] = useState<SelfQuizAccessMode>('public');
  const [quizPublished, setQuizPublished] = useState<boolean>(true);
  const [quizQuestions, setQuizQuestions] = useState<SelfQuizQuestion[]>([]);
  const [isSavingQuiz, setIsSavingQuiz] = useState(false);
  const [editorError, setEditorError] = useState<string | null>(null);
  const [pendingDeleteQuiz, setPendingDeleteQuiz] = useState<SelfQuiz | null>(null);
  const [isDeletingQuiz, setIsDeletingQuiz] = useState(false);

  // Manual single question entry state
  const [qType, setQType] = useState<ExamQuestionType>('mcq');
  const [qPrompt, setQPrompt] = useState('');
  const [qOptions, setQOptions] = useState<string[]>(['', '', '', '']);
  const [qCorrectAnswer, setQCorrectAnswer] = useState('');
  const [qMatchingLeft, setQMatchingLeft] = useState('');
  const [qMatchingRight, setQMatchingRight] = useState('');

  // File / Text extraction state
  const [extractMode, setExtractMode] = useState<'ai' | 'verbatim'>('ai');
  const [extractRawText, setExtractRawText] = useState('');
  const [extractFiles, setExtractFiles] = useState<File[]>([]);
  const [isExtracting, setIsExtracting] = useState(false);
  const [extractStatus, setExtractStatus] = useState<string | null>(null);

  // Results filtering & inspection
  const [resultQuizFilter, setResultQuizFilter] = useState<string>('all');
  const [resultSearch, setResultSearch] = useState<string>('');
  const [selectedAttemptDetail, setSelectedAttemptDetail] = useState<SelfQuizAttempt | null>(null);

  const loadQuizzesAndResults = useCallback(async () => {
    setIsLoading(true);
    try {
      const deletedLocal = new Set(storageService.getDeletedSelfQuizIds());
      const [cloudQuizzes, res] = await Promise.all([
        firestoreSync.fetchSelfQuizzes().catch(() => null),
        fetch(`/api/manager/quizzes?_t=${Date.now()}`, {
          headers: {
            'x-manager-code': managerCode,
            'Cache-Control': 'no-cache, no-store, must-revalidate',
          },
          cache: 'no-store',
        }).catch(() => null),
      ]);

      const data = res && res.ok ? await res.json().catch(() => null) : null;
      const serverQuizzes: SelfQuiz[] = Array.isArray(data?.quizzes) ? data.quizzes : [];
      const cloudFiltered: SelfQuiz[] = Array.isArray(cloudQuizzes)
        ? cloudQuizzes.filter((q) => q && q.id && !deletedLocal.has(String(q.id)))
        : [];

      const mergedMap = new Map<string, SelfQuiz>();
      for (const q of cloudFiltered) {
        mergedMap.set(q.id, q);
      }
      for (const sq of serverQuizzes) {
        if (sq && sq.id && !deletedLocal.has(String(sq.id)) && !mergedMap.has(sq.id)) {
          mergedMap.set(sq.id, sq);
          void firestoreSync.saveSelfQuiz(sq).catch(() => {});
        }
      }

      if (mergedMap.size > 0 || Array.isArray(cloudQuizzes) || Array.isArray(data?.quizzes)) {
        const mergedList = Array.from(mergedMap.values());
        setQuizzes(mergedList);
        storageService.saveManagerSelfQuizzesBackup(mergedList);
      } else {
        const localBackup = storageService
          .getManagerSelfQuizzesBackup()
          .filter((lq) => lq && lq.id && !deletedLocal.has(String(lq.id)));
        if (localBackup.length > 0) {
          setQuizzes(localBackup);
          for (const lb of localBackup) {
            void firestoreSync.saveSelfQuiz(lb).catch(() => {});
          }
        }
      }

      if (Array.isArray(data?.attempts) && data.attempts.length > 0) {
        setAttempts((prev) => {
          const map = new Map<string, SelfQuizAttempt>();
          for (const a of prev) if (a?.id) map.set(a.id, a);
          for (const a of data.attempts) {
            if (a?.id) {
              map.set(a.id, a);
              void firestoreSync.saveSelfQuizAttempt(a).catch(() => {});
            }
          }
          return Array.from(map.values()).sort(
            (x, y) => new Date(y.submittedAt || 0).getTime() - new Date(x.submittedAt || 0).getTime()
          );
        });
      }
    } catch {
      // retain cached state on transient errors
    } finally {
      setIsLoading(false);
    }
  }, [managerCode]);

  useEffect(() => {
    void loadQuizzesAndResults();

    const unsubQuizzes = firestoreSync.subscribeSelfQuizzes((cloudList) => {
      const deletedLocal = new Set(storageService.getDeletedSelfQuizIds());
      const clean = cloudList.filter((q) => q && q.id && !deletedLocal.has(String(q.id)));
      setQuizzes(clean);
      storageService.saveManagerSelfQuizzesBackup(clean);
    });

    const unsubAttempts = firestoreSync.subscribeSelfQuizAttempts((cloudAttempts) => {
      setAttempts(cloudAttempts);
    });

    const handleSync = () => void loadQuizzesAndResults();
    window.addEventListener('al_basheer_data_updated', handleSync);
    let eventSource: EventSource | null = null;
    try {
      if (typeof EventSource !== 'undefined') {
        eventSource = new EventSource('/api/events');
        eventSource.addEventListener('sync', handleSync);
      }
    } catch {}
    return () => {
      unsubQuizzes();
      unsubAttempts();
      window.removeEventListener('al_basheer_data_updated', handleSync);
      if (eventSource) {
        try {
          eventSource.close();
        } catch {}
      }
    };
  }, [loadQuizzesAndResults]);

  const resetEditor = () => {
    setEditingQuizId(null);
    setQuizTitle('');
    setQuizSubject('العلوم');
    setQuizGrade('عام لجميع الصفوف');
    setQuizAccessMode('public');
    setQuizPublished(true);
    setQuizQuestions([]);
    setQPrompt('');
    setQOptions(['', '', '', '']);
    setQCorrectAnswer('');
    setQMatchingLeft('');
    setQMatchingRight('');
    setEditorError(null);
    setExtractRawText('');
    setExtractFiles([]);
    setExtractStatus(null);
  };

  const handleStartNewQuiz = () => {
    resetEditor();
    setIsEditing(true);
  };

  const handleEditQuiz = (qz: SelfQuiz) => {
    setEditingQuizId(qz.id);
    setQuizTitle(qz.title);
    setQuizSubject(qz.subject);
    setQuizGrade(qz.grade);
    setQuizAccessMode(qz.accessMode === 'registered_only' ? 'registered_only' : 'public');
    setQuizPublished(qz.isPublished !== false);
    setQuizQuestions(Array.isArray(qz.questions) ? qz.questions : []);
    setEditorError(null);
    setExtractStatus(null);
    setIsEditing(true);
  };

  const buildDraftManualQuestion = (): { question?: SelfQuizQuestion; error?: string } => {
    const cleanPrompt = qPrompt.trim();
    if (!cleanPrompt) {
      return { error: 'يرجى كتابة نص السؤال أولاً.' };
    }

    if (qType === 'mcq') {
      const validOpts = qOptions.map((o) => o.trim()).filter(Boolean);
      if (validOpts.length < 2) {
        return { error: 'يرجى إدخال خيارين على الأقل لسؤال الاختيار من متعدد.' };
      }
      const chosenCorrect = qCorrectAnswer.trim() || validOpts[0];
      if (!validOpts.includes(chosenCorrect)) {
        return { error: 'يرجى تحديد الإجابة الصحيحة من ضمن الخيارات.' };
      }
      return {
        question: {
          id: `sq_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          questionType: 'mcq',
          prompt: cleanPrompt,
          options: validOpts,
          correctAnswer: chosenCorrect,
          points: 1,
        },
      };
    }

    if (qType === 'true_false') {
      const tfAns = qCorrectAnswer === 'خطأ' ? 'خطأ' : 'صح';
      return {
        question: {
          id: `sq_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          questionType: 'true_false',
          prompt: cleanPrompt,
          options: ['صح', 'خطأ'],
          correctAnswer: tfAns,
          points: 1,
        },
      };
    }

    if (qType === 'matching') {
      const leftLines = qMatchingLeft.split('\n').map((l) => l.trim()).filter(Boolean);
      const rightLines = qMatchingRight.split('\n').map((l) => l.trim()).filter(Boolean);
      if (leftLines.length < 1 || rightLines.length < 1) {
        return { error: 'يرجى كتابة عناصر العمود (أ) وعناصر العمود (ب) للمزاوجة.' };
      }
      return {
        question: {
          id: `sq_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          questionType: 'matching',
          prompt: cleanPrompt,
          options: leftLines,
          matchingRight: rightLines,
          correctAnswer: qCorrectAnswer.trim() || leftLines.map((_, i) => `${i + 1}-${i + 1}`).join('، '),
          points: 1,
        },
      };
    }

    if (!qCorrectAnswer.trim()) {
      return { error: 'يرجى كتابة الإجابة النموذجية الصحيحة ليتم التصحيح التلقائي للطالب.' };
    }
    return {
      question: {
        id: `sq_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        questionType: qType,
        prompt: cleanPrompt,
        options: [],
        correctAnswer: qCorrectAnswer.trim(),
        points: 1,
      },
    };
  };

  const handleAddManualQuestion = () => {
    const built = buildDraftManualQuestion();
    if (built.error || !built.question) {
      setEditorError(built.error || 'يرجى استكمال بيانات السؤال.');
      return;
    }
    setEditorError(null);
    setQuizQuestions((prev) => [...prev, built.question!]);
    setQPrompt('');
    setQOptions(['', '', '', '']);
    setQCorrectAnswer('');
    setQMatchingLeft('');
    setQMatchingRight('');
  };

  const handleExtractFromFileOrText = async () => {
    if (isExtracting) return;
    if (extractFiles.length === 0 && !extractRawText.trim()) {
      setEditorError('يرجى اختيار ملف (PDF أو Word .docx أو صورة أو TXT) أو لصق نص الأسئلة للاستخراج.');
      return;
    }
    setEditorError(null);
    setExtractStatus('جاري قراءة الملف واستخراج الأسئلة وإجاباتها بدقة...');
    setIsExtracting(true);

    try {
      const filesPayload = await Promise.all(
        extractFiles.map(async (f) => ({
          fileName: f.name,
          mimeType: f.type || 'application/octet-stream',
          base64Data: await readFileAsBase64(f),
        }))
      );

      const res = await fetch('/api/manager/quizzes/extract', {
        method: 'POST',
        cache: 'no-store',
        headers: {
          'Content-Type': 'application/json',
          'x-manager-code': managerCode,
        },
        body: JSON.stringify({
          subject: quizSubject,
          grade: quizGrade,
          rawText: extractRawText.trim(),
          files: filesPayload,
          parseMode: extractMode,
        }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !Array.isArray(data?.questions)) {
        setEditorError(data?.error || 'تعذر استخراج الأسئلة من الملف.');
        setExtractStatus(null);
        return;
      }

      setQuizQuestions((prev) => [...prev, ...data.questions]);
      if (!quizTitle.trim() && extractFiles[0]) {
        setQuizTitle(extractFiles[0].name.replace(/\.[^.]+$/, ''));
      }
      setExtractFiles([]);
      setExtractRawText('');
      setExtractStatus(`تم استخراج ${data.questions.length} سؤال وإجاباتها وإضافتها إلى الاختبار بنجاح.`);
      onShowToast?.(`تم استخراج ${data.questions.length} سؤال بنجاح`);
    } catch (err: any) {
      setEditorError(err?.message || 'حدث خطأ أثناء استخراج الملف.');
      setExtractStatus(null);
    } finally {
      setIsExtracting(false);
    }
  };

  const handleSaveQuiz = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSavingQuiz) return;
    if (!quizTitle.trim()) {
      setEditorError('يرجى كتابة عنوان الاختبار.');
      return;
    }

    // Auto-include any question currently typed in the manual draft fields so it is never lost
    let questionsToSave = [...quizQuestions];
    if (qPrompt.trim()) {
      const draftBuilt = buildDraftManualQuestion();
      if (draftBuilt.error || !draftBuilt.question) {
        setEditorError(draftBuilt.error || 'يرجى استكمال بيانات السؤال المكتوب قبل الحفظ.');
        return;
      }
      questionsToSave.push(draftBuilt.question);
    }

    if (questionsToSave.length === 0) {
      setEditorError('أضف سؤالاً واحداً على الأقل يدوياً أو عبر استخراج الملف قبل الحفظ.');
      return;
    }

    setEditorError(null);
    setIsSavingQuiz(true);
    try {
      const nowIso = new Date().toISOString();
      const draftQuiz: SelfQuiz = {
        id: editingQuizId || `quiz_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        title: quizTitle.trim(),
        subject: quizSubject,
        grade: quizGrade,
        accessMode: quizAccessMode,
        isPublished: quizPublished,
        questions: questionsToSave,
        createdAt: quizzes.find((q) => q.id === editingQuizId)?.createdAt || nowIso,
        updatedAt: nowIso,
      };

      let savedQuiz: SelfQuiz = draftQuiz;
      const saveReq = () =>
        fetch('/api/manager/quizzes', {
          method: 'POST',
          cache: 'no-store',
          headers: {
            'Content-Type': 'application/json',
            'x-manager-code': managerCode,
            'Cache-Control': 'no-cache, no-store, must-revalidate',
          },
          body: JSON.stringify({ quiz: draftQuiz }),
        });

      const res = await saveReq().catch(() => null);
      if (res && res.ok) {
        const data = await res.json().catch(() => null);
        if (data?.quiz) {
          savedQuiz = data.quiz;
        }
      }

      // Always persist authoritatively to Firestore for cross-device / cross-container sync
      await firestoreSync.saveSelfQuiz(savedQuiz);

      setQuizzes((prev) => {
        const exists = prev.some((q) => q.id === savedQuiz.id);
        const next = exists ? prev.map((q) => (q.id === savedQuiz.id ? savedQuiz : q)) : [savedQuiz, ...prev];
        storageService.saveManagerSelfQuizzesBackup(next);
        return next;
      });
      storageService.upsertSelfQuizLocally(savedQuiz);
      window.dispatchEvent(new CustomEvent('al_basheer_data_updated'));
      setIsEditing(false);
      resetEditor();
      onShowToast?.('تم حفظ الاختبار والأسئلة وتعميمه سحابياً لجميع الطلاب بنجاح!');
    } catch (err: any) {
      setEditorError(err?.message || 'تعذر حفظ الاختبار سحابياً، يرجى المحاولة مرة أخرى.');
    } finally {
      setIsSavingQuiz(false);
    }
  };

  const confirmDeleteQuiz = async () => {
    if (!pendingDeleteQuiz || isDeletingQuiz) return;
    const id = pendingDeleteQuiz.id;
    setIsDeletingQuiz(true);
    try {
      storageService.removeSelfQuizLocally(id);
      await firestoreSync.deleteSelfQuiz(id).catch(() => {});
      await fetch(`/api/manager/quizzes/${encodeURIComponent(id)}`, {
        method: 'DELETE',
        cache: 'no-store',
        headers: { 'x-manager-code': managerCode },
      }).catch(() => null);

      setQuizzes((prev) => {
        const next = prev.filter((q) => q.id !== id);
        storageService.saveManagerSelfQuizzesBackup(next);
        return next;
      });
      window.dispatchEvent(new CustomEvent('al_basheer_data_updated'));
      onShowToast?.('تم حذف الاختبار نهائياً وتعميم الحذف على جميع الأجهزة');
      setPendingDeleteQuiz(null);
    } finally {
      setIsDeletingQuiz(false);
    }
  };

  const handleDeleteAttempt = async (id: string) => {
    try {
      await firestoreSync.deleteSelfQuizAttempt(id).catch(() => {});
      await fetch(`/api/manager/quiz-attempts/${encodeURIComponent(id)}`, {
        method: 'DELETE',
        headers: { 'x-manager-code': managerCode },
      }).catch(() => null);
      setAttempts((prev) => prev.filter((a) => a.id !== id));
      if (selectedAttemptDetail?.id === id) setSelectedAttemptDetail(null);
      onShowToast?.('تم حذف نتيجة الطالب');
    } catch {}
  };

  const filteredAttempts = useMemo(() => {
    return attempts.filter((a) => {
      if (resultQuizFilter !== 'all' && a.quizId !== resultQuizFilter) return false;
      if (resultSearch.trim()) {
        const s = resultSearch.trim().toLowerCase();
        if (
          !a.studentFullName.toLowerCase().includes(s) &&
          !a.quizTitle.toLowerCase().includes(s) &&
          !a.subject.toLowerCase().includes(s)
        ) {
          return false;
        }
      }
      return true;
    });
  }, [attempts, resultQuizFilter, resultSearch]);

  return (
    <div className="space-y-6" dir="rtl">
      {/* Header & Sub-Tabs */}
      <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-black text-slate-900 flex items-center gap-2">
            <ClipboardCheck className="w-5 h-5 text-emerald-700" />
            <span>إدارة اختبارات «اختبر نفسك» ونتائج الطلاب</span>
          </h2>
          <p className="text-xs text-slate-500 mt-1">
            أنشئ اختبارات تفاعلية يدوياً أو باستخراجها من الملفات، وحدد صلاحية الدخول (للعامة أو للطلاب المسجلين فقط).
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-xl border border-slate-200 shrink-0">
          <button
            type="button"
            onClick={() => setSubTab('quizzes')}
            className={`px-3.5 py-2 rounded-lg text-xs font-black transition-colors cursor-pointer min-h-[38px] ${
              subTab === 'quizzes' ? 'bg-white text-emerald-900 shadow-2xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            الاختبارات ({quizzes.length})
          </button>
          <button
            type="button"
            onClick={() => {
              setSubTab('results');
              loadQuizzesAndResults();
            }}
            className={`px-3.5 py-2 rounded-lg text-xs font-black transition-colors cursor-pointer min-h-[38px] ${
              subTab === 'results' ? 'bg-white text-emerald-900 shadow-2xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            نتائج الطلاب ({attempts.length})
          </button>
        </div>
      </div>

      {/* SUB-TAB 1: QUIZZES MANAGEMENT */}
      {subTab === 'quizzes' && (
        <div className="space-y-5">
          {!isEditing ? (
            <>
              <div className="flex items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={handleStartNewQuiz}
                  className="px-5 py-2.5 bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-black rounded-xl flex items-center gap-2 shadow-xs transition-colors cursor-pointer min-h-[42px]"
                >
                  <Plus className="w-4 h-4" />
                  <span>إنشاء اختبار جديد</span>
                </button>

                <button
                  type="button"
                  onClick={loadQuizzesAndResults}
                  className="px-3.5 py-2 bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer min-h-[40px]"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
                  <span>تحديث</span>
                </button>
              </div>

              {quizzes.length === 0 ? (
                <div className="bg-white p-10 rounded-2xl border border-slate-200 text-center space-y-3">
                  <div className="w-12 h-12 rounded-2xl bg-emerald-50 text-emerald-700 flex items-center justify-center mx-auto">
                    <ClipboardCheck className="w-6 h-6" />
                  </div>
                  <h3 className="text-base font-black text-slate-900">لا توجد اختبارات تفاعلية مضافة بعد</h3>
                  <p className="text-xs text-slate-500 max-w-md mx-auto">
                    اضغط على «إنشاء اختبار جديد» لإضافة الأسئلة يدوياً أو استخراجها تلقائياً من ملف PDF أو Word.
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                  {quizzes.map((qz) => (
                    <div
                      key={qz.id}
                      className="bg-white p-5 rounded-2xl border border-slate-200 shadow-2xs flex flex-col justify-between gap-4"
                    >
                      <div className="space-y-2">
                        <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
                          <span className="font-bold text-emerald-800">{qz.subject}</span>
                          <span className="tabular-nums">{qz.questions.length} سؤال</span>
                        </div>
                        <h3 className="text-base font-black text-slate-900 line-clamp-2">{qz.title}</h3>
                        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600">
                          <span>{qz.grade}</span>
                          <span aria-hidden="true">·</span>
                          <span className={qz.accessMode === 'registered_only' ? 'font-bold text-amber-800' : 'text-emerald-800 font-semibold'}>
                            {qz.accessMode === 'registered_only' ? 'خاص بالمسجلين فقط' : 'متاح للعامة'}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>{qz.isPublished !== false ? 'منشور' : 'مخفي'}</span>
                        </div>
                      </div>

                      <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => handleEditQuiz(qz)}
                          className="flex-1 py-2 px-3 bg-slate-100 hover:bg-emerald-50 text-slate-800 hover:text-emerald-900 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer min-h-[38px]"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                          <span>تعديل الأسئلة</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setPendingDeleteQuiz(qz)}
                          className="p-2 text-rose-600 hover:bg-rose-50 rounded-xl border border-rose-200 cursor-pointer min-h-[38px]"
                          title="حذف الاختبار نهائياً"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </>
          ) : (
            /* QUIZ EDITOR */
            <form onSubmit={handleSaveQuiz} className="space-y-5">
              <div className="bg-white p-5 sm:p-6 rounded-2xl border border-slate-200 shadow-xs space-y-5">
                <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                  <h3 className="text-base font-black text-slate-900">
                    {editingQuizId ? 'تعديل الاختبار' : 'إنشاء اختبار جديد في «اختبر نفسك»'}
                  </h3>
                  <button
                    type="button"
                    onClick={() => {
                      setIsEditing(false);
                      resetEditor();
                    }}
                    className="p-1.5 text-slate-500 hover:text-slate-900 rounded-lg hover:bg-slate-100 cursor-pointer"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>

                {editorError && (
                  <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-800 flex items-start gap-2 font-bold">
                    <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                    <span>{editorError}</span>
                  </div>
                )}

                {/* Basic Quiz Info */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div className="md:col-span-1">
                    <label className="block text-xs font-bold text-slate-700 mb-1">عنوان الاختبار *</label>
                    <input
                      type="text"
                      required
                      value={quizTitle}
                      onChange={(e) => setQuizTitle(e.target.value)}
                      placeholder="مثال: اختبار الفصل الأول - العلوم"
                      className="w-full px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold min-h-[42px]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">المادة الدراسية</label>
                    <select
                      value={quizSubject}
                      onChange={(e) => setQuizSubject(e.target.value)}
                      className="w-full px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold min-h-[42px]"
                    >
                      {SCHOOL_SUBJECTS.map((subj) => (
                        <option key={subj} value={subj}>
                          {subj}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">الصف الدراسي</label>
                    <select
                      value={quizGrade}
                      onChange={(e) => setQuizGrade(e.target.value)}
                      className="w-full px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold min-h-[42px]"
                    >
                      <option value="عام لجميع الصفوف">عام لجميع الصفوف</option>
                      {AVAILABLE_GRADES.map((g) => (
                        <option key={g} value={g}>
                          {g}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* Access Mode Selector: للعامة vs للطلاب المسجلين */}
                <div className="space-y-2">
                  <label className="block text-xs font-black text-slate-800">من يُسمح له بدخول الاختبار؟</label>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <button
                      type="button"
                      onClick={() => setQuizAccessMode('public')}
                      className={`p-3.5 rounded-xl border text-right transition-all cursor-pointer flex items-start gap-3 ${
                        quizAccessMode === 'public'
                          ? 'bg-emerald-50 border-emerald-600 text-emerald-950 ring-1 ring-emerald-600/20'
                          : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      <Users className="w-5 h-5 text-emerald-700 shrink-0 mt-0.5" />
                      <div>
                        <div className="text-xs font-black">مفتوح للعامة (الجميع)</div>
                        <p className="text-[11px] text-slate-600 mt-0.5">
                          أي طالب يكتب اسمه الكامل يمكنه دخول الاختبار وتظهر نتيجته فوراً.
                        </p>
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => setQuizAccessMode('registered_only')}
                      className={`p-3.5 rounded-xl border text-right transition-all cursor-pointer flex items-start gap-3 ${
                        quizAccessMode === 'registered_only'
                          ? 'bg-amber-50 border-amber-600 text-amber-950 ring-1 ring-amber-600/20'
                          : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      <Lock className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
                      <div>
                        <div className="text-xs font-black">خاص بالطلاب المسجلين لدى المدير</div>
                        <p className="text-[11px] text-slate-600 mt-0.5">
                          يُسمح فقط للطلاب الذين سجلهم المدير في قائمة الطلاب (باسم المستخدم وكلمة المرور).
                        </p>
                      </div>
                    </button>
                  </div>
                </div>

                <label className="inline-flex items-center gap-2 text-xs font-bold text-slate-800 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={quizPublished}
                    onChange={(e) => setQuizPublished(e.target.checked)}
                    className="w-4 h-4 accent-emerald-700 rounded"
                  />
                  <span>نشر الاختبار للطلاب فور الحفظ</span>
                </label>
              </div>

              {/* Section: Extract from File or Text */}
              <div className="bg-white p-5 sm:p-6 rounded-2xl border border-slate-200 shadow-xs space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 pb-3">
                  <div>
                    <h4 className="text-sm font-black text-slate-900 flex items-center gap-2">
                      <FileUp className="w-4 h-4 text-emerald-700" />
                      <span>الطريقة 1: استخراج الأسئلة من ملف أو نص</span>
                    </h4>
                    <p className="text-xs text-slate-500 mt-0.5">
                      ارفع ملف PDF أو Word (.docx) أو صور صفحات أو الصق نص الأسئلة ليتم استخراجها مع إجاباتها الصحيحة.
                    </p>
                  </div>
                  <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg border border-slate-200 shrink-0">
                    <button
                      type="button"
                      onClick={() => setExtractMode('ai')}
                      className={`px-3 py-1.5 rounded-md text-xs font-bold cursor-pointer ${
                        extractMode === 'ai' ? 'bg-white text-emerald-900 shadow-2xs' : 'text-slate-600'
                      }`}
                    >
                      استخراج وحل بالذكاء الاصطناعي
                    </button>
                    <button
                      type="button"
                      onClick={() => setExtractMode('verbatim')}
                      className={`px-3 py-1.5 rounded-md text-xs font-bold cursor-pointer ${
                        extractMode === 'verbatim' ? 'bg-white text-emerald-900 shadow-2xs' : 'text-slate-600'
                      }`}
                    >
                      نسخ حرفي للنص
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1.5">
                      رفع ملفات الأسئلة (PDF / Word .docx / صور / TXT)
                    </label>
                    <input
                      type="file"
                      multiple
                      accept=".pdf,.docx,.txt,image/*"
                      onChange={(e) => setExtractFiles(Array.from(e.target.files || []))}
                      className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs"
                    />
                    {extractFiles.length > 0 && (
                      <div className="text-xs text-emerald-800 font-bold mt-1.5">
                        تم اختيار {extractFiles.length} ملف: {extractFiles.map((f) => f.name).join('، ')}
                      </div>
                    )}
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1.5">
                      أو الصق نص الأسئلة مباشرة هنا
                    </label>
                    <textarea
                      rows={3}
                      value={extractRawText}
                      onChange={(e) => setExtractRawText(e.target.value)}
                      placeholder="مثال: 1- ما عاصمة المملكة؟ أ) جدة ب) الرياض ج) الدمام"
                      className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs"
                    />
                  </div>
                </div>

                {extractStatus && (
                  <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-bold text-emerald-900">
                    {extractStatus}
                  </div>
                )}

                <button
                  type="button"
                  disabled={isExtracting}
                  onClick={handleExtractFromFileOrText}
                  className="px-5 py-2.5 bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white text-xs font-black rounded-xl flex items-center gap-2 cursor-pointer min-h-[40px]"
                >
                  <Sparkles className="w-4 h-4" />
                  <span>{isExtracting ? 'جاري الاستخراج بدقة...' : 'استخراج الأسئلة وإضافتها للاختبار'}</span>
                </button>
              </div>

              {/* Section: Add Question Manually */}
              <div className="bg-white p-5 sm:p-6 rounded-2xl border border-slate-200 shadow-xs space-y-4">
                <h4 className="text-sm font-black text-slate-900 border-b border-slate-100 pb-2.5 flex items-center gap-2">
                  <Plus className="w-4 h-4 text-emerald-700" />
                  <span>الطريقة 2: إضافة سؤال يدوياً</span>
                </h4>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">نوع السؤال</label>
                    <select
                      value={qType}
                      onChange={(e) => {
                        setQType(e.target.value as ExamQuestionType);
                        setQCorrectAnswer('');
                      }}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold min-h-[40px]"
                    >
                      <option value="mcq">اختيار من متعدد</option>
                      <option value="true_false">صح وخطأ</option>
                      <option value="fill_blank">أكمل الفراغ</option>
                      <option value="matching">مزاوجة وتوصيل</option>
                      <option value="essay">سؤال مقالي قصير</option>
                    </select>
                  </div>
                  <div className="md:col-span-2">
                    <label className="block text-xs font-bold text-slate-700 mb-1">نص السؤال</label>
                    <input
                      type="text"
                      value={qPrompt}
                      onChange={(e) => setQPrompt(e.target.value)}
                      placeholder="اكتب السؤال هنا..."
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold min-h-[40px]"
                    />
                  </div>
                </div>

                {qType === 'mcq' && (
                  <div className="space-y-2">
                    <div className="text-xs font-bold text-slate-700">
                      الخيارات (اختر الدائرة بجانب الإجابة الصحيحة):
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {qOptions.map((opt, idx) => (
                        <div key={idx} className="flex items-center gap-2">
                          <input
                            type="radio"
                            name="manualMcqCorrect"
                            checked={Boolean(opt.trim()) && qCorrectAnswer === opt}
                            onChange={() => setQCorrectAnswer(opt)}
                            className="w-4 h-4 accent-emerald-700 shrink-0"
                            title="تعيين كإجابة صحيحة"
                          />
                          <input
                            type="text"
                            value={opt}
                            onChange={(e) => {
                              const val = e.target.value;
                              const oldVal = qOptions[idx];
                              setQOptions((prev) => prev.map((x, i) => (i === idx ? val : x)));
                              if (qCorrectAnswer === oldVal) setQCorrectAnswer(val);
                            }}
                            placeholder={`الخيار ${idx + 1}${idx < 2 ? ' (مطلوب)' : ' (اختياري)'}`}
                            className="flex-1 px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs"
                          />
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {qType === 'true_false' && (
                  <div className="flex items-center gap-3">
                    <span className="text-xs font-bold text-slate-700">الإجابة الصحيحة:</span>
                    {['صح', 'خطأ'].map((ans) => (
                      <button
                        key={ans}
                        type="button"
                        onClick={() => setQCorrectAnswer(ans)}
                        className={`px-4 py-2 rounded-xl text-xs font-black border cursor-pointer ${
                          (qCorrectAnswer || 'صح') === ans
                            ? 'bg-emerald-700 text-white border-emerald-700'
                            : 'bg-slate-50 text-slate-700 border-slate-200'
                        }`}
                      >
                        {ans}
                      </button>
                    ))}
                  </div>
                )}

                {qType === 'matching' && (
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">عناصر العمود (أ) — سطر لكل عنصر</label>
                      <textarea
                        rows={3}
                        value={qMatchingLeft}
                        onChange={(e) => setQMatchingLeft(e.target.value)}
                        placeholder={'التنوين\nالنون الأصلية'}
                        className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">عناصر العمود (ب) — سطر لكل عنصر</label>
                      <textarea
                        rows={3}
                        value={qMatchingRight}
                        onChange={(e) => setQMatchingRight(e.target.value)}
                        placeholder={'حرف أصلي ينطق ويكتب\nنون ساكنة تنطق ولا تكتب'}
                        className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">مفتاح التوصيل الصحيح</label>
                      <input
                        type="text"
                        value={qCorrectAnswer}
                        onChange={(e) => setQCorrectAnswer(e.target.value)}
                        placeholder="مثال: 1-2، 2-1"
                        className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs"
                      />
                    </div>
                  </div>
                )}

                {(qType === 'fill_blank' || qType === 'essay') && (
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">الإجابة الصحيحة النموذجية</label>
                    <input
                      type="text"
                      value={qCorrectAnswer}
                      onChange={(e) => setQCorrectAnswer(e.target.value)}
                      placeholder="اكتب الإجابة الصحيحة..."
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs"
                    />
                  </div>
                )}

                <button
                  type="button"
                  onClick={handleAddManualQuestion}
                  className="px-4 py-2 bg-emerald-50 hover:bg-emerald-100 text-emerald-900 border border-emerald-200 rounded-xl text-xs font-black flex items-center gap-1.5 cursor-pointer min-h-[38px]"
                >
                  <Plus className="w-4 h-4" />
                  <span>إضافة السؤال إلى الاختبار</span>
                </button>
              </div>

              {/* Current Questions List */}
              <div className="bg-white p-5 sm:p-6 rounded-2xl border border-slate-200 shadow-xs space-y-4">
                <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                  <h4 className="text-sm font-black text-slate-900 tabular-nums">
                    أسئلة الاختبار الحالية ({quizQuestions.length})
                  </h4>
                </div>

                {quizQuestions.length === 0 ? (
                  <div className="text-xs text-slate-500 py-4 text-center">
                    لم تُضف أسئلة بعد. أضف أسئلة يدوياً أو استخرجها من ملف أعلاه.
                  </div>
                ) : (
                  <div className="space-y-3">
                    {quizQuestions.map((q, idx) => (
                      <div key={q.id} className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                        <div className="flex items-start justify-between gap-2">
                          <div className="text-xs sm:text-sm font-black text-slate-900">
                            <span className="tabular-nums text-emerald-800">{idx + 1}.</span> {q.prompt}
                          </div>
                          <button
                            type="button"
                            onClick={() =>
                              setQuizQuestions((prev) => prev.filter((item) => item.id !== q.id))
                            }
                            className="p-1.5 text-rose-600 hover:bg-rose-50 rounded-lg shrink-0 cursor-pointer"
                            title="حذف السؤال"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                          <div>
                            <label className="block text-[11px] font-bold text-slate-500 mb-0.5">
                              تعديل نص السؤال:
                            </label>
                            <input
                              type="text"
                              value={q.prompt}
                              onChange={(e) =>
                                setQuizQuestions((prev) =>
                                  prev.map((item) =>
                                    item.id === q.id ? { ...item, prompt: e.target.value } : item
                                  )
                                )
                              }
                              className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-xs"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] font-bold text-emerald-800 mb-0.5">
                              الإجابة الصحيحة:
                            </label>
                            <input
                              type="text"
                              value={q.correctAnswer || ''}
                              onChange={(e) =>
                                setQuizQuestions((prev) =>
                                  prev.map((item) =>
                                    item.id === q.id ? { ...item, correctAnswer: e.target.value } : item
                                  )
                                )
                              }
                              className="w-full px-2.5 py-1.5 bg-emerald-50/70 border border-emerald-200 rounded-lg text-xs font-bold text-emerald-950"
                            />
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-2.5">
                  <button
                    type="button"
                    onClick={() => {
                      setIsEditing(false);
                      resetEditor();
                    }}
                    className="px-4 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold rounded-xl cursor-pointer min-h-[42px]"
                  >
                    إلغاء
                  </button>
                  <button
                    type="submit"
                    disabled={isSavingQuiz}
                    className="px-6 py-2.5 bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 text-white text-xs font-black rounded-xl flex items-center gap-2 cursor-pointer min-h-[42px]"
                  >
                    <Save className="w-4 h-4" />
                    <span>{isSavingQuiz ? 'جاري الحفظ...' : 'حفظ ونشر الاختبار'}</span>
                  </button>
                </div>
              </div>
            </form>
          )}
        </div>
      )}

      {/* SUB-TAB 2: STUDENT RESULTS */}
      {subTab === 'results' && (
        <div className="space-y-4">
          <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
            <div className="relative flex-1 max-w-sm">
              <input
                type="text"
                value={resultSearch}
                onChange={(e) => setResultSearch(e.target.value)}
                placeholder="ابحث باسم الطالب أو المادة..."
                className="w-full pl-3 pr-9 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs min-h-[40px]"
              />
              <Search className="w-4 h-4 text-slate-400 absolute right-3 top-3" />
            </div>

            <div className="flex items-center gap-2">
              <select
                value={resultQuizFilter}
                onChange={(e) => setResultQuizFilter(e.target.value)}
                className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold min-h-[40px]"
              >
                <option value="all">جميع الاختبارات</option>
                {quizzes.map((qz) => (
                  <option key={qz.id} value={qz.id}>
                    {qz.title} ({qz.subject})
                  </option>
                ))}
              </select>

              <button
                type="button"
                onClick={loadQuizzesAndResults}
                className="p-2 bg-slate-100 hover:bg-slate-200 rounded-xl text-slate-700 cursor-pointer min-h-[40px]"
                title="تحديث النتائج"
              >
                <RefreshCw className={`w-4 h-4 ${isLoading ? 'animate-spin' : ''}`} />
              </button>
            </div>
          </div>

          {filteredAttempts.length === 0 ? (
            <div className="bg-white p-10 rounded-2xl border border-slate-200 text-center space-y-2">
              <p className="text-sm font-black text-slate-900">لا توجد نتائج طلاب مسجلة حتى الآن</p>
              <p className="text-xs text-slate-500">
                عند قيام أي طالب بحل اختبار في «اختبر نفسك» ستظهر درجته وإجاباته هنا فوراً.
              </p>
            </div>
          ) : (
            <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-x-auto">
              <table className="w-full text-right text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-700 font-black">
                  <tr>
                    <th className="py-3 px-4">اسم الطالب الكامل</th>
                    <th className="py-3 px-4">المادة</th>
                    <th className="py-3 px-4">الاختبار</th>
                    <th className="py-3 px-4">الدرجة</th>
                    <th className="py-3 px-4">النسبة</th>
                    <th className="py-3 px-4">التاريخ</th>
                    <th className="py-3 px-4 text-left">إجراء</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredAttempts.map((at) => (
                    <tr key={at.id} className="hover:bg-slate-50/80">
                      <td className="py-3 px-4 font-black text-slate-900">{at.studentFullName}</td>
                      <td className="py-3 px-4 text-slate-700 font-semibold">{at.subject}</td>
                      <td className="py-3 px-4 text-slate-700">{at.quizTitle}</td>
                      <td className="py-3 px-4 font-black tabular-nums text-emerald-800">
                        {at.score} / {at.totalPoints}
                      </td>
                      <td className="py-3 px-4 font-black tabular-nums">{at.percentage}%</td>
                      <td className="py-3 px-4 text-slate-500 tabular-nums">{at.submittedAtFormatted}</td>
                      <td className="py-3 px-4">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => setSelectedAttemptDetail(at)}
                            className="px-2.5 py-1.5 bg-slate-100 hover:bg-emerald-50 text-slate-800 hover:text-emerald-900 rounded-lg font-bold flex items-center gap-1 cursor-pointer"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            <span>التفاصيل</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteAttempt(at.id)}
                            className="p-1.5 text-rose-600 hover:bg-rose-50 rounded-lg cursor-pointer"
                            title="حذف النتيجة"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {/* Detailed Student Answers Modal */}
          {selectedAttemptDetail && (
            <div
              className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4"
              onClick={() => setSelectedAttemptDetail(null)}
            >
              <div
                className="bg-white rounded-2xl max-w-2xl w-full max-h-[85vh] overflow-y-auto p-5 sm:p-6 space-y-4 border border-slate-200 shadow-2xl"
                onClick={(e) => e.stopPropagation()}
              >
                <div className="flex items-start justify-between gap-2 border-b border-slate-100 pb-3">
                  <div>
                    <h4 className="text-base font-black text-slate-900">
                      إجابات الطالب: {selectedAttemptDetail.studentFullName}
                    </h4>
                    <div className="text-xs text-slate-500 mt-0.5 tabular-nums">
                      {selectedAttemptDetail.subject} · {selectedAttemptDetail.quizTitle} · النتيجة:{' '}
                      <span className="font-black text-emerald-800">
                        {selectedAttemptDetail.score}/{selectedAttemptDetail.totalPoints} ({selectedAttemptDetail.percentage}%)
                      </span>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelectedAttemptDetail(null)}
                    className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-500 cursor-pointer"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>

                <div className="space-y-2.5">
                  {selectedAttemptDetail.answers.map((ans, idx) => (
                    <div
                      key={ans.questionId}
                      className={`p-3 rounded-xl border text-xs space-y-1 ${
                        ans.isCorrect ? 'bg-emerald-50/60 border-emerald-200' : 'bg-rose-50/60 border-rose-200'
                      }`}
                    >
                      <div className="font-black text-slate-900">
                        {idx + 1}. {ans.prompt}
                      </div>
                      <div>
                        إجابة الطالب: <span className="font-bold">{ans.userAnswer}</span>
                      </div>
                      {!ans.isCorrect && (
                        <div className="text-emerald-900">
                          الإجابة الصحيحة: <span className="font-black">{ans.correctAnswer}</span>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Quiz Delete Confirmation Modal (prevents accidental deletion on tap) */}
      {pendingDeleteQuiz && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => !isDeletingQuiz && setPendingDeleteQuiz(null)}
        >
          <div
            className="bg-white rounded-2xl max-w-md w-full p-5 sm:p-6 space-y-4 border border-slate-200 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center shrink-0">
                <Trash2 className="w-5 h-5" />
              </div>
              <div className="space-y-1">
                <h4 className="text-base font-black text-slate-900">تأكيد حذف الاختبار</h4>
                <p className="text-xs text-slate-600 leading-relaxed">
                  هل أنت متأكد من حذف اختبار <span className="font-black text-slate-900">«{pendingDeleteQuiz.title}»</span> نهائياً مع أسئلته من جميع الأجهزة؟
                </p>
              </div>
            </div>
            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                disabled={isDeletingQuiz}
                onClick={() => setPendingDeleteQuiz(null)}
                className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-bold cursor-pointer min-h-[38px]"
              >
                إلغاء
              </button>
              <button
                type="button"
                disabled={isDeletingQuiz}
                onClick={confirmDeleteQuiz}
                className="px-4 py-2 bg-rose-600 hover:bg-rose-700 disabled:opacity-60 text-white rounded-xl text-xs font-black cursor-pointer min-h-[38px]"
              >
                {isDeletingQuiz ? 'جاري الحذف...' : 'نعم، حذف الاختبار نهائياً'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
