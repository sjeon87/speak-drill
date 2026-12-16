import type { BackgroundSurveyData, ExamQuestion, ExamQuestionType } from '../types'

export interface TopicCombo {
  topicId: string
  topicLabelKo: string
  topicLabelEn: string
  isUnexpected?: boolean
  questions: Array<{
    questionType: ExamQuestionType
    promptText: string
    promptKoHint: string
  }>
  advancedPair?: Array<{
    questionType: ExamQuestionType
    promptText: string
    promptKoHint: string
  }>
}

export interface RoleplayCombo {
  topicId: string
  topicLabelKo: string
  topicLabelEn: string
  q1Ask: { promptText: string; promptKoHint: string }
  q2Solve: { promptText: string; promptKoHint: string }
  q3Experience: { promptText: string; promptKoHint: string }
}

export const SELF_INTRO_QUESTION = {
  topicId: 'intro',
  topicLabelKo: '자기소개',
  topicLabelEn: 'Self-Introduction',
  questionType: 'intro' as ExamQuestionType,
  promptText: "Let's start the interview now. Tell me something about yourself.",
  promptKoHint: '인터뷰를 시작하겠습니다. 자신에 대해 소개해 주세요.',
}

export const SURVEY_TOPIC_COMBOS: Record<string, TopicCombo> = {
  movies: {
    topicId: 'movies',
    topicLabelKo: '영화보기',
    topicLabelEn: 'Going to the Movies',
    questions: [
      {
        questionType: 'description',
        promptText:
          'You indicated in the survey that you like going to the movies. What kinds of movies do you like to watch, and who are your favorite actors or directors? Please tell me in as much detail as possible.',
        promptKoHint: '좋아하는 영화 장르와 배우/감독에 대해 자세히 묘사하세요.',
      },
      {
        questionType: 'routine',
        promptText:
          'Walk me through your typical routine when you go to see a movie. What do you do before the movie starts, during the movie, and after it ends?',
        promptKoHint: '영화 보러 갈 때 영화 전·중·후의 일반적인 루틴을 설명하세요.',
      },
      {
        questionType: 'past_experience',
        promptText:
          'Tell me about the most memorable movie you saw recently, or an unforgettable experience you had at a movie theater. What happened and why was it so memorable?',
        promptKoHint: '최근 본 가장 기억에 남는 영화나 영화관에서의 잊지 못할 경험을 과거시제로 말하세요.',
      },
    ],
    advancedPair: [
      {
        questionType: 'comparison',
        promptText:
          'How have movie theaters or the way people watch movies changed compared to the past? Compare watching movies in the past with how people enjoy them today.',
        promptKoHint: '과거와 현재의 영화 관람 방식이나 영화관의 변화를 비교하세요.',
      },
      {
        questionType: 'issue_opinion',
        promptText:
          'These days, streaming platforms like Netflix are becoming extremely popular while ticket prices at theaters are rising. What do you think about this trend and the future of movie theaters?',
        promptKoHint: 'OTT 플랫폼 확산과 영화관 티켓값 상승 이슈에 대한 의견을 말하세요.',
      },
    ],
  },
  cafe: {
    topicId: 'cafe',
    topicLabelKo: '카페/커피전문점',
    topicLabelEn: 'Going to Cafes',
    questions: [
      {
        questionType: 'description',
        promptText:
          'You mentioned that you like going to cafes or coffee shops. Tell me about your favorite cafe. Where is it located, what does it look like inside, and why do you like going there?',
        promptKoHint: '자주 가는 최애 카페의 위치, 분위기, 좋아하는 이유를 묘사하세요.',
      },
      {
        questionType: 'routine',
        promptText:
          'How often do you go to cafes, and what do you usually do while you are there? Who do you normally go with, and what do you like to order?',
        promptKoHint: '카페 방문 빈도, 주로 하는 일, 동행인, 자주 시키는 메뉴를 설명하세요.',
      },
      {
        questionType: 'past_experience',
        promptText:
          'Tell me about a special or unexpected experience you had at a coffee shop. When was it, who were you with, and what happened?',
        promptKoHint: '카페에서 겪은 특별하거나 예상치 못한 경험을 과거시제로 들려주세요.',
      },
    ],
    advancedPair: [
      {
        questionType: 'comparison',
        promptText:
          'Compare the coffee shops people visited five or ten years ago with the cafes that are popular today. What are the biggest differences?',
        promptKoHint: '5~10년 전 카페와 오늘날 카페의 가장 큰 차이점을 비교하세요.',
      },
      {
        questionType: 'issue_opinion',
        promptText:
          'In many countries, there is an ongoing discussion about reducing single-use plastic cups at coffee shops. What are some issues related to cafe culture today, and what is your opinion?',
        promptKoHint: '일회용 컵 규제 등 요즘 카페 문화 관련 이슈와 본인 생각을 말하세요.',
      },
    ],
  },
  music: {
    topicId: 'music',
    topicLabelKo: '음악 감상',
    topicLabelEn: 'Listening to Music',
    questions: [
      {
        questionType: 'description',
        promptText:
          'You indicated that you enjoy listening to music. What kind of music do you like best, and who are your favorite singers or bands? Tell me why you enjoy their music.',
        promptKoHint: '좋아하는 음악 장르, 가수/밴드와 그 이유를 설명하세요.',
      },
      {
        questionType: 'routine',
        promptText:
          'When and where do you usually listen to music? What devices or apps do you use, and how does listening to music help you in your daily life?',
        promptKoHint: '언제 어디서 어떤 기기/앱으로 음악을 듣는지와 일상에 주는 도움을 설명하세요.',
      },
      {
        questionType: 'past_experience',
        promptText:
          'Tell me about a memorable moment connected to a particular song, singer, or live music event. What happened and why do you still remember it?',
        promptKoHint: '특정 노래나 가수, 라이브 공연과 관련된 기억에 남는 경험을 말하세요.',
      },
    ],
    advancedPair: [
      {
        questionType: 'comparison',
        promptText:
          'Has your taste in music changed since you were younger? Compare the kind of music you listened to in the past with what you enjoy now.',
        promptKoHint: '어렸을 때 즐겨 듣던 음악과 지금 즐겨 듣는 음악의 변화를 비교하세요.',
      },
      {
        questionType: 'issue_opinion',
        promptText:
          'Nowadays, music streaming algorithms and short-form videos heavily influence which songs become hits. What do you think about the way people discover and consume music today?',
        promptKoHint: '스트리밍 알고리즘과 숏폼이 음악 소비에 미치는 영향에 대한 의견을 말하세요.',
      },
    ],
  },
  parks: {
    topicId: 'parks',
    topicLabelKo: '공원 가기',
    topicLabelEn: 'Going to Parks',
    questions: [
      {
        questionType: 'description',
        promptText:
          'You said you enjoy going to parks. Describe the park you visit most often. Where is it, what can you see there, and what makes it a nice place to visit?',
        promptKoHint: '자주 가는 공원의 위치, 풍경, 특징을 자세히 묘사하세요.',
      },
      {
        questionType: 'routine',
        promptText:
          'What do you normally do when you visit a park? Tell me about the activities you enjoy and what other people are usually doing there.',
        promptKoHint: '공원에 가면 주로 하는 활동과 다른 사람들의 모습을 묘사하세요.',
      },
      {
        questionType: 'past_experience',
        promptText:
          'Tell me about a memorable or unexpected experience you had at a park. What happened from beginning to end?',
        promptKoHint: '공원에서 겪었던 기억에 남거나 예상치 못한 일을 처음부터 끝까지 말하세요.',
      },
    ],
  },
  beach: {
    topicId: 'beach',
    topicLabelKo: '해변 가기',
    topicLabelEn: 'Going to the Beach',
    questions: [
      {
        questionType: 'description',
        promptText:
          'You mentioned that you like going to the beach. Tell me about your favorite beach in your country or abroad. What does it look like and why do you like it?',
        promptKoHint: '좋아하는 해변의 모습과 매력 포인트를 자세히 묘사하세요.',
      },
      {
        questionType: 'routine',
        promptText:
          'When you go to the beach, what do you usually pack and what activities do you do once you arrive there?',
        promptKoHint: '해변 갈 때 챙기는 준비물과 도착 후 즐기는 활동을 설명하세요.',
      },
      {
        questionType: 'past_experience',
        promptText:
          'Recall a memorable trip to the beach. Who did you go with, what happened there, and why does that memory stand out?',
        promptKoHint: '기억에 남는 해변 여행 경험을 동행인, 사건 중심으로 말하세요.',
      },
    ],
  },
  gym: {
    topicId: 'gym',
    topicLabelKo: '헬스/운동',
    topicLabelEn: 'Working Out at the Gym',
    questions: [
      {
        questionType: 'description',
        promptText:
          'You indicated that you like working out. Describe the gym or place where you usually exercise. What kind of equipment or facilities does it have?',
        promptKoHint: '주로 다니는 헬스장/운동 공간과 기구·시설을 묘사하세요.',
      },
      {
        questionType: 'routine',
        promptText:
          'How did you first get interested in working out, and what does your typical workout routine look like from start to finish?',
        promptKoHint: '운동을 시작하게 된 계기와 평소 운동 루틴을 순서대로 설명하세요.',
      },
      {
        questionType: 'past_experience',
        promptText:
          'Tell me about a memorable or challenging experience you had while working out. Maybe you achieved a personal goal or had a minor injury. What happened?',
        promptKoHint: '운동 중 목표를 달성했거나 다쳤던 등 기억에 남는 경험을 말하세요.',
      },
    ],
    advancedPair: [
      {
        questionType: 'comparison',
        promptText:
          'Compare how people exercise today with how they used to stay fit in the past. What differences do you notice in fitness culture?',
        promptKoHint: '과거와 현재의 운동 방식 및 피트니스 문화의 차이를 비교하세요.',
      },
      {
        questionType: 'issue_opinion',
        promptText:
          'Why do you think health and fitness have become such a major priority for young adults these days? Are there any downsides to this fitness obsession?',
        promptKoHint: '요즘 젊은 층의 건강/운동 열풍의 이유와 부작용에 대한 생각을 말하세요.',
      },
    ],
  },
  jogging: {
    topicId: 'jogging',
    topicLabelKo: '조깅/걷기',
    topicLabelEn: 'Jogging & Walking',
    questions: [
      {
        questionType: 'description',
        promptText:
          'You indicated that you enjoy jogging or walking. Where do you usually go for a jog or walk? Describe the trail or neighborhood in detail.',
        promptKoHint: '주로 조깅/산책하는 장소와 코스 풍경을 자세히 묘사하세요.',
      },
      {
        questionType: 'routine',
        promptText:
          'When do you typically go jogging or walking, what do you wear, and what do you usually think about or listen to while exercising?',
        promptKoHint: '조깅/산책 시간대, 복장, 하면서 듣거나 생각하는 것을 말하세요.',
      },
      {
        questionType: 'past_experience',
        promptText:
          'Tell me about a memorable time when something interesting or unexpected happened while you were out jogging or walking.',
        promptKoHint: '조깅이나 산책 중 겪은 흥미롭거나 예상치 못한 일을 말하세요.',
      },
    ],
  },
  cooking: {
    topicId: 'cooking',
    topicLabelKo: '요리하기',
    topicLabelEn: 'Cooking',
    questions: [
      {
        questionType: 'description',
        promptText:
          'You indicated that you enjoy cooking. What kind of dishes do you like to make most often, and how did you learn how to cook?',
        promptKoHint: '자주 만드는 요리와 요리를 배우게 된 계기를 설명하세요.',
      },
      {
        questionType: 'routine',
        promptText:
          'Describe the process of cooking your favorite dish. What ingredients do you need, and what steps do you follow?',
        promptKoHint: '자신 있는 요리 하나를 골라 재료와 조리 과정을 설명하세요.',
      },
      {
        questionType: 'past_experience',
        promptText:
          'Tell me about a memorable cooking experience—either a huge success that everyone loved, or a funny disaster in the kitchen.',
        promptKoHint: '요리 대성공 혹은 주방 대참사 등 기억에 남는 요리 경험을 말하세요.',
      },
    ],
  },
  shopping: {
    topicId: 'shopping',
    topicLabelKo: '쇼핑하기',
    topicLabelEn: 'Shopping',
    questions: [
      {
        questionType: 'description',
        promptText:
          'You mentioned that you like shopping. Where do you usually like to shop, and what kinds of items do you buy most frequently?',
        promptKoHint: '주로 가는 쇼핑 장소(또는 온라인몰)와 자주 사는 품목을 설명하세요.',
      },
      {
        questionType: 'routine',
        promptText:
          'Do you prefer shopping online or in physical stores? Walk me through how you usually research and decide what to buy.',
        promptKoHint: '온라인 vs 오프라인 쇼핑 선호도와 구매 결정 과정을 설명하세요.',
      },
      {
        questionType: 'past_experience',
        promptText:
          'Tell me about a memorable item you bought recently or an unexpected problem you had while shopping. What happened?',
        promptKoHint: '최근 기억에 남는 구매 경험이나 쇼핑 중 겪은 문제를 말하세요.',
      },
    ],
  },
  travel_domestic: {
    topicId: 'travel_domestic',
    topicLabelKo: '국내 여행',
    topicLabelEn: 'Domestic Travel',
    questions: [
      {
        questionType: 'description',
        promptText:
          'You selected domestic travel in the survey. Tell me about a popular domestic travel destination in your country that you really like. What can visitors see and do there?',
        promptKoHint: '좋아하는 국내 여행지와 그곳의 볼거리·즐길 거리를 묘사하세요.',
      },
      {
        questionType: 'routine',
        promptText:
          'What do you normally do to prepare before going on a domestic trip? How do you usually travel and choose accommodations?',
        promptKoHint: '국내 여행 전 준비 과정, 교통편, 숙소 선택 기준을 설명하세요.',
      },
      {
        questionType: 'past_experience',
        promptText:
          'Tell me about the most memorable domestic trip you have ever taken. Where did you go, who were you with, and what happened?',
        promptKoHint: '가장 기억에 남는 국내 여행 경험을 상세히 들려주세요.',
      },
    ],
    advancedPair: [
      {
        questionType: 'comparison',
        promptText:
          'How has traveling inside your country changed compared to when you were a child? Compare travel styles in the past and today.',
        promptKoHint: '어린 시절의 여행과 오늘날의 여행 스타일 변화를 비교하세요.',
      },
      {
        questionType: 'issue_opinion',
        promptText:
          'Some popular tourist spots suffer from overcrowding and environmental issues during peak seasons. What are your thoughts on overtourism and how can we travel more responsibly?',
        promptKoHint: '성수기 과잉 관광과 환경 문제, 책임 있는 여행에 대한 의견을 말하세요.',
      },
    ],
  },
  travel_overseas: {
    topicId: 'travel_overseas',
    topicLabelKo: '해외 여행',
    topicLabelEn: 'International Travel',
    questions: [
      {
        questionType: 'description',
        promptText:
          'You indicated that you enjoy traveling abroad. Which foreign country or city was your favorite to visit, and what impressed you most about it?',
        promptKoHint: '가장 좋았던 해외 여행지와 인상 깊었던 점을 묘사하세요.',
      },
      {
        questionType: 'routine',
        promptText:
          'What things do you always make sure to pack or arrange before an overseas trip, and what do you usually enjoy doing first after landing?',
        promptKoHint: '해외여행 전 필수 준비물·일정과 도착 후 가장 먼저 하는 일을 설명하세요.',
      },
      {
        questionType: 'past_experience',
        promptText:
          'Tell me about an unexpected problem or unforgettable moment you experienced while traveling overseas. How did you handle it?',
        promptKoHint: '해외여행 중 겪은 돌발 상황이나 잊지 못할 사건과 대처 방법을 말하세요.',
      },
    ],
  },
  staycation: {
    topicId: 'staycation',
    topicLabelKo: '집에서 보내는 휴가',
    topicLabelEn: 'Staycation at Home',
    questions: [
      {
        questionType: 'description',
        promptText:
          'You mentioned that you like spending vacations at home. Why do you enjoy staying home during your time off, and what makes your home comfortable for relaxing?',
        promptKoHint: '집에서 휴가를 보내는 이유와 집이 편안한 이유를 설명하세요.',
      },
      {
        questionType: 'routine',
        promptText:
          'Tell me what a typical staycation day looks like for you from the moment you wake up until you go to sleep.',
        promptKoHint: '집에서 보내는 휴가의 아침부터 밤까지 하루 일과를 설명하세요.',
      },
      {
        questionType: 'past_experience',
        promptText:
          'Describe the most memorable holiday or vacation you spent at home. What did you do and why did you enjoy it so much?',
        promptKoHint: '가장 기억에 남았던 집콕 휴가 경험을 과거시제로 말하세요.',
      },
    ],
  },
  home: {
    topicId: 'home',
    topicLabelKo: '집/거주지',
    topicLabelEn: 'Home & Neighborhood',
    questions: [
      {
        questionType: 'description',
        promptText:
          'Tell me about the place where you currently live. Describe your home, including your favorite room, and tell me what your neighborhood is like.',
        promptKoHint: '현재 살고 있는 집 구조, 가장 좋아하는 방, 동네 분위기를 묘사하세요.',
      },
      {
        questionType: 'routine',
        promptText:
          'What kinds of household chores do you usually do at home? How do you keep your place organized and clean?',
        promptKoHint: '집에서 주로 하는 집안일과 집 정리 습관을 설명하세요.',
      },
      {
        questionType: 'past_experience',
        promptText:
          'Tell me about a memorable change you made to your home, or an issue you experienced at home such as something breaking. How did you fix it?',
        promptKoHint: '집 인테리어 변화나 가전/시설 고장 해결 경험을 과거시제로 말하세요.',
      },
    ],
  },
  work: {
    topicId: 'work',
    topicLabelKo: '직장/업무',
    topicLabelEn: 'Work & Office Life',
    questions: [
      {
        questionType: 'description',
        promptText:
          'You indicated that you work at a company. Tell me about your workplace, your team, and your main responsibilities.',
        promptKoHint: '직장 환경, 팀, 주요 담당 업무에 대해 자세히 설명하세요.',
      },
      {
        questionType: 'routine',
        promptText:
          'Describe a typical workday for you from when you arrive at work—or start working—until you finish for the day.',
        promptKoHint: '출근부터 퇴근까지 평범한 하루 업무 일과를 설명하세요.',
      },
      {
        questionType: 'past_experience',
        promptText:
          'Tell me about a challenging project or memorable moment you experienced at work. What happened and what did you learn from it?',
        promptKoHint: '직장에서 겪은 도전적인 프로젝트나 기억에 남는 사건을 말하세요.',
      },
    ],
  },
  school: {
    topicId: 'school',
    topicLabelKo: '학교/수업',
    topicLabelEn: 'School & Classes',
    questions: [
      {
        questionType: 'description',
        promptText:
          'Tell me about the school or university you attend. What does the campus look like, and what is your major or favorite subject?',
        promptKoHint: '다니는 학교 캠퍼스 모습과 전공/가장 좋아하는 과목을 설명하세요.',
      },
      {
        questionType: 'routine',
        promptText:
          'Describe a typical day on campus. What classes do you take, and what do you usually do between classes?',
        promptKoHint: '평소 수업 일정과 공강 시간에 주로 하는 활동을 설명하세요.',
      },
      {
        questionType: 'past_experience',
        promptText:
          'Tell me about a memorable class, professor, or group project you experienced at school. Why was it unforgettable?',
        promptKoHint: '기억에 남는 수업, 교수님 또는 팀 프로젝트 경험을 말하세요.',
      },
    ],
  },
}

