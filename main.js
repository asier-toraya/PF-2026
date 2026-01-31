const canvas = document.getElementById("starfield");
const ctx = canvas.getContext("2d");
const cursorCanvas = document.getElementById("cursor-trail");
const cursorCtx = cursorCanvas.getContext("2d");

const prefersReducedMotion = window.matchMedia(
  "(prefers-reduced-motion: reduce)"
).matches;

const sections = Array.from(document.querySelectorAll(".section"));
const sectionContents = Array.from(
  document.querySelectorAll(".section-content")
);

const clamp = (value, min, max) => Math.min(Math.max(value, min), max);
const rand = (min, max) => Math.random() * (max - min) + min;
const randInt = (min, max) => Math.floor(rand(min, max + 1));
const easeInOutSine = (t) => 0.5 - 0.5 * Math.cos(Math.PI * t);

const bezierPoint = (p0, p1, p2, t) => {
  const mt = 1 - t;
  return {
    x: mt * mt * p0.x + 2 * mt * t * p1.x + t * t * p2.x,
    y: mt * mt * p0.y + 2 * mt * t * p1.y + t * t * p2.y,
  };
};

const bezierTangent = (p0, p1, p2, t) => {
  const mt = 1 - t;
  return {
    x: 2 * mt * (p1.x - p0.x) + 2 * t * (p2.x - p1.x),
    y: 2 * mt * (p1.y - p0.y) + 2 * t * (p2.y - p1.y),
  };
};

// Box-Muller transform for natural clusters (more organic than uniform distribution).
const randomGaussian = () => {
  let u = 0;
  let v = 0;
  while (u === 0) u = Math.random();
  while (v === 0) v = Math.random();
  return Math.sqrt(-2.0 * Math.log(u)) * Math.cos(2.0 * Math.PI * v);
};

class Starfield {
  constructor(context) {
    this.ctx = context;
    this.width = 0;
    this.height = 0;
    this.stars = [];
    // Density and tiers can be tuned here.
    // - density controls total star count per pixel
    // - tier ratios control visual hierarchy
    this.config = {
      density: 0.00028,
      // brightStarRatio controls the 2–6% subset with extra glow.
      brightStarRatio: 0.04,
      tierRatios: { far: 0.6, mid: 0.3, near: 0.1 },
      tiers: {
        far: {
          radius: [0.4, 1.1],
          alpha: [0.06, 0.18],
          twinkleAmp: [0.0, 0.01],
          twinkleSpeed: [0.002, 0.006],
          parallax: 0.015,
          glow: false,
        },
        mid: {
          radius: [0.6, 1.6],
          alpha: [0.16, 0.32],
          twinkleAmp: [0.01, 0.03],
          twinkleSpeed: [0.006, 0.015],
          parallax: 0.035,
          glow: false,
        },
        near: {
          radius: [1.2, 2.4],
          alpha: [0.28, 0.55],
          twinkleAmp: [0.015, 0.035],
          twinkleSpeed: [0.008, 0.018],
          parallax: 0.06,
          glow: true,
        },
      },
    };
  }

  resize(width, height) {
    this.width = width;
    this.height = height;
    this.generateStars();
  }

