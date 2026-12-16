# SpeakDrill — OPIc 실전 훈련 웹 앱

OpenRouter BYOK(Audio STT + LLM)와 OS/브라우저 기본 TTS를 사용하는 순수 프론트엔드(SPA) OPIc 훈련 앱입니다.

## 주요 기능

- **실전 OPIc 모의시험 + 채점 · 예상 등급 · 약점 분석**
  - 실제 OPIc 시험과 동일한 절차 및 인터페이스: 배경 설문(12개 이상 검증) → 자가 난이도(Lv.1~6 + 샘플 TTS) → 장비 점검 → 면접관 Ava 화면(5초 1회 Replay 제한, 비프음 후 자동 녹음, 24세그먼트 VU 미터, 1~15 문항 진행표, 7번 후 난이도 재조정)
  - ACTFL 기준 예상 등급(`NL`~`AL`), 5대 영역 레이더 차트, 5대 취약 문법 오류 분포, 문항별 녹음 재생·전사·첨삭·업그레이드 모범 답안
- **맞춤 스크립트 생성 & 쉐도잉 스튜디오**
  - 서베이·돌발·롤플레이 주제 + 내 실제 경험 키워드로 구어체 스크립트 생성
  - OS TTS 문장별 쉐도잉, 문법/암기 빈칸 모드, STT 말하기 일치도 체크
- **5대 취약 문법 집중 훈련**
  - **시제 · 관사 · 전치사 · 가산/불가산명사 · 단수/복수** 집중 드릴
  - 한→영 스피킹 드릴, 오류 교정 스피킹, 초스피드 반사 퀴즈(오프라인 내장 40문항 + AI 무한 생성), 내 모의시험 오답 복습

## 기술 구조

- **백엔드 없음 (100% Static SPA)**: React 19 + TypeScript + Vite + Tailwind CSS
- **STT / LLM**: OpenRouter BYOK (`input_audio` 16kHz PCM WAV 원음 전사 + LLM 채점/생성, 선택적으로 브라우저 Web Speech STT 지원)
- **TTS**: OS/브라우저 내장 `window.speechSynthesis`
- **저장소**: 브라우저 `localStorage`(설정·스크립트·진도) + `IndexedDB`(녹음 WAV·모의시험 기록)

## 실행

```bash
pnpm install
pnpm dev
```

실행 후 **[설정 (BYOK / TTS)]** 메뉴에서 OpenRouter API 키를 입력하면 모든 AI 기능이 활성화됩니다.
