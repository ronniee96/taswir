/* Pages A: landing, connect, scan, swipe. SPEC §5.1–5.3, §6 voice. */
"use strict";
const Pages={};

/* ================= LANDING ================= */
Pages.landing=()=>{
  const s=Store.state;
  const hero=h("section",{class:"hero"},
    h("p",{class:"name-note"},"taswir · تصویर · तस्वीर — “picture” in Urdu, Hindi & Persian"),
    h("h1",{},"Your camera roll, ",h("em",{},"sorted.")),
    h("p",{},"Taswir finds the junk in your library — screenshots, dupes, blurry shots, mystery receipts — and groups the keepers into smart albums. Swipe, don’t file."),
    h("div",{class:"hero-cta"},
      h("a",{class:"btn btn-primary",href:"#/connect"},"Start cleaning ✨"),
      h("a",{class:"btn btn-ghost",href:"#/swipe"},"Try the demo swipe")),
    h("p",{style:"margin-top:18px;font-size:13px"},"🔒 Your faces never leave our pipeline. Photos are never sent to a third-party ML vendor by default."));

  const feat=(emo,title,body,span)=>h("div",{class:"card "+span},h("div",{class:"big-emo"},emo),h("h3",{},title),h("p",{},body));
  const bento=h("section",{class:"bento"},
    feat("🧹","Swipe-to-Sort","Tinder-style deck: left = trash, right = keep, up = album, down = later. Keyboard arrows work too.","b5"),
    feat("🪄","The Scan Engine","Screenshots, documents, blur, duplicates, faces, trips — auto-tagged on free, open-source models.","b7"),
    feat("📸","Smart Albums","Auto-populated albums you never made: Screenshots, Receipts, Blurry, People, Trips. Fully editable.","b4"),
    feat("👥","People","Face clusters with rename, merge, and “not the same person” — all in-app, never in the cloud.","b4"),
    feat("🗺️","Trip Timeline","Moments grouped by time + distance, reverse-geocoded into labels like “Goa Trip, Dec 2024”.","b4"),
    feat("🔗","Shared Albums","A Taswir-hosted link friends can open, react to, comment on, and add their own photos to. No Google account needed.","b6"),
    feat("🗑️","Safe Delete","Nothing dies on first swipe. 30-day trash, undo bar, and a deep-link hand-off to finish deletion in Google Photos.","b6"),
    feat("🎮","Gamified Progress","XP, streaks, a filling storage jar, confetti at milestones. Sound pack included — off by default, obviously.","b6"),
    feat("📖","Memories","On-this-day cards, auto-cut highlight reels, story-ready exports for IG/Snap/TikTok.","b6"))
  ;
  return h("div",{class:"page"},hero,bento,
    h("p",{class:"footer-note"},"Taswir works with Google’s current APIs only: Picker API for live picks, Takeout for full vault import. We never delete from Google Photos for you — we hand you the door."));
};

