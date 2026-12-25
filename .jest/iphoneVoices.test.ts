import { beforeEach, expect, it, vi } from 'vitest';

const device = vi.hoisted(() => ({ OS: 'ios' }));
const getAvailableVoicesAsync = vi.hoisted(() => vi.fn(async () => [{ language: 'fr-FR' }]));
vi.mock('react-native', () => ({ Platform: device }));
vi.mock('expo', () => ({ requireOptionalNativeModule: () => ({}) }));
vi.mock('../src/utils/volumeWarning', () => ({ warnIfQuiet: vi.fn() }));

/** textToSpeech loads expo-speech with require, which vi.mock doesn't reach */
const Module = require('node:module');
const load = Module._load;
Module._load = (id: string, ...rest: unknown[]) => (id === 'expo-speech' ? { getAvailableVoicesAsync } : load(id, ...rest));

beforeEach(() => {
  vi.resetModules();
  getAvailableVoicesAsync.mockClear();
});

it("never asks an iPhone for its voices, which would hold up the fonts, and still knows what it speaks", async () => {
  device.OS = 'ios';
  const { canSpeak } = await import('../src/services/textToSpeech');
  expect(await Promise.all(['de', 'fr', 'ja', 'zh-CN', 'zh-HK'].map(canSpeak))).toEqual([true, true, true, true, true]);
  expect(await canSpeak('eo')).toBe(false);
  expect(getAvailableVoicesAsync).not.toHaveBeenCalled();
});

it('asks an Android phone', async () => {
  device.OS = 'android';
  const { canSpeak } = await import('../src/services/textToSpeech');
  expect(await canSpeak('fr')).toBe(true);
  expect(await canSpeak('de')).toBe(false);
  expect(getAvailableVoicesAsync).toHaveBeenCalledTimes(1);
});
