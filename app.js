/* TAHT AMRK — shared site script. Every block checks for its own markup, so one file serves all pages. */
const $ = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];
const ROOT = document.documentElement;
const CALM = ROOT.classList.contains("calm");
const FINE = matchMedia("(pointer:fine)").matches;
const waLink = (num, msg) => "https://wa.me/" + num + "?text=" + encodeURIComponent(msg);
const fmt = (str, o) => str.replace(/\{(\w+)\}/g, (m, k) => o[k] ?? m);
const waMsg = s => fmt(T.wa_sector, {s: s.name});
const FONT = getComputedStyle(ROOT).getPropertyValue("--display").trim() || "Almarai, sans-serif";
const RTL = DIR === "rtl";
const lerp = (a,b,t) => a + (b-a)*t;
const clamp = (v,a=0,b=1) => Math.min(b, Math.max(a, v));
const D = new Date();

/* ================= LED QUEUE BOARD (home hero) =================
   A dot-matrix display like the number screens in a service office. Every dot is drawn; lit ones glow.
   Frames change with a right-to-left scan, the ticker underneath scrolls the "now serving" line. */
const cv = $("#pc");
let stageVisible = !!cv, buildStage = () => {}, drawStage = () => {}, startMorph = () => {};
if (cv){
  const ctx = cv.getContext("2d");
  const tk = $("#tk"), tctx = tk.getContext("2d");
  const LOGO = new Image(); LOGO.src = cv.dataset.logo || "/logo-metal.png";
  const LIT = [255,46,58], WARM = [255,238,228];
  let W, H, DPR, P, cols, rows, ox, oy, cur, tgt, col, sw, frames = [], fi = 0, timer, hov = -1;
  let tNext = "", tW, tH, tP, tRows, tCols, tBits = null, tLen = 0, tOff = 0, tMsg = "";
  const mouse = {x:-1e4, y:-1e4};
  const num = () => { const n = 100 + ((D.getHours()*37 + D.getMinutes()) % 800); return n; };
  let serial = num();
  const sprite = (rgb, r, glow) => {
    const c = document.createElement("canvas"), s = Math.ceil(r*2 + glow*2); c.width = c.height = s;
    const g = c.getContext("2d"), m = s/2;
    if (glow){ const gr = g.createRadialGradient(m,m,0,m,m,m); gr.addColorStop(0,`rgba(${rgb},.55)`); gr.addColorStop(1,`rgba(${rgb},0)`); g.fillStyle = gr; g.fillRect(0,0,s,s); }
    g.fillStyle = `rgb(${rgb})`; g.beginPath(); g.arc(m,m,r,0,7); g.fill();
    return c;
  };
  let sprR, sprW, sprT;
  function sample(draw){
    const o = document.createElement("canvas"); o.width = cols; o.height = rows;
    const g = o.getContext("2d", {willReadFrequently:true});
    draw(g, cols, rows);
    const d = g.getImageData(0,0,cols,rows).data, out = new Uint8Array(cols*rows);
    for (let i = 0; i < cols*rows; i++){
      const a = d[i*4+3]; if (a < 120) continue;
      out[i] = (d[i*4] > 150 && d[i*4+1] < 120) ? 1 : (d[i*4] > 170 ? 2 : 1);   // 1 red, 2 warm white
    }
    return out;
  }
  function textFrame(txt, color, scale = .78){
    return sample((g,w,h) => {
      let fs = h*scale; g.direction = DIR; g.textAlign = "center"; g.textBaseline = "middle";
      const f = () => g.font = `800 ${fs}px ${FONT}`; f();
      while (g.measureText(txt).width > w*.9) { fs *= .94; f(); }
      g.fillStyle = color; g.fillText(txt, w/2, h*.54);
    });
  }
  function logoFrame(){
    if (!LOGO.naturalWidth) return null;
    try{ return sample((g,w,h) => { let lh = h*.92, lw = lh*LOGO.naturalWidth/LOGO.naturalHeight; if (lw > w*.9){ lw = w*.9; lh = lw*LOGO.naturalHeight/LOGO.naturalWidth; } g.drawImage(LOGO,(w-lw)/2,(h-lh)/2,lw,lh); }); }
    catch(e){ return null; }
  }
  function makeFrames(){
    frames = [];
    const lg = logoFrame();
    if (lg) frames.push({bits: lg, msg: T.tk_welcome, code:"✓", cap: T.brand});
    frames.push({bits: textFrame(T.brand, "#ff2e3a"), msg: T.tk_slogan, code:"✓", cap: T.cap_slogan});
    SECTORS.forEach(s => {
      frames.push({number: true, s, msg: "", code: s.code, cap: s.name});
      frames.push({bits: textFrame(s.word, "#fff0e8"), s, msg: fmt(T.tk_word, {w: s.word, s: s.name}), code: s.code, cap: fmt(T.cap_word, {w: s.word})});
    });
  }
  function frameBits(f){
    if (!f.number) return f.bits;
    serial++;
    f.msg = fmt(T.tk_number, {n: `${f.s.code}-${serial}`, s: f.s.name});
    f.bits = textFrame(`${f.s.code}-${serial}`, "#ff2e3a", .86);
    return f.bits;
  }
  function setTicker(msg){
    if (msg === tMsg) return; tMsg = msg;
    const o = document.createElement("canvas"), g = o.getContext("2d", {willReadFrequently:true});
    const fs = tRows*.9; g.font = `700 ${fs}px ${FONT}`; g.direction = DIR;
    const w = Math.ceil(g.measureText(msg).width) + 4; o.width = w; o.height = tRows;
    g.font = `700 ${fs}px ${FONT}`; g.direction = DIR; g.textAlign = RTL ? "right" : "left"; g.textBaseline = "middle"; g.fillStyle = "#fff";
    g.fillText(msg, RTL ? w-2 : 2, tRows*.56);
    const d = g.getImageData(0,0,w,tRows).data; tBits = new Uint8Array(w*tRows);
    for (let i = 0; i < w*tRows; i++) tBits[i] = d[i*4+3] > 110 ? 1 : 0;
    tLen = w; tOff = RTL ? Math.round(tCols*.85) - tLen : -Math.round(tCols*.15);   // enters from the left, moves right: Arabic reads in from its first word
  }
  function show(k){
    fi = (k + frames.length) % frames.length;
    const f = frames[fi], bits = frameBits(f), t0 = performance.now();
    for (let c = 0; c < cols; c++) sw[c] = t0 + (cols-1-c)/cols * (CALM ? 0 : 520);
    tgt.set(bits);
    if (f.msg) tNext = f.msg;
    if (!tBits) setTicker(tNext);
    const cap = $("#cap");
    cap.classList.add("swap");
    setTimeout(() => { $("#cap-code").textContent = f.code; $("#cap-txt").textContent = f.cap; cap.classList.remove("swap"); }, 260);
  }
  buildStage = () => {
    DPR = Math.min(devicePixelRatio || 1, 2);
    W = cv.clientWidth; H = cv.clientHeight; if (!W || !H) return;
    P = W < 600 ? 6 : W < 1000 ? 8 : 9;
    cols = Math.floor(W/P); rows = Math.floor(H/P); ox = (W - cols*P)/2 + P/2; oy = (H - rows*P)/2 + P/2;
    cv.width = W*DPR; cv.height = H*DPR; ctx.setTransform(DPR,0,0,DPR,0,0);
    cur = new Float32Array(cols*rows); col = new Uint8Array(cols*rows); tgt = new Uint8Array(cols*rows); sw = new Float64Array(cols);
    const r = P*.36;
    sprR = sprite(LIT.join(","), r, P*.9); sprW = sprite(WARM.join(","), r, P*.9);
    // unlit dots go into the canvas background once
    const bg = document.createElement("canvas"); bg.width = W*DPR; bg.height = H*DPR; const b = bg.getContext("2d"); b.scale(DPR,DPR);
    b.fillStyle = "#1d0709"; for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++){ b.beginPath(); b.arc(ox + x*P, oy + y*P, r, 0, 7); b.fill(); }
    cv.style.backgroundImage = `url(${bg.toDataURL()})`; cv.style.backgroundSize = "100% 100%";
    // ticker
    tW = tk.clientWidth; tH = tk.clientHeight; tP = W < 600 ? 3 : 4;
    tCols = Math.floor(tW/tP); tRows = Math.floor(tH/tP);
    tk.width = tW*DPR; tk.height = tH*DPR; tctx.setTransform(DPR,0,0,DPR,0,0);
    sprT = sprite("255,170,60", tP*.4, tP*.7);
    const tb = document.createElement("canvas"); tb.width = tW*DPR; tb.height = tH*DPR; const t2 = tb.getContext("2d"); t2.scale(DPR,DPR);
    t2.fillStyle = "#1c1206"; for (let y = 0; y < tRows; y++) for (let x = 0; x < tCols; x++){ t2.beginPath(); t2.arc(x*tP + tP/2, y*tP + tP/2, tP*.4, 0, 7); t2.fill(); }
    tk.style.backgroundImage = `url(${tb.toDataURL()})`; tk.style.backgroundSize = "100% 100%";
    tMsg = ""; tBits = null;
    makeFrames(); show(fi);
  };
  let last = 0;
  drawStage = t => {
    if (!stageVisible || !cols) return;
    ctx.clearRect(0,0,W,H);
    const R = P*7, mx = mouse.x, my = mouse.y, rr = sprR.width/2;
    for (let c = 0; c < cols; c++){
      const on = t >= sw[c];
      const x = ox + c*P;
      for (let y = 0; y < rows; y++){
        const i = y*cols + c;
        if (on && col[i] !== tgt[i]){ col[i] = tgt[i]; }
        const want = col[i] ? 1 : 0;
        let v = cur[i] += (want - cur[i]) * (want ? .45 : .18);
        const px = oy + y*P, dx = x - mx, dy = px - my, d2 = dx*dx + dy*dy;
        let torch = 0;
        if (d2 < R*R) torch = (1 - Math.sqrt(d2)/R) * .55;
        if (v < .03 && torch < .03) continue;
        if (v >= torch){ ctx.globalAlpha = Math.min(1, v); ctx.drawImage(col[i] === 2 ? sprW : sprR, x - rr, px - rr); }
        else { ctx.globalAlpha = torch; ctx.drawImage(sprR, x - rr, px - rr); }
      }
    }
    ctx.globalAlpha = 1;
    // ticker: one dot column per ~28ms
    if (tBits && t - last > 15){ last = t; tOff += W < 600 ? 1 : 2; if ((RTL && tOff > tCols) || (!RTL && tOff > tLen)){ if (tNext !== tMsg) setTicker(tNext); tOff = RTL ? -tLen : -tCols; } }
    if (tBits){
      tctx.clearRect(0,0,tW,tH); const tr = sprT.width/2;
      for (let c = 0; c < tCols; c++){
        // text column shown at screen column c: text right edge enters at the left of the display and travels right
        const k = RTL ? c - tOff : c + tOff;      // RTL text slides right, LTR text slides left
        if (k < 0 || k >= tLen) continue;
        for (let y = 0; y < tRows; y++) if (tBits[y*tLen + k]) tctx.drawImage(sprT, c*tP + tP/2 - tr, y*tP + tP/2 - tr);
      }
    }
  };
  startMorph = () => {
    clearInterval(timer);
    if (CALM) return;
    timer = setInterval(() => { if (stageVisible && !document.hidden) show(fi + 1); }, 2900);
  };
  cv.addEventListener("pointermove", e => { const r = cv.getBoundingClientRect(); mouse.x = e.clientX - r.left; mouse.y = e.clientY - r.top; });
  cv.addEventListener("pointerleave", () => { mouse.x = mouse.y = -1e4; });
  cv.addEventListener("click", () => { show(fi + 1); startMorph(); });
  $("#board-next")?.addEventListener("click", () => { show(fi + 1); startMorph(); });
  let rsz, lastW = innerWidth; addEventListener("resize", () => { clearTimeout(rsz); rsz = setTimeout(() => { if (Math.abs(innerWidth - lastW) > 40 || !cols){ lastW = innerWidth; buildStage(); } }, 200); });
  LOGO.onload = () => { if (cols){ makeFrames(); show(0); } };
}

