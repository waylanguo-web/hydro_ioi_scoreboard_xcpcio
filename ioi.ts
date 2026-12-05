import { avatar, ContestModel, getAlphabeticId, UserModel } from 'hydrooj';
import type { ContestStat, ContestStatusDoc, Context, Tdoc } from 'hydrooj';

type Medal = 'gold' | 'silver' | 'bronze';
type MedalCounts = Record<Medal, number>;
type IoiContest = Tdoc & { ioiPenalty?: boolean; ioiMedals?: Partial<MedalCounts> };
type Standing = { score: number; penalty: number; detail: ContestStat['detail'] };
type PenaltyModel = {
    getIoiPenaltyStanding?: (tdoc: Tdoc, status: ContestStatusDoc, cutoff?: Date) => Standing;
    compareIoiPenalty?: (a: Standing, b: Standing) => number;
    scaleIoiScore?: (tdoc: Tdoc, pid: number, score: number) => number;
};

function standardStanding(tdoc: Tdoc, team: ContestStatusDoc, cutoff?: Date): Standing {
    const journal = team.journal || [];
    const visible = cutoff ? journal.filter((entry) => entry.rid.getTimestamp() <= cutoff) : journal;
    const { score, detail } = ContestModel.RULES.ioi.stat({ ...tdoc, unlocked: true }, visible);
    if (cutoff) {
        for (const entry of journal) {
            if (entry.rid.getTimestamp() <= cutoff) continue;
            const previous = detail[entry.pid];
            detail[entry.pid] = { ...previous, npending: (previous?.npending ?? 0) + 1 };
        }
    }
    return { score: score ?? 0, penalty: 0, detail };
}

function medalForRank(rank: number, { gold, silver, bronze }: MedalCounts): Medal | null {
    if (rank <= gold) return 'gold';
    if (rank <= gold + silver) return 'silver';
    if (rank <= gold + silver + bronze) return 'bronze';
    return null;
}

export async function loadIoiBoard(tdoc: IoiContest, realtime: boolean, badge: boolean, db: Context['db']) {
    const withPenalty = tdoc.ioiPenalty === true;
    // Stock Hydro still serves normal IOI. Honor the penalty flag only with the shared core API.
    const core: typeof ContestModel & PenaltyModel = ContestModel;
    const calculate = withPenalty ? core.getIoiPenaltyStanding : standardStanding;
    const compare = withPenalty ? core.compareIoiPenalty : (a: Standing, b: Standing) => b.score - a.score;
    const scale = withPenalty ? core.scaleIoiScore : (contest: Tdoc, pid: number, score: number) => (
        score * ((contest.score?.[pid] || 100) / 100)
    );
    if (!calculate || !compare || !scale) {
        throw new Error('IOI penalty standings require the Hydro IOI penalty core patch.');
    }

    const teams = await ContestModel.getMultiStatus(tdoc.domainId, { docId: tdoc.docId }).toArray();
    const cutoff = !realtime && ContestModel.isLocked(tdoc) ? tdoc.lockAt : undefined;
    const standings = teams.map((team) => ({ ...calculate(tdoc, team, cutoff), uid: team.uid, unrank: team.unrank }));
    standings.sort((a, b) => compare(a, b) || a.uid - b.uid);
    const [ranks, users] = await Promise.all([
        db.ranked(standings, (a, b) => compare(a, b) === 0),
        UserModel.getList(tdoc.domainId, teams.map((team) => team.uid)),
    ]);
    const problems = tdoc.pids.map((id, index) => ({ id, label: getAlphabeticId(index), max_score: tdoc.score?.[id] || 100 }));
    const { gold = 0, silver = 0, bronze = 0 } = tdoc.ioiMedals || {};
    const medals = { gold, silver, bronze };
    return {
        contest: {
            contest_name: tdoc.title,
            scoring: withPenalty ? 'ioi-penalty' : 'ioi',
            frozen: !!cutoff,
            medals,
        },
        problems,
        standings: ranks.map(([rank, standing]) => {
            const user = users[standing.uid];
            return {
                rank: standing.unrank ? null : rank,
                medal: standing.unrank ? null : medalForRank(rank, medals),
                team_id: String(standing.uid),
                name: user?.uname || String(standing.uid),
                organization: user?.school || '',
                ...(badge && user?.avatar ? { badge: { url: avatar(user.avatar) } } : {}),
                score: standing.score,
                ...(withPenalty ? { penalty: standing.penalty } : {}),
                problems: problems.map(({ id }) => {
                    const best = standing.detail[id];
                    return {
                        score: typeof best?.score === 'number' ? scale(tdoc, id, best.score) : null,
                        frozen_submissions: best?.npending ?? 0,
                    };
                }),
            };
        }),
    };
}