  generateStars() {
    const area = this.width * this.height;
    const total = Math.max(160, Math.round(area * this.config.density));
    const counts = {
      far: Math.round(total * this.config.tierRatios.far),
      mid: Math.round(total * this.config.tierRatios.mid),
      near: Math.max(12, total - Math.round(total * 0.9)),
    };

    const clusterCenters = Array.from({ length: 6 }, () => ({
      x: rand(0, this.width),
      y: rand(0, this.height),
      spread: rand(this.width * 0.08, this.width * 0.18),
    }));

    const safeArea = {
      x: this.width * 0.2,
      y: this.height * 0.2,
      w: this.width * 0.6,
      h: this.height * 0.6,
    };

    this.stars = [];
    ["far", "mid", "near"].forEach((tier) => {
      const tierConfig = this.config.tiers[tier];
      for (let i = 0; i < counts[tier]; i += 1) {
        let x = rand(0, this.width);
        let y = rand(0, this.height);
        let inSafeArea = false;
        // Reduce density in the central "safe area" to protect text legibility.
        for (let attempt = 0; attempt < 8; attempt += 1) {
          const useCluster = Math.random() < 0.35;
          x = rand(0, this.width);
          y = rand(0, this.height);
          if (useCluster) {
            const cluster = clusterCenters[randInt(0, clusterCenters.length - 1)];
            x = clamp(
              cluster.x + randomGaussian() * cluster.spread,
              0,
              this.width
            );
            y = clamp(
              cluster.y + randomGaussian() * cluster.spread,
              0,
              this.height
            );
          }

          inSafeArea =
            x > safeArea.x &&
            x < safeArea.x + safeArea.w &&
            y > safeArea.y &&
            y < safeArea.y + safeArea.h;
          if (!inSafeArea || Math.random() < 0.35) {
            break;
          }
        }

        const brightChance =
          this.config.brightStarRatio *
          (tier === "far" ? 0.4 : 1) *
          (inSafeArea ? 0.25 : 1);
        const isBright = Math.random() < brightChance;
        const baseAlpha = rand(tierConfig.alpha[0], tierConfig.alpha[1]);
        const adjustedAlpha = inSafeArea ? baseAlpha * 0.7 : baseAlpha;
        const brightAlpha = clamp(adjustedAlpha + rand(0.22, 0.38), 0, 0.92);

        this.stars.push({
          x,
          y,
          radius: rand(tierConfig.radius[0], tierConfig.radius[1]) + (isBright ? 0.3 : 0),
          baseAlpha: isBright ? brightAlpha : adjustedAlpha,
          // Bright stars twinkle more, but slower, to stay elegant.
          twinkleAmp: isBright ? rand(0.02, 0.05) : rand(
            tierConfig.twinkleAmp[0],
            tierConfig.twinkleAmp[1]
          ),
          twinkleSpeed: isBright ? rand(0.003, 0.008) : rand(
            tierConfig.twinkleSpeed[0],
            tierConfig.twinkleSpeed[1]
          ),
          phase: rand(0, Math.PI * 2),
          tier,
          glow: tierConfig.glow || isBright,
          isBright,
          boost: 0,
        });
      }
    });
  }

  resetBoosts() {
    this.stars.forEach((star) => {
      star.boost = 0;
    });
  }

  getRenderPosition(star, scrollY) {
    const parallax = this.config.tiers[star.tier].parallax;
    let y = star.y + scrollY * parallax;
    y = ((y % this.height) + this.height) % this.height;
    return { x: star.x, y };
  }

  draw(time, scrollY) {
    const reducedTwinkle = prefersReducedMotion ? 0.25 : 1;
    this.stars.forEach((star) => {
      const { x, y } = this.getRenderPosition(star, scrollY);
      const twinkle =
        Math.sin(time * star.twinkleSpeed + star.phase) *
        star.twinkleAmp *
        reducedTwinkle;
      const alpha = clamp(star.baseAlpha + twinkle + star.boost, 0, 1);

      this.ctx.save();
      this.ctx.globalAlpha = alpha;
      if (star.glow) {
        this.ctx.shadowBlur = star.isBright ? 16 : 12;
        this.ctx.shadowColor = star.isBright
          ? "rgba(150, 185, 255, 0.75)"
          : "rgba(140, 170, 255, 0.6)";
      }
      this.ctx.fillStyle = "rgba(210, 225, 255, 1)";
      this.ctx.beginPath();
      this.ctx.arc(x, y, star.radius, 0, Math.PI * 2);
      this.ctx.fill();
      this.ctx.restore();
    });
  }
}

class ShootingStarManager {
  constructor(context) {
    this.ctx = context;
    this.active = [];
    this.maxActive = 2;
    this.scrollAccumulator = 0;
    // Threshold controls shooting star frequency (≈0.65 * viewport height of scroll).
    this.scrollThreshold = window.innerHeight * 0.65;
    // Probability range keeps firing from feeling too regular.
    this.probabilityRange = prefersReducedMotion ? [0.15, 0.3] : [0.6, 0.8];
  }

