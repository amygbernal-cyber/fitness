import { firebaseConfig } from "./firebase-config.js?v=4";
import { QUOTES } from "./quotes.js?v=4";

const YEAR = 2026, MONTH = 11; // December (0-based)
const DAYS = 31, GOAL = 30;
const TYPES = ["Cycling", "Running", "Walking", "Strength", "Yoga", "Stretching", "HIIT / Cardio", "Bootcamp", "Rowing", "Pilates", "Swimming", "Barre", "Dance", "Other"];
const PELOTON_MAP = {
  cycling: "Cycling", running: "Running", walking: "Walking", strength: "Strength", yoga: "Yoga",
  stretching: "Stretching", cardio: "HIIT / Cardio", "bike bootcamp": "Bootcamp", "tread bootcamp": "Bootcamp",
  "row bootcamp": "Bootcamp", bootcamp: "Bootcamp", rowing: "Rowing", caesar: "Rowing", meditation: "Other",
  outdoor: "Running", barre: "Barre", pilates: "Pilates", dance: "Dance",
};
const DEFAULT_NAMES = ["Amy", "Cassie", "Julia"];

let store = null;            // { setLog(id, body), setNames(names), subscribe(onLogs, onNames, onError) }
let names = DEFAULT_NAMES.slice();
const logs = {};             // "2026-12-05_p1" -> {date, person, workouts:[]}
let openDate = null, sheetMode = null;
let pelotonState = { person: 0, parsed: null, error: "" };

const $ = (id) => document.getElementById(id);
function h(tag, attrs, ...kids) {
  const el = document.createElement(tag);
  if (attrs) for (const [k, v] of Object.entries(attrs)) {
    if (v == null || v === false) continue;
    if (k === "class") el.className = v;
    else if (k === "style") el.style.cssText = v;
    else if (k.startsWith("on")) el.addEventListener(k.slice(2), v);
    else if (k === "text") el.textContent = v;
    else el.setAttribute(k, v === true ? "" : v);
  }
  for (const kid of kids.flat()) if (kid != null && kid !== false) el.append(kid instanceof Node ? kid : document.createTextNode(String(kid)));
  return el;
}
const pad = (n) => String(n).padStart(2, "0");
const dateKey = (d) => `${YEAR}-12-${pad(d)}`;
const docId = (date, p) => `${date}_p${p}`;
const nameOf = (p) => (names[p] || "").trim() || DEFAULT_NAMES[p];

function todayInDec() {
  const t = new Date();
  if (t.getFullYear() === YEAR && t.getMonth() === MONTH) return t.getDate();
  return t < new Date(YEAR, MONTH, 1) ? 0 : 32;
}
function entry(date, p) { return logs[docId(date, p)] || { date, person: p, workouts: [] }; }
function minutes(date, p) { return entry(date, p).workouts.reduce((s, w) => s + (Number(w.minutes) || 0), 0); }
function isDone(date, p) { return minutes(date, p) >= GOAL; }
function topType(date, p) {
  const ws = entry(date, p).workouts;
  if (!ws.length) return "";
  const best = ws.slice().sort((a, b) => (b.minutes || 0) - (a.minutes || 0))[0];
  return ws.length > 1 ? `${best.type} +${ws.length - 1}` : best.type;
}
function setStatus(msg, warn) { const s = $("status"); s.textContent = msg || ""; s.className = "status" + (warn ? " warn" : ""); }

// ---------- scoreboard ----------
function renderBoard() {
  const today = todayInDec();
  const board = $("board"); board.replaceChildren();
  for (let p = 0; p < 3; p++) {
    let done = 0, total = 0, streak = 0;
    for (let d = 1; d <= DAYS; d++) { const k = dateKey(d); if (isDone(k, p)) done++; total += minutes(k, p); }
    let d = Math.min(today, DAYS);
    if (d >= 1 && !isDone(dateKey(d), p)) d--; // today not done yet doesn't break the streak
    while (d >= 1 && isDone(dateKey(d), p)) { streak++; d--; }
    const input = h("input", {
      class: "name", id: `name-${p}`, value: nameOf(p), "aria-label": `Name for person ${p + 1}`, maxlength: "24",
      onchange: (e) => saveName(p, e.target.value), onkeydown: (e) => { if (e.key === "Enter") e.target.blur(); },
    });
    board.append(h("article", { class: `card p${p}` },
      h("div", { class: "top" }, h("span", { class: "swatch", style: `background:var(--p${p});color:var(--p${p})` }), input),
      h("div", { class: "stats" },
        h("div", null, h("div", { class: "big" }, String(done), h("small", null, ` / ${DAYS}`)), h("div", { class: "stat-label", text: "days at 30" })),
        h("div", null, h("div", { class: "mini", text: `${streak} day${streak === 1 ? "" : "s"}` }), h("div", { class: "stat-label", text: "streak" })),
        h("div", null, h("div", { class: "mini", text: `${total.toLocaleString()} min` }), h("div", { class: "stat-label", text: "total" }))),
      h("div", { class: "bar", "aria-hidden": "true" }, h("i", { style: `width:${(done / DAYS * 100).toFixed(1)}%` }))
    ));
  }
}

