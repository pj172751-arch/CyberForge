import React, { useEffect, useMemo, useRef, useState } from 'react';
import Matter from 'matter-js';

const PINE = {
  ink: '#004437',
  deep: '#002E25',
  fill: '#FFF3E6',
  tint: '#E7F8F2',
  accent: '#B7F2E0',
  shadow: 'rgba(0, 68, 55, 0.22)',
};

const PLUM = {
  ink: '#381932',
  deep: '#250F21',
  fill: '#FFF3E6',
  tint: '#F5E5D4',
  accent: '#B7F2E0',
  shadow: 'rgba(56, 25, 50, 0.22)',
};

const FONT_UI = "'Jost', 'ITC Avant Garde Gothic', system-ui, sans-serif";
const FONT_MONO = "'IBM Plex Mono', ui-monospace, monospace";
const FONT_DISPLAY = "'Cooper BT', 'Caprasimo', Georgia, serif";

function CardFrame({ w, h, theme, solid = false, children }) {
  const c = 12;
  const d = `M${c} 3H${w - c}L${w - 3} ${c}V${h - c}L${w - c} ${h - 3}H${c}L3 ${h - c}V${c}Z`;
  return (
    <svg
      viewBox={`0 0 ${w} ${h}`}
      width="100%"
      height="100%"
      className="block w-full h-full"
      aria-hidden="true"
    >
      <path
        d={d}
        fill={solid ? theme.ink : theme.fill}
        stroke={theme.ink}
        strokeWidth="3"
        strokeLinejoin="round"
      />
      <rect
        x="10"
        y="10"
        width={w - 20}
        height={h - 20}
        fill="none"
        stroke={solid ? theme.accent : theme.ink}
        strokeOpacity="0.18"
        strokeWidth="1.2"
        strokeDasharray="4 4"
      />
      {children}
    </svg>
  );
}

function MiniLock({ x, y, s = 1, stroke, cutout }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <path
        d="M16 32V22a12 12 0 0 1 24 0v10"
        fill="none"
        stroke={stroke}
        strokeWidth="5.5"
        strokeLinecap="round"
      />
      <rect x="8" y="30" width="40" height="32" rx="6" fill={stroke} />
      <circle cx="28" cy="43" r="4.5" fill={cutout} />
      <rect x="26" y="45" width="4" height="10" rx="1.5" fill={cutout} />
    </g>
  );
}

function MiniShield({ x, y, s = 1, stroke, fill, accent }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <path
        d="M36 4L66 15V42C66 61 50 75 36 81C22 75 6 61 6 42V15Z"
        fill={fill}
        stroke={stroke}
        strokeWidth="4.5"
        strokeLinejoin="round"
      />
      <path
        d="M24 41L33 50L50 31"
        fill="none"
        stroke={accent}
        strokeWidth="5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </g>
  );
}

