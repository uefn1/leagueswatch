const app = document.getElementById('app');
const search = document.getElementById('search');
const majorOnly = document.getElementById('majorOnly');
const tierFilter = document.getElementById('tierFilter');
const accessFilter = document.getElementById('accessFilter');
const tabsEl = document.querySelector('.tabs');

let data = [];
let gender = 'men'; // 'men' | 'women'
let loading = true;

async function fetchJson(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(url + ' ' + res.status);
  return res.json();
}

function isMajor(l) {
  if (typeof l.major === 'boolean') return l.major;
  if (l.gTier != null) return Number(l.gTier) === 1;
  return false;
}

/**
 * 視聴エントリは次のいずれかを満たすものだけを収録する前提:
 * - ライブ配信があり、アーカイブもある (mode: live | both)
 * - フルマッチ映像がある (mode: fullMatch | both)
 * ハイライトのみは対象外。視聴元の国・地域は想定しない。
 * 地域制限がある場合のみ geo を付ける。
 */
function normalizeMode(v) {
  const s = String(v || '').toLowerCase().replace(/[_\s-]+/g, '');
  if (s === 'live' || s === 'ライブ' || s === 'livestream') return 'live';
  if (s === 'fullmatch' || s === 'full' || s === 'vod' || s === 'フルマッチ') return 'fullMatch';
  if (s === 'both' || s === 'all' || s === 'ライブアーカイブ') return 'both';
  // 旧データ互換: mode 無しでも access があれば both 扱い（後でデータ側を更新）
  return 'both';
}

function normalizeAccess(v) {
  const s = String(v || '').toLowerCase();
  if (s === 'free' || s === '無料') return 'free';
  if (s === 'mixed' || s === '一部無料' || s === 'hybrid') return 'mixed';
  return 'paid';
}

function normalizeWatch(list) {
  if (!Array.isArray(list)) return [];
  return list
    .filter(w => w && (w.name || w.platform))
    .map(w => {
      const mode = normalizeMode(w.mode);
      // live / fullMatch / both のみ許可（ハイライトのみ等は除外）
      if (mode !== 'live' && mode !== 'fullMatch' && mode !== 'both') return null;
      return {
        name: String(w.name || w.platform || '').trim(),
        access: normalizeAccess(w.access || w.type),
        mode,
        geo: w.geo != null && String(w.geo).trim() ? String(w.geo).trim() : '',
        note: w.note ? String(w.note).trim() : '',
        url: w.url ? String(w.url).trim() : ''
      };
    })
    .filter(w => w && w.name);
}

function normalizeLeaf(c, teamMap) {
  const hasG = c.gTier != null && c.gTier !== '' && !Number.isNaN(Number(c.gTier));
  const leaf = {
    name: c.name,
    teams: c.teams,
    major: false,
    teamList: (teamMap && teamMap[c.name]) || [],
    gTier: hasG ? Number(c.gTier) : null,
    nTier: !hasG,
    watch: normalizeWatch(c.watch)
  };
  leaf.major = isMajor({ ...c, gTier: leaf.gTier });
  return leaf;
}

function badgeInfo(l) {
  if (l.nTier || l.gTier == null) return { text: 'N Tier', cls: 'nt' };
  const n = Number(l.gTier);
  if (n === 1) return { text: 'G Tier 1', cls: 'g1' };
  if (n === 2) return { text: 'G Tier 2', cls: 'g2' };
  if (n === 3) return { text: 'G Tier 3', cls: 'g3' };
  return { text: 'G Tier ' + n, cls: 'g4' };
}

function matchTierFilter(l, tf) {
  if (!tf) return true;
  if (tf === 'n') return !!l.nTier || l.gTier == null;
  if (tf === 'g4+') return !l.nTier && l.gTier != null && Number(l.gTier) >= 4;
  if (tf.startsWith('g')) {
    const n = Number(tf.slice(1));
    return !l.nTier && l.gTier != null && Number(l.gTier) === n;
  }
  return true;
}

