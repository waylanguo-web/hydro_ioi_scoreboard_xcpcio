import fs from 'fs';
import path from 'path';

function replaceExact(source: string, label: string, target: string, replacement: string, expectedCount = 1): string {
    const parts = source.split(target);
    const actualCount = parts.length - 1;
    if (actualCount !== expectedCount) {
        throw new Error(`[patch-board] Expected ${expectedCount} match(es) for "${label}", found ${actualCount}`);
    }
    return parts.join(replacement);
}

function findAsset(assetsDir: string, pattern: RegExp): string {
    const matches = fs.readdirSync(assetsDir).filter((file) => pattern.test(file));
    if (matches.length !== 1) {
        throw new Error(`[patch-board] Expected 1 asset matching ${pattern}, found ${matches.length}`);
    }
    return path.join(assetsDir, matches[0]);
}

function patchTheInput(filePath: string) {
    let code = fs.readFileSync(filePath, 'utf8');

    code = replaceExact(
        code,
        'Problem.maxScore default',
        'this.id=``,this.label=``,this.statistics=new di',
        'this.id=``,this.label=``,this.maxScore=100,this.statistics=new di',
    );

    code = replaceExact(
        code,
        'createProblem max_score',
        't.id=String(e.id),t.label=e.label,',
        't.id=String(e.id),t.label=e.label,t.maxScore=Number(e.max_score??100),',
    );

    code = replaceExact(
        code,
        'TeamProblemStatistics IOI fields & getters',
        'this.contestPenalty=e?.teamProblemStatistics?.contestPenalty??1200}get isAccepted(){return this.isSolved}get isWrongAnswer(){return!this.isSolved&&this.pendingCount===0&&this.failedCount>0}',
        'this.contestPenalty=e?.teamProblemStatistics?.contestPenalty??1200,this.bestScore=e?.teamProblemStatistics?.bestScore??null,this.judgedCount=e?.teamProblemStatistics?.judgedCount??0,this.nonFullCount=e?.teamProblemStatistics?.nonFullCount??0,this.latestValidTimestamp=e?.teamProblemStatistics?.latestValidTimestamp??0,this.isIoi=e?.teamProblemStatistics?.isIoi??!1}get isAccepted(){return this.isSolved}get isPartial(){return this.isIoi&&!this.isSolved&&this.pendingCount===0&&this.bestScore!==null&&this.bestScore>0}get isWrongAnswer(){return this.isIoi?!this.isSolved&&this.pendingCount===0&&this.bestScore===0:!this.isSolved&&this.pendingCount===0&&this.failedCount>0}',
    );

    code = replaceExact(
        code,
        'Contest.isEnableAwards IOI support',
        'isEnableAwards(e){return!(!this.awards||!this.awards.has(e))}',
        'isEnableAwards(e){return this.isIoi?e!==`unofficial`&&!!this.awards?.get(`official`)?.length:!(!this.awards||!this.awards.has(e))}',
    );

    code = replaceExact(
        code,
        'createContest IOI flags',
        'function ki(e){let t=new Oi;if(t.name=Fe.fromIText(e.contest_name),',
        'function ki(e){let t=new Oi;t.scoring=e.scoring??`acm`,t.isIoi=t.scoring===`ioi`||t.scoring===`ioi-penalty`,t.isIoiPenalty=t.scoring===`ioi-penalty`;if(t.name=Fe.fromIText(e.contest_name),',
    );

    code = replaceExact(
        code,
        'createContest IOI medals without honorable',
        'a(`gold`,je.GOLD),a(`silver`,je.SILVER),a(`bronze`,je.BRONZE);{let t=new Me;t.medalType=je.HONORABLE,t.minRank=i,t.maxRank=1061109567,e.push(t)}t.awards.set(n,e)',
        'a(`gold`,je.GOLD),a(`silver`,je.SILVER),a(`bronze`,je.BRONZE);if(t.isIoi){e=e.filter(e=>e.maxRank>=e.minRank)}else{let t=new Me;t.medalType=je.HONORABLE,t.minRank=i,t.maxRank=1061109567,e.push(t)}t.awards.set(n,e)',
    );

    fs.writeFileSync(filePath, code, 'utf8');
}