// Authentic OPIc Unexpected (돌발) Topics
export const UNEXPECTED_TOPIC_COMBOS: TopicCombo[] = [
  {
    topicId: 'unexpected_weather',
    topicLabelKo: '돌발: 날씨와 계절',
    topicLabelEn: 'Weather & Seasons',
    isUnexpected: true,
    questions: [
      {
        questionType: 'description',
        promptText:
          'Let us talk about the weather in your country. What are the four seasons like where you live, and which season do you like the most?',
        promptKoHint: '한국의 사계절 날씨 특징과 가장 좋아하는 계절을 설명하세요.',
      },
      {
        questionType: 'routine',
        promptText:
          'How does the weather affect your daily plans or mood? What do you usually do when the weather is unexpectedly rainy or extremely hot?',
        promptKoHint: '날씨가 일상 계획이나 기분에 미치는 영향과 악천후 때 주로 하는 일을 말하세요.',
      },
      {
        questionType: 'past_experience',
        promptText:
          'Tell me about a memorable experience you had because of extreme or unexpected weather, such as a sudden downpour, heavy snow, or a typhoon.',
        promptKoHint: '폭우·폭설·태풍 등 예상치 못한 날씨 때문에 겪은 사건을 과거시제로 말하세요.',
      },
    ],
  },
  {
    topicId: 'unexpected_tech',
    topicLabelKo: '돌발: 기술/스마트폰',
    topicLabelEn: 'Technology & Smartphones',
    isUnexpected: true,
    questions: [
      {
        questionType: 'description',
        promptText:
          'Let us talk about technology. What piece of technology or electronic device do you use the most in your everyday life? Describe it and explain why it is essential to you.',
        promptKoHint: '일상에서 가장 많이 쓰는 전자기기(스마트폰 등)와 필수적인 이유를 설명하세요.',
      },
      {
        questionType: 'comparison',
        promptText:
          'How has technology changed the way people work, study, or communicate compared to ten years ago?',
        promptKoHint: '10년 전과 비교해 기술이 업무·학습·소통 방식을 어떻게 바꿨는지 비교하세요.',
      },
      {
        questionType: 'past_experience',
        promptText:
          'Tell me about a time when a piece of technology you depended on suddenly broke down or stopped working properly. What happened and how did you deal with it?',
        promptKoHint: '스마트폰·노트북 등 기기가 갑자기 고장 났던 경험과 해결 과정을 말하세요.',
      },
    ],
  },
  {
    topicId: 'unexpected_recycling',
    topicLabelKo: '돌발: 재활용',
    topicLabelEn: 'Recycling',
    isUnexpected: true,
    questions: [
      {
        questionType: 'description',
        promptText:
          'Now I would like to ask you about recycling. Tell me about the recycling system in your neighborhood or country. What items do people usually separate?',
        promptKoHint: '거주지/한국의 분리수거 시스템과 주로 분리 배출하는 품목을 설명하세요.',
      },
      {
        questionType: 'routine',
        promptText:
          'How do you personally recycle at home? Walk me through your routine for sorting trash and taking it out.',
        promptKoHint: '집에서 쓰레기를 분류하고 배출하는 본인의 루틴을 설명하세요.',
      },
      {
        questionType: 'past_experience',
        promptText:
          'Tell me about a memorable experience or mistake you had related to recycling, or a time when you noticed how important recycling is.',
        promptKoHint: '분리수거와 관련된 실수나 기억에 남는 경험을 과거시제로 말하세요.',
      },
    ],
  },
  {
    topicId: 'unexpected_transportation',
    topicLabelKo: '돌발: 대중교통',
    topicLabelEn: 'Public Transportation',
    isUnexpected: true,
    questions: [
      {
        questionType: 'description',
        promptText:
          'Tell me about the public transportation system where you live. What kinds of transportation are available, and which one do you use most often?',
        promptKoHint: '거주 지역의 대중교통 종류와 가장 자주 이용하는 교통수단을 묘사하세요.',
      },
      {
        questionType: 'routine',
        promptText:
          'What do you normally do while commuting on the subway or bus? Are there any inconveniences you deal with during rush hour?',
        promptKoHint: '지하철/버스 이동 중 주로 하는 일과 출퇴근 시간 불편함을 말하세요.',
      },
      {
        questionType: 'past_experience',
        promptText:
          'Tell me about a memorable or frustrating experience you had while using public transportation, such as missing a stop, a delay, or losing an item.',
        promptKoHint: '대중교통 이용 중 연착, 정거장 지나침, 분실 등 겪었던 일을 말하세요.',
      },
    ],
  },
  {
    topicId: 'unexpected_holidays',
    topicLabelKo: '돌발: 명절/공휴일',
    topicLabelEn: 'Holidays & Celebrations',
    isUnexpected: true,
    questions: [
      {
        questionType: 'description',
        promptText:
          'Tell me about one of the biggest traditional holidays in your country. When is it celebrated, and what is its meaning?',
        promptKoHint: '한국의 대표적인 명절(설날/추석 등)의 시기와 의미를 설명하세요.',
      },
      {
        questionType: 'routine',
        promptText:
          'What do you and your family usually do during this holiday? Talk about the special food, traditions, and activities.',
        promptKoHint: '명절에 가족과 주로 하는 활동, 음식, 전통을 설명하세요.',
      },
      {
        questionType: 'past_experience',
        promptText:
          'Tell me about a particularly memorable holiday you spent in the past. What made that holiday stand out from others?',
        promptKoHint: '과거에 보냈던 특히 기억에 남는 명절 경험을 들려주세요.',
      },
    ],
  },
]