// ---------- calendar ----------
function renderGrid() {
  const grid = $("grid"); grid.replaceChildren();
  const lead = new Date(YEAR, MONTH, 1).getDay();
  const today = todayInDec();
  for (let i = 0; i < lead; i++) grid.append(h("div", { class: "day blank", "aria-hidden": "true" }));
  for (let d = 1; d <= DAYS; d++) {
    const k = dateKey(d);
    const allDone = [0, 1, 2].every((p) => isDone(k, p));
    const chips = h("div", { class: "chips" });
    for (let p = 0; p < 3; p++) {
      const m = minutes(k, p); if (!m) continue;
      const done = m >= GOAL;
      chips.append(h("div", { class: `chip p${p} ` + (done ? "done" : "part"), title: `${nameOf(p)}: ${topType(k, p)}, ${m} min` },
        h("i", { class: "dot" }),
        h("span", { class: "t", text: done ? `${nameOf(p)} · ${topType(k, p)}` : `${nameOf(p)} · ${m}m` })));
    }
    const cls = "day" + (d === today ? " today" : "") + (d > today ? " future" : "") + (allDone ? " all" : "");
    const label = `December ${d}: ` + [0, 1, 2].map((p) => `${nameOf(p)} ${isDone(k, p) ? "done" : minutes(k, p) ? minutes(k, p) + " minutes" : "not yet"}`).join(", ");
    grid.append(h("button", { class: cls, type: "button", "data-date": k, "aria-label": label, onclick: () => openDay(k) },
      h("div", { class: "num" }, h("b", { text: String(d) }), allDone ? h("span", { class: "all3", text: "All 3 ✓" }) : null),
      chips));
  }
  const trail = (7 - ((lead + DAYS) % 7)) % 7;
  for (let i = 0; i < trail; i++) grid.append(h("div", { class: "day blank", "aria-hidden": "true" }));
}

function renderAll() {
  renderBoard(); renderStats(); renderGrid();
  if (sheetMode === "day") renderDaySheet();
  if (sheetMode === "peloton") renderPelotonSheet();
}

// ---------- day sheet ----------
function openDay(k) { openDate = k; sheetMode = "day"; renderDaySheet(); showSheet(); }
function renderDaySheet() {
  const sheet = $("sheet"); sheet.replaceChildren();
  const d = Number(openDate.slice(-2));
  const wd = new Date(YEAR, MONTH, d).toLocaleDateString(undefined, { weekday: "long" });
  sheet.append(h("div", { class: "sheet-head" },
    h("div", null, h("h2", { id: "sheet-title", text: `December ${d}` }), h("div", { class: "sub", text: `${wd} · goal is ${GOAL} minutes each` })),
    h("button", { class: "x", type: "button", "aria-label": "Close", onclick: closeSheet, text: "×" })));
  for (let p = 0; p < 3; p++) {
    const e = entry(openDate, p), m = minutes(openDate, p), done = m >= GOAL;
    const list = h("ul", { class: "wlist" });
    e.workouts.forEach((w) => list.append(h("li", null,
      h("div", { class: "w-main" }, h("div", null, h("b", { text: w.type }), ` · ${w.minutes} min`), w.title ? h("div", { class: "w-title", text: w.title }) : null),
      h("span", { class: "src", text: w.source === "peloton" ? "Peloton" : "Manual" }),
      h("button", { class: "rm", type: "button", "aria-label": `Remove ${w.type}`, onclick: () => removeWorkout(openDate, p, w.id), text: "Remove" }))));
    const typeSel = h("select", { id: `type-${p}`, "aria-label": "Workout type" }, TYPES.map((t) => h("option", { value: t, text: t })));
    const minIn = h("input", { id: `min-${p}`, type: "number", min: "1", max: "600", value: String(m && m < GOAL ? GOAL - m : GOAL), "aria-label": "Minutes", inputmode: "numeric" });
    sheet.append(h("section", { class: `person p${p}` },
      h("div", { class: "person-head" },
        h("div", { class: "who" }, h("span", { text: nameOf(p) })),
        done ? h("span", { class: "pill ok", text: `Done · ${m} min` })
             : h("span", { class: "pill no", text: m ? `${m} of ${GOAL} min` : "Not yet" })),
      e.workouts.length ? list : null,
      h("div", { class: "addrow" }, typeSel, minIn, h("span", { class: "quick", text: "min" }),
        h("button", { class: "btn addbtn", type: "button", onclick: (ev) => addWorkout(openDate, p, typeSel.value, Number(minIn.value), ev.currentTarget), text: done ? "Add another" : "Mark complete" }))));
  }
}

