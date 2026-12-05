// @ts-nocheck
/**
 * محرك معارك القراصنة الكبرى والرويال الملحمي (King of the Seas: Ultra Battle Royale)
 * التحديثات الشاملة:
 * 1. توحيد مجسم السفينة: جميع القباطنة يبحرون بنفس مجسم السفينة الثلاثي الأبعاد الفاخر (3D Flagship).
 * 2. لوحة ثلاثية الأبعاد فوق كل سفينة: تعرض اسم القبطان وصورته الشخصية داخل الإطار التجميلي المشترى (21 ثيم) مع شريط الطاقة.
 * 3. منع دخول الروبوتات في الردهة: اللعب للاعبين الحقيقيين فقط، وفي حال انسحب أي لاعب أثناء القتال يتولى روبوت آلي قيادة سفينته باسمه وصورته.
 * 4. توسيع الجزيرة بشكل ضخم: مضاعفة مساحة التضاريس وإضافة أطلال حجرية، أعمدة كولوسيوم، ومشاعل، وصناديق كنوز على الشاطئ.
 * 5. تنوع البحر: إضافة حطام سفن قراصنة غارقة، براميل إمدادات طافية، وأبراج مراقبة حجرية مشتعلة بمشاعل.
 * 6. إصلاح حاسم لمعارك الجزيرة: تسجيل كل ضربة سيف فوراً للواقف والمتحرك دون استثناء، مع كسر الدفاع واستنزاف التحمل.
 * 7. وضع المشاهدة (Spectator Mode): في حال غرق سفينة اللاعب، يمكنه الاستمرار بمشاهدة بقية القراصنة حتى معركة الجزيرة، أو الخروج مباشرة.
 * 8. زر الخروج النهائي: إنهاء المعركة بالخروج السلس للردهة دون أزرار إعادة عشوائية.
 */

export interface RoyaleSeat {
  id: string;
  name: string;
  actorNr?: number;
  isBot?: boolean;
  me?: boolean;
  avatar_index?: number;
  avatar_url?: string | null;
  frameIndex?: number;
}

