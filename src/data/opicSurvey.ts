import type { BackgroundSurveyData } from '../types'

export interface SurveyOption {
  id: string
  labelKo: string
  labelEn: string
}

export const OCCUPATION_OPTIONS: SurveyOption[] = [
  { id: 'business', labelKo: '사업 / 회사 (재직 중)', labelEn: 'Business / Company' },
  { id: 'work_home', labelKo: '재택근무 / 프리랜서', labelEn: 'Work from home / Freelance' },
  { id: 'education', labelKo: '교사 / 교육자', labelEn: 'Teacher / Educator' },
  { id: 'no_work', labelKo: '일 경험 없음', labelEn: 'No work experience' },
]

export const STUDENT_OPTIONS: SurveyOption[] = [
  { id: 'yes_univ', labelKo: '예 (대학교 / 대학원 재학)', labelEn: 'Yes (University / Graduate)' },
  { id: 'yes_lang', labelKo: '예 (어학원 / 직무 교육 수강)', labelEn: 'Yes (Continuing education)' },
  { id: 'no', labelKo: '아니요 (학생 아님)', labelEn: 'No' },
]

export const RESIDENCE_OPTIONS: SurveyOption[] = [
  { id: 'alone', labelKo: '개인주택이나 아파트에 홀로 거주', labelEn: 'House or apartment alone' },
  { id: 'roommate', labelKo: '친구나 룸메이트와 함께 거주', labelEn: 'With friends or roommates' },
  { id: 'family', labelKo: '가족(배우자/자녀/부모님)과 함께 거주', labelEn: 'With family' },
  { id: 'dorm', labelKo: '학교 기숙사 거주', labelEn: 'School dormitory' },
]

export const LEISURE_OPTIONS: SurveyOption[] = [
  { id: 'movies', labelKo: '영화보기', labelEn: 'Going to the movies' },
  { id: 'clubs', labelKo: '클럽/나이트클럽 가기', labelEn: 'Going to clubs' },
  { id: 'performances', labelKo: '공연보기', labelEn: 'Going to shows/performances' },
  { id: 'concerts', labelKo: '콘서트 보기', labelEn: 'Going to concerts' },
  { id: 'museums', labelKo: '박물관 가기', labelEn: 'Going to museums' },
  { id: 'parks', labelKo: '공원 가기', labelEn: 'Going to parks' },
  { id: 'camping', labelKo: '캠핑하기', labelEn: 'Camping' },
  { id: 'beach', labelKo: '해변 가기', labelEn: 'Going to the beach' },
  { id: 'sports_watch', labelKo: '스포츠 관람', labelEn: 'Watching sports' },
  { id: 'cafe', labelKo: '카페/커피전문점 가기', labelEn: 'Going to cafes/coffee shops' },
  { id: 'gaming', labelKo: '게임하기', labelEn: 'Playing video games' },
  { id: 'shopping', labelKo: '쇼핑하기', labelEn: 'Shopping' },
  { id: 'tv_streaming', labelKo: 'TV/OTT 시청하기', labelEn: 'Watching TV/streaming' },
  { id: 'sns', labelKo: 'SNS/인터넷 서핑', labelEn: 'Social media & internet' },
]

export const HOBBY_OPTIONS: SurveyOption[] = [
  { id: 'music', labelKo: '음악 감상하기', labelEn: 'Listening to music' },
  { id: 'instrument', labelKo: '악기 연주하기', labelEn: 'Playing a musical instrument' },
  { id: 'singing', labelKo: '혼자 노래 부르기', labelEn: 'Singing alone' },
  { id: 'cooking', labelKo: '요리하기', labelEn: 'Cooking' },
  { id: 'reading', labelKo: '독서', labelEn: 'Reading' },
  { id: 'pets', labelKo: '애완동물 기르기', labelEn: 'Raising pets' },
  { id: 'photography', labelKo: '사진 촬영', labelEn: 'Photography' },
  { id: 'interior', labelKo: '집 꾸미기', labelEn: 'Home improvement / interior' },
]

export const SPORTS_OPTIONS: SurveyOption[] = [
  { id: 'jogging', labelKo: '조깅', labelEn: 'Jogging' },
  { id: 'walking', labelKo: '걷기', labelEn: 'Walking' },
  { id: 'gym', labelKo: '헬스/웨이트 트레이닝', labelEn: 'Working out at the gym' },
  { id: 'swimming', labelKo: '수영', labelEn: 'Swimming' },
  { id: 'cycling', labelKo: '자전거 타기', labelEn: 'Cycling' },
  { id: 'hiking', labelKo: '하이킹/트레킹', labelEn: 'Hiking / trekking' },
  { id: 'yoga', labelKo: '요가/필라테스', labelEn: 'Yoga / Pilates' },
  { id: 'soccer', labelKo: '축구/농구 등 구기종목', labelEn: 'Team sports (soccer/basketball)' },
  { id: 'no_sports', labelKo: '운동을 전혀 하지 않음', labelEn: 'Do not exercise' },
]

export const TRAVEL_OPTIONS: SurveyOption[] = [
  { id: 'biz_domestic', labelKo: '국내 출장', labelEn: 'Domestic business trips' },
  { id: 'biz_overseas', labelKo: '해외 출장', labelEn: 'Overseas business trips' },
  { id: 'staycation', labelKo: '집에서 보내는 휴가', labelEn: 'Vacations at home (staycation)' },
  { id: 'travel_domestic', labelKo: '국내 여행', labelEn: 'Domestic travel' },
  { id: 'travel_overseas', labelKo: '해외 여행', labelEn: 'International travel' },
]