// ---------- peloton sheet ----------
function openPeloton() { sheetMode = "peloton"; pelotonState = { person: pelotonState.person, parsed: null, error: "" }; renderPelotonSheet(); showSheet(); }
function renderPelotonSheet() {
  const sheet = $("sheet"); sheet.replaceChildren();
  const ps = pelotonState;
  sheet.append(h("div", { class: "sheet-head" },
    h("div", null, h("h2", { id: "sheet-title", text: "Import from Peloton" }), h("div", { class: "sub", text: "Pulls December workouts in from Peloton's workout export" })),
    h("button", { class: "x", type: "button", "aria-label": "Close", onclick: closeSheet, text: "×" })));
  sheet.append(h("ol", { class: "steps" },
    h("li", null, "On ", h("b", { text: "members.onepeloton.com" }), ", open your profile, then ", h("b", { text: "Workouts" }), "."),
    h("li", null, "Choose ", h("b", { text: "Download Workouts" }), " to get a .csv file."),
    h("li", null, "Pick who you are below and choose that file. Re-importing later only adds new workouts.")));
  const sel = h("select", { id: "pel-person", onchange: (e) => { ps.person = Number(e.target.value); renderPelotonSheet(); } },
    [0, 1, 2].map((p) => h("option", { value: String(p), text: nameOf(p), selected: ps.person === p })));
  const file = h("input", { id: "pel-file", type: "file", accept: ".csv,text/csv", onchange: (e) => readCsv(e.target.files[0]) });
  sheet.append(h("div", { class: "field" }, h("label", { for: "pel-person", text: "Whose workouts" }), sel));
  sheet.append(h("div", { class: "field" }, h("label", { for: "pel-file", text: "Peloton workouts .csv" }), file));
  if (ps.error) sheet.append(h("p", { class: "status warn", text: ps.error }));
  if (ps.parsed) {
    const fresh = ps.parsed.filter((w) => !entry(w.date, ps.person).workouts.some((x) => x.id === w.id));
    const box = h("div", { class: "preview" });
    box.append(h("div", null, h("b", { text: `${ps.parsed.length} December workout${ps.parsed.length === 1 ? "" : "s"} found` }), `, ${fresh.length} new for ${nameOf(ps.person)}.`));
    ps.parsed.slice(0, 8).forEach((w) => box.append(h("div", { class: "mini", text: `Dec ${Number(w.date.slice(-2))} · ${w.type} · ${w.minutes} min${w.title ? " · " + w.title : ""}` })));
    if (ps.parsed.length > 8) box.append(h("div", { class: "mini", text: `…and ${ps.parsed.length - 8} more` }));
    sheet.append(box);
    sheet.append(h("div", { class: "actions" },
      h("button", { class: "btn primary", type: "button", disabled: !fresh.length ? true : null, onclick: () => importFresh(fresh, ps.person),
        text: fresh.length ? `Add ${fresh.length} workout${fresh.length === 1 ? "" : "s"}` : "Already up to date" })));
  }
}

