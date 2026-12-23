{
/* =============== utils =============== */
const $=id=>document.getElementById(id);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
// 마크다운 → HTML (한 줄은 인라인만, 여러 줄은 제목·목록·표·코드블록까지)
const mdInline=t=>esc(t).replace(/`([^`]+)`/g,'<code>$1</code>').replace(/\*\*(.+?)\*\*/g,'<b>$1</b>').replace(/(^|[^*])\*([^*\s][^*]*?)\*(?!\*)/g,'$1<i>$2</i>')
 .replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g,'<a href="$2" target="_blank" rel="noopener">$1</a>')
 .replace(/(^|[\s(（])(https?:\/\/[^\s)<>"'（）]+)/g,'$1<a href="$2" target="_blank" rel="noopener">$2</a>');
function md(s){s=String(s??'');if(!s.includes('\n'))return mdInline(s);
 const L=s.replace(/\r/g,'').split('\n'),out=[];let i=0;
 const isRow=l=>/^\s*\|.*\|\s*$/.test(l),cells=l=>l.trim().replace(/^\||\|$/g,'').split('|').map(c=>c.trim());
 while(i<L.length){const l=L[i];
  if(/^\s*```/.test(l)){const buf=[];i++;while(i<L.length&&!/^\s*```/.test(L[i]))buf.push(L[i++]);i++;out.push(`<pre>${esc(buf.join('\n'))}</pre>`);continue}
  const h=l.match(/^\s*(#{1,4})\s+(.*)$/);if(h){const n=Math.min(6,h[1].length+3);out.push(`<h${n} class="mdh">${mdInline(h[2])}</h${n}>`);i++;continue}
  if(/^\s*(-{3,}|\*{3,})\s*$/.test(l)){out.push('<hr>');i++;continue}
  if(isRow(l)&&i+1<L.length&&/^\s*\|?\s*:?-{2,}/.test(L[i+1])){const hd=cells(l);i+=2;const rows=[];while(i<L.length&&isRow(L[i]))rows.push(cells(L[i++]));
   out.push(`<div class="mdt"><table><thead><tr>${hd.map(c=>`<th>${mdInline(c)}</th>`).join('')}</tr></thead><tbody>${rows.map(r=>`<tr>${r.map(c=>`<td>${mdInline(c)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`);continue}
  if(/^\s*([-*•]|\d+[.)])\s+/.test(l)){const ol=/^\s*\d+[.)]/.test(l),items=[];while(i<L.length&&(ol?/^\s*\d+[.)]\s+/:/^\s*[-*•]\s+/).test(L[i])){items.push(L[i].replace(/^\s*([-*•]|\d+[.)])\s+/,''));i++}
   out.push(`<${ol?'ol':'ul'} class="mdl">${items.map(x=>`<li>${mdInline(x)}</li>`).join('')}</${ol?'ol':'ul'}>`);continue}
  if(!l.trim()){i++;continue}
  const para=[];while(i<L.length&&L[i].trim()&&!/^\s*(```|#{1,4}\s|[-*•]\s|\d+[.)]\s)/.test(L[i])&&!isRow(L[i]))para.push(L[i++]);
  if(para.length)out.push(`<p class="mdp">${para.map(mdInline).join('<br>')}</p>`);else{out.push(`<p class="mdp">${mdInline(l)}</p>`);i++}
 }
 return `<div class="md">${out.join('')}</div>`}
/* 브라우저 저장은 계정별로 나눈다: rv:<계정>:키 (화면 설정만 공용) */
let NS=null;const LS_GLOBAL=new Set(['rv:auto','rv:autohl','rv:fit','rv:tab']);
const lsk=k=>(k.startsWith('rv:')&&!LS_GLOBAL.has(k))?`rvu:${NS||'pending'}:${k.slice(3)}`:k;
const ls={get(k,d){try{const v=localStorage.getItem(lsk(k));return v==null?d:JSON.parse(v)}catch(e){return d}},set(k,v){try{localStorage.setItem(lsk(k),JSON.stringify(v))}catch(e){}},del(k){try{localStorage.removeItem(lsk(k))}catch(e){}}};
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const toast=(t,ms=2600)=>{const e=$('toast');e.textContent=t;e.classList.add('show');clearTimeout(toast.t);toast.t=setTimeout(()=>e.classList.remove('show'),ms)};
const today=()=>{const d=new Date();return `${d.getFullYear()}. ${String(d.getMonth()+1).padStart(2,'0')}. ${String(d.getDate()).padStart(2,'0')}`};
const uid8=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,7);
const CAT={problem:'문제',method:'방법',result:'결과',novelty:'새로움',limit:'한계'};
const UCOL={y:'#ffd400',g:'#4cd964',b:'#5ac8fa',p:'#ff6fb5'};
const TABS=[['sum','요약'],['tr','번역'],['ex','해설'],['memo','메모'],['qa','질문'],['ppt','리뷰 자료']];
const BUILTIN='pbfeb2025';
let cap={};               // capabilities
let D=null;               // open document

/* =============== storage: db (계정) → localStorage 폴백, blob: assets → IndexedDB =============== */
const idb={db:null,async open(){if(this.db)return this.db;return this.db=await new Promise((res,rej)=>{const r=indexedDB.open('paper-reader',1);r.onupgradeneeded=()=>r.result.createObjectStore('b');r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error)})},
 async put(k,v){const d=await this.open();return new Promise((res,rej)=>{const t=d.transaction('b','readwrite');t.objectStore('b').put(v,k);t.oncomplete=res;t.onerror=()=>rej(t.error)})},
 async get(k){const d=await this.open();return new Promise((res,rej)=>{const r=d.transaction('b').objectStore('b').get(k);r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error)})},
 async del(k){const d=await this.open();return new Promise(res=>{const t=d.transaction('b','readwrite');t.objectStore('b').delete(k);t.oncomplete=res;t.onerror=res})}};
const KV={
 root(){return 'data/users/'+cap.uid},
 lk(pid,col,key){return `rv:${pid}:${col}:${key}`},
 async get(pid,col,key){
  if(cap.db){try{const s=await withTimeout(cap.db.doc(`${this.root()}/${pid}/${col}/${key}`).get(),10000);if(s.exists){const v=JSON.parse(s.data().j);ls.set(this.lk(pid,col,key),v);return v}if(!s.metadata?.fromCache)return ls.get(this.lk(pid,col,key),null)}catch(e){}}
  return ls.get(this.lk(pid,col,key),null)},
 async set(pid,col,key,v){ls.set(this.lk(pid,col,key),v);if(cap.db)try{await cap.db.doc(`${this.root()}/${pid}/${col}/${key}`).set({j:JSON.stringify(v),t:Date.now()})}catch(e){}},
 async list(pid,col){
  if(cap.db){try{const s=await withTimeout(cap.db.collection(`${this.root()}/${pid}/${col}`).get(),10000);return s.docs.map(d=>JSON.parse(d.data().j))}catch(e){}}
  const out=[],pre=lsk(`rv:${pid}:${col}:`);try{for(let i=0;i<localStorage.length;i++){const k=localStorage.key(i);if(k.startsWith(pre)){try{out.push(JSON.parse(localStorage.getItem(k)))}catch(e){}}}}catch(e){}return out},
 async del(pid,col,key){ls.del(this.lk(pid,col,key));if(cap.db)try{await cap.db.doc(`${this.root()}/${pid}/${col}/${key}`).delete()}catch(e){}},
 async lib(){return (await this._lib()).filter(r=>!r.builtin||r.explicit)},
 async _lib(){
  let out=[];
  if(cap.db){try{const s=await withTimeout(cap.db.collection(this.root()).get(),10000);out=s.docs.map(d=>{try{return JSON.parse(d.data().j)}catch(e){return null}}).filter(r=>r&&r.kind==='paper')}catch(e){out=null}}
  const loc=ls.get('rv:lib',{});
  if(!out)out=Object.values(loc);else{const ids=new Set(out.map(r=>r.id));for(const r of Object.values(loc))if(!ids.has(r.id)){out.push(r);if(cap.db)this.saveRec(r)}}
  return out},
 async saveRec(r){const loc=ls.get('rv:lib',{});loc[r.id]=r;ls.set('rv:lib',loc);if(cap.db)try{await cap.db.doc(`${this.root()}/${r.id}`).set({j:JSON.stringify(r),t:Date.now()})}catch(e){}},
 async delRec(id){const loc=ls.get('rv:lib',{});delete loc[id];ls.set('rv:lib',loc);if(cap.db)try{await cap.db.doc(`${this.root()}/${id}`).delete()}catch(e){}}
};
function withTimeout(p,ms){return Promise.race([p,new Promise((_,r)=>setTimeout(()=>r(new Error('timeout')),ms))])}
const BLOB={
 async put(blob){if(cap.assets){try{const r=await cap.assets.upload(blob);return {a:r.id}}catch(e){console.warn(e);if(window.__PR_SERVER__)throw new Error(e?.message||'서버에 올리지 못했습니다')}}const k='b'+uid8();await idb.put(k,blob);return {i:k}},
 async get(ref){if(!ref)return null;if(ref.a){const r=await fetch('/_blob/'+ref.a);if(!r.ok)throw new Error('파일을 불러오지 못했습니다');return r.blob()}if(ref.i)return idb.get(ref.i);return null},
 async del(ref){if(!ref)return;if(ref.a&&cap.assets)try{await cap.assets.delete(ref.a)}catch(e){}if(ref.i)await idb.del(ref.i)}
};

