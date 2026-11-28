/* Pages B: albums, duplicate review, blur review, people, timeline. SPEC 5.4–5.8 */
"use strict";

/* ---------- shared bits ---------- */
function photoCell(it,extra){
  return h("div",{class:"ph",...(extra||{})},
    h("img",{src:it.thumb,alt:it.tags.join(", ")||it.name,"aria-label":it.name}),
    it.tags.length?h("div",{class:"tags"},it.tags.slice(0,3).map(t=>h("span",{class:"chip pink"},t))):null);
}
function emptyState(emo,msg,btn){
  return h("div",{class:"empty card"},h("span",{class:"emo"},emo),h("h2",{},msg),btn||null);
}

/* ---------- 5.4 smart albums ---------- */
Pages.albums=(params)=>{
  const S=Store.state;
  if(params.get("album"))return albumDetail(params.get("album"));
  const wrap=h("div",{class:"page"});
  wrap.append(h("h1",{},"Smart Albums"),
    h("p",{style:"color:var(--text-dim)"},"Auto-built from the scan. Every one is editable — the algorithm guesses, you decide."));
  if(!S.albums.length)return wrap.append(emptyState("🪄","No albums yet — run a scan first.",h("a",{class:"btn btn-primary",href:"#/scan"},"Run scan"))),wrap;
  const grid=h("div",{class:"grid"});
  S.albums.forEach(a=>{
    const cover=Store.item(a.cover)||S.items.find(i=>a.itemIds.includes(i.id));
    grid.append(h("div",{class:"album-tile",role:"link",tabindex:"0",onclick:()=>Router.go("/albums?album="+encodeURIComponent(a.name)),onkeydown:e=>{if(e.key==="Enter")Router.go("/albums?album="+encodeURIComponent(a.name));}},
      cover?h("img",{src:cover.thumb,alt:a.name}):null,
      h("div",{class:"meta"},h("b",{},a.name),h("span",{},`${a.itemIds.length} photos · ${a.type}`))));
  });
  wrap.append(grid,
    h("div",{class:"section-head"},h("div",{class:"spacer"}),
      h("button",{class:"btn btn-ghost btn-sm",onclick:()=>{
        const name=prompt("New album name?");if(!name)return;
        S.albums.push({id:"al_manual_"+Date.now(),name,type:"manual",itemIds:[],cover:null});
        Store.save();Router.refresh();
      }},"+ New album")));
  return wrap;
};

function albumDetail(name){
  const a=Store.state.albums.find(x=>x.name===name);
  const wrap=h("div",{class:"page"});
  if(!a)return wrap.append(emptyState("👀","Album not found",h("a",{class:"btn btn-ghost",href:"#/albums"},"Back"))),wrap;
  const rename=h("input",{value:a.name,style:"background:var(--surface-2);border:1px solid var(--stroke);border-radius:14px;padding:10px 14px;color:var(--text);font-size:17px;font-weight:700"});
  rename.onchange=()=>{a.name=rename.value.trim()||a.name;Store.save();Router.refresh();};
  wrap.append(h("h1",{},rename),h("p",{style:"color:var(--text-dim)"},`${a.itemIds.length} photos · ${a.type} album · fully editable`));
  const grid=h("div",{class:"photo-grid"});
  a.itemIds.map(id=>Store.item(id)).filter(Boolean).forEach(it=>{
    const cell=photoCell(it);
    const rm=h("button",{class:"chip coral",style:"position:absolute;top:6px;right:6px;z-index:2",title:"Remove from album",onclick:e=>{e.stopPropagation();
      a.itemIds=a.itemIds.filter(x=>x!==it.id);Store.save();cell.remove();}},
    "✕");
    cell.append(rm);
    cell.onclick=()=>Router.go("/swipe");
    grid.append(cell);
  });
  wrap.append(grid);
  if(!a.itemIds.length)wrap.append(h("p",{style:"color:var(--text-dim);margin-top:12px"},"Empty album. Swipe something into it ↑"));
  wrap.append(h("p",{style:"margin-top:18px"},
    h("a",{class:"btn btn-ghost btn-sm",href:"#/albums"},"← All albums")," "));
  if(a.type!=="shared")wrap.append(h("button",{class:"btn btn-primary btn-sm",onclick:()=>Router.go("/share?album="+encodeURIComponent(a.name))},"Share this album 🔗"));
  return wrap;
}

