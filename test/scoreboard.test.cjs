const assert = require('node:assert/strict');
const fs = require('node:fs');
const Module = require('node:module');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { before, beforeEach, test } = require('node:test');
const nunjucks = require('nunjucks');

const hiddenPermission = Symbol('view hidden scoreboard');
const editContest = Symbol('edit contest');
const editOwnContest = Symbol('edit own contest');
const beginAt = new Date('2026-01-01T00:00:00Z');
const lockAt = new Date('2026-01-01T00:30:00Z');
const endAt = new Date('2026-01-01T01:00:00Z');
const problems = [5, 8];

const STATUS = {
    STATUS_WAITING: 0,
    STATUS_ACCEPTED: 1,
    STATUS_WRONG_ANSWER: 2,
    STATUS_TIME_LIMIT_EXCEEDED: 3,
    STATUS_MEMORY_LIMIT_EXCEEDED: 4,
    STATUS_OUTPUT_LIMIT_EXCEEDED: 5,
    STATUS_RUNTIME_ERROR: 6,
    STATUS_COMPILE_ERROR: 7,
    STATUS_SYSTEM_ERROR: 8,
    STATUS_CANCELED: 9,
    STATUS_ETC: 10,
    STATUS_JUDGING: 20,
    STATUS_COMPILING: 21,
    STATUS_FETCHED: 22,
};

let nextSeq = 1;
const submission = (minute, score, pid = 5, status = score >= 100 ? STATUS.STATUS_ACCEPTED : STATUS.STATUS_WRONG_ANSWER, extraSeconds = 0, idOverride) => {
    const id = idOverride || `${minute}-${extraSeconds}-${nextSeq++}`;
    const ts = new Date(beginAt.getTime() + (minute * 60 + extraSeconds) * 1000);
    return {
        pid,
        score,
        status,
        lang: 'cc.cc17o2',
        rid: {
            getTimestamp: () => ts,
            toHexString: () => id,
        },
    };
};

let activeTeams = [];
const defaultTeams = () => [
    {
        uid: 1,
        journal: [
            submission(10, 50, 5),
            submission(30, 60, 5),
            submission(35, 100, 5),
            submission(36, 10, 8),
        ],
    },
    { uid: 2, journal: [submission(11, 60, 5)] },
    { uid: 3, journal: [submission(12, 30, 5)] },
    { uid: 4, journal: [submission(13, 100, 5)], unrank: true },
    { uid: 5, journal: [submission(14, 60, 5)] },
];

const schema = new Proxy(() => schema, { get: () => schema });
const hydro = {
    avatar: (url) => url,
    fs,
    ContestModel: {
        isDone: (tdoc) => !!tdoc.done,
        isLocked: (tdoc) => !!tdoc.lockAt && !tdoc.unlocked,
        isOngoing: (tdoc) => !tdoc.done,
        getMultiStatus: () => ({ toArray: async () => activeTeams }),
    },
    getAlphabeticId: (index) => 'ABCDEFGH'[index],
    Logger: class { debug() {} info() {} warn() {} },
    NORMAL_STATUS: [
        STATUS.STATUS_ACCEPTED,
        STATUS.STATUS_WRONG_ANSWER,
        STATUS.STATUS_TIME_LIMIT_EXCEEDED,
        STATUS.STATUS_MEMORY_LIMIT_EXCEEDED,
        STATUS.STATUS_OUTPUT_LIMIT_EXCEEDED,
        STATUS.STATUS_RUNTIME_ERROR,
        STATUS.STATUS_COMPILE_ERROR,
    ],
    NotFoundError: class extends Error {},
    ObjectId: class { constructor(rid) { return rid; } },
    PERM: {
        PERM_VIEW_CONTEST_HIDDEN_SCOREBOARD: hiddenPermission,
        PERM_EDIT_CONTEST: editContest,
        PERM_EDIT_CONTEST_SELF: editOwnContest,
    },
    Schema: schema,
    STATUS,
    Types: { Boolean: Boolean, String: [] },
    UserModel: {
        getList: async (_domainId, uids) => Object.fromEntries(uids.map((uid) => [uid, {
            _id: uid,
            uname: uid === 1 ? '<Team 1>' : `Team ${uid}`,
            school: uid === 4 ? 'Tsinghua' : (uid === 2 ? 'Tsinghua' : `School ${uid}`),
            avatar: '/avatar.png',
        }])),
    },
};

