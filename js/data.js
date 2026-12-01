/* OVERCLOCK SURVIVOR — data layer
 * 모든 밸런스 수치·문구는 이 파일에서 조정합니다. (외부 라이브러리 없음)
 */
(function () {
  'use strict';
  const NS = (window.NS = window.NS || {});

  NS.CONFIG = {
    worldW: 2600,
    worldH: 2000,
    playerR: 13,
    playerSpeed: 208,
    playerHp: 100,
    dashSpeed: 800,
    dashTime: 0.16,
    dashCd: 2.35,
    invulnTime: 1.0,
    magnetR: 110,
    pickupR: 22,
    maxWeapons: 6,
    enemyCap: 240,
    boss1At: 120,
    boss2At: 240,
    boss1Hp: 2200,
    boss2Hp: 5400,
    hpScale: 0.006,      // 초당 체력 배율 증가
    dmgScale: 0.0022,    // 초당 공격력 배율 증가
    maxTime: 900
  };

  /* ── 무기 ───────────────────────────────────────────── */
  NS.WEAPONS = {
    pulse: {
      id: 'pulse', name: '펄스 캐논', icon: '◉', color: '#33e6ff', max: 5,
      desc: '가장 가까운 적을 향해 자동 사격',
      lv: [
        { dmg: 14, cd: 0.55, count: 1, pierce: 0, speed: 820, spread: 0 },
        { dmg: 18, cd: 0.50, count: 1, pierce: 0, speed: 840, spread: 0 },
        { dmg: 22, cd: 0.46, count: 2, pierce: 0, speed: 860, spread: 0.10 },
        { dmg: 28, cd: 0.40, count: 2, pierce: 1, speed: 880, spread: 0.12 },
        { dmg: 35, cd: 0.35, count: 3, pierce: 1, speed: 900, spread: 0.16 }
      ],
      evo: {
        name: '오버클럭 펄스', icon: '✺', desc: '5갈래 관통 광선 · 미친 연사',
        dmg: 44, cd: 0.26, count: 5, pierce: 2, speed: 960, spread: 0.20
      }
    },
    blades: {
      id: 'blades', name: '사이버 블레이드', icon: '✧', color: '#b06bff', max: 5,
      desc: '주위를 회전하며 베어내는 칼날',
      lv: [
        { dmg: 8, count: 2, radius: 64, spin: 3.0, hitCd: 0.50 },
        { dmg: 11, count: 2, radius: 70, spin: 3.2, hitCd: 0.46 },
        { dmg: 14, count: 3, radius: 76, spin: 3.4, hitCd: 0.44 },
        { dmg: 18, count: 3, radius: 84, spin: 3.6, hitCd: 0.40 },
        { dmg: 23, count: 4, radius: 92, spin: 3.8, hitCd: 0.36 }
      ],
      evo: {
        name: '광휘의 고리', icon: '❈', desc: '6개의 거대한 회전 칼날',
        dmg: 34, count: 6, radius: 114, spin: 4.6, hitCd: 0.28
      }
    },
    chain: {
      id: 'chain', name: '체인 라이트닝', icon: '⚡', color: '#ffe066', max: 5,
      desc: '적 사이를 튀어 다니는 번개',
      lv: [
        { dmg: 18, chains: 2, range: 290, cd: 1.60 },
        { dmg: 23, chains: 3, range: 310, cd: 1.50 },
        { dmg: 29, chains: 4, range: 335, cd: 1.40 },
        { dmg: 36, chains: 5, range: 365, cd: 1.30 },
        { dmg: 45, chains: 6, range: 400, cd: 1.15 }
      ],
      evo: {
        name: '폭풍 회로', icon: '⚡', desc: '9연쇄 번개 · 감전 둔화',
        dmg: 62, chains: 9, range: 520, cd: 0.75, slow: 0.5
      }
    },
    gravity: {
      id: 'gravity', name: '중력 펄스 링', icon: '◎', color: '#5cffb1', max: 5,
      desc: '주변을 끌어당긴 뒤 폭발',
      lv: [
        { dmg: 20, radius: 100, cd: 2.6 },
        { dmg: 26, radius: 118, cd: 2.4 },
        { dmg: 33, radius: 136, cd: 2.2 },
        { dmg: 42, radius: 156, cd: 2.0 },
        { dmg: 52, radius: 178, cd: 1.8 }
      ],
      evo: {
        name: '특이점', icon: '⊙', desc: '거대 중력장 · 지속 피해',
        dmg: 70, radius: 220, cd: 1.5, field: 1.4
      }
    },
    missile: {
      id: 'missile', name: '마이크로 미사일', icon: '➤', color: '#ff7bd5', max: 5,
      desc: '적을 추적하는 유도탄',
      lv: [
        { dmg: 10, count: 2, cd: 1.70, speed: 380 },
        { dmg: 13, count: 2, cd: 1.55, speed: 410 },
        { dmg: 16, count: 3, cd: 1.45, speed: 440 },
        { dmg: 20, count: 4, cd: 1.30, speed: 470 },
        { dmg: 25, count: 5, cd: 1.15, speed: 500 }
      ],
      evo: {
        name: '오버로드 새추레이션', icon: '❯', desc: '8발 폭발 유도탄',
        dmg: 34, count: 8, cd: 0.90, speed: 540, aoe: 48
      }
    }
  };

  NS.WEAPON_ORDER = ['pulse', 'blades', 'chain', 'gravity', 'missile'];

  /* ── 패시브 ─────────────────────────────────────────── */
  NS.PASSIVES = {
    power: { id: 'power', name: '공격 모듈', icon: '⬢', color: '#ff6b6b', max: 5, desc: '모든 무기 피해 +12%' },
    haste: { id: 'haste', name: '쿨링 팬', icon: '≋', color: '#4dd0ff', max: 5, desc: '공격 속도 +10%' },
    move: { id: 'move', name: '부스터', icon: '➤', color: '#9bff9b', max: 5, desc: '이동 속도 +8%' },
    vit: { id: 'vit', name: '보강 프레임', icon: '♥', color: '#ff4d6d', max: 5, desc: '최대 체력 +15 · 즉시 회복' },
    magnet: { id: 'magnet', name: '자력 코일', icon: '◎', color: '#7ee8ff', max: 3, desc: '경험치 흡수 범위 +30%' },
    armor: { id: 'armor', name: '장갑판', icon: '▣', color: '#c9d1e0', max: 3, desc: '받는 피해 -1.5' },
    crit: { id: 'crit', name: '정밀 조준', icon: '✦', color: '#ffd166', max: 5, desc: '치명타 확률 +8% (피해 x2)' },
    xp: { id: 'xp', name: '데이터 링크', icon: '⌬', color: '#b388ff', max: 3, desc: '경험치 획득 +15%' },
    dash: { id: 'dash', name: '대시 커패시터', icon: '⇄', color: '#6cf6ff', max: 3, desc: '대시 쿨다운 -12%' }
  };

  /* ── 적 ─────────────────────────────────────────────── */
  NS.ENEMIES = {
    drone: { kind: 'drone', name: '드론', hp: 18, speed: 63, dmg: 6, r: 11, xp: 2, color: '#ff4d6d', ai: 'chase' },
    rusher: { kind: 'rusher', name: '러셔', hp: 12, speed: 156, dmg: 9, r: 9, xp: 2, color: '#ffae33', ai: 'zigzag' },
    tank: { kind: 'tank', name: '탱커', hp: 95, speed: 38, dmg: 13, r: 20, xp: 6, color: '#a06bff', ai: 'chase', elite: true },
    shooter: { kind: 'shooter', name: '슈터', hp: 42, speed: 60, dmg: 9, r: 13, xp: 5, color: '#3dffb0', ai: 'ranged', elite: true }
  };

  /* ── 보스 ───────────────────────────────────────────── */
  NS.BOSSES = {
    boss1: {
      key: 'boss1', name: 'HX-9 GUARDIAN', hp: NS.CONFIG.boss1Hp, speed: 52, dmg: 20,
      r: 38, xp: 45, color: '#ff3860', x: 0, y: 0
    },
    boss2: {
      key: 'boss2', name: 'OMEGA CORE', hp: NS.CONFIG.boss2Hp, speed: 44, dmg: 26,
      r: 48, xp: 120, color: '#ff00c8', x: 0, y: 0
    }
  };

  /* ── 웨이브(페이즈) ─────────────────────────────────── */
  NS.PHASES = [
    { at: 0, name: 'PHASE 01', sub: '드론 편대', w: { drone: 6, rusher: 2 }, rate: 1.75, batch: [1, 2] },
    { at: 30, name: 'PHASE 02', sub: '러셔 습격', w: { drone: 5, rusher: 7 }, rate: 1.55, batch: [1, 3] },
    { at: 60, name: 'PHASE 03', sub: '탄막 슈터', w: { drone: 4, rusher: 5, shooter: 3 }, rate: 1.40, batch: [2, 3] },
    { at: 90, name: 'PHASE 04', sub: '중장갑 돌격', w: { drone: 4, rusher: 4, shooter: 3, tank: 2 }, rate: 1.45, batch: [2, 3] },
    { at: 120, name: 'WARNING', sub: '중간 보스 접근', boss: 'boss1', rate: 2.40, batch: [1, 1] },
    { at: 150, name: 'PHASE 05', sub: '혼성 편대', w: { drone: 5, rusher: 6, shooter: 3, tank: 2 }, rate: 1.25, batch: [2, 3] },
    { at: 180, name: 'PHASE 06', sub: '포화 공세', w: { drone: 6, rusher: 7, shooter: 4, tank: 3 }, rate: 1.15, batch: [2, 4] },
    { at: 210, name: 'PHASE 07', sub: '한계 돌파', w: { drone: 7, rusher: 8, shooter: 5, tank: 4 }, rate: 1.05, batch: [3, 4] },
    { at: 240, name: 'FINAL', sub: 'OMEGA CORE 강림', boss: 'boss2', rate: 2.80, batch: [1, 1] }
  ];

  /* ── 문구 ───────────────────────────────────────────── */
  NS.TEXT = {
    title: 'OVERCLOCK SURVIVOR',
    subtitle: '네온 도시의 회로가 타오른다. 버텨라.',
    controls: [
      '이동 — WASD / 방향키 (모바일: 화면 드래그)',
      '대시 — SPACE / 우측 DASH 버튼',
      '일시정지 — ESC · P  /  음소거 — M'
    ]
  };
})();
