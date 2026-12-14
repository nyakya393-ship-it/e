import { normalizeSearchText } from '../ui/toast.js';

export function resolveBattleModeLabel(b) {
  const mode = b?.vsMode?.mode || '';
  const rule = b?.vsRule?.rule || '';

  if (rule === 'TRI_COLOR') {
    return 'フェスマッチ（トリカラバトル）';
  }

  switch (mode) {
    case 'REGULAR':
      return 'レギュラーマッチ';
    case 'BANKARA': {
      const bm = b?.bankaraMatch?.mode;
      if (bm === 'OPEN') return 'バンカラマッチ（オープン）';
      if (bm === 'CHALLENGE') return 'バンカラマッチ（チャレンジ）';
      return 'バンカラマッチ';
    }
    case 'LEAGUE':
      return 'イベントマッチ';
    case 'X_MATCH':
      return 'Xマッチ';
    case 'FEST': {
      const fm = b?.festMatch?.mode || '';
      if (fm === 'OPEN') return 'フェスマッチ（オープン）';
      if (fm === 'CHALLENGE') return 'フェスマッチ（チャレンジ）';
      return 'フェスマッチ';
    }
    case 'PRIVATE':
      return 'プライベートマッチ';
    default:
      return mode || '不明なモード';
  }
}

export function resolveSalmonKindLabel(c) {
  const rule = c?.rule || '';
  switch (rule) {
    case 'REGULAR':
      return '通常バイト';
    case 'BIG_RUN':
      return 'ビッグラン';
    case 'TEAM_CONTEST':
      return 'バイトチームコンテスト';
    default:
      return rule || '不明なバイト';
  }
}

function collectStringsFromJson(obj, out = [], depth = 0) {
  if (depth > 14 || out.length > 400 || obj === null || obj === undefined) return out;
  if (typeof obj === 'string') {
    if (!obj.startsWith('http://') && !obj.startsWith('https://') && obj.length <= 120) {
      out.push(obj);
    }
    return out;
  }
  if (typeof obj === 'number' || typeof obj === 'boolean') {
    out.push(String(obj));
    return out;
  }
  if (Array.isArray(obj)) {
    for (let i = 0; i < obj.length; i++) collectStringsFromJson(obj[i], out, depth + 1);
    return out;
  }
  if (typeof obj === 'object') {
    for (const k of Object.keys(obj)) {
      if (k === 'id' || k === '__typename' || k === '__isPlayer' || k === '__isGear') continue;
      collectStringsFromJson(obj[k], out, depth + 1);
    }
  }
  return out;
}

export function formatInkColor(c) {
  if (!c || typeof c.r !== 'number') return '#603aff';
  const r = Math.round(Math.max(0, Math.min(1, c.r)) * 255);
  const g = Math.round(Math.max(0, Math.min(1, c.g)) * 255);
  const b = Math.round(Math.max(0, Math.min(1, c.b)) * 255);
  return `rgb(${r}, ${g}, ${b})`;
}

export function getReadableTextColor(c) {
  if (!c || typeof c.r !== 'number') return '#ffffff';
  const r = c.r * 255;
  const g = c.g * 255;
  const b = c.b * 255;
  const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return lum > 0.62 ? '#111420' : '#ffffff';
}

export function parseBattleRecord(b, hash, meta) {
  const modeLabel = resolveBattleModeLabel(b);
  const eventName = b?.leagueMatch?.leagueMatchEvent?.name || '';
  const ruleName = b?.vsRule?.name || '';
  const ruleCode = b?.vsRule?.rule || '';
  const stageName = b?.vsStage?.name || '';
  const judgement = b?.judgement || '';
  const playedTime = b?.playedTime || '';

  const myTeam = b?.myTeam || {};
  const otherTeams = Array.isArray(b?.otherTeams) ? b.otherTeams : [];
  const allPlayers = [
    ...(Array.isArray(myTeam.players) ? myTeam.players : []),
    ...otherTeams.flatMap((t) => (Array.isArray(t.players) ? t.players : []))
  ];

  const selfPlayer = (Array.isArray(myTeam.players) ? myTeam.players.find((p) => p.isMyself) : null) || b?.player || null;
  const playerNames = allPlayers.map((p) => p?.name).filter(Boolean);
  const weapons = allPlayers.map((p) => p?.weapon?.name).filter(Boolean);

  const searchTokens = collectStringsFromJson(b);
  if (playedTime) searchTokens.push(playedTime.slice(0, 10));

  return {
    hash,
    kind: 'battle',
    playedTime,
    modeLabel,
    eventName,
    ruleName,
    ruleCode,
    stageName,
    judgement,
    selfWeapon: selfPlayer?.weapon?.name || '',
    playerNames,
    weapons: Array.from(new Set(weapons)),
    searchText: normalizeSearchText(searchTokens.join(' ')),
    filename: meta.filename,
    relativePath: meta.relativePath,
    batchId: meta.batchId,
    importedAt: meta.importedAt,
    raw: b
  };
}