const originalLoad = Module._load;
Module._load = function load(specifier, ...args) {
    return specifier === 'hydrooj' ? hydro : originalLoad.call(this, specifier, ...args);
};
let apply;
try {
    ({ apply } = require('../index.ts'));
} finally {
    Module._load = originalLoad;
}

// Load patched XCPCIO frontend ranking engine from public/assets
let xcpcio;
before(async () => {
    const rawSetInterval = globalThis.setInterval;
    const rawSetTimeout = globalThis.setTimeout;
    globalThis.setInterval = (...args) => rawSetInterval(...args).unref();
    globalThis.setTimeout = (...args) => rawSetTimeout(...args).unref();
    const makeEl = () => ({
        style: {},
        classList: { contains: () => false, toggle() {}, add() {}, remove() {} },
        setAttribute() {},
        removeAttribute() {},
        appendChild() {},
        removeChild() {},
        querySelector: () => makeEl(),
        querySelectorAll: () => [],
        getElementsByTagName: () => [],
        addEventListener() {},
        removeEventListener() {},
        relList: { supports: () => true },
    });
    globalThis.Storage = class {};
    globalThis.localStorage = Object.assign(new globalThis.Storage(), {
        getItem: () => null,
        setItem() {},
        removeItem() {},
    });
    globalThis.sessionStorage = globalThis.localStorage;
    globalThis.document = {
        documentElement: makeEl(),
        head: { querySelector: () => null, appendChild() {} },
        body: makeEl(),
        title: '',
        getElementById: () => makeEl(),
        getElementsByTagName: () => [],
        querySelector: () => null,
        querySelectorAll: () => [],
        createElement: () => makeEl(),
        createComment: () => ({}),
        createTextNode: () => ({}),
        addEventListener() {},
        removeEventListener() {},
    };
    globalThis.CustomEvent = class { constructor(type, init) { this.type = type; this.detail = init?.detail; } };
    globalThis.window = {
        document: globalThis.document,
        CustomEvent: globalThis.CustomEvent,
        dispatchEvent() {},
        location: { pathname: '/_test', search: '', hash: '', href: 'http://localhost/_test', origin: 'http://localhost' },
        history: { replaceState() {}, pushState() {}, state: null },
        navigator: { userAgent: 'node' },
        __toAssetUrl: (u) => `/${u}`,
        DATA_HOST: '/',
        DEFAULT_LANG: 'zh-CN',
        addEventListener() {},
        removeEventListener() {},
        matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }),
        localStorage: globalThis.localStorage,
        sessionStorage: globalThis.sessionStorage,
    };
    const assetsDir = path.join(__dirname, '..', 'public', 'assets');
    const theInputFile = fs.readdirSync(assetsDir).find((f) => /^TheInput-.*\.js$/.test(f));
    const rankFile = fs.readdirSync(assetsDir).find((f) => /^rank-.*\.js$/.test(f));
    const ti = await import(pathToFileURL(path.join(assetsDir, theInputFile)).href);
    const rk = await import(pathToFileURL(path.join(assetsDir, rankFile)).href);
    xcpcio = {
        createContest: ti.m,
        MedalType: ti.D,
        createTeams: rk.o,
        createSubmissions: rk.c,
        Rank: rk.t,
    };
});

function buildFrontendRank(boardJson, group = 'all') {
    const contest = xcpcio.createContest(boardJson.contest);
    const teams = xcpcio.createTeams(boardJson.teams);
    const submissions = xcpcio.createSubmissions(boardJson.submissions, contest);
    const rank = new xcpcio.Rank(contest, teams, submissions);
    rank.options.setGroup(group);
    rank.buildRank();
    return rank;
}

