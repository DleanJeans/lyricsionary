import { vi } from 'vitest';

// Some library mocks (e.g. @react-native-async-storage/async-storage/jest/async-storage-mock) call the global `jest`
(globalThis as any).jest = vi;