/* ================= TAPES ================= */
const fillTape = (el, items) => { if (!el) return; const html = items.map(x => `<span>${x}</span>`).join(""); el.innerHTML = html + html; };
fillTape($("#tape-a"), SECTORS.map(s => fmt(T.cap_word, {w: s.word})).concat(SECTORS.map(s => s.name)));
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

/* ================= CATALOG FILTER (services page) ================= */
const grid = $("#svc-grid");
if (grid){
  const items = $$("#svc-grid [data-item]"), boxes = $$("#svc-grid [data-box]"), catsEl = $("#cats"), qEl = $("#svc-q"), empty = $("#svc-empty"), countEl = $("#svc-shown");
  const norm = t => t.replace(/[أإآ]/g,"ا").replace(/ة/g,"ه").replace(/ى/g,"ي").replace(/[ًٌٍَُِّْـ]/g,"").toLowerCase();
  items.forEach(c => c._t = norm(c.textContent + " " + c.closest(".rc").querySelector(".rc-h b").textContent));
  let catSel = "all";
  const fromHash = () => { const h = decodeURIComponent(location.hash.slice(1)); if (h && catsEl && catsEl.querySelector(`[data-id="${h}"]`)) catSel = h; };
  const apply = () => {
    const q = qEl ? norm(qEl.value.trim()) : "";
    let n = 0;
    items.forEach(c => { const ok = (catSel === "all" || c.dataset.cat === catSel) && (!q || c._t.includes(q)); c.hidden = !ok; if (ok) n++; });
    boxes.forEach(b => b.hidden = !b.querySelector("[data-item]:not([hidden])"));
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
  fromHash(); apply();
}
const popR = $(".pop-r");
if (popR){ if ("IntersectionObserver" in window && !CALM){ const po = new IntersectionObserver(es => { if (es[0].isIntersecting){ popR.classList.add("in"); po.disconnect(); } }, {threshold:.25}); po.observe(popR); } else popR.classList.add("in"); }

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
  const fillServices = () => { const s = SECTORS[fs.value]; fv.innerHTML = s.services.map(x => `<option>${x}</option>`).join("") + `<option>${T.other_svc}</option>`; };
  const pre = new URLSearchParams(location.search).get("sector");
  const pi = SECTORS.findIndex(s => s.code === pre);
  if (pi >= 0) fs.value = pi;
  fs.addEventListener("change", fillServices); fillServices();
  form.addEventListener("submit", e => {
    e.preventDefault();
    const name = $("#f-name").value.trim(), phone = $("#f-phone").value.trim(), err = $("#f-err");
    const fail = (msg, el) => { err.textContent = msg; el.focus(); form.classList.remove("shakex"); void form.offsetWidth; form.classList.add("shakex"); };
    if (!name) return fail(T.err_name, $("#f-name"));
    if (!/^[0-9+\s]{9,15}$/.test(phone)) return fail(T.err_phone, $("#f-phone"));
    err.textContent = "";
    const s = SECTORS[fs.value], note = $("#f-note").value.trim();
    const msg = fmt(T.form_msg, {name, phone, sector: s.name + (LANG === "ar" ? "" : ` (${s.name_ar})`), svc: fv.value}) + (note ? `\n${T.form_details}: ${note}` : "") + (T.cart_msg_lang ? `\n${T.cart_msg_lang}` : "");
    const a = $("#f-link"); a.href = waLink(s.wa, msg); a.hidden = false; a.className = "btn btn-line"; a.textContent = T.open_wa; a.click();
  });
}