// Authentic OPIc Role-Play 3-Combos (Q11-Q13)
export const ROLEPLAY_COMBOS: RoleplayCombo[] = [
  {
    topicId: 'rp_electronics',
    topicLabelKo: '롤플레이: 전자기기 구매/고장',
    topicLabelEn: 'Role-Play: Electronics Repair & Purchase',
    q1Ask: {
      promptText:
        "I'd like to give you a situation and ask you to act it out. You want to buy a new laptop or tablet for work and study. Call an electronics store and ask three or four questions to find out everything you need to know before visiting.",
      promptKoHint: '새 노트북/태블릿 구매 전 전자제품 매장에 전화해 3~4가지 질문을 하세요.',
    },
    q2Solve: {
      promptText:
        "I'm sorry, there is a problem you need to resolve. You bought the device, and after only a few days it stopped turning on, and you also misplaced the paper receipt. Call the customer service center, explain the situation clearly, and offer two or three possible alternatives to solve the problem.",
      promptKoHint: '구매 후 고장 + 영수증 분실 상황을 설명하고 2~3가지 해결 대안을 제시하세요.',
    },
    q3Experience: {
      promptText:
        'That is the end of the role-play. Have you ever bought something that turned out to be defective or had to return an item to a store? Tell me what happened and how the issue was resolved.',
      promptKoHint: '실제로 불량품을 사거나 환불/교환했던 과거 경험을 말하세요.',
    },
  },
  {
    topicId: 'rp_concert',
    topicLabelKo: '롤플레이: 공연/영화 티켓',
    topicLabelEn: 'Role-Play: Tickets & Schedule Change',
    q1Ask: {
      promptText:
        "I'd like to give you a situation to act out. You want to go to a concert or a movie with your friend this weekend. Call the ticket office and ask three or four questions about showtimes, seat availability, and discounts.",
      promptKoHint: '주말 공연/영화 예매를 위해 매표소에 전화해 시간, 좌석, 할인 등 3~4가지를 질문하세요.',
    },
    q2Solve: {
      promptText:
        "Here is an unexpected problem. You already booked two tickets for Saturday night, but your friend suddenly caught a cold and cannot go. Call your friend or the box office, explain the situation, and suggest two or three alternatives.",
      promptKoHint: '친구가 갑자기 아파서 못 가게 된 상황을 설명하고 2~3가지 대안을 제안하세요.',
    },
    q3Experience: {
      promptText:
        'Have you ever had to cancel or reschedule plans with a friend at the last minute? Tell me what happened and how you handled the situation.',
      promptKoHint: '직전에 친구와의 약속을 취소하거나 변경해야 했던 실제 과거 경험을 말하세요.',
    },
  },
  {
    topicId: 'rp_hotel',
    topicLabelKo: '롤플레이: 여행 숙소 예약',
    topicLabelEn: 'Role-Play: Hotel Booking & Issue',
    q1Ask: {
      promptText:
        "Let's do a role-play. You are planning a weekend trip and want to stay at a hotel near the beach. Call the hotel front desk and ask three or four questions about room types, prices, breakfast, and nearby transportation.",
      promptKoHint: '해변 근처 호텔 프런트에 전화해 객실, 가격, 조식, 교통 등 3~4가지를 질문하세요.',
    },
    q2Solve: {
      promptText:
        "Now there is a complication. You arrived at the hotel, checked into your room, and noticed that the air conditioning isn't working and the room is very noisy. Call the front desk, explain the problem politely, and ask for two or three possible solutions.",
      promptKoHint: '체크인 후 에어컨 고장과 소음 문제를 정중히 설명하고 2~3가지 해결책을 요청하세요.',
    },
    q3Experience: {
      promptText:
        'That concludes the role-play. Tell me about a time when something went wrong during a trip or hotel stay in real life. What happened and how did you resolve it?',
      promptKoHint: '실제 여행이나 숙소에서 문제가 생겼던 과거 경험과 해결 과정을 말하세요.',
    },
  },
  {
    topicId: 'rp_friend_visit',
    topicLabelKo: '롤플레이: 친구 약속/집들이',
    topicLabelEn: 'Role-Play: Visiting a Friend',
    q1Ask: {
      promptText:
        "I'd like to give you a situation to act out. Your friend just moved into a new apartment and invited you over for dinner this weekend. Call your friend and ask three or four questions about the new place, directions, and what you should bring.",
      promptKoHint: '새 아파트로 이사한 친구에게 전화해 집, 찾아가는 길, 준비물 등 3~4가지를 질문하세요.',
    },
    q2Solve: {
      promptText:
        "Unfortunately, there is a problem. On the day of the dinner, something urgent came up at work or home, and you cannot arrive on time—or maybe you can't make it today at all. Leave a voicemail for your friend explaining the situation and offering two or three alternatives.",
      promptKoHint: '급한 일이 생겨 약속에 늦거나 못 가게 된 상황을 음성메시지로 남기고 2~3가지 대안을 제시하세요.',
    },
    q3Experience: {
      promptText:
        'Have you ever been late for an important appointment or missed a gathering with friends? Tell me what happened and how you made it up to them.',
      promptKoHint: '중요한 약속에 늦었거나 참석하지 못했던 실제 경험과 사후 대처를 말하세요.',
    },
  },
]

