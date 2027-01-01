/* WT Assist overlay builder: reads the controls, writes the real config.json, redraws the preview. */
(function () {
  "use strict";

  var DEFAULTS = {
    trigger: { type: "key", code: 7 },
    esp_toggle_keycode: 100,
    aimbot: {
      enabled: true, gain: 0.35, smoothing: 0.55, deadzone_px: 6, max_step_px: 220,
      fov_radius: 30.0, lead_marker: 1.0, priority: "nearest", responsiveness: 0.65,
      feedforward: 0.35, max_speed_px_s: 9000, aim_point: "center", aim_point_mode: 3,
      world_aim_gain: 0.85, rage_mode: 1.0, burst_rounds: 0.0, burst_pause_s: 1.0,
      aim_offset_y: 0.0, rage_tol_m: 0.55
    },
    ballistics: {
      bullet_speed: 800.0, air_drag: 0.15, arch_mode: 0.0, relative_lead: 1.0,
      max_elev_deg: 20.0, auto_ammo: 1.0, drop_comp: 1.0, shell_drag: 0.00015
    },
    lead: { strength: 1.0, min_target_px: 8 },
    esp: {
      boxes: 1.0, names: 1.0, distance: 1.0, reload: 1.0, gun_direction: false,
      aim_rays: 1.0, ghosts: 1.0, xray: 1.0
    },
    radar: { enabled: 0.0, radius: 100, show_allies: 1.0, show_enemies: 1.0 },
    api: { hz: 30.0 },
    true_radar: { enabled: true },
    warnings: { missile_lock: 1.0 },
    bomb_aim: { enabled: true, gravity_px_s2: 400.0, release_delay_s: 0.3 },
    detect: {
      template_path: "templates/marker.png", threshold: 0.72, scale_min: 0.5, scale_max: 1.6,
      scale_steps: 7, use_red_fallback: true, roi_frac: 0.8, exclude_center_px: 40,
      ui_margin_frac: 0.06,
      red_hsv_ranges: [
        [[0, 90, 90], [12, 255, 255]],
        [[168, 90, 90], [180, 255, 255]]
      ]
    },
    overlay: { enabled: true, box_color_bgr: [0, 0, 255], lead_color_bgr: [0, 255, 255], text_scale: 0.6 },
    loop_fps: 50
  };

  var BLIP_SPEC = [
    { side: "enemy", fx: 0.5, fy: -0.3 }, { side: "enemy", fx: -0.55, fy: 0.2 },
    { side: "enemy", fx: 0.12, fy: 0.62 }, { side: "ally", fx: -0.42, fy: -0.5 },
    { side: "ally", fx: 0.55, fy: 0.45 }
  ];

  var form = document.getElementById("settings");
  var jsonEl = document.getElementById("json");
  var resetBtn = document.getElementById("reset");
  var controls = Array.prototype.slice.call(form.querySelectorAll("[data-path]"));
  var NS = "http://www.w3.org/2000/svg";
  var RADAR = { cx: 76, cy: 316 };

  function g(id) { return document.getElementById(id); }
  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
  function on(v) { return v === true || Number(v) > 0.5; }

  function getPath(obj, path) {
    return path.split(".").reduce(function (node, key) { return node[key]; }, obj);
  }
  function setPath(obj, path, value) {
    var keys = path.split("."), node = obj, i;
    for (i = 0; i < keys.length - 1; i++) node = node[keys[i]];
    node[keys[keys.length - 1]] = value;
  }
  function hexToBgr(hex) {
    var h = hex.replace("#", "");
    return [parseInt(h.slice(4, 6), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(0, 2), 16)];
  }
  function bgrToHex(bgr) {
    return "#" + [bgr[2], bgr[1], bgr[0]].map(function (v) {
      return ("0" + clamp(Math.round(Number(v) || 0), 0, 255).toString(16)).slice(-2);
    }).join("");
  }
  function asValue(s) { return s === "true" ? true : s === "false" ? false : Number(s); }
  function show(el, visible) { el.style.display = visible ? "" : "none"; }
  function setText(el, text) { if (el.textContent !== text) el.textContent = text; }

  /* radar blips are created once, then moved and shown by render() */
  var blips = BLIP_SPEC.map(function (spec) {
    var c = document.createElementNS(NS, "circle");
    c.setAttribute("r", "3");
    g("pvRadarBlips").appendChild(c);
    return { el: c, spec: spec };
  });

  function readConfig() {
    var cfg = clone(DEFAULTS);
    controls.forEach(function (el) {
      var kind = el.dataset.kind, path = el.dataset.path, out;
      if (kind === "toggle") {
        setPath(cfg, path, asValue(el.checked ? el.dataset.on : el.dataset.off));
      } else if (kind === "number") {
        setPath(cfg, path, Number(el.value));
        out = form.querySelector('output[for="' + el.id + '"]');
        if (out) out.textContent = Number(el.value).toFixed(Number(el.dataset.dec || 0)) + (el.dataset.unit ? " " + el.dataset.unit : "");
        var lo = Number(el.min), hi = Number(el.max);
        if (hi > lo) el.style.setProperty("--f", (clamp((Number(el.value) - lo) / (hi - lo), 0, 1) * 100).toFixed(1) + "%");
        el.setAttribute("aria-valuetext", out ? out.textContent : el.value);
      } else if (kind === "select") {
        setPath(cfg, path, el.dataset.numeric ? Number(el.value) : el.value);
      } else if (kind === "color") {
        setPath(cfg, path, hexToBgr(el.value));
        out = g("h-" + el.id);
        if (out) out.textContent = el.value.toLowerCase();
      }
    });
    return cfg;
  }

  function renderRadar(cfg, boxCol) {
    var group = g("pvRadarG"), r = clamp(Number(cfg.radar.radius) * 0.30, 8, 62);
    var cx = RADAR.cx, cy = RADAR.cy;
    g("pvRadarBg").setAttribute("x", (cx - r - 12).toFixed(1));
    g("pvRadarBg").setAttribute("y", (cy - r - 28).toFixed(1));
    g("pvRadarBg").setAttribute("width", (2 * r + 24).toFixed(1));
    g("pvRadarBg").setAttribute("height", (2 * r + 42).toFixed(1));
    g("pvRadarRing").setAttribute("r", r.toFixed(1));
    g("pvRadarCross").setAttribute("d", "M" + (cx - r) + " " + cy + "H" + (cx + r) + "M" + cx + " " + (cy - r) + "V" + (cy + r));
    var label = g("pvRadarTxt");
    label.setAttribute("x", (cx - r).toFixed(1));
    label.setAttribute("y", (cy - r - 9).toFixed(1));
    label.textContent = "RADAR";
    blips.forEach(function (b) {
      var s = b.spec, visible = on(s.side === "ally" ? cfg.radar.show_allies : cfg.radar.show_enemies);
      b.el.setAttribute("cx", (cx + s.fx * r).toFixed(1));
      b.el.setAttribute("cy", (cy + s.fy * r).toFixed(1));
      b.el.setAttribute("fill", s.side === "ally" ? "#f1f6f0" : boxCol);
      show(b.el, visible);
    });
    show(group, on(cfg.radar.enabled));
  }

  function render(cfg) {
    var boxCol = bgrToHex(cfg.overlay.box_color_bgr);
    var leadCol = bgrToHex(cfg.overlay.lead_color_bgr);
    var aimOn = on(cfg.aimbot.enabled);
    var leadOn = aimOn && on(cfg.aimbot.lead_marker);
    var fov = Number(cfg.aimbot.fov_radius);
    var scale = clamp(Number(cfg.overlay.text_scale) / 0.6, 0.75, 1.4);
    var small = (13 * scale).toFixed(1), mid = (14 * scale).toFixed(1), big = (16 * scale).toFixed(1);

    /* FOV ring, centred on the crosshair */
    var fr = clamp(fov * 0.45, 6, 186);
    g("pvFov").setAttribute("r", fr.toFixed(1));
    var fl = g("pvFovTxt");
    fl.setAttribute("x", "320");
    fl.setAttribute("y", (200 - fr - 15).toFixed(1));
    fl.textContent = "FOV " + Math.round(fov) + " px";
    show(g("pvFovG"), aimOn);

    /* ghost boxes, module x-ray, ESP box: box colour */
    g("pvGhosts").setAttribute("stroke", boxCol);
    show(g("pvGhosts"), on(cfg.esp.ghosts));
    g("pvXray").setAttribute("stroke", boxCol);
    show(g("pvXray"), on(cfg.esp.xray));
    g("pvBox").setAttribute("stroke", boxCol);
    show(g("pvBox"), on(cfg.esp.boxes));

    /* labels and reload bar */
    var name = g("pvName"), dist = g("pvDist"), rt = g("pvReloadTxt");
    name.setAttribute("fill", boxCol); name.setAttribute("font-size", mid);
    dist.setAttribute("fill", boxCol); dist.setAttribute("font-size", small);
    show(name, on(cfg.esp.names));
    show(dist, on(cfg.esp.distance));
    g("pvReload").setAttribute("fill", boxCol);
    rt.setAttribute("fill", boxCol); rt.setAttribute("font-size", small);
    show(g("pvReloadG"), on(cfg.esp.reload));

    /* gun direction arrow */
    show(g("pvGun"), on(cfg.esp.gun_direction));

    /* lead marker and aim ray: lead colour */
    var leadG = g("pvLeadG"), leadTxt = leadG.querySelector("text");
    leadG.setAttribute("stroke", leadCol);
    leadG.querySelector("circle").setAttribute("fill", leadCol);
    leadTxt.setAttribute("fill", leadCol); leadTxt.setAttribute("font-size", mid);
    show(leadG, leadOn);
    g("pvRay").setAttribute("stroke", leadCol);
    show(g("pvRay"), leadOn && on(cfg.esp.aim_rays));

    /* missile warning, radar */
    show(g("pvWarn"), on(cfg.warnings.missile_lock));
    renderRadar(cfg, boxCol);

    /* summary strip */
    setText(g("r-fov"), aimOn ? Math.round(fov) + " px" : "off");
    setText(g("r-tol"), Number(cfg.aimbot.rage_tol_m).toFixed(2) + " m");
    setText(g("r-prio"), String(cfg.aimbot.priority));
    setText(g("r-fps"), Math.round(Number(cfg.loop_fps)) + " Hz");
  }

  function apply() {
    var cfg = readConfig();
    jsonEl.textContent = JSON.stringify(cfg, null, 2);
    render(cfg);
  }

  function reset() {
    controls.forEach(function (el) {
      var v = getPath(DEFAULTS, el.dataset.path), kind = el.dataset.kind;
      if (kind === "toggle") el.checked = on(v);
      else if (kind === "color") el.value = bgrToHex(v);
      else el.value = String(v);
    });
    apply();
  }

  form.addEventListener("input", apply);
  form.addEventListener("change", apply);
  form.addEventListener("submit", function (e) { e.preventDefault(); });
  resetBtn.addEventListener("click", reset);
  apply();
})();