/* =============== Claude =============== */
const SYS_ROLE='반드시 한국어로 답하라. 당신은 금속 적층제조·제조 데이터·머신러닝에 밝은 연구 조력자다. 사용자는 한국 연구자(금속 AM 데이터 플랫폼 개발)다. 한국어로 답하라.';
const PAPER_MAX=120000;
/* 논문 본문은 항상 같은 모양으로 프롬프트 맨 앞에 둔다 → 서버가 이 부분을 캐시해서 두 번째 호출부터 훨씬 빠르고 싸다 */
function paperBlock(){return `${SYS_ROLE}\n\n[논문: ${D.rec.title}]\n아래는 PDF에서 추출한 논문 본문이다([p.N]은 쪽 번호).\n\n${D.fullText.slice(0,PAPER_MAX)}\n<<PAPER_END>>\n\n`}
function paperCtx(){return `[논문: ${D.rec.title}]\n${D.fullText.slice(0,PAPER_MAX)}`}
async function askJSON(prompt,opts={}){
 if(!cap.sample)throw new Error('AI 연결을 기다리는 중입니다');
 const o={...opts};const v=await cap.sample.json(prompt,o);return v;
}
function jsonFrom(t){const m=String(t).replace(/```(?:json)?/gi,'').match(/\{[\s\S]*\}/);if(!m)return null;try{return JSON.parse(m[0])}catch(e){if(window.JSONRepair)return JSON.parse(window.JSONRepair.jsonrepair(m[0]));throw e}}
async function askJ(prompt,opts={}){ // sample.json 우선, 실패 시 텍스트에서 JSON 추출
 if(!cap.sample)throw new Error('AI 연결을 기다리는 중입니다. 잠시 후 다시 시도해 주세요.');
 try{return await cap.sample.json(prompt,{cache:false,...opts})}catch(e){if(e?.code==='rate_limited'||e?.code==='not_granted')throw e;const r=await cap.sample(prompt+'\n\nJSON 하나만 출력하라.',{cache:false,...opts});return jsonFrom(r.text)}
}
async function stream(prompt,{web=false,images}={},onT){
 if(!cap.sample){onT('AI 연결을 기다리는 중입니다. 잠시 후 다시 눌러 주세요.');return}
 try{const o={cache:false,onText:({text})=>onT(text)};if(web&&cap.webOK)o.webSearch=true;if(images)o.images=images;
  const r=await cap.sample([{role:'user',content:paperBlock()+`[현재 ${cur}쪽]\n\n요청: `+prompt}],o);
  let t=r.text;if(r.sources?.length)t+='\n\n출처:\n'+r.sources.filter(s=>/^https?:\/\//.test(s.url)).map(s=>`- ${s.title||''} ${s.url}`).join('\n');onT(t);return t}
 catch(e){onT(errMsg(e))}
}
const errMsg=e=>e?.code==='rate_limited'?'요청이 많아 잠시 후 다시 시도해 주세요.':e?.code==='not_granted'?'AI 사용이 허용되지 않았습니다.':'답을 받지 못했습니다: '+(e?.message||e);

/* =============== documents =============== */
let openTab=null, libFilter='all', libQ='';
let vp=1, cur=1, tab=(t=>['gl','ref'].includes(t)?'tr':t)(ls.get('rv:tab','tr')), auto=true, revealed={}, hits=[], refOut={}, refFocus=-1, att=null, capOn=false, capTarget=null, busy=false;
const builtinRec=()=>({kind:'paper',id:BUILTIN,title:'Machine learning-enabled real-time anomaly detection for electron beam powder bed fusion additive manufacturing',authors:'Cannizzaro, Antonioni, Ponzio, Galati, Patti, Di Cataldo',venue:'J. Intelligent Manufacturing 36 (2025)',doi:'10.1007/s10845-024-02359-6',n:15,builtin:true,created:0,opened:0,lastPage:1,visited:[]});

async function openPaper(rec){
 $('lib').classList.remove('show');
 // 예전에 올린 논문도 처음 열 때 한 번 팀 서가에 꽂음 (직접 끈 논문은 제외)
 if(window.__PR_SERVER__&&rec?.src?.a&&rec.shared===undefined&&!rec.builtin&&ls.get('rv:shareDef',true))setTimeout(()=>sharePaper(rec,true).catch(()=>{}),1500);
 $('pages').innerHTML='<p class="note" style="text-align:center;padding:40px"><span class="spin"></span>논문을 여는 중…</p>';
 $('dTitle').textContent=rec.title;
 const d={rec,id:rec.id,pages:[],lines:[],tr:{},ai:null,hls:[],chat:[],deck:null,pdf:null,fullText:'',built:{},rendered:{}};
 try{
  if(rec.builtin){
   const [t,a,r,pt]=await Promise.all([fetch('text.json').then(r=>r.json()),fetch('auto.json').then(r=>r.json()),fetch('refs.json').then(r=>r.json()),fetch('paper.txt').then(r=>r.text())]);
   d.lines=t;d.n=15;d.pages=Array.from({length:15},()=>({w:1406,h:1868}));d.fullText=pt;
   window.PAGES.forEach(pg=>d.tr[pg.p]={title:pg.title,t:pg.t,e:pg.e,html:true});
   const X=window.EXTRA;
   d.ai={title:rec.title,authors:rec.authors,venue:rec.venue,tldr:X.summary.tldr,rows:X.summary.rows,nums:X.summary.nums,glossary:X.glossary,highlights:a,outline:X.outline,figs:X.figs,refs:r,bibtex:X.bibtex,apa:X.apa};
  }else{
   const blob=await BLOB.get(rec.src);if(!blob)throw new Error('저장된 PDF를 찾지 못했습니다');
   await loadPdf(d,await blob.arrayBuffer());
   const saved=await KV.list(rec.id,'tr');for(const v of saved)if(v&&v.p)d.tr[v.p]=v;
   d.ai=await KV.get(rec.id,'ai','main');
  }
  d.hls=(await KV.list(rec.id,'hl')).filter(Boolean);
  d.free=(await KV.get(rec.id,'misc','free'))?.text||'';d.notes=((await KV.list(rec.id,'note'))||[]).filter(Boolean);
  d.chat=(await KV.get(rec.id,'misc','chat'))||[];
  d.deck=(await KV.get(rec.id,'misc','deck'))||null;
  d.files=((await KV.list(rec.id,'file'))||[]).filter(Boolean).sort((a,b)=>b.t-a.t);
 }catch(e){$('pages').innerHTML=`<p style="padding:40px;text-align:center">열지 못했습니다: ${esc(e.message||e)}</p>`;return}
 $('tabs').style.visibility='';$('app').classList.remove('empty');D=d;rec.opened=Date.now();KV.saveRec(rec);ls.set('rv:last',rec.id);if(openTab){tab=openTab;openTab=null}else if(rec.tab)tab=rec.tab;stats();
 revealed={};hits=[];refOut={};refFocus=-1;$('find').value='';$('sres').classList.remove('show');
 buildPages();cur=vp=Math.min(rec.lastPage||1,D.n);window.snapReset&&snapReset();
 onPage();setHeader();render();
 requestAnimationFrame(()=>{$('pg'+cur)?.scrollIntoView({block:'start'})});
 if(!rec.builtin&&!D.ai)analyze();
 else if(!rec.builtin&&autoTrOn()&&!analyzing)setTimeout(()=>{if(D===d)translateAll(true)},800);
}
async function loadPdf(d,buf){
 const lib=window.pdfjsLib;lib.GlobalWorkerOptions.workerSrc='lib/pdf.worker.min.js';
 const pdf=await lib.getDocument({data:buf,isEvalSupported:false}).promise;d.pdf=pdf;d.n=pdf.numPages;
 const texts=[];
 for(let i=1;i<=d.n;i++){
  const pg=await pdf.getPage(i),vp=pg.getViewport({scale:1});d.pages.push({w:vp.width,h:vp.height});
  const tc=await pg.getTextContent();const L=[];let txt='';
  for(const it of tc.items){if(!it.str)continue;const tx=lib.Util.transform(vp.transform,it.transform);const fh=Math.hypot(tx[2],tx[3])||Math.abs(it.height)||8;const w=(it.width||0)*vp.scale;
   L.push([+(tx[4]/vp.width*100).toFixed(2),+((tx[5]-fh*.88)/vp.height*100).toFixed(2),+(w/vp.width*100).toFixed(2),+(fh*1.08/vp.height*100).toFixed(2),it.str]);txt+=it.str+(it.hasEOL?'\n':' ')}
  d.lines.push(L);texts.push(`[p.${i}]\n`+txt.replace(/[ \t]+/g,' '));
 }
 d.fullText=texts.join('\n\n');
}

/* =============== library UI =============== */
async function showLib(){
 $('lib').classList.add('show');$('libList').innerHTML='<p class="note"><span class="spin"></span>불러오는 중…</p>';
 let list=await KV.lib();
 if(D){const i=list.findIndex(r=>r.id===D.id);if(i>=0)list[i]=D.rec}
 list.sort((a,b)=>Math.max(b.opened||0,b.reviewed||0)-Math.max(a.opened||0,a.reviewed||0));
 const draw=()=>{
  const cnt={all:list.length,reading:list.filter(r=>!r.done).length,done:list.filter(r=>r.done).length};
  const L=list.filter(r=>(libFilter==='all'||(libFilter==='done')===!!r.done)&&(!libQ||(r.title+' '+(r.authors||'')).toLowerCase().includes(libQ.toLowerCase())));
  $('libList').innerHTML=`<div class="lbar"><div class="seg">${[['all','전체'],['reading','읽는 중'],['done','리뷰 완료']].map(([k,l])=>`<button data-lf="${k}" aria-pressed="${libFilter===k}">${l} ${cnt[k]}</button>`).join('')}</div><input type="search" id="libQ" class="input" placeholder="제목·저자 검색" value="${esc(libQ)}"></div>`+
  (L.map(r=>{const pct=Math.round((r.visited?.length||0)/(r.n||1)*100),st=r.stats||{};const when=Math.max(r.opened||0,r.reviewed||0);
   const chip=(n,l,t)=>n?`<button class="sc" data-ot="${esc(r.id)}" data-tab="${t}">${l} <b>${n}</b></button>`:'';
   return `<div class="card" data-id="${esc(r.id)}"><div class="ch"><div class="ct"><b>${esc(r.title)}</b><small>${esc([r.authors,r.venue].filter(Boolean).join(' · '))}${r.builtin?' · 예시 논문':''}</small></div>${r.done?'<span class="badge">리뷰 완료</span>':''}</div>
   <div class="cm"><span>${r.n||'?'}쪽 중 ${r.visited?.length||0}쪽 읽음 · ${r.lastPage||1}쪽에서 멈춤</span><span>${when?'마지막 '+new Date(when).toLocaleString('ko-KR',{month:'short',day:'numeric',hour:'2-digit',minute:'2-digit'}):'아직 안 읽음'}</span></div>
   <div class="prog"><i style="width:${pct}%"></i></div>
   <div class="scs">${chip(st.hl,'하이라이트','memo')}${chip(st.note,'메모','memo')}${chip(st.q,'질문','qa')}${chip(st.tr,'번역','tr')}${chip(st.files,'리뷰 자료','ppt')}${!(st.hl||st.q||st.tr||st.slides||st.files)?'<span class="note">아직 기록 없음</span>':''}</div>
   <div class="acts"><button class="btn" data-open="${esc(r.id)}">이어서 읽기</button><button class="ghost" data-peek="${esc(r.id)}">기록 펼쳐보기</button><button class="ghost" data-done="${esc(r.id)}">${r.done?'읽는 중으로':'리뷰 완료 표시'}</button><button class="ghost" data-mdx="${esc(r.id)}">리뷰 노트 복사</button>${TEAM.on&&r.src?.a?`<button class="ghost ${r.shared?'fsh on':''}" data-pshare="${esc(r.id)}" title="팀원들이 팀 자료 › 논문 목록에서 이 PDF를 볼 수 있게">${r.shared?'팀 공유 중':'팀에 논문 공유'}</button>`:''}<button class="ghost" data-delp="${esc(r.id)}">${r.builtin?'목록에서 빼기':'삭제'}</button></div>
   <div class="peek" id="peek-${esc(r.id)}" hidden></div></div>`}).join('')||'<p class="note">해당하는 논문이 없습니다.</p>');
  const q=$('libQ');q.oninput=e=>{libQ=e.target.value;const pos=e.target.selectionStart;draw();const n=$('libQ');n.focus();n.setSelectionRange(pos,pos)};
 };
 draw();
 $('libList').onclick=async e=>{
  const f=e.target.closest('[data-lf]');if(f){libFilter=f.dataset.lf;draw();return}
  const find=id=>list.find(x=>x.id===id);
  const o=e.target.closest('[data-open]');if(o){openPaper(find(o.dataset.open));return}
  const ps=e.target.closest('[data-pshare]');if(ps){const rec=find(ps.dataset.pshare);if(!rec)return;ps.disabled=true;try{await sharePaper(rec,!rec.shared);toast(rec.shared?'팀원들이 이 논문을 볼 수 있게 공유했습니다':'논문 공유를 껐습니다',2200)}catch(err){toast('공유 변경 실패: '+err.message,4000)}draw();return}
  const ot=e.target.closest('[data-ot]');if(ot){openTab=ot.dataset.tab;openPaper(find(ot.dataset.ot));return}
  const dn=e.target.closest('[data-done]');if(dn){const r=find(dn.dataset.done);r.done=!r.done;if(r.builtin)ls.set('rv:bi',r);await KV.saveRec(r);draw();return}
  if(e.target.closest('[data-fpeek]'))return;
  const pk=e.target.closest('[data-peek]');if(pk){const box=$('peek-'+pk.dataset.peek);if(!box.hidden){box.hidden=true;pk.textContent='기록 펼쳐보기';return}box.hidden=false;pk.textContent='기록 접기';box.innerHTML='<p class="note"><span class="spin"></span>불러오는 중…</p>';box.innerHTML=peekHtml(await loadRecords(find(pk.dataset.peek)));return}
  const pg=e.target.closest('[data-pgo]');if(pg){const r=find(pg.closest('.card').dataset.id);r.lastPage=+pg.dataset.pgo;openTab=pg.dataset.tab||null;openPaper(r);return}
  const mx=e.target.closest('[data-mdx]');if(mx){const r=find(mx.dataset.mdx);copy(reviewMd(r,await loadRecords(r)),mx);return}
  const d=e.target.closest('[data-delp]');if(d){const r=find(d.dataset.delp);if(!r)return;
   if(!(await FD.confirm(r.builtin?{title:'목록에서 뺄까요?',msg:r.title,ok:'빼기'}:{title:'논문을 삭제할까요?',msg:r.title,sub:'하이라이트·메모·질문·번역·리뷰 자료까지 모두 지워지고 되돌릴 수 없습니다.',ok:'삭제',danger:true})))return;
   await deletePaper(r);showLib();toast(r.builtin?'목록에서 뺐습니다':'삭제했습니다',2000)}
 };
 $('libNote').textContent=`논문별로 읽던 쪽·하이라이트·메모·질문·번역·리뷰 자료가 보관됩니다. ${cap.db?'계정에 저장되어 다른 기기에서도 그대로 이어집니다.':'지금은 이 브라우저에 저장됩니다.'}`;
 installBtn();
}
async function loadRecords(r){
 if(D&&D.id===r.id)return {hls:D.hls,chat:D.chat,deck:D.deck,files:D.files||[]};
 const [hls,chat,deck,files]=await Promise.all([KV.list(r.id,'hl'),KV.get(r.id,'misc','chat'),KV.get(r.id,'misc','deck'),KV.list(r.id,'file')]);
 return {hls:(hls||[]).filter(Boolean),chat:chat||[],deck,files:(files||[]).filter(Boolean).sort((a,b)=>b.t-a.t)};
}
function qaPairs(chat){const out=[];for(let i=0;i<chat.length;i++)if(chat[i].role==='user')out.push([chat[i],chat[i+1]?.role==='assistant'?chat[i+1]:null]);return out}
function peekHtml({hls,chat,deck,files=[]}){
 const H=hls.slice().sort((a,b)=>a.p-b.p||a.y-b.y),Q=qaPairs(chat);
 let h='';
 h+=`<h5>하이라이트·메모 ${H.length}</h5>`+(H.length?H.map(u=>`<div class="pi"><button class="pp" data-pgo="${u.p}" data-tab="memo">${u.p}쪽</button><div><q style="border-color:${UCOL[u.c]||UCOL.y}">${esc(u.text)}</q>${u.note?`<div class="pn2">${esc(u.note)}</div>`:''}</div></div>`).join(''):'<p class="note">없음</p>');
 h+=`<h5>질문 ${Q.length}</h5>`+(Q.length?Q.slice().reverse().map(([q,a])=>`<div class="pi"><button class="pp" data-pgo="${q.page||1}" data-tab="qa">${q.page||1}쪽</button><div><div class="qq">${q.cap?'[캡처] ':''}${esc(q.content)}</div>${a?`<details><summary>답변 보기</summary><div class="out">${md(a.content)}</div></details>`:''}</div></div>`).join(''):'<p class="note">없음</p>');
 if(files.length)h+=`<h5>리뷰 자료 ${files.length}</h5>`+files.map(f=>`<div class="pi"><span class="fext">${esc(fExt(f.name))}</span><div>${f.ref?.a?`<a href="/_blob/${esc(f.ref.a)}?dl=1" download="${esc(f.name)}" data-fpeek>${esc(f.name)}</a>`:esc(f.name)} <span class="note">${fSize(f.size)} · ${fDate(f.t)}</span></div></div>`).join('');

 return h;
}
function reviewMd(r,{hls,chat,deck}){
 const H=hls.slice().sort((a,b)=>a.p-b.p),Q=qaPairs(chat);
 return `# ${r.title}\n${[r.authors,r.venue].filter(Boolean).join(' · ')}\n\n## 하이라이트·메모\n`+(H.map(u=>`- (${u.p}쪽) > ${u.text}${u.note?`\n  - 메모: ${u.note}`:''}`).join('\n')||'- 없음')+
 `\n\n## 질문과 답\n`+(Q.map(([q,a])=>`**Q (${q.page}쪽):** ${q.content}\n\n${a?a.content:''}`).join('\n\n---\n\n')||'없음')+
 (deck?.slides?.length?`\n\n## PPT 구성\n`+deck.slides.map((s,i)=>`${i+1}. ${s.title||s.kind}`).join('\n'):'');
}
function welcome(){
 D=null;$('app').classList.add('empty');$('dTitle').textContent='논문을 추가해 주세요';$('progTxt').textContent='';$('progBar').style.width='0';$('dMeta').textContent='';
 $('pages').innerHTML=`<div class="welcome"><h2>FDAE 논문 리더</h2><p>PDF를 올리면 원문 옆에서 번역·해설을 보고, 궁금한 곳을 드래그하거나 캡처해서 AI에게 묻고, 하이라이트·메모를 남기고, 논문별로 리뷰 PPT·PDF를 보관할 수 있습니다. 기록은 내 계정에 논문별로 보관됩니다.</p>
 <button class="btn" id="wAdd">PDF 추가하기</button><p class="note">또는 이 화면에 PDF 파일을 끌어다 놓으세요 · 최대 32 MB</p>
 <div class="chips"><button class="ghost" id="wDemo">예시 논문 열어 보기(샘플)</button><button class="ghost" id="wTour">기능 설명 보기</button></div></div>`;
 $('wAdd').onclick=()=>$('file').click();$('wDemo').onclick=()=>openPaper({...ls.get('rv:bi',builtinRec()),explicit:true});$('wTour').onclick=()=>startTour();
 $('pn').innerHTML='시작하기<small></small>';$('tabs').style.visibility='hidden';
 $('body').innerHTML=`<h4>이렇게 쓰세요</h4><div class="row"><b>1. 올리기</b><span>위쪽 'PDF 추가'로 논문을 올리면 요약·핵심 문장이 자동으로 분석되고 전체 번역이 만들어집니다.</span></div><div class="row"><b>2. 읽기</b><span>오른쪽 번역·해설 탭에서 쪽마다 한국어 번역과 설명을 펼쳐 봅니다.</span></div><div class="row"><b>3. 묻기</b><span>원문을 드래그하면 설명·번역·메모 메뉴가, ✂ 캡처로 그림을 잘라 질문할 수 있습니다.</span></div><div class="row"><b>4. 보관</b><span>'리뷰 자료' 탭에 이 논문 리뷰용 PPT·PDF를 올려 두고, 팀에 공유합니다.</span></div><div class="row"><b>5. 다시 보기</b><span>'내 논문'에서 논문별 메모·질문 기록을 다시 봅니다.</span></div>`;
 $('ask').classList.remove('show');
}
async function deletePaper(r){
 await BLOB.del(r.src);for(const col of['tr','hl'])for(const v of await KV.list(r.id,col))if(v)await KV.del(r.id,col,v.id||('p'+v.p));
 await KV.del(r.id,'ai','main');await KV.del(r.id,'misc','chat');await KV.del(r.id,'misc','deck');await KV.delRec(r.id);
 if(D?.id===r.id){D=null;ls.del('rv:last')}
}
async function addPdf(file,opt={}){
 if(!file||!/pdf$/i.test(file.type||file.name)){toast('PDF 파일만 올릴 수 있습니다');return}
 if(file.size>32*1024*1024){toast('32 MB 이하 PDF만 올릴 수 있습니다');return}
 $('libList').insertAdjacentHTML('afterbegin','<p class="note" id="upMsg"><span class="spin"></span>올리는 중…</p>');toast('PDF를 올리는 중…',8000);
 try{
  const buf=await file.arrayBuffer();const lib=window.pdfjsLib;lib.GlobalWorkerOptions.workerSrc='lib/pdf.worker.min.js';
  const pdf=await lib.getDocument({data:buf.slice(0),isEvalSupported:false}).promise;let title=file.name.replace(/\.pdf$/i,'');
  try{const m=await pdf.getMetadata();if(m?.info?.Title&&m.info.Title.length>8)title=m.info.Title}catch(e){}
  const src=await BLOB.put(new Blob([buf],{type:'application/pdf'}));
  const rec={kind:'paper',id:'p'+uid8(),title,authors:'',venue:'',n:pdf.numPages,src,created:Date.now(),opened:Date.now(),lastPage:1,visited:[]};
  if(opt.from)rec.from=opt.from;
  await KV.saveRec(rec);openPaper(rec);
  if(TEAM.on&&!opt.noShare&&src?.a&&shareDef())sharePaper(rec,true).catch(e=>toast('논문 팀 공유 실패: '+e.message,4000));
 }catch(e){$('upMsg')?.remove();toast('PDF를 열지 못했습니다: '+(e.message||e),4000)}
}
$('libBtn').onclick=showLib;$('addBtn').onclick=()=>$('file').click();$('libClose').onclick=()=>{$('lib').classList.remove('show');if(!D)welcome()};
$('file').onchange=e=>{addPdf(e.target.files[0]);e.target.value=''};
const drop=$('drop');['dragenter','dragover'].forEach(t=>drop.addEventListener(t,e=>{e.preventDefault();drop.classList.add('over')}));['dragleave','drop'].forEach(t=>drop.addEventListener(t,e=>{e.preventDefault();drop.classList.remove('over')}));
drop.addEventListener('drop',e=>addPdf(e.dataTransfer.files[0]));
$('left').addEventListener('dragover',e=>e.preventDefault());$('left').addEventListener('drop',e=>{e.preventDefault();const f=e.dataTransfer.files?.[0];if(f)addPdf(f)});
async function installBtn(){
 const row=$('installRow');row.innerHTML='';const dk=cap.desktop;const top=$('instTop');top.hidden=true;if(!dk?.install)return;
 try{const st=await dk.install.state();if(st==='available'){top.hidden=false;top.querySelector('.lb').textContent='앱으로 설치';top.onclick=async()=>{try{await dk.install.request();installBtn()}catch(e){toast('설치하지 못했습니다')}}}else if(st==='installed'&&dk.install.open){top.hidden=false;top.querySelector('.lb').textContent='앱으로 열기';top.onclick=()=>dk.install.open()}}catch(e){}
 try{const st=await dk.install.state();
  if(st==='available'){row.innerHTML='<button class="ghost" id="inst">🖥 데스크톱 앱으로 설치</button><span class="note">크롬·엣지에서 앱으로 설치되어 별도 창·아이콘으로 실행됩니다</span>';$('inst').onclick=async()=>{try{await dk.install.request()}catch(e){toast('설치하지 못했습니다')}}}
  else if(st==='installed'&&dk.install.open)row.innerHTML='<button class="ghost" id="inst">🖥 데스크톱 앱으로 열기</button>',$('inst').onclick=()=>dk.install.open();
 }catch(e){}
}

/* =============== AI 분석(업로드 논문) =============== */
let analyzing=false;
// 요약은 JSON 대신 [항목] 형식의 글로 받아서 따옴표·괄호 때문에 깨지지 않게 함
const SUM_KEYS=[['제목','title'],['저자','authors'],['학술지','venue'],['연도','year'],['DOI','doi'],['요약','tldr'],['수치','nums'],['문제','문제'],['데이터','데이터'],['방법','방법'],['결과','결과'],['새로움','새로움'],['한계','한계']];
function parseSummary(t){
 t=String(t||'').replace(/\*\*/g,'');const out={},rows=[];
 const re=/^\s*[\[【]\s*([^\]】]{1,10})\s*[\]】]\s*:?\s*/gm;const marks=[];let m;
 while((m=re.exec(t)))marks.push({k:m[1].trim(),s:m.index,e:re.lastIndex});
 marks.forEach((mk,i)=>{const v=t.slice(mk.e,i+1<marks.length?marks[i+1].s:t.length).trim();const key=SUM_KEYS.find(x=>x[0]===mk.k||x[0].toLowerCase()===mk.k.toLowerCase());if(!key||!v)return;
  if(key[1]==='nums')out.nums=v.split(/\s*(?:\||\n|;)\s*/).map(x=>x.replace(/^[-•·\s]+/,'')).filter(Boolean).map(x=>{const p=x.split(/\s*[:：]\s*/);return p.length>1?[p[0],p.slice(1).join(': ')]:[x,'']}).slice(0,8);
  else if(['문제','데이터','방법','결과','새로움','한계'].includes(key[1]))rows.push([key[1],v]);
  else out[key[1]]=v.replace(/^(없음|N\/A|-)$/i,'')});
 if(rows.length)out.rows=rows;return out}
async function askSummary(doc){
 const q=paperBlock()+`이 논문을 아래 형식 그대로 한국어로 정리하라. 각 줄은 [항목]으로 시작하고, JSON이나 코드블록은 쓰지 마라.
[제목] 논문 원제목(영문 그대로)
[저자] 저자 이름, 쉼표로 구분(4명 넘으면 et al.)
[학술지] 학술지·학회 이름과 연도
[연도] 연도
[DOI] DOI (없으면 없음)
[요약] 핵심 요약 2~3문장, 수치 포함
[수치] 지표: 값 | 지표: 값 | ... (핵심 수치 4~6개. 값은 숫자와 단위만 짧게, 10자 이내. 설명은 지표 이름에)
[문제] 1~3문장
[데이터] 1~3문장
[방법] 1~3문장
[결과] 1~3문장
[새로움] 1~3문장
[한계] 1~3문장, 저자가 말하지 않은 비판도 포함`;
 let last='';
 for(let k=0;k<2;k++){
  const r=await cap.sample(q,{cache:false});last=r?.text||'';const a=parseSummary(last);
  if(a.tldr)return a;
 }
 // 마지막 수단: 예전 JSON 방식
 const j=await askJ(paperBlock()+`다음 JSON만 출력하라: {"title":"","authors":"","venue":"","year":"","doi":"","tldr":"한국어 2~3문장 요약","nums":[["지표","값"]],"rows":[["문제",""],["데이터",""],["방법",""],["결과",""],["새로움",""],["한계",""]]} (문장 안의 큰따옴표는 작은따옴표로)`).catch(()=>null);
 if(j?.tldr)return j;
 throw new Error('AI가 요약 형식에 맞지 않는 답을 했습니다'+(last?` (받은 답 앞부분: ${last.slice(0,60).replace(/\s+/g,' ')}…)`:''));
}
async function analyze(force){
 if(!D||D.rec.builtin||analyzing)return;if(!cap.sample){setTimeout(()=>analyze(force),1500);return}
 analyzing=true;anStep='요약';if(tab==='sum')render();
 const doc=D, ask=async (q)=>{try{return await askJ(paperBlock()+q)}catch(e){if(e?.code==='rate_limited')throw e;return await askJ(paperBlock()+q)}};
 const ai={};let fails=0;
 const save=async()=>{if(D!==doc)return;D.ai={...ai};await KV.set(doc.id,'ai','main',D.ai);setHeader();paintAll();if(tab==='sum'||tab==='gl'||tab==='ref')render()};
 try{
  // ① 요약 먼저 (이 호출이 논문을 캐시에 올림)
  const a=await askSummary(doc);
  if(false)await ask(`다음 JSON만 출력하라:
{"title":"논문 원제목","authors":"저자(쉼표 구분, 4명 넘으면 'et al.')","venue":"학술지/학회와 연도","year":"연도","doi":"있으면",
"tldr":"한국어 2~3문장 핵심 요약(수치 포함)","nums":[["지표 이름","값"]] (핵심 수치 4~6개),
"rows":[["문제",".."],["데이터",".."],["방법",".."],["결과",".."],["새로움",".."],["한계",".."]] (각 1~3문장, 한계에는 저자가 말하지 않은 비판도 포함)}`);
  if(!a?.tldr)throw new Error('요약 형식이 맞지 않는 답');
  Object.assign(ai,a);
  if(a.title&&a.title.length>8)doc.rec.title=a.title;Object.assign(doc.rec,{authors:a.authors||'',venue:a.venue||'',doi:a.doi||''});KV.saveRec(doc.rec);
  if(doc.rec.shared)sharePaper(doc.rec,true).catch(()=>{});
  await save();
  // ② 나머지는 동시에 (캐시를 써서 빠름)
  anStep='핵심 문장·목차';if(tab==='sum')render();
  const ri=doc.fullText.search(/\n\s*(References|REFERENCES|Bibliography|참고\s*문헌)\s*\n/);
  const jobs=[
   ask(`다음 JSON만 출력하라: {"highlights":[{"p":쪽번호,"c":"problem|method|result|novelty|limit","q":"원문 문장을 추출본 그대로 복사(40~200자, 문장 안의 큰따옴표는 작은따옴표로 바꿔 쓸 것)","n":"한국어 한 줄 메모"}]} — 10~16개, 쪽을 고르게.`).then(v=>{if(v?.highlights){ai.highlights=v.highlights;return save()}fails++}),
   ask(`다음 JSON만 출력하라: {"outline":[["절 제목",쪽]],"figs":[["그림·표 번호와 짧은 한국어 설명",쪽]]}`).then(v=>{if(v?.outline||v?.figs){Object.assign(ai,{outline:v.outline||[],figs:v.figs||[]});return save()}fails++}),
   false&&ri>0?askJ(`아래 참고문헌 목록을 항목별로 나눠 원문 그대로 배열로 반환하라(줄바꿈·하이픈 깨짐만 고침, 최대 120개). JSON만: {"refs":["..."]}\n\n${doc.fullText.slice(ri,ri+40000)}`).then(v=>{if(v?.refs){ai.refs=v.refs;return save()}}):Promise.resolve()
  ];
  const res=await Promise.allSettled(jobs);fails+=res.filter(x=>x.status==='rejected').length;
  if(fails)toast(`분석 일부(${fails}개)를 받지 못했습니다. 요약 탭의 '분석 다시 하기'로 다시 시도할 수 있습니다.`,5000);
 }catch(e){toast('자동 분석 실패: '+errMsg(e).replace('답을 받지 못했습니다: ',''),5000)}
 analyzing=false;anStep='';render();
 if(D===doc&&autoTrOn())translateAll(true);
}
let anStep='';