// Advanced Level 5-6 fallback 2-combos (Q14-Q15)
export const ADVANCED_FALLBACK_PAIRS: Array<{
  topicId: string
  topicLabelKo: string
  topicLabelEn: string
  pair: Array<{ questionType: ExamQuestionType; promptText: string; promptKoHint: string }>
}> = [
  {
    topicId: 'adv_lifestyle',
    topicLabelKo: '어드밴스드: 여가와 라이프스타일',
    topicLabelEn: 'Lifestyle & Leisure Trends',
    pair: [
      {
        questionType: 'comparison',
        promptText:
          'Compare how people in your country spend their free time today with how they spent their leisure time twenty years ago. What are the most noticeable changes?',
        promptKoHint: '20년 전과 오늘날 한국인들의 여가 생활 변화를 비교하세요.',
      },
      {
        questionType: 'issue_opinion',
        promptText:
          'Many people say that maintaining a healthy work-life balance is becoming both more important and more difficult in modern society. What is your opinion on this issue, and what changes would help?',
        promptKoHint: '현대 사회의 워라밸 이슈에 대한 본인 의견과 해결 방안을 말하세요.',
      },
    ],
  },
  {
    topicId: 'adv_tech_society',
    topicLabelKo: '어드밴스드: AI와 디지털 일상',
    topicLabelEn: 'Digital Life & AI',
    pair: [
      {
        questionType: 'comparison',
        promptText:
          'Compare how people used to gather information and learn new skills in the past with how they do so today using smartphones and AI tools.',
        promptKoHint: '과거와 현재의 정보 탐색 및 학습 방식 변화를 비교하세요.',
      },
      {
        questionType: 'issue_opinion',
        promptText:
          'What are some concerns people currently discuss in the news regarding smartphones, social media, or artificial intelligence? Share your perspective with specific reasons.',
        promptKoHint: '스마트폰·SNS·AI와 관련된 최근 사회적 우려와 본인 관점을 말하세요.',
      },
    ],
  },
]

