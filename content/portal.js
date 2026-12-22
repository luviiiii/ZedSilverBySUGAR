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
  const docs = (r) => $$('a[href]', r).filter((a) => /Evidences|Photos|\.pdf|\.jpe?g|\.png/i.test(a.getAttribute('href') || ''));
  const clauseBtn = (r) => $$('[ng-click^="UpdateConfirmanceNo"]', r).find(visible);
  const basicBtns = (fn, word) => (paneB() ? $$(`[ng-click^="${fn}"]`, paneB()).filter((b) => visible(b) && word.test(cap(b))) : []);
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
  /** Click a document/photo the way the assessor does (this is what reveals Validate) without opening a new tab. */
  async function openEl(el) {
    el.addEventListener('click', (e) => e.preventDefault(), { capture: true, once: true });
    el.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, view: window }));
    await sleep(120);
    const m = $$('.modal.show').find((x) => $('img', x) && !$('textarea', x));
    const c = m && ($('.modal-footer input, .modal-footer button', m) || $('img[onclick]', m) || $('[data-dismiss="modal"], .close, .btn-close', m));
    if (c) { c.click(); await sleep(80); }
  }
  async function dismissNotices(exceptId) {
    for (let i = 0; i < 3; i++) {
      const b = $$('.swal2-confirm, .swal-button--confirm, .sweet-alert.visible .confirm, .bootbox .btn-primary').find(visible)
        || $$('.modal.show').filter((m) => m.id !== exceptId && !$('textarea', m) && !$('input[type=checkbox]', m)).map((m) => $$('button, input[type=button], a.btn', m).find((x) => /^(ok|close)$/i.test(cap(x)))).find(Boolean);
      if (!b) return;
      b.click(); await sleep(350);
    }
  }
  /** Which radio is "Yes": by its value or label; falls back to the first of exactly two. */
  function yesRadio(modal) {
    const rs = $$('input[type=radio]', modal);
    const lab = (r) => txt(r.id && $(`label[for="${CSS.escape(r.id)}"]`, modal)) || txt(r.closest('label')) || '';
    return rs.find((r) => /^(yes|true)$/i.test(r.value) || /^yes\b/i.test(lab(r))) || (rs.length === 2 ? rs[0] : null);
  }
  async function fillYes(btn, modalId, remark, verify) {
    await dismissNotices(modalId);
    btn.click();
    const modal = await waitFor(() => { const m = document.getElementById(modalId); return shown(m) ? m : null; }, 5000);
    if (!modal) return { ok: false, error: 'the form did not open' };
    const close = async () => { const m = document.getElementById(modalId); if (shown(m)) { const c = $('input[type=button], button[data-dismiss="modal"], .close, .btn-close', m); if (c) c.click(); await sleep(250); } };
    const fail = async (error) => { await close(); return { ok: false, error }; };
    const yes = yesRadio(modal);
    if (!yes) return fail('the Yes option was not found');
    for (let i = 0; i < 3 && !yes.checked; i++) { yes.click(); await sleep(200); await dismissNotices(modalId); }
    if (!yes.checked) return fail('could not select Yes');
    const ta = $('textarea', modal), sub = $('input[type=submit], button[type=submit]', modal);
    if (!ta || !sub) return fail('the remark box or Submit was not found');
    if (ta.maxLength > 0 && remark.length > ta.maxLength) return fail(`the portal allows only ${ta.maxLength} letters here and the remark has ${remark.length}`);
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set.call(ta, remark);
    ta.dispatchEvent(new Event('input', { bubbles: true })); ta.dispatchEvent(new Event('change', { bubbles: true }));
    await sleep(80);
    sub.click();
    await sleep(250); await dismissNotices(modalId);
    const saved = await waitFor(verify, 10000, 150);       // the portal often leaves the form open: trust the page, not the form
    await close();
    return saved ? { ok: true } : { ok: false, error: 'could not confirm that the portal saved it' };
  }
  const guard = () => (level() === 'Silver' ? null : { ok: false, error: 'this is not a Silver case' });

  async function fillClause({ code, remark }) {
    const g = guard(); if (g) return g;
    let r = rowOf(code);
    if (!r) return { ok: false, error: 'not found on this page' };
    if (answer(r)) return { ok: true, skipped: true };
    if (!clauseBtn(r)) for (const a of docs(r)) await openEl(a);
    const btn = await waitFor(() => { r = rowOf(code); return r && clauseBtn(r); }, 6000);
    if (!btn) return { ok: false, error: docs(rowOf(code)).length ? 'Validate did not appear after opening the documents' : 'no document is uploaded, so Validate is not shown' };
    return fillYes(btn, 'AssessorRemarks', remark, () => answer(rowOf(code)) === 'Yes');
  }
  async function fillBasic({ kind, remark }) {
    const g = guard(); if (g) return g;
    const b = BASIC[kind];
    if (!paneB()) return { ok: false, error: 'the Basic Info tab was not found' };
    if (!basicBtns(b.fn, /validate/i).length) {
      if (basicBtns(b.fn, /^edit$/i).length) return { ok: true, skipped: true };
    }
    for (const i of $$('img', paneB()).filter((x) => /Photos/i.test(x.getAttribute('src') || ''))) await openEl(i);
    if (!(await waitFor(() => basicBtns(b.fn, /validate/i).length, 6000))) return { ok: false, error: 'Validate did not appear after opening the photos' };
    for (let n = 0; n < 30; n++) {                         // a unit can have several products: one form each
      const left = basicBtns(b.fn, /validate/i);
      if (!left.length) return { ok: true };
      const res = await fillYes(left[0], b.modal, remark, () => basicBtns(b.fn, /validate/i).length < left.length);
      if (!res.ok) return res;
    }
    return { ok: false, error: 'too many products' };
  }
  /** "Exempted from Remote/Site Assessment" = No, as in the final remark ("There is no exemption to any parameter"). */
  async function setNotExempted() {
    const g = guard(); if (g) return g;
    const q = '#elements-tab-pane input[type=radio][ng-model="s.IsAssessmentExcempted"][value="No"]';
    let changed = 0;
    for (const r of $$(q).filter((x) => !x.closest('.ng-hide') && !x.checked)) { r.click(); changed++; await sleep(400); await dismissNotices(''); }
    return { ok: true, changed };
  }

  const H = { getCase, getList, fillClause, fillBasic, setNotExempted };
  chrome.runtime.onMessage.addListener((msg, _s, send) => {
    if (!msg || !Object.hasOwn(H, msg.action)) return false;
    Promise.resolve().then(() => H[msg.action](msg)).then(send, (e) => send({ ok: false, error: String((e && e.message) || e) }));
    return true;
  });
})();