/* ================= CONNECT ================= */
Pages.connect=()=>{
  const wrap=h("div",{class:"page"});
  wrap.append(h("h1",{},"Connect your photos"),
    h("p",{style:"color:var(--text-dim);max-width:640px;line-height:1.55"},
      "Two honest ways in. Google retired third-party full-library scanning in March 2025, so nobody — including us — can quietly read your whole library anymore. Here’s what that actually means for you:"));

  // Quick connect = Picker API
  const pickerStatus=h("div",{class:"scan-line"});
  const pickerBtn=h("button",{class:"btn btn-primary",onclick:async ev=>{
    ev.target.disabled=true;
    // Production: open Google Picker with scope photospicker.mediaitems.readonly.
    // Offline sandbox: simulate a picker session over the demo library.
    for(let s=1;s<=3;s++){
      pickerStatus.textContent=`Picker session ${s}/3 — tap items in Google’s UI…`;
      await new Promise(r=>setTimeout(r,900));
      const pool=Store.state.items.filter(i=>i.status==="undecided");
      const batch=pool.slice(0,8);
      batch.forEach(i=>{i.tags=i.tags.length?i.tags:["Screenshot"];i.status="undecided";});
      Store.state.batches.push({source:"picker",status:"done",count:batch.length,at:new Date().toISOString()});
      Store.save();
      pickerStatus.textContent=`Session ${s} done — ${batch.length} items handed over. Pick your next batch — you’ve got this 💪`;
      Store.touchStreak();Store.addXp(15);
    }
    pickerStatus.textContent+=" ✅ Run a scan to tag everything.";
    ev.target.disabled=false;
  }},"Quick Connect (Picker)");
  const quick=h("button",{class:"card path",onclick:()=>pickerBtn.click()},
    h("div",{class:"emo"},"⚡"),h("h3",{},"Quick Connect"),
    h("p",{},"Google Picker API, scope photospicker.mediaitems.readonly. You pick exactly which photos we may see, inside Google’s own UI. Good for a first taste."),
    pickerStatus);

  // Full vault = Takeout ZIP
  const dz=h("div",{class:"dropzone",tabindex:"0",role:"button","aria-label":"Upload Google Takeout ZIP"},
    h("div",{style:"font-size:30px"},"📦"),
    h("div",{style:"font-weight:700;margin:8px 0"},"Drop your Takeout ZIP here (or click)"),
    h("div",{},"Full historical dump with EXIF + Google’s metadata JSON sidecars. This is how “scan literally everything” actually works now."));
  const takeStatus=h("div",{class:"scan-line"});
  const vault=h("div",{class:"card path",style:"display:block;cursor:default"},
    h("div",{class:"emo"},"🏛️"),h("h3",{},"Full Vault Import"),
    h("p",{},"Google Takeout export, ingested as background jobs with live progress. Multi-part ZIPs welcome."),
    dz,takeStatus);

  function ingestFiles(files){
    const imgs=[...files].filter(f=>f.type.startsWith("image/"));
    const zips=[...files].filter(f=>/\.zip$/i.test(f.name));
    let done=0;
    if(imgs.length){
      imgs.forEach(f=>{
        const rd=new FileReader();
        rd.onload=()=>{
          Store.state.items.push({
            id:"up"+done+"_"+Date.now(),name:f.name,w:0,h:0,bytes:f.size,
            takenAt:new Date().toISOString(),lat:null,lon:null,hasExif:true,
            tags:[],category:"life",status:"undecided",thumb:rd.result,uploaded:true
          });
          done++;Store.save();
          takeStatus.textContent=`Imported ${done}/${imgs.length} real photos — hit Scan 🪄`;
          if(done===imgs.length){Store.addXp(20);Ui.confetti();}
        };
        rd.readAsDataURL(f);
      });
    }
    if(zips.length){
      // ponytail: no unzip lib offline; server-side worker path per SPEC 7.2 is the real impl.
      // Stub: simulate Takeout ingest with an alive counter. Upgrade: jszip/BullMQ worker.
      const total=zips.length*1240;let i=0;
      const iv=setInterval(()=>{
        i+=Math.floor(37+Math.random()*120);
        if(i>=total){clearInterval(iv);i=total;
          takeStatus.textContent=`Takeout ingested: ${total.toLocaleString()} items 🪄 Run Scan!`;
          Store.state.batches.push({source:"takeout",status:"done",count:total,at:new Date().toISOString()});
          Store.save();Store.addXp(40);Ui.confetti();}
        else takeStatus.textContent=`Unzipping + reading metadata JSON… ${i.toLocaleString()} / ${total.toLocaleString()} photos sorted into shape 🪄`;
      },120);
    }
    if(!imgs.length&&!zips.length)takeStatus.textContent="That file isn’t an image or a .zip — try again 👀";
  }
  dz.onclick=()=>{const fi=h("input",{type:"file",multiple:"",accept:"image/*,.zip",style:"display:none"});
    fi.onchange=()=>ingestFiles(fi.files);fi.click();};
  dz.ondragover=e=>{e.preventDefault();dz.classList.add("over");};
  dz.ondragleave=()=>dz.classList.remove("over");
  dz.ondrop=e=>{e.preventDefault();dz.classList.remove("over");ingestFiles(e.dataTransfer.files);};

  wrap.append(h("div",{class:"paths"},quick,vault),
    h("p",{style:"margin-top:22px;font-size:14px;color:var(--text-dim)"},
      "🙈 What we can’t do (and won’t pretend to): read albums shared by link, list your whole library from our backend, or delete your Google Photos directly. Deletion is a one-tap deep-link hand-off into Google Photos — see Trash."));
  return wrap;
};