function shuffle<T>(arr: T[]): T[] {
  const copy = [...arr]
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[copy[i], copy[j]] = [copy[j], copy[i]]
  }
  return copy
}

function getEligibleSurveyCombos(survey: BackgroundSurveyData): TopicCombo[] {
  const selectedIds = new Set<string>([
    ...survey.leisure,
    ...survey.hobbies,
    ...survey.sports,
    ...survey.travel,
  ])

  const matched: TopicCombo[] = []
  for (const [key, combo] of Object.entries(SURVEY_TOPIC_COMBOS)) {
    if (selectedIds.has(key)) {
      matched.push(combo)
    }
  }
  // Always include home; include work/school based on Part 1 & 2
  matched.push(SURVEY_TOPIC_COMBOS.home)
  if (survey.occupation !== 'no_work') {
    matched.push(SURVEY_TOPIC_COMBOS.work)
  }
  if (survey.isStudent !== 'no') {
    matched.push(SURVEY_TOPIC_COMBOS.school)
  }

  // Fallback if somehow too few matched
  if (matched.length < 3) {
    for (const fallbackKey of ['movies', 'cafe', 'music', 'parks']) {
      if (!matched.some((m) => m.topicId === fallbackKey)) {
        matched.push(SURVEY_TOPIC_COMBOS[fallbackKey])
      }
    }
  }
  return shuffle(matched)
}

