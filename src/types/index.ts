export interface Student {
  id: string;
  fullName: string;
  username: string;
  password: string;
  grade: string;
  registeredAt: string;
  notes?: string;
  lastSeenTimestamp?: number;
  lastSeenFormatted?: string;
}

export interface SummaryItem {
  id: string;
  title: string;
  grade: string; // e.g. "ثاني متوسط"
  subject: string; // e.g. "العلوم", "الرياضيات", "لغتي الخالدة", "الدراسات الإسلامية", "الاجتماعيات", "اللغة الإنجليزية", "المهارات الرقمية"
  category: string; // "ملخصات", "أوراق عمل", "الكتب الدراسية", "الشروحات"
  summaryText: string;
  attachmentUrl?: string;
  attachmentData?: string; // Persistent base64 data to guarantee image/file never disappears across container restarts
  cloudFileId?: string; // Cross-device Firestore chunked file identifier
  attachmentType?: 'image' | 'pdf' | 'document' | 'text' | 'video' | 'none';
  attachmentName?: string;
  dateAdded: string;
  isImportant?: boolean;
  isExclusive?: boolean;
  requiresStudentInfo?: boolean; // هل يحتاج كتابة بيانات الطالب قبل التنزيل
}

export interface StudentDownloadInfo {
  studentName: string;
  schoolName: string;
  teacherName: string;
}

