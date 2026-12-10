import React, { useState, useMemo } from 'react';
import {
  CurrentUser,
  SCHOOL_SUBJECTS,
  SchoolConfig,
  SelfQuiz,
  SelfQuizAttempt,
  SelfQuizQuestion,
  Student,
} from '../types';
import { firestoreSync } from '../services/firestoreSync';
import { storageService } from '../services/storageService';
import {
  ArrowLeft,
  ArrowRight,
  Award,
  BookOpen,
  CheckCircle2,
  ClipboardCheck,
  Lock,
  Play,
  RotateCcw,
  UserCheck,
  XCircle,
  AlertCircle,
} from 'lucide-react';

interface SelfTestArenaProps {
  quizzes: SelfQuiz[];
  selectedGrade: string;
  currentUser: CurrentUser;
  config: SchoolConfig;
  initialSubject?: string | null;
  onExit: () => void;
}

type ArenaStage = 'subjects' | 'quiz_list' | 'entry' | 'running' | 'result';

const ARENA_DIGITS_MAP: Record<string, string> = {
  '٠': '0', '١': '1', '٢': '2', '٣': '3', '٤': '4',
  '٥': '5', '٦': '6', '٧': '7', '٨': '8', '٩': '9',
  '۰': '0', '۱': '1', '۲': '2', '۳': '3', '۴': '4',
  '۵': '5', '۶': '6', '۷': '7', '۸': '8', '۹': '9',
};

function normDigitsArena(str: string): string {
  return (str || '').replace(/[٠-٩۰-۹]/g, (d) => ARENA_DIGITS_MAP[d] || d);
}

function normArabicArena(str: string): string {
  return normDigitsArena((str || '').normalize('NFKC'))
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
}

function resolveArenaAnswerText(q: SelfQuizQuestion, rawAns: string): string {
  const ans = normDigitsArena(String(rawAns || '').normalize('NFKC')).trim();
  if (!ans) return '';
  if (q.questionType === 'true_false') {
    const stripped = normArabicArena(ans).replace(/[\(\)\[\]\.\-\:\s]/g, '');
    if (/^(صح|صواب|صحيح|صحيحه|true|t|✓|✔|√|نعم|ص|أ|ا|1)$/i.test(stripped)) return 'صح';
    if (/^(خطأ|خطا|خاطئ|خاطئه|غيرصحيح|false|f|✗|✘|×|لا|خ|ب|2)$/i.test(stripped)) return 'خطأ';
  }
  if (q.questionType === 'mcq' && Array.isArray(q.options) && q.options.length >= 2) {
    const stripPref = (s: string) =>
      (s || '').normalize('NFKC').replace(/^[\(\[]?\s*(?:[أابجدهوa-fA-F]|هـ|[1-6١-٦])\s*[\)\.\-\:\/\]]\s*/, '').trim();
    const normStripped = normArabicArena(stripPref(ans));
    const match = q.options.find(
      (opt) => normArabicArena(stripPref(opt)) === normStripped || normArabicArena(opt) === normArabicArena(ans)
    );
    if (match) return match;
    const cleanLetter = normArabicArena(ans).replace(/[\(\)\[\]\.\-\:\s]/g, '');
    const letterMap: Record<string, number> = { أ: 0, ا: 0, a: 0, ب: 1, b: 1, ج: 2, c: 2, د: 3, d: 3, 'هـ': 4, ه: 4, e: 4, و: 5, f: 5 };
    if (letterMap[cleanLetter] !== undefined && q.options[letterMap[cleanLetter]]) {
      return q.options[letterMap[cleanLetter]];
    }
  }
  return ans;
}

