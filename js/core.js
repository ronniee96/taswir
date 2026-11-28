/* Taswir core: store, router, sound, confetti, toast, helpers. Zero deps. */
"use strict";

/* ---------- seeded RNG (mulberry32) ---------- */
function rng(seed){let a=seed>>>0;return function(){a|=0;a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}}

/* ---------- store ---------- */
const LS_KEY="taswir.v1";
const Store={
  state:null,
  fresh(){
    return {
      items:[], albums:[], clusters:[], moments:[],
      xp:0, level:1, streak:{count:0,last:null},
      reclaimedBytes:0, sortedCount:0,
      trash:[], // [{itemId, at:ISO}] — 30-day window per SPEC 5.10
      shareLinks:{}, // token -> {albumId, perm, expiry, passHash, comments[], reactions{}, allowUpload}
      settings:{sound:false, motion:"auto", theme:"dark"},
      batches:[], // import batches per SPEC 7.4
      scanned:false
    };
  },
  load(){
    try{const raw=localStorage.getItem(LS_KEY);this.state=raw?JSON.parse(raw):this.fresh();}
    catch(e){this.state=this.fresh();}
    (this.state.items||[]).forEach(i=>{if(!i.thumb)i.thumb=DemoLibrary.regenThumb(i);});
  },
  save(){try{
    const slim={...this.state,items:this.state.items.map(i=>i.uploaded?i:{...i,thumb:undefined})};
    localStorage.setItem(LS_KEY,JSON.stringify(slim));
  }catch(e){/* quota: meta only, thumbs regenerate from seed */}},
  item(id){return this.state.items.find(i=>i.id===id)},
  byStatus(s){return this.state.items.filter(i=>i.status===s)},
  addXp(n){
    const s=this.state, before=Math.floor(s.xp/100);
    s.xp+=n; const after=Math.floor(s.xp/100);
    if(after>before){s.level=after+1;Ui.confetti();Ui.toast(`Level ${s.level}! Cleanup legend 🏆`);Ui.sound("level");}
    Ui.updateXp();
  },
  noteSort(n){
    const s=this.state; s.sortedCount+=n;
    const miles=[100,500,1000,5000,10000];
    for(const m of miles){if(s.sortedCount-n<m&&s.sortedCount>=m){Ui.confetti();Ui.toast(`${m.toLocaleString()} photos sorted into shape 🪄`);Ui.sound("milestone");}}
    Ui.updateStreak();
  },
  touchStreak(){
    const s=this.state, today=new Date().toDateString();
    if(s.streak.last===today)return;
    const y=new Date(Date.now()-864e5).toDateString();
    s.streak.count=(s.streak.last===y)?s.streak.count+1:1;
    s.streak.last=today; Ui.updateStreak();
  },
  trashItem(id){
    const it=this.item(id); if(!it||it.status==="trashed")return;
    it.status="trashed";
    this.state.trash.push({itemId:id,at:new Date().toISOString()});
    this.state.reclaimedBytes+=it.bytes||0;
    this.touchStreak(); this.addXp(10); this.save();
    Ui.toast(`Trashed. Undo available for 30 days 💾`,"Undo",()=>this.untrash(id));
    Ui.updateReclaimed();
  },
  untrash(id){
    const it=this.item(id); if(it)it.status="undecided";
    this.state.trash=this.state.trash.filter(t=>t.itemId!==id);
    this.state.reclaimedBytes=Math.max(0,this.state.reclaimedBytes-(it?it.bytes||0:0));
    this.save(); Router.refresh();
  },
  keepItem(id){
    const it=this.item(id); if(!it)return;
    it.status="kept"; this.touchStreak(); this.addXp(3); this.save();
  },
  laterItem(id){const it=this.item(id); if(it){it.status="undecided"; this.save();}},
  albumByName(n){return this.state.albums.find(a=>a.name.toLowerCase()===n.toLowerCase())}
};

/* ---------- tiny DOM helpers ---------- */
const h=(tag,attrs,...kids)=>{
  const el=document.createElement(tag);
  if(attrs)for(const[k,v]of Object.entries(attrs)){
    if(v==null)continue;
    if(k==="class")el.className=v;
    else if(k.startsWith("on")&&typeof v==="function")el.addEventListener(k.slice(2),v);
    else if(k==="html")el.innerHTML=v;
    else el.setAttribute(k,v);
  }
  for(const k of kids){if(k==null)continue;el.append(k.nodeType?k:document.createTextNode(k));}
  return el;
};
const fmtBytes=b=>b>=1e9?(b/1e9).toFixed(2)+" GB":b>=1e6?(b/1e6).toFixed(1)+" MB":Math.round(b/1e3)+" KB";
const fmtDate=iso=>new Date(iso).toLocaleDateString(undefined,{month:"short",day:"numeric",year:"numeric"});
const esc=s=>String(s).replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));

