export type NavTab = 'dashboard' | 'exam' | 'scripts' | 'grammar' | 'settings'

export type OpicGrade =
  | 'NL'
  | 'NM'
  | 'NH'
  | 'IL'
  | 'IM1'
  | 'IM2'
  | 'IM3'
  | 'IH'
  | 'AL'

export type TargetGrade = 'IM2' | 'IM3' | 'IH' | 'AL'

export type GrammarCategory =
  | 'tense'
  | 'articles'
  | 'prepositions'
  | 'countable'
  | 'singular_plural'

export interface GrammarCategoryMeta {
  id: GrammarCategory
  labelKo: string
  labelEn: string
  shortKo: string
  color: string
  bgClass: string
  textClass: string
  borderClass: string
  badgeClass: string
  description: string
}

export const GRAMMAR_CATEGORIES: Record<GrammarCategory, GrammarCategoryMeta> = {
  tense: {
    id: 'tense',
    labelKo: '시제',
    labelEn: 'Tense',
    shortKo: '시제',
    color: '#2563EB',
    bgClass: 'bg-blue-50',
    textClass: 'text-blue-700',
    borderClass: 'border-blue-200',
    badgeClass: 'bg-blue-100 text-blue-800 border-blue-200',
    description: '과거 경험 서술 시 과거시제 유지, 현재완료·과거진행·used to 구분',
  },
  articles: {
    id: 'articles',
    labelKo: '관사',
    labelEn: 'Articles (a/an/the/Ø)',
    shortKo: '관사',
    color: '#7C3AED',
    bgClass: 'bg-violet-50',
    textClass: 'text-violet-700',
    borderClass: 'border-violet-200',
    badgeClass: 'bg-violet-100 text-violet-800 border-violet-200',
    description: 'a/an/the/무관사 선택, 첫 언급 vs 특정 대상, 관용 표현 관사',
  },
  prepositions: {
    id: 'prepositions',
    labelKo: '전치사',
    labelEn: 'Prepositions',
    shortKo: '전치사',
    color: '#059669',
    bgClass: 'bg-emerald-50',
    textClass: 'text-emerald-700',
    borderClass: 'border-emerald-200',
    badgeClass: 'bg-emerald-100 text-emerald-800 border-emerald-200',
    description: '시간·장소 전치사(in/on/at), 동사+전치사 연어(listen to, arrive at), 타동사 함정',
  },
  countable: {
    id: 'countable',
    labelKo: '가산/불가산명사',
    labelEn: 'Countable / Uncountable',
    shortKo: '가산·불가산',
    color: '#D97706',
    bgClass: 'bg-amber-50',
    textClass: 'text-amber-700',
    borderClass: 'border-amber-200',
    badgeClass: 'bg-amber-100 text-amber-800 border-amber-200',
    description: 'information, advice, equipment, furniture 등 한국인이 자주 틀리는 불가산명사',
  },
  singular_plural: {
    id: 'singular_plural',
    labelKo: '단수/복수',
    labelEn: 'Singular / Plural',
    shortKo: '단수·복수',
    color: '#E11D48',
    bgClass: 'bg-rose-50',
    textClass: 'text-rose-700',
    borderClass: 'border-rose-200',
    badgeClass: 'bg-rose-100 text-rose-800 border-rose-200',
    description: '일반적 선호의 복수형, one of the + 복수명사, 주어-동사 수 일치',
  },
}

export const GRAMMAR_CATEGORY_LIST: GrammarCategory[] = [
  'tense',
  'articles',
  'prepositions',
  'countable',
  'singular_plural',
]

export type SttEngineMode = 'openrouter' | 'browser'

export interface AppSettings {
  openRouterApiKey: string
  llmModel: string
  sttModel: string
  sttEngine: SttEngineMode
  ttsVoiceName: string
  ttsRate: number
  ttsPitch: number
  ttsVolume: number
  targetGrade: TargetGrade
  candidateName: string
}

export interface OpenRouterModelInfo {
  id: string
  name: string
  created?: number
  context_length?: number
  pricing?: {
    prompt?: string
    completion?: string
  }
  architecture?: {
    input_modalities?: string[]
    output_modalities?: string[]
    modality?: string
  }
  sttApi?: 'chat' | 'transcription'
}

// ===== Background Survey & Exam Types =====

export interface BackgroundSurveyData {
  occupation: string
  isStudent: string
  residence: string
  leisure: string[]
  hobbies: string[]
  sports: string[]
  travel: string[]
}

export type ExamQuestionType =
  | 'intro'
  | 'description'
  | 'routine'
  | 'past_experience'
  | 'comparison'
  | 'roleplay_ask'
  | 'roleplay_solve'
  | 'roleplay_experience'
  | 'issue_opinion'

