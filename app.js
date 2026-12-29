/* TAHT AMRK — shared site script. Every block checks for its own markup, so one file serves all pages. */
const $ = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];
const ROOT = document.documentElement;
const CALM = ROOT.classList.contains("calm");
const FINE = matchMedia("(pointer:fine)").matches;
const waLink = (num, msg) => "https://wa.me/" + num + "?text=" + encodeURIComponent(msg);
const waMsg = s => `السلام عليكم، أبغى خدمة في قطاع ${s.name}.`;
const lerp = (a,b,t) => a + (b-a)*t;
const clamp = (v,a=0,b=1) => Math.min(b, Math.max(a, v));
const D = new Date();

/* ================= PARTICLE STAGE (home) ================= */
const cv = $("#pc");
let W = 0, H = 0, DPR = 1, parts = [], shapes = [], shapeIdx = 0, stageVisible = !!cv, ctx = null, morphTimer;
const mouse = {x:-9999, y:-9999, down:false};
const LOGO = new Image();
const DEFS = [{img:true}, {word:"تحت أمرك"}, ...SECTORS.map(s => ({word:s.word, s}))];
function shuffle(pts){ for (let i = pts.length - 1; i > 0; i--){ const j = Math.random()*(i+1)|0; [pts[i],pts[j]] = [pts[j],pts[i]]; } return pts; }
function offscreen(){ const off = document.createElement("canvas"); off.width = W; off.height = H; return off.getContext("2d", {willReadFrequently:true}); }
function sampleWord(word){
  const o = offscreen();
  let fs = Math.min(W * (word === "تحت أمرك" ? .2 : .24), H * .7);
  const setF = () => o.font = `800 ${fs}px Almarai, Cairo, Tahoma, sans-serif`;
  setF(); o.direction = "rtl";
  while (o.measureText(word).width > W * .86){ fs *= .93; setF(); }
  o.textAlign = "center"; o.textBaseline = "middle"; o.fillStyle = "#fff";
  o.fillText(word, W/2, H*.47);
  const data = o.getImageData(0,0,W,H).data, gap = W < 700 ? 4 : 5, pts = [];
  for (let y = 0; y < H; y += gap) for (let x = 0; x < W; x += gap)
    if (data[(y*W + x)*4 + 3] > 140) pts.push([x + (Math.random()-.5), y + (Math.random()-.5), null]);
  return shuffle(pts);
}
function sampleLogo(){
  if (!LOGO.complete || !LOGO.naturalWidth) return null;
  try{
    const o = offscreen();
    let h = H * .86, w = h * LOGO.naturalWidth / LOGO.naturalHeight;
    if (w > W * .8){ w = W * .8; h = w * LOGO.naturalHeight / LOGO.naturalWidth; }
    o.drawImage(LOGO, (W - w)/2, H*.47 - h/2, w, h);
    const data = o.getImageData(0,0,W,H).data, gap = W < 700 ? 4 : 5, pts = [];
    for (let y = 0; y < H; y += gap) for (let x = 0; x < W; x += gap){
      const k = (y*W + x)*4;
      if (data[k+3] > 150){ const r = data[k], g = data[k+1]; pts.push([x + (Math.random()-.5), y + (Math.random()-.5), r > 140 && g < 110]); }
    }
    return shuffle(pts);
  } catch(e){ return null; }
}
function buildStage(){
  if (!cv) return;
  DPR = Math.min(devicePixelRatio || 1, 2);
  W = cv.clientWidth; H = cv.clientHeight;
  if (!W || !H) return;
  cv.width = W*DPR; cv.height = H*DPR; ctx.setTransform(DPR,0,0,DPR,0,0);
  shapes = DEFS.map(d => d.img ? sampleLogo() : sampleWord(d.word));
  const n = Math.max(...shapes.filter(Boolean).map(s => s.length));
  while (parts.length < n) parts.push({x:Math.random()*W, y:Math.random()*H, vx:0, vy:0, hx:0, hy:0,
    s: 1.3 + Math.random()*1.5, rnd: Math.random() < .22, red:false, tw: Math.random()*6.28});
  parts.length = n;
  if (!shapes[shapeIdx]) shapeIdx = 1;
  setShape(shapeIdx, true);
}
function setShape(k, instant){
  while (!shapes[k]) k = (k + 1) % DEFS.length;
  shapeIdx = k; const pts = shapes[k];
  parts.forEach((p,i) => {
    const t = pts[i % pts.length];
    p.hx = t[0]; p.hy = t[1]; p.red = t[2] === null ? p.rnd : t[2];
    if (!instant){ p.vx += (Math.random()-.5)*18; p.vy += (Math.random()-.5)*18; }
  });
  const cap = $("#cap"), def = DEFS[k];
  if (!cap) return;
  cap.classList.add("swap");
  setTimeout(() => {
    if (def.img){ $("#cap-code").textContent = "✓"; $("#cap-txt").textContent = FINE ? "مرّر الماوس على الشعار، أو اضغط عليه" : "المس الشعار وحرّك إصبعك عليه"; }
    else if (!def.s){ $("#cap-code").textContent = "✓"; $("#cap-txt").textContent = "قل لنا وش تحتاج، والباقي علينا"; }
    else { $("#cap-code").textContent = def.s.code; $("#cap-txt").textContent = `${def.s.word} تحت أمرك: ${def.s.name}`; }
    cap.classList.remove("swap");
  }, 300);
}
function drawStage(t){
  if (!cv || !stageVisible || !W) return;
  ctx.clearRect(0,0,W,H);
  const R = W < 700 ? 70 : 120;
  for (const p of parts){
    let ax = (p.hx - p.x) * .055, ay = (p.hy - p.y) * .055;
    const dx = p.x - mouse.x, dy = p.y - mouse.y, d2 = dx*dx + dy*dy;
    if (d2 < R*R){ const d = Math.sqrt(d2) || 1, f = (R - d) / R * (mouse.down ? 14 : 5.5); ax += dx/d*f; ay += dy/d*f; }
    p.vx = (p.vx + ax) * .82; p.vy = (p.vy + ay) * .82;
    p.x += p.vx; p.y += p.vy;
    const sp = Math.min(1, Math.hypot(p.vx,p.vy) / 6);
    ctx.fillStyle = p.red ? `rgba(230,40,50,${.88 + sp*.12})` : `rgba(235,235,238,${.72 + .28*Math.sin(t*.002 + p.tw)})`;
    const s = p.s + sp*1.2;
    ctx.fillRect(p.x - s/2, p.y - s/2, s, s);
  }
}
function startMorph(){
  if (CALM || !cv) return;
  clearInterval(morphTimer);
  morphTimer = setInterval(() => setShape((shapeIdx + 1) % DEFS.length), shapeIdx === 0 ? 4200 : 3200);
}
if (cv){
  ctx = cv.getContext("2d");
  LOGO.src = cv.dataset.logo || "/logo-metal.png";
  cv.addEventListener("pointermove", e => { const r = cv.getBoundingClientRect(); mouse.x = e.clientX - r.left; mouse.y = e.clientY - r.top; });
  cv.addEventListener("pointerleave", () => { mouse.x = mouse.y = -9999; mouse.down = false; });
  cv.addEventListener("pointerdown", e => { mouse.down = true; const r = cv.getBoundingClientRect(); mouse.x = e.clientX - r.left; mouse.y = e.clientY - r.top; });
  addEventListener("pointerup", () => { mouse.down = false; });
  cv.addEventListener("click", () => { setShape((shapeIdx + 1) % DEFS.length); startMorph(); });
  let rsz; addEventListener("resize", () => { clearTimeout(rsz); rsz = setTimeout(buildStage, 200); });
}

