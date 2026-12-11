import React, { useEffect, useRef, useState } from 'react';
import { Sparkles, Sun, PartyPopper } from 'lucide-react';
import { soundEngine } from '../utils/soundEngine';

interface CountdownTabProps {
  celebrationActive: boolean;
  onToggleCelebration: (active: boolean) => void;
}

interface TimeRemaining {
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
  isMidnightReached: boolean;
}

interface RocketShell {
  x: number;
  y: number;
  vx: number;
  vy: number;
  targetY: number;
  color: string;
  trail: { x: number; y: number }[];
}

interface BurstSpark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  alpha: number;
  decay: number;
  size: number;
  color: string;
  gravity: number;
  drag: number;
  twinkle: boolean;
}

interface ConfettiPiece {
  x: number;
  y: number;
  vx: number;
  vy: number;
  w: number;
  h: number;
  rot: number;
  vRot: number;
  tilt: number;
  vTilt: number;
  color: string;
  alpha: number;
  life: number;
  ambient: boolean;
}

const TARGET_2027_MS = new Date(2027, 0, 1, 0, 0, 0).getTime();

const FIREWORK_PALETTES = [
  ['#FDE047', '#F59E0B', '#FFFBEB'],
  ['#FB7185', '#F43F5E', '#FFE4E6'],
  ['#38BDF8', '#60A5FA', '#E0F2FE'],
  ['#34D399', '#10B981', '#D1FAE5'],
  ['#C084FC', '#F472B6', '#FDE68A'],
];

const CANNON_CONFETTI_COLORS = [
  '#FDE047',
  '#FB7185',
  '#38BDF8',
  '#34D399',
  '#C084FC',
  '#FBBF24',
  '#F472B6',
  '#FFFBEB',
];