/* ================= LANGUAGE SWITCHER ================= */
$$(".lsw").forEach(w => {
  const t = w.querySelector(".lsw-t");
  t.addEventListener("click", e => { e.stopPropagation(); w.classList.toggle("open"); t.setAttribute("aria-expanded", w.classList.contains("open")); });
  document.addEventListener("click", e => { if (!w.contains(e.target)){ w.classList.remove("open"); t.setAttribute("aria-expanded", "false"); } });
  addEventListener("keydown", e => { if (e.key === "Escape"){ w.classList.remove("open"); t.setAttribute("aria-expanded", "false"); } });
});

/* ================= CART ================= */
const CART_KEY = "ta-cart";
let cart = [];
try { cart = JSON.parse(localStorage.getItem(CART_KEY) || "[]").filter(n => Number.isInteger(n)); } catch(e){}
let ITEMS = null;
const loadItems = () => ITEMS ? Promise.resolve(ITEMS) : fetch(`/i/${LANG}.json`).then(r => r.json()).then(j => (ITEMS = j)).catch(() => (ITEMS = {}));
const saveCart = () => { try { localStorage.setItem(CART_KEY, JSON.stringify(cart)); } catch(e){} };
const priceStr = p => p === null ? T.ask_price : p === 0 ? T.free : Array.isArray(p) ? fmt(T.range, {a: p[0], b: p[1]}) : `${Number(p).toLocaleString("en-US")} ${T.sar}`;
const cartEl = $("#cart"), cartList = $("#cart-list"), toastEl = $("#toast");
let toastT;
function toast(msg){ toastEl.textContent = msg; toastEl.classList.add("show"); clearTimeout(toastT); toastT = setTimeout(() => toastEl.classList.remove("show"), 1600); }
function syncCart(bump){
  $$(".cart-n").forEach(n => { n.textContent = cart.length; n.hidden = !cart.length; if (bump && !CALM){ n.classList.remove("bump"); void n.offsetWidth; n.classList.add("bump"); } });
  $("#cart-fab").hidden = !cart.length;
  $$("[data-add]").forEach(b => { const on = cart.includes(+b.dataset.add); b.classList.toggle("on", on); b.setAttribute("aria-pressed", on); });
}
function totals(){
  let lo = 0, hi = 0, ask = 0;
  cart.forEach(id => { const it = ITEMS[id]; if (!it) return; const p = it[1]; if (p === null) ask++; else if (Array.isArray(p)){ lo += p[0]; hi += p[1]; } else { lo += p; hi += p; } });
  const n = v => v.toLocaleString("en-US");
  return {txt: lo === hi ? `${n(lo)} ${T.sar}` : `${n(lo)}–${n(hi)} ${T.sar}`, ask, any: lo + hi > 0};
}
function renderCart(){
  return loadItems().then(() => {
    cart = cart.filter(id => ITEMS[id]);
    const x = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4 4l8 8M12 4l-8 8" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';
    cartList.innerHTML = cart.map(id => { const it = ITEMS[id]; return `<li><span class="ct">${it[0]}</span><b class="cp${it[1] === null ? " ask" : ""}">${priceStr(it[1])}</b><button type="button" data-rm="${id}" aria-label="${T.cart_remove}">${x}</button></li>`; }).join("");
    $("#cart-empty").hidden = cart.length > 0;
    const t = totals();
    $("#cart-sum").hidden = !cart.length;
    $("#cart-total").textContent = t.any ? t.txt : "—";
    $("#cart-ask").hidden = !t.ask;
    const send = $("#cart-send");
    send.setAttribute("aria-disabled", cart.length ? "false" : "true");
    if (cart.length){
      const allRe = cart.every(id => ITEMS[id][2] === 1);
      const lines = cart.map(id => { const it = ITEMS[id]; return `• ${it[0]}${LANG === "ar" ? "" : ` (${it[3]})`}: ${priceStr(it[1])}`; });
      const msg = [T.cart_msg_head, ...lines, "", fmt(T.cart_msg_total, {t: t.any ? t.txt : "—"}), T.cart_msg_lang].filter((l, i, a) => l !== "" || i < a.length - 1).join("\n").trim();
      send.href = waLink(allRe ? RE.wa : GEN.wa, msg);
    } else send.href = "#";
    syncCart(false); saveCart();
  });
}
function openCart(){ cartEl.hidden = false; ROOT.style.overflow = "hidden"; renderCart().then(() => cartEl.querySelector(".cart-x").focus()); }
function closeCart(){ cartEl.hidden = true; ROOT.style.overflow = ""; }
document.addEventListener("click", e => {
  const add = e.target.closest("[data-add]");
  if (add){
    const id = +add.dataset.add, k = cart.indexOf(id);
    if (k >= 0) cart.splice(k, 1); else { cart.push(id); toast(T.cart_added); }
    saveCart(); syncCart(k < 0);
    if (!cartEl.hidden) renderCart();
    return;
  }
  const rm = e.target.closest("[data-rm]");
  if (rm){ cart = cart.filter(id => id !== +rm.dataset.rm); renderCart(); return; }
  if (e.target.closest("[data-cart-close]")) closeCart();
});
$("#cart-btn").addEventListener("click", openCart);
$("#cart-fab").addEventListener("click", openCart);
$("#cart-clear").addEventListener("click", () => { cart = []; renderCart(); });
addEventListener("keydown", e => { if (e.key === "Escape" && !cartEl.hidden) closeCart(); });
addEventListener("storage", e => { if (e.key === CART_KEY){ try { cart = JSON.parse(e.newValue || "[]"); } catch(_){} syncCart(false); } });
syncCart(false);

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
  const waitFor = Promise.race([Promise.all([document.fonts ? document.fonts.load(`700 100px ${FONT}`, SECTORS.map(s => s.word).join(" ") + T.brand) : null, null]), new Promise(r => setTimeout(r, firstVisit ? 1800 : 700))]);
  if (!CALM && firstVisit && $("#pct")){
    const pct = $("#pct"); let v = 0;
    const pi = setInterval(() => { v = Math.min(100, v + 4 + Math.random()*9); pct.textContent = String(Math.floor(v)).padStart(3,"0"); if (v >= 100) clearInterval(pi); }, 60);
  }
  await waitFor;
  buildStage();
  if (CALM){ startPage(); drawStage(0); return; }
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
const journey = $("#how.journey"), jPaper = $("#j-paper"), jSteps = $$(".j-steps li"), jStamps = $$(".stp"), jFill = $("#j-fill"), jStatus = $("#j-status");
let jStage = 0;
const J_STATUS = [T.j1b, T.j1b, T.j2b, T.j3b, T.j4b];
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
    if (journey){
      const r = journey.getBoundingClientRect(), p = clamp(-r.top / (r.height - innerHeight || 1));
      jFill.style.transform = `scaleX(${p})`;
      const st = p <= 0.02 ? 0 : Math.min(4, 1 + Math.floor(p * 4.2));
      if (st !== jStage){
        if (st > jStage){ jPaper.classList.remove("thud"); void jPaper.offsetWidth; setTimeout(() => jPaper.classList.add("thud"), 240); }
        jStage = st;
        jStamps.forEach((s,k) => s.classList.toggle("hit", k < st));
        jSteps.forEach((li,k) => { li.classList.toggle("on", k === Math.max(0, st-1)); li.classList.toggle("done", k < st-1); });
        jPaper.dataset.s = st; jStatus.textContent = J_STATUS[st];
      }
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
