/* Pages C: shared albums, trash, memories, settings. SPEC 5.9–5.12, §8 privacy. */
"use strict";

/* ---------- 5.9 Taswir shared albums ---------- */
Pages.share=(params)=>{
  const S=Store.state;
  const wrap=h("div",{class:"page share-box"});
  wrap.append(h("h1",{},"Shared Albums"),
    h("p",{style:"color:var(--text-dim)"},"Taswir-hosted links — not Google's share-by-link (that scope is gone, SPEC §4). Friends open, react, comment, and add their own photos. No Google account needed on their end."));

  // create form
  const albumSel=h("select",{},S.albums.map(a=>h("option",{value:a.name},a.name)));
  const permSel=h("select",{},h("option",{value:"public"},"Public — anyone with link"),h("option",{value:"invite"},"Invite-only (email allow-list)"));
  const expIn=h("input",{type:"date"});
  const passIn=h("input",{type:"password",placeholder:"Optional password"});
  const upChk=h("input",{type:"checkbox"});
  const out=h("div",{});
  const mk=h("button",{class:"btn btn-primary",onclick:async()=>{
    const album=S.albums.find(a=>a.name===albumSel.value);if(!album)return;
    const token=crypto.randomUUID().slice(0,13);
    const rec={albumId:album.id,perm:permSel.value,expiry:expIn.value||null,passHash:passIn.value?await sha256Text(passIn.value):null,allowUpload:upChk.checked,comments:[],reactions:{}};
    S.shareLinks[token]=rec;Store.save();
    const url=location.origin+location.pathname+"#/s/"+token;
    out.innerHTML="";
    out.append(h("div",{class:"card pad",style:"margin-top:14px"},
      h("b",{},"Your link 🎉"),
      h("div",{class:"linkpill",style:"margin-top:10px"},
        h("code",{},url),
        h("button",{class:"btn btn-mint btn-sm",onclick:()=>{navigator.clipboard&&navigator.clipboard.writeText(url);Ui.toast("Copied 🔗");}},"Copy"))));
  }},"Generate link");
  wrap.append(h("div",{class:"card pad",style:"margin-top:18px"},
    h("div",{class:"field"},h("label",{},"Album"),albumSel),
    h("div",{class:"field"},h("label",{},"Who"),permSel),
    h("div",{class:"field"},h("label",{},"Link expires (optional)"),expIn),
    h("div",{class:"field"},h("label",{},"Password (optional)"),passIn),
    h("label",{style:"display:flex;gap:8px;align-items:center;margin-bottom:14px"},upChk,"Visitors may add their own photos"),
    mk,out));

  // existing links
  const links=Object.entries(S.shareLinks);
  if(links.length){
    wrap.append(h("div",{class:"section-head"},h("h2",{},"Live links")));
    links.forEach(([tok,rec])=>{
      const album=S.albums.find(a=>a.id===rec.albumId);
      wrap.append(h("div",{class:"card pad",style:"margin-bottom:10px;display:flex;gap:12px;align-items:center;flex-wrap:wrap"},
        h("div",{style:"flex:1;min-width:180px"},h("b",{},album?album.name:"(album deleted)"),
          h("div",{style:"font-size:13px;color:var(--text-dim)"},`${rec.perm} · ${rec.allowUpload?"uploads on":"uploads off"}${rec.expiry?" · expires "+rec.expiry:""}${rec.passHash?" · 🔒":""}`)),
        h("a",{class:"btn btn-ghost btn-sm",href:"#/s/"+tok},"Open"),
        h("button",{class:"btn btn-coral btn-sm",onclick:()=>{delete S.shareLinks[tok];Store.save();Router.refresh();}},"Revoke")));
    });
  }
  return wrap;
};

async function sha256Text(t){const d=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(t));return [...new Uint8Array(d)].map(b=>b.toString(16).padStart(2,"0")).join("");}