/**
 * Assemble an authentic OPIc exam question sequence:
 * - Full mode (Lv 3-6): 15 questions
 *   Q1: Self-intro
 *   Q2-Q4: Survey Combo 1
 *   Q5-Q7: Survey Combo 2
 *   [Mid-Test Difficulty Adjustment after Q7]
 *   Q8-Q10: Survey Combo 3 or Unexpected Topic Combo
 *   Q11-Q13: Role-play 3-combo
 *   Q14-Q15: Advanced 2-combo (Comparison + Issue/Opinion)
 * - Full mode (Lv 1-2): 12 questions (no Q14-Q15, 2-question roleplay Q11-Q12)
 * - Mini mode: 5 questions (Q1 Intro, Q2 Description, Q3 Past Experience, Q4 Role-play Complication, Q5 Comparison/Opinion)
 */
export function assembleExamQuestions(params: {
  survey: BackgroundSurveyData
  level: number
  mode: 'full' | 'mini'
}): ExamQuestion[] {
  const { survey, level, mode } = params
  const surveyCombos = getEligibleSurveyCombos(survey)
  const unexpectedPool = shuffle(UNEXPECTED_TOPIC_COMBOS)
  const roleplayPool = shuffle(ROLEPLAY_COMBOS)

  const questions: ExamQuestion[] = []
  let num = 1

  // Q1: Self-Introduction
  questions.push({
    id: `q${num}`,
    number: num++,
    ...SELF_INTRO_QUESTION,
    isUnexpected: false,
    comboGroup: 0,
    difficulty: level,
  })

  if (mode === 'mini') {
    const c1 = surveyCombos[0]
    const rp = roleplayPool[0]
    const advTopic = surveyCombos.find((c) => c.advancedPair) ?? null
    const advFallback = shuffle(ADVANCED_FALLBACK_PAIRS)[0]

    // Q2: Description from survey
    questions.push({
      id: `q${num}`,
      number: num++,
      topicId: c1.topicId,
      topicLabelKo: c1.topicLabelKo,
      topicLabelEn: c1.topicLabelEn,
      isUnexpected: false,
      comboGroup: 1,
      questionType: c1.questions[0].questionType,
      promptText: c1.questions[0].promptText,
      promptKoHint: c1.questions[0].promptKoHint,
      difficulty: level,
    })
    // Q3: Past Experience from survey
    questions.push({
      id: `q${num}`,
      number: num++,
      topicId: c1.topicId,
      topicLabelKo: c1.topicLabelKo,
      topicLabelEn: c1.topicLabelEn,
      isUnexpected: false,
      comboGroup: 1,
      questionType: c1.questions[2].questionType,
      promptText: c1.questions[2].promptText,
      promptKoHint: c1.questions[2].promptKoHint,
      difficulty: level,
    })
    // Q4: Roleplay Problem Solving
    questions.push({
      id: `q${num}`,
      number: num++,
      topicId: rp.topicId,
      topicLabelKo: rp.topicLabelKo,
      topicLabelEn: rp.topicLabelEn,
      isUnexpected: false,
      comboGroup: 2,
      questionType: 'roleplay_solve',
      promptText: rp.q2Solve.promptText,
      promptKoHint: rp.q2Solve.promptKoHint,
      difficulty: level,
    })
    // Q5: Comparison / Issue
    const advQ = advTopic?.advancedPair?.[1] ?? advFallback.pair[1]
    questions.push({
      id: `q${num}`,
      number: num++,
      topicId: advTopic?.topicId ?? advFallback.topicId,
      topicLabelKo: advTopic?.topicLabelKo ?? advFallback.topicLabelKo,
      topicLabelEn: advTopic?.topicLabelEn ?? advFallback.topicLabelEn,
      isUnexpected: !advTopic,
      comboGroup: 3,
      questionType: advQ.questionType,
      promptText: advQ.promptText,
      promptKoHint: advQ.promptKoHint,
      difficulty: Math.min(6, level + 1),
    })

    return questions
  }

  // FULL EXAM
  // Q2-Q4: Survey Combo 1
  const combo1 = surveyCombos[0]
  for (const item of combo1.questions) {
    questions.push({
      id: `q${num}`,
      number: num++,
      topicId: combo1.topicId,
      topicLabelKo: combo1.topicLabelKo,
      topicLabelEn: combo1.topicLabelEn,
      isUnexpected: false,
      comboGroup: 1,
      questionType: item.questionType,
      promptText: item.promptText,
      promptKoHint: item.promptKoHint,
      difficulty: level,
    })
  }

  // Q5-Q7: Survey Combo 2
  const combo2 = surveyCombos[1] ?? surveyCombos[0]
  for (const item of combo2.questions) {
    questions.push({
      id: `q${num}`,
      number: num++,
      topicId: combo2.topicId,
      topicLabelKo: combo2.topicLabelKo,
      topicLabelEn: combo2.topicLabelEn,
      isUnexpected: false,
      comboGroup: 2,
      questionType: item.questionType,
      promptText: item.promptText,
      promptKoHint: item.promptKoHint,
      difficulty: level,
    })
  }

  // Second half built via helper so Mid-Test Re-adjustment after Q7 can dynamically regenerate Q8+
  const secondHalf = buildSecondHalfQuestions({
    survey,
    adjustedLevel: level,
    startNumber: num,
    usedTopicIds: new Set([combo1.topicId, combo2.topicId]),
    totalTarget: level <= 2 ? 12 : 15,
    unexpectedPool,
    roleplayPool,
  })

  return [...questions, ...secondHalf]
}

