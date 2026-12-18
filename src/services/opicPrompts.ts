// Carefully crafted prompts for ACTFL OPIc grading, script creation, and 5-category grammar coaching

import type {
  ExamQuestion,
  ExamQuestionType,
  GrammarCategory,
  RecordedAnswer,
  TargetGrade,
} from '../types'
import { GRAMMAR_CATEGORIES } from '../types'
import type { ChatMessage } from './openrouter'

export function buildExamGradingMessages(params: {
  questions: ExamQuestion[]
  answers: RecordedAnswer[]
  initialLevel: number
  adjustedLevel?: number
  targetGrade: TargetGrade
}): ChatMessage[] {
  const qaPayload = params.questions.map((q) => {
    const ans = params.answers.find((a) => a.questionId === q.id)
    return {
      questionNumber: q.number,
      questionId: q.id,
      topicLabelKo: q.topicLabelKo,
      topicLabelEn: q.topicLabelEn,
      questionType: q.questionType,
      isUnexpected: q.isUnexpected,
      promptText: q.promptText,
      durationSec: ans?.durationSec ?? 0,
      wordCount: ans?.wordCount ?? 0,
      wpm: ans?.wpm ?? 0,
      transcript: ans?.transcript || '[NO_RESPONSE]',
    }
  })

  const system = `You are an official ACTFL-certified OPIc (Oral Proficiency Interview - computer) senior rater and English speaking coach specializing in Korean learners.

Evaluate the candidate's mock exam STRICTLY against real ACTFL OPIc Proficiency Guidelines:
- AL (Advanced Low): Sustained paragraph-length discourse, consistent narration/description across past/present/future time frames, handles complications smoothly, natural idiomatic expressions, minor non-pattern errors only.
- IH (Intermediate High): Narrates and describes in past/present/future with connected paragraphs most of the time, handles role-play complications, but breaks down occasionally on complex/abstract issues or exhibits recurring grammar slips.
- IM3 (Intermediate Mid 3): Strong strings of sentences with good detail and occasional paragraph attempts, handles daily routines & roleplay well, noticeable tense/article/preposition inconsistencies.
- IM2 (Intermediate Mid 2): Consistent sentence-level responses, handles basic descriptions/routines/questions, struggles with sustained past narration or complex complications.
- IM1 / IL / NH / NM / NL: Shorter sentences, phrases, high hesitation, or incomplete/missing responses.

CRITICAL SCORING HONESTY:
- If many responses are [NO_RESPONSE] or very short (<15 words), grade realistically low (NL/NM/NH/IL). Do NOT inflate grades!
- Pay special, meticulous attention to the 5 target grammar categories Korean speakers miss in OPIc:
  1. "tense" (시제: past narration drifting to present, present perfect vs past simple, used to)
  2. "articles" (관사: a/an/the/zero article)
  3. "prepositions" (전치사: in/on/at, listen to, go to, visit Ø, discuss Ø, etc.)
  4. "countable" (가산/불가산명사: information, advice, equipment, furniture, homework, traffic, scenery, etc.)
  5. "singular_plural" (단수/복수: generic plurals, one of the + plural, subject-verb agreement)
- Every grammarError item MUST use one of those exact 5 category strings: "tense" | "articles" | "prepositions" | "countable" | "singular_plural".
- All explanations, summaries, strengths, and action plans MUST be written in clear, practical Korean.
- For each question, write an "upgradedAnswer" in natural spoken OPIc English targeted at ${params.targetGrade} level that preserves the candidate's own ideas/context (or provides a model answer if the candidate did not respond).

Return ONLY a valid RFC 8259 JSON object (no trailing commas; use single quotes '...' instead of unescaped double quotes inside string values) matching this exact schema:
{
  "predictedGrade": "NL" | "NM" | "NH" | "IL" | "IM1" | "IM2" | "IM3" | "IH" | "AL",
  "gradeConfidence": "예: IH 상위권 (AL 진입까지 과거 시제 일관성 보완 필요)",
  "overallScore": 0-100,
  "rubricScores": {
    "globalTasks": 0-100,
    "textType": 0-100,
    "grammarAccuracy": 0-100,
    "vocabulary": 0-100,
    "fluency": 0-100
  },
  "executiveSummaryKo": "3~4문장의 핵심 총평 (한국어)",
  "weaknesses": [
    {
      "title": "약점 제목 (한국어)",
      "category": "tense" | "articles" | "prepositions" | "countable" | "singular_plural" (optional if non-grammar),
      "severity": "high" | "medium" | "low",
      "evidenceKo": "실제 발화에서 발견된 구체적 근거 인용",
      "actionPlanKo": "실전 개선 전략",
      "recommendedFeature": "grammar" | "script",
      "recommendedTopic": "관련 주제명 (recommendedFeature가 script일 때)"
    }
  ],
  "questionEvaluations": [
    {
      "questionNumber": 1,
      "questionId": "q1",
      "score": 0-100,
      "taskFulfillment": "과제 수행 평가 한 줄 (한국어)",
      "strengthsKo": ["잘한 점 1", "잘한 점 2"],
      "grammarErrors": [
        {
          "category": "tense" | "articles" | "prepositions" | "countable" | "singular_plural",
          "original": "exact wrong phrase from transcript",
          "corrected": "corrected natural phrase",
          "explanationKo": "왜 틀렸고 어떻게 고쳐야 하는지 간결한 한국어 설명",
          "ruleTag": "짧은 문법 규칙명 (예: 과거 경험 시제 유지)"
        }
      ],
      "vocabularyFeedbackKo": "어휘/표현 및 유창성 피드백 (한국어)",
      "upgradedAnswer": "Natural spoken ${params.targetGrade} model answer (60~120 words)",
      "upgradedAnswerKo": "모범 답안의 자연스러운 한국어 해석"
    }
  ]
}`

  const user = `Candidate Self-Assessment Level: ${params.initialLevel}${
    params.adjustedLevel ? ` -> Adjusted after Q7 to Level ${params.adjustedLevel}` : ''
  }
Target Grade: ${params.targetGrade}
Total Questions: ${qaPayload.length}

Candidate Responses JSON:
${JSON.stringify(qaPayload, null, 2)}

Analyze every single question carefully and output ONLY the JSON object.`

  return [
    { role: 'system', content: system },
    { role: 'user', content: user },
  ]
}