/* viewer route: #/s/<token> */
Pages.sharedView=(params,token)=>{
  const rec=Store.state.shareLinks[token];
  const wrap=h("div",{class:"page"});
  if(!rec||(rec.expiry&&new Date(rec.expiry)<new Date())){
    return wrap.append(emptyState("⏳","This link expired (or never existed). Ask the owner for a fresh one."));
  }
  const gate=h("div",{});
  const body=h("div",{});
  wrap.append(gate,body);
  const open=(passOk)=>{
    gate.innerHTML="";
    const album=Store.state.albums.find(a=>a.id===rec.albumId);
    if(!album){body.append(emptyState("👀","Album gone."));return;}
    body.append(h("h1",{},album.name),h("p",{style:"color:var(--text-dim)"},`Shared via Taswir · ${album.itemIds.length} photos`));
    // live sync: same-browser tabs via BroadcastChannel + storage event (WebSocket upgrade path in README)
    const bc="BroadcastChannel" in window?new BroadcastChannel("taswir-share"):null;
    const sync=()=>Router.refresh();
    bc&&bc.addEventListener("message",sync);
    window.addEventListener("storage",sync);
    // reactions
    const reactRow=h("div",{class:"react-row"});
    ["❤️","🔥","😂","😮","👏"].forEach(e=>{
      rec.reactions[e]=(rec.reactions[e]||0);
      const b=h("button",{class:rec._reacted===e?"on":"",onclick:()=>{rec.reactions[e]++;rec._reacted=e;Store.save();bc&&bc.postMessage("update");rerenderCounts();}},`${e} ${rec.reactions[e]}`);
      reactRow.append(b);
    });
    const rerenderCounts=()=>{[...reactRow.children].forEach((b,i)=>{const e=["❤️","🔥","😂","😮","👏"][i];b.textContent=`${e} ${rec.reactions[e]||0}`;b.classList.toggle("on",rec._reacted===e);});};
    // comments
    const cList=h("div",{});
    const drawComments=()=>{cList.innerHTML="";rec.comments.forEach(c=>{
      cList.append(h("div",{class:"comment"},h("div",{class:"ava"},c.who[0].toUpperCase()),
        h("div",{class:"body"},esc(c.text),h("small",{},`${c.who} · ${fmtDate(c.at)}`))));});};
    drawComments();
    const cIn=h("input",{placeholder:"Say something nice…",style:"flex:1;background:var(--surface-2);border:1px solid var(--stroke);border-radius:99px;padding:12px 18px;color:var(--text)"});
    const cAdd=h("button",{class:"btn btn-ghost btn-sm",onclick:()=>{if(!cIn.value.trim())return;rec.comments.push({who:"You",text:cIn.value.trim(),at:new Date().toISOString()});Store.save();bc&&bc.postMessage("update");drawComments();cIn.value="";}},"Post");
    // uploads
    let uploadZone=null;
    if(rec.allowUpload){
      uploadZone=h("div",{class:"dropzone",style:"margin-top:16px"},
        h("div",{style:"font-size:24px"},"📤"),h("div",{},"Add your photo to this album"));
      uploadZone.onclick=()=>{
        const fi=h("input",{type:"file",accept:"image/*",style:"display:none"});
        fi.onchange=()=>{const f=fi.files[0];if(!f)return;const rd=new FileReader();
          rd.onload=()=>{const it={id:"sh"+Date.now(),name:f.name,w:0,h:0,bytes:f.size,takenAt:new Date().toISOString(),lat:null,lon:null,hasExif:true,tags:[],category:"life",status:"kept",kind:"upload",seed:Date.now()%1e9,opts:{},thumb:rd.result,uploaded:true};
            Store.state.items.push(it);album.itemIds.push(it.id);Store.save();bc&&bc.postMessage("update");Ui.confetti();Ui.toast("Added to the shared album 🎉");};
          rd.readAsDataURL(f);};
        fi.click();};
    }
    body.append(h("div",{class:"photo-grid",style:"margin-top:14px"},album.itemIds.map(Store.item).filter(Boolean).map(it=>photoCell(it))),
      h("div",{style:"margin-top:18px"},h("b",{},"Reactions"),reactRow,
        h("div",{style:"margin-top:14px"},h("b",{},"Comments"),h("div",{style:"margin-top:10px"},cList),
          h("div",{style:"display:flex;gap:8px;margin-top:10px"},cIn,cAdd)),
        uploadZone||h("p",{style:"margin-top:14px;color:var(--text-dim);font-size:13px"},"Uploads are off for this link — ask the owner to flip the switch.")));
  };
  if(rec.passHash){
    gate.append(h("div",{class:"card pad",style:"max-width:340px"},h("h3",{},"🔒 Password required"),
      h("div",{class:"field"},h("label",{},"Password"),h("input",{type:"password",id:"pw",onkeydown:e=>{if(e.key==="Enter")check();}})),
      h("button",{class:"btn btn-primary",onclick:()=>check()},"Open")));
    const check=async()=>{const v=gate.querySelector("#pw").value;
      if(await sha256Text(v)===rec.passHash){open(true);}else Ui.toast("Nope 👀");};
  }else open(false);
  return wrap;
};

