/**
 * Script appended to the King of Seas game page at launch. It runs in the game global scope and
 * reuses the game scene, cam, W, fit, fallbackShip, goIsland.
 *
 * Keeps original game mechanics and natural island combat completely intact:
 * - Restores the original dual circular touch controllers (sL for movement on left, sR for aiming on right).
 * - Tapping or holding the right steering control (sR / right pad) triggers cannon fire while aiming.
 * - Single shared arena where all players and captains appear together in one ocean and fight each other.
 * - Robust multiplayer synchronization via Photon actor numbers and seat IDs.
 * - Top 3 survivors transition directly to the Island battle without interrupting kill-screens.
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

  const mySeat = seats.find((s) => s.me);
  const myActorNr = mySeat?.actorNr;

  return `<style>
.ks-panel{position:fixed;top:max(10px,env(safe-area-inset-top));right:10px;z-index:8;min-width:140px;padding:8px 12px;border-radius:14px;background:linear-gradient(180deg,rgba(24,17,7,.92),rgba(10,7,3,.94));border:1.5px solid #d4a24a;box-shadow:0 6px 18px rgba(0,0,0,.6);color:#f7e3b0;font:600 12px system-ui;direction:rtl;pointer-events:none}
.ks-panel h4{margin:0 0 6px;font-size:13px;color:#ffd77a;display:flex;justify-content:space-between;border-bottom:1px solid rgba(212,162,74,.3);padding-bottom:3px}
.ks-panel li{list-style:none;display:flex;justify-content:space-between;gap:8px;padding:2px 0;font-size:11px}
.ks-panel li.dead{opacity:.35;text-decoration:line-through;color:#ff8a80}
.ks-panel ul{margin:0;padding:0}
.ks-tag{position:fixed;z-index:6;transform:translate(-50%,-100%);pointer-events:none;font:700 11px system-ui;color:#ffe9b0;padding:2px 8px;border-radius:8px;background:rgba(18,12,4,.85);border:1px solid #c8963e;box-shadow:0 3px 8px rgba(0,0,0,.5);white-space:nowrap}
.ks-tag i{display:block;height:3px;margin-top:2px;background:#35250c;border-radius:2px}
.ks-tag i b{display:block;height:100%;background:linear-gradient(90deg,#ffd77a,#ff9100);border-radius:2px}
.ks-modal{position:fixed;inset:0;z-index:20;display:grid;place-items:center;background:rgba(5,4,2,.7);direction:rtl}
.ks-card{width:min(400px,92vw);padding:24px;border-radius:24px;text-align:center;color:#f0f8ff;font-family:system-ui;background:radial-gradient(120% 70% at 50% 0%,rgba(255,215,122,0.22),transparent 70%),linear-gradient(165deg,rgba(16,32,54,0.96),rgba(6,14,26,0.99));border:1.5px solid rgba(255,215,122,0.6);box-shadow:0 24px 60px rgba(0,0,0,0.8),inset 0 1px 0 rgba(255,255,255,0.25);backdrop-filter:blur(14px)}
.ks-card h2{margin:0 0 6px;color:#ffd77a;font-size:24px}
.ks-card p{margin:0 0 16px;opacity:.85;line-height:1.5}
.ks-card button{display:block;width:100%;margin:8px 0;padding:12px;border-radius:12px;font:800 15px system-ui;cursor:pointer;border:2px solid #d4a24a;background:linear-gradient(180deg,#f3c75a,#b07a22);color:#2a1a04;box-shadow:0 4px 14px rgba(0,0,0,.4)}
.ks-card button.ghost{background:transparent;color:#f7e3b0}
#over{display:none!important}
</style>
<script>
(function(){
var SEATS=${JSON.stringify(others)},
    SELF_ID=${JSON.stringify(selfId)},
    SELF_ACTOR_NR=${JSON.stringify(myActorNr || null)};

var bots=[],remote={},hitSeen={},hitSeq=0,ended=false,spectate=false,meDead=false,lastShipPos=null;

function rnd(a,b){return a+Math.random()*(b-a)}

var panel=document.createElement("div");
panel.className="ks-panel";
document.body.appendChild(panel);

/* إنشاء سفن المحاربين في نفس البحر المشترك */
SEATS.forEach(function(s,i){
  var g;
  try{g=fit(fallbackShip(),CFG.ship.len,true)}catch(e){g=new THREE.Group()}
  var a=i/SEATS.length*6.283, d=rnd(65,150);
  g.position.set(Math.cos(a)*d,0,Math.sin(a)*d);
  scene.add(g);

  var tag=document.createElement("div");
  tag.className="ks-tag";
  tag.innerHTML=s.n+"<i><b></b></i>";
  document.body.appendChild(tag);

  window.royaleShips = bots;
  var bObj = {
    id:s.id,
    actorNr:s.actorNr,
    n:s.n,
    b:s.b,
    remote:!s.b,
    g:g,
    tag:tag,
    hp:400,
    yaw:rnd(0,6.28),
    turn:0,
    alive:true,
    cd:rnd(3,7),
    onHit: function(dmg){
      if(!this.alive) return;
      this.hp = Math.max(0, this.hp - dmg);
      try{ boom(this.g.position.clone(), 28, 8); }catch(e){}
      if(this.tag){
        var pct = Math.max(0, this.hp/400*100);
        var bar = this.tag.querySelector("b");
        if(bar) bar.style.width = pct + "%";
      }
      /* إرسال حدث الإصابة للشبكة عبر فوتون */
      if(window.parent){
        window.parent.postMessage({
          type: "kos-hit",
          hit: {
            id: "hit-" + (++hitSeq),
            shooterId: SELF_ID,
            shooterActorNr: SELF_ACTOR_NR,
            targetId: this.id,
            targetActorNr: this.actorNr,
            damage: dmg
          }
        }, "*");
      }
      if(this.hp <= 0){
        this.alive = false;
        if(this.tag) this.tag.style.display = "none";
        try{ boom(this.g.position.clone(), 50, 20); scene.remove(this.g); }catch(e){}
      }
    }
  };
  bots.push(bObj);
  window.royaleShips = bots;
});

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
      W.ship.hp=Math.max(0, W.ship.hp-(h.damage||50));
      try{boom(W.ship.pos.clone(),35,10)}catch(err){}
      if(W.ship.hp<=0) W.over=true;
    } else {
      var t=bots.find(function(x){
        return x.id===h.targetId || (x.actorNr&&x.actorNr===h.targetActorNr);
      });
      if(t && t.alive){
        t.hp=Math.max(0, t.hp-(h.damage||50));
        try{boom(t.g.position.clone(),35,10)}catch(err){}
        if(t.hp<=0) kill(t);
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
    return "<li class=\""+(b.alive?"":"dead")+"\"><span>"+b.n+"</span><span>"+(b.alive?Math.ceil(b.hp/3)+"%":"غرق")+"</span></li>";
  }).join("");
  panel.innerHTML="<h4><span>الناجون</span><span>"+alive()+" / "+(bots.length+1)+"</span></h4><ul><li class=\""+(meDead?"dead":"")+"\"><span>أنت</span><span>"+(meDead?"غرق":Math.max(0,Math.ceil((W.ship?W.ship.hp:100)/3))+"%")+"</span></li>"+rows+"</ul>";
}