/* =============== viewer =============== */
function setHeader(){
 const r=D.rec;$('dTitle').textContent=r.title;$('dTitle').title=[r.title,r.authors,r.venue,r.doi?'doi:'+r.doi:''].filter(Boolean).join('\n');
 $('dMeta').innerHTML=esc([r.authors,r.venue].filter(Boolean).join(' · '))+(r.doi?` · <a href="https://doi.org/${encodeURIComponent(r.doi).replace(/%2F/g,'/')}" target="_blank" rel="noopener">doi:${esc(r.doi)}</a>`:'')+(r.builtin?' · CC BY 4.0 · 번역·해설은 원문에 덧붙인 것':'');
 const ai=D.ai||{};
 $('jump').innerHTML='<option value="">목차 · 그림 · 표로 이동</option>'+(ai.outline?.length?'<optgroup label="목차">'+ai.outline.map(([t,p])=>`<option value="${+p||1}">${esc(t)} — ${+p}쪽</option>`).join('')+'</optgroup>':'')+(ai.figs?.length?'<optgroup label="그림 · 표">'+ai.figs.map(([t,p])=>`<option value="${+p||1}">${esc(t)} — ${+p}쪽</option>`).join('')+'</optgroup>':'')+'<optgroup label="쪽">'+Array.from({length:D.n},(_,i)=>`<option value="${i+1}">${i+1}쪽</option>`).join('')+'</optgroup>';
 updProg();
}
function updProg(){const v=D.rec.visited||[],pct=Math.round(v.length/D.n*100);$('progBar').style.width=pct+'%';$('progTxt').textContent=`${v.length}/${D.n}쪽 읽음`}
let io;
function buildPages(){
 $('pages').innerHTML=D.pages.map((s,i)=>`<div class="pg" id="pg${i+1}" data-p="${i+1}" style="aspect-ratio:${s.w}/${s.h};--ar:${(s.w/s.h).toFixed(4)}">${D.rec.builtin?`<img loading="lazy" src="pages/p-${String(i+1).padStart(2,'0')}.jpg" alt="원문 ${i+1}쪽">`:'<div class="ld">불러오는 중…</div>'}<div class="hl"></div><div class="tl"></div><span class="n">${i+1}</span></div>`).join('');
 io?.disconnect();
 io=new IntersectionObserver(es=>{let best=null;for(const e of es){const p=+e.target.dataset.p;if(e.isIntersecting){renderPage(p);buildText(p)}if(e.isIntersecting&&e.intersectionRatio>.3&&(!best||e.intersectionRatio>best.intersectionRatio))best=e}if(best)calcVp()},{root:innerWidth>900?$('left'):null,rootMargin:'400px 0px',threshold:[0,.3,.6]});
 document.querySelectorAll('.pg').forEach(e=>io.observe(e));
 paintAll();
}
let saveT;
function onPage(){if(!D)return;const r=D.rec;r.lastPage=vp;r.visited=r.visited||[];for(const q of [vp,cur])if(!r.visited.includes(q))r.visited.push(q);updProg();if(r.builtin)ls.set('rv:bi',r);clearTimeout(saveT);saveT=setTimeout(()=>KV.saveRec(r),1500)}
/* 선명하게: 화면 픽셀의 2배 이상(최소 1800px)으로 그리고, 화면이 커지면 다시 그린다 */
const renderTarget=g=>Math.min(4200,Math.max(1800,Math.round((g.clientWidth||800)*(window.devicePixelRatio||1)*2)));
async function renderPage(p,force){
 const g=$('pg'+p);if(!D.pdf||!g)return;const want=renderTarget(g);
 if(D.rendered[p]&&!force&&(D.rendered[p]===1||D.rendered[p]>=want*0.85))return;
 const prev=D.rendered[p];D.rendered[p]=1;
 try{const pg=await D.pdf.getPage(p);const vp=pg.getViewport({scale:want/D.pages[p-1].w});
  const c=document.createElement('canvas');c.width=Math.round(vp.width);c.height=Math.round(vp.height);
  await pg.render({canvasContext:c.getContext('2d',{alpha:false}),viewport:vp,intent:'display'}).promise;
  const old=g.querySelector('canvas')||g.querySelector('.ld');if(old)old.replaceWith(c);else g.prepend(c);D.rendered[p]=c.width;}
 catch(e){D.rendered[p]=prev||0}
}
function buildText(p){
 if(D.built[p])return;const g=$('pg'+p),tl=g?.querySelector('.tl');if(!g||!g.clientWidth)return;D.built[p]=1;
 const L=D.lines[p-1]||[];
 tl.innerHTML=L.map(([x,y,w,h,s],i)=>`<span data-i="${i}" style="left:${x}%;top:${y}%;font-size:${(h*1.02).toFixed(2)}cqh">${esc(s)}</span>`).join(' \n');
 const W=g.clientWidth;tl.querySelectorAll('span').forEach(s=>{const t=L[+s.dataset.i][2]/100*W,n=s.offsetWidth;if(n>0&&t>0)s.style.transform=`scaleX(${(t/n).toFixed(4)})`});
}
/* 인용 문장 → 텍스트 항목 범위 */
const norm=s=>s.toLowerCase().replace(/[^a-z0-9가-힣]/g,'');
function findQuote(p,q){
 const L=D.lines[p-1];if(!L||!q)return null;let N='',map=[];
 L.forEach((l,i)=>{for(const ch of l[4].toLowerCase()){if(/[a-z0-9가-힣]/.test(ch)){N+=ch;map.push(i)}}});
 const nq=norm(q);if(nq.length<8)return null;
 let s=N.indexOf(nq.slice(0,40));if(s<0)s=N.indexOf(nq.slice(0,22));if(s<0)return null;
 let e=N.indexOf(nq.slice(-25),s);e=e<0?Math.min(N.length-1,s+nq.length-1):e+Math.min(25,nq.length)-1;
 return [map[s],map[Math.min(e,map.length-1)]];
}
function hlRange(h){if(h.a!=null)return[h.a,h.b];if(h._r===undefined)h._r=findQuote(h.p,h.q);return h._r}
function paintHl(p){
 const g=$('pg'+p);if(!g||!D)return;const L=D.lines[p-1]||[];let h='';
 const autos=(D.ai?.highlights||[]).filter(a=>+a.p===p);
 for(const a of autos){const r=hlRange(a);if(!r)continue;for(let i=r[0];i<=r[1];i++){const l=L[i];if(l)h+=`<i class="auto" style="left:${l[0]}%;top:${l[1]}%;width:${l[2]}%;height:${l[3]}%;background:var(--c-${a.c})"></i>`}}
 for(const u of D.hls.filter(u=>u.p===p))for(const r of u.rects)h+=`<i class="u" style="left:${r[0]}%;top:${r[1]}%;width:${r[2]}%;height:${r[3]}%;background:${UCOL[u.c]||UCOL.y}"></i>`;
 for(const x of hits.filter(x=>x.p===p)){const l=L[x.i];if(l)h+=`<i class="hit" style="left:${l[0]}%;top:${l[1]}%;width:${l[2]}%;height:${l[3]}%"></i>`}
 g.querySelector('.hl').innerHTML=h;
 g.querySelectorAll('.mk').forEach(m=>m.remove());
 for(const a of autos){const r=hlRange(a);if(!r)continue;const l0=L[r[0]],l1=L[r[1]];if(!l0||!l1)continue;const m=document.createElement('span');m.className='mk';m.title=`${CAT[a.c]||''}: ${a.n||''}`;Object.assign(m.style,{top:l0[1]+'%',height:Math.max(1,l1[1]+l1[3]-l0[1])+'%',background:`var(--c-${a.c})`});g.appendChild(m)}
}
const paintAll=()=>{if(D)for(let p=1;p<=D.n;p++)paintHl(p)};

/* =============== right panel =============== */
$('tabs').innerHTML=TABS.map(([k,l])=>`<button role="tab" data-t="${k}">${l}</button>`).join('');

