/* Demo library generator. Deterministic from seeds so thumbs regenerate on reload
   without persisting image bytes. Every signal the scan engine checks is REAL:
   filenames, dimensions, EXIF flag, pixel content (blur/exposure/palette/hash). */
"use strict";

const DemoLibrary=(()=>{
  const W=640,H=480;
  let _id=0;

  function cv(w,h){const c=document.createElement("canvas");c.width=w;c.height=h;return c;}

  /* --- scene painters (pure functions of rng + opts) --- */
  function paintScene(g,w,h,r,opts={}){
    const hue=opts.hue??Math.floor(r()*360);
    const sky=g.createLinearGradient(0,0,0,h);
    sky.addColorStop(0,`hsl(${hue} 70% ${opts.dark?18:62}%)`);
    sky.addColorStop(1,`hsl(${(hue+40)%360} 75% ${opts.dark?30:80}%)`);
    g.fillStyle=sky;g.fillRect(0,0,w,h);
    g.fillStyle=`hsl(${(hue+50)%360} 90% ${opts.dark?60:88}%)`;
    g.beginPath();g.arc(w*(0.2+r()*0.6),h*(0.15+r()*0.2),w*0.07,0,7);g.fill();
    for(let i=0;i<3;i++){
      g.fillStyle=`hsl(${(hue+180+i*20)%360} ${opts.mono?8:45}% ${28+i*14}%)`;
      g.beginPath();g.moveTo(0,h);
      for(let x=0;x<=w;x+=16)g.lineTo(x,h*(0.55+i*0.13)-Math.sin(x*0.02+i*2+r()*0)*h*0.07);
      g.lineTo(w,h);g.fill();
    }
    if(opts.water){g.fillStyle=`hsla(${hue} 80% 60% / .5)`;g.fillRect(0,h*0.78,w,h*0.22);}
    if(opts.text){g.fillStyle="#fff";g.font="bold 34px system-ui";g.textAlign="center";g.fillText(opts.text,w/2,h*0.35);}
    if(opts.bright!=null){g.fillStyle=`rgba(255,255,255,${opts.bright})`;g.fillRect(0,0,w,h);}
  }
  function paintShotUI(g,w,h,r){
    g.fillStyle="#0E0C16";g.fillRect(0,0,w,h);
    g.fillStyle="#1E1A2E";g.fillRect(0,0,w,h*0.08);
    g.fillStyle="#fff";g.font="16px system-ui";g.fillText("9:41",18,h*0.055);
    const cols=["#FF6EC7","#7C5CFC","#00E5A0","#FFD166","#FF5C72"];
    for(let i=0;i<6;i++){
      const x=20+r()*(w-160),y=h*0.12+r()*h*0.6,cw=60+r()*120,ch=40+r()*90;
      g.fillStyle=cols[Math.floor(r()*cols.length)];
      g.beginPath();g.roundRect(x,y,cw,ch,14);g.fill();
      g.fillStyle="rgba(255,255,255,.85)";g.fillRect(x+10,y+10,cw-60,10);
    }
    g.fillStyle="rgba(255,255,255,.12)";g.fillRect(0,h-56,w,56);
  }
  function paintDoc(g,w,h,r,kind){
    g.fillStyle="#F4F1EA";g.fillRect(0,0,w,h);
    g.fillStyle="#22202A";g.textAlign="left";
    g.font="bold 26px system-ui";
    const titles={receipt:"MARKET BILL",id:"OFFICIAL ID CARD",whiteboard:"SPRINT PLAN",text:"NOTES"};
    g.fillText(titles[kind]||"DOCUMENT",30,50);
    g.font="18px system-ui";
    const lines=kind==="receipt"?["Item .......... qty ..... price","Milk 2L ........ 2 ...... 4.99","Bread .......... 1 ...... 2.40","TOTAL ............... 23.45","THANK YOU, COME AGAIN"]
      :Array.from({length:9},()=>Array.from({length:20+Math.floor(r()*20)},()=>"abcçfijklmnoprstuwy"[Math.floor(r()*19)]).join(""));
    lines.forEach((ln,i)=>{
      g.fillStyle=i===lines.length-1&&kind==="receipt"?"#B00020":"#3A3744";
      g.fillText(ln,30,90+i*30);
    });
    if(kind==="id"){g.strokeStyle="#22202A";g.lineWidth=3;g.strokeRect(w-190,80,150,180);g.beginPath();g.arc(w-115,140,34,0,7);g.stroke();}
    if(kind==="receipt"){g.setLineDash([4,4]);g.beginPath();g.moveTo(20,220);g.lineTo(w-20,220);g.stroke();}
  }
  function paintPortrait(g,w,h,r,seed){
    const hues=[15,35,200,260,320,150];
    const hue=hues[seed%hues.length];
    g.fillStyle=`hsl(${hue} 60% 78%)`;g.fillRect(0,0,w,h);
    g.fillStyle=`hsl(${hue} 55% ${40+(seed%3)*8}%)`;
    g.beginPath();g.ellipse(w/2,h*1.02,w*0.34,h*0.3,0,Math.PI,0);g.fill();
    g.fillStyle=`hsl(28 62% ${52+(seed%4)*6}%)`;
    g.beginPath();g.arc(w/2,h*0.42,w*0.17,0,7);g.fill();
    g.fillStyle=`hsl(${hue} 45% 22%)`;
    g.beginPath();g.arc(w/2,h*0.37,w*0.18,Math.PI,0);g.fill();
    g.fillStyle="#221";
    g.beginPath();g.arc(w/2-26,h*0.42,4,0,7);g.arc(w/2+26,h*0.42,4,0,7);g.fill();
    g.strokeStyle="#A34";g.lineWidth=3;g.beginPath();g.arc(w/2,h*0.48,14,0.15*Math.PI,0.85*Math.PI);g.stroke();
  }
  function paintMeme(g,w,h,r,txt){
    const cols=["#FFD166","#00E5A0","#FF6EC7","#7C5CFC"];
    g.fillStyle=cols[Math.floor(r()*cols.length)];g.fillRect(0,0,w,h);
    g.fillStyle="#12101C";g.font="bold 44px system-ui";g.textAlign="center";
    g.fillText(txt,w/2,h/2);
  }
  function paintNear(g,w,h,r,opts){
    // replay base scene deterministically, then nudge: same pHash, different bytes
    const tmp=cv(w,h);paintScene(tmp.getContext("2d"),w,h,rng(opts.baseSeed),{hue:opts.hue,water:opts.water});
    g.drawImage(tmp,opts.dx||0,opts.dy||0);
    g.fillStyle=`rgba(255,255,255,${opts.bright||0.04})`;g.fillRect(0,0,w,h);
  }
  const PAINTERS={scene:paintScene,shot:paintShotUI,doc:(g,w,h,r,o)=>paintDoc(g,w,h,r,o&&o.kind),portrait:paintPortrait,meme:(g,w,h,r,o)=>paintMeme(g,w,h,r,o&&o.text),exp:(g,w,h,r,o)=>paintScene(g,w,h,r,{hue:o.hue,bright:o.bright}),blur:(g,w,h,r,o)=>{paintScene(g,w,h,r,{hue:o.hue});g.filter="blur(7px)";g.drawImage(g.canvas,0,0);g.filter="none";},near:paintNear};

  function make(kind,name,meta={}){
    const w=meta.w||W,hh=meta.h||H;
    const c=cv(w,hh),g=c.getContext("2d");
    const seed=meta.seed??1;
    PAINTERS[kind](g,w,hh,rng(seed),meta.opts||{});
    return Object.assign({
      id:"",name,w,h,bytes:Math.floor(80e3+rng(seed+7)()*420e3),
      takenAt:meta.takenAt||new Date(Date.now()-rng(seed+3)()*400*864e5).toISOString(),
      lat:meta.lat??null,lon:meta.lon??null,
      hasExif:meta.hasExif??true,drawnText:meta.drawnText||null,
      faceClusterId:meta.faceClusterId??null,category:"life",status:"undecided",
      kind,seed,opts:meta.opts||{},thumb:c.toDataURL("image/jpeg",0.72)
    },meta.extra||{});
  }

  /* regenerate a thumb for a persisted item (no image bytes in localStorage) */
  function regenThumb(it){
    if(it.uploaded)return it.thumb; // real user file: keep its bytes
    const c=cv(it.w||W,it.h||H),g=c.getContext("2d");
    (PAINTERS[it.kind]||paintScene)(g,c.width,c.height,rng(it.seed??1),it.opts||{});
    return c.toDataURL("image/jpeg",0.72);
  }

  function build(){
    _id=0;
    const items=[],now=Date.now(),DAY=864e5;
    const GOA={lat:15.29,lon:74.12},ALPS={lat:46.8,lon:8.2},HOME={lat:28.61,lon:77.21};

    for(let i=0;i<10;i++){ // screenshots: 2-of-3 real signals
      const dims=[[1080,2400],[1170,2532],[1440,3200],[1080,2340]][i%4];
      items.push(make("shot",`Screenshot_${20241101+i}_195244.png`,{w:dims[0],h:dims[1],hasExif:false,seed:100+i,takenAt:new Date(now-(5+i*3)*DAY).toISOString()}));
    }
    ["receipt","id","whiteboard","text"].forEach((k,ki)=>{ // docs/receipts
      for(let i=0;i<2;i++)
        items.push(make("doc",`doc_${k}_${i}.jpg`,{seed:200+ki*10+i,opts:{kind:k},drawnText:k==="receipt"?"TOTAL 23.45":k==="id"?"ID CARD":k==="whiteboard"?"SPRINT PLAN":"notes",takenAt:new Date(now-(10+(ki*2+i)*6)*DAY).toISOString()}));
    });
    for(let p=0;p<6;p++)for(let j=0;j<3;j++) // 6 people x 3
      items.push(make("portrait",`face_p${p}_${j}.jpg`,{seed:300+p*10+j,opts:{seed:p},faceClusterId:"c"+p,takenAt:new Date(now-(20+p*9+j*2)*DAY).toISOString(),lat:HOME.lat,lon:HOME.lng}));
    for(let i=0;i<6;i++)
      items.push(make("scene",`goa_${i}.jpg`,{seed:400+i,opts:{hue:30+i*10,water:i>2},takenAt:new Date(Date.UTC(2024,11,3+i)).toISOString(),lat:GOA.lat+Math.sin(i)*0.05,lon:GOA.lng+Math.cos(i)*0.06}));
    for(let i=0;i<4;i++)
      items.push(make("scene",`alps_${i}.jpg`,{seed:500+i,opts:{hue:200+i*8},takenAt:new Date(Date.UTC(2025,1,10+i)).toISOString(),lat:ALPS.lat,lon:ALPS.lng}));
    for(let i=0;i<6;i++)
      items.push(make("scene",`home_${i}.jpg`,{seed:600+i,opts:{hue:Math.floor(rng(600+i)()*360)},takenAt:new Date(now-(60+i*13)*DAY).toISOString(),lat:HOME.lat,lon:HOME.lng}));
    ["STONKS","NO THO","THIS IS FINE","PAG"].forEach((t,i)=>
      items.push(make("meme",`meme_${i}.jpg`,{seed:700+i,opts:{text:t},drawnText:t,takenAt:new Date(now-(3+i*11)*DAY).toISOString()})));
    for(let i=0;i<3;i++) // exposure extremes
      items.push(make("exp",`exp_${i}.jpg`,{seed:800+i,opts:{hue:120,bright:i===0?0.85:i===1?0:-0.2},takenAt:new Date(now-(2+i*7)*DAY).toISOString()}));

    // exact duplicates: same bytes -> same SHA-256
    ["home_0","goa_0","alps_0","face_p0_0"].forEach(nm=>{
      const src=items.find(x=>x.name===nm+".jpg");if(!src)return;
      for(let j=0;j<2;j++)items.push(Object.assign({},src,{id:"",name:src.name.replace(".jpg",`_copy${j}.jpg`),dupOf:src.id||nm,thumb:src.thumb,bytes:src.bytes}));
    });
    // near duplicates: replay base scene, tiny nudge -> close pHash
    const goaBase=items.find(x=>x.name==="goa_0.jpg");
    for(let i=0;i<3;i++)
      items.push(make("near",`goa_near_${i}.jpg`,{seed:950+i,opts:{baseSeed:400,hue:30,water:true,dx:i*2,dy:-i,bright:0.03+i*0.02},takenAt:new Date(Date.UTC(2024,11,3+i)).toISOString(),lat:GOA.lat,lon:GOA.lng}));
    // blurry: real blur so Laplacian variance genuinely fires
    for(let i=0;i<6;i++)
      items.push(make("blur",`blurry_${i}.jpg`,{seed:900+i,opts:{hue:80+i*40},takenAt:new Date(now-(2+i*7)*DAY).toISOString()}));

    items.forEach((it,i)=>{it.id="it"+i+"_"+it.seed;if(it.dupOf&&it.dupOf.startsWith("it")===false)it.dupOf=null;});
    return items;
  }

  return {build,regenThumb};
})();