function gradeArenaQuestionLocally(q: SelfQuizQuestion, rawUserAns: string): { isCorrect: boolean; normalizedUser: string; displayCorrect: string } {
  const userRaw = String(rawUserAns || '').trim();
  const corrRaw = String(q?.correctAnswer || '').trim();
  if (!corrRaw) return { isCorrect: false, normalizedUser: userRaw, displayCorrect: 'لم تُضبط إجابة نموذجية' };
  if (q.questionType === 'true_false') {
    const uNorm = resolveArenaAnswerText(q, userRaw) || userRaw;
    const cNorm = resolveArenaAnswerText(q, corrRaw) || corrRaw;
    return { isCorrect: Boolean(uNorm) && uNorm === cNorm, normalizedUser: uNorm || userRaw, displayCorrect: cNorm || corrRaw };
  }
  if (q.questionType === 'mcq') {
    const uRes = resolveArenaAnswerText(q, userRaw) || userRaw;
    const cRes = resolveArenaAnswerText(q, corrRaw) || corrRaw;
    const isMatch = Boolean(uRes) && (normArabicArena(uRes) === normArabicArena(cRes) || normArabicArena(userRaw) === normArabicArena(corrRaw));
    return { isCorrect: isMatch, normalizedUser: uRes || userRaw, displayCorrect: cRes || corrRaw };
  }
  if (q.questionType === 'matching' && Array.isArray(q.options) && Array.isArray(q.matchingRight)) {
    const normPairs = (v: string) => normArabicArena(v).replace(/[\(\)\[\]\s،,;]+/g, ' ').trim();
    let isMatch = Boolean(userRaw && corrRaw && normPairs(userRaw) === normPairs(corrRaw));
    if (!isMatch && q.options.length > 0 && q.matchingRight.length > 0) {
      try {
        const parsedUser = JSON.parse(userRaw);
        if (parsedUser && typeof parsedUser === 'object') {
          const letterToIdx: Record<string, number> = { أ: 1, ا: 1, ب: 2, ج: 3, د: 4, 'هـ': 5, ه: 5, و: 6, a: 1, b: 2, c: 3, d: 4 };
          const expectedMap = new Map<number, string>();
          for (const m of normDigitsArena(corrRaw).matchAll(/[\(\[]?\s*(\d+|[أابجدهوa-fA-F])\s*[\)\]]?\s*[\-\:\=\→>]+\s*[\(\[]?([^\n،,;]+?)[\)\]]?(?=\s*(?:[،,;]|$|\n))/g)) {
            const lhs = m[1].trim().toLowerCase();
            const rowIdx = /^\d+$/.test(lhs) ? parseInt(lhs, 10) - 1 : (letterToIdx[lhs] ? letterToIdx[lhs] - 1 : -1);
            if (rowIdx >= 0 && rowIdx < q.options.length) {
              const rhs = m[2].trim();
              const rhsNum = parseInt(rhs.replace(/[^\d]/g, ''), 10);
              expectedMap.set(rowIdx, !Number.isNaN(rhsNum) && rhsNum >= 1 && rhsNum <= q.matchingRight.length ? q.matchingRight[rhsNum - 1] : rhs);
            }
          }
          if (expectedMap.size > 0) {
            isMatch = true;
            for (const [rIdx, expText] of expectedMap.entries()) {
              if (normArabicArena(String(parsedUser[String(rIdx)] || '')) !== normArabicArena(expText)) {
                isMatch = false;
                break;
              }
            }
          }
        }
      } catch {}
    }
    return { isCorrect: isMatch, normalizedUser: userRaw, displayCorrect: corrRaw };
  }
  const uClean = normArabicArena(userRaw).replace(/[\.\،,;:\-_!\؟\?\s]+/g, ' ').trim();
  const cVariants = corrRaw.split(/\s*(?:\/|\||أو)\s*/i).map((v) => normArabicArena(v).replace(/[\.\،,;:\-_!\؟\?\s]+/g, ' ').trim()).filter(Boolean);
  const isMatch = Boolean(uClean) && cVariants.some((cv) => uClean === cv || (cv.length >= 4 && uClean.length >= 4 && (uClean.includes(cv) || cv.includes(uClean))));
  return { isCorrect: isMatch, normalizedUser: userRaw, displayCorrect: corrRaw };
}

