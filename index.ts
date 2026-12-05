import path from 'path';
import { LRUCache } from 'lru-cache';
import * as hydrooj from 'hydrooj';
import {
    avatar, ContestJournalEntry, ContestModel, Context, fs, getAlphabeticId, Logger, ObjectId,
    NotFoundError, PERM, RecordDoc, Schema, STATUS, superagent, Tdoc, Types, UserModel,
} from 'hydrooj';

const logger = new Logger('scoreboard-xcpcio');

type MedalCounts = { gold: number; silver: number; bronze: number };
type IoiContest = Tdoc & {
    ioiPenalty?: boolean;
    ioiMedals?: Partial<MedalCounts>;
};
type ScaleModel = {
    scaleIoiScore?: (tdoc: Tdoc, pid: number, score: number) => number;
};

function readBoardAssets() {
    const file = fs.readFileSync(path.join(__dirname, 'public/assets/board.html'), 'utf8');
    return {
        indexJs: file.match(/index-([\w-]+)\.js"/)?.[1],
        indexCss: file.match(/index-([\w-]+)\.css"/)?.[1],
    };
}
const { indexJs, indexCss } = readBoardAssets();

const supportedRules = ['acm', 'ioi'];
const status = {
    [STATUS.STATUS_WRONG_ANSWER]: 'WRONG_ANSWER',
    [STATUS.STATUS_ACCEPTED]: 'CORRECT',
    [STATUS.STATUS_COMPILING]: 'PENDING',
    [STATUS.STATUS_WAITING]: 'PENDING',
    [STATUS.STATUS_JUDGING]: 'PENDING',
    [STATUS.STATUS_TIME_LIMIT_EXCEEDED]: 'TIME_LIMIT_EXCEEDED',
    [STATUS.STATUS_MEMORY_LIMIT_EXCEEDED]: 'MEMORY_LIMIT_EXCEEDED',
    [STATUS.STATUS_RUNTIME_ERROR]: 'RUNTIME_ERROR',
    [STATUS.STATUS_SYSTEM_ERROR]: 'SYSTEM_ERROR',
    [STATUS.STATUS_COMPILE_ERROR]: 'COMPILATION_ERROR',
    [STATUS.STATUS_FETCHED]: 'PENDING',
    [STATUS.STATUS_OUTPUT_LIMIT_EXCEEDED]: 'OUTPUT_LIMIT_EXCEEDED',
    [STATUS.STATUS_ETC]: 'SYSTEM_ERROR',
    [STATUS.STATUS_CANCELED]: 'CANCELED',
};
const statusPrivate = {
    [STATUS.STATUS_WRONG_ANSWER]: 'REJECTED',
    [STATUS.STATUS_ACCEPTED]: 'CORRECT',
    [STATUS.STATUS_COMPILING]: 'PENDING',
    [STATUS.STATUS_WAITING]: 'PENDING',
    [STATUS.STATUS_JUDGING]: 'PENDING',
    [STATUS.STATUS_TIME_LIMIT_EXCEEDED]: 'REJECTED',
    [STATUS.STATUS_MEMORY_LIMIT_EXCEEDED]: 'REJECTED',
    [STATUS.STATUS_RUNTIME_ERROR]: 'REJECTED',
    [STATUS.STATUS_SYSTEM_ERROR]: 'SYSTEM_ERROR',
    [STATUS.STATUS_COMPILE_ERROR]: 'COMPILATION_ERROR',
    [STATUS.STATUS_FETCHED]: 'PENDING',
    [STATUS.STATUS_OUTPUT_LIMIT_EXCEEDED]: 'REJECTED',
    [STATUS.STATUS_ETC]: 'SYSTEM_ERROR',
    [STATUS.STATUS_CANCELED]: 'CANCELED',
};

const pendingStatuses = new Set([
    STATUS.STATUS_WAITING,
    STATUS.STATUS_COMPILING,
    STATUS.STATUS_JUDGING,
    STATUS.STATUS_FETCHED,
].filter((s) => s !== undefined));

const normalIoiStatuses = new Set<number>(
    (hydrooj as { NORMAL_STATUS?: number[] }).NORMAL_STATUS ?? [
        STATUS.STATUS_ACCEPTED,
        STATUS.STATUS_WRONG_ANSWER,
        STATUS.STATUS_TIME_LIMIT_EXCEEDED,
        STATUS.STATUS_MEMORY_LIMIT_EXCEEDED,
        STATUS.STATUS_OUTPUT_LIMIT_EXCEEDED,
        STATUS.STATUS_RUNTIME_ERROR,
        STATUS.STATUS_COMPILE_ERROR,
        (STATUS as Record<string, number>).STATUS_FORMAT_ERROR,
    ].filter((s): s is number => typeof s === 'number'),
);

function scaleIoiScore(tdoc: Tdoc, pid: number, rawScore: number): number {
    const core = ContestModel as typeof ContestModel & ScaleModel;
    if (typeof core.scaleIoiScore === 'function') {
        return core.scaleIoiScore(tdoc, pid, rawScore);
    }
    const weighted = ((tdoc.score?.[pid] || 100) * rawScore) / 100;
    return Number(weighted.toPrecision(15));
}

function submissionBase(tdoc: Tdoc, rdoc: RecordDoc | ContestJournalEntry, uid?: number, startAtMs?: number) {
    // NOTE: rdoc can be either record, or a tsdoc detail entry
    const id: ObjectId = '_id' in rdoc ? rdoc._id : rdoc.rid;
    const submit = new ObjectId(id).getTimestamp().getTime();
    const teamId = (uid || (rdoc as RecordDoc).uid).toString();
    const baseMs = startAtMs ?? tdoc.beginAt.getTime();
    return {
        problem_id: tdoc.pids.indexOf(rdoc.pid),
        team_id: teamId,
        timestamp: Math.floor(submit - baseMs),
        language: ('lang' in rdoc && rdoc.lang) || '',
        submission_id: id.toHexString(),
    };
}

function buildIoiSubmission(
    tdoc: IoiContest,
    entry: ContestJournalEntry | RecordDoc,
    uid: number,
    startAtMs: number,
    realtime: boolean,
    ended: boolean,
) {
    const id: ObjectId = '_id' in entry ? entry._id : entry.rid;
    const submit = new ObjectId(id).getTimestamp().getTime();
    const base = submissionBase(tdoc, entry, uid, startAtMs);
    const statusMap = ended ? status : statusPrivate;
    if (ContestModel.isLocked(tdoc) && tdoc.lockAt && submit > tdoc.lockAt.getTime() && !realtime) {
        return { ...base, status: 'FROZEN' };
    }
    if (pendingStatuses.has(entry.status)) {
        return { ...base, status: 'PENDING' };
    }
    const rawScore = (entry as { score?: number }).score;
    if (!normalIoiStatuses.has(entry.status) || typeof rawScore !== 'number' || !Number.isFinite(rawScore)) {
        return {
            ...base,
            status: statusMap[entry.status] || 'SYSTEM_ERROR',
            is_ignore: true,
        };
    }
    const scaled = scaleIoiScore(tdoc, entry.pid, rawScore);
    const verdict = rawScore >= 100
        ? 'CORRECT'
        : rawScore > 0
            ? 'PARTIALLY_CORRECT'
            : (statusMap[entry.status] || 'REJECTED');
    return {
        ...base,
        status: verdict,
        score: scaled,
        is_ignore: false,
    };
}

async function loadContestState(tdoc: IoiContest, realtime: boolean) {
    const tsdocs = await ContestModel.getMultiStatus(tdoc.domainId, { docId: tdoc.docId }).toArray();
    const ended = ContestModel.isDone(tdoc);
    const udict = await UserModel.getList(tdoc.domainId, tsdocs.map((i) => i.uid));
    const isIoi = tdoc.rule === 'ioi';
    const teams = tsdocs.map((i) => {
        const udoc = udict[i.uid];
        return {
            team_id: `${udoc?._id ?? i.uid}`,
            name: udoc?.uname || `${i.uid}`,
            organization: udoc?.school || '',
            members: udoc && 'members' in udoc
                ? (typeof udoc.members === 'string' ? udoc.members.split(',').filter((t) => t) : udoc.members)
                : [],
            coach: udoc?.coach,
            ...(udoc?.avatar ? { badge: { url: avatar(udoc.avatar) } } : {}),
            group: [
                ...((udoc?.group || []).filter((g) => !Number.isSafeInteger(+g))),
                i.unrank ? 'unofficial' : 'official',
            ],
        };
    });
    if (isIoi) {
        const pidSet = new Set(tdoc.pids);
        const submissions = tsdocs.flatMap((i) => {
            const deduped = new Map((i.journal || []).map((j) => [new ObjectId(j.rid).toHexString(), j]));
            const startAtMs = (tdoc.duration ? i.startAt || tdoc.beginAt : tdoc.beginAt).getTime();
            const rows = [];
            for (const j of deduped.values()) {
                if (!pidSet.has(j.pid)) continue;
                rows.push(buildIoiSubmission(tdoc, j, i.uid, startAtMs, realtime, ended));
            }
            return rows;
        });
        return { submissions, teams };
    }
    return {
        submissions: tsdocs.flatMap((i) => (i.journal || [])
            .filter((j) => tdoc.pids.includes(j.pid))
            .map((j) => {
                const submit = new ObjectId(j.rid).getTimestamp().getTime();
                const curStatus = (ended ? status : statusPrivate)[j.status] || 'SYSTEM_ERROR';
                return {
                    ...submissionBase(tdoc, j, i.uid),
                    status: (ContestModel.isLocked(tdoc) && submit > tdoc.lockAt.getTime() && !realtime)
                        ? 'FROZEN'
                        : curStatus,
                };
            })),
        teams,
    };
}

export const name = 'scoreboard-xcpcio';

const PublishConfig = Schema.object({
    domainId: Schema.string().required(),
    contestId: Schema.string().required(),
    publishToken: Schema.string().required(),
    publishPath: Schema.string().required(),
    publishEndpoint: Schema.string().default('https://scoreboard.hydrooj.com/_publish'),
    preset: Schema.union(['ICPC', 'CCPC']).default('ICPC'),
    banner: Schema.string().default(''),
    badge: Schema.boolean().default(false),
});
export const Config = Schema.object({
    cacheTTL: Schema.number().default(0).description('Cache TTL in milliseconds'),
    cacheSize: Schema.number().default(100).description('Cache size'),
    asDefault: Schema.boolean().default(false).description('Use XCPCIO by default for viewers without contest edit permission'),
    override: Schema.any().default({}).description('Scoreboard contest override'),
    publish: Schema.array(PublishConfig).role('table').description('Scoreboard publish config'),
}).description('XCPCIO Scoreboard Config');

type JsonOptions = Partial<ReturnType<typeof PublishConfig>> & {
    cacheTTL?: number;
    override?: Record<string, unknown>;
    groups?: Array<{ name: string }>;
    medals?: Partial<MedalCounts>;
};

export async function apply(ctx: Context, config: ReturnType<typeof Config>) {
    const lru = new LRUCache<string, Awaited<ReturnType<typeof loadContestState>>>({
        max: config.cacheSize,
        ttl: config.cacheTTL,
        // NOTE: currently we force all entries to expire
        // to make sure that any patch error won't last too long
        // can use updateAgeOnGet=false,updateAgeOnHas=false later if this patching is fully tested.
        noUpdateTTL: true,
    });

    const invalidateContestCache = (contestId?: ObjectId) => {
        if (!contestId) return;
        const hex = contestId.toHexString();
        lru.delete(`${hex}/realtime`);
        lru.delete(`${hex}/public`);
    };

    if (config.cacheTTL) {
        ctx.on('contest/edit' as any, (tdoc: Tdoc) => invalidateContestCache(tdoc?.docId));
        ctx.on('contest/ioi-penalty-config' as any, (tdoc: Tdoc) => invalidateContestCache(tdoc?.docId));
        ctx.on('record/judge', async (rdoc) => {
            if (!rdoc.contest) return;
            const realtime = lru.get(`${rdoc.contest.toHexString()}/realtime`);
            const pub = lru.get(`${rdoc.contest.toHexString()}/public`);
            if (!realtime && !pub) return;
            const tdoc = await ContestModel.get(rdoc.domainId, rdoc.contest);
            if (!tdoc) return;
            if (tdoc.rule === 'ioi') {
                invalidateContestCache(rdoc.contest);
                return;
            }
            const submit = new ObjectId(rdoc._id).getTimestamp().getTime();
            const isLocked = ContestModel.isLocked(tdoc) && submit > tdoc.lockAt.getTime();
            const statusStr = statusPrivate[rdoc.status] || 'SYSTEM_ERROR';
            if (realtime) {
                const found = realtime.submissions.find((i) => i.submission_id === rdoc._id.toHexString());
                if (found) found.status = statusStr;
                else realtime.submissions.push({ ...submissionBase(tdoc, rdoc), status: statusStr });
            }
            if (pub) {
                const found = pub.submissions.find((i) => i.submission_id === rdoc._id.toHexString());
                if (found && !isLocked) found.status = statusStr;
                else pub.submissions.push({ ...submissionBase(tdoc, rdoc), status: isLocked ? 'FROZEN' : statusStr });
            }
        });
    }

    if (config.asDefault) {
        // eslint-disable-next-line consistent-return
        ctx.on('handler/before/ContestScoreboard#get', (that) => {
            if (that.request.path.endsWith('/scoreboard') && that.tdoc && supportedRules.includes(that.tdoc.rule)) {
                const editPermission = that.user.own(that.tdoc) ? PERM.PERM_EDIT_CONTEST_SELF : PERM.PERM_EDIT_CONTEST;
                if (that.user.hasPerm(editPermission)) return;
                that.response.redirect = `${that.request.originalPath}/xcpcio`;
                return 'cleanup';
            }
        });
    }

    const getJson = async (tdoc: IoiContest, realtime: boolean, cfg: JsonOptions) => {
        const isLocked = ContestModel.isLocked(tdoc);
        const cacheKey = `${tdoc.docId.toHexString()}/${(isLocked && realtime) ? 'realtime' : 'public'}`;
        const state = lru.get(cacheKey) || await loadContestState(tdoc, realtime);
        if (cfg.cacheTTL) lru.set(cacheKey, state);
        const isIoi = tdoc.rule === 'ioi';
        const withPenalty = isIoi && tdoc.ioiPenalty === true;
        const teams = cfg.badge
            ? state.teams
            : state.teams.map(({ badge: _badge, ...rest }) => rest);
        const relatedGroups = teams.flatMap((i) => i.group);
        const hasExplicitMedals = Boolean(cfg.medals && (cfg.medals.gold || cfg.medals.silver || cfg.medals.bronze));
        const ioiQuotas = hasExplicitMedals ? cfg.medals! : (tdoc.ioiMedals || {});
        const medalField = isIoi
            ? {
                official: {
                    gold: Math.max(0, Math.trunc(Number(ioiQuotas.gold) || 0)),
                    silver: Math.max(0, Math.trunc(Number(ioiQuotas.silver) || 0)),
                    bronze: Math.max(0, Math.trunc(Number(ioiQuotas.bronze) || 0)),
                },
            }
            : hasExplicitMedals
                ? {
                    official: {
                        gold: Math.max(0, Math.trunc(Number(cfg.medals!.gold) || 0)),
                        silver: Math.max(0, Math.trunc(Number(cfg.medals!.silver) || 0)),
                        bronze: Math.max(0, Math.trunc(Number(cfg.medals!.bronze) || 0)),
                    },
                }
                : (cfg.preset || 'ICPC').toLowerCase();

        const problems = tdoc.pids.map((pid, idx) => {
            const rawBalloon = tdoc.balloon?.[pid];
            const balloonColor = rawBalloon
                ? {
                    color: '#000',
                    background_color: typeof rawBalloon === 'string' ? rawBalloon : rawBalloon.color,
                }
                : undefined;
            return {
                id: String(idx),
                label: getAlphabeticId(idx),
                ...(isIoi ? { max_score: tdoc.score?.[pid] || 100 } : {}),
                ...(balloonColor ? { balloon_color: balloonColor } : {}),
            };
        });

        const frozenSeconds = (tdoc.lockAt && (isLocked && !realtime))
            ? Math.max(0, Math.floor((tdoc.endAt.getTime() - tdoc.lockAt.getTime()) / 1000))
            : (!isIoi && tdoc.lockAt)
                ? Math.floor((tdoc.endAt.getTime() - tdoc.lockAt.getTime()) / 1000)
                : 0;

        return {
            contest: {
                contest_name: tdoc.title,
                start_time: Math.floor(tdoc.beginAt.getTime() / 1000),
                end_time: Math.floor(tdoc.endAt.getTime() / 1000),
                frozen_time: frozenSeconds,
                penalty: 1200,
                problem_quantity: tdoc.pids.length,
                problem_id: tdoc.pids.map((_i, idx) => getAlphabeticId(idx)),
                problems,
                ...(isIoi ? { scoring: withPenalty ? 'ioi-penalty' : 'ioi' } : {}),
                group: {
                    official: '正式队伍',
                    unofficial: '打星队伍',
                    ...Object.fromEntries(cfg.groups?.filter((i) => relatedGroups.includes(i.name)).map((i) => [i.name, i.name]) || []),
                },
                ...(cfg.badge ? { badge: 'Badge' } : {}),
                organization: 'School',
                status_time_display: {
                    correct: true,
                    incorrect: true,
                    pending: true,
                },
                medal: medalField,
                balloon_color: tdoc.balloon
                    ? tdoc.pids.filter((i) => tdoc.balloon[i]).map((i) => ({
                        color: '#000',
                        background_color: typeof tdoc.balloon[i] === 'string' ? tdoc.balloon[i] : tdoc.balloon[i].color,
                    }))
                    : [],
                logo: {
                    preset: cfg.preset || 'ICPC',
                },
                ...(cfg.banner ? { banner: { url: cfg.banner } } : {}),
                options: {
                    enable_organization: teams.some((t) => Boolean(t.organization)),
                    submission_timestamp_unit: 'millisecond',
                },
                ...(typeof cfg.override === 'object' ? cfg.override || {} : {}),
            },
            teams,
            submissions: state.submissions,
        };
    };

    if (config.publish?.length && process.env.NODE_APP_INSTANCE === '0' && !process.env.HYDRO_CLI) {
        const done = [];
        const unlocked = [];
        const skipped = new Set<string>();
        logger.debug('Will publish scoreboards', config.publish);
        ctx.effect(() => ctx.setInterval(() => {
            Promise.allSettled(config.publish.map(async (i) => {
                const key = `${i.domainId}/${i.contestId}`;
                if (unlocked.includes(key)) return;
                const tdoc = await ContestModel.get(i.domainId, new ObjectId(i.contestId));
                if (tdoc.rule === 'ioi') {
                    if (!skipped.has(key)) logger.warn(`XCPCIO publishing supports ICPC data only. Skipping IOI contest ${key}.`);
                    skipped.add(key);
                    return;
                }
                if (ContestModel.isDone(tdoc) && ContestModel.isLocked(tdoc) && done.includes(key)) return;
                if (ContestModel.isDone(tdoc) && !ContestModel.isLocked(tdoc)) unlocked.push(key);
                if (ContestModel.isDone(tdoc)) done.push(key);
                const groups = await UserModel.listGroup(i.domainId);
                const json = await getJson(tdoc, false, { ...i, cacheTTL: config.cacheTTL, override: config.override, groups });
                logger.info(`Publishing scoreboard ${i.domainId}/${i.contestId} to ${i.publishEndpoint}`);
                const res = await superagent.post(i.publishEndpoint).send({
                    path: i.publishPath,
                    token: i.publishToken,
                    json,
                });
                logger.info(`Published scoreboard ${i.domainId}/${i.contestId} to ${i.publishEndpoint}`, res.body);
            })).catch(console.error);
        }, 30000));
    }

    ctx.inject(['scoreboard'], ({ scoreboard }) => {
        scoreboard.addView('xcpcio', 'XCPCIO', {
            tdoc: 'tdoc',
            groups: 'groups',
            json: Types.Boolean,
            realtime: Types.Boolean,
            badge: Types.Boolean,
            banner: [...Types.String, true],
            gold: Schema.transform(Schema.union([Schema.string(), Schema.number().step(1).min(0)]), (v) => +v).default(0),
            silver: Schema.transform(Schema.union([Schema.string(), Schema.number().step(1).min(0)]), (v) => +v).default(0),
            bronze: Schema.transform(Schema.union([Schema.string(), Schema.number().step(1).min(0)]), (v) => +v).default(0),
        }, {
            async display({
                tdoc, groups, json, realtime, gold, silver, bronze, badge = true, banner = false,
            }) {
                if (!supportedRules.includes(tdoc.rule)) throw new NotFoundError('XCPCIO scoreboard is unavailable for this contest rule.');
                if (realtime && !this.user.own(tdoc)) this.checkPerm(PERM.PERM_VIEW_CONTEST_HIDDEN_SCOREBOARD);
                this.response.addHeader('Cache-Control', 'private, no-store');
                if (json || this.request.json) {
                    this.response.body = await getJson(tdoc, realtime, {
                        badge,
                        banner: typeof banner === 'string' ? banner : '',
                        groups,
                        cacheTTL: config.cacheTTL,
                        override: config.override,
                        medals: { gold, silver, bronze },
                    });
                } else {
                    this.response.template = 'xcpcio_board.html';
                    let query = '';
                    if (gold || silver || bronze) query = `&gold=${gold}&silver=${silver}&bronze=${bronze}`;
                    if (badge) query += '&badge=true';
                    else query += '&badge=false';
                    if (banner) query += `&banner=${encodeURIComponent(String(banner))}`;
                    if (realtime) query += '&realtime=true';
                    const docId = typeof tdoc.docId === 'object' && 'toHexString' in tdoc.docId ? tdoc.docId.toHexString() : String(tdoc.docId);
                    const endpoint = `/d/${tdoc.domainId}/contest/${docId}/scoreboard/xcpcio`;
                    this.response.body = {
                        dataSource: `${endpoint}?json=true${query}#allInOne=true`,
                        js: indexJs,
                        css: indexCss,
                        realtime,
                        refreshInterval: ContestModel.isOngoing(tdoc) ? 30000 : 0,
                        tdoc: tdoc || this.tdoc,
                    };
                }
            },
            supportedRules,
        });
    });
}