/* ================= TAPES ================= */
const fillTape = (el, items) => { if (!el) return; const html = items.map(x => `<span>${x}</span>`).join(""); el.innerHTML = html + html; };
fillTape($("#tape-a"), SECTORS.map(s => `${s.word} تحت أمرك`).concat(SECTORS.map(s => s.name)));
fillTape($("#tape-b"), SECTORS.flatMap(s => s.services.slice(0,3)));

/* ================= TICKET (home) ================= */
const ticketEl = $("#ticket");
let ticketFired = !ticketEl, setTicket = () => {};
if (ticketEl){
  const counters = {};
  SECTORS.forEach((s,i) => counters[s.code] = 100 + ((D.getDate()*7 + i*13) % 60));
  $("#t-date").textContent = D.toLocaleDateString("en-GB");
  const chips = $("#chips");
  SECTORS.forEach((s,i) => {
    const b = document.createElement("button");
    b.type = "button"; b.className = "chip mag"; b.dataset.i = i;
    b.setAttribute("aria-pressed", i===0 ? "true" : "false");
    b.innerHTML = `<i>${s.code}</i>${s.name}`;
    b.addEventListener("click", () => setTicket(i, true));
    chips.appendChild(b);
  });
  let rollTimer, stampTimer;
  const rollNumber = (code, target) => {
    const out = $("#t-no");
    if (CALM){ out.textContent = `${code}-${target}`; return; }
    clearInterval(rollTimer); let n = 0;
    rollTimer = setInterval(() => { n++; out.textContent = `${code}-${n < 12 ? 100 + Math.floor(Math.random()*899) : target}`; if (n >= 12) clearInterval(rollTimer); }, 45);
  };
  setTicket = (i, animate) => {
    const s = SECTORS[i];
    counters[s.code]++;
    chips.querySelectorAll(".chip").forEach(c => c.setAttribute("aria-pressed", c.dataset.i == i ? "true" : "false"));
    $("#t-sector").textContent = s.name;
    $("#t-list").innerHTML = s.services.slice(0,4).map((x,k) => `<li style="--i:${k}">${x}</li>`).join("");
    $("#t-phone").href = "tel:" + s.tel;
    $("#t-phone-txt").textContent = s.txt;
    $("#t-wa").href = waLink(s.wa, waMsg(s));
    $("#t-more").href = s.url;
    const st = $("#stamp");
    if (animate && !CALM){
      ticketEl.classList.remove("print","shake","wait"); st.classList.remove("hit"); void ticketEl.offsetWidth; ticketEl.classList.add("print");
      rollNumber(s.code, counters[s.code]);
      clearTimeout(stampTimer);
      stampTimer = setTimeout(() => { st.classList.add("hit"); setTimeout(() => { ticketEl.classList.remove("print"); void ticketEl.offsetWidth; ticketEl.classList.add("shake"); }, 260); }, 1150);
    } else {
      ticketEl.classList.remove("wait"); st.classList.add("hit");
      $("#t-no").textContent = `${s.code}-${counters[s.code]}`;
    }
  };
  setTicket(0, false);
  if (!CALM){ ticketEl.classList.add("wait"); $("#stamp").classList.remove("hit"); }
}