  handleScroll(scrollDelta) {
    if (scrollDelta < 2) return;
    this.scrollAccumulator += scrollDelta;
    if (this.scrollAccumulator < this.scrollThreshold) return;
    this.scrollAccumulator = 0;
    if (this.active.length >= this.maxActive) return;
    const probability = rand(this.probabilityRange[0], this.probabilityRange[1]);
    if (Math.random() > probability) return;

    const delay = rand(80, 220);
    window.setTimeout(() => this.spawn(), delay);
  }

  updateViewport(height) {
    this.scrollThreshold = height * 0.65;
  }

  spawn() {
    if (this.active.length >= this.maxActive) return;
    const direction = Math.random() > 0.5 ? 1 : -1;
    const margin = width * 0.12;
    const startX = direction === 1 ? -margin : width + margin;
    const endX = direction === 1 ? width + margin : -margin;
    const startY = rand(0.08 * height, 0.7 * height);
    const endY = clamp(
      startY + rand(-0.22 * height, 0.22 * height),
      0.06 * height,
      0.85 * height
    );
    const controlX =
      (startX + endX) / 2 + rand(-0.12 * width, 0.12 * width);
    const controlY = clamp(
      (startY + endY) / 2 + rand(-0.18 * height, 0.18 * height),
      0.05 * height,
      0.9 * height
    );
    const duration = rand(2200, 3400);
    const length = rand(150, 240);
    const headSize = rand(2.0, 2.6);

    this.active.push({
      start: performance.now(),
      duration,
      p0: { x: startX, y: startY },
      p1: { x: controlX, y: controlY },
      p2: { x: endX, y: endY },
      length,
      headSize,
    });
  }

  spawnCustom({ p0, p1, p2, duration, length, headSize }) {
    if (this.active.length >= this.maxActive) return;
    this.active.push({
      start: performance.now(),
      duration,
      p0,
      p1,
      p2,
      length,
      headSize,
    });
  }

  draw(now) {
    this.active = this.active.filter((star) => now - star.start < star.duration);
    this.active.forEach((star) => {
      const elapsed = now - star.start;
      const progress = clamp(elapsed / star.duration, 0, 1);
      const eased = easeInOutSine(progress);
      const position = bezierPoint(star.p0, star.p1, star.p2, eased);
      const tangent = bezierTangent(star.p0, star.p1, star.p2, eased);
      const tangentLength = Math.hypot(tangent.x, tangent.y) || 1;
      const ux = tangent.x / tangentLength;
      const uy = tangent.y / tangentLength;
      const tailX = position.x - ux * star.length;
      const tailY = position.y - uy * star.length;
      const alpha = clamp(0.85 - progress * 0.55, 0, 1);

      this.ctx.save();
      this.ctx.globalAlpha = alpha;
      this.ctx.lineWidth = 1.3;
      this.ctx.shadowBlur = 10;
      this.ctx.shadowColor = "rgba(130, 160, 240, 0.55)";
      const gradient = this.ctx.createLinearGradient(
        tailX,
        tailY,
        position.x,
        position.y
      );
      gradient.addColorStop(0, "rgba(120, 150, 220, 0)");
      gradient.addColorStop(1, "rgba(210, 225, 255, 0.85)");
      this.ctx.strokeStyle = gradient;
      this.ctx.beginPath();
      this.ctx.moveTo(tailX, tailY);
      this.ctx.lineTo(position.x, position.y);
      this.ctx.stroke();

      this.ctx.fillStyle = "rgba(220, 232, 255, 0.95)";
      this.ctx.beginPath();
      this.ctx.arc(position.x, position.y, star.headSize, 0, Math.PI * 2);
      this.ctx.fill();
      this.ctx.restore();
    });
  }
}

class ConstellationManager {
  constructor(context, starfield) {
    this.ctx = context;
    this.starfield = starfield;
    this.active = [];
    this.lastTriggered = new Map();
    this.cooldown = 8000;
    this.sectionRegions = {
      home: (x, y, w, h) => x < w * 0.48 && y < h * 0.65,
      projects: (x, y, w, h) => x > w * 0.52 && y < h * 0.7,
      about: (x, y, w, h) => x < w * 0.48 && y > h * 0.35,
      contact: (x, y, w, h) => x > w * 0.52 && y > h * 0.4,
    };
  }