function patchRank(filePath: string) {
    let code = fs.readFileSync(filePath, 'utf8');

    code = replaceExact(
        code,
        'Submission.score field & compare',
        'this.timestamp=0,this.timestampUnit=`second`}',
        'this.timestamp=0,this.timestampUnit=`second`,this.score=void 0}',
    );

    code = replaceExact(
        code,
        'Submission.compare IOI order',
        'static compare(e,t){if(e.timestamp!==t.timestamp)return e.timestamp-t.timestamp;if(e.teamId===t.teamId){if(e.isAccepted()&&!t.isAccepted())return-1;if(!e.isAccepted()&&t.isAccepted())return 1}return e.id<t.id?-1:e.id===t.id?0:1}}',
        'static compare(e,t){if(e.timestamp!==t.timestamp)return e.timestamp-t.timestamp;if(e.score===void 0&&t.score===void 0&&e.teamId===t.teamId){if(e.isAccepted()&&!t.isAccepted())return-1;if(!e.isAccepted()&&t.isAccepted())return 1}return e.id<t.id?-1:e.id===t.id?0:1}}',
    );

    code = replaceExact(
        code,
        'createSubmission score field',
        'n.isIgnore=e.is_ignore??!1,',
        'n.isIgnore=e.is_ignore??!1,typeof e.score==`number`&&Number.isFinite(e.score)&&(n.score=e.score),',
    );

    code = replaceExact(
        code,
        'Team IOI fields & getters',
        'this.missingPhoto=!1,this.se=0}reset(){this.isFirstRankOfOrganization=!1,this.rank=0,this.originalRank=0,this.solvedProblemNum=0,this.attemptedProblemNum=0,this.lastSolvedProblem=null,this.lastSolvedProblemStatistics=null,this.penalty=0,this.problemStatistics=[],this.problemStatisticsMap=new Map,this.submissions=[],this.placeChartPoints=[],this.awards=[],this.se=0}get penaltyToMinute(){return Math.floor(this.penalty/60)}get isUnofficial(){return this.group.includes(`unofficial`)}get isGirl(){return this.group.includes(`girl`)}get isEffectiveTeam(){return this.solvedProblemNum>0}',
        'this.missingPhoto=!1,this.se=0,this.totalScore=0,this.isIoi=!1,this.isIoiPenalty=!1}reset(){this.isFirstRankOfOrganization=!1,this.rank=0,this.originalRank=0,this.solvedProblemNum=0,this.attemptedProblemNum=0,this.lastSolvedProblem=null,this.lastSolvedProblemStatistics=null,this.penalty=0,this.totalScore=0,this.problemStatistics=[],this.problemStatisticsMap=new Map,this.submissions=[],this.placeChartPoints=[],this.awards=[],this.se=0}get placeText(){return this.isIoi&&this.isUnofficial?`*`:String(this.rank)}get scoreText(){return this.isIoi?String(Number(this.totalScore.toPrecision(15))):String(this.solvedProblemNum)}get penaltyToMinute(){return Math.floor(this.penalty/60)}get isUnofficial(){return this.group.includes(`unofficial`)}get isGirl(){return this.group.includes(`girl`)}get isEffectiveTeam(){return this.isIoi?!this.isUnofficial&&this.totalScore>0:this.solvedProblemNum>0}',
    );

    code = replaceExact(
        code,
        'Team calcSolvedData, calcAwards, isEqualRank, compare',
        'calcSolvedData(e){this.solvedProblemNum=0,this.attemptedProblemNum=0,this.penalty=0;for(let t of this.problemStatistics)t.isAccepted&&(this.solvedProblemNum++,this.attemptedProblemNum+=t.failedCount+1,e?.calculationOfPenalty===`in_seconds`||e?.calculationOfPenalty===`accumulate_in_seconds_and_finally_to_the_minute`?this.penalty+=t.penaltyInSecond:this.penalty+=t.penalty);e?.calculationOfPenalty===`accumulate_in_seconds_and_finally_to_the_minute`&&(this.penalty=Math.floor(this.penalty/60)*60)}calcAwards(e){if(e)for(let t of e)this.rank>=t.minRank&&this.rank<=t.maxRank&&this.awards.push(t.medalType)}isEqualRank(e){return this.solvedProblemNum===e.solvedProblemNum&&this.penalty===e.penalty&&this.lastSolvedProblemStatistics?.solvedTimestampToMinute===e.lastSolvedProblemStatistics?.solvedTimestampToMinute}',
        'calcSolvedData(e,t){if(this.solvedProblemNum=0,this.attemptedProblemNum=0,this.penalty=0,this.totalScore=0,t?.isIoi){this.isIoi=!0,this.isIoiPenalty=!!t.isIoiPenalty;let e=-1,n=0;for(let t of this.problemStatistics){t.isAccepted&&(this.solvedProblemNum++,this.attemptedProblemNum+=t.failedCount+1);if(t.bestScore!==null&&t.bestScore>0){this.totalScore+=t.bestScore;let r=Math.floor(t.latestValidTimestamp/60);r>e&&(e=r),n+=t.nonFullCount}}this.totalScore=Number(this.totalScore.toPrecision(15)),this.isIoiPenalty&&e>=0&&(this.penalty=(e+n*20)*60);return}for(let t of this.problemStatistics)t.isAccepted&&(this.solvedProblemNum++,this.attemptedProblemNum+=t.failedCount+1,e?.calculationOfPenalty===`in_seconds`||e?.calculationOfPenalty===`accumulate_in_seconds_and_finally_to_the_minute`?this.penalty+=t.penaltyInSecond:this.penalty+=t.penalty);e?.calculationOfPenalty===`accumulate_in_seconds_and_finally_to_the_minute`&&(this.penalty=Math.floor(this.penalty/60)*60)}calcAwards(e){if(this.isIoi&&(this.isUnofficial||this.totalScore<=0))return;if(e)for(let t of e)this.rank>=t.minRank&&this.rank<=t.maxRank&&this.awards.push(t.medalType)}isEqualRank(e){return this.isIoi?this.totalScore===e.totalScore&&(!this.isIoiPenalty||this.penalty===e.penalty):this.solvedProblemNum===e.solvedProblemNum&&this.penalty===e.penalty&&this.lastSolvedProblemStatistics?.solvedTimestampToMinute===e.lastSolvedProblemStatistics?.solvedTimestampToMinute}',
    );

    code = replaceExact(
        code,
        'Team.compare IOI sort',
        'static compare(e,t){return e.solvedProblemNum===t.solvedProblemNum?e.penalty===t.penalty?e.lastSolvedProblemStatistics&&t.lastSolvedProblemStatistics?e.lastSolvedProblemStatistics.solvedTimestampToMinute-t.lastSolvedProblemStatistics.solvedTimestampToMinute:e.name<t.name?-1:+(e.name>t.name):e.penalty-t.penalty:t.solvedProblemNum-e.solvedProblemNum}',
        'static compare(e,t){if(e.isIoi||t.isIoi){if(e.totalScore!==t.totalScore)return t.totalScore-e.totalScore;if((e.isIoiPenalty||t.isIoiPenalty)&&e.penalty!==t.penalty)return e.penalty-t.penalty;let n=Number(e.id),r=Number(t.id);return Number.isFinite(n)&&Number.isFinite(r)&&n!==r?n-r:e.id<t.id?-1:+(e.id>t.id)}return e.solvedProblemNum===t.solvedProblemNum?e.penalty===t.penalty?e.lastSolvedProblemStatistics&&t.lastSolvedProblemStatistics?e.lastSolvedProblemStatistics.solvedTimestampToMinute-t.lastSolvedProblemStatistics.solvedTimestampToMinute:e.name<t.name?-1:+(e.name>t.name):e.penalty-t.penalty:t.solvedProblemNum-e.solvedProblemNum}',
    );

    code = replaceExact(
        code,
        'RankStatistics scoreBandMap',
        'pe=class{constructor(){this.teamSolvedNum=[],this.teamSolvedNumIndex=[],this.maxSolvedProblems=0,this.effectiveTeamNum=0,this.totalTeamNum=0}reset(){this.teamSolvedNum=[],this.teamSolvedNumIndex=[],this.maxSolvedProblems=0,this.effectiveTeamNum=0,this.totalTeamNum=0}getTeamSolvedNumIndex(e){return this.teamSolvedNumIndex[e]??0}}',
        'pe=class{constructor(){this.teamSolvedNum=[],this.teamSolvedNumIndex=[],this.scoreBandMap=new Map,this.maxSolvedProblems=0,this.effectiveTeamNum=0,this.totalTeamNum=0}reset(){this.teamSolvedNum=[],this.teamSolvedNumIndex=[],this.scoreBandMap=new Map,this.maxSolvedProblems=0,this.effectiveTeamNum=0,this.totalTeamNum=0}getTeamSolvedNumIndex(e){return this.teamSolvedNumIndex[e]??0}getTeamBandIndex(e){return e?.isIoi?this.scoreBandMap.get(e.totalScore)??1:this.getTeamSolvedNumIndex(e.solvedProblemNum)}}',
    );

    code = replaceExact(
        code,
        'Rank.cleanRank IOI flags',
        'for(let e of this.teams)e.reset(),e.problemStatistics=this.contest.problems.map(e=>{let t=new ee;return t.problem=e,t.contestPenalty=this.contest.penalty,t}),e.problemStatisticsMap=new Map(e.problemStatistics.map(e=>[e.problem.id,e]));',
        'for(let e of this.teams)e.reset(),e.isIoi=!!this.contest.isIoi,e.isIoiPenalty=!!this.contest.isIoiPenalty,e.problemStatistics=this.contest.problems.map(e=>{let t=new ee;return t.problem=e,t.contestPenalty=this.contest.penalty,t.isIoi=!!this.contest.isIoi,t}),e.problemStatisticsMap=new Map(e.problemStatistics.map(e=>[e.problem.id,e]));',
    );

    code = replaceExact(
        code,
        'Rank.buildRank IOI submission processing, awards, and bands',
        '(()=>{if(a===void 0||this.filterTeamByOrg(a)||o===void 0)return;let e=a.problemStatisticsMap.get(i);if(e.submissions.push(n),a.submissions.push(n),o.statistics.submittedNum++,e.isSolved)n.isSolved=!1,n.isFirstSolved=!1;else if(n.isIgnore||n.isNotCalculatedPenaltyStatus())o.statistics.ignoreNum++,e.ignoreCount++;else{if(e.isSubmitted=!0,e.lastSubmitTimestamp=n.timestampToSecond,e.totalCount++,n.isAccepted()){for(n.isSolved=!0,e.isSolved=!0,e.solvedTimestamp=n.timestampToSecond,o.statistics.acceptedNum++,o.statistics.attemptedNum+=e.failedCount+1,(o.statistics.firstSolveSubmissions.length===0||o.statistics.firstSolveSubmissions[o.statistics.firstSolveSubmissions.length-1].timestamp===n.timestamp)&&(n.isFirstSolved=!0,e.isFirstSolved=!0,o.statistics.firstSolveSubmissions.push(n));o.statistics.lastSolveSubmissions.length>0;)o.statistics.lastSolveSubmissions.pop();o.statistics.lastSolveSubmissions.push(n),a.lastSolvedProblem=o,a.lastSolvedProblemStatistics=e}n.isRejected()&&(e.failedCount++,o.statistics.rejectedNum++),n.isPending()&&(e.pendingCount++,o.statistics.pendingNum++)}})();let s=e[t+1];(s===void 0||s.timestampToMinute>n.timestampToMinute)&&(this.teams.forEach(e=>e.calcSolvedData(this.contest.options)),this.teams.sort(b.compare),this.buildTeamRank(),this.teams.forEach(e=>e.placeChartPoints.push({timePoint:n.timestampToMinute,rank:e.rank,lastSolvedProblem:e.lastSolvedProblem})))}this.teams.forEach(e=>e.calcSolvedData(this.contest.options)),this.teams.sort(b.compare),this.buildTeamRank(),this.buildOrgRank(),this.rankStatistics.effectiveTeamNum=this.teams.filter(e=>e.isEffectiveTeam).length,this.rankStatistics.totalTeamNum=this.teams.length,this.teams.forEach(e=>e.calcSE(this.rankStatistics.totalTeamNum)),this.contest.problems.forEach(e=>e.statistics.calcSE(this.rankStatistics.totalTeamNum)),this.buildAwards(),this.teams.forEach(e=>e.calcAwards(this.contest.awards?.get(this.options.group))),this.teams.forEach(e=>e.postProcessPlaceChartPoints())})(),(()=>{for(let e of this.teams)this.rankStatistics.teamSolvedNum[e.solvedProblemNum]++;{let e=0,t=this.rankStatistics.teamSolvedNum,n=this.rankStatistics.teamSolvedNumIndex;for(let r=n.length-1;r>=0;r--)e+=+(t[r]>0),n[r]=e}this.teams.length>0&&(this.rankStatistics.maxSolvedProblems=this.teams[0].solvedProblemNum)})()',
        '(()=>{if(a===void 0||this.filterTeamByOrg(a)||o===void 0)return;let e=a.problemStatisticsMap.get(i);if(e.submissions.push(n),a.submissions.push(n),o.statistics.submittedNum++,this.contest.isIoi){if(n.isIgnore){o.statistics.ignoreNum++,e.ignoreCount++;return}if(n.isPending()){e.isSolved||(e.isSubmitted=!0,e.lastSubmitTimestamp=n.timestampToSecond,e.totalCount++,e.pendingCount++,o.statistics.pendingNum++);return}let t=n.score??0,r=t>=(o.maxScore??100);e.isSubmitted=!0,e.lastSubmitTimestamp=n.timestampToSecond,e.latestValidTimestamp=Math.max(e.latestValidTimestamp,n.timestampToSecond),e.totalCount++,e.judgedCount++,(e.bestScore===null||t>e.bestScore)&&(e.bestScore=t),r||(e.nonFullCount++,e.isSolved||(e.failedCount++,o.statistics.rejectedNum++)),r&&!e.isSolved&&(n.isSolved=!0,e.isSolved=!0,e.solvedTimestamp=n.timestampToSecond,o.statistics.acceptedNum++,o.statistics.attemptedNum+=e.failedCount+1,(o.statistics.firstSolveSubmissions.length===0||o.statistics.firstSolveSubmissions[o.statistics.firstSolveSubmissions.length-1].timestamp===n.timestamp)&&(n.isFirstSolved=!0,e.isFirstSolved=!0,o.statistics.firstSolveSubmissions.push(n)),o.statistics.lastSolveSubmissions.length=0,o.statistics.lastSolveSubmissions.push(n),a.lastSolvedProblem=o,a.lastSolvedProblemStatistics=e);return}if(e.isSolved)n.isSolved=!1,n.isFirstSolved=!1;else if(n.isIgnore||n.isNotCalculatedPenaltyStatus())o.statistics.ignoreNum++,e.ignoreCount++;else{if(e.isSubmitted=!0,e.lastSubmitTimestamp=n.timestampToSecond,e.totalCount++,n.isAccepted()){for(n.isSolved=!0,e.isSolved=!0,e.solvedTimestamp=n.timestampToSecond,o.statistics.acceptedNum++,o.statistics.attemptedNum+=e.failedCount+1,(o.statistics.firstSolveSubmissions.length===0||o.statistics.firstSolveSubmissions[o.statistics.firstSolveSubmissions.length-1].timestamp===n.timestamp)&&(n.isFirstSolved=!0,e.isFirstSolved=!0,o.statistics.firstSolveSubmissions.push(n));o.statistics.lastSolveSubmissions.length>0;)o.statistics.lastSolveSubmissions.pop();o.statistics.lastSolveSubmissions.push(n),a.lastSolvedProblem=o,a.lastSolvedProblemStatistics=e}n.isRejected()&&(e.failedCount++,o.statistics.rejectedNum++),n.isPending()&&(e.pendingCount++,o.statistics.pendingNum++)}})();let s=e[t+1];(s===void 0||s.timestampToMinute>n.timestampToMinute)&&(this.teams.forEach(e=>e.calcSolvedData(this.contest.options,this.contest)),this.teams.sort(b.compare),this.buildTeamRank(),this.teams.forEach(e=>e.placeChartPoints.push({timePoint:n.timestampToMinute,rank:e.rank||e.originalRank,lastSolvedProblem:e.lastSolvedProblem})))}this.teams.forEach(e=>e.calcSolvedData(this.contest.options,this.contest)),this.teams.sort(b.compare),this.buildTeamRank(),this.buildOrgRank(),this.rankStatistics.effectiveTeamNum=this.teams.filter(e=>e.isEffectiveTeam).length,this.rankStatistics.totalTeamNum=this.teams.length,this.teams.forEach(e=>e.calcSE(this.rankStatistics.totalTeamNum)),this.contest.problems.forEach(e=>e.statistics.calcSE(this.rankStatistics.totalTeamNum)),this.buildAwards();let e2=this.contest.isIoi?(this.options.group===`unofficial`?`unofficial`:`official`):this.options.group;this.teams.forEach(t=>t.calcAwards(this.contest.awards?.get(e2))),this.teams.forEach(e=>e.postProcessPlaceChartPoints())})(),(()=>{if(this.contest.isIoi){let e=[...new Set(this.teams.map(e=>e.totalScore))].sort((e,t)=>t-e);e.forEach((e,t)=>this.rankStatistics.scoreBandMap.set(e,t+1))}for(let e of this.teams)this.rankStatistics.teamSolvedNum[e.solvedProblemNum]++;{let e=0,t=this.rankStatistics.teamSolvedNum,n=this.rankStatistics.teamSolvedNumIndex;for(let r=n.length-1;r>=0;r--)e+=+(t[r]>0),n[r]=e}this.teams.length>0&&(this.rankStatistics.maxSolvedProblems=this.teams[0].solvedProblemNum)})()',
    );

    code = replaceExact(
        code,
        'Rank.buildTeamRank & buildOrgRank IOI unofficial handling',
        'buildTeamRank(){let e=1,t=1,n=null;for(let r of this.teams)r.rank=e++,r.originalRank=t++,n!==null&&r.isEqualRank(n)&&(r.rank=n.rank),n=r}buildOrgRank(){if(!this.contest.options.enableOrganization)return;let e=1,t=null;for(let n of this.teams){let r=n.organization;!r||r.rank>-1||(r.rank=e++,n.isFirstRankOfOrganization=!0,t&&n.isEqualRank(t)&&(r.rank=t.organization.rank),t=n)}}',
        'buildTeamRank(){if(this.contest.isIoi){let e=0,t=1,n=null;for(let r of this.teams)r.originalRank=t++,r.isUnofficial?r.rank=0:(e++,r.rank=n!==null&&r.isEqualRank(n)?n.rank:e,n=r);return}let e=1,t=1,n=null;for(let r of this.teams)r.rank=e++,r.originalRank=t++,n!==null&&r.isEqualRank(n)&&(r.rank=n.rank),n=r}buildOrgRank(){if(!this.contest.options.enableOrganization)return;let e=1,t=null;for(let n of this.teams){if(this.contest.isIoi&&n.isUnofficial)continue;let r=n.organization;!r||r.rank>-1||(r.rank=e++,n.isFirstRankOfOrganization=!0,t&&n.isEqualRank(t)&&(r.rank=t.organization.rank),t=n)}}',
    );

    fs.writeFileSync(filePath, code, 'utf8');
}

