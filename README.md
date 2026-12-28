# Blitz

가상 코인을 이용하는 카지노 테마 게임입니다. 실제 돈이나 현금성 보상과 무관한 게임 내 재화입니다.

- [게임 실행](https://semicolonxss.github.io/Blitz/)
- [Formwheel Hub](https://semicolonxss.github.io/Formwheel/)

## 🎮 게임 가이드

**Blitz Casino** — 가상 코인을 이용하는 카지노 테마 게임입니다. 실제 돈이나 현금성 보상과 무관한 게임 내 재화입니다.

### 플레이 방법

1. 로그인 및 게임 내 코인 확인
2. 미니게임 선택
3. 게임 결과 확인
4. 내역 및 일일 보상 확인

### 주요 기능

- 게임 내 코인
- 일일 보상
- 미니게임

> 구체적인 지원 모드와 버튼 이름은 배포 버전에 따라 달라질 수 있습니다.

## Formwheel 계정

Formwheel에 이미 로그인한 브라우저에서는 같은 Firebase UID로 자동 연결됩니다.
새로운 Blitz 전용 계정을 만들지 않으며, 기존 이메일 계정은 이메일 로그인으로
계속 이용할 수 있습니다. 다른 계정의 기록을 합치거나 이전하지 않습니다.
게임 기록과 가상 칩은 Blitz 전용 비공개 경로에 보관되며,
공개 순위는 서버 검증 전까지 갱신하지 않습니다. Formwheel 계정 로그아웃은
같은 브라우저의 Formwheel 로그인에도 적용됩니다.

격리된 브라우저 회귀 테스트:
`node tests/formwheel-login.browser.cjs` (Playwright Chromium 필요).