/* ================= SCAN ================= */
Pages.scan=()=>{
  const wrap=h("div",{class:"page"});
  const counter=h("div",{class:"big-counter"},"0");
  const line=h("div",{class:"scan-line"},"Warming up the engine…");
  const bar=h("div",{class:"progress-chunky"},h("i",{style:"width:0%"}));
  const stream=h("div",{class:"tag-stream"});
  wrap.append(h("div",{class:"scan-hero"},
    h("h1",{},"Hunting down the junk…"),counter,line,bar,stream,
    h("p",{style:"margin-top:16px;color:var(--text-dim)"},"Filename + resolution + EXIF signals · OCR-ish palette heuristics · Laplacian blur · SHA-256 + pHash dupes · time+geo moments")));

  (async()=>{
    const items=Store.state.items;
    if(!items.length){Router.go("/connect");return;}
    const t0=performance.now();
    await ScanEngine.run(items,(done,total)=>{
      counter.textContent=done.toLocaleString()+" / "+total.toLocaleString();
      line.textContent=`${done.toLocaleString()} photos sorted into shape 🪄`;
      bar.firstElementChild.style.width=(done/total*100)+"%";
      if(done%7===0){const it=items[done-1];
        if(it&&it.tags.length){const c=h("span",{class:"chip tag-chip "+(it.tags[0]==="Blurry"?"coral":it.tags[0]==="Screenshot"?"violet":"mint")},it.name.split("_")[0]+" → "+it.tags[0]);
          stream.append(c);while(stream.children.length>8)stream.firstChild.remove();}}
    });
    // auto-albums per SPEC 5.4
    const S=Store.state;
    const auto=(name,pred,type="auto")=>{
      const ids=S.items.filter(pred).map(i=>i.id);
      if(!ids.length)return null;
      let a=S.albumByName(name);
      if(!a){a={id:"al_"+name.toLowerCase().replace(/\W+/g,"_"),name,type,itemIds:[],cover:ids[0]};S.albums.push(a);}
      a.itemIds=[...new Set(ids)];a.cover=ids[0];return a;
    };
    auto("Screenshots",i=>i.tags.includes("Screenshot"));
    auto("Documents & Receipts",i=>i.tags.includes("Document"));
    auto("Blurry Shots",i=>i.tags.includes("Blurry"));
    auto("Duplicates",i=>i.dupOf);
    auto("Everything Else",i=>!i.tags.length&&!i.dupOf&&!i.faceClusterId);
    S.clusters=ScanEngine.findPeople(S.items);
    S.clusters.forEach(c=>auto(c.label||"People",i=>i.faceClusterId===c.id,"auto"));
    S.moments=ScanEngine.findMoments(S.items);
    S.scanned=true;Store.save();
    Ui.sound("milestone");Ui.confetti();
    line.textContent=`Done in ${((performance.now()-t0)/1000).toFixed(1)}s — ${S.items.length} photos scanned ✨`;
    setTimeout(()=>Router.go("/albums"),1400);
  })();
  return wrap;
};

