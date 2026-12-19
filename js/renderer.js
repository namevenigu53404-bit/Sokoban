/* Labirynt Sokobana — Renderer HTML5 Canvas (kamienny labirynt + portrety w bramie + animacja uwolnienia) */
(function () {
  "use strict";

  function easeOutCubic(t) {
    var f = 1 - t;
    return 1 - f * f * f;
  }

  function easeOutBack(t) {
    var c1 = 1.70158;
    var c3 = c1 + 1;
    var f = t - 1;
    return 1 + c3 * f * f * f + c1 * f * f;
  }

  function clamp(v, min, max) {
    return Math.max(min, Math.min(max, v));
  }

  function roundedRectPath(ctx, x, y, w, h, r) {
    var radius = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + radius, y);
    ctx.lineTo(x + w - radius, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
    ctx.lineTo(x + w, y + h - radius);
    ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
    ctx.lineTo(x + radius, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
    ctx.lineTo(x, y + radius);
    ctx.quadraticCurveTo(x, y, x + radius, y);
    ctx.closePath();
  }

  function hash2D(r, c) {
    var n = Math.sin(r * 127.1 + c * 311.7) * 43758.5453123;
    return n - Math.floor(n);
  }

  function createRenderer(canvas) {
    var ctx = canvas.getContext("2d");
    var layout = {
      width: 600,
      height: 440,
      dpr: 1,
      tileSize: 48,
      offsetX: 0,
      offsetY: 0,
      rows: 0,
      cols: 0
    };
    var particles = [];
    var photoCache = {};

    // Preload all configured gate photos
    var gatePhotos = window.SOKOBAN_GATE_PHOTOS || [];
    for (var pi = 0; pi < gatePhotos.length; pi++) {
      (function (photo) {
        var img = new Image();
        img.src = photo.src;
        photoCache[photo.src] = img;
      })(gatePhotos[pi]);
    }

    function getLoadedImage(photo) {
      if (!photo || !photo.src) return null;
      var img = photoCache[photo.src];
      if (!img) {
        img = new Image();
        img.src = photo.src;
        photoCache[photo.src] = img;
      }
      if (img.complete && img.naturalWidth > 0 && img.naturalHeight > 0) {
        return img;
      }
      return null;
    }

    function drawCoverImage(img, dx, dy, dw, dh, focalX, focalY) {
      var iw = img.naturalWidth;
      var ih = img.naturalHeight;
      var srcAspect = iw / ih;
      var dstAspect = dw / dh;
      var fx = typeof focalX === "number" ? focalX : 0.5;
      var fy = typeof focalY === "number" ? focalY : 0.4;

      var sx = 0;
      var sy = 0;
      var sw = iw;
      var sh = ih;

      if (srcAspect > dstAspect) {
        sw = ih * dstAspect;
        sx = clamp((iw - sw) * fx, 0, iw - sw);
      } else {
        sh = iw / dstAspect;
        sy = clamp((ih - sh) * fy, 0, ih - sh);
      }

      ctx.drawImage(img, sx, sy, sw, sh, dx, dy, dw, dh);
    }

    function resize(rows, cols) {
      var rect = canvas.parentElement.getBoundingClientRect();
      var isCompact = window.innerWidth <= 900;
      var pad = isCompact ? 12 : 16;
      var availW = Math.max(240, rect.width - pad);
      var availH = isCompact
        ? Math.max(240, Math.min(window.innerHeight * 0.56, 520))
        : Math.max(200, rect.height - 16);
      var dpr = Math.min(window.devicePixelRatio || 1, 2);

      var tileW = Math.floor(availW / Math.max(1, cols));
      var tileH = Math.floor(availH / Math.max(1, rows));
      var tileSize = Math.max(20, Math.min(72, Math.min(tileW, tileH)));

      var drawW = tileSize * cols;
      var drawH = tileSize * rows;

      var canvasW = isCompact
        ? drawW + 10
        : Math.max(drawW + 16, Math.min(availW + 16, drawW + 24));
      var canvasH = isCompact
        ? drawH + 10
        : Math.max(drawH + 16, Math.min(availH + 16, drawH + 24));

      if (canvas.width !== Math.round(canvasW * dpr) || canvas.height !== Math.round(canvasH * dpr)) {
        canvas.width = Math.round(canvasW * dpr);
        canvas.height = Math.round(canvasH * dpr);
        canvas.style.width = canvasW + "px";
        canvas.style.height = canvasH + "px";
      }

      layout.width = canvasW;
      layout.height = canvasH;
      layout.dpr = dpr;
      layout.tileSize = tileSize;
      layout.rows = rows;
      layout.cols = cols;
      layout.offsetX = Math.floor((canvasW - drawW) / 2);
      layout.offsetY = Math.floor((canvasH - drawH) / 2);
    }

    function getTileAtClientPoint(clientX, clientY) {
      var rect = canvas.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0 || layout.tileSize <= 0) return null;
      var scaleX = layout.width / rect.width;
      var scaleY = layout.height / rect.height;
      var cx = (clientX - rect.left) * scaleX;
      var cy = (clientY - rect.top) * scaleY;
      var c = Math.floor((cx - layout.offsetX) / layout.tileSize);
      var r = Math.floor((cy - layout.offsetY) / layout.tileSize);
      if (r < 0 || r >= layout.rows || c < 0 || c >= layout.cols) return null;
      return { r: r, c: c };
    }

    function spawnParticles(gridR, gridC, color, count, speedScale) {
      var speed = speedScale || 1;
      for (var i = 0; i < count; i++) {
        var angle = Math.random() * Math.PI * 2;
        var mag = (0.35 + Math.random() * 0.95) * speed;
        particles.push({
          gr: gridR + 0.5,
          gc: gridC + 0.5,
          vr: Math.sin(angle) * mag,
          vc: Math.cos(angle) * mag,
          life: 0,
          maxLife: 0.35 + Math.random() * 0.42,
          size: 0.05 + Math.random() * 0.07,
          color: color
        });
      }
    }

    function clearParticles() {
      particles.length = 0;
    }

    function updateParticles(dt) {
      for (var i = particles.length - 1; i >= 0; i--) {
        var p = particles[i];
        p.life += dt;
        if (p.life >= p.maxLife) {
          particles.splice(i, 1);
          continue;
        }
        p.gr += p.vr * dt;
        p.gc += p.vc * dt;
        p.vr *= 0.94;
        p.vc *= 0.94;
      }
    }

    function drawFloorTile(r, c, x, y, s) {
      var isAlt = (r + c) % 2 === 0;
      ctx.fillStyle = isAlt ? "#1b2029" : "#171b23";
      ctx.fillRect(x, y, s, s);

      var n = hash2D(r, c);
      ctx.strokeStyle = "rgba(255, 255, 255, 0.028)";
      ctx.lineWidth = 1;
      ctx.strokeRect(x + 1, y + 1, s - 2, s - 2);

      if (n > 0.65) {
        ctx.fillStyle = "rgba(255, 240, 210, 0.018)";
        ctx.fillRect(x + s * 0.14, y + s * 0.18, s * 0.3, s * 0.16);
      } else if (n < 0.28) {
        ctx.fillStyle = "rgba(0, 0, 0, 0.12)";
        ctx.fillRect(x + s * 0.55, y + s * 0.62, s * 0.25, s * 0.15);
      }
    }

    function drawWallTile(walls, rows, cols, r, c, x, y, s) {
      var up = r > 0 && walls[r - 1][c];
      var down = r < rows - 1 && walls[r + 1][c];
      var left = c > 0 && walls[r][c - 1];
      var right = c < cols - 1 && walls[r][c + 1];

      ctx.fillStyle = "#2b323e";
      ctx.fillRect(x, y, s, s);

      var grad = ctx.createLinearGradient(x, y, x, y + s);
      grad.addColorStop(0, "#3a4353");
      grad.addColorStop(0.55, "#2d3542");
      grad.addColorStop(1, "#212732");
      ctx.fillStyle = grad;
      ctx.fillRect(x, y, s, s);

      var inset = Math.max(2, s * 0.08);
      var brickPadTop = up ? 0 : inset;
      var brickPadBot = down ? 0 : inset;
      var brickPadLeft = left ? 0 : inset;
      var brickPadRight = right ? 0 : inset;

      ctx.fillStyle = "rgba(255,255,255,0.03)";
      ctx.fillRect(
        x + brickPadLeft,
        y + brickPadTop,
        s - brickPadLeft - brickPadRight,
        s - brickPadTop - brickPadBot
      );

      ctx.strokeStyle = "rgba(10, 13, 18, 0.45)";
      ctx.lineWidth = Math.max(1, s * 0.03);
      ctx.beginPath();
      var midY = y + s * 0.5;
      ctx.moveTo(x, midY);
      ctx.lineTo(x + s, midY);
      var topJoint = x + s * (r % 2 === 0 ? 0.52 : 0.34);
      ctx.moveTo(topJoint, y);
      ctx.lineTo(topJoint, midY);
      var botJoint = x + s * (r % 2 === 0 ? 0.28 : 0.66);
      ctx.moveTo(botJoint, midY);
      ctx.lineTo(botJoint, y + s);
      ctx.stroke();

      var edge = Math.max(2, s * 0.075);
      if (!up) {
        ctx.fillStyle = "rgba(210, 224, 248, 0.14)";
        ctx.fillRect(x, y, s, edge);
      }
      if (!left) {
        ctx.fillStyle = "rgba(210, 224, 248, 0.09)";
        ctx.fillRect(x, y, edge, s);
      }
      if (!down) {
        ctx.fillStyle = "rgba(8, 10, 14, 0.55)";
        ctx.fillRect(x, y + s - edge * 1.15, s, edge * 1.15);
      }
      if (!right) {
        ctx.fillStyle = "rgba(8, 10, 14, 0.4)";
        ctx.fillRect(x + s - edge, y, edge, s);
      }
    }

    function drawPlate(x, y, s, active, time) {
      var cx = x + s * 0.5;
      var cy = y + s * 0.5;
      var pulse = 0.5 + 0.5 * Math.sin(time * 3.4);

      ctx.fillStyle = "#11151b";
      roundedRectPath(ctx, x + s * 0.16, y + s * 0.16, s * 0.68, s * 0.68, s * 0.12);
      ctx.fill();

      ctx.strokeStyle = active ? "rgba(52, 211, 153, 0.7)" : "rgba(245, 158, 11, 0.45)";
      ctx.lineWidth = Math.max(1.5, s * 0.045);
      ctx.stroke();

      var ringR = s * (active ? 0.22 : 0.18 + pulse * 0.03);
      ctx.beginPath();
      ctx.arc(cx, cy, ringR, 0, Math.PI * 2);
      ctx.fillStyle = active
        ? "rgba(16, 185, 129, 0.35)"
        : "rgba(245, 158, 11, " + (0.15 + pulse * 0.12).toFixed(3) + ")";
      ctx.fill();
      ctx.strokeStyle = active
        ? "rgba(110, 231, 183, 0.9)"
        : "rgba(251, 191, 36, " + (0.55 + pulse * 0.35).toFixed(3) + ")";
      ctx.lineWidth = Math.max(1.5, s * 0.04);
      ctx.stroke();

      var d = s * 0.075;
      ctx.beginPath();
      ctx.moveTo(cx, cy - d);
      ctx.lineTo(cx + d, cy);
      ctx.lineTo(cx, cy + d);
      ctx.lineTo(cx - d, cy);
      ctx.closePath();
      ctx.fillStyle = active ? "#6ee7b7" : "#fbbf24";
      ctx.fill();
    }

    function drawExitGate(x, y, s, unlocked, time, gatePhoto, showPhotoInsideOpen) {
      var cx = x + s * 0.5;
      var cy = y + s * 0.5;
      var pulse = 0.5 + 0.5 * Math.sin(time * (unlocked ? 4.2 : 2.6));
      var winX = x + s * 0.08;
      var winY = y + s * 0.08;
      var winS = s * 0.84;
      var winR = s * 0.14;
      var img = getLoadedImage(gatePhoto);

      if (unlocked) {
        var glow = ctx.createRadialGradient(cx, cy, s * 0.06, cx, cy, s * 0.72);
        glow.addColorStop(0, "rgba(110, 231, 183, 0.92)");
        glow.addColorStop(0.45, "rgba(16, 185, 129, 0.55)");
        glow.addColorStop(0.85, "rgba(5, 150, 105, 0.16)");
        glow.addColorStop(1, "rgba(5, 150, 105, 0)");
        ctx.fillStyle = glow;
        ctx.fillRect(x - s * 0.2, y - s * 0.2, s * 1.4, s * 1.4);

        roundedRectPath(ctx, winX, winY, winS, winS, winR);
        ctx.fillStyle = "rgba(6, 78, 59, 0.86)";
        ctx.fill();

        if (showPhotoInsideOpen && img) {
          ctx.save();
          roundedRectPath(ctx, winX + s * 0.04, winY + s * 0.04, winS - s * 0.08, winS - s * 0.08, winR * 0.85);
          ctx.clip();
          drawCoverImage(
            img,
            winX + s * 0.04,
            winY + s * 0.04,
            winS - s * 0.08,
            winS - s * 0.08,
            gatePhoto.focalX,
            gatePhoto.focalY
          );
          ctx.fillStyle = "rgba(16, 185, 129, 0.18)";
          ctx.fillRect(winX, winY, winS, winS);
          ctx.restore();
        } else {
          ctx.beginPath();
          ctx.arc(cx, cy, s * (0.2 + pulse * 0.1), 0, Math.PI * 2);
          ctx.strokeStyle = "rgba(209, 250, 229, " + (0.4 + (1 - pulse) * 0.5).toFixed(3) + ")";
          ctx.lineWidth = Math.max(1.5, s * 0.04);
          ctx.stroke();

          ctx.beginPath();
          var rOut = s * 0.17;
          var rIn = s * 0.075;
          for (var i = 0; i < 8; i++) {
            var a = time * 1.1 + (i * Math.PI) / 4;
            var rad = i % 2 === 0 ? rOut : rIn;
            var px = cx + Math.cos(a) * rad;
            var py = cy + Math.sin(a) * rad;
            if (i === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
          }
          ctx.closePath();
          ctx.fillStyle = "#ecfdf5";
          ctx.fill();
        }

        roundedRectPath(ctx, winX, winY, winS, winS, winR);
        ctx.strokeStyle = "#6ee7b7";
        ctx.lineWidth = Math.max(2, s * 0.055);
        ctx.stroke();
      } else {
        // Locked gate with photo visible behind bars
        var rGlow = ctx.createRadialGradient(cx, cy, s * 0.05, cx, cy, s * 0.62);
        rGlow.addColorStop(0, "rgba(244, 63, 94, " + (0.3 + pulse * 0.2).toFixed(3) + ")");
        rGlow.addColorStop(1, "rgba(244, 63, 94, 0)");
        ctx.fillStyle = rGlow;
        ctx.fillRect(x - s * 0.12, y - s * 0.12, s * 1.24, s * 1.24);

        ctx.save();
        roundedRectPath(ctx, winX, winY, winS, winS, winR);
        ctx.fillStyle = "#2b141a";
        ctx.fill();
        ctx.clip();

        if (img) {
          drawCoverImage(img, winX, winY, winS, winS, gatePhoto.focalX, gatePhoto.focalY);
          // Subtle crimson shade so bars & gate read clearly while keeping face recognizable
          ctx.fillStyle = "rgba(43, 14, 22, 0.28)";
          ctx.fillRect(winX, winY, winS, winS);
        }

        // Crisp vertical prison bars over the photo
        var barXs = [0.27, 0.5, 0.73];
        var barW = Math.max(2, s * 0.048);
        for (var b = 0; b < barXs.length; b++) {
          var bx = x + s * barXs[b] - barW / 2;
          ctx.fillStyle = "rgba(18, 12, 16, 0.85)";
          ctx.fillRect(bx, winY, barW, winS);
          ctx.fillStyle = "rgba(253, 164, 175, 0.45)";
          ctx.fillRect(bx + 0.5, winY, Math.max(1, barW * 0.3), winS);
        }

        // Subtle horizontal crossbar
        ctx.fillStyle = "rgba(20, 12, 16, 0.62)";
        ctx.fillRect(winX, y + s * 0.74, winS, Math.max(2, s * 0.045));
        ctx.restore();

        // Outer crimson gate frame
        roundedRectPath(ctx, winX, winY, winS, winS, winR);
        ctx.strokeStyle = "rgba(251, 113, 133, " + (0.68 + pulse * 0.25).toFixed(3) + ")";
        ctx.lineWidth = Math.max(2, s * 0.055);
        ctx.stroke();

        // Small padlock badge in bottom-right corner
        var lcX = x + s * 0.78;
        var lcY = y + s * 0.78;
        var badgeR = s * 0.16;
        ctx.beginPath();
        ctx.arc(lcX, lcY, badgeR, 0, Math.PI * 2);
        ctx.fillStyle = "#2b141a";
        ctx.fill();
        ctx.strokeStyle = "#fb7185";
        ctx.lineWidth = Math.max(1.2, s * 0.03);
        ctx.stroke();

        ctx.beginPath();
        ctx.arc(lcX, lcY - badgeR * 0.12, badgeR * 0.36, Math.PI, 0, false);
        ctx.strokeStyle = "#fda4af";
        ctx.lineWidth = Math.max(1.2, s * 0.028);
        ctx.stroke();

        roundedRectPath(ctx, lcX - badgeR * 0.44, lcY - badgeR * 0.12, badgeR * 0.88, badgeR * 0.68, badgeR * 0.16);
        ctx.fillStyle = "#fb7185";
        ctx.fill();
      }
    }

    function drawBox(x, y, s, onPlate, time) {
      var pad = s * 0.09;
      var bx = x + pad;
      var by = y + pad;
      var bw = s - pad * 2;
      var bh = s - pad * 2;
      var r = s * 0.1;

      ctx.fillStyle = "rgba(0, 0, 0, 0.42)";
      roundedRectPath(ctx, bx + s * 0.03, by + s * 0.07, bw, bh, r);
      ctx.fill();

      if (onPlate) {
        var pulse = 0.5 + 0.5 * Math.sin(time * 4.0);
        ctx.save();
        ctx.shadowColor = "rgba(52, 211, 153, " + (0.6 + pulse * 0.3).toFixed(3) + ")";
        ctx.shadowBlur = s * 0.26;
        roundedRectPath(ctx, bx, by, bw, bh, r);
        ctx.fillStyle = "#065f46";
        ctx.fill();
        ctx.restore();
      }

      var frameGrad = ctx.createLinearGradient(bx, by, bx + bw, by + bh);
      if (onPlate) {
        frameGrad.addColorStop(0, "#6ee7b7");
        frameGrad.addColorStop(0.5, "#10b981");
        frameGrad.addColorStop(1, "#047857");
      } else {
        frameGrad.addColorStop(0, "#e2a253");
        frameGrad.addColorStop(0.55, "#b9732e");
        frameGrad.addColorStop(1, "#7c471b");
      }
      roundedRectPath(ctx, bx, by, bw, bh, r);
      ctx.fillStyle = frameGrad;
      ctx.fill();

      var innerPad = s * 0.085;
      var ix = bx + innerPad;
      var iy = by + innerPad;
      var iw = bw - innerPad * 2;
      var ih = bh - innerPad * 2;
      var panelGrad = ctx.createLinearGradient(ix, iy, ix, iy + ih);
      if (onPlate) {
        panelGrad.addColorStop(0, "#0f766e");
        panelGrad.addColorStop(1, "#064e3b");
      } else {
        panelGrad.addColorStop(0, "#9b5d24");
        panelGrad.addColorStop(1, "#713f16");
      }
      roundedRectPath(ctx, ix, iy, iw, ih, s * 0.05);
      ctx.fillStyle = panelGrad;
      ctx.fill();

      ctx.save();
      roundedRectPath(ctx, ix, iy, iw, ih, s * 0.05);
      ctx.clip();
      ctx.strokeStyle = onPlate ? "rgba(167, 243, 208, 0.55)" : "rgba(244, 190, 118, 0.45)";
      ctx.lineWidth = Math.max(2, s * 0.07);
      ctx.beginPath();
      ctx.moveTo(ix, iy);
      ctx.lineTo(ix + iw, iy + ih);
      ctx.moveTo(ix + iw, iy);
      ctx.lineTo(ix, iy + ih);
      ctx.stroke();
      ctx.restore();

      roundedRectPath(ctx, bx, by, bw, bh, r);
      ctx.strokeStyle = onPlate ? "#a7f3d0" : "#4a270d";
      ctx.lineWidth = Math.max(1.5, s * 0.035);
      ctx.stroke();

      var rivOffset = s * 0.055;
      var rivR = Math.max(1.5, s * 0.032);
      ctx.fillStyle = onPlate ? "#ecfdf5" : "#42210b";
      var corners = [
        [bx + rivOffset, by + rivOffset],
        [bx + bw - rivOffset, by + rivOffset],
        [bx + rivOffset, by + bh - rivOffset],
        [bx + bw - rivOffset, by + bh - rivOffset]
      ];
      for (var i = 0; i < corners.length; i++) {
        ctx.beginPath();
        ctx.arc(corners[i][0], corners[i][1], rivR, 0, Math.PI * 2);
        ctx.fill();
      }

      if (onPlate) {
        var cx = x + s * 0.5;
        var cy = y + s * 0.5;
        var d = s * 0.1;
        ctx.beginPath();
        ctx.moveTo(cx, cy - d);
        ctx.lineTo(cx + d, cy);
        ctx.lineTo(cx, cy + d);
        ctx.lineTo(cx - d, cy);
        ctx.closePath();
        ctx.fillStyle = "#d1fae5";
        ctx.fill();
      }
    }

    function drawPlayer(x, y, s, dir, time, strainProgress, strainPhase) {
      var cx = x + s * 0.5;
      var cy = y + s * 0.5;
      var isStraining = strainProgress > 0;
      var bob = isStraining ? 0 : Math.sin(time * 4.5) * s * 0.018;

      var angle = 0;
      if (dir === "up") angle = -Math.PI / 2;
      else if (dir === "down") angle = Math.PI / 2;
      else if (dir === "left") angle = Math.PI;
      else angle = 0;

      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(angle);
      var coneGrad = ctx.createRadialGradient(s * 0.1, 0, s * 0.04, s * 0.42, 0, s * 0.92);
      coneGrad.addColorStop(0, "rgba(251, 191, 36, 0.24)");
      coneGrad.addColorStop(0.6, "rgba(251, 191, 36, 0.07)");
      coneGrad.addColorStop(1, "rgba(251, 191, 36, 0)");
      ctx.fillStyle = coneGrad;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.arc(0, 0, s * 1.15, -0.52, 0.52);
      ctx.closePath();
      ctx.fill();
      ctx.restore();

      ctx.fillStyle = "rgba(0, 0, 0, 0.45)";
      ctx.beginPath();
      ctx.ellipse(cx, cy + s * 0.22, s * 0.29, s * 0.17, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.save();
      ctx.translate(cx, cy + bob);
      ctx.rotate(angle);

      // Extended straining arms reaching onto the blocked crate
      if (isStraining) {
        var reach = s * (0.28 + 0.12 * strainProgress);
        ctx.fillStyle = "#1e40af";
        ctx.strokeStyle = "#0f172a";
        ctx.lineWidth = Math.max(1.5, s * 0.03);
        roundedRectPath(ctx, s * 0.02, -s * 0.27, reach, s * 0.12, s * 0.05);
        ctx.fill();
        ctx.stroke();
        roundedRectPath(ctx, s * 0.02, s * 0.15, reach, s * 0.12, s * 0.05);
        ctx.fill();
        ctx.stroke();

        // Hands pressed flat
        ctx.fillStyle = "#fcd34d";
        ctx.beginPath();
        ctx.arc(s * 0.02 + reach, -s * 0.21, s * 0.068, 0, Math.PI * 2);
        ctx.arc(s * 0.02 + reach, s * 0.21, s * 0.068, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }

      ctx.fillStyle = isStraining ? "#2563eb" : "#1d4ed8";
      roundedRectPath(ctx, -s * 0.19, -s * 0.27, s * 0.34, s * 0.54, s * 0.14);
      ctx.fill();
      ctx.strokeStyle = "#0f172a";
      ctx.lineWidth = Math.max(1.5, s * 0.032);
      ctx.stroke();

      ctx.fillStyle = "#475569";
      roundedRectPath(ctx, -s * 0.29, -s * 0.19, s * 0.16, s * 0.38, s * 0.06);
      ctx.fill();
      ctx.stroke();

      var hGrad = ctx.createRadialGradient(-s * 0.02, -s * 0.05, s * 0.03, 0, 0, s * 0.24);
      if (isStraining) {
        hGrad.addColorStop(0, "#fed7aa");
        hGrad.addColorStop(0.55, "#f97316");
        hGrad.addColorStop(1, "#c2410c");
      } else {
        hGrad.addColorStop(0, "#fde68a");
        hGrad.addColorStop(0.55, "#f59e0b");
        hGrad.addColorStop(1, "#b45309");
      }
      ctx.beginPath();
      ctx.arc(s * 0.02, 0, s * 0.21, 0, Math.PI * 2);
      ctx.fillStyle = hGrad;
      ctx.fill();
      ctx.strokeStyle = isStraining ? "#9a3412" : "#78350f";
      ctx.lineWidth = Math.max(1.5, s * 0.032);
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(s * 0.19, 0, s * 0.075, 0, Math.PI * 2);
      ctx.fillStyle = "#fef9c3";
      ctx.fill();
      ctx.strokeStyle = "#d97706";
      ctx.lineWidth = Math.max(1, s * 0.022);
      ctx.stroke();

      ctx.restore();

      // Animated sweat drops & comic effort bubble while straining
      if (isStraining) {
        ctx.save();
        ctx.globalAlpha = clamp(strainProgress * 1.15, 0, 1);
        var dropTravel = s * (0.24 + strainPhase * 0.26);
        var dropAngles = [-2.2, 2.2, -2.7];
        ctx.fillStyle = "#7dd3fc";
        ctx.strokeStyle = "#0284c7";
        ctx.lineWidth = 1;
        for (var di = 0; di < dropAngles.length; di++) {
          var da = angle + dropAngles[di];
          var dDist = dropTravel * (0.85 + di * 0.15);
          var dx = cx + Math.cos(da) * dDist;
          var dy = cy + Math.sin(da) * dDist;
          ctx.beginPath();
          ctx.arc(dx, dy, Math.max(2.2, s * 0.048 * (1 - strainPhase * 0.35)), 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        }

        var bubbleText = "Uff!";
        var fontSize = clamp(Math.round(s * 0.28), 11, 16);
        ctx.font = "800 " + fontSize + "px 'Segoe UI', system-ui, sans-serif";
        var tw = ctx.measureText(bubbleText).width;
        var bw = tw + 14;
        var bh = fontSize + 8;
        var bx = clamp(cx - bw / 2, 6, layout.width - bw - 6);
        var by = clamp(cy - s * 0.62 - strainPhase * s * 0.12, 6, layout.height - bh - 6);

        roundedRectPath(ctx, bx, by, bw, bh, bh / 2);
        ctx.fillStyle = "#fff7ed";
        ctx.fill();
        ctx.strokeStyle = "#ea580c";
        ctx.lineWidth = 1.6;
        ctx.stroke();

        ctx.fillStyle = "#9a3412";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(bubbleText, bx + bw / 2, by + bh / 2 + 0.5);
        ctx.restore();
      }
    }

    function drawLiberationOverlay(lib, nowMs) {
      var elapsed = nowMs - lib.start;
      if (elapsed < 0 || elapsed >= lib.duration) return;
      var t = elapsed / lib.duration;

      var s = layout.tileSize;
      var startX = layout.offsetX + (lib.fromC + 0.5) * s;
      var startY = layout.offsetY + (lib.fromR + 0.5) * s;

      var targetSize = clamp(Math.min(layout.width, layout.height) * 0.36, 108, 196);
      var targetX = clamp(layout.width * 0.5, targetSize * 0.65, layout.width - targetSize * 0.65);
      var targetY = clamp(layout.height * 0.46, targetSize * 0.65, layout.height - targetSize * 0.85);

      var moveT = easeOutBack(clamp(t / 0.34, 0, 1));
      var floatOffset = Math.sin(t * Math.PI * 4) * 5 * (t > 0.28 ? 1 : 0);
      var cx = startX + (targetX - startX) * clamp(t / 0.3, 0, 1);
      var cy = startY + (targetY - startY) * clamp(t / 0.3, 0, 1) + floatOffset;

      var size = s * 0.85 + (targetSize - s * 0.85) * moveT;
      if (size < 16) size = 16;

      var fadeAlpha = 1;
      if (t > 0.76) {
        fadeAlpha = clamp((1 - t) / 0.24, 0, 1);
      }

      ctx.save();
      ctx.globalAlpha = fadeAlpha;

      // Soft celebratory spotlight backdrop
      var bgAlpha = 0.42 * (t < 0.2 ? t / 0.2 : 1) * fadeAlpha;
      ctx.fillStyle = "rgba(6, 18, 16, " + bgAlpha.toFixed(3) + ")";
      ctx.fillRect(0, 0, layout.width, layout.height);

      // Rotating golden-emerald rays behind the portrait
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(t * Math.PI * 1.4);
      var rayCount = 12;
      for (var ri = 0; ri < rayCount; ri++) {
        ctx.rotate((Math.PI * 2) / rayCount);
        var rayGrad = ctx.createLinearGradient(0, 0, size * 1.05, 0);
        rayGrad.addColorStop(0, "rgba(253, 230, 138, 0.55)");
        rayGrad.addColorStop(0.55, "rgba(52, 211, 153, 0.22)");
        rayGrad.addColorStop(1, "rgba(52, 211, 153, 0)");
        ctx.fillStyle = rayGrad;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(size * 1.05, -size * 0.14);
        ctx.lineTo(size * 1.05, size * 0.14);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();

      // Glowing outer portrait ring
      var px = cx - size / 2;
      var py = cy - size / 2;
      var pr = Math.max(12, size * 0.16);

      ctx.save();
      ctx.shadowColor = "rgba(52, 211, 153, 0.8)";
      ctx.shadowBlur = 28;
      roundedRectPath(ctx, px - 5, py - 5, size + 10, size + 10, pr + 4);
      var ringGrad = ctx.createLinearGradient(px, py, px + size, py + size);
      ringGrad.addColorStop(0, "#fde68a");
      ringGrad.addColorStop(0.5, "#6ee7b7");
      ringGrad.addColorStop(1, "#f59e0b");
      ctx.fillStyle = ringGrad;
      ctx.fill();
      ctx.restore();

      // Clipped liberated photo
      var img = getLoadedImage(lib.photo);
      ctx.save();
      roundedRectPath(ctx, px, py, size, size, pr);
      ctx.fillStyle = "#0f172a";
      ctx.fill();
      ctx.clip();
      if (img) {
        drawCoverImage(img, px, py, size, size, lib.photo.focalX, lib.photo.focalY);
      }
      ctx.restore();

      // Glowing "UWOLNIONO!" pill banner below portrait
      var bannerText = "UWOLNIONO!";
      var fontSize = clamp(Math.round(targetSize * 0.14), 13, 22);
      ctx.font = "800 " + fontSize + "px 'Segoe UI', system-ui, sans-serif";
      var tw = ctx.measureText(bannerText).width;
      var bw = tw + 30;
      var bh = fontSize + 14;
      var bx = cx - bw / 2;
      var by = cy + size / 2 + 12;

      roundedRectPath(ctx, bx, by, bw, bh, bh / 2);
      var bGrad = ctx.createLinearGradient(bx, by, bx + bw, by);
      bGrad.addColorStop(0, "#059669");
      bGrad.addColorStop(0.5, "#10b981");
      bGrad.addColorStop(1, "#d97706");
      ctx.fillStyle = bGrad;
      ctx.fill();
      ctx.strokeStyle = "#fef3c7";
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.fillStyle = "#ffffff";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(bannerText, cx, by + bh / 2 + 1);

      if (lib.promptEnterGate) {
        var subText = "Wejdź do bramy!";
        var subSize = clamp(Math.round(fontSize * 0.8), 12, 17);
        ctx.font = "700 " + subSize + "px 'Segoe UI', system-ui, sans-serif";
        var stw = ctx.measureText(subText).width;
        var sbw = stw + 22;
        var sbh = subSize + 10;
        var sbx = cx - sbw / 2;
        var sby = by + bh + 8;

        roundedRectPath(ctx, sbx, sby, sbw, sbh, sbh / 2);
        ctx.fillStyle = "rgba(6, 78, 59, 0.9)";
        ctx.fill();
        ctx.strokeStyle = "#6ee7b7";
        ctx.lineWidth = 1.5;
        ctx.stroke();

        ctx.fillStyle = "#ecfdf5";
        ctx.fillText(subText, cx, sby + sbh / 2 + 0.5);
      }

      ctx.restore();
    }

    function drawParticles() {
      var s = layout.tileSize;
      for (var i = 0; i < particles.length; i++) {
        var p = particles[i];
        var alpha = Math.max(0, 1 - p.life / p.maxLife);
        var px = layout.offsetX + p.gc * s;
        var py = layout.offsetY + p.gr * s;
        ctx.globalAlpha = alpha;
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(px, py, p.size * s * (0.5 + 0.5 * alpha), 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    }

    function render(state, anim, timeSec, dt) {
      if (!state) return;
      updateParticles(dt);

      var nowMs = performance.now();
      var dpr = layout.dpr;
      var s = layout.tileSize;
      var ox = layout.offsetX;
      var oy = layout.offsetY;

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, layout.width, layout.height);

      var bgGrad = ctx.createRadialGradient(
        layout.width * 0.5,
        layout.height * 0.5,
        s * 0.5,
        layout.width * 0.5,
        layout.height * 0.5,
        Math.max(layout.width, layout.height) * 0.72
      );
      bgGrad.addColorStop(0, "#1c222d");
      bgGrad.addColorStop(1, "#0d1016");
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, layout.width, layout.height);

      for (var r = 0; r < state.rows; r++) {
        for (var c = 0; c < state.cols; c++) {
          var tx = ox + c * s;
          var ty = oy + r * s;
          if (state.walls[r][c]) {
            drawWallTile(state.walls, state.rows, state.cols, r, c, tx, ty, s);
          } else {
            drawFloorTile(r, c, tx, ty, s);
          }
        }
      }

      var boxSet = {};
      for (var bi = 0; bi < state.boxes.length; bi++) {
        var b0 = state.boxes[bi];
        boxSet[b0.r + "," + b0.c] = true;
      }

      state.plates.forEach(function (key) {
        var parts = key.split(",");
        var pr = parseInt(parts[0], 10);
        var pc = parseInt(parts[1], 10);
        drawPlate(ox + pc * s, oy + pr * s, s, Boolean(boxSet[key]), timeSec);
      });

      var unlocked = state.isUnlocked();
      var showPhotoInsideOpen = state.plates.size === 0 && !state.won && !state.liberated;
      drawExitGate(
        ox + state.exit.c * s,
        oy + state.exit.r * s,
        s,
        unlocked,
        timeSec,
        state.gatePhoto,
        showPhotoInsideOpen
      );

      var moveT = 1;
      if (anim && anim.type === "move" && anim.duration > 0) {
        moveT = Math.min(1, (nowMs - anim.start) / anim.duration);
      }
      var easedMove = easeOutCubic(moveT);

      var bumpOffR = 0;
      var bumpOffC = 0;
      var strainProgress = 0;
      var strainPhase = 0;
      var strainBoxR = 0;
      var strainBoxC = 0;
      if (anim && anim.type === "bump" && anim.duration > 0) {
        var bt = Math.min(1, (nowMs - anim.start) / anim.duration);
        var recoil = Math.sin(bt * Math.PI) * 0.16;
        bumpOffR = anim.dr * recoil;
        bumpOffC = anim.dc * recoil;
      } else if (anim && anim.type === "strain" && anim.duration > 0) {
        strainPhase = clamp((nowMs - anim.start) / anim.duration, 0, 1);
        strainProgress = Math.sin(strainPhase * Math.PI);
        var tremble = Math.sin(strainPhase * Math.PI * 12) * 0.035 * strainProgress;
        bumpOffR = anim.dr * 0.22 * strainProgress + anim.dc * tremble;
        bumpOffC = anim.dc * 0.22 * strainProgress - anim.dr * tremble;

        var boxRattle = Math.sin(strainPhase * Math.PI * 16) * 0.025 * strainProgress;
        strainBoxR = anim.dr * 0.045 * strainProgress + anim.dc * boxRattle;
        strainBoxC = anim.dc * 0.045 * strainProgress - anim.dr * boxRattle;
      }

      for (var i = 0; i < state.boxes.length; i++) {
        var box = state.boxes[i];
        var drawR = box.r;
        var drawC = box.c;
        if (anim && anim.type === "move" && anim.pushedBoxId === box.id && moveT < 1) {
          drawR = anim.boxFromR + (box.r - anim.boxFromR) * easedMove;
          drawC = anim.boxFromC + (box.c - anim.boxFromC) * easedMove;
        } else if (anim && anim.type === "strain" && anim.boxId === box.id) {
          drawR += strainBoxR;
          drawC += strainBoxC;
        }
        var onPlate = state.plates.has(box.r + "," + box.c);
        drawBox(ox + drawC * s, oy + drawR * s, s, onPlate, timeSec);
      }

      var pR = state.player.r;
      var pC = state.player.c;
      if (anim && anim.type === "move" && moveT < 1) {
        pR = anim.fromR + (state.player.r - anim.fromR) * easedMove;
        pC = anim.fromC + (state.player.c - anim.fromC) * easedMove;
      } else if (anim && (anim.type === "bump" || anim.type === "strain")) {
        pR += bumpOffR;
        pC += bumpOffC;
      }
      drawPlayer(ox + pC * s, oy + pR * s, s, state.player.dir, timeSec, strainProgress, strainPhase);

      drawParticles();

      if (state.liberation) {
        if (nowMs - state.liberation.start >= state.liberation.duration) {
          state.liberation = null;
        } else {
          drawLiberationOverlay(state.liberation, nowMs);
        }
      }
    }

    return {
      resize: resize,
      render: render,
      spawnParticles: spawnParticles,
      clearParticles: clearParticles,
      getTileAtClientPoint: getTileAtClientPoint,
      getLayout: function () {
        return layout;
      }
    };
  }

  window.SokobanRenderer = {
    create: createRenderer
  };
})();