export interface StudentActivityLog {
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

export interface StudentSuspension {
  studentId: string;
  studentName: string;
  kickedAt: number;
  durationMinutes: number; // 0 = permanent until manager unlocks
  expiresAt: number; // 0 = permanent until manager unlocks
  reason?: string;
  kickedBy?: string;
}

export interface StudentLiveSession {
  studentId: string;
  studentName: string;
  grade?: string;
  currentSection?: string;
  currentSubject?: string;
  currentAction?: string;
  deviceType?: string;
  lastSeen: number;
  cameraCode?: string;
  isSuspended?: boolean;
  suspensionExpiresAt?: number;
  suspensionReason?: string;
  snapshotTheme?: 'home' | 'portal' | 'summary' | 'game' | 'login' | 'download' | 'materials';
  lastSeenFormatted?: string;
  activityCount?: number;
  recentActivities?: StudentActivityLog[];
}

export interface SchoolConfig {
  platformTitle: string;
  schoolName: string;
  authorName: string;
  studentSchoolCode: string;
  managerSchoolCode: string;
  yearGregorian: string;
  yearHijri: string;
  studentLoginMode?: 'code_only' | 'full_credentials';
  isManagerConfigured?: boolean;
  lastUpdatedTimestamp?: number;
  customShareUrl?: string;
  customLogoUrl?: string;
  customBannerUrl?: string;
  customBannerTitle?: string;
  customBannerSubtitle?: string;
  isGamesTabEnabled?: boolean;
  gameDefaultWeather?: 'clear' | 'night' | 'rain' | 'dust';
  gameDefaultTime?: 'day' | 'night';
  isAppBackgroundEnabled?: boolean;
  appBackgroundUrl?: string;
  appBackgroundOpacity?: number;
  appBackgroundBlur?: number;
  appBackgroundTheme?: 'books_study' | 'classic_library' | 'calm_study' | 'custom';
  madrasatiUrl?: string;
  isFilePreviewEnabled?: boolean;
  isLatestSpotlightEnabled?: boolean;
  isHomeNavButtonsEnabled?: boolean;
  defaultGrade?: string; // 'سادس ابتدائي' | 'أول متوسط' | 'ثاني متوسط' | 'ثالث متوسط'
  requireStudentInfoOnDownload?: boolean; // كتابة اسم الطالب والمدرسة والمعلم قبل تنزيل الملف
  downloadStampPlacement?: 'header' | 'footer' | 'watermark' | 'both'; // مكان ظهور بيانات الطالب والمعلم في الملف
  defaultTeacherName?: string; // اسم المعلم الافتراضي للملفات
  isLiveMonitoringEnabled?: boolean; // تفعيل غرفة كاميرات المراقبة المدرسية
  isExplanationsEnabled?: boolean; // إظهار أو إخفاء خانة الشروحات للطلاب
}

export const AVAILABLE_GRADES = [
  'سادس ابتدائي',
  'أول متوسط',
  'ثاني متوسط',
  'ثالث متوسط',
] as const;

export type GradeType = typeof AVAILABLE_GRADES[number];

export interface GameViolation {
  id: string;
  type: string; // 'قطع إشارة' | 'تجاوز السرعة' | 'عدم ربط الحزام' | 'هروب من النقطة'
  pointsDeducted: number;
  time: string;
  location: string;
  plateNumber: string;
}

export type CarModelType = 'police_fj' | 'police_dodge' | 'bmw_i7' | 'lexus' | 'camry' | 'accent' | 'yaris' | 'sonata';

export interface CarColorOption {
  id: string;
  name: string;
  hex: string;
  cssBg: string;
}

export interface SuspectVehicle {
  id: string;
  model: string;
  color: string;
  plateNumber: string;
  driverName: string;
  nationalId: string;
  city: string;
  licenseStatus: 'سارية' | 'منتهية' | 'مطلوبة أمنياً';
  trunkItems: { name: string; isIllegal: boolean; count: number }[];
  status: 'pending' | 'cleared' | 'confiscated' | 'ticketed';
}

export type UserRole = 'guest' | 'student' | 'manager';

export interface CurrentUser {
  role: UserRole;
  student?: Student;
}

export type ExamQuestionType =
  | 'mcq'
  | 'true_false'
  | 'matching'
  | 'fill_blank'
  | 'essay'
  | 'ordering'
  | 'word_bank';

export interface ExamQuestion {
  id: string;
  questionType: ExamQuestionType;
  prompt: string;
  options?: string[];
  matchingRight?: string[];
  correctAnswer?: string;
  sourceNumber?: number;
}

export interface ExamQuestionBank {
  id: string;
  title: string;
  grade: string;
  subject: string;
  sourceFileName: string;
  createdAt: string;
  updatedAt: string;
  questions: ExamQuestion[];
  extractionComplete: boolean;
}

export const SCHOOL_SUBJECTS = [
  'العلوم',
  'الرياضيات',
  'لغتي الخالدة',
  'الاجتماعيات',
  'الدراسات الإسلامية',
  'اللغة الإنجليزية',
  'المهارات الرقمية',
  'المهارات الحياتية',
  'توجيه وإرشاد',
] as const;

export type SelfQuizAccessMode = 'public' | 'registered_only';

export interface SelfQuizQuestion {
  id: string;
  questionType: ExamQuestionType;
  prompt: string;
  options?: string[];
  matchingRight?: string[];
  correctAnswer?: string;
  points?: number;
}

export interface SelfQuiz {
  id: string;
  title: string;
  subject: string;
  grade: string;
  accessMode: SelfQuizAccessMode;
  isPublished: boolean;
  questions: SelfQuizQuestion[];
  createdAt: string;
  updatedAt: string;
}

export interface SelfQuizAttemptAnswerDetail {
  questionId: string;
  prompt: string;
  questionType: ExamQuestionType;
  userAnswer: string;
  correctAnswer: string;
  isCorrect: boolean;
  pointsEarned: number;
  pointsPossible: number;
}

export interface SelfQuizAttempt {
  id: string;
  quizId: string;
  quizTitle: string;
  subject: string;
  grade: string;
  studentFullName: string;
  studentId?: string;
  studentUsername?: string;
  accessMode: SelfQuizAccessMode;
  score: number;
  totalPoints: number;
  correctCount: number;
  totalQuestions: number;
  percentage: number;
  answers: SelfQuizAttemptAnswerDetail[];
  submittedAt: string;
  submittedAtFormatted: string;
}


