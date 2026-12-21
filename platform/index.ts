export type AdResult = { ok: boolean; rewarded?: boolean };
export type AdError = { code?: string; message?: string };
export type AdRequestOptions = Record<string, unknown>;
export type AdType = 'midgame' | 'rewarded';
export type PauseHooks = { onPause?: () => void; onResume?: () => void };

const adapter = {
  id: 'crazygames',
  init: async () => true,
  isReady: () => true,
  isAdInProgress: () => false,
  isGameplayActive: () => true,
  setPauseHooks: (_hooks: PauseHooks) => {},
  loadingStart: () => {},
  loadingStop: () => {},
  gameplayStart: () => {},
  gameplayStop: () => {},
  happyTime: () => {},
  showMidgameAd: async (_opts?: AdRequestOptions): Promise<AdResult> => ({ ok: true }),
  showRewardedAd: async (_opts?: AdRequestOptions): Promise<AdResult> => ({ ok: true, rewarded: true }),
};

export const getPlatformAdapter = () => adapter;
export const createCrazyGamesAdapter = () => adapter;