/* ================= CATALOG FILTER (services + sector pages) ================= */
const grid = $("#svc-grid");
if (grid){
  const cards = $$("#svc-grid .pc"), catsEl = $("#cats"), qEl = $("#svc-q"), empty = $("#svc-empty"), countEl = $("#svc-shown");
  const norm = t => t.replace(/[أإآ]/g,"ا").replace(/ة/g,"ه").replace(/ى/g,"ي").replace(/[ًٌٍَُِّْـ]/g,"").toLowerCase();
  cards.forEach(c => c._t = norm(c.textContent));
  let catSel = "all";
  const fromHash = () => { const h = decodeURIComponent(location.hash.slice(1)); if (h && catsEl && catsEl.querySelector(`[data-id="${h}"]`)) catSel = h; };
  const apply = () => {
    const q = qEl ? norm(qEl.value.trim()) : "";
    let n = 0;
    grid.classList.remove("anim"); void grid.offsetWidth; grid.classList.add("anim");
    cards.forEach(c => {
      const ok = (catSel === "all" || c.dataset.cat === catSel) && (!q || c._t.includes(q));
      c.hidden = !ok;
      if (ok) c.style.setProperty("--k", Math.min(n++, 16));
    });
    if (empty) empty.hidden = n > 0;
    if (countEl) countEl.textContent = n;
    if (catsEl) catsEl.querySelectorAll(".cat").forEach(x => x.setAttribute("aria-pressed", x.dataset.id === catSel ? "true" : "false"));
  };
  if (catsEl) catsEl.addEventListener("click", e => {
    const b = e.target.closest(".cat"); if (!b) return;
    catSel = b.dataset.id;
    history.replaceState(null, "", catSel === "all" ? location.pathname : "#" + catSel);
    apply();
  });
  if (qEl) qEl.addEventListener("input", apply);
  addEventListener("hashchange", () => { fromHash(); apply(); });
  fromHash(); if (catSel !== "all" || (qEl && qEl.value)) apply();
}