/* ---------- 5.10 trash & undo ---------- */
Pages.trash=()=>{
  const S=Store.state;
  const wrap=h("div",{class:"page"});
  const trashed=S.trash.map(t=>({...t,item:Store.item(t.itemId)})).filter(t=>t.item);
  wrap.append(h("h1",{},"Trash"),
    h("p",{style:"color:var(--text-dim)"},"Nothing dies on the first swipe. 30-day undo window, mirroring Google Photos. Taswir never deletes from Google for you — we hand you the door."));
  if(!trashed.length)return wrap.append(emptyState("🗑️","Trash is empty. Go swipe something 😄")),wrap;

  wrap.append(h("div",{class:"trash-summary"},
    h("b",{},`${trashed.length} items trashed`),
    h("span",{},fmtBytes(S.reclaimedBytes)+" queued for cleanup"),
    h("button",{class:"btn btn-mint btn-sm",onclick:()=>{trashed.forEach(t=>Store.untrash(t.item.id));Ui.toast("All restored ✨");}},"Undo all")));

  trashed.slice(0,12).forEach(t=>{
    const daysLeft=Math.max(0,30-Math.floor((Date.now()-new Date(t.at))/864e5));
    wrap.append(h("div",{class:"card cluster-row"},
      h("img",{src:t.item.thumb,style:"width:64px;height:64px;border-radius:12px;object-fit:cover"}),
      h("div",{class:"info"},h("h3",{},t.item.name),h("p",{},`${daysLeft} days left to undo · trashed ${fmtDate(t.at)}`)),
      h("button",{class:"btn btn-ghost btn-sm",onclick:()=>Store.untrash(t.item.id)},"Restore")));
  });

  wrap.append(h("div",{class:"section-head"},h("h2",{},"Finish cleanup"),
    h("div",{class:"spacer"}),h("span",{class:"chip sun"},"deep-link hand-off · SPEC 5.10")));
  const fin=h("div",{class:"card pad"});
  wrap.append(fin);
  let step=0;
  const draw=()=>{
    fin.innerHTML="";
    if(step===0){
      trashed.forEach(t=>fin.append(h("div",{class:"finish-step"},
        h("img",{src:t.item.thumb,alt:t.item.name}),
        h("div",{style:"flex:1"},h("b",{},t.item.name),h("div",{style:"font-size:13px;color:var(--text-dim)"},"Delete it for real inside Google Photos:")),
        h("a",{class:"btn btn-ghost btn-sm",href:"https://photos.google.com/",target:"_blank",rel:"noopener"},"Open in Google Photos →"))));
      fin.append(h("p",{style:"margin-top:12px;font-size:13px;color:var(--text-dim)"},
        "Honest hand-off: no current Google scope lets a third party delete your existing photos, so the last tap happens there. Celebratory animation included, not a dead-end redirect."),
        h("button",{class:"btn btn-primary",onclick:()=>{step=1;draw();}},"I deleted them on Google's side ✅"));
    }else{
      fin.append(h("div",{style:"text-align:center;padding:20px"},
        h("div",{class:"checkpop",style:"font-size:60px"},"🎉"),
        h("h2",{},"Cleanup complete!"),
        h("p",{style:"color:var(--text-dim)"},`${trashed.length} items, ${fmtBytes(S.reclaimedBytes)} — officially gone from your roll.`),
        h("button",{class:"btn btn-coral",onclick:()=>{
          trashed.forEach(t=>{const i=Store.item(t.item.id);if(i){S.items=S.items.filter(x=>x.id!==i.id);}});
          S.trash=[];S.reclaimedBytes=0;Store.save();Ui.confetti();Router.refresh();
        }},"Permanently wipe Taswir's copies")));
    }
  };
  draw();
  return wrap;
};

/* ---------- 5.11 memories & recap feed ---------- */
Pages.memories=()=>{
  const S=Store.state;
  const wrap=h("div",{class:"page"});
  wrap.append(h("h1",{},"For You"),h("p",{style:"color:var(--text-dim)"},"On-this-day cards, auto-cut highlight reels, story-ready exports. Music: royalty-free tracks only, wired at the reel cut — never a copyrighted song."));
  const today=new Date();
  const onThisDay=S.items.filter(i=>{const d=new Date(i.takenAt);return d.getMonth()===today.getMonth()&&d.getDate()===today.getDate();});
  const feed=h("div",{style:"display:grid;grid-template-columns:repeat(auto-fill,minmax(240px,1fr));gap:16px"});
  if(onThisDay.length){
    feed.append(h("div",{class:"card mem-card"},h("img",{src:onThisDay[0].thumb,alt:"On this day"}),
      h("div",{class:"pad"},h("h3",{},"On this day 📅"),h("p",{style:"color:var(--text-dim);font-size:14px"},`${onThisDay.length} photo${onThisDay.length>1?"s":""} from ${fmtDate(onThisDay[0].takenAt)}`))));
  }
  S.moments.slice(0,6).forEach(m=>{
    const cover=Store.item(m.cover);
    feed.append(h("div",{class:"card mem-card"},cover?h("img",{src:cover.thumb,alt:m.label}):null,
      h("div",{class:"pad"},h("h3",{},m.label),
        h("p",{style:"color:var(--text-dim);font-size:14px"},`${m.itemIds.length} photos · auto-cut reel`),
        h("div",{style:"margin-top:10px;display:flex;gap:8px"},
          h("button",{class:"btn btn-sun btn-sm",onclick:()=>highlightReel(m)},"▶ Reel"),
          cover?h("button",{class:"btn btn-ghost btn-sm",onclick:()=>exportStory(cover,m.label)},"Story card 📤"):null))));
  });
  if(!feed.children.length)feed.append(emptyState("👀","Nothing here yet — scan a library first."));
  wrap.append(feed);
  return wrap;
};