function render(){
 if(!D)return;const tr=D.tr[cur];
 $('pn').innerHTML=`${cur} / ${D.n}<small>${esc(tr?.title||'')}</small>`;
 document.querySelectorAll('.pg').forEach(e=>e.classList.toggle('on',+e.dataset.p===cur));syncBar();
 document.querySelectorAll('#tabs button').forEach(b=>b.setAttribute('aria-selected',b.dataset.t===tab));
 $('ask').classList.toggle('show',tab==='qa');$('att').classList.toggle('show',tab==='qa'&&!!att);
 ({sum:rSum,tr:rPage,ex:rPage,gl:rGl,ref:rRef,memo:rMemo,qa:renderChat,ppt:rPpt})[tab]();
}
const trLoading={};
async function translate(p,{quiet,doc}={}){
 const D0=doc||D;const lk=D0.id+':'+p;
 if(D0.tr[p]||trLoading[lk])return;trLoading[lk]=1;if(!quiet&&D===D0)render();
 const done=()=>{delete trLoading[lk]};
 try{
  const L=D0.lines[p-1]||[];const txt=L.map(l=>l[4]).join(' ');const prev=p>1?(D0.lines[p-2]||[]).map(l=>l[4]).join(' ').slice(-600):'';
  if(txt.trim().length<20){D0.tr[p]={p,title:'텍스트 없음',t:['이 쪽에는 추출할 텍스트가 없습니다(그림·스캔 쪽일 수 있음). 캡처해서 질문해 보세요.'],e:[]}}
  else{const v=await askJ(`${SYS_ROLE}\n논문 "${D0.rec.title}"의 ${p}/${D0.n}쪽 텍스트다(PDF 추출본이라 줄바꿈·하이픈·두 단 순서가 깨져 있을 수 있음).\n[이전 쪽 끝부분]\n${prev}\n\n[${p}쪽]\n${txt.slice(0,14000)}\n\nJSON만 출력: {"title":"이 쪽 내용 5~14자 제목","t":["한국어 번역 문단",...],"e":["해설 포인트",...]}
- t: 이 쪽 본문을 빠짐없이 자연스러운 한국어로 충실히 번역. 문단 단위. 절 제목은 '## 제목' 형태의 문단. 그림·표 캡션은 '그림 N'·'표 N'으로 시작하는 문단. 수식·기호는 그대로. 참고문헌만 있는 쪽이면 t는 ["참고문헌 목록(번역 생략)"].
- e: 3~5개. 핵심 요지, 어려운 개념 풀이, 수치 검산, 비판적으로 볼 점, 필요하면 제조 데이터 플랫폼 관점 시사점. 각 항목 앞에 **짧은 제목**: 을 붙여라.`);
   if(!v?.t)throw new Error('형식 오류');D0.tr[p]={p,title:v.title||'',t:v.t,e:v.e||[]}}
  await KV.set(D0.id,'tr','p'+p,D0.tr[p]);if(D===D0)stats();
 }catch(e){done();if(!quiet&&D===D0){toast(errMsg(e),4000);render()}throw e}
 done();if(D===D0&&+p===cur)render();
}
const isLoading=p=>!!(D&&trLoading[D.id+':'+p]);
// 전체 쪽 번역·해설: 업로드 후 자동 시작(설정으로 끔 가능), 지금 쪽부터, 2쪽씩 동시에
let bulkRun=false,bulkDoc=null,bulkStopped={},bulkId=0;
const autoTrOn=()=>ls.get('rv:autoTr',true);
const trDone=d=>{let n=0;for(let p=1;p<=d.n;p++)if(d.tr[p])n++;return n};
async function translateAll(fromAuto){
 if(bulkRun&&bulkDoc===D){if(fromAuto)return;bulkRun=false;bulkStopped[D.id]=1;render();return}
 const doc=D;if(!doc||doc.rec.builtin)return;if(fromAuto&&bulkStopped[doc.id])return;
 if(!cap.sample){if(fromAuto)setTimeout(()=>translateAll(true),2000);return}
 delete bulkStopped[doc.id];const my=++bulkId;bulkRun=true;bulkDoc=doc;render();
 const live=()=>bulkRun&&bulkId===my&&D===doc;
 const order=[];for(let i=0;i<doc.n;i++){const p=((cur-1+i)%doc.n)+1;if(!doc.tr[p])order.push(p)}
 let fails=0;
 const worker=async()=>{while(live()&&order.length){const p=order.shift();
  try{await translate(p,{quiet:true,doc})}catch(e){if(e?.code==='rate_limited'){order.unshift(p);await sleep(8000)}else if(++fails>=3&&bulkId===my){bulkRun=false;toast('전체 번역이 여러 번 실패해 멈췄습니다. 번역 탭에서 다시 시작할 수 있습니다.',5000)}}
  if(D===doc&&(tab==='tr'||tab==='ex'))render()}};
 await Promise.all([worker(),worker()]);
 if(bulkId===my){bulkRun=false;bulkDoc=null}if(D===doc)render();
}
const bulkLabel=()=>bulkRun&&bulkDoc===D?`전체 번역 멈추기 (${trDone(D)}/${D.n}쪽 완료)`:'전체 쪽 미리 번역하기 (백그라운드)';
const autoTrBox=()=>`<label class="note" style="display:inline-flex;gap:4px;align-items:center;cursor:pointer"><input type="checkbox" id="autoTr" ${autoTrOn()?'checked':''}>논문을 열면 전체 번역·해설 자동으로 만들기</label>`;
function wireBulk(){$('all')&&($('all').onclick=()=>translateAll());$('autoTr')&&($('autoTr').onchange=e=>{ls.set('rv:autoTr',e.target.checked);if(e.target.checked&&!bulkRun)translateAll(true)})}
function paraHtml(s,html){if(html)return /^<(h4|table|div)/.test(s)?s:`<p>${s}</p>`;const t=String(s);if(/^##\s*/.test(t))return `<h4>${md(t.replace(/^##\s*/,''))}</h4>`;return `<p>${md(t)}</p>`}
function rPage(){
 const b=$('body'),key=tab+cur,tr=D.tr[cur];
 if(!tr){
  b.innerHTML=`<div class="gate">${isLoading(cur)?`<span><span class="spin"></span>${cur}쪽 번역·해설을 만드는 중…</span>`:`<span>${cur}쪽 ${tab==='tr'?'번역':'해설'}이 아직 없습니다.</span><button class="btn" id="mk">${cur}쪽 번역·해설 만들기</button>`}
  <button class="ghost" id="all">${bulkLabel()}</button>${autoTrBox()}<span class="note">만든 번역은 저장되어 다음에 다시 열어도 그대로 보입니다.</span></div>`;
  $('mk')&&($('mk').onclick=()=>translate(cur).catch(()=>{}));wireBulk();
  if(auto&&!isLoading(cur))translate(cur).catch(()=>{});return;
 }
 if(false){
  b.innerHTML=`<div class="gate"><span>${cur}쪽 ${tab==='tr'?'한국어 번역':'해설'}이 접혀 있습니다.</span><button class="btn" id="reveal">${tab==='tr'?'번역 보기':'해설 보기'}</button></div>`+
   (D.rec.builtin?'':`<div class="note" style="margin-top:8px">${bulkRun&&bulkDoc===D?`<span class="spin"></span>나머지 쪽 미리 만드는 중 (${trDone(D)}/${D.n}쪽 완료)`:`${trDone(D)}/${D.n}쪽 번역·해설 준비됨`}</div>`);
  $('reveal').onclick=()=>{revealed[key]=1;render()};return;
 }
 const arr=tab==='tr'?tr.t:tr.e;
 b.innerHTML=`<div class="${tab} sel-src">`+(arr.length?linkFigs(arr.map(s=>paraHtml(s,tr.html)).join('')):'<p class="note">없음</p>')+`</div>`+
  `<div class="chips"><button class="ghost" data-ask="${cur}쪽 내용을 더 쉽게 풀어서 설명해줘">이 쪽 쉽게 풀어줘</button><button class="ghost" data-ask="${cur}쪽에서 비판적으로 볼 부분이 있을까?">비판적으로 보기</button>${tr.html?'':`<button class="ghost" id="redo">다시 만들기</button>`}</div><p class="note">번역문이나 원문을 드래그하면 설명·질문 메뉴가 뜹니다.</p>`+
  (D.rec.builtin?'':`<div class="note" style="margin-top:8px;display:flex;gap:10px;flex-wrap:wrap;align-items:center">${trDone(D)<D.n||bulkRun?`<button class="ghost" id="all">${bulkLabel()}</button>`:`<span>전체 ${D.n}쪽 번역·해설 완료</span>`}${autoTrBox()}</div>`);
 wireBulk();
 $('redo')&&($('redo').onclick=()=>{delete D.tr[cur];translate(cur).catch(()=>{})});
 b.scrollTop=0;
}
function rSum(){
 const S=D.ai,b=$('body');
 if(!S){b.innerHTML=`<div class="gate">${analyzing?'<span><span class="spin"></span>논문을 분석하는 중… '+esc(anStep||'요약')+' (요약이 먼저 나오고 나머지가 이어서 채워집니다)</span>':`<span>아직 분석 전입니다.</span><button class="btn" id="an">AI로 분석하기</button>`}</div>`;$('an')&&($('an').onclick=()=>analyze(true));return}
 const bib=S.bibtex||bibtexOf(D.rec,S),apa=S.apa||apaOf(D.rec,S);
 b.innerHTML=`<h4>한눈에 보기</h4>${analyzing?`<p class="note"><span class="spin"></span>${esc(anStep)} 만드는 중… 끝나면 아래에 이어서 채워집니다</p>`:''}<div class="tldr">${md(S.tldr)}</div>
 <div class="kpi">${(S.nums||[]).map(([k,v])=>{v=String(v||'');const c=v.length>18?'l':v.length>9?'m':'';return `<div><b class="${c}">${esc(v)}</b><span>${esc(k)}</span></div>`}).join('')}</div>
 ${(S.rows||[]).map(([k,v])=>`<div class="row"><b>${esc(k)}</b><span>${md(v)}</span></div>`).join('')}
 <h3>핵심 문장 하이라이트</h3>
 <div class="legend">${Object.entries(CAT).map(([k,v])=>`<span><i style="background:var(--c-${k})"></i>${v}</span>`).join('')}</div>
 <div class="jl">${(S.highlights||[]).map(a=>`<button class="ghost" data-go="${+a.p}"><span class="dot" style="background:var(--c-${esc(a.c)})"></span>${+a.p}쪽 · ${esc(a.n)}</button>`).join('')}</div>
 ${S.figs?.length?`<h3>그림 · 표 바로가기</h3><div class="jl">${S.figs.map(([t,p])=>`<button class="ghost" data-go="${+p}">${esc(t)}</button>`).join('')}</div>`:''}
 <h3>관련 · 후속 연구</h3><div id="rel">${refOut.rel?`<div class="out">${md(refOut.rel)}</div>`:''}</div>
 <div class="chips"><button class="ghost" id="relBtn">${cap.webOK?'웹에서 관련·후속 연구 찾기':'관련 연구 추천받기'}</button><a class="ghost" href="https://scholar.google.com/scholar?q=${encodeURIComponent('"'+D.rec.title+'"')}" target="_blank" rel="noopener">Google Scholar</a></div>
 <h3>인용하기</h3><div class="chips"><button class="ghost" data-copy="bib">BibTeX 복사</button><button class="ghost" data-copy="apa">APA 복사</button>${D.rec.builtin?'':'<button class="ghost" id="reAn">분석 다시 하기</button>'}</div><pre>${esc(bib)}</pre>`;
 b.dataset.bib=bib;b.dataset.apa=apa;
 $('reAn')&&($('reAn').onclick=()=>{D.ai=null;analyze(true)});
 $('relBtn').onclick=()=>{refOut.rel='찾는 중…';rSum();stream(`이 논문의 관련 연구와 이 논문을 인용한 후속 연구를 5~8편 찾아줘. 각각 제목·연도·게재처, 한두 줄 요약, 이 논문과의 관계, 링크.`,{web:true},t=>{refOut.rel=t;const r=$('rel');if(r&&tab==='sum')r.innerHTML=`<div class="out">${md(t)}</div>`})};
}
function bibtexOf(r,S){const a=(S.authors||r.authors||'').split(/,\s*/).filter(Boolean).join(' and ');const key=((a.split(' ')[0]||'paper')+(S.year||'')).replace(/[^A-Za-z0-9]/g,'').toLowerCase();return `@article{${key},\n  title   = {${S.title||r.title}},\n  author  = {${a}},\n  journal = {${S.venue||r.venue||''}},\n  year    = {${S.year||''}}${S.doi?`,\n  doi     = {${S.doi}}`:''}\n}`}
function apaOf(r,S){return `${S.authors||r.authors||''} (${S.year||'n.d.'}). ${S.title||r.title}. ${S.venue||r.venue||''}.${S.doi?' https://doi.org/'+S.doi:''}`}
function rGl(){
 const G=D.ai?.glossary||[];
 $('body').innerHTML=`<input class="input" id="gq" type="search" placeholder="용어 찾기"><dl class="gl" id="gll"></dl><p class="note">원문에서 단어를 드래그해 '설명'을 누르면 여기 없는 용어도 물어볼 수 있습니다.</p>`;
 const draw=q=>$('gll').innerHTML=G.filter(([t,d])=>!q||(t+d).toLowerCase().includes(q.toLowerCase())).map(([t,d])=>`<dt>${esc(t)}</dt><dd>${md(d)}</dd>`).join('')||`<dd class="note">${D.ai?'없음':analyzing?'분석 중…':'요약 탭에서 AI 분석을 먼저 실행하세요'}</dd>`;
 draw('');$('gq').oninput=e=>draw(e.target.value);
}
const refTitle=r=>{const m=r.match(/\)\.\s(.+?)\.\s/);return m?m[1]:r.slice(0,140)};
function rRef(){
 const R=D.ai?.refs||[];
 $('body').innerHTML=`<input class="input" id="rq" type="search" placeholder="저자·제목으로 찾기"><div id="rl"></div>`;
 const draw=q=>{$('rl').innerHTML=R.map((r,i)=>[r,i]).filter(([r])=>!q||r.toLowerCase().includes(q.toLowerCase())).map(([r,i])=>`<div class="ref${i===refFocus?' focus':''}" id="ref${i}">${esc(r)}<div class="acts"><button class="ghost" data-ref="${i}" data-m="why">이 논문에서 왜 인용?</button><button class="ghost" data-ref="${i}" data-m="web">${cap.webOK?'웹에서 찾아 요약':'이 문헌 요약'}</button><a class="ghost" target="_blank" rel="noopener" href="https://scholar.google.com/scholar?q=${encodeURIComponent(refTitle(r))}">Scholar</a></div>${refOut[i]?`<div class="out">${md(refOut[i])}</div>`:''}</div>`).join('')||`<p class="note">${analyzing?'분석 중…':'참고문헌을 찾지 못했습니다.'}</p>`};
 draw('');$('rq').oninput=e=>draw(e.target.value);
 if(refFocus>=0)$('ref'+refFocus)?.scrollIntoView({block:'center'});
}
function rMemo(){
 const b=$('body'),H=D.hls.slice().sort((a,b)=>a.p-b.p||a.y-b.y),N=(D.notes||[]).slice();
 const items=[...H.map(u=>({k:'hl',p:u.p,y:u.y||0,u})),...N.map(n=>({k:'note',p:n.p,y:-1,t:n.t,n}))].sort((a,b)=>a.p-b.p||a.y-b.y||(a.t||0)-(b.t||0));
 b.innerHTML=`<div class="chips"><button class="ghost" id="cpMemo">메모 전체 복사(Markdown)</button><button class="ghost" id="cpAll">메모+질문 기록 복사</button></div>
 <h4 style="margin:6px 0 6px">자유 메모 <span class="note" id="freeSt"></span></h4>
 <textarea id="freeNote" class="freenote" placeholder="이 논문에 대한 생각, 리뷰 때 말할 점, 할 일 등을 자유롭게 적으세요. 쓰는 대로 자동 저장됩니다.">${esc(D.free||'')}</textarea>
 <div style="display:flex;align-items:center;gap:8px;margin:16px 0 6px"><h4 style="margin:0;flex:1">쪽별 메모 · 하이라이트</h4><button class="ghost" id="addPN">+ ${cur}쪽에 메모 추가</button></div>
 <p class="note">원문을 드래그한 뒤 색을 고르면 하이라이트, '메모'를 누르면 그 문장에 메모가 붙습니다. 문장 없이 쪽에만 메모를 달려면 위 버튼을 누르세요.</p>`+
 (items.length?items.map(it=>it.k==='hl'?`<div class="hli"><q style="border-color:${UCOL[it.u.c]}">${esc(it.u.text)}</q><textarea data-note="${it.u.id}" placeholder="메모 쓰기">${esc(it.u.note||'')}</textarea><div class="acts"><button class="ghost" data-go="${it.u.p}">${it.u.p}쪽</button><button class="ghost" data-askhl="${it.u.id}">이 부분 질문</button><button class="ghost" data-del="${it.u.id}">삭제</button></div></div>`
  :`<div class="hli pnote"><div class="pnl">${it.n.p}쪽 메모</div><textarea data-pnote="${it.n.id}" placeholder="메모 쓰기">${esc(it.n.text||'')}</textarea><div class="acts"><button class="ghost" data-go="${it.n.p}">${it.n.p}쪽</button><button class="ghost" data-pdel="${it.n.id}">삭제</button></div></div>`).join(''):'<p class="note">아직 쪽별 메모나 하이라이트가 없습니다.</p>');
 const fit=t=>{t.style.height='auto';t.style.height=Math.max(120,t.scrollHeight+4)+'px'};const fn=$('freeNote');fit(fn);
 let ft=null;fn.oninput=()=>{fit(fn);D.free=fn.value;$('freeSt').textContent='저장 중…';clearTimeout(ft);const doc=D,val=fn.value;ft=setTimeout(async()=>{await KV.set(doc.id,'misc','free',{text:val,t:Date.now()});if(D===doc){$('freeSt')&&($('freeSt').textContent='저장됨');stats()}},600)};
 $('addPN').onclick=async()=>{const n={id:'n'+uid8(),p:cur,text:'',t:Date.now()};D.notes=[...(D.notes||[]),n];await KV.set(D.id,'note',n.id,n);rMemo();setTimeout(()=>document.querySelector(`[data-pnote="${n.id}"]`)?.focus(),30)};
 const mdText=withChat=>`# ${D.rec.title} — 메모\n\n`+(D.free?`## 자유 메모\n\n${D.free}\n\n## 쪽별 메모\n\n`:'')+items.map(it=>it.k==='hl'?`- (${it.u.p}쪽) > ${it.u.text}${it.u.note?`\n  - ${it.u.note}`:''}`:`- (${it.n.p}쪽) ${it.n.text}`).join('\n')+(withChat?'\n\n## 질문 기록\n\n'+D.chat.map(m=>m.role==='user'?`**Q (${m.page}쪽):** ${m.content}`:m.content).join('\n\n'):'');
 $('cpMemo').onclick=e=>copy(mdText(false),e.target);$('cpAll').onclick=e=>copy(mdText(true),e.target);
}
function copy(t,btn){navigator.clipboard?.writeText(t).then(()=>{const o=btn.textContent;btn.textContent='복사됨';setTimeout(()=>btn.textContent=o,1500)}).catch(()=>{btn.textContent='복사 실패'})}

/* =============== chat =============== */
function saveChat(){KV.set(D.id,'misc','chat',D.chat.filter(m=>!m.pending).slice(-80).map(m=>({...m,img:null})));stats()}
const chatImg={};
// 답을 기다리는 동안 보여 줄 '생각 중' 표시: 점 애니메이션 + 단계 문구 + 경과 시간
function thinkHtml(m){const s=Math.floor((Date.now()-(m.t0||Date.now()))/1000);
 const step=m.img?(s<4?'캡처한 그림 보는 중':s<12?'논문과 맞춰 보는 중':'답을 정리하는 중'):(s<4?'질문 읽는 중':s<12?'논문에서 근거 찾는 중':s<30?'답을 정리하는 중':'조금만 더 기다려 주세요');
 return `<div class="think"><span class="dots"><i></i><i></i><i></i></span><span class="tstep">${step}…</span><span class="tsec">${s}초</span></div>`}
let thinkT=null;function thinkTick(on){clearInterval(thinkT);thinkT=null;if(!on)return;thinkT=setInterval(()=>{const m=D&&D.chat[D.chat.length-1];const el=$('chat')?.lastElementChild;if(!m||!m.pending){clearInterval(thinkT);thinkT=null;return}if(el&&tab==='qa')el.innerHTML=thinkHtml(m)},1000)}
function renderChat(){
 const b=$('body');
 const chips=[`${cur}쪽 핵심만 3줄로`,'이 논문의 핵심 기여와 한계는?','실험 설계에서 의심스러운 점은?','우리 금속 AM 데이터 플랫폼에 적용하려면?'];
 b.innerHTML=`<div class="chips">${chips.map(c=>`<button class="ghost" data-ask="${esc(c)}">${esc(c)}</button>`).join('')}</div>`+
  (D.chat.length?'':`<p class="note">질문할 때마다 논문 본문 전체·보고 있는 쪽·최근 대화(캡처가 있으면 이미지까지)를 AI에게 함께 보냅니다. 대화는 논문별로 저장됩니다.</p>`)+
  `<div class="chat" id="chat">${D.chat.map(m=>`<div class="msg ${m.role==='user'?'u':'a'}">${m.role==='user'?`<span class="tag">${m.page}쪽에서${m.cap?' · 캡처 첨부':''}</span>${m.img||m.imgRef?`<img src="${m.img||chatImg[refKey(m.imgRef)]||''}" data-iref="${esc(refKey(m.imgRef))}" alt="캡처">`:''}${esc(m.content)}`:(m.pending?thinkHtml(m):md(m.content))}</div>`).join('')}</div>`+
  (D.chat.length?`<p><button class="ghost" id="clear">대화 지우기</button></p>`:'');
 const c=$('clear');if(c)c.onclick=()=>{if(c.dataset.sure!=='1'){c.dataset.sure='1';c.textContent='정말 지우기';return}D.chat=[];KV.set(D.id,'misc','chat',[]);stats();renderChat()};
 b.scrollTop=b.scrollHeight;
 for(const m of D.chat)if(m.imgRef&&!m.img){const k=refKey(m.imgRef);if(chatImg[k])continue;BLOB.get(m.imgRef).then(bl=>{if(!bl)return;chatImg[k]=URL.createObjectURL(bl);document.querySelectorAll(`img[data-iref="${CSS.escape(k)}"]`).forEach(i=>i.src=chatImg[k])}).catch(()=>{})}
}
async function askQ(text){
 text=(text||'').trim();if(!text&&att)text='이 캡처한 부분을 설명해줘';if(!text||busy||!D)return;
 const a=att;att=null;$('att').classList.remove('show');
 if(tab!=='qa'){tab='qa';ls.set('rv:tab',tab);render()}
 const chat=D.chat;
 if(!cap.sample){chat.push({role:'user',content:text,page:cur},{role:'assistant',content:'AI 연결을 기다리는 중입니다. 잠시 후 다시 시도해 주세요.'});renderChat();return}
 busy=true;$('send').disabled=true;
 const um={role:'user',content:text,page:a?a.page:cur,img:a?a.url:null,cap:!!a,t:Date.now()};chat.push(um);if(a)BLOB.put(a.blob).then(ref=>{um.imgRef=ref;saveChat()}).catch(()=>{});
 const ans={role:'assistant',content:'',pending:true,t0:Date.now(),img:!!a};chat.push(ans);renderChat();thinkTick(true);
 const hist=chat.slice(0,-1).slice(-12).map(m=>({role:m.role,content:m.role==='user'?`(${m.page}쪽에서${m.cap?', 원문 일부를 캡처해 첨부함':''}) ${m.content}`:m.content}));
 while(hist.length&&hist[0].role!=='user')hist.shift();
 hist[0]={role:'user',content:paperBlock()+`핵심부터, 논문 근거가 있으면 쪽 번호를 들어 답하라. 논문에 없는 내용은 일반 지식임을 밝혀라. 마크다운은 **굵게**와 줄바꿈 정도만. 캡처 이미지가 오면 직접 읽고 무엇이 보이는지부터 짚어라.\n\n[현재 ${cur}쪽]\n\n질문: `+hist[0].content};
 try{const o={cache:false};if(a&&cap.imgOK)o.images=[a.blob];else if(a)hist[hist.length-1].content+='\n(참고: 이미지를 보낼 수 없어 텍스트만으로 답함)';
  const r=await cap.sample(hist,{...o,onText:({text})=>{if(ans.pending&&text){delete ans.pending;delete ans.t0;delete ans.img;thinkTick(false)}ans.content=text;const c=$('chat');if(c&&tab==='qa'){c.lastElementChild.innerHTML=md(text);$('body').scrollTop=$('body').scrollHeight}}});ans.content=r.text;
 }catch(e){ans.content=errMsg(e)}
 delete ans.pending;delete ans.t0;delete ans.img;thinkTick(false);
 busy=false;$('send').disabled=false;
 saveChat();if(tab==='qa')renderChat();
}

/* =============== highlights =============== */
function saveHl(u){KV.set(D.id,'hl',u.id,u);stats()}
function delHl(id){D.hls=D.hls.filter(h=>h.id!==id);KV.del(D.id,'hl',id);stats()}
let statT;function stats(){if(!D)return;const r=D.rec;r.stats={hl:D.hls.length,note:D.hls.filter(h=>h.note).length+(D.notes||[]).filter(n=>n.text).length+(D.free?1:0),q:D.chat.filter(m=>m.role==='user').length,tr:D.rec.builtin?0:Object.keys(D.tr).length,slides:D.deck?.slides?.length||0,files:(D.files||[]).length};r.reviewed=Date.now();if(r.builtin)ls.set('rv:bi',r);clearTimeout(statT);statT=setTimeout(()=>KV.saveRec(r),800)}

/* =============== selection popup =============== */
let selCtx=null;
function onSel(){
 const s=getSelection();if(!D||!s||s.isCollapsed){hidePop();return}
 const text=s.toString().replace(/\s+/g,' ').trim();if(text.length<2){hidePop();return}
 const node=s.anchorNode?.parentElement;const pg=node?.closest('.pg'),src=node?.closest('.sel-src');
 if(!pg&&!src){hidePop();return}
 const range=s.getRangeAt(0),rb=range.getBoundingClientRect();
 selCtx={text,page:pg?+pg.dataset.p:cur,orig:!!pg,range:range.cloneRange()};
 const R=D.ai?.refs||[],seen=new Set();
 const refs=R.map((r,i)=>[r.split(',')[0].split(' (')[0].trim(),i]).filter(([n])=>n.length>2&&text.includes(n)&&!seen.has(n)&&seen.add(n)).slice(0,2);
 const pop=$('pop');
 pop.innerHTML=`<button data-a="exp">설명</button>${selCtx.orig?'<button data-a="tr">번역</button>':''}<button data-a="ask">질문에 넣기</button>`+
  
  (selCtx.orig?`<button data-a="memo">메모</button>`+Object.entries(UCOL).map(([k,v])=>`<button class="sw" data-a="hl" data-c="${k}" style="background:${v}" aria-label="하이라이트"></button>`).join(''):'');
 pop.classList.add('show');
 const pw=pop.offsetWidth;let x=Math.min(innerWidth-pw-8,Math.max(8,rb.left+rb.width/2-pw/2)),y=rb.bottom+8;if(y+60>innerHeight)y=rb.top-pop.offsetHeight-8;
 pop.style.left=x+'px';pop.style.top=y+'px';
}
function hidePop(){$('pop').classList.remove('show')}
$('pop').addEventListener('pointerdown',e=>e.preventDefault());
$('pop').onclick=e=>{
 const b=e.target.closest('button');if(!b||!selCtx)return;const {text,page}=selCtx,a=b.dataset.a;
 if(a==='exp'){go(page);askQ(`${page}쪽의 다음 ${selCtx.orig?'원문':'번역문'} 구절을 맥락에 맞게 설명해줘(용어면 정의부터):\n"${text}"`)}
 if(a==='tr'){go(page);askQ(`${page}쪽의 다음 원문을 자연스러운 한국어로 번역하고, 어려운 용어만 짧게 풀어줘:\n"${text}"`)}
 if(a==='ask'){if(tab!=='qa'){tab='qa';render()}$('q').value=`"${text}"\n`;$('q').focus();$('q').dispatchEvent(new Event('input'))}
 if(a==='ppt'){addToDeck(text,page)}
 if(a==='ref'){refFocus=+b.dataset.i;tab='ref';render()}
 if(a==='hl'||a==='memo'){
  const g=$('pg'+page),R=g.getBoundingClientRect(),rs=[];
  for(const r of selCtx.range.getClientRects()){if(r.width<2)continue;rs.push([+((r.left-R.left)/R.width*100).toFixed(2),+((r.top-R.top)/R.height*100).toFixed(2),+(r.width/R.width*100).toFixed(2),+(r.height/R.height*100).toFixed(2)])}
  const u={id:'h'+uid8(),p:page,y:rs[0]?.[1]||0,c:b.dataset.c||'y',text,note:'',rects:rs,t:Date.now()};
  D.hls.push(u);saveHl(u);paintHl(page);
  if(a==='memo'){tab='memo';render();setTimeout(()=>document.querySelector(`[data-note="${u.id}"]`)?.focus(),50)}else if(tab==='memo')render();
 }
 getSelection().removeAllRanges();hidePop();
};
let selT;document.addEventListener('selectionchange',()=>{clearTimeout(selT);selT=setTimeout(onSel,350)});
document.addEventListener('scroll',hidePop,true);

/* =============== capture =============== */
let drag=null;
function setCap(v,target=null){capOn=v;capTarget=v?target:null;$('app').classList.toggle('cap',v);const z=!!(v&&target?.zoom);$('capBtn').setAttribute('aria-pressed',v&&!z);$('zoomBtn').setAttribute('aria-pressed',z);$('hint').textContent=z?'크게 볼 영역을 드래그하세요 · Esc 취소':target?`장표 ${target.idx+1}에 넣을 영역을 드래그하세요 · Esc 취소`:'원문에서 궁금한 영역을 드래그하세요 · Esc 취소'}
$('capBtn').onclick=()=>setCap(!(capOn&&!capTarget?.zoom));
$('zoomBtn').onclick=()=>setCap(!(capOn&&capTarget?.zoom),{zoom:true});
$('pages').addEventListener('pointerdown',e=>{
 if(!capOn)return;const g=e.target.closest('.pg');if(!g)return;e.preventDefault();
 const r=g.getBoundingClientRect(),box=document.createElement('div');box.className='selbox';g.appendChild(box);
 drag={g,r,x0:e.clientX-r.left,y0:e.clientY-r.top,box};g.setPointerCapture(e.pointerId);
});
$('pages').addEventListener('pointermove',e=>{
 if(!drag)return;const{r,x0,y0,box}=drag;
 const x=Math.max(0,Math.min(r.width,e.clientX-r.left)),y=Math.max(0,Math.min(r.height,e.clientY-r.top));
 Object.assign(drag,{x1:x,y1:y});Object.assign(box.style,{left:Math.min(x0,x)+'px',top:Math.min(y0,y)+'px',width:Math.abs(x-x0)+'px',height:Math.abs(y-y0)+'px'});
});
function cropPage(g,fx,fy,fw,fh){ // 비율(0~1)
 const src=g.querySelector('canvas')||g.querySelector('img');if(!src)return null;
 const W=src.naturalWidth||src.width,H=src.naturalHeight||src.height;
 const c=document.createElement('canvas');c.width=Math.max(1,Math.round(fw*W));c.height=Math.max(1,Math.round(fh*H));
 c.getContext('2d').drawImage(src,fx*W,fy*H,fw*W,fh*H,0,0,c.width,c.height);return c;
}
$('pages').addEventListener('pointerup',()=>{
 if(!drag)return;const{g,r,x0,y0,x1,y1,box}=drag;drag=null;box.remove();
 if(x1==null||Math.abs(x1-x0)<12||Math.abs(y1-y0)<12)return;
 const c=cropPage(g,Math.min(x0,x1)/r.width,Math.min(y0,y1)/r.height,Math.abs(x1-x0)/r.width,Math.abs(y1-y0)/r.height);if(!c)return;
 const page=+g.dataset.p,tgt=capTarget;
 if(tgt?.zoom){setCap(false);openZoom(page,Math.min(x0,x1)/r.width,Math.min(y0,y1)/r.height,Math.abs(x1-x0)/r.width,Math.abs(y1-y0)/r.height,c);return}
 const url=c.toDataURL('image/jpeg',.9);
 c.toBlob(async b=>{setCap(false);
  if(tgt){await setSlideImg(tgt.idx,b,c.width,c.height,url);tab='ppt';render();return}
  att={blob:b,url,page};$('attImg').src=url;$('attLbl').textContent=`${page}쪽 캡처 첨부됨`;go(page);tab='qa';render();$('q').focus()},'image/jpeg',.9);
});
/* =============== 영역 확대 보기 =============== */
// 드래그한 영역을 PDF에서 고해상도로 다시 그려 전체 화면에 띄움. 휠=확대/축소, 드래그=이동, 더블클릭=맞춤↔2배
async function hiresCrop(p,fx,fy,fw,fh){
 if(!D?.pdf)return null;
 const pg=await D.pdf.getPage(p),v1=pg.getViewport({scale:1});
 const rw=fw*v1.width,rh=fh*v1.height;
 let sc=Math.max(2,Math.min(12,3000/Math.max(rw,rh)));if(rw*rh*sc*sc>16e6)sc=Math.sqrt(16e6/(rw*rh));
 const vp=pg.getViewport({scale:sc}),c=document.createElement('canvas');
 c.width=Math.max(1,Math.round(rw*sc));c.height=Math.max(1,Math.round(rh*sc));
 const ctx=c.getContext('2d',{alpha:false});ctx.fillStyle='#fff';ctx.fillRect(0,0,c.width,c.height);
 await pg.render({canvasContext:ctx,viewport:vp,transform:[1,0,0,1,-fx*vp.width,-fy*vp.height],intent:'display'}).promise;return c;
}
let zv=null;
async function openZoom(page,fx,fy,fw,fh,lowC){
 const ov=$('zoomOv'),st=$('zStage');ov.hidden=false;$('zInfo').textContent=`${page}쪽 · 고해상도로 그리는 중…`;
 st.innerHTML='';const show=c=>{c.id='zImg';st.innerHTML='';st.appendChild(c);zv.c=c;zFit()};
 zv={page,c:null,s:1,x:0,y:0,fit:1};
 if(lowC)show(lowC);
 try{const c=await hiresCrop(page,fx,fy,fw,fh);if(c&&zv&&zv.page===page){show(c);$('zInfo').textContent=`${page}쪽 · ${c.width}×${c.height}px`}}
 catch(e){$('zInfo').textContent=`${page}쪽`}
 if(!D?.pdf)$('zInfo').textContent=`${page}쪽`;
}
function zApply(){if(!zv?.c)return;zv.c.style.transform=`translate(${zv.x}px,${zv.y}px) scale(${zv.s})`;$('zPct').textContent=Math.round(zv.s/zv.fit*100)+'%'}
function zFit(){if(!zv?.c)return;const st=$('zStage'),W=st.clientWidth,H=st.clientHeight,c=zv.c;
 zv.fit=Math.min(W/c.width,H/c.height)*0.96;zv.s=zv.fit;zv.x=(W-c.width*zv.s)/2;zv.y=(H-c.height*zv.s)/2;zApply()}
function zZoom(f,cx,cy){if(!zv?.c)return;const st=$('zStage').getBoundingClientRect();cx=cx??st.width/2;cy=cy??st.height/2;
 const ns=Math.max(zv.fit*0.5,Math.min(zv.fit*12,zv.s*f));const k=ns/zv.s;zv.x=cx-(cx-zv.x)*k;zv.y=cy-(cy-zv.y)*k;zv.s=ns;zApply()}
function closeZoom(){$('zoomOv').hidden=true;zv=null;$('zStage').innerHTML=''}
(()=>{const st=$('zStage');let pan=null;
 st.addEventListener('wheel',e=>{e.preventDefault();const r=st.getBoundingClientRect();zZoom(Math.exp(-e.deltaY*0.0015),e.clientX-r.left,e.clientY-r.top)},{passive:false});
 st.addEventListener('pointerdown',e=>{if(!zv)return;pan={x:e.clientX-zv.x,y:e.clientY-zv.y};st.setPointerCapture(e.pointerId);st.classList.add('grab')});
 st.addEventListener('pointermove',e=>{if(!pan)return;zv.x=e.clientX-pan.x;zv.y=e.clientY-pan.y;zApply()});
 const up=()=>{pan=null;st.classList.remove('grab')};st.addEventListener('pointerup',up);st.addEventListener('pointercancel',up);
 st.addEventListener('dblclick',e=>{const r=st.getBoundingClientRect();if(zv.s>zv.fit*1.05)zFit();else zZoom(2.5,e.clientX-r.left,e.clientY-r.top)});
 $('zIn').onclick=()=>zZoom(1.4);$('zOut').onclick=()=>zZoom(1/1.4);$('zFitB').onclick=zFit;$('zClose').onclick=closeZoom;
 $('zoomOv').addEventListener('click',e=>{if(e.target.id==='zoomOv')closeZoom()});
 $('zAsk').onclick=()=>{if(!zv?.c)return;const c=zv.c,page=zv.page;
  // 질문용 이미지는 긴 변 1600px로 줄여서 보냄(토큰 절약)
  const k=Math.min(1,1600/Math.max(c.width,c.height)),o=document.createElement('canvas');o.width=Math.round(c.width*k);o.height=Math.round(c.height*k);o.getContext('2d').drawImage(c,0,0,o.width,o.height);
  const url=o.toDataURL('image/jpeg',.9);o.toBlob(b=>{closeZoom();att={blob:b,url,page};$('attImg').src=url;$('attLbl').textContent=`${page}쪽 확대 영역 첨부됨`;go(page);tab='qa';render();$('q').focus()},'image/jpeg',.9)};
 $('zSave').onclick=()=>{if(!zv?.c)return;zv.c.toBlob(b=>{const a=document.createElement('a');a.href=URL.createObjectURL(b);a.download=`${(D?.rec?.title||'paper').slice(0,40).replace(/[^\w가-힣 -]/g,'')}_p${zv.page}_확대.png`;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),4000)},'image/png')};
 addEventListener('resize',()=>{if(zv&&!$('zoomOv').hidden)zFit()});
 document.addEventListener('keydown',e=>{if($('zoomOv').hidden)return;if(e.key==='Escape'){closeZoom();e.stopImmediatePropagation()}else if(e.key==='+'||e.key==='='){zZoom(1.4);e.stopImmediatePropagation()}else if(e.key==='-'){zZoom(1/1.4);e.stopImmediatePropagation()}else if(e.key==='0'){zFit();e.stopImmediatePropagation()}else if(/Arrow/.test(e.key))e.stopImmediatePropagation()},true);
})();
$('attX').onclick=()=>{att=null;$('att').classList.remove('show')};