  trigger(sectionId, scrollY) {
    const now = performance.now();
    const last = this.lastTriggered.get(sectionId) || 0;
    if (now - last < this.cooldown) return;
    const constellation = this.createConstellation(sectionId, scrollY);
    if (!constellation) return;
    this.active.push(constellation);
    this.lastTriggered.set(sectionId, now);
  }

  createConstellation(sectionId, scrollY) {
    const width = this.starfield.width;
    const height = this.starfield.height;
    const safeArea = {
      x: width * 0.2,
      y: height * 0.2,
      w: width * 0.6,
      h: height * 0.6,
    };

    const regionPredicate =
      this.sectionRegions[sectionId] || (() => true);

    // Select stars from mid/near tiers and outside the safe area to avoid text.
    const candidates = this.starfield.stars
      .filter((star) => star.tier !== "far")
      .map((star) => {
        const pos = this.starfield.getRenderPosition(star, scrollY);
        return { star, x: pos.x, y: pos.y };
      })
      .filter(
        (item) =>
          !(
            item.x > safeArea.x &&
            item.x < safeArea.x + safeArea.w &&
            item.y > safeArea.y &&
            item.y < safeArea.y + safeArea.h
          )
      )
      .filter((item) => regionPredicate(item.x, item.y, width, height));

    const fallbackCandidates =
      candidates.length >= 6
        ? candidates
        : this.starfield.stars
            .filter((star) => star.tier !== "far")
            .map((star) => {
              const pos = this.starfield.getRenderPosition(star, scrollY);
              return { star, x: pos.x, y: pos.y };
            })
            .filter(
              (item) =>
                !(
                  item.x > safeArea.x &&
                  item.x < safeArea.x + safeArea.w &&
                  item.y > safeArea.y &&
                  item.y < safeArea.y + safeArea.h
                )
            );

    if (fallbackCandidates.length < 6) return null;

    const targetCount = randInt(6, Math.min(10, fallbackCandidates.length));
    const used = new Set();
    const chain = [];
    let current =
      fallbackCandidates[randInt(0, fallbackCandidates.length - 1)];
    chain.push(current.star);
    used.add(current.star);

    // Build a loose chain using nearest-neighbor picks for an abstract constellation shape.
    for (let i = 1; i < targetCount; i += 1) {
      const pool = fallbackCandidates
        .filter((item) => !used.has(item.star))
        .map((item) => ({
          ...item,
          dist: Math.hypot(item.x - current.x, item.y - current.y),
        }))
        .filter((item) => item.dist > 35 && item.dist < 160)
        .sort((a, b) => a.dist - b.dist);

      const pickPool = pool.length > 0 ? pool : fallbackCandidates;
      const pick = pickPool[Math.min(randInt(0, 3), pickPool.length - 1)];
      current = pick;
      chain.push(current.star);
      used.add(current.star);
    }

    const formStep = prefersReducedMotion ? 90 : rand(180, 260);
    const fadeStep = prefersReducedMotion ? 90 : rand(160, 240);
    const holdDuration = prefersReducedMotion ? 2200 : rand(2200, 3800);

    return {
      stars: chain,
      startTime: performance.now(),
      formStep,
      fadeStep,
      holdDuration,
      boostMax: 0.6,
      lineAlpha: 0,
    };
  }

  update(now, scrollY) {
    this.active = this.active.filter((constellation) => {
      const {
        stars,
        startTime,
        formStep,
        fadeStep,
        holdDuration,
        boostMax,
      } = constellation;

      const totalForm = formStep * stars.length;
      const holdStart = totalForm;
      const holdEnd = holdStart + holdDuration;
      const fadeStart = holdEnd;
      const totalFade = fadeStep * stars.length;
      const fadeEnd = fadeStart + totalFade;

      const t = now - startTime;
      if (t > fadeEnd) return false;

      stars.forEach((star, index) => {
        const formStart = index * formStep;
        const formEnd = formStart + formStep;
        const fadeIndex = stars.length - 1 - index;
        const starFadeStart = fadeStart + fadeIndex * fadeStep;
        const starFadeEnd = starFadeStart + fadeStep;

        let boost = 0;
        if (t >= formStart && t < formEnd) {
          const progress = (t - formStart) / formStep;
          boost = boostMax * (0.5 - 0.5 * Math.cos(Math.PI * progress));
        } else if (t >= formEnd && t < holdEnd) {
          boost = boostMax;
        } else if (t >= starFadeStart && t < starFadeEnd) {
          const progress = 1 - (t - starFadeStart) / fadeStep;
          boost = boostMax * progress;
        }

        star.boost = Math.max(star.boost, boost);
      });

      const lineStart = formStep * 2.5;
      const lineIn = clamp((t - lineStart) / (formStep * 2), 0, 1);
      const lineOut = t > fadeStart ? 1 - clamp((t - fadeStart) / (fadeStep * 2), 0, 1) : 1;
      constellation.lineAlpha = 0.35 * Math.min(lineIn, lineOut);

      return true;
    });
  }

