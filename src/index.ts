export { TimeTravelRecorder } from './recorder';
export { TimeTravelPlayback } from './playback';
export * from './types';

import { TimeTravelRecorder } from './recorder';
import { TimeTravelPlayback } from './playback';

/**
 * Create a new TimeTravelRecorder instance
 */
export function createRecorder(): TimeTravelRecorder {
  return new TimeTravelRecorder();
}

/**
 * Create a playback instance from a recording session
 */
export function createPlayback(session: any): TimeTravelPlayback {
  return new TimeTravelPlayback(session);
}

/**
 * Quick start: Create recorder, start recording, and return controls
 */
export function quickStart() {
  const recorder = createRecorder();
  recorder.start();

  return {
    recorder,
    stop: () => recorder.stop(),
    snapshot: (name: string, value: any, scope?: string) => recorder.snapshot(name, value, scope),
    export: () => recorder.export(),
    save: (filename?: string) => recorder.save(filename),
  };
}

// Default export
export default {
  createRecorder,
  createPlayback,
  quickStart,
  TimeTravelRecorder,
  TimeTravelPlayback,
};

