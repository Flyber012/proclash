(() => {
  'use strict';

  // Verified SLPM_663.74 (Bomba Patch 6 / Winning Eleven 10) EE RAM addresses
  const ADDR_ROSTER_PTR = 0x004FFDD8;
  const PTR_CFG_GLOBAL = 0x00510610;
  const PTR_CFG_EXHIB = 0x00510658;
  const ADDR_HOME_TEAM = 0x005715B0;
  const ADDR_AWAY_TEAM = 0x005715B2;
  const ADDR_DIFFICULTY = 0x005715BC;
  const ADDR_STATS_PTR = 0x00C75CF0;
  const ADDR_PHASE = 0x00C7E761;
  const ADDR_SUBPHASE = 0x00C7E762;
  const ADDR_FINISHED = 0x00C7E787;
  const ADDR_PITCH_ON = 0x005717B4;
  const ADDR_HALF_TICKS_LIMIT = 0x005717B8; // Ticks per half (9000 for 5 min match, 18000 for 10 min match)
  const ADDR_HALF_TICKS_CUR = 0x005717C4;
  const ADDR_HALF_NUM = 0x005717CD;         // 0 = 1st half, 1 = 2nd half, 2/3 = ET, 4 = PK
  const ADDR_HALF_TICKS_REM = 0x0057180C;   // Countdown ticks remaining in current half (pauses on replays/cutscenes)
  const ADDR_LOSS_TICKS = 0x00571810;       // Signed 16-bit injury/loss-time ticks remaining while ticksRem == 0
  const ADDR_HALF_ACTIVE = 0x00571912;      // 1 while current half (incl. Loss Time) is active
  const ADDR_STOPPAGE_HOLD = 0x00571924;    // Non-zero while engine holds stoppage/whistle transition
  const ADDR_LOSS_ACTIVE = 0x00571D7B;      // 1 once regular time expires and Loss Time begins
  const ADDR_PK_STAGE = 0x00572140;

  const OFF_HOME_GOALS = 8;
  const OFF_AWAY_GOALS = 764;
  const OFF_HOME_PK_GOALS = 12;
  const OFF_AWAY_PK_GOALS = 768;

  const FIXED_DIFFICULTY = 4; // 5 Estrelas (Máxima)
  const FIXED_MINUTES = 5;    // 5 minutos (Mínimo)

  const CACHE_NAME = 'proclash-assets-v1';
  const CACHE_FLAG_KEY = 'proclash_local_cache_v1';
  const OPFS_ISO_NAME = 'proclash-bomba6.iso';
  const OPFS_ISO_SIZE = 1627881472;
  const OPFS_ISO_READY_KEY = 'proclash_opfs_iso_ready';
  const OPFS_ISO_CHUNK = 16 * 1024 * 1024;
  const OPFS_ISO_PARALLEL = 4;
  const CORE_CACHE_URLS = [
    { url: '/pcsx2-wasm.wasm', est: 11050000 },
    { url: '/pcsx2-wasm.data', est: 4380000 },
    { url: '/pcsx2-wasm.js', est: 220000 },
    { url: '/bios.bin', est: 4194304 },
    { url: '/states/uniform.p2s', est: 12200000 },
    { url: '/states/pk_uniform.p2s', est: 12180000 },
    { url: '/app.js', est: 420000 },
    { url: '/disc-worker.js', est: 45000 },
    { url: '/emu.html', est: 60000 },
    { url: '/style.css', est: 55000 },
    { url: '/fonts/archivo.woff2', est: 90000 },
    { url: '/teams.json', est: 55000 },
  ];

  const $ = (id) => document.getElementById(id);
  const els = {
    authScreen: $('auth-screen'),
    loginCard: $('login-card'),
    registerCard: $('register-card'),
    goRegisterBtn: $('go-register-btn'),
    goLoginBtn: $('go-login-btn'),
    loginError: $('login-error'),
    registerError: $('register-error'),
    loginForm: $('login-form'),
    loginIdentifier: $('login-identifier'),
    loginPassword: $('login-password'),
    registerForm: $('register-form'),
    regName: $('reg-name'),
    regEmail: $('reg-email'),
    regCpf: $('reg-cpf'),
    regPhone: $('reg-phone'),
    regPassword: $('reg-password'),

    startScreen: $('start-screen'),
    topbarClubCrest: $('topbar-club-crest'),
    topbarClubName: $('topbar-club-name'),
    emuPill: $('emu-pill'),
    emuDot: $('emu-dot'),
    emuStatusText: $('emu-status-text'),
    deviceModePill: $('device-mode-pill'),
    deviceModeSvg: $('device-mode-svg'),
    deviceModeText: $('device-mode-text'),
    walletBalance: $('wallet-balance'),
    openPixBtn: $('open-pix-btn'),
    userDisplayName: $('user-display-name'),
    logoutBtn: $('logout-btn'),

    firstUpdateModal: $('first-update-modal'),
    firstUpdateTitle: $('first-update-title'),
    firstUpdateDesc: $('first-update-desc'),
    firstUpdateActions: $('first-update-actions'),
    firstUpdateRetryBtn: $('first-update-retry-btn'),
    cacheProgressWrap: $('cache-progress-wrap'),
    cacheProgressFill: $('cache-progress-fill'),
    cacheProgressLabel: $('cache-progress-label'),

    myTeamsCount: $('my-teams-count'),
    resultBanner: $('result-banner'),
    resultTag: $('result-tag'),
    resultHeadline: $('result-headline'),
    resultScore: $('result-score'),
    resultRecord: $('result-record'),

    viewPlay: $('view-play'),
    viewHome: $('view-home'),
    viewMyTeams: $('view-my-teams'),
    viewMarket: $('view-market'),

    topbarClubPill: $('topbar-club-pill'),
    cardPlayNormal: $('card-play-normal'),
    cardPlayPk: $('card-play-pk'),
    cardMyTeams: $('card-my-teams'),
    cardMarket: $('card-market'),
    cardClubCrest: $('card-club-crest'),

    homeTeamCrest: $('home-team-crest'),
    homeTeamOvr: $('home-team-ovr'),
    homeTeamName: $('home-team-name'),
    homeTeamLeague: $('home-team-league'),
    homeTeamCat: $('home-team-cat'),
    homeTeamRecordPill: $('home-team-record-pill'),
    homeTeamBio: $('home-team-bio'),
    homeRadarBadge: $('home-radar-badge'),
    homeTeamRadar: $('home-team-radar'),
    barAtk: $('bar-atk'),
    barMid: $('bar-mid'),
    barDef: $('bar-def'),
    barSpd: $('bar-spd'),
    valAtk: $('val-atk'),
    valMid: $('val-mid'),
    valDef: $('val-def'),
    valSpd: $('val-spd'),
    heroPlayBtn: $('hero-play-btn'),
    switchMyTeamBtn: $('switch-my-team-btn'),

    statsTotalMatches: $('stats-total-matches'),
    statsTotalCount: $('stats-total-count'),
    donutWin: $('donut-win'),
    donutDraw: $('donut-draw'),
    donutLoss: $('donut-loss'),
    winratePct: $('winrate-pct'),
    statWins: $('stat-wins'),
    statDraws: $('stat-draws'),
    statLosses: $('stat-losses'),
    barGf: $('bar-gf'),
    barGa: $('bar-ga'),
    statGf: $('stat-gf'),
    statGa: $('stat-ga'),
    statGd: $('stat-gd'),
    recentMatchesList: $('recent-matches-list'),

    homeSquadCount: $('home-squad-count'),
    homeSquadPosTabs: $('home-squad-pos-tabs'),
    homeSquadSearch: $('home-squad-search'),
    homeSquadGrid: $('home-squad-grid'),

    myTeamsGrid: $('my-teams-grid'),
    goMarketBtn: $('go-market-btn'),

    teamSearch: $('team-search'),
    categoryTabs: $('category-tabs'),
    teamGrid: $('team-grid'),
    teamCountLabel: $('team-count-label'),

    betModal: $('bet-modal'),
    closeBetBtn: $('close-bet-btn'),
    betPlayerCrest: $('bet-player-crest'),
    betPlayerName: $('bet-player-name'),
    betRematchTag: $('bet-rematch-tag'),
    betRematchRival: $('bet-rematch-rival'),
    betCustomInput: $('bet-custom-input'),
    betAllinBtn: $('bet-allin-btn'),
    betPayoutVal: $('bet-payout-val'),
    betError: $('bet-error'),
    goSlotBtn: $('go-slot-btn'),
    betTopupBtn: $('bet-topup-btn'),

    slotModal: $('slot-modal'),
    closeSlotBtn: $('close-slot-btn'),
    slotBetLabel: $('slot-bet-label'),
    slotModeLabel: $('slot-mode-label'),
    casinoBannerText: $('casino-banner-text'),
    rouletteTrack: $('roulette-track'),
    slotHomeCrest: $('slot-home-crest'),
    slotHomeName: $('slot-home-name'),
    slotHomeOvr: $('slot-home-ovr'),
    slotAwayCrest: $('slot-away-crest'),
    slotAwayName: $('slot-away-name'),
    slotAwayOvr: $('slot-away-ovr'),
    slotFeedback: $('slot-feedback'),
    slotRerollBtn: $('slot-reroll-btn'),
    slotLaunchBtn: $('slot-launch-btn'),
    slotBackBetBtn: $('slot-back-bet-btn'),
    slotRerollHint: $('slot-reroll-hint'),

    starterModal: $('starter-modal'),
    starterGrid: $('starter-grid'),

    pixModal: $('pix-modal'),
    closePixBtn: $('close-pix-btn'),
    pixStepAmount: $('pix-step-amount'),
    pixStepQr: $('pix-step-qr'),
    pixCustomInput: $('pix-custom-input'),
    pixGenerateBtn: $('pix-generate-btn'),
    pixQrImg: $('pix-qr-img'),
    pixAmountBadge: $('pix-amount-badge'),
    pixTxidLabel: $('pix-txid-label'),
    pixBrcodeInput: $('pix-brcode-input'),
    pixCopyBtn: $('pix-copy-btn'),
    pixConfirmBtn: $('pix-confirm-btn'),
    pixBackBtn: $('pix-back-btn'),
    pixFeedback: $('pix-feedback'),

    unlockModal: $('unlock-modal'),
    closeUnlockBtn: $('close-unlock-btn'),
    unlockCrest: $('unlock-crest'),
    unlockTeamName: $('unlock-team-name'),
    unlockTeamLeague: $('unlock-team-league'),
    unlockPrice: $('unlock-price'),
    unlockBalance: $('unlock-balance'),
    unlockTeamRadar: $('unlock-team-radar'),
    unlockSquadCount: $('unlock-squad-count'),
    unlockSquadSearch: $('unlock-squad-search'),
    unlockSquadGrid: $('unlock-squad-grid'),
    unlockConfirmBtn: $('unlock-confirm-btn'),
    unlockGoPixBtn: $('unlock-go-pix-btn'),

    squadModal: $('squad-modal'),
    closeSquadBtn: $('close-squad-btn'),
    squadModalCrest: $('squad-modal-crest'),
    squadModalTitle: $('squad-modal-title'),
    squadModalSub: $('squad-modal-sub'),
    squadModalCount: $('squad-modal-count'),
    squadModalSearch: $('squad-modal-search'),
    squadModalGrid: $('squad-modal-grid'),

    revengeModal: $('revenge-modal'),
    revengeBetLost: $('revenge-bet-lost'),
    revengeHomeCrest: $('revenge-home-crest'),
    revengeHomeName: $('revenge-home-name'),
    revengeAwayCrest: $('revenge-away-crest'),
    revengeAwayName: $('revenge-away-name'),
    revengeScoreText: $('revenge-score-text'),
    revengeExtraText: $('revenge-extra-text'),
    revengeRivalInline: $('revenge-rival-inline'),
    revengeAcceptBtn: $('revenge-accept-btn'),
    revengeHomeBtn: $('revenge-home-btn'),

    matchScreen: $('match-screen'),
    matchLoading: $('match-loading'),
    loadingTitle: $('loading-title'),
    loadingDetail: $('loading-detail'),
    matchProgressWrap: $('match-progress-wrap'),
    matchProgressFill: $('match-progress-fill'),
    matchProgressPct: $('match-progress-pct'),
    loadingErrorActions: $('loading-error-actions'),
    loadingErrorMsg: $('loading-error-msg'),
    loadingRetryBtn: $('loading-retry-btn'),
    loadingRefundBtn: $('loading-refund-btn'),

    emuFrame: $('emu-frame'),
    hudHomeCrest: $('hud-home-crest'),
    hudHomeName: $('hud-home-name'),
    hudHomeGoals: $('hud-home-goals'),
    hudAwayGoals: $('hud-away-goals'),
    hudAwayName: $('hud-away-name'),
    hudAwayCrest: $('hud-away-crest'),
    hudClock: $('hud-clock'),
    hudBetPill: $('hud-bet-pill'),
    hudMuteBtn: $('hud-mute-btn'),
    hudVolumeSlider: $('hud-volume-slider'),
    cornerFps: $('corner-fps'),
    hdFilterBtn: $('hd-filter-btn'),
    touchToggleBtn: $('touch-toggle-btn'),
    fsBtn: $('fs-btn'),
    abortBtn: $('abort-btn'),

    touchControls: $('touch-controls'),
    touchStickZone: $('touch-stick-zone'),
    touchStickBase: $('touch-stick-base'),
    touchStickKnob: $('touch-stick-knob'),
    touchSkipBtn: $('touch-skip-btn'),

    abortConfirmModal: $('abort-confirm-modal'),
    abortConfirmDesc: $('abort-confirm-desc'),
    abortResumeBtn: $('abort-resume-btn'),
    abortConfirmBtn: $('abort-confirm-btn'),

    losstimeTimer: $('losstime-timer'),
    ltSec: $('lt-sec'),
    ltMs: $('lt-ms'),
    matchClosing: $('match-closing'),
    closingIconStage: $('closing-icon-stage'),
    closingFinalCard: $('closing-final-card'),
    closingOutcomeBadge: $('closing-outcome-badge'),
    closingTitle: $('closing-title'),
    closingHomeCrest: $('closing-home-crest'),
    closingHomeName: $('closing-home-name'),
    closingAwayCrest: $('closing-away-crest'),
    closingAwayName: $('closing-away-name'),
    closingScoreVal: $('closing-score-val'),
    cwLabel: $('cw-label'),
    cwCoinChip: $('cw-coin-chip'),
    cwBalanceVal: $('cw-balance-val'),
    cwDeltaPill: $('cw-delta-pill'),
    closingPlayAgainBtn: $('closing-play-again-btn'),
    closingLobbyBtn: $('closing-lobby-btn'),
  };

  const state = {
    user: null,
    teams: [],
    teamsByIndex: new Map(),
    rosters: {},
    homeSquadPos: 'all',
    homeSquadSearch: '',
    unlockSquadSearch: '',
    squadModalTeam: null,
    squadModalSearch: '',
    playerTeam: null,
    cpuTeam: null,
    activeView: 'play',
    category: 'all',
    search: '',
    mode: 'normal',
    wizardBetCents: 5000,
    rematchLockedRival: null,
    freeRerollsLeft: 3,
    slotSpinning: false,
    playing: false,
    abortPaused: false,
    pausedViaStart: false,
    pausedViaStop: false,
    pausedSnapshot: null,
    hadPitchPlay: false,
    sawClockTicking: false,
    endingMatch: false,
    lossTimeActive: false,
    lossRemainingMs: 60000,
    lossLastTickAt: 0,
    lossRafId: 0,
    lossWarnTickSec: 0,
    lossAlarmsFired: 0,
    alarmAudioCtx: null,
    sfxLossStart: null,
    sfxFinalWhistle: null,
    coinAnimTimer: 0,
    closingOutcomeData: null,
    gameVolume: 100,
    gameMuted: false,
    prevTicks: 0,
    activeMatchId: null,
    activeBetCents: 0,
    lastHomeGoals: 0,
    lastAwayGoals: 0,
    lastHomePk: 0,
    lastAwayPk: 0,
    watcherTimer: 0,
    uniformStateBytes: null,
    pkStateBytes: null,
    pendingPixTxid: null,
    pendingUnlockTeam: null,
    localCached: false,
    downloadingCache: false,
    isoCached: false,
    downloadingIso: false,
    isoDownloadAbort: null,
    isoCacheSkipped: localStorage.getItem('proclash_iso_cache_skipped') === '1',
    prestageToken: 0,
    prestage: null,
    touchEnabled: false,
    touchOverride: null,
    hdFilter: /Android|iPhone|iPad|iPod/i.test(navigator.userAgent)
      ? localStorage.getItem('proclash_hd_mobile') === '1'
      : localStorage.getItem('proclash_hd_filter') !== '0',
  };

  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  function formatBRL(cents) {
    const num = Number(cents || 0) / 100;
    const sign = num < 0 ? '-' : '';
    return sign + 'R$ ' + Math.abs(num).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }

  function authHeaders() {
    const tok = localStorage.getItem('proclash_token');
    return tok ? { 'X-Session-Token': tok } : {};
  }

  async function api(url, opts = {}) {
    const res = await fetch(url, {
      ...opts,
      credentials: 'same-origin',
      headers: {
        'Content-Type': 'application/json',
        ...authHeaders(),
        ...(opts.headers || {}),
      },
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || `Erro HTTP ${res.status}`);
    return data;
  }

  function maskCpfInput(val) {
    const d = val.replace(/\D+/g, '').slice(0, 11);
    return d
      .replace(/^(\d{3})(\d)/, '$1.$2')
      .replace(/^(\d{3})\.(\d{3})(\d)/, '$1.$2.$3')
      .replace(/\.(\d{3})(\d)/, '.$1-$2');
  }

  function maskPhoneInput(val) {
    const d = val.replace(/\D+/g, '').slice(0, 11);
    if (d.length <= 2) return d;
    if (d.length <= 6) return `(${d.slice(0, 2)}) ${d.slice(2)}`;
    if (d.length <= 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
    return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
  }

  function getBridge() {
    try { return els.emuFrame.contentWindow?.__tstBridge || null; } catch { return null; }
  }

  function setMatchProgress(pct, detailText) {
    const clamped = Math.max(0, Math.min(100, Math.round(pct)));
    if (els.matchProgressFill) els.matchProgressFill.style.width = `${clamped}%`;
    if (els.matchProgressPct) els.matchProgressPct.textContent = `${clamped}%`;
    if (els.loadingDetail && detailText) els.loadingDetail.textContent = detailText;
  }

  function setCrestImg(imgEl, abbrEl, team) {
    if (!imgEl || !team) return;
    imgEl.src = team.crest || '';
    imgEl.alt = team.name;
    imgEl.hidden = false;
    imgEl.onerror = () => { imgEl.hidden = true; };
    if (abbrEl) abbrEl.textContent = team.abbr || team.name.slice(0, 3).toUpperCase();
  }

  function teamStatsOf(team) {
    return (team && team.stats) || { ovr: 72, atk: 72, mid: 72, def: 72, spd: 72 };
  }

  function buildRadarSvg(ts, compact = false) {
    const axes = [
      { key: 'OVR', val: Number(ts.ovr || 72) },
      { key: 'ATK', val: Number(ts.atk || 72) },
      { key: 'SPD', val: Number(ts.spd || 72) },
      { key: 'DEF', val: Number(ts.def || 72) },
      { key: 'MID', val: Number(ts.mid || 72) },
    ];
    const w = compact ? 116 : 230;
    const h = compact ? 102 : 204;
    const cx = w / 2;
    const cy = h / 2 + (compact ? 2 : 4);
    const R = compact ? 32 : 64;
    const labelR = compact ? 43 : 82;

    const pt = (idx, radius) => {
      const ang = -Math.PI / 2 + (idx * 2 * Math.PI) / axes.length;
      return [cx + radius * Math.cos(ang), cy + radius * Math.sin(ang)];
    };

    const rings = [0.4, 0.7, 1.0].map((frac) => {
      const pts = axes.map((_, i) => pt(i, R * frac).map((n) => n.toFixed(1)).join(',')).join(' ');
      return `<polygon points="${pts}" fill="none" stroke="#dbe3ee" stroke-width="${compact ? 0.9 : 1.1}"/>`;
    }).join('');

    const spokes = axes.map((_, i) => {
      const [x, y] = pt(i, R);
      return `<line x1="${cx}" y1="${cy}" x2="${x.toFixed(1)}" y2="${y.toFixed(1)}" stroke="#e2e8f0" stroke-width="1"/>`;
    }).join('');

    const polyCoords = axes.map((a, i) => {
      const norm = Math.max(0.18, Math.min(1, (a.val - 48) / 50));
      return pt(i, R * norm);
    });
    const polyStr = polyCoords.map((p) => `${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(' ');
    const dots = compact ? '' : polyCoords.map((p) => `<circle cx="${p[0].toFixed(1)}" cy="${p[1].toFixed(1)}" r="3.4" fill="#0074e4" stroke="#ffffff" stroke-width="1.3"/>`).join('');

    const labels = axes.map((a, i) => {
      const [lx, ly] = pt(i, labelR);
      const anchor = Math.abs(lx - cx) < 6 ? 'middle' : (lx > cx ? 'start' : 'end');
      const txt = compact ? a.key : `${a.key} ${a.val}`;
      return `<text x="${lx.toFixed(1)}" y="${(ly + 3).toFixed(1)}" text-anchor="${anchor}" font-size="${compact ? 7.8 : 10}" font-weight="800" fill="#475569">${txt}</text>`;
    }).join('');

    return `<svg viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" class="radar-svg" aria-hidden="true">${rings}${spokes}<polygon points="${polyStr}" fill="rgba(0,116,228,0.24)" stroke="#0074e4" stroke-width="${compact ? 1.6 : 2.2}" stroke-linejoin="round"/>${dots}${labels}</svg>`;
  }

  function buildTeamBio(team) {
    const ts = teamStatsOf(team);
    const ranked = [
      ['ataque incisivo', ts.atk],
      ['controle no meio-campo', ts.mid],
      ['solidez defensiva', ts.def],
      ['transição rápida', ts.spd],
    ].sort((a, b) => b[1] - a[1]);
    const topTrait = ranked[0][0];
    const origin = team.category === 'Seleções'
      ? 'Seleção internacional'
      : team.category === 'Clássicos'
        ? 'Esquadrão clássico histórico'
        : `Clube da ${team.league || 'liga nacional'}`;
    const tier = ts.ovr >= 84 ? 'força de elite' : ts.ovr >= 78 ? 'elenco competitivo' : 'time aguerrido';
    return `${origin} com ${tier}, destaque em ${topTrait} e nota geral ${ts.ovr}.`;
  }

  function escapeHtml(str) {
    return String(str || '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  function getTeamSquad(teamIndex) {
    return (state.rosters && state.rosters[String(teamIndex)]) || [];
  }

  function playerPhotoUrl(player, teamName = '') {
    if (player.photo) return player.photo;
    const params = new URLSearchParams({
      slug: player.slug || 'player',
      name: player.name || '',
      team: teamName || '',
    });
    return `/api/player-photo?${params.toString()}`;
  }

  function buildPlayerRadarSvg(p) {
    const isGk = p.pos === 'GOL';
    const axes = isGk
      ? [
          { key: 'GOL', val: Number(p.gk || p.ovr || 72) },
          { key: 'DEF', val: Number(p.def || 70) },
          { key: 'PAS', val: Number(p.pas || 65) },
          { key: 'VEL', val: Number(p.vel || 65) },
          { key: 'TEC', val: Number(p.tec || 65) },
        ]
      : [
          { key: 'ATK', val: Number(p.atk || 70) },
          { key: 'VEL', val: Number(p.vel || 70) },
          { key: 'TEC', val: Number(p.tec || 70) },
          { key: 'PAS', val: Number(p.pas || 70) },
          { key: 'DEF', val: Number(p.def || 70) },
        ];
    const w = 92;
    const h = 84;
    const cx = w / 2;
    const cy = h / 2 + 2;
    const R = 25;
    const labelR = 35;
    const pt = (idx, radius) => {
      const ang = -Math.PI / 2 + (idx * 2 * Math.PI) / axes.length;
      return [cx + radius * Math.cos(ang), cy + radius * Math.sin(ang)];
    };
    const rings = [0.45, 0.75, 1.0].map((frac) => {
      const pts = axes.map((_, i) => pt(i, R * frac).map((n) => n.toFixed(1)).join(',')).join(' ');
      return `<polygon points="${pts}" fill="none" stroke="#dbe3ee" stroke-width="0.8"/>`;
    }).join('');
    const spokes = axes.map((_, i) => {
      const [x, y] = pt(i, R);
      return `<line x1="${cx}" y1="${cy}" x2="${x.toFixed(1)}" y2="${y.toFixed(1)}" stroke="#e2e8f0" stroke-width="0.8"/>`;
    }).join('');
    const polyStr = axes.map((a, i) => {
      const norm = Math.max(0.18, Math.min(1, (a.val - 42) / 57));
      return pt(i, R * norm).map((n) => n.toFixed(1)).join(',');
    }).join(' ');
    const labels = axes.map((a, i) => {
      const [lx, ly] = pt(i, labelR);
      const anchor = Math.abs(lx - cx) < 5 ? 'middle' : (lx > cx ? 'start' : 'end');
      return `<text x="${lx.toFixed(1)}" y="${(ly + 2.5).toFixed(1)}" text-anchor="${anchor}" font-size="6.8" font-weight="800" fill="#475569">${a.key}</text>`;
    }).join('');
    return `<svg viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" aria-hidden="true">${rings}${spokes}<polygon points="${polyStr}" fill="rgba(0,116,228,0.26)" stroke="#0074e4" stroke-width="1.5" stroke-linejoin="round"/>${labels}</svg>`;
  }

  function createPlayerCardEl(player, teamName) {
    const card = document.createElement('article');
    card.className = `player-card-3d${player.starter ? ' is-starter' : ''}`;
    const photoSrc = playerPhotoUrl(player, teamName);
    const initials = escapeHtml((player.name || 'PL').split(/\s+/).slice(0, 2).map((w) => w[0] || '').join('').toUpperCase());
    const mainAttr1 = player.pos === 'GOL' ? ['GOL', player.gk] : ['ATK', player.atk];
    const barRows = [
      mainAttr1,
      ['DEF', player.def],
      ['PAS', player.pas],
      ['VEL', player.vel],
    ].map(([lbl, val]) => {
      const num = Number(val || 70);
      return `<div class="pl-bar-line"><span>${lbl}</span><div class="pl-track"><div class="pl-fill" style="width:${num}%"></div></div><strong>${num}</strong></div>`;
    }).join('');

    card.innerHTML = `
      <div class="pl-top">
        <div class="pl-avatar-wrap">
          <img class="pl-avatar-img" src="${photoSrc}" alt="${escapeHtml(player.name)}" loading="lazy" onerror="this.hidden=true;this.nextElementSibling.hidden=false;">
          <span class="pl-avatar-fallback" hidden>${initials}</span>
        </div>
        <div class="pl-id-col">
          <h4 class="pl-name" title="${escapeHtml(player.name)}">${escapeHtml(player.name)}</h4>
          <div class="pl-badges">
            <span class="pos-badge pos-${escapeHtml(player.pos)}">${escapeHtml(player.pos)}</span>
            ${player.starter ? '<span class="starter-chip">Titular</span>' : ''}
          </div>
        </div>
        <div class="pl-ovr-pill">
          <strong>${Number(player.ovr || 70)}</strong>
          <span>PODER</span>
        </div>
      </div>
      <div class="pl-chart-row">
        <div class="pl-radar-mini">${buildPlayerRadarSvg(player)}</div>
        <div class="pl-bars">${barRows}</div>
      </div>
    `;
    return card;
  }

  function renderSquadCards(containerEl, countEl, team, posFilter = 'all', searchStr = '') {
    if (!containerEl || !team) return;
    const rawSquad = getTeamSquad(team.index);
    const q = (searchStr || '').trim().toLowerCase();
    const filtered = rawSquad.filter((p) => {
      if (posFilter === 'STARTERS' && !p.starter) return false;
      else if (posFilter === 'GOL' && p.pos !== 'GOL') return false;
      else if (posFilter === 'DEF' && p.pos !== 'ZAG' && p.pos !== 'LAT') return false;
      else if (posFilter === 'MEI' && p.pos !== 'VOL' && p.pos !== 'MEI') return false;
      else if (posFilter === 'ATA' && p.pos !== 'ATA') return false;
      if (!q) return true;
      return p.name.toLowerCase().includes(q) || p.pos.toLowerCase().includes(q);
    });
    if (countEl) countEl.textContent = String(rawSquad.length);
    containerEl.innerHTML = '';
    if (!filtered.length) {
      containerEl.innerHTML = `<div class="recent-empty">${rawSquad.length ? 'Nenhum jogador encontrado com esse filtro.' : 'Elenco detalhado indisponível para esta seleção bônus.'}</div>`;
      return;
    }
    const frag = document.createDocumentFragment();
    for (const pl of filtered) {
      frag.appendChild(createPlayerCardEl(pl, team.name));
    }
    containerEl.appendChild(frag);
  }

  function renderHomeSquad() {
    if (!state.playerTeam) return;
    renderSquadCards(els.homeSquadGrid, els.homeSquadCount, state.playerTeam, state.homeSquadPos, state.homeSquadSearch);
  }

  function openSquadModal(team) {
    if (!team || !els.squadModal) return;
    state.squadModalTeam = team;
    state.squadModalSearch = '';
    if (els.squadModalSearch) els.squadModalSearch.value = '';
    setCrestImg(els.squadModalCrest, null, team);
    els.squadModalTitle.textContent = `Elenco • ${team.name}`;
    els.squadModalSub.textContent = `${team.league || team.category} • OVR ${teamStatsOf(team).ovr}`;
    renderSquadCards(els.squadModalGrid, els.squadModalCount, team, 'all', '');
    els.squadModal.hidden = false;
  }

  // ---------------- FIRST-TIME UPDATE (browser cache) ----------------
  async function checkLocalCacheStatus() {
    const flagged = localStorage.getItem(CACHE_FLAG_KEY) === '1';
    let hasAllCore = false;
    try {
      if (typeof caches !== 'undefined') {
        const cache = await caches.open(CACHE_NAME);
        const matchBios = await cache.match('/bios.bin');
        const matchU = await cache.match('/states/uniform.p2s');
        const matchPk = await cache.match('/states/pk_uniform.p2s');
        hasAllCore = !!(matchBios && matchU && matchPk);
      }
    } catch {}
    state.localCached = flagged && hasAllCore;
    await checkOpfsIsoStatus();
    return state.localCached;
  }

  // Triggered only when the player clicks Play for the first time: downloads the core files
  // (~43 MB) and the ISO (1.5 GB) into the browser in one screen, then reloads to activate
  // the local ISO. Once both flags are set this never runs again.
  let firstUpdateRunning = false;
  function markIsoCacheUnavailable() {
    state.isoCacheSkipped = true;
    try { localStorage.setItem('proclash_iso_cache_skipped', '1'); } catch {}
  }
  async function runFirstTimeUpdate() {
    if (firstUpdateRunning) return;
    firstUpdateRunning = true;
    els.firstUpdateModal.hidden = false;
    els.firstUpdateActions.hidden = true;
    els.firstUpdateTitle.textContent = 'Atualizando jogo...';
    els.firstUpdateDesc.textContent = 'Baixando os arquivos do jogo (dados + ISO de 1,5 GB) e salvando no navegador. Isso acontece só na primeira vez; depois o jogo roda direto do navegador, sem esperar a internet.';
    setCacheProgress(0, 'Preparando...');
    try {
      if (!state.localCached) await downloadAssetsToLocal();
      let skipped = state.isoCacheSkipped;
      if (!state.isoCached && !skipped) {
        const result = await downloadIsoToOpfs();
        skipped = result === 'skipped';
      }
      els.firstUpdateTitle.textContent = 'Tudo pronto!';
      els.firstUpdateDesc.textContent = skipped && !state.isoCached
        ? 'Este navegador não permite salvar a ISO (1,5 GB) no aparelho. O jogo vai rodar direto pela internet — sem baixar nada para o computador.'
        : 'Atualização concluída. Abrindo o jogo...';
      setCacheProgress(100, 'Jogo atualizado!');
      setTimeout(() => {
        if (!state.isoCached) {
          els.firstUpdateModal.hidden = true;
          openBetModal();
        } else {
          location.reload();
        }
      }, 1500);
    } catch (err) {
      els.firstUpdateTitle.textContent = 'Não foi possível atualizar';
      els.firstUpdateDesc.textContent = (err && err.message)
        ? `${err.message} Verifique sua conexão e tente novamente; o progresso já baixado é aproveitado.`
        : 'Verifique sua conexão e tente novamente; o progresso já baixado é aproveitado.';
      els.firstUpdateActions.hidden = false;
    } finally {
      firstUpdateRunning = false;
    }
  }

  async function checkOpfsIsoStatus() {
    try {
      if (localStorage.getItem(OPFS_ISO_READY_KEY) !== '1' || !navigator.storage?.getDirectory) {
        state.isoCached = false;
        return false;
      }
      const root = await navigator.storage.getDirectory();
      const h = await root.getFileHandle(OPFS_ISO_NAME);
      const f = await h.getFile();
      state.isoCached = f.size === OPFS_ISO_SIZE;
    } catch {
      state.isoCached = false;
    }
    if (!state.isoCached) {
      try { localStorage.removeItem(OPFS_ISO_READY_KEY); } catch {}
    }
    return state.isoCached;
  }

  function setCacheProgress(pct, label) {
    if (!els.cacheProgressWrap) return;
    els.cacheProgressWrap.hidden = false;
    els.cacheProgressFill.style.width = `${pct}%`;
    els.cacheProgressLabel.textContent = `${pct}% • ${label}`;
  }

  async function downloadAssetsToLocal() {
    if (state.downloadingCache) return;
    state.downloadingCache = true;

    const totalEstimated = CORE_CACHE_URLS.reduce((s, x) => s + x.est, 0);
    let downloaded = 0;
    const updateProgress = (labelPrefix) => {
      const pct = Math.min(100, Math.round((downloaded / Math.max(1, totalEstimated)) * 100));
      const dlMb = (downloaded / (1024 * 1024)).toFixed(1);
      const totMb = (totalEstimated / (1024 * 1024)).toFixed(1);
      els.cacheProgressFill.style.width = `${pct}%`;
      els.cacheProgressLabel.textContent = `${pct}% • ${dlMb} MB / ${totMb} MB • ${labelPrefix}`;
    };

    try {
      const cache = typeof caches !== 'undefined' ? await caches.open(CACHE_NAME) : null;
      for (const item of CORE_CACHE_URLS) {
        updateProgress(`Baixando ${item.url.split('/').pop()}...`);
        const res = await fetch(item.url, { cache: 'reload' });
        if (!res.ok) throw new Error(`HTTP ${res.status} em ${item.url}`);
        const ctype = res.headers.get('Content-Type') || 'application/octet-stream';
        const reader = res.body?.getReader();
        const chunks = [];
        if (reader) {
          while (true) {
            const { done, value } = await reader.read();
            if (done) break;
            chunks.push(value);
            downloaded += value.byteLength;
            updateProgress(item.url.split('/').pop());
          }
          const blob = new Blob(chunks, { type: ctype });
          if (cache) {
            await cache.put(item.url, new Response(blob, { status: 200, headers: { 'Content-Type': ctype } }));
          }
          if (item.url === '/states/uniform.p2s') {
            state.uniformStateBytes = new Uint8Array(await blob.arrayBuffer());
          } else if (item.url === '/states/pk_uniform.p2s') {
            state.pkStateBytes = new Uint8Array(await blob.arrayBuffer());
          }
        } else {
          const buf = await res.arrayBuffer();
          downloaded += buf.byteLength;
          if (cache) {
            await cache.put(item.url, new Response(buf, { status: 200, headers: { 'Content-Type': ctype } }));
          }
        }
      }

      downloaded = totalEstimated;
      updateProgress('Arquivos do jogo salvos!');
      localStorage.setItem(CACHE_FLAG_KEY, '1');
      state.localCached = true;
    } catch (err) {
      els.cacheProgressLabel.textContent = `Erro no download: ${err.message}`;
      throw err;
    } finally {
      state.downloadingCache = false;
      await checkLocalCacheStatus();
    }
  }

  // Browsers expose different OPFS write APIs: Chrome has createWritable() on the main thread,
  // Safari/iOS only exposes createSyncAccessHandle() inside dedicated workers (no createWritable).
  let isoWriterModePromise = null;
  function detectIsoWriterMode() {
    if (isoWriterModePromise) return isoWriterModePromise;
    isoWriterModePromise = (async () => {
      try {
        const root = await navigator.storage.getDirectory();
        const h = await root.getFileHandle(OPFS_ISO_NAME, { create: true });
        if (typeof h.createWritable === 'function') return 'writable';
        if (typeof h.createSyncAccessHandle === 'function') return 'sync';
        if (typeof Worker !== 'undefined') {
          const src = `self.onmessage=()=>{navigator.storage.getDirectory().then(r=>r.getFileHandle(${JSON.stringify(OPFS_ISO_NAME)},{create:true})).then(h=>postMessage(typeof h.createSyncAccessHandle==='function'?'sync-worker':'none')).catch(()=>postMessage('none'));};`;
          const url = URL.createObjectURL(new Blob([src], { type: 'application/javascript' }));
          const worker = new Worker(url);
          try {
            return await Promise.race([
              new Promise((res) => worker.addEventListener('message', (e) => res(e.data), { once: true })),
              sleep(2500).then(() => 'none'),
            ]);
          } finally {
            worker.terminate();
            URL.revokeObjectURL(url);
          }
        }
      } catch {}
      return 'none';
    })();
    return isoWriterModePromise;
  }

  // Dedicated worker that holds a sync access handle and writes chunks in order at exact offsets.
  async function createSyncWorkerIsoWriter(existing, tooBig) {
    const src = `
let access = null, offset = 0;
self.onmessage = async (e) => {
  const m = e.data;
  try {
    if (m.type === 'open') {
      const root = await navigator.storage.getDirectory();
      const h = await root.getFileHandle(${JSON.stringify(OPFS_ISO_NAME)}, { create: true });
      access = h.createSyncAccessHandle();
      if (m.truncate) access.truncate(0);
      offset = m.truncate ? 0 : m.offset;
      postMessage({ type: 'ok' });
    } else if (m.type === 'write') {
      const bytes = new Uint8Array(m.buf);
      let off = 0;
      while (off < bytes.byteLength) off += access.write(bytes.subarray(off), { at: offset + off });
      offset += bytes.byteLength;
      postMessage({ type: 'ok' });
    } else if (m.type === 'close' || m.type === 'abort') {
      if (access) { if (m.type === 'close') access.flush(); access.close(); access = null; }
      postMessage({ type: 'ok' });
    }
  } catch (err) {
    postMessage({ type: 'error', name: err.name, message: err.message });
  }
};`;
    const url = URL.createObjectURL(new Blob([src], { type: 'application/javascript' }));
    const worker = new Worker(url);
    const send = (msg, transfer = []) => new Promise((resolve, reject) => {
      const onMessage = (e) => {
        worker.removeEventListener('message', onMessage);
        if (e.data?.type === 'error')
          reject(Object.assign(new Error(e.data.message), { name: e.data.name }));
        else resolve(e.data);
      };
      worker.addEventListener('message', onMessage);
      worker.postMessage(msg, transfer);
    });
    let closed = false;
    const finish = async (type) => {
      if (closed) return;
      closed = true;
      await send({ type }).catch(() => {});
      worker.terminate();
      URL.revokeObjectURL(url);
    };
    try {
      await send({ type: 'open', offset: existing, truncate: tooBig });
    } catch (err) {
      await finish('abort');
      throw err;
    }
    return {
      write: (bytes) => send({ type: 'write', buf: bytes.buffer }, [bytes.buffer]),
      close: () => finish('close'),
      abort: () => finish('abort'),
    };
  }

  const ISO_LOCK_ERRORS = ['NoModificationAllowedError', 'InvalidStateError', 'NotAllowedError', 'AbortError'];

  async function openIsoWriter(handle, existing, tooBig) {
    const mode = await detectIsoWriterMode();
    if (mode === 'none') return null;
    let lastErr;
    for (let attempt = 0; attempt < 8; attempt++) {
      try {
        if (mode === 'writable') {
          if (typeof handle.createWritable !== 'function') return await createSyncWorkerIsoWriter(existing, tooBig);
          let s;
          try {
            s = await handle.createWritable({ keepExistingData: !tooBig && existing > 0 });
          } catch (e) {
            if (ISO_LOCK_ERRORS.includes(e?.name)) throw e;
            return await createSyncWorkerIsoWriter(existing, tooBig).catch(() => null);
          }
          if (tooBig) { await s.truncate(0); existing = 0; }
          return { write: (bytes) => s.write(bytes), close: () => s.close(), abort: () => s.abort() };
        }
        if (mode === 'sync') {
          const access = await handle.createSyncAccessHandle();
          if (tooBig) { access.truncate(0); existing = 0; }
          let pos = existing;
          return {
            write: async (bytes) => {
              let off = 0;
              while (off < bytes.byteLength) off += access.write(bytes.subarray(off), { at: pos + off });
              pos += bytes.byteLength;
            },
            close: async () => { access.flush(); access.close(); },
            abort: async () => access.close(),
          };
        }
        return await createSyncWorkerIsoWriter(existing, tooBig);
      } catch (err) {
        lastErr = err;
        if (!ISO_LOCK_ERRORS.includes(err?.name)) throw err;
        await sleep(600 * (attempt + 1));
      }
    }
    if (lastErr?.name === 'NoModificationAllowedError' || lastErr?.name === 'InvalidStateError')
      throw new Error('A ISO está em uso por outra aba do navegador. Feche as outras abas do ProClash e tente novamente.');
    throw lastErr;
  }

  // Stores the full 1.5 GB ISO in Origin Private File System so the PS2 emulator reads it
  // locally (~1-2 ms/sector) instead of paying an HTTP round trip per disc read.
  // Returns 'skipped' when this browser cannot store the ISO (the game then streams it normally).
  async function downloadIsoToOpfs() {
    if (state.downloadingIso || !navigator.storage?.getDirectory) {
      markIsoCacheUnavailable();
      return 'skipped';
    }
    state.downloadingIso = true;
    const ac = new AbortController();
    state.isoDownloadAbort = ac;
    setCacheProgress(0, 'Verificando a ISO...');

    let writer = null;
    const run = async () => {
      // Another tab (or a previous reload) may have finished this while we waited for the lock.
      if (localStorage.getItem(OPFS_ISO_READY_KEY) === '1') {
        await checkOpfsIsoStatus();
        if (state.isoCached) {
          setCacheProgress(100, 'ISO salva no navegador!');
          return true;
        }
      }

      const mode = await detectIsoWriterMode();
      if (mode === 'none') return 'skipped';

      const probe = await fetch('/bomba6.iso', {
        headers: { Range: 'bytes=0-2047' }, cache: 'no-store', signal: ac.signal,
      });
      probe.body?.cancel().catch(() => {});
      // Se o servidor não suportar byte ranges ou não retornar 206, pula o download local
      // e o jogo roda direto via streaming HTTP (sem salvar a ISO no navegador).
      if (probe.status !== 206) {
        markIsoCacheUnavailable();
        return 'skipped';
      }
      const range = /\/(\d+)$/.exec(probe.headers.get('Content-Range') || '');
      if (!range) {
        markIsoCacheUnavailable();
        return 'skipped';
      }
      const realSize = Number(range[1]);
      if (realSize !== OPFS_ISO_SIZE) {
        // Arquivo no servidor tem tamanho diferente do esperado: não é a ISO completa.
        // Pula o download local e roda via streaming.
        markIsoCacheUnavailable();
        return 'skipped';
      }

      if (navigator.storage.estimate) {
        const est = await navigator.storage.estimate();
        if (est.quota && est.usage !== undefined && est.quota - est.usage < OPFS_ISO_SIZE + 64 * 1024 * 1024)
          return 'skipped';
      }

      const root = await navigator.storage.getDirectory();
      const handle = await root.getFileHandle(OPFS_ISO_NAME, { create: true });
      let existing = (await handle.getFile()).size;
      const tooBig = existing > OPFS_ISO_SIZE;
      writer = await openIsoWriter(handle, existing, tooBig);
      if (!writer) return 'skipped';
      if (tooBig) existing = 0;

      setCacheProgress(Math.round((existing / OPFS_ISO_SIZE) * 100),
        existing > 0 ? `Retomando de ${(existing / 1048576).toFixed(0)} MB...` : 'Baixando ISO (1,5 GB)...');

      // Fetch up to OPFS_ISO_PARALLEL chunks ahead, but always write them to OPFS in strict
      // file order: FileSystemWritableFileStream.write() has no reliable random-access position.
      const queue = new Map(); // start -> { buf } | { error }
      let nextFetch = existing;
      let nextWrite = existing;
      let progressBytes = existing;
      let active = 0;
      const launch = (start) => {
        const end = Math.min(start + OPFS_ISO_CHUNK, OPFS_ISO_SIZE) - 1;
        active++;
        (async () => {
          let lastErr;
          for (let attempt = 0; attempt < 4 && !ac.signal.aborted; attempt++) {
            try {
              const res = await fetch('/bomba6.iso', {
                headers: { Range: `bytes=${start}-${end}` }, cache: 'no-store', signal: ac.signal,
              });
              if (res.status !== 206) {
                res.body?.cancel().catch(() => {});
                throw new Error(`HTTP ${res.status} ao baixar a ISO.`);
              }
              const buf = await res.arrayBuffer();
              if (buf.byteLength !== end - start + 1) throw new Error('Bloco incompleto da ISO.');
              queue.set(start, { buf });
              return;
            } catch (err) {
              lastErr = err;
              if (!ac.signal.aborted) await sleep(700 * (attempt + 1));
            }
          }
          queue.set(start, { error: lastErr || new Error('Download cancelado.') });
        })().finally(() => { active--; });
      };

      while (nextWrite < OPFS_ISO_SIZE && !ac.signal.aborted) {
        while (active < OPFS_ISO_PARALLEL && nextFetch < OPFS_ISO_SIZE) {
          const start = nextFetch;
          nextFetch += Math.min(OPFS_ISO_CHUNK, OPFS_ISO_SIZE - start);
          launch(start);
        }
        const entry = queue.get(nextWrite);
        if (!entry) {
          await sleep(40);
          continue;
        }
        queue.delete(nextWrite);
        if (entry.error) throw entry.error;
        await writer.write(new Uint8Array(entry.buf));
        nextWrite += entry.buf.byteLength;
        progressBytes += entry.buf.byteLength;
        setCacheProgress(Math.min(100, Math.round((progressBytes / OPFS_ISO_SIZE) * 100)),
          `Baixando ISO • ${(progressBytes / 1048576).toFixed(0)} MB / 1552 MB`);
      }
      if (ac.signal.aborted) throw new Error('Download cancelado.');
      await writer.close();
      writer = null;
      const f = await handle.getFile();
      if (f.size !== OPFS_ISO_SIZE) throw new Error(`Arquivo salvo incompleto (${f.size} bytes).`);
      localStorage.setItem(OPFS_ISO_READY_KEY, '1');
      state.isoCached = true;
      setCacheProgress(100, 'ISO salva no navegador!');
      return true;
    };

    try {
      // Serialize writes across tabs so two open ProClash tabs never fight over the OPFS file.
      const result = navigator.locks?.request
        ? await navigator.locks.request('proclash-opfs-iso-writer', run)
        : await run();
      if (result === 'skipped') markIsoCacheUnavailable();
      return result;
    } catch (err) {
      if (writer) await writer.abort().catch(() => {}); // keeps the partial file for resuming
      state.isoCached = false;
      try { localStorage.removeItem(OPFS_ISO_READY_KEY); } catch {}
      els.cacheProgressLabel.textContent = `Erro ao baixar ISO: ${err.message}`;
      throw err;
    } finally {
      state.downloadingIso = false;
      state.isoDownloadAbort = null;
      await checkLocalCacheStatus();
    }
  }

  async function ensureStateBytes(mode) {
    const key = mode === 'pk' ? 'pkStateBytes' : 'uniformStateBytes';
    if (state[key]) return state[key];
    const url = mode === 'pk' ? '/states/pk_uniform.p2s' : '/states/uniform.p2s';
    try {
      if (typeof caches !== 'undefined') {
        const cache = await caches.open(CACHE_NAME);
        const hit = await cache.match(url);
        if (hit && hit.ok) {
          state[key] = new Uint8Array(await hit.arrayBuffer());
          return state[key];
        }
      }
    } catch {}
    const res = await fetch(url);
    if (!res.ok) throw new Error(`Falha ao baixar estado (${url})`);
    const buf = await res.arrayBuffer();
    try {
      if (typeof caches !== 'undefined') {
        const cache = await caches.open(CACHE_NAME);
        await cache.put(url, new Response(buf, { status: 200, headers: { 'Content-Type': 'application/octet-stream' } }));
      }
    } catch {}
    state[key] = new Uint8Array(buf);
    return state[key];
  }

  function pollWarmupStatus() {
    const tick = () => {
      const bridge = getBridge();
      if (!bridge) {
        els.emuDot.classList.remove('ready');
        els.emuPill.classList.remove('ready');
        els.emuStatusText.textContent = 'Carregando motor PS2...';
        setTimeout(tick, 500);
        return;
      }
      const st = bridge.status();
      if (st.vmState === 'running' && bridge.findEeBase() >= 0) {
        els.emuDot.classList.add('ready');
        els.emuDot.classList.remove('need-dl');
        els.emuPill.classList.add('ready');
        els.emuStatusText.textContent = state.isoCached
          ? 'Pronto para jogar (ISO Local)'
          : state.localCached ? 'Pronto para jogar (Dados Locais)' : 'Motor PS2 pronto';
        setTimeout(tick, 1500);
        return;
      }
      // If emulator finished loading BIOS/disc and stays in 'waiting', auto-boot it quietly!
      if ((st.vmState === 'waiting' || st.vmState === 'stopped') && st.bios && st.discOpened) {
        try { bridge.boot(); } catch {}
      }
      els.emuDot.classList.remove('ready');
      els.emuPill.classList.remove('ready');
      els.emuStatusText.textContent = `Preparando arena (${st.vmState || 'iniciando'})...`;
      setTimeout(tick, 500);
    };
    tick();
  }

  // ---------------- HELPERS ----------------
  function isTeamUnlocked(teamIdx) {
    return !!(state.user && Array.isArray(state.user.unlocked_teams) && state.user.unlocked_teams.includes(teamIdx));
  }

  function pickRandomOpponent(excludeIdx) {
    const pool = state.teams.filter((t) => t.index !== excludeIdx);
    return pool[Math.floor(Math.random() * pool.length)];
  }

  function switchLobbyView(viewName) {
    state.activeView = viewName;
    for (const btn of document.querySelectorAll('.pes19-nav .pill-tab[data-view]')) {
      btn.classList.toggle('active', btn.dataset.view === viewName);
    }
    if (els.viewPlay) els.viewPlay.hidden = viewName !== 'play';
    if (els.viewHome) els.viewHome.hidden = viewName !== 'home';
    if (els.viewMyTeams) els.viewMyTeams.hidden = viewName !== 'my-teams';
    if (els.viewMarket) els.viewMarket.hidden = viewName !== 'market';
  }

  function updateUserHeader() {
    if (!state.user) return;
    els.userDisplayName.textContent = state.user.name.split(' ')[0];
    els.walletBalance.textContent = formatBRL(state.user.balance_cents);
    els.myTeamsCount.textContent = String((state.user.unlocked_teams || []).length);
  }

  function renderHomeDashboard() {
    if (!state.user || !state.playerTeam) {
      els.heroPlayBtn.disabled = true;
      if (els.topbarClubCrest) els.topbarClubCrest.hidden = true;
      if (els.topbarClubName) els.topbarClubName.textContent = 'PROCLASH';
      if (els.cardClubCrest) els.cardClubCrest.hidden = true;
      return;
    }
    const team = state.playerTeam;
    if (els.topbarClubCrest) {
      els.topbarClubCrest.hidden = false;
      setCrestImg(els.topbarClubCrest, null, team);
    }
    if (els.topbarClubName) els.topbarClubName.textContent = team.name.toUpperCase();
    if (els.cardClubCrest) {
      els.cardClubCrest.hidden = false;
      setCrestImg(els.cardClubCrest, null, team);
    }
    const ts = teamStatsOf(team);
    setCrestImg(els.homeTeamCrest, null, team);
    els.homeTeamOvr.textContent = String(ts.ovr);
    els.homeTeamName.textContent = team.name;
    els.homeTeamLeague.textContent = team.league || 'Clube';
    els.homeTeamCat.textContent = team.category || '';
    if (els.homeTeamBio) els.homeTeamBio.textContent = buildTeamBio(team);
    if (els.homeRadarBadge) els.homeRadarBadge.textContent = `OVR ${ts.ovr}`;
    if (els.homeTeamRadar) els.homeTeamRadar.innerHTML = buildRadarSvg(ts, false);

    els.barAtk.style.width = `${ts.atk}%`; els.valAtk.textContent = String(ts.atk);
    els.barMid.style.width = `${ts.mid}%`; els.valMid.textContent = String(ts.mid);
    els.barDef.style.width = `${ts.def}%`; els.valDef.textContent = String(ts.def);
    els.barSpd.style.width = `${ts.spd}%`; els.valSpd.textContent = String(ts.spd);

    const st = state.user.stats || {};
    const trec = (st.team_records && st.team_records[String(team.index)]) || { wins: 0, draws: 0, losses: 0 };
    els.homeTeamRecordPill.textContent = `${trec.wins}V • ${trec.draws}E • ${trec.losses}D neste time`;
    els.heroPlayBtn.disabled = false;

    const w = Number(st.wins || 0);
    const d = Number(st.draws || 0);
    const l = Number(st.losses || 0);
    const total = w + d + l;
    els.statsTotalMatches.textContent = `${total} ${total === 1 ? 'partida' : 'partidas'}`;
    if (els.statsTotalCount) els.statsTotalCount.textContent = String(total);
    els.statWins.textContent = String(w);
    els.statDraws.textContent = String(d);
    els.statLosses.textContent = String(l);

    const winPct = total > 0 ? Math.round((w / total) * 100) : 0;
    els.winratePct.textContent = `${winPct}%`;

    const C = 289.03;
    if (total > 0) {
      const wl = (w / total) * C;
      const dl = (d / total) * C;
      const ll = (l / total) * C;
      els.donutWin.setAttribute('stroke-dasharray', `${wl.toFixed(2)} ${C}`);
      els.donutWin.setAttribute('stroke-dashoffset', '0');
      els.donutDraw.setAttribute('stroke-dasharray', `${dl.toFixed(2)} ${C}`);
      els.donutDraw.setAttribute('stroke-dashoffset', `-${wl.toFixed(2)}`);
      els.donutLoss.setAttribute('stroke-dasharray', `${ll.toFixed(2)} ${C}`);
      els.donutLoss.setAttribute('stroke-dashoffset', `-${(wl + dl).toFixed(2)}`);
    } else {
      els.donutWin.setAttribute('stroke-dasharray', `0 ${C}`);
      els.donutDraw.setAttribute('stroke-dasharray', `0 ${C}`);
      els.donutLoss.setAttribute('stroke-dasharray', `0 ${C}`);
    }

    const gf = Number(st.goals_for || 0);
    const ga = Number(st.goals_against || 0);
    const gd = gf - ga;
    const maxG = Math.max(1, gf, ga);
    els.statGf.textContent = String(gf);
    els.statGa.textContent = String(ga);
    if (els.statGd) els.statGd.textContent = gd > 0 ? `+${gd}` : String(gd);
    els.barGf.style.width = `${Math.round((gf / maxG) * 100)}%`;
    els.barGa.style.width = `${Math.round((ga / maxG) * 100)}%`;

    const recent = Array.isArray(st.recent_matches) ? st.recent_matches : [];
    els.recentMatchesList.innerHTML = '';
    renderHomeSquad();
  }

  function renderMyTeamsGrid() {
    if (!state.user) return;
    const ownedIds = state.user.unlocked_teams || [];
    const trecs = (state.user.stats && state.user.stats.team_records) || {};
    els.myTeamsGrid.innerHTML = '';

    for (const idx of ownedIds) {
      const team = state.teamsByIndex.get(idx);
      if (!team) continue;
      const isMain = state.playerTeam && state.playerTeam.index === team.index;
      const ts = teamStatsOf(team);
      const rec = trecs[String(team.index)] || { wins: 0, draws: 0, losses: 0 };

      const squad = getTeamSquad(team.index);
      const card = document.createElement('article');
      card.className = `mode-card-3d club-card-3d${isMain ? ' featured' : ''}`;
      card.tabIndex = 0;
      card.setAttribute('role', 'button');
      card.innerHTML = `
        <div class="card-3d-media"></div>
        <div class="card-3d-emblem">
          <img class="emblem-crest" src="${team.crest}" alt="${team.name}" loading="lazy">
        </div>
        <div class="card-3d-body">
          <h3>${team.name}</h3>
          <span class="club-3d-meta">${team.league || team.category} • OVR ${ts.ovr} • ${rec.wins}V/${rec.draws}E/${rec.losses}D</span>
          <div class="club-3d-stats">
            <span class="club-3d-stat-chip">ATK ${ts.atk}</span>
            <span class="club-3d-stat-chip">MID ${ts.mid}</span>
            <span class="club-3d-stat-chip">DEF ${ts.def}</span>
            <span class="club-3d-stat-chip">SPD ${ts.spd}</span>
          </div>
          <button type="button" class="btn-squad-mini" data-squad-open="${team.index}">Ver Elenco (${squad.length})</button>
          <span class="card-cta-tag">${isMain ? 'TIME PRINCIPAL' : 'Usar como Principal'}</span>
        </div>
      `;
      card.querySelector('[data-squad-open]')?.addEventListener('click', (e) => {
        e.stopPropagation();
        openSquadModal(team);
      });
      wireCard3D(card, async () => {
        if (isMain) { switchLobbyView('play'); return; }
        try {
          const res = await api('/api/teams/select-main', {
            method: 'POST',
            body: JSON.stringify({ team_index: team.index }),
          });
          state.user = res.user;
          state.playerTeam = team;
          renderMyTeamsGrid();
          renderHomeDashboard();
          renderTeamGrid();
          switchLobbyView('play');
        } catch (err) {
          alert(err.message);
        }
      });
      els.myTeamsGrid.appendChild(card);
    }
  }

  function renderTeamGrid() {
    const q = state.search.trim().toLowerCase();
    const cat = state.category;
    const filtered = state.teams.filter((t) => {
      if (cat === 'unlocked' && !isTeamUnlocked(t.index)) return false;
      else if (cat === 'Série B' && t.league !== 'Série B') return false;
      else if (cat === 'Série A' && t.league !== 'Série A') return false;
      else if (cat === 'Elite' && t.league !== 'Elite' && t.league !== 'Liga') return false;
      else if (cat === 'Seleções' && t.category !== 'Seleções') return false;
      else if (cat === 'Clássicos' && t.category !== 'Clássicos') return false;
      if (!q) return true;
      return t.name.toLowerCase().includes(q) || t.abbr.toLowerCase().includes(q) || (t.league || '').toLowerCase().includes(q);
    });

    els.teamCountLabel.textContent = String(filtered.length);
    els.teamGrid.innerHTML = '';

    for (const team of filtered) {
      const unlocked = isTeamUnlocked(team.index);
      const isSelected = state.playerTeam && state.playerTeam.index === team.index;
      const ts = teamStatsOf(team);
      const squad = getTeamSquad(team.index);
      const topStars = [...squad].sort((a, b) => (b.ovr || 0) - (a.ovr || 0)).slice(0, 2);
      const facesHtml = topStars.map((p) => {
        const src = playerPhotoUrl(p, team.name);
        const ini = escapeHtml((p.name || 'PL').slice(0, 2).toUpperCase());
        return `<span class="mk-face-chip" title="${escapeHtml(p.name)} (${p.pos} ${p.ovr})"><img src="${src}" alt="" loading="lazy" onerror="this.hidden=true;this.nextElementSibling.hidden=false;"><span class="mk-face-dot" hidden>${ini}</span><span>${escapeHtml(p.name)}</span></span>`;
      }).join('');
      const card = document.createElement('article');
      card.className = `market-card-3d${isSelected ? ' selected' : ''}${!unlocked ? ' locked' : ''}`;
      card.tabIndex = 0;
      card.setAttribute('role', 'button');
      card.innerHTML = `
        <div class="mk-top">
          <div class="mk-crest-wrap">
            <img src="${team.crest}" alt="${team.name}" loading="lazy">
          </div>
          <div class="mk-title-box">
            <h3>${team.name}</h3>
            <span class="mk-sub">${team.league || team.category} • ${team.category || 'Clubes'}</span>
          </div>
          <span class="mk-ovr-badge">OVR ${ts.ovr}</span>
        </div>
        <div class="mk-mid">
          <div class="mk-radar-box">${buildRadarSvg(ts, true)}</div>
          <div class="mk-info-box">
            <p class="mk-bio">${buildTeamBio(team)}</p>
            <div class="mk-mini-pills">
              <span>ATK ${ts.atk}</span>
              <span>MID ${ts.mid}</span>
              <span>DEF ${ts.def}</span>
              <span>SPD ${ts.spd}</span>
            </div>
          </div>
        </div>
        ${squad.length ? `
        <div class="mk-craques-strip">
          <div class="mk-craques-faces">${facesHtml}</div>
          <button type="button" class="btn-squad-mini" data-mk-squad="${team.index}">Elenco (${squad.length})</button>
        </div>` : ''}
        <div class="mk-bottom">
          ${
            unlocked
              ? `<span class="${isSelected ? 'tc-main' : 'tc-owned'}">${isSelected ? 'Principal' : 'Desbloqueado'}</span><span class="mk-action-hint">${isSelected ? 'Ativo no campo' : 'Definir principal'}</span>`
              : `<span class="tc-price">${formatBRL(team.price_cents)}</span><span class="mk-action-hint">Ver elenco e comprar</span>`
          }
        </div>
      `;
      card.querySelector('[data-mk-squad]')?.addEventListener('click', (e) => {
        e.stopPropagation();
        if (!unlocked) openUnlockModal(team);
        else openSquadModal(team);
      });
      wireCard3D(card, async () => {
        if (unlocked) {
          try {
            const res = await api('/api/teams/select-main', {
              method: 'POST',
              body: JSON.stringify({ team_index: team.index }),
            });
            state.user = res.user;
            state.playerTeam = team;
            renderHomeDashboard();
            renderMyTeamsGrid();
            renderTeamGrid();
            switchLobbyView('play');
          } catch (err) {
            alert(err.message);
          }
        } else {
          openUnlockModal(team);
        }
      });
      els.teamGrid.appendChild(card);
    }
  }

  function renderStarterModal() {
    els.starterGrid.innerHTML = '';
    const starters = state.teams.filter((t) => t.starter);
    for (const team of starters) {
      const card = document.createElement('button');
      card.type = 'button';
      card.className = 'team-card';
      card.innerHTML = `
        <img class="team-crest" src="${team.crest}" alt="${team.name}">
        <span class="tc-name">${team.name}</span>
        <span class="tc-meta">${team.league} • OVR ${teamStatsOf(team).ovr}</span>
        <span class="tc-owned">Grátis • Escolher</span>
      `;
      card.addEventListener('click', async () => {
        try {
          card.disabled = true;
          const res = await api('/api/teams/choose-starter', {
            method: 'POST',
            body: JSON.stringify({ team_index: team.index }),
          });
          applyAuthenticatedUser(res.user);
          els.starterModal.hidden = true;
        } catch (err) {
          alert(err.message);
          card.disabled = false;
        }
      });
      els.starterGrid.appendChild(card);
    }
    els.starterModal.hidden = false;
  }

  function applyAuthenticatedUser(user) {
    state.user = user;
    els.authScreen.hidden = true;
    els.startScreen.hidden = false;
    updateUserHeader();

    const mainIdx = user.main_team_index ?? user.starter_team_index;
    if (mainIdx !== null && mainIdx !== undefined && state.teamsByIndex.has(mainIdx)) {
      state.playerTeam = state.teamsByIndex.get(mainIdx);
      els.starterModal.hidden = true;
    } else {
      const firstOwned = (user.unlocked_teams || [])[0];
      state.playerTeam = firstOwned !== undefined ? state.teamsByIndex.get(firstOwned) : null;
      if (!state.playerTeam) renderStarterModal();
    }

    renderHomeDashboard();
    renderMyTeamsGrid();
    renderTeamGrid();
    switchLobbyView('play');
    checkLocalCacheStatus();
  }

  // ---------------- PRE-MATCH WIZARD: BET -> FULL-SCREEN ANIMATED DRAW ----------------
  function syncBetUi() {
    const cents = Math.max(1000, Math.round(Number(els.betCustomInput.value || 50) * 100));
    state.wizardBetCents = cents;
    els.betPayoutVal.textContent = formatBRL(cents * 2);

    for (const b of document.querySelectorAll('.bet-preset[data-cents]')) {
      b.classList.toggle('active', Number(b.dataset.cents) === cents);
    }

    const bal = state.user ? state.user.balance_cents : 0;
    const missing = cents > bal;
    els.betTopupBtn.hidden = !missing;
    els.betError.hidden = !missing;
    if (missing) {
      els.betError.textContent = `Saldo insuficiente (${formatBRL(bal)} disponível). Reduza a aposta ou deposite via PIX.`;
    }
  }

  function openBetModal(rematchRival = null, forcedMode = null) {
    if (!state.playerTeam || !state.user) return;
    // First time the player clicks Play: install the game files + ISO in the browser once.
    if (!state.localCached || (!state.isoCached && !state.isoCacheSkipped)) {
      runFirstTimeUpdate();
      return;
    }
    if (forcedMode === 'normal' || forcedMode === 'pk') {
      state.mode = forcedMode;
    }
    for (const p of document.querySelectorAll('.mode-pill')) {
      p.classList.toggle('active', p.dataset.mode === state.mode);
    }
    state.rematchLockedRival = rematchRival;
    setCrestImg(els.betPlayerCrest, null, state.playerTeam);
    els.betPlayerName.textContent = `${state.playerTeam.name} (OVR ${teamStatsOf(state.playerTeam).ovr})`;

    if (rematchRival) {
      els.betRematchTag.hidden = false;
      els.betRematchRival.textContent = rematchRival.name;
      els.goSlotBtn.textContent = 'Jogar Revanche Agora';
    } else {
      els.betRematchTag.hidden = true;
      els.goSlotBtn.textContent = 'Sortear Adversário';
    }

    syncBetUi();
    els.betModal.hidden = false;
  }

  function updateRerollUi() {
    if (state.freeRerollsLeft > 0) {
      els.slotRerollBtn.textContent = `Sortear Outro (${state.freeRerollsLeft} grátis)`;
      els.slotRerollHint.textContent = `${state.freeRerollsLeft} sorteios grátis restantes • Depois R$ 5,00 por giro`;
    } else {
      els.slotRerollBtn.textContent = 'Sortear Outro (R$ 5,00)';
      els.slotRerollHint.textContent = 'Giros grátis esgotados • Cada novo giro custa R$ 5,00';
    }
  }

  async function spinCasinoSlot() {
    if (state.slotSpinning || !state.playerTeam) return;
    cancelPrestage();
    state.slotSpinning = true;
    els.slotRerollBtn.disabled = true;
    els.slotLaunchBtn.disabled = true;
    els.slotFeedback.hidden = true;

    els.casinoBannerText.textContent = 'SORTEANDO ADVERSÁRIO...';
    els.slotAwayName.textContent = 'Sorteando...';
    els.slotAwayOvr.textContent = 'OVR --';

    const finalRival = pickRandomOpponent(state.playerTeam.index);
    const totalTiles = 34;
    const winIdx = 28;
    const tileStep = 124; // 112px width + 12px gap

    els.rouletteTrack.style.transition = 'none';
    els.rouletteTrack.style.transform = 'translateX(0px)';
    els.rouletteTrack.innerHTML = '';

    for (let i = 0; i < totalTiles; i++) {
      const t = i === winIdx ? finalRival : pickRandomOpponent(state.playerTeam.index);
      const tile = document.createElement('div');
      tile.className = 'roulette-tile';
      tile.dataset.idx = String(i);
      tile.innerHTML = `<img src="${t.crest}" alt=""><span>${t.name}</span>`;
      els.rouletteTrack.appendChild(tile);
    }

    const ticker = setInterval(() => {
      const rnd = pickRandomOpponent(state.playerTeam.index);
      if (rnd) setCrestImg(els.slotAwayCrest, null, rnd);
    }, 85);

    // Force reflow then glide horizontally across the teams until centered on winIdx
    void els.rouletteTrack.offsetWidth;
    const jitter = Math.floor(Math.random() * 24) - 12;
    const targetOffset = -(winIdx * tileStep + 56 + jitter);
    els.rouletteTrack.style.transition = 'transform 1.75s cubic-bezier(0.12, 0.86, 0.22, 1)';
    els.rouletteTrack.style.transform = `translateX(${targetOffset}px)`;

    await sleep(1800);
    clearInterval(ticker);

    const winTile = els.rouletteTrack.querySelector(`[data-idx="${winIdx}"]`);
    if (winTile) winTile.classList.add('winner');

    state.cpuTeam = finalRival;
    setCrestImg(els.slotAwayCrest, null, finalRival);
    els.slotAwayName.textContent = finalRival.name;
    els.slotAwayOvr.textContent = `${finalRival.league || ''} • OVR ${teamStatsOf(finalRival).ovr}`;
    els.casinoBannerText.textContent = `CONFRONTO DEFINIDO: ${finalRival.name.toUpperCase()}`;

    updateRerollUi();
    els.slotRerollBtn.disabled = false;
    els.slotLaunchBtn.disabled = false;
    state.slotSpinning = false;

    // Immediately pre-stage the drawn match quietly (muted) in background!
    startBackgroundPrestage(state.playerTeam, finalRival, state.mode);
  }

  function openSlotModal() {
    state.freeRerollsLeft = 3;
    els.slotBetLabel.textContent = formatBRL(state.wizardBetCents);
    els.slotModeLabel.textContent = state.mode === 'pk' ? 'Só Pênaltis • Prêmio 2x' : 'Partida Oficial • Prêmio 2x';
    setCrestImg(els.slotHomeCrest, null, state.playerTeam);
    els.slotHomeName.textContent = state.playerTeam.name;
    els.slotHomeOvr.textContent = `OVR ${teamStatsOf(state.playerTeam).ovr}`;
    els.betModal.hidden = true;
    els.slotModal.hidden = false;
    updateRerollUi();
    spinCasinoSlot();
  }

  // ---------------- PIX & UNLOCK ----------------
  function openPixModal(prefillCents = 5000) {
    els.pixStepAmount.hidden = false;
    els.pixStepQr.hidden = true;
    els.pixFeedback.hidden = true;
    els.pixCustomInput.value = String(Math.max(5, Math.ceil(prefillCents / 100)));
    for (const b of document.querySelectorAll('.pix-preset')) {
      b.classList.toggle('active', Number(b.dataset.cents) === prefillCents);
    }
    els.pixModal.hidden = false;
  }

  function openUnlockModal(team) {
    state.pendingUnlockTeam = team;
    state.unlockSquadSearch = '';
    if (els.unlockSquadSearch) els.unlockSquadSearch.value = '';
    setCrestImg(els.unlockCrest, null, team);
    const ts = teamStatsOf(team);
    els.unlockTeamName.textContent = team.name;
    els.unlockTeamLeague.textContent = `${team.league || team.category} • OVR ${ts.ovr}`;
    els.unlockPrice.textContent = formatBRL(team.price_cents);
    const bal = state.user ? state.user.balance_cents : 0;
    els.unlockBalance.textContent = `Seu saldo atual: ${formatBRL(bal)}`;
    if (els.unlockTeamRadar) els.unlockTeamRadar.innerHTML = buildRadarSvg(ts, false);
    renderSquadCards(els.unlockSquadGrid, els.unlockSquadCount, team, 'all', '');
    const canAfford = bal >= (team.price_cents || 0);
    els.unlockConfirmBtn.hidden = !canAfford;
    els.unlockGoPixBtn.hidden = canAfford;
    els.unlockModal.hidden = false;
  }

  // ---------------- PS2 GAMEPLAY + HALFTIME + ABORT PAUSE ----------------
  function applyMatchSettings(bridge, homeIdx, awayIdx, difficulty, minutes) {
    bridge.writeU16(ADDR_HOME_TEAM, homeIdx);
    bridge.writeU16(ADDR_AWAY_TEAM, awayIdx);
    bridge.writeU8(ADDR_DIFFICULTY, difficulty);

    const cfgGl = bridge.readU32(PTR_CFG_GLOBAL);
    if (cfgGl && cfgGl >= 0x00100000 && cfgGl < 0x01F00000 && minutes > 0) {
      bridge.writeU8(cfgGl + 0x2DC, minutes);
    }
    const cfgEx = bridge.readU32(PTR_CFG_EXHIB);
    if (cfgEx && cfgEx >= 0x00100000 && cfgEx < 0x01F00000 && minutes > 0) {
      bridge.writeU8(cfgEx + 12, minutes);
    }
  }

  function ensureAlarmAudio() {
    try {
      if (!state.alarmAudioCtx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (AC) state.alarmAudioCtx = new AC();
      }
      if (state.alarmAudioCtx && state.alarmAudioCtx.state === 'suspended') {
        state.alarmAudioCtx.resume().catch(() => {});
      }
      if (!state.sfxLossStart) {
        state.sfxLossStart = new Audio('/assets/sfx-losstime-start.mp3');
        state.sfxLossStart.preload = 'auto';
      }
      if (!state.sfxFinalWhistle) {
        state.sfxFinalWhistle = new Audio('/assets/sfx-final-whistle.mp3');
        state.sfxFinalWhistle.preload = 'auto';
      }
    } catch {}
    return state.alarmAudioCtx;
  }

  function stopEndMatchAudio() {
    try {
      if (state.sfxFinalWhistle) {
        state.sfxFinalWhistle.pause();
        state.sfxFinalWhistle.currentTime = 0;
      }
      if (state.sfxLossStart) {
        state.sfxLossStart.pause();
        state.sfxLossStart.currentTime = 0;
      }
    } catch {}
  }

  function playLossStartSfx() {
    ensureAlarmAudio();
    try {
      if (state.sfxLossStart) {
        state.sfxLossStart.volume = 0.85;
        state.sfxLossStart.currentTime = 0;
        state.sfxLossStart.play().catch(() => {});
      }
    } catch {}
  }

  function playFinalWhistleAndMusic() {
    ensureAlarmAudio();
    try {
      if (state.sfxFinalWhistle) {
        state.sfxFinalWhistle.volume = 0.9;
        state.sfxFinalWhistle.currentTime = 0;
        state.sfxFinalWhistle.play().catch(() => {});
      }
    } catch {}
  }

  function playWarningTick() {
    const ctx = ensureAlarmAudio();
    if (!ctx) return;
    try {
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(660, now);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(0.11, now + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.065);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.07);
    } catch {}
  }

  function playCountdownAlarm(stepNumber) {
    const ctx = ensureAlarmAudio();
    if (!ctx) return;
    try {
      const now = ctx.currentTime;
      // Escalating pitch for 5 -> 4 -> 3 -> 2 -> 1 countdown
      const freqs = [880, 932.33, 987.77, 1108.73, 1318.51];
      const baseFreq = freqs[Math.min(4, Math.max(0, stepNumber - 1))];
      const hiFreq = baseFreq * 1.45;
      const pulses = stepNumber >= 4 ? 2 : 1;
      for (let p = 0; p < pulses; p++) {
        const start = now + p * 0.12;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(p === 0 ? baseFreq : hiFreq, start);
        gain.gain.setValueAtTime(0.0001, start);
        gain.gain.exponentialRampToValueAtTime(0.32, start + 0.012);
        gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.11);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(start);
        osc.stop(start + 0.12);
      }
    } catch {}
  }

  function playCoinTick(stepIdx) {
    const ctx = ensureAlarmAudio();
    if (!ctx) return;
    try {
      const now = ctx.currentTime;
      const pitchBoost = Math.min(280, stepIdx * 12);
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(987.77 + pitchBoost, now);
      osc.frequency.setValueAtTime(1318.51 + pitchBoost, now + 0.045);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(0.24, now + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.14);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.15);
    } catch {}
  }

  function playVictoryFanfare() {
    const ctx = ensureAlarmAudio();
    if (!ctx) return;
    try {
      const now = ctx.currentTime;
      const notes = [523.25, 659.25, 783.99, 1046.5];
      notes.forEach((f, idx) => {
        const t = now + idx * 0.09;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(f, t);
        gain.gain.setValueAtTime(0.0001, t);
        gain.gain.exponentialRampToValueAtTime(0.2, t + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.35);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(t);
        osc.stop(t + 0.36);
      });
    } catch {}
  }

  function stopLossTimeCountdown(hideUi = true) {
    if (state.lossRafId) {
      cancelAnimationFrame(state.lossRafId);
      state.lossRafId = 0;
    }
    state.lossTimeActive = false;
    state.lossLastTickAt = 0;
    if (hideUi && els.losstimeTimer) {
      els.losstimeTimer.hidden = true;
      els.losstimeTimer.classList.remove('is-warning', 'is-critical');
    }
  }

  function renderLossTimeDigits(ms) {
    const clamped = Math.max(0, Math.round(ms));
    const sec = Math.floor(clamped / 1000);
    const remMs = clamped % 1000;
    if (els.ltSec) els.ltSec.textContent = String(sec).padStart(2, '0');
    if (els.ltMs) els.ltMs.textContent = String(remMs).padStart(3, '0');
    if (els.losstimeTimer) {
      els.losstimeTimer.classList.toggle('is-warning', clamped <= 20000 && clamped > 5000);
      els.losstimeTimer.classList.toggle('is-critical', clamped <= 5000);
    }
  }

  function tickLossTimeLoop(bridge) {
    if (!state.playing || !state.lossTimeActive || state.endingMatch) return;
    const now = performance.now();
    if (!state.abortPaused) {
      const dt = Math.max(0, Math.min(250, now - state.lossLastTickAt));
      state.lossRemainingMs = Math.max(0, state.lossRemainingMs - dt);
    }
    state.lossLastTickAt = now;
    renderLossTimeDigits(state.lossRemainingMs);

    // Subtle warning tick per second during 20s..6s
    if (!state.abortPaused && state.lossRemainingMs <= 20000 && state.lossRemainingMs > 5000) {
      const curWarnSec = Math.ceil(state.lossRemainingMs / 1000);
      if (curWarnSec !== state.lossWarnTickSec) {
        state.lossWarnTickSec = curWarnSec;
        playWarningTick();
      }
    }

    // Countdown 5... 4... 3... 2... 1... audio alarms on every second <= 5s
    const thresholds = [5000, 4000, 3000, 2000, 1000];
    for (let i = 0; i < thresholds.length; i++) {
      if (state.lossRemainingMs <= thresholds[i] && state.lossAlarmsFired < i + 1) {
        state.lossAlarmsFired = i + 1;
        if (els.losstimeTimer) els.losstimeTimer.dataset.alarms = String(i + 1);
        playCountdownAlarm(i + 1);
        break;
      }
    }

    if (state.lossRemainingMs <= 0) {
      stopLossTimeCountdown(true);
      triggerSingleHalfEndSequence(bridge);
      return;
    }
    state.lossRafId = requestAnimationFrame(() => tickLossTimeLoop(bridge));
  }

  function startLossTimeCountdown(bridge) {
    if (state.lossTimeActive || state.endingMatch) return;
    state.lossTimeActive = true;
    state.lossRemainingMs = 60000;
    state.lossLastTickAt = performance.now();
    state.lossAlarmsFired = 0;
    state.lossWarnTickSec = 0;
    if (els.losstimeTimer) {
      els.losstimeTimer.hidden = false;
      els.losstimeTimer.dataset.alarms = '0';
      els.losstimeTimer.classList.remove('is-warning', 'is-critical');
    }
    renderLossTimeDigits(60000);
    playLossStartSfx();
    state.lossRafId = requestAnimationFrame(() => tickLossTimeLoop(bridge));
  }

  function animateCoinBalance(beforeCents, afterCents, gainCents) {
    if (state.coinAnimTimer) {
      clearInterval(state.coinAnimTimer);
      state.coinAnimTimer = 0;
    }
    if (!els.cwBalanceVal || !els.cwDeltaPill) return;
    if (gainCents <= 0 || afterCents <= beforeCents) {
      els.cwBalanceVal.textContent = formatBRL(afterCents);
      if (gainCents < 0) {
        els.cwDeltaPill.className = 'cw-delta-pill loss';
        els.cwDeltaPill.textContent = `-${formatBRL(Math.abs(gainCents))}`;
        els.cwDeltaPill.hidden = false;
      } else {
        els.cwDeltaPill.hidden = true;
      }
      return;
    }

    const totalSteps = Math.min(20, Math.max(8, Math.round(gainCents / 500)));
    let step = 0;
    els.cwBalanceVal.textContent = formatBRL(beforeCents);
    els.cwDeltaPill.className = 'cw-delta-pill';
    els.cwDeltaPill.textContent = `+ ${formatBRL(gainCents)}`;
    els.cwDeltaPill.hidden = false;

    state.coinAnimTimer = setInterval(() => {
      if (!state.playing && els.matchClosing?.hidden) {
        clearInterval(state.coinAnimTimer);
        state.coinAnimTimer = 0;
        return;
      }
      step += 1;
      const ratio = Math.min(1, step / totalSteps);
      const cur = Math.round(beforeCents + (afterCents - beforeCents) * ratio);
      els.cwBalanceVal.textContent = formatBRL(cur);
      if (els.cwCoinChip) {
        els.cwCoinChip.classList.remove('pop');
        void els.cwCoinChip.offsetWidth;
        els.cwCoinChip.classList.add('pop');
      }
      playCoinTick(step);
      if (step >= totalSteps) {
        clearInterval(state.coinAnimTimer);
        state.coinAnimTimer = 0;
        els.cwBalanceVal.textContent = formatBRL(afterCents);
      }
    }, 85);
  }

  async function exitClosingToLobby(openPlayAgain = false) {
    if (state.coinAnimTimer) {
      clearInterval(state.coinAnimTimer);
      state.coinAnimTimer = 0;
    }
    stopEndMatchAudio();
    const info = state.closingOutcomeData;
    state.closingOutcomeData = null;
    if (els.matchClosing) {
      els.matchClosing.hidden = true;
      els.matchClosing.classList.remove('is-closed', 'has-actions');
    }
    state.playing = false;
    state.abortPaused = false;
    state.endingMatch = false;
    els.abortConfirmModal.hidden = true;

    const bridge = getBridge();
    try {
      if (bridge) {
        bridge.clearVirtualPad?.();
        bridge.setBootStateBytes?.(null);
        bridge.setMuted(true);
        bridge.setBlockAllInput(false);
        bridge.setBlockStart(false);
      }
    } catch {}

    if (document.fullscreenElement) {
      try { await document.exitFullscreen(); } catch {}
    }

    els.matchScreen.classList.add('is-idle');
    els.matchScreen.classList.remove('is-loading');
    els.startScreen.hidden = false;

    updateUserHeader();
    renderHomeDashboard();
    renderMyTeamsGrid();
    renderTeamGrid();
    reWarmLobbyState();

    if (openPlayAgain) {
      els.resultBanner.hidden = true;
      els.revengeModal.hidden = true;
      openBetModal(null, state.mode === 'pk' ? 'pk' : 'normal');
      return;
    }

    if (!info) return;
    els.resultBanner.hidden = false;
    els.resultBanner.className = 'result-banner';
    if (info.outcome === 'win') {
      els.resultBanner.classList.add('win');
      els.resultHeadline.textContent = `Vitória! Você ganhou ${formatBRL(info.payoutCents)}!`;
    } else if (info.outcome === 'loss') {
      els.resultHeadline.textContent = `Derrota. Aposta de ${formatBRL(info.betCents)} perdida`;
    } else {
      els.resultBanner.classList.add('draw');
      els.resultHeadline.textContent = `Empate! Aposta de ${formatBRL(info.betCents)} devolvida`;
    }
    els.resultTag.textContent = 'RESULTADO FINAL';
    els.resultScore.textContent = `${state.playerTeam.name} ${info.hg} × ${info.ag} ${state.cpuTeam.name}${info.extraNote || ''}`;
    const st = state.user?.stats || { wins: 0, draws: 0, losses: 0 };
    els.resultRecord.textContent = `Saldo atual: ${formatBRL(state.user?.balance_cents || 0)} • Histórico: ${st.wins}V • ${st.draws}E • ${st.losses}D`;
  }

  async function triggerSingleHalfEndSequence(bridge) {
    if (!state.playing || state.endingMatch) return;
    state.endingMatch = true;
    clearInterval(state.watcherTimer);
    state.watcherTimer = 0;
    stopLossTimeCountdown(true);
    els.abortConfirmModal.hidden = true;

    const hg = state.lastHomeGoals;
    const ag = state.lastAwayGoals;
    const outcome = hg > ag ? 'win' : hg < ag ? 'loss' : 'draw';
    const betCents = state.activeBetCents || 0;
    const balBefore = state.user ? state.user.balance_cents : 0;

    try {
      if (bridge) {
        bridge.clearVirtualPad?.();
        bridge.setBlockAllInput(true);
        bridge.setBlockStart(false);
        bridge.setMuted(true);
      }
    } catch {}

    // Play uploaded final whistle + celebratory music at 00.000!
    playFinalWhistleAndMusic();

    // Settle bet in parallel while diagonal wipe + bouncing icon play
    const finishPromise = (async () => {
      let settled = null;
      if (state.activeMatchId) {
        try {
          settled = await api('/api/matches/finish', {
            method: 'POST',
            body: JSON.stringify({
              match_id: state.activeMatchId,
              outcome,
              home_goals: hg,
              away_goals: ag,
            }),
          });
          if (settled?.user) state.user = settled.user;
        } catch (err) {
          console.error('Erro ao liquidar aposta:', err);
        }
        state.activeMatchId = null;
      }
      return settled;
    })();

    if (!els.matchClosing) {
      await finishPromise;
      await showResultAndReturn(outcome, hg, ag, ' (Tempo Único)');
      return;
    }

    els.matchClosing.classList.remove('is-closed', 'has-actions');
    if (els.closingIconStage) {
      els.closingIconStage.classList.remove('is-bouncing', 'is-exit');
      els.closingIconStage.hidden = false;
    }
    if (els.closingFinalCard) els.closingFinalCard.hidden = true;
    if (els.closingTitle) {
      els.closingTitle.classList.toggle('is-victory-big', outcome === 'win');
      els.closingTitle.textContent = outcome === 'win' ? 'VITÓRIA!' : outcome === 'draw' ? 'EMPATE' : 'FIM DE JOGO';
    }
    if (els.closingOutcomeBadge) {
      els.closingOutcomeBadge.className = `closing-badge ${outcome}`;
      els.closingOutcomeBadge.textContent = outcome === 'win' ? 'FIM DE JOGO • CAMPEÃO DA PARTIDA' : outcome === 'loss' ? 'DERROTA' : 'EMPATE';
    }
    if (els.closingHomeName) els.closingHomeName.textContent = state.playerTeam?.abbr || state.playerTeam?.name || 'VOCÊ';
    if (els.closingAwayName) els.closingAwayName.textContent = state.cpuTeam?.abbr || state.cpuTeam?.name || 'CPU';
    setCrestImg(els.closingHomeCrest, null, state.playerTeam);
    setCrestImg(els.closingAwayCrest, null, state.cpuTeam);
    if (els.closingScoreVal) els.closingScoreVal.textContent = `${hg} × ${ag}`;

    els.matchClosing.hidden = false;
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    if (!state.playing) return;

    // 1. Diagonal screen close sweep
    els.matchClosing.classList.add('is-closed');
    await sleep(740);
    if (!state.playing) return;

    // Freeze VM silently behind the closed screen
    try { bridge?.stop?.(); } catch {}

    // 2. ProClash icon pops in front and bounces
    if (els.closingIconStage) els.closingIconStage.classList.add('is-bouncing');
    await sleep(1900);
    if (!state.playing) return;

    // 3. Icon disappears -> "FIM DE JOGO" / giant "VITÓRIA!" + coin-by-coin balance animation
    if (els.closingIconStage) els.closingIconStage.classList.add('is-exit');
    await sleep(320);
    if (!state.playing) return;
    if (els.closingIconStage) els.closingIconStage.hidden = true;

    const settled = await finishPromise;
    const balAfter = state.user ? state.user.balance_cents : balBefore;
    const payoutCents = settled?.payout_cents || 0;
    const gainCents = outcome === 'loss' ? -betCents : Math.max(0, balAfter - balBefore);

    state.closingOutcomeData = {
      outcome,
      hg,
      ag,
      betCents,
      payoutCents,
      extraNote: ' (Tempo Único)',
    };

    if (els.cwLabel) {
      els.cwLabel.textContent = outcome === 'win' ? 'Novo Saldo (Prêmio 2x)' : outcome === 'draw' ? 'Saldo (Aposta Devolvida)' : 'Saldo Atual';
    }
    if (els.closingPlayAgainBtn) {
      els.closingPlayAgainBtn.textContent = 'Jogar Novamente';
    }
    els.matchClosing.classList.add('has-actions');
    if (els.closingFinalCard) els.closingFinalCard.hidden = false;
    if (outcome === 'win') playVictoryFanfare();
    animateCoinBalance(balBefore, balAfter, gainCents);
  }

  async function pauseMatchForConfirm() {
    if (!state.playing || state.abortPaused || state.endingMatch) return;
    state.abortPaused = true;
    state.resumingAbort = false;
    state.pausedViaStart = false;
    state.pausedViaStop = false;
    state.pausedSnapshot = null;

    els.abortConfirmDesc.innerHTML = `Se você sair antes do apito final, perderá automaticamente a sua aposta de <strong>${formatBRL(state.activeBetCents)}</strong>.`;
    els.abortResumeBtn.disabled = true;
    els.abortResumeBtn.textContent = 'Pausando emulação...';
    els.abortConfirmModal.hidden = false;

    const bridge = getBridge();
    if (!bridge) {
      els.abortResumeBtn.disabled = false;
      els.abortResumeBtn.textContent = 'Continuar Jogando';
      return;
    }

    bridge.setBlockAllInput(true);
    bridge.setMuted(true);

    state.pausePrepPromise = (async () => {
      try {
        const st = bridge.status();
        if (st.vmState === 'running') {
          const snap = await bridge.saveStateBytes('abort_snap.p2s');
          if (snap && state.abortPaused) {
            state.pausedSnapshot = snap;
            bridge.stop();
            const stopDl = performance.now() + 5000;
            while (performance.now() < stopDl) {
              const vm = bridge.status().vmState;
              if (vm !== 'running' && vm !== 'starting') break;
              await sleep(40);
            }
            state.pausedViaStop = true;
          }
        }
      } catch {}
    })();

    await state.pausePrepPromise;
    if (state.abortPaused && !state.resumingAbort) {
      els.abortResumeBtn.disabled = false;
      els.abortResumeBtn.textContent = 'Continuar Jogando';
    }
  }

  async function resumeMatchFromAbort() {
    if (!state.abortPaused || state.resumingAbort) return;
    state.resumingAbort = true;
    els.abortResumeBtn.disabled = true;
    els.abortResumeBtn.textContent = 'Retomando...';

    const bridge = getBridge();
    try {
      if (state.pausePrepPromise) {
        await state.pausePrepPromise;
      }

      if (bridge && state.pausedViaStop && state.pausedSnapshot) {
        const stopDl = performance.now() + 5000;
        while (performance.now() < stopDl) {
          const vm = bridge.status().vmState;
          if (vm === 'stopped' || vm === 'waiting' || vm === 'failed') break;
          await sleep(40);
        }
        // Boot atomically into the paused snapshot with zero extra loading screen
        bridge.setBootStateBytes(state.pausedSnapshot, 'abort_snap.p2s');
        bridge.boot();
        const bootDl = performance.now() + 20000;
        while (performance.now() < bootDl) {
          const st = bridge.status();
          if (st.vmState === 'running' && bridge.findEeBase(true) >= 0) break;
          await sleep(60);
        }
        bridge.setBootStateBytes(null);
        await sleep(120);
      }

      if (bridge) {
        const curPhase = bridge.readU8(ADDR_PHASE) ?? 0;
        const fin = bridge.readU8(ADDR_FINISHED) ?? 0;
        bridge.setBlockAllInput(false);
        bridge.setBlockStart(curPhase === 1 || curPhase === 14 || (curPhase === 5 && fin === 0));
        try { bridge.setHdFilter?.(state.hdFilter); } catch {}
        try { bridge.setVolume?.(state.gameVolume); } catch {}
        bridge.setMuted(!!state.gameMuted);
        try { els.emuFrame.contentWindow.dispatchEvent(new Event('resize')); } catch {}
        els.emuFrame.focus();
        bridge.focusScreen();
      }
      if (state.lossTimeActive) {
        state.lossLastTickAt = performance.now();
      }
    } finally {
      els.abortConfirmModal.hidden = true;
      els.abortResumeBtn.disabled = false;
      els.abortResumeBtn.textContent = 'Continuar Jogando';
      state.abortPaused = false;
      state.resumingAbort = false;
      state.pausedViaStart = false;
      state.pausedViaStop = false;
      state.pausedSnapshot = null;
      state.pausePrepPromise = null;
    }
  }

  async function refundAndReturnToLobby() {
    clearInterval(state.watcherTimer);
    state.watcherTimer = 0;
    cancelPrestage();
    stopLossTimeCountdown(true);
    if (els.matchClosing) {
      els.matchClosing.hidden = true;
      els.matchClosing.classList.remove('is-closed');
    }
    state.playing = false;
    state.abortPaused = false;
    state.endingMatch = false;
    els.abortConfirmModal.hidden = true;
    els.loadingErrorActions.hidden = true;

    const bridge = getBridge();
    try {
      if (bridge) {
        bridge.clearVirtualPad?.();
        bridge.setBootStateBytes?.(null);
        bridge.setMuted(true);
        bridge.setBlockAllInput(false);
        bridge.setBlockStart(false);
      }
    } catch {}

    let refunded = 0;
    if (state.activeMatchId) {
      try {
        const res = await api('/api/matches/refund', {
          method: 'POST',
          body: JSON.stringify({ match_id: state.activeMatchId }),
        });
        refunded = res.refunded_cents || 0;
        if (res.user) state.user = res.user;
      } catch (err) {
        console.error('Erro ao reembolsar:', err);
      }
    }
    state.activeMatchId = null;

    if (document.fullscreenElement) {
      try { await document.exitFullscreen(); } catch {}
    }

    els.matchScreen.classList.add('is-idle');
    els.matchScreen.classList.remove('is-loading');
    els.startScreen.hidden = false;

    updateUserHeader();
    renderHomeDashboard();
    renderMyTeamsGrid();
    renderTeamGrid();
    reWarmLobbyState();

    if (refunded > 0) {
      els.resultBanner.hidden = false;
      els.resultBanner.className = 'result-banner draw';
      els.resultTag.textContent = 'APOSTA DEVOLVIDA';
      els.resultHeadline.textContent = `Valor de ${formatBRL(refunded)} devolvido para sua carteira!`;
      els.resultScore.textContent = 'Houve um erro ao iniciar a arena, mas seu dinheiro está 100% seguro.';
      els.resultRecord.textContent = `Saldo atual: ${formatBRL(state.user?.balance_cents || 0)}`;
    }
  }

  async function showResultAndReturn(outcome, homeGoals, awayGoals, extraNote = '') {
    clearInterval(state.watcherTimer);
    state.watcherTimer = 0;
    cancelPrestage();
    stopLossTimeCountdown(true);
    if (els.matchClosing) {
      els.matchClosing.hidden = true;
      els.matchClosing.classList.remove('is-closed');
    }
    state.playing = false;
    state.abortPaused = false;
    state.endingMatch = false;
    els.abortConfirmModal.hidden = true;

    const bridge = getBridge();
    try {
      if (bridge) {
        bridge.clearVirtualPad?.();
        bridge.setBootStateBytes?.(null);
        bridge.setMuted(true);
        bridge.setBlockAllInput(false);
        bridge.setBlockStart(false);
      }
    } catch {}

    const betCents = state.activeBetCents || 0;
    let settled = null;
    if (state.activeMatchId) {
      try {
        settled = await api('/api/matches/finish', {
          method: 'POST',
          body: JSON.stringify({
            match_id: state.activeMatchId,
            outcome,
            home_goals: homeGoals,
            away_goals: awayGoals,
          }),
        });
        if (settled.user) state.user = settled.user;
      } catch (err) {
        console.error('Erro ao liquidar aposta:', err);
      }
    }
    state.activeMatchId = null;

    if (document.fullscreenElement) {
      try { await document.exitFullscreen(); } catch {}
    }

    els.matchScreen.classList.add('is-idle');
    els.matchScreen.classList.remove('is-loading');
    els.startScreen.hidden = false;

    updateUserHeader();
    renderHomeDashboard();
    renderMyTeamsGrid();
    renderTeamGrid();
    reWarmLobbyState();

    const payout = settled ? settled.payout_cents : 0;
    els.resultBanner.hidden = false;
    els.resultBanner.className = 'result-banner';
    if (outcome === 'win') {
      els.resultBanner.classList.add('win');
      els.resultHeadline.textContent = `Vitória! Você ganhou ${formatBRL(payout)}!`;
    } else if (outcome === 'draw') {
      els.resultBanner.classList.add('draw');
      els.resultHeadline.textContent = `Empate! Aposta de ${formatBRL(betCents)} devolvida`;
    } else {
      els.resultBanner.classList.add('loss');
      els.resultHeadline.textContent = `Partida interrompida — Aposta de ${formatBRL(betCents)} perdida`;
    }

    els.resultTag.textContent = outcome === 'aborted' ? 'ENCERRADA ANTES DO FIM' : (state.mode === 'pk' ? 'SÓ PÊNALTIS' : 'RESULTADO FINAL');
    els.resultScore.textContent = `${state.playerTeam.name} ${homeGoals} × ${awayGoals} ${state.cpuTeam.name}${extraNote}`;
    const st = state.user?.stats || { wins: 0, draws: 0, losses: 0 };
    els.resultRecord.textContent = `Saldo atual: ${formatBRL(state.user?.balance_cents || 0)} • Histórico: ${st.wins}V • ${st.draws}E • ${st.losses}D`;
  }

  function startMatchWatcher(bridge) {
    clearInterval(state.watcherTimer);
    stopLossTimeCountdown(true);
    state.lastHomeGoals = 0;
    state.lastAwayGoals = 0;
    state.lastHomePk = 0;
    state.lastAwayPk = 0;
    state.hadPitchPlay = false;
    state.sawClockTicking = false;
    state.endingMatch = false;
    state.prevTicks = 0;

    state.watcherTimer = setInterval(() => {
      if (!state.playing || state.abortPaused || state.endingMatch) return;
      const statsPtr = bridge.readU32(ADDR_STATS_PTR);
      if (!statsPtr || statsPtr < 0x00100000 || statsPtr >= 0x01F00000) return;

      const homeReg = bridge.readU16(statsPtr + OFF_HOME_GOALS) ?? 0;
      const awayReg = bridge.readU16(statsPtr + OFF_AWAY_GOALS) ?? 0;
      const homePk = bridge.readU16(statsPtr + OFF_HOME_PK_GOALS) ?? 0;
      const awayPk = bridge.readU16(statsPtr + OFF_AWAY_PK_GOALS) ?? 0;
      const phase = bridge.readU8(ADDR_PHASE) ?? 0;
      const subphase = bridge.readU8(ADDR_SUBPHASE) ?? 0;
      const finishedFlag = bridge.readU8(ADDR_FINISHED) ?? 0;
      const pitchOn = bridge.readU8(ADDR_PITCH_ON) ?? 0;
      const halfNum = bridge.readU8(ADDR_HALF_NUM) ?? 0;
      const lossActive = bridge.readU8(ADDR_LOSS_ACTIVE) ?? 0;
      const halfTicks = Math.max(1000, bridge.readU32(ADDR_HALF_TICKS_LIMIT) || 9000);
      const ticksRem = bridge.readU32(ADDR_HALF_TICKS_REM) ?? halfTicks;
      const st = bridge.status();

      // ADDR_HALF_TICKS_REM counts down from halfTicks -> 0 ONLY while regular 1st-half clock runs
      const validRem = (state.hadPitchPlay && ticksRem <= halfTicks) ? ticksRem : halfTicks;
      const elapsedTicks = Math.max(0, halfTicks - validRem);
      const halfFootSec = Math.min(2700, Math.floor((elapsedTicks / halfTicks) * 2700));
      const dispMM = String(Math.floor(halfFootSec / 60)).padStart(2, '0');
      const dispSS = String(halfFootSec % 60).padStart(2, '0');

      if (pitchOn === 1 && (phase === 1 || phase === 14)) {
        state.hadPitchPlay = true;
        if (halfNum === 0 && ticksRem > 100 && ticksRem <= halfTicks) {
          state.sawClockTicking = true;
        }
      }

      if (homeReg < 50 && awayReg < 50) {
        state.lastHomeGoals = homeReg;
        state.lastAwayGoals = awayReg;
      }
      if (homePk < 50 && awayPk < 50) {
        state.lastHomePk = homePk;
        state.lastAwayPk = awayPk;
      }

      const isPkMode = state.mode === 'pk';

      // Single-half format: once regular time (45:00) finishes and Loss Time begins, start the 60s countdown.
      // Keep engine Loss Time alive (`ADDR_LOSS_TICKS > 0`, `ADDR_HALF_ACTIVE = 1`) for the full 60s so play never cuts short early
      // (including during goal kicks / throw-ins / fouls which briefly change phase/subphase).
      if (!isPkMode && state.sawClockTicking && halfNum === 0) {
        if (!state.lossTimeActive && (ticksRem === 0 || lossActive === 1)) {
          startLossTimeCountdown(bridge);
        }
        if (state.lossTimeActive && state.lossRemainingMs > 0) {
          bridge.writeU16(ADDR_LOSS_TICKS, 180);
          bridge.writeU8(ADDR_HALF_ACTIVE, 1);
        } else if (state.lossTimeActive && state.lossRemainingMs <= 0) {
          triggerSingleHalfEndSequence(bridge);
          return;
        }
      }
      state.prevTicks = elapsedTicks;

      const isLiveGameplay = phase === 1 || phase === 14 || (phase === 5 && finishedFlag === 0);
      if (st.blockStart !== isLiveGameplay) {
        bridge.setBlockStart(isLiveGameplay);
      }
      if (els.touchSkipBtn) {
        els.touchSkipBtn.hidden = isLiveGameplay || finishedFlag === 1;
      }

      if (els.cornerFps) {
        els.cornerFps.textContent = st.vps ? `${Math.round(st.vps)} FPS` : '60 FPS';
      }
      if (isPkMode) {
        els.hudHomeGoals.textContent = String(state.lastHomePk);
        els.hudAwayGoals.textContent = String(state.lastAwayPk);
        els.hudClock.textContent = finishedFlag === 1 ? 'Fim de Jogo' : 'Pênaltis';
      } else {
        els.hudHomeGoals.textContent = String(state.lastHomeGoals);
        els.hudAwayGoals.textContent = String(state.lastAwayGoals);
        els.hudClock.textContent = state.lossTimeActive
          ? `Losstime • ${Math.ceil(state.lossRemainingMs / 1000)}s`
          : `1º Tempo • ${dispMM}:${dispSS}`;
      }

      if (isPkMode && phase === 5 && finishedFlag === 1) {
        clearInterval(state.watcherTimer);
        state.watcherTimer = 0;
        try { bridge.setMuted(true); bridge.setBlockStart(false); } catch {}
        const hg = state.lastHomePk;
        const ag = state.lastAwayPk;
        const outcome = hg > ag ? 'win' : hg < ag ? 'loss' : 'draw';
        setTimeout(() => {
          if (state.playing) showResultAndReturn(outcome, hg, ag, ' (Pênaltis)');
        }, 1200);
      }
    }, 100);
  }

  function cancelPrestage() {
    state.prestageToken += 1;
    state.prestage = null;
  }

  async function reWarmLobbyState() {
    try {
      const bridge = getBridge();
      if (!bridge) return;
      const bytes = await ensureStateBytes('normal');
      const st = bridge.status();
      if (st.vmState !== 'running') {
        if ((st.vmState === 'waiting' || st.vmState === 'stopped' || st.vmState === 'failed') && st.bios && st.discOpened) {
          bridge.setBootStateBytes?.(bytes, 'uniform.p2s');
          bridge.boot();
        }
        return;
      }
      bridge.setBootStateBytes?.(null);
      bridge.setMuted(true);
      bridge.setBlockAllInput(true);
      await bridge.loadStateBytes(bytes);
    } catch {}
  }

  async function runMatchPreparation(homeTeam, cpuTeam, chosenMode, token, onProgress, isRetry = false) {
    const stillActive = () => state.prestageToken === token;
    const report = (pct, txt) => {
      if (state.prestage && state.prestage.token === token) {
        state.prestage.pct = pct;
        state.prestage.text = txt;
      }
      onProgress?.(pct, txt);
    };

    const stateBytesPromise = ensureStateBytes(chosenMode);
    let bridge = getBridge();

    if (isRetry) {
      try { els.emuFrame.contentWindow.location.reload(); } catch {}
      bridge = null;
      await sleep(700);
    }

    // Celular precisa de mais tempo para carregar a ISO remota + emulador WASM
    const isMobile = detectMobileOrTouch();
    const deadline = performance.now() + (isMobile ? 300000 : 140000);
    let bootTriggered = false;
    while (performance.now() < deadline) {
      if (!stillActive()) return null;
      bridge = getBridge();
      if (bridge) {
        const st = bridge.status();
        if (!bootTriggered && (st.vmState === 'waiting' || st.vmState === 'stopped') && st.bios && st.discOpened) {
          bootTriggered = true;
          try { bridge.boot(); } catch {}
        }
        if (st.vmState === 'running' && bridge.findEeBase() >= 0) break;
        report(
          st.vmState === 'running' ? 24 : 15,
          st.vmState === 'running' ? 'Inicializando memória do jogo...' : `Preparando console (${st.vmState || 'carregando'})...`
        );
      }
      await sleep(150);
    }
    if (!stillActive()) return null;
    if (!bridge || bridge.findEeBase() < 0) {
      throw new Error('Tempo esgotado ao inicializar a arena PS2. Clique em Tentar Novamente ou devolva sua aposta.');
    }

    report(38, 'Carregando pré-configuração da partida...');
    const uniformBytes = await stateBytesPromise;
    if (!stillActive()) return null;

    bridge.unlockAudio();
    bridge.setMuted(true);
    bridge.setBlockAllInput(true);
    bridge.setBlockStart(false);

    report(52, 'Posicionando estádio e elencos...');
    const loaded = await bridge.loadStateBytes(uniformBytes);
    if (!stillActive()) return null;
    if (!loaded) throw new Error('Falha ao carregar estado da partida. Tente novamente.');

    for (let i = 0; i < 20; i++) {
      if (!stillActive()) return null;
      if (bridge.findEeBase(true) >= 0) break;
      await sleep(30);
    }

    const minutes = chosenMode === 'pk' ? 0 : FIXED_MINUTES;
    await sleep(150);
    if (!stillActive()) return null;
    applyMatchSettings(bridge, homeTeam.index, cpuTeam.index, FIXED_DIFFICULTY, minutes);
    await sleep(120);

    report(68, 'Confirmando escalações e uniformes...');
    await bridge.pressPad('Circle', 110);
    await sleep(950);
    if (!stillActive()) return null;
    applyMatchSettings(bridge, homeTeam.index, cpuTeam.index, FIXED_DIFFICULTY, minutes);
    await sleep(120);

    if (chosenMode === 'pk') {
      report(80, 'Preparando disputa de pênaltis...');
      await bridge.pressPad('Circle', 110);
      const pkMenuEnd = performance.now() + 60000;
      let pkReady = false;
      while (performance.now() < pkMenuEnd) {
        if (!stillActive()) return null;
        const ptr = bridge.readU32(ADDR_STATS_PTR);
        const ph = bridge.readU8(ADDR_PHASE) ?? 0;
        const s2 = bridge.readU8(ADDR_SUBPHASE) ?? 0;
        const pkSt = bridge.readU8(ADDR_PK_STAGE) ?? 0;
        if (ptr && ptr >= 0x00100000 && ptr < 0x01F00000 && ph === 5 && s2 === 3 && pkSt === 3) {
          pkReady = true;
          break;
        }
        await sleep(80);
      }
      if (!stillActive()) return null;
      if (!pkReady) throw new Error('Tempo esgotado ao carregar disputa de pênaltis.');
      await sleep(1800);
      if (!stillActive()) return null;

      report(92, 'Posicionando batedores na marca da cal...');
      for (let attempt = 0; attempt < 3; attempt++) {
        if (!stillActive()) return null;
        if ((bridge.readU8(ADDR_PITCH_ON) ?? 0) === 1 || (bridge.readU8(ADDR_SUBPHASE) ?? 0) >= 7) break;
        await bridge.pressPad('Cross', 110);
        await sleep(500);
        if (!stillActive()) return null;
        await bridge.pressPad('Circle', 110);

        const spotCheckEnd = performance.now() + 3200;
        while (performance.now() < spotCheckEnd) {
          if (!stillActive()) return null;
          if ((bridge.readU8(ADDR_PITCH_ON) ?? 0) === 1 && (bridge.readU8(ADDR_SUBPHASE) ?? 0) >= 7) break;
          await sleep(80);
        }
        if ((bridge.readU8(ADDR_PITCH_ON) ?? 0) === 1 && (bridge.readU8(ADDR_SUBPHASE) ?? 0) >= 7) break;
        await bridge.pressPad('Circle', 110);
        await sleep(900);
      }
    } else {
      report(80, 'Carregando gramado e torcida...');
      await bridge.pressPad('Circle', 110);
      const rosterDeadline = performance.now() + 30000;
      while (performance.now() < rosterDeadline) {
        if (!stillActive()) return null;
        if (bridge.readU32(ADDR_ROSTER_PTR) !== 0) break;
        await sleep(80);
      }
      if (!stillActive()) return null;
      await sleep(250);

      report(90, 'Entrando em campo...');
      const hold = isMobile ? 350 : 110;
      await bridge.pressPad('Circle', hold);
      let nextPress = performance.now() + 5000;

      const matchWaitEnd = performance.now() + (isMobile ? 240000 : 90000);
      let statsReady = false;
      while (performance.now() < matchWaitEnd) {
        if (!stillActive()) return null;
        const ptr = bridge.readU32(ADDR_STATS_PTR);
        if (ptr && ptr >= 0x00100000 && ptr < 0x01F00000) {
          statsReady = true;
          break;
        }
        // Celular lento pode perder o toque: repete até o jogo responder.
        if (performance.now() >= nextPress) {
          await bridge.pressPad('Circle', hold);
          nextPress = performance.now() + 5000;
        }
        await sleep(80);
      }
      if (!stillActive()) return null;
      if (!statsReady) {
        throw new Error('Tempo esgotado ao carregar o estádio. Clique em Tentar Novamente ou devolva sua aposta.');
      }

      // Let the stadium fade-in complete (up to ~3s or as soon as pitch/cutscene phase activates)
      report(96, 'Preparando pontapé inicial...');
      const introEnd = performance.now() + 6000;
      while (performance.now() < introEnd) {
        if (!stillActive()) return null;
        const ph = bridge.readU8(ADDR_PHASE) ?? 0;
        const pitchOn = bridge.readU8(ADDR_PITCH_ON) ?? 0;
        if (pitchOn === 1 || ph === 12 || ph === 14 || ph === 1) break;
        await sleep(80);
      }
      if (!stillActive()) return null;
      await sleep(800);
    }

    if (!stillActive()) return null;
    report(100, 'Tudo pronto! Bom jogo!');
    return bridge;
  }

  function startBackgroundPrestage(homeTeam, cpuTeam, mode) {
    if (!homeTeam || !cpuTeam) return;
    const key = `${homeTeam.index}-${cpuTeam.index}-${mode}`;
    if (state.prestage && state.prestage.key === key && !state.prestage.error) return;

    const token = ++state.prestageToken;
    const entry = {
      key,
      token,
      pct: 12,
      text: 'Preparando arena nos bastidores...',
      onProgress: null,
      error: null,
      bridge: null,
      promise: null,
    };
    state.prestage = entry;
    entry.promise = runMatchPreparation(homeTeam, cpuTeam, mode, token, (pct, txt) => {
      entry.pct = pct;
      entry.text = txt;
      if (entry.onProgress) entry.onProgress(pct, txt);
    }, false).then((bridge) => {
      if (state.prestageToken === token) entry.bridge = bridge;
      return bridge;
    }).catch((err) => {
      if (state.prestageToken === token) entry.error = err;
      throw err;
    });
    // Avoid unhandled rejection when prestage runs quietly in background
    entry.promise.catch(() => {});
  }

  async function startMatch(isRetry = false) {
    if (detectMobileOrTouch()) {
      try {
        Promise.resolve(document.documentElement.requestFullscreen?.())
          .then(() => screen.orientation?.lock?.('landscape'))
          .catch(() => {});
      } catch {}
    }
    if ((state.playing && !isRetry) || !state.playerTeam || !state.cpuTeam || !state.user) return;
    const chosenMode = state.mode === 'pk' ? 'pk' : 'normal';
    const betCents = Math.max(1000, state.wizardBetCents);

    if (!isRetry) {
      if (state.user.balance_cents < betCents) {
        openPixModal(betCents - state.user.balance_cents);
        return;
      }

      let wagerRes;
      try {
        wagerRes = await api('/api/matches/start', {
          method: 'POST',
          body: JSON.stringify({
            mode: chosenMode,
            player_team_index: state.playerTeam.index,
            cpu_team_index: state.cpuTeam.index,
            difficulty: FIXED_DIFFICULTY,
            bet_cents: betCents,
          }),
        });
      } catch (err) {
        alert(err.message || 'Não foi possível registrar a aposta.');
        return;
      }

      state.user = wagerRes.user;
      state.activeMatchId = wagerRes.match_id;
      state.activeBetCents = wagerRes.bet_cents;
      updateUserHeader();
    }

    state.playing = true;
    state.abortPaused = false;
    state.endingMatch = false;
    stopLossTimeCountdown(true);
    if (els.matchClosing) {
      els.matchClosing.hidden = true;
      els.matchClosing.classList.remove('is-closed');
    }
    ensureAlarmAudio();

    els.betModal.hidden = true;
    els.slotModal.hidden = true;
    els.revengeModal.hidden = true;
    els.startScreen.hidden = true;
    els.matchScreen.classList.remove('is-idle');
    els.matchScreen.classList.add('is-loading');

    // Força tela no celular de lado (landscape) ao iniciar a partida
    try {
      if (screen.orientation && typeof screen.orientation.lock === 'function') {
        await screen.orientation.lock('landscape');
      }
    } catch {}
    els.matchLoading.hidden = false;
    els.matchProgressWrap.hidden = false;
    els.loadingErrorActions.hidden = true;
    els.loadingTitle.textContent = `${state.playerTeam.name} × ${state.cpuTeam.name}`;

    els.hudHomeName.textContent = state.playerTeam.abbr || state.playerTeam.name;
    els.hudAwayName.textContent = state.cpuTeam.abbr || state.cpuTeam.name;
    setCrestImg(els.hudHomeCrest, null, state.playerTeam);
    setCrestImg(els.hudAwayCrest, null, state.cpuTeam);
    els.hudHomeGoals.textContent = '0';
    els.hudAwayGoals.textContent = '0';
    els.hudClock.textContent = 'Carregando...';
    els.hudBetPill.textContent = `Aposta ${formatBRL(state.activeBetCents)}`;

    try {
      const key = `${state.playerTeam.index}-${state.cpuTeam.index}-${chosenMode}`;
      let bridge = null;

      if (!isRetry && state.prestage && state.prestage.key === key && !state.prestage.error) {
        const entry = state.prestage;
        setMatchProgress(entry.pct, entry.text);
        entry.onProgress = (pct, txt) => setMatchProgress(pct, txt);
        bridge = await entry.promise;
      } else {
        cancelPrestage();
        const token = ++state.prestageToken;
        setMatchProgress(10, 'Conectando motor PS2...');
        bridge = await runMatchPreparation(state.playerTeam, state.cpuTeam, chosenMode, token, (pct, txt) => {
          setMatchProgress(pct, txt);
        }, isRetry);
      }

      if (!state.playing || !bridge) return;
      setMatchProgress(100, 'Tudo pronto! Bom jogo!');
      const initialPhase = bridge.readU8(ADDR_PHASE) ?? 0;
      const initialFinished = bridge.readU8(ADDR_FINISHED) ?? 0;
      bridge.setBlockAllInput(false);
      bridge.setBlockStart(initialPhase === 1 || initialPhase === 14 || (initialPhase === 5 && initialFinished === 0));
      try { bridge.setHdFilter?.(state.hdFilter); } catch {}
      try { bridge.setVolume?.(state.gameVolume); } catch {}
      bridge.setMuted(!!state.gameMuted);
      if (els.hudMuteBtn) els.hudMuteBtn.classList.toggle('is-muted', !!state.gameMuted);
      if (els.hudVolumeSlider) els.hudVolumeSlider.value = String(state.gameVolume);
      if (els.cornerFps) els.cornerFps.textContent = '60 FPS';

      els.matchLoading.hidden = true;
      els.matchScreen.classList.remove('is-loading');
      try { els.emuFrame.contentWindow.dispatchEvent(new Event('resize')); } catch {}
      els.emuFrame.focus();
      bridge.focusScreen();
      startMatchWatcher(bridge);
      // Celular: processador do PS2 emulado a 60% para aliviar o aparelho.
      if (detectMobileOrTouch()) {
        try { els.emuFrame.contentWindow.Module?._pcsx2web_set_ee_cycle_rate?.(-2); } catch {}
      }
    } catch (err) {
      cancelPrestage();
      els.loadingTitle.textContent = 'Não foi possível carregar a partida';
      els.matchProgressWrap.hidden = true;
      els.loadingErrorMsg.textContent = (err && err.message) ? err.message : String(err);
      els.loadingErrorActions.hidden = false;
    }
  }

  // ---------------- WIRING ----------------
  function wireAuthUi() {
    els.goRegisterBtn.addEventListener('click', () => {
      els.loginCard.hidden = true;
      els.registerCard.hidden = false;
      els.loginError.hidden = true;
      els.registerError.hidden = true;
    });

    els.goLoginBtn.addEventListener('click', () => {
      els.registerCard.hidden = true;
      els.loginCard.hidden = false;
      els.loginError.hidden = true;
      els.registerError.hidden = true;
    });

    els.regCpf.addEventListener('input', () => { els.regCpf.value = maskCpfInput(els.regCpf.value); });
    els.regPhone.addEventListener('input', () => { els.regPhone.value = maskPhoneInput(els.regPhone.value); });

    els.loginForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      els.loginError.hidden = true;
      try {
        const res = await api('/api/auth/login', {
          method: 'POST',
          body: JSON.stringify({
            identifier: els.loginIdentifier.value,
            password: els.loginPassword.value,
          }),
        });
        if (res.token) localStorage.setItem('proclash_token', res.token);
        applyAuthenticatedUser(res.user);
      } catch (err) {
        els.loginError.textContent = err.message;
        els.loginError.hidden = false;
      }
    });

    els.registerForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      els.registerError.hidden = true;
      try {
        const res = await api('/api/auth/register', {
          method: 'POST',
          body: JSON.stringify({
            name: els.regName.value,
            email: els.regEmail.value,
            cpf: els.regCpf.value,
            phone: els.regPhone.value,
            password: els.regPassword.value,
          }),
        });
        if (res.token) localStorage.setItem('proclash_token', res.token);
        applyAuthenticatedUser(res.user);
      } catch (err) {
        els.registerError.textContent = err.message;
        els.registerError.hidden = false;
      }
    });

    els.logoutBtn.addEventListener('click', async () => {
      try { await api('/api/auth/logout', { method: 'POST', body: '{}' }); } catch {}
      localStorage.removeItem('proclash_token');
      state.user = null;
      state.playerTeam = null;
      els.startScreen.hidden = true;
      els.loginCard.hidden = false;
      els.registerCard.hidden = true;
      els.authScreen.hidden = false;
      els.resultBanner.hidden = true;
    });
  }

  function wireCard3D(cardEl, onActivate) {
    if (!cardEl) return;
    cardEl.addEventListener('click', onActivate);
    cardEl.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        onActivate();
      }
    });
    cardEl.addEventListener('mousemove', (e) => {
      if (e.pointerType === 'touch' || window.innerWidth <= 900) return;
      const rect = cardEl.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      const ny = ((e.clientY - rect.top) / rect.height) * 2 - 1;
      const rotY = nx * 5.5;
      const rotX = -ny * 5.5;
      cardEl.style.transform = `perspective(950px) rotateX(${rotX.toFixed(2)}deg) rotateY(${rotY.toFixed(2)}deg) translateY(-6px)`;
    });
    cardEl.addEventListener('mouseleave', () => {
      cardEl.style.transform = '';
    });
  }

  function wireWizardAndModalsUi() {
    for (const btn of document.querySelectorAll('.pes19-nav .pill-tab[data-view]')) {
      btn.addEventListener('click', () => switchLobbyView(btn.dataset.view));
    }
    wireCard3D(els.cardPlayNormal, () => openBetModal(null, 'normal'));
    wireCard3D(els.cardPlayPk, () => openBetModal(null, 'pk'));
    wireCard3D(els.cardMyTeams, () => switchLobbyView('my-teams'));
    wireCard3D(els.cardMarket, () => switchLobbyView('market'));

    els.topbarClubPill?.addEventListener('click', () => switchLobbyView('home'));
    els.switchMyTeamBtn.addEventListener('click', () => switchLobbyView('my-teams'));
    els.goMarketBtn.addEventListener('click', () => switchLobbyView('market'));

    const applyHdFilter = (enabled) => {
      state.hdFilter = !!enabled;
      localStorage.setItem('proclash_hd_filter', state.hdFilter ? '1' : '0');
      localStorage.setItem('proclash_hd_mobile', state.hdFilter ? '1' : '0');
      if (els.hdFilterBtn) {
        els.hdFilterBtn.classList.toggle('on', state.hdFilter);
        els.hdFilterBtn.textContent = state.hdFilter ? 'Filtro HD: ON' : 'Filtro HD: OFF';
      }
      try { getBridge()?.setHdFilter?.(state.hdFilter); } catch {}
    };
    applyHdFilter(state.hdFilter);
    els.hdFilterBtn?.addEventListener('click', () => applyHdFilter(!state.hdFilter));

    els.firstUpdateRetryBtn.addEventListener('click', runFirstTimeUpdate);

    els.heroPlayBtn.addEventListener('click', () => openBetModal(null));

    // Step 1: Bet Modal
    els.closeBetBtn.addEventListener('click', () => { els.betModal.hidden = true; });
    for (const pill of document.querySelectorAll('.mode-pill')) {
      pill.addEventListener('click', () => {
        for (const p of document.querySelectorAll('.mode-pill')) p.classList.remove('active');
        pill.classList.add('active');
        state.mode = pill.dataset.mode === 'pk' ? 'pk' : 'normal';
      });
    }
    for (const b of document.querySelectorAll('.bet-preset[data-cents]')) {
      b.addEventListener('click', () => {
        els.betCustomInput.value = String(Number(b.dataset.cents) / 100);
        syncBetUi();
      });
    }
    els.betAllinBtn.addEventListener('click', () => {
      const balReais = Math.max(10, Math.floor((state.user?.balance_cents || 1000) / 100));
      els.betCustomInput.value = String(balReais);
      syncBetUi();
    });
    els.betCustomInput.addEventListener('input', syncBetUi);
    els.betTopupBtn.addEventListener('click', () => {
      const needed = Math.max(500, state.wizardBetCents - (state.user?.balance_cents || 0));
      els.betModal.hidden = true;
      openPixModal(needed);
    });
    els.goSlotBtn.addEventListener('click', () => {
      syncBetUi();
      if (!state.user || state.user.balance_cents < state.wizardBetCents) {
        els.betError.hidden = false;
        return;
      }
      if (state.rematchLockedRival) {
        state.cpuTeam = state.rematchLockedRival;
        startMatch(false);
        return;
      }
      openSlotModal();
    });

    // Step 2: Full-Screen Rival Draw
    els.closeSlotBtn.addEventListener('click', () => {
      if (!state.slotSpinning) {
        cancelPrestage();
        els.slotModal.hidden = true;
      }
    });
    els.slotBackBetBtn.addEventListener('click', () => {
      if (state.slotSpinning) return;
      cancelPrestage();
      els.slotModal.hidden = true;
      els.betModal.hidden = false;
    });
    els.slotRerollBtn.addEventListener('click', async () => {
      if (state.slotSpinning) return;
      els.slotFeedback.hidden = true;
      if (state.freeRerollsLeft > 0) {
        state.freeRerollsLeft -= 1;
        await spinCasinoSlot();
      } else {
        try {
          els.slotRerollBtn.disabled = true;
          const res = await api('/api/matches/reroll', { method: 'POST', body: '{}' });
          state.user = res.user;
          updateUserHeader();
          els.slotFeedback.textContent = 'R$ 5,00 debitados para novo sorteio.';
          els.slotFeedback.hidden = false;
          await spinCasinoSlot();
        } catch (err) {
          els.slotRerollBtn.disabled = false;
          els.slotFeedback.textContent = err.message;
          els.slotFeedback.hidden = false;
        }
      }
    });
    els.slotLaunchBtn.addEventListener('click', () => {
      if (!state.slotSpinning) startMatch(false);
    });

    // Match Load Retry & Refund
    els.loadingRetryBtn.addEventListener('click', () => startMatch(true));
    els.loadingRefundBtn.addEventListener('click', refundAndReturnToLobby);

    // PIX Modal
    els.openPixBtn.addEventListener('click', () => openPixModal());
    els.closePixBtn.addEventListener('click', () => { els.pixModal.hidden = true; });
    for (const btn of document.querySelectorAll('.pix-preset')) {
      btn.addEventListener('click', () => {
        for (const b of document.querySelectorAll('.pix-preset')) b.classList.remove('active');
        btn.classList.add('active');
        els.pixCustomInput.value = String(Number(btn.dataset.cents) / 100);
      });
    }
    els.pixGenerateBtn.addEventListener('click', async () => {
      els.pixFeedback.hidden = true;
      const amountCents = Math.round(Number(els.pixCustomInput.value || 0) * 100);
      try {
        const res = await api('/api/pix/create', { method: 'POST', body: JSON.stringify({ amount_cents: amountCents }) });
        const dep = res.deposit;
        state.pendingPixTxid = dep.txid;
        els.pixQrImg.src = dep.qr_data_url;
        els.pixAmountBadge.textContent = formatBRL(dep.amount_cents);
        els.pixTxidLabel.textContent = `TXID: ${dep.txid}`;
        els.pixBrcodeInput.value = dep.brcode;
        els.pixStepAmount.hidden = true;
        els.pixStepQr.hidden = false;
      } catch (err) {
        els.pixFeedback.textContent = err.message;
        els.pixFeedback.hidden = false;
      }
    });
    els.pixBackBtn.addEventListener('click', () => {
      els.pixStepQr.hidden = true;
      els.pixStepAmount.hidden = false;
      els.pixFeedback.hidden = true;
    });
    els.pixCopyBtn.addEventListener('click', () => {
      navigator.clipboard?.writeText(els.pixBrcodeInput.value).catch(() => {});
      els.pixCopyBtn.textContent = 'Copiado!';
      setTimeout(() => { els.pixCopyBtn.textContent = 'Copiar'; }, 1500);
    });
    els.pixConfirmBtn.addEventListener('click', async () => {
      if (!state.pendingPixTxid) return;
      els.pixConfirmBtn.disabled = true;
      try {
        const res = await api('/api/pix/confirm', { method: 'POST', body: JSON.stringify({ txid: state.pendingPixTxid }) });
        state.user = res.user;
        updateUserHeader();
        renderTeamGrid();
        els.pixFeedback.textContent = `Pagamento confirmado! Novo saldo: ${formatBRL(res.user.balance_cents)}`;
        els.pixFeedback.hidden = false;
        setTimeout(() => { els.pixModal.hidden = true; }, 900);
      } catch (err) {
        els.pixFeedback.textContent = err.message;
        els.pixFeedback.hidden = false;
      } finally {
        els.pixConfirmBtn.disabled = false;
      }
    });

    // Unlock Modal & Squad Filter
    els.closeUnlockBtn.addEventListener('click', () => { els.unlockModal.hidden = true; });
    els.unlockSquadSearch?.addEventListener('input', (e) => {
      state.unlockSquadSearch = e.target.value;
      if (state.pendingUnlockTeam) {
        renderSquadCards(els.unlockSquadGrid, els.unlockSquadCount, state.pendingUnlockTeam, 'all', state.unlockSquadSearch);
      }
    });

    // Dedicated Squad Modal
    els.closeSquadBtn?.addEventListener('click', () => { els.squadModal.hidden = true; });
    els.squadModalSearch?.addEventListener('input', (e) => {
      state.squadModalSearch = e.target.value;
      if (state.squadModalTeam) {
        renderSquadCards(els.squadModalGrid, els.squadModalCount, state.squadModalTeam, 'all', state.squadModalSearch);
      }
    });

    // Home Squad Filters
    els.homeSquadPosTabs?.addEventListener('click', (e) => {
      const btn = e.target.closest('.cat-btn[data-pos]');
      if (!btn) return;
      state.homeSquadPos = btn.dataset.pos || 'all';
      for (const b of els.homeSquadPosTabs.querySelectorAll('.cat-btn')) {
        b.classList.toggle('active', b === btn);
      }
      renderHomeSquad();
    });
    els.homeSquadSearch?.addEventListener('input', (e) => {
      state.homeSquadSearch = e.target.value;
      renderHomeSquad();
    });
    els.unlockGoPixBtn.addEventListener('click', () => {
      const team = state.pendingUnlockTeam;
      const needed = team ? Math.max(500, (team.price_cents || 0) - (state.user?.balance_cents || 0)) : 5000;
      els.unlockModal.hidden = true;
      openPixModal(needed);
    });
    els.unlockConfirmBtn.addEventListener('click', async () => {
      const team = state.pendingUnlockTeam;
      if (!team) return;
      els.unlockConfirmBtn.disabled = true;
      try {
        const res = await api('/api/teams/unlock', { method: 'POST', body: JSON.stringify({ team_index: team.index }) });
        state.user = res.user;
        state.playerTeam = team;
        els.unlockModal.hidden = true;
        updateUserHeader();
        renderHomeDashboard();
        renderMyTeamsGrid();
        renderTeamGrid();
      } catch (err) {
        alert(err.message || 'Erro ao desbloquear time.');
      } finally {
        els.unlockConfirmBtn.disabled = false;
      }
    });

    // Revenue Modal desativado (sem revanche contra o mesmo time)
    els.revengeHomeBtn.addEventListener('click', () => { els.revengeModal.hidden = true; });
    els.revengeAcceptBtn.addEventListener('click', () => { els.revengeModal.hidden = true; });

    // Early Exit Pause Modal
    els.abortBtn.addEventListener('click', pauseMatchForConfirm);
    els.abortResumeBtn.addEventListener('click', resumeMatchFromAbort);
    els.abortConfirmBtn.addEventListener('click', () => {
      const hg = state.mode === 'pk' ? state.lastHomePk : state.lastHomeGoals;
      const ag = state.mode === 'pk' ? state.lastAwayPk : state.lastAwayGoals;
      showResultAndReturn('aborted', hg, ag, state.mode === 'pk' ? ' (Pênaltis)' : '');
    });

    // Game Volume & Mute Controls in Match HUD
    els.hudMuteBtn?.addEventListener('click', () => {
      state.gameMuted = !state.gameMuted;
      els.hudMuteBtn.classList.toggle('is-muted', state.gameMuted);
      try { getBridge()?.setMuted?.(state.gameMuted); } catch {}
    });
    els.hudVolumeSlider?.addEventListener('input', (e) => {
      const v = Math.max(0, Math.min(100, Number(e.target.value) || 0));
      state.gameVolume = v;
      state.gameMuted = v === 0;
      els.hudMuteBtn?.classList.toggle('is-muted', state.gameMuted);
      try {
        const b = getBridge();
        if (b) {
          b.setVolume?.(v);
          b.setMuted?.(state.gameMuted);
        }
      } catch {}
    });

    // End-of-match Closing Overlay Actions
    els.closingPlayAgainBtn?.addEventListener('click', () => exitClosingToLobby(true));
    els.closingLobbyBtn?.addEventListener('click', () => exitClosingToLobby(false));
  }

  // ---------------- AUTO DEVICE DETECTION & TOUCH GAMEPAD ----------------
  function detectMobileOrTouch() {
    const coarse = window.matchMedia?.('(pointer: coarse)').matches;
    const hasTouch = (navigator.maxTouchPoints || 0) > 0 || ('ontouchstart' in window);
    const mobileUa = /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent || '');
    const narrow = window.innerWidth <= 820;
    return Boolean(coarse || mobileUa || (hasTouch && narrow));
  }

  function applyTouchControlsState(enabled) {
    state.touchEnabled = !!enabled;
    document.body.classList.toggle('is-touch-device', state.touchEnabled);
    if (els.touchControls) {
      els.touchControls.hidden = !state.touchEnabled;
    }
    if (els.touchToggleBtn) {
      els.touchToggleBtn.classList.toggle('on', state.touchEnabled);
      els.touchToggleBtn.textContent = state.touchEnabled ? 'Touch ON' : 'Controles Touch';
    }
    if (els.deviceModePill && els.deviceModeText) {
      els.deviceModePill.classList.toggle('touch-on', state.touchEnabled);
      els.deviceModeText.textContent = state.touchEnabled ? 'Celular (Touch)' : 'Desktop';
    }
    if (els.deviceModeSvg) {
      els.deviceModeSvg.setAttribute('href', state.touchEnabled ? '#ic-phone' : '#ic-desktop');
    }
    if (!state.touchEnabled) {
      try { getBridge()?.clearVirtualPad?.(); } catch {}
    }
  }

  function wireTouchGamepad() {
    applyTouchControlsState(detectMobileOrTouch());

    const onAutoReevaluate = () => {
      if (state.touchOverride === null) applyTouchControlsState(detectMobileOrTouch());
    };
    window.addEventListener('resize', onAutoReevaluate);
    window.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'touch' && state.touchOverride === null && !state.touchEnabled) {
        applyTouchControlsState(true);
      }
    }, { passive: true });

    const toggleTouchManual = () => {
      const next = !state.touchEnabled;
      state.touchOverride = next;
      applyTouchControlsState(next);
    };
    els.deviceModePill?.addEventListener('click', toggleTouchManual);
    els.touchToggleBtn?.addEventListener('click', toggleTouchManual);

    // Virtual 360 Analog Stick (multi-touch tracked by pointerId)
    let stickPointerId = null;
    const resetStick = () => {
      stickPointerId = null;
      if (els.touchStickKnob) els.touchStickKnob.style.transform = 'translate3d(0px, 0px, 0px)';
      try { getBridge()?.setVirtualStick(0, 0); } catch {}
    };
    const updateStickFromEvent = (e) => {
      if (!els.touchStickBase || !els.touchStickKnob) return;
      const rect = els.touchStickBase.getBoundingClientRect();
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      const maxR = Math.max(24, rect.width * 0.4);
      let dx = e.clientX - cx;
      let dy = e.clientY - cy;
      const dist = Math.hypot(dx, dy);
      if (dist > maxR) {
        dx = (dx / dist) * maxR;
        dy = (dy / dist) * maxR;
      }
      els.touchStickKnob.style.transform = `translate3d(${dx.toFixed(1)}px, ${dy.toFixed(1)}px, 0px)`;
      try { getBridge()?.setVirtualStick(dx / maxR, dy / maxR); } catch {}
    };

    if (els.touchStickZone) {
      els.touchStickZone.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        if (stickPointerId !== null) return;
        stickPointerId = e.pointerId;
        try { els.touchStickZone.setPointerCapture(e.pointerId); } catch {}
        updateStickFromEvent(e);
      });
      els.touchStickZone.addEventListener('pointermove', (e) => {
        if (e.pointerId !== stickPointerId) return;
        e.preventDefault();
        updateStickFromEvent(e);
      });
      const onStickUp = (e) => {
        if (e.pointerId !== stickPointerId) return;
        e.preventDefault();
        resetStick();
      };
      els.touchStickZone.addEventListener('pointerup', onStickUp);
      els.touchStickZone.addEventListener('pointercancel', onStickUp);
      els.touchStickZone.addEventListener('lostpointercapture', onStickUp);
    }

    // Action & Shoulder Buttons (multi-touch per button)
    const activeBtnPointers = new Map(); // pointerId -> { btn, pad }
    for (const btn of document.querySelectorAll('#touch-controls [data-pad]')) {
      const padName = btn.dataset.pad;
      btn.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        activeBtnPointers.set(e.pointerId, { btn, padName });
        btn.classList.add('active');
        try { btn.setPointerCapture(e.pointerId); } catch {}
        try { getBridge()?.setVirtualInput(padName, 1); } catch {}
      });
      const releaseBtn = (e) => {
        const rec = activeBtnPointers.get(e.pointerId);
        if (!rec) return;
        activeBtnPointers.delete(e.pointerId);
        rec.btn.classList.remove('active');
        try { getBridge()?.setVirtualInput(rec.padName, 0); } catch {}
      };
      btn.addEventListener('pointerup', releaseBtn);
      btn.addEventListener('pointercancel', releaseBtn);
      btn.addEventListener('lostpointercapture', releaseBtn);
    }
  }

  async function init() {
    // Clean up any partial/broken OPFS ISO so it can never trigger disc unreadable errors
    try {
      if (localStorage.getItem('proclash_opfs_iso_ready') !== '1' && navigator.storage?.getDirectory) {
        const root = await navigator.storage.getDirectory();
        await root.removeEntry('proclash-bomba6.iso').catch(() => {});
      }
    } catch {}

    const [teamsRes, rostersRes] = await Promise.all([
      fetch('/teams.json?v=proclash13', { cache: 'no-store' }),
      fetch('/rosters.json?v=proclash13', { cache: 'no-store' }),
    ]);
    state.teams = await teamsRes.json();
    state.teamsByIndex = new Map(state.teams.map((t) => [t.index, t]));
    try { state.rosters = await rostersRes.json(); } catch { state.rosters = {}; }

    wireAuthUi();
    wireWizardAndModalsUi();
    wireTouchGamepad();
    pollWarmupStatus();
    ensureStateBytes('normal').catch(() => {});

    els.teamSearch.addEventListener('input', (e) => {
      state.search = e.target.value;
      renderTeamGrid();
    });
    els.categoryTabs.addEventListener('click', (e) => {
      const btn = e.target.closest('.cat-btn');
      if (!btn) return;
      state.category = btn.dataset.cat;
      for (const b of els.categoryTabs.querySelectorAll('.cat-btn')) {
        b.classList.toggle('active', b === btn);
      }
      renderTeamGrid();
    });

    els.fsBtn.addEventListener('click', () => {
      if (!document.fullscreenElement) els.matchScreen.requestFullscreen?.().catch(() => {});
      else document.exitFullscreen?.().catch(() => {});
    });

    try {
      const me = await api('/api/me');
      if (me && me.user) {
        applyAuthenticatedUser(me.user);
      } else {
        els.authScreen.hidden = false;
      }
    } catch {
      els.authScreen.hidden = false;
    }
  }

  init();
})();