export function buildSecondHalfQuestions(params: {
  survey: BackgroundSurveyData
  adjustedLevel: number
  startNumber: number
  usedTopicIds: Set<string>
  totalTarget: number
  unexpectedPool?: TopicCombo[]
  roleplayPool?: RoleplayCombo[]
}): ExamQuestion[] {
  const { survey, adjustedLevel, startNumber, usedTopicIds, totalTarget } = params
  const surveyCombos = getEligibleSurveyCombos(survey).filter((c) => !usedTopicIds.has(c.topicId))
  const unexpected = (params.unexpectedPool ?? shuffle(UNEXPECTED_TOPIC_COMBOS))[0]
  const rp = (params.roleplayPool ?? shuffle(ROLEPLAY_COMBOS))[0]

  const secondHalf: ExamQuestion[] = []
  let num = startNumber

  // Q8-Q10: For level >= 4 use Unexpected (돌발) topic just like real OPIc; for lower levels use Survey topic
  const combo3 = adjustedLevel >= 4 || surveyCombos.length === 0 ? unexpected : surveyCombos[0]
  for (const item of combo3.questions) {
    secondHalf.push({
      id: `q${num}`,
      number: num++,
      topicId: combo3.topicId,
      topicLabelKo: combo3.topicLabelKo,
      topicLabelEn: combo3.topicLabelEn,
      isUnexpected: Boolean(combo3.isUnexpected),
      comboGroup: 3,
      questionType: item.questionType,
      promptText: item.promptText,
      promptKoHint: item.promptKoHint,
      difficulty: adjustedLevel,
    })
  }

  // Q11-Q13 (or Q11-Q12 for Lv 1-2): Role-play
  secondHalf.push({
    id: `q${num}`,
    number: num++,
    topicId: rp.topicId,
    topicLabelKo: rp.topicLabelKo,
    topicLabelEn: rp.topicLabelEn,
    isUnexpected: false,
    comboGroup: 4,
    questionType: 'roleplay_ask',
    promptText: rp.q1Ask.promptText,
    promptKoHint: rp.q1Ask.promptKoHint,
    difficulty: adjustedLevel,
  })
  secondHalf.push({
    id: `q${num}`,
    number: num++,
    topicId: rp.topicId,
    topicLabelKo: rp.topicLabelKo,
    topicLabelEn: rp.topicLabelEn,
    isUnexpected: false,
    comboGroup: 4,
    questionType: 'roleplay_solve',
    promptText: rp.q2Solve.promptText,
    promptKoHint: rp.q2Solve.promptKoHint,
    difficulty: adjustedLevel,
  })

  if (totalTarget <= 12) {
    return secondHalf
  }

  secondHalf.push({
    id: `q${num}`,
    number: num++,
    topicId: rp.topicId,
    topicLabelKo: rp.topicLabelKo,
    topicLabelEn: rp.topicLabelEn,
    isUnexpected: false,
    comboGroup: 4,
    questionType: 'roleplay_experience',
    promptText: rp.q3Experience.promptText,
    promptKoHint: rp.q3Experience.promptKoHint,
    difficulty: adjustedLevel,
  })

  // Q14-Q15: Advanced 2-combo (Comparison + Social Issue/Opinion)
  const advFromSurvey = surveyCombos.find((c) => c.advancedPair)
  const advFallback = shuffle(ADVANCED_FALLBACK_PAIRS)[0]
  const pairItems = advFromSurvey?.advancedPair ?? advFallback.pair
  const advTopicId = advFromSurvey?.topicId ?? advFallback.topicId
  const advTopicKo = advFromSurvey?.topicLabelKo ?? advFallback.topicLabelKo
  const advTopicEn = advFromSurvey?.topicLabelEn ?? advFallback.topicLabelEn

  for (const item of pairItems) {
    secondHalf.push({
      id: `q${num}`,
      number: num++,
      topicId: advTopicId,
      topicLabelKo: advTopicKo,
      topicLabelEn: advTopicEn,
      isUnexpected: !advFromSurvey,
      comboGroup: 5,
      questionType: item.questionType,
      promptText: item.promptText,
      promptKoHint: item.promptKoHint,
      difficulty: Math.min(6, adjustedLevel + 1),
    })
  }

  return secondHalf
}

