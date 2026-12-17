(function () {
  "use strict";

  var reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  function readSetting(key) {
    try {
      return window.localStorage.getItem(key);
    } catch (error) {
      return null;
    }
  }

  function writeSetting(key, value) {
    try {
      if (value === null) window.localStorage.removeItem(key);
      else window.localStorage.setItem(key, value);
    } catch (error) {
      // Settings simply will not persist.
    }
  }

  function clamp(value, min, max) {
    return Math.min(max, Math.max(min, value));
  }

  /* Header and mobile menu --------------------------------------------- */

  var header = document.querySelector("[data-header]");
  var navToggle = document.querySelector(".nav-toggle");
  var nav = document.querySelector(".site-nav");
  var menuLabel = document.querySelector("[data-menu-label]");
  var mobileMenu = window.matchMedia("(max-width: 1040px)");
  var pageRegions = document.querySelectorAll("main, footer, .site-header .brand");

  function setMenu(isOpen, returnFocus) {
    if (!nav || !navToggle) return;
    nav.classList.toggle("is-open", isOpen);
    navToggle.setAttribute("aria-expanded", String(isOpen));
    nav.inert = mobileMenu.matches && !isOpen;
    document.body.classList.toggle("nav-open", isOpen);
    pageRegions.forEach(function (region) {
      region.inert = mobileMenu.matches && isOpen;
    });
    if (menuLabel) menuLabel.textContent = isOpen ? "Close menu" : "Open menu";
    if (isOpen) {
      // The panel can take focus only once it has started to appear.
      window.setTimeout(function () {
        if (nav.classList.contains("is-open")) nav.querySelector("a").focus();
      }, 60);
    } else if (returnFocus) {
      navToggle.focus();
    }
  }

  if (nav && navToggle) {
    setMenu(false, false);
    window.requestAnimationFrame(function () {
      document.documentElement.classList.add("nav-ready");
    });

    navToggle.addEventListener("click", function () {
      setMenu(navToggle.getAttribute("aria-expanded") !== "true", false);
    });

    nav.addEventListener("click", function (event) {
      if (event.target.closest("a")) setMenu(false, false);
    });

    document.addEventListener("keydown", function (event) {
      if (!nav.classList.contains("is-open")) return;
      if (event.key === "Escape") {
        setMenu(false, true);
      } else if (event.key === "Tab") {
        var focusable = [navToggle].concat(Array.from(nav.querySelectorAll("a[href]")));
        var first = focusable[0];
        var last = focusable[focusable.length - 1];
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
      }
    });

    // Tapping the dimmed page beside the open menu closes it.
    document.addEventListener("click", function (event) {
      if (!nav.classList.contains("is-open")) return;
      if (!nav.contains(event.target) && !navToggle.contains(event.target)) setMenu(false, false);
    });

    mobileMenu.addEventListener("change", function () {
      setMenu(false, false);
    });
  }

  /* Landscape scene ---------------------------------------------------- */

  function seededRandom(seed) {
    var a = seed >>> 0;
    return function () {
      a += 0x6d2b79f5;
      var t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // Midpoint displacement gives the ridgelines from the brand artwork.
  function ridgeProfile(seed, roughness) {
    var random = seededRandom(seed);
    var count = 256;
    var points = new Array(count + 1).fill(0);
    points[0] = random();
    points[count] = random();
    var step = count;
    var amplitude = 1;
    while (step > 1) {
      var half = step / 2;
      for (var i = half; i < count; i += step) {
        points[i] = (points[i - half] + points[i + half]) / 2 + (random() * 2 - 1) * amplitude;
      }
      amplitude *= roughness;
      step = half;
    }
    var min = Math.min.apply(null, points);
    var max = Math.max.apply(null, points);
    return points.map(function (value) {
      return Math.pow((value - min) / (max - min || 1), 1.35);
    });
  }

  var RIDGES = [
    { seed: 11, roughness: 0.56, base: 0.72, height: 0.24, rise: 0.05, color: "#123c66" },
    { seed: 23, roughness: 0.52, base: 0.8, height: 0.2, rise: 0.11, color: "#0d3157" },
    { seed: 37, roughness: 0.48, base: 0.88, height: 0.15, rise: 0.19, color: "#072443" },
    { seed: 53, roughness: 0.44, base: 0.97, height: 0.12, rise: 0.22, color: "#020d1b" }
  ].map(function (ridge) {
    ridge.profile = ridgeProfile(ridge.seed, ridge.roughness);
    return ridge;
  });

  var scenes = [];
  var motionPaused = reduceMotion || readSetting("nrs-motion") === "paused";

  function Scene(canvas) {
    var random = seededRandom(7);
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d");
    this.range = canvas.closest("[data-scene-range]") || canvas.parentElement;
    this.fullLine = canvas.dataset.scene === "head";
    this.isJourney = canvas.dataset.scene === "journey";
    this.stars = [];
    for (var i = 0; i < 170; i += 1) {
      this.stars.push({
        x: random(),
        y: Math.pow(random(), 1.3),
        size: 0.5 + random() * 1.15,
        base: 0.25 + random() * 0.6,
        phase: random() * Math.PI * 2,
        speed: 0.12 + random() * 0.3
      });
    }
    this.visible = true;
    this.width = 0;
    this.height = 0;
    this.progress = -1;
    this.resize();
  }

  Scene.prototype.resize = function () {
    var rect = this.canvas.getBoundingClientRect();
    var ratio = Math.min(window.devicePixelRatio || 1, 2);
    var pixelWidth = Math.round(rect.width * ratio);
    var pixelHeight = Math.round(rect.height * ratio);
    this.width = rect.width;
    this.height = rect.height;
    // Assigning a canvas size wipes it, so skip that when nothing changed.
    if (this.canvas.width !== pixelWidth) this.canvas.width = pixelWidth;
    if (this.canvas.height !== pixelHeight) this.canvas.height = pixelHeight;
    this.ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  };

  Scene.prototype.updateProgress = function () {
    var rect = this.range.getBoundingClientRect();
    var travel = Math.max(1, rect.height - (this.isJourney ? window.innerHeight : 0));
    this.progress = clamp(-rect.top / travel, 0, 1);
  };

  Scene.prototype.draw = function (time) {
    var ctx = this.ctx;
    var w = this.width;
    var h = this.height;
    var p = this.progress;
    if (!w || !h) return;

    var sky = ctx.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, "#020d1b");
    sky.addColorStop(0.55, "#04203d");
    sky.addColorStop(1, "#0a2c50");
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, h);

    var glow = ctx.createRadialGradient(w * 0.72, h * 0.78, 0, w * 0.72, h * 0.78, Math.max(w, h) * 0.62);
    glow.addColorStop(0, "rgba(28, 148, 164, " + (0.2 + p * 0.16) + ")");
    glow.addColorStop(1, "rgba(28, 148, 164, 0)");
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, w, h);

    var twinkleTime = motionPaused ? 0 : time / 1000;
    var drift = -p * h * 0.06;
    ctx.fillStyle = "#f4f8fb";
    this.stars.forEach(function (star) {
      var y = star.y * h * 0.82 + drift;
      if (y < -2) return;
      ctx.globalAlpha = star.base * (0.72 + 0.28 * Math.sin(twinkleTime * star.speed + star.phase));
      ctx.beginPath();
      ctx.arc(star.x * w, y, star.size, 0, Math.PI * 2);
      ctx.fill();
    });
    ctx.globalAlpha = 1;

    // The trajectory from the logo climbs as the visitor scrolls, ending at the star.
    // The path stays below the header, and to the right of the text on narrow screens.
    var narrow = w < 700;
    var endY = Math.max(h * 0.16, 124);
    var startX = narrow ? 0.72 : this.fullLine ? 0.66 : 0.42;
    var controlX = narrow ? 0.82 : this.fullLine ? 0.84 : 0.66;
    var endX = narrow ? 0.93 : this.fullLine ? 0.94 : 0.9;
    var start = { x: w * startX, y: h * 1.02 };
    var control = { x: w * controlX, y: endY + (h - endY) * 0.3 };
    var end = { x: w * endX, y: endY };
    var reach = this.fullLine || reduceMotion ? 1 : 0.3 + clamp(p / 0.85, 0, 1) * 0.7;

    // On narrow screens the line passes behind text, so it stays quieter there.
    ctx.globalAlpha = narrow ? 0.45 : 1;

    var line = ctx.createLinearGradient(start.x, start.y, end.x, end.y);
    line.addColorStop(0, "rgba(56, 188, 203, 0)");
    line.addColorStop(0.5, "rgba(56, 188, 203, 0.7)");
    line.addColorStop(1, "#38bccb");
    ctx.strokeStyle = line;
    ctx.lineWidth = 2.5;
    ctx.lineCap = "round";
    ctx.beginPath();
    var tip = start;
    for (var s = 0; s <= 60; s += 1) {
      var t = (s / 60) * reach;
      var u = 1 - t;
      tip = {
        x: u * u * start.x + 2 * u * t * control.x + t * t * end.x,
        y: u * u * start.y + 2 * u * t * control.y + t * t * end.y
      };
      if (s === 0) ctx.moveTo(tip.x, tip.y);
      else ctx.lineTo(tip.x, tip.y);
    }
    ctx.stroke();

    var r = Math.max(9, Math.min(w, h) * 0.018);
    ctx.fillStyle = "#38bccb";
    ctx.beginPath();
    ctx.moveTo(tip.x, tip.y - r);
    ctx.quadraticCurveTo(tip.x + r * 0.08, tip.y - r * 0.08, tip.x + r * 0.8, tip.y);
    ctx.quadraticCurveTo(tip.x + r * 0.08, tip.y + r * 0.08, tip.x, tip.y + r);
    ctx.quadraticCurveTo(tip.x - r * 0.08, tip.y + r * 0.08, tip.x - r * 0.8, tip.y);
    ctx.quadraticCurveTo(tip.x - r * 0.08, tip.y - r * 0.08, tip.x, tip.y - r);
    ctx.fill();
    ctx.globalAlpha = 1;

    RIDGES.forEach(function (ridge) {
      var last = ridge.profile.length - 1;
      var offset = p * ridge.rise * h;
      ctx.fillStyle = ridge.color;
      ctx.beginPath();
      ctx.moveTo(0, h);
      for (var i = 0; i <= last; i += 1) {
        ctx.lineTo((i / last) * w, h * ridge.base - ridge.profile[i] * h * ridge.height - offset);
      }
      ctx.lineTo(w, h);
      ctx.closePath();
      ctx.fill();
    });
  };

  document.querySelectorAll("canvas[data-scene]").forEach(function (canvas) {
    if (canvas.getContext("2d")) scenes.push(new Scene(canvas));
  });

  // Work happens only when something changes: on scroll, on resize, or when the stars update.
  var forceDraw = true;
  var frameQueued = false;

  function requestFrame(force) {
    if (force) forceDraw = true;
    if (frameQueued) return;
    frameQueued = true;
    window.requestAnimationFrame(frame);
  }

  function frame(time) {
    var redrawAll = forceDraw;
    forceDraw = false;
    frameQueued = false;
    scenes.forEach(function (scene) {
      if (!scene.visible) return;
      var before = scene.progress;
      scene.updateProgress();
      if (redrawAll || before !== scene.progress) {
        scene.draw(time);
        scene.canvas.classList.add("is-ready");
      }
    });
    updateScrollEffects();
  }

  // Stars change slowly, so redrawing eight times a second is enough.
  if (scenes.length && !reduceMotion) {
    window.setInterval(function () {
      if (!motionPaused && !document.hidden) requestFrame(true);
    }, 125);
  }

  window.addEventListener("scroll", function () {
    requestFrame(false);
  }, { passive: true });
  window.addEventListener("load", function () {
    requestFrame(true);
  });
  window.addEventListener("pageshow", function () {
    requestFrame(true);
  });

  if ("IntersectionObserver" in window) {
    var sceneObserver = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        scenes.forEach(function (scene) {
          if (scene.canvas === entry.target) {
            scene.visible = entry.isIntersecting;
            if (entry.isIntersecting) requestFrame(true);
          }
        });
      });
    });
    scenes.forEach(function (scene) {
      sceneObserver.observe(scene.canvas);
    });
  }

  var resizeTimer = 0;

  function resizeScenes() {
    window.clearTimeout(resizeTimer);
    resizeTimer = window.setTimeout(function () {
      scenes.forEach(function (scene) {
        scene.resize();
      });
      requestFrame(true);
    }, 120);
  }

  window.addEventListener("resize", resizeScenes);

  // A section can also change height without a window resize, such as when fonts load.
  if ("ResizeObserver" in window) {
    var sceneResizeObserver = new ResizeObserver(resizeScenes);
    scenes.forEach(function (scene) {
      sceneResizeObserver.observe(scene.canvas);
    });
  }

  /* Pause control ------------------------------------------------------ */

  var motionButtons = document.querySelectorAll("[data-motion-toggle]");

  function labelMotionButtons() {
    motionButtons.forEach(function (button) {
      button.textContent = motionPaused ? "Play animation" : "Pause animation";
    });
  }

  motionButtons.forEach(function (button) {
    button.addEventListener("click", function () {
      motionPaused = !motionPaused;
      writeSetting("nrs-motion", motionPaused ? "paused" : null);
      labelMotionButtons();
      requestFrame(true);
    });
  });
  labelMotionButtons();

  /* Scroll effects ----------------------------------------------------- */

  var statement = document.querySelector("[data-words]");
  var words = [];

  if (statement && !reduceMotion) {
    // Screen readers get the sentence whole; the separate words are only visual.
    var text = statement.textContent.trim();
    var spoken = document.createElement("span");
    var visual = document.createElement("span");
    spoken.className = "sr-only";
    spoken.textContent = text;
    visual.setAttribute("aria-hidden", "true");
    text.split(/\s+/).forEach(function (word, index) {
      if (index) visual.appendChild(document.createTextNode(" "));
      var span = document.createElement("span");
      span.className = "word";
      span.textContent = word;
      visual.appendChild(span);
      words.push(span);
    });
    statement.textContent = "";
    statement.appendChild(spoken);
    statement.appendChild(visual);
  }

  var stepLists = document.querySelectorAll("[data-steps]");
  var darkTop = document.querySelector("[data-dark-top]");

  // The header stays transparent over the dark top of the page, then turns solid.
  function isHeaderSolid() {
    if (!darkTop) return window.scrollY > 16;
    return darkTop.getBoundingClientRect().bottom <= header.offsetHeight;
  }

  function updateScrollEffects() {
    if (header) {
      // Over the dark area the header gains a tint once text can scroll beneath it.
      var solid = isHeaderSolid();
      header.classList.toggle("is-solid", solid);
      header.classList.toggle("is-scrolled", !solid && window.scrollY > 16);
    }

    if (words.length) {
      var rect = statement.getBoundingClientRect();
      var viewport = window.innerHeight;
      var progress = clamp((viewport * 0.8 - rect.top) / (rect.height * 0.62 + viewport * 0.3), 0, 1);
      var lit = Math.round(progress * words.length);
      words.forEach(function (word, index) {
        word.classList.toggle("is-on", index < lit);
      });
    }

    stepLists.forEach(function (list) {
      var box = list.getBoundingClientRect();
      var travel = Math.max(window.innerHeight * 0.6, box.height * 0.9);
      var amount = reduceMotion ? 1 : clamp((window.innerHeight * 0.85 - box.top) / travel, 0, 1);
      list.style.setProperty("--progress", amount.toFixed(3));
    });
  }

  requestFrame(true);

  /* Reveal on scroll --------------------------------------------------- */

  var reveals = document.querySelectorAll("[data-reveal]");
  if (reveals.length && !reduceMotion && "IntersectionObserver" in window) {
    document.documentElement.classList.add("reveal-ready");
    var revealObserver = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (!entry.isIntersecting) return;
        entry.target.classList.add("is-in");
        revealObserver.unobserve(entry.target);
      });
    }, { rootMargin: "0px 0px -8% 0px" });
    reveals.forEach(function (item) {
      revealObserver.observe(item);
    });
  }

  /* Contact form ------------------------------------------------------- */

  var interestSelect = document.getElementById("interest");
  var requestedInterest = new URLSearchParams(window.location.search).get("interest");
  if (interestSelect && requestedInterest) {
    Array.from(interestSelect.options).forEach(function (option) {
      if (option.text === requestedInterest) interestSelect.value = option.text;
    });
  }

  var form = document.querySelector("[data-email-form]");
  if (form) {
    var submitButton = form.querySelector("[data-submit-button]");
    var formStatus = form.querySelector("[data-form-status]");
    var isSubmitting = false;

    var setStatus = function (message, state) {
      formStatus.textContent = message;
      if (state) formStatus.dataset.state = state;
      else delete formStatus.dataset.state;
    };

    form.addEventListener("submit", function (event) {
      event.preventDefault();
      if (isSubmitting || !form.reportValidity()) return;

      var data = new FormData(form);
      ["name", "email", "business", "message"].forEach(function (field) {
        data.set(field, String(data.get(field) || "").trim());
      });

      if (!data.get("name") || !data.get("message")) {
        setStatus("Please enter your name and a short message.", "error");
        return;
      }

      data.set("subject", data.get("interest") + " inquiry from " + (data.get("business") || data.get("name")));

      isSubmitting = true;
      form.setAttribute("aria-busy", "true");
      submitButton.disabled = true;
      submitButton.textContent = "Sending…";
      setStatus("Sending your message…");

      fetch(form.action, {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify(Object.fromEntries(data.entries()))
      }).then(function (response) {
        return response.json().catch(function () {
          return {};
        }).then(function (result) {
          if (!response.ok || result.success !== true) throw new Error("Rejected");
          form.reset();
          setStatus("Thanks. Your message was sent, and we’ll reply within one business day.", "success");
        });
      }).catch(function () {
        setStatus("Your message could not be sent. Please email contact@northernrangesystems.com.", "error");
      }).finally(function () {
        isSubmitting = false;
        form.removeAttribute("aria-busy");
        submitButton.disabled = false;
        submitButton.textContent = "Send message";
      });
    });
  }

  /* Analytics preference on the privacy page --------------------------- */

  var analyticsButton = document.querySelector("[data-analytics-toggle]");
  if (analyticsButton) {
    var analyticsState = document.querySelector("[data-analytics-state]");

    var showAnalyticsState = function () {
      var off = readSetting("nrs-analytics") === "off";
      // Takes effect on this page too, not only on the next one.
      window["ga-disable-G-Y0L9CV3XEL"] = off;
      analyticsState.textContent = off ? "Website analytics are off on this browser." : "Website analytics are on.";
      analyticsButton.textContent = off ? "Turn on" : "Turn off";
    };

    // head.js never loads analytics when this signal is present.
    if (navigator.globalPrivacyControl === true) {
      analyticsState.textContent = "Website analytics are off because your browser sends a Global Privacy Control signal.";
      analyticsButton.hidden = true;
    } else {
      analyticsButton.addEventListener("click", function () {
        writeSetting("nrs-analytics", readSetting("nrs-analytics") === "off" ? null : "off");
        showAnalyticsState();
      });
      showAnalyticsState();
    }
  }

  document.querySelectorAll("[data-year]").forEach(function (item) {
    item.textContent = String(new Date().getFullYear());
  });
})();