function getTimeRemaining(): TimeRemaining {
  const diff = TARGET_2027_MS - Date.now();
  if (diff <= 0) {
    return { days: 0, hours: 0, minutes: 0, seconds: 0, isMidnightReached: true };
  }
  const totalSeconds = Math.floor(diff / 1000);
  const days = Math.floor(totalSeconds / 86400);
  const hours = Math.floor((totalSeconds % 86400) / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  return { days, hours, minutes, seconds, isMidnightReached: false };
}

function padTwo(n: number): string {
  return String(n).padStart(2, '0');
}

export const CountdownTab: React.FC<CountdownTabProps> = ({
  celebrationActive,
  onToggleCelebration,
}) => {
  const [timeLeft, setTimeLeft] = useState<TimeRemaining>(getTimeRemaining);
  const [cannonRecoil, setCannonRecoil] = useState(false);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const leftCannonRef = useRef<HTMLButtonElement | null>(null);
  const rightCannonRef = useRef<HTMLButtonElement | null>(null);

  const rocketsRef = useRef<RocketShell[]>([]);
  const sparksRef = useRef<BurstSpark[]>([]);
  const confettiRef = useRef<ConfettiPiece[]>([]);
  const sizeRef = useRef<{ width: number; height: number }>({ width: 390, height: 844 });

  // Live 1-second countdown tick
  useEffect(() => {
    const update = () => {
      const next = getTimeRemaining();
      setTimeLeft(next);
      if (next.isMidnightReached && !celebrationActive) {
        onToggleCelebration(true);
      }
    };
    update();
    const timer = window.setInterval(update, 1000);
    return () => window.clearInterval(timer);
  }, [celebrationActive, onToggleCelebration]);

  const showFireworks = celebrationActive || timeLeft.isMidnightReached;

  const fireSideConfettiCannons = () => {
    const container = containerRef.current;
    if (!container) return;
    const containerRect = container.getBoundingClientRect();

    const getOrigin = (el: HTMLButtonElement | null, fallbackX: number, fallbackY: number) => {
      if (!el) return { x: fallbackX, y: fallbackY };
      const r = el.getBoundingClientRect();
      return {
        x: r.left - containerRect.left + r.width / 2,
        y: r.top - containerRect.top + r.height / 2,
      };
    };

    const leftOrigin = getOrigin(
      leftCannonRef.current,
      Math.max(26, containerRect.width * 0.08),
      containerRect.height * 0.48
    );
    const rightOrigin = getOrigin(
      rightCannonRef.current,
      Math.min(containerRect.width - 26, containerRect.width * 0.92),
      containerRect.height * 0.48
    );

    setCannonRecoil(true);
    window.setTimeout(() => setCannonRecoil(false), 220);

    // Fire 28 colorful confetti ribbons inward from EACH side cannon
    const emitFromSide = (origin: { x: number; y: number }, directionX: 1 | -1) => {
      for (let i = 0; i < 28; i++) {
        // Angle inward and slightly upward toward the timer center
        const angle =
          directionX === 1
            ? -Math.PI * 0.34 + (Math.random() - 0.5) * 0.62
            : -Math.PI * 0.66 + (Math.random() - 0.5) * 0.62;
        const speed = 190 + Math.random() * 270;

        confettiRef.current.push({
          x: origin.x + directionX * 8,
          y: origin.y - 4,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          w: 5 + Math.random() * 4.5,
          h: 8 + Math.random() * 6,
          rot: Math.random() * Math.PI * 2,
          vRot: (Math.random() - 0.5) * 9,
          tilt: Math.random() * Math.PI,
          vTilt: 5 + Math.random() * 6,
          color: CANNON_CONFETTI_COLORS[i % CANNON_CONFETTI_COLORS.length],
          alpha: 1,
          life: 2.6 + Math.random() * 1.4,
          ambient: false,
        });
      }
    };

    emitFromSide(leftOrigin, 1);
    emitFromSide(rightOrigin, -1);
  };

  const launchAerialRocket = (targetX?: number, targetY?: number) => {
    const { width, height } = sizeRef.current;
    const tx = targetX ?? width * (0.16 + Math.random() * 0.68);
    const ty = targetY ?? height * (0.12 + Math.random() * 0.28);
    const startX = tx + (Math.random() - 0.5) * 70;
    const startY = height - 64;
    const palette = FIREWORK_PALETTES[Math.floor(Math.random() * FIREWORK_PALETTES.length)];
    const travelTime = 0.55 + Math.random() * 0.25;

    rocketsRef.current.push({
      x: startX,
      y: startY,
      vx: (tx - startX) / travelTime,
      vy: (ty - startY) / travelTime,
      targetY: ty,
      color: palette[0],
      trail: [],
    });
  };

  const explodeAt = (x: number, y: number, primaryColor: string) => {
    soundEngine.playFireworkBurst();
    const palette =
      FIREWORK_PALETTES.find((p) => p[0] === primaryColor) ?? FIREWORK_PALETTES[0];

    const count = 48 + Math.floor(Math.random() * 22);
    for (let i = 0; i < count; i++) {
      const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.14;
      const speed = 70 + Math.random() * 190;
      sparksRef.current.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        alpha: 1,
        decay: 0.68 + Math.random() * 0.48,
        size: 1.8 + Math.random() * 2.2,
        color: palette[i % palette.length],
        gravity: 115,
        drag: 0.965,
        twinkle: Math.random() > 0.45,
      });
    }
  };

  // Grand Fireworks + Ground Sparkler Fountains + Side Confetti Cannons
  useEffect(() => {
    if (!showFireworks) {
      rocketsRef.current = [];
      sparksRef.current = [];
      confettiRef.current = [];
      return;
    }

    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const handleResize = () => {
      const rect = container.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      sizeRef.current = { width: rect.width, height: rect.height };
      canvas.width = Math.max(1, Math.floor(rect.width * dpr));
      canvas.height = Math.max(1, Math.floor(rect.height * dpr));
      canvas.style.width = `${rect.width}px`;
      canvas.style.height = `${rect.height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    handleResize();
    const observer = new ResizeObserver(handleResize);
    observer.observe(container);

    // Seed gentle ambient metallic gold confetti
    const ambientColors = ['#FDE047', '#F59E0B', '#FEF3C7', '#D97706', '#FFFFFF'];
    confettiRef.current = Array.from({ length: 34 }, () => ({
      x: Math.random() * sizeRef.current.width,
      y: Math.random() * sizeRef.current.height,
      vx: (Math.random() - 0.5) * 24,
      vy: 34 + Math.random() * 44,
      w: 5 + Math.random() * 3.5,
      h: 8 + Math.random() * 4.5,
      rot: Math.random() * Math.PI * 2,
      vRot: (Math.random() - 0.5) * 3.8,
      tilt: Math.random() * Math.PI,
      vTilt: 3 + Math.random() * 3.5,
      color: ambientColors[Math.floor(Math.random() * ambientColors.length)],
      alpha: 0.85,
      life: 999,
      ambient: true,
    }));

    // Opening aerial volley + inward side confetti cannon blast
    launchAerialRocket(sizeRef.current.width * 0.28, sizeRef.current.height * 0.22);
    const cannonInitTimer = window.setTimeout(() => {
      fireSideConfettiCannons();
      launchAerialRocket(sizeRef.current.width * 0.72, sizeRef.current.height * 0.18);
    }, 220);

    let rafId = 0;
    let lastTime = performance.now();
    let nextRocketTimer = 0.85;
    let nextCannonTimer = 3.2;

    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;

      const { width, height } = sizeRef.current;

      // Smooth twilight motion trail fade
      ctx.fillStyle = 'rgba(9, 13, 28, 0.24)';
      ctx.fillRect(0, 0, width, height);

      // 1. Auto-launch aerial fireworks ("Patake")
      nextRocketTimer -= dt;
      if (nextRocketTimer <= 0) {
        launchAerialRocket();
        nextRocketTimer = 0.78 + Math.random() * 0.85;
      }

      // 2. Periodic inward bursts from both left & right side confetti cannons
      nextCannonTimer -= dt;
      if (nextCannonTimer <= 0) {
        fireSideConfettiCannons();
        nextCannonTimer = 3.4 + Math.random() * 1.4;
      }

      // 3. Continuous upward golden ground sparkler fountains ("Phuljhadi")
      const fountainOrigins = [
        { x: Math.max(22, width * 0.08), angleBase: -Math.PI / 2 + 0.24 },
        { x: Math.min(width - 22, width * 0.92), angleBase: -Math.PI / 2 - 0.24 },
      ];
      const fountainY = height - 74;

      for (const origin of fountainOrigins) {
        for (let s = 0; s < 3; s++) {
          const spread = (Math.random() - 0.5) * 0.42;
          const angle = origin.angleBase + spread;
          const speed = 220 + Math.random() * 190;
          sparksRef.current.push({
            x: origin.x + (Math.random() - 0.5) * 6,
            y: fountainY,
            vx: Math.cos(angle) * speed,
            vy: Math.sin(angle) * speed,
            alpha: 1,
            decay: 1.35 + Math.random() * 0.65,
            size: 1.4 + Math.random() * 1.9,
            color: Math.random() > 0.35 ? '#FDE047' : Math.random() > 0.5 ? '#F59E0B' : '#FFFBEB',
            gravity: 340,
            drag: 0.985,
            twinkle: true,
          });
        }

        const glow = ctx.createRadialGradient(origin.x, fountainY, 2, origin.x, fountainY, 24);
        glow.addColorStop(0, 'rgba(255, 251, 235, 0.95)');
        glow.addColorStop(0.4, 'rgba(251, 191, 36, 0.52)');
        glow.addColorStop(1, 'rgba(245, 158, 11, 0)');
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(origin.x, fountainY, 24, 0, Math.PI * 2);
        ctx.fill();
      }

      // Rising rockets
      for (let i = rocketsRef.current.length - 1; i >= 0; i--) {
        const r = rocketsRef.current[i];
        r.trail.push({ x: r.x, y: r.y });
        if (r.trail.length > 8) r.trail.shift();

        r.x += r.vx * dt;
        r.y += r.vy * dt;

        for (let t = 0; t < r.trail.length; t++) {
          const pt = r.trail[t];
          const ratio = (t + 1) / r.trail.length;
          ctx.fillStyle = r.color;
          ctx.globalAlpha = ratio * 0.7;
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, 1.5 + ratio * 1.8, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.globalAlpha = 1;

        if (r.y <= r.targetY) {
          explodeAt(r.x, r.y, r.color);
          rocketsRef.current.splice(i, 1);
        }
      }

      // Burst + fountain sparks
      for (let i = sparksRef.current.length - 1; i >= 0; i--) {
        const p = sparksRef.current[i];
        p.vx *= p.drag;
        p.vy *= p.drag;
        p.vy += p.gravity * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.alpha -= p.decay * dt;

        if (p.alpha <= 0.02) {
          sparksRef.current.splice(i, 1);
          continue;
        }

        const flicker = p.twinkle ? 0.65 + Math.random() * 0.35 : 1;
        ctx.globalAlpha = Math.max(0, p.alpha * flicker);
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;

      // Ambient gold confetti + side-cannon colorful confetti bursts
      for (let i = confettiRef.current.length - 1; i >= 0; i--) {
        const c = confettiRef.current[i];
        if (c.ambient) {
          c.x += c.vx * dt + Math.sin(now * 0.002 + c.tilt) * 0.35;
          c.y += c.vy * dt;
          if (c.y > height + 16) {
            c.y = -12;
            c.x = Math.random() * width;
          }
          if (c.x < -12) c.x = width + 12;
          if (c.x > width + 12) c.x = -12;
        } else {
          c.vx *= 0.975;
          c.vy += 265 * dt;
          c.x += c.vx * dt + Math.sin(now * 0.005 + c.tilt) * 0.6;
          c.y += c.vy * dt;
          c.life -= dt;
          if (c.life < 0.7) {
            c.alpha = Math.max(0, c.life / 0.7);
          }
          if (c.life <= 0 || c.y > height + 24) {
            confettiRef.current.splice(i, 1);
            continue;
          }
        }

        c.rot += c.vRot * dt;
        c.tilt += c.vTilt * dt;

        ctx.save();
        ctx.translate(c.x, c.y);
        ctx.rotate(c.rot);
        ctx.scale(1, Math.cos(c.tilt));
        ctx.fillStyle = c.color;
        ctx.globalAlpha = c.alpha;
        ctx.fillRect(-c.w / 2, -c.h / 2, c.w, c.h);
        ctx.restore();
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);

    return () => {
      window.clearTimeout(cannonInitTimer);
      cancelAnimationFrame(rafId);
      observer.disconnect();
    };
  }, [showFireworks]);

  const handleCelebrationTap = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!showFireworks) return;
    if ((e.target as HTMLElement).closest('button')) return;
    const rect = e.currentTarget.getBoundingClientRect();
    launchAerialRocket(e.clientX - rect.left, Math.min(rect.height * 0.45, e.clientY - rect.top));
  };

  const tiles = [
    { label: 'DAYS', value: String(timeLeft.days) },
    { label: 'HRS', value: padTwo(timeLeft.hours) },
    { label: 'MIN', value: padTwo(timeLeft.minutes) },
    { label: 'SEC', value: padTwo(timeLeft.seconds) },
  ];

  return (
    <div
      ref={containerRef}
      onPointerDown={handleCelebrationTap}
      className={`relative flex h-full w-full flex-col items-center justify-center overflow-hidden px-3 pb-24 pt-16 sm:px-6 transition-colors duration-700 ${
        showFireworks
          ? 'bg-gradient-to-b from-[#070B19] via-[#0F172A] to-[#1A162D] cursor-pointer'
          : 'bg-transparent'
      }`}
    >
      {/* Full-bleed Fireworks, Sparkler Fountains & Side Cannon Confetti Canvas */}
      {showFireworks && (
        <canvas
          ref={canvasRef}
          className="pointer-events-none absolute inset-0 h-full w-full"
          aria-hidden="true"
        />
      )}

      {/* Centered Countdown Content */}
      <div className="relative z-10 flex w-full max-w-3xl flex-col items-center text-center">
        <p
          className={`text-[11px] font-medium tracking-[0.18em] transition-colors duration-500 ${
            showFireworks ? 'text-amber-200' : 'text-[#9A6B16]'
          }`}
        >
          {timeLeft.isMidnightReached
            ? 'MIDNIGHT CELEBRATION'
            : showFireworks
              ? 'CELEBRATION PREVIEW'
              : 'JANUARY 1, 2027 · 00:00:00'}
        </p>

        <h1
          className={`font-editorial mt-1.5 text-[34px] font-medium tracking-tight sm:text-[48px] leading-[1.1] transition-colors duration-500 ${
            showFireworks ? 'text-white' : 'text-[#1A1D24]'
          }`}
          style={{ textWrap: 'balance' }}
        >
          {timeLeft.isMidnightReached
            ? 'Happy New Year 2027'
            : 'Counting Down to 2027'}
        </h1>

        {!showFireworks && (
          <p className="mt-2 max-w-md text-[13px] font-normal leading-relaxed text-[#525B6B] sm:text-[14px]">
            Local countdown to New Year 2027. At midnight, confetti cannons, aerial fireworks, and
            golden sparkler fountains light up the sky.
          </p>
        )}

        {/* Symmetric Left & Right Confetti Cannons flanking the 4 Frosted Timer Tiles */}
        <div className="mt-6 flex w-full items-center justify-center gap-2 sm:gap-4">
          {/* Left Confetti Cannon Icon */}
          <button
            ref={leftCannonRef}
            type="button"
            onClick={() => {
              if (showFireworks) {
                fireSideConfettiCannons();
                soundEngine.playBubblePop();
              } else {
                onToggleCelebration(true);
              }
            }}
            aria-label="Fire left confetti cannon"
            title="Fire confetti cannons"
            className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl transition-all duration-200 active:scale-90 sm:h-14 sm:w-14 ${
              showFireworks
                ? 'glass-dark text-amber-200 hover:text-amber-100'
                : 'glass-surface text-[#9A6B16] hover:bg-white/90'
            } ${cannonRecoil ? '-translate-x-1 translate-y-1 scale-95' : ''}`}
          >
            <PartyPopper className="h-5 w-5 sm:h-6 sm:w-6 stroke-[1.7]" />
          </button>

          {/* Four Spacious Horizontal Frosted Glass Tiles */}
          <div className="grid flex-1 max-w-xl grid-cols-4 gap-2 sm:gap-3.5">
            {tiles.map((tile) => (
              <div
                key={tile.label}
                className={`flex flex-col items-center justify-center rounded-[20px] px-1.5 py-4 sm:rounded-[26px] sm:py-6 transition-all duration-500 ${
                  showFireworks ? 'glass-dark' : 'glass-surface-strong'
                }`}
              >
                <span
                  className={`text-[26px] font-medium leading-none tracking-tight tabular-nums sm:text-[46px] transition-colors duration-500 ${
                    showFireworks ? 'text-white' : 'text-[#1A1D24]'
                  }`}
                >
                  {tile.value}
                </span>
                <span
                  className={`mt-1.5 text-[9.5px] font-medium tracking-[0.16em] sm:text-[11px] ${
                    showFireworks ? 'text-amber-200' : 'text-[#9A6B16]'
                  }`}
                >
                  {tile.label}
                </span>
              </div>
            ))}
          </div>

          {/* Right Confetti Cannon Icon (mirrored inward) */}
          <button
            ref={rightCannonRef}
            type="button"
            onClick={() => {
              if (showFireworks) {
                fireSideConfettiCannons();
                soundEngine.playBubblePop();
              } else {
                onToggleCelebration(true);
              }
            }}
            aria-label="Fire right confetti cannon"
            title="Fire confetti cannons"
            className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl transition-all duration-200 active:scale-90 sm:h-14 sm:w-14 ${
              showFireworks
                ? 'glass-dark text-amber-200 hover:text-amber-100'
                : 'glass-surface text-[#9A6B16] hover:bg-white/90'
            } ${cannonRecoil ? 'translate-x-1 translate-y-1 scale-95' : ''}`}
          >
            <PartyPopper className="h-5 w-5 -scale-x-100 sm:h-6 sm:w-6 stroke-[1.7]" />
          </button>
        </div>

        {/* Graceful Glowing Celebratory New Year Wish Card */}
        {showFireworks && (
          <div className="mt-5 w-full max-w-lg rounded-[24px] border border-amber-200/35 bg-white/10 px-5 py-4 text-center shadow-[0_0_38px_-10px_rgba(253,224,130,0.45)] backdrop-blur-xl transition-all duration-500">
            <p className="font-editorial text-[20px] font-medium leading-snug tracking-[0.01em] text-[#FFFBEB] sm:text-[23px]">
              Happy New Year 2027! ✨ May this year bring endless joy, peace, and fulfilled wishes
              to everyone around the world.
            </p>
          </div>
        )}

        {/* Soft Frosted Pastel-Champagne Action Buttons */}
        <div className="mt-6 flex flex-wrap items-center justify-center gap-2.5">
          <button
            type="button"
            onClick={() => onToggleCelebration(!celebrationActive)}
            className={`flex h-11 items-center justify-center gap-2 rounded-full px-6 text-[13.5px] font-medium tracking-[0.015em] transition active:scale-[0.98] whitespace-nowrap ${
              showFireworks
                ? 'bg-white/15 text-white border border-white/25 backdrop-blur-xl hover:bg-white/22'
                : 'btn-champagne'
            }`}
          >
            {showFireworks ? (
              <>
                <Sun className="h-4 w-4 text-amber-200" />
                <span>Back to Pearl Sky</span>
              </>
            ) : (
              <>
                <Sparkles className="h-4 w-4 text-[#9A6B16]" />
                <span>Preview Fireworks 🎆</span>
              </>
            )}
          </button>

          {showFireworks && (
            <button
              type="button"
              onClick={() => {
                fireSideConfettiCannons();
                launchAerialRocket(sizeRef.current.width * 0.25, sizeRef.current.height * 0.2);
                launchAerialRocket(sizeRef.current.width * 0.5, sizeRef.current.height * 0.15);
                launchAerialRocket(sizeRef.current.width * 0.75, sizeRef.current.height * 0.22);
              }}
              className="btn-champagne flex h-11 items-center justify-center gap-2 rounded-full px-5 text-[13px] font-medium tracking-[0.015em] active:scale-[0.98] transition whitespace-nowrap"
            >
              <PartyPopper className="h-4 w-4 text-[#9A6B16]" />
              <span>Fire Cannons &amp; Volley</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
