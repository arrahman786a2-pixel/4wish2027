import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Sparkles, Trophy, Clock, Info, Volume2, VolumeX, Shield } from 'lucide-react';
import type { AppTab, BubbleCategory, BubbleItem, ToastNotice, UserSession } from './types';
import {
  clearStaleLocalBubbles,
  createId,
  createUserBubble,
  loadUserSession,
  saveUserSession,
} from './services/bubbleStore';
import {
  MAX_ACTIVE_SKY_BUBBLES,
  activateShieldInFirestore,
  cleanupExpiredOwnerBubblesInFirestore,
  deleteBubblesFromFirestore,
  isFirebaseConfigured,
  launchBubbleToFirestore,
  markBubbleSavedInFirestore,
  popBubbleInFirestore,
  recordShieldHitInFirestore,
  subscribeToLiveBubbles,
  subscribeToMyRoundBubbles,
  type CloudSyncState,
} from './firebase';
import { soundEngine } from './utils/soundEngine';
import { BubbleSkyTab } from './components/BubbleSkyTab';
import { StatusTab } from './components/StatusTab';
import { CountdownTab } from './components/CountdownTab';
import { AboutTab } from './components/AboutTab';

export default function App() {
  const [syncState, setSyncState] = useState<CloudSyncState>('local');

  const [activeTab, setActiveTab] = useState<AppTab>('home');
  const [session, setSession] = useState<UserSession>(() => {
    clearStaleLocalBubbles();
    return loadUserSession();
  });
  // Always start completely empty on fresh load until user clicks "Launch 4 Bubbles"
  // or live bubbles arrive from Firebase Firestore
  const [myBubbles, setMyBubbles] = useState<BubbleItem[]>([]);
  const [remoteBubbles, setRemoteBubbles] = useState<BubbleItem[]>([]);
  const [isLaunching, setIsLaunching] = useState(false);
  const [launchProgress, setLaunchProgress] = useState(0);
  const [isVerifyingShield, setIsVerifyingShield] = useState(false);
  const [dockExpanded, setDockExpanded] = useState(true);
  const [isMuted, setIsMuted] = useState(false);
  const [celebrationActive, setCelebrationActive] = useState(false);
  const [toast, setToast] = useState<ToastNotice | null>(null);
  const [externalPopSignal, setExternalPopSignal] = useState<{
    id: string;
    nonce: number;
    brokeShield?: boolean;
  } | null>(null);
  const [externalShieldHitSignal, setExternalShieldHitSignal] = useState<{
    id: string;
    hits: number;
    nonce: number;
  } | null>(null);

  const toastTimerRef = useRef<number | null>(null);
  const shieldTimerRef = useRef<number | null>(null);
  const shieldPendingRef = useRef<boolean>(false);
  const launchTimersRef = useRef<number[]>([]);
  const myBubblesRef = useRef<BubbleItem[]>(myBubbles);
  const sessionRef = useRef<UserSession>(session);
  const syncStateRef = useRef<CloudSyncState>(syncState);
  const prevRemoteSnapshotRef = useRef<Map<string, BubbleItem>>(new Map());
  const prevMySnapshotRef = useRef<Map<string, BubbleItem>>(new Map());
  const markedExpiredIdsRef = useRef<Set<string>>(new Set());

  myBubblesRef.current = myBubbles;
  sessionRef.current = session;
  syncStateRef.current = syncState;

  // Persist user profile preferences (name, category, pop score)
  useEffect(() => {
    saveUserSession(session);
  }, [session]);

  const showToast = useCallback(
    (message: string, tone: ToastNotice['tone'] = 'neutral') => {
      if (toastTimerRef.current) {
        window.clearTimeout(toastTimerRef.current);
      }
      setToast({ id: createId('toast'), message, tone });
      toastTimerRef.current = window.setTimeout(() => {
        setToast(null);
      }, 2800);
    },
    []
  );

  // Cleanup timers on unmount
  useEffect(() => {
    return () => {
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
      if (shieldTimerRef.current) window.clearTimeout(shieldTimerRef.current);
      launchTimersRef.current.forEach((id) => window.clearTimeout(id));
    };
  }, []);

  // Automatic plug-and-play Firebase Firestore live sync when real keys are configured
  useEffect(() => {
    if (!isFirebaseConfigured) return;

    const myPlayerId = sessionRef.current.playerId;

    // 1. Live active flying bubbles across all players (immediate initial snapshot, never skipped)
    const unsubscribeActive = subscribeToLiveBubbles(
      (liveItems) => {
        setSyncState('connected');
        const now = Date.now();
        const prevMap = prevRemoteSnapshotRef.current;

        const stillFlyingOthers: BubbleItem[] = [];

        for (const item of liveItems) {
          if (item.ownerId === myPlayerId) continue;

          const elapsedSeconds = Math.max(0, (now - item.launchedAt) / 1000);
          if (elapsedSeconds >= 30) {
            // Flight already finished — ignore locally (never trigger redundant writes for other owners)
            continue;
          }

          // Detect live 4-tap shield hits on other players' bubbles
          const prev = prevMap.get(item.id);
          if (
            prev &&
            item.status === 'shielded' &&
            (item.shieldHits ?? 0) > (prev.shieldHits ?? 0)
          ) {
            setExternalShieldHitSignal({
              id: item.id,
              hits: item.shieldHits ?? 1,
              nonce: Date.now(),
            });
          }

          stillFlyingOthers.push(item);
        }

        const cappedOthers = stillFlyingOthers.slice(0, MAX_ACTIVE_SKY_BUBBLES);
        const nextRemoteMap = new Map<string, BubbleItem>();
        for (const item of cappedOthers) {
          nextRemoteMap.set(item.id, item);
        }
        prevRemoteSnapshotRef.current = nextRemoteMap;
        setRemoteBubbles(cappedOthers);
      },
      () => {
        setSyncState('permission_denied');
      }
    );

    // 2. Current player's own 4 round bubbles (keeps floating, shielded, saved, and popped synced)
    const unsubscribeMine = subscribeToMyRoundBubbles(
      myPlayerId,
      (myDocs) => {
        setSyncState('connected');
        const now = Date.now();
        const prevMap = prevMySnapshotRef.current;

        // Normalize any already-expired active own bubbles (e.g. after reload) so they never restart
        const normalized = myDocs.slice(0, 4).map((item): BubbleItem => {
          const elapsedSeconds = Math.max(0, (now - item.launchedAt) / 1000);
          if (
            (item.status === 'floating' || item.status === 'shielded') &&
            elapsedSeconds >= 30
          ) {
            if (!markedExpiredIdsRef.current.has(item.id)) {
              markedExpiredIdsRef.current.add(item.id);
              void markBubbleSavedInFirestore(item.id, item.ownerId, myPlayerId);
            }
            return { ...item, status: 'saved', saved: true, active: false };
          }
          return item;
        });

        // Detect live pops and 4-tap shield hits coming from other real players on my bubbles
        if (prevMap.size > 0) {
          for (const item of normalized) {
            const prev = prevMap.get(item.id);
            if (!prev) continue;

            if (
              item.status === 'shielded' &&
              (item.shieldHits ?? 0) > (prev.shieldHits ?? 0)
            ) {
              const hits = item.shieldHits ?? 1;
              setExternalShieldHitSignal({ id: item.id, hits, nonce: Date.now() });
              soundEngine.playShieldClink(hits);
              showToast(
                hits === 3
                  ? '🛡️ Someone hit your shield (3/4 — 1 tap left!)'
                  : `🛡️ Someone hit your shield (${hits}/4)`,
                'gold'
              );
            }

            if (prev.status !== 'popped' && item.status === 'popped') {
              const brokeShield = prev.status === 'shielded';
              setExternalPopSignal({ id: item.id, nonce: Date.now(), brokeShield });
              if (brokeShield) {
                soundEngine.playShieldShatter();
              }
              soundEngine.playBubblePop();
              showToast(
                brokeShield
                  ? `💥 ${item.poppedBy ?? 'A player'} broke through your shield!`
                  : `💥 ${item.poppedBy ?? 'A player'} popped your "${item.message}" bubble!`,
                'warning'
              );
            }
          }
        }

        const nextMyMap = new Map<string, BubbleItem>();
        for (const item of normalized) {
          nextMyMap.set(item.id, item);
        }
        prevMySnapshotRef.current = nextMyMap;

        const orderedMine = [...normalized].sort(
          (a, b) => (a.slotIndex ?? 0) - (b.slotIndex ?? 0)
        );
        setMyBubbles(orderedMine);
        setSession((prev) => ({
          ...prev,
          shieldUsedInRound:
            prev.shieldUsedInRound || orderedMine.some((b) => b.status === 'shielded'),
        }));
      },
      () => {
        setSyncState('permission_denied');
      }
    );

    return () => {
      unsubscribeActive();
      unsubscribeMine();
    };
  }, [showToast]);

  const handleToggleMute = () => {
    const next = !isMuted;
    setIsMuted(next);
    soundEngine.setMuted(next);
    showToast(next ? 'Sound muted' : 'Sound effects enabled', 'neutral');
  };

  const handleLaunchFourBubbles = useCallback(
    (messages: string[], category: BubbleCategory, senderName: string) => {
      launchTimersRef.current.forEach((id) => window.clearTimeout(id));
      launchTimersRef.current = [];
      if (shieldTimerRef.current) {
        window.clearTimeout(shieldTimerRef.current);
        shieldTimerRef.current = null;
      }
      shieldPendingRef.current = false;
      setIsVerifyingShield(false);

      // Clear previous round's bubbles and quietly auto-clean own expired bubbles (>2 min old) in background
      if (syncStateRef.current === 'connected') {
        const currentIds = myBubblesRef.current.map((b) => b.id);
        if (currentIds.length > 0) {
          void deleteBubblesFromFirestore(currentIds);
        }
        void cleanupExpiredOwnerBubblesInFirestore(sessionRef.current.playerId, currentIds);
      }

      const nextRoundId = createId('round');
      setSession((prev) => ({
        ...prev,
        displayName: senderName,
        challengeCategory: category,
        shieldUsedInRound: false,
        roundId: nextRoundId,
      }));
      setMyBubbles([]);
      setIsLaunching(true);
      setLaunchProgress(0);
      showToast('🚀 Launching 4 bubbles — 1 second apart!', 'gold');

      // Strict 1-second staggered interval: 1s, 2s, 3s, 4s
      messages.slice(0, 4).forEach((msg, index) => {
        const stepNumber = index + 1;
        const timerId = window.setTimeout(() => {
          const newBubble = createUserBubble({
            ownerId: sessionRef.current.playerId,
            senderName,
            message: msg,
            category,
            slotIndex: stepNumber,
          });

          if (syncStateRef.current === 'connected') {
            // Firestore onSnapshot with local latency compensation updates myBubbles automatically;
            // fall back cleanly to local state if a write fails
            void launchBubbleToFirestore(newBubble).then((docId) => {
              if (!docId) {
                setMyBubbles((prev) => [...prev, newBubble]);
              }
            });
          } else {
            setMyBubbles((prev) => [...prev, newBubble]);
          }

          setLaunchProgress(stepNumber);
          soundEngine.playLaunchChime(index);

          if (stepNumber === 4) {
            setIsLaunching(false);
            setDockExpanded(false);
            showToast('✨ All 4 bubbles launched into the 2027 sky!', 'emerald');
          }
        }, stepNumber * 1000);

        launchTimersRef.current.push(timerId);
      });
    },
    [showToast]
  );

  const handleResetRound = useCallback(() => {
    launchTimersRef.current.forEach((id) => window.clearTimeout(id));
    launchTimersRef.current = [];
    if (shieldTimerRef.current) {
      window.clearTimeout(shieldTimerRef.current);
      shieldTimerRef.current = null;
    }
    shieldPendingRef.current = false;
    setIsVerifyingShield(false);
    if (syncStateRef.current === 'connected' && myBubblesRef.current.length > 0) {
      void deleteBubblesFromFirestore(myBubblesRef.current.map((b) => b.id));
    }
    clearStaleLocalBubbles();
    setIsLaunching(false);
    setLaunchProgress(0);
    setMyBubbles([]);
    setSession((prev) => ({
      ...prev,
      shieldUsedInRound: false,
      roundId: createId('round'),
    }));
    showToast('Session bubbles cleared — ready for a fresh launch!', 'neutral');
  }, [showToast]);

  const handleHitOtherShieldedBubble = useCallback(
    (bubble: BubbleItem, nextHits: number) => {
      setRemoteBubbles((prev) =>
        prev.map((b) => (b.id === bubble.id ? { ...b, shieldHits: nextHits } : b))
      );
      if (syncStateRef.current === 'connected') {
        recordShieldHitInFirestore(bubble.id, nextHits);
      }
      if (nextHits === 3) {
        showToast('🛡️ Shield hit: 3/4 — 1 tap left!', 'gold');
      } else {
        showToast(`🛡️ Shield hit: ${nextHits}/4`, 'neutral');
      }
    },
    [showToast]
  );

  const handlePopOtherBubble = useCallback(
    (bubble: BubbleItem, brokeShield = false) => {
      const actor = sessionRef.current.displayName.trim() || 'Someone';
      setRemoteBubbles((prev) => prev.filter((b) => b.id !== bubble.id));
      if (syncStateRef.current === 'connected') {
        void popBubbleInFirestore(bubble.id, actor, brokeShield);
      }
      setSession((prev) => ({
        ...prev,
        bubblesPoppedByUser: prev.bubblesPoppedByUser + 1,
      }));
      if (brokeShield) {
        const displayActor = sessionRef.current.displayName.trim() || 'You';
        showToast(`💥 ${displayActor} broke through ${bubble.senderName}'s shield!`, 'gold');
        return;
      }
      const noun = bubble.category === 'wish' ? 'wish' : '4wish2027 bubble';
      showToast(`💥 You popped ${bubble.senderName}'s ${noun}!`, 'neutral');
    },
    [showToast]
  );

  const handleTapOwnBubble = useCallback(() => {
    showToast('🔒 You cannot pop your own bubble!', 'warning');
  }, [showToast]);

  const handleBubbleEscapedTop = useCallback(
    (bubble: BubbleItem) => {
      if (bubble.ownerId === sessionRef.current.playerId) {
        const currentMine = myBubblesRef.current;
        const target = currentMine.find((b) => b.id === bubble.id);
        if (!target || target.status === 'saved' || target.status === 'popped') return;

        const updatedMine: BubbleItem[] = currentMine.map((b) =>
          b.id === bubble.id
            ? { ...b, status: 'saved', saved: true, active: false, savedAt: Date.now() }
            : b
        );
        myBubblesRef.current = updatedMine;
        setMyBubbles(updatedMine);

        if (
          syncStateRef.current === 'connected' &&
          !markedExpiredIdsRef.current.has(bubble.id)
        ) {
          markedExpiredIdsRef.current.add(bubble.id);
          void markBubbleSavedInFirestore(
            bubble.id,
            bubble.ownerId,
            sessionRef.current.playerId
          );
        }

        const savedCountNow = updatedMine.filter((b) => b.status === 'saved').length;
        const poppedCountNow = updatedMine.filter((b) => b.status === 'popped').length;
        const flyingCountNow = updatedMine.filter(
          (b) => b.status === 'floating' || b.status === 'shielded'
        ).length;
        const bubbleNum = target.slotIndex ?? savedCountNow;
        const allFourResolved = updatedMine.length === 4 && flyingCountNow === 0;

        if (allFourResolved) {
          if (savedCountNow >= 2 && poppedCountNow < 3) {
            soundEngine.playVictoryChime();
            showToast(
              `🎉 ${savedCountNow}/4 Bubbles Saved! You beat the Black Hole 4 Challenge`,
              'emerald'
            );
          } else {
            soundEngine.playBubbleSavedChime(savedCountNow);
            showToast(`Only ${savedCountNow}/4 escaped — try again or share!`, 'warning');
          }
        } else {
          soundEngine.playBubbleSavedChime(savedCountNow);
          showToast(
            `✨ Bubble #${bubbleNum} escaped safely! (${savedCountNow}/4 Saved)`,
            'emerald'
          );
        }
        return;
      }

      // Another player's bubble crossed the top edge — remove locally only (owner handles Firestore write)
      setRemoteBubbles((prev) => prev.filter((b) => b.id !== bubble.id));
    },
    [showToast]
  );

  const handleUnlockGoldenShield = useCallback((): boolean => {
    if (sessionRef.current.shieldUsedInRound) return false;
    const candidate = myBubblesRef.current.find((b) => b.status === 'floating');
    if (!candidate) return false;

    setMyBubbles((prev) =>
      prev.map((b) =>
        b.id === candidate.id ? { ...b, status: 'shielded', shieldHits: 0 } : b
      )
    );
    if (syncStateRef.current === 'connected') {
      void activateShieldInFirestore(candidate.id);
    }
    setSession((prev) => ({ ...prev, shieldUsedInRound: true }));
    return true;
  }, []);

  const allSkyBubbles = useMemo(() => {
    const activeMine = myBubbles.filter(
      (b) => b.status === 'floating' || b.status === 'shielded'
    );
    const remainingSlots = Math.max(0, MAX_ACTIVE_SKY_BUBBLES - activeMine.length);
    const activeOthers = remoteBubbles
      .filter((b) => b.status === 'floating' || b.status === 'shielded')
      .slice(0, remainingSlots);
    return [...activeOthers, ...activeMine];
  }, [remoteBubbles, myBubbles]);

  const savedMyBubblesCount = useMemo(
    () => myBubbles.filter((b) => b.status === 'saved').length,
    [myBubbles]
  );

  const flyingMyBubblesCount = useMemo(
    () => myBubbles.filter((b) => b.status === 'floating' || b.status === 'shielded').length,
    [myBubbles]
  );

  const poppedMyBubblesCount = useMemo(
    () => myBubbles.filter((b) => b.status === 'popped').length,
    [myBubbles]
  );

  const isRoundFinished = myBubbles.length === 4 && flyingMyBubblesCount === 0;

  const canUnlockShield = useMemo(
    () =>
      !session.shieldUsedInRound &&
      myBubbles.some((b) => b.status === 'floating'),
    [session.shieldUsedInRound, myBubbles]
  );

  const whatsappShareUrl = useMemo(() => {
    const shareHref = typeof window !== 'undefined' ? window.location.href : '';
    const text = encodeURIComponent(
      isRoundFinished && savedMyBubblesCount >= 2
        ? `🎉 ${savedMyBubblesCount}/4 of my 4wish2027 bubbles escaped safely! I beat the Black Hole 4 Challenge! Can your 4 bubbles survive 2027? ${shareHref}`
        : `🫧 I'm playing 4wish2027: Black Hole 4 Challenge! ${savedMyBubblesCount}/4 of my 2027 bubbles escaped safely (${flyingMyBubblesCount} still flying). Can your 4 bubbles survive 2027? ${shareHref}`
    );
    return `https://api.whatsapp.com/send?text=${text}`;
  }, [isRoundFinished, savedMyBubblesCount, flyingMyBubblesCount]);

  /**
   * Unified WhatsApp Share-for-Shield handler used by both the top-right header pill,
   * the bottom Launch Dock button, and the Status tab CTA.
   * Opens WhatsApp (`https://api.whatsapp.com/send?text=...`) first, then runs a
   * 6-second share verification before activating the Golden Shield on 1 flying bubble.
   */
  const handleShareForShield = useCallback(
    (e?: React.MouseEvent<HTMLElement>) => {
      if (sessionRef.current.shieldUsedInRound) {
        e?.preventDefault();
        showToast('🛡️ Golden Shield is already active for this round!', 'gold');
        return;
      }

      if (shieldPendingRef.current) {
        e?.preventDefault();
        showToast('⏳ Verifying your WhatsApp share...', 'gold');
        return;
      }

      const hasFlyingCandidate = myBubblesRef.current.some((b) => b.status === 'floating');
      if (!hasFlyingCandidate) {
        e?.preventDefault();
        showToast(
          myBubblesRef.current.length === 0
            ? 'Launch your 4 bubbles first to shield one!'
            : 'No flying bubbles left to shield in this round!',
          'neutral'
        );
        return;
      }

      // Let the native <a href="https://api.whatsapp.com/send?text=..." target="_blank">
      // open WhatsApp first, then show verifying state and activate after 6 seconds.
      shieldPendingRef.current = true;
      window.setTimeout(() => {
        if (shieldPendingRef.current) {
          setIsVerifyingShield(true);
          showToast('📤 Share on WhatsApp — verifying shield (6s)...', 'gold');
        }
      }, 60);

      shieldTimerRef.current = window.setTimeout(() => {
        shieldTimerRef.current = null;
        setIsVerifyingShield(false);
        const unlocked = handleUnlockGoldenShield();
        if (unlocked) {
          soundEngine.playShieldUnlock();
          showToast('🛡️ Share verified! Golden Shield active (4 taps to break).', 'gold');
        } else {
          shieldPendingRef.current = false;
          showToast('✨ Your bubbles already finished their flight!', 'neutral');
        }
      }, 6000);
    },
    [handleUnlockGoldenShield, showToast]
  );

  const isTwilightChrome = activeTab === 'countdown' && celebrationActive;

  const navItems: { id: AppTab; label: string; icon: React.ComponentType<{ className?: string }> }[] =
    [
      { id: 'home', label: 'Home', icon: Sparkles },
      { id: 'status', label: 'Status', icon: Trophy },
      { id: 'countdown', label: 'Countdown', icon: Clock },
      { id: 'about', label: 'About', icon: Info },
    ];

  return (
    <div className="sky-backdrop relative h-[100dvh] w-full overflow-hidden">
      {/* Minimal Floating Top Header — compact on narrow 360px–390px mobile viewports */}
      <header className="pointer-events-none fixed inset-x-0 top-0 z-40 flex h-[50px] w-full max-w-full items-center justify-between gap-1 px-2.5 pt-2 sm:h-[58px] sm:gap-2 sm:px-6">
        <button
          type="button"
          onClick={() => setActiveTab('home')}
          className={`font-editorial pointer-events-auto flex h-7 shrink-0 items-center rounded-full px-2 py-1 text-[14px] font-semibold tracking-[0.02em] transition whitespace-nowrap sm:h-9 sm:px-3.5 sm:py-1.5 sm:text-[19px] ${
            isTwilightChrome
              ? 'glass-dark text-white'
              : 'glass-surface text-[#1A1D24]'
          }`}
        >
          <span className={isTwilightChrome ? 'text-amber-200' : 'text-[#A47218]'}>4</span>
          <span>wish</span>
          <span className={isTwilightChrome ? 'text-amber-200' : 'text-[#A47218]'}>2027</span>
        </button>

        <div className="pointer-events-auto flex min-w-0 items-center gap-1 sm:gap-1.5">
          {/* Compact Home Screen WhatsApp Share & Shield Pill Button */}
          {activeTab === 'home' &&
            (session.shieldUsedInRound ? (
              <button
                type="button"
                disabled
                aria-disabled="true"
                className="flex h-7 shrink-0 cursor-default items-center gap-1 rounded-full border border-emerald-300/60 bg-emerald-50/90 px-2 py-1 text-[11px] font-medium tracking-[0.01em] text-emerald-800 whitespace-nowrap sm:h-9 sm:px-3 sm:py-1.5 sm:text-[12px]"
              >
                <Shield className="h-3 w-3 shrink-0 text-emerald-600 sm:h-3.5 sm:w-3.5" />
                <span>Shielded ✓</span>
              </button>
            ) : isVerifyingShield ? (
              <button
                type="button"
                disabled
                aria-disabled="true"
                className="btn-champagne flex h-7 shrink-0 cursor-wait items-center gap-1 rounded-full px-2 py-1 text-[11px] font-medium tracking-[0.01em] opacity-85 whitespace-nowrap sm:h-9 sm:px-3 sm:py-1.5 sm:text-[12px]"
              >
                <Shield className="h-3 w-3 shrink-0 animate-pulse text-[#9A6B16] sm:h-3.5 sm:w-3.5" />
                <span>Verifying…</span>
              </button>
            ) : canUnlockShield ? (
              <a
                href={whatsappShareUrl}
                target="_blank"
                rel="noopener noreferrer"
                onClick={handleShareForShield}
                className="btn-champagne flex h-7 shrink-0 items-center gap-1 rounded-full px-2 py-1 text-[11px] font-medium tracking-[0.01em] transition active:scale-[0.97] whitespace-nowrap sm:h-9 sm:px-3 sm:py-1.5 sm:text-[12px]"
              >
                <Shield className="h-3 w-3 shrink-0 text-[#9A6B16] sm:h-3.5 sm:w-3.5" />
                <span>
                  <span className="hidden min-[400px]:inline">Share &amp; </span>Shield
                </span>
              </a>
            ) : (
              <button
                type="button"
                onClick={handleShareForShield}
                className="btn-champagne flex h-7 shrink-0 items-center gap-1 rounded-full px-2 py-1 text-[11px] font-medium tracking-[0.01em] opacity-75 transition active:scale-[0.97] whitespace-nowrap sm:h-9 sm:px-3 sm:py-1.5 sm:text-[12px]"
              >
                <Shield className="h-3 w-3 shrink-0 text-[#9A6B16] sm:h-3.5 sm:w-3.5" />
                <span>
                  <span className="hidden min-[400px]:inline">Share &amp; </span>Shield
                </span>
              </button>
            ))}

          <button
            type="button"
            onClick={() => setActiveTab('status')}
            className={`flex h-7 shrink-0 items-center gap-1 rounded-full px-2 py-1 text-[11px] font-medium tabular-nums transition active:scale-[0.98] whitespace-nowrap sm:h-9 sm:px-3 sm:py-1.5 sm:text-[12.5px] ${
              isTwilightChrome
                ? 'glass-dark text-white'
                : 'glass-surface text-[#1A1D24]'
            }`}
          >
            <span>
              Safe: {savedMyBubblesCount}/4{' '}
              {myBubbles.length === 0
                ? '⚪'
                : savedMyBubblesCount >= 2
                  ? '🟢'
                  : poppedMyBubblesCount >= 3 || isRoundFinished
                    ? '🔴'
                    : '🟡'}
            </span>
          </button>

          <button
            type="button"
            onClick={handleToggleMute}
            aria-label={isMuted ? 'Unmute sound effects' : 'Mute sound effects'}
            className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full transition active:scale-95 sm:h-9 sm:w-9 ${
              isTwilightChrome
                ? 'glass-dark text-slate-200 hover:text-white'
                : 'glass-surface text-[#525B6B] hover:text-[#1A1D24]'
            }`}
          >
            {isMuted ? (
              <VolumeX className="h-3 w-3 sm:h-3.5 sm:w-3.5" />
            ) : (
              <Volume2 className="h-3 w-3 sm:h-3.5 sm:w-3.5" />
            )}
          </button>
        </div>
      </header>

      {/* Light Warm-Cream / Pure-White Compact Frosted Toast Notification */}
      <div
        aria-live="polite"
        className="pointer-events-none fixed inset-x-0 top-[62px] z-50 flex justify-center px-4"
      >
        <div
          className={`toast-cream max-w-[88vw] sm:max-w-sm rounded-full px-3 py-1.5 text-xs font-medium tracking-[0.01em] transition-all duration-200 ${
            toast
              ? 'translate-y-0 scale-100 opacity-100'
              : '-translate-y-2 scale-95 opacity-0'
          } ${
            toast?.tone === 'gold'
              ? '!border-amber-300/80'
              : toast?.tone === 'warning'
                ? '!border-rose-200/90'
                : toast?.tone === 'emerald'
                  ? '!border-emerald-200/90'
                  : ''
          }`}
        >
          <p className="truncate text-[#1A1D24]">{toast?.message ?? ''}</p>
        </div>
      </div>

      {/* Active Tab Content Viewport — keep BubbleSkyTab mounted so flying bubbles finish rising smoothly even while viewing Status */}
      <main className="h-full w-full">
        <div className={activeTab === 'home' ? 'h-full w-full' : 'hidden'}>
          <BubbleSkyTab
            bubbles={allSkyBubbles}
            playerId={session.playerId}
            displayName={session.displayName}
            onDisplayNameChange={(name) =>
              setSession((prev) => ({ ...prev, displayName: name }))
            }
            category={session.challengeCategory}
            onCategoryChange={(cat) =>
              setSession((prev) => ({ ...prev, challengeCategory: cat }))
            }
            hasActiveRound={myBubbles.length > 0}
            savedCount={savedMyBubblesCount}
            flyingCount={flyingMyBubblesCount}
            isRoundFinished={isRoundFinished}
            totalMyBubbles={Math.max(4, myBubbles.length)}
            shieldUsedInRound={session.shieldUsedInRound}
            isVerifyingShield={isVerifyingShield}
            canUnlockShield={canUnlockShield}
            whatsappShareUrl={whatsappShareUrl}
            onShareForShield={handleShareForShield}
            isLaunching={isLaunching}
            launchProgress={launchProgress}
            onLaunch={handleLaunchFourBubbles}
            onResetRound={handleResetRound}
            onPopOtherBubble={handlePopOtherBubble}
            onHitOtherShieldedBubble={handleHitOtherShieldedBubble}
            onTapOwnBubble={handleTapOwnBubble}
            onBubbleEscapedTop={handleBubbleEscapedTop}
            externalPopSignal={externalPopSignal}
            externalShieldHitSignal={externalShieldHitSignal}
            dockExpanded={dockExpanded}
            onToggleDock={() => setDockExpanded((prev) => !prev)}
          />
        </div>

        {activeTab === 'status' && (
          <StatusTab
            playerName={session.displayName}
            category={session.challengeCategory}
            myBubbles={myBubbles}
            bubblesPoppedByUser={session.bubblesPoppedByUser}
            shieldUsedInRound={session.shieldUsedInRound}
            isVerifyingShield={isVerifyingShield}
            whatsappShareUrl={whatsappShareUrl}
            onShareForShield={handleShareForShield}
            onResetRound={handleResetRound}
            onGoToSky={() => {
              setActiveTab('home');
              setDockExpanded(true);
            }}
            onNotify={showToast}
          />
        )}

        {activeTab === 'countdown' && (
          <CountdownTab
            celebrationActive={celebrationActive}
            onToggleCelebration={setCelebrationActive}
            onNotify={showToast}
          />
        )}

        {activeTab === 'about' && (
          <AboutTab
            onNotify={showToast}
            syncState={syncState}
          />
        )}
      </main>

      {/* Sleek Floating Frosted Glass 4-Tab Bottom Navigation Bar */}
      <nav
        aria-label="Primary navigation"
        className="pointer-events-none fixed inset-x-0 bottom-3 z-40 flex justify-center px-3 sm:px-4"
      >
        <div
          className={`pointer-events-auto grid w-full max-w-[440px] grid-cols-4 items-center rounded-[26px] p-1.5 transition-all duration-500 ${
            isTwilightChrome ? 'glass-dark' : 'glass-surface-strong'
          }`}
        >
          {navItems.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                aria-current={isActive ? 'page' : undefined}
                className={`flex min-h-[48px] flex-col items-center justify-center gap-0.5 rounded-[20px] px-1 py-1 transition-all duration-150 active:scale-95 whitespace-nowrap ${
                  isActive
                    ? isTwilightChrome
                      ? 'bg-white/15 text-amber-200'
                      : 'bg-[#FFF6E0]/90 text-[#9A6B16]'
                    : isTwilightChrome
                      ? 'text-slate-300 hover:text-white'
                      : 'text-[#525B6B] hover:text-[#1A1D24]'
                }`}
              >
                <Icon className={`h-[18px] w-[18px] ${isActive ? 'stroke-[2]' : 'stroke-[1.6]'}`} />
                <span className="text-[10.5px] font-medium tracking-[0.015em]">{tab.label}</span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
