const assert = require('node:assert/strict');
const Module = require('node:module');
const path = require('node:path');
const { beforeEach, test } = require('node:test');
const nunjucks = require('nunjucks');

const hiddenPermission = Symbol('view hidden scoreboard');
const lockAt = new Date('2026-01-01T00:30:00Z');
const problems = [5, 8];
const submission = (minute, score, pid = 5) => ({
    pid,
    score,
    status: 2,
    rid: {
        getTimestamp: () => new Date(Date.UTC(2026, 0, 1, 0, minute)),
        toHexString: () => String(minute),
    },
});
const teams = [
    { uid: 1, journal: [submission(10, 50), submission(30, 60), submission(35, 100), submission(36, 10, 8)] },
    { uid: 2, journal: [submission(11, 60)] },
    { uid: 3, journal: [submission(12, 30)] },
    { uid: 4, journal: [submission(13, 100)], unrank: true },
    { uid: 5, journal: [submission(14, 60)] },
];

const weighted = (tdoc, pid, score) => score * (tdoc.score[pid] || 100) / 100;
function standardStat(tdoc, journal) {
    assert.equal(tdoc.unlocked, true);
    const detail = {};
    for (const record of journal) {
        if (!detail[record.pid] || detail[record.pid].score < record.score) detail[record.pid] = record;
    }
    return {
        detail,
        score: Object.values(detail).reduce((sum, record) => sum + weighted(tdoc, record.pid, record.score), 0),
    };
}