/* ================= RAIL ================= */
$$(".rail-wrap").forEach(w => {
  const r = w.querySelector(".rail"), step = () => r.clientWidth * .8;
  w.querySelector(".nx")?.addEventListener("click", () => r.scrollBy({left: -step(), behavior: "smooth"}));
  w.querySelector(".pv")?.addEventListener("click", () => r.scrollBy({left: step(), behavior: "smooth"}));
});

/* ================= FAQ ================= */
$$(".qa").forEach(d => {
  d.querySelector("summary").addEventListener("click", e => {
    e.preventDefault();
    const group = d.closest(".faq") || document;
    if (d.open){ d.classList.remove("opened"); setTimeout(() => d.open = false, CALM ? 0 : 450); }
    else { group.querySelectorAll(".qa[open]").forEach(o => { o.classList.remove("opened"); setTimeout(() => o.open = false, CALM ? 0 : 450); }); d.open = true; requestAnimationFrame(() => d.classList.add("opened")); }
  });
});
const starsEl = $("#stars");
if (starsEl){ if ("IntersectionObserver" in window){ const so = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting){ starsEl.classList.add("in"); so.disconnect(); } }), {threshold:.4}); so.observe(starsEl); } else starsEl.classList.add("in"); }

/* ================= MENU ================= */
const menu = $("#menu"), burger = $("#burger");
function setMenu(open){
  menu.classList.toggle("open", open);
  burger.setAttribute("aria-expanded", open);
  ROOT.style.overflow = open ? "hidden" : "";
  if (open) setTimeout(() => $("#menu-close").focus(), 50); else burger.focus({preventScroll:true});
}
burger.addEventListener("click", () => setMenu(true));
$("#menu-close").addEventListener("click", () => setMenu(false));
menu.querySelectorAll("a").forEach(a => a.addEventListener("click", () => setMenu(false)));
addEventListener("keydown", e => { if (e.key === "Escape" && menu.classList.contains("open")) setMenu(false); });
$$(".dd").forEach(dd => {
  const t = dd.querySelector(".dd-t");
  t.addEventListener("click", e => { e.preventDefault(); dd.classList.toggle("open"); t.setAttribute("aria-expanded", dd.classList.contains("open")); });
  document.addEventListener("click", e => { if (!dd.contains(e.target)){ dd.classList.remove("open"); t.setAttribute("aria-expanded", "false"); } });
});

