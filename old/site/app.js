(() => {
  const logos = window.NEWAPI_LOGOS || {};

  // -----------------------------------------
  // 1. Gargantua Schwarzschild WebGL2 Shader Renderer
  // -----------------------------------------
  function initGargantuaCanvas() {
    const canvas = document.getElementById("gargantua-canvas");
    const stage = document.getElementById("gargantua-stage");
    const heroSection = document.getElementById("hero-section");
    if (!canvas || !stage || !heroSection) return;

    const glOpts = {
      alpha: false,
      depth: false,
      stencil: false,
      antialias: false,
      premultipliedAlpha: false,
      powerPreference: "high-performance",
    };

    const gl = canvas.getContext("webgl2", glOpts) || canvas.getContext("webgl", glOpts);
    if (!gl) {
      canvas.style.opacity = "1";
      return;
    }

    const VERTEX_SHADER = `
      attribute vec2 position;
      attribute vec2 uv;
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = vec4(position, 0.0, 1.0);
      }
    `;

    const FRAGMENT_SHADER = `
      precision highp float;

      uniform float uTime;
      uniform vec2 uResolution;
      uniform vec2 uMouse;
      uniform vec2 uCenter;
      uniform float uSeed;
      uniform vec3 uTintA;
      uniform vec3 uTintB;
      uniform vec3 uTintC;

      varying vec2 vUv;

      const float DISK_IN = 2.6;
      const float DISK_OUT = 10.0;
      const float CAM_DIST = 26.0;
      const float FOCAL = 1.4;
      const int STEPS = 110;

      vec3 mod289(vec3 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
      vec4 mod289(vec4 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
      vec4 permute(vec4 x) { return mod289(((x * 34.0) + 1.0) * x); }
      vec4 taylorInvSqrt(vec4 r) { return 1.79284291400159 - 0.85373472095314 * r; }

      float snoise(vec3 v) {
        const vec2 C = vec2(1.0 / 6.0, 1.0 / 3.0);
        const vec4 D = vec4(0.0, 0.5, 1.0, 2.0);

        vec3 i = floor(v + dot(v, C.yyy));
        vec3 x0 = v - i + dot(i, C.xxx);

        vec3 g = step(x0.yzx, x0.xyz);
        vec3 l = 1.0 - g;
        vec3 i1 = min(g.xyz, l.zxy);
        vec3 i2 = max(g.xyz, l.zxy);

        vec3 x1 = x0 - i1 + C.xxx;
        vec3 x2 = x0 - i2 + C.yyy;
        vec3 x3 = x0 - D.yyy;

        i = mod289(i);
        vec4 p = permute(permute(permute(
            i.z + vec4(0.0, i1.z, i2.z, 1.0))
          + i.y + vec4(0.0, i1.y, i2.y, 1.0))
          + i.x + vec4(0.0, i1.x, i2.x, 1.0));

        float n_ = 0.142857142857;
        vec3 ns = n_ * D.wyz - D.xzx;

        vec4 j = p - 49.0 * floor(p * ns.z * ns.z);

        vec4 x_ = floor(j * ns.z);
        vec4 y_ = floor(j - 7.0 * x_);

        vec4 x = x_ * ns.x + ns.yyyy;
        vec4 y = y_ * ns.x + ns.yyyy;
        vec4 h = 1.0 - abs(x) - abs(y);

        vec4 b0 = vec4(x.xy, y.xy);
        vec4 b1 = vec4(x.zw, y.zw);

        vec4 s0 = floor(b0) * 2.0 + 1.0;
        vec4 s1 = floor(b1) * 2.0 + 1.0;
        vec4 sh = -step(h, vec4(0.0));

        vec4 a0 = b0.xzyw + s0.xzyw * sh.xxyy;
        vec4 a1 = b1.xzyw + s1.xzyw * sh.zzww;

        vec3 p0 = vec3(a0.xy, h.x);
        vec3 p1 = vec3(a0.zw, h.y);
        vec3 p2 = vec3(a1.xy, h.z);
        vec3 p3 = vec3(a1.zw, h.w);

        vec4 norm = taylorInvSqrt(vec4(dot(p0, p0), dot(p1, p1), dot(p2, p2), dot(p3, p3)));
        p0 *= norm.x;
        p1 *= norm.y;
        p2 *= norm.z;
        p3 *= norm.w;

        vec4 m = max(0.6 - vec4(dot(x0, x0), dot(x1, x1), dot(x2, x2), dot(x3, x3)), 0.0);
        m = m * m;
        return 42.0 * dot(m * m, vec4(dot(p0, x0), dot(p1, x1), dot(p2, x2), dot(p3, x3)));
      }

      float hash21(vec2 p) {
        p = fract(p * vec2(234.34, 435.345));
        p += dot(p, p + 34.23);
        return fract(p.x * p.y);
      }

      const float FLOW_CYCLE = 16.0;
      const float FLOW_FADE = 3.0;
      const float FLOW_SHEAR_MIN = 1.0;

      vec3 flowPhase(float offset) {
        float cycles = uTime / FLOW_CYCLE + offset;
        float age = fract(cycles) * FLOW_CYCLE;
        float halfCycle = 0.5 * FLOW_CYCLE;
        float w = smoothstep(0.0, FLOW_FADE, age)
                * (1.0 - smoothstep(halfCycle, halfCycle + FLOW_FADE, age));
        return vec3(FLOW_SHEAR_MIN + age, mod(floor(cycles), 64.0) * 7.3, w);
      }

      float diskNoise(float ang, float logR, float omega, vec3 flow) {
        float sa = ang + flow.x * omega;
        vec3 np = vec3(cos(sa) * 1.15, sin(sa) * 1.15, logR * 4.6 + uSeed + flow.y);
        return 0.52 * snoise(np)
             + 0.31 * snoise(np * vec3(2.3, 2.3, 2.7))
             + 0.17 * snoise(np * vec3(5.1, 5.1, 5.6));
      }

      vec4 diskShade(vec3 hit, vec3 rd, vec3 flowA, vec3 flowB) {
        float hr = length(hit.xz);
        float ang = atan(hit.z, hit.x);
        float omega = 2.8 * pow(hr, -1.5);
        float logR = log(hr);

        float n = 0.0;
        if (flowA.z > 0.0) n += flowA.z * diskNoise(ang, logR, omega, flowA);
        if (flowB.z > 0.0) n += flowB.z * diskNoise(ang, logR, omega, flowB);
        n = 0.5 + 0.5 * n / length(vec2(flowA.z, flowB.z));
        float streak = 0.25 + 0.75 * pow(n, 2.2);
        float clump = smoothstep(0.74, 0.95, n);

        float fade = smoothstep(DISK_IN, DISK_IN + 1.0, hr)
                   * (1.0 - smoothstep(6.0, DISK_OUT, hr));
        float density = fade * pow(DISK_IN / hr, 1.7);

        float t = clamp((hr - DISK_IN) / (DISK_OUT - DISK_IN), 0.0, 1.0);
        vec3 brand = mix(uTintA, uTintB, 0.54 + 0.46 * sin(ang - uTime * 0.05));
        vec3 inner = vec3(1.0, 0.97, 1.0);
        vec3 outer = mix(brand, uTintC, 0.70);
        vec3 base = mix(inner, brand, smoothstep(0.02, 0.35, t));
        base = mix(base, outer, smoothstep(0.40, 0.95, t));

        vec3 tangent = normalize(vec3(-hit.z, 0.0, hit.x));
        float dop = dot(tangent, normalize(rd));
        float beam = pow(clamp(1.0 - 0.62 * dop, 0.4, 2.2), 3.0);
        base = mix(base, uTintA, clamp(-dop * 0.36, 0.0, 0.36));
        base = mix(base, mix(uTintB, uTintC, 0.35), clamp(dop * 0.38, 0.0, 0.38));

        float flick = 0.93 + 0.07 * sin(uTime * 0.9 + sin(uTime * 0.37) * 2.2);
        float e = density * streak * beam * flick * (1.0 + 0.9 * clump);
        return vec4(base * e * 1.4, clamp(e * 1.5, 0.0, 1.0));
      }

      vec3 starLayer(vec2 sc, float scale, float threshold, float sharp) {
        vec2 cell = floor(sc * scale);
        vec2 cuv = fract(sc * scale);
        float sh = hash21(cell + floor(uSeed));
        vec2 spos = vec2(hash21(cell + 7.13), hash21(cell + 3.71));
        float sd = length(cuv - spos);
        float star = step(threshold, sh) * exp(-sd * sd * sharp);
        float tw = 0.6 + 0.4 * sin(uTime * (0.3 + sh * 2.0) + sh * 41.0);
        vec3 tintC = mix(uTintA, uTintB, 0.15 + hash21(cell + 11.7) * 0.55);
        tintC = mix(vec3(0.86, 0.90, 1.0), tintC, 0.45);
        return tintC * star * tw;
      }

      vec3 background(vec3 dir) {
        vec3 d = normalize(dir);
        vec2 sc = vec2(atan(d.z, d.x) * 3.2, asin(clamp(d.y, -1.0, 1.0)) * 6.4);

        vec3 col = starLayer(sc, 14.0, 0.92, 380.0) * 0.6;
        col += starLayer(sc + 17.3, 31.0, 0.80, 520.0) * 0.22;

        float nn = snoise(d * 2.3 + uSeed) * 0.5 + 0.5;
        float nn2 = snoise(d * 5.9 - uSeed) * 0.5 + 0.5;
        vec3 nebula = mix(uTintA, uTintB, clamp(0.54 + 0.76 * d.x, 0.0, 1.0));
        nebula = mix(nebula, uTintC, 0.18);
        col += nebula * 0.050 * nn * nn * (0.5 + 0.5 * nn2);
        return col;
      }

      void main() {
        float aspect = uResolution.x / max(uResolution.y, 1.0);
        vec2 sp = (vUv - 0.5) * vec2(aspect, 1.0) - uCenter;

        float az = uMouse.x * 0.20;
        float el = 0.115 + uMouse.y * 0.05;
        vec3 ro = CAM_DIST * vec3(cos(el) * sin(az), sin(el), -cos(el) * cos(az));
        vec3 fwd = normalize(-ro);
        vec3 right = normalize(cross(fwd, vec3(0.0, 1.0, 0.0)));
        vec3 up = cross(right, fwd);
        vec3 rd = normalize(fwd * FOCAL + right * sp.x + up * sp.y);

        vec3 pos = ro;
        float b = dot(ro, rd);
        float disc = b * b - (dot(ro, ro) - 225.0);
        if (disc > 0.0) {
          float tEnter = -b - sqrt(disc);
          if (tEnter > 0.0) pos = ro + rd * tEnter;
        }

        vec3 hv = cross(pos, rd);
        float h2 = dot(hv, hv);

        vec3 vel = rd;
        vec3 col = vec3(0.0);
        float through = 1.0;
        bool captured = false;

        vec3 flowA = flowPhase(FLOW_FADE / FLOW_CYCLE);
        vec3 flowB = flowPhase(FLOW_FADE / FLOW_CYCLE + 0.5);

        for (int i = 0; i < STEPS; i++) {
          float r2 = dot(pos, pos);
          float r = sqrt(r2);
          if (r < 1.0) { captured = true; break; }
          if (r > 15.5 && dot(pos, vel) > 0.0) break;

          float dt = clamp(0.30 * (r - 1.0), 0.04, 0.8);
          vel += (-1.5 * h2 * pos / (r2 * r2 * r)) * dt;
          vec3 next = pos + vel * dt;

          if (pos.y * next.y < 0.0) {
            vec3 hit = mix(pos, next, pos.y / (pos.y - next.y));
            float hr = length(hit.xz);
            if (hr > DISK_IN && hr < DISK_OUT) {
              vec4 e = diskShade(hit, vel, flowA, flowB);
              col += e.rgb * through;
              through *= 1.0 - e.a;
              if (through < 0.03) break;
            }
          }
          pos = next;
        }

        if (!captured) col += background(vel) * through;

        vec2 hp = sp * vec2(1.0, 1.9);
        float halo = exp(-length(hp) * 3.2) * 0.10 + exp(-length(hp) * 7.5) * 0.09;
        vec3 brandHalo = mix(mix(uTintA, uTintB, 0.55), uTintC, 0.18);
        col += brandHalo * halo * smoothstep(0.10, 0.17, length(sp));

        col = 1.0 - exp(-col * 1.7);
        col *= 0.94 + 0.12 * hash21(gl_FragCoord.xy * 0.71);
        col += (hash21(gl_FragCoord.xy) - 0.5) * 0.004;

        gl_FragColor = vec4(col, 1.0);
      }
    `;

    function compileShader(type, source) {
      const shader = gl.createShader(type);
      if (!shader) return null;
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
        console.error("Shader compile error:", gl.getShaderInfoLog(shader));
        gl.deleteShader(shader);
        return null;
      }
      return shader;
    }

    const vs = compileShader(gl.VERTEX_SHADER, VERTEX_SHADER);
    const fs = compileShader(gl.FRAGMENT_SHADER, FRAGMENT_SHADER);
    if (!vs || !fs) return;

    const program = gl.createProgram();
    if (!program) return;
    gl.attachShader(program, vs);
    gl.attachShader(program, fs);
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      console.error("Program link error:", gl.getProgramInfoLog(program));
      return;
    }
    gl.useProgram(program);

    // OGL-style fullscreen single triangle covering [-1,3] NDC and [0,2] UV
    const posBuf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, posBuf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const posLoc = gl.getAttribLocation(program, "position");
    gl.enableVertexAttribArray(posLoc);
    gl.vertexAttribPointer(posLoc, 2, gl.FLOAT, false, 0, 0);

    const uvBuf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, uvBuf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 2, 0, 0, 2]), gl.STATIC_DRAW);
    const uvLoc = gl.getAttribLocation(program, "uv");
    gl.enableVertexAttribArray(uvLoc);
    gl.vertexAttribPointer(uvLoc, 2, gl.FLOAT, false, 0, 0);

    const uTimeLoc = gl.getUniformLocation(program, "uTime");
    const uResLoc = gl.getUniformLocation(program, "uResolution");
    const uMouseLoc = gl.getUniformLocation(program, "uMouse");
    const uCenterLoc = gl.getUniformLocation(program, "uCenter");
    const uSeedLoc = gl.getUniformLocation(program, "uSeed");
    const uTintALoc = gl.getUniformLocation(program, "uTintA");
    const uTintBLoc = gl.getUniformLocation(program, "uTintB");
    const uTintCLoc = gl.getUniformLocation(program, "uTintC");

    const seed = Math.random() * 100;
    gl.uniform1f(uSeedLoc, seed);
    gl.uniform3f(uTintALoc, 0.04, 0.85, 0.96); // LeeFun cyan #0ad9f5
    gl.uniform3f(uTintBLoc, 0.12, 0.91, 0.72); // LeeFun mint #1ee8b8
    gl.uniform3f(uTintCLoc, 0.06, 0.36, 0.88); // Deep ocean sapphire #0f5ce0

    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const qualityLadder = [1, 0.75, 0.5];
    let qualityTier = 0;

    function getCenter() {
      if (window.innerWidth >= 1024) {
        const rem = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
        const h = Math.max(stage.clientHeight, 400);
        return [Math.max(0.34, (21 * rem) / h), (-2 * rem) / h];
      }
      return [0, 0.15];
    }

    function resize() {
      const baseDpr = Math.min(window.devicePixelRatio || 1, 1.5);
      const dpr = baseDpr * qualityLadder[qualityTier];
      const w = Math.max(1, Math.floor(stage.clientWidth * dpr));
      const h = Math.max(1, Math.floor(stage.clientHeight * dpr));
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
      gl.viewport(0, 0, canvas.width, canvas.height);
    }

    resize();
    window.addEventListener("resize", resize);

    let targetX = 0;
    let targetY = 0;
    let mouseX = 0;
    let mouseY = 0;

    window.addEventListener("pointermove", (e) => {
      targetX = (e.clientX / Math.max(window.innerWidth, 1)) * 2 - 1;
      targetY = -((e.clientY / Math.max(window.innerHeight, 1)) * 2 - 1);
    }, { passive: true });

    let elapsedTime = reducedMotion ? 8.0 : 0.0;
    let lastTimestamp = performance.now();
    let rafId = null;
    let inViewport = true;
    let frameTimes = [];
    let windowStart = performance.now();

    function render(timeSec) {
      const [cx, cy] = getCenter();
      gl.uniform1f(uTimeLoc, timeSec);
      gl.uniform2f(uResLoc, gl.drawingBufferWidth, gl.drawingBufferHeight);
      gl.uniform2f(uMouseLoc, mouseX, mouseY);
      gl.uniform2f(uCenterLoc, cx, cy);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }

    if (reducedMotion) {
      render(8.0);
      canvas.style.opacity = "1";
      return;
    }

    // Fade canvas in smoothly after first 2 frames
    requestAnimationFrame(() => {
      render(0);
      requestAnimationFrame(() => {
        canvas.style.opacity = "1";
      });
    });

    function tick(now) {
      if (!inViewport || document.hidden) {
        rafId = null;
        return;
      }
      const rawMs = now - lastTimestamp;
      if (rawMs < 10.5) {
        rafId = requestAnimationFrame(tick);
        return;
      }
      lastTimestamp = now;
      const dt = Math.min(rawMs / 1000, 0.05);
      elapsedTime += dt;

      const damp = 1 - Math.pow(0.955, 60 * dt);
      mouseX += (targetX - mouseX) * damp;
      mouseY += (targetY - mouseY) * damp;

      const t0 = performance.now();
      render(elapsedTime);
      const frameCost = performance.now() - t0;

      // Adaptive DPR downgrade if sustained heavy frame times
      if (qualityTier < qualityLadder.length - 1) {
        frameTimes.push(frameCost);
        if (now - windowStart > 1500 && frameTimes.length > 20) {
          frameTimes.sort((a, b) => a - b);
          const p90 = frameTimes[Math.floor(frameTimes.length * 0.9)];
          if (p90 > 25) {
            qualityTier += 1;
            resize();
          }
          frameTimes = [];
          windowStart = now;
        }
      }

      rafId = requestAnimationFrame(tick);
    }

    function startLoop() {
      if (rafId == null && inViewport && !document.hidden) {
        lastTimestamp = performance.now();
        rafId = requestAnimationFrame(tick);
      }
    }

    if ("IntersectionObserver" in window) {
      const obs = new IntersectionObserver((entries) => {
        inViewport = entries[0]?.isIntersecting ?? true;
        if (inViewport) startLoop();
      }, { threshold: 0.01 });
      obs.observe(heroSection);
    }

    document.addEventListener("visibilitychange", () => {
      if (!document.hidden) startLoop();
    });

    startLoop();
  }

  // -----------------------------------------
  // 2. Render Marquee & Trusted Partners
  // -----------------------------------------
  function createLogoMask(key, heightRem, aspect = 1, ariaLabel = "") {
    const span = document.createElement("span");
    span.setAttribute("role", "img");
    if (ariaLabel) span.setAttribute("aria-label", ariaLabel);
    span.className = "logo-mask";
    const uri = logos[key] ? `url("${logos[key]}")` : `url("./site/assets/logos/${key}.svg")`;
    span.style.height = `${heightRem}rem`;
    span.style.aspectRatio = String(aspect);
    span.style.maskImage = uri;
    span.style.webkitMaskImage = uri;
    return span;
  }

  function renderMarquee() {
    const track = document.getElementById("marquee-track");
    if (!track) return;

    const items = [
      { key: "langchain", label: "LangChain" },
      { key: "cline", label: "Cline" },
      { key: "openwebui", label: "Open WebUI" },
      { key: "dify", label: "Dify" },
      { key: "lobehub", label: "LobeHub" },
      { key: "fastgpt", label: "FastGPT" },
      { key: "cherrystudio", label: "Cherry Studio" },
      { key: "n8n", label: "n8n" },
      { key: "roocode", label: "Roo Code" },
      { key: "coze", label: "Coze" },
    ];

    const frag = document.createDocumentFragment();
    for (let repeat = 0; repeat < 2; repeat++) {
      for (const item of items) {
        const el = document.createElement("div");
        el.className = "marquee-item";
        el.appendChild(createLogoMask(item.key, 1.625, 1, item.label));
        const text = document.createElement("span");
        text.className = "marquee-item-label";
        text.textContent = item.label;
        el.appendChild(text);
        frag.appendChild(el);
      }
    }
    track.appendChild(frag);
  }

  function renderPartners() {
    const grid = document.getElementById("partners-grid");
    if (!grid) return;

    const guarantees = [
      {
        label: "企业级高并发专线",
        i18n: "guarantees.g1",
        svg: `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M13 2 3 14h9l-1 8 10-12h-9l1-8z"></path></svg>`,
      },
      {
        label: "官方原价 · 阶梯折扣",
        i18n: "guarantees.g2",
        svg: `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"></circle><path d="M16 8h-6a2 2 0 1 0 0 4h4a2 2 0 1 1 0 4H8"></path><path d="M12 18V6"></path></svg>`,
      },
      {
        label: "微信 / 支付宝 / 对公专票",
        i18n: "guarantees.g3",
        svg: `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect width="20" height="14" x="2" y="5" rx="2"></rect><line x1="2" x2="22" y1="10" y2="10"></line></svg>`,
      },
      {
        label: "7×24 智能熔断切流",
        i18n: "guarantees.g4",
        svg: `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12a9 9 0 0 0-9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"></path><path d="M3 3v5h5"></path><path d="M3 12a9 9 0 0 0 9 9 9.75 9.75 0 0 0 6.74-2.74L21 16"></path><path d="M16 16h5v5"></path></svg>`,
      },
      {
        label: "全链路 TLS 加密零留存",
        i18n: "guarantees.g5",
        svg: `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"></path></svg>`,
      },
      {
        label: "OpenAI / Claude 全协议兼容",
        i18n: "guarantees.g6",
        svg: `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><polyline points="16 18 22 12 16 6"></polyline><polyline points="8 6 2 12 8 18"></polyline></svg>`,
      },
    ];

    const frag = document.createDocumentFragment();
    for (const item of guarantees) {
      const cell = document.createElement("div");
      cell.className = "partner-cell";
      cell.innerHTML = item.svg;
      const span = document.createElement("span");
      span.className = "partner-label";
      span.setAttribute("data-i18n", item.i18n);
      span.textContent = item.label;
      cell.appendChild(span);
      frag.appendChild(cell);
    }
    grid.appendChild(frag);
  }

  // -----------------------------------------
  // 3. Theme Switcher (system -> light -> dark)
  // -----------------------------------------
  function initTheme() {
    const btn = document.getElementById("theme-toggle");
    const icon = document.getElementById("theme-icon");
    if (!btn || !icon) return;

    const states = ["dark", "light", "system"];
    let current = "dark";

    function applyTheme(mode) {
      const html = document.documentElement;
      const effectiveDark = mode === "system"
        ? window.matchMedia("(prefers-color-scheme: dark)").matches
        : mode === "dark";

      html.classList.toggle("dark", effectiveDark);
      html.classList.toggle("light", !effectiveDark);

      if (mode === "light") {
        icon.innerHTML = `
          <circle cx="12" cy="12" r="4"></circle>
          <path d="M12 2v2"></path><path d="M12 20v2"></path>
          <path d="m4.93 4.93 1.41 1.41"></path><path d="m17.66 17.66 1.41 1.41"></path>
          <path d="M2 12h2"></path><path d="M20 12h2"></path>
          <path d="m6.34 17.66-1.41 1.41"></path><path d="m19.07 4.93-1.41 1.41"></path>
        `;
      } else if (mode === "dark") {
        icon.innerHTML = `<path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"></path>`;
      } else {
        icon.innerHTML = `
          <rect width="20" height="14" x="2" y="3" rx="2"></rect>
          <line x1="8" x2="16" y1="21" y2="21"></line>
          <line x1="12" x2="12" y1="17" y2="21"></line>
        `;
      }
      btn.setAttribute("aria-label", `Switch theme (current: ${mode})`);
    }

    btn.addEventListener("click", () => {
      const idx = states.indexOf(current);
      current = states[(idx + 1) % states.length];
      applyTheme(current);
    });

    applyTheme("dark");
    current = "dark";
  }

  // -----------------------------------------
  // 4. Language Switcher (简体中文 / English)
  // -----------------------------------------
  const I18N = {
    zh: {
      "nav.home": "首页",
      "nav.console": "控制台演示",
      "nav.capabilities": "中转能力",
      "nav.pricing": "计费方案",
      "nav.docs": "接入文档",
      "nav.apidocs": "API 文档",
      "nav.invoice": "企业开票",
      "nav.login": "登录",
      "invoice.title": "企业开票",
      "invoice.subtitle": "微信扫码，提交开票信息",
      "invoice.qrHint": "微信扫码添加开票专员，备注「开票 + 订单号」",
      "invoice.step1": "添加后发送：订单号 + 发票抬头（个人或企业）",
      "invoice.step2": "企业专票再补：纳税人识别号、开户行及账号、注册地址与电话",
      "invoice.step3": "支持增值税普通发票 / 专用发票，电子发票发送至你预留的邮箱",
      "invoice.step4": "提交后 1–3 个工作日开具，开票金额以实际到账金额为准",
      "invoice.note": "需要合同用印、对公转账或纸质专票，请在添加后直接说明。",
      "hero.eyebrow": "企业级 AI 模型中转与加速网络",
      "hero.title1": "一线直连",
      "hero.title2": "万模汇聚",
      "hero.sub1": "无需海外信用卡，一个 Key 畅调 GPT、Claude、Gemini 与 DeepSeek。",
      "hero.sub2": "LeeFun AI 企业专线中转，高并发不限速，按量透明计费。",
      "hero.ctaPrimary": "立即获取 API Key",
      "hero.ctaSecondary": "查看计费方案",
      "hero.trust1": "100% OpenAI / Claude 协议兼容",
      "hero.trust2": "支付宝 / 微信 / 企业对公发票",
      "hero.statSla": "SLA 专线可用性",
      "hero.statProviders": "主流模型厂商",
      "hero.statLatency": "中转首字延迟",
      "hero.caption": "LeeFun AI · 高可用智能算力中转枢纽",
      "demo.badge": "控制台演示",
      "demo.title": "看 LeeFun AI 如何运转",
      "demo.subtitle": "企业级通道池调度、实时健康熔断、按 Token 精准计费与日志审计——点击左下角按钮体验实时控制台视图。",
      "demo.posterTitle": "一个中转站，直连全球顶尖模型",
      "demo.posterSub": "多线路高速专线 · 自动故障切换 · 按量透明计费",
      "marquee.title": "填上 Base URL 与 Key，即刻接入主流 AI 客户端与开发框架",
      "partners.badge": "服务保障",
      "partners.title": "专为生产业务打造的中转基础设施",
      "partners.subtitle": "从个人开发者工具到高并发企业级 AI 应用，LeeFun AI 提供稳定、合规、省心的算力分发体验。",
      "guarantees.g1": "企业级高并发专线",
      "guarantees.g2": "官方原价 · 阶梯折扣",
      "guarantees.g3": "微信 / 支付宝 / 对公专票",
      "guarantees.g4": "7×24 智能熔断切流",
      "guarantees.g5": "全链路 TLS 加密零留存",
      "guarantees.g6": "OpenAI / Claude 全协议兼容",
      "bento.badge": "核心能力",
      "bento.title": "企业级 AI 中转能力",
      "bento.subtitle": "无需折腾多平台账号与海外卡，LeeFun AI 为你的所有应用提供统一端点、高并发池与精细化额度管理。",
      "bento.c1.innerTitle": "一套端点覆盖全部模型",
      "bento.c1.innerDesc": "100% 兼容 OpenAI / Claude 协议，替换一行配置即刻上线。",
      "bento.c1.label": "中转接口地址 (Base URL)",
      "bento.c1.title": "统一 API 接入",
      "bento.c1.desc": "一个 API Key 统一调度 30+ 厂商，无需维护多套 SDK。",
      "bento.c2.title": "百款前沿模型秒切",
      "bento.c2.desc": "同步官方最新旗舰模型与国产高性价比模型，随选随用。",
      "bento.c3.title": "多路并发与智能容灾",
      "bento.c3.desc": "企业账号池负载均衡，单路限流或抖动时毫秒级自动切流。",
      "bento.c4.title": "透明用量与账单明细",
      "bento.c4.desc": "每次请求精确到 Token 计数，实时查看消耗与成本。",
      "steps.badge": "接入流程",
      "steps.title": "三步开启 LeeFun AI 中转",
      "steps.subtitle": "无需自建服务器与维护渠道，注册即可获得企业级多模型调用能力。",
      "steps.s1.title": "注册与按量充值",
      "steps.s1.desc": "支持微信、支付宝及企业对公打款，无月租门槛，额度永不过期。",
      "steps.s2.title": "创建 API 令牌",
      "steps.s2.desc": "一键生成多业务隔离 Key，可独立限制可用模型、额度与 IP 白名单。",
      "steps.s3.title": "替换 Base URL 即用",
      "steps.s3.desc": "将请求地址改为 api.leefun.top/v1，无缝适配 Cherry Studio、Cline 及业务代码。",
      "pricing.badge": "计费方案",
      "pricing.title": "透明按量计费，灵活适配个人与企业",
      "pricing.subtitle": "无隐藏加价与强制包月，按实际 Token 消耗计费；团队与企业大客户享受阶梯折扣与独享专线。",
      "pricing.p1.badge": "个人 / 开发者",
      "pricing.p1.title": "按量随心充",
      "pricing.p1.cta": "立即充值体验",
      "pricing.p2.badge": "最受欢迎 · 团队版",
      "pricing.p2.title": "商业高并发专线",
      "pricing.p2.cta": "开通团队控制台",
      "pricing.p3.badge": "政企 / 大客户",
      "pricing.p3.title": "独享资源池与定制",
      "pricing.p3.cta": "联系商务顾问",
      "cta.title": "开启稳定高效的 AI 智算中转",
      "cta.subtitle": "一个 Key 连接全球顶尖大模型，告别封号与跨境支付烦恼，让你的 AI 业务全天候稳定运行。",
      "cta.button": "获取 API Key 开始接入",
      "footer.tagline": "企业级多模型 AI 中转站与智能算力分发平台。",
      "footer.builtBy": "由",
      "footer.builtSuffix": "提供运营服务",
      "footer.aboutTitle": "产品与服务",
      "footer.aboutDetail": "控制台演示",
      "footer.aboutCap": "中转核心能力",
      "footer.aboutPricing": "透明计费方案",
      "footer.aboutQuick": "三步快速接入",
      "footer.docsTitle": "接入指南",
      "footer.docsQuickstart": "OpenAI 协议替换",
      "footer.docsModels": "可用模型清单",
      "footer.docsInvoice": "企业发票与对公",
      "footer.ecoTitle": "官方生态",
      "footer.ecoFde": "现场部署工程师 · 让 AI 真正用进企业",
      "footer.ecoRelay": "统一多模型中转接口 api.leefun.top/v1",
      "footer.copyright": "© 2026 LeeFun AI (栗方科技). 保留所有权利。",
    },
    en: {
      "nav.home": "Home",
      "nav.console": "Console Demo",
      "nav.capabilities": "Capabilities",
      "nav.pricing": "Pricing",
      "nav.docs": "Quickstart",
      "nav.apidocs": "API Docs",
      "nav.invoice": "Invoicing",
      "nav.login": "Sign in",
      "invoice.title": "Enterprise Invoicing",
      "invoice.subtitle": "Scan the WeChat QR code to submit billing details",
      "invoice.qrHint": "Scan to add our billing specialist, note “Invoice + order ID”.",
      "invoice.step1": "After adding, send the order ID and invoice title (personal or company).",
      "invoice.step2": "For company VAT invoices, also send tax ID, bank account, registered address and phone.",
      "invoice.step3": "VAT general or special invoices supported; e-invoices are emailed to you.",
      "invoice.step4": "Issued in 1–3 business days; the amount follows the actual settled payment.",
      "invoice.note": "For stamped contracts, corporate transfer, or paper invoices, tell us after adding.",
      "hero.eyebrow": "Enterprise Multi-Model AI Relay & Acceleration",
      "hero.title1": "One Endpoint",
      "hero.title2": "Every Intelligence",
      "hero.sub1": "Call GPT, Claude, Gemini, and DeepSeek with one API Key — no overseas cards needed.",
      "hero.sub2": "LeeFun AI dedicated commercial relay: high concurrency, low latency, pay-as-you-go.",
      "hero.ctaPrimary": "Get Your API Key",
      "hero.ctaSecondary": "View Pricing",
      "hero.trust1": "100% OpenAI / Claude Protocol Compatible",
      "hero.trust2": "Alipay / WeChat Pay / Enterprise Invoicing",
      "hero.statSla": "SLA UPTIME",
      "hero.statProviders": "AI PROVIDERS",
      "hero.statLatency": "AVG TTFT",
      "hero.caption": "LeeFun AI · High-Availability AI Relay Hub",
      "demo.badge": "Live Console",
      "demo.title": "See LeeFun AI in Action",
      "demo.subtitle": "Enterprise channel pooling, real-time failover, per-token billing, and audit logs — click bottom-left to explore the live console.",
      "demo.posterTitle": "One AI Relay, Connected to Every Frontier Model",
      "demo.posterSub": "Dedicated High-Speed Lines · Auto Failover · Transparent Pay-As-You-Go",
      "marquee.title": "Drop in your Base URL and Key to power leading AI clients and frameworks",
      "partners.badge": "Guarantees",
      "partners.title": "Built for Production AI Workloads",
      "partners.subtitle": "From developer tools to high-throughput enterprise apps, LeeFun AI delivers reliable and compliant token routing.",
      "guarantees.g1": "High-Concurrency Dedicated Lines",
      "guarantees.g2": "Official Parity · Volume Discounts",
      "guarantees.g3": "Alipay / WeChat / Corporate Invoice",
      "guarantees.g4": "24/7 Smart Failover Routing",
      "guarantees.g5": "End-to-End TLS · Zero Retention",
      "guarantees.g6": "Full OpenAI / Claude Compatibility",
      "bento.badge": "Capabilities",
      "bento.title": "Enterprise Relay Capabilities",
      "bento.subtitle": "Skip multi-vendor billing headaches. LeeFun AI provides one unified endpoint, pooled concurrency, and granular key controls.",
      "bento.c1.innerTitle": "One Endpoint for Every Model",
      "bento.c1.innerDesc": "100% compatible with OpenAI / Claude SDKs — switch with one line.",
      "bento.c1.label": "Relay Base URL",
      "bento.c1.title": "Unified API Access",
      "bento.c1.desc": "Route across 30+ providers with a single API Key.",
      "bento.c2.title": "Instant Model Switching",
      "bento.c2.desc": "Always synced with flagship global and domestic models.",
      "bento.c3.title": "Multi-Channel Failover",
      "bento.c3.desc": "Enterprise pool load-balancing switches seamlessly around rate limits.",
      "bento.c4.title": "Per-Token Billing Audit",
      "bento.c4.desc": "Exact token accounting with real-time cost breakdown.",
      "steps.badge": "Onboarding",
      "steps.title": "Start Relaying in Three Steps",
      "steps.subtitle": "No servers or upstream keys to maintain — sign up and start calling production models in minutes.",
      "steps.s1.title": "Sign Up & Top Up",
      "steps.s1.desc": "Pay-as-you-go via Alipay, WeChat Pay, or corporate transfer with never-expiring credits.",
      "steps.s2.title": "Create API Tokens",
      "steps.s2.desc": "Issue isolated keys per project with model allowlists, quotas, and IP rules.",
      "steps.s3.title": "Swap Base URL",
      "steps.s3.desc": "Point your SDK or client to api.leefun.top/v1 and ship immediately.",
      "pricing.badge": "Pricing",
      "pricing.title": "Transparent Usage-Based Pricing",
      "pricing.subtitle": "No hidden markups or forced subscriptions. Volume discounts and dedicated channels for teams and enterprises.",
      "pricing.p1.badge": "Indie / Developer",
      "pricing.p1.title": "Pay As You Go",
      "pricing.p1.cta": "Start with ¥10",
      "pricing.p2.badge": "Most Popular · Team",
      "pricing.p2.title": "High-Concurrency Line",
      "pricing.p2.cta": "Launch Team Console",
      "pricing.p3.badge": "Enterprise",
      "pricing.p3.title": "Dedicated Pool & SLA",
      "pricing.p3.cta": "Contact Sales",
      "cta.title": "Power Your AI Business with LeeFun AI",
      "cta.subtitle": "One Key for every leading model — fast, compliant, and always online.",
      "cta.button": "Get Your API Key",
      "footer.tagline": "Enterprise Multi-Model AI Relay & Token Distribution Platform.",
      "footer.builtBy": "Operated by",
      "footer.builtSuffix": "",
      "footer.aboutTitle": "Product",
      "footer.aboutDetail": "Console Demo",
      "footer.aboutCap": "Capabilities",
      "footer.aboutPricing": "Pricing",
      "footer.aboutQuick": "Quickstart",
      "footer.docsTitle": "Integration",
      "footer.docsQuickstart": "OpenAI SDK Drop-in",
      "footer.docsModels": "Model Directory",
      "footer.docsInvoice": "Corporate Invoicing",
      "footer.ecoTitle": "Ecosystem",
      "footer.ecoFde": "Forward Deployed Engineering for Enterprise AI",
      "footer.ecoRelay": "Unified Relay Endpoint api.leefun.top/v1",
      "footer.copyright": "© 2026 LeeFun AI. All rights reserved.",
    },
  };

  function initLanguageAndMobileNav() {
    const langBtn = document.getElementById("lang-toggle");
    const langDropdown = document.getElementById("lang-dropdown");
    const langCurrent = document.getElementById("lang-current");
    const searchInput = document.getElementById("model-search-input");

    if (langBtn && langDropdown && langCurrent) {
      langBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        const open = langDropdown.classList.toggle("is-open");
        langBtn.setAttribute("aria-expanded", String(open));
      });

      document.addEventListener("click", () => {
        langDropdown.classList.remove("is-open");
        langBtn.setAttribute("aria-expanded", "false");
      });

      langDropdown.querySelectorAll(".lang-option").forEach((opt) => {
        opt.addEventListener("click", (e) => {
          e.stopPropagation();
          const lang = opt.getAttribute("data-lang") || "zh";
          const dict = I18N[lang] || I18N.zh;
          document.querySelectorAll("[data-i18n]").forEach((el) => {
            const key = el.getAttribute("data-i18n");
            if (key && key in dict) el.textContent = dict[key];
          });
          langCurrent.textContent = lang === "en" ? "English" : "简体中文";
          if (searchInput) searchInput.placeholder = lang === "en" ? "Search models..." : "搜索模型…";
          document.documentElement.lang = lang === "en" ? "en" : "zh-CN";
          document.title = lang === "en"
            ? "LeeFun AI - Enterprise Multi-Model AI Relay Platform"
            : "LeeFun AI - 企业级多模型 AI 中转站，稳定高并发接口分发平台";

          langDropdown.querySelectorAll(".lang-option").forEach((btn) => {
            const selected = btn.getAttribute("data-lang") === lang;
            btn.classList.toggle("is-selected", selected);
            const check = btn.querySelector(".lang-check");
            if (check) check.textContent = selected ? "✓" : "";
          });
          langDropdown.classList.remove("is-open");
          langBtn.setAttribute("aria-expanded", "false");
        });
      });
    }

    const mobileBtn = document.getElementById("mobile-menu-btn");
    const mobileDrawer = document.getElementById("mobile-drawer");
    if (mobileBtn && mobileDrawer) {
      mobileBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        const open = mobileDrawer.classList.toggle("is-open");
        mobileBtn.setAttribute("aria-expanded", String(open));
      });
      document.addEventListener("click", (e) => {
        if (!mobileDrawer.contains(e.target) && e.target !== mobileBtn) {
          mobileDrawer.classList.remove("is-open");
          mobileBtn.setAttribute("aria-expanded", "false");
        }
      });
    }
  }

  // -----------------------------------------
  // 5. Demo Showcase Interactive Player
  // -----------------------------------------
  function initDemoPlayer() {
    const frame = document.getElementById("demo-frame");
    const playBtn = document.getElementById("demo-play-btn");
    const playIcon = document.getElementById("demo-play-icon");
    const body = document.getElementById("demo-console-body");
    if (!frame || !playBtn || !playIcon || !body) return;

    const tabViews = {
      routes: `
        <div class="demo-metric-card">
          <span style="font-size:0.75rem;color:#a1a1aa;">24 小时中转请求</span>
          <strong class="font-heading" style="font-size:1.6rem;color:#fff;">3,482,190</strong>
          <span style="font-size:0.72rem;color:#34d399;">成功率 99.97%</span>
        </div>
        <div class="demo-metric-card">
          <span style="font-size:0.75rem;color:#a1a1aa;">专线平均首字延迟</span>
          <strong class="font-heading" style="font-size:1.6rem;color:#fff;">172 ms</strong>
          <span style="font-size:0.72rem;color:#38bdf8;">智能健康检测 + 毫秒级切换</span>
        </div>
        <div class="demo-metric-card">
          <span style="font-size:0.75rem;color:#a1a1aa;">本月企业客户节省</span>
          <strong class="font-heading" style="font-size:1.6rem;color:#fff;">¥48,920</strong>
          <span style="font-size:0.72rem;color:#2dd4bf;">Prompt Cache 命中率 38.6%</span>
        </div>
        <div class="demo-console-table">
          <div style="display:flex;justify-content:space-between;color:#a1a1aa;font-size:0.74rem;margin-bottom:0.2rem;">
            <span>多路并发中转节点</span>
            <span>统一端点 api.leefun.top/v1</span>
          </div>
          <div class="demo-row">
            <span class="font-mono">gpt-5.5</span>
            <span>US-East 企业专线池 (20 路)</span>
            <span class="font-mono">168ms</span>
            <span class="demo-pill-ok">● 在线</span>
          </div>
          <div class="demo-row">
            <span class="font-mono">claude-opus-4-8</span>
            <span>Vertex + Bedrock 混合通道</span>
            <span class="font-mono">215ms</span>
            <span class="demo-pill-ok">● 在线</span>
          </div>
          <div class="demo-row">
            <span class="font-mono">deepseek-v4-pro</span>
            <span>国内高速 BGP 专线节点</span>
            <span class="font-mono">124ms</span>
            <span class="demo-pill-ok">● 在线</span>
          </div>
        </div>
      `,
      models: `
        <div class="demo-metric-card">
          <span style="font-size:0.75rem;color:#a1a1aa;">在线中转模型数</span>
          <strong class="font-heading" style="font-size:1.6rem;color:#fff;">120+</strong>
          <span style="font-size:0.72rem;color:#38bdf8;">第一时间同步官方新版</span>
        </div>
        <div class="demo-metric-card">
          <span style="font-size:0.75rem;color:#a1a1aa;">计费倍率优势</span>
          <strong class="font-heading" style="font-size:1.6rem;color:#fff;">官方 7.5 折起</strong>
          <span style="font-size:0.72rem;color:#34d399;">企业客户支持阶梯返点</span>
        </div>
        <div class="demo-metric-card">
          <span style="font-size:0.75rem;color:#a1a1aa;">协议全兼容</span>
          <strong class="font-heading" style="font-size:1.6rem;color:#fff;">OpenAI / Claude</strong>
          <span style="font-size:0.72rem;color:#2dd4bf;">支持 Function Call & Vision</span>
        </div>
        <div class="demo-console-table">
          <div style="display:flex;justify-content:space-between;color:#a1a1aa;font-size:0.74rem;margin-bottom:0.2rem;">
            <span>热门模型倍率与通道状态</span>
            <span>支持按分组设置独立权限</span>
          </div>
          <div class="demo-row">
            <span class="font-mono">gemini-3.1-pro</span>
            <span>Google Vertex 企业专线</span>
            <span class="font-mono">0.85x 倍率</span>
            <span class="demo-pill-ok">● 畅通</span>
          </div>
          <div class="demo-row">
            <span class="font-mono">claude-sonnet-4-6</span>
            <span>Anthropic 官方 + 混合池</span>
            <span class="font-mono">0.90x 倍率</span>
            <span class="demo-pill-ok">● 畅通</span>
          </div>
          <div class="demo-row">
            <span class="font-mono">qwen-3.5-max</span>
            <span>国内算力高速直连节点</span>
            <span class="font-mono">1.00x 倍率</span>
            <span class="demo-pill-ok">● 畅通</span>
          </div>
        </div>
      `,
      billing: `
        <div class="demo-metric-card">
          <span style="font-size:0.75rem;color:#a1a1aa;">账户剩余可用额度</span>
          <strong class="font-heading" style="font-size:1.6rem;color:#fff;">¥12,480.50</strong>
          <span style="font-size:0.72rem;color:#34d399;">永久有效 · 支持对公发票</span>
        </div>
        <div class="demo-metric-card">
          <span style="font-size:0.75rem;color:#a1a1aa;">已分发业务令牌</span>
          <strong class="font-heading" style="font-size:1.6rem;color:#fff;">28 Keys</strong>
          <span style="font-size:0.72rem;color:#38bdf8;">支持 RPM / TPM 独立限额</span>
        </div>
        <div class="demo-metric-card">
          <span style="font-size:0.75rem;color:#a1a1aa;">账单审计粒度</span>
          <strong class="font-heading" style="font-size:1.6rem;color:#fff;">单次 Token 级</strong>
          <span style="font-size:0.72rem;color:#2dd4bf;">支持 CSV 对账导出</span>
        </div>
        <div class="demo-console-table">
          <div style="display:flex;justify-content:space-between;color:#a1a1aa;font-size:0.74rem;margin-bottom:0.2rem;">
            <span>业务令牌实时消耗明细</span>
            <span>仅统计成功响应请求</span>
          </div>
          <div class="demo-row">
            <span class="font-mono">sk-prod-客服系统</span>
            <span>24.8M Tokens</span>
            <span class="font-mono">¥318.40</span>
            <span class="demo-pill-ok">● 正常</span>
          </div>
          <div class="demo-row">
            <span class="font-mono">sk-dev-Cline编程</span>
            <span>9.4M Tokens</span>
            <span class="font-mono">¥142.90</span>
            <span class="demo-pill-ok">● 正常</span>
          </div>
          <div class="demo-row">
            <span class="font-mono">sk-team-Dify工作流</span>
            <span>15.1M Tokens</span>
            <span class="font-mono">¥206.20</span>
            <span class="demo-pill-ok">● 正常</span>
          </div>
        </div>
      `,
    };

    function updatePlayIcon(playing) {
      if (playing) {
        playIcon.innerHTML = `<rect x="6" y="4" width="4" height="16" rx="1"></rect><rect x="14" y="4" width="4" height="16" rx="1"></rect>`;
        playBtn.setAttribute("aria-label", "返回演示封面");
      } else {
        playIcon.innerHTML = `<polygon points="6 4 20 12 6 20 6 4"></polygon>`;
        playBtn.setAttribute("aria-label", "播放演示");
      }
    }

    playBtn.addEventListener("click", () => {
      const playing = frame.classList.toggle("is-playing");
      updatePlayIcon(playing);
    });

    frame.querySelectorAll(".demo-tab").forEach((tab) => {
      tab.addEventListener("click", () => {
        frame.querySelectorAll(".demo-tab").forEach((t) => t.classList.remove("is-active"));
        tab.classList.add("is-active");
        const key = tab.getAttribute("data-demo-tab");
        if (key && tabViews[key]) body.innerHTML = tabViews[key];
      });
    });
  }

  // -----------------------------------------
  // 6. Bento Card 2 Live Model Search Filter
  // -----------------------------------------
  function initModelSearch() {
    const input = document.getElementById("model-search-input");
    const list = document.getElementById("model-search-list");
    if (!input || !list) return;

    const models = [
      "gpt-5.5",
      "claude-opus-4-8",
      "gemini-3.1-pro",
      "deepseek-v4-pro",
      "llama-4-maverick",
      "mistral-large-3",
    ];

    input.addEventListener("input", () => {
      const q = input.value.trim().toLowerCase();
      const filtered = q ? models.filter((m) => m.toLowerCase().includes(q)) : models;
      list.innerHTML = "";
      if (filtered.length === 0) {
        const empty = document.createElement("div");
        empty.className = "command-item";
        empty.style.opacity = "0.5";
        empty.textContent = "未找到匹配模型";
        list.appendChild(empty);
        return;
      }
      for (const m of filtered) {
        const item = document.createElement("div");
        item.className = "command-item";
        item.textContent = m;
        list.appendChild(item);
      }
    });
  }

  // -----------------------------------------
  // 7. Bento Card 4 Interactive Calendar
  // -----------------------------------------
  function initMiniCalendar() {
    const grid = document.getElementById("cal-grid");
    const label = document.getElementById("cal-month-label");
    const prevBtn = document.getElementById("cal-prev");
    const nextBtn = document.getElementById("cal-next");
    if (!grid || !label || !prevBtn || !nextBtn) return;

    const monthNames = [
      "January", "February", "March", "April", "May", "June",
      "July", "August", "September", "October", "November", "December",
    ];
    const weekdays = ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"];

    let year = 2026;
    let month = 11; // December (0-indexed)
    let selectedDay = 5;

    function render() {
      label.textContent = `${monthNames[month]} ${year}`;
      grid.innerHTML = "";
      const readout = document.getElementById("cal-usage-readout");
      if (readout) {
        const tokens = (1.8 + ((selectedDay * 7 + month) % 19) * 0.35).toFixed(1);
        const cost = (Number(tokens) * 9.2).toFixed(2);
        readout.innerHTML = `<span>${month + 1}月${selectedDay}日用量</span><strong style="color:var(--foreground);">${tokens}M · ¥${cost}</strong>`;
      }

      for (const wd of weekdays) {
        const w = document.createElement("div");
        w.className = "cal-weekday";
        w.textContent = wd;
        grid.appendChild(w);
      }

      const firstDay = new Date(year, month, 1).getDay();
      const daysInMonth = new Date(year, month + 1, 0).getDate();
      const prevMonthDays = new Date(year, month, 0).getDate();

      for (let i = firstDay - 1; i >= 0; i--) {
        const d = document.createElement("span");
        d.className = "cal-day is-outside";
        d.textContent = String(prevMonthDays - i);
        grid.appendChild(d);
      }

      for (let day = 1; day <= daysInMonth; day++) {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "cal-day" + (day === selectedDay ? " is-selected" : "");
        btn.textContent = String(day);
        btn.addEventListener("click", () => {
          selectedDay = day;
          render();
        });
        grid.appendChild(btn);
      }
    }

    prevBtn.addEventListener("click", () => {
      month -= 1;
      if (month < 0) {
        month = 11;
        year -= 1;
      }
      selectedDay = 1;
      render();
    });

    nextBtn.addEventListener("click", () => {
      month += 1;
      if (month > 11) {
        month = 0;
        year += 1;
      }
      selectedDay = 1;
      render();
    });

    render();
  }

  // -----------------------------------------
  // 8. Footer Wordmark Hover Spotlight & Scroll Controls
  // -----------------------------------------
  function initFooterAndScroll() {
    const wordmark = document.getElementById("footer-wordmark");
    const hoverText = document.getElementById("wordmark-hover-text");
    const maskGrad = document.getElementById("wordmarkMaskGrad");

    if (wordmark && hoverText && maskGrad) {
      wordmark.addEventListener("mouseenter", () => {
        hoverText.setAttribute("opacity", "1");
      });
      wordmark.addEventListener("mouseleave", () => {
        hoverText.setAttribute("opacity", "0");
      });
      wordmark.addEventListener("mousemove", (e) => {
        const rect = wordmark.getBoundingClientRect();
        const cx = ((e.clientX - rect.left) / rect.width) * 360;
        const cy = ((e.clientY - rect.top) / rect.height) * 100;
        maskGrad.setAttribute("cx", cx.toFixed(1));
        maskGrad.setAttribute("cy", cy.toFixed(1));
      });
    }

    const backTop = document.getElementById("back-to-top");
    if (backTop) {
      const updateBackTop = () => {
        backTop.classList.toggle("is-visible", window.scrollY > 360);
      };
      window.addEventListener("scroll", updateBackTop, { passive: true });
      updateBackTop();
      backTop.addEventListener("click", () => {
        window.scrollTo({ top: 0, behavior: "smooth" });
      });
    }

    const blocks = document.querySelectorAll(".reveal-block");
    if ("IntersectionObserver" in window) {
      const observer = new IntersectionObserver(
        (entries) => {
          for (const entry of entries) {
            if (entry.isIntersecting) {
              entry.target.classList.add("is-visible");
              observer.unobserve(entry.target);
            }
          }
        },
        { threshold: 0.08 }
      );
      blocks.forEach((b) => observer.observe(b));
    } else {
      blocks.forEach((b) => b.classList.add("is-visible"));
    }
  }

  // -----------------------------------------
  // 9. Relay Endpoint & Quickstart SDK Snippets
  // -----------------------------------------
  function initRelayUtilities() {
    const endpointBtn = document.getElementById("copy-endpoint-btn");
    const endpointInput = document.getElementById("api-endpoint-demo");
    if (endpointBtn && endpointInput) {
      endpointBtn.addEventListener("click", async () => {
        try {
          await navigator.clipboard.writeText(endpointInput.value);
        } catch (_) {}
        endpointBtn.textContent = "已复制 ✓";
        setTimeout(() => { endpointBtn.textContent = "复制"; }, 1600);
      });
    }

    const snippets = {
      curl: `curl https://api.leefun.top/v1/chat/completions \\\n  -H "Content-Type: application/json" \\\n  -H "Authorization: Bearer sk-leefun-your-api-key" \\\n  -d '{\n    "model": "claude-opus-4-8",\n    "messages": [{"role": "user", "content": "你好，介绍一下 LeeFun AI 中转站"}]\n  }'`,
      python: `from openai import OpenAI\n\nclient = OpenAI(\n    base_url="https://api.leefun.top/v1",\n    api_key="sk-leefun-your-api-key",\n)\n\nresp = client.chat.completions.create(\n    model="gpt-5.5",\n    messages=[{"role": "user", "content": "你好，介绍一下 LeeFun AI 中转站"}],\n)\nprint(resp.choices[0].message.content)`,
      node: `import OpenAI from "openai";\n\nconst client = new OpenAI({\n  baseURL: "https://api.leefun.top/v1",\n  apiKey: "sk-leefun-your-api-key",\n});\n\nconst res = await client.chat.completions.create({\n  model: "deepseek-v4-pro",\n  messages: [{ role: "user", content: "你好，介绍一下 LeeFun AI 中转站" }],\n});\nconsole.log(res.choices[0].message.content);`,
    };

    const codePre = document.getElementById("quickstart-code");
    const copyCodeBtn = document.getElementById("copy-code-btn");
    const codeTabs = document.querySelectorAll("[data-code-tab]");
    codeTabs.forEach((tab) => {
      tab.addEventListener("click", () => {
        codeTabs.forEach((t) => t.classList.remove("is-active"));
        tab.classList.add("is-active");
        const key = tab.getAttribute("data-code-tab");
        if (key && snippets[key] && codePre) {
          codePre.textContent = snippets[key];
        }
      });
    });

    if (copyCodeBtn && codePre) {
      copyCodeBtn.addEventListener("click", async () => {
        try {
          await navigator.clipboard.writeText(codePre.textContent || "");
        } catch (_) {}
        copyCodeBtn.textContent = "已复制 ✓";
        setTimeout(() => { copyCodeBtn.textContent = "复制代码"; }, 1600);
      });
    }
  }

  document.addEventListener("DOMContentLoaded", () => {
    initGargantuaCanvas();
    renderMarquee();
    renderPartners();
    initTheme();
    initLanguageAndMobileNav();
    initDemoPlayer();
    initModelSearch();
    initMiniCalendar();
    initRelayUtilities();
    initFooterAndScroll();
  });
})();
