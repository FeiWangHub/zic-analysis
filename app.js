
(function(){
  const M = window.ZIC_MAP, Z = window.ZIC;
  const state = {mode: localStorage.getItem('lm_mode')||'novice', sec:0, sel:null};
  document.body.classList.toggle('hide-pro', state.mode!=='pro');

  // stats
  const m=Z.meta;
  document.getElementById('stats').textContent =
    `${m.length} · ${m.turns} 弯（右 10 / 左 4）· 顺时针 · ${m.elev} · 主直道 ${m.main_straight} · ${m.straight2}`;

  // map
  document.getElementById('track').setAttribute('d', M.d);
  const spots=document.getElementById('spots');
  const NS='http://www.w3.org/2000/svg';
  Z.corners.forEach(c=>{
    const [x,y]=M.anchors[c.id.replace('T','')];
    const g=document.createElementNS(NS,'g');
    const ci=document.createElementNS(NS,'circle');
    ci.setAttribute('cx',x); ci.setAttribute('cy',y); ci.setAttribute('r', c.merged?26:38);
    ci.setAttribute('data-id',c.id);
    ci.setAttribute('class', (c.diff>=5?'danger':''));
    const t=document.createElementNS(NS,'text');
    t.setAttribute('x',x); t.setAttribute('y',y); t.textContent=c.id.replace('T','');
    if(+c.id.slice(1)>=10) t.setAttribute('class','small');
    g.appendChild(ci); g.appendChild(t); spots.appendChild(g);
    ci.addEventListener('click',()=>select(c.id));
  });

  // list
  function render(){
    const list=document.getElementById('list');
    list.innerHTML='';
    const cs=Z.corners.filter(c=>state.sec===0||c.sector===state.sec);
    cs.forEach(c=>{
      const el=document.createElement('article');
      el.className='corner'+(c.diff>=5?' danger':'')+(state.sel===c.id?' sel':'');
      el.id='c-'+c.id;
      el.innerHTML=`
        <div class="ch">
          <span class="id">${c.id}</span>
          <span class="t">${c.title}</span>
          <span class="s">${c.sub||''}</span>
          <span class="badge ${c.dir==='R'?'r':'l'}">${c.dir==='R'?'右':'左'}</span>
          <span class="dots">${'●'.repeat(c.diff)}${'○'.repeat(5-c.diff)}</span>
        </div>
        <div class="grid4">
          <div class="cell"><b>刹车</b><p>${c.brake}</p></div>
          <div class="cell"><b>入弯</b><p>${c.turn_in}</p></div>
          <div class="cell"><b>弯心</b><p>${c.apex}</p></div>
          <div class="cell"><b>油门</b><p>${c.throttle}</p></div>
        </div>
        <div class="line"><span class="lb">易错</span><b class="mis">${c.mistake}</b></div>
        <div class="line"><span class="lb">教练</span><b class="cch">${c.coach}</b></div>
        <div class="line"><span class="lb">练法</span>${c.drill}</div>
        ${c.pro && Object.keys(c.pro).length? `<div class="pro">
          ${c.pro.trail?`<div class="p"><i>拖刹</i>${c.pro.trail}</div>`:''}
          ${c.pro.kerb?`<div class="p"><i>路肩</i>${c.pro.kerb}</div>`:''}
          ${c.pro.overtake?`<div class="p"><i>超车</i>${c.pro.overtake}</div>`:''}
          ${c.pro.target?`<div class="p"><i>分段</i>${c.pro.target}</div>`:''}
        </div>`:''}`;
      list.appendChild(el);
    });
    document.querySelectorAll('#spots circle').forEach(el=>{
      el.classList.toggle('sel', el.getAttribute('data-id')===state.sel);
    });
  }
  function select(id){
    state.sel=id;
    if(state.sec!==0){ state.sec=0; document.querySelectorAll('#secSeg button').forEach(b=>b.classList.toggle('on',b.dataset.sec==='0')); }
    render();
    const el=document.getElementById('c-'+id);
    if(el) el.scrollIntoView({behavior:'smooth',block:'center'});
  }
  document.querySelectorAll('#modeSeg button').forEach(b=>b.addEventListener('click',()=>{
    state.mode=b.dataset.mode; localStorage.setItem('lm_mode',state.mode);
    document.body.classList.toggle('hide-pro', state.mode!=='pro');
    document.querySelectorAll('#modeSeg button').forEach(x=>x.classList.toggle('on',x===b));
  }));
  document.querySelectorAll('#secSeg button').forEach(b=>b.addEventListener('click',()=>{
    state.sec=+b.dataset.sec;
    document.querySelectorAll('#secSeg button').forEach(x=>x.classList.toggle('on',x===b));
    state.sel=null; render();
  }));
  document.querySelectorAll('#modeSeg button').forEach(b=>b.classList.toggle('on', b.dataset.mode===state.mode));
  render();
})();