function matchAccessFilter(l, af) {
  if (!af) return true;
  const watches = l.watch || [];
  if (!watches.length) return af === 'unknown';
  if (af === 'free') return watches.some(w => w.access === 'free');
  if (af === 'paid') return watches.some(w => w.access === 'paid');
  if (af === 'mixed') return watches.some(w => w.access === 'mixed');
  if (af === 'has') return watches.length > 0;
  if (af === 'live') return watches.some(w => w.mode === 'live' || w.mode === 'both');
  if (af === 'fullMatch') return watches.some(w => w.mode === 'fullMatch' || w.mode === 'both');
  if (af === 'geo') return watches.some(w => !!w.geo);
  return true;
}

function normalizeEntries(raw, teamMap) {
  return (raw || []).map(item => {
    if (item && item.group && Array.isArray(item.children)) {
      return {
        group: true,
        name: item.name,
        children: item.children.map(c => normalizeLeaf(c, teamMap))
      };
    }
    return { group: false, ...normalizeLeaf(item || { name: '?' }, teamMap) };
  });
}

function isWomenGroupName(name) {
  if (!name) return false;
  return /女子|women|woman|female|féminin|femenin|femminile|damen|vrouw|femenina|féminine/i.test(String(name));
}

function splitByGender(rawLeagues, womenRaw, teamMap) {
  const menSrc = [];
  const womenSrc = Array.isArray(womenRaw) ? womenRaw.slice() : [];

  for (const item of rawLeagues || []) {
    if (!item) continue;
    if (isWomenGroupName(item.name)) womenSrc.push(item);
    else menSrc.push(item);
  }

  return {
    men: normalizeEntries(menSrc, teamMap),
    women: normalizeEntries(womenSrc, teamMap)
  };
}

function flattenLeaves(entries) {
  const out = [];
  for (const e of entries || []) {
    if (e.group) out.push(...(e.children || []));
    else out.push(e);
  }
  return out;
}

function entryMatches(e, q, onlyMajor, tf, af) {
  if (e.group) {
    const kids = (e.children || []).filter(l => leafMatches(l, q, onlyMajor, tf, af));
    return kids.length ? { ...e, children: kids } : null;
  }
  return leafMatches(e, q, onlyMajor, tf, af) ? e : null;
}

function leafMatches(l, q, onlyMajor, tf, af) {
  if (onlyMajor && !l.major) return false;
  if (!matchTierFilter(l, tf)) return false;
  if (!matchAccessFilter(l, af)) return false;
  if (!q) return true;
  const name = (l.name || '').toLowerCase();
  if (name.includes(q)) return true;
  if ((l.teamList || []).some(t => String(t).toLowerCase().includes(q))) return true;
  return (l.watch || []).some(w =>
    String(w.name || '').toLowerCase().includes(q) ||
    String(w.note || '').toLowerCase().includes(q) ||
    String(w.geo || '').toLowerCase().includes(q)
  );
}

function setGender(next) {
  if (next !== 'men' && next !== 'women') return;
  gender = next;
  document.querySelectorAll('.tab').forEach(b => {
    const on = b.getAttribute('data-gender') === gender;
    b.classList.toggle('active', on);
    b.setAttribute('aria-selected', on ? 'true' : 'false');
  });
  document.body.classList.toggle('gender-women', gender === 'women');
  document.body.classList.toggle('gender-men', gender === 'men');
  render();
}

async function load() {
  loading = true;
  app.innerHTML = '<div class="empty">読み込み中…</div>';
  try {
    const idx = await fetchJson('countries/index.json');
    const results = await Promise.all(
      idx.map(async c => {
        try {
          const country = await fetchJson('countries/' + c.code + '.json');
          let teamData = { leagues: [] };
          try {
            teamData = await fetchJson('countries/' + c.code + '-teams.json');
          } catch (_) {}
          const teamMap = {};
          for (const l of teamData.leagues || []) teamMap[l.name] = l.teams || [];
          const split = splitByGender(country.leagues, country.womenLeagues, teamMap);
          return {
            code: c.code,
            country: country.country || c.ja || c.code,
            flag: country.flag || c.flag || '',
            entriesMen: split.men || [],
            entriesWomen: split.women || []
          };
        } catch (err) {
          console.warn('skip', c.code, err);
          return null;
        }
      })
    );
    data = results.filter(Boolean);
    loading = false;
    setGender(gender);
  } catch (e) {
    loading = false;
    console.error(e);
    app.innerHTML = '<div class="err">データの読み込みに失敗しました。<br>ローカルでは CORS の制限があります。GitHub Pages やローカルサーバーで開いてください。<br><small>' +
      String(e.message || e) + '</small></div>';
  }
}

