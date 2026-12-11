import React, { useState } from 'react';
import { ChevronDown, ChevronUp, RotateCcw, Sparkles, Rocket, Shield } from 'lucide-react';
import type { BubbleCategory } from '../types';

interface LaunchDockProps {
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
  canUnlockShield: boolean;
  whatsappShareUrl: string;
  onHomeShieldClick: () => void;
  isLaunching: boolean;
  launchProgress: number; // 0..4
  onLaunch: (messages: string[], category: BubbleCategory, senderName: string) => void;
  onResetRound: () => void;
  isExpanded: boolean;
  onToggleExpanded: () => void;
}

const DEFAULT_WISH_SUGGESTIONS = [
  'Dream Studio',
  'World Trip',
  'Good Health',
  'Launch My App',
];

const DEFAULT_NY_SUGGESTIONS = [
  'Happy New Year!',
  'Cheers to 2027!',
  'Best Year 2027',
  'Peace & Joy 2027',
];

export const LaunchDock: React.FC<LaunchDockProps> = ({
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
  canUnlockShield,
  whatsappShareUrl,
  onHomeShieldClick,
  isLaunching,
  launchProgress,
  onLaunch,
  onResetRound,
  isExpanded,
  onToggleExpanded,
}) => {
  const [singleMessage, setSingleMessage] = useState('Happy New Year!');
  const [customFourMode, setCustomFourMode] = useState(false);
  const [fourMessages, setFourMessages] = useState<string[]>([
    'Happy New Year!',
    'Dream Studio',
    'World Trip',
    'Good Health',
  ]);
  const [errorText, setErrorText] = useState('');

  const handleCategorySwitch = (nextCat: BubbleCategory) => {
    onCategoryChange(nextCat);
    setErrorText('');
    if (nextCat === 'newyear') {
      if (!singleMessage.trim() || DEFAULT_WISH_SUGGESTIONS.includes(singleMessage.trim())) {
        setSingleMessage('Happy New Year!');
      }
      setFourMessages(DEFAULT_NY_SUGGESTIONS);
    } else {
      if (!singleMessage.trim() || DEFAULT_NY_SUGGESTIONS.includes(singleMessage.trim())) {
        setSingleMessage('Dream Studio');
      }
      setFourMessages(DEFAULT_WISH_SUGGESTIONS);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (isLaunching) return;

    const cleanName = displayName.trim();
    if (!cleanName) {
      setErrorText('Please enter your name first.');
      return;
    }

    let finalMessages: string[];
    if (customFourMode) {
      finalMessages = fourMessages.map((msg, idx) => {
        const trimmed = msg.trim().slice(0, 25);
        if (trimmed) return trimmed;
        return category === 'newyear'
          ? DEFAULT_NY_SUGGESTIONS[idx]
          : DEFAULT_WISH_SUGGESTIONS[idx];
      });
    } else {
      const trimmed = singleMessage.trim().slice(0, 25);
      if (!trimmed) {
        setErrorText('Type a short message (max 25 chars).');
        return;
      }
      finalMessages = [trimmed, trimmed, trimmed, trimmed];
    }

    setErrorText('');
    onLaunch(finalMessages, category, cleanName);
  };

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-[78px] z-30 flex justify-center px-3 sm:px-4">
      <div className="pointer-events-auto w-full max-w-[440px] glass-surface-strong rounded-[24px] transition-all duration-200">
        {/* Compact Header / Collapsed Bar */}
        <div className="flex items-center justify-between gap-2 px-3.5 py-2">
          <button
            type="button"
            onClick={onToggleExpanded}
            className="flex min-h-[40px] flex-1 items-center gap-2.5 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300 rounded-xl px-1"
          >
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#FFF6E0] border border-amber-300/40 text-[#9A6B16]">
              {isLaunching ? (
                <Sparkles className="h-4 w-4 animate-spin" />
              ) : (
                <Rocket className="h-4 w-4" />
              )}
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-[13px] font-medium tracking-[0.01em] text-[#1A1D24]">
                {isLaunching
                  ? `Launching bubble ${Math.min(launchProgress + 1, 4)} of 4...`
                  : hasActiveRound
                    ? isRoundFinished
                      ? savedCount >= 2
                        ? `🎉 ${savedCount}/${totalMyBubbles} Saved · Black Hole 4 Won!`
                        : `Only ${savedCount}/${totalMyBubbles} Escaped · Try Again`
                      : `Saved: ${savedCount}/${totalMyBubbles} · ${flyingCount} Flying`
                    : 'Launch Your 4 Bubbles'}
              </p>
              {!isExpanded && (
                <p className="truncate text-[11px] font-normal text-[#525B6B]">
                  {hasActiveRound
                    ? isRoundFinished
                      ? 'Open Status tab for your 9:16 Story Card'
                      : 'Reach the top edge unpopped to save!'
                    : 'Tap to customize name & message'}
                </p>
              )}
            </div>
          </button>

          <div className="flex items-center gap-1.5 shrink-0">
            {hasActiveRound && !isLaunching && !isExpanded && (
              <a
                href={canUnlockShield ? whatsappShareUrl : undefined}
                target="_blank"
                rel="noopener noreferrer"
                onClick={(e) => {
                  if (!canUnlockShield) e.preventDefault();
                  onHomeShieldClick();
                }}
                className="btn-champagne flex min-h-[36px] items-center gap-1 rounded-full px-3 text-[11.5px] font-medium tracking-[0.01em] active:scale-[0.98] transition whitespace-nowrap"
              >
                <Shield className="h-3.5 w-3.5 text-[#A47218] shrink-0" />
                <span>{shieldUsedInRound ? 'Shielded 🛡️' : 'Share & Shield 🛡️'}</span>
              </a>
            )}
            <button
              type="button"
              onClick={onToggleExpanded}
              aria-label={isExpanded ? 'Collapse launch dock' : 'Expand launch dock'}
              className="flex h-10 w-10 items-center justify-center rounded-full text-[#525B6B] hover:bg-slate-900/5 hover:text-[#1A1D24] transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300"
            >
              {isExpanded ? <ChevronDown className="h-5 w-5" /> : <ChevronUp className="h-5 w-5" />}
            </button>
          </div>
        </div>

        {/* Staggered 1-Second Launch Progress Bar */}
        {isLaunching && (
          <div className="px-4 pb-3.5 pt-1">
            <div className="grid grid-cols-4 gap-2">
              {[1, 2, 3, 4].map((step) => {
                const released = launchProgress >= step;
                const active = launchProgress + 1 === step;
                return (
                  <div key={step} className="space-y-1">
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-200/80">
                      <div
                        className={`h-full rounded-full transition-all duration-300 ${
                          released
                            ? 'w-full bg-emerald-400'
                            : active
                              ? 'w-2/3 bg-amber-300'
                              : 'w-0 bg-amber-200'
                        }`}
                      />
                    </div>
                    <p className="text-center text-[10px] font-normal text-[#525B6B] tabular-nums">
                      {step}s
                    </p>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Expanded Form */}
        {isExpanded && !isLaunching && (
          <form onSubmit={handleSubmit} className="space-y-2.5 border-t border-white/75 px-3.5 pb-3.5 pt-2.5">
            {/* Name + Mode Toggle */}
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-12">
              <div className="sm:col-span-5">
                <input
                  type="text"
                  value={displayName}
                  onChange={(e) => {
                    onDisplayNameChange(e.target.value.slice(0, 16));
                    if (errorText) setErrorText('');
                  }}
                  placeholder="Your Name"
                  maxLength={16}
                  aria-label="Your Name"
                  className="h-10 w-full rounded-xl border border-slate-200/80 bg-white/80 px-3 text-[13px] font-normal text-[#1A1D24] placeholder:text-slate-400 focus:border-amber-300 focus:bg-white focus:outline-none focus:ring-2 focus:ring-amber-200/50"
                />
              </div>

              <div className="sm:col-span-7">
                <div className="grid h-10 grid-cols-2 rounded-xl bg-slate-200/55 p-1">
                  <button
                    type="button"
                    onClick={() => handleCategorySwitch('newyear')}
                    className={`rounded-lg text-[12px] font-medium tracking-[0.01em] transition whitespace-nowrap ${
                      category === 'newyear'
                        ? 'bg-white text-[#1A1D24] shadow-sm'
                        : 'text-[#525B6B] hover:text-[#1A1D24]'
                    }`}
                  >
                    Happy New Year
                  </button>
                  <button
                    type="button"
                    onClick={() => handleCategorySwitch('wish')}
                    className={`rounded-lg text-[12px] font-medium tracking-[0.01em] transition whitespace-nowrap ${
                      category === 'wish'
                        ? 'bg-white text-[#1A1D24] shadow-sm'
                        : 'text-[#525B6B] hover:text-[#1A1D24]'
                    }`}
                  >
                    Personal Wish
                  </button>
                </div>
              </div>
            </div>

            {/* Message Input(s) */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between px-0.5">
                <span className="text-[11px] font-normal text-[#525B6B]">
                  {customFourMode ? '4 Bubble Messages (max 25 chars each)' : 'Short Message (max 25 chars)'}
                </span>
                <button
                  type="button"
                  onClick={() => setCustomFourMode((prev) => !prev)}
                  className="text-[11px] font-medium text-[#9A6B16] hover:text-[#7D5510] underline-offset-2 hover:underline"
                >
                  {customFourMode ? 'Use 1 message' : 'Customize all 4'}
                </button>
              </div>

              {!customFourMode ? (
                <div className="relative">
                  <input
                    type="text"
                    value={singleMessage}
                    onChange={(e) => {
                      setSingleMessage(e.target.value.slice(0, 25));
                      if (errorText) setErrorText('');
                    }}
                    placeholder={
                      category === 'newyear' ? 'e.g. Happy New Year!' : 'e.g. Dream Studio'
                    }
                    maxLength={25}
                    aria-label="Bubble message"
                    className="h-10 w-full rounded-xl border border-slate-200/80 bg-white/80 pl-3 pr-12 text-[13px] font-normal text-[#1A1D24] placeholder:text-slate-400 focus:border-amber-300 focus:bg-white focus:outline-none focus:ring-2 focus:ring-amber-200/50"
                  />
                  <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[11px] font-normal text-slate-400 tabular-nums">
                    {singleMessage.length}/25
                  </span>
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-1.5">
                  {fourMessages.map((msg, idx) => (
                    <input
                      key={idx}
                      type="text"
                      value={msg}
                      maxLength={25}
                      onChange={(e) => {
                        const next = [...fourMessages];
                        next[idx] = e.target.value.slice(0, 25);
                        setFourMessages(next);
                      }}
                      placeholder={`Bubble #${idx + 1}`}
                      aria-label={`Bubble ${idx + 1} message`}
                      className="h-9 w-full rounded-lg border border-slate-200/80 bg-white/80 px-2.5 text-[12px] font-normal text-[#1A1D24] placeholder:text-slate-400 focus:border-amber-300 focus:bg-white focus:outline-none"
                    />
                  ))}
                </div>
              )}
            </div>

            {errorText && (
              <p className="text-[12px] font-normal text-red-600 px-0.5">{errorText}</p>
            )}

            {/* Soft Luminous Frosted Pastel-Champagne CTA */}
            <div className="flex items-center gap-2 pt-0.5">
              <button
                type="submit"
                className="btn-champagne flex h-11 flex-1 items-center justify-center gap-2 rounded-xl px-4 text-[13.5px] font-medium tracking-[0.015em] active:scale-[0.98] transition whitespace-nowrap"
              >
                <span>{hasActiveRound ? 'Relaunch 4 Bubbles 🚀' : 'Launch 4 Bubbles 🚀'}</span>
              </button>
              {hasActiveRound && (
                <button
                  type="button"
                  onClick={onResetRound}
                  title="Clear current bubbles"
                  aria-label="Clear current round"
                  className="btn-frost flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-[#525B6B] hover:text-[#1A1D24] active:scale-[0.98] transition"
                >
                  <RotateCcw className="h-4 w-4" />
                </button>
              )}
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