/* ---------- 5.5 duplicates ---------- */
Pages.duplicates=()=>{
  const S=Store.state;
  const wrap=h("div",{class:"page"});
  wrap.append(h("h1",{},"Duplicate & near-duplicate finder"),
    h("p",{style:"color:var(--text-dim)"},"Each cluster keeps the sharpest / highest-res copy. Everything else is pre-selected for trash. Override with a tap, confirm, done."));
  const groups=S.albumByName("Duplicates")?S.albumByName("Duplicates").itemIds.map(Store.item).filter(Boolean):[];
  // rebuild groups live from dupOf + hash
  const byHash={};S.items.forEach(i=>{(byHash[i.hash]=byHash[i.hash]||[]).push(i);});
  const exact=Object.values(byHash).filter(g=>g.length>1);
  const nearGroups={};S.items.forEach(i=>{if(i.dupOf&&i.dupOf.endsWith("-near")){(nearGroups[i.dupOf]=nearGroups[i.dupOf]||[]).push(i);}});
  const all=[...exact.map(g=>({items:g,kind:"exact"})),...Object.entries(nearGroups).map(([k,v])=>({items:[...v,S.items.find(i=>i.id===k.replace("-near",""))].filter(Boolean),kind:"near"}))];
  if(!all.length)return wrap.append(emptyState("✨","No dupes found. Your roll is squeaky clean.")),wrap;

  let saved=0;
  const savedLine=h("div",{class:"scan-line"});
  all.forEach((g,gi)=>{
    // keeper: highest Laplacian variance, tie-break bytes
    const keeper=g.items.reduce((a,b)=>((b.lv||0)+(b.bytes||0)/1e9)>(a.lv||0)+(a.bytes||0)/1e9?b:a);
    const selected=new Set(g.items.filter(i=>i.id!==keeper.id).map(i=>i.id));
    const row=h("div",{class:"card cluster-row"});
    const thumbs=h("div",{class:"thumbs"});
    g.items.forEach(it=>{
      const isKeeper=it.id===keeper.id;
      const cell=h("div",{class:"ph"+(isKeeper?" picked":selected.has(it.id)?" trashable":"")},
        h("img",{src:it.thumb,alt:it.name}),
        h("div",{class:"tags"},h("span",{class:"chip "+(isKeeper?"mint":"coral")},isKeeper?"KEEP":"TRASH")));
      cell.onclick=()=>{if(isKeeper)return;
        if(selected.has(it.id)){selected.delete(it.id);cell.className="ph";}
        else{selected.add(it.id);cell.className="ph trashable";}};
      cell.title=it.name+(isKeeper?" (sharpest)":"");
      thumbs.append(cell);
    });
    const btn=h("button",{class:"btn btn-coral btn-sm",onclick:()=>{
      selected.forEach(id=>Store.trashItem(id));
      saved+=selected.size;savedLine.textContent=`${saved} dupes trashed (undoable 30 days)`;
      row.style.opacity=".3";btn.disabled=true;btn.textContent="Done ✓";
    }},"Trash "+Math.max(0,g.items.length-1)+" · keep 1");
    row.append(thumbs,h("div",{class:"info"},h("h3",{},(g.kind==="exact"?"Exact copies":"Near copies")+" ×"+g.items.length),h("p",{},`Sharpest kept: ${keeper.name}`)),btn);
    wrap.append(row);
  });
  wrap.append(savedLine);
  return wrap;
};

