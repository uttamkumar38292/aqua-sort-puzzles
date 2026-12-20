import { createCrazyGamesAdapter } from './platform/crazygames';
import type { AdRequestOptions, AdResult, PauseHooks } from './platform/types';

export type {
  AdError as CrazyGamesAdError,
  AdRequestOptions,
  AdResult,
  AdType as CrazyGamesAdType,
  PauseHooks as CrazyGamesPauseHooks,
} from './platform/types';
export type { CrazyGamesAdCallbacks, CrazyGamesSDK } from './platform/crazygames';

const adapter = createCrazyGamesAdapter();

export function setCrazyGamesPauseHooks(hooks: PauseHooks): void {
  adapter.setPauseHooks(hooks);
}

export function isCrazyGamesReady(): boolean {
  return adapter.isReady();
}

export function isCrazyGamesAdInProgress(): boolean {
  return adapter.isAdInProgress();
}

export function isCrazyGamesGameplayActive(): boolean {
  return adapter.isGameplayActive();
}

export function initCrazyGames(): Promise<boolean> {
  return adapter.init();
}

export function gameplayStart(): void {
  adapter.gameplayStart();
}

export function gameplayStop(): void {
  adapter.gameplayStop();
}

export function loadingStart(): void {
  adapter.loadingStart();
}

export function loadingStop(): void {
  adapter.loadingStop();
}

export function happytime(): void {
  adapter.happyTime();
}

export function showMidgameAd(options?: AdRequestOptions): Promise<AdResult> {
  return adapter.showMidgameAd(options);
}

export function showRewardedAd(options?: AdRequestOptions): Promise<AdResult> {
  return adapter.showRewardedAd(options);
}
