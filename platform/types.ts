export type AdError = { code?: string; message?: string };
export type AdRequestOptions = Record<string, unknown>;
export type AdResult = { ok: boolean; rewarded?: boolean; error?: AdError };
export type AdType = 'midgame' | 'rewarded';
export type PauseHooks = { onPause?: () => void; onResume?: () => void };
