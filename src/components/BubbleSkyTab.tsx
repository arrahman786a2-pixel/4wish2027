import React, { useEffect, useRef } from 'react';
import type { BubbleCategory, BubbleItem } from '../types';
import { MAX_ACTIVE_SKY_BUBBLES } from '../firebase';
import { soundEngine } from '../utils/soundEngine';
import { LaunchDock } from './LaunchDock';

interface BubbleSkyTabProps {
  bubbles: BubbleItem[];
  playerId: string;
  displayName: string;
  onDisplayNameChange: (name: string) => void;
  category: BubbleCategory;
  onCategoryChange: (cat: BubbleCategory) => void;
  hasActiveRound: boolean;
  savedCount: number;
  flyingCount: number;
  isRoundFinished: boolean;
  totalMyBubbles: number;
  shieldUsedInRound: boolean;
  isVerifyingShield: boolean;
  canUnlockShield: boolean;
  whatsappShareUrl: string;
  onShareForShield: (e?: React.MouseEvent<HTMLElement>) => void;
  isLaunching: boolean;
  launchProgress: number;
  onLaunch: (messages: string[], category: BubbleCategory, senderName: string) => void;
  onResetRound: () => void;
  onPopOtherBubble: (bubble: BubbleItem, brokeShield?: boolean) => void;
  onHitOtherShieldedBubble: (bubble: BubbleItem, nextHits: number) => void;
  onTapOwnBubble: (bubble: BubbleItem) => void;
  onBubbleEscapedTop: (bubble: BubbleItem) => void;
  externalPopSignal: { id: string; nonce: number; brokeShield?: boolean } | null;
  externalShieldHitSignal: { id: string; hits: number; nonce: number } | null;
  dockExpanded: boolean;
  onToggleDock: () => void;
}

interface PhysicsBubble {
  id: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  /** Natural ±8% variance multiplier (0.92..1.08) so staggered bubbles drift organically */
  speedVariance: number;
  radius: number;
  swayPhase: number;
  wobbleStart: number;
  impactPulseStart: number;
  spawnScale: number;
  localShieldHits: number;
}

interface SplashDroplet {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  alpha: number;
  color: string;
}

interface PopRing {
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  alpha: number;
  color: string;
}

interface FloatingMicroTag {
  x: number;
  y: number;
  vy: number;
  text: string;
  alpha: number;
  color: string;
}

interface AmbientMote {
  x: number;
  y: number;
  radius: number;
  vy: number;
  phase: number;
  alpha: number;
  tint: string;
}

function wrapTextLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number
): string[] {
  const words = text.trim().split(/\s+/);
  const lines: string[] = [];
  let currentLine = '';

  for (const word of words) {
    const testLine = currentLine ? `${currentLine} ${word}` : word;
    if (ctx.measureText(testLine).width <= maxWidth) {
      currentLine = testLine;
    } else {
      if (currentLine) {
        lines.push(currentLine);
        if (lines.length === maxLines - 1) {
          currentLine = word;
          break;
        }
      }
      currentLine = word;
    }
  }
  if (currentLine && lines.length < maxLines) {
    lines.push(currentLine);
  }

  return lines.map((line) => {
    let trimmed = line;
    while (trimmed.length > 3 && ctx.measureText(trimmed).width > maxWidth) {
      trimmed = trimmed.slice(0, -2) + '…';
    }
    return trimmed;
  });
}

