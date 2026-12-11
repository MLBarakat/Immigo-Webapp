import { describe, expect, it } from 'vitest';
import { micFailureCase } from '../micFailureCopy';

describe('microphone failure copy cases', () => {
  it.each([
    ['MicPermissionTimeoutError', 'blocked'],
    ['NotAllowedError', 'blocked'],
    ['SecurityError', 'blocked'],
    ['NotFoundError', 'device'],
    ['DevicesNotFoundError', 'device'],
    ['NotReadableError', 'device'],
    ['TrackStartError', 'device'],
    ['MicSetupTimeoutError', 'startFailed'],
    ['AbortError', 'startFailed'],
    ['OverconstrainedError', 'startFailed'],
    [undefined, 'startFailed'],
    ['UnexpectedError', 'startFailed'],
  ] as const)('maps %s to the %s case', (name, expected) => {
    expect(micFailureCase(name)).toBe(expected);
  });
});