function buildRetroCards(mode) {
  const attackerCards = [
    {
      id: 'att-title',
      w: 320,
      h: 112,
      theme: PLUM,
      staticPos: { x: 0.25, y: 0.22, rot: -0.07 },
      render: () => (
        <CardFrame w={320} h={112} theme={PLUM} solid>
          <circle cx="54" cy="56" r="26" fill={PLUM.accent} />
          <path d="M40 62L54 38L68 62Z" fill={PLUM.ink} />
          <circle cx="54" cy="55" r="4" fill={PLUM.fill} />
          <text x="98" y="54" fontFamily={FONT_DISPLAY} fontSize="34" fill={PLUM.fill}>
            Attacker
          </text>
          <text x="98" y="78" fontFamily={FONT_MONO} fontSize="13" fontWeight="600" fill={PLUM.accent}>
            RED TRACK · A00 TO A12
          </text>
        </CardFrame>
      ),
    },
    {
      id: 'att-sql',
      w: 310,
      h: 138,
      theme: PLUM,
      staticPos: { x: 0.68, y: 0.24, rot: 0.05 },
      render: () => (
        <CardFrame w={310} h={138} theme={PLUM}>
          <rect x="22" y="20" width="96" height="22" rx="2" fill={PLUM.ink} />
          <text x="70" y="35" textAnchor="middle" fontFamily={FONT_MONO} fontSize="12" fontWeight="600" fill={PLUM.accent}>
            CWE-89
          </text>
          <text x="22" y="70" fontFamily={FONT_UI} fontSize="22" fontWeight="700" fill={PLUM.ink}>
            SQL Injection
          </text>
          <text x="22" y="96" fontFamily={FONT_MONO} fontSize="12" fill={PLUM.ink} fillOpacity="0.8">
            Quoted, numeric &amp; blind sinks
          </text>
          <rect x="22" y="109" width="266" height="6" fill={PLUM.tint} />
          <rect x="22" y="109" width="164" height="6" fill={PLUM.ink} />
        </CardFrame>
      ),
    },
    {
      id: 'att-checklist',
      w: 286,
      h: 204,
      theme: PLUM,
      staticPos: { x: 0.26, y: 0.56, rot: 0.04 },
      render: () => {
        const steps = ['Recon Surface', 'Trace Source Sink', 'Bypass Filter', 'Capture Proof'];
        return (
          <CardFrame w={286} h={204} theme={PLUM}>
            <text x="22" y="36" fontFamily={FONT_MONO} fontSize="12" fontWeight="700" fill={PLUM.ink}>
              EXPLOIT WORKFLOW
            </text>
            <line x1="22" y1="46" x2="264" y2="46" stroke={PLUM.ink} strokeOpacity="0.22" strokeWidth="1.5" />
            {steps.map((label, idx) => {
              const y = 76 + idx * 34;
              const done = idx < 2;
              return (
                <g key={label}>
                  <rect
                    x="22"
                    y={y - 14}
                    width="20"
                    height="20"
                    rx="2"
                    fill={done ? PLUM.ink : 'none'}
                    stroke={PLUM.ink}
                    strokeWidth="2"
                  />
                  {done && (
                    <path
                      d={`M26 ${y - 4}L30 ${y}L38 ${y - 10}`}
                      fill="none"
                      stroke={PLUM.accent}
                      strokeWidth="2.5"
                      strokeLinecap="round"
                    />
                  )}
                  <text x="54" y={y + 1} fontFamily={FONT_UI} fontSize="16" fontWeight="600" fill={PLUM.ink}>
                    {label}
                  </text>
                </g>
              );
            })}
          </CardFrame>
        );
      },
    },
    {
      id: 'att-ai',
      w: 270,
      h: 120,
      theme: PLUM,
      staticPos: { x: 0.72, y: 0.62, rot: -0.06 },
      render: () => (
        <CardFrame w={270} h={120} theme={PLUM} solid>
          <text x="22" y="38" fontFamily={FONT_MONO} fontSize="12" fontWeight="600" fill={PLUM.accent}>
            AI RANGE · :8083
          </text>
          <text x="22" y="70" fontFamily={FONT_DISPLAY} fontSize="24" fill={PLUM.fill}>
            Prompt &amp; RAG
          </text>
          <text x="22" y="95" fontFamily={FONT_MONO} fontSize="12" fill={PLUM.fill} fillOpacity="0.85">
            5 deterministic AI labs
          </text>
        </CardFrame>
      ),
    },
    {
      id: 'att-badge',
      w: 176,
      h: 176,
      r: 88,
      theme: PLUM,
      staticPos: { x: 0.48, y: 0.42, rot: 0.08 },
      render: () => (
        <svg viewBox="0 0 176 176" width="100%" height="100%" aria-hidden="true">
          <circle cx="88" cy="88" r="82" fill={PLUM.tint} stroke={PLUM.ink} strokeWidth="3.5" />
          <circle cx="88" cy="88" r="66" fill="none" stroke={PLUM.ink} strokeWidth="1.5" strokeDasharray="6 6" />
          <MiniLock x={60} y={44} s={1} stroke={PLUM.ink} cutout={PLUM.accent} />
          <text x="88" y="136" textAnchor="middle" fontFamily={FONT_MONO} fontSize="12" fontWeight="700" fill={PLUM.ink}>
            0 EGRESS
          </text>
        </svg>
      ),
    },
    {
      id: 'att-api',
      w: 244,
      h: 98,
      theme: PLUM,
      staticPos: { x: 0.42, y: 0.82, rot: -0.04 },
      render: () => (
        <CardFrame w={244} h={98} theme={PLUM}>
          <text x="20" y="38" fontFamily={FONT_MONO} fontSize="12" fontWeight="700" fill={PLUM.ink}>
            MODERN API · :8082
          </text>
          <text x="20" y="69" fontFamily={FONT_UI} fontSize="20" fontWeight="700" fill={PLUM.ink}>
            JWT &amp; GraphQL
          </text>
        </CardFrame>
      ),
    },
  ];

  const defenderCards = [
    {
      id: 'def-title',
      w: 320,
      h: 112,
      theme: PINE,
      staticPos: { x: 0.72, y: 0.2, rot: 0.06 },
      render: () => (
        <CardFrame w={320} h={112} theme={PINE} solid>
          <MiniShield x={22} y={14} s={0.96} stroke={PINE.accent} fill={PINE.deep} accent={PINE.accent} />
          <text x="102" y="54" fontFamily={FONT_DISPLAY} fontSize="34" fill={PINE.fill}>
            Defender
          </text>
          <text x="102" y="78" fontFamily={FONT_MONO} fontSize="13" fontWeight="600" fill={PINE.accent}>
            BLUE TRACK · D00 TO D11
          </text>
        </CardFrame>
      ),
    },
    {
      id: 'def-patch',
      w: 306,
      h: 146,
      theme: PINE,
      staticPos: { x: 0.28, y: 0.34, rot: -0.05 },
      render: () => (
        <CardFrame w={306} h={146} theme={PINE}>
          <rect x="22" y="20" width="124" height="22" rx="2" fill={PINE.ink} />
          <text x="84" y="35" textAnchor="middle" fontFamily={FONT_MONO} fontSize="12" fontWeight="600" fill={PINE.accent}>
            PATCH PROOF
          </text>
          <text x="22" y="74" fontFamily={FONT_UI} fontSize="21" fontWeight="700" fill={PINE.ink}>
            Prepared Bindings
          </text>
          <text x="22" y="99" fontFamily={FONT_MONO} fontSize="12" fill={PINE.ink} fillOpacity="0.8">
            Attack blocked · Traffic OK
          </text>
          <rect x="22" y="114" width="262" height="8" fill={PINE.tint} stroke={PINE.ink} strokeWidth="1" />
          <rect x="22" y="114" width="262" height="8" fill={PINE.ink} />
        </CardFrame>
      ),
    },
    {
      id: 'def-dial',
      w: 184,
      h: 184,
      r: 92,
      theme: PINE,
      staticPos: { x: 0.56, y: 0.54, rot: -0.05 },
      render: () => (
        <svg viewBox="0 0 184 184" width="100%" height="100%" aria-hidden="true">
          <circle cx="92" cy="92" r="86" fill={PINE.fill} stroke={PINE.ink} strokeWidth="3.5" />
          <circle cx="92" cy="92" r="68" fill="none" stroke={PINE.ink} strokeOpacity="0.25" strokeWidth="8" strokeDasharray="16 8" />
          <circle cx="92" cy="92" r="44" fill={PINE.ink} />
          <text x="92" y="88" textAnchor="middle" fontFamily={FONT_DISPLAY} fontSize="24" fill={PINE.accent}>
            24
          </text>
          <text x="92" y="108" textAnchor="middle" fontFamily={FONT_MONO} fontSize="12" fill={PINE.fill}>
            LABS
          </text>
        </svg>
      ),
    },
    {
      id: 'def-replay',
      w: 274,
      h: 118,
      theme: PINE,
      staticPos: { x: 0.28, y: 0.78, rot: 0.04 },
      render: () => (
        <CardFrame w={274} h={118} theme={PINE} solid>
          <text x="22" y="38" fontFamily={FONT_MONO} fontSize="12" fontWeight="600" fill={PINE.accent}>
            LIVE REPLAY MATRIX
          </text>
          <text x="22" y="68" fontFamily={FONT_DISPLAY} fontSize="24" fill={PINE.fill}>
            4 Code Tiers
          </text>
          <text x="22" y="92" fontFamily={FONT_MONO} fontSize="12" fill={PINE.fill} fillOpacity="0.85">
            Low · Med · High · Hardened
          </text>
        </CardFrame>
      ),
    },
    {
      id: 'def-mcp',
      w: 248,
      h: 100,
      theme: PINE,
      staticPos: { x: 0.72, y: 0.82, rot: -0.04 },
      render: () => (
        <CardFrame w={248} h={100} theme={PINE}>
          <text x="20" y="38" fontFamily={FONT_MONO} fontSize="12" fontWeight="700" fill={PINE.ink}>
            ISOLATED PHP · :8081
          </text>
          <text x="20" y="69" fontFamily={FONT_UI} fontSize="20" fontWeight="700" fill={PINE.ink}>
            14 Classic Labs
          </text>
        </CardFrame>
      ),
    },
  ];

  if (mode === 'attacker') return attackerCards;
  if (mode === 'defender') return defenderCards;
  return [...attackerCards, ...defenderCards];
}