/* ---------- UI: toast, sound, confetti, counters ---------- */
const Ui={
  toast(msg,actionLabel,action){
    const t=h("div",{class:"toast",role:"status"},msg);
    if(actionLabel){t.append(h("button",{onclick:()=>{action&&action();t.remove();}},actionLabel));}
    document.getElementById("toasts").append(t);
    setTimeout(()=>{t.style.opacity="0";t.style.transition="opacity .4s";setTimeout(()=>t.remove(),400);},actionLabel?6000:3200);
  },
  sound(kind){
    if(!Store.state.settings.sound)return;
    try{
      this._ctx=this._ctx||new (window.AudioContext||window.webkitAudioContext)();
      const c=this._ctx,o=c.createOscillator(),g=c.createGain();
      o.type="sine";o.frequency.value=kind==="trash"?180:kind==="level"?880:kind==="milestone"?660:520;
      g.gain.setValueAtTime(.08,c.currentTime);g.gain.exponentialRampToValueAtTime(.001,c.currentTime+.18);
      o.connect(g);g.connect(c.destination);o.start();o.stop(c.currentTime+.2);
    }catch(e){}
  },
  confetti(){
    if(Store.state.settings.motion==="off")return;
    const cv=document.getElementById("confetti"),ctx=cv.getContext("2d");
    cv.width=innerWidth;cv.height=innerHeight;
    const P=[];const cols=["#FF6EC7","#7C5CFC","#00E5A0","#FFD166","#FF5C72"];
    for(let i=0;i<90;i++)P.push({x:innerWidth/2,y:innerHeight/2.4,vx:(Math.random()-.5)*14,vy:Math.random()*-12-3,s:Math.random()*8+4,c:cols[i%5],r:Math.random()*Math.PI,vr:(Math.random()-.5)*.3});
    let t=0;
    (function frame(){
      ctx.clearRect(0,0,cv.width,cv.height);t++;
      P.forEach(p=>{p.x+=p.vx;p.vy+=.35;p.y+=p.vy;p.r+=p.vr;ctx.save();ctx.translate(p.x,p.y);ctx.rotate(p.r);ctx.fillStyle=p.c;ctx.fillRect(-p.s/2,-p.s/2,p.s,p.s*.6);ctx.restore();});
      if(t<90)requestAnimationFrame(frame);else ctx.clearRect(0,0,cv.width,cv.height);
    })();
  },
  updateXp(){
    const el=document.getElementById("xpfill"),lbl=document.getElementById("xplbl");
    if(!el||!Store.state)return;
    el.style.width=(Store.state.xp%100)+"%";
    if(lbl)lbl.textContent=`Lv ${Store.state.level} · ${Store.state.xp} XP`;
  },
  updateStreak(){
    const el=document.getElementById("streakpill");
    if(el)el.textContent=`🔥 ${Store.state.streak.count} day streak`;
  },
  updateReclaimed(){
    const el=document.getElementById("reclaimCount");
    if(el)el.innerHTML=`<span class="tick">${fmtBytes(Store.state.reclaimedBytes)}</span> reclaimed`;
  }
};

/* ---------- router ---------- */
const Router={
  routes:{},
  on(path,fn){this.routes[path]=fn;},
  go(p){location.hash=p;},
  refresh(){this.render();},
  render(){
    const hash=location.hash.slice(1)||"/";
    const [path,qs]=hash.split("?");
    const segs=path.split("/").filter(Boolean);
    let fn=this.routes[path],token=null;
    if(!fn&&segs[0]==="s"){fn=this.routes["/s"];token=segs[1];} // shared-album link #/s/<token>
    fn=fn||this.routes["/"];
    const app=document.getElementById("app");
    app.innerHTML="";
    app.append(fn(new URLSearchParams(qs||""),token));
    app.focus({preventScroll:true});
    document.querySelectorAll(".topnav a").forEach(a=>a.classList.toggle("active",a.getAttribute("href")==="#"+path));
    window.scrollTo({top:0});
  }
};
window.addEventListener("hashchange",()=>Router.render());

/* ---------- settings bindings ---------- */
function bindToggles(){
  const s=Store.state.settings;
  const st=document.getElementById("soundToggle"),mt=document.getElementById("motionToggle");
  st.textContent=s.sound?"🔊":"🔇"; st.setAttribute("aria-pressed",s.sound);
  mt.textContent=s.motion==="off"?"🧘":"🎞️"; mt.setAttribute("aria-pressed",s.motion==="off");
  st.onclick=()=>{s.sound=!s.sound;st.textContent=s.sound?"🔊":"🔇";st.setAttribute("aria-pressed",s.sound);Store.save();if(s.sound)Ui.sound("keep");};
  mt.onclick=()=>{s.motion=s.motion==="off"?"auto":"off";document.documentElement.dataset.motion=s.motion==="off"?"off":"auto";mt.textContent=s.motion==="off"?"🧘":"🎞️";mt.setAttribute("aria-pressed",s.motion==="off");Store.save();};
  document.documentElement.dataset.theme=s.theme;
  if(s.motion==="off")document.documentElement.dataset.motion="off";
}

/* nav */
function buildNav(){
  const links=[["/","Home"],["/connect","Connect"],["/swipe","Swipe"],["/albums","Albums"],["/duplicates","Dupes"],["/blur","Bad shots"],["/people","People"],["/timeline","Trips"],["/share","Share"],["/trash","Trash"],["/memories","For You"],["/settings","Settings"]];
  const nav=document.getElementById("topnav");nav.innerHTML="";
  links.forEach(([p,label])=>nav.append(h("a",{href:"#"+p},label)));
}