export function parseCsv(text) {
  const rows = []; let row = [], cell = "", q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) { if (c === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += c; }
    else if (c === '"') q = true;
    else if (c === ",") { row.push(cell); cell = ""; }
    else if (c === "\n" || c === "\r") { if (c === "\r" && text[i + 1] === "\n") i++; row.push(cell); rows.push(row); row = []; cell = ""; }
    else cell += c;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows.filter((r) => r.some((x) => x.trim()));
}
export function pelotonRows(text) {
  const rows = parseCsv(text.replace(/^﻿/, ""));
  if (rows.length < 1) throw new Error("That file is empty.");
  const head = rows[0].map((x) => x.trim().toLowerCase());
  const col = (n) => head.indexOf(n);
  const iTs = col("workout timestamp"), iLen = col("length (minutes)"), iDisc = col("fitness discipline"), iTitle = col("title");
  if (iTs < 0 || iLen < 0) throw new Error("This doesn't look like a Peloton workouts export. It needs “Workout Timestamp” and “Length (minutes)” columns.");
  const out = [];
  for (const r of rows.slice(1)) {
    const ts = (r[iTs] || "").trim();
    const m = ts.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (!m || Number(m[1]) !== YEAR || Number(m[2]) !== 12) continue;
    const mins = Math.round(Number(r[iLen]) || 0); if (!mins) continue;
    const disc = iDisc >= 0 ? (r[iDisc] || "").trim() : "";
    const mapped = PELOTON_MAP[disc.toLowerCase()];
    const type = mapped || "Other";
    const title = [iTitle >= 0 ? (r[iTitle] || "").trim() : "", !mapped && disc ? disc : ""].filter(Boolean).join(" · ").slice(0, 80);
    out.push({ id: "pel-" + ts.replace(/[^0-9]/g, "").slice(0, 12) + "-" + mins, date: `${m[1]}-${m[2]}-${m[3]}`, type, minutes: mins, title, source: "peloton" });
  }
  return out.sort((a, b) => a.date.localeCompare(b.date));
}
function readCsv(f) {
  if (!f) return;
  const r = new FileReader();
  r.onload = () => {
    try {
      const parsed = pelotonRows(String(r.result));
      pelotonState.parsed = parsed.length ? parsed : null;
      pelotonState.error = parsed.length ? "" : "No December 2026 workouts in that file yet.";
    } catch (e) { pelotonState.parsed = null; pelotonState.error = e.message; }
    renderPelotonSheet();
  };
  r.onerror = () => { pelotonState.error = "Couldn't read that file. Try downloading it again."; renderPelotonSheet(); };
  r.readAsText(f);
}

// ---------- writes ----------
const queues = {};
function write(id, body) {
  const run = () => store.setLog(id, body); // one write at a time per document
  queues[id] = (queues[id] || Promise.resolve()).catch(() => {}).then(run);
  return queues[id].catch((e) => {
    console.error(e);
    setStatus(e && e.code === "permission-denied"
      ? "The database refused that change. Check the Firestore rules in the setup guide."
      : "That change didn't save. Check your connection and try again.", true);
    throw e;
  });
}
function applyLocal(date, p, workouts) { logs[docId(date, p)] = { date, person: p, workouts }; renderAll(); }
async function addWorkout(date, p, type, mins, btn) {
  if (!(mins > 0 && mins <= 600)) { setStatus("Enter minutes between 1 and 600.", true); return; }
  const before = minutes(date, p);
  const origin = btn ? btn.getBoundingClientRect() : null;
  const workouts = entry(date, p).workouts.concat({ id: "m-" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), type, minutes: Math.round(mins), title: "", source: "manual" });
  applyLocal(date, p, workouts);
  const after = before + Math.round(mins);
  celebrate(p, date, before < GOAL && after >= GOAL, origin);
  showCheer(p, date, before < GOAL && after >= GOAL ? `${nameOf(p)} hit ${GOAL}!` : `${nameOf(p)}: +${Math.round(mins)} min ${type.toLowerCase()}`);
  try { await write(docId(date, p), { date, person: p, workouts }); setStatus(`Saved ${nameOf(p)}'s ${type.toLowerCase()}.`); } catch {}
}

