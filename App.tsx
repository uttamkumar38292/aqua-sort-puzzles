import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { getPlatformAdapter, type AdResult } from './platform';

export type RewardedActionType = 'hint' | 'undo' | 'extra_bottle' | 'revive';

export interface AquaSortPlatformAppProps {
  onPauseGame?: () => void;
  onResumeGame?: () => void;
  onRewardGranted?: (action: RewardedActionType) => void;
  onRewardDenied?: (action: RewardedActionType, result: AdResult) => void;
  /** Optional audio context getter so ads automatically mute/suspend Web Audio. */
  getAudioContext?: () => AudioContext | null;
}

const MIDGAME_COOLDOWN_MS = 50_000;
const MIN_LEVELS_BETWEEN_MIDGAME = 2;
const LOADING_FAILSAFE_MS = 1_500;

export default function App({
  onPauseGame,
  onResumeGame,
  onRewardGranted,
  onRewardDenied,
  getAudioContext,
}: AquaSortPlatformAppProps) {
  const platform = useMemo(() => getPlatformAdapter(), []);
  const [sdkReady, setSdkReady] = useState(false);
  const [adBusy, setAdBusy] = useState(false);
  const [isLoaded, setIsLoaded] = useState(false);

  const actionLockRef = useRef(false);
  const pausedMediaRef = useRef<HTMLMediaElement[]>([]);
  const levelsSinceAdRef = useRef(0);
  const loadingStoppedRef = useRef(false);

  const pauseAllAudioAndMedia = useCallback(() => {
    try {
      const ctx = getAudioContext?.();
      if (ctx && ctx.state === 'running') {
        void ctx.suspend().catch(() => {});
      }
    } catch {
      // Ignore audio suspend errors
    }

    const activeMedia: HTMLMediaElement[] = [];
    document.querySelectorAll('audio, video').forEach((node) => {
      const el = node as HTMLMediaElement;
      if (!el.paused) {
        activeMedia.push(el);
        el.muted = true;
        try {
          el.pause();
        } catch {
          // Ignore media pause errors
        }
      }
    });
    pausedMediaRef.current = activeMedia;
    onPauseGame?.();
  }, [getAudioContext, onPauseGame]);

  const resumeAllAudioAndMedia = useCallback(() => {
    if (document.hidden) return;
    try {
      const ctx = getAudioContext?.();
      if (ctx && ctx.state === 'suspended') {
        void ctx.resume().catch(() => {});
      }
    } catch {
      // Ignore audio resume errors
    }

    const toResume = pausedMediaRef.current;
    pausedMediaRef.current = [];
    toResume.forEach((el) => {
      el.muted = false;
      void el.play().catch(() => {});
    });
    onResumeGame?.();
  }, [getAudioContext, onResumeGame]);

  useEffect(() => {
    let mounted = true;
    let rafId = 0;
    let failsafeTimer = 0;

    const finishLoading = () => {
      if (loadingStoppedRef.current) return;
      loadingStoppedRef.current = true;
      platform.loadingStop();
      if (mounted) setIsLoaded(true);
    };

    platform.setPauseHooks({
      onPause: pauseAllAudioAndMedia,
      onResume: resumeAllAudioAndMedia,
    });

    platform.loadingStart();

    // Prevent accidental iframe scrolling from navigation keys
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)) return;
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(e.key)) {
        e.preventDefault();
      }
    };
    window.addEventListener('keydown', onKeyDown);

    // Failsafe so loading never gets stuck on slow font/network hosts
    failsafeTimer = window.setTimeout(() => {
      finishLoading();
    }, LOADING_FAILSAFE_MS);

    platform.init().then((ready) => {
      if (!mounted) return;
      setSdkReady(ready);

      const fontsReady =
        typeof document !== 'undefined' && 'fonts' in document
          ? (document as Document & { fonts: FontFaceSet }).fonts.ready.catch(() => undefined)
          : Promise.resolve();

      void fontsReady.then(() => {
        if (!mounted) return;
        rafId = window.requestAnimationFrame(() => {
          finishLoading();
          if (!document.hidden) {
            platform.gameplayStart();
          }
        });
      });
    });

    return () => {
      mounted = false;
      window.removeEventListener('keydown', onKeyDown);
      if (failsafeTimer) window.clearTimeout(failsafeTimer);
      if (rafId) window.cancelAnimationFrame(rafId);
      platform.gameplayStop();
    };
  }, [pauseAllAudioAndMedia, platform, resumeAllAudioAndMedia]);

  const handleMidgameBreak = useCallback(
    async (afterBreak?: () => void, enforceLevelCadence = true) => {
      if (actionLockRef.current || platform.isAdInProgress()) return;
      actionLockRef.current = true;
      setAdBusy(true);
      try {
        platform.gameplayStop();
        const result = await platform.showMidgameAd({
          minIntervalMs: MIDGAME_COOLDOWN_MS,
          minLevelsBetweenMidgame: enforceLevelCadence ? MIN_LEVELS_BETWEEN_MIDGAME : 0,
          levelsCompletedSinceLastAd: levelsSinceAdRef.current,
        });
        if (result.ok) {
          levelsSinceAdRef.current = 0;
        }
        afterBreak?.();
        if (!document.hidden) {
          platform.gameplayStart();
        }
      } finally {
        actionLockRef.current = false;
        setAdBusy(false);
      }
    },
    [platform]
  );

  const handleLevelComplete = useCallback(
    async (afterBreak?: () => void) => {
      levelsSinceAdRef.current += 1;
      platform.happyTime();
      await handleMidgameBreak(afterBreak, true);
    },
    [handleMidgameBreak, platform]
  );

  const handleRewardedAction = useCallback(
    async (action: RewardedActionType) => {
      if (actionLockRef.current || platform.isAdInProgress()) return;
      actionLockRef.current = true;
      setAdBusy(true);
      try {
        const result = await platform.showRewardedAd();
        if (result.ok && result.rewarded) {
          onRewardGranted?.(action);
        } else {
          onRewardDenied?.(action, result);
        }
      } finally {
        actionLockRef.current = false;
        setAdBusy(false);
      }
    },
    [onRewardDenied, onRewardGranted, platform]
  );

  return (
    <div
      className="fixed inset-0 flex h-[100dvh] w-full flex-col items-center justify-center overflow-hidden overscroll-none bg-[#060e1c] p-4 text-slate-100"
      data-platform={platform.id}
      data-platform-ready={sdkReady ? 'true' : 'false'}
      data-platform-loaded={isLoaded ? 'true' : 'false'}
      data-ad-busy={adBusy ? 'true' : 'false'}
    >
      <div className="w-full max-w-md rounded-2xl border border-slate-700/60 bg-slate-900/80 p-5 text-center shadow-xl">
        <h1 className="text-xl font-bold tracking-tight text-sky-300">Aqua Sort Puzzles</h1>
        <p className="mt-1 text-xs text-slate-400">
          {sdkReady
            ? `${platform.id.toUpperCase()} Adapter Ready`
            : `${platform.id.toUpperCase()} Preview / Safe Mode`}
        </p>
        <div className="mt-4 grid grid-cols-2 gap-2">
          <button
            type="button"
            disabled={adBusy}
            onClick={() => void handleRewardedAction('hint')}
            className="rounded-xl bg-sky-500/20 px-3 py-2 text-xs font-semibold text-sky-200 disabled:opacity-50"
          >
            Hint (Ad)
          </button>
          <button
            type="button"
            disabled={adBusy}
            onClick={() => void handleRewardedAction('undo')}
            className="rounded-xl bg-sky-500/20 px-3 py-2 text-xs font-semibold text-sky-200 disabled:opacity-50"
          >
            Undo (Ad)
          </button>
          <button
            type="button"
            disabled={adBusy}
            onClick={() => void handleRewardedAction('extra_bottle')}
            className="rounded-xl bg-emerald-500/20 px-3 py-2 text-xs font-semibold text-emerald-200 disabled:opacity-50"
          >
            +1 Bottle (Ad)
          </button>
          <button
            type="button"
            disabled={adBusy}
            onClick={() => void handleRewardedAction('revive')}
            className="rounded-xl bg-amber-500/20 px-3 py-2 text-xs font-semibold text-amber-200 disabled:opacity-50"
          >
            Revive (Ad)
          </button>
        </div>
        <div className="mt-3 grid grid-cols-2 gap-2">
          <button
            type="button"
            disabled={adBusy}
            onClick={() => void handleLevelComplete()}
            className="rounded-xl bg-emerald-600/25 px-3 py-2 text-xs font-semibold text-emerald-200 disabled:opacity-50"
          >
            Level Complete
          </button>
          <button
            type="button"
            disabled={adBusy}
            onClick={() => void handleMidgameBreak(undefined, false)}
            className="rounded-xl bg-slate-800 px-3 py-2 text-xs font-semibold text-slate-200 disabled:opacity-50"
          >
            Midgame Break
          </button>
        </div>
      </div>
    </div>
  );
}