/* ---------- 5.6 blur & bad-shot review ---------- */
Pages.blur=()=>{
  const S=Store.state;
  const wrap=h("div",{class:"page"});
  const slider=h("input",{type:"range",min:"10",max:"400",value:ScanEngine.BLUR_THRESHOLD,style:"accent-color:var(--pink);width:220px"});
  const out=h("b",{},String(ScanEngine.BLUR_THRESHOLD));
  slider.oninput=()=>{out.textContent=slider.value;renderList(+slider.value);};
  wrap.append(h("h1",{},"Blur & bad-shot detector"),
    h("p",{style:"color:var(--text-dim)"},"Laplacian variance under the line = blurry. Histogram extremes = over/under-exposed. Tune the line, then review."),
    h("div",{class:"card pad",style:"margin-top:14px;display:flex;gap:14px;align-items:center"},
      h("span",{},"Blur threshold:"),slider,h("span",{},out)));
  const list=h("div",{});
  wrap.append(list);
  async function renderList(thresh){
    list.innerHTML="";
    const flagged=[];
    for(const it of S.items){
      const lv=it.lv??await ScanEngine.laplacianVar(it.thumb);
      if(lv<thresh||it.tags.includes("Overexposed")||it.tags.includes("Underexposed"))flagged.push(it);
    }
    if(!flagged.length){list.append(emptyState("🎯","Nothing blurry at this threshold. Sharp eyes only."));return;}
    flagged.forEach(it=>{
      const row=h("div",{class:"card cluster-row"},
        h("img",{src:it.thumb,style:"width:96px;height:96px;border-radius:14px;object-fit:cover"}),
        h("div",{class:"info"},h("h3",{},it.name),h("p",{},`Laplacian ${Math.round(it.lv||0)} · ${it.tags.filter(t=>/Blur|expos/i.test(t)).join(", ")}`)),
        h("button",{class:"btn btn-mint btn-sm",onclick:()=>{it.tags=it.tags.filter(t=>t!=="Blurry"&&t!=="Overexposed"&&t!=="Underexposed");Store.keepItem(it.id);Store.save();row.remove();Ui.toast("Kept! Tag removed 🎯");}},"Actually fine — keep"),
        h("button",{class:"btn btn-coral btn-sm",onclick:()=>{Store.trashItem(it.id);row.remove();}},"Trash it"));
      list.append(row);
    });
  }
  renderList(ScanEngine.BLUR_THRESHOLD);
  return wrap;
};

/* ---------- 5.7 people ---------- */
Pages.people=(params)=>{
  const S=Store.state;
  const wrap=h("div",{class:"page"});
  const cid=params.get("person");
  if(!S.clusters.length)return wrap.append(h("h1",{},"People"),emptyState("👀","No faces clustered yet — run a scan first.",h("a",{class:"btn btn-primary",href:"#/scan"},"Run scan"))),wrap;

  if(cid){
    const c=S.clusters.find(x=>x.id===cid);
    if(!c)return wrap.append(emptyState("👀","Person not found",h("a",{class:"btn btn-ghost",href:"#/people"},"Back"))),wrap;
    const nameIn=h("input",{value:c.label,style:"background:var(--surface-2);border:1px solid var(--stroke);border-radius:14px;padding:10px 14px;color:var(--text);font-size:17px;font-weight:700"});
    nameIn.onchange=()=>{c.label=nameIn.value.trim()||c.label;Store.save();};
    wrap.append(h("h1",{},nameIn),h("p",{style:"color:var(--text-dim)"},`${c.itemIds.length} photos · rename, merge, or split`));
    const others=S.clusters.filter(x=>x.id!==cid);
    if(others.length){
      const sel=h("select",{style:"background:var(--surface-2);border:1px solid var(--stroke);border-radius:14px;padding:10px 14px;color:var(--text)"},
        h("option",{value:""},"Merge into…"),others.map(o=>h("option",{value:o.id},o.label)));
      sel.onchange=()=>{if(!sel.value)return;const t=S.clusters.find(x=>x.id===sel.value);
        t.itemIds=[...new Set([...t.itemIds,...c.itemIds])];c.itemIds=[];S.clusters=S.clusters.filter(x=>x.id!==cid);
        S.items.forEach(i=>{if(i.faceClusterId===cid)i.faceClusterId=t.id;});
        Store.save();Ui.confetti();Router.go("/people");};
      wrap.append(h("div",{style:"margin:14px 0;display:flex;gap:10px;align-items:center"},sel,h("span",{style:"color:var(--text-dim);font-size:13px"},"same person?")));
    }
    const grid=h("div",{class:"photo-grid"});
    c.itemIds.map(Store.item).filter(Boolean).forEach(it=>{
      const cell=photoCell(it);
      const split=h("button",{class:"chip sun",style:"position:absolute;top:6px;right:6px;z-index:2",title:"Split out of this person",onclick:e=>{e.stopPropagation();
        it.faceClusterId=null;c.itemIds=c.itemIds.filter(x=>x!==it.id);Store.save();cell.remove();Ui.toast("Split out — no longer in this cluster");}},"↗");
      cell.append(split);grid.append(cell);
    });
    wrap.append(grid);
    wrap.append(h("p",{style:"margin-top:16px"},h("a",{class:"btn btn-ghost btn-sm",href:"#/people"},"← All people")));
    return wrap;
  }

  wrap.append(h("h1",{},"People"),h("p",{style:"color:var(--text-dim)"},"Faces never leave our pipeline. Rename, merge, split — all in-app."));
  const grid=h("div",{class:"people-grid"});
  S.clusters.forEach(c=>{
    const imgs=c.itemIds.slice(0,3).map(Store.item).filter(Boolean);
    grid.append(h("div",{class:"card person-tile",role:"link",tabindex:"0",onclick:()=>Router.go("/people?person="+c.id),onkeydown:e=>{if(e.key==="Enter")Router.go("/people?person="+c.id);}},
      h("div",{class:"face-stack"},imgs.map(it=>h("img",{src:it.thumb,alt:c.label}))),
      h("b",{},c.label),h("div",{style:"color:var(--text-dim);font-size:13px"},`${c.itemIds.length} photos`)));
  });
  wrap.append(grid);
  return wrap;
};

