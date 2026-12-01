/**
 * Script appended to the King of Seas game page at launch. It runs in the game global scope and
 * reuses the game scene, cam, W, fit, fallbackShip, goIsland.
 *
 * Full AAA Combat Overhaul:
 * - Floating Combat Damage Numbers (FCT) projected above targets.
 * - Clear 3D health bars and nameplates above all players, bots, and the mountain dragon.
 * - Realtime Combat Log / Hit Ticker displaying who attacked whom.
 * - Multi-ship ocean battle: all ships fight each other and the dragon in the same sea.
 * - Automatic transition of top 3 survivors to the Island of Fate.
 */
export type RoyaleSeat = {
  id?: string;
  actorNr?: number;
  name: string;
  isBot: boolean;
  me?: boolean;
  avatar_index?: number;
  avatar_url?: string | null;
};

export function royaleScript(seats: RoyaleSeat[], selfId = "offline"): string {
  const others = seats
    .filter((s) => !s.me)
    .map((s, i) => ({
      id: s.id ?? `seat-${i}`,
      actorNr: s.actorNr,
      n: s.name,
      b: s.isBot,
    }));

  const FALLBACK_BOTS = [
    "صقر الخلجان", "الحوت الأسود", "قاهر العواصف", "ذيب اليم", "سيف المرجان",
    "ريّس الموج", "نجم الشمال", "شبح الضباب", "عقاب الصخور"
  ];
  while (others.length < 9) {
    const idx = others.length;
    others.push({
      id: `bot-fallback-${idx}`,
      actorNr: undefined,
      n: FALLBACK_BOTS[idx] || `قبطان الأسطول ${idx + 1}`,
      b: true,
    });
  }

  const mySeat = seats.find((s) => s.me);
  const myName = mySeat?.name || "أنت";
  const myActorNr = mySeat?.actorNr;

  return `<style>
/* ── واجهة الناجين العليا ── */
.ks-panel{position:fixed;top:max(10px,env(safe-area-inset-top));right:10px;z-index:9;min-width:160px;padding:10px 14px;border-radius:16px;background:radial-gradient(120% 70% at 50% 0%,rgba(255,215,122,0.18),transparent 70%),linear-gradient(165deg,rgba(16,32,54,0.94),rgba(6,14,26,0.98));border:1.5px solid rgba(255,215,122,0.55);box-shadow:0 12px 30px rgba(0,0,0,0.7),inset 0 1px 0 rgba(255,255,255,0.25);backdrop-filter:blur(12px);color:#f7e3b0;font:600 12px system-ui;direction:rtl;pointer-events:none}
.ks-panel h4{margin:0 0 6px;font-size:13px;color:#ffd77a;display:flex;justify-content:space-between;border-bottom:1px solid rgba(212,162,74,0.3);padding-bottom:4px}
.ks-panel li{list-style:none;display:flex;justify-content:space-between;gap:8px;padding:3px 0;font-size:11px}
.ks-panel li.dead{opacity:.35;text-decoration:line-through;color:#ff8a80}
.ks-panel ul{margin:0;padding:0}

/* ── أشرطة الصحة والأسماء العائمة فوق السفن والتنين في الفضاء ثلاثي الأبعاد ── */
.ks-tag{position:fixed;z-index:7;transform:translate(-50%,-100%);pointer-events:none;font:700 11px system-ui;color:#ffe9b0;padding:4px 8px;border-radius:10px;background:rgba(8,18,30,0.92);border:1.5px solid rgba(255,215,122,0.65);box-shadow:0 6px 16px rgba(0,0,0,0.75);white-space:nowrap;text-align:center;min-width:85px;transition:opacity .2s}
.ks-tag .tag-name{display:block;font-size:11px;margin-bottom:2px;font-weight:800}
.ks-tag .tag-hp-num{font-size:9px;color:#ffd77a;margin-top:2px;display:block;opacity:.9}
.ks-tag i{display:block;height:5px;background:rgba(0,0,0,0.8);border-radius:3px;overflow:hidden;border:1px solid rgba(255,255,255,0.15)}
.ks-tag i b{display:block;height:100%;width:100%;background:linear-gradient(90deg,#22c55e,#84cc16);border-radius:2px;transition:width .2s,background .3s}
.ks-tag i b.mid{background:linear-gradient(90deg,#f59e0b,#fbbf24)}
.ks-tag i b.low{background:linear-gradient(90deg,#ef4444,#f87171)}

.ks-dragon-tag{position:fixed;z-index:7;transform:translate(-50%,-100%);pointer-events:none;font:800 12px system-ui;color:#ff8a80;padding:5px 12px;border-radius:12px;background:rgba(32,10,10,0.92);border:1.5px solid #ff4438;box-shadow:0 0 16px rgba(255,68,56,0.65);white-space:nowrap;text-align:center;min-width:110px}
.ks-dragon-tag .dtag-name{display:block;margin-bottom:3px;color:#ff9100;font-size:12px}
.ks-dragon-tag i{display:block;height:6px;background:rgba(0,0,0,0.85);border-radius:3px;overflow:hidden;border:1px solid rgba(255,100,80,0.3)}
.ks-dragon-tag i b{display:block;height:100%;background:linear-gradient(90deg,#ff3b2f,#ffd77a);border-radius:2px;transition:width .2s}

/* ── أرقام ومؤشرات الضرر العائمة فوق الأهداف ── */
.ks-dmg-num{position:fixed;z-index:18;pointer-events:none;font:900 19px system-ui,sans-serif;color:#ff5252;text-shadow:0 0 10px rgba(255,60,60,0.9),0 2px 4px rgba(0,0,0,0.9);transform:translate(-50%,-50%);animation:ksFloatDmg 1.1s cubic-bezier(0.2,0.8,0.2,1) forwards;direction:ltr;will-change:transform,opacity}
.ks-dmg-num.crit{font-size:25px;color:#ffd700;text-shadow:0 0 14px rgba(255,215,0,0.95),0 2px 6px rgba(0,0,0,0.95)}
.ks-dmg-num.dragon{font-size:23px;color:#ff9100;text-shadow:0 0 14px rgba(255,145,0,0.9),0 2px 6px rgba(0,0,0,0.9)}
@keyframes ksFloatDmg{
  0%{opacity:0;transform:translate(-50%,0) scale(0.6)}
  20%{opacity:1;transform:translate(-50%,-16px) scale(1.2)}
  40%{transform:translate(-50%,-32px) scale(1)}
  100%{opacity:0;transform:translate(-50%,-70px) scale(0.85)}
}

/* ── سجل المعركة المباشر (Combat Log) ── */
.ks-combat-log{position:fixed;bottom:max(85px,env(safe-area-inset-bottom,85px));left:12px;z-index:8;max-width:min(280px,78vw);pointer-events:none;direction:rtl;font:600 11px system-ui}
.ks-log-title{font-size:11px;color:#ffd77a;padding:2px 6px;margin-bottom:4px;text-shadow:0 1px 4px rgba(0,0,0,0.8);font-weight:800;display:flex;align-items:center;gap:4px}
.ks-log-list{display:flex;flex-direction:column;gap:4px}
.ks-log-row{padding:5px 9px;border-radius:10px;background:rgba(8,20,34,0.88);border-right:3.5px solid #ffd77a;color:#f0f8ff;box-shadow:0 4px 12px rgba(0,0,0,0.55);backdrop-filter:blur(8px);animation:ksLogRowIn 0.25s ease-out;transition:opacity 0.4s ease}
.ks-log-row.kill{border-right-color:#ef4444;color:#fca5a5;font-weight:800}
.ks-log-row.dragon{border-right-color:#f59e0b;color:#fef08a}
.ks-log-row.island{border-right-color:#10b981;color:#6ee7b7;font-weight:800;border:1px solid #10b981}
@keyframes ksLogRowIn{from{opacity:0;transform:translateX(-16px)}to{opacity:1;transform:translateX(0)}}

/* ── نافذة الانتقال والنتائج الفاخرة ── */
.ks-modal{position:fixed;inset:0;z-index:25;display:grid;place-items:center;background:rgba(3,8,16,0.78);backdrop-filter:blur(8px);direction:rtl}
.ks-card{width:min(420px,92vw);padding:26px 20px;border-radius:24px;text-align:center;color:#f0f8ff;font-family:system-ui;background:radial-gradient(120% 70% at 50% 0%,rgba(255,215,122,0.25),transparent 70%),linear-gradient(165deg,rgba(16,32,54,0.98),rgba(6,14,26,0.99));border:1.5px solid rgba(255,215,122,0.65);box-shadow:0 24px 60px rgba(0,0,0,0.85),inset 0 1px 0 rgba(255,255,255,0.25);backdrop-filter:blur(16px)}
.ks-card h2{margin:0 0 8px;color:#ffd77a;font-size:23px;font-weight:900}
.ks-card p{margin:0 0 16px;opacity:.9;line-height:1.55;font-size:14px}
.ks-card button{display:block;width:100%;margin:8px 0;padding:12px;border-radius:12px;font:900 15px system-ui;cursor:pointer;border:2px solid #d4a24a;background:linear-gradient(180deg,#f3c75a,#b07a22);color:#2a1a04;box-shadow:0 4px 16px rgba(0,0,0,0.45);transition:transform .15s}
.ks-card button:active{transform:scale(0.98)}
.ks-card button.ghost{background:transparent;color:#f7e3b0;border-color:rgba(212,162,74,0.4)}
#over{display:none!important}
</style>
<script>
(function(){
var SEATS=${JSON.stringify(others)},
    SELF_ID=${JSON.stringify(selfId)},
    SELF_NAME=${JSON.stringify(myName)},
    SELF_ACTOR_NR=${JSON.stringify(myActorNr || null)};

var bots=[],remote={},hitSeen={},hitSeq=0,ended=false,spectate=false,meDead=false,lastShipPos=null,battleStartTime=performance.now(),totalInitialShips=SEATS.length+1;

function rnd(a,b){return a+Math.random()*(b-a)}

/* 1. قائمة الناجين */
var panel=document.createElement("div");
panel.className="ks-panel";
document.body.appendChild(panel);

/* 2. سجل المعركة المباشر */
var combatLog=document.createElement("div");
combatLog.className="ks-combat-log";
combatLog.innerHTML="<div class=\"ks-log-title\">⚔️ سجل المعركة</div><div class=\"ks-log-list\"></div>";
document.body.appendChild(combatLog);

function logCombat(text,type){
  var list=combatLog.querySelector(".ks-log-list");
  if(!list)return;
  var row=document.createElement("div");
  row.className="ks-log-row "+(type||"hit");
  row.innerHTML=text;
  list.appendChild(row);
  while(list.children.length>5){
    list.removeChild(list.firstChild);
  }
  setTimeout(function(){
    row.style.opacity="0";
    setTimeout(function(){if(row.parentNode)row.remove()},400);
  },4800);
}

/* 3. إطلاق أرقام ومؤشرات الضرر العائمة فوق الأهداف */
function spawnFloatingDmg(text,worldPos,isCrit,isDragon){
  try{
    if(!worldPos||!cam)return;
    var v=worldPos.clone().project(cam);
    if(v.z>=1||Math.abs(v.x)>1.1||Math.abs(v.y)>1.1)return;
    var d=document.createElement("div");
    d.className="ks-dmg-num"+(isCrit?" crit":"")+(isDragon?" dragon":"");
    d.textContent=text;
    d.style.left=((v.x+1)/2*innerWidth)+"px";
    d.style.top=((1-v.y)/2*innerHeight)+"px";
    document.body.appendChild(d);
    d.addEventListener("animationend",function(){d.remove()});
    setTimeout(function(){if(d.parentNode)d.remove()},1200);
  }catch(e){}
}

/* 4. وسم التنين العائم */
var dragonTag=document.createElement("div");
dragonTag.className="ks-dragon-tag";
dragonTag.innerHTML="<span class=\"dtag-name\">🐉 التنين الجبلي</span><i><b></b></i>";
dragonTag.style.display="none";
document.body.appendChild(dragonTag);

/* 5. إنشاء سفن المحاربين في نفس البحر المشترك */
function makeShipMesh(){
  try{
    if(shipRoot && shipRoot.children.length > 0){
      var cl = shipRoot.children[0].clone(true);
      cl.traverse(function(o){ if(o.isMesh) o.frustumCulled = false; });
      return cl;
    }
  }catch(e){}
  try{ return fit(fallbackShip(), CFG.ship.len, true); }catch(e){ return new THREE.Group(); }
}

SEATS.forEach(function(s,i){
  var g = makeShipMesh();
  var a=i/SEATS.length*6.283, d=rnd(70,160);
  g.position.set(Math.cos(a)*d,0,Math.sin(a)*d);
  scene.add(g);

  var tag=document.createElement("div");
  tag.className="ks-tag";
  tag.innerHTML="<span class=\"tag-name\">"+s.n+"</span><i><b></b></i><span class=\"tag-hp-num\">400 HP</span>";
  document.body.appendChild(tag);

  var bObj = {
    id:s.id,
    actorNr:s.actorNr,
    n:s.n,
    b:s.b,
    remote:!s.b,
    g:g,
    tag:tag,
    hp:400,
    maxHp:400,
    yaw:rnd(0,6.28),
    turn:0,
    alive:true,
    cd:rnd(2.5,6),
    onHit: function(dmg,shooterName){
      if(!this.alive) return;
      this.hp = Math.max(0, this.hp - dmg);
      try{ boom(this.g.position.clone(), 28, 8); }catch(e){}
      spawnFloatingDmg("-"+dmg, this.g.position.clone().add(new THREE.Vector3(0,10,0)), dmg>=60, false);
      if(shooterName){
        logCombat("💥 <b>"+shooterName+"</b> أصاب <b>"+this.n+"</b> بـ "+dmg+" ضرر");
      }
      if(this.tag){
        var pct = Math.max(0, this.hp/this.maxHp*100);
        var bar = this.tag.querySelector("b");
        if(bar){
          bar.style.width = pct + "%";
          bar.className = pct > 60 ? "" : pct > 30 ? "mid" : "low";
        }
        var num = this.tag.querySelector(".tag-hp-num");
        if(num) num.textContent = Math.ceil(this.hp) + " HP";
      }
      /* إرسال حدث الإصابة للشبكة عبر فوتون */
      if(window.parent){
        window.parent.postMessage({
          type: "kos-hit",
          hit: {
            id: "hit-" + (++hitSeq),
            shooterId: SELF_ID,
            shooterName: SELF_NAME,
            shooterActorNr: SELF_ACTOR_NR,
            targetId: this.id,
            targetActorNr: this.actorNr,
            damage: dmg
          }
        }, "*");
      }
      if(this.hp <= 0){
        kill(this, shooterName || "قذيفة مجهولة");
      }
    }
  };
  bots.push(bObj);
});
window.royaleShips = bots;

/* استقبال تحديثات اللاعبين عبر الشبكة */
window.addEventListener("message",function(e){
  if(e.source!==parent)return;
  var m=e.data||{};

  if(m.type==="kos-remote"&&m.state){
    if(m.id) remote[m.id]=m;
    if(m.actorNr) remote["actor-"+m.actorNr]=m;
    if(m.name) remote["name-"+m.name]=m;
  }

  if(m.type==="kos-hit"&&m.hit){
    var h=m.hit;
    if(!h.id||hitSeen[h.id]||h.shooterId===SELF_ID)return;
    hitSeen[h.id]=true;

    var isMe = (h.targetId===SELF_ID) || (SELF_ACTOR_NR&&h.targetActorNr===SELF_ACTOR_NR);
    if(isMe && W.ship && typeof W.ship.hp==="number"){
      var dmg = h.damage || 50;
      W.ship.hp=Math.max(0, W.ship.hp-dmg);
      try{boom(W.ship.pos.clone(),35,10)}catch(err){}
      spawnFloatingDmg("-"+dmg, W.ship.pos.clone().add(new THREE.Vector3(0,10,0)), dmg>=60, false);
      logCombat("💥 <b>"+(h.shooterName||"قبطان منافس")+"</b> أصاب سفينتك بـ "+dmg+" ضرر", "kill");
      if(W.ship.hp<=0){
        W.over=true;
        logCombat("☠️ <b>غرفت سفينتك</b> بيد "+(h.shooterName||"الأعداء"), "kill");
      }
    } else {
      var t=bots.find(function(x){
        return x.id===h.targetId || (x.actorNr&&x.actorNr===h.targetActorNr);
      });
      if(t && t.alive){
        t.onHit(h.damage || 50, h.shooterName);
      }
    }
  }

  if(m.type==="kos-go-island"&&!ended&&W.stage!=="island"){
    ended=true;
    triggerIsland();
  }
});

/* إرسال موقع وحالة سفينة اللاعب الحقيقي كل 60ms */
setInterval(function(){
  if(!W.ship||!W.ship.pos)return;
  var p=W.ship.pos;
  var yaw=lastShipPos ? Math.atan2(p.z-lastShipPos.z, p.x-lastShipPos.x) : 0;
  lastShipPos={x:p.x, z:p.z};
  parent.postMessage({
    type:"kos-state",
    state:{
      pos:{x:p.x, y:p.y, z:p.z},
      yaw:yaw,
      hp:W.ship.hp,
      alive:!(W.over && W.ship.hp<=0)
    }
  }, "*");
}, 60);

function alive(){
  return bots.filter(function(b){return b.alive}).length + (meDead ? 0 : 1);
}

function render(){
  var rows=bots.map(function(b){
    return "<li class=\""+(b.alive?"":"dead")+"\"><span>"+b.n+"</span><span>"+(b.alive?Math.ceil(b.hp/b.maxHp*100)+"%":"غرق")+"</span></li>";
  }).join("");
  var myHpPct = (meDead ? 0 : Math.max(0, Math.ceil((W.ship ? W.ship.hp : 400)/4)));
  panel.innerHTML="<h4><span>الناجون في البحر</span><span>"+alive()+" / "+(bots.length+1)+"</span></h4><ul><li class=\""+(meDead?"dead":"")+"\"><span>أنت ("+SELF_NAME+")</span><span>"+(meDead?"غرق":myHpPct+"%")+"</span></li>"+rows+"</ul>";
}

function kill(b,byName){
  if(!b.alive)return;
  b.alive=false;
  b.hp=0;
  scene.remove(b.g);
  if(b.tag) b.tag.remove();
  try{boom(b.g.position.clone(),65,16)}catch(e){}
  logCombat("☠️ سقطت سفينة <b>"+b.n+"</b>"+(byName?" بيد "+byName:" غرقاً!"), "kill");
  render();
  check();
}

function exit(){
  try{parent.postMessage({type:"kos-exit"},"*")}catch(e){}
}

function modal(t,p,btns){
  var m=document.createElement("div");m.className="ks-modal";
  var c=document.createElement("div");c.className="ks-card";
  c.innerHTML="<h2>"+t+"</h2><p>"+p+"</p>";
  btns.forEach(function(x){
    var b=document.createElement("button");
    b.textContent=x[0];
    if(x[2])b.className="ghost";
    b.onclick=function(){m.remove();x[1]()};
    c.appendChild(b);
  });
  m.appendChild(c);
  document.body.appendChild(m);
}

function triggerIsland(){
  logCombat("⚡ بدء الانتقال الجماعي لأقوى 3 قراصنة إلى جزيرة المصير!", "island");
  setTimeout(function(){
    bots.forEach(function(b){
      if(b.g.parent)scene.remove(b.g);
      if(b.tag) b.tag.remove();
    });
    panel.style.display="none";
    combatLog.style.display="none";
    if(dragonTag) dragonTag.style.display="none";
    if(meDead){
      modal("انتهت المعركة البحرية","انتقل أقوى 3 ناجين إلى جزيرة المصير للمبارزة النهائية",[["الخروج للميناء",exit]]);
      return;
    }
    try{goIsland()}catch(err){console.error(err)}
  }, 1600);
}

function check(){
  if(ended || W.stage==="island") return;
  var elapsed = (performance.now() - battleStartTime) / 1000;
  // منع انتهاء المعركة في البداية: يجب مرور 10 ثوانٍ على الأقل وتناقص عدد السفن
  if(elapsed < 10) return;
  if(alive() <= 3 && totalInitialShips >= 4){
    ended = true;
    try{parent.postMessage({type:"kos-trigger-island"},"*")}catch(e){}
    triggerIsland();
  }
}

/* حلقة اللعب والمحاكاة: الرماية، حركة السفن، وفحص التنين */
var last=performance.now(), v=new THREE.Vector3();
function step(now){
  requestAnimationFrame(step);
  var dt=Math.min((now-last)/1000, .05);
  last=now;
  if(W.stage==="island") return;

  if(!meDead && W.over && W.ship && W.ship.hp<=0){
    meDead=true;
    render();
    modal("غرقت سفينتك","يمكنك متابعة قتال القراصنة المتبقين أو العودة للميناء",[["متابعة المشاهدة",function(){spectate=true}],["الخروج للميناء",exit,1]]);
    check();
  }

  // ترقية مجسمات الخصوم إلى مجسم السفينة الحقيقي بمجرد اكتمال تحميله
  if(shipRoot && shipRoot.children.length > 0){
    bots.forEach(function(b){
      if(!b.upgraded && b.g && b.alive){
        try{
          var pos = b.g.position.clone(), rot = b.g.rotation.clone();
          scene.remove(b.g);
          var realMesh = shipRoot.children[0].clone(true);
          realMesh.position.copy(pos);
          realMesh.rotation.copy(rot);
          realMesh.traverse(function(o){ if(o.isMesh) o.frustumCulled = false; });
          scene.add(realMesh);
          b.g = realMesh;
          b.upgraded = true;
        }catch(e){}
      }
    });
  }

  var mePos=W.ship && W.ship.pos;
  var d=W.dragon;

  // تحديث شريط التنين العائم في 3D
  if(d && d.pos && dragonTag){
    v.set(d.pos.x, d.pos.y+16, d.pos.z).project(cam);
    var dOn = v.z < 1 && Math.abs(v.x) < 1.1 && Math.abs(v.y) < 1.1;
    dragonTag.style.display = dOn ? "block" : "none";
    if(dOn){
      dragonTag.style.left = ((v.x+1)/2*innerWidth)+"px";
      dragonTag.style.top = ((1-v.y)/2*innerHeight)+"px";
      var dPct = Math.max(0, d.hp/d.maxHp*100);
      var dBar = dragonTag.querySelector("b");
      if(dBar) dBar.style.width = dPct + "%";
    }
  } else if(dragonTag) {
    dragonTag.style.display = "none";
  }

  // فحص إصابات قذائف اللاعب على التنين
  if(W.missiles && d && d.pos){
    W.missiles.forEach(function(m){
      if(m.P && !m.dragonLogged && Math.hypot(m.P.x - d.pos.x, m.P.z - d.pos.z) < 22 && Math.abs(m.P.y - d.pos.y) < 24){
        m.dragonLogged = true;
        var dmgVal = 65;
        spawnFloatingDmg("-"+dmgVal+" 🐉", d.pos.clone().add(new THREE.Vector3(0,12,0)), true, true);
        logCombat("🐉 <b>"+SELF_NAME+"</b> أصاب التنين بـ "+dmgVal+" ضرر!", "dragon");
      }
    });
  }

  bots.forEach(function(b){
    if(!b.alive) return;
    var p=b.g.position;

    if(b.remote){
      var r=remote[b.id] || (b.actorNr ? remote["actor-"+b.actorNr] : null) || remote["name-"+b.n];
      if(r && r.state){
        var st=r.state;
        if(st.alive===false){kill(b, "الأعداء");return}
        if(st.pos){
          p.x += (st.pos.x - p.x) * 0.35;
          p.y += (st.pos.y - p.y) * 0.35;
          p.z += (st.pos.z - p.z) * 0.35;
          b.hp=st.hp || b.hp;
          if(typeof st.yaw==="number"){
            b.g.rotation.y = -st.yaw + Math.PI/2;
          }
        }
      }
    } else {
      // إبحار ومناورة البوتات الذاتية بذكاء
      b.turn -= dt;
      if(b.turn <= 0){
        b.turn = rnd(2.0, 4.0);
        b.ty = rnd(0, 6.28);
      }
      var R=Math.hypot(p.x, p.z);
      if(R > 290) b.ty=Math.atan2(-p.z, -p.x);
      var dy=((b.ty-b.yaw+Math.PI)%(6.283)+6.283)%6.283-Math.PI;
      b.yaw += Math.max(-1.2, Math.min(1.2, dy)) * dt;
      p.x += Math.cos(b.yaw) * 16 * dt;
      p.z += Math.sin(b.yaw) * 16 * dt;
      try{p.y=waveH(p.x, p.z, W.t||0)*.6}catch(e){}
      b.g.rotation.y = -b.yaw + Math.PI/2;

      // إطلاق نيران المدافع بين السفن ومع التنين
      b.cd -= dt;
      if(b.cd <= 0){
        b.cd = rnd(3.5, 6.5);
        // استهداف التنين أو أقرب سفينة منافسة
        if(d && Math.random() < 0.45){
          var dmgToDragon = Math.floor(rnd(35, 65));
          d.hp = Math.max(0, d.hp - dmgToDragon);
          spawnFloatingDmg("-"+dmgToDragon, d.pos.clone().add(new THREE.Vector3(0,10,0)), false, true);
          logCombat("💥 <b>"+b.n+"</b> قصف التنين بـ "+dmgToDragon+" ضرر", "dragon");
          try{boom(d.pos.clone(), 30, 8)}catch(e){}
        } else {
          var foes = bots.filter(function(o){return o.alive && o!==b});
          if(mePos && !meDead && Math.random() < 0.35) {
            // استهداف سفينة اللاعب
            var myDmg = Math.floor(rnd(25, 45));
            W.ship.hp = Math.max(0, W.ship.hp - myDmg);
            spawnFloatingDmg("-"+myDmg, mePos.clone().add(new THREE.Vector3(0,8,0)), false, false);
            logCombat("💥 <b>"+b.n+"</b> أصاب سفينتك بـ "+myDmg+" ضرر", "kill");
            try{boom(mePos.clone(), 25, 6)}catch(e){}
            if(W.ship.hp <= 0) W.over = true;
          } else if(foes.length){
            var targetFoe = foes[(Math.random()*foes.length)|0];
            var fDmg = Math.floor(rnd(30, 60));
            targetFoe.onHit(fDmg, b.n);
          }
        }
      }
    }

    // تصادم قذائف اللاعب مع سفن المحاربين الآخرين
    if(W.missiles){
      W.missiles.forEach(function(m){
        if(m.P && !m.ksHit && Math.hypot(m.P.x - p.x, m.P.z - p.z) < 14 && m.P.y < 22){
          m.ksHit = true;
          m.life = 0;
          b.onHit(55, SELF_NAME);
        }
      });
    }

    // موقع وتحديث شريط صحة واسم السفينة في الفضاء ثلاثي الأبعاد
    v.set(p.x, p.y+15, p.z).project(cam);
    var on = v.z < 1 && Math.abs(v.x) < 1.1 && Math.abs(v.y) < 1.1 && Math.hypot(p.x-(mePos?mePos.x:0), p.z-(mePos?mePos.z:0)) < 440;
    b.tag.style.display = on ? "block" : "none";
    if(on){
      b.tag.style.left = ((v.x+1)/2*innerWidth)+"px";
      b.tag.style.top = ((1-v.y)/2*innerHeight)+"px";
      var pct = Math.max(0, b.hp/b.maxHp*100);
      var bar = b.tag.querySelector("b");
      if(bar){
        bar.style.width = pct + "%";
        bar.className = pct > 60 ? "" : pct > 30 ? "mid" : "low";
      }
      var num = b.tag.querySelector(".tag-hp-num");
      if(num) num.textContent = Math.ceil(b.hp) + " HP";
    }
  });

  if(spectate){
    var target=bots.find(function(b){return b.alive});
    if(target){
      cam.position.lerp(new THREE.Vector3(target.g.position.x-40, 30, target.g.position.z-40), .04);
      cam.lookAt(target.g.position);
    }
  }
}

render();
requestAnimationFrame(step);
setInterval(render, 1000);

/* ==================== تشغيل الإطلاق عند الضغط على أداة التوجيه الدائرية (sR / اليمين) ==================== */
var pad = document.getElementById("pad");
var sR = document.getElementById("sR");
var rightPointerId = null;

if (pad) {
  pad.addEventListener("pointerdown", function(e) {
    if (e.clientX >= window.innerWidth / 2) {
      rightPointerId = e.pointerId;
      if (typeof keys !== "undefined") keys[" "] = true;
    }
  }, { capture: true });

  window.addEventListener("pointerup", function(e) {
    if (e.pointerId === rightPointerId) {
      rightPointerId = null;
      if (typeof keys !== "undefined") keys[" "] = false;
    }
  }, { capture: true });

  window.addEventListener("pointercancel", function(e) {
    if (e.pointerId === rightPointerId) {
      rightPointerId = null;
      if (typeof keys !== "undefined") keys[" "] = false;
    }
  }, { capture: true });
}

if (sR) {
  sR.addEventListener("pointerdown", function() {
    if (typeof keys !== "undefined") keys[" "] = true;
  });
  sR.addEventListener("pointerup", function() {
    if (typeof keys !== "undefined") keys[" "] = false;
  });
  sR.addEventListener("pointercancel", function() {
    if (typeof keys !== "undefined") keys[" "] = false;
  });
}

})();
</script>`;
}