// ---------- celebration ----------
const reduceMotion = () => window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
function pulse(el) { if (!el) return; el.classList.remove("pop"); void el.offsetWidth; el.classList.add("pop"); }
function celebrate(p, date, big, origin) {
  pulse(document.querySelector(`.day[data-date="${date}"]`));
  pulse(document.querySelector(`.card.p${p}`));
  if (reduceMotion()) return;
  const css = getComputedStyle(document.documentElement);
  const colors = [css.getPropertyValue(`--p${p}`).trim(), css.getPropertyValue("--accent").trim(), "#ffffff"];
  if (big) colors.push(css.getPropertyValue(`--p${(p + 1) % 3}`).trim(), css.getPropertyValue(`--p${(p + 2) % 3}`).trim());
  const cv = document.createElement("canvas");
  cv.className = "confetti"; cv.setAttribute("aria-hidden", "true");
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  cv.width = innerWidth * dpr; cv.height = innerHeight * dpr;
  document.body.append(cv);
  const ctx = cv.getContext("2d"); ctx.scale(dpr, dpr);
  const ox = origin ? origin.left + origin.width / 2 : innerWidth / 2;
  const oy = origin ? origin.top + origin.height / 2 : innerHeight / 2;
  const n = big ? 160 : 60;
  const parts = Array.from({ length: n }, () => {
    const a = -Math.PI / 2 + (Math.random() - 0.5) * (big ? Math.PI * 1.6 : Math.PI);
    const v = (big ? 9 : 6) + Math.random() * (big ? 9 : 5);
    return { x: ox, y: oy, vx: Math.cos(a) * v, vy: Math.sin(a) * v, r: Math.random() * Math.PI, vr: (Math.random() - 0.5) * 0.4,
      w: 5 + Math.random() * 6, h: 3 + Math.random() * 4, c: colors[(Math.random() * colors.length) | 0], star: Math.random() < 0.18 };
  });
  const t0 = performance.now(), life = big ? 2600 : 1600;
  (function frame(t) {
    const k = (t - t0) / life;
    ctx.clearRect(0, 0, innerWidth, innerHeight);
    for (const q of parts) {
      q.vy += 0.32; q.vx *= 0.985; q.vy *= 0.985; q.x += q.vx; q.y += q.vy; q.r += q.vr;
      ctx.save(); ctx.globalAlpha = Math.max(0, 1 - k * k); ctx.translate(q.x, q.y); ctx.rotate(q.r);
      ctx.fillStyle = q.c; ctx.shadowColor = q.c; ctx.shadowBlur = 8;
      if (q.star) { ctx.beginPath(); ctx.arc(0, 0, q.h * 0.8, 0, Math.PI * 2); ctx.fill(); }
      else ctx.fillRect(-q.w / 2, -q.h / 2, q.w, q.h);
      ctx.restore();
    }
    if (k < 1) requestAnimationFrame(frame); else cv.remove();
  })(t0);
}

// ---------- quote card ----------
let quoteIdx = Math.floor(Math.random() * QUOTES.length), cheerTimer = null;
function showCheer(p, date, headline) {
  if (!QUOTES.length) return;
  quoteIdx = (quoteIdx + 1 + Math.floor(Math.random() * (QUOTES.length - 1))) % QUOTES.length;
  const q = QUOTES[quoteIdx];
  const box = $("cheer");
  box.className = `cheer p${p}`;
  box.replaceChildren(
    h("div", { class: "cheer-head" },
      h("span", { class: "cheer-title", text: headline }),
      h("button", { class: "x", type: "button", "aria-label": "Close quote", onclick: hideCheer, text: "×" })),
    h("blockquote", { class: "cheer-quote", text: `“${q.text}”` }),
    q.by ? h("div", { class: "cheer-by", text: `— ${q.by}` }) : null);
  box.hidden = false;
  clearTimeout(cheerTimer);
  cheerTimer = setTimeout(hideCheer, 9000);
}
function hideCheer() { clearTimeout(cheerTimer); $("cheer").hidden = true; }
$("cheer").addEventListener("mouseenter", () => clearTimeout(cheerTimer));
$("cheer").addEventListener("mouseleave", () => { cheerTimer = setTimeout(hideCheer, 4000); });