export default function FallingPhysics({ mode = 'both' }) {
  const containerRef = useRef(null);
  const itemRefs = useRef(new Map());
  const [reducedMotion, setReducedMotion] = useState(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return false;
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  });

  const items = useMemo(() => buildRetroCards(mode), [mode]);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return undefined;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onChange = (e) => setReducedMotion(e.matches);
    mq.addEventListener?.('change', onChange);
    return () => mq.removeEventListener?.('change', onChange);
  }, []);

  useEffect(() => {
    const container = containerRef.current;
    if (!container || reducedMotion) return undefined;

    const { Engine, Bodies, Body, Composite, Mouse, MouseConstraint, Events } = Matter;
    let W = container.clientWidth || 640;
    let H = container.clientHeight || 720;
    const FLOOR = 28;

    const engine = Engine.create({ enableSleeping: true });
    engine.gravity.y = 1.2;
    engine.positionIterations = 10;
    engine.velocityIterations = 8;

    const ground = Bodies.rectangle(W / 2, H - FLOOR + 100, W * 4, 200, { isStatic: true, friction: 0.8 });
    const wallL = Bodies.rectangle(-60, H / 2 - 1400, 120, 3800 + H, { isStatic: true });
    const wallR = Bodies.rectangle(W + 60, H / 2 - 1400, 120, 3800 + H, { isStatic: true });
    Composite.add(engine.world, [ground, wallL, wallR]);

    const totalArea = items.reduce((sum, it) => sum + it.w * it.h, 0);
    const scale = Math.max(0.42, Math.min(Math.sqrt((0.46 * W * H) / Math.max(totalArea, 1)), 0.9));

    const parts = items.map((it) => {
      const w = it.w * scale;
      const h = it.h * scale;
      const el = itemRefs.current.get(it.id);
      if (el) {
        el.style.width = `${w}px`;
        el.style.height = `${h}px`;
        el.style.opacity = '0';
      }
      const body = it.r
        ? Bodies.circle(0, 0, it.r * scale, {
            restitution: 0.28,
            friction: 0.55,
            frictionAir: 0.008,
            density: 0.0014,
          })
        : Bodies.rectangle(0, 0, w, h, {
            chamfer: { radius: 8 * scale },
            restitution: 0.24,
            friction: 0.6,
            frictionAir: 0.008,
            density: 0.0014,
          });
      return { id: it.id, el, body, w, h };
    });

    const clampParts = () => {
      for (const p of parts) {
        const minX = p.w / 2 + 4;
        const maxX = Math.max(minX, W - p.w / 2 - 4);
        const maxY = Math.max(p.h / 2, H - FLOOR - p.h / 2);
        const nextX = Math.max(minX, Math.min(maxX, p.body.position.x));
        const nextY = p.body.position.y > maxY ? maxY : p.body.position.y;
        if (nextX !== p.body.position.x || nextY !== p.body.position.y) {
          Body.setPosition(p.body, { x: nextX, y: nextY });
          Body.setVelocity(p.body, { x: 0, y: 0 });
        }
      }
    };

    const slots = parts.map((_, idx) => (idx + 0.5) / parts.length);
    for (let i = slots.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1));
      [slots[i], slots[j]] = [slots[j], slots[i]];
    }

    const timeouts = parts.map((p, idx) =>
      window.setTimeout(() => {
        const margin = p.w / 2 + 12;
        const x = Math.max(margin, Math.min(W - margin, slots[idx] * W + (Math.random() - 0.5) * 32));
        Body.setPosition(p.body, { x, y: -p.h - 24 });
        Body.setAngle(p.body, (Math.random() - 0.5) * 0.35);
        Body.setAngularVelocity(p.body, (Math.random() - 0.5) * 0.018);
        Body.setVelocity(p.body, { x: (Math.random() - 0.5) * 1.4, y: 2.8 });
        Composite.add(engine.world, p.body);
        if (p.el) p.el.style.opacity = '1';
      }, 120 + idx * 140)
    );

    const mouse = Mouse.create(container);
    mouse.element.removeEventListener('mousewheel', mouse.mousewheel);
    mouse.element.removeEventListener('DOMMouseScroll', mouse.mousewheel);

    const mc = MouseConstraint.create(engine, {
      mouse,
      constraint: { stiffness: 0.2, damping: 0.12, render: { visible: false } },
    });
    Composite.add(engine.world, mc);

    Events.on(engine, 'afterUpdate', () => {
      for (const p of parts) {
        if (!p.el) continue;
        p.el.style.transform = `translate3d(${p.body.position.x - p.w / 2}px, ${p.body.position.y - p.h / 2}px, 0) rotate(${p.body.angle}rad)`;
      }
    });

    const handleResize = () => {
      if (!container) return;
      W = container.clientWidth || 640;
      H = container.clientHeight || 720;
      Body.setPosition(ground, { x: W / 2, y: H - FLOOR + 100 });
      Body.setPosition(wallL, { x: -60, y: H / 2 - 1400 });
      Body.setPosition(wallR, { x: W + 60, y: H / 2 - 1400 });
      clampParts();
    };

    let ro = null;
    if (typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(handleResize);
      ro.observe(container);
    }
    window.addEventListener('resize', handleResize);

    let animId = 0;
    let last = performance.now();
    const tick = (now) => {
      const dt = Math.min(now - last, 50);
      last = now;
      Engine.update(engine, dt);
      animId = window.requestAnimationFrame(tick);
    };
    animId = window.requestAnimationFrame(tick);

    return () => {
      window.removeEventListener('resize', handleResize);
      if (ro) ro.disconnect();
      window.cancelAnimationFrame(animId);
      timeouts.forEach((id) => window.clearTimeout(id));
      Mouse.clearSourceEvents(mouse);
      Events.off(engine, 'afterUpdate');
      Composite.clear(engine.world, false);
      Engine.clear(engine);
    };
  }, [items, reducedMotion]);

  return (
    <div
      ref={containerRef}
      className="relative w-full h-full overflow-hidden select-none bg-[#FFF3E6]"
      style={{
        backgroundImage: "url('/assets/art/bg-topographic-cream.jpg')",
        backgroundSize: 'cover',
        backgroundPosition: 'center',
      }}
    >
      {/* Subtle architectural drafting ticks */}
      <span className="cf-reg-tick text-[#004437]/45 absolute top-5 left-5 z-10" aria-hidden="true" />
      <span className="cf-reg-tick text-[#004437]/45 absolute top-5 right-5 z-10" aria-hidden="true" />
      <span className="cf-reg-tick text-[#004437]/45 absolute bottom-10 left-5 z-10" aria-hidden="true" />
      <span className="cf-reg-tick text-[#004437]/45 absolute bottom-10 right-5 z-10" aria-hidden="true" />

      {/* Declarative React JSX cards (no raw DOM injection) */}
      <div className="absolute inset-0 overflow-hidden">
        {items.map((it) => {
          const baseStyle = reducedMotion
            ? {
                width: `${Math.min(it.w * 0.62, 210)}px`,
                height: `${Math.min(it.h * 0.62, 130)}px`,
                left: `${it.staticPos.x * 100}%`,
                top: `${it.staticPos.y * 100}%`,
                transform: `translate(-50%, -50%) rotate(${it.staticPos.rot}rad)`,
                opacity: 1,
                filter: `drop-shadow(4px 4px 0 ${it.theme.shadow})`,
              }
            : {
                left: 0,
                top: 0,
                opacity: 0,
                willChange: 'transform',
                cursor: 'grab',
                touchAction: 'none',
                filter: `drop-shadow(4px 4px 0 ${it.theme.shadow})`,
              };

          return (
            <div
              key={it.id}
              ref={(el) => {
                if (el) itemRefs.current.set(it.id, el);
                else itemRefs.current.delete(it.id);
              }}
              className="absolute select-none"
              style={baseStyle}
            >
              {it.render()}
            </div>
          );
        })}
      </div>

      {/* Crisp pine-teal letterpress floor bar */}
      <div
        aria-hidden="true"
        className="absolute left-0 right-0 bottom-0 h-7 bg-[#004437] border-t-2 border-[#381932] flex items-center justify-between px-4"
      >
        <span className="cf-mono text-[12px] text-[#B7F2E0] tracking-[0.06em]">
          LOCAL SANDBOX PLAYGROUND
        </span>
        <span className="cf-mono text-[12px] text-[#FFF3E6]/85">
          {reducedMotion ? 'STATIC VIEW' : 'DRAG CARDS'}
        </span>
      </div>
    </div>
  );
}