export function buildScriptGenerationMessages(params: {
  topicLabelKo: string
  topicLabelEn: string
  questionType: ExamQuestionType
  questionPrompt: string
  targetGrade: TargetGrade
  personalMemo: string
}): ChatMessage[] {
  const gradeGuide: Record<TargetGrade, string> = {
    IM2: 'Clear, accessible spoken English (90-120 words, ~45-60 seconds). Natural connectors (First, Also, Actually, So). Simple but solid sentences.',
    IM3: 'Detailed spoken English (120-150 words, ~60-75 seconds). Richer details, good transition phrases, clear past/present storytelling.',
    IH: 'Connected paragraph-style spoken English (145-185 words, ~75-95 seconds). Authentic OPIc fillers ("You know,", "To be honest,", "What I really love about it is..."), vivid details, idiomatic expressions, smooth tense control.',
    AL: 'Extended, nuanced, natural native-like OPIc spoken discourse (175-220 words, ~95-115 seconds). Sophisticated transitions, idiomatic collocations, strong storytelling/comparison/insight, crisp grammatical precision.',
  }

  const system = `You are a top Korean OPIc instructor creating personalized, speakable OPIc scripts that sound genuinely spoken (NOT robotic essay English!).

Guidelines:
- Target level: ${params.targetGrade} -> ${gradeGuide[params.targetGrade]}
- Incorporate the user's personal details/keywords naturally so it is easy to remember and authentic.
- Structure into 3 clear oral parts: "opening" (main answer / hook), "body" (specific details, story, or examples), and "closing" (feeling / wrap-up).
- Include 4 to 6 explicit "grammarCheckpoints" from the generated script covering our 5 focus categories ("tense", "articles", "prepositions", "countable", "singular_plural") so the learner sees WHY each tense, article, preposition, countable/uncountable noun, or singular/plural form is used!
- Include 4 to 6 high-value OPIc spoken "keyExpressions" with Korean meanings and tips.

Return ONLY a valid RFC 8259 JSON object (no trailing commas; use single quotes '...' instead of unescaped double quotes inside string values) matching this exact schema:
{
  "title": "스크립트 제목 (한국어, 간결하게)",
  "estimatedDurationSec": 75,
  "sentences": [
    {
      "en": "Natural spoken English sentence.",
      "ko": "자연스러운 한국어 뜻.",
      "section": "opening" | "body" | "closing"
    }
  ],
  "keyExpressions": [
    {
      "expression": "English idiom or spoken chunk",
      "meaningKo": "한국어 뜻",
      "usageTipKo": "오픽에서 써먹기 좋은 활용 팁"
    }
  ],
  "grammarCheckpoints": [
    {
      "phrase": "exact short phrase appearing in the script",
      "category": "tense" | "articles" | "prepositions" | "countable" | "singular_plural",
      "explanationKo": "왜 이 문법 형태를 썼는지 (한국인이 자주 하는 실수와 대비하여 설명)"
    }
  ]
}`

  const user = `Topic: ${params.topicLabelKo} (${params.topicLabelEn})
Question Type: ${params.questionType}
OPIc Question Prompt: ${params.questionPrompt}
Target Grade: ${params.targetGrade}
User's Personal Details / Ideas to include: ${
    params.personalMemo.trim() || '(No specific details given — create a relatable, realistic everyday Korean office worker / university student scenario)'
  }

Generate the personalized OPIc speaking script JSON now.`

  return [
    { role: 'system', content: system },
    { role: 'user', content: user },
  ]
}