// ---------- head-to-head stats ----------
function personStats(p) {
  const today = Math.min(todayInDec(), DAYS);
  let done = 0, total = 0, active = 0, best = 0, run = 0, peloton = 0, week = 0;
  const byType = {};
  const todayDow = today >= 1 ? new Date(YEAR, MONTH, today).getDay() : 0;
  const weekStart = today - todayDow;
  for (let d = 1; d <= DAYS; d++) {
    const k = dateKey(d), m = minutes(k, p);
    total += m; if (m) active++;
    if (m >= GOAL) { done++; run++; best = Math.max(best, run); } else if (d <= today) run = 0;
    if (d >= weekStart && d <= today) week += m;
    for (const w of entry(k, p).workouts) { byType[w.type] = (byType[w.type] || 0) + (w.minutes || 0); if (w.source === "peloton") peloton++; }
  }
  let streak = 0, d = today;
  if (d >= 1 && !isDone(dateKey(d), p)) d--;
  while (d >= 1 && isDone(dateKey(d), p)) { streak++; d--; }
  const fav = Object.entries(byType).sort((a, b) => b[1] - a[1])[0];
  return { done, streak, best, total, week, avg: active ? Math.round(total / active) : 0, fav: fav ? fav[0] : "", peloton };
}
function renderStats() {
  const S = [0, 1, 2].map(personStats);
  const rows = [
    ["Days at 30", "done", (v) => `${v}`],
    ["Current streak", "streak", (v) => `${v} day${v === 1 ? "" : "s"}`],
    ["Longest streak", "best", (v) => `${v} day${v === 1 ? "" : "s"}`],
    ["This week", "week", (v) => `${v} min`],
    ["Total minutes", "total", (v) => `${v.toLocaleString()} min`],
    ["Average active day", "avg", (v) => `${v} min`],
    ["Peloton classes", "peloton", (v) => `${v}`],
    ["Favorite workout", "fav", (v) => v || "—"],
  ];
  const tbl = h("table", { class: "h2h" },
    h("thead", null, h("tr", null, h("th", { scope: "col", text: "" }),
      [0, 1, 2].map((p) => h("th", { scope: "col", class: `p${p}` }, h("span", { class: "swatch" }), h("span", { text: nameOf(p) }))))),
    h("tbody", null, rows.map(([label, key, fmt]) => {
      const vals = S.map((s) => s[key]);
      const numeric = typeof vals[0] === "number";
      const top = numeric ? Math.max(...vals) : null;
      return h("tr", null, h("th", { scope: "row", text: label }),
        vals.map((v, p) => h("td", { class: `p${p}` + (numeric && top > 0 && v === top ? " lead" : "") }, fmt(v))));
    })));
  $("stats").replaceChildren(h("div", { class: "h2h-wrap" }, tbl));
}
async function removeWorkout(date, p, wid) {
  const workouts = entry(date, p).workouts.filter((w) => w.id !== wid);
  applyLocal(date, p, workouts);
  try { await write(docId(date, p), { date, person: p, workouts }); setStatus("Removed."); } catch {}
}
async function importFresh(fresh, p) {
  const byDate = {};
  fresh.forEach((w) => (byDate[w.date] = byDate[w.date] || []).push(w));
  const jobs = Object.entries(byDate).map(([date, ws]) => {
    const workouts = entry(date, p).workouts.concat(ws.map(({ date: _d, ...w }) => w));
    logs[docId(date, p)] = { date, person: p, workouts };
    return write(docId(date, p), { date, person: p, workouts });
  });
  renderAll();
  const res = await Promise.allSettled(jobs);
  if (!res.some((r) => r.status === "rejected")) { setStatus(`Imported ${fresh.length} Peloton workout${fresh.length === 1 ? "" : "s"} for ${nameOf(p)}.`); closeSheet(); celebrate(p, fresh[fresh.length - 1].date, true, null); showCheer(p, fresh[fresh.length - 1].date, `${nameOf(p)} imported ${fresh.length} Peloton workout${fresh.length === 1 ? "" : "s"}`); }
}
let nameBusy = Promise.resolve();
function saveName(p, v) {
  names = names.slice(); names[p] = v.trim().slice(0, 24) || DEFAULT_NAMES[p];
  renderAll();
  const body = names.slice();
  nameBusy = nameBusy.catch(() => {}).then(() => store.setNames(body)).catch(() => setStatus("The name didn't save. Try again.", true));
}

// ---------- sheet plumbing ----------
let lastFocus = null;
function showSheet() { lastFocus = document.activeElement; $("scrim").hidden = false; const first = $("sheet").querySelector("button, select, input"); first && first.focus(); }
function closeSheet() { $("scrim").hidden = true; sheetMode = null; openDate = null; lastFocus && lastFocus.focus && lastFocus.focus(); }
$("scrim").addEventListener("click", (e) => { if (e.target === $("scrim")) closeSheet(); });
document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !$("scrim").hidden) closeSheet(); });
$("btn-peloton").addEventListener("click", openPeloton);
$("btn-today").addEventListener("click", () => { const t = todayInDec(); openDay(dateKey(t < 1 ? 1 : t > DAYS ? DAYS : t)); });

