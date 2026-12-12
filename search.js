/**
 * @file js/services/search.js
 * @role 日英学術辞書・品質ガード・Google Books/OpenAlex/Semantic Scholar/Crossref/Europe PMC/Open Library/DOI/URL自動取得・要約再編
 * @depends state-utils.js, data-starter.js, engines/ai-engine.js (ATH_AI)
 * @provides JP_EN_DICT, AI_QUALITY_GUARD, isCandidateCleanAndRelevant, inferDomainFromText, inferBookAltitude, normalizeAcademicQuery, translateToCanonicalEnglish, searchFoothillsDirectory, unifiedScholarlySearch, fetchMetadataByTitleOrIsbn, fetchMetadataByDoi, fetchMetadataByUrl, enrichWorkSummaryWithAI, applyOfflineEditorialToCandidate, reformatWorkEditorial, findExistingWork, buildExclusionSets, expandEnglishAcademicQueries, fetchOpenAlexMultiQuery, searchFoothillsEnhanced
 * @do-not-break 関数シグネチャ・候補オブジェクト形式（title, author, year, altitude, media, imprint, domain, hook3, oaUrl, doi）
 */
"use strict";

/* === 5. BILINGUAL SCHOLARLY SEARCH & METADATA AUTO-FETCH === */
const JP_EN_DICT = [
  {ja:"統計数学",en:"mathematical statistics probability",dom:"math"},{ja:"統計力学",en:"statistical mechanics",dom:"math"},{ja:"統計学",en:"statistics probability",dom:"math"},
  {ja:"量子力学",en:"quantum mechanics",dom:"math"},{ja:"相対性理論",en:"relativity physics",dom:"math"},{ja:"熱力学",en:"thermodynamics entropy",dom:"math"},
  {ja:"線形代数",en:"linear algebra",dom:"math"},{ja:"微積分",en:"calculus analysis",dom:"math"},{ja:"幾何学",en:"geometry",dom:"math"},{ja:"群論",en:"group theory symmetry",dom:"math"},
  {ja:"情報理論",en:"information theory",dom:"lang"},{ja:"動物行動学",en:"ethology animal behavior",dom:"life"},{ja:"分子生物学",en:"molecular biology",dom:"life"},
  {ja:"進化論",en:"evolutionary biology",dom:"life"},{ja:"認知科学",en:"cognitive science",dom:"life"},{ja:"言語学",en:"linguistics",dom:"lang"},
  {ja:"美学",en:"aesthetics",dom:"art"},{ja:"建築",en:"architecture",dom:"art"},{ja:"ペルシア",en:"Persia Iranian history",dom:"hist"},
  {ja:"ギリシャ",en:"Ancient Greece philosophy",dom:"phil"},{ja:"ローマ",en:"Roman Empire history",dom:"hist"},{ja:"人間",en:"human anthropology",dom:"phil"},
  {ja:"動物",en:"animal cognition ethology",dom:"life"},{ja:"意識",en:"consciousness philosophy of mind",dom:"life"},{ja:"時間",en:"philosophy of time physics",dom:"math"},
  {ja:"美",en:"aesthetics beauty",dom:"art"},{ja:"文明",en:"civilization history",dom:"hist"},{ja:"帝国",en:"empire history",dom:"hist"},
  {ja:"地理",en:"geography human geography geomorphology",dom:"hist"},{ja:"地政学",en:"geopolitics political geography",dom:"hist"},
  {ja:"世界史",en:"world history global history",dom:"hist"},{ja:"日本史",en:"Japanese history",dom:"hist"},
  {ja:"考古学",en:"archaeology ancient civilization",dom:"hist"},{ja:"地図",en:"cartography historical maps",dom:"hist"},
  {ja:"文化財",en:"cultural heritage art history",dom:"art"},{ja:"地域研究",en:"area studies regional geography",dom:"hist"},
  {ja:"気象",en:"meteorology atmospheric science",dom:"life"},{ja:"気候",en:"climatology climate science",dom:"life"},
  {ja:"地球科学",en:"earth science geophysics geology",dom:"life"},{ja:"地質",en:"geology tectonics",dom:"hist"},
  {ja:"海洋",en:"oceanography marine science",dom:"life"},{ja:"地震",en:"seismology earthquake science",dom:"life"},
  {ja:"火山",en:"volcanology",dom:"life"},{ja:"宇宙",en:"astronomy astrophysics cosmology",dom:"math"},
  {ja:"数学",en:"mathematics",dom:"math"},{ja:"物理",en:"physics",dom:"math"},{ja:"生命",en:"biology life",dom:"life"},{ja:"哲学",en:"philosophy",dom:"phil"}
];
const PRESTIGE_LOW_RE = /(講談社ブルーバックス|ブルーバックス|岩波ジュニア新書|ちくまプリマー新書|岩波科学ライブラリー|よりみちパン！セ|よりみちパン!セ|14歳の世渡り術|NHK出版新書|角川ソフィア文庫|平凡社ライブラリー|岩波新書|中公新書|講談社現代新書|ちくま新書|集英社新書|PHP新書|very short introductions|penguin classics|oxford world'?s classics)/i;
const PRESTIGE_MID_RE = /(ハヤカワ文庫SF|創元SF文庫|早川書房|東京創元社|講談社選書メチエ|中公叢書|筑摩選書|NHKブックス|叢書・ウニベルシタス|ウニベルシタス|法政大学出版局|みすず書房|白水社|勁草書房|有斐閣|青土社|岩波文庫|講談社学術文庫|ちくま学芸文庫|光文社古典新訳|cambridge companions|princeton science library|dover publications|norton critical editions|mit press|university of chicago press|yale university press)/i;
const PRESTIGE_HIGH_RE = /(西洋古典叢書|京都大学学術出版会|東洋文庫|平凡社|東京大学出版会|共立出版|裳華房|培風館|loeb classical library|oxford university press|cambridge university press|harvard university press|princeton university press|springer|routledge)/i;
const PRESTIGE_RE = new RegExp(`(${PRESTIGE_LOW_RE.source}|${PRESTIGE_MID_RE.source}|${PRESTIGE_HIGH_RE.source}|岩波書店|筑摩書房|丸善|オーム社|ダイヤモンド社)`, "i");
const JUNK_RE = /(うんこドリル|漢字ドリル|計算ドリル|算数ドリル|ドリル|ワークブック|ぬりえ|塗り絵|絵本|えほん|幼児|幼稚園|保育園|小学[1-6１-６一二三四五六]|小学生|こども図鑑|キッズ|公文|くもん|学研の幼児|ちえあそび|過去問|資格試験|予想問題|問題集|傾向と対策|一問一答|定期テスト|攻略本|カラオケ|ダイエット|占い|パチスロ|競馬|副業で|モテる|婚活|coloring book|trivia|worksheet|workbook|flashcards|for kids|preschool|kindergarten|activity book)/i;
const EN_STOPWORDS = new Set(["the","and","for","with","from","that","this","into","about","what","why","how","are","was","were","theory","history","study","studies","analysis","introduction","research","paper","book","review","approach","system","science"]);
const AI_QUALITY_GUARD = `【品質・実在性・関連性の厳守ルール】
- 対象は高校生〜大学教養・一般成人向けの知的・学術水準とすること。
- 幼児・小学生向けドリル（うんこドリル・漢字ドリル・算数ドリル等）、絵本、資格試験の過去問・問題集、薄っぺらなビジネスハウツー本は絶対に選出禁止。
- 実在が確実な著名作品・定評ある出版社（岩波・講談社・ちくま・みすず・東京大学出版会等）の書籍・実在の有名漫画・実在の著名YouTubeチャンネルのみを選定し、架空の講義名や番組名を絶対に捏造しないこと。
- 主題と関係が薄いものや字面だけの一致は排除し、本質的に関連する文献のみ厳選すること。
- 麓〜中腹（250〜650m）では「講談社ブルーバックス」「岩波ジュニア新書」「ちくまプリマー新書」「岩波科学ライブラリー」「よりみちパン！セ」「14歳の世渡り術」「NHK出版新書」「角川ソフィア文庫」「平凡社ライブラリー」「岩波新書」「中公新書」「講談社現代新書」「ちくま新書」「集英社新書」「PHP新書」「Very Short Introductions」「Penguin Classics」「Oxford World's Classics」を優先選定すること。
- 中腹〜高地（700〜1,400m）では「講談社選書メチエ」「中公叢書」「筑摩選書」「NHKブックス」「叢書・ウニベルシタス（法政大学出版局）」「みすず書房」「白水社」「勁草書房」「有斐閣」「青土社」「岩波文庫」「講談社学術文庫」「ちくま学芸文庫」「光文社古典新訳」「Cambridge Companions」「Princeton Science Library」「Dover Publications」「Norton Critical Editions」「MIT Press」「University of Chicago Press」「Yale University Press」を優先選定すること。
- 高地〜主峰（1,400〜2,400m）の原典・専門書では「西洋古典叢書（京都大学学術出版会）」「東洋文庫（平凡社）」「東京大学出版会」「共立出版」「裳華房」「培風館」「Loeb Classical Library」「Oxford / Cambridge / Harvard / Princeton University Press」「Springer」「Routledge」を優先選定すること。
- テーマが歴史・地理・地域研究・文化財に関わる場合は、地図・地政学・一次史料・文化遺産オンラインや国土地理院等の公的アーカイブ、ジオヒストリー／COTEN RADIO／社會部部長／CrashCourse World History等の良質な歴史・地理チャンネル、ブルーバックスや岩波ジュニア新書を積極的に選定すること。
- 第2層（中腹 500〜950m）では、問いの本質を思考実験として描く海外・国内の名作SF小説（ハヤカワ文庫SF・創元SF文庫：テッド・チャン、フィリップ・K・ディック、グレッグ・イーガン、アイザック・アシモフ、スタニスワフ・レム、劉慈欣など）も文脈に応じて積極的に選定すること。
- 気象学・地球科学・宇宙・環境・地理・災害に関わる問いでは、気象庁の公開教科書PDF・解説資料や、NOAA・NASA・USGS・JAXA等の公的アーカイブも積極的に候補へ含めること。`;

function isCandidateCleanAndRelevant(cand, norm, enQueries = [], { fromAI = false } = {}) {
  if (!cand || !cand.title) return false;
  const title = String(cand.title).trim();
  if (title.length < 2) return false;
  const hay = `${title} ${cand.author || ""} ${cand.imprint || ""} ${cand.hook3 || ""}`;
  if (JUNK_RE.test(hay)) return false;
  if (fromAI) return true;
  const hayLow = hay.toLowerCase();
  const jaTokens = (norm?.jaTokens || []).filter(t => t && t.length >= 2);
  const enWords = (Array.isArray(enQueries) ? enQueries : [enQueries])
    .join(" ").toLowerCase().split(/[^a-z0-9]+/)
    .filter(w => w.length >= 3 && !EN_STOPWORDS.has(w));
  const hitJa = jaTokens.some(t => hayLow.includes(t.toLowerCase()));
  const hitEn = enWords.some(w => hayLow.includes(w));
  if (!jaTokens.length && !enWords.length) return true;
  return hitJa || hitEn;
}

const inferDomainFromText = (text, fb = "phil") => {
  const s = String(text || "").toLowerCase();
  if (/(数学|物理|量子|力学|統計|確率|幾何|相対論|math|physics|quantum|statistics)/.test(s)) return "math";
  if (/(生物|動物|脳|進化|認知|神経|遺伝子|生命|biology|animal|ethology|evolution)/.test(s)) return "life";
  if (/(言語|記号|情報|計算|物語|文学|language|linguistics|information|computation)/.test(s)) return "lang";
  if (/(建築|美術|芸術|美学|音楽|詩|architecture|art|aesthetics|music)/.test(s)) return "art";
  if (/(歴史|文明|帝国|古代|社会|人類学|ペルシア|ローマ|history|civilization|empire)/.test(s)) return "hist";
  if (/(哲学|倫理|存在|理性|自由|ギリシャ|philosophy|ethics|metaphysics)/.test(s)) return "phil";
  return fb;
};
const inferBookAltitude = (imp, desc, title) => {
  const s = `${imp || ""} ${desc || ""} ${title || ""}`;
  if (/(漫画|マンガ|コミック)/.test(s)) return 200;
  if (/(岩波ジュニア新書|ちくまプリマー新書|よりみちパン！セ|よりみちパン!セ|14歳の世渡り術|高校|やさしい|図解)/.test(s)) return 300;
  if (PRESTIGE_LOW_RE.test(s)) return /(ブルーバックス|岩波科学ライブラリー|very short introductions)/i.test(s) ? 450 : 550;
  if (/(西洋古典叢書|loeb classical library|東洋文庫|全集|原典)/i.test(s)) return 1500;
  if (PRESTIGE_HIGH_RE.test(s)) return 1450;
  if (/(ハヤカワ文庫SF|創元SF文庫|早川書房|東京創元社)/i.test(s)) return 600;
  if (PRESTIGE_MID_RE.test(s)) return /(岩波文庫|講談社学術文庫|ちくま学芸文庫|光文社古典新訳)/.test(s) ? 750 : 1050;
  if (/(入門)/.test(s)) return 350;
  if (/(新書|文庫)/.test(s)) return 550;
  if (/(講義|教科書|概論|原論|大学出版)/.test(s)) return 1150;
  return 650;
};
const normalizeAcademicQuery = raw => {
  const cleaned = String(raw || "").replace(/[？?！!。、・「」『』（）()]/g," ").replace(/(とは何か|本当に分かつものは何か|について知りたい|を学びたい|を理解したい|なぜ|どうして|とは|なのか|のか|を|は|が|の|に|で|と|から|まで)/g," ").replace(/\s+/g," ").trim();
  const matched = JP_EN_DICT.filter(d => String(raw || "").includes(d.ja));
  const jaTokens = matched.length ? matched.map(m => m.ja).slice(0,3) : cleaned.split(" ").filter(t => t.length >= 2).slice(0,3);
  return { raw:String(raw||"").trim(), cleaned:cleaned||String(raw||"").trim(), jaTokens, enFromDict:matched.map(m=>m.en).slice(0,2).join(" "), primaryDomain:matched[0]?.dom || inferDomainFromText(raw,"phil") };
};
const reconstructAbstract = inv => {
  if (!inv || typeof inv !== "object") return "";
  const w = []; for (const [k, pos] of Object.entries(inv)) for (const p of pos) if (p < 65) w[p] = k;
  return w.filter(Boolean).join(" ").trim();
};
const LANGLINK_CACHE = new Map();
async function translateToCanonicalEnglish(rawQuery) {
  const norm = normalizeAcademicQuery(rawQuery);
  if (/^[A-Za-z0-9\s\-:.,'"]+$/.test(norm.cleaned)) return norm.cleaned;
  if (LANGLINK_CACHE.has(norm.cleaned)) return LANGLINK_CACHE.get(norm.cleaned);
  const enParts = norm.enFromDict ? [norm.enFromDict] : [];
  try {
    const sr = await fetch(`https://ja.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(norm.jaTokens.slice(0,2).join(" ")||norm.cleaned)}&srlimit=2&format=json&origin=*`);
    if (sr.ok) {
      const titles = ((await sr.json())?.query?.search || []).map(x => x.title).filter(Boolean);
      if (titles.length) {
        const lr = await fetch(`https://ja.wikipedia.org/w/api.php?action=query&titles=${encodeURIComponent(titles.join("|"))}&prop=langlinks&lllang=en&format=json&origin=*`);
        if (lr.ok) for (const pg of Object.values((await lr.json())?.query?.pages || {})) {
          const en = pg?.langlinks?.[0]?.["*"];
          if (en && !enParts.some(p => p.toLowerCase().includes(en.toLowerCase()))) enParts.push(en);
        }
      }
    }
  } catch {}
  const res = enParts.join(" ").trim() || norm.cleaned; LANGLINK_CACHE.set(norm.cleaned, res); return res;
}
const searchFoothillsDirectory = (rawQuery, norm) => {
  const qL = String(rawQuery || "").toLowerCase();
  return FOOTHILLS_DIRECTORY.map(item => {
    let sc = item.domain === norm.primaryDomain ? 18 : 0;
    for (const k of item.kw) if (qL.includes(k)) sc += 22;
    for (const tk of norm.jaTokens) if (item.title.includes(tk) || item.hook3.includes(tk)) sc += 15;
    return { ...item, sourceApi:"麓の精選目録", _score:sc };
  }).filter(x => x._score >= 18).sort((a,b) => b._score - a._score);
};
const scoreCandidate = (cand, norm, enQuery) => {
  const hay = `${cand.title} ${cand.author} ${cand.imprint} ${cand.hook3}`.toLowerCase();
  if (JUNK_RE.test(hay)) return -100;
  let hits = 0, sc = 10;
  for (const tk of norm.jaTokens) if (tk.length >= 2 && hay.includes(tk.toLowerCase())) { sc += 20; hits++; }
  for (const ew of String(enQuery || "").toLowerCase().split(/[^a-z0-9]+/).filter(w => w.length >= 3 && !EN_STOPWORDS.has(w))) if (hay.includes(ew)) { sc += 14; hits++; }
  if (hits === 0 && (norm.jaTokens.length > 0 || String(enQuery || "").trim().length >= 3)) return -50;
  const prHay = `${cand.imprint || ""} ${cand.title || ""} ${cand.hook3 || ""}`;
  if (PRESTIGE_LOW_RE.test(prHay)) sc += 36;
  else if (PRESTIGE_MID_RE.test(prHay)) sc += 32;
  else if (PRESTIGE_HIGH_RE.test(prHay)) sc += 30;
  else if (PRESTIGE_RE.test(prHay)) sc += 24;
  if (cand.media === "論文・一次資料") { if (cand.oaUrl) sc += 18; if (cand.citations > 50) sc += 15; if (cand.citations > 500) sc += 12; }
  if (cand.hook3?.length > 40) sc += 8;
  return sc;
};
async function searchOpenAlexPapers(query, { oaOnly=false, sort="relevance", minYear=0, limit=6 } = {}) {
  const f = []; if (oaOnly) f.push("is_oa:true"); if (minYear > 0) f.push(`publication_year:>${minYear-1}`);
  const fp = f.length ? `&filter=${encodeURIComponent(f.join(","))}` : "", sp = sort==="citations"?"&sort=cited_by_count:desc":sort==="recent"?"&sort=publication_year:desc":"";
  try {
    const r = await fetch(`https://api.openalex.org/works?search=${encodeURIComponent(query)}${fp}${sp}&per-page=${limit}`); if (!r.ok) return [];
    return ((await r.json()).results || []).filter(i => i.display_name).map(i => {
      const cites = Number(i.cited_by_count || 0), venue = i.primary_location?.source?.display_name || "OpenAlex", oaUrl = i.best_oa_location?.pdf_url || i.best_oa_location?.landing_page_url || i.open_access?.oa_url || "", abs = reconstructAbstract(i.abstract_inverted_index);
      return { title:i.display_name, author:(i.authorships||[]).slice(0,3).map(a=>a.author?.display_name).filter(Boolean).join(", ")||"Researcher", year:String(i.publication_year||""), altitude:cites>800?2150:cites>100?1950:1800, media:"論文・一次資料", imprint:`${venue} · 被引用 ${cites.toLocaleString("en-US")}`, domain:inferDomainFromText(`${i.display_name} ${abs}`), hook3:abs?`${abs.slice(0,210)}……`:`公開学術論文（${i.publication_year||""}年 / ${venue}）。`, url:i.doi||i.id||"", doi:i.doi?i.doi.replace(/^https?:\/\/doi\.org\//i,""):"", openalexId:i.id?i.id.split("/").pop():"", oaUrl, citations:cites, sourceApi:"OpenAlex" };
    });
  } catch { return []; }
}
async function searchCrossrefPapers(query, limit = 4) {
  try {
    const r = await fetch(`https://api.crossref.org/works?query=${encodeURIComponent(query)}&rows=${limit}`); if (!r.ok) return [];
    return ((await r.json())?.message?.items || []).filter(i => i.title?.[0]).map(i => {
      const title = i.title[0], year = String(i.issued?.["date-parts"]?.[0]?.[0] || ""), venue = i["container-title"]?.[0] || i.publisher || "Crossref", cites = Number(i["is-referenced-by-count"] || 0), pdf = (i.link || []).find(l => /pdf/i.test(l["content-type"]||""))?.URL || "";
      return { title, author:(i.author||[]).slice(0,3).map(a=>`${a.given||""} ${a.family||""}`.trim()).filter(Boolean).join(", ")||"Researcher", year, altitude:cites>200?2000:1850, media:"論文・一次資料", imprint:`${venue} · 被引用 ${cites.toLocaleString("en-US")}`, domain:inferDomainFromText(`${title} ${venue}`), hook3:`Crossref 学術書誌（${year||"年不詳"} / ${venue}）。`, url:i.URL||(i.DOI?`https://doi.org/${i.DOI}`:""), doi:i.DOI||"", oaUrl:pdf, citations:cites, sourceApi:"Crossref" };
    });
  } catch { return []; }
}
async function searchEuropePmcPapers(query, limit = 4) {
  try {
    const r = await fetch(`https://www.ebi.ac.uk/europepmc/webservices/rest/search?query=${encodeURIComponent(query+" OPEN_ACCESS:y")}&format=json&resultType=core&pageSize=${limit}`); if (!r.ok) return [];
    return ((await r.json())?.resultList?.result || []).filter(i => i.title).map(i => {
      const cites = Number(i.citedByCount || 0), oaUrl = i.pmcid ? `https://europepmc.org/article/PMC/${i.pmcid}` : (i.doi ? `https://doi.org/${i.doi}` : "");
      return { title:i.title.replace(/<[^>]+>/g,""), author:i.authorString||"Researcher", year:String(i.pubYear||""), altitude:1850, media:"論文・一次資料", imprint:`${i.journalTitle||"Europe PMC"} · OA · 被引用 ${cites}`, domain:inferDomainFromText(`${i.title} ${i.abstractText||""}`,"life"), hook3:i.abstractText?`${i.abstractText.replace(/<[^>]+>/g,"").slice(0,210)}……`:"Europe PMC 公開論文。", url:oaUrl, doi:i.doi||"", oaUrl, citations:cites, sourceApi:"Europe PMC" };
    });
  } catch { return []; }
}
async function searchGoogleBooks(query, lang = "ja", limit = 6) {
  try {
    const r = await fetch(`https://www.googleapis.com/books/v1/volumes?q=${encodeURIComponent(query)}&langRestrict=${lang}&maxResults=${limit}`); if (!r.ok) return [];
    return ((await r.json()).items || []).filter(i => i.volumeInfo?.title).map(i => {
      const vi = i.volumeInfo, desc = String(vi.description||"").replace(/\s+/g," ").trim(), imp = vi.publisher || (lang==="ja"?"一般書・文庫":"Academic Book"), alt = inferBookAltitude(imp, desc, vi.title);
      return { title:vi.title, author:(vi.authors||[]).join("・")||"著者不詳", year:(vi.publishedDate||"").slice(0,4), altitude:alt, media:alt<=300?"高校良書":alt>=950?"専門書・教科書":"文庫・一般書", imprint:imp, domain:inferDomainFromText(`${vi.title} ${desc} ${(vi.categories||[]).join(" ")}`), hook3:desc?`${desc.slice(0,175)}……`:`${imp} より刊行された文献。`, url:vi.infoLink||"", sourceApi:"Google Books" };
    });
  } catch { return []; }
}
function findExistingWork(title, author, doi = "") {
  const k = normKey(title, author), dLow = String(doi || "").trim().toLowerCase();
  return STATE.works.find(w => normKey(w.title, w.author) === k || (dLow && String(w.doi || "").trim().toLowerCase() === dLow)) || null;
}

function buildExclusionSets(extraWorks = []) {
  const keys = new Set(), dois = new Set(), titles = [];
  const push = w => {
    if (!w?.title) return;
    keys.add(normKey(w.title, w.author));
    if (w.doi) dois.add(String(w.doi).trim().toLowerCase());
    if (titles.length < 120) titles.push(String(w.title).trim());
  };
  extraWorks.forEach(push);
  STATE.works.forEach(push);
  return { keys, dois, titles };
}

async function expandEnglishAcademicQueries(rawQuery, extraHint = "") {
  const norm = normalizeAcademicQuery(rawQuery);
  if (hasAI()) {
    try {
      const prompt = `検索語「${rawQuery}」${extraHint ? `（追加視点：${extraHint}）` : ""}に対し、OpenAlex等の国際学術論文データベースで高精度にヒットする英語学術クエリを3本（広義・狭義・異分野接続の3視点）生成し、純粋なJSONのみで返してください。
{"enQueries":["query 1","query 2","query 3"]}`;
      const raw = await callAI(prompt, { expectJson: true });
      const parsed = extractJsonObject(raw);
      if (Array.isArray(parsed?.enQueries)) {
        const cleaned = parsed.enQueries.map(s => String(s || "").trim()).filter(Boolean).slice(0, 3);
        if (cleaned.length) return { queries: cleaned, usedAI: true };
      }
    } catch {}
  }
  const baseEn = await translateToCanonicalEnglish(rawQuery);
  const queries = [baseEn];
  if (norm.enFromDict && norm.enFromDict.toLowerCase() !== baseEn.toLowerCase()) queries.push(norm.enFromDict);
  if (extraHint) {
    const hintEn = await translateToCanonicalEnglish(extraHint);
    if (hintEn && !queries.some(q => q.toLowerCase() === hintEn.toLowerCase())) queries.push(`${baseEn} ${hintEn}`.trim());
  }
  if (queries.length < 2) queries.push(`${baseEn} theory history`);
  return { queries: queries.slice(0, 3), usedAI: false };
}

async function fetchOpenAlexMultiQuery(enQueries, { page = 1, limit = 8, oaOnly = false, sort = "citations", minYear = 0, excludeKeys = new Set(), excludeDois = new Set(), maxCount = 6 } = {}) {
  const out = [], localSeen = new Set();
  const f = []; if (oaOnly) f.push("is_oa:true"); if (minYear > 0) f.push(`publication_year:>${minYear - 1}`);
  const fp = f.length ? `&filter=${encodeURIComponent(f.join(","))}` : "";
  const sp = sort === "citations" ? "&sort=cited_by_count:desc" : sort === "recent" ? "&sort=publication_year:desc" : "";
  const spreadAlts = [1850, 2000, 2150, 2250, 2350, 2400];

  for (let qi = 0; qi < enQueries.length && out.length < maxCount; qi++) {
    for (let pg = page; pg <= page + 1 && out.length < maxCount; pg++) {
      try {
        const r = await fetch(`https://api.openalex.org/works?search=${encodeURIComponent(enQueries[qi])}${fp}${sp}&per-page=${limit}&page=${pg}`);
        if (!r.ok) continue;
        const rows = ((await r.json()).results || []).filter(i => i.display_name);
        for (const i of rows) {
          const cites = Number(i.cited_by_count || 0), venue = i.primary_location?.source?.display_name || "OpenAlex";
          const oaUrl = i.best_oa_location?.pdf_url || i.best_oa_location?.landing_page_url || i.open_access?.oa_url || "";
          if (oaOnly && !oaUrl) continue;
          const doi = i.doi ? i.doi.replace(/^https?:\/\/doi\.org\//i, "") : "";
          const author = (i.authorships || []).slice(0, 3).map(a => a.author?.display_name).filter(Boolean).join(", ") || "Researcher";
          const k = normKey(i.display_name, author), dLow = doi.toLowerCase();
          if (localSeen.has(k) || excludeKeys.has(k) || (dLow && excludeDois.has(dLow))) continue;
          localSeen.add(k);
          const abs = reconstructAbstract(i.abstract_inverted_index);
          const citeBoost = cites > 1000 ? 150 : cites > 200 ? 100 : 0;
          const alt = Math.min(2400, spreadAlts[(out.length + page - 1) % spreadAlts.length] + citeBoost);
          out.push({
            title: i.display_name, author, year: String(i.publication_year || ""),
            altitude: alt, media: "論文・一次資料",
            imprint: `${venue} · 被引用 ${cites.toLocaleString("en-US")}`,
            domain: inferDomainFromText(`${i.display_name} ${abs}`),
            rawAbs: abs,
            hook3: abs ? `${abs.slice(0, 210)}……` : `公開学術論文（${i.publication_year || ""}年 / ${venue}）。`,
            url: i.doi || i.id || "", doi, openalexId: i.id ? i.id.split("/").pop() : "", oaUrl, citations: cites, sourceApi: "OpenAlex"
          });
          if (out.length >= maxCount) break;
        }
      } catch {}
    }
  }
  return out;
}

async function enrichWorkSummaryWithAI(work, rawText = "") {
  const pkDisc = peakInfo(work?.domain || "phil").disc;
  if (window.ATH_AI) {
    return await window.ATH_AI.enrichWorkEditorial(work, rawText, { peakDisc, extractJsonObject });
  }
  return null;
}
function applyOfflineEditorialToCandidate(item) {
  if (!window.ATH_AI || !item) return item;
  const ed = window.ATH_AI.buildOfflineEditorial(item, item.rawAbs || item.hook3, peakInfo(item.domain || "phil").disc);
  return {
    ...item,
    jaSubtitle: item.jaSubtitle || ed.jaSubtitle || "",
    hook3: ed.hook3 || item.hook3,
    quote: item.quote || ed.quote || "",
    quoteType: item.quote ? (item.quoteType || "excerpt") : (ed.quoteType || "thesis"),
    prereqs: (Array.isArray(item.prereqs) && item.prereqs.length) ? item.prereqs : ed.prereqs
  };
}
async function reformatWorkEditorial(w, onDone) {
  if (!w) return;
  toast(hasAI() ? `『${w.title}』の格調要約と象徴的な一言を司書AIが編纂しています……` : `『${w.title}』の要約・核心命題をオフライン整形しています……`, 3200);
  const enr = await enrichWorkSummaryWithAI(w, w.rawAbs || w.hook3);
  if (enr) {
    if (enr.jaSubtitle) w.jaSubtitle = enr.jaSubtitle;
    if (enr.hook3) w.hook3 = enr.hook3;
    if (enr.quote) { w.quote = enr.quote; w.quoteType = enr.quoteType || "thesis"; }
    if (Array.isArray(enr.prereqs) && enr.prereqs.length) w.prereqs = enr.prereqs;
    if (enr.usedAI && enr.domain) w.domain = enr.domain;
    await saveWork(w, false);
    toast(enr.usedAI ? `✦ 『${w.title}』の要約・一言を格調装丁へ再編しました` : `『${w.title}』をオフライン整形しました（AI連携を設定すると和訳・副題まで自動編纂されます）`);
    if (onDone) onDone();
  }
}

async function fetchMetadataByTitleOrIsbn(rawInput) {
  const q = String(rawInput || "").trim();
  if (!q) throw new Error("書名またはISBNを入力してください");
  const isbnClean = q.replace(/[-\s]/g, "");
  const isIsbn = /^(?:97[89])?\d{9}[\dXx]$/.test(isbnClean);
  const gbQuery = isIsbn ? `isbn:${isbnClean}` : q;
  try {
    const r = await fetch(`https://www.googleapis.com/books/v1/volumes?q=${encodeURIComponent(gbQuery)}&maxResults=3`);
    if (r.ok) {
      const item = ((await r.json()).items || []).find(i => i.volumeInfo?.title);
      if (item) {
        const vi = item.volumeInfo, desc = String(vi.description || "").replace(/\s+/g, " ").trim();
        const imp = vi.publisher || "一般書・文庫", alt = inferBookAltitude(imp, desc, vi.title);
        const media = /(漫画|マンガ|コミック)/.test(`${vi.title} ${imp} ${(vi.categories||[]).join(" ")}`) ? "学問漫画" : (alt <= 300 ? "高校良書" : alt >= 950 ? "専門書・教科書" : "文庫・一般書");
        return {
          title: vi.title, author: (vi.authors || []).join("・") || "", year: (vi.publishedDate || "").slice(0, 4),
          imprint: imp, media, altitude: alt,
          domain: inferDomainFromText(`${vi.title} ${desc} ${(vi.categories || []).join(" ")}`),
          hook3: desc ? `${desc.slice(0, 220)}……` : "", url: vi.infoLink || "", source: "Google Books"
        };
      }
    }
  } catch {}
  if (!isIsbn) {
    try {
      const enQ = await translateToCanonicalEnglish(q);
      const r2 = await fetch(`https://api.openalex.org/works?search=${encodeURIComponent(enQ)}&per-page=1`);
      if (r2.ok) {
        const i = (await r2.json()).results?.[0];
        if (i?.display_name) {
          const cites = Number(i.cited_by_count || 0), venue = i.primary_location?.source?.display_name || "OpenAlex";
          const abs = reconstructAbstract(i.abstract_inverted_index), doi = i.doi ? i.doi.replace(/^https?:\/\/doi\.org\//i, "") : "";
          return {
            title: i.display_name, author: (i.authorships || []).slice(0, 4).map(a => a.author?.display_name).filter(Boolean).join(", "),
            year: String(i.publication_year || ""), imprint: venue, media: "論文・一次資料",
            altitude: cites > 500 ? 2100 : cites > 80 ? 1950 : 1850,
            domain: inferDomainFromText(`${i.display_name} ${abs}`),
            hook3: abs ? `${abs.slice(0, 220)}……` : "", doi,
            oaUrl: i.best_oa_location?.pdf_url || i.open_access?.oa_url || "", source: "OpenAlex"
          };
        }
      }
    } catch {}
  }
  throw new Error("Google Books / OpenAlex から該当する書誌が見つかりませんでした");
}

async function searchFoothillsEnhanced(rawQuery, norm, { page = 1, excludeKeys = new Set(), excludeTitles = [] } = {}) {
  const out = [], notes = [];
  if (page === 1) {
    for (const f of searchFoothillsDirectory(rawQuery, norm)) {
      if (!excludeKeys.has(normKey(f.title, f.author))) out.push(f);
    }
  }
  if (hasAI()) {
    try {
      const prompt = `あなたは学際的図書館「ATHENAEUM」の司書です。
主題「${rawQuery}」の入口（麓：標高150〜450m）として最適な、実在する名作漫画・学問系YouTubeチャンネル・図解入門書を6〜8件選定し、純粋なJSONのみで返してください。
※「マンガでわかる〇〇」に偏らず、テーマの本質を描く一般名作漫画も文脈接続して含めること。架空URLは書かないこと。第${page}回探索（2回目以降は別角度で選定）。
${AI_QUALITY_GUARD}
【除外リスト】${excludeTitles.slice(0, 80).join(" / ")}
{"works":[{"title":"書名・チャンネル名","author":"著者・運営者","year":"刊行年","media":"学問漫画|学問系YouTube|高校良書","imprint":"出版社・YouTube講義","altitude":200,"domain":"math|lang|phil|life|hist|art","hook3":"格調ある日本語の3行要約（文字数表記禁止）","quote":"核心を示す象徴的な一言（和文）","quoteType":"excerpt|thesis","prereqs":["前提知識1"]}]}`;
      const raw = await callAI(prompt, { expectJson: true, useSearch: true });
      const parsed = extractJsonObject(raw);
      if (Array.isArray(parsed?.works)) {
        for (const w of parsed.works) {
          if (!w?.title) continue;
          const k = normKey(w.title, w.author);
          if (excludeKeys.has(k) || out.some(x => normKey(x.title, x.author) === k)) continue;
          if (!isCandidateCleanAndRelevant(w, norm, [], { fromAI: true })) continue;
          out.push({
            title: String(w.title).trim(), author: String(w.author || "不詳").trim(), year: String(w.year || "").trim(),
            altitude: Math.min(450, Math.max(150, Math.round((Number(w.altitude) || 200) / 50) * 50)),
            media: MEDIA_TYPES.includes(w.media) ? w.media : "学問漫画",
            imprint: String(w.imprint || "麓の精選").trim(),
            domain: PARNASSUS_PEAKS.some(p => p.id === w.domain) ? w.domain : norm.primaryDomain,
            hook3: stripCharCounts(w.hook3 || `「${rawQuery}」の入門文献。`),
            quote: stripCharCounts(w.quote || ""), quoteType: w.quoteType === "excerpt" ? "excerpt" : "thesis",
            prereqs: Array.isArray(w.prereqs) ? w.prereqs.slice(0, 3) : [],
            url: "", sourceApi: "AI 麓精選", _score: 95
          });
        }
        notes.push("Gemini による麓の漫画・YouTube・入門書選定を反映");
      }
    } catch (e) {
      notes.push(`Gemini選定を見送り公開APIへフォールバック（${e.message}）`);
    }
  } else {
    notes.push("APIキー未設定のため Google Books＋精選目録から麓候補を探索");
  }

  // Always supplement with Google Books manga & introductory queries (especially when API key absent or page > 1)
  if (out.length < 6) {
    const jaQ = norm.jaTokens.slice(0, 2).join(" ") || norm.cleaned;
    const startIndex = (page - 1) * 8;
    const [bManga, bIntro] = await Promise.all([
      searchGoogleBooksPaged(`${jaQ} 漫画 コミック`, { lang: "ja", startIndex, limit: 6 }),
      searchGoogleBooksPaged(`${jaQ} 入門 図解`, { lang: "ja", startIndex, limit: 6 })
    ]);
    for (const c of bManga) {
      if (!isCandidateCleanAndRelevant(c, norm, [])) continue;
      const k = normKey(c.title, c.author);
      if (excludeKeys.has(k) || out.some(x => normKey(x.title, x.author) === k)) continue;
      out.push({ ...c, altitude: 200, media: "学問漫画", sourceApi: "Google Books (漫画)", _score: 65 });
    }
    for (const c of bIntro) {
      if (!isCandidateCleanAndRelevant(c, norm, [])) continue;
      const k = normKey(c.title, c.author);
      if (excludeKeys.has(k) || out.some(x => normKey(x.title, x.author) === k)) continue;
      out.push({ ...c, altitude: 300, media: "高校良書", sourceApi: "Google Books (入門)", _score: 60 });
    }
  }
  return { results: out, note: notes.join(" / ") };
}

async function searchSemanticScholarPapers(query, { limit = 5, oaOnly = false, minYear = 0 } = {}) {
  try {
    const fields = "title,authors,year,venue,citationCount,openAccessPdf,externalIds,abstract";
    const r = await fetch(`https://api.semanticscholar.org/graph/v1/paper/search?query=${encodeURIComponent(query)}&limit=${limit}&fields=${fields}`);
    if (!r.ok) return [];
    const data = await r.json();
    return (data.data || []).filter(i => i.title).map(i => {
      const yearNum = Number(i.year || 0);
      if (minYear > 0 && yearNum > 0 && yearNum < minYear) return null;
      const oaUrl = i.openAccessPdf?.url || (i.externalIds?.ArXiv ? `https://arxiv.org/abs/${i.externalIds.ArXiv}` : "");
      if (oaOnly && !oaUrl) return null;
      const cites = Number(i.citationCount || 0);
      const doi = i.externalIds?.DOI || "";
      const venue = i.venue || "Semantic Scholar";
      const abs = String(i.abstract || "").replace(/\s+/g, " ").trim();
      const alt = cites > 1000 ? 2350 : cites > 300 ? 2200 : cites > 80 ? 2050 : 1850;
      return {
        title: i.title,
        author: (i.authors || []).slice(0, 3).map(a => a.name).filter(Boolean).join(", ") || "Researcher",
        year: i.year ? String(i.year) : "",
        altitude: alt,
        media: "論文・一次資料",
        imprint: `${venue} · 被引用 ${cites.toLocaleString("en-US")}`,
        domain: inferDomainFromText(`${i.title} ${abs}`),
        rawAbs: abs,
        hook3: abs ? `${abs.slice(0, 210)}……` : `Semantic Scholar 収録論文（${i.year || ""}年 / ${venue}）。`,
        url: doi ? `https://doi.org/${doi}` : (oaUrl || ""),
        doi, oaUrl, citations: cites, sourceApi: "Semantic Scholar"
      };
    }).filter(Boolean);
  } catch { return []; }
}

async function searchOpenLibraryBooks(query, { limit = 5, page = 1 } = {}) {
  try {
    const r = await fetch(`https://openlibrary.org/search.json?q=${encodeURIComponent(query)}&limit=${limit}&page=${page}`);
    if (!r.ok) return [];
    const docs = (await r.json()).docs || [];
    return docs.filter(d => d.title).map(d => {
      const pub = Array.isArray(d.publisher) ? d.publisher.find(p => PRESTIGE_RE.test(p)) || d.publisher[0] || "Open Library" : "Open Library";
      const author = Array.isArray(d.author_name) ? d.author_name.slice(0, 3).join(", ") : "Author Unknown";
      const year = d.first_publish_year ? String(d.first_publish_year) : "";
      const subjects = Array.isArray(d.subject) ? d.subject.slice(0, 5).join(" ") : "";
      const alt = inferBookAltitude(pub, subjects, d.title);
      return {
        title: d.title,
        author, year,
        altitude: alt,
        media: alt >= 950 ? "専門書・教科書" : "文庫・一般書",
        imprint: pub,
        domain: inferDomainFromText(`${d.title} ${subjects}`),
        hook3: subjects ? `英語古典・名著書誌（${pub} / 主題：${subjects.slice(0, 120)}）。` : `Open Library 収録の海外書籍（${pub}${year ? ` / ${year}` : ""}）。`,
        url: d.key ? `https://openlibrary.org${d.key}` : "",
        sourceApi: "Open Library"
      };
    });
  } catch { return []; }
}

async function unifiedScholarlySearch(rawQuery, { mode="all", oaOnly=false, sort="relevance", minYear=0, page=1, excludeKeys=new Set(), excludeTitles=[] } = {}) {
  const norm = normalizeAcademicQuery(rawQuery);
  const jaQ = norm.jaTokens.join(" ") || norm.cleaned;
  const startIndex = (page - 1) * 8;

  if (mode === "foothills") {
    const fh = await searchFoothillsEnhanced(rawQuery, norm, { page, excludeKeys, excludeTitles });
    return { norm, enQuery: jaQ, enQueries: [jaQ], results: fh.results, note: fh.note };
  }

  const expanded = await expandEnglishAcademicQueries(rawQuery);
  const enQueries = expanded.queries, enQuery = enQueries[0] || jaQ;
  const jobs = [];
  if (window.ATH_AI?.hasSearchProvider() && page === 1 && (mode === "all" || mode === "oa" || mode === "books")) {
    jobs.push(window.ATH_AI.searchWebWithDedicatedApi(rawQuery).then(rows => rows.map(r => ({ ...r, domain: r.domain || inferDomainFromText(`${r.title} ${r.hook3 || ""}`, norm.primaryDomain) }))));
  }
  if (mode === "all" || mode === "books") {
    jobs.push(searchGoogleBooksPaged(jaQ, { lang: "ja", startIndex, limit: 8 }).then(rows => rows.map(r => {
      const alt = inferBookAltitude(r.imprint, r.hook3, r.title);
      return { ...r, altitude: alt, media: alt <= 350 ? "高校良書" : alt >= 950 ? "専門書・教科書" : "文庫・一般書", sourceApi: "Google Books" };
    })));
    if (window.ATH_AI?.searchNdlBooks && page === 1) {
      jobs.push(window.ATH_AI.searchNdlBooks(jaQ, { limit: 5 }).then(rows => rows.map(r => {
        const alt = inferBookAltitude(r.imprint, r.hook3, r.title);
        return { ...r, altitude: alt, domain: inferDomainFromText(`${r.title} ${r.imprint}`, norm.primaryDomain) };
      })));
    }
    if (enQuery !== jaQ) jobs.push(searchGoogleBooksPaged(enQuery, { lang: "en", startIndex, limit: 4 }).then(rows => rows.map(r => {
      const alt = inferBookAltitude(r.imprint, r.hook3, r.title);
      return { ...r, altitude: alt, media: alt >= 950 ? "専門書・教科書" : "文庫・一般書", sourceApi: "Google Books (EN)" };
    })));
    jobs.push(searchOpenLibraryBooks(enQuery, { limit: 5, page }));
  }
  if (mode === "all" || mode === "oa") {
    jobs.push(fetchOpenAlexMultiQuery(enQueries, { page, limit: 8, oaOnly, sort: sort === "relevance" ? "citations" : sort, minYear, excludeKeys, maxCount: mode === "oa" ? 10 : 6 }));
    if (window.ATH_AI?.searchArxivViaOpenAlex && page === 1) {
      jobs.push(window.ATH_AI.searchArxivViaOpenAlex(enQuery, { limit: 4, minYear }).then(rows => rows.map(r => ({ ...r, domain: inferDomainFromText(`${r.title} ${r.rawAbs || ""}`, norm.primaryDomain) }))));
    }
    jobs.push(searchSemanticScholarPapers(enQuery, { limit: 5, oaOnly, minYear }));
    jobs.push(searchCrossrefPapers(enQuery, 4));
    if (mode === "oa") jobs.push(searchEuropePmcPapers(enQuery, 4));
  }
  if (mode === "all") {
    jobs.push(searchFoothillsEnhanced(rawQuery, norm, { page, excludeKeys, excludeTitles }).then(fh => fh.results.slice(0, 4)));
  }

  const settled = await Promise.allSettled(jobs), rawList = [];
  for (const s of settled) if (s.status === "fulfilled" && Array.isArray(s.value)) rawList.push(...s.value);

  const seen = new Set(), scored = [];
  for (const item of rawList) {
    const k = normKey(item.title, item.author);
    if (seen.has(k) || excludeKeys.has(k)) continue;
    const isFromAI = /Gemini|AI|Perplexity|Tavily/i.test(String(item.sourceApi || ""));
    if (!isCandidateCleanAndRelevant(item, norm, enQueries, { fromAI: isFromAI })) continue;
    seen.add(k);
    if (oaOnly && item.media === "論文・一次資料" && !item.oaUrl) continue;
    const sc = typeof item._score === "number" ? item._score + 20 : scoreCandidate(item, norm, enQueries.join(" "));
    if (sc >= 24) scored.push({ ...item, _score: sc });
  }
  scored.sort((a, b) => b._score - a._score);
  const activeProv = window.ATH_AI?.getActiveProviders()?.[0] || "AI";
  const note = expanded.usedAI ? `${activeProv.toUpperCase()}拡張クエリ：${enQueries.join(" / ")}` : `英語学術変換：${enQueries.join(" / ")}`;
  return { norm, enQuery, enQueries, results: scored, note };
}

/* Feature 1: DOI & URL Auto-Fetch Helpers */
const extractDoi = str => (String(str || "").match(/10\.\d{4,9}\/[-._;()/:A-Za-z0-9]+/i) || [])[0] || "";
async function fetchMetadataByDoi(rawInput) {
  const doi = extractDoi(rawInput);
  if (!doi) throw new Error("有効なDOI（例：10.1038/...）が見つかりませんでした");
  try {
    const r = await fetch(`https://api.openalex.org/works/https://doi.org/${encodeURIComponent(doi)}`);
    if (r.ok) {
      const i = await r.json(), cites = Number(i.cited_by_count || 0), abs = reconstructAbstract(i.abstract_inverted_index);
      const venue = i.primary_location?.source?.display_name || "OpenAlex";
      return {
        title:i.display_name || "", author:(i.authorships||[]).slice(0,4).map(a=>a.author?.display_name).filter(Boolean).join(", "),
        year:String(i.publication_year||""), imprint:venue, media:"論文・一次資料",
        altitude:cites > 500 ? 2050 : cites > 80 ? 1900 : 1750,
        domain:inferDomainFromText(`${i.display_name} ${abs}`),
        oaUrl:i.best_oa_location?.pdf_url || i.open_access?.oa_url || "", doi,
        hook3:abs ? `${abs.slice(0,220)}……` : ""
      };
    }
  } catch {}
  const r2 = await fetch(`https://api.crossref.org/works/${encodeURIComponent(doi)}`);
  if (!r2.ok) throw new Error("OpenAlex / Crossref から書誌情報を取得できませんでした");
  const m = (await r2.json())?.message || {}, cites = Number(m["is-referenced-by-count"] || 0);
  const title = m.title?.[0] || "";
  return {
    title, author:(m.author||[]).slice(0,4).map(a=>`${a.given||""} ${a.family||""}`.trim()).filter(Boolean).join(", "),
    year:String(m.issued?.["date-parts"]?.[0]?.[0] || ""), imprint:m["container-title"]?.[0] || m.publisher || "Crossref",
    media:"論文・一次資料", altitude:cites > 200 ? 2000 : 1750, domain:inferDomainFromText(`${title} ${m["container-title"]?.[0]||""}`),
    oaUrl:(m.link||[]).find(l => /pdf/i.test(l["content-type"]||""))?.URL || "", doi, hook3:""
  };
}
async function fetchMetadataByUrl(rawUrl) {
  const url = String(rawUrl || "").trim();
  if (!/^https?:\/\//i.test(url)) throw new Error("http:// または https:// で始まるURLを入力してください");
  const isYt = /youtube\.com|youtu\.be/i.test(url);
  const r = await fetch(`https://noembed.com/embed?url=${encodeURIComponent(url)}`);
  if (!r.ok) throw new Error("公開メタデータの取得に失敗しました");
  const d = await r.json();
  if (d.error || !d.title) throw new Error("このURLからは書誌情報を自動取得できませんでした");
  return {
    title:d.title, author:d.author_name || d.provider_name || "", imprint:d.provider_name || (isYt ? "YouTube講義" : "Web資料"),
    media:isYt ? "学問系YouTube" : "大学講義・PDF", altitude:isYt ? 250 : 400,
    domain:inferDomainFromText(`${d.title} ${d.author_name||""}`)
  };
}