export interface ExamQuestion {
  id: string
  number: number
  topicId: string
  topicLabelKo: string
  topicLabelEn: string
  isUnexpected: boolean
  comboGroup: number
  questionType: ExamQuestionType
  promptText: string
  promptKoHint?: string
  difficulty: number // 1-6
}

export interface RecordedAnswer {
  questionId: string
  questionNumber: number
  audioBlobId?: string // key in IndexedDB
  durationSec: number
  replayUsed: boolean
  transcript: string
  wordCount: number
  wpm: number
  sttError?: string
}

export interface GrammarErrorItem {
  category: GrammarCategory
  original: string
  corrected: string
  explanationKo: string
  ruleTag?: string
}

export interface QuestionEvaluation {
  questionNumber: number
  questionId: string
  topicLabelKo: string
  questionType: ExamQuestionType
  promptText: string
  transcript: string
  durationSec: number
  wordCount: number
  wpm: number
  audioBlobId?: string
  score: number // 0-100
  taskFulfillment: string
  strengthsKo: string[]
  grammarErrors: GrammarErrorItem[]
  vocabularyFeedbackKo: string
  upgradedAnswer: string
  upgradedAnswerKo?: string
}

export interface ExamRubricScores {
  globalTasks: number // 0-100 (기능/과제 수행)
  textType: number // 0-100 (발화량/문단 구성력)
  grammarAccuracy: number // 0-100 (문법 정확도)
  vocabulary: number // 0-100 (어휘/표현 다양성)
  fluency: number // 0-100 (유창성/전달력)
}

export interface WeaknessInsight {
  title: string
  category?: GrammarCategory
  severity: 'high' | 'medium' | 'low'
  evidenceKo: string
  actionPlanKo: string
  recommendedFeature: 'grammar' | 'script'
  recommendedTopic?: string
}

export interface MockExamSession {
  id: string
  createdAt: string
  mode: 'full' | 'mini'
  initialLevel: number // 1-6
  adjustedLevel?: number // 1-6 after Q7
  midTestAdjustment?: 'easier' | 'similar' | 'harder'
  survey: BackgroundSurveyData
  questions: ExamQuestion[]
  answers: RecordedAnswer[]
  status: 'completed' | 'graded'
  predictedGrade?: OpicGrade
  gradeConfidence?: string
  overallScore?: number // 0-100
  rubricScores?: ExamRubricScores
  grammarCounts?: Record<GrammarCategory, number>
  executiveSummaryKo?: string
  weaknesses?: WeaknessInsight[]
  questionEvaluations?: QuestionEvaluation[]
  totalDurationSec: number
}

// ===== Script Generator Types =====

export interface ScriptGrammarCheckpoint {
  phrase: string
  category: GrammarCategory
  explanationKo: string
}

export interface ScriptKeyExpression {
  expression: string
  meaningKo: string
  usageTipKo: string
}

export interface ScriptSentencePair {
  en: string
  ko: string
  section: 'opening' | 'body' | 'closing'
}

export interface OpicScript {
  id: string
  createdAt: string
  updatedAt: string
  topicLabelKo: string
  topicLabelEn: string
  questionType: ExamQuestionType
  questionPrompt: string
  targetGrade: TargetGrade
  personalMemo: string
  title: string
  fullTextEn: string
  sentences: ScriptSentencePair[]
  keyExpressions: ScriptKeyExpression[]
  grammarCheckpoints: ScriptGrammarCheckpoint[]
  estimatedDurationSec: number
  practiceCount: number
  lastShadowScore?: number
}

// ===== Grammar Focus Trainer Types =====

export type GrammarDrillMode = 'spoken_translate' | 'error_repair' | 'quick_quiz' | 'my_mistakes'

export interface GrammarDrillItem {
  id: string
  category: GrammarCategory
  subRuleKo: string
  difficulty: 'IM' | 'IH' | 'AL'
  opicContextKo: string
  // For quick_quiz:
  quizPromptEn: string // sentence with ___
  quizOptions: string[]
  correctOptionIndex: number
  // For spoken_translate:
  koreanPrompt: string
  targetAnswerEn: string
  acceptableVariants?: string[]
  // For error_repair:
  brokenSentenceEn: string
  repairedSentenceEn: string
  errorHighlight: string
  // Explanation:
  explanationKo: string
  keyTipKo: string
  fromExamId?: string
}

export interface GrammarEvaluationResult {
  isCorrect: boolean
  score: number // 0-100
  userAnswer: string
  targetHit: boolean // whether the target grammar point specifically was correct
  correctedEn: string
  feedbackKo: string
  detectedErrors: GrammarErrorItem[]
}

export interface GrammarCategoryStats {
  attempts: number
  correct: number
  streak: number
  bestStreak: number
  lastPracticedAt?: string
}

export type GrammarProgressMap = Record<GrammarCategory, GrammarCategoryStats>