function patchBoard(filePath: string) {
    let code = fs.readFileSync(filePath, 'utf8');

    // 1. Standings header: Score vs Solved, conditional Penalty
    code = replaceExact(
        code,
        'Standings header Score & Penalty',
        'C(`th`,SS,L(O(n)(`standings.solved`)),1),C(`th`,CS,L(O(n)(`standings.penalty`)),1)',
        'C(`th`,{class:`title solved-column`,style:a({width:O(c).contest.isIoi?`3.5rem`:`3rem`})},L(O(n)(O(c).contest.isIoi?`standings.score`:`standings.solved`)),5),!O(c).contest.isIoi||O(c).contest.isIoiPenalty?(f(),I(`th`,{key:1,class:`title penalty-column`,style:{width:`4rem`}},L(O(n)(`standings.penalty`)),1)):M(``,!0)',
    );

    // 2. TeamRankTable header (in TeamModal)
    code = replaceExact(
        code,
        'TeamRankTable header Score & Penalty',
        'C(`th`,Sx,L(O(n)(`standings.solved`)),1),C(`th`,Cx,L(O(n)(`standings.penalty`)),1)',
        'C(`th`,{class:`title`,style:a({width:O(s).contest.isIoi?`3.5rem`:`3rem`})},L(O(n)(O(s).contest.isIoi?`standings.score`:`standings.solved`)),5),!O(s).contest.isIoi||O(s).contest.isIoiPenalty?(f(),I(`th`,{key:1,class:`title`,style:{width:`4rem`}},L(O(n)(`standings.penalty`)),1)):M(``,!0)',
    );

    // 3. OrgBoard sort & header (in OrgModal)
    code = replaceExact(
        code,
        'OrgBoard sort by originalRank',
        't.rank.teams.filter(e=>e.organizationId===t.organizationId).sort((e,t)=>e.rank-t.rank)',
        't.rank.teams.filter(e=>e.organizationId===t.organizationId).sort((e,t)=>e.originalRank-t.originalRank)',
    );
    code = replaceExact(
        code,
        'OrgBoard header Score & Penalty',
        'C(`th`,db,L(O(n)(`standings.solved`)),1),C(`th`,fb,L(O(n)(`standings.penalty`)),1)',
        'C(`th`,{class:`title`,style:a({width:O(s).contest.isIoi?`3.5rem`:`3rem`})},L(O(n)(O(s).contest.isIoi?`standings.score`:`standings.solved`)),5),!O(s).contest.isIoi||O(s).contest.isIoiPenalty?(f(),I(`th`,{key:1,class:`title`,style:{width:`4rem`}},L(O(n)(`standings.penalty`)),1)):M(``,!0)',
    );

    // 4. TeamUI: band index, placeText (* for unofficial), scoreText, conditional penalty
    code = replaceExact(
        code,
        'TeamUI band index',
        'm.value.rankStatistics.getTeamSolvedNumIndex(e.solvedProblemNum)',
        'm.value.rankStatistics.getTeamBandIndex(e)',
    );
    code = replaceExact(
        code,
        'TeamUI placeText',
        '[k()?(f(),I(`td`,{key:0,class:d([`stnd`,[D(O(h),!0)]])},L(O(h).rank),3)):M(``,!0)',
        '[k()?(f(),I(`td`,{key:0,class:d([`stnd`,[D(O(h),!0)]])},L(O(h).placeText),3)):M(``,!0)',
    );
    code = replaceExact(
        code,
        'TeamUI scoreText & conditional Penalty cell',
        'k()?(f(),I(`td`,{key:3,class:d([`stnd`,[D(O(h))]])},L(O(h).solvedProblemNum),3)):M(``,!0),k()?(f(),I(`td`,{key:4,class:d([`stnd`,[D(O(h))]])},L(O(h).penaltyToMinute),3)):M(``,!0)',
        'k()?(f(),I(`td`,{key:3,class:d([`stnd`,[D(O(h))]])},L(O(h).scoreText),3)):M(``,!0),k()&&(!O(m).contest.isIoi||O(m).contest.isIoiPenalty)?(f(),I(`td`,{key:4,class:d([`stnd`,[D(O(h))]])},L(O(h).penaltyToMinute),3)):M(``,!0)',
    );

    // 5. TeamProblemBlock: IOI two-line cell format, freeze partial + ?N, partial yellow class
    code = replaceExact(
        code,
        'TeamProblemBlock IOI rendering',
        'function s(e){return e.isSolved?`+`:e.isWrongAnswer?`-`:e.isPending?`? ${e.pendingCount}`:``}function c(e){let t=``;return e.isUnSubmitted||(t+=`${e.failedCount+Number(e.isSolved)}`),(e.isSolved&&i.value.contest.statusTimeDisplay.correct||e.isPending&&i.value.contest.statusTimeDisplay.pending||e.isWrongAnswer&&i.value.contest.statusTimeDisplay.incorrect)&&(t+=`/${Math.floor(e.lastSubmitTimestamp/60)}`),t}function l(e){return e.isFirstSolved?`first-solve`:e.isSolved?`correct`:e.isWrongAnswer?`incorrect`:e.isPending?`pending`:`unattempted`}',
        'function s(e){return i.value.contest.isIoi?e.isSolved?`${e.bestScore}`:e.isPending?e.bestScore!==null?`${e.bestScore} + ?${e.pendingCount}`:`? ${e.pendingCount}`:e.bestScore!==null?`${e.bestScore}`:``:e.isSolved?`+`:e.isWrongAnswer?`-`:e.isPending?`? ${e.pendingCount}`:``}function c(e){if(i.value.contest.isIoi){if(e.isUnSubmitted)return``;let t=e.isPending?e.judgedCount+e.pendingCount:e.judgedCount;if(t===0)return``;if(!i.value.contest.isIoiPenalty)return`${t}`;let n=e.isPending?e.lastSubmitTimestamp:e.latestValidTimestamp;return`${t}/${Math.floor(n/60)}`}let t=``;return e.isUnSubmitted||(t+=`${e.failedCount+Number(e.isSolved)}`),(e.isSolved&&i.value.contest.statusTimeDisplay.correct||e.isPending&&i.value.contest.statusTimeDisplay.pending||e.isWrongAnswer&&i.value.contest.statusTimeDisplay.incorrect)&&(t+=`/${Math.floor(e.lastSubmitTimestamp/60)}`),t}function l(e){return e.isFirstSolved?`first-solve`:e.isSolved?`correct`:e.isPartial?`partial`:e.isWrongAnswer?`incorrect`:e.isPending?`pending`:`unattempted`}',
    );

    // 6. BottomStatistics: adjust colspan when Penalty column is hidden in plain IOI
    code = replaceExact(
        code,
        'BottomStatistics colspan for plain IOI',
        'function a(){let e=3;return i.value.contest.options.enableOrganization&&!t.isCompactLayout&&e++,e}',
        'function a(){let e=3;return i.value.contest.options.enableOrganization&&!t.isCompactLayout&&e++,i.value.contest.isIoi&&!i.value.contest.isIoiPenalty&&e--,Math.max(1,e)}',
    );

    // 7. TeamOverview & TeamProblemStats (inside TeamModal)
    code = replaceExact(
        code,
        'TeamOverview placeText',
        '{label:n(`team_info.rank`),value:s.value.rank,show:!0}',
        '{label:n(`team_info.rank`),value:s.value.placeText,show:!0}',
    );
    code = replaceExact(
        code,
        'TeamProblemStats partial score display',
        'function l(e){return e.isSolved?n(`team_statistics.status.accepted`):e.isPending?n(`team_statistics.status.pending`):e.isWrongAnswer?n(`team_statistics.status.wrong_answer`):n(`team_statistics.status.not_submitted`)}function u(e){return e.isSolved?`text-green-600 dark:text-green-400`:e.isPending?`text-amber-600 dark:text-amber-400`:e.isWrongAnswer?`text-red-600 dark:text-red-400`:`text-gray-400 dark:text-gray-500`}',
        'function l(e){return e.isIoi&&e.isSolved?`${n(`team_statistics.status.accepted`)} (${e.bestScore})`:e.isPartial?`${e.bestScore}`:e.isSolved?n(`team_statistics.status.accepted`):e.isPending?e.isIoi&&e.bestScore!==null?`${e.bestScore} + ?${e.pendingCount}`:n(`team_statistics.status.pending`):e.isWrongAnswer?e.isIoi?`0`:n(`team_statistics.status.wrong_answer`):n(`team_statistics.status.not_submitted`)}function u(e){return e.isSolved?`text-green-600 dark:text-green-400`:e.isPartial?`text-yellow-600 dark:text-yellow-400`:e.isPending?`text-amber-600 dark:text-amber-400`:e.isWrongAnswer?`text-red-600 dark:text-red-400`:`text-gray-400 dark:text-gray-500`}',
    );

    // 8. SubmissionsTable: show score next to status in IOI mode
    code = replaceExact(
        code,
        'SubmissionsTable IOI score display',
        'L(O(Be)[e.status]),3)',
        'L(O(Be)[e.status]+(O(c).contest.isIoi&&typeof e.score==`number`?` (${e.score})`:``)),3)',
    );

    // 9. GeneralExcelConverter: IOI Score, optional Penalty, placeText, cell text
    code = replaceExact(
        code,
        'Excel converter IOI columns and cells',
        'n.push(`Team`,`Solved`,`Penalty`,...e.contest.problems.map(e=>e.label),`Dirt`),r&&n.push(`Medal`),i&&n.push(`Member1`,`Member2`,`Member3`),a&&n.push(`Coaches`),n.push(`Unofficial`),n.push(`Girl`),n.push(`ICPC ID`),t.push(n)}for(let o of e.teams){let e=[];e.push(o.rank.toString()),o.organization&&(o.isFirstRankOfOrganization?e.push(o.organization.rank.toString()):e.push(``),e.push(o.organization.name.getOrDefault(this.lang))),e.push(o.name.getOrDefault(this.lang),o.solvedProblemNum.toString(),o.penaltyToMinute.toString());for(let r of o.problemStatistics)r.isUnSubmitted&&e.push(`-`),r.isSolved&&(e.push(`+${r.totalCount}(${r.solvedTimestampToMinute})`),r.isFirstSolved&&n.push({row:t.length,col:e.length-1,type:`firstSolved`})),r.isWrongAnswer&&e.push(`-${r.failedCount}`),r.isPending&&e.push(`? ${r.failedCount} + ${r.pendingCount}`);',
        'n.push(`Team`,e.contest.isIoi?`Score`:`Solved`,...(!e.contest.isIoi||e.contest.isIoiPenalty?[`Penalty`]:[]),...e.contest.problems.map(e=>e.label),`Dirt`),r&&n.push(`Medal`),i&&n.push(`Member1`,`Member2`,`Member3`),a&&n.push(`Coaches`),n.push(`Unofficial`),n.push(`Girl`),n.push(`ICPC ID`),t.push(n)}for(let o of e.teams){let s=[];s.push(o.placeText),o.organization&&(o.isFirstRankOfOrganization?s.push(o.organization.rank.toString()):s.push(``),s.push(o.organization.name.getOrDefault(this.lang))),s.push(o.name.getOrDefault(this.lang),o.scoreText,...(!e.contest.isIoi||e.contest.isIoiPenalty?[o.penaltyToMinute.toString()]:[]));for(let r of o.problemStatistics)e.contest.isIoi?(r.isUnSubmitted?s.push(`-`):r.isSolved?(s.push(`${r.bestScore}`),r.isFirstSolved&&n.push({row:t.length,col:s.length-1,type:`firstSolved`})):r.isPending?s.push(r.bestScore!==null?`${r.bestScore} + ?${r.pendingCount}`:`? ${r.pendingCount}`):s.push(`${r.bestScore??0}`)):(r.isUnSubmitted&&s.push(`-`),r.isSolved&&(s.push(`+${r.totalCount}(${r.solvedTimestampToMinute})`),r.isFirstSolved&&n.push({row:t.length,col:s.length-1,type:`firstSolved`})),r.isWrongAnswer&&s.push(`-${r.failedCount}`),r.isPending&&s.push(`? ${r.failedCount} + ${r.pendingCount}`));let e=s;',
    );

    // 10. StandingsImage export helpers & palettes
    code = replaceExact(
        code,
        'StandingsImage light partial palette',
        'correct:{background:`#e1ffb5`,text:`#237804`},incorrect:{background:`#ffd0d0`,text:`#a8071a`}',
        'correct:{background:`#e1ffb5`,text:`#237804`},partial:{background:`#ffeeaa`,text:`#874d00`},incorrect:{background:`#ffd0d0`,text:`#a8071a`}',
    );
    code = replaceExact(
        code,
        'StandingsImage dark partial palette',
        'correct:{background:`#2d6b1d`,text:',
        'partial:{background:`#5c5a2d`,text:`#fef08a`},correct:{background:`#2d6b1d`,text:',
    );
    code = replaceExact(
        code,
        'StandingsImage cell helpers IOI support',
        'function _C(e,t,n,r={}){if(r.isRankField){let e=gC(t);if(e)return e}if(r.giantsType!==void 0)switch(r.giantsType){case Ke.BLUE:return`bg-blue-400`;case Ke.RED:return`bg-red-400`}return r.isFilter?`filter-team`:`stand${(e.rankStatistics.getTeamSolvedNumIndex(t.solvedProblemNum)-1)%2}${n%2}`}function vC(e){return e.isSolved?`+`:e.isWrongAnswer?`-`:e.isPending?`? ${e.pendingCount}`:``}function yC(e,t){let n=``;return e.isUnSubmitted||(n+=`${e.failedCount+Number(e.isSolved)}`),(e.isSolved&&t.correct||e.isPending&&t.pending||e.isWrongAnswer&&t.incorrect)&&(n+=`/${Math.floor(e.lastSubmitTimestamp/60)}`),n}function bC(e){return e.isFirstSolved?`first-solve`:e.isSolved?`correct`:e.isWrongAnswer?`incorrect`:e.isPending?`pending`:`unattempted`}',
        'function _C(e,t,n,r={}){if(r.isRankField){let e=gC(t);if(e)return e}if(r.giantsType!==void 0)switch(r.giantsType){case Ke.BLUE:return`bg-blue-400`;case Ke.RED:return`bg-red-400`}return r.isFilter?`filter-team`:`stand${(e.rankStatistics.getTeamBandIndex(t)-1)%2}${n%2}`}function vC(e){return e.isIoi?e.isSolved?`${e.bestScore}`:e.isPending?e.bestScore!==null?`${e.bestScore} + ?${e.pendingCount}`:`? ${e.pendingCount}`:e.bestScore!==null?`${e.bestScore}`:``:e.isSolved?`+`:e.isWrongAnswer?`-`:e.isPending?`? ${e.pendingCount}`:``}function yC(e,t,r){if(r?.isIoi){if(e.isUnSubmitted)return``;let t=e.isPending?e.judgedCount+e.pendingCount:e.judgedCount;if(t===0)return``;if(!r.isIoiPenalty)return`${t}`;let n=e.isPending?e.lastSubmitTimestamp:e.latestValidTimestamp;return`${t}/${Math.floor(n/60)}`}let n=``;return e.isUnSubmitted||(n+=`${e.failedCount+Number(e.isSolved)}`),(e.isSolved&&t.correct||e.isPending&&t.pending||e.isWrongAnswer&&t.incorrect)&&(n+=`/${Math.floor(e.lastSubmitTimestamp/60)}`),n}function bC(e){return e.isFirstSolved?`first-solve`:e.isSolved?`correct`:e.isPartial?`partial`:e.isWrongAnswer?`incorrect`:e.isPending?`pending`:`unattempted`}',
    );
    code = replaceExact(
        code,
        'StandingsImage columns & row values',
        'c=[{key:`place`,width:60,align:`middle`},{key:`team`,width:o?460:240,align:`start`},{key:`solved`,width:70,align:`middle`},{key:`penalty`,width:84,align:`middle`},...s.map((e,t)=>({key:`problem-${t}`,width:56,align:`middle`}))',
        'c=[{key:`place`,width:60,align:`middle`},{key:`team`,width:o?460:240,align:`start`},{key:`solved`,width:70,align:`middle`},...(!e.contest.isIoi||e.contest.isIoiPenalty?[{key:`penalty`,width:84,align:`middle`}]:[]),...s.map((e,t)=>({key:`problem-${t}`,width:56,align:`middle`}))',
    );
    code = replaceExact(
        code,
        'StandingsImage placeText',
        'k.push(GT(String(a.rank),h+g/2,u,',
        'k.push(GT(a.placeText,h+g/2,u,',
    );
    code = replaceExact(
        code,
        'StandingsImage scoreText & conditional penalty',
        'let O=C.get(`solved`),A=c.find(e=>e.key===`solved`)?.width??70;k.push(GT(String(a.solvedProblemNum),O+A/2,u,{size:15,weight:700,fill:n.text,anchor:`middle`,family:ST}));let j=C.get(`penalty`),M=c.find(e=>e.key===`penalty`)?.width??84;k.push(GT(String(a.penaltyToMinute),j+M/2,u,{size:14,weight:600,fill:n.text,anchor:`middle`,family:ST}));',
        'let O=C.get(`solved`),A=c.find(e=>e.key===`solved`)?.width??70;k.push(GT(a.scoreText,O+A/2,u,{size:15,weight:700,fill:n.text,anchor:`middle`,family:ST}));let j=C.get(`penalty`),M=c.find(e=>e.key===`penalty`)?.width??84;j!==void 0&&k.push(GT(String(a.penaltyToMinute),j+M/2,u,{size:14,weight:600,fill:n.text,anchor:`middle`,family:ST}));',
    );
    code = replaceExact(
        code,
        'StandingsImage yC contest argument',
        'm=yC(r,e.contest.statusTimeDisplay)',
        'm=yC(r,e.contest.statusTimeDisplay,e.contest)',
    );
    code = replaceExact(
        code,
        'StandingsImageModal solved label for IOI',
        'solved:i(`utility.image_solved`)',
        'solved:O(d).contest.isIoi?(O(s)===`zh-CN`?`总分`:`Score`):i(`utility.image_solved`)',
    );

    fs.writeFileSync(filePath, code, 'utf8');
}