/* =============== search =============== */
let fT;$('find').addEventListener('input',e=>{clearTimeout(fT);fT=setTimeout(()=>doFind(e.target.value.trim()),250)});
function doFind(q){
 const box=$('sres');hits=[];if(!D)return;
 if(q.length<2){box.classList.remove('show');paintAll();return}
 const ql=q.toLowerCase(),out=[];
 D.lines.forEach((L,pi)=>L.forEach((l,i)=>{if(l[4].toLowerCase().includes(ql)){hits.push({p:pi+1,i});if(out.length<40)out.push([pi+1,'원문',l[4]])}}));
 Object.values(D.tr).forEach(tr=>[...tr.t,...tr.e].forEach(s=>{const t=String(s).replace(/<[^>]+>/g,' ');const k=t.toLowerCase().indexOf(ql);if(k>=0&&out.length<70)out.push([tr.p||Object.keys(D.tr).find(k2=>D.tr[k2]===tr),'번역·해설',t.slice(Math.max(0,k-30),k+60)])}));
 const hi=s=>esc(s).replace(new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g,'\\$&'),'gi'),m=>`<b>${m}</b>`);
 box.innerHTML=out.length?`<div class="note" style="padding:6px 10px">원문 ${hits.length}곳 일치 · 노란 표시</div>`+out.map(([p,k,s])=>`<button data-go="${p}" data-k="${k}">${p}쪽 · ${k} — ${hi(s)}</button>`).join(''):'<div class="note" style="padding:6px 10px">결과 없음</div>';
 box.classList.add('show');paintAll();
}
$('sres').onclick=e=>{const b=e.target.closest('[data-go]');if(!b)return;go(+b.dataset.go,true);if(b.dataset.k==='번역·해설'){revealed['tr'+cur]=revealed['ex'+cur]=1;if(!['tr','ex'].includes(tab))tab='tr';render()}};

/* =============== PPT =============== */
const imgCache={}; // ref key -> {url,w,h,blob}
const refKey=r=>r?(r.a||r.i||r.d):'';
async function imgOf(s){
 if(!s.img)return null;const k=refKey(s.img.ref);if(imgCache[k])return imgCache[k];
 try{const b=await BLOB.get(s.img.ref);if(!b)return null;const url=URL.createObjectURL(b);imgCache[k]={url,blob:b,w:s.img.w,h:s.img.h};return imgCache[k]}catch(e){return null}
}
function deck(){if(!D.deck)D.deck={meta:{presenter:ls.get('rv:presenter',''),date:today()},slides:[],extras:[]};return D.deck}
let deckT;const saveDeck=()=>{clearTimeout(deckT);deckT=setTimeout(()=>{KV.set(D.id,'misc','deck',D.deck);stats()},600)};
let deckBusy='';
const bulletsToText=bs=>(bs||[]).map(b=>'  '.repeat(b.lvl|0)+b.t).join('\n');
const textToBullets=t=>String(t).split('\n').filter(l=>l.trim()).map(l=>{const m=l.match(/^(\s*)([-•▪❖*]\s+)?/);const sp=m[1].replace(/\t/g,'  ').length;return {t:l.trim().replace(/^[-•▪❖*]\s+/,''),lvl:Math.min(2,Math.floor(sp/2))}});
function slidePreview(s,i){
 const dk=deck(),img=s.img?imgCache[refKey(s.img.ref)]:null,meta=metaOf();
 if(s.kind==='title')return `<div class="sv ttl"><div class="band">[${esc(s.title||meta.paperTitle)}]</div><div class="who">${esc(dk.meta.date)}<br>${esc(dk.meta.presenter)}</div></div>`;
 const bl=(s.bullets||[]).map(b=>`<div class="l${b.lvl|0}">${md(b.t)}</div>`).join('');
 let inner='';
 if(s.kind==='info')inner=`<div class="bd" style="top:8.6cqw;text-align:center;font-weight:700;font-size:1.9cqw;right:3cqw">${esc(meta.paperTitle)}</div><div class="bd ${img?'half':''}" style="top:15cqw;text-align:center;font-size:1.4cqw">${esc(meta.venue)}<br>${esc(meta.authors)}</div>${img?`<img class="im" src="${img.url}" style="left:55cqw;top:14cqw;width:41cqw;height:36cqw">`:''}`;
 else if(s.kind==='figure')inner=img?`<img class="im" src="${img.url}" style="left:5cqw;top:8.5cqw;width:90cqw;height:${s.message?36:42}cqw">`:'<div class="bd" style="color:#999">그림을 넣어 주세요</div>';
 else if(s.kind==='split')inner=`<div class="bd half">${bl}</div>${img?`<img class="im" src="${img.url}" style="left:52cqw;top:8.5cqw;width:45cqw;height:44cqw">`:'<div class="bd" style="left:52cqw;color:#999">그림 자리</div>'}`;
 else inner=`<div class="bd">${bl}</div>`;
 return `<div class="sv"><div class="tb2">${esc(s.title)}</div><span class="pnum">${i+1}</span>${inner}${s.message&&s.kind!=='title'&&s.kind!=='split'?`<div class="msgb">${md(s.message)}</div>`:''}<span class="logo">KETI</span></div>`;
}
function metaOf(){const r=D.rec,a=D.ai||{};return {paperTitle:a.title||r.title,authors:a.authors||r.authors||'',venue:a.venue||r.venue||'',date:deck().meta.date,presenter:deck().meta.presenter}}
async function rPpt(){
 const dk=deck(),b=$('body');
 for(const s of dk.slides)if(s.img&&!imgCache[refKey(s.img.ref)])await imgOf(s);
 if(tab!=='ppt')return;
 b.innerHTML=filesHtml();wireFiles();return;
 b.innerHTML=filesHtml()+`<h4>논문 리뷰 PPT</h4>
 <p class="note">팀 논문 리뷰 템플릿(KETI 표지·남색 제목 바·❖/•/▪ 글머리) 그대로 .pptx를 만듭니다. 장표마다 그림은 캡처로 넣고, 발표 스크립트는 슬라이드 노트로 들어갑니다.</p>
 <div class="dmeta"><input id="pres" placeholder="발표자" value="${esc(dk.meta.presenter)}"><input id="pdate" placeholder="날짜" value="${esc(dk.meta.date)}"></div>
 <div class="fld"><label for="req">요청사항 (선택)</label><textarea id="req" style="min-height:60px" placeholder="예: 15분 발표, 방법론 자세히, 마지막에 우리 연구 적용 장표">${esc(dk.req||'')}</textarea></div>
 <div class="chips" style="margin-top:10px"><button class="btn" id="dRec" ${deckBusy?'disabled':''}>${deckBusy==='rec'?'<span class="spin"></span>구성 짜는 중…':dk.slides.length?'장표 구성 다시 추천받기':'장표 구성 추천받기'}</button>
 <button class="ghost" id="dFig" ${deckBusy||!dk.slides.some(s=>s.fig&&!s.img)?'disabled':''}>${deckBusy==='fig'?'<span class="spin"></span>그림 찾는 중…':'추천 그림 자동으로 넣기'}</button>
 <button class="ghost" id="dAdd">장표 추가</button><button class="btn" id="dExp" ${dk.slides.length?'':'disabled'} style="background:var(--navy)">${deckBusy==='exp'?'<span class="spin"></span>만드는 중…':'⬇ PPTX 내보내기'}</button></div>
 ${dk.extras?.length?`<h3>넣을 만한 내용 추천</h3>${dk.extras.map((x,i)=>`<div class="hli"><div>${md(x.t)}</div><div class="why">${esc(x.why||'')}</div><div class="acts"><button class="ghost" data-xadd="${i}">새 장표로</button><button class="ghost" data-xcur="${i}">선택한 장표에 추가</button></div></div>`).join('')}`:''}
 <h3>장표 ${dk.slides.length}장</h3><div id="slides">${dk.slides.map((s,i)=>slideCard(s,i)).join('')||'<p class="note">위에서 구성을 추천받거나 장표를 추가하세요. 원문·메모에서 \'PPT에\'를 눌러도 내용이 들어갑니다.</p>'}</div>`;
 $('pres').onchange=e=>{dk.meta.presenter=e.target.value;ls.set('rv:presenter',e.target.value);saveDeck();refreshPrev(0)};
 $('pdate').onchange=e=>{dk.meta.date=e.target.value;saveDeck();refreshPrev(0)};
 $('req').onchange=e=>{dk.req=e.target.value;saveDeck()};
 $('dRec').onclick=recommendDeck;$('dFig').onclick=autoFigs;$('dAdd').onclick=()=>{dk.slides.push({kind:'bullets',title:'',bullets:[]});dk.sel=dk.slides.length-1;saveDeck();rPpt()};
 $('dExp').onclick=exportDeck;wireFiles();
}
/* =============== 리뷰 자료 보관 (논문별 PPT·PDF·문서) =============== */
const fExt=n=>(String(n).match(/\.([a-z0-9]{1,5})$/i)?.[1]||'파일').toUpperCase();
const fSize=b=>b>1048576?(b/1048576).toFixed(1)+' MB':Math.max(1,Math.round(b/1024))+' KB';
const fDate=t=>{const d=new Date(t);return `${d.getMonth()+1}/${d.getDate()} ${String(d.getHours()).padStart(2,'0')}:${String(d.getMinutes()).padStart(2,'0')}`};
// 팀 공유: 서버 버전에서만 (/api/shared)
const TEAM={on:!!window.__PR_SERVER__};const shareDef=()=>ls.get('rv:shareDef',true);
const paperName=()=>D?(D.ai?.title||D.rec.title||''):'';
async function setShare(it,on){if(!it.ref?.a)return;
 const r=await fetch(on?'/api/share':'/api/share/'+it.ref.a,on?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({blob_id:it.ref.a,paper:it.paper||paperName(),name:it.name,paper_blob:it.paperBlob||D?.rec?.src?.a||''})}:{method:'DELETE'});
 if(!r.ok)throw new Error((await r.json().catch(()=>({}))).detail||('HTTP '+r.status));it.shared=on}
async function sharePaper(rec,on){if(!rec?.src?.a)throw new Error('서버에 올라간 PDF가 아닙니다');
 const r=await fetch(on?'/api/share':'/api/share/'+rec.src.a,on?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({blob_id:rec.src.a,paper:rec.title,name:(rec.title||'paper').slice(0,120)+'.pdf',kind:'paper'})}:{method:'DELETE'});
 if(!r.ok)throw new Error((await r.json().catch(()=>({}))).detail||('HTTP '+r.status));rec.shared=on;await KV.saveRec(rec)}
async function importShared(x){
 const lib=await KV.lib();const same=lib.find(r=>r.from===x.id||(r.title||'').trim().toLowerCase()===(x.paper||'').trim().toLowerCase());
 if(same){closeTeam();openPaper(same);toast('이미 내 논문에 있는 논문이라 그걸 열었습니다',2500);return}
 toast('팀원 논문을 내 논문으로 가져오는 중…',6000);
 const r=await fetch('/_shared/'+x.id+'?dl=1');if(!r.ok){toast('불러오지 못했습니다 (HTTP '+r.status+')',4000);return}
 const b=await r.blob();closeTeam();
 await addPdf(new File([b],(x.paper||'paper').slice(0,100)+'.pdf',{type:'application/pdf'}),{noShare:true,from:x.id});
}
async function loadTeamHere(){const box=$('teamHere');if(!box||!D)return;const doc=D;
 try{const L=await (await fetch('/api/shared?paper='+encodeURIComponent(paperName()))).json();if(D!==doc||!$('teamHere'))return;
  const others=L.filter(x=>!x.mine);
  box.innerHTML=others.length?`<h5 style="margin:12px 0 6px">이 논문에 대한 팀원 자료 ${others.length}개</h5><div class="flist">${others.map(teamItem).join('')}</div>`:'<p class="note" style="margin-top:8px">이 논문에 팀원이 공유한 자료는 아직 없습니다. 위쪽 \'팀 자료\' 버튼에서 다른 논문의 자료도 볼 수 있습니다.</p>'}
 catch(e){box.innerHTML=''}}
function teamItem(x,showPaper){return `<div class="fitem"><span class="fext e-${esc(fExt(x.name).toLowerCase())}">${esc(fExt(x.name))}</span><div class="fmain"><div class="fname" title="${esc(x.name)}">${esc(x.name)}</div>${showPaper&&x.paper?`<div class="note tmpp" title="${esc(x.paper)}">${esc(x.paper)}</div>`:''}<div class="note">${esc(x.who)}${x.mine?' (나)':''} · ${fSize(x.size)} · ${fDate(x.t)}</div></div>${/pdf|png|jpe?g/i.test(fExt(x.name))?`<a class="ghost" href="/_shared/${esc(x.id)}" target="_blank" rel="noopener">열기</a>`:''}<a class="ghost" href="/_shared/${esc(x.id)}?dl=1" download="${esc(x.name)}">내려받기</a></div>`}
let teamMode=ls.get('rv:teamMode','paper');
const dayKey=t=>{const d=new Date(t),z=n=>String(n).padStart(2,'0');return `${d.getFullYear()}-${z(d.getMonth()+1)}-${z(d.getDate())}`};
const dayLabel=k=>{const today=dayKey(Date.now()),yest=dayKey(Date.now()-864e5),w='일월화수목금토'[new Date(k+'T00:00').getDay()];return k===today?`오늘 (${k})`:k===yest?`어제 (${k})`:`${k} (${w})`};

/* =============== 팀 자료실 (논문 서가 + 논문별 리뷰 자료 + 타임라인) =============== */
const TL={L:[],q:'',who:'',sort:ls.get('rv:tlSort','recent'),view:ls.get('rv:tlView','shelf'),open:null,mineKeys:new Set()};
const pkey=t=>String(t||'').toLowerCase().replace(/[^0-9a-z가-힣]/g,'').slice(0,80);
const hsh=s=>{let h=7;for(const c of String(s))h=(h*31+c.charCodeAt(0))>>>0;return h};
const COV=[['#1f2a5c','#34478f'],['#0f4c5c','#17808f'],['#5a2346','#8c3b6c'],['#3f3a12','#7a6c1f'],['#23395b','#406ea0'],['#4a2a18','#8a5432'],['#173f33','#2f7a5f'],['#3a2558','#6a46a0']];
const AVC=['#e5484d','#0090ff','#30a46c','#f76b15','#8e4ec6','#12a594','#d6409f','#ffb224'];
const av=(n,sz=26)=>`<span class="tl-av" title="${esc(n)}" style="--s:${sz}px;background:${AVC[hsh(n)%AVC.length]}">${esc(String(n||'?').trim().slice(0,1))}</span>`;
const relT=t=>{const s=(Date.now()-t)/1000;if(s<60)return '방금';if(s<3600)return Math.floor(s/60)+'분 전';if(s<86400)return Math.floor(s/3600)+'시간 전';if(s<172800)return '어제';const d=new Date(t);return `${d.getMonth()+1}/${d.getDate()}`};
function tlGroups(L){
 const G=new Map(),byKey=new Map();
 for(const x of L.filter(x=>x.kind==='paper')){const g={id:x.id,paper:x,title:x.paper||x.name.replace(/\.pdf$/i,''),files:[],key:x.key||pkey(x.paper)};G.set(g.id,g);if(!byKey.has(g.key))byKey.set(g.key,g)}
 for(const f of L.filter(x=>x.kind!=='paper')){const k=f.key||pkey(f.paper);let g=(f.paper_blob&&G.get(f.paper_blob))||byKey.get(k);
  if(!g){g={id:'k:'+k,paper:null,title:f.paper||'(논문 정보 없음)',files:[],key:k};G.set(g.id,g);byKey.set(k,g)}g.files.push(f)}
 for(const g of G.values()){g.files.sort((a,b)=>b.t-a.t);g.last=Math.max(g.paper?.t||0,...g.files.map(f=>f.t));g.people=[...new Set([g.paper?.who,...g.files.map(f=>f.who)].filter(Boolean))]}
 return [...G.values()]}
function countUp(el,to){if(!el)return;const rm=matchMedia('(prefers-reduced-motion: reduce)').matches;if(rm||to<2){el.textContent=to;return}const t0=performance.now(),d=700;const f=n=>{const p=Math.min(1,(n-t0)/d),e=1-Math.pow(1-p,3);el.textContent=Math.round(to*e);if(p<1)requestAnimationFrame(f)};requestAnimationFrame(f)}
async function openTeam(){
 const ov=$('teamOv');ov.hidden=false;document.body.classList.add('tl-lock');closeTlDrawer(true);
 $('teamList').innerHTML=`<div class="tl-grid">${Array.from({length:8},(_,i)=>`<div class="tl-card tl-skel" style="--i:${i}"><div class="tl-cover"></div><div class="tl-meta"><i></i><i></i><i></i></div></div>`).join('')}</div>`;
 $('tlStats').innerHTML='';$('tlPeople').innerHTML='';
 try{TL.L=await (await fetch('/api/shared?kind=all')).json();const lib=await KV.lib();TL.mineKeys=new Set(lib.map(r=>pkey(r.title)));TL.lib=lib}
 catch(e){$('teamList').innerHTML=`<div class="tl-empty"><b>불러오지 못했습니다</b><span>${esc(e.message||e)}</span></div>`;return}
 tlDraw(true)}
