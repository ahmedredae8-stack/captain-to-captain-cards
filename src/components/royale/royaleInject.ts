// @ts-nocheck
/**
 * محرك معارك القراصنة المشتركة ثلاثي الأبعاد في ملك البحار (King of the Seas Royale)
 * - يجمع كل سفن القراصنة (اللاعبين والبوتات) في بحر مشترك واحد مع فيزياء أمواج حقيقية.
 * - تبادل قذائف المدافع الحية والمرئية (3D Cannonballs) مع لهب المدافع وانفجارات المياه وهياكل الخشب.
 * - توجيه وقفل تلقائي لقذائف اللاعب نحو سفن الخصوم.
 * - أشرطة طاقة (HP Bar) وأسماء القراصنة تطفو فوق كل سفينة بتصميم ذهبي فاخر.
 * - ذكاء اصطناعي بحري ومناورات عسكرية للسفن، مع غرق درامي وانفجارات عند التدمير.
 */

export interface RoyaleSeat {
  id: string;
  name: string;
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

  // الربط المباشر مع متغيرات المشهد ومحرك Three.js
  var _scene = (typeof scene !== "undefined") ? scene : null;
  var _W = (typeof W !== "undefined") ? W : null;
  var _SFX = (typeof SFX !== "undefined") ? SFX : null;
  var _boom = (typeof boom !== "undefined") ? boom : null;
  var _emit = (typeof emit !== "undefined") ? emit : null;
  var _splash = (typeof splash !== "undefined") ? splash : null;
  var _popDmg = (typeof popDmg !== "undefined") ? popDmg : null;
  var _waveH = (typeof waveH !== "undefined") ? waveH : null;
  var _say = (typeof say !== "undefined") ? say : null;
  var _cam = (typeof cam !== "undefined") ? cam : null;

  if(_scene) window.scene = _scene;
  if(_W) window.W = _W;

  var SEATS = ${payload};
  var SELF_ID = ${safeSelfId};

  // التأكد من توفر مقاعد لا تقل عن 6 سفن في المعركة
  var BOT_NAMES_FALLBACK = [
    "اللحية السوداء", "صقر البحار", "البارون الأحمر", "ذو العين الواحدة",
    "أميرال العواصف", "شبح المحيط", "كابتن بربروسا", "سيد الأمواج"
  ];
  if(SEATS.length < 6){
    var needed = 6 - SEATS.length;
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
    { name: "نار القراصنة", hex: 0xd65d1e, dark: 0x6b2b0a }
  ];

  /* 1. إنشاء لوحة اسم وHP ثلاثية الأبعاد تطفو فوق السفينة */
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

