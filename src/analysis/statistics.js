export function filterByPeriod(records, period, dateFrom, dateTo) {
  if (!records || !records.length) return [];
  if (period === 'all') return records;

  const now = Date.now();
  const dayMs = 24 * 60 * 60 * 1000;

  return records.filter((rec) => {
    if (!rec.playedTime) return false;
    const t = new Date(rec.playedTime).getTime();
    if (Number.isNaN(t)) return false;
    if (period === '7d') return now - t <= 7 * dayMs;
    if (period === '30d') return now - t <= 30 * dayMs;
    if (period === 'custom') {
      const d = rec.playedTime.slice(0, 10);
      if (dateFrom && d < dateFrom) return false;
      if (dateTo && d > dateTo) return false;
      return true;
    }
    return true;
  });
}

export function computeBattleStats(battles) {
  if (!battles.length) return null;

  let decided = 0;
  let wins = 0;
  let killSum = 0;
  let deathSum = 0;
  let spSum = 0;
  let paintSum = 0;
  let statCount = 0;
  let paintCount = 0;

  const byRule = new Map();
  const byStage = new Map();
  const byWeapon = new Map();
  const byColor = new Map();
  const byAward = new Map();

  const incGroup = (map, key, isWin, isDecided, k, d, sp, p) => {
    if (!key) return;
    if (!map.has(key)) {
      map.set(key, { name: key, count: 0, decided: 0, wins: 0, kills: 0, deaths: 0, specials: 0, paints: 0, statCount: 0 });
    }
    const g = map.get(key);
    g.count++;
    if (isDecided) {
      g.decided++;
      if (isWin) g.wins++;
    }
    if (k !== null && d !== null) {
      g.kills += k;
      g.deaths += d;
      g.specials += (sp || 0);
      g.paints += (p || 0);
      g.statCount++;
    }
  };

  for (const rec of battles) {
    const b = rec.raw;
    const j = b?.judgement;
    const isDecided = j === 'WIN' || j === 'LOSE' || j === 'EXEMPTED_LOSE';
    const isWin = j === 'WIN';
    if (isDecided) {
      decided++;
      if (isWin) wins++;
    }

    const players = Array.isArray(b?.myTeam?.players) ? b.myTeam.players : [];
    const self = players.find((p) => p?.isMyself) || b?.player || null;
    const r = self?.result;
    const k = typeof r?.kill === 'number' ? r.kill : null;
    const d = typeof r?.death === 'number' ? r.death : null;
    const sp = typeof r?.special === 'number' ? r.special : null;
    const paint = typeof self?.paint === 'number' ? self.paint : null;

    if (k !== null && d !== null) {
      killSum += k;
      deathSum += d;
      spSum += (sp || 0);
      statCount++;
    }
    if (paint !== null) {
      paintSum += paint;
      paintCount++;
    }

    incGroup(byRule, rec.ruleName, isWin, isDecided, k, d, sp, paint);
    incGroup(byStage, rec.stageName, isWin, isDecided, k, d, sp, paint);
    incGroup(byWeapon, rec.selfWeapon, isWin, isDecided, k, d, sp, paint);

    const mc = b?.myTeam?.color;
    if (mc && typeof mc.r === 'number') {
      const hex = '#' + [mc.r, mc.g, mc.b].map((v) => Math.round(Math.max(0, Math.min(1, v)) * 255).toString(16).padStart(2, '0')).join('').toUpperCase();
      incGroup(byColor, hex, isWin, isDecided, k, d, sp, paint);
    }

    if (Array.isArray(b?.awards)) {
      for (const aw of b.awards) {
        if (!aw?.name) continue;
        byAward.set(aw.name, (byAward.get(aw.name) || 0) + 1);
      }
    }
  }

  return {
    total: battles.length,
    decided,
    wins,
    winRate: decided > 0 ? (wins / decided) * 100 : null,
    avgKill: statCount > 0 ? killSum / statCount : null,
    avgDeath: statCount > 0 ? deathSum / statCount : null,
    avgSpecial: statCount > 0 ? spSum / statCount : null,
    avgPaint: paintCount > 0 ? paintSum / paintCount : null,
    kd: deathSum > 0 ? killSum / deathSum : null,
    spd: deathSum > 0 ? spSum / deathSum : null,
    paintPerD: deathSum > 0 && paintCount > 0 ? paintSum / deathSum : null,
    byRule: Array.from(byRule.values()),
    byStage: Array.from(byStage.values()),
    byWeapon: Array.from(byWeapon.values()),
    byColor: Array.from(byColor.values()),
    byAward: Array.from(byAward.entries()).map(([name, count]) => ({ name, count }))
  };
}