function tlDraw(first){
 const G=tlGroups(TL.L),q=TL.q.trim().toLowerCase();
 const people=new Map();for(const x of TL.L)people.set(x.who,(people.get(x.who)||0)+1);
 if(first){const nP=G.filter(g=>g.paper).length,nF=TL.L.filter(x=>x.kind!=='paper').length;
  $('tlStats').innerHTML=`<span><b data-cu="${nP}">0</b>편의 논문</span><span><b data-cu="${nF}">0</b>개의 리뷰 자료</span><span><b data-cu="${people.size}">0</b>명 참여</span>`;
  $('tlStats').querySelectorAll('[data-cu]').forEach(el=>countUp(el,+el.dataset.cu))}
 $('tlPeople').innerHTML=`<button class="tl-chip ${TL.who?'':'on'}" data-who="">전체</button>`+[...people.entries()].sort((a,b)=>b[1]-a[1]).map(([n,c])=>`<button class="tl-chip ${TL.who===n?'on':''}" data-who="${esc(n)}">${av(n,20)}${esc(n)}<em>${c}</em></button>`).join('');
 document.querySelectorAll('#tlView [data-v]').forEach(b=>b.classList.toggle('on',b.dataset.v===TL.view));$('tlSort').value=TL.sort;$('tlSort').hidden=TL.view!=='shelf';
 const match=g=>(!TL.who||g.people.includes(TL.who))&&(!q||(g.title+' '+g.people.join(' ')+' '+g.files.map(f=>f.name).join(' ')).toLowerCase().includes(q));
 let V=G.filter(match);
 if(!TL.L.length){$('teamList').innerHTML=`<div class="tl-empty"><div class="tl-empty-ic">📚</div><b>아직 서가가 비어 있습니다</b><span>논문을 올리면 자동으로 여기에 꽂히고, 각 논문의 '리뷰 자료' 탭에 올린 PPT·PDF가 그 논문 안에 모입니다.</span></div>`;return}
 if(TL.view==='feed'){tlFeed(G,q);return}
 V.sort(TL.sort==='files'?(a,b)=>b.files.length-a.files.length||b.last-a.last:TL.sort==='title'?(a,b)=>a.title.localeCompare(b.title,'ko'):(a,b)=>b.last-a.last);
 if(!V.length){$('teamList').innerHTML='<div class="tl-empty"><b>찾는 자료가 없습니다</b><span>검색어나 사람 필터를 바꿔 보세요.</span></div>';return}
 $('teamList').innerHTML=`<div class="tl-grid">${V.map((g,i)=>{const [c1,c2]=COV[hsh(g.key||g.title)%COV.length],isNew=Date.now()-g.last<3*864e5,mine=TL.mineKeys.has(g.key);
  return `<article class="tl-card" tabindex="0" style="--i:${Math.min(i,24)}" data-g="${esc(g.id)}">
   <div class="tl-cover" style="--c1:${c1};--c2:${c2}"><span class="tl-cv-k">${g.paper?'PDF':'자료만'}</span>${isNew?'<span class="tl-new">NEW</span>':''}<span class="tl-cv-t">${esc(g.title)}</span><span class="tl-cv-n">${g.files.length?`<b>${g.files.length}</b> 리뷰 자료`:'리뷰 자료 없음'}</span></div>
   <div class="tl-meta"><b class="tl-title" title="${esc(g.title)}">${esc(g.title)}</b>
    <div class="tl-sub">${g.paper?`${esc(g.paper.who)} 등록`:'PDF 미공유'} · ${relT(g.last)}${mine?' · <span class="tl-mine">내 서재</span>':''}</div>
    <div class="tl-foot"><div class="tl-avs">${g.people.slice(0,5).map(n=>av(n,24)).join('')}${g.people.length>5?`<span class="tl-more">+${g.people.length-5}</span>`:''}</div><span class="tl-go">열어 보기 →</span></div></div></article>`}).join('')}</div>`}
function tlFeed(G,q){
 const gOf=new Map();for(const g of G){if(g.paper)gOf.set(g.paper.id,g);for(const f of g.files)gOf.set(f.id,g)}
 const E=TL.L.filter(x=>(!TL.who||x.who===TL.who)&&(!q||(x.name+' '+x.who+' '+(x.paper||'')).toLowerCase().includes(q))).sort((a,b)=>b.t-a.t);
 if(!E.length){$('teamList').innerHTML='<div class="tl-empty"><b>표시할 활동이 없습니다</b></div>';return}
 let last='',i=0;const out=[];
 for(const x of E){const k=dayKey(x.t);if(k!==last){out.push(`<div class="tl-day">${dayLabel(k)}</div>`);last=k}
  const g=gOf.get(x.id);out.push(`<div class="tl-ev" style="--i:${Math.min(i++,30)}" data-g="${esc(g?.id||'')}">${av(x.who,34)}<div class="tl-ev-b"><div>${x.kind==='paper'?`<b>${esc(x.who)}</b>님이 논문을 등록했습니다`:`<b>${esc(x.who)}</b>님이 리뷰 자료를 올렸습니다`}</div>
   <div class="tl-ev-c"><span class="fext e-${x.kind==='paper'?'pdf':esc(fExt(x.name).toLowerCase())}">${x.kind==='paper'?'PDF':esc(fExt(x.name))}</span><span class="tl-ev-n">${esc(x.kind==='paper'?(x.paper||x.name):x.name)}</span></div>
   ${x.kind!=='paper'&&x.paper?`<div class="tl-ev-p">${esc(x.paper)}</div>`:''}</div><time>${new Date(x.t).toLocaleTimeString('ko-KR',{hour:'2-digit',minute:'2-digit'})}</time></div>`)}
 $('teamList').innerHTML=`<div class="tl-feed">${out.join('')}</div>`}
function tlFileRow(f){const ext=fExt(f.name),view=/pdf|png|jpe?g/i.test(ext);return `<div class="tl-file"><span class="fext e-${esc(ext.toLowerCase())}">${esc(ext)}</span><div class="tl-file-b"><b title="${esc(f.name)}">${esc(f.name)}</b><span>${fSize(f.size)} · ${relT(f.t)}</span></div>${view?`<a class="ghost" href="/_shared/${esc(f.id)}" target="_blank" rel="noopener">열기</a>`:''}<a class="ghost" href="/_shared/${esc(f.id)}?dl=1" download="${esc(f.name)}">내려받기</a></div>`}
function openTlDrawer(id){
 const g=tlGroups(TL.L).find(x=>x.id===id);if(!g)return;TL.open=id;const [c1,c2]=COV[hsh(g.key||g.title)%COV.length];
 const inLib=(TL.lib||[]).find(r=>pkey(r.title)===g.key||(g.paper&&r.from===g.paper.id));
 const byWho=new Map();for(const f of g.files){if(!byWho.has(f.who))byWho.set(f.who,[]);byWho.get(f.who).push(f)}
 const d=$('tlDrawer');
 d.innerHTML=`<div class="tl-dh" style="--c1:${c1};--c2:${c2}"><button class="tl-dx" id="tlDx" aria-label="닫기">✕</button><span class="tl-cv-k">${g.paper?'PDF':'자료만'}</span><h3>${esc(g.title)}</h3>
   <div class="tl-dm">${g.paper?`${av(g.paper.who,22)} ${esc(g.paper.who)}님 등록 · ${new Date(g.paper.t).toLocaleDateString('ko-KR')} · ${fSize(g.paper.size)}`:'이 논문의 PDF는 아직 공유되지 않았습니다'}</div></div>
  <div class="tl-da">${g.paper?`<a class="ghost" href="/_shared/${esc(g.paper.id)}" target="_blank" rel="noopener">PDF 보기</a>`:''}
   ${inLib?`<button class="btn" data-tlopen="${esc(inLib.id)}">내 서재에서 열기</button>`:g.paper&&!g.paper.mine?`<button class="btn" data-tlimp="${esc(g.paper.id)}">내 논문으로 가져와 읽기</button>`:''}</div>
  <div class="tl-ds"><h4>리뷰 자료 <em>${g.files.length}</em></h4>
   ${g.files.length?[...byWho.entries()].map(([w,fs],i)=>`<div class="tl-who" style="--i:${i}"><div class="tl-who-h">${av(w,28)}<b>${esc(w)}</b><span>${fs.length}개</span></div>${fs.map(tlFileRow).join('')}</div>`).join('')
   :`<div class="tl-empty sm"><b>아직 리뷰 자료가 없습니다</b><span>이 논문을 열고 '리뷰 자료' 탭에 PPT·PDF를 올리면 여기에 모입니다.</span></div>`}</div>`;
 d.hidden=false;requestAnimationFrame(()=>d.classList.add('on'));$('teamOv').classList.add('dr');
 document.querySelectorAll('#teamList [data-g]').forEach(c=>c.classList.toggle('sel',c.dataset.g===id))}
function closeTlDrawer(now){const d=$('tlDrawer');if(!d)return;d.classList.remove('on');$('teamOv').classList.remove('dr');TL.open=null;document.querySelectorAll('#teamList .sel').forEach(c=>c.classList.remove('sel'));if(now)d.hidden=true;else setTimeout(()=>{if(!TL.open)d.hidden=true},280)}
function closeTeam(){closeTlDrawer(true);$('teamOv').hidden=true;document.body.classList.remove('tl-lock')}
if(TEAM.on){
 document.body.appendChild($('teamOv')); // 앱 레이아웃 밖(맨 위)에 띄움
 $('teamBtn').hidden=false;$('teamBtn').onclick=openTeam;$('teamX').onclick=closeTeam;
 $('teamQ').oninput=e=>{TL.q=e.target.value;tlDraw()};
 $('tlSort').onchange=e=>{TL.sort=e.target.value;ls.set('rv:tlSort',TL.sort);tlDraw()};
 $('tlView').onclick=e=>{const b=e.target.closest('[data-v]');if(!b)return;TL.view=b.dataset.v;ls.set('rv:tlView',TL.view);tlDraw()};
 $('tlPeople').onclick=e=>{const b=e.target.closest('[data-who]');if(!b)return;TL.who=b.dataset.who;tlDraw()};
 $('teamList').addEventListener('click',e=>{const c=e.target.closest('[data-g]');if(c&&c.dataset.g)openTlDrawer(c.dataset.g)});
 $('teamList').addEventListener('keydown',e=>{if(e.key==='Enter'){const c=e.target.closest('[data-g]');if(c)openTlDrawer(c.dataset.g)}});
 $('tlDrawer').addEventListener('click',async e=>{
  if(e.target.closest('#tlDx')){closeTlDrawer();return}
  const o=e.target.closest('[data-tlopen]');if(o){const rec=(TL.lib||[]).find(r=>r.id===o.dataset.tlopen);closeTeam();if(rec)openPaper(rec);return}
  const im=e.target.closest('[data-tlimp]');if(im){im.disabled=true;im.textContent='가져오는 중…';const x=TL.L.find(y=>y.id===im.dataset.tlimp);if(x){closeTeam();await importShared(x)}}});
 document.addEventListener('keydown',e=>{if(e.key!=='Escape'||$('teamOv').hidden)return;e.stopImmediatePropagation();if(TL.open)closeTlDrawer();else closeTeam()},true);
}
const F_ACCEPT='.pdf,.pptx,.ppt,.docx,.doc,.xlsx,.xls,.hwp,.hwpx,.txt,.md,.csv,.zip,.png,.jpg,.jpeg';
function filesHtml(){const F=D.files||[];
 return `<div class="fbox" id="fbox"><div class="fhead"><h4 style="margin:0">리뷰 자료 보관함 <span class="note">${F.length}개</span></h4><button class="ghost" id="fAdd">+ 파일 올리기</button><input type="file" id="fIn" multiple accept="${F_ACCEPT}" hidden></div>
 <p class="note" style="margin:4px 0 8px">이 논문 리뷰용으로 만든 PPT·PDF·문서를 올려 두면 논문별로 보관됩니다. 여기로 끌어다 놓아도 됩니다.</p>
 ${F.length?`<div class="flist">${F.map(f=>`<div class="fitem"><span class="fext e-${esc(fExt(f.name).toLowerCase())}">${esc(fExt(f.name))}</span><div class="fmain"><div class="fname" title="${esc(f.name)}">${esc(f.name)}</div><div class="note">${fSize(f.size)} · ${fDate(f.t)}${f.src==='export'?' · 앱에서 내보냄':''}${TEAM.on&&f.ref?.i?' · <b style="color:#c4442b">이 브라우저에만 저장됨 (서버에 올라가지 않아 팀에 공유할 수 없음 · 지우고 다시 올려 주세요)</b>':''}</div></div>${/pdf|png|jpe?g/i.test(fExt(f.name))&&f.ref?.a?`<button class="ghost" data-fopen="${esc(f.id)}">열기</button>`:''}<button class="ghost" data-fdl="${esc(f.id)}">내려받기</button>${f.ref?.a&&TEAM.on?`<button class="ghost fsh ${f.shared?'on':''}" data-fsh="${esc(f.id)}" title="${f.shared?'팀원이 볼 수 있습니다. 누르면 공유를 끕니다':'누르면 팀원도 볼 수 있게 공유합니다'}">${f.shared?'팀 공유 중':'팀 공유'}</button>`:''}<button class="ghost" data-fdel="${esc(f.id)}" title="삭제">✕</button></div>`).join('')}</div>`:''}
 ${TEAM.on?`<label class="note" style="display:inline-flex;gap:5px;align-items:center;margin-top:8px;cursor:pointer"><input type="checkbox" id="fShareDef" ${shareDef()?'checked':''}>새로 올리거나 내보내는 파일은 팀에 공유</label>
 <div id="teamHere" class="tmhere"></div>`:''}
 <div class="fup" id="fUp" hidden></div></div>`}
async function addFiles(list,src='upload'){
 const doc=D;if(!doc||!list?.length)return;const up=$('fUp');
 for(const f of list){
  if(f.size>64*1048576){toast(`${f.name}: 64 MB 이하만 올릴 수 있습니다`,4000);continue}
  if(up){up.hidden=false;up.innerHTML=`<span class="spin"></span>${esc(f.name)} 올리는 중…`}
  try{const ref=await BLOB.put(f);const it={id:'f'+uid8(),name:f.name||'파일',size:f.size,type:f.type||'',ref,t:Date.now(),src,pid:doc.id,paper:doc.ai?.title||doc.rec.title||'',paperBlob:doc.rec.src?.a||''};
   if(TEAM.on&&shareDef()&&ref?.a)try{await setShare(it,true);if(doc.rec.src?.a&&doc.rec.shared!==true&&doc.rec.shared!==false)await sharePaper(doc.rec,true).catch(()=>{})}catch(e){toast('팀 공유 실패: '+e.message,4000)}
   doc.files=[it,...(doc.files||[])];await KV.set(doc.id,'file',it.id,it);if(D===doc)stats()}
  catch(e){toast(`${f.name} 올리기 실패: ${errMsg(e)}`,5000)}
 }
 if(D===doc&&tab==='ppt')rPpt();
}
async function fileBlob(it){if(it.ref?.a){const r=await fetch('/_blob/'+it.ref.a+'?dl=1');if(!r.ok)throw new Error('파일을 불러오지 못했습니다');return r.blob()}return BLOB.get(it.ref)}
async function downloadFile(it){
 try{if(it.ref?.a){const a=document.createElement('a');a.href='/_blob/'+it.ref.a+'?dl=1';a.download=it.name;document.body.appendChild(a);a.click();a.remove();return}
  const b=await fileBlob(it);if(!b)throw new Error('파일이 없습니다');
  if(cap.downloads){await cap.downloads.save({filename:it.name,data:b});return}
  const a=document.createElement('a');a.href=URL.createObjectURL(b);a.download=it.name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),5000)}
 catch(e){if(e?.code!=='declined')toast('내려받기 실패: '+(e?.message||e),4000)}}
// 리뷰 자료 탭에서는 오른쪽 패널 어디에 끌어다 놓아도 올라가게
{const bd=$('body');const onTab=()=>tab==='ppt'&&D&&!D.rec.builtin;
 bd.addEventListener('dragover',e=>{if(!onTab())return;e.preventDefault();$('fbox')?.classList.add('over')});
 bd.addEventListener('dragleave',e=>{if(!onTab()||bd.contains(e.relatedTarget))return;$('fbox')?.classList.remove('over')});
 bd.addEventListener('drop',e=>{if(!onTab())return;e.preventDefault();$('fbox')?.classList.remove('over');const fs=[...(e.dataTransfer?.files||[])];if(fs.length)addFiles(fs)})}
function wireFiles(){const box=$('fbox');if(!box)return;
 $('fAdd').onclick=()=>$('fIn').click();$('fIn').onchange=e=>{addFiles([...e.target.files]);e.target.value=''};
 $('fShareDef')&&($('fShareDef').onchange=e=>ls.set('rv:shareDef',e.target.checked));loadTeamHere();
 box.onclick=async e=>{const t=e.target.closest('[data-fdl],[data-fdel],[data-fopen],[data-fsh]');if(!t)return;
  const id=t.dataset.fdl||t.dataset.fdel||t.dataset.fopen||t.dataset.fsh,it=(D.files||[]).find(f=>f.id===id);if(!it)return;
  if(t.dataset.fsh){t.disabled=true;try{await setShare(it,!it.shared);await KV.set(D.id,'file',it.id,it);toast(it.shared?'팀원도 볼 수 있게 공유했습니다':'공유를 껐습니다',2000)}catch(err){toast('공유 변경 실패: '+err.message,4000)}rPpt();return}
  if(t.dataset.fopen){window.open('/_blob/'+it.ref.a,'_blank','noopener');return}
  if(t.dataset.fdl){downloadFile(it);return}
  if(!(await FD.confirm({title:'리뷰 자료를 지울까요?',msg:`'${it.name}'`,sub:`${it.shared?'팀 공유도 함께 꺼집니다. ':''}지우면 되돌릴 수 없습니다.`,ok:'삭제',danger:true})))return;
  D.files=D.files.filter(f=>f.id!==id);await KV.del(D.id,'file',id);BLOB.del(it.ref);stats();rPpt()}}