// Mirror TeamProblemBlock's cell formatting & color logic for verification
function renderProblemCell(contest, ps) {
    const color = ps.isFirstSolved
        ? 'first-solve'
        : ps.isSolved
            ? 'correct'
            : ps.isPartial
                ? 'partial'
                : ps.isWrongAnswer
                    ? 'incorrect'
                    : ps.isPending
                        ? 'pending'
                        : 'unattempted';
    const top = ps.isSolved
        ? `${ps.bestScore}`
        : ps.isPending
            ? (ps.bestScore !== null ? `${ps.bestScore} + ?${ps.pendingCount}` : `? ${ps.pendingCount}`)
            : (ps.bestScore !== null ? `${ps.bestScore}` : '');
    let bottom = '';
    if (!ps.isUnSubmitted) {
        const tries = ps.isPending ? ps.judgedCount + ps.pendingCount : ps.judgedCount;
        if (tries > 0) {
            bottom = contest.isIoiPenalty
                ? `${tries}/${Math.floor((ps.isPending ? ps.lastSubmitTimestamp : ps.latestValidTimestamp) / 60)}`
                : `${tries}`;
        }
    }
    return { color, top, bottom };
}

const env = new nunjucks.Environment(new nunjucks.Loader(), { autoescape: true, throwOnUndefined: false });
env.loaders[0].getSource = (name) => ({
    src: name === 'layout/basic.html'
        ? '{% block content %}{% endblock %}'
        : fs.readFileSync(path.join(__dirname, '..', 'templates', name), 'utf8'),
    path: name,
    noCache: true,
});
const templateContext = {
    process: { env: { DEV: true } },
    _: (key) => (key === '__id' ? 'zh_CN' : key),
    model: { contest: hydro.ContestModel },
    handler: { user: { own: () => true } },
};

let view;
let redirect;
const ctx = {
    on(_event, callback) { redirect = callback; },
    inject(_deps, fn) {
        fn({ scoreboard: { addView(_id, _name, _args, options) { view = options; } } });
    },
};

const baseContest = {
    rule: 'ioi',
    domainId: 'test',
    docId: { toHexString: () => 'id' },
    title: 'Final <IOI>',
    beginAt,
    endAt,
    pids: problems,
    score: { 5: 200 },
    lockAt,
};

async function display({
    tdoc = baseContest, realtime = false, json = true, badge = true, banner = false,
    gold = 0, silver = 0, bronze = 0, allow = false,
} = {}) {
    const response = { headers: {}, addHeader(key, value) { this.headers[key] = value; } };
    const handler = {
        response,
        request: {},
        tdoc,
        user: { own: () => false, hasPerm: () => allow },
        checkPerm: (permission) => {
            assert.equal(permission, hiddenPermission);
            if (!allow) throw new Error('Permission denied');
        },
    };
    await view.display.call(handler, { tdoc, realtime, json, badge, banner, gold, silver, bronze });
    return response;
}

beforeEach(async () => {
    activeTeams = defaultTeams();
    delete hydro.ContestModel.scaleIoiScore;
    await apply(ctx, { cacheSize: 10, cacheTTL: 0, asDefault: true });
});