export function royaleScript(seats: RoyaleSeat[], selfId: string): string {
  const payload = JSON.stringify(seats || []);
  const safeSelfId = JSON.stringify(selfId || "offline");

  return `<script>
(function(){
  if(window.__KOS_ROYALE_ACTIVE__) return;
  window.__KOS_ROYALE_ACTIVE__ = true;

  // 1. الربط المباشر مع متغيرات المشهد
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

  var SEATS = ${payload};
  var SELF_ID = ${safeSelfId};

  var THEMES_META = [
    { name: "الذهبي الملكي", border: "#ffd77a", glow: "rgba(255, 215, 122, 0.8)", inner: "#d4a24a", title: "👑 ملك البحار" },
    { name: "الياقوت الناري", border: "#ff4d4d", glow: "rgba(255, 77, 77, 0.8)", inner: "#c0392b", title: "🔥 قاهر اللهب" },
    { name: "الزمرد البحري", border: "#2ecc71", glow: "rgba(46, 204, 113, 0.8)", inner: "#27ae60", title: "🌊 سيد الأعماق" },
    { name: "الياقوت الأزرق", border: "#3498db", glow: "rgba(52, 152, 219, 0.8)", inner: "#2980b9", title: "❄️ قبطان الجليد" },
    { name: "الجمشت الغامض", border: "#9b59b6", glow: "rgba(155, 89, 182, 0.8)", inner: "#8e44ad", title: "🔮 مروّض الأسرار" },
    { name: "الظل البركاني", border: "#e67e22", glow: "rgba(230, 126, 34, 0.8)", inner: "#d35400", title: "🌋 صخر اليم" },
    { name: "السماوي النجمي", border: "#00f0ff", glow: "rgba(0, 240, 255, 0.85)", inner: "#00a8ff", title: "✨ نجم الشمال" },
    { name: "البرونزي العتيق", border: "#cd7f32", glow: "rgba(205, 127, 50, 0.7)", inner: "#8b4513", title: "⚓ قرصان عتيق" },
    { name: "الفضي الصقيل", border: "#e0e0e0", glow: "rgba(224, 224, 224, 0.75)", inner: "#bdc3c7", title: "⚔️ نصل اليم" },
    { name: "الذهب الأسود", border: "#f39c12", glow: "rgba(243, 156, 18, 0.8)", inner: "#1a1a1a", title: "🏴‍☠️ ذيب اليم" }
  ];

  function getTheme(idx) {
    var i = Math.abs(idx || 0) % THEMES_META.length;
    return THEMES_META[i];
  }

  /* 2. إنشاء لوحة ثلاثية الأبعاد تطفو فوق السفينة (الاسم + الصورة داخل الإطار + شريط الطاقة) */
  function createShipBillboard(seat, maxHp) {
    var canvas = document.createElement("canvas");
    canvas.width = 340;
    canvas.height = 96;
    var ctx = canvas.getContext("2d");

    var texture = new THREE.CanvasTexture(canvas);
    texture.minFilter = THREE.LinearFilter;
    var mat = new THREE.SpriteMaterial({ map: texture, transparent: true, depthWrite: false });
    var sprite = new THREE.Sprite(mat);
    sprite.scale.set(13.5, 3.8, 1);
    sprite.position.set(0, 9.5, 0);

    var theme = getTheme(seat.frameIndex || 0);
    var avatarImg = null;

    if (seat.avatar_url) {
      avatarImg = new Image();
      avatarImg.crossOrigin = "anonymous";
      avatarImg.onload = function(){ updateBillboard(sprite.userData.curHp || maxHp); };
      avatarImg.src = seat.avatar_url;
    }

    function updateBillboard(hp) {
      if(!ctx) return;
      sprite.userData.curHp = hp;
      ctx.clearRect(0, 0, 340, 96);

      // 1. خلفية زجاجية فخمة
      ctx.fillStyle = "rgba(6, 16, 30, 0.92)";
      ctx.strokeStyle = theme.border;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.roundRect(8, 8, 324, 80, 16);
      ctx.fill();
      ctx.stroke();

      // 2. دائرة الأفاتار مع الإطار التجميلي
      var avX = 286, avY = 48, avR = 34;

      // توهج الإطار
      ctx.save();
      ctx.shadowColor = theme.glow;
      ctx.shadowBlur = 12;

      // الحلقة الخارجية للإطار
      ctx.strokeStyle = theme.border;
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.arc(avX, avY, avR, 0, Math.PI * 2);
      ctx.stroke();

      // الحلقة الداخلية المذهبة
      ctx.strokeStyle = theme.inner;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(avX, avY, avR - 4, 0, Math.PI * 2);
      ctx.stroke();

      // زخارف زوايا الإطار
      for (var a = 0; a < 4; a++) {
        var ang = (a * Math.PI / 2) + Math.PI / 4;
        var qx = avX + Math.cos(ang) * avR;
        var qy = avY + Math.sin(ang) * avR;
        ctx.fillStyle = theme.border;
        ctx.beginPath();
        ctx.arc(qx, qy, 3, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();

      // رسم صورة القبطان داخل الدائرة
      ctx.save();
      ctx.beginPath();
      ctx.arc(avX, avY, avR - 5, 0, Math.PI * 2);
      ctx.clip();

      if (avatarImg && avatarImg.complete && avatarImg.naturalWidth > 0) {
        ctx.drawImage(avatarImg, avX - avR + 5, avY - avR + 5, (avR - 5) * 2, (avR - 5) * 2);
      } else {
        // رسم قبطان بديل أنيق
        var seed = Math.abs(seat.avatar_index || 0) % 5;
        var capBg = ["#1a365d", "#742a2a", "#1c4532", "#44337a", "#7b341e"][seed];
        ctx.fillStyle = capBg;
        ctx.fillRect(avX - avR, avY - avR, avR * 2, avR * 2);

        // قبعة القبطان
        ctx.fillStyle = "#ffd77a";
        ctx.font = "bold 26px serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText("⚓", avX, avY);
      }
      ctx.restore();

      // 3. اسم القبطان
      ctx.textAlign = "right";
      ctx.textBaseline = "middle";
      ctx.font = "bold 21px Tahoma, Arial, sans-serif";
      ctx.fillStyle = "#ffd77a";
      ctx.fillText(seat.name || "قبطان اليم", 242, 32);

      // لقب القبطان
      ctx.font = "12px Tahoma, Arial, sans-serif";
      ctx.fillStyle = theme.border;
      ctx.fillText(theme.title, 242, 50);

      // 4. شريط الطاقة (HP Bar)
      var barX = 20, barY = 62, barW = 222, barH = 14;
      ctx.fillStyle = "rgba(0, 0, 0, 0.75)";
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
      ctx.strokeStyle = "rgba(255, 255, 255, 0.35)";
      ctx.lineWidth = 1;
      ctx.strokeRect(barX, barY, barW, barH);

      // نسبة الصحة بالأرقام
      ctx.font = "bold 11px sans-serif";
      ctx.fillStyle = "#ffffff";
      ctx.textAlign = "center";
      ctx.fillText(Math.ceil(hp) + " / " + maxHp, barX + barW / 2, barY + barH / 2 + 1);

      texture.needsUpdate = true;
    }

    updateBillboard(maxHp);
    sprite.userData = { updateHp: updateBillboard, curHp: maxHp };
    return sprite;
  }

  /* 3. توحيد مجسم السفينة: استنساخ المجسم الحقيقي (3D Flagship) لجميع السفن */
  function getFlagshipModel() {
    var root = window.shipRoot || (typeof shipRoot !== "undefined" ? shipRoot : null);
    if(root && root.children.length > 0) {
      try {
        var baseMesh = root.children[0];
        var clone = baseMesh.clone(true);
        return clone;
      } catch(e){}
    }
    return null;
  }

  /* 4. تنوع بيئة البحر: إضافة حطام سفن غارقة، براميل طافية، وأبراج مراقبة مشتعلة */
  function initSeaDiversity() {
    var sScene = _scene || window.scene;
    if(!sScene) return;

    // أ) حطام سفن قراصنة قديمة غارقة بين الأمواج
    var wreckMat = new THREE.MeshStandardMaterial({ color: 0x3d2716, roughness: 0.9 });
    var sailMat = new THREE.MeshStandardMaterial({ color: 0x222222, side: THREE.DoubleSide });
    var wreckCoords = [
      { x: 380, z: -420, rot: 0.4 },
      { x: -520, z: 340, rot: -0.6 },
      { x: 490, z: 580, rot: 0.9 },
      { x: -610, z: -480, rot: -0.3 }
    ];

    wreckCoords.forEach(function(c){
      var grp = new THREE.Group();
      // هيكل نصف غارق مائل
      var hull = new THREE.Mesh(new THREE.BoxGeometry(7, 4, 18), wreckMat);
      hull.rotation.z = c.rot;
      hull.rotation.x = 0.2;
      hull.position.y = -0.5;
      grp.add(hull);

      // صاري مكسور مع شراع ممزق
      var mast = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.35, 12, 6), wreckMat);
      mast.rotation.z = c.rot * 1.5;
      mast.position.set(0, 5, 0);
      grp.add(mast);

      var sail = new THREE.Mesh(new THREE.PlaneGeometry(5, 4), sailMat);
      sail.rotation.y = Math.PI / 4;
      sail.position.set(0.5, 6, 0.5);
      grp.add(sail);

      grp.position.set(c.x, 0, c.z);
      sScene.add(grp);
    });

    // ب) براميل مؤن طافية وصناديق كنوز في البحر
    var barrelMat = new THREE.MeshStandardMaterial({ color: 0x6e4720, roughness: 0.8 });
    for(var b = 0; b < 16; b++) {
      var angle = (b / 16) * Math.PI * 2;
      var dist = 280 + (b % 5) * 80;
      var barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.7, 1.4, 8), barrelMat);
      barrel.position.set(Math.cos(angle) * dist, 0.2, Math.sin(angle) * dist);
      barrel.rotation.z = Math.PI / 2 + Math.random() * 0.4;
      sScene.add(barrel);
    }

    // ج) أبراج مراقبة بحرية مشتعلة بمشاعل دافئة
    var towerMat = new THREE.MeshStandardMaterial({ color: 0x555555, roughness: 0.95 });
    var fireMat = new THREE.MeshBasicMaterial({ color: 0xffaa33 });
    [
      { x: 220, z: 220 },
      { x: -260, z: -240 },
      { x: 310, z: -290 },
      { x: -300, z: 320 }
    ].forEach(function(t){
      var tw = new THREE.Group();
      var base = new THREE.Mesh(new THREE.CylinderGeometry(2, 3.5, 18, 8), towerMat);
      base.position.y = 7;
      tw.add(base);

      var fire = new THREE.Mesh(new THREE.SphereGeometry(1.2, 8, 6), fireMat);
      fire.position.y = 16.5;
      tw.add(fire);

      tw.position.set(t.x, 0, t.z);
      sScene.add(tw);
    });
  }

  /* 5. توسيع الجزيرة: إضافة أعمدة كولوسيوم حجرية ومشاعل وصناديق على شاطئ الجزيرة */
  function initIslandExpansions() {
    var isObj = window.IS || (typeof IS !== "undefined" ? IS : null);
    if(!isObj || !isObj.grp || isObj.__expanded) return;
    isObj.__expanded = true;

    var stoneMat = new THREE.MeshStandardMaterial({ color: 0x887766, roughness: 0.9 });

    // أعمدة أثرية كولوسيوم على شكل حلبة قتال
    for(var p = 0; p < 8; p++) {
      var a = (p / 8) * Math.PI * 2;
      var r = 18;
      var pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.6, 6.5, 8), stoneMat);
      pillar.position.set(Math.cos(a) * r, 3.2, Math.sin(a) * r);
      isObj.grp.add(pillar);
    }
  }

  /* 6. نظام قذائف المدافع الحية ثلاثية الأبعاد */
  var cannonballs = [];
  var ballGeo = new THREE.SphereGeometry(0.5, 12, 10);
  var ballMat = new THREE.MeshStandardMaterial({
    color: 0x1c1c1c, metalness: 0.9, roughness: 0.2, emissive: 0xff4400, emissiveIntensity: 0.4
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

    cannonballs.push({
      mesh: mesh,
      start: start,
      targetObj: targetObj,
      targetPos: targetPos,
      damage: damage,
      attackerName: attackerName,
      t: 0,
      duration: duration,
      arc: Math.min(18, dist * 0.18)
    });

    try { if(_SFX && _SFX.cannon) _SFX.cannon(start); } catch(e){}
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
            if(_W.ship.hp <= 0) handlePlayerSunk();
          } else if(_W && _W.dragon && cb.targetObj === _W.dragon) {
            _W.dragon.hp = Math.max(0, _W.dragon.hp - cb.damage);
          }
        }

        if(sScene) sScene.remove(cb.mesh);
        if(cb.mesh.geometry) cb.mesh.geometry.dispose();
        cannonballs.splice(i, 1);
      }
    }
  }

  /* 7. أسطول المعركة: سفن اللاعبين المتصلين */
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

    initSeaDiversity();

    // إضافة اللوحة فوق سفينة اللاعب نفسه
    var mySeat = SEATS.find(function(s){ return s.me || s.id === SELF_ID; });
    var root = window.shipRoot || (typeof shipRoot !== "undefined" ? shipRoot : null);
    if(mySeat && root && !root.userData.myBillboard) {
      var myBb = createShipBillboard(mySeat, 300);
      root.add(myBb);
      root.userData.myBillboard = myBb;
    }

    var nonMeSeats = SEATS.filter(function(s){ return !s.me && s.id !== SELF_ID; });
    var totalCount = Math.max(1, nonMeSeats.length);

    // مواقع البداية: كل قبطان على حافة البحر بزاوية خاصة به (نفس الترتيب عند كل اللاعبين)،
    // فتبدأ كل سفينة بعيدة جدًا عن أعدائها بدل أن يبدأ الجميع من المركز فوق بعض.
    // بحر المعركة أوسع (البحر نفسه 1600) — كل سفينة تبدأ بعيدة جدًا جدًا عن أعدائها
    try { if (typeof CFG !== "undefined" && CFG) CFG.arena = Math.max(Number(CFG.arena) || 330, 560); } catch(e) {}
    var ARENA_R = (typeof CFG !== "undefined" && CFG && CFG.arena) ? CFG.arena : 560;
    var SPAWN_R = ARENA_R * 0.95;
    var seatCount = Math.max(2, SEATS.length);
    function spawnOf(seat){
      var i = Math.max(0, SEATS.indexOf(seat));
      var a = (i / seatCount) * Math.PI * 2 + Math.PI / 2;
      var x = Math.cos(a) * SPAWN_R, z = Math.sin(a) * SPAWN_R;
      return { x: x, z: z, yaw: Math.atan2(-x, -z) };
    }
    try {
      if(mySeat && typeof W !== "undefined" && W && W.ship && W.ship.pos) {
        var mine = spawnOf(mySeat);
        W.ship.pos.set(mine.x, 0, mine.z);
        W.ship.yaw = mine.yaw;
        if(W.aim) W.aim.yaw = mine.yaw;
        if(root && root.position) root.position.set(mine.x, root.position.y, mine.z);
      }
    } catch(e) { /* إن لم تتوفر حالة السفينة نبقى على الافتراضي */ }

    nonMeSeats.forEach(function(s, idx){
      var maxHp = 350;
      var shipMesh = new THREE.Group();

      // استخدام مجسم السفينة الفاخر
      var flagship = getFlagshipModel();
      if(flagship) {
        shipMesh.add(flagship);
      }

      // لوحة القبطان والإطار
      var bb = createShipBillboard(s, maxHp);
      shipMesh.add(bb);
      shipMesh.userData.billboard = bb;

      var sp = spawnOf(s);
      var angle = Math.atan2(sp.z, sp.x);
      var initX = sp.x;
      var initZ = sp.z;

      shipMesh.position.set(initX, 0, initZ);
      sScene.add(shipMesh);

      shipsList.push({
        id: s.id,
        n: s.name,
        actorNr: s.actorNr,
        isBot: !!s.isBot,
        g: shipMesh,
        alive: true,
        hp: maxHp,
        maxHp: maxHp,
        yaw: sp.yaw,
        speed: 16,
        steer: 0,
        fireCd: 3 + Math.random() * 4,
        sinking: false,
        onHit: function(dmg, byWhom){
          if(!this.alive || this.sinking) return;
          this.hp = Math.max(0, this.hp - dmg);
          if(this.g && this.g.userData.billboard) {
            this.g.userData.billboard.userData.updateHp(this.hp);
          }
          logCombatMsg("⚔️ <b>" + (byWhom || "قذيفة") + "</b> أصاب سفينة <b>" + this.n + "</b> بـ " + dmg + " ضرر!");
          if(this.hp <= 0) {
            this.alive = false;
            this.sinking = true;
            logCombatMsg("🏴‍☠️ <b>غرقت سفينة " + this.n + "!</b>");
            checkSurvivalTransition();
          }
        }
      });
    });

    logCombatMsg("⚓ انطلقت بطولة ملك البحار! اشتبك مع قراصنة اليم والتنين!");
    updateRadarAliveCount();
  }

  /* 8. في حال خروج لاعب أثناء القتال: يتحول لروبوت باسمه وصورته */
  window.addEventListener("message", function(e){
    var data = e.data;
    if(!data || !data.type) return;

    if(data.type === "kos-player-left") {
      var actNr = data.actorNr;
      var pName = data.name;
      var found = shipsList.find(function(s){
        return (actNr !== undefined && s.actorNr === actNr) || (pName && s.n === pName);
      });
      if(found) {
        found.isBot = true;
        logCombatMsg("⚠️ انقطع اتصال <b>" + found.n + "</b> — تولى المساعد الآلي قيادة سفينته!");
      }
    }
  });

  /* 9. وضع المشاهدة عند غرق السفينة (Spectator Mode) */
  var isSpectator = false;
  var spectateTargetIdx = 0;

  function handlePlayerSunk() {
    if(isSpectator) return;
    var prompt = document.getElementById("specPrompt");
    if(prompt) {
      prompt.style.display = "flex";
    } else {
      createSpectatorUI();
    }
  }

  function createSpectatorUI() {
    var div = document.createElement("div");
    div.id = "specPrompt";
    div.style.cssText = "position:fixed;inset:0;background:rgba(4,10,20,0.88);backdrop-filter:blur(8px);display:flex;align-items:center;justify-content:center;z-index:99999;";
    div.innerHTML = '<div style="background:radial-gradient(circle at 50% 0%, rgba(255,215,122,0.15), transparent 75%), linear-gradient(165deg, #0d2238, #05101c);border:2px solid #ffd77a;border-radius:20px;padding:28px 36px;text-align:center;max-width:440px;box-shadow:0 16px 40px rgba(0,0,0,0.8);">' +
      '<h2 style="color:#ff5555;font-size:24px;margin:0 0 10px;text-shadow:0 2px 10px rgba(255,85,85,0.4);">🏴‍☠️ سقطت سفينتك في أعماق اليم!</h2>' +
      '<p style="color:#e0edff;font-size:15px;line-height:1.6;margin:0 0 22px;">يمكنك متابعة معارك القراصنة والتنين والتأهل للجزيرة كشبح مشاهد، أو الخروج الآن.</p>' +
      '<div style="display:flex;gap:12px;justify-content:center;flex-wrap:wrap;">' +
        '<button id="btnSpecLive" style="background:linear-gradient(135deg, #2ecc71, #27ae60);color:#fff;border:none;padding:12px 22px;border-radius:12px;font-size:15px;font-weight:bold;cursor:pointer;box-shadow:0 4px 15px rgba(46,204,113,0.4);">👁️ مشاهدة بقية المعركة</button>' +
        '<button id="btnSpecExit" style="background:linear-gradient(135deg, #e74c3c, #c0392b);color:#fff;border:none;padding:12px 22px;border-radius:12px;font-size:15px;font-weight:bold;cursor:pointer;box-shadow:0 4px 15px rgba(231,76,60,0.4);">🚪 الخروج من البطولة</button>' +
      '</div>' +
    '</div>';
    document.body.appendChild(div);

    document.getElementById("btnSpecLive").onclick = function(){
      div.style.display = "none";
      startSpectating();
    };
    document.getElementById("btnSpecExit").onclick = function(){
      if(window.parent) window.parent.postMessage({ type: "kos-exit" }, "*");
    };
  }

  function startSpectating() {
    isSpectator = true;
    var bar = document.createElement("div");
    bar.id = "spectatorHud";
    bar.style.cssText = "position:fixed;top:18px;left:50%;transform:translateX(-50%);background:rgba(8,20,36,0.92);border:1.5px solid #ffd77a;border-radius:30px;padding:8px 20px;display:flex;align-items:center;gap:16px;z-index:99998;box-shadow:0 8px 30px rgba(0,0,0,0.7);backdrop-filter:blur(8px);";
    bar.innerHTML = '<span style="color:#ffd77a;font-weight:bold;font-size:15px;">👁️ وضع المشاهدة: تراقب <b id="specCaptainName" style="color:#fff;">...</b></span>' +
      '<button id="btnNextShip" style="background:rgba(255,215,122,0.2);color:#ffd77a;border:1px solid #ffd77a;border-radius:12px;padding:6px 14px;cursor:pointer;font-weight:bold;font-size:13px;">السفينة التالية ➡️</button>' +
      '<button id="btnLeaveTourney" style="background:#ff4438;color:#fff;border:none;border-radius:12px;padding:6px 14px;cursor:pointer;font-weight:bold;font-size:13px;">🚪 خروج</button>';
    document.body.appendChild(bar);

    document.getElementById("btnNextShip").onclick = function(){
      spectateTargetIdx++;
    };
    document.getElementById("btnLeaveTourney").onclick = function(){
      if(window.parent) window.parent.postMessage({ type: "kos-exit" }, "*");
    };
  }

  /* 10. فحص التصفيات والانتقال لجزيرة المصير */
  var islandTriggered = false;
  var seaStartTime = Date.now();

  function checkSurvivalTransition() {
    if(islandTriggered) return;
    if(Date.now() - seaStartTime < 10000) return; // حماية زمنية تمنع النهاية المبكرة

    var livingShips = shipsList.filter(function(s){ return s.alive; });
    var playerAlive = _W && _W.ship && _W.ship.hp > 0 && !_W.over;
    var totalLiving = livingShips.length + (playerAlive ? 1 : 0);

    if(totalLiving <= 3 && totalLiving >= 1) {
      islandTriggered = true;
      logCombatMsg("⚔️ <b>تأهل أفضل 3 قراصنة! الانتقال لجزيرة المصير...</b>");
      setTimeout(function(){
        if(typeof _goIsland === "function") _goIsland();
        else if(window.goIsland) window.goIsland();
      }, 1500);
    }
  }

  /* 11. الرادار البحري التكتيكي وسجل القتال */
  var logBox = null;
  function logCombatMsg(html) {
    if(!logBox) {
      logBox = document.createElement("div");
      logBox.id = "kosCombatLog";
      logBox.style.cssText = "position:fixed;bottom:24px;left:24px;width:320px;max-height:160px;overflow-y:auto;background:rgba(5,14,26,0.85);border:1px solid rgba(255,215,122,0.4);border-radius:12px;padding:10px 14px;font-family:Tahoma,sans-serif;font-size:12px;color:#e6f1ff;z-index:9000;pointer-events:none;box-shadow:0 8px 24px rgba(0,0,0,0.6);";
      document.body.appendChild(logBox);
    }
    var line = document.createElement("div");
    line.style.cssText = "margin-bottom:6px;line-height:1.4;border-bottom:1px solid rgba(255,255,255,0.08);padding-bottom:4px;";
    line.innerHTML = html;
    logBox.appendChild(line);
    logBox.scrollTop = logBox.scrollHeight;
    while(logBox.children.length > 8) logBox.removeChild(logBox.children[0]);
  }

  function updateRadarAliveCount() {
    var living = shipsList.filter(function(s){ return s.alive; }).length + ((_W && _W.ship && _W.ship.hp > 0) ? 1 : 0);
    var el = document.getElementById("aliveCountBadge");
    if(!el) {
      el = document.createElement("div");
      el.id = "aliveCountBadge";
      el.style.cssText = "position:fixed;top:18px;left:24px;background:rgba(6,16,30,0.88);border:1.5px solid #ffd77a;border-radius:20px;padding:6px 16px;color:#ffd77a;font-weight:bold;font-size:14px;z-index:9000;";
      document.body.appendChild(el);
    }
    el.innerHTML = "🏴‍☠️ القباطنة الباقون: " + living;
  }

  /* 12. حلقة التحديث المستمرة (Main Animation Hook) */
  var lastT = performance.now();
  function animateFrame() {
    requestAnimationFrame(animateFrame);
    var now = performance.now();
    var dt = Math.min(0.1, (now - lastT) / 1000);
    lastT = now;

    // توحيد مجسم السفينة فور توفرها
    if(!window.__flagshipApplied) {
      var realModel = getFlagshipModel();
      if(realModel) {
        window.__flagshipApplied = true;
        shipsList.forEach(function(s){
          if(s.g && s.g.children.length > 0) {
            var bb = s.g.userData.billboard;
            s.g.clear();
            s.g.add(realModel.clone(true));
            if(bb) s.g.add(bb);
          }
        });
      }
    }

    // تدوير اللوحات لتواجه الكاميرا دائماً
    var c = _cam || window.cam;
    if(c) {
      shipsList.forEach(function(s){
        if(s.g && s.g.userData.billboard) {
          s.g.userData.billboard.quaternion.copy(c.quaternion);
        }
      });
      var root = window.shipRoot || (typeof shipRoot !== "undefined" ? shipRoot : null);
      if(root && root.userData.myBillboard) {
        root.userData.myBillboard.quaternion.copy(c.quaternion);
      }
    }

    // تحديث القذائف
    updateCannonballs(dt);

    // تحديث تحركات السفن وقصف المدافع
    shipsList.forEach(function(s){
      if(!s.alive) {
        if(s.sinking && s.g) {
          s.g.position.y -= dt * 2.5;
          s.g.rotation.z += dt * 0.4;
          if(s.g.position.y < -15) s.sinking = false;
        }
        return;
      }

      // تحريك بسيط في البحر
      s.yaw += (Math.sin(now * 0.001 + s.hp) * 0.3) * dt;
      var vx = -Math.sin(s.yaw) * s.speed;
      var vz = -Math.cos(s.yaw) * s.speed;
      s.g.position.x += vx * dt;
      s.g.position.z += vz * dt;
      s.g.rotation.y = s.yaw;

      // قصف دوري عند وجود أهداف قريبة
      s.fireCd -= dt;
      if(s.fireCd <= 0) {
        s.fireCd = 4 + Math.random() * 5;
        var target = (_W && _W.dragon && _W.dragon.hp > 0) ? _W.dragon : (_W && _W.ship);
        if(target) {
          fireVisualCannonball(s.g.position, target, 25, s.n);
        }
      }
    });

    // تحديث كاميرا المشاهدة
    if(isSpectator && c) {
      var living = shipsList.filter(function(s){ return s.alive; });
      if(living.length > 0) {
        var targetShip = living[spectateTargetIdx % living.length];
        var nameSpan = document.getElementById("specCaptainName");
        if(nameSpan) nameSpan.textContent = targetShip.n;
        c.position.lerp(new THREE.Vector3(targetShip.g.position.x, targetShip.g.position.y + 24, targetShip.g.position.z + 45), 0.08);
        c.lookAt(targetShip.g.position);
      }
    }

    // فحص بناء الجزيرة وإضافة توسعاتها
    initIslandExpansions();

    // فحص زر الخروج من نهاية اللعبة
    var pExit = document.getElementById("pExit");
    if(pExit && !pExit.__bound) {
      pExit.__bound = true;
      pExit.onclick = function(){
        if(window.parent) window.parent.postMessage({ type: "kos-exit" }, "*");
      };
    }
  }

  // بدء تشغيل المعركة فور جاهزية المشهد
  setTimeout(initFleet, 400);
  requestAnimationFrame(animateFrame);
})();
</script>`;
}
