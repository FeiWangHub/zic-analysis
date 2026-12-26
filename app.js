(function(){
  const M = window.ZIC_MAP, Z = window.ZIC;
  const NS = 'http://www.w3.org/2000/svg';
  const KEY = 'zic_notes';
  const $  = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));

  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, ch => (
    {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
  const pad = n => String(n).padStart(2, '0');
  const today = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`; };

  /* ---------- 我的练习：localStorage（key: zic_notes） ---------- */
  // 结构：{ "T7": [{date, lap, note, ts}, ...] }
  function loadNotes(){
    try{
      const raw = JSON.parse(localStorage.getItem(KEY) || '{}');
      if(!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
      const out = {};
      Object.keys(raw).forEach(k => {
        if(!Array.isArray(raw[k])) return;
        const arr = raw[k].filter(n => n && typeof n === 'object').map(n => ({
          date: String(n.date || ''), lap: String(n.lap || ''), note: String(n.note || ''), ts: +n.ts || 0
        }));
        if(arr.length) out[k] = arr;
      });
      return out;
    }catch(e){ return {}; }
  }
  function saveNotes(){
    try{ localStorage.setItem(KEY, JSON.stringify(state.notes)); }catch(e){}
  }

  const state = {
    mode: localStorage.getItem('lm_mode') || 'novice',
    sec: 0, sel: null,
    notes: loadNotes(),
    open: null            // 当前展开「+ 记一笔」表单的弯 id
  };
  document.body.classList.toggle('hide-pro', state.mode !== 'pro');

  // stats
  const m = Z.meta;
  // 用不换行空格把分隔符「·」粘在前一项末尾，避免 390px 换行时行尾只剩一个孤立的「·」
  $('#stats').textContent =
    [`${m.length}`, `${m.turns} 弯（右 10 / 左 4）`, '顺时针', m.elev, `主直道 ${m.main_straight}`, m.straight2].join('\u00a0· ');

  // map
  $('#track').setAttribute('d', M.d);
  const spots = $('#spots');
  Z.corners.forEach(c => {
    const [x, y] = M.anchors[c.id.replace('T', '')];
    const g = document.createElementNS(NS, 'g');
    const ci = document.createElementNS(NS, 'circle');
    ci.setAttribute('cx', x); ci.setAttribute('cy', y); ci.setAttribute('r', c.merged ? 26 : 38);
    ci.setAttribute('data-id', c.id);
    ci.setAttribute('class', (c.diff >= 5 ? 'danger' : ''));
    const t = document.createElementNS(NS, 'text');
    t.setAttribute('x', x); t.setAttribute('y', y); t.textContent = c.id.replace('T', '');
    if(+c.id.slice(1) >= 10) t.setAttribute('class', 'small');
    g.appendChild(ci); g.appendChild(t); spots.appendChild(g);
    ci.addEventListener('click', () => select(c.id));
  });

  // 小屏快捷弯号（≥40px 触控热区，CSS 只在 ≤980px 显示）
  const jumpBar = $('#jumpBar');
  if(jumpBar) Z.corners.forEach(c => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'jb' + (c.diff >= 5 ? ' danger' : '');
    b.dataset.id = c.id;
    b.textContent = c.id.replace('T', '');
    b.setAttribute('aria-label', '跳到 ' + c.id);
    b.addEventListener('click', () => select(c.id));
    jumpBar.appendChild(b);
  });

  /* ---------- 弯卡 ---------- */
  function notesHTML(c){
    const arr = state.notes[c.id] || [];
    const open = state.open === c.id;
    const list = arr.length ? `<ul class="nlist">${arr.map((n, i) => `<li>
        <span class="nd">${esc(n.date || '—')}</span>
        ${n.lap ? `<b class="nl">${esc(n.lap)}</b>` : ''}
        ${n.note ? `<span class="nt">${esc(n.note)}</span>` : ''}
        <button type="button" class="ndel" data-id="${c.id}" data-i="${i}" aria-label="删除 ${c.id} 这条记录" title="删除">✕</button>
      </li>`).join('')}</ul>` : '';
    const form = open ? `<form class="nform" data-id="${c.id}" novalidate>
        <input type="date" name="date" value="${today()}" aria-label="日期" required>
        <input type="text" name="lap" placeholder="圈速 例 2:05.3" maxlength="20" aria-label="圈速">
        <input type="text" name="note" placeholder="备注：刹车点 / 感觉 / 下次要改的点" maxlength="140" aria-label="备注">
        <button type="submit" class="btn primary">保存</button>
        <button type="button" class="btn ncancel">取消</button>
      </form>`
      : `<button type="button" class="nadd" data-id="${c.id}">+ 记一笔</button>`;
    return `<div class="notes" data-id="${c.id}">${list}${form}</div>`;
  }

  function cardHTML(c){
    const pro = c.pro || {};
    const proKeys = ['trail', 'kerb', 'overtake', 'target'].filter(k => pro[k] && String(pro[k]).trim() && pro[k] !== '—');
    const proHTML = proKeys.length ? `<div class="pro">
        ${proKeys.map(k => `<div class="p"><i>${{trail:'拖刹',kerb:'路肩',overtake:'超车',target:'分段'}[k]}</i>${esc(pro[k])}</div>`).join('')}
      </div>` : '';
    const lines = [
      ['mistake', '易错', 'mis', c.mistake], ['coach', '教练', 'cch', c.coach], ['drill', '练法', '', c.drill]
    ].filter(x => x[3] && String(x[3]).trim() && x[3] !== '—');
    return `
      <div class="ch">
        <span class="id">${esc(c.id)}</span>
        <span class="t">${esc(c.title)}</span>
        <span class="s">${esc(c.sub || '')}</span>
        <span class="badge ${c.dir === 'R' ? 'r' : 'l'}">${c.dir === 'R' ? '右' : '左'}</span>
        <span class="dots" aria-label="难度 ${c.diff} / 5">${'●'.repeat(c.diff)}${'○'.repeat(5 - c.diff)}</span>
      </div>
      <div class="grid4">
        <div class="cell"><b>刹车</b><p>${esc(c.brake)}</p></div>
        <div class="cell"><b>入弯</b><p>${esc(c.turn_in)}</p></div>
        <div class="cell"><b>弯心</b><p>${esc(c.apex)}</p></div>
        <div class="cell"><b>油门</b><p>${esc(c.throttle)}</p></div>
      </div>
      ${lines.map(l => `<div class="line"><span class="lb">${l[1]}</span>${l[2] ? `<b class="${l[2]}">${esc(l[3])}</b>` : esc(l[3])}</div>`).join('')}
      ${proHTML}
      ${notesHTML(c)}`;
  }

  function render(){
    const list = $('#list');
    list.innerHTML = '';
    const cs = Z.corners.filter(c => state.sec === 0 || c.sector === state.sec);
    cs.forEach(c => {
      const el = document.createElement('article');
      el.className = 'corner' + (c.diff >= 5 ? ' danger' : '') + (state.sel === c.id ? ' sel' : '');
      el.id = 'c-' + c.id;
      el.innerHTML = cardHTML(c);
      list.appendChild(el);
    });
    $$('#spots circle').forEach(el => el.classList.toggle('sel', el.getAttribute('data-id') === state.sel));
    $$('#jumpBar .jb').forEach(el => el.classList.toggle('sel', el.dataset.id === state.sel));
    renderSummary();
  }

  /* ---------- 我的练习：汇总（最近 5 条） ---------- */
  function allNotes(){
    const out = [];
    Object.keys(state.notes).forEach(id => state.notes[id].forEach((n, i) => out.push(Object.assign({id, i}, n))));
    out.sort((a, b) => (b.date || '').localeCompare(a.date || '') || (b.ts || 0) - (a.ts || 0));
    return out;
  }
  function renderSummary(){
    const box = $('#noteSummary');
    if(!box) return;
    const all = allNotes();
    const recent = all.slice(0, 5);
    box.innerHTML =
      `<div class="sh"><h2>我的练习</h2><span class="cnt">${all.length ? `共 ${all.length} 条 · 显示最近 ${recent.length} 条` : '还没有记录'}</span></div>` +
      (all.length
        ? `<ul class="slist">${recent.map(n => `<li>
            <button type="button" class="jump" data-id="${esc(n.id)}" title="跳到 ${esc(n.id)} 卡片">${esc(n.id)}</button>
            <span class="nd">${esc(n.date || '—')}</span>
            ${n.lap ? `<b class="nl">${esc(n.lap)}</b>` : ''}
            <span class="nt">${esc(n.note || '')}</span>
            <button type="button" class="ndel" data-id="${esc(n.id)}" data-i="${n.i}" aria-label="删除 ${esc(n.id)} 这条记录" title="删除">✕</button>
          </li>`).join('')}</ul>`
        : `<p class="empty">还没有记录。在任意弯卡底部点「+ 记一笔」，记下日期、圈速和备注；记录只存在这台设备的浏览器里（localStorage），不会上传。</p>`);
  }

  function delNote(id, i){
    const arr = state.notes[id];
    if(!arr || !(i >= 0 && i < arr.length)) return;
    arr.splice(i, 1);
    if(!arr.length) delete state.notes[id];
    saveNotes();
    render();
  }

  /* ---------- 选中：滚动 + 高亮 + hash ---------- */
  /* 滚到卡片：正常平滑滚动；标签页不可见 / 不支持平滑时直接跳（否则动画被节流会卡在原地） */
  function scrollToCard(el){
    if(!el) return;
    const smooth = document.visibilityState !== 'hidden';
    el.scrollIntoView({behavior: smooth ? 'smooth' : 'instant', block: 'center'});
    if(smooth) setTimeout(() => {
      const r = el.getBoundingClientRect(), vh = window.innerHeight || document.documentElement.clientHeight;
      if(r.bottom <= 0 || r.top >= vh) el.scrollIntoView({behavior: 'instant', block: 'center'});
    }, 500);
  }

  function parseHash(){
    const h = decodeURIComponent((location.hash || '').slice(1));
    return /^T(1[0-4]|[1-9])$/.test(h) && Z.corners.some(c => c.id === h) ? h : null;
  }
  function select(id, opts){
    opts = opts || {};
    if(!Z.corners.some(c => c.id === id)) return;
    state.sel = id;
    if(state.sec !== 0){
      state.sec = 0;
      $$('#secSeg button').forEach(b => b.classList.toggle('on', b.dataset.sec === '0'));
    }
    if(opts.hash !== false && location.hash !== '#' + id) location.hash = id;   // → #T7
    render();
    scrollToCard(document.getElementById('c-' + id));
  }
  window.addEventListener('hashchange', () => {
    const id = parseHash();
    if(id && id !== state.sel) select(id, {hash: false});
  });

  /* ---------- 事件：我的练习（委托） ---------- */
  $('#list').addEventListener('click', e => {
    const add = e.target.closest('.nadd');
    if(add){
      state.open = add.dataset.id;
      render();
      const f = $('#list .nform input[name=lap]');
      if(f) f.focus({preventScroll: true});
      return;
    }
    const cancel = e.target.closest('.ncancel');
    if(cancel){ state.open = null; render(); return; }
    const del = e.target.closest('.ndel');
    if(del){ delNote(del.dataset.id, +del.dataset.i); return; }
  });
  $('#list').addEventListener('submit', e => {
    const f = e.target.closest('.nform');
    if(!f) return;
    e.preventDefault();
    const id = f.dataset.id;
    const date = (f.elements.date.value || '').trim() || today();
    const lap = (f.elements.lap.value || '').trim();
    const note = (f.elements.note.value || '').trim();
    if(!lap && !note){ f.elements.note.focus(); return; }   // 至少填一项
    (state.notes[id] = state.notes[id] || []).push({date, lap, note, ts: Date.now()});
    state.open = null;
    saveNotes();
    render();
  });
  const summary = $('#noteSummary');
  if(summary) summary.addEventListener('click', e => {
    const del = e.target.closest('.ndel');
    if(del){ delNote(del.dataset.id, +del.dataset.i); return; }
    const jump = e.target.closest('.jump');
    if(jump) select(jump.dataset.id);
  });

  /* ---------- 事件：模式 / 分段 / 打印 ---------- */
  $$('#modeSeg button').forEach(b => b.addEventListener('click', () => {
    state.mode = b.dataset.mode;
    try{ localStorage.setItem('lm_mode', state.mode); }catch(e){}
    document.body.classList.toggle('hide-pro', state.mode !== 'pro');
    $$('#modeSeg button').forEach(x => x.classList.toggle('on', x === b));
  }));
  $$('#secSeg button').forEach(b => b.addEventListener('click', () => {
    state.sec = +b.dataset.sec;
    $$('#secSeg button').forEach(x => x.classList.toggle('on', x === b));
    state.sel = null;
    render();
  }));
  $$('#modeSeg button').forEach(b => b.classList.toggle('on', b.dataset.mode === state.mode));
  $$('.printbtn, .navprint').forEach(b => b.addEventListener('click', () => window.print()));

  /* ---------- 初始：hash 定位 ---------- */
  const initHash = parseHash();
  if(initHash) state.sel = initHash;
  render();
  if(state.sel){
    const el = document.getElementById('c-' + state.sel);
    if(el) setTimeout(() => scrollToCard(el), 0);
  }
})();