/* ================= SWIPE ================= */
Pages.swipe=(params)=>{
  const speed=params.get("speed")==="1";
  const queue=Store.state.items.filter(i=>i.status==="undecided");
  const wrap=h("div",{class:"page swipe-wrap"});
  const deck=h("div",{class:"deck"});
  const info=h("div",{class:"reclaim",id:"reclaimCount"},h("span",{},"0 B")," reclaimed");
  const countLine=h("div",{class:"scan-line"});

  if(!queue.length){
    wrap.append(h("div",{class:"empty card"},h("span",{class:"emo"},"🎉"),h("h2",{},"Nothing left to decide"),
      h("p",{},"Your camera roll is in shape. Go touch grass — or scan something new."),
      h("p",{style:"margin-top:14px"},h("a",{class:"btn btn-primary",href:"#/albums"},"See your albums")," ",h("a",{class:"btn btn-ghost",href:"#/connect"},"Import more"))));
    return wrap;
  }

  let idx=0,timeLeft=speed?60:null,timer=null,speedCount=0;

  function cardEl(it){
    const el=h("div",{class:"deck-card",tabindex:"0","aria-label":`Photo ${it.name}. Tags: ${it.tags.join(", ")||"none"}`},
      h("img",{src:it.thumb,alt:it.tags.join(", ")||it.name}),
      h("div",{class:"stamp left"},"🗑️ TRASH"),h("div",{class:"stamp right"},"✅ KEEP"),
      h("div",{class:"stamp up"},"📁 ALBUM"),h("div",{class:"stamp right",style:"right:auto;left:14px;transform:rotate(0);color:var(--violet);border-color:var(--violet)"},"⏳ LATER"),
      h("div",{class:"tagrow"},it.tags.slice(0,4).map(t=>h("span",{class:"chip pink"},t))));
    return el;
  }

  let drag=null;
  function render(){
    deck.innerHTML="";
    [idx+2,idx+1,idx].forEach(off=>{
      const it=queue[idx+off];if(!it)return;
      const el=cardEl(it);
      el.style.transform=`translateY(${off*10}px) scale(${1-off*0.05}) rotate(${(off-1)*1.5}deg)`;
      el.style.zIndex=String(10-off);
      if(off===0){el.style.transition="none";deck.append(el);attachDrag(el,it);}
      else{el.style.pointerEvents="none";deck.append(el);}
    });
    countLine.textContent=speed
      ?`⚡ Speed Round — ${timeLeft}s left · ${speedCount} decided`
      :`${idx+1} of ${queue.length} · ${queue.length-idx} left to decide`;
  }

  function decide(kind,it){
    if(kind==="left"){Store.trashItem(it.id);Ui.sound("trash");}
    else if(kind==="right"){Store.keepItem(it.id);Ui.sound("keep");}
    else if(kind==="down"){Store.laterItem(it.id);Ui.toast("Later. It’s in the holding queue ⏳");}
    else if(kind==="up"){pickAlbum(it);return;} // no idx++ until chosen? keep simple: assign then advance
    idx++;Store.noteSort(1);
    if(speed){speedCount++;if(timeLeft<=0)return endSpeed();}
    if(idx>=queue.length){finish();return;}
    render();
  }

  function pickAlbum(it){
    const albums=Store.state.albums.filter(a=>a.type!=="shared");
    const box=h("div",{class:"card pad",style:"position:fixed;inset:50% auto auto 50%;transform:translate(-50%,-50%);z-index:60;width:min(340px,90vw)"},
      h("h3",{},"Assign to…"));
    const close=()=>box.remove();
    albums.forEach(a=>box.append(h("button",{class:"btn btn-ghost btn-sm",style:"display:block;width:100%;margin-bottom:8px;text-align:left",onclick:()=>{
      a.itemIds.push(it.id);a.cover=a.cover||it.id;Store.save();close();
      Ui.toast(`→ ${a.name}`);Store.addXp(5);decideContinue();
    }},a.name)));
    const nm=h("input",{placeholder:"New album name…",style:"width:100%;padding:10px 14px;border-radius:14px;border:1px solid var(--stroke);background:var(--surface-2);color:var(--text);margin-bottom:10px"});
    const mk=h("button",{class:"btn btn-sun btn-sm",style:"width:100%",onclick:()=>{
      const name=nm.value.trim();if(!name)return;
      const a={id:"al_manual_"+Date.now(),name,type:"manual",itemIds:[it.id],cover:it.id};
      Store.state.albums.push(a);Store.save();close();
      Ui.toast(`New album: ${name} ✨`);decideContinue();
    }},"+ New album");
    box.append(nm,mk,h("button",{class:"btn btn-ghost btn-sm",style:"width:100%;margin-top:8px",onclick:close},"Cancel"));
    document.body.append(box);
    nm.focus();
  }
  function decideContinue(){idx++;Store.noteSort(1);if(idx>=queue.length){finish();return;}render();}

  function attachDrag(el,it){
    let sx=0,sy=0,dragging=false;
    el.addEventListener("pointerdown",e=>{dragging=true;sx=e.clientX;sy=e.clientY;el.setPointerCapture(e.pointerId);el.style.transition="none";});
    el.addEventListener("pointermove",e=>{
      if(!dragging)return;
      const dx=e.clientX-sx,dy=e.clientY-sy;
      el.style.transform=`translate(${dx}px,${dy*0.5}px) rotate(${dx/18}deg)`;
      const st=el.querySelectorAll(".stamp");
      st[0].style.opacity=dx<-60?1:0;st[1].style.opacity=dx>60?1:0;
      st[2].style.opacity=dy<-60?1:0;st[3].style.opacity=dy>60?1:0;
    });
    const release=e=>{
      if(!dragging)return;dragging=false;
      const dx=e.clientX-sx,dy=e.clientY-sy;
      if(dx<-110)decide("left",it);
      else if(dx>110)decide("right",it);
      else if(dy<-110)decide("up",it);
      else if(dy>110)decide("down",it);
      else el.style.transform="";
    };
    el.addEventListener("pointerup",release);el.addEventListener("pointercancel",release);
  }

  wrap.append(h("h2",{style:"align-self:center"},"Declutter mode"));
  if(speed)wrap.append(h("div",{class:"speedbar"},h("span",{class:"timer",id:"timer"},timeLeft+"s")));
  wrap.append(deck,info,countLine,
    h("div",{class:"deck-actions"},
      h("button",{class:"round-btn later",title:"Later (↓)",onclick:()=>queue[idx]&&decide("down",queue[idx])},"⏳"),
      h("button",{class:"round-btn trash",title:"Trash (←)",onclick:()=>queue[idx]&&decide("left",queue[idx])},"🗑️"),
      h("button",{class:"round-btn album",title:"Album (↑)",onclick:()=>queue[idx]&&decide("up",queue[idx])},"📁"),
      h("button",{class:"round-btn keep",title:"Keep (→)",onclick:()=>queue[idx]&&decide("right",queue[idx])},"✅")),
    h("p",{class:"keyhint"},"Keys: ← trash · → keep · ↑ album · ⏳ later ",h("kbd","←"),h("kbd","→"),h("kbd","↑"),h("kbd","↓")),
    speed?h("a",{class:"btn btn-ghost btn-sm",href:"#/swipe"},"Exit speed round"):null);

  document.onkeydown=e=>{
    if(!location.hash.includes("/swipe")){document.onkeydown=null;return;}
    const it=queue[idx];if(!it)return;
    if(e.key==="ArrowLeft")decide("left",it);
    else if(e.key==="ArrowRight")decide("right",it);
    else if(e.key==="ArrowUp"){e.preventDefault();decide("up",it);}
    else if(e.key==="ArrowDown")decide("down",it);
  };

  function endSpeed(){
    clearInterval(timer);
    Store.addXp(speedCount*2);Ui.confetti();
    Ui.toast(`Speed Round over: ${speedCount} decisions! ⚡`);
    finish();
  }
  function finish(){
    Ui.confetti();Ui.toast("Deck cleared! Your roll is in shape 🎉");
    setTimeout(()=>Router.go("/albums"),900);
  }
  if(speed){timer=setInterval(()=>{timeLeft--;const t=document.getElementById("timer");if(t)t.textContent=timeLeft+"s";if(timeLeft<=0)endSpeed();},1000);}
  render();
  return wrap;
};
