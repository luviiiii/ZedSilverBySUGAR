// Mock of the assessor portal (structure taken from the Bronze pages): Validate shows only after every document is opened,
// saving happens after a delay, and the clause form stays open after saving.
const http = require('http');
exports.saves = []; exports.finals = [];
const ZS = require('../lib/remarks.js');
const codes = Object.keys(ZS.remarks).filter((k) => /^\d/.test(k)).concat('20.9');
const page = (id, lvl) => `<!doctype html><style>.ng-hide{display:none!important}.modal{display:none}.modal.show{display:block}</style>
<div id="overview-tab-pane"><table><tr><th>ZED ID</th><td>${id}</td></tr><tr><th>Unit Name</th><td>UNIT ${id.slice(-1)}</td></tr><tr><th>Certification</th><td>${lvl}</td></tr></table></div>
<div id="basicInfo-tab-pane" style="display:none"><img src="/Photos/a.jpg"><img src="/Photos/b.jpg">
<input type="button" class="ng-hide b" value="Validate" ng-click="ValidateSiteExteriorPhotos()"><input type="button" class="ng-hide b" value="Validate" ng-click="ValidateProduct(p)"><input type="button" class="ng-hide b" value="Validate" ng-click="ValidateProduct(p)"></div>
<div id="elements-tab-pane"><table>${codes.map((c) => `<tr data-c="${c}"><th>${c}</th><td>Question ${c}</td><td>${c === '7.2' ? '' : `<table>${Array.from({ length: c === '3.2' ? 12 : 1 + (parseInt(c) % 4) }, (_, i) => `<tr><td>Doc ${i}<a href="/Photos/x/Silver/Evidences/${i}.pdf" ng-click="UpdateTimestamp(e)" target="_blank"><img src="/red.png"></a></td></tr>`).join('')}</table>`}</td><td>${c === '1.2' ? 'Yes' : c === '1.3' ? 'No' : ''}</td><td></td><td><input type="button" class="ng-hide v" value="Validate" ng-click="UpdateConfirmanceNo(s)"><input type="radio" name="x${c}" ng-model="s.IsAssessmentExcempted" value="Yes"><input type="radio" name="x${c}" ng-model="s.IsAssessmentExcempted" value="No"></td></tr>`).join('')}</table></div>
<input type="checkbox" id="declare"><button id="final">Final Submit</button>
${['AssessorRemarks', 'ValidateSiteExterior', 'ProductForm'].map((m) => `<div class="modal" id="${m}"><input type="button" value="Close" class="c"><label><input type="radio" name="r${m}"> Yes</label><label><input type="radio" name="r${m}"> No</label><textarea></textarea><input type="submit" value="Submit"></div>`).join('')}
<div class="modal" id="Allot"><img onclick="this.parentElement.classList.remove('show')" src="x"><div class="modal-footer"><input type="button" value="Close"></div></div>
<div class="modal" id="note">Success <button>OK</button></div>
<script>
const Q=(s,r)=>[...(r||document).querySelectorAll(s)];let cur=null;const post=(p,o)=>fetch(p,{method:'POST',body:JSON.stringify(o)});
document.querySelector('#final').onclick=()=>post('/final',{});document.querySelector('#declare').onclick=()=>post('/final',{});
const opened=new Set(),html={};
// like the real portal: opening a document is saved on the server and the answer redraws every document icon (old icons are gone)
function redraw(){Q('[data-c]').forEach(r=>{const c=r.dataset.c;const cell=r.children[2];html[c]=html[c]||cell.innerHTML;Q('a',cell).forEach(a=>a.onclick=null);cell.innerHTML=html[c];const as=Q('a',cell);as.forEach((a,i)=>{const k=c+':'+i;if(opened.has(k))a.firstElementChild.src='/blue.png';a.onclick=()=>setTimeout(()=>{opened.add(k);redraw()},300)});
 if(as.length&&as.every((a,i)=>opened.has(c+':'+i))&&!r.children[3].textContent)Q('.v',r)[0].classList.remove('ng-hide')})}redraw();
Q('#basicInfo-tab-pane img').forEach(i=>i.addEventListener('click',()=>{i.dataset.o=1;document.querySelector('#Allot').classList.add('show');if(Q('#basicInfo-tab-pane img').every(x=>x.dataset.o))Q('.b').forEach(b=>b.classList.remove('ng-hide'))}));
document.querySelector('#Allot .modal-footer input').onclick=()=>{document.querySelector('#Allot').classList.remove('show');};
document.querySelector('#note button').onclick=()=>document.querySelector('#note').classList.remove('show');
Q('.v').forEach(b=>b.onclick=()=>open_('AssessorRemarks',b));Q('.b').forEach(b=>b.onclick=()=>open_(/Site/.test(b.getAttribute('ng-click'))?'ValidateSiteExterior':'ProductForm',b));
function open_(id,b){cur=b;const m=document.getElementById(id);Q('input[type=radio]',m).forEach(r=>r.checked=false);m.querySelector('textarea').value='';setTimeout(()=>m.classList.add('show'),80)}
Q('.modal').forEach(m=>{const c=m.querySelector('.c');if(!c)return;c.onclick=()=>m.classList.remove('show');m.querySelector('[type=submit]').onclick=()=>{const b=cur,r=b.closest('[data-c]'),y=Q('input[type=radio]',m)[0].checked,t=m.querySelector('textarea').value;const code=r?r.dataset.c:m.id;
 if(code==='9.4')return; // the portal silently fails to save this one
 setTimeout(()=>{post('/save',{id:'${id}',code,y,t});if(r){r.children[3].textContent=y?'Yes':'No';r.children[4].textContent=t;b.classList.add('ng-hide')}else b.value='Edit';document.querySelector('#note').classList.add('show')},120)}});
</script>`;
const list = () => `<table>${[['ZEDMSME1', 'Silver', 1], ['ZEDMSME2', 'Silver', 1], ['ZEDMSME3', 'Bronze', 1], ['ZEDMSME4', 'Silver', 0]].map(([i, l, a]) => `<tr><td>1</td><td>x</td><td>${i}<br>UNIT ${i.slice(-1)}</td><td>${a ? `<a href="/Assessment/DaDetails?zedId=${i}&Certification=${l}">ASSESS</a>` : '<button>ACCEPT</button>'}</td></tr>`).join('')}</table>`;
exports.start = () => new Promise((ok) => { const s = http.createServer((q, r) => {
  const u = new URL(q.url, 'http://x');
  if (q.method === 'POST') { let b = ''; q.on('data', (d) => (b += d)); q.on('end', () => { (u.pathname === '/save' ? exports.saves : exports.finals).push(JSON.parse(b)); r.end('{}'); }); return; }
  r.setHeader('content-type', 'text/html');
  r.end(/DaVerification/.test(u.pathname) ? list() : /DaDetails/.test(u.pathname) ? page(u.searchParams.get('zedId'), u.searchParams.get('Certification')) : 'home');
}).listen(0, '127.0.0.1', () => ok(s)); });
