/* ZedSilverBySUGAR side panel. The assessor checks the evidence; this fills Yes + their own remark for what they confirmed. */
(() => {
  const $ = (s) => document.querySelector(s);
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const HOST = 'https://loginzed.msme.gov.in', REPO = 'luviiiii/ZedSilverBySUGAR';
  function h(tag, props, ...kids) {
    const e = document.createElement(tag);
    for (const [k, v] of Object.entries(props || {})) k.startsWith('on') ? e.addEventListener(k.slice(2), v) : k in e ? (e[k] = v) : e.setAttribute(k, v);
    e.append(...kids.flat().filter((x) => x != null)); return e;
  }
  let own = {}, busy = false, stop = false, view = '', C = null, tabId = null, seq = 0;
  const OUT = {};                                    // clauses unticked per case, kept while the assessor looks at documents in other tabs
  const remark = (code) => own[code] || ZS.remarks[code] || '';
  const status = (t, err) => { $('#status').textContent = t || ''; $('#status').className = 'status' + (err ? ' err' : ''); };
  const progress = (a, b) => { $('.progress').hidden = !b; $('#bar').style.width = b ? Math.round((100 * a) / b) + '%' : '0'; };
  const send = async (msg) => {
    try { return await chrome.tabs.sendMessage(tabId, msg); } catch (e) { return { ok: false, error: 'the portal page is not ready - refresh it (F5) and try again' }; }
  };
  async function portalTab() {
    const mine = (await chrome.tabs.query({ active: true, currentWindow: true }))[0];
    return mine && String(mine.url).startsWith(HOST) ? mine : null;
  }
  const todoOf = (c) => {
    const t = [];
    for (const k of ['SITE', 'PRODUCT']) t.push({ code: k, name: k === 'SITE' ? 'Site photos' : 'Product photos', done: c.basic[k].done });
    c.clauses.forEach((x) => t.push({ code: x.code, name: x.text, done: !!x.answer, answer: x.answer }));
    return t;
  };

  // ---- what to show for the page that is open
  async function refresh(force) {
    if (busy) return;
    const my = ++seq, t = await portalTab(), url = t ? t.url : '';
    if (!force && url === view && (C || !/DaDetails/i.test(url))) return;
    const reset = () => { ['#pick', '#okRow', '#go'].forEach((s) => { $(s).hidden = true; }); $('#ok').checked = false; $('#cases').replaceChildren(); $('#clauses').replaceChildren(); C = null; };
    const act = (text, fn, off) => { const b = $('#go'); b.hidden = false; b.textContent = text; b.disabled = !!off; b.onclick = fn; };
    if (url !== view) { reset(); status(''); }
    view = url;
    if (!t) { reset(); $('#hint').textContent = 'Open the assessor portal and sign in.'; return act('Open the assessor portal', () => chrome.tabs.create({ url: HOST + '/' })); }
    tabId = t.id;
    if (/DaDetails/i.test(url)) {
      $('#hint').textContent = 'Reading the case…';
      let c = null;
      for (let i = 0; i < 16; i++) { c = await send({ action: 'getCase' }); if (my !== seq) return; if (c.ok && c.clauses.length) break; await sleep(500); }
      if (my !== seq || busy) return;
      reset();
      if (!c.ok || !c.clauses.length) { $('#hint').textContent = 'Could not read this case. Refresh the portal page (F5), then press Try again.'; return act('Try again', () => refresh(true)); }
      if (c.level !== 'Silver') { $('#hint').textContent = `This is ${c.level ? 'a ' + c.level : 'not a Silver'} case. This extension only fills Silver cases.`; return; }
      C = c;
      const todo = todoOf(c), open = todo.filter((x) => !x.done);
      $('#hint').textContent = `${c.unitName || c.zedId}: ${open.length ? open.length + ' to fill' : 'everything is already filled'}`;
      if (!open.length) return;
      $('#clauses').replaceChildren(...todo.map((x) => h('label', { className: 'line' + (x.done ? ' done' : '') }, h('input', { type: 'checkbox', onchange: (e) => { const o = (OUT[c.zedId] = OUT[c.zedId] || new Set()); e.target.checked ? o.delete(x.code) : o.add(x.code); }, checked: !x.done && !!remark(x.code) && !(OUT[c.zedId] && OUT[c.zedId].has(x.code)), disabled: x.done || !remark(x.code), value: x.code }),
        h('span', {}, `${/^\d/.test(x.code) ? x.code + ' ' : ''}${x.name}${x.done ? ' (already answered)' : remark(x.code) ? '' : ' (no remark in your sheet)'}`))));
      $('#pick').hidden = false; $('#okRow').hidden = false;
      act('Fill all remarks', runOne, true);
      return;
    }
    if (/DaVerification/i.test(url)) {
      const l = await send({ action: 'getList' }); if (my !== seq || busy) return;
      reset();
      if (!l.ok) { $('#hint').textContent = 'Refresh the portal page (F5), then press Try again.'; return act('Try again', () => refresh(true)); }
      if (!l.items.length) { $('#hint').textContent = 'No accepted Silver cases here. Accept a case first, so it shows ASSESS.'; return act('Look again', () => refresh(true)); }
      $('#hint').textContent = 'Tick only the cases whose photos and documents you have checked.';
      $('#cases').replaceChildren(...l.items.map((x) => h('label', { className: 'line' }, h('input', { type: 'checkbox', value: x.href, onchange: () => { $('#go').disabled = !picked().length; } }), h('span', {}, `${x.name} (${x.zedId})`))));
      const picked = () => l.items.filter((x) => [...document.querySelectorAll('#cases input:checked')].some((i) => i.value === x.href));
      act('Fill the ticked cases', () => runMany(picked(), url), true);
      return;
    }
    reset(); $('#hint').textContent = 'Sign in if needed, then go to your case list.';
    act('Go to my case list', () => chrome.tabs.update(tabId, { url: HOST + '/Assessment/DaVerification' }));
  }
  $('#ok').addEventListener('change', () => { $('#go').disabled = !$('#ok').checked; });

  // ---- filling
  async function fillCase(codes, prefix) {
    const left = [], tech = []; let done = 0, halted = false;
    const nums = codes.filter((c) => /^\d/.test(c));
    for (let i = 0; i < nums.length && !stop; i += 12) { status(`${prefix}Opening documents`); progress(i, nums.length); await send({ action: 'openAll', codes: nums.slice(i, i + 12) }); }
    for (let i = 0; i < codes.length; i++) {
      if (stop) { halted = true; left.push(...codes.slice(i).map((c) => `${c}: not reached, you pressed Stop`)); break; }
      const code = codes[i];
      status(`${prefix}Filling ${code} (${i + 1} of ${codes.length})`); progress(i + 1, codes.length);
      const r = /^\d/.test(code) ? await send({ action: 'fillClause', code, remark: remark(code) }) : await send({ action: 'fillBasic', kind: code, remark: remark(code) });
      if (r && r.ok) { if (!r.skipped) done++; } else { left.push(`${code}: ${(r && r.error) || 'no answer from the page'}`); if (r && r.debug) tech.push(`${code} -> ${r.debug}`); }
    }
    if (!halted) { const e = await send({ action: 'setNotExempted' }); if (!e || !e.ok) left.push('Exempted = No: ' + ((e && e.error) || 'not set')); }
    return { done, left, tech };
  }
  async function guarded(fn) {
    busy = true; stop = false; seq++;
    $('#go').disabled = true; $('#ok').disabled = true; $('#stop').hidden = false; $('#report').replaceChildren();
    document.querySelectorAll('#clauses input, #cases input').forEach((i) => { i.disabled = true; });
    try { await fn(); } catch (e) { status(String(e.message || e), true); } finally { busy = false; $('#ok').disabled = false; $('#stop').hidden = true; progress(0, 0); await refresh(true); }
  }
  $('#stop').addEventListener('click', () => { stop = true; status('Stopping after this clause…'); });
  function report(title, res, skipped) {
    const left = res.left.concat(skipped || []);
    $('#report').append(h('div', { className: 'card' }, h('h3', {}, title), h('div', {}, `${res.done} filled` + (left.length ? `, ${left.length} left for you:` : '. Ready for your Final Submit.')),
      left.length ? h('ul', {}, left.map((x) => h('li', {}, x))) : null,
      res.tech && res.tech.length ? h('details', {}, h('summary', {}, 'Technical details for support'), h('p', { className: 'small tech' }, res.tech.join('\n'))) : null));
  }
  function finalCard(complete) {
    if (!complete) return;
    $('#report').append(h('div', { className: 'card' }, h('h3', {}, 'Final remark'), h('p', { className: 'small' }, ZS.final),
      h('button', { onclick: async (e) => { const b = e.currentTarget; try { await navigator.clipboard.writeText(ZS.final); b.textContent = 'Copied'; } catch (_) { b.textContent = 'Select the text and press Ctrl+C'; } } }, 'Copy final remark')));
  }
  const runOne = () => guarded(async () => {
    const boxes = [...document.querySelectorAll('#clauses input')], c = C, open = todoOf(c).filter((x) => !x.done).map((x) => x.code);
    const now = await send({ action: 'getCase' });
    if (!now.ok || now.zedId !== c.zedId) throw new Error('The open case changed. Check this case and tick the box again.');
    const codes = boxes.filter((b) => b.checked).map((b) => b.value), out = open.filter((x) => !codes.includes(x)).map((x) => `${x}: left out, answer it in the portal`);
    const no = c.clauses.filter((x) => x.answer === 'No').map((x) => `${x.code}: already answered No in the portal`);
    const res = await fillCase(codes, '');
    report(c.unitName || c.zedId, res, out.concat(no)); finalCard(!res.left.length && !out.length && !no.length);
    status(res.left.length || out.length ? 'Finished. Some clauses need you.' : 'Finished. Look it over, then press Final Submit.');
  });
  async function goto(url) {
    await chrome.tabs.update(tabId, { url }); await sleep(600);
    for (let i = 0; i < 80; i++) { if ((await chrome.tabs.get(tabId)).status === 'complete') return; await sleep(250); }
  }
  const runMany = (items, listUrl) => guarded(async () => {
    let all = true;
    for (let n = 0; n < items.length; n++) {
      const it = items[n], name = `${it.name} (${it.zedId})`;
      if (stop) { all = false; report(name, { done: 0, left: ['not started, you pressed Stop'] }); continue; }
      status(`Case ${n + 1} of ${items.length}: opening`); await goto(it.href);
      let c = null;
      for (let i = 0; i < 40; i++) { c = await send({ action: 'getCase' }); if (c.ok && c.clauses.length) break; await sleep(500); }
      if (!c.ok || !c.clauses.length || c.level !== 'Silver' || c.zedId !== it.zedId) { all = false; report(name, { done: 0, left: ['the case could not be read, so nothing was filled'] }); continue; }
      const open = todoOf(c).filter((x) => !x.done), none = open.filter((x) => !remark(x.code)).map((x) => `${x.code}: no remark in your sheet`);
      const no = c.clauses.filter((x) => x.answer === 'No').map((x) => `${x.code}: already answered No in the portal`);
      const res = await fillCase(open.filter((x) => remark(x.code)).map((x) => x.code), `Case ${n + 1} of ${items.length}: `);
      if (res.left.length || none.length || no.length) all = false;
      report(name, res, none.concat(no));
    }
    finalCard(all); await goto(listUrl);
    status('Finished. Open each case, look it over and press Final Submit yourself.');
  });

  // ---- remarks editor
  const save = () => chrome.storage.local.set({ zs: { own } });
  function editor() {
    $('#edit').replaceChildren(...Object.keys(ZS.remarks).sort((a, b) => (/^\d/.test(a) - /^\d/.test(b)) || a.localeCompare(b, 'en', { numeric: true })).map((k) => h('label', {}, k === 'SITE' ? 'Site photos' : k === 'PRODUCT' ? 'Product photos' : k,
      h('textarea', { value: remark(k), onchange: (e) => { const v = e.target.value.trim(); if (!v || v === ZS.remarks[k]) delete own[k]; else own[k] = v; e.target.value = remark(k); save(); } }))));
  }
  $('#alt31').addEventListener('click', () => { own['3.1'] = ZS.alt31; save(); editor(); status('3.1 now uses the audit results remark.'); });

  // ---- tells the user when a newer release is on GitHub (never installs by itself)
  const newer = (a, b) => { const p = (v) => String(v).replace(/^v/, '').split('.').map(Number), x = p(a), y = p(b); for (let i = 0; i < 3; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0); return false; };
  async function checkUpdate() {
    try {
      const r = await fetch(`https://api.github.com/repos/${REPO}/releases/latest`); if (!r.ok) return;
      const j = await r.json(); if (!newer(j.tag_name, chrome.runtime.getManifest().version)) return;
      const z = (j.assets || []).find((a) => /\.zip$/i.test(a.name));
      $('#update').hidden = false;
      $('#update').replaceChildren(h('div', { className: 'bt' }, `Version ${String(j.tag_name).replace(/^v/, '')} is ready`), h('div', { className: 'small' }, 'Download it, unzip over your old folder, then press the reload arrow on chrome://extensions.'),
        h('div', { className: 'row' }, h('button', { onclick: () => chrome.tabs.create({ url: z ? z.browser_download_url : j.html_url }) }, 'Download update'), h('button', { onclick: () => chrome.tabs.create({ url: 'chrome://extensions' }) }, 'Open extensions page')));
    } catch (e) { /* offline */ }
  }

  $('#ver').textContent = 'v' + chrome.runtime.getManifest().version;
  chrome.tabs.onActivated.addListener(() => refresh());
  chrome.tabs.onUpdated.addListener((id, info) => { if (info.status === 'complete' || info.url) refresh(id === tabId && info.status === 'complete'); });
  chrome.storage.local.get('zs').then((o) => { own = (o.zs && o.zs.own) || {}; editor(); refresh(true); checkUpdate(); });
})();