test('plain IOI uses XCPCIO template and computes weighted scores, shared ranks, unofficial *, and freeze cells', async () => {
    const html = await display({ json: false, badge: false });
    assert.equal(html.template, 'xcpcio_board.html');
    assert.match(html.body.dataSource, /json=true&badge=false#allInOne=true$/);
    const rendered = env.render(html.template, { ...templateContext, ...html.body });
    assert.match(rendered, /<div id="app"><\/div>/);

    const { body, headers } = await display({ badge: false });
    assert.equal(headers['Cache-Control'], 'private, no-store');
    assert.equal(body.contest.scoring, 'ioi');
    assert.ok(body.teams.every((t) => !('badge' in t)));

    const rank = buildFrontendRank(body);
    assert.equal(rank.contest.isIoi, true);
    assert.equal(rank.contest.isIoiPenalty, false);
    assert.deepEqual(rank.contest.problems.map((p) => [p.label, p.maxScore]), [['A', 200], ['B', 100]]);
    assert.deepEqual(
        rank.teams.map((t) => [t.id, t.placeText, t.scoreText, t.penaltyToMinute]),
        [
            ['4', '*', '200', 0],
            ['1', '1', '120', 0],
            ['2', '1', '120', 0],
            ['5', '1', '120', 0],
            ['3', '4', '60', 0],
        ],
    );
    // Unofficial Team 4 (Tsinghua) must not take Tsinghua's official school rank away from Team 2
    assert.equal(rank.teamsMap.get('4').isFirstRankOfOrganization, false);
    assert.equal(rank.teamsMap.get('2').isFirstRankOfOrganization, true);
    assert.equal(rank.teamsMap.get('2').organization.rank, 1);

    // Team 1 had 120 before freeze + 1 frozen on A, and 0 pre-freeze + 1 frozen on B
    const team1 = rank.teamsMap.get('1');
    assert.deepEqual(renderProblemCell(rank.contest, team1.problemStatistics[0]), {
        color: 'pending',
        top: '120 + ?1',
        bottom: '3',
    });
    assert.deepEqual(renderProblemCell(rank.contest, team1.problemStatistics[1]), {
        color: 'pending',
        top: '? 1',
        bottom: '1',
    });
    // Team 2 has partial score 120/200 without frozen submissions -> yellow partial cell, tries only (no '/min')
    assert.deepEqual(renderProblemCell(rank.contest, rank.teamsMap.get('2').problemStatistics[0]), {
        color: 'partial',
        top: '120',
        bottom: '1',
    });

    // Realtime & unlocked views reveal post-freeze scores
    await assert.rejects(display({ realtime: true }), /Permission denied/);
    const live = buildFrontendRank((await display({ realtime: true, allow: true })).body);
    const unlocked = buildFrontendRank((await display({ tdoc: { ...baseContest, unlocked: true } })).body);
    assert.deepEqual(
        live.teams.map((t) => [t.id, t.placeText, t.scoreText]),
        unlocked.teams.map((t) => [t.id, t.placeText, t.scoreText]),
    );
    assert.equal(live.teams[0].id, '1');
    assert.equal(live.teams[0].scoreText, '210');
    assert.deepEqual(renderProblemCell(live.contest, live.teams[0].problemStatistics[0]), {
        color: 'correct',
        top: '200',
        bottom: '3',
    });
});

test('IOI + penalty matches Hydro core penalty formula, CE/SE/pending rules, decimals, and flexible duration', async () => {
    const dupId = 'dup-entry';
    activeTeams = [
        // Team 1: early CE (0pt, nonFull #1) at 10m + 40% at 35m50s (nonFull #2) on A (max 125 -> 50pt),
        // plus 0pt on B (ignored for penalty), plus SE & CANCELED & WAITING on A (ignored/pending -> no penalty change)
        // Penalty = 35 + 2*20 = 75
        {
            uid: 1,
            journal: [
                submission(10, 0, 5, STATUS.STATUS_COMPILE_ERROR),
                submission(35, 40, 5, STATUS.STATUS_WRONG_ANSWER, 50),
                submission(41, 0, 8, STATUS.STATUS_WRONG_ANSWER, 40),
                submission(45, 0, 5, STATUS.STATUS_SYSTEM_ERROR),
                submission(46, 0, 5, STATUS.STATUS_CANCELED),
                submission(50, 0, 5, STATUS.STATUS_WAITING),
            ],
        },
        // Team 2: same as Team 1 + late lower retry 20% at 42m05s (nonFull #3, latest=42m) -> Penalty = 42 + 3*20 = 102
        {
            uid: 2,
            journal: [
                submission(10, 0, 5, STATUS.STATUS_COMPILE_ERROR),
                submission(35, 40, 5, STATUS.STATUS_WRONG_ANSWER, 50),
                submission(42, 20, 5, STATUS.STATUS_WRONG_ANSWER, 5),
            ],
        },
        // Team 3: early CE (0pt) at 10m + 40% at 35m50s + full 100% at 45m00s -> Score 125, Penalty = 45 + 2*20 = 85
        {
            uid: 3,
            journal: [
                submission(10, 0, 5, STATUS.STATUS_COMPILE_ERROR),
                submission(35, 40, 5, STATUS.STATUS_WRONG_ANSWER, 50),
                submission(45, 100, 5, STATUS.STATUS_ACCEPTED, 0),
            ],
        },
        // Team 4: rejudged duplicate rid (initially 80%, rejudged to CANCELED) + 0pt WA -> Score 0, Penalty 0
        {
            uid: 4,
            journal: [
                submission(15, 80, 5, STATUS.STATUS_WRONG_ANSWER, 0, dupId),
                submission(15, 0, 5, STATUS.STATUS_CANCELED, 0, dupId),
                submission(20, 0, 5, STATUS.STATUS_WRONG_ANSWER, 0),
            ],
        },
    ];

    const tdoc = {
        ...baseContest,
        lockAt: undefined,
        ioiPenalty: true,
        score: { 5: 125, 8: 100 },
    };
    const rank = buildFrontendRank((await display({ tdoc })).body);
    assert.deepEqual(
        rank.teams.map((t) => [t.id, t.placeText, t.scoreText, t.penaltyToMinute]),
        [
            ['3', '1', '125', 85],
            ['1', '2', '50', 75],
            ['2', '3', '50', 102],
            ['4', '4', '0', 0],
        ],
    );
    // Check tries/minute cell formatting with penalty enabled
    assert.deepEqual(renderProblemCell(rank.contest, rank.teamsMap.get('3').problemStatistics[0]), {
        color: 'first-solve',
        top: '125',
        bottom: '3/45',
    });
    assert.deepEqual(renderProblemCell(rank.contest, rank.teamsMap.get('4').problemStatistics[0]), {
        color: 'incorrect',
        top: '0',
        bottom: '1/20',
    });

    // Decimal precision tie-breaking (0.1 + 0.2 === 0.3) and flexible contest duration (startAt)
    activeTeams = [
        { uid: 1, journal: [submission(10, 0.1, 5), submission(10, 0.2, 8, STATUS.STATUS_WRONG_ANSWER, 1)] },
        { uid: 2, journal: [submission(10, 0.3, 5)] },
        {
            uid: 3,
            startAt: new Date(beginAt.getTime() + 5 * 60 * 1000),
            journal: [submission(35, 0.3, 5, STATUS.STATUS_WRONG_ANSWER, 50)],
        },
    ];
    const flexRank = buildFrontendRank((await display({
        tdoc: { ...baseContest, lockAt: undefined, ioiPenalty: true, duration: 3600, score: { 5: 100, 8: 100 } },
    })).body);
    assert.equal(flexRank.teamsMap.get('1').scoreText, '0.3');
    assert.equal(flexRank.teamsMap.get('2').scoreText, '0.3');
    // Team 2 (10 + 1*20 = 30) beats Team 1 (10 + 2*20 = 50), while Team 3 started at +5m so (35-5) + 1*20 = 50 ties Team 1!
    assert.deepEqual(
        flexRank.teams.map((t) => [t.id, t.placeText, t.penaltyToMinute]),
        [
            ['2', '1', 30],
            ['1', '2', 50],
            ['3', '2', 50],
        ],
    );
});

test('IOI medals honor contest quotas, ties, unofficial exclusion, >0 score requirement, and omit honorable', async () => {
    activeTeams = [
        { uid: 4, journal: [submission(5, 100, 5)], unrank: true }, // unofficial * -> no medal
        { uid: 2, journal: [submission(15, 60, 5)] }, // rank 1 (tied) -> gold
        { uid: 5, journal: [submission(15, 60, 5)] }, // rank 1 (tied) -> gold
        { uid: 1, journal: [submission(25, 60, 5)] }, // rank 3 -> silver (since gold=1, silver=2 -> rank<=3)
        { uid: 3, journal: [submission(25, 30, 5)] }, // rank 4 -> bronze (1+2+1=4)
        { uid: 6, journal: [submission(28, 10, 5)] }, // rank 5 -> positive score outside quota -> NO honorable!
        { uid: 7, journal: [submission(12, 0, 5)] }, // rank 6 -> 0 score -> NO medal even if quota expands!
    ];
    const tdoc = {
        ...baseContest,
        lockAt: undefined,
        ioiPenalty: true,
        ioiMedals: { gold: 1, silver: 2, bronze: 1 },
    };
    const body = (await display({ tdoc })).body;
    for (const group of ['all', 'official']) {
        const rank = buildFrontendRank(body, group);
        const byId = Object.fromEntries(rank.teams.map((t) => [t.id, t.awards]));
        if (group === 'all') assert.deepEqual(byId['4'], []);
        assert.deepEqual(byId['2'], [xcpcio.MedalType.GOLD]);
        assert.deepEqual(byId['5'], [xcpcio.MedalType.GOLD]);
        assert.deepEqual(byId['1'], [xcpcio.MedalType.SILVER]);
        assert.deepEqual(byId['3'], [xcpcio.MedalType.BRONZE]);
        assert.deepEqual(byId['6'], []);
        assert.deepEqual(byId['7'], []);
    }

    // Zero gold quota + generous bronze quota still never awards 0-score contestants
    const zeroGoldBody = (await display({
        tdoc: { ...baseContest, lockAt: undefined, ioiMedals: { gold: 0, silver: 1, bronze: 10 } },
    })).body;
    const zeroGoldRank = buildFrontendRank(zeroGoldBody, 'all');
    assert.deepEqual(
        zeroGoldRank.teams.map((t) => [t.id, t.placeText, t.awards[0] || null]),
        [
            ['4', '*', null],
            ['1', '1', 'Silver'],
            ['2', '1', 'Silver'],
            ['5', '1', 'Silver'],
            ['3', '4', 'Bronze'],
            ['6', '5', 'Bronze'],
            ['7', '6', null],
        ],
    );
});

test('ACM keeps upstream XCPCIO behavior', async () => {
    assert.deepEqual(view.supportedRules, ['acm', 'ioi']);
    const tdoc = { ...baseContest, rule: 'acm' };
    const html = await display({ tdoc, json: false });
    assert.equal(html.template, 'xcpcio_board.html');
    assert.ok(html.body.js && html.body.css);
    const { body } = await display({ tdoc });
    assert.equal(body.contest.penalty, 1200);
    assert.equal(body.contest.scoring, undefined);
    assert.equal(body.submissions.find(({ timestamp }) => timestamp === 35 * 60 * 1000).status, 'FROZEN');
    assert.ok(body.teams.length);

    const acmRank = buildFrontendRank(body);
    assert.equal(acmRank.contest.isIoi, false);

    await assert.rejects(display({ tdoc: { ...baseContest, rule: 'strictioi' } }), hydro.NotFoundError);
});

test('asDefault redirects only viewers who cannot edit the current contest', () => {
    const invoke = (rule, own, permissions, path = '/scoreboard') => {
        const handler = {
            tdoc: { ...baseContest, rule },
            request: { path, originalPath: `/contest/id${path}` },
            response: {},
            user: { own: () => own, hasPerm: (permission) => permissions.includes(permission) },
        };
        return [redirect(handler), handler.response.redirect];
    };
    for (const rule of ['acm', 'ioi']) {
        const original = [undefined, undefined];
        const xcpcio = ['cleanup', '/contest/id/scoreboard/xcpcio'];
        assert.deepEqual(invoke(rule, false, []), xcpcio);
        assert.deepEqual(invoke(rule, false, [hiddenPermission, editOwnContest]), xcpcio);
        assert.deepEqual(invoke(rule, true, []), xcpcio);
        assert.deepEqual(invoke(rule, false, [editContest]), original);
        assert.deepEqual(invoke(rule, true, [editOwnContest]), original);
        assert.deepEqual(invoke(rule, false, [], '/scoreboard/xcpcio'), original);
    }
    assert.deepEqual(invoke('strictioi', false, []), [undefined, undefined]);
});

test('patched XCPCIO CSS and locale assets include partial cell styling and Score header', () => {
    const assetsDir = path.join(__dirname, '..', 'public', 'assets');
    const boardCss = fs.readFileSync(path.join(assetsDir, fs.readdirSync(assetsDir).find((f) => /^Board-.*\.css$/.test(f))), 'utf8');
    const zhJs = fs.readFileSync(path.join(assetsDir, fs.readdirSync(assetsDir).find((f) => /^zh-CN-.*\.js$/.test(f))), 'utf8');
    const enJs = fs.readFileSync(path.join(assetsDir, fs.readdirSync(assetsDir).find((f) => /^en-.*\.js$/.test(f))), 'utf8');
    assert.match(boardCss, /td\.partial\[data-v-68dd357b\]/);
    assert.match(boardCss, /#ffeeaa/);
    assert.match(zhJs, /score:\{t:0,b:\{t:2,i:\[\{t:3\}\],s:`Score`\}\}/);
    assert.match(enJs, /score:\{t:0,b:\{t:2,i:\[\{t:3\}\],s:`Score`\}\}/);
});