/* ---------- 5.8 trip & event timeline ---------- */
Pages.timeline=()=>{
  const S=Store.state;
  const wrap=h("div",{class:"page"});
  wrap.append(h("h1",{},"Trips & Events"),h("p",{style:"color:var(--text-dim)"},"Moments grouped by 48h + 50km. Labels reverse-geocoded (offline table now, OSM Nominatim live)."));
  if(!S.moments.length)return wrap.append(emptyState("🗺️","No moments yet — scan something with dates & places.",h("a",{class:"btn btn-primary",href:"#/scan"},"Run scan"))),wrap;
  const tl=h("div",{class:"timeline"});
  S.moments.forEach(m=>{
    const cover=Store.item(m.cover)||Store.item(m.itemIds[0]);
    const card=h("div",{class:"moment",tabindex:"0",role:"button","aria-label":m.label},
      cover?h("img",{src:cover.thumb,alt:m.label}):null,
      h("div",{class:"meta"},h("b",{},m.label),h("div",{style:"font-size:12.5px;opacity:.8"},`${m.itemIds.length} photos · ${fmtDate(m.start)}–${fmtDate(m.end)}`)),
      h("div",{style:"position:absolute;top:10px;right:10px"},h("span",{class:"chip sun"},"🎬 reel")));
    card.onclick=()=>highlightReel(m);
    tl.append(card);
  });
  wrap.append(tl);
  return wrap;
};

function highlightReel(m){
  const photos=m.itemIds.map(Store.item).filter(Boolean);
  const box=h("div",{class:"card pad",style:"position:fixed;inset:50% auto auto 50%;transform:translate(-50%,-50%);z-index:60;width:min(420px,92vw);text-align:center"},
    h("h3",{},m.label),h("p",{style:"color:var(--text-dim);font-size:13px"},"Auto-cut highlight reel · best shots by sharpness + smiles + reactions"),
    h("img",{id:"reelImg",src:photos[0].thumb,style:"width:100%;border-radius:18px;margin-top:10px"}),
    h("p",{id:"reelCap",style:"margin-top:8px;font-family:var(--font-display)"},`1 / ${photos.length}`),
    h("div",{style:"display:flex;gap:10px;margin-top:12px"},
      h("button",{class:"btn btn-sun btn-sm",onclick:e=>exportStory(photos[0],m.label)},"Story-ready export 📤"),
      h("button",{class:"btn btn-ghost btn-sm",onclick:()=>box.remove()},"Close")));
  document.body.append(box);
  let i=0;
  const iv=setInterval(()=>{
    if(!document.body.contains(box)){clearInterval(iv);return;}
    i=(i+1)%photos.length;
    box.querySelector("#reelImg").src=photos[i].thumb;
    box.querySelector("#reelCap").textContent=`${i+1} / ${photos.length}`;
  },900);
}

/* story card export: real canvas render, 1080x1920, downloads PNG */
function exportStory(it,label){
  const c=document.createElement("canvas");c.width=1080;c.height=1920;
  const g=c.getContext("2d");
  const im=new Image();
  im.onload=()=>{
    g.drawImage(im,0,0,1080,1920);
    g.fillStyle="rgba(18,16,28,.55)";g.fillRect(0,1500,1080,420);
    g.fillStyle="#F5F0FF";g.font="700 64px system-ui";g.textAlign="left";
    g.fillText(label,60,1620);
    g.fillStyle="#FFD166";g.font="700 40px system-ui";
    g.fillText("made with taswir ✨",60,1700);
    const a=h("a",{href:c.toDataURL("image/png"),download:"taswir-story.png"});
    a.click();Ui.toast("Story card downloaded 📤");
  };
  im.src=it.thumb;
}