/* ================= FORM ================= */
$$(".yr").forEach(e => e.textContent = D.getFullYear());
const form = $("#req");
if (form){
  const fs = $("#f-sector"), fv = $("#f-svc");
  fs.innerHTML = SECTORS.map((s,i) => `<option value="${i}">${s.name}</option>`).join("");
  const fillServices = () => { const s = SECTORS[fs.value]; fv.innerHTML = s.services.map(x => `<option>${x}</option>`).join("") + `<option>خدمة أخرى</option>`; };
  const pre = new URLSearchParams(location.search).get("sector");
  const pi = SECTORS.findIndex(s => s.code === pre);
  if (pi >= 0) fs.value = pi;
  fs.addEventListener("change", fillServices); fillServices();
  form.addEventListener("submit", e => {
    e.preventDefault();
    const name = $("#f-name").value.trim(), phone = $("#f-phone").value.trim(), err = $("#f-err");
    const fail = (msg, el) => { err.textContent = msg; el.focus(); form.classList.remove("shakex"); void form.offsetWidth; form.classList.add("shakex"); };
    if (!name) return fail("اكتب اسمك عشان نعرف نخاطبك.", $("#f-name"));
    if (!/^[0-9+\s]{9,15}$/.test(phone)) return fail("اكتب رقم جوال صحيح، مثل 05xxxxxxxx.", $("#f-phone"));
    err.textContent = "";
    const s = SECTORS[fs.value], note = $("#f-note").value.trim();
    const msg = `السلام عليكم، طلب خدمة جديد\nالاسم: ${name}\nالجوال: ${phone}\nالقطاع: ${s.name}\nالخدمة: ${fv.value}` + (note ? `\nالتفاصيل: ${note}` : "");
    const a = $("#f-link"); a.href = waLink(s.wa, msg); a.hidden = false; a.className = "btn btn-line"; a.textContent = "اضغط هنا لفتح واتساب"; a.click();
  });
}

/* ================= REVEAL ================= */
const io = "IntersectionObserver" in window ? new IntersectionObserver(entries => {
  entries.forEach(en => { if (en.isIntersecting){ en.target.classList.add(en.target.classList.contains("split") ? "lines-in" : "in"); io.unobserve(en.target); } });
}, {threshold:.12, rootMargin:"0px 0px -6% 0px"}) : null;
function revealAll(){
  const els = $$("[data-r], .split, #bigstamp");
  if (!io || CALM){ els.forEach(e => e.classList.add("in","lines-in")); return; }
  els.forEach(e => io.observe(e));
}

/* ================= INTRO ================= */
function startPage(){
  const c = $("#curtain"); if (c) c.classList.add("gone");
  $$(".hero .split, .phero .split, #h1").forEach(e => e.classList.add("lines-in"));
  $$(".hero [data-r], .phero [data-r]").forEach(e => e.classList.add("in"));
  revealAll(); startMorph();
  try{ sessionStorage.setItem("ta-seen", "1"); }catch(e){}
}
(async () => {
  const firstVisit = !ROOT.classList.contains("seen");
  const waitFor = Promise.race([Promise.all([document.fonts ? document.fonts.load('800 100px Almarai') : null, cv && LOGO.decode ? LOGO.decode().catch(() => {}) : null]), new Promise(r => setTimeout(r, firstVisit ? 1800 : 700))]);
  if (!CALM && firstVisit && $("#pct")){
    const pct = $("#pct"); let v = 0;
    const pi = setInterval(() => { v = Math.min(100, v + 4 + Math.random()*9); pct.textContent = String(Math.floor(v)).padStart(3,"0"); if (v >= 100) clearInterval(pi); }, 60);
  }
  await waitFor;
  buildStage();
  if (CALM){ startPage(); drawStage(0); return; }
  if (cv) parts.forEach(p => { const a = Math.random()*6.28, r = Math.max(W,H); p.x = W/2 + Math.cos(a)*r; p.y = H/2 + Math.sin(a)*r; });
  setTimeout(startPage, firstVisit ? 1500 : 60);
})();