function slideCard(s,i){
 const dk=deck();
 return `<div class="sl" data-si="${i}" ${dk.sel===i?'style="border-color:var(--acc)"':''}>
 <div class="pv" data-pv="${i}">${slidePreview(s,i)}</div>
 <div class="fld">
  <div class="dmeta"><select data-f="kind">${[['title','표지'],['info','논문 정보'],['bullets','글머리'],['figure','그림'],['split','글+그림']].map(([k,l])=>`<option value="${k}" ${s.kind===k?'selected':''}>${l}</option>`).join('')}</select><input data-f="title" value="${esc(s.title)}" placeholder="장표 제목"></div>
  ${s.kind==='title'||s.kind==='figure'?'':`<label>글머리 (들여쓰기 0칸 ❖ · 2칸 • · 4칸 ▪, **굵게**)</label><textarea data-f="bullets">${esc(bulletsToText(s.bullets))}</textarea>`}
  ${s.kind==='figure'||s.kind==='split'||s.kind==='info'?`<input data-f="caption" value="${esc(s.caption||'')}" placeholder="그림 설명(선택)">`:''}
  ${s.kind==='title'||s.kind==='split'||s.kind==='info'?'':`<input data-f="message" value="${esc(s.message||'')}" placeholder="핵심 메시지 박스(선택)">`}
  <label>발표 스크립트 (슬라이드 노트)</label><textarea data-f="notes" style="min-height:60px">${esc(s.notes||'')}</textarea>
 </div>
 ${s.why?`<div class="why">추천 이유: ${esc(s.why)}</div>`:''}${s.fig?`<div class="why">추천 그림: ${+s.fig.p}쪽 ${esc(s.fig.what||'')}</div>`:''}
 <div class="acts">${s.kind==='title'?'':`<button class="ghost" data-sa="cap">✂ 그림 캡처</button>${s.fig?`<button class="ghost" data-sa="auto">그림 자동</button><button class="ghost" data-sa="goto">${+s.fig.p}쪽 보기</button>`:''}${s.img?'<button class="ghost" data-sa="noimg">그림 빼기</button>':''}`}
 <button class="ghost" data-sa="refine">AI로 다듬기</button><button class="ghost" data-sa="up">↑</button><button class="ghost" data-sa="down">↓</button><button class="ghost" data-sa="dup">복제</button><button class="ghost" data-sa="del">삭제</button></div>
 </div>`;
}
function refreshPrev(i){const dk=deck();document.querySelectorAll('[data-pv]').forEach(e=>{const k=+e.dataset.pv;if(i==null||k===i||i===0)e.innerHTML=slidePreview(dk.slides[k],k)})}
$('body').addEventListener('input',e=>{
 const f=e.target.dataset.f;if(!f||tab!=='ppt')return;const card=e.target.closest('[data-si]');const i=+card.dataset.si,s=deck().slides[i];deck().sel=i;
 if(f==='bullets')s.bullets=textToBullets(e.target.value);else if(f==='kind'){s.kind=e.target.value;saveDeck();rPpt();return}else s[f]=e.target.value;
 saveDeck();card.querySelector('[data-pv]').innerHTML=slidePreview(s,i);
});
$('body').addEventListener('change',e=>{if(e.target.dataset.f==='kind'){}});
async function slideAction(i,a){
 const dk=deck(),s=dk.slides[i];dk.sel=i;
 if(a==='cap'){setCap(true,{idx:i});if(s.fig)go(+s.fig.p,true);toast('왼쪽 원문에서 넣을 그림 영역을 드래그하세요');return}
 if(a==='goto'){go(+s.fig.p,true);return}
 if(a==='auto'){deckBusy='fig';rPpt();await figFor(i);deckBusy='';rPpt();return}
 if(a==='noimg'){delete s.img;saveDeck();rPpt();return}
 if(a==='up'&&i>0){[dk.slides[i-1],dk.slides[i]]=[dk.slides[i],dk.slides[i-1]];dk.sel=i-1}
 if(a==='down'&&i<dk.slides.length-1){[dk.slides[i+1],dk.slides[i]]=[dk.slides[i],dk.slides[i+1]];dk.sel=i+1}
 if(a==='dup'){dk.slides.splice(i+1,0,JSON.parse(JSON.stringify(s)))}
 if(a==='del'){dk.slides.splice(i,1)}
 if(a==='refine'){const ins=await promptBox('이 장표를 어떻게 다듬을까요? (비워두면 알아서)');if(ins===null)return;
  try{toast('다듬는 중…',20000);const v=await askJ(paperBlock()+`팀 논문 리뷰 PPT의 장표 하나를 다듬어라. ${STYLE}\n현재 장표 JSON: ${JSON.stringify({kind:s.kind,title:s.title,bullets:s.bullets,message:s.message,caption:s.caption,notes:s.notes})}\n요청: ${ins||'더 명확하고 발표하기 좋게'}\nJSON만: {"title":"","bullets":[{"t":"","lvl":0}],"message":"","caption":"","notes":""}`);
   if(v){Object.assign(s,{title:v.title||s.title,bullets:v.bullets||s.bullets,message:v.message??s.message,caption:v.caption??s.caption,notes:v.notes||s.notes})}toast('다듬었습니다')}catch(e){toast(errMsg(e))}}
 saveDeck();rPpt();
}
function promptBox(label){return new Promise(res=>{const b=$('body');const d=document.createElement('div');d.className='hli';d.innerHTML=`<div class="fld"><label>${esc(label)}</label><textarea id="pbx" style="min-height:60px"></textarea></div><div class="acts"><button class="btn" id="pbOk">확인</button><button class="ghost" id="pbNo">취소</button></div>`;b.prepend(d);b.scrollTop=0;$('pbx').focus();$('pbOk').onclick=()=>{const v=$('pbx').value;d.remove();res(v)};$('pbNo').onclick=()=>{d.remove();res(null)}})}
const STYLE=`문체 규칙(팀 템플릿): 슬라이드 제목은 짧은 영어 섹션명(예: Introduction, 방법/모델 이름, Workflow, Dataset, Experiments, 성능 평가, Conclusion, Discussion). 글머리 lvl0(❖)은 짧은 명사구 소제목, lvl1(•)은 명사형으로 끝나는 짧은 한국어 문장(~함, ~음, 명사), lvl2(▪)는 세부·예시. 영어 기술 용어는 영어 그대로. 장표당 lvl0 2~4개, 전체 글자는 적게. 강조는 **굵게**. message는 장표의 결론 한 줄. notes는 실제로 읽을 발표 스크립트 2~4문장.`;
async function recommendDeck(){
 const dk=deck();if(dk.slides.length&&!confirmSoft('지금 장표를 새 추천으로 바꿉니다. 계속할까요?'))return;
 deckBusy='rec';rPpt();
 try{
  const memos=D.hls.filter(h=>h.note||h.text).slice(0,30).map(h=>`- (${h.p}쪽) ${h.text}${h.note?' / 메모: '+h.note:''}`).join('\n');
  const v=await askJ(paperBlock()+`${memos?`[사용자 하이라이트·메모 — 우선 반영]\n${memos}\n\n`:''}이 논문으로 팀 논문 리뷰 발표 PPT를 구성하라.
팀 템플릿 구조: 1) kind "title" 표지 2) kind "info" 제목 "Introduction": 논문 정보(+초록 그림, fig에 초록이 있는 쪽) 3) "Introduction": 배경·문제·연구 목표(bullets) 4~) 방법/프레임워크 구조 그림(figure) → 구성 요소별 세부 설명(bullets 또는 split) → 데이터·실험 설정 → 성능 평가(figure 또는 split, message로 결론) → Conclusion(기여·한계) → Discussion(비판적 검토, 우리 연구 적용 아이디어).
${STYLE}
사용자 요청: ${dk.req||'없음'}
JSON만: {"slides":[{"kind":"title|info|bullets|figure|split","title":"","bullets":[{"t":"","lvl":0}],"fig":{"p":쪽번호,"what":"넣을 그림·표(예: Fig. 3 framework overview)"} 또는 null,"caption":"","message":"","notes":"","why":"이 장표가 필요한 이유 한 줄"}],"extras":[{"t":"리뷰에 추가로 넣을 만한 내용(비판·질문거리·후속 연구 아이디어 등)","why":"넣으면 좋은 이유"}]} — slides 10~16장, extras 4~6개.`,{modelTier:'complex'});
  if(!v?.slides?.length)throw new Error('형식 오류');
  dk.slides=v.slides.map(s=>({kind:s.kind||'bullets',title:s.title||'',bullets:Array.isArray(s.bullets)?s.bullets.map(b=>typeof b==='string'?{t:b,lvl:0}:{t:b.t||'',lvl:b.lvl|0}):[],fig:s.fig&&+s.fig.p?{p:Math.min(D.n,Math.max(1,+s.fig.p)),what:s.fig.what||''}:null,caption:s.caption||'',message:s.message||'',notes:s.notes||'',why:s.why||''}));
  dk.extras=v.extras||[];dk.sel=0;saveDeck();
 }catch(e){toast(errMsg(e),4000)}
 deckBusy='';rPpt();
}
function confirmSoft(m){return window.__cs?true:(window.__cs=true,toast(m+' (한 번 더 누르면 진행)',3000),setTimeout(()=>window.__cs=false,3000),false)}
async function pageImage(p){ // 쪽 전체 이미지 Blob
 const g=$('pg'+p);if(!D.rec.builtin)await renderPage(p);
 let src=g.querySelector('canvas')||g.querySelector('img');if(src?.tagName==='IMG'&&!src.complete)await new Promise(r=>{src.onload=r;src.onerror=r;src.loading='eager'});
 const c=cropPage(g,0,0,1,1);return c?{c,blob:await new Promise(r=>c.toBlob(r,'image/jpeg',.85))}:null;
}
async function figFor(i){
 const s=deck().slides[i];if(!s.fig||!cap.imgOK)return toast(cap.imgOK?'추천 그림이 없습니다':'이 화면에서는 이미지를 보낼 수 없어 자동 그림을 쓸 수 없습니다. 캡처를 이용하세요.');
 try{const pi=await pageImage(s.fig.p);if(!pi)return;
  const box=await askJ(`첨부한 이미지는 논문의 ${s.fig.p}쪽 전체다. 이 쪽에서 "${s.fig.what||'핵심 그림'}"에 해당하는 그림·표 영역(캡션은 빼고, 축 라벨·범례는 포함)의 위치를 이미지 크기 대비 백분율로 알려줘. 해당 그림이 없으면 가장 관련 깊은 그림. JSON만: {"x":왼쪽%,"y":위%,"w":너비%,"h":높이%}`,{images:[pi.blob]});
  if(!box||!(box.w>3&&box.h>3))throw new Error('영역을 찾지 못함');
  const pad=.8,x=Math.max(0,box.x-pad)/100,y=Math.max(0,box.y-pad)/100,w=Math.min(1-x,(box.w+pad*2)/100),h=Math.min(1-y,(box.h+pad*2)/100);
  const c=cropPage($('pg'+s.fig.p),x,y,w,h);const b=await new Promise(r=>c.toBlob(r,'image/jpeg',.92));
  await setSlideImg(i,b,c.width,c.height);
 }catch(e){toast(`장표 ${i+1} 그림: `+(e.message||errMsg(e)))}
}
async function autoFigs(){deckBusy='fig';rPpt();const dk=deck();for(let i=0;i<dk.slides.length;i++){const s=dk.slides[i];if(s.fig&&!s.img&&s.kind!=='title'){await figFor(i);if(tab==='ppt')rPpt()}}deckBusy='';rPpt()}
async function setSlideImg(i,blob,w,h,url){
 const s=deck().slides[i];if(!s)return;const ref=await BLOB.put(blob);s.img={ref,w,h};imgCache[refKey(ref)]={url:url||URL.createObjectURL(blob),blob,w,h};
 if(s.kind==='bullets')s.kind=(s.bullets||[]).length?'split':'figure';saveDeck();
}
function addToDeck(text,page){
 const dk=deck();let i=dk.sel;if(i==null||!dk.slides[i]||dk.slides[i].kind==='title'){dk.slides.push({kind:'bullets',title:'',bullets:[]});i=dk.slides.length-1;dk.sel=i}
 dk.slides[i].bullets=(dk.slides[i].bullets||[]).concat({t:`${text.length>160?text.slice(0,157)+'…':text} (p.${page})`,lvl:1});saveDeck();toast(`장표 ${i+1}에 추가했습니다 (PPT 탭에서 다듬기)`);if(tab==='ppt')rPpt();
}
async function exportDeck(){
 const dk=deck();const dl=cap.downloads;if(!dl){toast('이 화면에서는 파일을 저장할 수 없습니다. Claude 앱에서 열어 주세요.',4000);return}
 deckBusy='exp';rPpt();
 try{
  const b64=(await (await fetch('base-pptx.b64.txt')).text()).trim();const bin=atob(b64);const base=new Uint8Array(bin.length);for(let k=0;k<bin.length;k++)base[k]=bin.charCodeAt(k);
  const slides=[];for(const s of dk.slides){const o={...s};if(s.img){const im=await imgOf(s);if(im){o.img={data:new Uint8Array(await im.blob.arrayBuffer()),ext:'jpeg',w:s.img.w,h:s.img.h}}else delete o.img}else delete o.img;slides.push(o)}
  const data=await window.buildPptx(window.JSZip,base,slides,metaOf());
  const name=(D.ai?.title||D.rec.title).replace(/[^\p{L}\p{N} _.-]/gu,'').slice(0,60).trim()||'paper';
  const fname=`${name} 논문리뷰.pptx`,pblob=new Blob([data],{type:'application/vnd.openxmlformats-officedocument.presentationml.presentation'});
  addFiles([new File([pblob],fname,{type:pblob.type})],'export').then(()=>toast('리뷰 자료 보관함에도 저장했습니다',2500)).catch(()=>{});
  await dl.save({filename:fname,data:pblob});toast('PPTX를 저장했습니다');
 }catch(e){toast(e?.code==='declined'?'저장을 취소했습니다':'내보내기 실패: '+(e?.message||e),4000)}
 deckBusy='';rPpt();
}

/* =============== events =============== */
function go(p,scroll){if(!D)return;cur=Math.max(1,Math.min(D.n,p));onPage();render();if(scroll&&(scroll!=='right'||linked())){window.snapReset&&snapReset();$('pg'+cur)?.scrollIntoView({block:'start'})}}
$('prev').onclick=()=>go(cur-1,'right');$('next').onclick=()=>go(cur+1,'right');
// 오른쪽 창과 PDF 쪽 연동: 기본은 따로(오른쪽은 왼쪽 쪽을 누를 때만 따라감), 체크하면 함께 넘김
function linked(){return ls.get('rv:link',false)}
// 왼쪽에서 화면을 가장 많이 차지한 쪽 = 보고 있는 쪽
function calcVp(){if(!D)return;const L=$('left'),wide=innerWidth>900,top=wide?L.getBoundingClientRect().top+(document.querySelector('.top')?.offsetHeight||0):0,bot=wide?L.getBoundingClientRect().bottom:innerHeight;
 let best=0,bp=vp;for(const g of L.querySelectorAll('.pg')){const r=g.getBoundingClientRect();if(r.bottom<top||r.top>bot)continue;const h=Math.min(r.bottom,bot)-Math.max(r.top,top);if(h>best){best=h;bp=+g.dataset.p}}
 if(bp!==vp){vp=bp;onPage();if(linked()&&vp!==cur){cur=vp;render()}else syncBar()}}
{let rq=0;const f=()=>{if(!rq)rq=requestAnimationFrame(()=>{rq=0;calcVp()})};$('left').addEventListener('scroll',f,{passive:true});addEventListener('scroll',f,{passive:true})}
function syncBar(){const b=$('vpGo');if(!b||!D)return;const show=!linked()&&vp!==cur;b.hidden=!show;if(show)b.textContent=`PDF ${vp}쪽으로 ↩`}
$('linkChk').checked=linked();$('linkChk').onchange=e=>{ls.set('rv:link',e.target.checked);if(e.target.checked&&D&&cur!==vp){cur=vp;onPage();render()}syncBar()};
$('vpGo').onclick=()=>{if(D){cur=vp;onPage();render()}};
// 번역·해설 속 '그림 N / 표 N'을 누르면 왼쪽 PDF만 그 쪽으로 (오른쪽 글은 그대로)
function figPage(kind,n){
 const isT=/표|table/i.test(kind);
 const fs=D.ai?.figs||[];for(const f of fs){const lab=String(f[0]||'');if((isT?/표|table/i:/그림|fig/i).test(lab)&&new RegExp('(^|\\D)'+n+'(\\D|$)').test(lab)&&+f[1])return +f[1]}
 const re=isT?new RegExp('^\\s*Table\\s*'+n+'\\b','i'):new RegExp('^\\s*Fig(ure|\\.)?\\s*'+n+'\\b','i');
 for(let p=1;p<=D.n;p++)if((D.lines[p-1]||[]).some(l=>re.test(l[4])))return p;
 return null}
function linkFigs(html){return html.replace(/>([^<]+)</g,(m,t)=>'>'+t.replace(/(그림|표|Fig\.?|Figure|Table)\s*(\d+)/g,(x,k,n)=>`<a class="figref" data-fk="${/표|table/i.test(k)?'t':'f'}" data-fn="${n}" title="왼쪽 PDF에서 이 ${/표|table/i.test(k)?'표':'그림'} 보기">${x}</a>`)+'<')}
$('body').addEventListener('click',e=>{const a=e.target.closest('.figref');if(!a||!D)return;e.preventDefault();
 const p=figPage(a.dataset.fk==='t'?'표':'그림',a.dataset.fn);if(!p){toast(`${a.textContent}이 있는 쪽을 찾지 못했습니다`);return}
 const g=$('pg'+p);if(!g)return;window.snapReset&&snapReset();g.scrollIntoView({block:'start',behavior:'smooth'});g.classList.remove('flash');void g.offsetWidth;g.classList.add('flash');
 if(p!==cur)toast(`${p}쪽의 ${a.textContent}을 왼쪽에 띄웠습니다`,1800)});
$('jump').onchange=e=>{if(e.target.value)go(+e.target.value,true);e.target.value=''};
$('tabs').onclick=e=>{const b=e.target.closest('button');if(b){tab=b.dataset.t;ls.set('rv:tab',tab);if(D){D.rec.tab=tab;clearTimeout(saveT);saveT=setTimeout(()=>KV.saveRec(D.rec),1500)}render()}};

if(!ls.get('rv:autohl',true)){$('app').classList.add('noauto');$('autoHl').setAttribute('aria-pressed','false')}
$('autoHl').onclick=e=>{const on=$('app').classList.toggle('noauto');e.currentTarget.setAttribute('aria-pressed',!on);ls.set('rv:autohl',!on)};
$('body').addEventListener('click',e=>{
 if(!D)return;
 const a=e.target.closest('[data-ask]');if(a){askQ(a.dataset.ask);return}
 const g=e.target.closest('[data-go]');if(g){go(+g.dataset.go,true);return}
 const cp=e.target.closest('[data-copy]');if(cp){copy(cp.dataset.copy==='bib'?$('body').dataset.bib:$('body').dataset.apa,cp);return}
 const d=e.target.closest('[data-del]');if(d){const h=D.hls.find(x=>x.id===d.dataset.del);delHl(d.dataset.del);if(h)paintHl(h.p);render();return}
 const ah=e.target.closest('[data-askhl]');if(ah){const h=D.hls.find(x=>x.id===ah.dataset.askhl);if(h){go(h.p);askQ(`${h.p}쪽에서 하이라이트한 부분을 설명해줘:\n"${h.text}"${h.note?`\n내 메모: ${h.note}`:''}`)}return}
 const tp=e.target.closest('[data-toppt]');if(tp){const h=D.hls.find(x=>x.id===tp.dataset.toppt);if(h)addToDeck(h.note?`${h.note} — "${h.text}"`:h.text,h.p);return}
 const sa=e.target.closest('[data-sa]');if(sa){slideAction(+sa.closest('[data-si]').dataset.si,sa.dataset.sa);return}
 const sl=e.target.closest('[data-si]');if(sl&&tab==='ppt'){const dk=deck();if(dk.sel!==+sl.dataset.si){dk.sel=+sl.dataset.si;document.querySelectorAll('.sl').forEach(x=>x.style.borderColor=+x.dataset.si===dk.sel?'var(--acc)':'')}}
 const xa=e.target.closest('[data-xadd]');if(xa){const dk=deck(),x=dk.extras[+xa.dataset.xadd];dk.slides.push({kind:'bullets',title:'Discussion',bullets:[{t:x.t,lvl:1}],notes:x.why||''});dk.sel=dk.slides.length-1;saveDeck();rPpt();return}
 const xc=e.target.closest('[data-xcur]');if(xc){const dk=deck(),x=dk.extras[+xc.dataset.xcur];addToDeck(x.t,cur);return}
 const rb=e.target.closest('[data-ref]');if(rb){const i=+rb.dataset.ref,r=D.ai.refs[i];refOut[i]='찾는 중…';refFocus=i;rRef();
  const pr=rb.dataset.m==='why'?`참고문헌 "${r}" 이 이 논문 본문 어디(쪽)에서 어떤 맥락으로 인용됐는지 찾고, 왜 인용했는지와 이 논문과의 관계를 짧게 설명해줘.`:`참고문헌 "${r}" 의 내용을 찾아 핵심(문제·방법·결과)을 3~5줄로 요약하고 이 논문과의 관련성을 한 줄로. 링크가 있으면 함께.`;
  stream(pr,{web:rb.dataset.m==='web'},t=>{refOut[i]=t;const o=document.querySelector(`#ref${i} .out`);if(o)o.innerHTML=md(t);else if(tab==='ref')rRef()});return}
});
{let pt={};$('body').addEventListener('input',e=>{const n=e.target.closest('[data-pnote]');if(!n||!D)return;const it=(D.notes||[]).find(x=>x.id===n.dataset.pnote);if(!it)return;it.text=n.value;clearTimeout(pt[it.id]);const doc=D;pt[it.id]=setTimeout(()=>{KV.set(doc.id,'note',it.id,it);if(D===doc)stats()},500)});
 $('body').addEventListener('click',async e=>{const d=e.target.closest('[data-pdel]');if(!d||!D)return;const id=d.dataset.pdel;D.notes=(D.notes||[]).filter(x=>x.id!==id);await KV.del(D.id,'note',id);stats();rMemo()})}
$('body').addEventListener('change',e=>{const n=e.target.closest('[data-note]');if(n&&D){const h=D.hls.find(x=>x.id===n.dataset.note);if(h){h.note=n.value;saveHl(h)}}});
$('pages').onclick=e=>{if(capOn||!D)return;if(getSelection()?.isCollapsed===false)return;const g=e.target.closest('.pg');if(g)go(+g.dataset.p)};
document.addEventListener('keydown',e=>{if(e.key==='Escape'){if(capOn){setCap(false);drag?.box.remove();drag=null}hidePop();$('sres').classList.remove('show');$('lib').classList.remove('show')}if(/TEXTAREA|INPUT|SELECT/.test(e.target.tagName))return;if(e.key==='ArrowRight')go(cur+1,'both');if(e.key==='ArrowLeft')go(cur-1,'both')});
$('ask').onsubmit=e=>{e.preventDefault();const v=$('q').value;$('q').value='';$('q').style.height='auto';askQ(v)};
$('q').addEventListener('keydown',e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.isComposing){e.preventDefault();$('ask').requestSubmit()}});
$('q').addEventListener('input',e=>{e.target.style.height='auto';e.target.style.height=Math.min(160,e.target.scrollHeight)+'px'});
function setPH(){const L=$('left'),t=document.querySelector('.top');const avail=(innerWidth>900?L.clientHeight:innerHeight*0.48-56)-t.offsetHeight-22;L.style.setProperty('--ph',Math.max(300,avail)+'px');L.style.setProperty('--th',(t.offsetHeight+(innerWidth>900?6:62))+'px')}
let fit=ls.get('rv:fit',true);const applyFit=()=>{$('left').classList.toggle('fit',fit);$('fitBtn').setAttribute('aria-pressed',fit);$('fitBtn').textContent=fit?'쪽 맞춤':'폭 맞춤'};applyFit();setPH();
/* 페이지 맞춤 스크롤: 조금만 굴려도 다음/이전 쪽 전체가 딱 맞게 보이도록 */
(()=>{const L=$('left');let base=null,busyS=false,down=false,t=null;
 // 넓은 화면은 왼쪽 패널이, 좁은 화면(900px 이하, 화면 배율이 크면 노트북도 해당)은 창 전체가 스크롤됨
 const wide=()=>getComputedStyle(L).overflowY==='auto'||getComputedStyle(L).overflowY==='scroll';
 const SC=()=>wide()?L:(document.scrollingElement||document.documentElement);
 const vTop=()=>wide()?L.getBoundingClientRect().top:0;
 const tops=()=>{const sc=SC(),base0=sc.scrollTop-vTop();return [...L.querySelectorAll('.pg')].map(g=>g.getBoundingClientRect().top+base0-(parseFloat(getComputedStyle(g).scrollMarginTop)||0))};
 const go2=y=>{busyS=true;base=y;(wide()?L:window).scrollTo({top:y,behavior:'smooth'});setTimeout(()=>{busyS=false},450)};
 const settle=()=>{if(busyS||down||capOn||!D||!ls.get('rv:snap',true))return;
  const sc=SC(),y=sc.scrollTop,vh=wide()?L.clientHeight:innerHeight,T=tops();if(!T.length)return;
  if(sc.scrollHeight-vh-y<2&&!fit)return; // 맨 아래
  const near=T.reduce((a,b)=>Math.abs(b-y)<Math.abs(a-y)?b:a);
  let fresh=false;if(base==null){base=near;fresh=true}
  const d=y-base;
  if(fit){ // 쪽 맞춤: 한 쪽씩 넘김
   let tg;
   if(Math.abs(d)<vh*(fresh?0.08:0.04)||Math.abs(d)>vh*0.95)tg=Math.max(0,near);
   else if(d>0)tg=T.find(v=>v>base+2)??near;
   else tg=[...T].reverse().find(v=>v<base-2)??near;
   tg=Math.max(0,tg);if(Math.abs(tg-y)>1)go2(tg);else base=tg;
  }else{ // 폭 맞춤: 쪽 경계 근처에서만 맞춰 줌
   const b=T.find(v=>Math.abs(v-y)<vh*0.18);
   if(b!=null&&Math.abs(b-y)>1)go2(b);else base=y;
  }};
 L.addEventListener('pointerdown',()=>{down=true},true);addEventListener('pointerup',()=>{if(down){down=false;clearTimeout(t);t=setTimeout(settle,150)}},true);
 const SE='onscrollend' in window;
 const kick=()=>{clearTimeout(t);t=setTimeout(settle,SE?60:180)};
 for(const el of [L,window]){if(SE)el.addEventListener('scrollend',kick);else el.addEventListener('scroll',kick,{passive:true})}
 window.snapReset=()=>{base=null;setTimeout(()=>{if(base==null&&!busyS){const T=tops(),y=SC().scrollTop;if(T.length)base=Math.max(0,T.reduce((a,b)=>Math.abs(b-y)<Math.abs(a-y)?b:a))}},700)};
})();
$('fitBtn').onclick=()=>{fit=!fit;ls.set('rv:fit',fit);applyFit();if(D?.pdf)setTimeout(()=>document.querySelectorAll('.pg').forEach(g=>{const r=g.getBoundingClientRect();if(r.bottom>-300&&r.top<innerHeight+300)renderPage(+g.dataset.p)}),50);const keep=vp;requestAnimationFrame(()=>{window.snapReset&&snapReset();$('pg'+keep)?.scrollIntoView({block:'start'})})};
addEventListener('resize',setPH);
new ResizeObserver(()=>{setPH();if(!D)return;D.built={};if(D.pdf)document.querySelectorAll('.pg').forEach(g=>{const r=g.getBoundingClientRect();if(r.bottom>-300&&r.top<innerHeight+300)renderPage(+g.dataset.p)});document.querySelectorAll('.pg').forEach(g=>{const r=g.getBoundingClientRect();if(r.bottom>-500&&r.top<innerHeight+500)buildText(+g.dataset.p)})}).observe($('pages'));
new ResizeObserver(setPH).observe(document.querySelector('.top'));

