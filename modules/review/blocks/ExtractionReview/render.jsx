import React, { useEffect, useId, useMemo, useRef, useState } from "react";

// ExtractionReview: documents on top; the open one's text beside every finding, grouped; the finding picked, with where
// it came from; marking it right or wrong; and the failure cases below. Styles: .jr-exr in public/css/app.css.
// A wrong value is saved with POST to `saveTo` (a path on this site) and the server returns the stored failure case.

const SITE_PATH = /^\/(?!\/)[^\s\\]*$/;
// The one route this block may write to; the schema says the same, and this holds whatever spec reaches it.
const SAVE = /^\/api\/review\/docs\/\d+\/cases$/;
const BADGE = { input: "From the text", looked: "Looked up", missing: "Not found" };
// The most likely mistake for a field: a check not found was probably missed, a grade looked up in the outlet table
// probably came from the wrong source, a claim was probably rated at the wrong level, anything else wrongly credited.
const likelyReason = (f, reasons) => {
  const guess = f.kind === "missing" ? "Missed it" : /grade|outlet/i.test(f.from?.source || "") ? "Wrong source" : f.group === "Claims" ? "Wrong level" : "Wrongly credited";
  return reasons.some((r) => r.label === guess) ? guess : reasons[0].label;
};
const fill = (lesson, field, source) => lesson.replace(/\{field\}/g, field).replace(/\{source\}/g, source || "the piece");

// The sentence a field rests on, marked inside the document's text when it's there.
function Source({ text, quote }) {
  if (!text) return null;
  const q = (quote || "").trim(), i = q ? text.toLowerCase().indexOf(q.slice(0, 80).toLowerCase()) : -1;
  if (i < 0) return <p className="jr-exr-text" dir="auto">{text}</p>;
  // Stored sentences can be clipped mid-word: carry the mark to the end of that word.
  let end = Math.min(text.length, i + q.length);
  while (end < text.length && /\S/.test(text[end]) && end - i < q.length + 30) end++;
  return <p className="jr-exr-text" dir="auto">{text.slice(0, i)}<mark>{text.slice(i, end)}</mark>{text.slice(end)}</p>;
}