/* ================= CURSOR / MAGNETIC / TILT ================= */
const dot = $("#cur"), ring = $("#ring");
let mx = innerWidth/2, my = innerHeight/2, rx = mx, ry = my;
if (FINE && !CALM){
  addEventListener("mousemove", e => { mx = e.clientX; my = e.clientY; dot.classList.add("live"); ring.classList.add("live"); });
  document.addEventListener("mouseover", e => ring.classList.toggle("big", !!e.target.closest("a, button, select, input, textarea")));
  $$(".mag").forEach(el => {
    el.addEventListener("mousemove", e => { const r = el.getBoundingClientRect(); el.style.transform = `translate(${(e.clientX - r.left - r.width/2)*.3}px, ${(e.clientY - r.top - r.height/2)*.4}px)`; });
    el.addEventListener("mouseleave", () => el.style.transform = "");
  });
  const disp = $("#dispenser"), tilt = $("#tilt");
  if (disp){
    disp.addEventListener("mousemove", e => { const r = disp.getBoundingClientRect(); tilt.style.transform = `rotateY(${((e.clientX - r.left)/r.width - .5)*14}deg) rotateX(${-((e.clientY - r.top)/r.height - .5)*10}deg)`; });
    disp.addEventListener("mouseleave", () => tilt.style.transform = "");
  }
  $$(".bt").forEach(el => {
    el.addEventListener("mousemove", e => { const r = el.getBoundingClientRect(); el.style.setProperty("--mx", ((e.clientX - r.left)/r.width*100) + "%"); el.style.setProperty("--my", ((e.clientY - r.top)/r.height*100) + "%"); });
  });
}

/* ================= MAIN LOOP ================= */
const bar = $("#top-bar"), prog = $("#progress"), mbar = $("#mbar");
const heroEl = $(".hero, .phero"), g1 = $("#g1"), g2 = $("#g2");
const stackCards = $$("#stack .card"), counterSec = $("#counter"), bigl = $(".phero .bigcode");
let lastY = scrollY;
function frame(t){
  const y = scrollY, Hdoc = ROOT.scrollHeight - innerHeight;
  prog.style.transform = `scaleX(${Hdoc > 0 ? y/Hdoc : 0})`;
  const heroBottom = heroEl ? heroEl.getBoundingClientRect().bottom : 0;
  stageVisible = heroBottom > 0;
  bar.classList.toggle("solid", heroBottom < 80);
  mbar.classList.toggle("show", heroBottom < innerHeight*.6);
  drawStage(t);
  if (!CALM){
    bar.classList.toggle("hide", y > lastY + 2 && y > 400 && !menu.classList.contains("open"));
    if (y < lastY - 2) bar.classList.remove("hide");
    lastY = y;
    if (bigl && heroBottom > 0) bigl.style.transform = `translateY(${y * .25}px)`;
    if (g1){
      const gr = g1.parentElement.getBoundingClientRect();
      const gp = (innerHeight - gr.top) / (innerHeight + gr.height);
      g1.style.transform = `translateX(${(gp - .5) * 700}px)`;
      g2.style.transform = `translateX(${(.5 - gp) * 700}px)`;
    }
    stackCards.forEach((c,k) => {
      const next = stackCards[k+1];
      if (!next){ c.style.transform = ""; return; }
      const nr = next.getBoundingClientRect(), cr = c.getBoundingClientRect();
      const over = clamp((cr.bottom - nr.top) / cr.height);
      c.style.transform = `scale(${1 - over*.06})`;
      c.style.filter = `brightness(${1 - over*.35})`;
    });
    if (!ticketFired && counterSec.getBoundingClientRect().top < innerHeight*.55){ ticketFired = true; setTicket(0, true); }
    if (FINE){
      rx = lerp(rx, mx, .18); ry = lerp(ry, my, .18);
      dot.style.transform = `translate(${mx}px, ${my}px)`;
      ring.style.transform = `translate(${rx}px, ${ry}px)`;
      const under = document.elementFromPoint(mx, my);
      ring.classList.toggle("dark", !!(under && under.closest(".on-dark, .t-red, .t-black, .tape, .dark, .cta, .phero")));
    }
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