  drawLines(scrollY) {
    this.active.forEach((constellation) => {
      if (constellation.lineAlpha <= 0) return;
      this.ctx.save();
      this.ctx.globalAlpha = constellation.lineAlpha;
      this.ctx.lineWidth = 1;
      this.ctx.shadowBlur = 6;
      this.ctx.shadowColor = "rgba(120, 150, 255, 0.25)";
      this.ctx.strokeStyle = "rgba(150, 180, 255, 0.22)";
      // Lines connect stars in the selected chain order.
      this.ctx.beginPath();
      constellation.stars.forEach((star, index) => {
        const pos = this.starfield.getRenderPosition(star, scrollY);
        if (index === 0) {
          this.ctx.moveTo(pos.x, pos.y);
        } else {
          this.ctx.lineTo(pos.x, pos.y);
        }
      });
      this.ctx.stroke();
      this.ctx.restore();
    });
  }
}

class CursorTrailManager {
  constructor(context) {
    this.ctx = context;
    this.points = [];
    this.maxPoints = 80;
    this.duration = 650;
  }

  addPoint(point) {
    this.points.push({
      x: point.x,
      y: point.y,
      time: performance.now(),
    });
    if (this.points.length > this.maxPoints) {
      this.points.shift();
    }
  }

  draw(now) {
    const cutoff = now - this.duration;
    this.points = this.points.filter((point) => point.time >= cutoff);
    if (this.points.length < 2) return;

    this.ctx.save();
    this.ctx.lineCap = "round";
    this.ctx.lineJoin = "round";
    this.ctx.shadowBlur = 10;
    this.ctx.shadowColor = "rgba(140, 170, 255, 0.4)";

    const tail = this.points[0];
    const head = this.points[this.points.length - 1];
    const gradient = this.ctx.createLinearGradient(
      tail.x,
      tail.y,
      head.x,
      head.y
    );
    gradient.addColorStop(0, "rgba(155, 185, 255, 0)");
    gradient.addColorStop(0.4, "rgba(155, 185, 255, 0.2)");
    gradient.addColorStop(1, "rgba(210, 225, 255, 0.6)");
    this.ctx.strokeStyle = gradient;
    this.ctx.lineWidth = 2.2;

    this.ctx.beginPath();
    this.ctx.moveTo(this.points[0].x, this.points[0].y);
    for (let i = 1; i < this.points.length - 1; i += 1) {
      const current = this.points[i];
      const next = this.points[i + 1];
      const midX = (current.x + next.x) / 2;
      const midY = (current.y + next.y) / 2;
      this.ctx.quadraticCurveTo(current.x, current.y, midX, midY);
    }
    this.ctx.lineTo(head.x, head.y);
    this.ctx.stroke();

    this.ctx.fillStyle = "rgba(210, 225, 255, 0.7)";
    this.ctx.beginPath();
    this.ctx.arc(head.x, head.y, 2, 0, Math.PI * 2);
    this.ctx.fill();
    this.ctx.restore();
  }
}

let width = window.innerWidth;
let height = window.innerHeight;
let dpr = window.devicePixelRatio || 1;

const starfield = new Starfield(ctx);
const shootingStars = new ShootingStarManager(ctx);
const constellations = new ConstellationManager(ctx, starfield);
const cursorTrails = new CursorTrailManager(cursorCtx);