export function computeSalmonStats(runs) {
  if (!runs.length) return null;

  let clearCount = 0;
  let goldenSum = 0;
  let redSum = 0;
  let rescueSum = 0;
  let deathSum = 0;
  let rescueCountN = 0;

  const byStage = new Map();
  const byDanger = new Map();
  const byOkashira = new Map();
  const byBoss = new Map();

  for (const rec of runs) {
    const c = rec.raw;
    if (rec.isClear) clearCount++;
    goldenSum += rec.totalGolden;
    redSum += rec.totalRed;

    const members = [c?.myResult, ...(Array.isArray(c?.memberResults) ? c.memberResults : [])].filter(Boolean);
    for (const m of members) {
      rescueSum += Number(m.rescueCount || 0);
      deathSum += Number(m.rescuedCount || 0);
    }
    if (members.length) rescueCountN += members.length;

    // Stage
    if (rec.stageName) {
      if (!byStage.has(rec.stageName)) byStage.set(rec.stageName, { name: rec.stageName, count: 0, wins: 0, decided: 0, golden: 0 });
      const g = byStage.get(rec.stageName);
      g.count++;
      g.decided++;
      if (rec.isClear) g.wins++;
      g.golden += rec.totalGolden;
    }

    // Danger bucket
    if (rec.dangerPercent !== null) {
      const bucket = `${Math.floor(rec.dangerPercent / 50) * 50}%〜`;
      if (!byDanger.has(bucket)) byDanger.set(bucket, { name: bucket, count: 0, wins: 0, decided: 0, golden: 0 });
      const g = byDanger.get(bucket);
      g.count++;
      g.decided++;
      if (rec.isClear) g.wins++;
      g.golden += rec.totalGolden;
    }

    // Okashira
    if (rec.okashiraName && rec.okashiraSuccess !== null) {
      if (!byOkashira.has(rec.okashiraName)) byOkashira.set(rec.okashiraName, { name: rec.okashiraName, count: 0, wins: 0, decided: 0 });
      const g = byOkashira.get(rec.okashiraName);
      g.count++;
      g.decided++;
      if (rec.okashiraSuccess) g.wins++;
    }

    // Boss enemies
    if (Array.isArray(c?.enemyResults)) {
      for (const er of c.enemyResults) {
        const name = er?.enemy?.name;
        const cnt = Number(er?.teamDefeatCount || 0);
        if (!name || cnt <= 0 || ['シャケ', 'コジャケ', 'ドスコイ', 'タマヒロイ'].includes(name)) continue;
        if (!byBoss.has(name)) byBoss.set(name, { name, count: 0, totalDefeat: 0 });
        const b = byBoss.get(name);
        b.count++;
        b.totalDefeat += cnt;
      }
    }
  }

  return {
    total: runs.length,
    clearCount,
    clearRate: (clearCount / runs.length) * 100,
    avgGolden: goldenSum / runs.length,
    avgRed: redSum / runs.length,
    avgRescue: rescueCountN > 0 ? rescueSum / runs.length : null,
    avgDeath: rescueCountN > 0 ? deathSum / runs.length : null,
    byStage: Array.from(byStage.values()),
    byDanger: Array.from(byDanger.values()),
    byOkashira: Array.from(byOkashira.values()),
    byBoss: Array.from(byBoss.values())
  };
}