// ---------- stores ----------
const FB = "https://www.gstatic.com/firebasejs/10.12.2/";
async function firebaseStore(config) {
  const { initializeApp } = await import(FB + "firebase-app.js");
  const { getFirestore, collection, doc, onSnapshot, setDoc } = await import(FB + "firebase-firestore.js");
  const fs = getFirestore(initializeApp(config));
  return {
    shared: true,
    setLog: (id, body) => setDoc(doc(fs, "logs", id), body),
    setNames: (n) => setDoc(doc(fs, "settings", "people"), { names: n }),
    subscribe(onLogs, onNames, onError) {
      onSnapshot(collection(fs, "logs"), (snap) => onLogs(snap.docs.map((d) => [d.id, d.data()]), !snap.metadata.fromCache), onError);
      onSnapshot(doc(fs, "settings", "people"), (snap) => onNames(snap.exists() ? snap.data() : null, !snap.metadata.fromCache), onError);
    },
  };
}
function localStore() {
  const KEY = "december-thirty-v1";
  const read = () => { try { return JSON.parse(localStorage.getItem(KEY)) || { logs: {}, names: null }; } catch { return { logs: {}, names: null }; } };
  const save = (s) => { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch {} };
  return {
    shared: false,
    async setLog(id, body) { const s = read(); s.logs[id] = body; save(s); },
    async setNames(n) { const s = read(); s.names = n; save(s); },
    subscribe(onLogs, onNames) { const s = read(); onLogs(Object.entries(s.logs), true); onNames(s.names ? { names: s.names } : null, true); },
  };
}

function ingestLogs(pairs) {
  for (const k of Object.keys(logs)) delete logs[k];
  for (const [id, v] of pairs) {
    if (!v || typeof v.date !== "string" || ![0, 1, 2].includes(v.person) || !Array.isArray(v.workouts)) continue;
    logs[id] = {
      date: v.date, person: v.person,
      workouts: v.workouts.filter((w) => w && typeof w.type === "string").map((w) => ({
        id: String(w.id || ""), type: String(w.type).slice(0, 40), minutes: Math.max(0, Math.min(600, Number(w.minutes) || 0)),
        title: String(w.title || "").slice(0, 80), source: w.source === "peloton" ? "peloton" : "manual",
      })),
    };
  }
}

// ---------- boot ----------
renderAll();
(async () => {
  if (firebaseConfig && firebaseConfig.projectId) {
    try { store = await firebaseStore(firebaseConfig); }
    catch (e) { console.error(e); setStatus("Couldn't load the shared database. Check your connection and reload.", true); }
  }
  if (!store) {
    store = localStore();
    const b = $("banner"); b.hidden = false;
    b.append(h("b", { text: "Setup mode: " }), "check-ins are saving in this browser only. Add the Firebase config (see README) to share them between Amy, Cassie and Julia.");
  }
  let gotLogs = false, gotNames = false;
  const timer = setTimeout(() => { if (!gotLogs) setStatus("Can't reach the shared calendar yet. What you see may be out of date.", true); }, 10000);
  const settle = () => { if (gotLogs && gotNames) { clearTimeout(timer); if (/^(Loading|Can't reach)/.test($("status").textContent)) setStatus(""); } };
  store.subscribe(
    (pairs, fresh) => { ingestLogs(pairs); if (fresh) { gotLogs = true; settle(); } renderAll(); },
    (v, fresh) => {
      if (v && Array.isArray(v.names)) names = [0, 1, 2].map((i) => String(v.names[i] || "").slice(0, 24) || DEFAULT_NAMES[i]);
      if (fresh) { gotNames = true; settle(); }
      const active = document.activeElement && document.activeElement.classList.contains("name");
      if (active) renderGrid(); else renderAll();
    },
    (e) => { console.error(e); clearTimeout(timer); setStatus(e && e.code === "permission-denied" ? "The database refused to load. Check the Firestore rules in the setup guide." : "The shared calendar stopped updating. Reload the page to reconnect.", true); },
  );
})();
