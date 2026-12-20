import React, { useEffect, useState } from "react";

// AgentFindings: a row per agent (what it checks now, a progress bar, checks done, findings so far) and the latest
// findings as a short feed: new ones slide in on top and the oldest fades out at the bottom. Rows keep their height
// while a run goes on (the current step swaps in place); the feed grows a row at a time up to `rows`.
// Click an agent to see only its findings; a finding with an href opens it. Styles: .jr-af in public/css/app.css.

const ROW = 40;
// Links stay on this site: a path like "/m/review#/doc/12", never another origin or a script URL. The schema says so
// too, but this check holds whatever spec reaches the renderer.
const SITE_PATH = /^\/(?!\/)[^\s\\]*$/;
const num = new Intl.NumberFormat("en");
const LABEL = { critical: "Critical", warning: "Warning", note: "Note" };
const severity = (s) => (s === "critical" || s === "warning" ? s : "note");
const whole = (n) => (typeof n === "number" && Number.isFinite(n) ? Math.max(0, Math.floor(n)) : 0);
const many = (n) => (n > 999 ? "999+" : num.format(n));
const ms = (d) => (typeof d === "number" ? d : typeof d === "string" ? Date.parse(d) : NaN);
// "now", "12s", "4m", "3h", "2d"; an unreadable time shows nothing.
const ago = (t, now) => {
  if (!Number.isFinite(t)) return "";
  const s = Math.max(0, Math.round((now - t) / 1000));
  return s < 5 ? "now" : s < 60 ? `${s}s` : s < 3600 ? `${Math.floor(s / 60)}m` : s < 86400 ? `${Math.floor(s / 3600)}h` : `${Math.floor(s / 86400)}d`;
};
// Whole letters, so an accent or an emoji is never cut in half.
const letters = (w) => (typeof Intl.Segmenter === "function" ? Array.from(new Intl.Segmenter().segment(w), (x) => x.segment) : Array.from(w));
const initials = (name) => {
  const all = name.trim().split(/\s+/).filter(Boolean), words = all.filter((w) => /^[\p{L}\p{N}]/u.test(w));
  if (!words.length) return all.length ? letters(all[0])[0] : "";
  // Two letters only when both words are in the same direction; a right-to-left word next to a left-to-right one
  // would show its letters in a confusing order, so the first word's letter stands alone.
  const rtl = (w) => /^[\u0590-\u08FF\uFB1D-\uFDFF\uFE70-\uFEFF]/.test(w);
  const pair = words.length > 1 && rtl(words[0]) === rtl(words[words.length - 1]) ? [words[0], words[words.length - 1]] : [words[0]];
  return pair.map((w) => letters(w)[0]).join("").toUpperCase();
};
// Gaps are skipped and a repeated id gets a key of its own.
const keyed = (list) => {
  const seen = new Map();
  return (Array.isArray(list) ? list : []).filter((x) => x && typeof x === "object").map((x) => {
    const id = String(x.id ?? ""), n = seen.get(id) ?? 0; seen.set(id, n + 1);
    return { x, id, key: n ? `${id}#${n}` : id };
  });
};

// A severity as a 2x2 dot matrix at stepped strengths, so it reads without colour.
const Mark = ({ level }) => {
  const on = level === "critical" ? [1, 1, 1, 0.6] : level === "warning" ? [1, 0.6, 0.6, 0.3] : [0.6, 0.3, 0.3, 0.3];
  return (
    <svg className="jr-af-mark" data-severity={level} width="10" height="10" viewBox="0 0 10 10" aria-hidden="true">
      {[[0, 0], [5.5, 0], [0, 5.5], [5.5, 5.5]].map(([x, y], i) => <rect key={i} x={x} y={y} width="4.5" height="4.5" rx="1" fill="currentColor" opacity={on[i]} />)}
    </svg>
  );
};