export const BubbleSkyTab: React.FC<BubbleSkyTabProps> = ({
  bubbles,
  playerId,
  displayName,
  onDisplayNameChange,
  category,
  onCategoryChange,
  hasActiveRound,
  savedCount,
  flyingCount,
  isRoundFinished,
  totalMyBubbles,
  shieldUsedInRound,
  isVerifyingShield,
  canUnlockShield,
  whatsappShareUrl,
  onShareForShield,
  isLaunching,
  launchProgress,
  onLaunch,
  onResetRound,
  onPopOtherBubble,
  onHitOtherShieldedBubble,
  onTapOwnBubble,
  onBubbleEscapedTop,
  externalPopSignal,
  externalShieldHitSignal,
  dockExpanded,
  onToggleDock,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const bubblesRef = useRef<BubbleItem[]>(bubbles);
  const physicsMapRef = useRef<Map<string, PhysicsBubble>>(new Map());
  const escapedIdsRef = useRef<Set<string>>(new Set());
  const locallyPoppedIdsRef = useRef<Set<string>>(new Set());
  const dropletsRef = useRef<SplashDroplet[]>([]);
  const ringsRef = useRef<PopRing[]>([]);
  const microTagsRef = useRef<FloatingMicroTag[]>([]);
  const motesRef = useRef<AmbientMote[]>([]);
  const sizeRef = useRef<{ width: number; height: number }>({ width: 390, height: 844 });
  const initialMountRef = useRef(true);

  const onPopRef = useRef(onPopOtherBubble);
  const onHitShieldRef = useRef(onHitOtherShieldedBubble);
  const onTapOwnRef = useRef(onTapOwnBubble);
  const onEscapedTopRef = useRef(onBubbleEscapedTop);

  onPopRef.current = onPopOtherBubble;
  onHitShieldRef.current = onHitOtherShieldedBubble;
  onTapOwnRef.current = onTapOwnBubble;
  onEscapedTopRef.current = onBubbleEscapedTop;

  const spawnSplash = (
    x: number,
    y: number,
    radius: number,
    cat: BubbleCategory,
    shatteredShield = false
  ) => {
    const palette =
      cat === 'newyear'
        ? ['#F59E0B', '#FCD34D', '#FFFFFF', '#D97706']
        : ['#38BDF8', '#93C5FD', '#FFFFFF', '#94A3B8'];

    ringsRef.current.push({
      x,
      y,
      radius: radius * 0.72,
      maxRadius: radius * 1.65,
      alpha: 0.78,
      color: shatteredShield ? '#D9A034' : cat === 'newyear' ? '#F59E0B' : '#38BDF8',
    });

    const count = shatteredShield ? 22 : 16;
    for (let i = 0; i < count; i++) {
      const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.4;
      const speed = (shatteredShield ? 95 : 75) + Math.random() * 145;
      const isGoldShard = shatteredShield && i % 2 === 0;
      dropletsRef.current.push({
        x: x + Math.cos(angle) * (radius * 0.35),
        y: y + Math.sin(angle) * (radius * 0.35),
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 30,
        radius: isGoldShard ? 2.4 + Math.random() * 2.8 : 2 + Math.random() * 3.2,
        alpha: 0.95,
        color: isGoldShard ? '#F5C451' : palette[i % palette.length],
      });
    }
  };

  const spawnShieldClinkEffect = (x: number, y: number, radius: number, hits: number) => {
    // Expanding subtle golden impact ring
    ringsRef.current.push({
      x,
      y,
      radius: radius + 4,
      maxRadius: radius + 22,
      alpha: 0.68,
      color: '#D9A034',
    });

    // Small golden glass sparks flying off the shield rim
    const sparkCount = 7;
    for (let i = 0; i < sparkCount; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 55 + Math.random() * 85;
      dropletsRef.current.push({
        x: x + Math.cos(angle) * (radius + 3),
        y: y + Math.sin(angle) * (radius + 3),
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 18,
        radius: 1.6 + Math.random() * 1.8,
        alpha: 0.92,
        color: i % 2 === 0 ? '#FDE047' : '#D9A034',
      });
    }

    // Floating micro-indicator right above the bubble
    microTagsRef.current.push({
      x,
      y: y - radius - 10,
      vy: -34,
      text: hits === 3 ? '3/4 · 1 left!' : `${hits}/4`,
      alpha: 1,
      color: hits === 3 ? '#B45309' : '#854D0E',
    });
  };

  // Sync React bubbles list into persistent physics state (only currently flying bubbles)
  useEffect(() => {
    bubblesRef.current = bubbles;
    const map = physicsMapRef.current;
    const escapedIds = escapedIdsRef.current;
    const { width, height } = sizeRef.current;

    // Prune escaped/popped IDs for bubbles that have been removed/reset from state
    const allKnownIds = new Set(bubbles.map((b) => b.id));
    for (const id of Array.from(escapedIds)) {
      if (!allKnownIds.has(id)) {
        escapedIds.delete(id);
      }
    }
    for (const id of Array.from(locallyPoppedIdsRef.current)) {
      if (!allKnownIds.has(id)) {
        locallyPoppedIdsRef.current.delete(id);
      }
    }

    const activeIds = new Set<string>();
    const activeBubbles = bubbles
      .filter(
        (b) =>
          (b.status === 'floating' || b.status === 'shielded') &&
          b.active !== false &&
          !b.saved &&
          !escapedIds.has(b.id) &&
          !locallyPoppedIdsRef.current.has(b.id)
      )
      .slice(0, MAX_ACTIVE_SKY_BUBBLES);

    const nowMs = Date.now();
    activeBubbles.forEach((b) => {
      activeIds.add(b.id);
      const existing = map.get(b.id);
      if (existing) {
        existing.localShieldHits = Math.max(existing.localShieldHits, b.shieldHits ?? 0);
      } else {
        const clampedDiameter = Math.max(56, Math.min(74, b.diameter));
        const radius = clampedDiameter / 2;
        const margin = radius + 12;
        const x = Math.max(margin, Math.min(width - margin, b.xRatio * width));

        // Deterministic ±8% speed variance synced across clients (~28–32s flight)
        const speedVariance =
          typeof b.speedVariance === 'number'
            ? Math.max(0.92, Math.min(1.08, b.speedVariance))
            : 1;
        const travelDistance = Math.max(320, height - 96) + clampedDiameter;
        const calibratedSpeed = (travelDistance / 30) * speedVariance;

        // Timestamp-based mid-air height sync: clamp minor clock skew with Math.max(0, ...)
        const launchTimestamp = b.launchedAt || b.createdAt || nowMs;
        const elapsedSeconds = Math.max(0, (nowMs - launchTimestamp) / 1000);
        const spawnY = height - 96 + radius;
        const currentY = spawnY - calibratedSpeed * elapsedSeconds;

        // If the bubble already finished its 30-second flight, do NOT render it — mark saved!
        if (elapsedSeconds >= 30 || currentY + radius < 0) {
          if (!escapedIds.has(b.id)) {
            escapedIds.add(b.id);
            onEscapedTopRef.current(b);
          }
          return;
        }

        map.set(b.id, {
          id: b.id,
          x,
          y: currentY,
          vx: 0,
          vy: -calibratedSpeed,
          speedVariance,
          radius,
          swayPhase: b.swayPhase,
          wobbleStart: 0,
          impactPulseStart: 0,
          // Late-joined mid-air bubbles appear immediately at full size; fresh launches pop in
          spawnScale: elapsedSeconds > 0.6 ? 1 : 0.25,
          localShieldHits: b.shieldHits ?? 0,
        });
      }
    });

    for (const id of Array.from(map.keys())) {
      if (!activeIds.has(id)) {
        map.delete(id);
      }
    }

    if (activeBubbles.length > 0) {
      initialMountRef.current = false;
    }
  }, [bubbles, playerId]);

  // Trigger splash burst when a simulated global player pops a bubble
  useEffect(() => {
    if (!externalPopSignal) return;
    const phys = physicsMapRef.current.get(externalPopSignal.id);
    const item = bubblesRef.current.find((b) => b.id === externalPopSignal.id);
    if (phys) {
      spawnSplash(
        phys.x,
        phys.y,
        phys.radius,
        item?.category ?? 'wish',
        Boolean(externalPopSignal.brokeShield)
      );
      physicsMapRef.current.delete(externalPopSignal.id);
    }
  }, [externalPopSignal]);

  // Trigger clink/shake visual when a simulated global player hits a shielded bubble
  useEffect(() => {
    if (!externalShieldHitSignal) return;
    const phys = physicsMapRef.current.get(externalShieldHitSignal.id);
    if (phys) {
      phys.localShieldHits = Math.max(phys.localShieldHits, externalShieldHitSignal.hits);
      phys.wobbleStart = performance.now();
      phys.impactPulseStart = performance.now();
      spawnShieldClinkEffect(phys.x, phys.y, phys.radius, externalShieldHitSignal.hits);
    }
  }, [externalShieldHitSignal]);

  // 60fps Canvas animation loop & responsive DPR resize
  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const handleResize = () => {
      const rect = container.getBoundingClientRect();
      // Preserve last valid canvas dimensions when tab is hidden
      if (rect.width < 10 || rect.height < 10) return;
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

    // Seed ultra-delicate ambient light motes in the background sky
    const moteTints = [
      'rgba(255, 255, 255, 0.72)',
      'rgba(245, 215, 130, 0.25)',
      'rgba(186, 224, 250, 0.28)',
    ];
    motesRef.current = Array.from({ length: 16 }, (_, idx) => ({
      x: Math.random() * sizeRef.current.width,
      y: Math.random() * sizeRef.current.height,
      radius: 1.2 + Math.random() * 2.0,
      vy: -(5 + Math.random() * 8),
      phase: Math.random() * Math.PI * 2,
      alpha: 0.16 + Math.random() * 0.2,
      tint: moteTints[idx % moteTints.length],
    }));

    let rafId = 0;
    let lastTime = performance.now();

    const drawBubble = (b: BubbleItem, phys: PhysicsBubble, now: number) => {
      const isOwn = b.ownerId === playerId;
      const isShielded = b.status === 'shielded';
      const isNewYear = b.category === 'newyear';
      const shieldHits = Math.min(3, Math.max(b.shieldHits ?? 0, phys.localShieldHits));

      // Horizontal wobble on own-bubble tap OR shield hit shake
      let wobbleOffsetX = 0;
      if (phys.wobbleStart > 0) {
        const elapsed = now - phys.wobbleStart;
        if (elapsed < 420) {
          wobbleOffsetX = Math.sin(elapsed * 0.055) * Math.exp(-elapsed * 0.007) * 7.5;
        } else {
          phys.wobbleStart = 0;
        }
      }

      // Quick elastic impact pulse when a shield absorbs a tap
      let impactScale = 1;
      if (phys.impactPulseStart > 0) {
        const elapsed = now - phys.impactPulseStart;
        if (elapsed < 220) {
          impactScale = 1 + Math.sin((elapsed / 220) * Math.PI) * 0.09;
        } else {
          phys.impactPulseStart = 0;
        }
      }

      const cx = phys.x + wobbleOffsetX;
      const cy = phys.y;
      const r = phys.radius * phys.spawnScale * impactScale;
      if (r < 4) return;

      ctx.save();

      // 1. Progressive Golden Shield Halo (4-segment durability that cracks & weakens on hits 1..3)
      if (isShielded) {
        const remaining = Math.max(1, 4 - shieldHits); // 4, 3, 2, 1
        const integrity = remaining / 4; // 1.0, 0.75, 0.5, 0.25
        const flicker =
          shieldHits === 3 ? 0.62 + Math.sin(now * 0.025) * 0.38 : 1;
        const pulse = 1 + Math.sin(now * 0.0042) * 0.032;
        const haloRadius = (r + 5.5) * pulse;

        // Soft glowing aura fades slightly with each hit
        const haloGrad = ctx.createRadialGradient(cx, cy, r * 0.85, cx, cy, haloRadius + 5);
        haloGrad.addColorStop(0, `rgba(253, 224, 130, ${(0.30 * integrity * flicker).toFixed(3)})`);
        haloGrad.addColorStop(0.68, `rgba(245, 195, 85, ${(0.16 * integrity * flicker).toFixed(3)})`);
        haloGrad.addColorStop(1, 'rgba(245, 195, 85, 0)');
        ctx.fillStyle = haloGrad;
        ctx.beginPath();
        ctx.arc(cx, cy, haloRadius + 5, 0, Math.PI * 2);
        ctx.fill();

        // Draw 4 golden shield arc quadrants: intact quadrants glow crisp gold; broken ones vanish with crack notches!
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(now * 0.0007);

        const segSpan = (Math.PI * 2) / 4;
        const gap = shieldHits === 0 ? 0.14 : 0.24 + shieldHits * 0.05;

        for (let seg = 0; seg < 4; seg++) {
          const isBroken = seg < shieldHits;
          const startA = seg * segSpan + gap / 2;
          const endA = (seg + 1) * segSpan - gap / 2;

          if (!isBroken) {
            ctx.strokeStyle =
              shieldHits === 3
                ? `rgba(217, 119, 6, ${(0.85 * flicker).toFixed(2)})`
                : `rgba(217, 160, 52, ${(0.78 * (0.45 + 0.55 * integrity)).toFixed(2)})`;
            ctx.lineWidth = shieldHits === 3 ? 1.7 : 1.55;
            ctx.setLineDash(shieldHits >= 2 ? [4, 3] : []);
            ctx.beginPath();
            ctx.arc(0, 0, haloRadius, startA, endA);
            ctx.stroke();
          } else {
            // Subtle fractured hairline crack ticks where a shield segment took damage
            const midA = seg * segSpan + segSpan * 0.5;
            ctx.setLineDash([]);
            ctx.strokeStyle = 'rgba(180, 120, 28, 0.55)';
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.moveTo(Math.cos(midA) * (r + 1.5), Math.sin(midA) * (r + 1.5));
            ctx.lineTo(Math.cos(midA + 0.08) * (haloRadius + 1.5), Math.sin(midA + 0.08) * (haloRadius + 1.5));
            ctx.lineTo(Math.cos(midA - 0.06) * (haloRadius + 4), Math.sin(midA - 0.06) * (haloRadius + 4));
            ctx.stroke();
          }
        }
        ctx.restore();
      }

      // 2. Whisper-soft diffused drop shadow on pearl sky
      ctx.shadowColor = isNewYear
        ? 'rgba(217, 165, 65, 0.09)'
        : 'rgba(100, 140, 185, 0.08)';
      ctx.shadowBlur = 10;
      ctx.shadowOffsetY = 3;

      // 3. Airy, clear watercolor soap-bubble translucent fill
      const bodyGrad = ctx.createRadialGradient(
        cx - r * 0.32,
        cy - r * 0.34,
        r * 0.06,
        cx,
        cy,
        r
      );
      if (isNewYear) {
        bodyGrad.addColorStop(0, 'rgba(255, 255, 255, 0.66)');
        bodyGrad.addColorStop(0.54, 'rgba(255, 251, 238, 0.34)');
        bodyGrad.addColorStop(0.84, 'rgba(254, 236, 179, 0.24)');
        bodyGrad.addColorStop(1, 'rgba(248, 212, 128, 0.32)');
      } else {
        bodyGrad.addColorStop(0, 'rgba(255, 255, 255, 0.66)');
        bodyGrad.addColorStop(0.54, 'rgba(244, 250, 255, 0.32)');
        bodyGrad.addColorStop(0.84, 'rgba(202, 234, 254, 0.24)');
        bodyGrad.addColorStop(1, 'rgba(176, 216, 245, 0.30)');
      }

      ctx.fillStyle = bodyGrad;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fill();

      ctx.shadowColor = 'transparent';
      ctx.shadowBlur = 0;
      ctx.shadowOffsetY = 0;

      // 4. Delicate luminous iridescent soap-film rim
      const iridGrad = ctx.createLinearGradient(cx - r, cy - r, cx + r, cy + r);
      if (isNewYear) {
        iridGrad.addColorStop(0, 'rgba(255, 255, 255, 0.96)');
        iridGrad.addColorStop(0.38, 'rgba(246, 200, 102, 0.62)');
        iridGrad.addColorStop(0.72, 'rgba(252, 224, 158, 0.44)');
        iridGrad.addColorStop(1, 'rgba(224, 172, 72, 0.68)');
      } else {
        iridGrad.addColorStop(0, 'rgba(255, 255, 255, 0.96)');
        iridGrad.addColorStop(0.38, 'rgba(125, 206, 250, 0.58)');
        iridGrad.addColorStop(0.72, 'rgba(196, 212, 252, 0.44)');
        iridGrad.addColorStop(1, 'rgba(164, 198, 228, 0.64)');
      }

      ctx.strokeStyle = iridGrad;
      ctx.lineWidth = isOwn ? 1.5 : 1.15;
      ctx.beginPath();
      ctx.arc(cx, cy, r - 0.6, 0, Math.PI * 2);
      ctx.stroke();

      // 5. Crisp delicate glass highlight (top-left) + micro bounce (bottom-right)
      ctx.save();
      ctx.translate(cx - r * 0.34, cy - r * 0.37);
      ctx.rotate(-Math.PI / 4);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
      ctx.beginPath();
      ctx.ellipse(0, 0, r * 0.22, r * 0.095, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      ctx.fillStyle = 'rgba(255, 255, 255, 0.62)';
      ctx.beginPath();
      ctx.arc(cx + r * 0.36, cy + r * 0.36, r * 0.07, 0, Math.PI * 2);
      ctx.fill();

      // 6. Refined medium-weight centered typography sized for 56px–74px bubbles
      const maxTextWidth = r * 1.54;
      const fontSize = r >= 34 ? 9.3 : 8.5;
      ctx.font = `500 ${fontSize}px "Outfit", -apple-system, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#1A1D24';

      const lines = wrapTextLines(ctx, b.message, maxTextWidth, 2);
      const lineHeight = fontSize + 1.8;
      const textStartY = lines.length === 2 ? cy - 6 : cy - 3;

      lines.forEach((line, i) => {
        ctx.fillText(line, cx, textStartY + i * lineHeight);
      });

      // Sender name, Own Lock, or Shield durability indicator
      ctx.font = `400 7.8px "Outfit", -apple-system, sans-serif`;
      ctx.fillStyle = isShielded ? '#9A6B16' : isOwn ? '#1A1D24' : '#525B6B';
      const senderLabel = isOwn
        ? isShielded
          ? shieldHits > 0
            ? `🛡️ You ${4 - shieldHits}/4`
            : '🛡️ You'
          : '🔒 You'
        : isShielded
          ? shieldHits > 0
            ? `🛡️ ${b.senderName.slice(0, 6)} ${shieldHits}/4`
            : `🛡️ ${b.senderName.slice(0, 8)}`
          : b.senderName.slice(0, 9);
      const senderY = lines.length === 2 ? cy + 13.5 : cy + 10.5;
      ctx.fillText(senderLabel, cx, senderY);

      ctx.restore();
    };

    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;

      const { width, height } = sizeRef.current;
      ctx.clearRect(0, 0, width, height);

      // Draw subtle ambient background light motes so empty sky feels calm & luminous
      for (const m of motesRef.current) {
        m.y += m.vy * dt;
        m.x += Math.sin(now * 0.0008 + m.phase) * 5 * dt;
        if (m.y < -10) {
          m.y = height + 10;
          m.x = Math.random() * width;
        }
        const shimmer = 0.65 + Math.sin(now * 0.0018 + m.phase) * 0.35;
        ctx.save();
        ctx.globalAlpha = m.alpha * shimmer;
        ctx.fillStyle = m.tint;
        ctx.beginPath();
        ctx.arc(m.x, m.y, m.radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      const escapedIds = escapedIdsRef.current;
      const activeBubbles = bubblesRef.current
        .filter(
          (b) =>
            (b.status === 'floating' || b.status === 'shielded') &&
            b.active !== false &&
            !b.saved &&
            !escapedIds.has(b.id) &&
            !locallyPoppedIdsRef.current.has(b.id)
        )
        .slice(0, MAX_ACTIVE_SKY_BUBBLES);
      const map = physicsMapRef.current;

      const physList: { item: BubbleItem; phys: PhysicsBubble }[] = [];
      for (const item of activeBubbles) {
        const phys = map.get(item.id);
        if (!phys) continue;

        if (phys.spawnScale < 1) {
          phys.spawnScale = Math.min(1, phys.spawnScale + dt * 4.5);
        }

        const swayVx = Math.cos(now * 0.0014 + phys.swayPhase) * 14;
        phys.x += (phys.vx + swayVx) * dt;

        // Frame-rate independent one-way upward flight calibrated to ~30s (~28–32s with ±8% variance)
        const bubbleDiameter = phys.radius * 2;
        const travelDistance = Math.max(320, height - 96) + bubbleDiameter;
        const speed = (travelDistance / 30) * phys.speedVariance;
        phys.vy = -speed;
        phys.y -= speed * dt;
        phys.vx *= Math.pow(0.92, dt * 60);

        const pad = phys.radius + 8;
        if (phys.x < pad) {
          phys.x = pad;
          phys.vx = Math.abs(phys.vx) * 0.5 + 8;
        } else if (phys.x > width - pad) {
          phys.x = width - pad;
          phys.vx = -Math.abs(phys.vx) * 0.5 - 8;
        }

        // One-way flight: once bubble passes completely past the top edge (y + radius < 0),
        // mark it as saved/inactive, remove from canvas, and never respawn or wrap it!
        if (phys.y + phys.radius < 0) {
          if (!escapedIds.has(item.id)) {
            escapedIds.add(item.id);
            map.delete(item.id);
            onEscapedTopRef.current(item);
          }
          continue;
        }

        physList.push({ item, phys });
      }

      // Gentle horizontal-priority pairwise separation (never stalls upward flight)
      for (let i = 0; i < physList.length; i++) {
        for (let j = i + 1; j < physList.length; j++) {
          const a = physList[i].phys;
          const b = physList[j].phys;
          const dx = b.x - a.x;
          const dy = b.y - a.y;
          const distSq = dx * dx + dy * dy;
          const minDist = a.radius + b.radius + 8;
          if (distSq > 0.01 && distSq < minDist * minDist) {
            const dist = Math.sqrt(distSq);
            const push = ((minDist - dist) / minDist) * 18 * dt;
            const nx = dx / dist;
            a.x -= nx * push * 14;
            b.x += nx * push * 14;
          }
        }
      }

      physList.sort((a, b) => {
        const aOwn = a.item.ownerId === playerId ? 1 : 0;
        const bOwn = b.item.ownerId === playerId ? 1 : 0;
        return aOwn - bOwn;
      });

      for (const { item, phys } of physList) {
        drawBubble(item, phys, now);
      }

      // Pop & shield clink shockwave rings
      for (let i = ringsRef.current.length - 1; i >= 0; i--) {
        const ring = ringsRef.current[i];
        ring.radius += (ring.maxRadius - ring.radius) * 0.24;
        ring.alpha -= dt * 3.1;
        if (ring.alpha <= 0) {
          ringsRef.current.splice(i, 1);
          continue;
        }
        ctx.save();
        ctx.strokeStyle = ring.color;
        ctx.globalAlpha = Math.max(0, ring.alpha);
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.arc(ring.x, ring.y, ring.radius, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      // Water-droplet splash & golden shard particles
      for (let i = dropletsRef.current.length - 1; i >= 0; i--) {
        const d = dropletsRef.current[i];
        d.x += d.vx * dt;
        d.y += d.vy * dt;
        d.vy += 320 * dt;
        d.alpha -= dt * 2.1;
        d.radius *= 0.985;

        if (d.alpha <= 0.02 || d.radius < 0.4) {
          dropletsRef.current.splice(i, 1);
          continue;
        }

        ctx.save();
        ctx.globalAlpha = Math.max(0, d.alpha);
        ctx.fillStyle = d.color;
        ctx.beginPath();
        ctx.arc(d.x, d.y, d.radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // Floating shield-hit micro-indicators (e.g. "1/4", "2/4", "3/4 · 1 left!")
      for (let i = microTagsRef.current.length - 1; i >= 0; i--) {
        const tag = microTagsRef.current[i];
        tag.y += tag.vy * dt;
        tag.alpha -= dt * 1.35;

        if (tag.alpha <= 0.02) {
          microTagsRef.current.splice(i, 1);
          continue;
        }

        ctx.save();
        ctx.globalAlpha = Math.max(0, tag.alpha);
        ctx.font = '500 11px "Outfit", -apple-system, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = tag.color;
        ctx.fillText(tag.text, tag.x, tag.y);
        ctx.restore();
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(rafId);
      observer.disconnect();
    };
  }, [playerId]);

  const handleCanvasPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const tapX = e.clientX - rect.left;
    const tapY = e.clientY - rect.top;

    const activeBubbles = bubblesRef.current
      .filter(
        (b) =>
          (b.status === 'floating' || b.status === 'shielded') &&
          b.active !== false &&
          !b.saved &&
          !escapedIdsRef.current.has(b.id) &&
          !locallyPoppedIdsRef.current.has(b.id)
      )
      .slice(0, MAX_ACTIVE_SKY_BUBBLES);
    let hitBubble: BubbleItem | null = null;
    let hitPhys: PhysicsBubble | null = null;
    let bestDist = Infinity;

    for (const item of activeBubbles) {
      const phys = physicsMapRef.current.get(item.id);
      if (!phys) continue;
      const dx = tapX - phys.x;
      const dy = tapY - phys.y;
      const dist = Math.hypot(dx, dy);
      if (dist <= phys.radius + 9 && dist < bestDist) {
        bestDist = dist;
        hitBubble = item;
        hitPhys = phys;
      }
    }

    if (!hitBubble || !hitPhys) return;

    // Own bubbles (shielded or unshielded) can NEVER be popped by their owner
    if (hitBubble.ownerId === playerId) {
      hitPhys.wobbleStart = performance.now();
      soundEngine.playLockedWobble();
      onTapOwnRef.current(hitBubble);
      return;
    }

    // Other player's Golden Shielded bubble takes 4 taps to break and pop!
    if (hitBubble.status === 'shielded') {
      const currentHits = Math.max(hitBubble.shieldHits ?? 0, hitPhys.localShieldHits);
      const nextHits = currentHits + 1;

      if (nextHits < 4) {
        hitPhys.localShieldHits = nextHits;
        hitPhys.wobbleStart = performance.now();
        hitPhys.impactPulseStart = performance.now();
        soundEngine.playShieldClink(nextHits);
        spawnShieldClinkEffect(hitPhys.x, hitPhys.y, hitPhys.radius, nextHits);
        onHitShieldRef.current(hitBubble, nextHits);
        return;
      }

      // 4th tap: Shatter Golden Shield & pop the bubble immediately (guarded against double-pops)
      if (locallyPoppedIdsRef.current.has(hitBubble.id)) return;
      locallyPoppedIdsRef.current.add(hitBubble.id);
      soundEngine.playShieldShatter();
      soundEngine.playBubblePop();
      spawnSplash(hitPhys.x, hitPhys.y, hitPhys.radius, hitBubble.category, true);
      physicsMapRef.current.delete(hitBubble.id);
      onPopRef.current(hitBubble, true);
      return;
    }

    // Normal unshielded other player's bubble pops in 1 tap (guarded against double-pops)
    if (locallyPoppedIdsRef.current.has(hitBubble.id)) return;
    locallyPoppedIdsRef.current.add(hitBubble.id);
    soundEngine.playBubblePop();
    spawnSplash(hitPhys.x, hitPhys.y, hitPhys.radius, hitBubble.category, false);
    physicsMapRef.current.delete(hitBubble.id);
    onPopRef.current(hitBubble, false);
  };

  const atmosphericClouds = [
    { top: '8%', width: 175, opacity: 0.76, blur: 'blur-[1.5px]', dir: 'ltr', duration: '48s', delay: '-12s' },
    { top: '18%', width: 230, opacity: 0.72, blur: 'blur-[2.5px]', dir: 'rtl', duration: '66s', delay: '-34s' },
    { top: '31%', width: 165, opacity: 0.78, blur: 'blur-[2px]', dir: 'ltr', duration: '56s', delay: '-22s' },
    { top: '47%', width: 215, opacity: 0.7, blur: 'blur-[3px]', dir: 'rtl', duration: '74s', delay: '-48s' },
    { top: '61%', width: 185, opacity: 0.75, blur: 'blur-[2px]', dir: 'ltr', duration: '44s', delay: '-8s' },
    { top: '74%', width: 205, opacity: 0.72, blur: 'blur-[3px]', dir: 'rtl', duration: '62s', delay: '-29s' },
  ] as const;

  const faintSparkles = [
    { top: '16%', left: '14%', size: 9, duration: '4.6s', delay: '0s' },
    { top: '24%', left: '82%', size: 11, duration: '5.4s', delay: '-1.8s' },
    { top: '34%', left: '26%', size: 8, duration: '4.9s', delay: '-2.6s' },
    { top: '48%', left: '78%', size: 10, duration: '5.8s', delay: '-0.9s' },
    { top: '56%', left: '12%', size: 8, duration: '5.1s', delay: '-3.2s' },
    { top: '67%', left: '66%', size: 9, duration: '4.7s', delay: '-1.3s' },
    { top: '29%', left: '54%', size: 8, duration: '5.5s', delay: '-2.1s' },
    { top: '76%', left: '34%', size: 10, duration: '5.2s', delay: '-3.7s' },
  ] as const;

  return (
    <div ref={containerRef} className="relative h-full w-full overflow-hidden select-none">
      {/* Atmospheric Sky Layer (Fluffy Drifting Clouds, Faint Sparkles & Watermark) — pointer-events-none */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-0 overflow-hidden select-none"
      >
        {/* 6 Soft, Fluffy White Drifting SVG Clouds (40s–75s seamless loop) */}
        {atmosphericClouds.map((cloud, idx) => (
          <svg
            key={idx}
            viewBox="0 0 240 92"
            className={`pointer-events-none absolute left-0 ${cloud.blur} ${
              cloud.dir === 'ltr' ? 'cloud-drift-ltr' : 'cloud-drift-rtl'
            }`}
            style={{
              top: cloud.top,
              width: `${cloud.width}px`,
              opacity: cloud.opacity,
              animationDuration: cloud.duration,
              animationDelay: cloud.delay,
              filter: 'drop-shadow(0 6px 14px rgba(148, 174, 212, 0.14))',
            }}
          >
            <path
              d="M46 74H192C210 74 224 61 224 46C224 33 213 22 198 20C193 9 180 2 165 2C150 2 137 9 131 20C124 13 114 9 102 9C83 9 67 22 64 40C47 41 34 51 34 63C34 70 39 74 46 74Z"
              fill="rgba(255, 255, 255, 0.78)"
            />
            <ellipse cx="122" cy="54" rx="76" ry="20" fill="rgba(255, 255, 255, 0.55)" />
          </svg>
        ))}

        {/* Tiny Faint Golden Sparkles */}
        {faintSparkles.map((sp, idx) => (
          <svg
            key={idx}
            viewBox="0 0 24 24"
            className="sparkle-faint pointer-events-none absolute"
            style={{
              top: sp.top,
              left: sp.left,
              width: `${sp.size}px`,
              height: `${sp.size}px`,
              animationDuration: sp.duration,
              animationDelay: sp.delay,
            }}
          >
            <path
              d="M12 1.5L14.2 9.8L22.5 12L14.2 14.2L12 22.5L9.8 14.2L1.5 12L9.8 9.8L12 1.5Z"
              fill="#DFB968"
            />
          </svg>
        ))}

        {/* Balanced Warm Taupe-Gold Centered Cursive Calligraphy Watermark */}
        <div className="pointer-events-none absolute inset-x-0 top-[40%] -translate-y-1/2 px-6 text-center">
          <p
            className="font-script font-normal tracking-normal text-5xl leading-tight sm:text-7xl"
            style={{
              color: 'rgba(155, 134, 98, 0.28)',
              textShadow: '0 1px 8px rgba(255, 255, 255, 0.6)',
            }}
          >
            Happy New Year
          </p>
          <p
            className="font-editorial mt-1 font-medium tracking-[0.16em] text-3xl leading-none sm:text-5xl"
            style={{
              color: 'rgba(155, 134, 98, 0.28)',
              textShadow: '0 1px 8px rgba(255, 255, 255, 0.6)',
            }}
          >
            2027
          </p>
        </div>
      </div>

      {/* 60fps Interactive Bubble Sky Canvas (above background layers for 100% tap responsiveness) */}
      <canvas
        ref={canvasRef}
        onPointerDown={handleCanvasPointerDown}
        className="relative z-10 block h-full w-full cursor-pointer touch-none"
        aria-label="Live 4wish2027 Bubble Sky — tap other players' bubbles to pop them"
      />

      {/* Subtle hint at bottom of sky when dock is collapsed and user hasn't launched yet */}
      {!hasActiveRound && !dockExpanded && (
        <div className="pointer-events-none fixed inset-x-0 bottom-[144px] z-20 flex justify-center px-4">
          <p className="rounded-full bg-white/70 px-3.5 py-1 text-[11px] font-normal tracking-[0.01em] text-[#525B6B] backdrop-blur-md">
            The 2027 sky is calm · Launch your 4 wishes below
          </p>
        </div>
      )}

      {/* Collapsible Frosted Glass Launch Dock */}
      <LaunchDock
        displayName={displayName}
        onDisplayNameChange={onDisplayNameChange}
        category={category}
        onCategoryChange={onCategoryChange}
        hasActiveRound={hasActiveRound}
        savedCount={savedCount}
        flyingCount={flyingCount}
        isRoundFinished={isRoundFinished}
        totalMyBubbles={totalMyBubbles}
        shieldUsedInRound={shieldUsedInRound}
        isVerifyingShield={isVerifyingShield}
        canUnlockShield={canUnlockShield}
        whatsappShareUrl={whatsappShareUrl}
        onShareForShield={onShareForShield}
        isLaunching={isLaunching}
        launchProgress={launchProgress}
        onLaunch={onLaunch}
        onResetRound={onResetRound}
        isExpanded={dockExpanded}
        onToggleExpanded={onToggleDock}
      />
    </div>
  );
};
