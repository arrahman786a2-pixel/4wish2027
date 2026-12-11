import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  Rocket,
  ShieldCheck,
  Trophy,
  Instagram,
  Sparkles,
  ExternalLink,
  Copy,
  Check,
} from 'lucide-react';
import { computeBlackHoleChain } from '../utils/blackHole4';
import type { CloudSyncState } from '../firebase';

interface AboutTabProps {
  onNotify: (message: string, tone?: 'neutral' | 'gold' | 'warning' | 'emerald') => void;
  syncState: CloudSyncState;
}

const SAMPLE_WORDS = ['NEW YEAR', 'TWENTY TWENTY SEVEN', 'BLACK HOLE', 'ASAD'];

export const AboutTab: React.FC<AboutTabProps> = ({ onNotify, syncState }) => {
  const [wordInput, setWordInput] = useState('NEW YEAR');
  const [copiedHandle, setCopiedHandle] = useState(false);

  const chain = useMemo(() => computeBlackHoleChain(wordInput), [wordInput]);

  const handleCopyHandle = async () => {
    const handle = '@leontari.anax';
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(handle);
      } else {
        const temp = document.createElement('textarea');
        temp.value = handle;
        temp.style.position = 'fixed';
        temp.style.opacity = '0';
        document.body.appendChild(temp);
        temp.select();
        document.execCommand('copy');
        document.body.removeChild(temp);
      }
      setCopiedHandle(true);
      onNotify('Copied @leontari.anax to clipboard', 'neutral');
      window.setTimeout(() => setCopiedHandle(false), 2000);
    } catch {
      onNotify('Copied @leontari.anax to clipboard', 'neutral');
    }
  };

  return (
    <div className="h-full w-full overflow-y-auto px-4 pb-28 pt-20 sm:px-6">
      <div className="mx-auto grid w-full max-w-5xl grid-cols-1 gap-5 lg:grid-cols-12 lg:items-start">
        {/* Interactive Black Hole Number 4 Explainer */}
        <section className="glass-surface-strong rounded-[26px] p-5 sm:p-6 lg:col-span-7">
          <div className="flex items-center gap-1.5 text-[11.5px] font-medium tracking-[0.04em] text-[#9A6B16]">
            <Sparkles className="h-3.5 w-3.5 shrink-0" />
            <span>The Mathematical Secret Behind 4wish2027</span>
          </div>

          <h1
            className="font-editorial mt-1.5 text-[28px] font-semibold tracking-tight text-[#1A1D24] sm:text-[34px] leading-tight"
            style={{ textWrap: 'balance' }}
          >
            Why 4 Is the Black Hole Number
          </h1>

          <p className="mt-2.5 text-[13.5px] font-normal leading-relaxed text-[#525B6B]">
            In the English language, <span className="font-medium text-[#1A1D24]">4</span> is a
            mathematical black hole. Pick any word or name, count its letters, spell out that
            number, and count again. Every single word inevitably collapses into{' '}
            <span className="font-medium text-[#1A1D24]">FOUR (4)</span> and stays trapped there
            forever.
          </p>

          {/* Classic Example Callout */}
          <div className="mt-4 rounded-2xl bg-white/65 border border-white/85 px-4 py-3 text-[13px] font-normal text-[#1A1D24]">
            <span className="text-[#525B6B]">Example: </span>
            <span className="font-medium tabular-nums tracking-[0.01em]">
              NEW YEAR (7) → SEVEN (5) → FIVE (4) → FOUR (4)
            </span>
          </div>

          {/* Interactive Word Tester */}
          <div className="mt-5 border-t border-slate-200/60 pt-5">
            <label
              htmlFor="blackhole-word-input"
              className="block text-[13.5px] font-medium text-[#1A1D24]"
            >
              Interactive Word Tester
            </label>
            <p className="mt-0.5 text-[12px] font-normal text-[#525B6B]">
              Type any English word, wish, or your own name to watch it collapse to 4.
            </p>

            <div className="mt-3">
              <input
                id="blackhole-word-input"
                type="text"
                value={wordInput}
                onChange={(e) => setWordInput(e.target.value.slice(0, 36))}
                placeholder="Type any word or name..."
                maxLength={36}
                className="h-11 w-full rounded-2xl border border-slate-200/80 bg-white/85 px-4 text-[14px] font-medium text-[#1A1D24] placeholder:text-slate-400 focus:border-amber-300 focus:bg-white focus:outline-none focus:ring-2 focus:ring-amber-200/50"
              />
            </div>

            {/* Quick Sample Words (Soft light styling) */}
            <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
              {SAMPLE_WORDS.map((sample) => {
                const isSelected = wordInput.trim().toUpperCase() === sample;
                return (
                  <button
                    key={sample}
                    type="button"
                    onClick={() => setWordInput(sample)}
                    className={`min-h-[34px] rounded-xl px-3 text-[11px] font-medium tracking-[0.02em] transition whitespace-nowrap ${
                      isSelected
                        ? 'btn-champagne'
                        : 'bg-white/70 border border-white/80 text-[#525B6B] hover:bg-white hover:text-[#1A1D24]'
                    }`}
                  >
                    {sample}
                  </button>
                );
              })}
            </div>

            {/* Live Chain Result */}
            <div className="mt-4 min-h-[72px] rounded-2xl bg-white/70 p-4 border border-white/85">
              {chain.length === 0 ? (
                <p className="text-center text-[13px] font-normal text-[#525B6B]">
                  Enter letters A–Z above to trace its path into Black Hole 4.
                </p>
              ) : (
                <div className="flex flex-wrap items-center gap-2">
                  {chain.map((step, idx) => (
                    <React.Fragment key={`${step.word}-${idx}`}>
                      <div
                        className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-[12.5px] font-medium tabular-nums ${
                          step.isBlackHole
                            ? 'btn-champagne'
                            : 'bg-slate-900/[0.045] text-[#1A1D24]'
                        }`}
                      >
                        <span>{step.word}</span>
                        <span
                          className={`text-[11px] font-normal ${
                            step.isBlackHole ? 'text-[#9A6B16]' : 'text-[#525B6B]'
                          }`}
                        >
                          ({step.letterCount})
                        </span>
                      </div>
                      {idx < chain.length - 1 && (
                        <ArrowRight className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                      )}
                    </React.Fragment>
                  ))}
                  <span className="ml-1 text-[12px] font-medium text-[#9A6B16]">
                    ∞ Trapped at 4
                  </span>
                </div>
              )}
            </div>
          </div>
        </section>

        {/* Right Column: Game Rules + Creator Card */}
        <div className="space-y-5 lg:col-span-5">
          {/* Game Rules Card */}
          <section className="glass-surface rounded-[26px] p-5 sm:p-6">
            <h2 className="font-editorial text-[22px] font-semibold text-[#1A1D24]">How to Play</h2>
            <ul className="mt-4 space-y-4">
              <li className="flex items-start gap-3.5">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-[#FFF6E0] text-[#9A6B16]">
                  <Rocket className="h-4 w-4 stroke-[1.7]" />
                </span>
                <div>
                  <p className="text-[13.5px] font-medium text-[#1A1D24]">
                    4-Bubble Staggered Launch
                  </p>
                  <p className="mt-0.5 text-[12.5px] font-normal leading-relaxed text-[#525B6B]">
                    Choose Happy New Year or Personal Wish, write a short message, and release your
                    4 bubbles one second apart into the shared sky.
                  </p>
                </div>
              </li>

              <li className="flex items-start gap-3.5">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-sky-50 text-sky-600">
                  <ShieldCheck className="h-4 w-4 stroke-[1.7]" />
                </span>
                <div>
                  <p className="text-[13.5px] font-medium text-[#1A1D24]">
                    Pop Others, Protect Yours
                  </p>
                  <p className="mt-0.5 text-[12.5px] font-normal leading-relaxed text-[#525B6B]">
                    Tap other players’ bubbles to pop them (your own stay locked). Golden Shield
                    protects your bubble—it takes 4 taps from other players to break and pop!
                  </p>
                </div>
              </li>

              <li className="flex items-start gap-3.5">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600">
                  <Trophy className="h-4 w-4 stroke-[1.7]" />
                </span>
                <div>
                  <p className="text-[13.5px] font-medium text-[#1A1D24]">
                    Save at Least 2 to Win
                  </p>
                  <p className="mt-0.5 text-[12.5px] font-normal leading-relaxed text-[#525B6B]">
                    If fewer than 3 of your bubbles get popped, you beat the Black Hole 4 Challenge
                    and earn your 2027 Winner 9:16 Story card.
                  </p>
                </div>
              </li>
            </ul>
          </section>

          {/* Creator Card */}
          <section className="glass-surface-strong rounded-[26px] p-5 sm:p-6">
            <h2 className="font-editorial text-[23px] font-semibold tracking-tight text-[#1A1D24] leading-snug">
              Created by Asad (@leontari.anax) 🦁
            </h2>
            <p className="mt-2.5 text-[13.5px] font-normal leading-relaxed text-[#525B6B]">
              Turning ideas into reality and creating something new and fun on the internet is my
              passion. 4wish2027: Black Hole 4 Challenge was built to kick off the New Year with a
              fun, interactive twist. If you enjoyed the game, let&apos;s connect on Instagram!
            </p>

            <div className="mt-5 flex flex-col gap-2.5">
              <a
                href="https://instagram.com/leontari.anax"
                target="_blank"
                rel="noopener noreferrer"
                className="btn-champagne flex h-11 w-full items-center justify-center gap-2 rounded-full px-6 text-[13.5px] font-medium tracking-[0.015em] active:scale-[0.98] transition whitespace-nowrap"
              >
                <Instagram className="h-4 w-4 text-[#9A6B16] shrink-0" />
                <span>Follow @leontari.anax</span>
                <ExternalLink className="h-3.5 w-3.5 text-[#525B6B] shrink-0" />
              </a>
            </div>
          </section>
        </div>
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
