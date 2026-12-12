import React, { useEffect, useState } from 'react';
import {
  downloadMidnightCalendarInvite,
  getLocalTimeZoneName,
  getMidnightCountdown,
  shareMidnightInvite,
  type MidnightCountdown,
} from '../utils/midnightEvent';

interface GlobalMidnightCardProps {
  variant?: 'banner' | 'subtle';
  darkTheme?: boolean;
  externalCountdown?: MidnightCountdown;
  onNotify?: (message: string, tone?: 'neutral' | 'gold' | 'warning' | 'emerald') => void;
}

export const GlobalMidnightCard: React.FC<GlobalMidnightCardProps> = ({
  variant = 'banner',
  darkTheme = false,
  externalCountdown,
  onNotify,
}) => {
  const [internalCountdown, setInternalCountdown] = useState<MidnightCountdown>(
    () => externalCountdown ?? getMidnightCountdown()
  );
  const [reminderSaved, setReminderSaved] = useState(false);

  useEffect(() => {
    if (externalCountdown) return;
    const update = () => setInternalCountdown(getMidnightCountdown());
    update();
    const timer = window.setInterval(update, 1000);
    return () => window.clearInterval(timer);
  }, [externalCountdown]);

  const countdown = externalCountdown ?? internalCountdown;
  const tzName = getLocalTimeZoneName();

  const handleSetReminder = () => {
    downloadMidnightCalendarInvite();
    setReminderSaved(true);
    onNotify?.('Calendar invite saved — open it to set your midnight reminder!', 'gold');
    window.setTimeout(() => setReminderSaved(false), 3000);
  };

  const handleInviteFriends = async () => {
    const result = await shareMidnightInvite();
    if (result === 'native') {
      onNotify?.('Global Midnight Launch invite shared!', 'emerald');
    } else if (result === 'whatsapp') {
      onNotify?.('Opening WhatsApp with your 00:00:00 global invite!', 'neutral');
    }
  };

  if (variant === 'subtle') {
    return (
      <section className="glass-surface rounded-[26px] p-4 sm:p-5">
        <div className="flex flex-col gap-3.5 md:flex-row md:items-center md:justify-between">
          <div className="min-w-0">
            <h2 className="font-editorial text-[19px] font-semibold tracking-tight text-[#1A1D24] sm:text-[21px] leading-snug">
              🌍 Global Midnight Launch — Jan 1, 2027 at 00:00:00
            </h2>
            <div className="mt-1.5 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[12px] text-[#525B6B]">
              <span className="inline-flex items-center rounded-full border border-amber-200/75 bg-[#FFF9EB]/90 px-2.5 py-0.5 font-medium text-[#9A6B16] tabular-nums tracking-[0.04em]">
                {countdown.isMidnightReached ? '00 : 00 : 00 : 00 · LIVE NOW' : countdown.formatted}
              </span>
              <span className="text-[11.5px] text-[#64748B]">{tzName}</span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleSetReminder}
              className="btn-champagne flex h-10 flex-1 items-center justify-center gap-1.5 rounded-full px-4 text-[12.5px] font-medium tracking-[0.01em] transition active:scale-[0.98] whitespace-nowrap sm:flex-initial"
            >
              <span>{reminderSaved ? '📅 Reminder Saved ✓' : '📅 Set Midnight Reminder'}</span>
            </button>

            <button
              type="button"
              onClick={handleInviteFriends}
              className="btn-frost flex h-10 flex-1 items-center justify-center gap-1.5 rounded-full px-4 text-[12.5px] font-medium tracking-[0.01em] text-[#1A1D24] transition active:scale-[0.98] whitespace-nowrap sm:flex-initial"
            >
              <span>🌍 Invite Friends for 00:00:00</span>
            </button>
          </div>
        </div>
      </section>
    );
  }

  return (
    <section
      className={`mt-5 w-full max-w-xl rounded-[24px] p-4 text-left transition-all duration-500 sm:p-5 ${
        darkTheme ? 'glass-dark' : 'glass-surface-strong'
      }`}
    >
      <div className="flex flex-col items-center text-center">
        <h2
          className={`font-editorial text-[19px] font-semibold tracking-tight sm:text-[22px] leading-snug ${
            darkTheme ? 'text-white' : 'text-[#1A1D24]'
          }`}
          style={{ textWrap: 'balance' }}
        >
          🌍 Global Midnight Launch — Jan 1, 2027 at 00:00:00
        </h2>

        <p
          className={`mt-1 text-[12.5px] font-normal leading-relaxed ${
            darkTheme ? 'text-slate-300' : 'text-[#525B6B]'
          }`}
        >
          Join players worldwide live at midnight to launch your 4 wish bubbles together.
        </p>

        {/* Live Local-Timezone DD : HH : MM : SS Readout */}
        <div
          className={`mt-3 inline-flex flex-wrap items-center justify-center gap-x-2 gap-y-0.5 rounded-full px-4 py-1.5 text-[13px] font-medium tabular-nums tracking-[0.06em] ${
            darkTheme
              ? 'border border-amber-200/30 bg-white/10 text-amber-200'
              : 'border border-amber-200/80 bg-[#FFF9EB]/90 text-[#9A6B16]'
          }`}
        >
          <span>
            {countdown.isMidnightReached ? '00 : 00 : 00 : 00 · LIVE NOW' : countdown.formatted}
          </span>
          <span
            className={`text-[10.5px] font-normal tracking-normal ${
              darkTheme ? 'text-slate-300' : 'text-[#64748B]'
            }`}
          >
            ({tzName})
          </span>
        </div>

        {/* Action Buttons: Calendar Reminder + Viral Invite */}
        <div className="mt-4 grid w-full grid-cols-1 gap-2 sm:grid-cols-2">
          <button
            type="button"
            onClick={handleSetReminder}
            className={`flex h-11 w-full items-center justify-center gap-1.5 rounded-full px-4 text-[13px] font-medium tracking-[0.01em] transition active:scale-[0.98] whitespace-nowrap ${
              darkTheme
                ? 'border border-amber-200/45 bg-amber-300/20 text-amber-100 backdrop-blur-xl hover:bg-amber-300/30'
                : 'btn-champagne'
            }`}
          >
            <span>{reminderSaved ? '📅 Reminder Saved ✓' : '📅 Set Midnight Reminder'}</span>
          </button>

          <button
            type="button"
            onClick={handleInviteFriends}
            className={`flex h-11 w-full items-center justify-center gap-1.5 rounded-full px-4 text-[13px] font-medium tracking-[0.01em] transition active:scale-[0.98] whitespace-nowrap ${
              darkTheme
                ? 'border border-white/25 bg-white/15 text-white backdrop-blur-xl hover:bg-white/25'
                : 'btn-frost text-[#1A1D24]'
            }`}
          >
            <span>🌍 Invite Friends for 00:00:00</span>
          </button>
        </div>
      </div>
    </section>
  );
};
