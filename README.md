# 내 삶 대시보드

모바일 우선 PWA 대시보드. 날씨·미세먼지·뉴스·정부지원사업을 한 화면에 모으고,
지금 화면의 데이터를 읽은 AI 비서에게 일을 시킬 수 있습니다.

- 앱: <https://myyou00.github.io/my-life-dashboard/>
- 저장소: <https://github.com/myyou00/my-life-dashboard>
- 설치: Android Chrome에서 위 주소를 연 뒤 ⋮ → **앱 설치**(또는 홈 화면에 추가)

## 바로 되는 것 / 키가 필요한 것

| 영역 | 쓰는 데이터 | 키 없이 동작? |
| --- | --- | --- |
| 날씨 | Open-Meteo Forecast API | ✅ 바로 됨 |
| 미세먼지·대기질 | Open-Meteo Air Quality API | ✅ 바로 됨 |
| 뉴스 | Google 뉴스 RSS (rss2json, 오래된 기사뿐이면 공개 프록시로 한 번 더 확인) | ✅ 바로 됨 |
| 지원사업(보조금24) | `api.odcloud.kr/api/gov24/v3/serviceList` | 🔑 data.go.kr 인증키 |
| 기상청 단기예보 (선택) | `apis.data.go.kr` 단기예보 조회서비스 | 🔑 data.go.kr 인증키 + 활용신청 |
| 에어코리아 측정소 (선택) | `apis.data.go.kr` 대기질 | 🔑 data.go.kr 인증키 + 측정소 이름 |
| AI 비서 | OpenAI Chat Completions · Google Gemini `generateContent` | 🔑 OpenAI **또는** Gemini API 키 |

키는 **브라우저 `localStorage`에만** 저장됩니다. 저장소나 서버로 전송되지 않으며,
요청은 각 서비스(Open-Meteo·rss2json·data.go.kr·OpenAI·Gemini)로 브라우저에서 직접 나갑니다.

## 키 발급

### 1) data.go.kr (보조금24)

1. <https://www.data.go.kr/data/15113968/openapi.do> — 행정안전부_대한민국 공공서비스(혜택) 정보 → **활용신청** (무료)
2. 마이페이지 → **일반 인증키(Encoding)** 복사
3. 앱 → 설정 → API 키 → `data.go.kr 인증키`에 붙여 넣고 저장

기상청 단기예보까지 쓰려면 같은 키로 「기상청_단기예보 ((구)_동네예보) 조회서비스」도 활용신청해야 합니다.
승인되지 않은 API는 해당 카드에 오류와 안내 문구가 표시됩니다.

### 2) OpenAI

<https://platform.openai.com/api-keys>에서 키를 만들고 앱 → 설정(또는 비서 탭)에 저장합니다.
모델은 `gpt-4o-mini`(기본, 저렴) / `gpt-4.1-mini` / `gpt-4.1` / `gpt-4o` 중에서 고르거나 직접 입력할 수 있습니다.

### 3) Google Gemini (무료 한도)

<https://aistudio.google.com/app/apikey>에서 무료 키를 만들고 앱 → 설정 → API 키 → **Gemini API 키**에 저장합니다.
비서 탭이나 설정 탭의 **제공자**를 `Google Gemini`로 바꾸면 Gemini로 답합니다.
기본 모델은 `gemini-3.8-flash`이고, `gemini-3.5-flash`·`gemini-2.5-flash` 또는 직접 입력을 쓸 수 있습니다.
예전에 저장한 `gemini-2.5-flash`·`gemini-2.0-flash`는 Google이 신규 키에 제공을 중단해, 앱이 처음 열릴 때 최신 모델로 자동으로 옮깁니다.
`연결 테스트`를 누르면 키로 쓸 수 있는 모델(`generateContent` 지원)을 확인해 지금 모델을 쓸 수 없을 때 최신 모델로 바꿔 줍니다.
무료 사용량 한도를 넘으면 안내 문구가 뜨고 잠시 뒤 다시 시도하면 됩니다.

## 오늘 요약 복사