export const PRESET_SURVEYS: Record<'office' | 'student', { label: string; desc: string; data: BackgroundSurveyData }> = {
  office: {
    label: '직장인 전략 추천 (12개)',
    desc: '영화·공원·해변·카페·음악·요리·조깅·걷기·헬스·집휴가·국내/해외여행',
    data: {
      occupation: 'business',
      isStudent: 'no',
      residence: 'alone',
      leisure: ['movies', 'parks', 'beach', 'cafe', 'shopping'],
      hobbies: ['music', 'cooking'],
      sports: ['jogging', 'walking', 'gym'],
      travel: ['staycation', 'travel_domestic', 'travel_overseas'],
    },
  },
  student: {
    label: '대학생/취준생 전략 추천 (12개)',
    desc: '영화·공연·공원·카페·음악·독서·걷기·조깅·헬스·집휴가·국내/해외여행',
    data: {
      occupation: 'no_work',
      isStudent: 'yes_univ',
      residence: 'family',
      leisure: ['movies', 'performances', 'parks', 'cafe', 'tv_streaming'],
      hobbies: ['music', 'reading'],
      sports: ['walking', 'jogging', 'gym'],
      travel: ['staycation', 'travel_domestic', 'travel_overseas'],
    },
  },
}

export function countPart4Selections(survey: BackgroundSurveyData): number {
  return (
    survey.leisure.length +
    survey.hobbies.length +
    survey.sports.length +
    survey.travel.length
  )
}

export interface SelfAssessmentLevelInfo {
  level: number
  titleKo: string
  targetRange: string
  questionCount: number
  descriptionKo: string
  sampleTextEn: string
}

export const SELF_ASSESSMENT_LEVELS: SelfAssessmentLevelInfo[] = [
  {
    level: 1,
    titleKo: 'Level 1 (초급 · 단어/짧은 구 수준)',
    targetRange: 'NL ~ NH',
    questionCount: 12,
    descriptionKo:
      '영어로 말을 거의 못 하거나, 자주 사용하는 기초 단어와 짧은 어구 몇 개를 말하는 수준입니다.',
    sampleTextEn:
      'Hello. My name is Minji. I live in Seoul. I like movies and coffee. Thank you.',
  },
  {
    level: 2,
    titleKo: 'Level 2 (초중급 · 간단한 문장)',
    targetRange: 'NH ~ IL',
    questionCount: 12,
    descriptionKo:
      '익숙한 일상 주제에 대해 암기한 표현이나 아주 간단한 문장으로 답할 수 있습니다.',
    sampleTextEn:
      'I usually go to a cafe on weekends. I like iced Americano. I go there with my friend. It is very relaxing.',
  },
  {
    level: 3,
    titleKo: 'Level 3 (중급 하 · 일상 대화 가능)',
    targetRange: 'IL ~ IM2',
    questionCount: 15,
    descriptionKo:
      '일상생활과 관련된 친숙한 주제에 대해 문장을 이어 말하고 간단한 질문과 답변을 할 수 있습니다.',
    sampleTextEn:
      'I really enjoy watching movies in my free time. Usually, I go to a theater near my house on Saturday evenings. My favorite genre is action because it helps me relieve stress from work.',
  },
  {
    level: 4,
    titleKo: 'Level 4 (중급 중 · 경험 설명 및 롤플레이)',
    targetRange: 'IM1 ~ IM3',
    questionCount: 15,
    descriptionKo:
      '일상 주제뿐만 아니라 과거 경험이나 예상치 못한 상황에서도 어느 정도 길게 설명하고 대처할 수 있습니다.',
    sampleTextEn:
      'I love working out at a local gym near my apartment. I usually go there three times a week after work to lift weights and run on the treadmill. Last month, I signed up for a few personal training sessions, and it really improved my posture.',
  },
  {
    level: 5,
    titleKo: 'Level 5 (중상급 · IH / AL 목표 추천)',
    targetRange: 'IM2 ~ AL',
    questionCount: 15,
    descriptionKo:
      '다양한 주제와 사회적 이슈에 대해 과거·현재·미래 시제를 활용해 문단 단위로 자세하게 말하고 돌발 상황도 해결할 수 있습니다.',
    sampleTextEn:
      "You know, going to coffee shops has become a huge part of my daily routine. Whenever I need to focus on a project or just unwind after a hectic day, I head over to a cozy neighborhood cafe near my place. Actually, compared to five years ago, cafes in Korea have changed quite a bit — they've turned into multifunctional spaces where people study, work remotely, and socialize.",
  },
  {
    level: 6,
    titleKo: 'Level 6 (고급 · AL 목표 심화)',
    targetRange: 'IH ~ AL',
    questionCount: 15,
    descriptionKo:
      '추상적이고 전문적인 주제에 대해서도 자연스럽고 유창하게 의견을 전개하고 복잡한 상황을 능숙하게 설명할 수 있습니다.',
    sampleTextEn:
      "To be honest, I've been fascinated by how rapidly remote work technology has reshaped urban lifestyles. On one hand, it's given professionals unprecedented flexibility and eliminated exhausting commutes. On the other hand, I think many organizations are still struggling to maintain genuine team collaboration and healthy work-life boundaries.",
  },
]