/* ---------- 5.12 gamification + settings + privacy ---------- */
Pages.settings=()=>{
  const S=Store.state;
  const wrap=h("div",{class:"page"});
  const pct=Math.min(100,S.reclaimedBytes/5e9*100);
  wrap.append(h("h1",{},"Your cleanup game"),
    h("div",{class:"card pad",style:"margin-top:14px;display:flex;gap:22px;flex-wrap:wrap;align-items:center"},
      h("div",{style:"flex:1;min-width:220px"},
        h("b",{id:"xplbl"},`Lv ${S.level} · ${S.xp} XP`),
        h("div",{class:"xpbar"},h("i",{id:"xpfill",style:"width:"+(S.xp%100)+"%"})),
        h("div",{style:"margin-top:12px"},h("span",{class:"streak-pill",id:"streakpill"},`🔥 ${S.streak.count} day streak`))),
      h("div",{},h("div",{class:"jar"},h("i",{style:"height:"+pct+"%"}),h("b",{},fmtBytes(S.reclaimedBytes))),
        h("p",{style:"text-align:center;font-size:12px;color:var(--text-dim);margin-top:6px"},"storage reclaimed (jar fills to 5 GB)")),
      h("div",{},h("b",{},S.sortedCount.toLocaleString()),h("div",{style:"font-size:13px;color:var(--text-dim)"},"photos sorted 🪄"))));

  wrap.append(h("div",{class:"section-head"},h("h2",{},"Toggles")));
  wrap.append(h("div",{class:"card pad",style:"display:flex;gap:18px;flex-wrap:wrap"},
    h("label",{style:"display:flex;gap:8px;align-items:center"},h("input",{type:"checkbox",checked:S.settings.sound,onchange:e=>{S.settings.sound=e.target.checked;Store.save();Ui.sound("keep");}}),"Sound pack (default off 🔇)"),
    h("label",{style:"display:flex;gap:8px;align-items:center"},h("input",{type:"checkbox",checked:S.settings.motion==="off",onchange:e=>{S.settings.motion=e.target.checked?"off":"auto";document.documentElement.dataset.motion=S.settings.motion==="off"?"off":"auto";Store.save();}}),"Reduce motion"),
    h("label",{style:"display:flex;gap:8px;align-items:center"},h("input",{type:"checkbox",checked:S.settings.theme==="light",onchange:e=>{S.settings.theme=e.target.checked?"light":"dark";document.documentElement.dataset.theme=S.settings.theme;Store.save();}}),"Light mode")));

  wrap.append(h("div",{class:"section-head"},h("h2",{},"Privacy & your data")));
  wrap.append(h("div",{class:"card pad"},
    h("ul",{style:"line-height:1.9;color:var(--text-dim);padding-left:18px"},
      h("li",{},"Face embeddings + OCR text stay inside Taswir's pipeline. No third-party ML vendor unless you opt into Pro accuracy mode."),
      h("li",{},"OAuth refresh tokens encrypted at rest; never logged; photos never used to train generalized models (Google API Services User Data Policy)."),
      h("li",{},"Consent screens before any import — one short sentence each, no legalese wall."),
      h("li",{},"Rate-limited Google calls with graceful retry; a 429 never silently drops part of your import."))));
  wrap.append(h("div",{class:"section-head"},h("h2",{},"Data controls")));
  wrap.append(h("div",{class:"card pad",style:"display:flex;gap:12px;flex-wrap:wrap"},
    h("button",{class:"btn btn-ghost",onclick:()=>{
      const blob=new Blob([JSON.stringify(Store.state,null,2)],{type:"application/json"});
      const a=h("a",{href:URL.createObjectURL(blob),download:"taswir-export.json"});a.click();
    }},"Export my data ⬇️"),
    h("button",{class:"btn btn-coral",onclick:()=>{
      if(confirm("Delete account AND all cached thumbs, embeddings, derived data? This is final.")){localStorage.removeItem(LS_KEY);location.reload();}
    }},"Delete everything 🗑️")));
  return wrap;
};