function patchBoardCss(filePath: string) {
    const css = fs.readFileSync(filePath, 'utf8');
    const marker = '/* xcpcio-ioi-partial */';
    if (css.includes(marker)) return;
    const extra = `\n${marker}\ntd.partial[data-v-68dd357b],table.standings td.partial{background-color:#ffeeaa;border-width:0;border-color:#000;margin:1px;font-size:12px;font-weight:700;white-space:nowrap;padding-left:4px!important;padding-right:4px!important}\n.dark td.partial[data-v-68dd357b],.dark table.standings td.partial{color:#e0e0e0;background-color:#5c5a2d}\ntd.pending[data-v-68dd357b],table.standings td.pending{white-space:nowrap;padding-left:4px!important;padding-right:4px!important}\n`;
    fs.writeFileSync(filePath, css + extra, 'utf8');
}

function patchLocale(filePath: string) {
    let code = fs.readFileSync(filePath, 'utf8');
    code = replaceExact(
        code,
        `Locale standings.score in ${path.basename(filePath)}`,
        'solved:{t:0,b:{t:2,i:[{t:3}],s:`Solved`}},penalty:{t:0,b:{t:2,i:[{t:3}],s:`Penalty`}}',
        'score:{t:0,b:{t:2,i:[{t:3}],s:`Score`}},solved:{t:0,b:{t:2,i:[{t:3}],s:`Solved`}},penalty:{t:0,b:{t:2,i:[{t:3}],s:`Penalty`}}',
    );
    fs.writeFileSync(filePath, code, 'utf8');
}

export function patchBoardAssets(assetsDir: string) {
    patchTheInput(findAsset(assetsDir, /^TheInput-.*\.js$/));
    patchRank(findAsset(assetsDir, /^rank-.*\.js$/));
    patchBoard(findAsset(assetsDir, /^Board-.*\.js$/));
    patchBoardCss(findAsset(assetsDir, /^Board-.*\.css$/));
    patchLocale(findAsset(assetsDir, /^zh-CN-.*\.js$/));
    patchLocale(findAsset(assetsDir, /^en-.*\.js$/));
}
