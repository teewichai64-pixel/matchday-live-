const http = require("http");
const { URL } = require("url");

const PORT = Number(process.env.PORT || 3000);
const API_KEY = process.env.FOOTBALL_API_KEY;
const CACHE_TTL_MS = 45000;

if (!API_KEY) {
  console.error("ใส่ FOOTBALL_API_KEY ก่อนรัน เช่น FOOTBALL_API_KEY=xxx node server.js");
  process.exit(1);
}

const cache = new Map();
let blockedUntil = 0;

function todayTH() {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Bangkok", year: "numeric", month: "2-digit", day: "2-digit"
  }).format(new Date());
}

const HTML = `<!doctype html><html lang="th"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>MATCHDAY LIVE</title>
<style>body{margin:0;background:#09090b;color:#fff;font-family:system-ui;padding:14px}.wrap{max-width:520px;margin:auto}.row{display:flex;gap:8px;margin-bottom:10px;flex-wrap:wrap}input,button{background:#18181d;color:#fff;border:1px solid #333;border-radius:10px;padding:8px 12px;font-weight:700}button.on{background:#39ff14;color:#000;border-color:#39ff14}.card{background:#18181d;border:1px solid #2a2a35;border-radius:14px;padding:12px;margin-bottom:10px}.grid{display:grid;grid-template-columns:1fr auto 1fr;gap:8px;align-items:center}.team{display:flex;align-items:center;gap:8px;min-width:0}.away{justify-content:flex-end;text-align:right}img{width:26px;height:26px;object-fit:contain}.sc{text-align:center;font-weight:900;color:#39ff14}.live{color:#ff3b5c}.err{color:#fda4af;border-color:#ff3b5c}</style>
</head><body><div class="wrap">
<h3 style="margin:0 0 10px">MATCHDAY <span style="color:#39ff14">LIVE</span></h3>
<div class="row"><input id="d" type="date"><button id="all" class="on">ทั้งหมด</button><button id="live">LIVE</button><button id="ref">รีเฟรช</button></div>
<div id="st" class="card" style="font-size:12px;color:#a1a1aa">กำลังโหลด...</div>
<div id="list"></div>
</div><script>
const d=document.getElementById("d"),all=document.getElementById("all"),live=document.getElementById("live"),ref=document.getElementById("ref"),st=document.getElementById("st"),list=document.getElementById("list");
let onlyLive=false;
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
d.value=new Intl.DateTimeFormat("en-CA",{timeZone:"Asia/Bangkok",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date());
async function load(){
  st.className="card"; st.textContent="กำลังดึงข้อมูลจริง...";
  const r=await fetch("/api/fixtures?date="+encodeURIComponent(d.value)+"&live="+onlyLive);
  const j=await r.json().catch(()=>({}));
  if(!r.ok){st.className="card err";st.textContent=(j.error||"ผิดพลาด")+(j.retryAfterSec?" รอ "+j.retryAfterSec+"s":"");list.innerHTML="";return;}
  st.textContent=(j.source||"api")+" • "+(j.fixtures?.length||0)+" คู่ • เหลือ "+(j.remainingRequests??"-");
  list.innerHTML=(j.fixtures||[]).map(m=>'<div class="card"><div style="font-size:11px;color:#a1a1aa;margin-bottom:6px">'+esc(m.league?.country)+' • '+esc(m.league?.name)+'</div><div class="grid"><div class="team">'+(m.home?.logo?'<img src="'+esc(m.home.logo)+'">':'')+'<span>'+esc(m.home?.name)+'</span></div><div class="sc">'+(m.home?.goals??"-")+' - '+(m.away?.goals??"-")+'<div class="'+(m.isLive?'live':'')+'" style="font-size:10px">'+(m.isLive?(m.elapsed||"")+"' LIVE":esc(m.statusShort||"NS"))+'</div></div><div class="team away"><span>'+esc(m.away?.name)+'</span>'+(m.away?.logo?'<img src="'+esc(m.away.logo)+'">':'')+'</div></div></div>').join("")||'<div class="card">ไม่พบคู่แข่ง</div>';
}
all.onclick=()=>{onlyLive=false;all.className="on";live.className="";load()};
live.onclick=()=>{onlyLive=true;live.className="on";all.className="";load()};
d.onchange=ref.onclick=load; load();
</script></body></html>`;

http.createServer(async (req, res) => {
  const u = new URL(req.url, `http://localhost:${PORT}`);
  if (u.pathname === "/") {
    res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
    return res.end(HTML);
  }
  if (u.pathname !== "/api/fixtures") {
    res.writeHead(404); return res.end("Not found");
  }

  const date = /^\d{4}-\d{2}-\d{2}$/.test(u.searchParams.get("date") || "") ? u.searchParams.get("date") : todayTH();
  const liveOnly = u.searchParams.get("live") === "true";
  const key = `${date}|${liveOnly}`;
  const now = Date.now();

  if (now < blockedUntil) {
    const retryAfterSec = Math.ceil((blockedUntil - now) / 1000);
    res.writeHead(429, { "Content-Type": "application/json", "Retry-After": String(retryAfterSec) });
    return res.end(JSON.stringify({ error: "Rate limit active", retryAfterSec }));
  }

  const hit = cache.get(key);
  if (hit && now - hit.t < CACHE_TTL_MS) {
    res.writeHead(200, { "Content-Type": "application/json" });
    return res.end(JSON.stringify({ source: "cache", fixtures: hit.fixtures, remainingRequests: hit.rem }));
  }

  const apiUrl = new URL("https://v3.football.api-sports.io/fixtures");
  apiUrl.searchParams.set("date", date);
  apiUrl.searchParams.set("timezone", "Asia/Bangkok");
  if (liveOnly) apiUrl.searchParams.set("live", "all");

  try {
    const up = await fetch(apiUrl, { headers: { "x-apisports-key": API_KEY } });
    const rem = up.headers.get("x-ratelimit-remaining");
    if (up.status === 429) {
      blockedUntil = now + 60000;
      res.writeHead(429, { "Content-Type": "application/json", "Retry-After": "60" });
      return res.end(JSON.stringify({ error: "API rate limit 429", retryAfterSec: 60 }));
    }
    const data = await up.json();
    if (!up.ok || (data.errors && Object.keys(data.errors).length)) {
      res.writeHead(502, { "Content-Type": "application/json" });
      return res.end(JSON.stringify({ error: "API error", details: data.errors || up.status }));
    }
    const fixtures = (data.response || []).map(x => ({
      id: x.fixture?.id,
      statusShort: x.fixture?.status?.short || "NS",
      elapsed: x.fixture?.status?.elapsed ?? null,
      isLive: ["1H","2H","HT","ET","BT","P","LIVE"].includes(x.fixture?.status?.short),
      league: { name: x.league?.name || "", country: x.league?.country || "", logo: x.league?.logo || "" },
      home: { name: x.teams?.home?.name || "", logo: x.teams?.home?.logo || "", goals: x.goals?.home ?? null },
      away: { name: x.teams?.away?.name || "", logo: x.teams?.away?.logo || "", goals: x.goals?.away ?? null }
    }));
    cache.set(key, { t: now, fixtures, rem: rem ? Number(rem) : null });
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ source: "live", fixtures, remainingRequests: rem ? Number(rem) : null }));
  } catch (e) {
    res.writeHead(502, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ error: e.message }));
  }
}).listen(PORT, () => console.log("http://localhost:" + PORT));
