/**
 * The three user-facing microphone failure cases. Every browser/start error
 * name collapses onto one of these, so the composer never exposes a raw
 * technical name and never shows more than three kinds of guidance.
 */
export type MicFailureCase = 'blocked' | 'device' | 'startFailed';

/** Maps a getUserMedia / VAD start failure name onto its copy case. */
export function micFailureCase(errorName: string | null | undefined): MicFailureCase {
  switch (errorName) {
    case 'MicPermissionTimeoutError':
    case 'NotAllowedError':
    case 'SecurityError':
      return 'blocked';
    case 'NotFoundError':
    case 'DevicesNotFoundError':
    case 'NotReadableError':
    case 'TrackStartError':
      return 'device';
    default:
      // MicSetupTimeoutError, AbortError, OverconstrainedError, and unknown
      // failures all mean the microphone could not be started.
      return 'startFailed';
  }
}
