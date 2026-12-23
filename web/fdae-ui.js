/* FDAE 공통 대화창: 브라우저 기본 alert/confirm/prompt 대신 쓰는 모달
   FD.confirm({title, msg, ok, cancel, danger}) → Promise<boolean>
   FD.alert({title, msg, ok, html}) → Promise<void>
   FD.prompt({title, msg, value, placeholder, ok}) → Promise<string|null>
   FD.sheet(html, {title, wide}) → 닫기 버튼이 있는 큰 창, {el, close} 반환 */
(function () {
  if (window.FD) return;
  const css = `
.fd-ov{position:fixed;inset:0;z-index:5000;display:grid;place-items:center;padding:18px;background:rgba(12,18,40,.46);backdrop-filter:blur(6px);-webkit-backdrop-filter:blur(6px);animation:fdFade .18s ease}
.fd-ov.out{animation:fdFadeOut .16s ease forwards}
.fd-box{position:relative;width:min(440px,100%);max-height:88vh;overflow:auto;background:var(--pane,#fff);color:var(--ink,#111);border-radius:18px;box-shadow:0 24px 60px rgba(12,18,40,.35),0 0 0 1px rgba(255,255,255,.06);font-family:"Pretendard Variable",Pretendard,system-ui,sans-serif;animation:fdPop .26s cubic-bezier(.2,.8,.2,1)}
.fd-ov.out .fd-box{animation:fdPopOut .16s ease forwards}
.fd-box.wide{width:min(560px,100%)}.fd-box.xwide{width:min(880px,100%)}
.fd-bar{height:5px;background:linear-gradient(90deg,#1f2a5c,#3b4f9a 60%,#ff4f00)}
.fd-box.danger .fd-bar{background:linear-gradient(90deg,#b3261e,#ff4f00)}
.fd-hd{display:flex;align-items:flex-start;gap:12px;padding:20px 22px 6px}
.fd-ic{flex:none;width:40px;height:40px;border-radius:12px;display:grid;place-items:center;background:light-dark(#eef1fa,#252a3a);color:#1f2a5c}
.fd-ic svg{width:22px;height:22px}
.fd-box.danger .fd-ic{background:light-dark(#fdecea,#3a2222);color:#c4321f}
.fd-ttl{flex:1;min-width:0}
.fd-eb{font-size:11px;font-weight:800;letter-spacing:.12em;color:#ff4f00}
.fd-ttl h3{margin:2px 0 0;font-size:18px;font-weight:800;letter-spacing:-.01em;line-height:1.35}
.fd-x{flex:none;width:32px;height:32px;border-radius:50%;border:0;background:transparent;color:var(--mute,#666);font-size:16px;cursor:pointer;transition:background .2s,transform .2s}
.fd-x:hover{background:light-dark(#f0f1f4,#2a2c31);transform:rotate(90deg)}
.fd-bd{padding:8px 22px 4px;font-size:15px;line-height:1.7;color:var(--ink,#111)}
.fd-bd p{margin:0 0 8px}.fd-bd .fd-sub{color:var(--mute,#666);font-size:14px}
.fd-in{width:100%;box-sizing:border-box;margin-top:8px;height:44px;border:1.5px solid var(--line,#d5d7db);border-radius:10px;padding:0 12px;font:inherit;font-size:15px;background:var(--pane,#fff);color:var(--ink,#111);transition:border-color .2s,box-shadow .2s}
.fd-in:focus{outline:0;border-color:#1f2a5c;box-shadow:0 0 0 4px rgba(31,42,92,.14)}
.fd-ft{display:flex;justify-content:flex-end;gap:8px;padding:16px 22px 20px}
.fd-btn{height:42px;padding:0 18px;border-radius:10px;font:inherit;font-size:15px;font-weight:700;cursor:pointer;border:1px solid var(--line,#d5d7db);background:var(--pane,#fff);color:var(--ink,#111);transition:transform .12s,background .2s,box-shadow .2s}
.fd-btn:hover{background:light-dark(#f4f5f8,#26282d)}.fd-btn:active{transform:scale(.97)}
.fd-btn.pri{background:#1f2a5c;border-color:#1f2a5c;color:#fff}.fd-btn.pri:hover{background:#2a3a7a;box-shadow:0 6px 16px rgba(31,42,92,.28)}
.fd-btn.dan{background:#c4321f;border-color:#c4321f;color:#fff}.fd-btn.dan:hover{background:#d84a35;box-shadow:0 6px 16px rgba(196,50,31,.28)}
.fd-btn:focus-visible{outline:3px solid #ff4f0066;outline-offset:2px}
.fd-code{display:flex;align-items:center;gap:8px;margin-top:10px;padding:10px 12px;border-radius:10px;background:light-dark(#f4f6fb,#20232b);font:700 18px/1.2 ui-monospace,Menlo,Consolas,monospace;letter-spacing:.06em}
.fd-code button{margin-left:auto;font:600 13px "Pretendard Variable",Pretendard,sans-serif;letter-spacing:0;height:30px;padding:0 10px;border-radius:8px;border:1px solid var(--line,#d5d7db);background:var(--pane,#fff);color:var(--ink,#111);cursor:pointer}
.fd-sheet .fd-bd{padding-bottom:18px}
@keyframes fdFade{from{opacity:0}}@keyframes fdFadeOut{to{opacity:0}}
@keyframes fdPop{from{opacity:0;transform:translateY(14px) scale(.96)}}
@keyframes fdPopOut{to{opacity:0;transform:translateY(8px) scale(.97)}}
@media (prefers-reduced-motion:reduce){.fd-ov,.fd-box,.fd-ov.out,.fd-ov.out .fd-box{animation:none}}`;
  const st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const ICON = {
    info: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5v.5"/></svg>',
    warn: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3 2.5 20h19z"/><path d="M12 10v4M12 17v.5"/></svg>',
    ask: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.7.3-1 .8-1 1.5v.7M12 17v.5"/></svg>',
    edit: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 20h4L19 9l-4-4L4 16z"/><path d="m13.5 6.5 4 4"/></svg>',
    key: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="8" cy="15" r="4"/><path d="m11 12 9-9M17 6l3 3M15 8l2 2"/></svg>'
  };
  function open({ title = '', eyebrow = 'FDAE', icon = 'info', body = '', buttons = [], danger = false, size = '', closable = true, onOpen }) {
    return new Promise(resolve => {
      const prev = document.activeElement;
      const ov = document.createElement('div'); ov.className = 'fd-ov'; ov.setAttribute('role', 'dialog'); ov.setAttribute('aria-modal', 'true');
      ov.innerHTML = `<div class="fd-box ${size} ${danger ? 'danger' : ''}"><div class="fd-bar"></div>
        <div class="fd-hd">${icon ? `<div class="fd-ic">${ICON[icon] || ICON.info}</div>` : ''}<div class="fd-ttl"><div class="fd-eb">${esc(eyebrow)}</div><h3>${esc(title)}</h3></div>${closable ? '<button class="fd-x" aria-label="닫기">✕</button>' : ''}</div>
        <div class="fd-bd">${body}</div>${buttons.length ? `<div class="fd-ft">${buttons.map((b, i) => `<button class="fd-btn ${b.kind || ''}" data-i="${i}">${esc(b.label)}</button>`).join('')}</div>` : ''}</div>`;
      let done = false;
      const finish = v => { if (done) return; done = true; ov.classList.add('out'); document.removeEventListener('keydown', key, true); setTimeout(() => { ov.remove(); try { prev && prev.focus && prev.focus() } catch (e) {} }, 160); resolve(v) };
      const cancelVal = (buttons.find(b => b.cancel) || {}).value ?? null;
      const key = e => {
        if (e.key === 'Escape' && closable) { e.preventDefault(); e.stopImmediatePropagation(); finish(cancelVal) }
        else if (e.key === 'Enter' && !e.isComposing && e.target.tagName !== 'TEXTAREA' && e.target.tagName !== 'BUTTON') { const d = buttons.findIndex(b => b.def); if (d >= 0) { e.preventDefault(); finish(typeof buttons[d].value === 'function' ? buttons[d].value(ov) : buttons[d].value) } }
        else if (e.key === 'Tab') { const f = [...ov.querySelectorAll('button,input,textarea,select,a[href]')]; if (!f.length) return; const i = f.indexOf(document.activeElement); if (e.shiftKey && i <= 0) { e.preventDefault(); f[f.length - 1].focus() } else if (!e.shiftKey && i === f.length - 1) { e.preventDefault(); f[0].focus() } }
      };
      document.addEventListener('keydown', key, true);
      ov.addEventListener('click', e => {
        if (e.target === ov && closable) return finish(cancelVal);
        if (e.target.closest('.fd-x')) return finish(cancelVal);
        const b = e.target.closest('.fd-btn[data-i]'); if (!b) return; const bt = buttons[+b.dataset.i];
        finish(typeof bt.value === 'function' ? bt.value(ov) : bt.value);
      });
      document.body.appendChild(ov);
      const api = { el: ov, close: v => finish(v) };
      if (onOpen) onOpen(api);
      setTimeout(() => { (ov.querySelector('.fd-in') || ov.querySelector('.fd-btn.pri,.fd-btn.dan') || ov.querySelector('.fd-btn') || ov.querySelector('.fd-x'))?.focus() }, 30);
    });
  }
  const para = m => String(m ?? '').split('\n').map(l => `<p>${esc(l)}</p>`).join('');
  window.FD = {
    esc, open,
    confirm(o) { if (typeof o === 'string') o = { msg: o }; return open({ title: o.title || '확인', icon: o.danger ? 'warn' : 'ask', danger: !!o.danger, body: o.html || para(o.msg) + (o.sub ? `<p class="fd-sub">${esc(o.sub)}</p>` : ''), buttons: [{ label: o.cancel || '취소', value: false, cancel: true }, { label: o.ok || '확인', value: true, kind: o.danger ? 'dan' : 'pri', def: true }] }) },
    alert(o) { if (typeof o === 'string') o = { msg: o }; return open({ title: o.title || '알림', icon: o.icon || 'info', danger: !!o.danger, size: o.size || '', body: o.html || para(o.msg), buttons: [{ label: o.ok || '확인', value: true, kind: 'pri', def: true, cancel: true }] }) },
    prompt(o) { if (typeof o === 'string') o = { msg: o }; return open({ title: o.title || '입력', icon: 'edit', body: (o.msg ? para(o.msg) : '') + `<input class="fd-in" type="${o.type || 'text'}" value="${esc(o.value || '')}" placeholder="${esc(o.placeholder || '')}">`, buttons: [{ label: o.cancel || '취소', value: null, cancel: true }, { label: o.ok || '확인', kind: 'pri', def: true, value: ov => ov.querySelector('.fd-in').value }] }) },
    secret(o) { return open({ title: o.title || '새 비밀번호', icon: 'key', body: para(o.msg) + `<div class="fd-code"><span>${esc(o.code)}</span><button type="button" data-copy>복사</button></div>`, buttons: [{ label: '확인', value: true, kind: 'pri', def: true, cancel: true }], onOpen: ({ el }) => { el.querySelector('[data-copy]').onclick = e => { navigator.clipboard?.writeText(o.code).then(() => { e.target.textContent = '복사됨' }) } } }) },
    sheet(html, o = {}) { let api; open({ title: o.title || '', eyebrow: o.eyebrow || 'FDAE', icon: o.icon === undefined ? '' : o.icon, size: o.size || 'wide', body: html, buttons: [], onOpen: a => { api = a; a.el.querySelector('.fd-box').classList.add('fd-sheet'); o.onOpen && o.onOpen(a) } }).then(v => o.onClose && o.onClose(v)); return api }
  };
})();