export default ({ props }) => {
  const [now, setNow] = useState(() => Date.now());
  const [only, setOnly] = useState(null);
  useEffect(() => { const id = window.setInterval(() => setNow(Date.now()), 5000); return () => window.clearInterval(id); }, []);
  const rows = typeof props.rows === "number" && props.rows >= 1 ? Math.floor(props.rows) : 4;
  const title = props.title || "Checks";

  const agents = keyed(props.agents).map(({ x, id, key }) => {
    const total = whole(x.total), status = ["running", "done", "failed"].includes(x.status) ? x.status : undefined;
    return { ...x, id, key, total, done: Math.min(whole(x.done), total), name: String(x.name ?? "").trim() || id || "Agent", status };
  });
  const items = keyed(props.findings).map(({ x, id, key }) => ({ ...x, id, key, agentId: String(x.agentId ?? ""), title: String(x.title ?? ""), severity: severity(x.severity), at: ms(x.at) }));
  const count = (level, agentId) => items.filter((f) => f.severity === level && (!agentId || f.agentId === agentId)).length;
  const done = agents.reduce((n, a) => n + a.done, 0), total = agents.reduce((n, a) => n + a.total, 0);
  const crit = count("critical"), warn = count("warning");
  const agentOf = (id) => agents.find((a) => a.id === id);
  // A filter on an agent that's gone no longer hides everything.
  const filtered = only ? agentOf(only) : undefined, pick = filtered ? only : null;
  const when = (f) => (Number.isFinite(f.at) ? f.at : -Infinity);
  // Newest first; one more than fits, so the oldest can fade out while a new one slides in on top.
  const feed = items.filter((f) => !pick || f.agentId === pick).sort((a, b) => when(b) - when(a) || 0).slice(0, rows + 1);
  const countW = Math.max(0, ...agents.map((a) => `${num.format(a.done)}/${num.format(a.total)}`.length));
  const foundW = Math.max(1, ...agents.map((a) => Math.max(many(count("critical", a.id)).length, many(count("warning", a.id)).length)));
  const counts = (c, w) => `${num.format(c)} critical, ${num.format(w)} ${w === 1 ? "warning" : "warnings"}`;

  return (
    <div className="jr-af" style={{ "--af-rows": rows, "--af-count-w": `${countW}ch`, "--af-found-w": `calc(52px + ${foundW * 2}ch)` }}>
      <header className="jr-af-bar">
        <span className="jr-af-title" title={title}>{title}</span>
        <span className="jr-af-progress">{total > 0 && `${num.format(done)} of ${num.format(total)} ${total === 1 ? "check" : "checks"}`}</span>
        <span className="jr-af-totals" aria-label={counts(crit, warn)}>
          <span data-severity="critical" data-zero={crit === 0 || undefined}><b key={crit}>{num.format(crit)}</b> critical</span>
          <span data-severity="warning" data-zero={warn === 0 || undefined}><b key={warn}>{num.format(warn)}</b> {warn === 1 ? "warning" : "warnings"}</span>
        </span>
      </header>

      <ul className="jr-af-agents" aria-label="Agents">
        {agents.length === 0 && <li className="jr-af-none">No agents yet</li>}
        {agents.map((a) => {
          const status = a.status ?? (a.done >= a.total ? "done" : "running");
          const pct = a.total ? Math.min(100, (a.done / a.total) * 100) : 0;
          const c = count("critical", a.id), w = count("warning", a.id), selected = pick === a.id;
          const step = status === "failed" ? "Stopped" : a.step || (status === "done" ? "All checks done" : "");
          return (
            <li key={a.key}>
              <button type="button" className="jr-af-agent" data-status={status} aria-pressed={selected} data-dim={pick && !selected ? "" : undefined}
                title={a.model ? `${a.name} · ${a.model}` : a.name} onClick={() => setOnly(selected ? null : a.id)}>
                <span className="jr-af-avatar" aria-hidden="true">{initials(a.name)}</span>
                <span className="jr-af-who">
                  <span className="jr-af-name" dir="auto">{a.name}</span>
                  <span className="jr-af-step" key={step} dir="auto" title={step}>{step}</span>
                </span>
                <span className="jr-af-track" aria-hidden="true"><span className="jr-af-fill" style={{ width: `${pct}%` }} /></span>
                <span className="jr-af-count">{num.format(a.done)}/{num.format(a.total)}</span>
                <span className="jr-af-found" aria-label={counts(c, w)}>
                  <span data-severity="critical" data-zero={c === 0 || undefined}><Mark level="critical" /><b key={c}>{many(c)}</b></span>
                  <span data-severity="warning" data-zero={w === 0 || undefined}><Mark level="warning" /><b key={w}>{many(w)}</b></span>
                </span>
              </button>
            </li>
          );
        })}
      </ul>

      <div className="jr-af-feed-head">
        <span className="jr-af-label">Latest findings</span>
        {filtered && (
          <button type="button" className="jr-af-chip" onClick={() => setOnly(null)} aria-label={`Show all agents (now only ${filtered.name})`} title={filtered.name}>
            <span className="jr-af-chip-name">{filtered.name}</span>
            <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true"><path d="M2.5 2.5l5 5M7.5 2.5l-5 5" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" /></svg>
          </button>
        )}
      </div>

      <ol className="jr-af-feed" style={{ "--af-shown": Math.max(1, Math.min(feed.length, rows)) }}>
        {feed.length === 0 && <li className="jr-af-empty">Nothing found yet</li>}
        {feed.map((f, i) => {
          const who = agentOf(f.agentId)?.name, where = f.location ? String(f.location) : "", out = i >= rows;
          const inner = (
            <span className="jr-af-in">
              <Mark level={f.severity} />
              <span className="jr-af-sr">{LABEL[f.severity]}: </span>
              <span className="jr-af-ftitle" dir="auto" title={f.title}>{f.title}</span>
              <span className="jr-af-meta" title={[who, where].filter(Boolean).join(" · ") || undefined}>
                {who && <span className="jr-af-who-name">{who}</span>}
                {who && where && <span className="jr-af-dot">·</span>}
                {where && <code>{where}</code>}
              </span>
              <span className="jr-af-time">{ago(f.at, now)}</span>
            </span>
          );
          return (
            <li key={f.key} className="jr-af-slot" style={{ transform: `translateY(${i * ROW}px)` }} data-out={out || undefined} aria-hidden={out || undefined}>
              {SITE_PATH.test(f.href || "") ? <a className="jr-af-finding" href={f.href} tabIndex={out ? -1 : 0}>{inner}</a> : <div className="jr-af-finding">{inner}</div>}
            </li>
          );
        })}
      </ol>
    </div>
  );
};
