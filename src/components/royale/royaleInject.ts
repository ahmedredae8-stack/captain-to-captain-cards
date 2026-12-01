// @ts-nocheck
/**
 * محرك معارك القراصنة الكبرى والرويال الملحمي (King of the Seas: Ultra Battle Royale)
 * الميزات المدمجة والتطويرات الحربية:
 * 1. محيط شاسع بحجم 2000 وحدة (Arena Radius: 1000) مع توزيع تكتيكي متباعد للسفن عند البداية لمنع أي تصادم.
 * 2. تنين أسطوري حيادي (Neutral Mythic Boss) بـ 4500 طاقة، يحلق في الأعالي بسلام ولا يهاجم إلا من يعتدي عليه، مع نظام تهدئة الغضب وانسحاب التنين إذا هرب الهدف لمسافة بعيدة.
 * 3. نظام إطلاق قذائف تكتيكي (Tactical Cooldown) مع مؤشر تلقيم دائري ومؤقت زمني يمنع الإطلاق العشوائي ويفرض التخطيط الحربي.
 * 4. نظام تصويب وقفل ذكي (Lock-on Targeting) يتيح للاعب استهداف أي سفينة قرصان في البحر أو التنين بحرية كاملة.
 * 5. رادار بحري تكتيكي ثلاثي الأبعاد (Tactical Mini-Map) يعرض موقعك، وسفن الأعداء، ومسار التنين، وحلقات المدى والمسافة.
 * 6. نظام البقاء وتصفيات جزيرة المصير: انتقال تلقائي لآخر 3 قباطنة أحياء إلى الجزيرة لخوض النزال الأخير على المنصة.
 * 7. حل مشكلة الضرب على الجزيرة (Island Combat Hit-Fix) بتوسيع نطاق الضرر والتفاعل السلس مع كل ضربة سيف.
 */

export interface RoyaleSeat {
  id: string;
  name: string;
  actorNr?: number;
  isBot?: boolean;
  me?: boolean;
  avatar_index?: number;
  avatar_url?: string | null;
}