export default ({ props }) => {
  const uid = useId();
  const docs = Array.isArray(props.docs) ? props.docs : [];
  const reasons = Array.isArray(props.reasons) && props.reasons.length ? props.reasons : [{ label: "Wrong", lesson: "Check \"{field}\" again" }];
  const [docId, setDocId] = useState(docs[0]?.id);
  const doc = docs.find((d) => d.id === docId) || docs[0];
  const fields = doc?.fields || [];
  const [fieldId, setFieldId] = useState(fields[0]?.id || null);
  const field = fields.find((f) => f.id === fieldId) || null;
  const [ok, setOk] = useState({});
  const [flags, setFlags] = useState({});
  const [cases, setCases] = useState(Array.isArray(props.cases) ? props.cases : []);
  const [fresh, setFresh] = useState(null);
  const [open, setOpen] = useState(false);
  const [right, setRight] = useState("");
  const [reason, setReason] = useState(reasons[0].label);
  const [status, setStatus] = useState("");
  const inputRef = useRef(null), markRef = useRef(null), rootRef = useRef(null), wasOpen = useRef(false);
  const k = doc && field ? `${doc.id}:${field.id}` : "";

  useEffect(() => { setOpen(false); setRight(""); setStatus(""); }, [docId, fieldId]);
  useEffect(() => {
    if (open) inputRef.current?.focus({ preventScroll: true });
    // Shut again: back to Mark as wrong, or, once saved and that button is gone, to the finding in the list.
    else if (wasOpen.current) (markRef.current || rootRef.current?.querySelector('.jr-exr-field[aria-pressed="true"]'))?.focus({ preventScroll: true });
    wasOpen.current = open;
  }, [open]);

  const groups = useMemo(() => {
    const g = new Map();
    for (const f of fields) { if (!g.has(f.group)) g.set(f.group, []); g.get(f.group).push(f); }
    return [...g.entries()];
  }, [fields]);
  const counts = useMemo(() => ({ input: fields.filter((f) => f.kind === "input").length, looked: fields.filter((f) => f.kind === "looked").length, missing: fields.filter((f) => f.kind === "missing").length }), [fields]);

  const moveField = (e) => {
    const step = { ArrowDown: 1, ArrowUp: -1, Home: -Infinity, End: Infinity }[e.key];
    if (step === undefined || !fields.length) return;
    e.preventDefault();
    const i = Math.max(0, fields.findIndex((f) => f.id === fieldId));
    const next = fields[Math.min(fields.length - 1, Math.max(0, Number.isFinite(step) ? i + step : step < 0 ? 0 : fields.length - 1))];
    setFieldId(next.id);
    requestAnimationFrame(() => rootRef.current?.querySelector(`.jr-exr-field[data-id="${CSS.escape(next.id)}"]`)?.focus());
  };
  const pickDoc = (id) => { if (id === docId) return; setDocId(id); setFieldId(docs.find((d) => d.id === id)?.fields?.[0]?.id || null); };
  const source = field?.kind === "input" ? (doc?.meta || "the document") : field?.from?.source || "";
  const save = async () => {
    if (!doc || !field) return;
    const body = { field: field.id, reason, right: right.trim() || undefined };
    const path = props.saveTo ? props.saveTo.replace("{id}", encodeURIComponent(doc.id)) : "";
    let saved = { id: `${k}:${Date.now()}`, field: field.label, source, wrong: field.value, right: body.right, reason, lesson: fill(reasons.find((r) => r.label === reason)?.lesson || reasons[0].lesson, field.label, source) };
    if (path && SAVE.test(path)) {
      setStatus("Saving…");
      try {
        const res = await fetch(path, { method: "POST", credentials: "same-origin", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
        const j = await res.json().catch(() => ({}));
        if (!res.ok) { setStatus(j.error || `Couldn't save (${res.status}).`); return; }
        if (j.case) saved = j.case;
      } catch { setStatus("Couldn't reach the server; nothing was saved."); return; }
    }
    setFlags((m) => ({ ...m, [k]: { fixed: body.right } }));
    setOk((m) => { const { [k]: _, ...rest } = m; return rest; });
    setCases((list) => [saved, ...list]);
    setFresh(saved.id);
    setStatus("");
    setOpen(false);
  };

  if (!doc) return <section className="jr-exr" aria-label="Extraction review"><p className="jr-exr-empty">Nothing to review yet</p></section>;
  const flag = flags[k];
  const badge = !field ? "" : flag ? "Marked wrong" : ok[k] ? "Checked" : BADGE[field.kind];

  return (
    <section ref={rootRef} className="jr-exr" aria-label={props.title || "Extraction review"}>
      <nav aria-label="Documents">
        <ul className="jr-exr-docs">
          {docs.map((d) => (
            <li key={d.id}>
              <button type="button" className="jr-exr-doc" aria-current={d.id === doc.id ? "true" : undefined} onClick={() => pickDoc(d.id)} title={d.title}>
                <span className="jr-exr-doc-name" dir="auto">{d.short || d.title}</span>
                <span className="jr-exr-doc-n">{(d.fields || []).length}</span>
              </button>
            </li>
          ))}
        </ul>
      </nav>

      <div className="jr-exr-main">
        <div className="jr-exr-left">
          <div className="jr-exr-card">
            <div className="jr-exr-head">
              <b dir="auto">{doc.href && SITE_PATH.test(doc.href) ? <a href={doc.href}>{doc.title}</a> : doc.title}</b>
              {doc.meta && <span className="jr-exr-meta">{doc.meta}</span>}
              <span className="jr-exr-meta">{fields.length} findings: {counts.input} from the text, {counts.looked} looked up, {counts.missing} not found</span>
            </div>
            <Source text={doc.text} quote={field?.kind === "input" ? field.quote : ""} />
          </div>
          {/* One Tab stop for the whole list: arrow keys (and Home/End) move between findings and pick them,
              so the next Tab goes straight to the picked finding's actions instead of through every finding. */}
          <div className="jr-exr-card jr-exr-fields" onKeyDown={moveField} aria-describedby={`${uid}-keys`}>
            <p id={`${uid}-keys`} className="sr-only">Arrow keys move between findings; Tab goes to the picked finding.</p>
            {groups.map(([g, list]) => (
              <div key={g} className="jr-exr-group">
                <p className="jr-exr-label">{g} <span>{list.length}</span></p>
                <ul>
                  {list.map((f) => {
                    const fk = `${doc.id}:${f.id}`;
                    return (
                      <li key={f.id}>
                        <button type="button" className="jr-exr-field" data-id={f.id} tabIndex={f.id === (fieldId ?? fields[0]?.id) ? 0 : -1} aria-pressed={f.id === fieldId} data-kind={flags[fk] ? "wrong" : ok[fk] ? "ok" : f.kind} onClick={() => setFieldId(f.id === fieldId ? null : f.id)}>
                          <span className="jr-exr-dot" aria-hidden="true" />
                          <span className="jr-exr-field-label" dir="auto">{f.label}</span>
                          <span className="jr-exr-field-value" dir="auto">{flags[fk]?.fixed || f.value}</span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ))}
          </div>
        </div>

        <div className="jr-exr-card jr-exr-detail" aria-live="polite">
          {!field ? (
            <p className="jr-exr-hint">{fields.length ? "Pick a finding to see where it came from" : "No findings in this document"}</p>
          ) : (
            <div key={k} className="jr-exr-in">
              <div className="jr-exr-field-head">
                <code className="jr-exr-key" dir="auto">{field.label}</code>
                {field.type && <span className="jr-exr-type">{field.type}</span>}
                <span className="jr-exr-badge" data-kind={flag ? "wrong" : ok[k] ? "ok" : field.kind}>{badge}</span>
              </div>
              <p className="jr-exr-value" dir="auto">{flag ? <><s>{field.value}</s>{flag.fixed && <span>{flag.fixed}</span>}</> : field.value}</p>

              {open && !flag ? (
                <form className="jr-exr-form" onSubmit={(e) => { e.preventDefault(); save(); }} onKeyDown={(e) => { if (e.key === "Escape") setOpen(false); }}>
                  <label className="jr-exr-label" htmlFor={`${uid}-right`}>Right value (if you know it)</label>
                  <input ref={inputRef} id={`${uid}-right`} className="jr-exr-input" value={right} placeholder={field.value} autoComplete="off" dir="auto" onChange={(e) => setRight(e.target.value)} />
                  <span className="jr-exr-label" id={`${uid}-why`}>What went wrong</span>
                  <div className="jr-exr-reasons" role="radiogroup" aria-labelledby={`${uid}-why`}>
                    {reasons.map((r) => (
                      <label key={r.label} className="jr-exr-reason">
                        <input type="radio" name={`${uid}-why`} value={r.label} checked={reason === r.label} onChange={() => setReason(r.label)} />
                        <span>{r.label}</span>
                      </label>
                    ))}
                  </div>
                  <p className="jr-exr-lesson" dir="auto">{fill(reasons.find((r) => r.label === reason)?.lesson || reasons[0].lesson, field.label, source)}</p>
                  {status && <p className="jr-exr-status" role="status">{status}</p>}
                  <div className="jr-exr-foot">
                    <button type="button" className="btn" onClick={() => setOpen(false)}>Cancel</button>
                    <button type="submit" className="btn primary">Save as failure case</button>
                  </div>
                </form>
              ) : (
                <div className="jr-exr-in">
                  <p className="jr-exr-label">Where it came from</p>
                  {field.kind === "missing" ? (
                    <p className="jr-exr-note">Not found in the text and not looked up: left out rather than guessed.</p>
                  ) : (
                    <ol className="jr-exr-trail">
                      {field.kind === "input" ? (
                        <>
                          <li><span className="jr-exr-step"><b>From the text</b> of {doc.short || doc.title}</span></li>
                          {field.quote && <li><q className="jr-exr-quote" dir="auto">{field.quote}</q></li>}
                          {field.from && <li><span className="jr-exr-step"><b>{field.from.source}</b>: {field.from.record}</span></li>}
                        </>
                      ) : (
                        <>
                          <li><span className="jr-exr-step"><b>{props.judge?.name || "The judge"}</b> looked it up in <b>{field.from?.source}</b></span></li>
                          {field.from?.call && <li><code className="jr-exr-call" dir="ltr" title={field.from.call}>{field.from.call}</code></li>}
                          {field.from?.record && <li><span className="jr-exr-step">which returned <b dir="auto">{field.from.record}</b></span></li>}
                        </>
                      )}
                    </ol>
                  )}
                  {flag ? (
                    <p className="jr-exr-saved">Saved as a failure case</p>
                  ) : (
                    <div className="jr-exr-actions">
                      {ok[k] ? <p className="jr-exr-saved" data-ok="">Checked by you</p>
                        : <button type="button" className="btn" onClick={() => setOk((m) => ({ ...m, [k]: true }))}>Looks right</button>}
                      <button ref={markRef} type="button" className="btn" onClick={() => { setReason(likelyReason(field, reasons)); setOpen(true); }}>Mark as wrong</button>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>

        <div className="jr-exr-card jr-exr-cases">
          <div className="jr-exr-cases-head">
            <span><b>Failure cases</b> <span className="jr-exr-meta">{props.judge?.subtitle || "each one proposes a synthetic benchmark item a person can adopt"}</span></span>
            <span className="jr-exr-tag">{cases.length}</span>
          </div>
          {cases.length === 0 ? <p className="jr-exr-hint">None yet: a finding marked wrong lands here</p> : (
            <ul className="jr-exr-list" tabIndex={0} aria-label="Failure cases">
              {cases.map((c) => (
                <li key={c.id} className="jr-exr-case" data-fresh={c.id === fresh ? "" : undefined} title={c.lesson}>
                  <code dir="auto">{c.field}</code>
                  <s dir="auto">{c.wrong}</s>
                  {c.right && <b dir="auto">→ {c.right}</b>}
                  <span className="jr-exr-case-reason">{c.reason}</span>
                  <span className="jr-exr-case-meta">{c.seen > 1 ? `Seen ${c.seen}×` : "New"}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </section>
  );
};