  /* 2. بناء مجسم سفينة قراصنة إجرائي واقعي بالخشب والأشرعة والمدافع والراية */
  function buildProceduralPirateShip(colorHex, captainName, maxHp) {
    var ship = new THREE.Group();

    // الهيكل الخشبي (Hull)
    var woodMat = new THREE.MeshStandardMaterial({
      color: 0x4a2e18,
      roughness: 0.85,
      metalness: 0.1
    });
    var hullGeo = new THREE.BoxGeometry(4.6, 2.6, 14);
    var hull = new THREE.Mesh(hullGeo, woodMat);
    hull.position.y = 1.3;
    ship.add(hull);

    // مقدمة السفينة الحادة (Bow)
    var bowGeo = new THREE.ConeGeometry(2.8, 5, 4);
    var bow = new THREE.Mesh(bowGeo, woodMat);
    bow.rotation.x = Math.PI / 2;
    bow.rotation.z = Math.PI / 4;
    bow.position.set(0, 1.4, 9);
    ship.add(bow);

    // كابينة القبطان المرتفعة بالخلف (Stern Cabin)
    var cabinMat = new THREE.MeshStandardMaterial({ color: 0x331c0c, roughness: 0.8 });
    var cabin = new THREE.Mesh(new THREE.BoxGeometry(4.4, 2.4, 4.5), cabinMat);
    cabin.position.set(0, 3.3, -4.5);
    ship.add(cabin);

    // الصواري والأشرعة الملونة لأسطول القبطان
    var mastMat = new THREE.MeshStandardMaterial({ color: 0x241407, roughness: 0.9 });
    var sailMat = new THREE.MeshStandardMaterial({
      color: colorHex || 0xd4a24a,
      side: THREE.DoubleSide,
      roughness: 0.65
    });

    [-1.2, 3.6].forEach(function(zPos, idx){
      var mastH = idx === 0 ? 11.5 : 9.5;
      var mast = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.26, mastH, 8), mastMat);
      mast.position.set(0, mastH / 2 + 1.5, zPos);
      ship.add(mast);

      // عارضة الشراع
      var yard = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 5.6, 6), mastMat);
      yard.rotation.z = Math.PI / 2;
      yard.position.set(0, mastH * 0.76 + 1.5, zPos);
      ship.add(yard);

      // الشراع المقوس بانسيابية الرياح
      var sailGeo = new THREE.PlaneGeometry(5.2, mastH * 0.52, 6, 6);
      var pos = sailGeo.attributes.position;
      for(var pi = 0; pi < pos.count; pi++){
        var py = pos.getY(pi);
        pos.setZ(pi, Math.sin((py + mastH * 0.26) / (mastH * 0.52) * Math.PI) * 0.9);
      }
      sailGeo.computeVertexNormals();
      var sail = new THREE.Mesh(sailGeo, sailMat);
      sail.position.set(0, mastH * 0.65 + 1.5, zPos + 0.35);
      ship.add(sail);
    });

    // مدافع السفينة على الجانبين الأيمن والأيسر
    var cannonMat = new THREE.MeshStandardMaterial({ color: 0x151515, metalness: 0.85, roughness: 0.25 });
    [-1, 1].forEach(function(side){
      [-2.2, 0, 2.2].forEach(function(z){
        var cMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.26, 1.25, 8), cannonMat);
        cMesh.rotation.z = side * Math.PI / 2;
        cMesh.position.set(side * 2.35, 1.85, z);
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

  /* 3. نظام قذائف المدافع الحية ثلاثية الأبعاد (3D Cannonballs) */
  var cannonballs = [];
  var ballGeo = new THREE.SphereGeometry(0.45, 12, 10);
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
    var duration = Math.max(0.4, dist / 45); // سرعة القذيفة بالجو

    var cb = {
      mesh: mesh,
      start: start,
      targetObj: targetObj,
      targetPos: targetPos,
      damage: damage,
      attackerName: attackerName,
      t: 0,
      duration: duration,
      arc: Math.min(14, dist * 0.16)
    };

    cannonballs.push(cb);

    // صوت إطلاق المدفع ودخان الفوهة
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

      // تحديث موقع الهدف إذا كان يتحرك
      if(cb.targetObj) {
        if(cb.targetObj.pos) cb.targetPos.copy(cb.targetObj.pos);
        else if(cb.targetObj.g) cb.targetPos.copy(cb.targetObj.g.position);
      }

      // مسار قوسي فيزيائي
      var curPos = cb.start.clone().lerp(cb.targetPos, u);
      curPos.y += cb.arc * 4 * u * (1 - u);
      cb.mesh.position.copy(curPos);

      // أثر دخان وشرار خلف القذيفة
      try {
        if(_emit && Math.random() < 0.6) {
          _emit(curPos, new THREE.Vector3(), 0.4, 0xff7722, 0.6, 1.5, 1.2);
        }
      } catch(e){}

      // وصول القذيفة للهدف أو سطح الماء
      if(u >= 1){
        var hitPos = cb.targetPos.clone();
        hitPos.y = Math.max(0.5, hitPos.y);

        // انفجار ورذاذ ماء
        try { if(_boom) _boom(hitPos, 26, 8); } catch(e){}
        try { if(_splash) _splash(hitPos); } catch(e){}
        try { if(_popDmg) _popDmg(cb.damage, hitPos, cb.damage > 40); } catch(e){}

        // تطبيق الضرر على الهدف
        if(cb.targetObj) {
          if(typeof cb.targetObj.onHit === "function") {
            cb.targetObj.onHit(cb.damage, cb.attackerName);
          } else if(_W && _W.ship && (cb.targetObj === _W.ship || cb.targetObj === _W)) {
            _W.ship.hp = Math.max(0, _W.ship.hp - cb.damage);
            _W.shake = Math.max(_W.shake || 0, 0.28);
            logCombatMsg("💥 <b>" + cb.attackerName + "</b> أصاب سفينتك بـ " + cb.damage + " ضرر!");
            if(_W.ship.hp <= 0) _W.over = true;
          }
        }

        // إزالة مجسم القذيفة
        if(sScene) sScene.remove(cb.mesh);
        if(cb.mesh.geometry) cb.mesh.geometry.dispose();
        cannonballs.splice(i, 1);
      }
    }
  }

  /* 4. نشر أسطول سفن القراصنة في دائرة مرئية واضحة حول اللاعب */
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
      var maxHp = 300;

      var shipMesh = buildProceduralPirateShip(fleetColor.hex, s.name, maxHp);

      // توزيع السفن على مسافة ممتعة وقريبة ومرئية للعين (40 إلى 70 وحدة)
      var angle = (idx / totalCount) * Math.PI * 2 + (Math.random() * 0.4 - 0.2);
      var dist = 42 + (idx % 3) * 14;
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
        yaw: angle + Math.PI, // موجهة نحو المنتصف في البداية
        speed: 12 + Math.random() * 6,
        steer: 0,
        fireCd: 2 + Math.random() * 3,
        target: null,
        sinking: false,
        sinkT: 0,
        onHit: function(dmg, byWhom){
          if(!this.alive || this.sinking) return;
          this.hp = Math.max(0, this.hp - dmg);

          // تحديث شريط الطاقة فوق السفينة
          if(this.g && this.g.userData.billboard) {
            this.g.userData.billboard.userData.updateHp(this.hp);
          }

          // وميض أحمر للهيكل عند الإصابة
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

          // غرق السفينة عند نفاد طاقتها
          if(this.hp <= 0) {
            this.alive = false;
            this.sinking = true;
            this.sinkT = 0;
            logCombatMsg("🏴‍☠️ <b>سقطت وغرقت سفينة " + this.n + "!</b>");
            try { if(_boom && this.g) _boom(this.g.position.clone(), 60, 14); } catch(e){}
            try { if(_say) _say("غرقت سفينة " + this.n + "!"); } catch(e){}
          }
        }
      };

      shipsList.push(botObj);
    });

    logCombatMsg("⚓ أسطول القراصنة وصل بالكامل إلى البحر! استعد للقتال!");
  }

  /* 5. لوحة سجل المعركة الفاخرة (Combat HUD Feed) */
  var hudBox = null;
  function ensureCombatHud() {
    if(hudBox || !document.body) return;
    hudBox = document.createElement("div");
    hudBox.id = "kos-combat-feed";
    hudBox.style.cssText = [
      "position:fixed;bottom:80px;left:16px;width:310px;max-height:160px;",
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
      "border:1.5px solid rgba(255,215,122,0.55);border-radius:10px;padding:6px 10px;",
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

  /* 6. حلقة التحديث والحركة والقتال البحري (Main Battle Loop) */
  var lastT = performance.now();

  function battleStep(now) {
    requestAnimationFrame(battleStep);
    var dt = Math.min(0.08, (now - lastT) / 1000);
    lastT = now;

    if(!_W) _W = (typeof W !== "undefined") ? W : null;
    if(!_scene) _scene = (typeof scene !== "undefined") ? scene : null;

    // تحديث قذائف المدافع الحية
    updateCannonballs(dt);

    if(!_W || !_W.ship) return;
    var myPos = _W.ship.pos;
    var myDead = _W.ship.hp <= 0;

    // توجيه ومساعدة قذائف اللاعب نحو سفن الخصوم
    if(Array.isArray(_W.missiles) && _W.missiles.length) {
      for(var mi = 0; mi < _W.missiles.length; mi++){
        var m = _W.missiles[mi];
        if(!m || m._autoHomed) continue;

        // البحث عن أقرب سفينة عدو حية في مسار القذيفة
        var bestBot = null;
        var minD = 55;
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

    // تحديث حركة وسلوك كل سفينة قراصنة
    for(var i = 0; i < shipsList.length; i++){
      var b = shipsList[i];
      if(!b.g) continue;

      // تسلسل الغرق عند تدمير السفينة
      if(b.sinking){
        b.sinkT += dt;
        b.g.position.y -= dt * 2.2;
        b.g.rotation.z += dt * 0.35;
        b.g.rotation.x += dt * 0.2;

        // فقاعات ودخان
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

      // اختيار هدف للهجوم (اللاعب أو سفينة أخرى أو التنين)
      if(!b.target || Math.random() < 0.02){
        var potentialTargets = [];
        if(!myDead && myPos) potentialTargets.push({ type: "player", obj: _W.ship, pos: myPos });
        if(_W.dragon && _W.dragon.hp > 0) potentialTargets.push({ type: "dragon", obj: _W.dragon, pos: _W.dragon.pos });
        for(var oi = 0; oi < shipsList.length; oi++){
          var ob = shipsList[oi];
          if(ob !== b && ob.alive && ob.g){
            potentialTargets.push({ type: "bot", obj: ob, pos: ob.g.position });
          }
        }
        if(potentialTargets.length){
          b.target = potentialTargets[(Math.random() * potentialTargets.length) | 0];
        }
      }

      // المناورة والالتفاف: الحفاظ على مسافة مدافع (35-65 وحدة)
      var bp = b.g.position;
      var tgtPos = b.target ? (b.target.pos || myPos) : myPos;
      var toTgt = new THREE.Vector3().subVectors(tgtPos, bp);
      var distToTgt = toTgt.length();

      // تدوير السفينة لتكون جانبية بالنسبة للهدف لإطلاق مدافع الجانب (Broadside)
      var desiredYaw = Math.atan2(toTgt.x, toTgt.z) + (distToTgt < 45 ? Math.PI / 2 : 0);
      var yawDiff = Math.atan2(Math.sin(desiredYaw - b.yaw), Math.cos(desiredYaw - b.yaw));
      b.steer += (Math.max(-1, Math.min(1, yawDiff * 2)) - b.steer) * Math.min(1, dt * 3.5);
      b.yaw += b.steer * 1.3 * dt;

      // سرعة التقدم للأمام
      var spd = (distToTgt > 55 ? b.speed : b.speed * 0.65);
      bp.x += Math.sin(b.yaw) * spd * dt;
      bp.z += Math.cos(b.yaw) * spd * dt;

      // حدود حلبة البحر
      var rArena = Math.hypot(bp.x, bp.z);
      if(rArena > 260){
        bp.x *= 260 / rArena;
        bp.z *= 260 / rArena;
        b.yaw += Math.PI * 0.6;
      }

      // فيزياء الأمواج وميلان السفينة مع أمواج البحر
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

      // رغوة بيضاء في ماء البحر خلف السفينة
      try {
        if(_emit && Math.random() < 0.4){
          var wakePos = bp.clone().add(new THREE.Vector3(-Math.sin(b.yaw)*6, 0.4, -Math.cos(b.yaw)*6));
          _emit(wakePos, new THREE.Vector3(), 1.4, 0xddf4ff, 0.5, 3.2, 1.2);
        }
      } catch(e){}

      // إطلاق نيران المدافع الحية
      b.fireCd -= dt;
      if(b.fireCd <= 0){
        b.fireCd = 3.2 + Math.random() * 3.2;

        // إطلاق القذيفة نحو الهدف
        if(b.target && distToTgt < 140){
          var dmg = Math.floor(25 + Math.random() * 25);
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
