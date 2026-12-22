/* ZedSilverBySUGAR - portal adapter. Works inside the assessor's own signed-in tab and fills the same forms they
 * would fill by hand. Works on SILVER cases only: Bronze uses the same clause numbers for different questions.
 * SAFETY: there is deliberately no code here for Final Submit, the declaration, or accepting/declining a case. */
(() => {
  if (window.__zsLoaded) return;
  window.__zsLoaded = true;
  const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
  const $ = (s, r) => (r || document).querySelector(s);
  const txt = (el) => ((el && el.textContent) || '').replace(/\s+/g, ' ').trim();
  const cap = (el) => txt(el) || el.value || '';
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const visible = (el) => !!el && !el.closest(".ng-hide") && getComputedStyle(el).display !== "none";
  const shown = (m) => !!m && m.classList.contains('show') && getComputedStyle(m).display !== 'none';
  async function waitFor(fn, timeout, step) {
    const end = Date.now() + timeout;
    for (;;) { const v = fn(); if (v) return v; if (Date.now() > end) return null; await sleep(step || 60); }
  }

  // ---- reading
  const paneE = () => $('#elements-tab-pane'), paneB = () => $('#basicInfo-tab-pane');
  function overview() {
    const map = {};
    $$('th', $('#overview-tab-pane') || document).forEach((th) => { const td = th.nextElementSibling; if (td && td.tagName === 'TD') map[txt(th)] = txt(td); });
    return map;
  }
  function level() {
    const u = new URLSearchParams(location.search).get('Certification') || '', o = overview()['Certification'] || '';
    const both = u + ' ' + o;
    if (/bronze|gold/i.test(both)) return /bronze/i.test(both) ? 'Bronze' : 'Gold';
    return /silver/i.test(both) ? 'Silver' : '';
  }
  const rows = () => (paneE() ? $$('tr', paneE()).filter((r) => r.firstElementChild && r.firstElementChild.tagName === 'TH' && /^\d+\.\d+$/.test(txt(r.firstElementChild))) : []);
  const rowOf = (code) => rows().find((r) => txt(r.firstElementChild) === code);
  const answer = (r) => { const t = r && r.children[3] ? txt(r.children[3]) : ''; return /^Yes/i.test(t) ? 'Yes' : /^No/i.test(t) ? 'No' : ''; };
  /** Every document/picture icon of a clause. PDFs are plain links; pictures can be links or icons with only a click action. */
  function docs(r) {
    const act = (e) => [e.getAttribute('ng-click'), e.getAttribute('data-ng-click'), e.getAttribute('onclick')].filter(Boolean).join(' ');
    const out = $$('a[href], a[ng-click], button, input[type=image], [ng-click], [data-ng-click], [onclick], [data-toggle="modal"], [data-bs-toggle="modal"]', r)
      .filter((e) => /Evidences|Photos|\.(pdf|jpe?g|png|jfif|webp|gif|bmp|heic)/i.test(e.getAttribute('href') || '') || (r.children[2] && r.children[2].contains(e)))
      .filter((e) => !e.closest('.ng-hide') && !/UpdateConfirmance|Exempt|delete|remove|upload|save|submit|edit/i.test(act(e)) && e.type !== 'radio' && e.type !== 'checkbox');
    return out.filter((e) => !out.some((o) => o !== e && e.contains(o)));      // innermost only: the click bubbles up to the rest
  }
  const describe = (r) => docs(r).map((e) => `${e.tagName.toLowerCase()}|${(e.getAttribute('ng-click') || e.getAttribute('onclick') || '').replace(/\(.*/, '()')}|${(e.getAttribute('href') || '').split('?')[0].replace(/[^/]*$/, '').slice(-40)}`).join('; ').slice(0, 900);
  const clauseBtn = (r) => $$('[ng-click^="UpdateConfirmanceNo"]', r).find(visible);
  const basicBtns = (fn, word) => (paneB() ? $$(`[ng-click^="${fn}"]`, paneB()).filter((b) => !b.closest('.modal') && visible(b) && word.test(cap(b))) : []);
  const BASIC = { SITE: { fn: 'ValidateSiteExteriorPhotos', modal: 'ValidateSiteExterior' }, PRODUCT: { fn: 'ValidateProduct', modal: 'ValidateProduct' } };

  function getCase() {
    const o = overview();
    return {
      ok: true, level: level(), zedId: o['ZED ID'] || new URLSearchParams(location.search).get('zedId') || '', unitName: o['Unit Name'] || '',
      clauses: rows().map((r) => ({ code: txt(r.firstElementChild), text: txt(r.children[1]), docs: docs(r).length, answer: answer(r) })),
      basic: Object.fromEntries(Object.entries(BASIC).map(([k, b]) => [k, { done: basicBtns(b.fn, /^edit$/i).length > 0 && !basicBtns(b.fn, /validate/i).length }])),
    };
  }
  function getList() {
    const items = $$('tr').filter((r) => r.querySelector('td')).map((r) => {
      const a = $$('a', r).find((x) => /DaDetails/.test(x.getAttribute('href') || ''));
      const lines = (r.children[2] ? r.children[2].innerText : '').split('\n').map((x) => x.trim()).filter(Boolean);
      return { zedId: (txt(r).match(/ZEDMSME\d+/) || [''])[0], name: lines[1] || lines[0] || '', href: a && visible(a) ? a.href : '' };
    }).filter((x) => x.zedId && /Certification=Silver/i.test(x.href));
    return { ok: true, items };
  }

  // ---- acting
  /** Pop-up animations are switched off while filling, so forms open and close at once. */
  function noAnimation() {
    if (document.getElementById('zs-fast')) return;
    const st = document.createElement('style'); st.id = 'zs-fast';
    st.textContent = '.modal,.modal-dialog,.modal-backdrop,.fade{transition:none!important;animation:none!important}';
    document.head.append(st);
  }
  /** Press a pop-up's close control until it is really gone. */
  async function closeModal(m, controls) {
    for (let i = 0; i < 12 && shown(m); i++) { const c = controls(m); if (!c) return; c.click(); await waitFor(() => !shown(m), 200, 20); }
  }
  const imagePopup = () => $$('.modal.show').find((x) => $('img', x) && !$('textarea', x) && shown(x));
  const closeImage = async () => { const m = imagePopup(); if (m) await closeModal(m, (x) => $('.modal-footer input, .modal-footer button', x) || $('img[onclick]', x) || $('[data-dismiss="modal"], [data-bs-dismiss="modal"], .close, .btn-close', x)); };
  /** Click a document/photo the way the assessor does (this is what reveals Validate) without opening a new tab. */
  function clickDoc(el) {
    const stop = (e) => e.preventDefault();
    el.addEventListener('click', stop, { capture: true, once: true });
    el.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, view: window }));
  }
  /** Basic Info photos. Fast pass: click them all. Slow pass: one at a time, waiting for each picture to show and closing it. */
  async function openDocs(els, slow) {
    for (const el of els) {
      clickDoc(el);
      if (slow) { await waitFor(imagePopup, 500, 25); await sleep(150); await closeImage(); } else await sleep(35);
    }
    if (!slow) await waitFor(imagePopup, 60, 20);
    await closeImage();
  }
  // The portal saves each opened document and then redraws the whole table, so an icon found earlier may be gone: always look it up again.
  // An opened document gets a different icon; that is how we know the portal registered it.
  const look = (el) => [el, ...$$('img, i, span, svg', el)].map((x) => `${x.getAttribute('src') || ''} ${x.getAttribute('class') || ''}`).join('|');
  const first = new Map(), OPEN = new Set();               // first look of each document; looks that mean "opened"
  const openedNow = (code, i) => {
    const r = rowOf(code), el = r && docs(r)[i];
    if (!r || answer(r) || clauseBtn(r)) return true;       // Validate is there: nothing more to open in this clause
    if (!el) return false;
    const k = code + '#' + i, l = look(el);
    if (!first.has(k)) first.set(k, l);
    if (first.get(k) !== l) OPEN.add(l);
    return OPEN.has(l);
  };
  let lanes = 6;
  async function openClauses(codes) {
    for (let round = 0; round < 4; round++) {
      const jobs = codes.flatMap((c) => { const r = rowOf(c); return r ? docs(r).map((_, i) => [c, i]) : []; }).filter(([c, i]) => !openedNow(c, i));
      if (!jobs.length) return;
      let next = 0, missed = 0;
      const lane = async () => {
        while (next < jobs.length) {
          const [c, i] = jobs[next++];
          if (openedNow(c, i)) continue;
          const el = docs(rowOf(c))[i]; if (!el) continue;
          clickDoc(el);
          if (!(await waitFor(() => openedNow(c, i), 3000, 25))) missed++;
        }
      };
      await Promise.all(Array.from({ length: Math.min(lanes, jobs.length) }, lane));
      await closeImage();
      if (missed > jobs.length / 3) lanes = 1;             // the portal does not cope with several at once: go one by one
    }
  }
  const noticeBtn = (exceptId) => $$('.swal2-confirm, .swal-button--confirm, .sweet-alert.visible .confirm, .bootbox .btn-primary').find(visible)
    || $$('.modal.show').filter((m) => m.id !== exceptId && shown(m) && !$('textarea', m) && !$('input[type=checkbox]', m)).map((m) => $$('button, input[type=button], a.btn', m).find((x) => /^(ok|close)$/i.test(cap(x)))).find(Boolean);
  async function dismissNotices(exceptId) {
    for (let i = 0; i < 4; i++) { const b = noticeBtn(exceptId); if (!b) return i; b.click(); await waitFor(() => noticeBtn(exceptId) !== b, 400, 20); }
    return 4;
  }
  /** Which radio is "Yes": by its value or label; falls back to the first of exactly two. */
  function yesRadio(modal) {
    const rs = $$('input[type=radio]', modal);
    const lab = (r) => txt(r.id && $(`label[for="${CSS.escape(r.id)}"]`, modal)) || txt(r.closest('label')) || '';
    return rs.find((r) => /^(yes|true)$/i.test(r.value) || /^yes\b/i.test(lab(r))) || (rs.length === 2 ? rs[0] : null);
  }
  async function fillYes(btnNow, modalId, remark, verify) {
    noAnimation(); await dismissNotices(modalId);
    const formLike = (m) => shown(m) && $('textarea', m) && $$('input[type=radio]', m).length >= 2 && !$('input[type=checkbox]', m);
    const before = new Set($$('.modal').filter(shown));
    const find = () => { const m = document.getElementById(modalId); return shown(m) ? m : $$('.modal').find((x) => !before.has(x) && formLike(x)); };
    let modal = null;
    for (let i = 0; i < 3 && !modal; i++) {
      const b = btnNow(); if (!b) break;
      b.click(); modal = await waitFor(find, 2500, 20);
      if (!modal) { await closeImage(); await dismissNotices(modalId); }
    }
    if (!modal) return { ok: false, error: 'the form did not open' };
    const close = () => closeModal(modal, (m) => $('input[type=button], button[data-dismiss="modal"], button[data-bs-dismiss="modal"], .close, .btn-close', m));
    const fail = async (error) => { await close(); return { ok: false, error }; };
    const yes = yesRadio(modal);
    if (!yes) return fail('the Yes option was not found');
    for (let i = 0; i < 3 && !yes.checked; i++) { yes.click(); await waitFor(() => yes.checked, 200, 20); await dismissNotices(modal.id); }
    if (!yes.checked) return fail('could not select Yes');
    const ta = $('textarea', modal), sub = $('input[type=submit], button[type=submit]', modal);
    if (!ta || !sub) return fail('the remark box or Submit was not found');
    if (ta.maxLength > 0 && remark.length > ta.maxLength) return fail(`the portal allows only ${ta.maxLength} letters here and the remark has ${remark.length}`);
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set.call(ta, remark);
    ta.dispatchEvent(new Event('input', { bubbles: true })); ta.dispatchEvent(new Event('change', { bubbles: true }));
    await sleep(20);
    sub.click();
    const end = Date.now() + 10000; let saved = false;      // the portal often leaves the form open: trust the page, not the form
    while (!(saved = !!verify()) && Date.now() < end) { await dismissNotices(modal.id); await sleep(30); }
    await dismissNotices(modal.id); await close();
    return saved ? { ok: true } : { ok: false, error: 'could not confirm that the portal saved it' };
  }
  const guard = () => (level() === 'Silver' ? null : { ok: false, error: 'this is not a Silver case' });

  /** Opens the documents of several clauses up front, so their Validate buttons are ready when their turn comes. */
  async function openAll({ codes }) {
    const g = guard(); if (g) return g;
    noAnimation();
await openClauses(codes);
    return { ok: true };
  }
  async function fillClause({ code, remark }) {
    const g = guard(); if (g) return g;
    let r = rowOf(code);
    if (!r) return { ok: false, error: 'not found on this page' };
    if (answer(r)) return { ok: true, skipped: true };
    const ready = () => { r = rowOf(code); return r && clauseBtn(r); };
    if (!docs(r).length && !ready()) return { ok: false, error: 'no document is uploaded, so Validate is not shown' };
    if (!(await waitFor(ready, 400, 25))) { await openClauses([code]); await waitFor(ready, 2500, 25); }
    if (!ready()) return { ok: false, error: `Validate did not appear (${docs(rowOf(code)).filter((_, i) => openedNow(code, i)).length} of ${docs(rowOf(code)).length} documents opened)`, debug: docs(rowOf(code)).map(look).join('; ').slice(0, 700) + ' || ' + describe(rowOf(code)) };
    return fillYes(ready, 'AssessorRemarks', remark, () => answer(rowOf(code)) === 'Yes');
  }
  async function fillBasic({ kind, remark }) {
    const g = guard(); if (g) return g;
    const b = BASIC[kind];
    if (!paneB()) return { ok: false, error: 'the Basic Info tab was not found' };
    const left = () => basicBtns(b.fn, /validate/i);
    if (!left().length && basicBtns(b.fn, /^edit$/i).length) return { ok: true, skipped: true };
    noAnimation();
    const pics = () => $$('img', paneB()).filter((x) => !x.closest('.modal') && /Photos/i.test(x.getAttribute('src') || ''));
    if (!left().length) await openDocs(pics(), false);
    if (!(await waitFor(() => left().length, 1500, 30))) { await openDocs(pics(), true); await waitFor(() => left().length, 4000, 30); }
    if (!left().length) return { ok: false, error: 'Validate did not appear after opening the photos' };
    for (let n = 0; n < 30; n++) {                         // a unit can have several products: one form each
      const count = left().length;
      if (!count) return { ok: true };
      let res = await fillYes(() => left()[0], b.modal, remark, () => left().length < count);
      if (!res.ok && /did not open/.test(res.error)) { await openDocs(pics(), true); res = await fillYes(() => left()[0], b.modal, remark, () => left().length < count); }
      if (!res.ok) return { ...res, debug: left().map((x) => x.getAttribute('ng-click')).join('; ') + ' | forms: ' + $$('.modal').map((m) => m.id).join(', ') };
    }
    return { ok: false, error: 'too many products' };
  }
  /** "Exempted from Remote/Site Assessment" = No, as in the final remark ("There is no exemption to any parameter"). */
  async function setNotExempted() {
    const g = guard(); if (g) return g;
    noAnimation();
    const all = () => $$('#elements-tab-pane input[type=radio][ng-model="s.IsAssessmentExcempted"][value="No"]').filter((x) => !x.closest('.ng-hide'));
    const n = all().length; let wait = 1500;
    if (!n) return { ok: false, error: 'the question was not found, please set it yourself' };
    for (const r of all().filter((x) => !x.checked)) { r.click(); if (await waitFor(() => noticeBtn(''), wait, 20)) await dismissNotices(''); else wait = 40; }
    const open = all().filter((x) => !x.checked).length;
    return open ? { ok: false, error: `${open} of ${n} are still not set to No` } : { ok: true };
  }

  const H = { getCase, getList, openAll, fillClause, fillBasic, setNotExempted };
  chrome.runtime.onMessage.addListener((msg, _s, send) => {
    if (!msg || !Object.hasOwn(H, msg.action)) return false;
    Promise.resolve().then(() => H[msg.action](msg)).then(send, (e) => send({ ok: false, error: String((e && e.message) || e) }));
    return true;
  });
})();