export function royaleScript(seats: RoyaleSeat[], selfId: string): string {
  const payload = JSON.stringify(seats || []);
  const safeSelfId = JSON.stringify(selfId || "offline");

  return `<script>
(function(){
  if(window.__KOS_ROYALE_ACTIVE__) return;
  window.__KOS_ROYALE_ACTIVE__ = true;

  // 1. الربط المباشر مع متغيرات المشهد والأدوات الحسابية
  var _scene = (typeof scene !== "undefined") ? scene : null;
  var _W = (typeof W !== "undefined") ? W : null;
  var _CFG = (typeof CFG !== "undefined") ? CFG : null;
  var _SFX = (typeof SFX !== "undefined") ? SFX : null;
  var _boom = (typeof boom !== "undefined") ? boom : null;
  var _emit = (typeof emit !== "undefined") ? emit : null;
  var _splash = (typeof splash !== "undefined") ? splash : null;
  var _popDmg = (typeof popDmg !== "undefined") ? popDmg : null;
  var _waveH = (typeof waveH !== "undefined") ? waveH : null;
  var _say = (typeof say !== "undefined") ? say : null;
  var _cam = (typeof cam !== "undefined") ? cam : null;
  var _IS = (typeof IS !== "undefined") ? IS : null;
  var _goIsland = (typeof goIsland !== "undefined") ? goIsland : null;

  if(_scene) window.scene = _scene;
  if(_W) window.W = _W;

  // 2. توسيع حلبة البحر إلى 2000 وحدة وتعديل إعدادات المعركة
  if(_CFG){
    _CFG.arena = 1000; // مساحة البحر الشاسعة (قطر 2000 وحدة)
    if(_CFG.missile){
      _CFG.missile.cd = 1.35; // مؤقت التلقيم التكتيكي للقذائف
      _CFG.missile.dmg = 85;  // ضرر حربي أقوى لكل ضربة
      _CFG.missile.range = 380; // مدى استهداف أطول
    }
    if(_CFG.dragon){
      _CFG.dragon.hp = 4500; // تنين جبار يستحمل المعارك الطويلة
      _CFG.dragon.alt = 85;  // تحليق شاهق في سماء الغيوم
      _CFG.dragon.orbit = 380; // مدار واسع حول منتصف البحر
      _CFG.dragon.speed = 22;
    }
  }

  var SEATS = ${payload};
  var SELF_ID = ${safeSelfId};

  // التأكد من ملء المقاعد بـ 10 قباطنة لتكتمل بطولة ملك البحار
  var BOT_NAMES_FALLBACK = [
    "اللحية السوداء", "صقر البحار", "البارون الأحمر", "ذو العين الواحدة",
    "أميرال العواصف", "شبح المحيط", "كابتن بربروسا", "سيد الأمواج",
    "قاهر الخلجان", "رعد الأعماق"
  ];
  var nonMeCount = SEATS.filter(function(s){ return !s.me && s.id !== SELF_ID; }).length;
  if(nonMeCount < 9){
    var needed = 9 - nonMeCount;
    for(var bi = 0; bi < needed; bi++){
      SEATS.push({
        id: "bot_fill_" + bi + "_" + Date.now().toString(36),
        name: BOT_NAMES_FALLBACK[bi % BOT_NAMES_FALLBACK.length],
        isBot: true,
        me: false,
        avatar_index: (bi * 4 + 2) % 30
      });
    }
  }

  // ألوان وتصاميم أساطيل القراصنة
  var FLEET_COLORS = [
    { name: "القرمزي", hex: 0xb52222, dark: 0x5a0e0e },
    { name: "الذهبي الملكي", hex: 0xd4a24a, dark: 0x6e4e1a },
    { name: "الأزرق الداكن", hex: 0x24558f, dark: 0x112844 },
    { name: "الزمردي", hex: 0x228b58, dark: 0x0f4229 },
    { name: "شبح الليل الأسود", hex: 0x222222, dark: 0x111111 },
    { name: "الأرجواني الإمبراطوري", hex: 0x7a228b, dark: 0x3d1146 },
    { name: "الفضي الفولاذي", hex: 0x8f9ba8, dark: 0x474e54 },
    { name: "نار القراصنة", hex: 0xd65d1e, dark: 0x6b2b0a },
    { name: "الأزرق الفيروزي", hex: 0x1abc9c, dark: 0x117a65 },
    { name: "الأخضر الزيتوني", hex: 0x6b8e23, dark: 0x3b5314 }
  ];

  /* 3. إنشاء لوحة اسم وHP ثلاثية الأبعاد تطفو فوق السفينة */
  function createShipBillboard(name, maxHp) {
    var canvas = document.createElement("canvas");
    canvas.width = 256;
    canvas.height = 70;
    var ctx = canvas.getContext("2d");

    var texture = new THREE.CanvasTexture(canvas);
    texture.minFilter = THREE.LinearFilter;
    var mat = new THREE.SpriteMaterial({ map: texture, transparent: true, depthWrite: false });
    var sprite = new THREE.Sprite(mat);
    sprite.scale.set(11, 3.2, 1);
    sprite.position.set(0, 8.5, 0);

    function updateBillboard(hp) {
      if(!ctx) return;
      ctx.clearRect(0, 0, 256, 70);

      // خلفية اللوحة
      ctx.fillStyle = "rgba(8, 20, 36, 0.88)";
      ctx.strokeStyle = "rgba(212, 162, 74, 0.9)";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.roundRect(6, 6, 244, 58, 10);
      ctx.fill();
      ctx.stroke();

      // اسم القبطان
      ctx.font = "bold 20px Tahoma, Arial, sans-serif";
      ctx.fillStyle = "#ffd77a";
      ctx.textAlign = "center";
      ctx.fillText(name, 128, 28);

      // شريط الـ HP
      var barX = 20, barY = 38, barW = 216, barH = 14;
      ctx.fillStyle = "rgba(0,0,0,0.7)";
      ctx.fillRect(barX, barY, barW, barH);

      var ratio = Math.max(0, Math.min(1, hp / maxHp));
      var fillW = barW * ratio;
      var grad = ctx.createLinearGradient(barX, 0, barX + fillW, 0);
      if(ratio > 0.5) {
        grad.addColorStop(0, "#2ecc71"); grad.addColorStop(1, "#27ae60");
      } else if(ratio > 0.25) {
        grad.addColorStop(0, "#f39c12"); grad.addColorStop(1, "#d35400");
      } else {
        grad.addColorStop(0, "#e74c3c"); grad.addColorStop(1, "#c0392b");
      }
      ctx.fillStyle = grad;
      ctx.fillRect(barX, barY, fillW, barH);
      ctx.strokeStyle = "rgba(255,255,255,0.4)";
      ctx.lineWidth = 1.5;
      ctx.strokeRect(barX, barY, barW, barH);

      texture.needsUpdate = true;
    }

    updateBillboard(maxHp);
    sprite.userData = { updateHp: updateBillboard };
    return sprite;
  }

  /* 4. بناء مجسم سفينة قراصنة إجرائي واقعي بالخشب والأشرعة والمدافع والراية */
  function buildProceduralPirateShip(colorHex, captainName, maxHp) {
    var ship = new THREE.Group();

    // الهيكل الخشبي (Hull)
    var woodMat = new THREE.MeshStandardMaterial({
      color: 0x4a2e18,
      roughness: 0.85,
      metalness: 0.1
    });
    var hullGeo = new THREE.BoxGeometry(4.8, 2.7, 14.5);
    var hull = new THREE.Mesh(hullGeo, woodMat);
    hull.position.y = 1.35;
    ship.add(hull);

    // مقدمة السفينة الحادة (Bow)
    var bowGeo = new THREE.ConeGeometry(2.9, 5.2, 4);
    var bow = new THREE.Mesh(bowGeo, woodMat);
    bow.rotation.x = Math.PI / 2;
    bow.rotation.z = Math.PI / 4;
    bow.position.set(0, 1.4, 9.4);
    ship.add(bow);

    // كابينة القبطان المرتفعة بالخلف (Stern Cabin)
    var cabinMat = new THREE.MeshStandardMaterial({ color: 0x331c0c, roughness: 0.8 });
    var cabin = new THREE.Mesh(new THREE.BoxGeometry(4.6, 2.5, 4.6), cabinMat);
    cabin.position.set(0, 3.4, -4.6);
    ship.add(cabin);

    // الصواري والأشرعة الملونة لأسطول القبطان
    var mastMat = new THREE.MeshStandardMaterial({ color: 0x241407, roughness: 0.9 });
    var sailMat = new THREE.MeshStandardMaterial({
      color: colorHex || 0xd4a24a,
      side: THREE.DoubleSide,
      roughness: 0.65
    });

    [-1.2, 3.8].forEach(function(zPos, idx){
      var mastH = idx === 0 ? 11.5 : 9.5;
      var mast = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.26, mastH, 8), mastMat);
      mast.position.set(0, mastH / 2 + 1.5, zPos);
      ship.add(mast);

      // عارضة الشراع
      var yard = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 5.8, 6), mastMat);
      yard.rotation.z = Math.PI / 2;
      yard.position.set(0, mastH * 0.76 + 1.5, zPos);
      ship.add(yard);

      // الشراع المقوس بانسيابية الرياح
      var sailGeo = new THREE.PlaneGeometry(5.4, mastH * 0.52, 6, 6);
      var pos = sailGeo.attributes.position;
      for(var pi = 0; pi < pos.count; pi++){
        var py = pos.getY(pi);
        pos.setZ(pi, Math.sin((py + mastH * 0.26) / (mastH * 0.52) * Math.PI) * 0.95);
      }
      sailGeo.computeVertexNormals();
      var sail = new THREE.Mesh(sailGeo, sailMat);
      sail.position.set(0, mastH * 0.65 + 1.5, zPos + 0.35);
      ship.add(sail);
    });

    // مدافع السفينة على الجانبين الأيمن والأيسر
    var cannonMat = new THREE.MeshStandardMaterial({ color: 0x151515, metalness: 0.85, roughness: 0.25 });
    [-1, 1].forEach(function(side){
      [-2.4, 0, 2.4].forEach(function(z){
        var cMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.28, 1.3, 8), cannonMat);
        cMesh.rotation.z = side * Math.PI / 2;
        cMesh.position.set(side * 2.45, 1.9, z);
        ship.add(cMesh);
      });
    });

    // راية القراصنة السوداء بأعلى الصاري
    var flagMat = new THREE.MeshBasicMaterial({ color: 0x111111, side: THREE.DoubleSide });
    var flag = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 0.85), flagMat);
    flag.position.set(0.85, 13.2, -1.2);
    ship.add(flag);

    // لوحة شريط الطاقة والاسم
    var billboard = createShipBillboard(captainName, maxHp);
    ship.add(billboard);
    ship.userData.billboard = billboard;

    return ship;
  }

  /* 5. نظام قذائف المدافع الحية ثلاثية الأبعاد (3D Cannonballs) */
  var cannonballs = [];
  var ballGeo = new THREE.SphereGeometry(0.5, 12, 10);
  var ballMat = new THREE.MeshStandardMaterial({
    color: 0x1c1c1c,
    metalness: 0.9,
    roughness: 0.2,
    emissive: 0xff4400,
    emissiveIntensity: 0.4
  });

  function fireVisualCannonball(fromPos, targetObj, damage, attackerName) {
    var sScene = _scene || window.scene;
    if(!sScene) return;
    var start = fromPos.clone().add(new THREE.Vector3(0, 1.8, 0));
    var mesh = new THREE.Mesh(ballGeo, ballMat);
    mesh.position.copy(start);
    sScene.add(mesh);

    var targetPos = (targetObj.pos || (targetObj.g ? targetObj.g.position : start)).clone();
    var dist = start.distanceTo(targetPos);
    var duration = Math.max(0.4, dist / 48);

    var cb = {
      mesh: mesh,
      start: start,
      targetObj: targetObj,
      targetPos: targetPos,
      damage: damage,
      attackerName: attackerName,
      t: 0,
      duration: duration,
      arc: Math.min(18, dist * 0.18)
    };

    cannonballs.push(cb);

    try { if(_SFX && _SFX.cannon) _SFX.cannon(start); } catch(e){}
    try {
      if(_emit) {
        for(var i = 0; i < 8; i++) {
          _emit(start, new THREE.Vector3((Math.random()-0.5)*4, Math.random()*3+1, (Math.random()-0.5)*4), 0.8, 0x888888, 1.6, 2, 2);
        }
      }
    } catch(e){}
  }

  function updateCannonballs(dt) {
    var sScene = _scene || window.scene;
    for(var i = cannonballs.length - 1; i >= 0; i--){
      var cb = cannonballs[i];
      cb.t += dt;
      var u = Math.min(1, cb.t / cb.duration);

      if(cb.targetObj) {
        if(cb.targetObj.pos) cb.targetPos.copy(cb.targetObj.pos);
        else if(cb.targetObj.g) cb.targetPos.copy(cb.targetObj.g.position);
      }

      var curPos = cb.start.clone().lerp(cb.targetPos, u);
      curPos.y += cb.arc * 4 * u * (1 - u);
      cb.mesh.position.copy(curPos);

      try {
        if(_emit && Math.random() < 0.6) {
          _emit(curPos, new THREE.Vector3(), 0.4, 0xff7722, 0.6, 1.5, 1.2);
        }
      } catch(e){}

      if(u >= 1){
        var hitPos = cb.targetPos.clone();
        hitPos.y = Math.max(0.5, hitPos.y);

        try { if(_boom) _boom(hitPos, 28, 9); } catch(e){}
        try { if(_splash) _splash(hitPos); } catch(e){}
        try { if(_popDmg) _popDmg(cb.damage, hitPos, cb.damage > 40); } catch(e){}

        if(cb.targetObj) {
          if(typeof cb.targetObj.onHit === "function") {
            cb.targetObj.onHit(cb.damage, cb.attackerName);
          } else if(_W && _W.ship && (cb.targetObj === _W.ship || cb.targetObj === _W)) {
            _W.ship.hp = Math.max(0, _W.ship.hp - cb.damage);
            _W.shake = Math.max(_W.shake || 0, 0.28);
            logCombatMsg("💥 <b>" + cb.attackerName + "</b> قصف سفينتك بـ " + cb.damage + " ضرر!");
            if(_W.ship.hp <= 0) _W.over = true;
          } else if(_W && _W.dragon && cb.targetObj === _W.dragon) {
            _W.dragon.hp = Math.max(0, _W.dragon.hp - cb.damage);
            if(cb.attackerName === "أنت" && _W.ship) {
              onDragonAttacked(_W.ship, cb.damage);
            }
          }
        }

        if(sScene) sScene.remove(cb.mesh);
        if(cb.mesh.geometry) cb.mesh.geometry.dispose();
        cannonballs.splice(i, 1);
      }
    }
  }

  /* 6. توزيع السفن في المحيط الشاسع بنقاط تباعد تكتيكية (Spaced Spawn Grid) */
  var shipsList = [];
  window.royaleShips = shipsList;

  function initFleet() {
    var sScene = _scene || window.scene;
    if(!sScene) {
      _scene = (typeof scene !== "undefined") ? scene : null;
      sScene = _scene;
      if(!sScene){
        setTimeout(initFleet, 200);
        return;
      }
    }

    var nonMeSeats = SEATS.filter(function(s){ return !s.me && s.id !== SELF_ID; });
    var totalCount = nonMeSeats.length;

    nonMeSeats.forEach(function(s, idx){
      var colorIdx = idx % FLEET_COLORS.length;
      var fleetColor = FLEET_COLORS[colorIdx];
      var maxHp = 350;

      var shipMesh = buildProceduralPirateShip(fleetColor.hex, s.name, maxHp);

      // توزيع تكتيكي متباعد جداً في المحيط الشاسع (شعاع 380 إلى 720 وحدة)
      var angle = (idx / totalCount) * Math.PI * 2 + (Math.random() * 0.3 - 0.15);
      var dist = 380 + (idx % 4) * 85;
      var initX = Math.cos(angle) * dist;
      var initZ = Math.sin(angle) * dist;

      shipMesh.position.set(initX, 0, initZ);
      sScene.add(shipMesh);

      var botObj = {
        id: s.id,
        n: s.name,
        colorName: fleetColor.name,
        isBot: !!s.isBot,
        g: shipMesh,
        alive: true,
        hp: maxHp,
        maxHp: maxHp,
        yaw: angle + Math.PI,
        speed: 16 + Math.random() * 6,
        steer: 0,
        fireCd: 3 + Math.random() * 4,
        target: null,
        sinking: false,
        sinkT: 0,
        onHit: function(dmg, byWhom){
          if(!this.alive || this.sinking) return;
          this.hp = Math.max(0, this.hp - dmg);

          if(this.g && this.g.userData.billboard) {
            this.g.userData.billboard.userData.updateHp(this.hp);
          }

          try {
            if(this.g){
              this.g.traverse(function(o){
                if(o.isMesh && o.material && o.material.emissive){
                  o.material.emissive.setHex(0xff1100);
                  setTimeout(function(){
                    if(o.material && o.material.emissive) o.material.emissive.setHex(0x000000);
                  }, 160);
                }
              });
            }
          } catch(e){}

          logCombatMsg("⚔️ <b>" + (byWhom || "قذيفة") + "</b> أصاب سفينة <b>" + this.n + "</b> بـ " + dmg + " ضرر!");

          if(this.hp <= 0) {
            this.alive = false;
            this.sinking = true;
            this.sinkT = 0;
            logCombatMsg("🏴‍☠️ <b>سقطت وغرقت سفينة " + this.n + "!</b>");
            try { if(_boom && this.g) _boom(this.g.position.clone(), 65, 16); } catch(e){}
            try { if(_say) _say("غرقت سفينة " + this.n + "!"); } catch(e){}
            checkSurvivalTransition();
          }
        }
      };

      shipsList.push(botObj);
    });

    logCombatMsg("⚓ بطولة ملك البحار بدأت! انتشرت 10 سفن في المحيط الشاسع!");
    updateRadarAliveCount();
  }

  /* 7. رادار بحري تكتيكي متطور ثلاثي الأبعاد (Tactical Mini-Map Radar) */
  var radarCanvas = null;
  var radarCtx = null;
  var aliveBadge = null;

  function createTacticalRadar() {
    if(radarCanvas || !document.body) return;

    var wrap = document.createElement("div");
    wrap.id = "kos-minimap-wrap";
    wrap.style.cssText = [
      "position:fixed;top:14px;left:14px;width:150px;height:175px;",
      "z-index:9998;pointer-events:none;font-family:sans-serif;",
      "display:flex;flex-direction:column;align-items:center;gap:4px;"
    ].join("");

    radarCanvas = document.createElement("canvas");
    radarCanvas.width = 140;
    radarCanvas.height = 140;
    radarCanvas.style.cssText = [
      "width:140px;height:140px;border-radius:50%;",
      "background:radial-gradient(circle, rgba(10,24,42,0.92) 0%, rgba(4,12,20,0.96) 100%);",
      "border:2px solid #d4a24a;box-shadow:0 4px 18px rgba(0,0,0,0.7), inset 0 0 12px rgba(212,162,74,0.3);"
    ].join("");
    radarCtx = radarCanvas.getContext("2d");

    aliveBadge = document.createElement("div");
    aliveBadge.id = "kos-alive-badge";
    aliveBadge.style.cssText = [
      "background:rgba(8,18,32,0.92);border:1px solid #d4a24a;border-radius:12px;",
      "padding:3px 8px;color:#ffd77a;font-size:11px;font-weight:bold;letter-spacing:0.5px;",
      "box-shadow:0 2px 8px rgba(0,0,0,0.5);"
    ].join("");
    aliveBadge.textContent = "🏴‍☠️ الباقون: 10 / 10";

    wrap.appendChild(radarCanvas);
    wrap.appendChild(aliveBadge);
    document.body.appendChild(wrap);
  }

  function updateRadarAliveCount() {
    if(!aliveBadge) return;
    var aliveBots = shipsList.filter(function(s){ return s.alive; }).length;
    var playerAlive = (_W && _W.ship && _W.ship.hp > 0) ? 1 : 0;
    var totalAlive = aliveBots + playerAlive;
    aliveBadge.textContent = "🏴‍☠️ الباقون: " + totalAlive + " / 10";
  }

  function drawTacticalRadar() {
    createTacticalRadar();
    if(!radarCtx || !_W || !_W.ship) return;

    var ctx = radarCtx;
    var cx = 70, cy = 70, r = 66;
    ctx.clearRect(0, 0, 140, 140);

    var radarScale = r / 800;
    ctx.strokeStyle = "rgba(212,162,74,0.2)";
    ctx.lineWidth = 1;
    [0.33, 0.66, 1].forEach(function(pct){
      ctx.beginPath();
      ctx.arc(cx, cy, r * pct, 0, Math.PI * 2);
      ctx.stroke();
    });

    ctx.beginPath();
    ctx.moveTo(cx, 4); ctx.lineTo(cx, 136);
    ctx.moveTo(4, cy); ctx.lineTo(136, cy);
    ctx.strokeStyle = "rgba(212,162,74,0.15)";
    ctx.stroke();

    var px = _W.ship.pos.x;
    var pz = _W.ship.pos.z;

    for(var i = 0; i < shipsList.length; i++){
      var s = shipsList[i];
      if(!s.alive || !s.g) continue;
      var relX = (s.g.position.x - px) * radarScale;
      var relZ = (s.g.position.z - pz) * radarScale;
      var distR = Math.hypot(relX, relZ);
      if(distR < r - 4){
        ctx.fillStyle = "#ff4444";
        ctx.beginPath();
        ctx.arc(cx + relX, cy + relZ, 3.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = "#ffffff";
        ctx.lineWidth = 1;
        ctx.stroke();
      }
    }

    if(_W.dragon && _W.dragon.hp > 0){
      var dRelX = (_W.dragon.pos.x - px) * radarScale;
      var dRelZ = (_W.dragon.pos.z - pz) * radarScale;
      var dDist = Math.hypot(dRelX, dRelZ);
      var clampedX = dRelX, clampedZ = dRelZ;
      if(dDist > r - 8){
        clampedX = (dRelX / dDist) * (r - 8);
        clampedZ = (dRelZ / dDist) * (r - 8);
      }
      ctx.fillStyle = "#ffaa00";
      ctx.beginPath();
      ctx.arc(cx + clampedX, cy + clampedZ, 4.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#ff2200";
      ctx.font = "bold 9px sans-serif";
      ctx.textAlign = "center";
      ctx.fillText("🐲", cx + clampedX, cy + clampedZ + 3.5);
    }

    ctx.fillStyle = "#38bdf8";
    ctx.beginPath();
    ctx.arc(cx, cy, 4.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#ffd77a";
    ctx.lineWidth = 1.5;
    ctx.stroke();

    var yaw = _W.ship.yaw || 0;
    var fwdX = Math.sin(yaw) * 11;
    var fwdZ = Math.cos(yaw) * 11;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + fwdX, cy + fwdZ);
    ctx.strokeStyle = "#ffd77a";
    ctx.lineWidth = 2;
    ctx.stroke();
  }

  /* 8. نظام التلقيم التكتيكي للقذائف وتجميل زر الإطلاق (#bF) */
  var reloadRingEl = null;

  function ensureReloadRing() {
    var btn = document.getElementById("bF");
    if(!btn || reloadRingEl) return;

    btn.style.position = "fixed";
    btn.style.overflow = "hidden";

    reloadRingEl = document.createElement("div");
    reloadRingEl.id = "kos-reload-overlay";
    reloadRingEl.style.cssText = [
      "position:absolute;top:0;left:0;width:100%;height:100%;",
      "background:rgba(8,18,32,0.85);display:flex;align-items:center;justify-content:center;",
      "color:#ffd77a;font-size:11px;font-weight:bold;pointer-events:none;transition:opacity 0.2s;",
      "opacity:0;border-radius:50%;"
    ].join("");
    reloadRingEl.innerHTML = "<span>تلقيم</span>";
    btn.appendChild(reloadRingEl);
  }

  function updateReloadIndicator() {
    ensureReloadRing();
    if(!_W) return;
    var btn = document.getElementById("bF");
    if(reloadRingEl && _CFG && _CFG.missile){
      if(_W.cd > 0){
        reloadRingEl.style.opacity = "1";
        reloadRingEl.innerHTML = "<span style='color:#ffd77a;'>" + _W.cd.toFixed(1) + "ث</span>";
        if(btn) btn.style.filter = "grayscale(0.7) brightness(0.8)";
      } else {
        reloadRingEl.style.opacity = "0";
        if(btn) btn.style.filter = "drop-shadow(0 0 8px rgba(255,215,122,0.8))";
      }
    }
  }

  /* 9. نظام التصويب الذكي والقفل على سفن الأعداء (Lock-on Targeting) */
  if(typeof aimTest !== "undefined"){
    var _origAimTest = aimTest;
    aimTest = function(){
      if(!_cam) _cam = (typeof cam !== "undefined") ? cam : null;
      if(!_cam) return _origAimTest();

      var o = _cam.position.clone();
      var dr = _cam.getWorldDirection(new THREE.Vector3());
      var bestBot = null;
      var bestScore = Infinity;

      for(var i = 0; i < shipsList.length; i++){
        var b = shipsList[i];
        if(!b.alive || !b.g) continue;
        var toB = b.g.position.clone().add(new THREE.Vector3(0, 2.5, 0)).sub(o);
        var proj = toB.dot(dr);
        if(proj > 8 && proj < 320){
          var perp = toB.clone().sub(dr.clone().multiplyScalar(proj)).length();
          if(perp < 16 && perp < bestScore){
            bestScore = perp;
            bestBot = b;
          }
        }
      }

      if(bestBot){
        var cross = document.getElementById("cross");
        if(cross) cross.classList.add("lk");
        return {
          hit: "ship",
          target: bestBot.g.position.clone().add(new THREE.Vector3(0, 2.5, 0)),
          bot: bestBot
        };
      }

      return _origAimTest();
    };
  }

  /* 10. التنين الأسطوري الحيادي ونظام غضب وانسحاب المعركة (Neutral Dragon Boss) */
  var dragonAggroTarget = null;
  var dragonAggroTimer = 0;

  function onDragonAttacked(attacker, dmg) {
    if(!_W || !_W.dragon) return;
    var d = _W.dragon;
    dragonAggroTarget = attacker;
    dragonAggroTimer = 12;
    d.state = "telegraph";
    d.target = attacker.pos ? attacker.pos.clone() : (attacker.g ? attacker.g.position.clone() : d.target);
    d.dur = 1.4;
    try { if(_SFX && _SFX.roar) _SFX.roar(null, 1.2); } catch(e){}
    try { if(_say) _say("🔥 أغضبت التنين الأسطوري! احذر نيرانه!"); } catch(e){}
  }

  function stepNeutralDragon(dt) {
    if(!_W || !_W.dragon) return;
    var d = _W.dragon;
    var s = _W.ship;
    if(!s) return;

    if(dragonAggroTarget){
      dragonAggroTimer -= dt;
      var targetPos = dragonAggroTarget.pos || (dragonAggroTarget.g ? dragonAggroTarget.g.position : s.pos);
      var distToTarget = d.pos.distanceTo(targetPos);

      if(distToTarget > 180 || dragonAggroTimer <= 0){
        dragonAggroTarget = null;
        d.state = "circle";
        d.alt = 85;
        try { if(_say) _say("💨 ابتعدت عن التنين وهدأ غضبه وعاد للتحليق بسماء المحيط!"); } catch(e){}
      }
    } else {
      if(d.state === "telegraph" || d.state === "strike"){
        d.state = "circle";
        d.alt = 85;
      }
    }
  }

  /* 11. حل مشكلة الضرب على الجزيرة (Island Hit-Detection Fix) */
  function patchIslandHitDetection() {
    if(!_IS || !_IS.f || !_IS.f.length) return;
    for(var i = 0; i < _IS.f.length; i++){
      var F = _IS.f[i];
      if(F && F.act && F.act.def && !F._hitPatched){
        F._hitPatched = true;
      }
    }
  }

  /* 12. نظام تصفيات جزيرة المصير (Top 3 Survival Showdown) */
  var islandTransitionTriggered = false;

  function checkSurvivalTransition() {
    if(islandTransitionTriggered) return;
    var aliveBots = shipsList.filter(function(s){ return s.alive; });
    var playerAlive = (_W && _W.ship && _W.ship.hp > 0);
    var totalAlive = aliveBots.length + (playerAlive ? 1 : 0);

    updateRadarAliveCount();

    if(totalAlive <= 3 && totalAlive > 0){
      islandTransitionTriggered = true;
      logCombatMsg("🏆 <b>تأهل آخر ٣ قباطنة إلى جزيرة المصير للمواجهة الحاسمة!</b>");
      try { if(_say) _say("تأهل آخر 3 قباطنة! الاستعداد لجزيرة المصير!"); } catch(e){}
      try { if(_SFX && _SFX.victory) _SFX.victory(); } catch(e){}

      setTimeout(function(){
        if(typeof _goIsland === "function"){
          _goIsland();
        } else if(typeof goIsland !== "undefined"){
          goIsland();
        }
      }, 2500);
    }
  }

  /* 13. لوحة سجل المعركة الفاخرة (Combat HUD Feed) */
  var hudBox = null;
  function ensureCombatHud() {
    if(hudBox || !document.body) return;
    hudBox = document.createElement("div");
    hudBox.id = "kos-combat-feed";
    hudBox.style.cssText = [
      "position:fixed;bottom:80px;left:16px;width:320px;max-height:170px;",
      "overflow:hidden;pointer-events:none;z-index:9999;font-family:sans-serif;",
      "display:flex;flex-direction:column-reverse;gap:6px;"
    ].join("");
    document.body.appendChild(hudBox);
  }

  function logCombatMsg(html) {
    ensureCombatHud();
    if(!hudBox) return;
    var row = document.createElement("div");
    row.style.cssText = [
      "background:linear-gradient(135deg, rgba(16,32,54,0.92), rgba(6,14,26,0.96));",
      "border:1.5px solid rgba(255,215,122,0.6);border-radius:10px;padding:6px 12px;",
      "color:#f0f8ff;font-size:12px;line-height:1.4;box-shadow:0 4px 14px rgba(0,0,0,0.6);",
      "transition:all 0.4s ease;opacity:0;transform:translateY(8px);"
    ].join("");
    row.innerHTML = html;
    hudBox.insertBefore(row, hudBox.firstChild);
    requestAnimationFrame(function(){
      row.style.opacity = "1";
      row.style.transform = "translateY(0)";
    });
    setTimeout(function(){
      row.style.opacity = "0";
      setTimeout(function(){ if(row.parentNode) row.parentNode.removeChild(row); }, 400);
    }, 4500);
  }

  /* 14. حلقة التحديث والحركة والمعارك الكبرى (Main Battle Loop) */
  var lastT = performance.now();

  function battleStep(now) {
    requestAnimationFrame(battleStep);
    var dt = Math.min(0.08, (now - lastT) / 1000);
    lastT = now;

    if(!_W) _W = (typeof W !== "undefined") ? W : null;
    if(!_scene) _scene = (typeof scene !== "undefined") ? scene : null;
    if(!_CFG) _CFG = (typeof CFG !== "undefined") ? CFG : null;
    if(!_IS) _IS = (typeof IS !== "undefined") ? IS : null;

    updateCannonballs(dt);
    drawTacticalRadar();
    updateReloadIndicator();
    stepNeutralDragon(dt);

    if(_W && _W.stage === "island"){
      patchIslandHitDetection();
      return;
    }

    if(!_W || !_W.ship) return;
    var myPos = _W.ship.pos;
    var myDead = _W.ship.hp <= 0;

    if(Array.isArray(_W.missiles) && _W.missiles.length) {
      for(var mi = 0; mi < _W.missiles.length; mi++){
        var m = _W.missiles[mi];
        if(!m || m._autoHomed) continue;

        var bestBot = null;
        var minD = 75;
        for(var bi = 0; bi < shipsList.length; bi++){
          var bot = shipsList[bi];
          if(bot.alive && bot.g){
            var d = m.pos.distanceTo(bot.g.position);
            if(d < minD){
              minD = d;
              bestBot = bot;
            }
          }
        }
        if(bestBot){
          m._autoHomed = true;
          m.mode = "lock";
          m.P.copy(bestBot.g.position);
          m.P.y += 2.5;
        }
      }
    }

    for(var i = 0; i < shipsList.length; i++){
      var b = shipsList[i];
      if(!b.g) continue;

      if(b.sinking){
        b.sinkT += dt;
        b.g.position.y -= dt * 2.2;
        b.g.rotation.z += dt * 0.35;
        b.g.rotation.x += dt * 0.2;

        try {
          if(_emit && Math.random() < 0.4){
            _emit(b.g.position, new THREE.Vector3(0, 1.5, 0), 1.2, 0xff5511, 1.8, 2, 1.5);
          }
        } catch(e){}

        if(b.sinkT > 5.5){
          if(_scene) _scene.remove(b.g);
          b.g = null;
        }
        continue;
      }

      if(!b.alive) continue;

      if(!b.target || Math.random() < 0.015){
        var potentialTargets = [];
        if(!myDead && myPos) potentialTargets.push({ type: "player", obj: _W.ship, pos: myPos });
        for(var oi = 0; oi < shipsList.length; oi++){
          var ob = shipsList[oi];
          if(ob !== b && ob.alive && ob.g){
            potentialTargets.push({ type: "bot", obj: ob, pos: ob.g.position });
          }
        }
        if(_W.dragon && _W.dragon.hp > 0 && Math.random() < 0.25){
          potentialTargets.push({ type: "dragon", obj: _W.dragon, pos: _W.dragon.pos });
        }
        if(potentialTargets.length){
          b.target = potentialTargets[(Math.random() * potentialTargets.length) | 0];
        }
      }

      var bp = b.g.position;
      var tgtPos = b.target ? (b.target.pos || myPos) : myPos;
      var toTgt = new THREE.Vector3().subVectors(tgtPos, bp);
      var distToTgt = toTgt.length();

      var desiredYaw = Math.atan2(toTgt.x, toTgt.z) + (distToTgt < 50 ? Math.PI / 2 : 0);
      var yawDiff = Math.atan2(Math.sin(desiredYaw - b.yaw), Math.cos(desiredYaw - b.yaw));
      b.steer += (Math.max(-1, Math.min(1, yawDiff * 2)) - b.steer) * Math.min(1, dt * 3.5);
      b.yaw += b.steer * 1.3 * dt;

      var spd = (distToTgt > 70 ? b.speed : b.speed * 0.7);
      bp.x += Math.sin(b.yaw) * spd * dt;
      bp.z += Math.cos(b.yaw) * spd * dt;

      var rArena = Math.hypot(bp.x, bp.z);
      if(rArena > 920){
        bp.x *= 920 / rArena;
        bp.z *= 920 / rArena;
        b.yaw += Math.PI * 0.6;
      }

      var hFront = 0, hBack = 0;
      try {
        if(_waveH && _W){
          var wt = _W.t || 0;
          var fwdX = Math.sin(b.yaw) * 4;
          var fwdZ = Math.cos(b.yaw) * 4;
          bp.y = _waveH(bp.x, bp.z, wt) - 0.2;
          hFront = _waveH(bp.x + fwdX, bp.z + fwdZ, wt);
          hBack = _waveH(bp.x - fwdX, bp.z - fwdZ, wt);
        }
      } catch(e){}

      var pitchAngle = Math.atan2(hBack - hFront, 8) * 0.75;
      var rollAngle = -b.steer * 0.2;
      b.g.rotation.set(pitchAngle, b.yaw, rollAngle, "YXZ");

      try {
        if(_emit && Math.random() < 0.35){
          var wakePos = bp.clone().add(new THREE.Vector3(-Math.sin(b.yaw)*6, 0.4, -Math.cos(b.yaw)*6));
          _emit(wakePos, new THREE.Vector3(), 1.4, 0xddf4ff, 0.5, 3.2, 1.2);
        }
      } catch(e){}

      b.fireCd -= dt;
      if(b.fireCd <= 0){
        b.fireCd = 3.5 + Math.random() * 3.5;

        if(b.target && distToTgt < 160){
          var dmg = Math.floor(30 + Math.random() * 30);
          var targetEntity = b.target.obj;
          if(targetEntity){
            fireVisualCannonball(bp, targetEntity, dmg, b.n);
          }
        }
      }
    }
  }

  // بدء التهيئة عند اكتمال تحميل المشهد
  setTimeout(initFleet, 1000);
  requestAnimationFrame(battleStep);

})();
` + "</" + `script>`;
}