export const ALL_SCRIPT_TOPICS: Array<{
  topicId: string
  topicLabelKo: string
  topicLabelEn: string
  group: '서베이 주제' | '돌발 주제' | '롤플레이'
  samplePrompts: Partial<Record<ExamQuestionType, string>>
}> = [
  ...Object.values(SURVEY_TOPIC_COMBOS).map((c) => ({
    topicId: c.topicId,
    topicLabelKo: c.topicLabelKo,
    topicLabelEn: c.topicLabelEn,
    group: '서베이 주제' as const,
    samplePrompts: {
      description: c.questions[0]?.promptText,
      routine: c.questions[1]?.promptText,
      past_experience: c.questions[2]?.promptText,
      comparison: c.advancedPair?.[0]?.promptText,
      issue_opinion: c.advancedPair?.[1]?.promptText,
    },
  })),
  ...UNEXPECTED_TOPIC_COMBOS.map((c) => ({
    topicId: c.topicId,
    topicLabelKo: c.topicLabelKo.replace(/^돌발:\s*/, ''),
    topicLabelEn: c.topicLabelEn,
    group: '돌발 주제' as const,
    samplePrompts: {
      description: c.questions[0]?.promptText,
      routine: c.questions[1]?.promptText,
      past_experience: c.questions[2]?.promptText,
    },
  })),
  ...ROLEPLAY_COMBOS.map((rp) => ({
    topicId: rp.topicId,
    topicLabelKo: rp.topicLabelKo.replace(/^롤플레이:\s*/, ''),
    topicLabelEn: rp.topicLabelEn,
    group: '롤플레이' as const,
    samplePrompts: {
      roleplay_ask: rp.q1Ask.promptText,
      roleplay_solve: rp.q2Solve.promptText,
      roleplay_experience: rp.q3Experience.promptText,
    },
  })),
]

export const QUESTION_TYPE_LABELS: Record<ExamQuestionType, string> = {
  intro: '자기소개',
  description: '묘사하기 (Description)',
  routine: '루틴 / 습관 (Routine)',
  past_experience: '과거 경험 (Past Story)',
  comparison: '과거 vs 현재 비교',
  roleplay_ask: '롤플레이: 질문하기 (Q11)',
  roleplay_solve: '롤플레이: 대안 제시 (Q12)',
  roleplay_experience: '롤플레이: 관련 경험 (Q13)',
  issue_opinion: '이슈 / 의견 (Q15)',
}