const parallaxElements = Array.from(document.querySelectorAll(".glass-card"));
let parallaxRaf = null;
const updateParallax = () => {
  if (prefersReducedMotion) {
    parallaxElements.forEach((element) => {
      element.style.setProperty("--parallax-y", "0px");
    });
    return;
  }
  const mid = window.innerHeight * 0.5;
  parallaxElements.forEach((element) => {
    const rect = element.getBoundingClientRect();
    const offset = rect.top + rect.height * 0.5 - mid;
    const translate = clamp(-offset * 0.012, -6, 6);
    element.style.setProperty("--parallax-y", `${translate.toFixed(2)}px`);
  });
};

const scheduleParallax = () => {
  if (parallaxRaf) return;
  parallaxRaf = requestAnimationFrame(() => {
    parallaxRaf = null;
    updateParallax();
  });
};

const resizeCanvas = () => {
  width = window.innerWidth;
  height = window.innerHeight;
  dpr = window.devicePixelRatio || 1;
  canvas.width = width * dpr;
  canvas.height = height * dpr;
  canvas.style.width = `${width}px`;
  canvas.style.height = `${height}px`;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  cursorCanvas.width = width * dpr;
  cursorCanvas.height = height * dpr;
  cursorCanvas.style.width = `${width}px`;
  cursorCanvas.style.height = `${height}px`;
  cursorCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
  starfield.resize(width, height);
  shootingStars.updateViewport(height);
  scheduleParallax();
};

resizeCanvas();
window.addEventListener("resize", resizeCanvas);

let lastScrollY = window.scrollY;
const backToTopButton = document.querySelector("[data-back-to-top]");
const updateBackToTop = () => {
  if (!backToTopButton) return;
  const show = window.scrollY > window.innerHeight * 0.6;
  backToTopButton.classList.toggle("is-visible", show);
};
let lastPointerPosition = null;

window.addEventListener(
  "scroll",
  () => {
    const currentScrollY = window.scrollY;
    const delta = Math.abs(currentScrollY - lastScrollY);
    shootingStars.handleScroll(delta);
    lastScrollY = currentScrollY;
    updateBackToTop();
    scheduleParallax();
  },
  { passive: true }
);

window.addEventListener(
  "pointermove",
  (event) => {
    if (prefersReducedMotion) return;
    if (event.pointerType && event.pointerType !== "mouse") return;
    const current = { x: event.clientX, y: event.clientY };
    if (!lastPointerPosition) {
      lastPointerPosition = current;
      cursorTrails.addPoint(current);
      return;
    }
    const dx = current.x - lastPointerPosition.x;
    const dy = current.y - lastPointerPosition.y;
    const distance = Math.hypot(dx, dy);
    if (distance < 2) {
      lastPointerPosition = current;
      return;
    }

    const steps = Math.min(6, Math.floor(distance / 10));
    for (let i = 1; i <= steps; i += 1) {
      const t = i / steps;
      cursorTrails.addPoint({
        x: lastPointerPosition.x + dx * t,
        y: lastPointerPosition.y + dy * t,
      });
    }
    lastPointerPosition = current;
    cursorTrails.addPoint(current);
  },
  { passive: true }
);

let currentSectionId = sections[0]?.id || "home";

const observer = new IntersectionObserver(
  (entries) => {
    entries.forEach((entry) => {
      if (entry.isIntersecting) {
        const content = entry.target.querySelector(".section-content");
        if (content) content.classList.add("is-visible");
        constellations.trigger(entry.target.id, window.scrollY);
        currentSectionId = entry.target.id;
      }
    });
  },
  { threshold: 0.55 }
);

sections.forEach((section) => observer.observe(section));

// Auto-trigger constellations even without scroll.
const autoConstellationInterval = prefersReducedMotion ? 14000 : 9000;
window.setInterval(() => {
  if (!currentSectionId) return;
  constellations.trigger(currentSectionId, window.scrollY);
}, autoConstellationInterval);

const revealOnLoad = () => {
  sectionContents.forEach((content) => {
    const rect = content.getBoundingClientRect();
    if (rect.top < window.innerHeight * 0.8) {
      content.classList.add("is-visible");
    }
  });
};

revealOnLoad();
scheduleParallax();

const animate = (time) => {
  ctx.clearRect(0, 0, width, height);
  cursorCtx.clearRect(0, 0, width, height);
  starfield.resetBoosts();
  constellations.update(time, window.scrollY);
  starfield.draw(time, window.scrollY);
  constellations.drawLines(window.scrollY);
  shootingStars.draw(time);
  cursorTrails.draw(time);
  requestAnimationFrame(animate);
};