function accessLabel(access) {
  if (access === 'free') return '無料';
  if (access === 'mixed') return '一部無料';
  return '有料';
}

function accessCls(access) {
  if (access === 'free') return 'access-free';
  if (access === 'mixed') return 'access-mixed';
  return 'access-paid';
}

function modeLabel(mode) {
  if (mode === 'live') return 'ライブ+アーカイブ';
  if (mode === 'fullMatch') return 'フルマッチ';
  return 'ライブ+フル';
}

function modeCls(mode) {
  if (mode === 'live') return 'mode-live';
  if (mode === 'fullMatch') return 'mode-full';
  return 'mode-both';
}

function watchHtml(list) {
  if (!list || !list.length) return '';
  const items = list.map(w => {
    const parts = [];
    parts.push('<span class="access-badge ' + accessCls(w.access) + '">' + accessLabel(w.access) + '</span>');
    parts.push('<span class="mode-badge ' + modeCls(w.mode) + '">' + modeLabel(w.mode) + '</span>');
    if (w.geo) {
      parts.push('<span class="geo-badge" title="地域制限">地域制限</span>');
    }
    const name = w.url
      ? '<a class="watch-link" href="' + escapeAttr(w.url) + '" target="_blank" rel="noopener noreferrer">' + escapeHtml(w.name) + '</a>'
      : '<span class="watch-name">' + escapeHtml(w.name) + '</span>';
    parts.push(name);
    if (w.geo) {
      parts.push('<span class="watch-geo">' + escapeHtml(w.geo) + '</span>');
    }
    if (w.note) {
      parts.push('<span class="watch-note">' + escapeHtml(w.note) + '</span>');
    }
    return '<span class="watch-item">' + parts.join('') + '</span>';
  }).join('');
  return '<div class="watch-row" title="ライブ（アーカイブあり）またはフルマッチがある配信">' +
    '<span class="watch-label">視聴</span>' +
    '<div class="watch-list">' + items + '</div>' +
  '</div>';
}

function leagueEl(l) {
  const el = document.createElement('div');
  el.className = 'league' + (l.major ? ' major-league' : '');
  const b = badgeInfo(l);
  const chips = (l.teamList || []).map(t => '<span class="chip">' + escapeHtml(t) + '</span>').join('');
  el.innerHTML =
    '<div class="league-top">' +
      '<span class="tier-badge ' + b.cls + '">' + b.text + '</span>' +
      (l.major ? '<span class="major-tag">主要</span>' : '') +
      '<span class="league-name">' + escapeHtml(l.name) + '</span>' +
      '<span class="league-teams">' + (l.teams != null ? l.teams + ' チーム' : '') + '</span>' +
    '</div>' +
    watchHtml(l.watch) +
    (chips ? '<div class="teams">' + chips + '</div>' : '');
  return el;
}