export function parseSalmonRecord(c, hash, meta) {
  const kindLabel = resolveSalmonKindLabel(c);
  const stageName = c?.coopStage?.name || '';
  const playedTime = c?.playedTime || '';
  const isClear = c?.resultWave === 0;
  const resultLabel = isClear ? 'クリア' : '失敗';
  const gradeName = c?.afterGrade?.name || '';
  const gradePoint = typeof c?.afterGradePoint === 'number' ? c.afterGradePoint : null;
  const dangerPercent = typeof c?.dangerRate === 'number' ? Math.round(c.dangerRate * 100) : null;

  const members = [c?.myResult, ...(Array.isArray(c?.memberResults) ? c.memberResults : [])].filter(Boolean);
  let totalGolden = 0;
  let totalRed = 0;
  for (const m of members) {
    totalGolden += Number(m.goldenDeliverCount || 0);
    totalRed += Number(m.deliverCount || 0);
  }

  // Boss (Okashira) info
  let okashiraName = '';
  let okashiraSuccess = null;
  if (c?.bossResult && c.bossResult.boss?.name && typeof c.bossResult.hasDefeatBoss === 'boolean') {
    okashiraName = c.bossResult.boss.name;
    okashiraSuccess = c.bossResult.hasDefeatBoss;
  } else if (Array.isArray(c?.bossResults) && c.bossResults.length > 0) {
    const first = c.bossResults[0];
    if (first?.boss?.name && typeof first.hasDefeatBoss === 'boolean') {
      okashiraName = first.boss.name;
      okashiraSuccess = c.bossResults.every((br) => br.hasDefeatBoss === true);
    }
  }

  const playerNames = members.map((m) => m?.player?.name).filter(Boolean);
  const searchTokens = collectStringsFromJson(c);
  if (playedTime) searchTokens.push(playedTime.slice(0, 10));

  return {
    hash,
    kind: 'salmon',
    playedTime,
    kindLabel,
    ruleCode: c?.rule || '',
    stageName,
    isClear,
    resultLabel,
    gradeName,
    gradePoint,
    dangerPercent,
    totalGolden,
    totalRed,
    okashiraName,
    okashiraSuccess,
    playerNames,
    searchText: normalizeSearchText(searchTokens.join(' ')),
    filename: meta.filename,
    relativePath: meta.relativePath,
    batchId: meta.batchId,
    importedAt: meta.importedAt,
    raw: c
  };
}

export function classifyAndParseJson(parsedObj, hash, meta) {
  if (parsedObj && typeof parsedObj === 'object') {
    if (parsedObj.vsHistoryDetail && typeof parsedObj.vsHistoryDetail === 'object') {
      return {
        category: 'battle',
        record: parseBattleRecord(parsedObj.vsHistoryDetail, hash, meta)
      };
    }
    if (parsedObj.coopHistoryDetail && typeof parsedObj.coopHistoryDetail === 'object') {
      return {
        category: 'salmon',
        record: parseSalmonRecord(parsedObj.coopHistoryDetail, hash, meta)
      };
    }
  }
  return {
    category: 'unrecognized',
    record: {
      hash,
      kind: 'unrecognized',
      filename: meta.filename,
      relativePath: meta.relativePath,
      batchId: meta.batchId,
      importedAt: meta.importedAt,
      raw: parsedObj
    }
  };
}