requestAnimationFrame(animate);

// Content microinteractions (no impact on canvas background).
const i18nElements = document.querySelectorAll("[data-i18n]");
const i18nHtmlElements = document.querySelectorAll("[data-i18n-html]");
const langToggle = document.querySelector("[data-lang-toggle]");
const i18nAriaElements = document.querySelectorAll("[data-i18n-aria]");
const copyButtons = document.querySelectorAll("[data-copy]");
const storedLang = window.localStorage.getItem("lang");
let currentLang = storedLang === "es" || storedLang === "en" ? storedLang : "en";

const setCopyButtonLabel = (button, lang) => {
  const label =
    lang === "en" ? button.dataset.labelEn : button.dataset.labelEs;
  if (label) button.textContent = label;
};

const applyLanguage = (lang) => {
  currentLang = lang;
  document.documentElement.lang = lang;
  window.localStorage.setItem("lang", lang);

  i18nElements.forEach((element) => {
    const text = element.dataset[lang];
    if (text) element.textContent = text;
  });

  i18nHtmlElements.forEach((element) => {
    const html = element.dataset[lang];
    if (html) element.innerHTML = html;
  });

  i18nAriaElements.forEach((element) => {
    const label = lang === "en" ? element.dataset.ariaEn : element.dataset.ariaEs;
    if (label) element.setAttribute("aria-label", label);
  });

  if (langToggle) {
    const nextLabel = lang === "en" ? langToggle.dataset.enLabel : langToggle.dataset.esLabel;
    langToggle.textContent = nextLabel || "";
    langToggle.setAttribute(
      "aria-label",
      lang === "en" ? "Switch to Spanish" : "Cambiar a inglés"
    );
  }

  copyButtons.forEach((button) => {
    if (button.dataset.copied === "true") return;
    setCopyButtonLabel(button, lang);
  });
};

if (langToggle) {
  langToggle.addEventListener("click", () => {
    const nextLang = currentLang === "en" ? "es" : "en";
    applyLanguage(nextLang);
  });
}

const internalAnchors = document.querySelectorAll('a[href^="#"]');
internalAnchors.forEach((anchor) => {
  anchor.addEventListener("click", (event) => {
    const targetId = anchor.getAttribute("href");
    if (!targetId || targetId.length < 2) return;
    const target = document.querySelector(targetId);
    if (!target) return;
    event.preventDefault();
    target.scrollIntoView({
      behavior: prefersReducedMotion ? "auto" : "smooth",
      block: "start",
    });
    history.pushState(null, "", targetId);
  });
});

applyLanguage(currentLang);
copyButtons.forEach((button) => {
  setCopyButtonLabel(button, currentLang);
  button.addEventListener("click", async () => {
    const text = button.getAttribute("data-copy");
    if (!text) return;

    let success = false;
    if (navigator.clipboard && window.isSecureContext) {
      try {
        await navigator.clipboard.writeText(text);
        success = true;
      } catch (error) {
        success = false;
      }
    } else {
      const textarea = document.createElement("textarea");
      textarea.value = text;
      textarea.style.position = "fixed";
      textarea.style.opacity = "0";
      document.body.appendChild(textarea);
      textarea.focus();
      textarea.select();
      try {
        success = document.execCommand("copy");
      } catch (error) {
        success = false;
      }
      document.body.removeChild(textarea);
    }

    const successText =
      currentLang === "en" ? button.dataset.successEn : button.dataset.successEs;
    const failText =
      currentLang === "en" ? button.dataset.failEn : button.dataset.failEs;
    button.textContent = success ? successText : failText;
    button.classList.add("is-copied");
    button.dataset.copied = "true";
    window.setTimeout(() => {
      button.dataset.copied = "false";
      setCopyButtonLabel(button, currentLang);
      button.classList.remove("is-copied");
    }, 1600);
  });
});

if (backToTopButton) {
  updateBackToTop();
  backToTopButton.addEventListener("click", () => {
    window.scrollTo({
      top: 0,
      behavior: prefersReducedMotion ? "auto" : "smooth",
    });
  });
}
