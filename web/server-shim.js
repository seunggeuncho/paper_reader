window.__PR_SERVER__=true;
/* 회사 서버용 연결층: 앱이 쓰던 claude.use(...) 기능을 이 서버의 API로 이어 준다. */
(function(){
const $=s=>document.querySelector(s);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let me=null,readyResolve;const ready=new Promise(r=>readyResolve=r);window.__prReady=ready;

async function api(path,opt={}){
 const r=await fetch(path,{credentials:'same-origin',...opt});
 if(r.status===401){showLogin();throw {code:'not_signed_in',message:'로그인이 필요합니다'}}
 if(!r.ok){let m='';try{m=(await r.json()).detail}catch(e){m=await r.text().catch(()=>'')}throw {code:r.status===429?'rate_limited':'error',message:m||('HTTP '+r.status)}}
 return r;
}
const j=async(path,opt)=>(await api(path,opt)).json();

/* ---------- 로그인 ---------- */
const IN='height:46px;border:1px solid #d5d7db;border-radius:10px;padding:0 12px;font-size:16px;width:100%';
const BTN='height:48px;border:0;border-radius:10px;background:#ff4f00;color:#fff;font-weight:700;font-size:16px;cursor:pointer';
async function showLogin(msg){
 if($('#prLogin'))return;
 let sc={mode:'off',needCode:false};try{sc=await (await fetch('/api/signup-config')).json()}catch(e){}
 document.body.insertAdjacentHTML('beforeend',`<div id="prLogin" style="position:fixed;inset:0;z-index:100;background:#1f2a5c;display:grid;place-items:center;padding:16px;font-family:'Pretendard Variable',Pretendard,system-ui,sans-serif;overflow:auto">
 <div style="background:#fff;color:#111;border-radius:16px;padding:28px 28px 24px;width:min(400px,100%);display:grid;gap:12px">
  <div style="font:800 30px/1 Geist,sans-serif;color:#1f2a5c;letter-spacing:.04em">FDAE</div>
  <div style="display:flex;gap:4px;border-bottom:1px solid #e3e5e8">
   <button type="button" data-t="in" style="flex:1;height:42px;border:0;background:none;font-size:16px;font-weight:700;border-bottom:3px solid #ff4f00;cursor:pointer">로그인</button>
   ${sc.mode==='off'?'':'<button type="button" data-t="up" style="flex:1;height:42px;border:0;background:none;font-size:16px;color:#5b5f66;border-bottom:3px solid transparent;cursor:pointer">회원가입</button>'}
  </div>
  <form id="prLf" style="display:grid;gap:10px">
   <input id="prU" autocomplete="username" placeholder="아이디" style="${IN}">
   <input id="prP" type="password" autocomplete="current-password" placeholder="비밀번호" style="${IN}">
   <div id="prErr" style="color:#e5484d;font-size:14px;min-height:20px">${esc(msg||'')}</div>
   <button style="${BTN}">로그인</button>
  </form>
  <form id="prSf" style="display:none;gap:10px">
   <input id="suU" autocomplete="username" placeholder="아이디 (영문·숫자 2~40자)" style="${IN}">
   <input id="suN" placeholder="이름" style="${IN}">
   <input id="suP" type="password" autocomplete="new-password" placeholder="비밀번호 (8자 이상)" style="${IN}">
   <input id="suP2" type="password" autocomplete="new-password" placeholder="비밀번호 확인" style="${IN}">
   ${sc.needCode?`<input id="suC" placeholder="가입 코드 (관리자에게 받은 코드)" style="${IN}">`:''}
   <div id="suErr" style="font-size:14px;min-height:20px;color:#e5484d"></div>
   <button style="${BTN}">${sc.mode==='approval'?'가입 신청':'가입하기'}</button>
   ${sc.mode==='approval'?'<div style="font-size:13px;color:#5b5f66">가입 신청 후 관리자가 승인하면 로그인할 수 있습니다.</div>':''}
  </form>
  <div style="font-size:13px;color:#5b5f66">AI 질문·답변과 사용량은 팀 관리 목적으로 서버에 기록되며 관리자가 볼 수 있습니다.</div>
 </div></div>`);
 const tabs=document.querySelectorAll('#prLogin [data-t]');
 tabs.forEach(t=>t.onclick=()=>{const up=t.dataset.t==='up';$('#prLf').style.display=up?'none':'grid';$('#prSf').style.display=up?'grid':'none';
  tabs.forEach(x=>{const on=x===t;x.style.borderBottomColor=on?'#ff4f00':'transparent';x.style.fontWeight=on?'700':'400';x.style.color=on?'#111':'#5b5f66'});(up?$('#suU'):$('#prU')).focus()});
 $('#prU').focus();
 $('#prLf').onsubmit=async e=>{e.preventDefault();$('#prErr').textContent='';
  try{const r=await fetch('/api/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({username:$('#prU').value,password:$('#prP').value})});
   if(!r.ok){$('#prErr').textContent=(await r.json().catch(()=>({}))).detail||'로그인 실패';return}
   location.reload();
  }catch(err){$('#prErr').textContent='서버에 연결하지 못했습니다'}};
 $('#prSf').onsubmit=async e=>{e.preventDefault();const er=$('#suErr');er.style.color='#e5484d';er.textContent='';
  if($('#suP').value!==$('#suP2').value){er.textContent='비밀번호 확인이 다릅니다';return}
  try{const r=await fetch('/api/signup',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({username:$('#suU').value.trim(),name:$('#suN').value.trim(),password:$('#suP').value,code:$('#suC')?.value||''})});
   const d=await r.json().catch(()=>({}));if(!r.ok){er.textContent=d.detail||'가입 실패';return}
   if(!d.pending){location.reload();return}
   er.style.color='#30a46c';er.textContent='가입 신청이 접수됐습니다. 관리자가 승인하면 로그인할 수 있습니다.';$('#prSf').reset();
  }catch(err){er.textContent='서버에 연결하지 못했습니다'}};
}
async function boot(){
 try{const r=await fetch('/api/me',{credentials:'same-origin'});if(r.status===401){showLogin();return}me=await r.json();readyResolve();addUserMenu()}
 catch(e){showLogin('서버에 연결하지 못했습니다')}
}

/* ---------- AI (sample) ---------- */
function guessFeature(text,isChat){
 const t=String(text);
 if(t.includes('"tldr"')||t.includes('{"highlights"')||t.includes('{"glossary"'))return 'AI 분석';if(t.includes('"refs"'))return '참고문헌 추출';if(t.includes('"t":["한국어'))return '번역·해설';
 if(t.includes('"slides"'))return 'PPT 구성 추천';if(t.includes('"x":왼쪽%'))return 'PPT 그림 찾기';if(t.includes('장표 하나를 다듬어라'))return 'PPT 다듬기';
 if(t.includes('관련 연구'))return '관련 연구';if(t.includes('참고문헌 "'))return '참고문헌 설명';return isChat?'질문':'기타';
}
const toB64=b=>new Promise((res,rej)=>{const fr=new FileReader();fr.onload=()=>res(String(fr.result).split(',')[1]);fr.onerror=rej;fr.readAsDataURL(b)});
async function sample(input,opts={}){
 const isChat=Array.isArray(input);const messages=isChat?input:[{role:'user',content:String(input)}];
 const images=[];for(const b of opts.images||[])images.push({type:b.type||'image/jpeg',data:await toB64(b)});
 const body={messages,images,feature:opts.__feature||guessFeature(messages[messages.length-1].content,isChat),paper:($('#dTitle')?.textContent||'').slice(0,200)};
 LIVE.n++;drawTok();
 let text='',raw='';const clean=t=>t.replace(/<think>[\s\S]*?(<\/think>|$)/g,'').replace(/^\s+/,''); // Qwen 등의 생각 과정 숨김
 try{
  const r=await api('/api/llm',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),signal:opts.signal});
  const rd=r.body.getReader(),dec=new TextDecoder();
  for(;;){const {value,done}=await rd.read();if(done)break;const delta=dec.decode(value,{stream:true});raw+=delta;LIVE.est+=Math.max(1,Math.round(delta.length/2));drawTok();
   const nt=clean(raw);if(nt!==text){const d=nt.slice(text.length);text=nt;if(opts.onText)try{opts.onText({text,delta:d})}catch(e){}}}
 }finally{LIVE.n--;if(!LIVE.n){setTimeout(()=>window.__prRefreshTok?.(),1200)}drawTok()}
 if(/^\s*\[오류\]/.test(text)||/\n\[오류\]/.test(text))throw {code:'error',message:'AI 서버 오류: '+text.split('[오류]').pop().trim().slice(0,200)};
 return {text,truncated:false,sources:[]};
}
function parseJSON(t){
 t=String(t).replace(/```(?:json)?/gi,'');const a=t.indexOf('{'),b=t.lastIndexOf('}');if(a<0||b<a)throw {code:'error',message:'AI가 형식에 맞지 않는 답을 했습니다'};
 const s=t.slice(a,b+1);try{return JSON.parse(s)}catch(e){if(window.JSONRepair){try{return JSON.parse(window.JSONRepair.jsonrepair(s))}catch(e2){}}throw {code:'error',message:'AI 답의 형식이 깨졌습니다. 다시 시도해 주세요'}}
}
sample.json=async(prompt,opts={})=>{const r=await sample(String(prompt)+'\n\n반드시 JSON 하나만 출력하라. 설명 문장이나 코드블록 표시 없이 JSON만.',{...opts,onText:null});return parseJSON(r.text)};
sample.limits=async()=>({images:!!me?.llm?.vision,webSearch:false});

/* ---------- 문서 저장 (db) ---------- */
const db={
 doc(path){return {
  async get(){const d=await j('/api/doc?path='+encodeURIComponent(path));return {exists:d.exists,data:()=>d.data,metadata:{fromCache:false}}},
  async set(obj){await api('/api/doc?path='+encodeURIComponent(path),{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify(obj)})},
  async delete(){await api('/api/doc?path='+encodeURIComponent(path),{method:'DELETE'})}}},
 collection(path){return {async get(){const d=await j('/api/col?path='+encodeURIComponent(path));return {docs:d.docs.map(x=>({id:x.id,data:()=>x.data})),metadata:{fromCache:false}}}}}
};
/* ---------- 파일 ---------- */
const assets={
 async upload(blob){const fd=new FormData();fd.append('file',blob,blob.name||(blob.type==='application/pdf'?'paper.pdf':'image.jpg'));return j('/api/blob',{method:'POST',body:fd})},
 async delete(id){await api('/api/blob/'+encodeURIComponent(id),{method:'DELETE'})},
 async list(){return {assets:[],usage:{}}}
};
const user={id:async()=>me?.id,isOwner:async()=>!!me?.admin,canEdit:async()=>true,me:async()=>({id:me?.id,name:me?.name})};
const downloads={async save({filename,data}){const blob=data instanceof Blob?data:new Blob([data]);const u=URL.createObjectURL(blob);const a=document.createElement('a');a.href=u;a.download=filename;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),4000);return {status:'saved'}}};
/* ---------- 앱 설치 (PWA) ---------- */
let bip=null;addEventListener('beforeinstallprompt',e=>{e.preventDefault();bip=e;window.dispatchEvent(new Event('pr-installable'))});
const standalone=()=>matchMedia('(display-mode: standalone)').matches||navigator.standalone;
const desktop={install:{async state(){return standalone()?'installed-here':bip?'available':'unavailable'},async request(){if(!bip)throw new Error('이 브라우저에서는 설치할 수 없습니다');bip.prompt();const c=await bip.userChoice;bip=null;if(c.outcome!=='accepted')throw {code:'declined'}}}};
addEventListener('pr-installable',()=>{const b=document.getElementById('instTop');if(b){b.hidden=false;b.querySelector('.lb').textContent='앱으로 설치';b.onclick=async()=>{try{await desktop.install.request();b.hidden=true}catch(e){}}}});

const caps={sample,db,assets,user,downloads,desktop};
window.claude={use:async name=>{await ready;return caps[name]??null}};

/* ---------- 사용자 메뉴 ---------- */
function addUserMenu(){
 const bar=document.querySelector('.appbar');if(!bar)return setTimeout(addUserMenu,100);
 bar.insertAdjacentHTML('beforeend',`<button class="ab tokpill" id="prTok" title="내 AI 토큰 사용량 (누르면 자세히)"><span class="tkdot"></span><span id="prTokTxt">토큰 …</span></button><button class="ab" id="prMe" title="내 계정"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="8" r="4"/><path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6"/></svg><span class="lb">${esc(me.name)}</span><span id="prBadge" hidden style="background:#ff4f00;color:#fff;border-radius:99px;font-size:12px;padding:0 7px;line-height:18px"></span></button>`);
 $('#prMe').onclick=openMenu;$('#prTok').onclick=openMenu;refreshTok();setInterval(refreshTok,20000);
 if(!document.getElementById('tokcss')){const st=document.createElement('style');st.id='tokcss';st.textContent=`.tokpill{font-variant-numeric:tabular-nums;gap:7px}.tokpill .tkdot{width:8px;height:8px;border-radius:50%;background:#7bd389;flex:none}.tokpill.live .tkdot{background:#ffb020;animation:tkp 1s ease-in-out infinite}@keyframes tkp{50%{opacity:.25}}@media(max-width:640px){.tokpill #prTokTxt{font-size:12px}}`;document.head.appendChild(st)}
 if(me.admin)fetch('/api/admin/users').then(r=>r.json()).then(L=>{const n=L.filter(u=>u.pending).length;if(n){const b=$('#prBadge');b.hidden=false;b.textContent=n;b.title='가입 승인 대기 '+n+'명'}}).catch(()=>{});
}
const fmtTok=n=>n>=1e6?(n/1e6).toFixed(n>=1e7?0:1)+'M':n>=1e3?(n/1e3).toFixed(n>=1e5?0:1)+'K':String(n||0);
const LIVE={n:0,est:0};let TOK=null;
function drawTok(){const b=$('#prTok'),t=$('#prTokTxt');if(!b||!t)return;b.classList.toggle('live',LIVE.n>0);
 const today=TOK?.today?.total||0,all=TOK?.all?.total||0;
 t.textContent=`오늘 ${fmtTok(today)} · 전체 ${fmtTok(all)}${LIVE.n?` · 응답 중${LIVE.est?' +'+fmtTok(LIVE.est):''}`:''}`;
 b.title=`내 AI 토큰 사용량\n오늘 ${today.toLocaleString()} · 이번 달 ${(TOK?.month?.total||0).toLocaleString()} · 전체 ${all.toLocaleString()}${LIVE.n?'\n응답 중 +는 지금 받고 있는 답의 어림값입니다. 끝나면 입력까지 합친 정확한 값으로 바뀝니다.':''}`}
async function refreshTok(){try{TOK=await j('/api/usage/me');if(!LIVE.n)LIVE.est=0;drawTok()}catch(e){}}
window.__prRefreshTok=refreshTok;
function modal(html){ // FDAE 공통 창 모양 (fdae-ui.js)
 const w=document.createElement('div');w.className='fd-ov';w.innerHTML=`<div class="fd-box wide"><div class="fd-bar"></div><div style="padding:20px 22px 22px">${html}</div></div>`;
 const close=()=>{w.classList.add('out');setTimeout(()=>w.remove(),160);document.removeEventListener('keydown',k,true)};
 const k=e=>{if(e.key==='Escape'&&document.body.contains(w)){e.stopImmediatePropagation();close()}};document.addEventListener('keydown',k,true);
 w.onclick=e=>{if(e.target===w)close()};document.body.appendChild(w);w.close=close;return w}
async function openMenu(){
 const w=modal(`<div style="display:flex;align-items:center;gap:8px"><b style="font-size:18px;flex:1">${esc(me.name)} <span style="font-weight:400;color:#888;font-size:14px">(${esc(me.username)})</span></b><button class="ghost" data-x>닫기</button></div>
 <p class="note">AI: ${esc(me.llm.provider==='anthropic'?'Claude API':'회사 모델 서버')} · ${esc(me.llm.model)} · 앱 버전 ${esc(me.version||'이전 버전')}</p>
 ${me.log_content?'<p class="note">AI 질문·답변은 팀 관리 목적으로 서버에 기록되며 관리자가 볼 수 있습니다.</p>':''}<h4 style="margin:14px 0 6px">내 AI 사용량</h4><div id="prUse" class="note">불러오는 중…</div>
 <div class="chips" style="margin-top:14px"><button class="ghost" data-pw>비밀번호 변경</button>${me.admin?`<a class="ghost" href="/admin.html" target="_blank">관리자 페이지${$('#prBadge')&&!$('#prBadge').hidden?` · 승인 대기 ${$('#prBadge').textContent}명`:''}</a>`:''}<button class="ghost" data-out>로그아웃</button></div><div id="prPw"></div>`);
 w.querySelector('[data-x]').onclick=()=>w.remove();
 w.querySelector('[data-out]').onclick=async()=>{await fetch('/api/logout',{method:'POST'});location.reload()};
 w.querySelector('[data-pw]').onclick=()=>{const b=w.querySelector('#prPw');b.innerHTML=`<div style="display:grid;gap:8px;margin-top:10px"><input type="password" id="pwO" class="input" placeholder="현재 비밀번호"><input type="password" id="pwN" class="input" placeholder="새 비밀번호(8자 이상)"><button class="btn" id="pwS">바꾸기</button><span id="pwM" class="note"></span></div>`;
  b.querySelector('#pwS').onclick=async()=>{try{await j('/api/password',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({old:$('#pwO').value,new:$('#pwN').value})});$('#pwM').textContent='바꿨습니다'}catch(e){$('#pwM').textContent=e.message||'실패'}}};
 try{const u=await j('/api/usage/me');const card=(l,x)=>`<div style="background:var(--bg,#eef0f3);border-radius:10px;padding:10px 12px"><div style="font-size:12px;color:#888">${l}</div><b style="font-size:22px;color:var(--navy,#1f2a5c)">${x.total.toLocaleString()}</b><div style="font-size:12px;color:#888">토큰 · ${x.calls}회${x.cost?` · 약 $${x.cost}`:''}</div></div>`;
 const mx=Math.max(1,...u.by_feature.map(f=>f.t));
 w.querySelector('#prUse').innerHTML=`<div style="display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;margin-bottom:10px">${card('오늘',u.today)}${card('이번 달',u.month)}${card('전체 누적',u.all)}</div>`+
  `<div style="font-size:12px;color:#888;margin-bottom:4px">기능별 (전체 누적 토큰)</div>`+u.by_feature.map(f=>`<div style="display:grid;grid-template-columns:7em minmax(0,1fr) 5.5em;gap:6px;align-items:center;font-size:13px;margin:3px 0"><span>${esc(f.feature)}</span><i style="display:block;height:10px;border-radius:3px;background:var(--navy,#1f2a5c);width:${f.t/mx*100}%"></i><span style="text-align:right">${fmtTok(f.t)}</span></div>`).join('')+
  (u.all.cached?`<div style="font-size:12px;color:#888;margin-top:6px">이 중 ${u.all.cached.toLocaleString()} 토큰은 캐시로 처리되어 더 빠르고 저렴했습니다.</div>`:'')}catch(e){w.querySelector('#prUse').textContent='불러오지 못했습니다'}
}

/* ---------- 서비스 워커 ---------- */
if('serviceWorker' in navigator)addEventListener('load',()=>navigator.serviceWorker.register('/sw.js').catch(()=>{}));
boot();
})();