function kill(b){
  if(!b.alive)return;
  b.alive=false;
  b.hp=0;
  scene.remove(b.g);
  b.tag.remove();
  try{boom(b.g.position.clone(),60,14)}catch(e){}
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
  setTimeout(function(){
    bots.forEach(function(b){
      if(b.g.parent)scene.remove(b.g);
      b.tag.remove();
    });
    panel.style.display="none";
    if(meDead){
      modal("انتهت معركة البحر","انتقل الناجون الثلاثة إلى جزيرة المصير",[["الخروج للميناء",exit]]);
      return;
    }
    try{goIsland()}catch(err){console.error(err)}
  }, 1600);
}

function check(){
  if(ended || W.stage==="island") return;
  if(alive() <= 3){
    ended=true;
    try{parent.postMessage({type:"kos-trigger-island"},"*")}catch(e){}
    triggerIsland();
  }
}

/* حلقة اللعب وتحديث حركة السفن والمقذوفات في البحر المشترك */
var last=performance.now(), v=new THREE.Vector3();
function step(now){
  requestAnimationFrame(step);
  var dt=Math.min((now-last)/1000, .05);
  last=now;
  if(W.stage==="island") return;

  if(!meDead && W.over && W.ship && W.ship.hp<=0){
    meDead=true;
    render();
    modal("غرقت سفينتك","يمكنك متابعة قتال القراصنة أو الخروج للميناء",[["متابعة المشاهدة",function(){spectate=true}],["الخروج",exit,1]]);
    check();
  }

  var me=W.ship && W.ship.pos;

  bots.forEach(function(b){
    if(!b.alive) return;
    var p=b.g.position;

    if(b.remote){
      var r=remote[b.id] || (b.actorNr ? remote["actor-"+b.actorNr] : null) || remote["name-"+b.n];
      if(r && r.state){
        var st=r.state;
        if(st.alive===false){kill(b);return}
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
      // إبحار ومناورة البوتات الذاتية
      b.turn -= dt;
      if(b.turn <= 0){
        b.turn = rnd(1.5, 3.5);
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

      // إطلاق نيران المدافع
      b.cd -= dt;
      if(b.cd <= 0){
        b.cd = rnd(3.5, 7);
        var foes = bots.filter(function(o){return o.alive && o!==b && !o.remote});
        if(foes.length){
          var f=foes[(Math.random()*foes.length)|0];
          f.hp -= rnd(30, 65);
          if(f.hp <= 0) kill(f);
        }
      }
    }

    // تصادم قذائف اللاعب مع سفن المحاربين الآخرين
    if(W.missiles){
      W.missiles.forEach(function(m){
        if(m.P && !m.ksHit && Math.hypot(m.P.x - p.x, m.P.z - p.z) < 13 && m.P.y < 20){
          m.ksHit = true;
          m.life = 0;
          b.hp -= 50;
          try{boom(m.P.clone(), 30, 8)}catch(e){}

          if(b.remote){
            var hit={
              id:SELF_ID+"-"+(++hitSeq),
              shooterId:SELF_ID,
              shooterActorNr:SELF_ACTOR_NR,
              targetId:b.id,
              targetActorNr:b.actorNr,
              damage:50
            };
            hitSeen[hit.id]=true;
            parent.postMessage({type:"kos-hit", hit:hit}, "*");
          }

          if(b.hp <= 0) kill(b);
        }
      });
    }

    // شريط صحة واسم السفينة في الفضاء ثلاثي الأبعاد
    v.set(p.x, p.y+14, p.z).project(cam);
    var on = v.z < 1 && Math.abs(v.x) < 1.1 && Math.abs(v.y) < 1.1 && Math.hypot(p.x-(me?me.x:0), p.z-(me?me.z:0)) < 420;
    b.tag.style.display = on ? "block" : "none";
    if(on){
      b.tag.style.left = ((v.x+1)/2*innerWidth)+"px";
      b.tag.style.top = ((1-v.y)/2*innerHeight)+"px";
      b.tag.querySelector("b").style.width = Math.max(0, b.hp/3)+"%";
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