function escapeHtml(s) {
  return String(s == null ? '' : s)
    .replace(/&/g, '&')
    .replace(/</g, '<')
    .replace(/>/g, '>')
    .replace(/"/g, '"');
}

function escapeAttr(s) {
  return escapeHtml(s).replace(/'/g, '&#39;');
}

function groupEl(g, forceOpen) {
  const details = document.createElement('details');
  details.className = 'league-group';
  if (forceOpen) details.open = true;

  const majorN = (g.children || []).filter(c => c.major).length;
  const watchN = (g.children || []).filter(c => (c.watch || []).length).length;
  details.innerHTML =
    '<summary class="group-summary">' +
      '<span class="group-name">' + escapeHtml(g.name) + '</span>' +
      '<span class="group-meta">' + (g.children || []).length + ' リーグ' +
        (majorN ? ' · 主要 ' + majorN : '') +
        (watchN ? ' · 視聴 ' + watchN : '') + '</span>' +
      '<span class="chev">▶</span>' +
    '</summary><div class="group-body"></div>';
  const body = details.querySelector('.group-body');

  const sorted = [...(g.children || [])].sort((a, b) => {
    if (a.major !== b.major) return a.major ? -1 : 1;
    const ga = a.gTier == null ? 999 : Number(a.gTier);
    const gb = b.gTier == null ? 999 : Number(b.gTier);
    return ga - gb || String(a.name).localeCompare(String(b.name));
  });
  sorted.forEach(l => body.appendChild(leagueEl(l)));
  return details;
}

function render() {
  if (loading) {
    app.innerHTML = '<div class="empty">読み込み中…</div>';
    return;
  }

  const q = (search.value || '').trim().toLowerCase();
  const onlyMajor = !!(majorOnly && majorOnly.checked);
  const tf = tierFilter ? tierFilter.value : '';
  const af = accessFilter ? accessFilter.value : '';
  const forceOpen = !!(q || onlyMajor || tf || af);

  app.innerHTML = '';
  let shown = 0;

  for (const c of data) {
    const entries = gender === 'women'
      ? (c.entriesWomen || [])
      : (c.entriesMen || []);

    if (!entries.length) continue;

    const countryHit = q && String(c.country || '').toLowerCase().includes(q);
    const filtered = [];
    for (const e of entries) {
      const m = entryMatches(e, countryHit ? '' : q, onlyMajor, tf, af);
      if (m) filtered.push(m);
    }
    if (!filtered.length) continue;

    const allLeaves = flattenLeaves(entries);
    const majorCount = allLeaves.filter(l => l.major).length;
    const watchCount = allLeaves.filter(l => (l.watch || []).length).length;

    const div = document.createElement('div');
    div.className = 'country' + (forceOpen ? ' open' : '');
    div.innerHTML =
      '<div class="country-head">' +
        '<span class="flag">' + (c.flag || '') + '</span>' +
        '<h2>' + escapeHtml(c.country) + '</h2>' +
        '<span class="count">主要 ' + majorCount + ' / 全 ' + allLeaves.length +
          (watchCount ? ' · 視聴 ' + watchCount : '') + '</span>' +
        '<span class="chev">▶</span>' +
      '</div>' +
      '<div class="leagues"></div>';

    const box = div.querySelector('.leagues');
    for (const e of filtered) {
      if (e.group) box.appendChild(groupEl(e, forceOpen));
      else box.appendChild(leagueEl(e));
    }

    div.querySelector('.country-head').addEventListener('click', () => {
      div.classList.toggle('open');
    });
    app.appendChild(div);
    shown++;
  }

  if (!shown) {
    if (gender === 'women') {
      app.innerHTML =
        '<div class="empty">' +
          '<p>表示できる女子リーグがありません。</p>' +
          '<p class="hint">検索・フィルタを外すか、データがある国（日本・韓国・英・米・独・西・仏・伊など）を確認してください。</p>' +
        '</div>';
    } else {
      app.innerHTML = '<div class="empty">該当する国・リーグが見つかりません</div>';
    }
  }
}

if (tabsEl) {
  tabsEl.addEventListener('click', (ev) => {
    const btn = ev.target.closest('.tab');
    if (!btn || !tabsEl.contains(btn)) return;
    ev.preventDefault();
    setGender(btn.getAttribute('data-gender'));
  });
}

if (search) search.addEventListener('input', render);
if (majorOnly) majorOnly.addEventListener('change', render);
if (tierFilter) tierFilter.addEventListener('change', render);
if (accessFilter) accessFilter.addEventListener('change', render);

load();