function toastTour(){const t=$('toast');t.innerHTML='처음이신가요? <button class="ghost" id="tt" style="color:#fff;border-color:#fff6;margin-left:8px;min-height:32px">기능 설명 보기</button>';t.classList.add('show');$('tt').onclick=()=>{t.classList.remove('show');startTour()};clearTimeout(toast.t);toast.t=setTimeout(()=>t.classList.remove('show'),9000)}
/* =============== guided tour =============== */
const TOUR=[
 {sel:'.brand',t:'FDAE 논문 리더',d:'논문을 읽고, 번역·해설을 보고, 질문하고, 리뷰 자료 보관까지 한곳에서 하는 앱입니다. 화살표 키나 아래 버튼으로 넘겨 보세요.'},
 {sel:'#addBtn',t:'PDF 추가',d:'여기서 논문 PDF를 올립니다(최대 32 MB). 화면에 파일을 끌어다 놓아도 됩니다. 올리면 요약·핵심 문장을 분석하고 모든 쪽을 미리 번역합니다.'},
 {sel:'#libBtn',t:'내 논문 · 리뷰 보관함',d:'올린 논문이 모두 모여 있습니다. 읽은 쪽, 하이라이트·메모·질문 개수를 보고, 논문을 열지 않고도 기록을 펼쳐 보거나 리뷰 노트를 복사할 수 있습니다.'},
 {sel:'.paper',t:'지금 읽는 논문',d:'제목과 읽은 쪽 수입니다. 제목에 마우스를 올리면 저자·학술지·DOI가 보이고, 아래 막대가 읽은 비율입니다.'},
 {sel:'#jump',t:'목차 · 그림 · 표로 이동',d:'절 제목이나 그림·표를 고르면 그 쪽으로 바로 갑니다.'},
 {sel:'#find',t:'검색',d:'원문과 번역·해설을 한꺼번에 찾습니다. 원문에서 찾은 곳은 노랗게 표시됩니다.'},
 {sel:'#fitBtn',t:'쪽 맞춤 / 폭 맞춤',d:'쪽 맞춤은 한 쪽 전체가 화면에 들어오게, 폭 맞춤은 글씨를 크게 보여 줍니다.'},
 {sel:'#zoomBtn',t:'확대',d:'누른 뒤 그림·표 영역을 드래그하면 그 부분만 고해상도로 크게 띄웁니다. 휠로 더 확대하고 드래그로 옮기며, 바로 질문에 넣거나 이미지로 저장할 수 있습니다.'},
 {sel:'#capBtn',t:'캡처',d:'누른 뒤 원문에서 그림·표·수식 영역을 드래그하면 잘라서 질문창에 붙입니다. Claude가 그 이미지를 직접 보고 설명합니다.'},
 {sel:'#autoHl',t:'★ 핵심 문장',d:'문제·방법·결과·새로움·한계 문장을 색으로 표시합니다. 왼쪽 가장자리 색 막대에 마우스를 올리면 한 줄 메모가 보입니다. 다시 누르면 숨깁니다.'},
 {sel:'.pg.on',t:'원문 · 드래그 메뉴',d:'원문 글자를 드래그하면 메뉴가 뜹니다: 설명, 번역, 질문에 넣기, 메모, 색 하이라이트.',pad:4},
 {sel:'.bar',t:'쪽 이동',d:'지금 보는 쪽과 제목입니다. ‹ › 버튼이나 키보드 ← →로 넘깁니다. 오른쪽 패널은 왼쪽에서 보는 쪽을 따라 바뀝니다.'},
 {sel:'#tabs [data-t=sum]',tab:'sum',t:'요약',d:'한눈에 보는 요약, 핵심 수치, 문제·방법·결과·한계, 핵심 문장 목록, 관련·후속 연구 찾기, BibTeX·APA 복사가 있습니다.'},
 {sel:'#tabs [data-t=tr]',tab:'tr',t:'번역',d:'쪽마다 한국어 번역입니다. 논문을 올리면 모든 쪽이 미리 번역되어 바로 보입니다. 아직 만들어지지 않은 쪽은 그 자리에서 바로 만듭니다.'},
 {sel:'#tabs [data-t=ex]',tab:'ex',t:'해설',d:'쪽마다 핵심 요지, 어려운 개념, 수치 검산, 비판적으로 볼 점을 정리해 줍니다.'},
 {sel:'#tabs [data-t=memo]',tab:'memo',t:'메모',d:'내가 남긴 하이라이트와 메모가 쪽 순서로 모입니다. 메모를 고치거나, 그 부분을 질문할 수 있습니다.'},
 {sel:'#tabs [data-t=qa]',tab:'qa',t:'질문',d:'논문에 대해 무엇이든 물어보세요. 질문할 때마다 논문 전체와 지금 보는 쪽을 함께 보내 답합니다. 대화는 논문별로 저장됩니다.'},
 {sel:'#tabs [data-t=ppt]',tab:'ppt',t:'리뷰 자료',d:'이 논문 리뷰용으로 만든 PPT·PDF·문서를 올려 두는 보관함입니다. \'팀 공유\'를 켜면 팀원들도 볼 수 있고, 위쪽 \'팀 자료\'에서 팀원들이 올린 자료를 모아 봅니다.'},
 {sel:'#tourBtn',t:'다시 보기',d:'이 설명은 언제든 \'사용법\' 버튼으로 다시 볼 수 있습니다.'}
];
const TOUR_EX={".brand": "<span class=\"lab\">이런 흐름으로 씁니다</span>PDF 올리기 → 번역·해설 보며 읽기 → 드래그·캡처로 질문 → 메모 → 리뷰 자료 보관", "#addBtn": "<span class=\"lab\">예시</span><div class=\"row2\"><span class=\"chip\">📄 paper.pdf</span>→<span><span class=\"spin\"></span>분석 중…</span></div><div class=\"arrow\">↓ 1분 안팎</div>요약 · 핵심 문장 12개 · 용어 20개 · 참고문헌 56개가 자동으로 채워짐", "#libBtn": "<span class=\"lab\">보관함 카드 예시</span><b>Machine learning-enabled anomaly detection…</b><div style=\"color:var(--mute)\">15쪽 중 9쪽 읽음 · 9쪽에서 멈춤</div><span class=\"chip\">하이라이트 <b>6</b></span><span class=\"chip\">메모 <b>3</b></span><span class=\"chip\">질문 <b>5</b></span><span class=\"chip\">리뷰 자료 <b>2</b></span><div style=\"margin-top:6px;color:var(--mute)\">→ '기록 펼쳐보기'로 열지 않고 메모·질문 확인</div>", ".paper": "<span class=\"lab\">예시</span>제목에 마우스 올리기 → <i>Cannizzaro et al. · J. Intell. Manuf. 2025 · doi:…</i> 표시", "#jump": "<span class=\"lab\">예시</span>목차·그림·표로 이동 ▾<br>　방법론 — 8쪽<br>　<b>그림 3 프레임워크 구조 — 10쪽</b> ← 선택하면 바로 이동<br>　표 6 성능 지표 — 12쪽", "#find": "<span class=\"lab\">예시: \"autoencoder\" 검색</span>원문 9곳 일치 · 노란 표시<br>2쪽 · 원문 — …a generative deep learning model (typically, an <b style=\"color:var(--acc)\">autoencoder</b>)…<br>8쪽 · 번역·해설 — …<b style=\"color:var(--acc)\">오토인코더</b>는 인코더-디코더 구조…", "#fitBtn": "<span class=\"lab\">예시</span><b>쪽 맞춤</b>: 한 쪽 전체가 한 화면에 · <b>폭 맞춤</b>: 글씨 크게, 스크롤하며 읽기", "#capBtn": "<span class=\"lab\">사용 예시</span><div class=\"mpage\"><div class=\"ln\"></div><div class=\"ln\" style=\"width:60%\"></div><div class=\"fig\"></div><div class=\"cbox\"></div></div><div class=\"arrow\">↓ 그림 영역을 드래그</div><div class=\"row2\"><span class=\"thumb\"></span><span>질문창에 자동 첨부 → <i>\"이 그림의 (f)~(g) 단계가 뭘 뜻해?\"</i></span></div>", "#autoHl": "<span class=\"lab\">예시</span><div class=\"en\"><span style=\"background:#e5484d38\">상용 장비는 변수별 독립 임계값만 쓴다</span> … <span style=\"background:#0090ff38\">재구성 오차를 이상 점수로 사용</span> … <span style=\"background:#30a46c38\">F1 90%, 평균 6시간 먼저 예측</span></div><div style=\"margin-top:6px\"><span class=\"dot\" style=\"background:var(--c-problem)\"></span>문제 <span class=\"dot\" style=\"background:var(--c-method)\"></span>방법 <span class=\"dot\" style=\"background:var(--c-result)\"></span>결과 <span class=\"dot\" style=\"background:var(--c-novelty)\"></span>새로움 <span class=\"dot\" style=\"background:var(--c-limit)\"></span>한계</div>", ".pg.on": "<span class=\"lab\">원문을 드래그하면</span><div class=\"en\">…we put into effect the so-called <span class=\"sel\">reconstruction-based anomaly detection</span>, where a generative…</div><div class=\"mpop\"><span class=\"on\">설명</span><span>번역</span><span>질문에 넣기</span><span>메모</span><i style=\"background:#ffd400\"></i><i style=\"background:#4cd964\"></i><i style=\"background:#5ac8fa\"></i><i style=\"background:#ff6fb5\"></i></div><div class=\"arrow\">↓ '설명'을 누르면 질문 탭에 답이 옴</div><div class=\"bub a\">재구성 기반 이상탐지는 정상 데이터만으로 입력을 복원하도록 학습한 뒤, 복원 오차가 큰 구간을 이상으로 보는 방식입니다 (9쪽)…</div>", ".bar": "<span class=\"lab\">예시</span><b>2 / 15</b> 서론 (계속) 　<kbd>‹</kbd> <kbd>›</kbd> 또는 키보드 <kbd>←</kbd> <kbd>→</kbd>", "#tabs [data-t=sum]": "<span class=\"lab\">예시</span><div class=\"bub a\" style=\"max-width:100%\"><b>한눈에 보기</b> — 장비 로그 16개 변수로 LSTM 오토인코더를 학습해… F1 약 90%, 평균 6시간 먼저 실패 예측</div><span class=\"chip\">F1 <b>91%</b></span><span class=\"chip\">평균 선행 <b>6.0 h</b></span><span class=\"chip\">작업 수 <b>80</b></span>", "#tabs [data-t=tr]": "<span class=\"lab\">예시</span><div class=\"en\" style=\"font-family:inherit\">전자빔 분말 베드 융합(PBF-EB) 적층제조는 많은 장점과 함께 산업계 도입이 늘고 있지만, 현재 시스템은 여전히 불안정하며…</div>", "#tabs [data-t=ex]": "<span class=\"lab\">예시</span><div style=\"border-left:3px solid var(--acc);padding-left:8px\"><b>주의</b>: 테스트셋은 실패 6 / 성공 6 = 12개 작업뿐이라 'F1 90%'의 신뢰구간은 넓다.</div>", "#tabs [data-t=gl]": "<span class=\"lab\">예시</span><b>δ (델타)</b> — 작업 단위 실패 판정 임계값. 이상 윈도 누적 개수, 본 논문은 10.", "#tabs [data-t=ref]": "<span class=\"lab\">예시</span>Li, G., & Jung, J. J. (2023). Deep learning for anomaly detection…<br><span class=\"chip\">이 논문에서 왜 인용?</span><span class=\"chip\">웹에서 찾아 요약</span><span class=\"chip\">Scholar</span><div class=\"bub a\" style=\"max-width:100%;margin-top:6px\">9쪽 방법론에서 재구성 기반 탐지의 근거로 인용…</div>", "#tabs [data-t=memo]": "<span class=\"lab\">예시</span><div style=\"border-left:4px solid #ffd400;padding-left:8px\">\"δ = 10 is the value providing the best trade-off…\"</div><div style=\"margin-top:4px\">✎ 누적 카운트에 감쇠가 없음 → 긴 작업일수록 불리? 질문하기</div>", "#tabs [data-t=qa]": "<span class=\"lab\">예시</span><div class=\"bub u\">δ 누적 카운트 방식의 약점은?</div><div class=\"bub a\">카운트가 리셋·감쇠되지 않아 작업이 길수록 우연한 3σ 초과가 쌓여… (10쪽)</div>", "#tabs [data-t=ppt]": "<span class=\"lab\">예시: 보관함</span><div class=\"row2\"><span class=\"chip\">PPTX 논문리뷰_조승근.pptx · 팀 공유 중</span><span class=\"chip\">PDF 발표노트.pdf</span></div><div style=\"margin-top:6px\">+ 파일 올리기 · 끌어다 놓기 · 내려받기 · 팀 공유 켜기/끄기</div>", "#tourBtn": "<span class=\"lab\">팁</span>위쪽 \'팀 자료\'에서 팀원들이 공유한 리뷰 PPT를 논문별로 볼 수 있습니다."};
let tourI=-1,tourPrevTab=null;
async function startTour(){
 if(!D){await openPaper({...ls.get('rv:bi',builtinRec()),explicit:true});await sleep(400)}
 $('lib').classList.remove('show');hidePop();$('toast').classList.remove('show');tourPrevTab=tab;tourI=0;
 if(!$('tourHl')){document.body.insertAdjacentHTML('beforeend','<div class="tour-block" id="tourBlock"><i></i><i></i><i></i><i></i></div><div class="tour-hl" id="tourHl"></div><div class="tour-card" id="tourCard" role="dialog" aria-live="polite"></div>')}
 showStep();
}
function visible(el){if(!el)return false;const r=el.getBoundingClientRect();return r.width>0&&r.height>0&&getComputedStyle(el).visibility!=='hidden'}
function showStep(dir=1){
 while(tourI>=0&&tourI<TOUR.length){const s=TOUR[tourI];if(s.tab&&tab!==s.tab){tab=s.tab;render()}const el=document.querySelector(s.sel);if(visible(el))break;tourI+=dir}
 if(tourI<0)tourI=0;if(tourI>=TOUR.length){endTour();return}
 const s=TOUR[tourI],el=document.querySelector(s.sel);
 if(el.closest('.left')&&!el.closest('.top'))el.scrollIntoView({block:'center'});
 requestAnimationFrame(()=>{
  const r=el.getBoundingClientRect(),pad=s.pad??6,hl=$('tourHl');
  const top=Math.max(4,r.top-pad),left=Math.max(4,r.left-pad),bottom=Math.min(innerHeight-4,r.bottom+pad),right=Math.min(innerWidth-4,r.right+pad);
  Object.assign(hl.style,{top:top+'px',left:left+'px',width:(right-left)+'px',height:(bottom-top)+'px'});
  const [q1,q2,q3,q4]=$('tourBlock').children;Object.assign(q1.style,{left:0,top:0,width:'100%',height:top+'px'});Object.assign(q2.style,{left:0,top:bottom+'px',width:'100%',bottom:0,height:'auto'});Object.assign(q3.style,{left:0,top:top+'px',width:left+'px',height:(bottom-top)+'px'});Object.assign(q4.style,{left:right+'px',top:top+'px',right:0,width:'auto',height:(bottom-top)+'px'});
  const c=$('tourCard');
  c.innerHTML=`<div class="tour-dots">${TOUR.map((_,i)=>`<i class="${i<=tourI?'on':''}"></i>`).join('')}</div><div class="st">${tourI+1} / ${TOUR.length}</div><h4>${esc(s.t)}</h4><p>${esc(s.d)}</p>${TOUR_EX[s.sel]?`<div class="tx">${TOUR_EX[s.sel]}</div>`:''}<div class="tn"><button class="ghost" id="tSkip">닫기</button><span class="sp"></span>${tourI>0?'<button class="ghost" id="tPrev">이전</button>':''}<button class="btn" id="tNext">${tourI===TOUR.length-1?'시작하기':'다음'}</button></div>`;
  const cw=c.offsetWidth,ch=c.offsetHeight;let cy=bottom+12;if(cy+ch>innerHeight-8)cy=top-ch-12;if(cy<8)cy=Math.min(innerHeight-ch-8,Math.max(8,(innerHeight-ch)/2));
  let cx=Math.min(innerWidth-cw-12,Math.max(12,left+(right-left)/2-cw/2));
  if(bottom-top>innerHeight*.6){cy=Math.max(8,(innerHeight-ch)/2);cx=right+12+cw<innerWidth?right+12:Math.max(12,left-cw-12);if(cx+cw>innerWidth||cx<0)cx=Math.max(12,(innerWidth-cw)/2)}
  c.style.top=cy+'px';c.style.left=cx+'px';
  $('tNext').onclick=()=>{tourI++;showStep(1)};$('tSkip').onclick=endTour;$('tPrev')&&($('tPrev').onclick=()=>{tourI--;showStep(-1)});$('tNext').focus();
 });
}
function endTour(){tourI=-1;['tourHl','tourCard','tourBlock'].forEach(i=>$(i)?.remove());ls.set('rv:toured',1);if(tourPrevTab&&tab!==tourPrevTab){tab=tourPrevTab;render()}}
$('tourBtn').onclick=startTour;
document.addEventListener('keydown',e=>{if(tourI<0)return;if(e.key==='Escape'){endTour();e.stopImmediatePropagation()}else if(e.key==='ArrowRight'||e.key==='Enter'){e.preventDefault();e.stopImmediatePropagation();tourI++;showStep(1)}else if(e.key==='ArrowLeft'){e.preventDefault();e.stopImmediatePropagation();if(tourI>0){tourI--;showStep(-1)}}},true);
addEventListener('resize',()=>{if(tourI>=0)showStep()});

/* 예전(계정 구분 없던) 브라우저 기록: 소유자 것으로 옮기고, 다른 계정에는 절대 보이지 않게 지운다 */
function migrateLegacy(){
 try{const keys=[];for(let i=0;i<localStorage.length;i++){const k=localStorage.key(i);if(k.startsWith('rv:')&&!LS_GLOBAL.has(k))keys.push(k)}
  if(!keys.length)return;
  if(cap.owner){for(const k of keys){const nk=lsk(k);if(localStorage.getItem(nk)==null)localStorage.setItem(nk,localStorage.getItem(k));localStorage.removeItem(k)}}
 }catch(e){}
}
/* =============== boot =============== */
(async()=>{
 if(window.__prReady)await window.__prReady;
 const use=n=>window.claude?.use?.(n)??Promise.resolve(null);
 use('sample').then(async s=>{cap.sample=s;if(s){try{const l=await s.limits();cap.imgOK=!!l.images;cap.webOK=!!l.webSearch}catch(e){}}else{$('send').disabled=true;$('q').placeholder='이 화면에서는 질문 기능을 쓸 수 없습니다'}if(D&&(tab==='sum'||tab==='ref'||tab==='ppt'))render()});
 use('downloads').then(d=>cap.downloads=d);
 use('desktop').then(d=>{cap.desktop=d;installBtn()});
 use('assets').then(a=>cap.assets=a);
 let uid=null;
 try{const [db,u]=await Promise.all([withTimeout(use('db'),15000).catch(()=>null),withTimeout(use('user'),15000).catch(()=>null)]);
  if(u){try{uid=await u.id()}catch(e){}try{cap.owner=!!(await u.isOwner?.())}catch(e){}}
  if(db&&uid){cap.db=db;cap.uid=uid}}catch(e){}
 NS=uid||'anon';
 migrateLegacy();
 const lib=await KV.lib();const last=ls.get('rv:last',null);
 let rec=lib.find(r=>r.id===last)||lib.slice().sort((a,b)=>(b.opened||0)-(a.opened||0))[0];
 if(rec)openPaper(rec);else welcome();
 if(!ls.get('rv:toured',0)&&!cap.owner)setTimeout(()=>{if(tourI<0)toastTour()},1200);
})();
}