export function buildGrammarCheckMessages(params: {
  category: GrammarCategory
  mode: 'spoken_translate' | 'error_repair'
  promptShown: string
  expectedEn: string
  userSpokenText: string
  subRuleKo: string
}): ChatMessage[] {
  const meta = GRAMMAR_CATEGORIES[params.category]
  const system = `You are a laser-focused OPIc English speaking grammar coach for Korean learners.
Current Focus Category: ${meta.labelKo} (${meta.labelEn})
Specific Sub-Rule Being Drilled: ${params.subRuleKo}

Evaluate the learner's spoken/typed response:
- Accept natural paraphrases IF they preserve the meaning AND correctly execute the target grammar rule (${meta.labelEn}).
- Be strict specifically on "${meta.labelEn}" (do not let missing articles, wrong tenses, wrong prepositions, uncountable pluralizations like "informations/equipments", or dropped plurals slide!).
- Also flag any other errors among the 5 core categories ("tense", "articles", "prepositions", "countable", "singular_plural").
- Provide clear, encouraging, concise Korean feedback.

Return ONLY valid RFC 8259 JSON (no trailing commas; use single quotes '...' instead of unescaped double quotes inside string values):
{
  "isCorrect": true/false,
  "targetHit": true/false,
  "score": 0-100,
  "correctedEn": "Most natural corrected version close to what the learner tried to say",
  "feedbackKo": "핵심 피드백 2~3문장 (한국어)",
  "detectedErrors": [
    {
      "category": "tense" | "articles" | "prepositions" | "countable" | "singular_plural",
      "original": "wrong part from user answer",
      "corrected": "fixed part",
      "explanationKo": "짧은 한국어 설명"
    }
  ]
}`

  const user = `Drill Mode: ${params.mode === 'spoken_translate' ? 'Korean-to-English Spoken Translation' : 'Spoken Error Repair'}
Prompt shown to learner: ${params.promptShown}
Reference model answer: ${params.expectedEn}
Learner's actual answer: ${params.userSpokenText}

Evaluate strictly on the target grammar point and output ONLY JSON.`

  return [
    { role: 'system', content: system },
    { role: 'user', content: user },
  ]
}

export function buildAiGrammarDrillGeneratorMessages(params: {
  category: GrammarCategory
  count: number
  difficulty: 'IM' | 'IH' | 'AL'
  focusWeaknessNote?: string
}): ChatMessage[] {
  const meta = GRAMMAR_CATEGORIES[params.category]
  const system = `You are an OPIc speaking grammar drill author for Korean learners.
Generate ${params.count} realistic OPIc speaking drill items focused STRICTLY on:
Category: "${params.category}" — ${meta.labelKo} (${meta.labelEn})
Description: ${meta.description}
Difficulty: ${params.difficulty}

Make every sentence realistic for OPIc topics (hobbies, travel, home, work, movies, gyms, cafes, role-plays, technology, weather, past memories).
Each item MUST support all 3 practice formats (quick_quiz with 4 options, spoken_translate from Korean, and error_repair from a realistic Konglish/Korean-speaker mistake).

Return ONLY valid RFC 8259 JSON (no trailing commas; use single quotes '...' instead of unescaped double quotes inside string values) matching this schema:
{
  "items": [
    {
      "subRuleKo": "세부 규칙명 (예: 불가산명사 advice/information)",
      "opicContextKo": "오픽 상황 (예: 카페/여행 경험 묘사)",
      "quizPromptEn": "Sentence with ___ blank for the target grammar point.",
      "quizOptions": ["opt1", "opt2", "opt3", "opt4"],
      "correctOptionIndex": 0,
      "koreanPrompt": "자연스러운 한국어 스피킹 제시문",
      "targetAnswerEn": "Exact natural OPIc English sentence.",
      "brokenSentenceEn": "Same sentence containing a classic Korean-learner error in ${params.category}.",
      "repairedSentenceEn": "Corrected English sentence.",
      "errorHighlight": "The wrong word/phrase in brokenSentenceEn",
      "explanationKo": "왜 이 형태가 맞는지 한국어 상세 설명",
      "keyTipKo": "입에 붙이는 한 줄 암기 팁"
    }
  ]
}`

  const user = `Generate ${params.count} diverse, high-utility OPIc speaking drills for "${meta.labelKo} (${meta.labelEn})" at ${params.difficulty} level.${
    params.focusWeaknessNote ? `\nPrioritize reinforcing these actual learner mistakes: ${params.focusWeaknessNote}` : ''
  }`

  return [
    { role: 'system', content: system },
    { role: 'user', content: user },
  ]
}