export const SelfTestArena: React.FC<SelfTestArenaProps> = ({
  quizzes,
  selectedGrade,
  currentUser,
  config,
  initialSubject = null,
  onExit,
}) => {
  const [stage, setStage] = useState<ArenaStage>(initialSubject ? 'quiz_list' : 'subjects');
  const [chosenSubject, setChosenSubject] = useState<string | null>(initialSubject);
  const [selectedQuiz, setSelectedQuiz] = useState<SelfQuiz | null>(null);

  // Student entry details
  const isAlreadyRegisteredStudent =
    currentUser.role === 'student' &&
    Boolean(currentUser.student?.id) &&
    currentUser.student?.id !== 'std-school-code';

  const [studentFullName, setStudentFullName] = useState<string>(
    isAlreadyRegisteredStudent && currentUser.student?.fullName ? currentUser.student.fullName : ''
  );
  const [authUsername, setAuthUsername] = useState<string>(
    isAlreadyRegisteredStudent && currentUser.student?.username ? currentUser.student.username : ''
  );
  const [authPassword, setAuthPassword] = useState<string>('');
  const [entryError, setEntryError] = useState<string | null>(null);
  const [isVerifying, setIsVerifying] = useState(false);

  // Active running quiz state
  const [activeQuestions, setActiveQuestions] = useState<SelfQuizQuestion[]>([]);
  const [currentIdx, setCurrentIdx] = useState(0);
  const [answersMap, setAnswersMap] = useState<Record<string, string>>({});
  const [matchingSelections, setMatchingSelections] = useState<Record<string, Record<number, string>>>({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  // Result
  const [attemptResult, setAttemptResult] = useState<SelfQuizAttempt | null>(null);
  const [liveServerQuizzes, setLiveServerQuizzes] = useState<SelfQuiz[] | null>(null);

  React.useEffect(() => {
    let cancelled = false;
    const unsub = firestoreSync.subscribeSelfQuizzes((cloudList) => {
      if (!cancelled) {
        const published = cloudList.filter((qz) => qz && qz.isPublished !== false && Array.isArray(qz.questions) && qz.questions.length > 0);
        setLiveServerQuizzes(published);
      }
    });

    firestoreSync.fetchSelfQuizzes().then((cloudList) => {
      if (!cancelled && Array.isArray(cloudList)) {
        const published = cloudList.filter((qz) => qz && qz.isPublished !== false && Array.isArray(qz.questions) && qz.questions.length > 0);
        setLiveServerQuizzes(published);
      }
    }).catch(() => {});

    return () => {
      cancelled = true;
      unsub();
    };
  }, []);

  const visibleQuizzes = useMemo(() => {
    const source = Array.isArray(liveServerQuizzes) && liveServerQuizzes.length >= (quizzes?.length || 0)
      ? liveServerQuizzes
      : (quizzes || []);
    return source.filter(
      (qz) =>
        qz &&
        qz.isPublished !== false &&
        Array.isArray(qz.questions) &&
        qz.questions.length > 0 &&
        (qz.grade === selectedGrade || qz.grade === 'عام لجميع الصفوف')
    );
  }, [quizzes, liveServerQuizzes, selectedGrade]);

  const subjectCounts = useMemo(() => {
    const map = new Map<string, number>();
    for (const qz of visibleQuizzes) {
      map.set(qz.subject, (map.get(qz.subject) || 0) + 1);
    }
    return map;
  }, [visibleQuizzes]);

  const subjectQuizzes = useMemo(() => {
    if (!chosenSubject || chosenSubject === 'الكل') return visibleQuizzes;
    return visibleQuizzes.filter((qz) => qz.subject === chosenSubject);
  }, [visibleQuizzes, chosenSubject]);

  const handleOpenQuizEntry = (quiz: SelfQuiz) => {
    setSelectedQuiz(quiz);
    setEntryError(null);
    if (isAlreadyRegisteredStudent && currentUser.student?.fullName && !studentFullName.trim()) {
      setStudentFullName(currentUser.student.fullName);
    }
    setStage('entry');
  };

  const handleStartQuiz = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedQuiz || isVerifying) return;
    setEntryError(null);

    const cleanName = studentFullName.trim();
    if (cleanName.length < 2) {
      setEntryError('يرجى كتابة اسمك الكامل قبل بدء الاختبار.');
      return;
    }

    setIsVerifying(true);
    try {
      if (selectedQuiz.accessMode === 'registered_only' && currentUser.role !== 'manager') {
        const cloudStudents: Student[] = await firestoreSync.fetchStudents().catch(() => storageService.getStudents());
        if (!cloudStudents || cloudStudents.length === 0) {
          setEntryError('هذا الاختبار مخصص للطلاب المسجلين لدى الإدارة، ولا يوجد طلاب مسجلون حالياً.');
          return;
        }
        let matched: Student | undefined;
        if (isAlreadyRegisteredStudent && currentUser.student?.id) {
          matched = cloudStudents.find((s) => s.id === currentUser.student!.id);
        }
        if (!matched) {
          const provUser = normArabicArena(authUsername);
          const provPass = normDigitsArena(authPassword.trim());
          matched = cloudStudents.find((s) => {
            const uMatch = String(s.username || '').trim().toLowerCase() === authUsername.trim().toLowerCase();
            const nMatch = normArabicArena(s.fullName || '') === provUser;
            const pMatch = normDigitsArena(String(s.password || '').trim()) === provPass;
            return (uMatch || nMatch) && pMatch;
          });
        }
        if (!matched) {
          setEntryError('هذا الاختبار خاص بالطلاب المسجلين لدى المدير فقط. يرجى إدخال اسم المستخدم وكلمة المرور المسجلة لك.');
          return;
        }
      }

      const qs: SelfQuizQuestion[] = Array.isArray(selectedQuiz.questions) ? selectedQuiz.questions : [];
      setActiveQuestions(qs);
      setCurrentIdx(0);
      setAnswersMap({});
      setMatchingSelections({});
      setSubmitError(null);
      setStage('running');
    } catch {
      setEntryError('تعذر بدء الاختبار، يرجى المحاولة مرة أخرى.');
    } finally {
      setIsVerifying(false);
    }
  };

  const handleMatchingSelect = (questionId: string, rowIndex: number, rightValue: string) => {
    setMatchingSelections((prev) => {
      const nextRow = { ...(prev[questionId] || {}), [rowIndex]: rightValue };
      const nextAll = { ...prev, [questionId]: nextRow };
      setAnswersMap((prevAns) => ({
        ...prevAns,
        [questionId]: JSON.stringify(nextRow),
      }));
      return nextAll;
    });
  };

  const handleSubmitQuiz = async () => {
    if (!selectedQuiz || isSubmitting) return;
    setSubmitError(null);
    setIsSubmitting(true);
    try {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (currentUser.role === 'manager' && config.managerSchoolCode) {
        headers['x-manager-code'] = encodeURIComponent(
          String(config.managerSchoolCode).trim().replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
        );
      }

      let resolvedAttempt: SelfQuizAttempt | null = null;
      const res = await fetch(`/api/quizzes/${encodeURIComponent(selectedQuiz.id)}/submit`, {
        method: 'POST',
        headers,
        cache: 'no-store',
        body: JSON.stringify({
          studentFullName: studentFullName.trim(),
          studentId: isAlreadyRegisteredStudent ? currentUser.student?.id : undefined,
          username: authUsername.trim(),
          password: authPassword.trim(),
          answers: answersMap,
        }),
      }).catch(() => null);

      if (res && res.ok) {
        const data = await res.json().catch(() => null);
        if (data?.attempt) resolvedAttempt = data.attempt;
      }

      if (!resolvedAttempt) {
        // Grade cleanly using authoritative Firestore quiz questions and persist attempt to Firestore
        let gradingQuiz = selectedQuiz;
        if (!gradingQuiz.questions.some((q) => Boolean(q.correctAnswer))) {
          const allCloud = await firestoreSync.fetchSelfQuizzes().catch(() => []);
          const found = allCloud.find((qz) => qz.id === selectedQuiz.id);
          if (found) gradingQuiz = found;
        }

        const qs = gradingQuiz.questions || activeQuestions;
        let score = 0;
        let totalPoints = 0;
        let correctCount = 0;
        const details: SelfQuizAttempt['answers'] = [];

        for (const q of qs) {
          const pts = typeof q.points === 'number' && q.points > 0 ? q.points : 1;
          totalPoints += pts;
          const userAns = String(answersMap[q.id] || '').trim();
          const graded = gradeArenaQuestionLocally(q, userAns);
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

        const now = new Date();
        resolvedAttempt = {
          id: `qat_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
          quizId: gradingQuiz.id,
          quizTitle: gradingQuiz.title,
          subject: gradingQuiz.subject,
          grade: gradingQuiz.grade,
          studentFullName: studentFullName.trim(),
          studentId: isAlreadyRegisteredStudent ? currentUser.student?.id : undefined,
          studentUsername: isAlreadyRegisteredStudent ? currentUser.student?.username : authUsername.trim() || undefined,
          accessMode: gradingQuiz.accessMode === 'registered_only' ? 'registered_only' : 'public',
          score,
          totalPoints,
          correctCount,
          totalQuestions: qs.length,
          percentage: totalPoints > 0 ? Math.round((score / totalPoints) * 100) : 0,
          answers: details,
          submittedAt: now.toISOString(),
          submittedAtFormatted: now.toLocaleString('ar-SA', { dateStyle: 'short', timeStyle: 'short' }),
        };
      }

      await firestoreSync.saveSelfQuizAttempt(resolvedAttempt).catch(() => {});
      setAttemptResult(resolvedAttempt);
      setStage('result');
    } catch {
      setSubmitError('تعذر حفظ نتيجة الاختبار، يرجى إعادة المحاولة.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const answeredCount = useMemo(
    () => activeQuestions.filter((q) => Boolean((answersMap[q.id] || '').trim())).length,
    [activeQuestions, answersMap]
  );

  const getGradeVerdict = (pct: number) => {
    if (pct >= 90) return { label: 'ممتاز', tone: 'text-emerald-800 bg-emerald-50 border-emerald-200' };
    if (pct >= 80) return { label: 'جيد جداً', tone: 'text-teal-800 bg-teal-50 border-teal-200' };
    if (pct >= 65) return { label: 'جيد', tone: 'text-sky-800 bg-sky-50 border-sky-200' };
    if (pct >= 50) return { label: 'ناجح', tone: 'text-amber-800 bg-amber-50 border-amber-200' };
    return { label: 'يحتاج إلى مراجعة', tone: 'text-rose-800 bg-rose-50 border-rose-200' };
  };

  return (
    <div className="space-y-5" dir="rtl">
      {/* Top Bar */}
      <div className="bg-white p-4 sm:p-5 rounded-2xl border border-slate-200 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={() => {
              if (stage === 'running') {
                setStage('entry');
              } else if (stage === 'entry' || stage === 'result') {
                setStage('quiz_list');
              } else if (stage === 'quiz_list') {
                setStage('subjects');
                setChosenSubject(null);
              } else {
                onExit();
              }
            }}
            className="px-3 py-2 bg-slate-100 hover:bg-emerald-50 text-slate-800 hover:text-emerald-900 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-colors shrink-0 cursor-pointer min-h-[40px]"
          >
            <ArrowRight className="w-4 h-4 shrink-0" />
            <span>{stage === 'subjects' ? 'العودة للمواد' : 'رجوع'}</span>
          </button>

          <div className="min-w-0">
            <h2 className="text-base sm:text-lg font-black text-slate-900 truncate">
              اختبر نفسك
            </h2>
            <div className="flex items-center gap-2 text-xs text-slate-500">
              <span>{selectedGrade}</span>
              {chosenSubject && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-bold text-emerald-800">{chosenSubject}</span>
                </>
              )}
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={onExit}
          className="px-4 py-2 text-xs font-bold text-slate-700 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-xl transition-colors cursor-pointer shrink-0 min-h-[40px]"
        >
          الخروج لقائمة المواد
        </button>
      </div>

      {/* STAGE 1: CHOOSE SUBJECT */}
      {stage === 'subjects' && (
        <div className="space-y-4">
          <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-black text-slate-900">
                اختر المادة التي ترغب في اختبار نفسك بها
              </h3>
              <p className="text-xs text-slate-600 mt-1">
                ابدأ الاختبار في نفس الصفحة وسجّل اسمك الكامل لتظهر لك نتيجتك الفورية.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setChosenSubject('الكل');
                setStage('quiz_list');
              }}
              className="px-4 py-2.5 bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-black rounded-xl transition-colors shrink-0 cursor-pointer min-h-[40px]"
            >
              عرض جميع الاختبارات المتاحة ({visibleQuizzes.length})
            </button>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
            {SCHOOL_SUBJECTS.map((subj) => {
              const count = subjectCounts.get(subj) || 0;
              return (
                <button
                  key={subj}
                  type="button"
                  onClick={() => {
                    setChosenSubject(subj);
                    setStage('quiz_list');
                  }}
                  className="bg-white p-4 sm:p-5 rounded-2xl border border-slate-200 hover:border-emerald-600 text-right transition-all shadow-2xs hover:shadow-sm flex flex-col justify-between gap-3 cursor-pointer group min-h-[116px]"
                >
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
                      <BookOpen className="w-4 h-4 text-emerald-700 shrink-0" />
                      <span className="tabular-nums font-bold text-slate-700">
                        {count} اختبار
                      </span>
                    </div>
                    <div className="text-sm sm:text-base font-black text-slate-900 group-hover:text-emerald-800 transition-colors">
                      {subj}
                    </div>
                  </div>
                  <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-xs font-bold text-emerald-800">
                    <span>دخول اختبارات المادة</span>
                    <ArrowLeft className="w-3.5 h-3.5 group-hover:-translate-x-1 transition-transform" />
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* STAGE 2: QUIZ LIST FOR CHOSEN SUBJECT */}
      {stage === 'quiz_list' && (
        <div className="space-y-4">
          {subjectQuizzes.length === 0 ? (
            <div className="bg-white p-8 sm:p-12 rounded-2xl border border-slate-200 text-center space-y-3">
              <div className="w-12 h-12 rounded-2xl bg-slate-100 text-slate-500 flex items-center justify-center mx-auto">
                <ClipboardCheck className="w-6 h-6" />
              </div>
              <h3 className="text-base font-black text-slate-900">
                لا توجد اختبارات مضافة حالياً لمادة {chosenSubject === 'الكل' ? selectedGrade : chosenSubject}
              </h3>
              <p className="text-xs text-slate-500 max-w-md mx-auto">
                عند قيام مدير المدرسة بإضافة اختبار لهذه المادة سيظهر هنا مباشرة لتتمكن من حله ومعرفة نتيجتك.
              </p>
              <button
                type="button"
                onClick={() => {
                  setStage('subjects');
                  setChosenSubject(null);
                }}
                className="px-5 py-2.5 bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-black rounded-xl transition-colors cursor-pointer min-h-[40px]"
              >
                اختيار مادة أخرى
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {subjectQuizzes.map((quiz) => (
                <div
                  key={quiz.id}
                  className="bg-white p-5 rounded-2xl border border-slate-200 hover:border-emerald-500 shadow-2xs hover:shadow-sm transition-all flex flex-col justify-between gap-4"
                >
                  <div className="space-y-2">
                    <div className="flex items-center gap-2 text-xs text-slate-500">
                      <span className="font-bold text-emerald-800">{quiz.subject}</span>
                      <span aria-hidden="true">·</span>
                      <span className="tabular-nums">{quiz.questions.length} سؤال</span>
                      <span aria-hidden="true">·</span>
                      <span className={quiz.accessMode === 'registered_only' ? 'font-bold text-amber-800' : 'text-slate-600'}>
                        {quiz.accessMode === 'registered_only' ? 'للطلاب المسجلين' : 'متاح للعامة'}
                      </span>
                    </div>

                    <h3 className="text-base font-black text-slate-900 leading-snug">
                      {quiz.title}
                    </h3>

                    <div className="text-xs text-slate-500">
                      الصف: <span className="font-semibold text-slate-700">{quiz.grade}</span>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => handleOpenQuizEntry(quiz)}
                    className="w-full py-2.5 px-4 bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-black rounded-xl flex items-center justify-center gap-2 transition-colors cursor-pointer min-h-[44px]"
                  >
                    <Play className="w-4 h-4" />
                    <span>بدء الاختبار</span>
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* STAGE 3: FULL NAME & ACCESS CHECK BEFORE STARTING */}
      {stage === 'entry' && selectedQuiz && (
        <div className="bg-white p-6 sm:p-8 rounded-2xl border border-slate-200 shadow-xs max-w-xl mx-auto space-y-5">
          <div className="space-y-1.5 border-b border-slate-100 pb-4">
            <div className="flex items-center gap-2 text-xs text-slate-500">
              <span className="font-bold text-emerald-800">{selectedQuiz.subject}</span>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">{selectedQuiz.questions.length} سؤال</span>
              <span aria-hidden="true">·</span>
              <span>
                {selectedQuiz.accessMode === 'registered_only' ? 'خاص بالطلاب المسجلين' : 'متاح للعامة'}
              </span>
            </div>
            <h3 className="text-lg font-black text-slate-900">{selectedQuiz.title}</h3>
          </div>

          {entryError && (
            <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-800 flex items-start gap-2">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
              <span className="font-semibold leading-relaxed">{entryError}</span>
            </div>
          )}

          <form onSubmit={handleStartQuiz} className="space-y-4">
            <div>
              <label className="block text-xs font-black text-slate-800 mb-1.5">
                اسم الطالب الكامل <span className="text-rose-600">*</span>
              </label>
              <input
                type="text"
                required
                value={studentFullName}
                onChange={(e) => setStudentFullName(e.target.value)}
                placeholder="اكتب اسمك الثلاثي الكامل ليظهر في النتيجة"
                className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-semibold focus:bg-white focus:border-emerald-600 outline-none min-h-[44px]"
              />
            </div>

            {selectedQuiz.accessMode === 'registered_only' &&
              !isAlreadyRegisteredStudent &&
              currentUser.role !== 'manager' && (
                <div className="p-4 rounded-xl bg-amber-50/70 border border-amber-200 space-y-3">
                  <div className="flex items-center gap-2 text-xs font-black text-amber-950">
                    <Lock className="w-4 h-4 text-amber-700 shrink-0" />
                    <span>اختبار خاص بالطلاب المسجلين لدى المدير</span>
                  </div>
                  <p className="text-xs text-amber-900 leading-relaxed">
                    أدخل اسم المستخدم وكلمة المرور المسجلة لك من إدارة المدرسة للتحقق والدخول للاختبار:
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">
                        اسم المستخدم
                      </label>
                      <input
                        type="text"
                        required
                        value={authUsername}
                        onChange={(e) => setAuthUsername(e.target.value)}
                        placeholder="اسم المستخدم"
                        className="w-full px-3 py-2 bg-white border border-amber-200 rounded-xl text-xs font-semibold min-h-[40px]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">
                        كلمة المرور
                      </label>
                      <input
                        type="password"
                        required
                        value={authPassword}
                        onChange={(e) => setAuthPassword(e.target.value)}
                        placeholder="كلمة المرور"
                        className="w-full px-3 py-2 bg-white border border-amber-200 rounded-xl text-xs font-semibold min-h-[40px]"
                      />
                    </div>
                  </div>
                </div>
              )}

            {selectedQuiz.accessMode === 'registered_only' && isAlreadyRegisteredStudent && (
              <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-bold text-emerald-900 flex items-center gap-2">
                <UserCheck className="w-4 h-4 text-emerald-700 shrink-0" />
                <span>تم التحقق من حسابك المسجل: {currentUser.student?.fullName}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={isVerifying}
              className="w-full py-3 px-4 bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 text-white text-sm font-black rounded-xl shadow-xs flex items-center justify-center gap-2 transition-colors cursor-pointer min-h-[44px]"
            >
              <Play className="w-4 h-4" />
              <span>{isVerifying ? 'جاري التحقق والتجهيز...' : 'ابدأ الاختبار الآن'}</span>
            </button>
          </form>
        </div>
      )}

      {/* STAGE 4: ACTIVE QUIZ RUNNER */}
      {stage === 'running' && selectedQuiz && activeQuestions.length > 0 && (
        <div className="space-y-4 max-w-3xl mx-auto">
          {/* Header & Progress */}
          <div className="bg-white p-4 sm:p-5 rounded-2xl border border-slate-200 shadow-xs space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm sm:text-base font-black text-slate-900">{selectedQuiz.title}</h3>
                <div className="text-xs text-slate-500">
                  الطالب: <span className="font-bold text-slate-800">{studentFullName}</span>
                </div>
              </div>
              <div className="text-xs font-black text-emerald-800 tabular-nums">
                تمت الإجابة: {answeredCount} / {activeQuestions.length}
              </div>
            </div>

            {/* Question Navigation Grid */}
            <div className="flex flex-wrap gap-1.5 pt-1">
              {activeQuestions.map((q, idx) => {
                const isDone = Boolean((answersMap[q.id] || '').trim());
                const isCurrent = idx === currentIdx;
                return (
                  <button
                    key={q.id}
                    type="button"
                    onClick={() => setCurrentIdx(idx)}
                    className={`w-9 h-9 rounded-lg text-xs font-black tabular-nums transition-colors cursor-pointer border ${
                      isCurrent
                        ? 'bg-emerald-700 text-white border-emerald-700'
                        : isDone
                        ? 'bg-emerald-50 text-emerald-900 border-emerald-300'
                        : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    {idx + 1}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Current Question Card */}
          {(() => {
            const q = activeQuestions[currentIdx];
            const currentAnswer = answersMap[q.id] || '';
            const letters = ['أ', 'ب', 'ج', 'د', 'هـ', 'و'];

            return (
              <div className="bg-white p-5 sm:p-7 rounded-2xl border border-slate-200 shadow-xs space-y-5">
                <div className="flex items-center justify-between gap-2 text-xs text-slate-500 border-b border-slate-100 pb-3">
                  <span className="font-black text-emerald-800 tabular-nums">
                    السؤال {currentIdx + 1} من {activeQuestions.length}
                  </span>
                  <span>
                    {q.questionType === 'mcq'
                      ? 'اختيار من متعدد'
                      : q.questionType === 'true_false'
                      ? 'صح وخطأ'
                      : q.questionType === 'matching'
                      ? 'مزاوجة وتوصيل'
                      : q.questionType === 'word_bank'
                      ? 'اختيار من القائمة'
                      : q.questionType === 'fill_blank'
                      ? 'أكمل الفراغ'
                      : 'سؤال كتابي'}
                  </span>
                </div>

                <h4 className="text-base sm:text-lg font-black text-slate-900 leading-relaxed whitespace-pre-line">
                  {q.prompt}
                </h4>

                {/* MCQ & Word Bank */}
                {(q.questionType === 'mcq' || q.questionType === 'word_bank') &&
                  Array.isArray(q.options) &&
                  q.options.length > 0 && (
                    <div className="space-y-2.5">
                      {q.options.map((opt, oi) => {
                        const selected = currentAnswer === opt;
                        return (
                          <button
                            key={oi}
                            type="button"
                            onClick={() => setAnswersMap((prev) => ({ ...prev, [q.id]: opt }))}
                            className={`w-full p-3.5 sm:p-4 rounded-xl border text-right text-sm font-bold flex items-center gap-3 transition-all cursor-pointer min-h-[48px] ${
                              selected
                                ? 'bg-emerald-50 border-emerald-600 text-emerald-950 ring-1 ring-emerald-600'
                                : 'bg-slate-50/70 hover:bg-slate-100 border-slate-200 text-slate-800'
                            }`}
                          >
                            <span
                              className={`w-7 h-7 rounded-lg flex items-center justify-center text-xs font-black shrink-0 ${
                                selected
                                  ? 'bg-emerald-700 text-white'
                                  : 'bg-white text-slate-700 border border-slate-200'
                              }`}
                            >
                              {letters[oi] || oi + 1}
                            </span>
                            <span className="flex-1 leading-relaxed">{opt}</span>
                          </button>
                        );
                      })}
                    </div>
                  )}

                {/* True / False */}
                {q.questionType === 'true_false' && (
                  <div className="grid grid-cols-2 gap-3">
                    {['صح', 'خطأ'].map((choice) => {
                      const selected = currentAnswer === choice;
                      return (
                        <button
                          key={choice}
                          type="button"
                          onClick={() => setAnswersMap((prev) => ({ ...prev, [q.id]: choice }))}
                          className={`p-4 rounded-xl border text-sm font-black flex items-center justify-center gap-2 transition-all cursor-pointer min-h-[52px] ${
                            selected
                              ? 'bg-emerald-700 text-white border-emerald-700 shadow-xs'
                              : 'bg-slate-50 hover:bg-slate-100 text-slate-800 border-slate-200'
                          }`}
                        >
                          {choice === 'صح' ? <CheckCircle2 className="w-4 h-4" /> : <XCircle className="w-4 h-4" />}
                          <span>{choice}</span>
                        </button>
                      );
                    })}
                  </div>
                )}

                {/* Matching */}
                {q.questionType === 'matching' &&
                  Array.isArray(q.options) &&
                  Array.isArray(q.matchingRight) &&
                  q.options.length > 0 &&
                  q.matchingRight.length > 0 && (
                    <div className="space-y-2.5">
                      {q.options.map((leftText, rowIdx) => (
                        <div
                          key={rowIdx}
                          className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                        >
                          <div className="text-xs sm:text-sm font-bold text-slate-900">
                            {rowIdx + 1}. {leftText}
                          </div>
                          <select
                            value={(matchingSelections[q.id] || {})[rowIdx] || ''}
                            onChange={(e) => handleMatchingSelect(q.id, rowIdx, e.target.value)}
                            className="px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs font-bold text-slate-800 min-h-[40px] sm:w-64"
                          >
                            <option value="">اختر الإجابة المقابلة...</option>
                            {q.matchingRight!.map((rightOpt, ri) => (
                              <option key={ri} value={rightOpt}>
                                {rightOpt}
                              </option>
                            ))}
                          </select>
                        </div>
                      ))}
                    </div>
                  )}

                {/* Fill blank / Ordering / Essay / Fallback */}
                {(q.questionType === 'fill_blank' ||
                  q.questionType === 'ordering' ||
                  q.questionType === 'essay' ||
                  (q.questionType === 'matching' && (!q.options?.length || !q.matchingRight?.length)) ||
                  ((q.questionType === 'mcq' || q.questionType === 'word_bank') && !q.options?.length)) && (
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1.5">
                      اكتب إجابتك هنا:
                    </label>
                    <textarea
                      rows={q.questionType === 'essay' ? 3 : 2}
                      value={currentAnswer}
                      onChange={(e) => setAnswersMap((prev) => ({ ...prev, [q.id]: e.target.value }))}
                      placeholder="اكتب الإجابة..."
                      className="w-full p-3.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-semibold focus:bg-white focus:border-emerald-600 outline-none"
                    />
                  </div>
                )}

                {submitError && (
                  <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-800 font-bold">
                    {submitError}
                  </div>
                )}

                {/* Bottom Navigation */}
                <div className="pt-4 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
                  <button
                    type="button"
                    disabled={currentIdx === 0}
                    onClick={() => setCurrentIdx((i) => Math.max(0, i - 1))}
                    className="px-4 py-2.5 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 disabled:opacity-40 text-xs font-bold text-slate-800 flex items-center gap-1.5 cursor-pointer min-h-[42px]"
                  >
                    <ArrowRight className="w-4 h-4" />
                    <span>السؤال السابق</span>
                  </button>

                  <div className="flex items-center gap-2">
                    {currentIdx < activeQuestions.length - 1 ? (
                      <button
                        type="button"
                        onClick={() => setCurrentIdx((i) => Math.min(activeQuestions.length - 1, i + 1))}
                        className="px-5 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-black flex items-center gap-1.5 cursor-pointer min-h-[42px]"
                      >
                        <span>السؤال التالي</span>
                        <ArrowLeft className="w-4 h-4" />
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={isSubmitting}
                        onClick={handleSubmitQuiz}
                        className="px-6 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 text-white text-xs font-black flex items-center gap-2 shadow-xs cursor-pointer min-h-[44px]"
                      >
                        <CheckCircle2 className="w-4 h-4" />
                        <span>{isSubmitting ? 'جاري التصحيح وحفظ النتيجة...' : 'اعتماد وإظهار النتيجة'}</span>
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })()}
        </div>
      )}

      {/* STAGE 5: RESULT SCREEN */}
      {stage === 'result' && attemptResult && (
        <div className="space-y-5 max-w-3xl mx-auto">
          {(() => {
            const verdict = getGradeVerdict(attemptResult.percentage);
            return (
              <div className="bg-white p-6 sm:p-8 rounded-2xl border border-slate-200 shadow-xs text-center space-y-4">
                <div className="w-14 h-14 rounded-2xl bg-emerald-50 text-emerald-700 border border-emerald-200 flex items-center justify-center mx-auto">
                  <Award className="w-8 h-8" />
                </div>

                <div className="space-y-1">
                  <div className="text-xs text-slate-500">
                    <span>{attemptResult.subject}</span>
                    <span className="mx-1.5">·</span>
                    <span>{attemptResult.quizTitle}</span>
                  </div>
                  <h3 className="text-xl sm:text-2xl font-black text-slate-900">
                    نتيجة الطالب: {attemptResult.studentFullName}
                  </h3>
                </div>

                <div className="grid grid-cols-3 gap-3 max-w-md mx-auto pt-2">
                  <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
                    <div className="text-[11px] text-slate-500 font-bold">الدرجة</div>
                    <div className="text-lg sm:text-xl font-black text-slate-900 tabular-nums mt-0.5">
                      {attemptResult.score} / {attemptResult.totalPoints}
                    </div>
                  </div>
                  <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
                    <div className="text-[11px] text-slate-500 font-bold">الإجابات الصحيحة</div>
                    <div className="text-lg sm:text-xl font-black text-emerald-800 tabular-nums mt-0.5">
                      {attemptResult.correctCount} / {attemptResult.totalQuestions}
                    </div>
                  </div>
                  <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
                    <div className="text-[11px] text-slate-500 font-bold">النسبة</div>
                    <div className="text-lg sm:text-xl font-black text-slate-900 tabular-nums mt-0.5">
                      {attemptResult.percentage}%
                    </div>
                  </div>
                </div>

                <div className={`inline-block px-4 py-1.5 rounded-xl border text-xs font-black ${verdict.tone}`}>
                  التقدير: {verdict.label}
                </div>

                <div className="flex flex-wrap items-center justify-center gap-2.5 pt-2">
                  <button
                    type="button"
                    onClick={() => {
                      setStage('subjects');
                      setChosenSubject(null);
                      setSelectedQuiz(null);
                      setAttemptResult(null);
                    }}
                    className="px-5 py-2.5 bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-black rounded-xl flex items-center gap-1.5 cursor-pointer min-h-[42px]"
                  >
                    <RotateCcw className="w-4 h-4" />
                    <span>اختبار مادة أخرى</span>
                  </button>
                  <button
                    type="button"
                    onClick={onExit}
                    className="px-5 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold rounded-xl cursor-pointer min-h-[42px]"
                  >
                    العودة لقائمة المواد
                  </button>
                </div>
              </div>
            );
          })()}

          {/* Detailed Question Breakdown */}
          <div className="bg-white p-5 sm:p-6 rounded-2xl border border-slate-200 shadow-xs space-y-3">
            <h4 className="text-sm font-black text-slate-900 border-b border-slate-100 pb-2.5">
              مراجعة الإجابات
            </h4>
            <div className="space-y-3">
              {attemptResult.answers.map((ans, idx) => (
                <div
                  key={ans.questionId}
                  className={`p-3.5 rounded-xl border space-y-1.5 ${
                    ans.isCorrect ? 'bg-emerald-50/50 border-emerald-200' : 'bg-rose-50/50 border-rose-200'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="text-xs sm:text-sm font-black text-slate-900">
                      <span className="tabular-nums">{idx + 1}.</span> {ans.prompt}
                    </div>
                    <span
                      className={`inline-flex items-center gap-1 text-xs font-black shrink-0 ${
                        ans.isCorrect ? 'text-emerald-800' : 'text-rose-800'
                      }`}
                    >
                      {ans.isCorrect ? (
                        <>
                          <CheckCircle2 className="w-4 h-4" />
                          <span>صحيحة</span>
                        </>
                      ) : (
                        <>
                          <XCircle className="w-4 h-4" />
                          <span>خاطئة</span>
                        </>
                      )}
                    </span>
                  </div>
                  <div className="text-xs text-slate-700">
                    إجابتك: <span className="font-bold text-slate-900">{ans.userAnswer}</span>
                  </div>
                  {!ans.isCorrect && (
                    <div className="text-xs text-emerald-900">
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
  );
};