const schema = new Proxy(() => schema, { get: () => schema });
const hydro = {
    avatar: (url) => url,
    fs: require('node:fs'),
    ContestModel: {
        isDone: () => false,
        isLocked: (tdoc) => !!tdoc.lockAt && !tdoc.unlocked,
        isOngoing: () => true,
        getMultiStatus: () => ({ toArray: async () => teams }),
        RULES: { ioi: { stat: standardStat } },
    },
    getAlphabeticId: (index) => 'AB'[index],
    Logger: class {},
    NotFoundError: class extends Error {},
    ObjectId: class { constructor(rid) { return rid; } },
    PERM: { PERM_VIEW_CONTEST_HIDDEN_SCOREBOARD: hiddenPermission },
    Schema: schema,
    STATUS: { STATUS_WRONG_ANSWER: 2 },
    Types: { Boolean: Boolean, String: [] },
    UserModel: {
        getList: async () => Object.fromEntries(teams.map(({ uid }) => [uid, {
            _id: uid,
            uname: uid === 1 ? '<Team 1>' : `Team ${uid}`,
            school: 'School',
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

const env = new nunjucks.Environment(new nunjucks.Loader(), { autoescape: true, throwOnUndefined: false });
env.loaders[0].getSource = (name) => ({
    src: name === 'layout/basic.html' ? '{% block content %}{% endblock %}'
        : hydro.fs.readFileSync(path.join(__dirname, '..', 'templates', name), 'utf8'),
    path: name,
    noCache: true,
});
const templateContext = {
    process: { env: { DEV: true } },
    _: (key) => key === '__id' ? 'zh_CN' : key,
    url: (route, { view }) => `/contest/id/scoreboard/${view}`,
};

let view;
let redirect;
const ctx = {
    db: {
        async ranked(standings, equal) {
            let previous;
            let count = 0;
            let rank = 0;
            return standings.map((row) => {
                if (row.unrank) return [0, row];
                count++;
                if (!previous || !equal(previous, row)) rank = count;
                previous = row;
                return [rank, row];
            });
        },
    },
    on(event, callback) { redirect = callback; },
    inject(_deps, fn) {
        fn({ scoreboard: { addView(_id, _name, _args, options) { view = options; } } });
    },
};
const contest = {
    rule: 'ioi', domainId: 'test', docId: { toHexString: () => 'id' }, title: 'Final <IOI>',
    beginAt: new Date('2026-01-01T00:00:00Z'), endAt: new Date('2026-01-01T01:00:00Z'),
    pids: problems, score: { 5: 200 }, lockAt,
};

async function display({ tdoc = contest, realtime = false, json = true, badge = true, allow = false } = {}) {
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
    await view.display.call(handler, { tdoc, realtime, json, badge });
    return response;
}

beforeEach(async () => {
    delete hydro.ContestModel.getIoiPenaltyStanding;
    delete hydro.ContestModel.compareIoiPenalty;
    delete hydro.ContestModel.scaleIoiScore;
    await apply(ctx, { cacheSize: 10, cacheTTL: 0, asDefault: true });
});

test('plain IOI keeps weighted best scores, shared ranks and public freeze boundaries', async () => {
    const { body, headers } = await display();
    assert.equal(headers['Cache-Control'], 'private, no-store');
    assert.deepEqual(body.contest, {
        contest_name: contest.title, scoring: 'ioi', frozen: true, medals: { gold: 0, silver: 0, bronze: 0 },
    });
    assert.ok(body.standings.every(({ medal }) => medal === null));
    assert.deepEqual(body.problems.map((problem) => problem.max_score), [200, 100]);
    assert.deepEqual(body.standings.map(({ team_id, rank, score }) => [team_id, rank, score]), [
        ['4', null, 200], ['1', 1, 120], ['2', 1, 120], ['5', 1, 120], ['3', 4, 60],
    ]);
    const first = body.standings.find(({ team_id }) => team_id === '1');
    assert.equal('penalty' in first, false);
    assert.deepEqual(first.problems, [{ score: 120, frozen_submissions: 1 }, { score: null, frozen_submissions: 1 }]);

    await assert.rejects(display({ realtime: true }), /Permission denied/);
    const live = (await display({ realtime: true, allow: true })).body;
    const unlocked = (await display({ tdoc: { ...contest, unlocked: true } })).body;
    assert.deepEqual(live, unlocked);
    assert.equal(live.standings[0].score, 210);
    assert.equal(live.standings[0].problems[0].frozen_submissions, 0);
});

test('penalty IOI uses Hydro scoring, scaling, tie-breaker and cutoff', async () => {
    const tdoc = { ...contest, ioiPenalty: true, ioiMedals: { gold: 1, silver: 2, bronze: 1 } };
    await assert.rejects(display({ tdoc }), /require the Hydro IOI penalty core patch/);
    const log = [];
    const penalties = { 1: 70, 2: 35, 3: 70, 4: 25, 5: 35 };
    hydro.ContestModel.getIoiPenaltyStanding = (modelContest, team, cutoff) => {
        assert.equal(modelContest, tdoc);
        log.push(cutoff);
        const detail = team.uid === 1 ? { 5: { score: 60, npending: 1 }, 8: { npending: 1 } } : {};
        return { score: team.uid === 3 ? 60 : 120, penalty: penalties[team.uid], detail };
    };
    hydro.ContestModel.compareIoiPenalty = (a, b) => b.score - a.score || a.penalty - b.penalty;
    hydro.ContestModel.scaleIoiScore = weighted;

    const { body } = await display({ tdoc });
    assert.ok(log.every((cutoff) => cutoff === lockAt));
    assert.deepEqual(body.standings.map(({ team_id, rank, penalty }) => [team_id, rank, penalty]), [
        ['4', null, 25], ['2', 1, 35], ['5', 1, 35], ['1', 3, 70], ['3', 4, 70],
    ]);
    assert.deepEqual(body.standings.map(({ medal }) => medal), [null, 'gold', 'gold', 'silver', 'bronze']);
    assert.equal(body.standings[3].problems[0].score, 120);
    await display({ tdoc, realtime: true, allow: true });
    assert.ok(log.slice(teams.length).every((cutoff) => cutoff === undefined));

    const html = await display({ tdoc, json: false, badge: false });
    const rendered = env.render(html.template, { ...templateContext, ...html.body });
    assert.match(rendered, /IOI \+ 罚时排行榜/);
    assert.match(rendered, /罚时（分钟）/);
    assert.match(rendered, /Final &lt;IOI&gt;/);
    assert.match(rendered, /&lt;Team 1&gt;/);
    assert.match(rendered, /<sup[^>]*>\+1<\/sup>/);
    assert.match(rendered, /xcpcio-ioi__medal is-gold">金牌/);
    assert.match(rendered, /xcpcio-ioi__medal is-silver">银牌/);
    assert.match(rendered, /xcpcio-ioi__medal is-bronze">铜牌/);
    assert.doesNotMatch(rendered, /\/avatar\.png/);
});

test('plain IOI assigns medals from the visible rankings and supports zero quotas', async () => {
    const tdoc = { ...contest, ioiMedals: { gold: 0, silver: 1, bronze: 3 } };
    const pub = (await display({ tdoc })).body;
    assert.deepEqual(pub.standings.map(({ team_id, medal }) => [team_id, medal]), [
        ['4', null], ['1', 'silver'], ['2', 'silver'], ['5', 'silver'], ['3', 'bronze'],
    ]);
    const live = (await display({ tdoc, realtime: true, allow: true })).body;
    assert.deepEqual(live.standings.map(({ team_id, medal }) => [team_id, medal]), [
        ['1', 'silver'], ['4', null], ['2', 'bronze'], ['5', 'bronze'], ['3', 'bronze'],
    ]);
});

test('ACM keeps the XCPCIO page and JSON schema, with an IOI default redirect when configured', async () => {
    assert.deepEqual(view.supportedRules, ['acm', 'ioi']);
    const tdoc = { ...contest, rule: 'acm' };
    const html = await display({ tdoc, json: false });
    assert.equal(html.template, 'xcpcio_board.html');
    assert.ok(html.body.js && html.body.css);
    const { body } = await display({ tdoc });
    assert.equal(body.contest.penalty, 1200);
    assert.equal(body.submissions.find(({ submission_id }) => submission_id === '35').status, 'FROZEN');
    assert.ok(body.teams.length);
    assert.equal(body.standings, undefined);
    await assert.rejects(display({ tdoc: { ...contest, rule: 'strictioi' } }), hydro.NotFoundError);
    const handler = { tdoc: contest, request: { path: '/scoreboard', originalPath: '/contest/id/scoreboard' }, response: {} };
    assert.equal(redirect(handler), 'cleanup');
    assert.equal(handler.response.redirect, '/contest/id/scoreboard/xcpcio');
});
