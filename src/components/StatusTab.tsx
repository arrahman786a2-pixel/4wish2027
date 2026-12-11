import React, { useEffect, useRef, useState } from 'react';
import {
  Trophy,
  AlertTriangle,
  Shield,
  Share2,
  Download,
  Rocket,
  CheckCircle2,
  Sparkles,
  RotateCcw,
} from 'lucide-react';
import type { BubbleCategory, BubbleItem } from '../types';
import type { CloudSyncState } from '../firebase';
import { renderStoryCardToCanvas } from '../utils/storyCardCanvas';
import { soundEngine } from '../utils/soundEngine';

interface StatusTabProps {
  playerName: string;
  category: BubbleCategory;
  myBubbles: BubbleItem[];
  bubblesPoppedByUser: number;
  shieldUsedInRound: boolean;
  onUnlockGoldenShield: () => boolean;
  onResetRound: () => void;
  syncState: CloudSyncState;
  onGoToSky: () => void;
  onNotify: (message: string, tone?: 'neutral' | 'gold' | 'warning' | 'emerald') => void;
}

export const StatusTab: React.FC<StatusTabProps> = ({
  playerName,
  category,
  myBubbles,
  bubblesPoppedByUser,
  shieldUsedInRound,
  onUnlockGoldenShield,
  onResetRound,
  syncState,
  onGoToSky,
  onNotify,
}) => {
  const storyCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const [isSharing, setIsSharing] = useState(false);

  const hasLaunched = myBubbles.length > 0;
  const savedBubbles = myBubbles.filter((b) => b.status === 'saved');
  const flyingBubbles = myBubbles.filter(
    (b) => b.status === 'floating' || b.status === 'shielded'
  );
  const poppedBubbles = myBubbles.filter((b) => b.status === 'popped');
  const unshieldedFlying = myBubbles.filter((b) => b.status === 'floating');

  const savedCount = savedBubbles.length;
  const flyingCount = flyingBubbles.length;
  const poppedCount = poppedBubbles.length;

  const isRoundFinished = myBubbles.length === 4 && flyingCount === 0;
  const isWinner = isRoundFinished && savedCount >= 2 && poppedCount < 3;
  const isDefeated = (isRoundFinished && savedCount < 2) || poppedCount >= 3;
  const isInFlight = hasLaunched && !isRoundFinished && !isDefeated;

  useEffect(() => {
    const canvas = storyCanvasRef.current;
    if (!canvas) return;
    renderStoryCardToCanvas(canvas, {
      playerName,
      category,
      myBubbles,
    });
  }, [playerName, category, myBubbles]);

  const verdictTitle = !hasLaunched
    ? 'Ready for the Black Hole 4 Challenge'
    : isWinner
      ? `🎉 ${savedCount}/4 Bubbles Saved! You beat the Black Hole 4 Challenge`
      : isDefeated
        ? `Only ${savedCount}/4 escaped — try again or share!`
        : `${savedCount}/4 Saved · ${flyingCount} Still Rising`;

  const verdictCopy = !hasLaunched
    ? 'Launch your 4 bubbles in the Bubble Sky and let at least 2 cross the top unpopped to unlock your 9:16 Winner Story Card.'
    : isWinner
      ? category === 'newyear'
        ? 'Fewer than 3 popped! 2027 will be amazing for you — your 9:16 Winner Story Card is unlocked!'
        : 'High chances your wish comes true in 2027 — your 9:16 Winner Story Card is unlocked!'
      : isDefeated
        ? category === 'newyear'
          ? '3 or more bubbles were popped this round — launch a fresh set of 4 or share your score!'
          : 'Tough luck this flight — relaunch your wish bubbles or share your challenge card!'
        : 'Watch your bubbles rise smoothly toward the top edge. Every bubble that passes the top unpopped is permanently saved!';

  const whatsappText = encodeURIComponent(
    isWinner
      ? `🎉 ${savedCount}/4 of my 4wish2027 bubbles escaped safely! I beat the Black Hole 4 Challenge! Can your 4 wishes survive 2027? ${
          typeof window !== 'undefined' ? window.location.href : ''
        }`
      : `🫧 I'm playing 4wish2027: Black Hole 4 Challenge! ${savedCount}/4 bubbles saved (${flyingCount} still flying). Can your 4 bubbles survive 2027? ${
          typeof window !== 'undefined' ? window.location.href : ''
        }`
  );
  const whatsappShareUrl = `https://wa.me/?text=${whatsappText}`;

  const handleShieldClick = () => {
    if (shieldUsedInRound) {
      onNotify('🛡️ Golden Shield is already active on your bubble!', 'gold');
      return;
    }
    if (unshieldedFlying.length === 0) {
      onNotify(
        isRoundFinished
          ? 'All 4 bubbles have already finished this flight!'
          : 'Launch bubbles first or keep at least 1 flying to shield.',
        'warning'
      );
      return;
    }
    const unlocked = onUnlockGoldenShield();
    if (unlocked) {
      soundEngine.playShieldUnlock();
      onNotify('🛡️ Golden Shield unlocked! Takes 4 taps to break.', 'gold');
    }
  };

  const handleSaveImage = () => {
    const canvas = storyCanvasRef.current;
    if (!canvas) return;
    const dataUrl = canvas.toDataURL('image/png');
    const link = document.createElement('a');
    link.download = `4wish2027-BlackHole4-${(playerName.trim() || 'Story').replace(/\s+/g, '-')}.png`;
    link.href = dataUrl;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    onNotify('Story card saved as high-res 9:16 PNG!', 'emerald');
  };

  const handleShareStory = async () => {
    const canvas = storyCanvasRef.current;
    if (!canvas || isSharing) return;

    setIsSharing(true);
    try {
      const blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob((b) => resolve(b), 'image/png')
      );

      if (blob && navigator.share) {
        const file = new File([blob], '4wish2027-BlackHole4-Story.png', { type: 'image/png' });
        const canShareFiles =
          typeof navigator.canShare === 'function' && navigator.canShare({ files: [file] });

        if (canShareFiles) {
          await navigator.share({
            title: '4wish2027: Black Hole 4 Challenge',
            text: isWinner
              ? `🎉 ${savedCount}/4 Bubbles Saved! I beat the 4wish2027 Black Hole 4 Challenge! Can yours survive 2027?`
              : `My 4wish2027 Black Hole 4 Challenge result: ${savedCount}/4 bubbles escaped safely! Can yours survive 2027?`,
            files: [file],
          });
          onNotify('Story shared successfully!', 'emerald');
          setIsSharing(false);
          return;
        }
      }

      handleSaveImage();
      onNotify('Saved 9:16 PNG — upload to WhatsApp or Instagram Stories!', 'gold');
    } catch (err) {
      if ((err as Error)?.name !== 'AbortError') {
        handleSaveImage();
      }
    } finally {
      setIsSharing(false);
    }
  };

  return (
    <div className="h-full w-full overflow-y-auto px-4 pb-28 pt-20 sm:px-6">
      <div className="mx-auto grid w-full max-w-5xl grid-cols-1 gap-5 lg:grid-cols-12 lg:items-start">
        {/* Left Column: Evaluation Result + Live Bubble Tracker + Golden Shield */}
        <div className="space-y-4 lg:col-span-7">
          {/* Black Hole 4 Victory / Live Progress / Retry Card */}
          <section
            className={`glass-surface-strong rounded-[26px] p-5 sm:p-6 transition-all ${
              isWinner
                ? 'ring-1 ring-emerald-300/70'
                : isDefeated
                  ? 'ring-1 ring-rose-200/80'
                  : ''
            }`}
          >
            {/* Dedicated Black Hole 4 Victory Banner when 2+ bubbles escaped safely */}
            {isWinner && (
              <div className="mb-4 flex items-center gap-2 rounded-2xl border border-emerald-200/80 bg-emerald-50/75 px-3.5 py-2 text-[12px] font-medium text-emerald-800">
                <Trophy className="h-4 w-4 shrink-0 text-emerald-600" />
                <span>Black Hole 4 Victory Unlocked · 9:16 Winner Story Card Ready</span>
              </div>
            )}

            <div className="flex items-start gap-3.5">
              <div
                className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl ${
                  !hasLaunched || isInFlight
                    ? 'bg-[#FFF6E0] text-[#9A6B16]'
                    : isWinner
                      ? 'bg-emerald-50 text-emerald-600'
                      : 'bg-rose-50 text-rose-500'
                }`}
              >
                {!hasLaunched ? (
                  <Rocket className="h-5 w-5 stroke-[1.7]" />
                ) : isWinner ? (
                  <Trophy className="h-5 w-5 stroke-[1.7]" />
                ) : isDefeated ? (
                  <AlertTriangle className="h-5 w-5 stroke-[1.7]" />
                ) : (
                  <Sparkles className="h-5 w-5 stroke-[1.7]" />
                )}
              </div>

              <div className="min-w-0 flex-1">
                <p className="text-[11.5px] font-normal tracking-[0.02em] text-[#525B6B]">
                  Black Hole 4 Evaluation ·{' '}
                  {category === 'newyear' ? 'Happy New Year Mode' : 'Personal Wish Mode'}
                </p>
                <h1 className="font-editorial mt-0.5 text-[25px] sm:text-[27px] font-semibold tracking-tight text-[#1A1D24] leading-tight">
                  {verdictTitle}
                </h1>
                <p className="mt-1.5 text-[13.5px] font-normal leading-relaxed text-[#525B6B]">
                  {verdictCopy}
                </p>
              </div>
            </div>

            {/* Clean inline real-time metrics row: Saved, Flying, Popped */}
            <div className="mt-5 grid grid-cols-3 divide-x divide-slate-200/70 border-t border-slate-200/60 pt-4 text-center">
              <div>
                <p className="text-[22px] font-medium text-[#10B981] tabular-nums">
                  {savedCount}/4
                </p>
                <p className="text-[11px] font-normal text-[#525B6B]">Escaped Safe</p>
              </div>
              <div>
                <p className="text-[22px] font-medium text-[#B47A14] tabular-nums">
                  {flyingCount}/4
                </p>
                <p className="text-[11px] font-normal text-[#525B6B]">Still Flying</p>
              </div>
              <div>
                <p className="text-[22px] font-medium text-[#EF4444] tabular-nums">
                  {poppedCount}/4
                </p>
                <p className="text-[11px] font-normal text-[#525B6B]">Popped</p>
              </div>
            </div>

            {bubblesPoppedByUser > 0 && (
              <p className="mt-3 text-center text-[11px] font-normal text-[#525B6B] tabular-nums">
                Other players’ bubbles you popped: <span className="font-medium text-[#1A1D24]">{bubblesPoppedByUser}</span>
              </p>
            )}

            {(!hasLaunched || isDefeated) && (
              <button
                type="button"
                onClick={onGoToSky}
                className="btn-champagne mt-4 flex h-11 w-full items-center justify-center gap-2 rounded-2xl px-4 text-[13.5px] font-medium tracking-[0.015em] active:scale-[0.99] transition"
              >
                <Rocket className="h-4 w-4 text-[#9A6B16]" />
                <span>{isDefeated ? 'Try Again — Launch 4 Fresh Bubbles' : 'Go Launch Your 4 Bubbles'}</span>
              </button>
            )}
          </section>

          {/* Live Bubble Tracker Card */}
          <section className="glass-surface rounded-[26px] p-5">
            <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-200/60">
              <div className="min-w-0">
                <h2 className="font-editorial text-[21px] font-semibold text-[#1A1D24]">
                  Live Bubble Tracker
                </h2>
                <p className="text-[11.5px] font-normal text-[#525B6B] tabular-nums">
                  {hasLaunched
                    ? `${savedCount} saved · ${flyingCount} flying · ${poppedCount} popped`
                    : 'No bubbles launched yet'}
                </p>
              </div>
              <button
                type="button"
                onClick={onResetRound}
                title="Reset local session bubbles"
                aria-label="Reset session bubbles"
                className="btn-frost flex h-9 shrink-0 items-center gap-1.5 rounded-full px-3 text-[11.5px] font-medium text-[#525B6B] hover:text-[#1A1D24] active:scale-95 transition whitespace-nowrap"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>Reset</span>
              </button>
            </div>

            {!hasLaunched ? (
              <p className="py-6 text-center text-[13px] font-normal text-[#525B6B]">
                Your 4 staggered bubbles will appear here with real-time escape &amp; survival status.
              </p>
            ) : (
              <ul className="divide-y divide-slate-200/55">
                {myBubbles.map((bubble, idx) => {
                  const isSaved = bubble.status === 'saved';
                  const isShielded = bubble.status === 'shielded';
                  const isPopped = bubble.status === 'popped';
                  return (
                    <li
                      key={bubble.id}
                      className="flex min-h-[56px] items-center justify-between gap-3 py-3"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <span className="text-[11.5px] font-medium text-slate-400 tabular-nums">
                            0{bubble.slotIndex ?? idx + 1}
                          </span>
                          <p
                            className={`truncate text-[13.5px] font-medium ${
                              isPopped ? 'text-slate-400 line-through' : 'text-[#1A1D24]'
                            }`}
                          >
                            {bubble.message}
                          </p>
                        </div>
                        <p className="mt-0.5 pl-6 text-[11px] font-normal text-[#525B6B]">
                          {isPopped
                            ? `Popped by ${bubble.poppedBy ?? 'another player'}`
                            : isSaved
                              ? 'Crossed the top edge unpopped — permanently saved!'
                              : isShielded
                                ? (bubble.shieldHits ?? 0) > 0
                                  ? `Protected by Golden Shield · ${4 - (bubble.shieldHits ?? 0)}/4 taps left`
                                  : 'Protected by Golden Shield · rising toward top'
                                : 'Rising toward the top edge of the sky'}
                        </p>
                      </div>

                      <span
                        className={`shrink-0 text-[12px] font-medium whitespace-nowrap ${
                          isPopped
                            ? 'text-[#EF4444]'
                            : isSaved
                              ? 'text-[#059669]'
                              : isShielded
                                ? 'text-[#9A6B16]'
                                : 'text-[#0284C7]'
                        }`}
                      >
                        {isPopped
                          ? '💥 Popped'
                          : isSaved
                            ? '✨ Saved'
                            : isShielded
                              ? '🛡️ Shielded'
                              : '🫧 Flying'}
                      </span>
                    </li>
                  );
                })}
              </ul>
            )}

            {/* Viral Golden Shield Power-Up CTA */}
            <div className="mt-4 pt-3 border-t border-slate-200/60">
              {shieldUsedInRound ? (
                <div className="flex min-h-[46px] items-center justify-center gap-2 rounded-2xl bg-[#FFF6E0]/85 border border-amber-300/45 px-4 py-2.5 text-[13px] font-medium text-[#1A1D24]">
                  <CheckCircle2 className="h-4 w-4 text-[#9A6B16] shrink-0" />
                  <span>Golden Shield Used in This Flight 🛡️</span>
                </div>
              ) : (
                <a
                  href={hasLaunched && unshieldedFlying.length > 0 ? whatsappShareUrl : undefined}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={(e) => {
                    if (!hasLaunched || unshieldedFlying.length === 0) {
                      e.preventDefault();
                    }
                    handleShieldClick();
                  }}
                  className={`btn-champagne flex min-h-[46px] w-full items-center justify-center gap-2 rounded-2xl px-4 py-2.5 text-center text-[13px] font-medium tracking-[0.01em] transition active:scale-[0.98] ${
                    hasLaunched && unshieldedFlying.length > 0
                      ? 'cursor-pointer'
                      : 'opacity-60 cursor-not-allowed'
                  }`}
                >
                  <Shield className="h-4 w-4 shrink-0 text-[#9A6B16]" />
                  <span>Share on WhatsApp to Unlock Shield 🛡️</span>
                </a>
              )}
              <p className="mt-2 text-center text-[11px] font-normal text-[#525B6B]">
                Golden Shield protects a flying bubble—it takes 4 taps from other players to break
                and pop!
              </p>
            </div>
          </section>
        </div>

        {/* Right Column: Auto-Generated 9:16 Luxury Story Share Card */}
        <section
          className={`glass-surface rounded-[26px] p-5 lg:col-span-5 ${
            isWinner ? 'ring-1 ring-amber-300/65' : ''
          }`}
        >
          <div className="flex items-center justify-between gap-2 pb-3">
            <div>
              <h2 className="font-editorial text-[21px] font-semibold text-[#1A1D24]">
                {isWinner ? '9:16 Winner Story Card 🏆' : '9:16 Story Share Card'}
              </h2>
              <p className="text-[12px] font-normal text-[#525B6B]">
                {isWinner
                  ? 'Unlocked! Ready for WhatsApp & Instagram Stories'
                  : 'High-res 1080×1920 graphic for WhatsApp & Instagram'}
              </p>
            </div>
            <Sparkles className="h-4 w-4 text-[#9A6B16] shrink-0" />
          </div>

          {/* Luxury Obsidian & Gold Preview Frame */}
          <div className="mx-auto w-full max-w-[270px] overflow-hidden rounded-[22px] bg-[#070B14] p-1.5 shadow-[0_18px_40px_-14px_rgba(15,23,42,0.38)] ring-1 ring-amber-300/45">
            <div className="relative aspect-[9/16] w-full overflow-hidden rounded-[17px]">
              <canvas
                ref={storyCanvasRef}
                className="h-full w-full object-contain"
                aria-label="4wish2027 Black Hole 4 Challenge 9:16 Story Share Card preview"
              />
            </div>
          </div>

          {/* Soft Light-Toned Share & Save Action Buttons */}
          <div className="mt-4 grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={handleShareStory}
              disabled={isSharing}
              className="btn-champagne flex h-11 items-center justify-center gap-2 rounded-2xl px-4 text-[13px] font-medium tracking-[0.015em] active:scale-[0.98] transition whitespace-nowrap"
            >
              <Share2 className="h-4 w-4 shrink-0 text-[#9A6B16]" />
              <span>{isSharing ? 'Preparing...' : 'Share Story'}</span>
            </button>

            <button
              type="button"
              onClick={handleSaveImage}
              className="btn-frost flex h-11 items-center justify-center gap-2 rounded-2xl px-4 text-[13px] font-medium tracking-[0.015em] active:scale-[0.98] transition whitespace-nowrap"
            >
              <Download className="h-4 w-4 shrink-0 text-[#525B6B]" />
              <span>Save Image</span>
            </button>
          </div>
        </section>
      </div>

      {/* Subtle Sync Status Footer */}
      <div className="mx-auto mt-5 flex max-w-5xl items-center justify-center">
        <div className="inline-flex items-center gap-2 text-[11px] font-normal tracking-[0.02em] text-[#525B6B]">
          <span
            className={`h-2 w-2 rounded-full ${
              syncState === 'connected'
                ? 'bg-emerald-500'
                : syncState === 'permission_denied'
                  ? 'bg-amber-400'
                  : 'bg-slate-400'
            }`}
            aria-hidden="true"
          />
          <span
            className={
              syncState === 'connected'
                ? 'text-emerald-700 font-medium'
                : syncState === 'permission_denied'
                  ? 'text-[#9A6B16]'
                  : 'text-[#64748B]'
            }
          >
            {syncState === 'connected'
              ? 'Live Cloud Sync: Connected'
              : syncState === 'permission_denied'
                ? 'Local Test Mode · Update Firestore Rules for Cloud Sync'
                : 'Local Test Mode'}
          </span>
        </div>
      </div>
    </div>
  );
};
