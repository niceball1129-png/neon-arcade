(function () {
  window.Arcade = window.Arcade || {};

  const CONFIGS = {
    snake: {
      options: [
        {
          key: 'difficulty',
          label: '난이도 (속도)',
          default: 'normal',
          choices: [
            { value: 'easy', label: '쉬움', sub: '느린 속도 · 0.9x' },
            { value: 'normal', label: '보통', sub: '표준 속도 · 1.0x' },
            { value: 'hard', label: '어려움', sub: '빠른 속도 · 1.4x' }
          ]
        },
        {
          key: 'wallMode',
          label: '벽 규칙',
          default: 'classic',
          choices: [
            { value: 'classic', label: '클래식 벽', sub: '충돌 시 종료 · 1.2x' },
            { value: 'portal', label: '포털 통과', sub: '반대편으로 이동' }
          ]
        },
        {
          key: 'bonusStar',
          label: '황금 보너스 별',
          default: 'on',
          choices: [
            { value: 'on', label: '켜기', sub: '5개마다 출현' },
            { value: 'off', label: '끄기', sub: '순수 클래식' }
          ]
        }
      ]
    },

    breakout: {
      options: [
        {
          key: 'difficulty',
          label: '난이도',
          default: 'normal',
          choices: [
            { value: 'easy', label: '쉬움', sub: '생명 5 · 넓은 패들' },
            { value: 'normal', label: '보통', sub: '생명 3 · 표준 속도' },
            { value: 'hard', label: '어려움', sub: '생명 2 · 고속 · 1.5x' }
          ]
        },
        {
          key: 'startStage',
          label: '시작 스테이지',
          default: '1',
          choices: [
            { value: '1', label: 'Stage 1', sub: '네온 월' },
            { value: '2', label: 'Stage 2', sub: '다이아몬드' },
            { value: '3', label: 'Stage 3', sub: '인베이더' },
            { value: '4', label: 'Stage 4', sub: '사이버 웨이브' }
          ]
        },
        {
          key: 'powerups',
          label: '파워업 드롭',
          default: 'normal',
          choices: [
            { value: 'high', label: '풍부함', sub: '드롭 확률 35%' },
            { value: 'normal', label: '보통', sub: '드롭 확률 20%' },
            { value: 'none', label: '없음', sub: '순수 실력 · 1.25x' }
          ]
        }
      ]
    },

    game2048: {
      options: [
        {
          key: 'mode',
          label: '보드 & 난이도',
          default: 'classic',
          choices: [
            { value: '5x5', label: '여유 (5×5)', sub: '넓은 보드 · 쉬움' },
            { value: 'classic', label: '클래식 (4×4)', sub: '표준 규칙 · Undo 5회' },
            { value: 'hardcore', label: '챌린지 (4×4)', sub: 'Undo 불가 · 1.25x' }
          ]
        },
        {
          key: 'startBoost',
          label: '초기 타일 배치',
          default: 'standard',
          choices: [
            { value: 'standard', label: '표준 시작', sub: '타일 2개로 시작' },
            { value: 'boost', label: '빠른 전개', sub: '4·8 타일 포함 시작' }
          ]
        }
      ]
    },

    rhythm: {
      options: [
        {
          key: 'track',
          label: '트랙 & 난이도',
          default: '0',
          choices: [
            { value: '0', label: 'Midnight Chill', sub: '쉬움 ★☆☆ · 108 BPM' },
            { value: '1', label: 'Arcade Pulse', sub: '보통 ★★☆ · 128 BPM' },
            { value: '2', label: 'Cyber Overdrive', sub: '어려움 ★★★ · 148 BPM' }
          ]
        },
        {
          key: 'noteSpeed',
          label: '노트 낙하 속도',
          default: 'normal',
          choices: [
            { value: 'slow', label: '느리게', sub: '0.8x 스크롤' },
            { value: 'normal', label: '표준', sub: '1.0x 스크롤' },
            { value: 'fast', label: '빠르게', sub: '1.3x 스크롤' }
          ]
        },
        {
          key: 'judge',
          label: '판정 엄격도',
          default: 'normal',
          choices: [
            { value: 'relaxed', label: '넉넉함', sub: '초보자 추천' },
            { value: 'normal', label: '표준', sub: '기본 판정' },
            { value: 'strict', label: '엄격함', sub: '정밀 판정 · 1.3x' }
          ]
        }
      ]
    },

    dodge: {
      options: [
        {
          key: 'difficulty',
          label: '난이도',
          default: 'normal',
          choices: [
            { value: 'easy', label: '쉬움', sub: '실드 5 · 완만한 탄막' },
            { value: 'normal', label: '보통', sub: '실드 3 · 표준 탄막' },
            { value: 'hard', label: '어려움', sub: '실드 2 · 극한 · 1.5x' }
          ]
        },
        {
          key: 'inputMode',
          label: '조작 방식',
          default: 'hybrid',
          choices: [
            { value: 'hybrid', label: '마우스 + 키보드', sub: '자유롭게 전환' },
            { value: 'keyboard', label: '키보드 전용', sub: 'WASD / 방향키' }
          ]
        },
        {
          key: 'startNova',
          label: '시작 NOVA 충전',
          default: '50',
          choices: [
            { value: '0', label: '0%', sub: '처음부터 충전' },
            { value: '50', label: '50%', sub: '기본 절반 충전' },
            { value: '100', label: '100%', sub: '즉시 충격파 준비' }
          ]
        }
      ]
    },

    tetris: {
      options: [
        {
          key: 'difficulty',
          label: '난이도 (시작 속도)',
          default: 'normal',
          choices: [
            { value: 'easy', label: '쉬움 (LV.1)', sub: '천천히 시작' },
            { value: 'normal', label: '보통 (LV.3)', sub: '적당한 속도' },
            { value: 'hard', label: '어려움 (LV.6)', sub: '고속 낙하 · 1.4x' }
          ]
        },
        {
          key: 'ghost',
          label: '고스트 프리뷰',
          default: 'on',
          choices: [
            { value: 'on', label: '켜기', sub: '착지 위치 표시' },
            { value: 'off', label: '끄기', sub: '클래식 모드' }
          ]
        },
        {
          key: 'hold',
          label: '블록 홀드 (C)',
          default: 'on',
          choices: [
            { value: 'on', label: '허용', sub: '블록 보관 가능' },
            { value: 'off', label: '금지', sub: '하드코어' }
          ]
        }
      ]
    },

    minesweeper: {
      options: [
        {
          key: 'difficulty',
          label: '난이도 (보드 크기)',
          default: 'easy',
          choices: [
            { value: 'easy', label: '초급 9×9', sub: '지뢰 10개 · 입문' },
            { value: 'medium', label: '중급 14×14', sub: '지뢰 30개 · 1.8x' },
            { value: 'hard', label: '고급 18×14', sub: '지뢰 48개 · 2.8x' }
          ]
        },
        {
          key: 'clickMode',
          label: '기본 클릭 동작',
          default: 'open',
          choices: [
            { value: 'open', label: '⛏️ 열기 우선', sub: '우클릭으로 깃발' },
            { value: 'flag', label: '🚩 깃발 우선', sub: '터치·트랙패드 편리' }
          ]
        }
      ]
    },

    survivor: {
      options: [
        {
          key: 'difficulty',
          label: '난이도',
          default: 'normal',
          choices: [
            { value: 'easy', label: '쉬움', sub: 'HP 140 · 약한 적' },
            { value: 'normal', label: '보통', sub: 'HP 100 · 표준 웨이브' },
            { value: 'hard', label: '어려움', sub: 'HP 80 · 폭주 · 1.5x' }
          ]
        },
        {
          key: 'startWeapon',
          label: '시작 무기',
          default: 'bolt',
          choices: [
            { value: 'bolt', label: '🔫 플라즈마 볼트', sub: '원거리 유도 사격' },
            { value: 'orbit', label: '🌀 오비탈 블레이드', sub: '근접 회전 칼날' },
            { value: 'lightning', label: '⚡ 체인 라이트닝', sub: '다중 연쇄 번개' },
            { value: 'pulse', label: '💥 노바 펄스', sub: '주변 광역 충격파' }
          ]
        },
        {
          key: 'inputMode',
          label: '이동 방식',
          default: 'keyboard',
          choices: [
            { value: 'keyboard', label: 'WASD / 방향키', sub: '정밀 조작' },
            { value: 'mouse', label: '마우스 따라가기', sub: '한 손 플레이' }
          ]
        }
      ]
    },

    flappy: {
      options: [
        {
          key: 'difficulty',
          label: '난이도',
          default: 'normal',
          choices: [
            { value: 'easy', label: '쉬움', sub: '넓은 틈 · 부드러운 중력' },
            { value: 'normal', label: '보통', sub: '클래식 밸런스' },
            { value: 'hard', label: '어려움 (터보)', sub: '고속 · 좁은 틈 · 1.5x' }
          ]
        },
        {
          key: 'movingPipes',
          label: '움직이는 파이프',
          default: 'late',
          choices: [
            { value: 'late', label: '6게이트 이후', sub: '점진적 도전' },
            { value: 'always', label: '처음부터', sub: '짜릿한 난이도' },
            { value: 'off', label: '끄기', sub: '고정 파이프만' }
          ]
        }
      ]
    },

    aimrush: {
      options: [
        {
          key: 'difficulty',
          label: '난이도 (타겟 크기·속도)',
          default: 'normal',
          choices: [
            { value: 'easy', label: '쉬움', sub: '큰 타겟 · 여유 수명' },
            { value: 'normal', label: '보통', sub: '표준 크기 & 속도' },
            { value: 'hard', label: '어려움', sub: '작고 빠름 · 1.5x' }
          ]
        },
        {
          key: 'duration',
          label: '제한 시간',
          default: '30',
          choices: [
            { value: '30', label: '30초 스프린트', sub: '단기 집중전' },
            { value: '60', label: '60초 마라톤', sub: '지속력 도전' }
          ]
        },
        {
          key: 'bombs',
          label: '방해 폭탄 (✕)',
          default: 'on',
          choices: [
            { value: 'on', label: '켜기', sub: '폭탄 피하기 포함' },
            { value: 'off', label: '끄기', sub: '순수 에임 연습' }
          ]
        }
      ]
    },

    pong: {
      options: [
        {
          key: 'mode',
          label: '대전 모드 & AI 난이도',
          default: 'normal',
          choices: [
            { value: 'easy', label: 'AI 쉬움', sub: '입문자용 · 0.85x' },
            { value: 'normal', label: 'AI 보통', sub: '표준 대결 · 1.0x' },
            { value: 'hard', label: 'AI 어려움', sub: '고속 예측 AI · 1.5x' },
            { value: '2p', label: '2P 로컬 대전', sub: 'W/S vs ↑/↓' }
          ]
        },
        {
          key: 'winScore',
          label: '승리 목표 점수',
          default: '7',
          choices: [
            { value: '5', label: '5점 선취', sub: '빠른 단판' },
            { value: '7', label: '7점 선취', sub: '표준 매치' },
            { value: '11', label: '11점 선취', sub: '풀세트 승부' }
          ]
        },
        {
          key: 'boostGate',
          label: '중앙 부스트 게이트',
          default: 'on',
          choices: [
            { value: 'on', label: '켜기', sub: '통과 시 공 초가속!' },
            { value: 'off', label: '끄기', sub: '클래식 핑퐁' }
          ]
        }
      ]
    },

    invaders: {
      options: [
        {
          key: 'difficulty',
          label: '난이도',
          default: 'normal',
          choices: [
            { value: 'easy', label: '쉬움', sub: '생명 5 · 느린 탄' },
            { value: 'normal', label: '보통', sub: '생명 3 · 표준 웨이브' },
            { value: 'hard', label: '어려움', sub: '생명 2 · 맹공 · 1.5x' }
          ]
        },
        {
          key: 'fireMode',
          label: '발사 방식',
          default: 'auto',
          choices: [
            { value: 'auto', label: '자동 연사', sub: '이동과 회피에 집중' },
            { value: 'manual', label: '수동 발사', sub: 'Space / 클릭 사격' }
          ]
        },
        {
          key: 'shields',
          label: '에너지 방어막',
          default: 'on',
          choices: [
            { value: 'on', label: '켜기 (3개)', sub: '적 탄막 방어' },
            { value: 'off', label: '끄기', sub: '하드코어 · 1.3x' }
          ]
        }
      ]
    },

    memory: {
      options: [
        {
          key: 'pads',
          label: '보드 크기 (난이도)',
          default: '4',
          choices: [
            { value: '4', label: '4패드 (2×2)', sub: '클래식 · 1.0x' },
            { value: '6', label: '6패드 (3×2)', sub: '중급 · 1.4x' },
            { value: '9', label: '9패드 (3×3)', sub: '마스터 · 2.0x' }
          ]
        },
        {
          key: 'speed',
          label: '패턴 재생 속도',
          default: 'normal',
          choices: [
            { value: 'slow', label: '느림', sub: '여유롭게 암기' },
            { value: 'normal', label: '보통', sub: '표준 템포' },
            { value: 'fast', label: '빠름', sub: '초고속 · 1.3x' }
          ]
        },
        {
          key: 'direction',
          label: '입력 순서 규칙',
          default: 'normal',
          choices: [
            { value: 'normal', label: '표준 순서', sub: '본 순서대로 입력' },
            { value: 'reverse', label: '🔄 리버스 (역순)', sub: '거꾸로 입력 · 1.6x' }
          ]
        }
      ]
    },

    reversi: {
      options: [
        {
          key: 'mode',
          label: '대전 모드 & AI 난이도',
          default: 'normal',
          choices: [
            { value: 'easy', label: 'AI 쉬움', sub: '입문 연습용' },
            { value: 'normal', label: 'AI 보통', sub: '위치 전략형 AI' },
            { value: 'hard', label: 'AI 어려움', sub: '3수 앞 탐색 · 1.6x' },
            { value: '2p', label: '2P 로컬 대전', sub: '번갈아 클릭 대결' }
          ]
        },
        {
          key: 'hints',
          label: '착수 가능 위치 힌트',
          default: 'on',
          choices: [
            { value: 'on', label: '켜기', sub: '둘 수 있는 칸 표시' },
            { value: 'off', label: '끄기', sub: '실전 감각 모드' }
          ]
        },
        {
          key: 'firstTurn',
          label: '선공 선택 (AI전)',
          default: 'player',
          choices: [
            { value: 'player', label: '플레이어 선공', sub: '시안(먼저 착수)' },
            { value: 'ai', label: 'AI 선공', sub: '마젠타(후공 도전)' }
          ]
        }
      ]
    },

    clicker: {
      options: [
        {
          key: 'mode',
          label: '게임 모드',
          default: '90',
          choices: [
            { value: '90', label: '90초 러시', sub: '단기 고득점 경쟁' },
            { value: '180', label: '3분 챌린지', sub: '대규모 발전망 구축' },
            { value: 'endless', label: '무한 타이쿤', sub: '시간제한 없이 자유 육성' }
          ]
        },
        {
          key: 'startBoost',
          label: '시작 지원',
          default: 'standard',
          choices: [
            { value: 'standard', label: '기본 시작', sub: '0⚡부터 시작' },
            { value: 'boost', label: '스타터 팩', sub: '120⚡ 보유하고 시작' }
          ]
        }
      ]
    },

    stack: {
      options: [
        {
          key: 'difficulty',
          label: '난이도 (이동 속도)',
          default: 'normal',
          choices: [
            { value: 'easy', label: '쉬움', sub: '천천히 이동 · 0.85x' },
            { value: 'normal', label: '보통', sub: '표준 속도 · 1.0x' },
            { value: 'hard', label: '어려움', sub: '초고속 · 1.5x' }
          ]
        },
        {
          key: 'precision',
          label: 'PERFECT 판정 여유',
          default: 'normal',
          choices: [
            { value: 'relaxed', label: '넉넉함', sub: '콤보 유지 쉬움' },
            { value: 'normal', label: '표준', sub: '기본 판정' },
            { value: 'strict', label: '정밀', sub: '칼타이밍 · 1.3x' }
          ]
        }
      ]
    },

    runner: {
      options: [
        {
          key: 'difficulty',
          label: '난이도 (주행 속도)',
          default: 'normal',
          choices: [
            { value: 'easy', label: '쉬움', sub: '느긋한 페이스 · 0.85x' },
            { value: 'normal', label: '보통', sub: '표준 질주 · 1.0x' },
            { value: 'hard', label: '어려움 (하이퍼)', sub: '초고속 질주 · 1.5x' }
          ]
        },
        {
          key: 'doubleJump',
          label: '더블 점프',
          default: 'on',
          choices: [
            { value: 'on', label: '허용 (2단 점프)', sub: '화려한 공중 회피' },
            { value: 'off', label: '금지 (원점프)', sub: '클래식 하드코어 · 1.3x' }
          ]
        }
      ]
    },

    gomoku: {
      options: [
        {
          key: 'mode',
          label: '대전 모드 & AI 난이도',
          default: 'normal',
          choices: [
            { value: 'easy', label: 'AI 쉬움', sub: '가벼운 대국 · 0.85x' },
            { value: 'normal', label: 'AI 보통', sub: '공격·수비 균형 AI' },
            { value: 'hard', label: 'AI 어려움', sub: '위협·쌍삼 탐색 · 1.6x' },
            { value: '2p', label: '2P 로컬 대전', sub: '번갈아 5목 대결' }
          ]
        },
        {
          key: 'boardSize',
          label: '오목판 크기',
          default: '13',
          choices: [
            { value: '13', label: '13×13 (빠른 대국)', sub: '모바일 터치 추천' },
            { value: '15', label: '15×15 (정식판)', sub: '클래식 오목판' }
          ]
        },
        {
          key: 'firstTurn',
          label: '선공 선택 (AI전)',
          default: 'player',
          choices: [
            { value: 'player', label: '플레이어 선공', sub: '시안 먼저 착수' },
            { value: 'ai', label: 'AI 선공', sub: '핑크 후공 도전' }
          ]
        }
      ]
    },

    cardmatch: {
      options: [
        {
          key: 'difficulty',
          label: '난이도 (카드 수)',
          default: 'normal',
          choices: [
            { value: 'easy', label: '쉬움 4×3', sub: '6쌍 · 가볍게 시작' },
            { value: 'normal', label: '보통 4×4', sub: '8쌍 · 표준 퍼즐' },
            { value: 'hard', label: '어려움 5×4', sub: '10쌍 · 1.6x' }
          ]
        },
        {
          key: 'preview',
          label: '시작 전 2초 미리보기',
          default: 'on',
          choices: [
            { value: 'on', label: '켜기', sub: '2초 동안 전체 공개' },
            { value: 'off', label: '끄기', sub: '암기력 도전 · 1.3x' }
          ]
        }
      ]
    },

    whack: {
      options: [
        {
          key: 'difficulty',
          label: '난이도 (출현 속도)',
          default: 'normal',
          choices: [
            { value: 'easy', label: '쉬움', sub: '여유로운 출현 · 0.85x' },
            { value: 'normal', label: '보통', sub: '표준 속도 · 1.0x' },
            { value: 'hard', label: '어려움', sub: '초고속 다중 출현 · 1.5x' }
          ]
        },
        {
          key: 'duration',
          label: '제한 시간',
          default: '30',
          choices: [
            { value: '30', label: '30초 러시', sub: '단기 폭발전' },
            { value: '60', label: '60초 마라톤', sub: '집중력 승부' }
          ]
        },
        {
          key: 'bombs',
          label: '폭탄 봇 (💣)',
          default: 'on',
          choices: [
            { value: 'on', label: '켜기', sub: '폭탄 피하기 포함' },
            { value: 'off', label: '끄기', sub: '순수 스피드전' }
          ]
        }
      ]
    }
  };

  window.Arcade.Configs = {
    getSchema: function (gameId) {
      return CONFIGS[gameId] || { options: [] };
    },
    getDefaults: function (gameId) {
      const schema = CONFIGS[gameId];
      const out = {};
      if (schema && Array.isArray(schema.options)) {
        schema.options.forEach(function (opt) {
          out[opt.key] = opt.default;
        });
      }
      // Platform-smart defaults for Mobile Mode
      if (window.Arcade && typeof window.Arcade.isMobileMode === 'function' && window.Arcade.isMobileMode()) {
        if (gameId === 'survivor') out.inputMode = 'mouse';
        if (gameId === 'dodge') out.inputMode = 'hybrid';
        if (gameId === 'invaders') out.fireMode = 'auto';
      }
      return out;
    },
    merge: function (gameId, partial) {
      return Object.assign(this.getDefaults(gameId), partial || {});
    }
  };
})();
