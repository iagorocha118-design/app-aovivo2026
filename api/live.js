function stateIsLive(state, detail) {
  const s = String(state || '').toLowerCase();
  const d = String(detail || '').toLowerCase();
  if (['in', 'live', 'halftime'].includes(s)) return true;
  if (d.includes('ht')) return true;
  if (d.includes("'")) return true;
  if (d.includes('1st') || d.includes('2nd')) return true;
  return false;
}

function normalizeEspnEvents(events) {
  return events.map((e) => {
    const comp = e?.competitions?.[0];
    const competitors = comp?.competitors || [];
    const home = competitors.find(c => c.homeAway === 'home') || competitors[0] || {};
    const away = competitors.find(c => c.homeAway === 'away') || competitors[1] || {};
    const statusType = e?.status?.type?.state || comp?.status?.type?.state || '';
    const shortDetail = e?.status?.type?.shortDetail || comp?.status?.type?.shortDetail || e?.status?.displayClock || '';
    const rawClock = e?.status?.displayClock || comp?.status?.displayClock || '0';
    const minute = parseInt(String(rawClock).replace(/[^\d]/g, ''), 10) || 0;

    return {
      league: e?.league?.name || comp?.league?.name || 'Liga',
      home: home?.team?.displayName || home?.team?.name || 'Casa',
      away: away?.team?.displayName || away?.team?.name || 'Fora',
      score: `${home?.score ?? 0}-${away?.score ?? 0}`,
      minute: minute || (String(shortDetail).includes('HT') ? 45 : 0),
      statusType,
      shortDetail
    };
  }).filter(g => g.home && g.away);
}

function teamPower(name) {
  const n = String(name || '').toLowerCase();
  let score = 1;
  const strong = ['manchester city','liverpool','barcelona','real madrid','inter','milan','bayern','dortmund','psg','flamengo','palmeiras','arsenal','chelsea'];
  const medium = ['napoli','juventus','roma','atletico','benfica','porto','tottenham','newcastle'];
  if (strong.some(x => n.includes(x))) score = 5;
  else if (medium.some(x => n.includes(x))) score = 3;
  else score = 2;
  return score;
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 's-maxage=20, stale-while-revalidate=40');
  try {
    const espnRes = await fetch('https://site.api.espn.com/apis/v2/sports/soccer/all/scoreboard');
    if (!espnRes.ok) throw new Error('ESPN indisponível');
    const espnData = await espnRes.json();
    const normalized = normalizeEspnEvents(Array.isArray(espnData?.events) ? espnData.events : []);

    const liveGames = normalized
      .filter(g => stateIsLive(g.statusType, g.shortDetail))
      .map(g => ({
        league: g.league,
        home: g.home,
        away: g.away,
        score: g.score,
        minute: g.minute,
        homeStrength: teamPower(g.home),
        awayStrength: teamPower(g.away)
      }));

    return res.status(200).json({
      source: 'Ao vivo ESPN',
      modeColor: liveGames.length ? 'green' : 'yellow',
      notice: liveGames.length
        ? 'Leitura ao vivo real carregada.'
        : 'Nenhum jogo ao vivo foi encontrado agora na fonte pública. O painel não exibiu jogos antigos.',
      games: liveGames
    });
  } catch {
    return res.status(200).json({
      source: 'Ao vivo indisponível',
      modeColor: 'red',
      notice: 'A fonte pública falhou agora. Mantive o painel sem jogos fake para preservar a leitura ao vivo real.',
      games: []
    });
  }
}
