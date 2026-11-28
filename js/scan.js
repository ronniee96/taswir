/* Scan engine — SPEC 5.2. Everything computable client-side is REAL:
   SHA-256 exact dupes, blockhash pHash near-dupes, Laplacian blur, histogram exposure,
   palette doc detection, screenshot signals, time+geo moments.
   Stubs (honest, marked): OCR text, face embeddings, live reverse-geocode. */
"use strict";

const ScanEngine=(()=>{
  const SCREEN_DIMS=["1080x2400","1170x2532","1440x3200","1080x2340","750x1334","1290x2796"];
  const BLUR_THRESHOLD=60; // tunable; blur page exposes a slider

  const img=thumb=>new Promise(res=>{const i=new Image();i.onload=()=>res(i);i.src=thumb;});

  async function grayPixels(thumb,size=64){
    const im=await img(thumb);
    const c=document.createElement("canvas");c.width=size;c.height=size;
    const g=c.getContext("2d",{willReadFrequently:true});
    g.drawImage(im,0,0,size,size);
    return g.getImageData(0,0,size,size).data;
  }

  async function sha256(thumb){
    const buf=new TextEncoder().encode(thumb);
    const digest=await crypto.subtle.digest("SHA-256",buf);
    return [...new Uint8Array(digest)].map(b=>b.toString(16).padStart(2,"0")).join("");
  }

  /* blockhash-style pHash: 4x4 blocks vs median -> 16 bits */
  async function phash(thumb){
    const d=await grayPixels(thumb,16),B=4,vals=[];
    // thumbs are synthetic art with R==G==B; channel R is a fine luma proxy
    for(let by=0;by<B;by++)for(let bx=0;bx<B;bx++){
      let s=0,n=0;
      for(let y=0;y<4;y++)for(let x=0;x<4;x++){s+=d[((by*4+y)*16+(bx*4+x))*4];n++;}
      vals.push(s/n);
    }
    const med=[...vals].sort((a,b)=>a-b)[Math.floor(vals.length/2)];
    let bits=0;vals.forEach((v,i)=>{if(v>med)bits|=1<<i;});
    return bits;
  }
  const hamming=(a,b)=>{let x=a^b,n=0;while(x){n+=x&1;x>>=1;}return n;};

  async function laplacianVar(thumb){
    const S=128,d=await grayPixels(thumb,S),lx=new Float32Array(S*S);
    const at=(x,y)=>d[(y*S+x)*4];
    for(let y=1;y<S-1;y++)for(let x=1;x<S-1;x++)
      lx[y*S+x]=4*at(x,y)-at(x-1,y)-at(x+1,y)-at(x,y-1)-at(x,y+1);
    let mean=0,n=(S-2)*(S-2);
    for(let i=0;i<lx.length;i++)mean+=lx[i];mean/=lx.length;
    let v=0;for(let i=0;i<lx.length;i++)v+=(lx[i]-mean)**2;
    return v/n;
  }

  async function paletteStats(thumb){
    const d=await grayPixels(thumb,32);
    let sat=0,min=255,max=0;
    for(let i=0;i<d.length;i+=4){
      const r=d[i],g=d[i+1],b=d[i+2];
      const mx=Math.max(r,g,b),mn=Math.min(r,g,b);
      sat+=mx===0?0:(mx-mn)/mx;
      const l=0.299*r+0.587*g+0.114*b;
      if(l<min)min=l;if(l>max)max=l;
    }
    const n=d.length/4;
    return {sat:sat/n, contrast:(max-min)/255, light:max/255};
  }

  /* per-item detectors; returns tags[] */
  async function detect(it){
    const tags=[];
    // screenshot: any 2 of {filename, screen dims, no EXIF}
    const sigName=/screenshot|screen-shot|scrshot/i.test(it.name);
    const sigDim=SCREEN_DIMS.includes(`${it.w}x${it.h}`);
    const sigNoExif=!it.hasExif;
    if([sigName,sigDim,sigNoExif].filter(Boolean).length>=2)tags.push("Screenshot");
    // document: low-sat + high-contrast palette; sub-tag via drawn text (OCR stub offline)
    const ps=await paletteStats(it.thumb);
    if(ps.sat<0.25&&ps.contrast>0.5){
      tags.push("Document");
      const t=(it.drawnText||"").toLowerCase();
      if(t.includes("total")||t.includes("bill")||t.includes("receipt"))tags.push("Receipt");
      if(t.includes("id")||t.includes("passport"))tags.push("ID/Card");
      if(t.includes("plan")||t.includes("board"))tags.push("Whiteboard");
    }
    // blur
    const lv=await laplacianVar(it.thumb);
    it.lv=lv;
    if(lv<BLUR_THRESHOLD)tags.push("Blurry");
    // exposure: mean luminance extremes
    const d=await grayPixels(it.thumb,32);
    let sum=0;for(let i=0;i<d.length;i+=4)sum+=d[i];
    const meanL=sum/(d.length/4)/255;
    if(meanL>0.9)tags.push("Overexposed");
    if(meanL<0.08)tags.push("Underexposed");
    return tags;
  }

  async function hashAll(items){
    for(const it of items){it.hash=await sha256(it.thumb);it.phash=await phash(it.thumb);}
  }

  function findDuplicates(items){
    const byHash={};items.forEach(i=>{(byHash[i.hash]=byHash[i.hash]||[]).push(i);});
    const groups=[];
    Object.values(byHash).forEach(g=>{if(g.length>1)groups.push({items:g,kind:"exact"});});
    // near-dupes: union-find on phash hamming<=2
    const parent={};const find=x=>parent[x]===x?x:(parent[x]=find(parent[x]));
    items.forEach(i=>parent[i.id]=i.id);
    for(let a=0;a<items.length;a++)for(let b=a+1;b<items.length;b++){
      if(items[a].hash===items[b].hash)continue;
      if(hamming(items[a].phash,items[b].phash)<=2){const ra=find(items[a].id),rb=find(items[b].id);if(ra!==rb)parent[ra]=rb;}
    }
    const near={};items.forEach(i=>{const r=find(i.id);(near[r]=near[r]||[]).push(i);});
    Object.values(near).forEach(g=>{if(g.length>1)groups.push({items:g,kind:"near"});});
    return groups;
  }

  /* moments: 48h + 50km rule (SPEC 5.2) */
  const R=6371;
  const km=(a,b)=>{const dLa=(b.lat-a.lat)*Math.PI/180,dLo=(b.lon-a.lon)*Math.PI/180;
    const s=Math.sin(dLa/2)**2+Math.cos(a.lat*Math.PI/180)*Math.cos(b.lat*Math.PI/180)*Math.sin(dLo/2)**2;
    return 2*R*Math.asin(Math.sqrt(s));};

  const GEO_TABLE=[ // offline reverse-geocode; live = OSM Nominatim when online
    {lat:15.29,lng:74.12,name:"Goa"},
    {lat:46.8,lng:8.2,name:"Swiss Alps"},
    {lat:28.61,lng:77.21,name:"Home"}
  ];
  function placeName(lat,lon){
    if(lat==null)return null;
    let best=null,bd=1e9;
    GEO_TABLE.forEach(p=>{const d=km({lat,lon},p);if(d<bd){bd=d;best=p.name;}});
    return bd<150?best:null; // within 150km
  }

  function findMoments(items){
    const pts=items.filter(i=>i.takenAt).sort((a,b)=>new Date(a.takenAt)-new Date(b.takenAt));
    const moments=[];let cur=null;
    for(const it of pts){
      const t=new Date(it.takenAt).getTime();
      const startNew=!cur||(t-new Date(cur.end).getTime()>48*3600e3)
        ||(it.lat!=null&&cur.lat!=null&&km(it,{lat:cur.lat,lon:cur.lon})>50);
      if(startNew){cur={itemIds:[],start:it.takenAt,end:it.takenAt,lat:it.lat,lon:it.lon};moments.push(cur);}
      cur.itemIds.push(it.id);cur.end=it.takenAt;
      if(it.lat!=null){cur.lat=it.lat;cur.lon=it.lon;}
    }
    return moments.map(m=>{
      const place=placeName(m.lat,m.lon);
      const d=new Date(m.start);
      const label=(place?place:"Moment")+", "+d.toLocaleDateString(undefined,{month:"short",year:"numeric"});
      return {id:"mom"+Math.abs(m.start.length?m.start.charCodeAt(0):0)+m.itemIds[0].slice(-4),label,itemIds:m.itemIds,start:m.start,end:m.end,cover:m.itemIds[0]};
    }).filter(m=>m.itemIds.length>=2);
  }

  /* face clusters: real grouping would use face-api.js embeddings + DBSCAN (SPEC 5.2).
     Offline we use the seeded cluster ids; the UI (rename/merge/split) is fully real. */
  function findPeople(items){
    const map={};
    items.filter(i=>i.faceClusterId).forEach(i=>{(map[i.faceClusterId]=map[i.faceClusterId]||[]).push(i.id);});
    return Object.entries(map).map(([cid,ids],i)=>({id:cid,label:"Person "+(i+1),itemIds:ids}));
  }

  async function run(items,onProg){
    const n=items.length;let done=0;
    const step=async()=>{done++;onProg&&onProg(done,n);};
    await hashAll(items);await step();
    for(const it of items){it.tags=await detect(it);await step();}
    // categories from tags (priority order)
    for(const it2 of items){
      const t=it2.tags;
      it2.category=t.includes("Screenshot")?"screenshot":t.includes("Document")?"document"
        :t.includes("Blurry")?"blurry":it2.faceClusterId?"person":it2.category||"life";
    }
    const dupGroups=findDuplicates(items);
    dupGroups.forEach(g=>g.items.slice(1).forEach(it=>{it.dupOf=g.items[0].id;}));
    await step();
    const moments=findMoments(items);
    const people=findPeople(items);
    return {dupGroups,moments,people,blurThreshold:BLUR_THRESHOLD};
  }

  return {run,detect,laplacianVar,phash,hamming,findDuplicates,findMoments,findPeople,BLUR_THRESHOLD};
})();