비서 탭 맨 위의 **📋 오늘 요약 복사 (Claude 앱용)** 를 누르면 지금 화면의 날씨·주간 예보, 미세먼지와 추세,
주요 뉴스, 지원사업 매칭, 알림 현황, 비서 입력창에 적어 둔 메모를 정돈된 한국어 텍스트로 클립보드에 복사합니다.
클립보드 권한을 쓸 수 없는 환경에서는 같은 내용을 비서 입력창에 넣어 주므로 길게 눌러 복사하면 됩니다.

## 화면

- **홈** — 현재 날씨·체감·습도·바람, 시간별 12시간, 7일 예보(기온 막대),
  미세먼지 PM2.5/PM10 등급과 6시간 추세, 추세 알림 배지
- **뉴스** — 주요·경제·기술·세계·스포츠 Google 뉴스 헤드라인
- **지원사업** — 보조금24 목록, 검색, 분야 필터, 관심 키워드만 보기, 더 보기(페이지)
- **비서** — 오늘 요약 복사(Claude 앱용), 제공자(OpenAI·Gemini)와 모델 선택, 대시보드 데이터를 시스템 프롬프트에 자동 포함, 빠른 질문 칩, 대화 저장
- **설정** — 위치 검색/현재 위치, AI 제공자와 API 키(OpenAI·Gemini·data.go.kr)와 연결 테스트(OpenAI·Gemini), 알림 기준(초미세먼지·미세먼지·일교차·강수확률),
  관심 키워드, 휴대폰 알림 권한, 앱 설치, 저장 데이터 초기화

## 알림 기준

설정에서 네 가지 임계값과 관심 키워드를 정하면 홈 상단·알림 목록에 배지로 표시되고,
브라우저 알림을 허용한 경우 하루 한 번 같은 항목은 휴대폰 알림으로도 보냅니다.

- 초미세먼지 나쁨 기준 (기본 36㎍/㎥), 미세먼지 나쁨 기준 (기본 81㎍/㎥)
- 일교차 (기본 10℃), 강수확률 (기본 60%)
- 관심 키워드 (기본 `육아, 주거, 청년`) → 지원사업 매칭 건수

## 개발

빌드 도구 없음. 정적 파일 그대로 GitHub Pages에서 동작합니다.

```
index.html            화면 구조
styles.css            스타일 (라이트/다크 자동)
app.js                모든 로직 (fetch, 렌더, 저장, 알림)
manifest.webmanifest  PWA 매니페스트
sw.js                 서비스 워커 (앱 화면만 캐시, API 응답은 캐시하지 않음)
icon.svg              아이콘 원본
icons/                PNG 아이콘 (192/512/maskable)
tools/make-icons.py   아이콘 재생성 스크립트 (Pillow)
```

로컬에서 보려면 아무 정적 서버나 사용합니다.

```bash
python3 -m http.server 8080   # http://localhost:8080
```

서비스 워커는 `https://` 또는 `localhost`에서만 등록됩니다.

릴리스할 때는 세 곳의 버전을 같은 번호로 올립니다: `app.js`의 `VERSION`, `sw.js`의 `CACHE`,
그리고 `index.html`의 `styles.css?v=` · `app.js?v=` 쿼리. 쿼리가 바뀌면 이미 설치된 앱이
서비스 워커 캐시에 남은 옛 `app.js`를 물고 새 화면만 여는 일 없이 새 파일을 받습니다.

## 개인정보·보안

- 저장소에 비밀키를 커밋하지 않습니다. 키 입력란은 `type="password"`이며 저장 위치는 `localStorage`뿐입니다.
- 앱을 공용 기기에서 쓰지 마세요. 기기를 넘길 때는 설정 → **저장된 데이터 모두 지우기**로 키를 삭제하세요.
- 뉴스는 CORS 프록시(rss2json, 필요 시 allorigins/codetabs)를 거치므로, 그 요청에는 키가 실리지 않습니다.
- data.go.kr·OpenAI·Gemini 요청은 브라우저에서 해당 서비스로 직접 갑니다(중간 서버 없음).
