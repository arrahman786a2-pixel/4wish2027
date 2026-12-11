import type { BubbleCategory, BubbleItem } from '../types';

export interface StoryCardParams {
  playerName: string;
  category: BubbleCategory;
  myBubbles: BubbleItem[];
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function wrapCanvasText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const words = text.split(' ');
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    const test = current ? `${current} ${word}` : word;
    if (ctx.measureText(test).width <= maxWidth) {
      current = test;
    } else {
      if (current) lines.push(current);
      current = word;
    }
  }
  if (current) lines.push(current);
  return lines;
}

/**
 * Renders a crisp 1080x1920 luxury dark-obsidian & champagne-gold 9:16 Story Card
 * optimized for WhatsApp, Instagram, and Facebook Stories.
 */
export function renderStoryCardToCanvas(
  canvas: HTMLCanvasElement,
  params: StoryCardParams
) {
  const W = 1080;
  const H = 1920;
  canvas.width = W;
  canvas.height = H;

  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const { playerName, category, myBubbles } = params;
  const safeName = playerName.trim() || 'Challenger';
  const savedBubbles = myBubbles.filter((b) => b.status === 'saved');
  const flyingBubbles = myBubbles.filter(
    (b) => b.status === 'floating' || b.status === 'shielded'
  );
  const poppedCount = myBubbles.filter((b) => b.status === 'popped').length;
  const isRoundFinished = myBubbles.length === 4 && flyingBubbles.length === 0;
  const isWinner =
    myBubbles.length === 0
      ? true
      : isRoundFinished
        ? savedBubbles.length >= 2 && poppedCount < 3
        : poppedCount < 3;
  const headlineCount = isRoundFinished ? savedBubbles.length : savedBubbles.length;
  const displayBubbles = isRoundFinished
    ? savedBubbles
    : myBubbles.filter((b) => b.status !== 'popped');

  // 1. Luxury Obsidian Night Background
  const bgGrad = ctx.createLinearGradient(0, 0, W, H);
  bgGrad.addColorStop(0, '#070B14');
  bgGrad.addColorStop(0.5, '#0F172A');
  bgGrad.addColorStop(1, '#161C2E');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, W, H);

  // Subtle ambient champagne-gold & midnight-sapphire radial glows
  const topGlow = ctx.createRadialGradient(W * 0.5, H * 0.22, 40, W * 0.5, H * 0.22, 620);
  topGlow.addColorStop(0, isWinner ? 'rgba(245, 158, 11, 0.24)' : 'rgba(239, 68, 68, 0.20)');
  topGlow.addColorStop(0.6, 'rgba(245, 158, 11, 0.05)');
  topGlow.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = topGlow;
  ctx.fillRect(0, 0, W, H);

  const bottomGlow = ctx.createRadialGradient(W * 0.5, H * 0.84, 30, W * 0.5, H * 0.84, 520);
  bottomGlow.addColorStop(0, 'rgba(56, 189, 248, 0.14)');
  bottomGlow.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = bottomGlow;
  ctx.fillRect(0, 0, W, H);

  // 2. Subtle Black Hole 4 Concentric Orbital Rings (4 geometric gold orbits)
  ctx.save();
  ctx.translate(W / 2, 540);
  [180, 265, 355, 445].forEach((radius, idx) => {
    ctx.strokeStyle = `rgba(251, 191, 36, ${0.14 - idx * 0.025})`;
    ctx.lineWidth = idx === 0 ? 2 : 1.5;
    ctx.beginPath();
    ctx.arc(0, 0, radius, 0, Math.PI * 2);
    ctx.stroke();
  });
  ctx.restore();

  // Subtle deterministic starfield dots
  for (let i = 0; i < 42; i++) {
    const sx = ((i * 197 + 83) % (W - 140)) + 70;
    const sy = ((i * 313 + 129) % (H - 200)) + 100;
    const sr = i % 3 === 0 ? 2.6 : 1.5;
    ctx.fillStyle = i % 4 === 0 ? 'rgba(253, 224, 71, 0.55)' : 'rgba(255, 255, 255, 0.35)';
    ctx.beginPath();
    ctx.arc(sx, sy, sr, 0, Math.PI * 2);
    ctx.fill();
  }

  // 3. Outer Metallic Gold Hairline Frame
  const frameGrad = ctx.createLinearGradient(56, 56, W - 56, H - 56);
  frameGrad.addColorStop(0, 'rgba(253, 230, 138, 0.72)');
  frameGrad.addColorStop(0.5, 'rgba(217, 119, 6, 0.32)');
  frameGrad.addColorStop(1, 'rgba(253, 230, 138, 0.72)');
  ctx.strokeStyle = frameGrad;
  ctx.lineWidth = 3;
  drawRoundedRect(ctx, 52, 52, W - 104, H - 104, 48);
  ctx.stroke();

  // 4. Top Header: 4wish2027 — BLACK HOLE 4 CHALLENGE
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#FCD34D';
  ctx.font = '500 28px "Outfit", -apple-system, sans-serif';
  ctx.fillText('4wish2027 — BLACK HOLE 4 CHALLENGE', W / 2, 162);

  // Subtle gold divider rule under header
  const divGrad = ctx.createLinearGradient(W * 0.25, 0, W * 0.75, 0);
  divGrad.addColorStop(0, 'rgba(251, 191, 36, 0)');
  divGrad.addColorStop(0.5, 'rgba(251, 191, 36, 0.65)');
  divGrad.addColorStop(1, 'rgba(251, 191, 36, 0)');
  ctx.fillStyle = divGrad;
  ctx.fillRect(W * 0.25, 206, W * 0.5, 2);

  // 5. Center Survival Emblem (4 bubbles score ring)
  const centerY = 515;
  ctx.save();
  const ringGrad = ctx.createLinearGradient(W / 2 - 150, centerY - 150, W / 2 + 150, centerY + 150);
  if (isWinner) {
    ringGrad.addColorStop(0, '#FDE68A');
    ringGrad.addColorStop(0.5, '#F59E0B');
    ringGrad.addColorStop(1, '#10B981');
  } else {
    ringGrad.addColorStop(0, '#FCA5A5');
    ringGrad.addColorStop(0.5, '#EF4444');
    ringGrad.addColorStop(1, '#F59E0B');
  }
  ctx.fillStyle = 'rgba(255, 255, 255, 0.04)';
  ctx.beginPath();
  ctx.arc(W / 2, centerY, 152, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = ringGrad;
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.arc(W / 2, centerY, 152, 0, Math.PI * 2);
  ctx.stroke();

  // Score number inside ring
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '500 108px "Outfit", -apple-system, sans-serif';
  ctx.fillText(`${headlineCount}/4`, W / 2, centerY - 14);

  ctx.fillStyle = '#CBD5E1';
  ctx.font = '400 26px "Outfit", -apple-system, sans-serif';
  ctx.fillText(
    isRoundFinished ? 'BUBBLES SAVED' : flyingBubbles.length > 0 ? 'ESCAPED SO FAR' : 'BUBBLES SAVED',
    W / 2,
    centerY + 66
  );
  ctx.restore();

  // 6. User's Name
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '600 76px "Cormorant Garamond", Georgia, serif';
  const displayTitle = safeName.length > 16 ? safeName.slice(0, 16) : safeName;
  ctx.fillText(displayTitle, W / 2, 770);

  // 7. Result Badge Capsule
  const badgeText = isRoundFinished
    ? isWinner
      ? category === 'newyear'
        ? '2027 WINNER 🏆 | Beat Black Hole 4'
        : 'WISH PROTECTED ✨ | Beat Black Hole 4'
      : `ONLY ${savedBubbles.length}/4 ESCAPED ⚠️`
    : myBubbles.length > 0
      ? isWinner
        ? `${savedBubbles.length}/4 SAVED · ${flyingBubbles.length} IN FLIGHT ✨`
        : '3+ POPPED ⚠️ | Try Again'
      : 'BLACK HOLE 4 CHALLENGE ✨';

  ctx.font = '500 33px "Outfit", -apple-system, sans-serif';
  const badgeW = Math.min(860, ctx.measureText(badgeText).width + 92);
  const badgeH = 82;
  const badgeX = (W - badgeW) / 2;
  const badgeY = 842;

  ctx.fillStyle = isWinner ? 'rgba(245, 158, 11, 0.2)' : 'rgba(239, 68, 68, 0.22)';
  ctx.strokeStyle = isWinner ? 'rgba(251, 191, 36, 0.8)' : 'rgba(248, 113, 113, 0.8)';
  ctx.lineWidth = 2.5;
  drawRoundedRect(ctx, badgeX, badgeY, badgeW, badgeH, 41);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = isWinner ? '#FDE68A' : '#FECACA';
  ctx.fillText(badgeText, W / 2, badgeY + badgeH / 2 + 2);

  // 8. Prediction Copy
  const predictionCopy = isRoundFinished
    ? isWinner
      ? category === 'newyear'
        ? `🎉 ${savedBubbles.length}/4 Bubbles Saved! 2027 will be amazing for you!`
        : `🎉 ${savedBubbles.length}/4 Bubbles Saved! High chances your wish comes true!`
      : `Only ${savedBubbles.length}/4 escaped — try again or challenge a friend!`
    : isWinner
      ? category === 'newyear'
        ? 'Launch 4 bubbles & reach the top unpopped to beat Black Hole 4!'
        : 'Get 2+ wishes safely past the top edge to lock in your 2027 luck!'
      : '3+ popped — ready for a fresh round in the 2027 sky!';

  ctx.fillStyle = '#CBD5E1';
  ctx.font = '400 31px "Outfit", -apple-system, sans-serif';
  const predLines = wrapCanvasText(ctx, predictionCopy, 840);
  predLines.forEach((line, idx) => {
    ctx.fillText(line, W / 2, 992 + idx * 46);
  });

  // 9. Survived Wishes / Messages Frosted Obsidian Panel
  const panelX = 104;
  const panelY = 1110;
  const panelW = W - 208;
  const panelH = 420;

  ctx.fillStyle = 'rgba(255, 255, 255, 0.06)';
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
  ctx.lineWidth = 2;
  drawRoundedRect(ctx, panelX, panelY, panelW, panelH, 36);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#94A3B8';
  ctx.font = '500 24px "Outfit", -apple-system, sans-serif';
  ctx.fillText(
    isRoundFinished ? 'SAVED 2027 WISHES' : 'ACTIVE & SAVED 2027 MESSAGES',
    W / 2,
    panelY + 58
  );

  if (displayBubbles.length > 0) {
    const formattedItems = displayBubbles.map((b) =>
      b.status === 'saved'
        ? `✨ ${b.message}`
        : b.status === 'shielded'
          ? `🛡️ ${b.message}`
          : `🫧 ${b.message}`
    );

    const combinedText = formattedItems.join('  •  ');
    ctx.font = '500 33px "Outfit", -apple-system, sans-serif';
    ctx.fillStyle = '#FFFFFF';

    if (ctx.measureText(combinedText).width <= panelW - 96) {
      ctx.fillText(combinedText, W / 2, panelY + 225);
    } else {
      const rowHeight = 68;
      const totalH = formattedItems.length * rowHeight;
      const startY = panelY + 100 + (panelH - 130 - totalH) / 2 + rowHeight / 2;
      formattedItems.forEach((entry, idx) => {
        ctx.fillStyle = entry.startsWith('✨')
          ? '#6EE7B7'
          : entry.startsWith('🛡️')
            ? '#FDE68A'
            : '#F8FAFC';
        ctx.fillText(entry, W / 2, startY + idx * rowHeight);
      });
    }
  } else {
    ctx.fillStyle = '#FCA5A5';
    ctx.font = '500 32px "Outfit", -apple-system, sans-serif';
    ctx.fillText(
      myBubbles.length === 0
        ? 'Launch 4 bubbles to create your 2027 card!'
        : 'No bubbles escaped — ready for a comeback!',
      W / 2,
      panelY + 225
    );
  }

  // 10. Footer CTA & Creator Credit
  ctx.fillStyle = '#F8FAFC';
  ctx.font = '500 44px "Cormorant Garamond", Georgia, serif';
  ctx.fillText('Can your 4 bubbles survive 2027?', W / 2, 1690);

  ctx.fillStyle = '#FCD34D';
  ctx.font = '500 26px "Outfit", -apple-system, sans-serif';
  ctx.fillText('by @leontari.anax', W / 2, 1768);
}
