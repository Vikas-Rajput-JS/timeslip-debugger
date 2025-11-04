import { RecordingSession, RecordingEntry, PlaybackOptions } from './types';

export class TimeTravelPlayback {
  private session: RecordingSession;
  private playbackSpeed: number = 1;
  private isPlaying: boolean = false;
  private currentIndex: number = 0;
  private playbackTimer: any = null;

  constructor(session: RecordingSession) {
    this.session = session;
    // Sort entries by timestamp to ensure correct order
    this.session.entries.sort((a, b) => a.timestamp - b.timestamp);
  }

  /**
   * Play back the recording
   */
  play(options: PlaybackOptions = {}): void {
    if (this.isPlaying) {
      console.warn('Playback already in progress');
      return;
    }

    this.playbackSpeed = options.speed || 1;
    this.isPlaying = true;
    this.currentIndex = 0;

    const entries = options.filter
      ? this.session.entries.filter(options.filter)
      : this.session.entries;

    if (entries.length === 0) {
      console.warn('No entries to play');
      this.isPlaying = false;
      if (options.onComplete) options.onComplete();
      return;
    }

    // Calculate relative timestamps from the first entry
    const baseTime = entries[0].timestamp;
    const adjustedEntries = entries.map((entry) => ({
      ...entry,
      relativeTime: (entry.timestamp - baseTime) / this.playbackSpeed,
    }));

    let currentEntryIndex = 0;

    const playNext = () => {
      if (!this.isPlaying || currentEntryIndex >= adjustedEntries.length) {
        this.isPlaying = false;
        if (options.onComplete) options.onComplete();
        return;
      }

      const entry = adjustedEntries[currentEntryIndex];
      const nextEntry = adjustedEntries[currentEntryIndex + 1];

      // Execute current entry
      this.executeEntry(entry);
      if (options.onEntry) {
        options.onEntry(entry);
      }

      currentEntryIndex++;

      if (currentEntryIndex < adjustedEntries.length) {
        // Calculate delay until next entry
        const delay = (nextEntry.relativeTime - entry.relativeTime) / this.playbackSpeed;
        this.playbackTimer = setTimeout(playNext, Math.max(0, delay));
      } else {
        this.isPlaying = false;
        if (options.onComplete) options.onComplete();
      }
    };

    // Start playback
    playNext();
  }

  /**
   * Pause playback
   */
  pause(): void {
    if (this.playbackTimer) {
      clearTimeout(this.playbackTimer);
      this.playbackTimer = null;
    }
    this.isPlaying = false;
  }

  /**
   * Stop playback and reset
   */
  stop(): void {
    this.pause();
    this.currentIndex = 0;
  }

  /**
   * Seek to a specific timestamp
   */
  seek(timestamp: number): void {
    this.pause();
    const targetTime = this.session.startTime + timestamp;
    this.currentIndex = this.session.entries.findIndex(
      (entry) => entry.timestamp >= targetTime
    );
    if (this.currentIndex === -1) {
      this.currentIndex = this.session.entries.length;
    }
  }

  /**
   * Get current playback status
   */
  getStatus(): {
    isPlaying: boolean;
    currentIndex: number;
    totalEntries: number;
    progress: number;
  } {
    return {
      isPlaying: this.isPlaying,
      currentIndex: this.currentIndex,
      totalEntries: this.session.entries.length,
      progress:
        this.session.entries.length > 0
          ? this.currentIndex / this.session.entries.length
          : 0,
    };
  }

  private executeEntry(entry: RecordingEntry): void {
    switch (entry.type) {
      case 'console':
        this.replayConsole(entry.data as any);
        break;
      case 'variable':
        this.replayVariable(entry.data as any);
        break;
      case 'api_request':
        this.replayAPIRequest(entry.data as any);
        break;
      case 'api_response':
        this.replayAPIResponse(entry.data as any);
        break;
    }
  }

  private replayConsole(entry: any): void {
    const type = entry.type as 'log' | 'warn' | 'error' | 'info' | 'debug';
    const consoleMethod = (console[type] || console.log) as typeof console.log;
    const prefix = `[REPLAY ${new Date(entry.timestamp).toISOString()}]`;
    consoleMethod(prefix, ...entry.args);

    if (entry.stack) {
      console.log('Stack:', entry.stack);
    }
  }

  private replayVariable(entry: any): void {
    const prefix = entry.scope ? `[${entry.scope}]` : '';
    console.log(
      `[REPLAY ${new Date(entry.timestamp).toISOString()}] ${prefix}${entry.name}:`,
      entry.value
    );
  }

  private replayAPIRequest(entry: any): void {
    console.group(
      `[REPLAY ${new Date(entry.timestamp).toISOString()}] API Request: ${entry.method} ${entry.url}`
    );
    console.log('Headers:', entry.headers);
    if (entry.body) {
      console.log('Body:', entry.body);
    }
    console.groupEnd();
  }

  private replayAPIResponse(entry: any): void {
    const statusColor = entry.status >= 400 ? 'color: red' : entry.status >= 300 ? 'color: orange' : 'color: green';
    console.group(
      `%c[REPLAY ${new Date(entry.timestamp).toISOString()}] API Response: ${entry.status} ${entry.statusText}`,
      statusColor
    );
    console.log('Duration:', entry.duration, 'ms');
    console.log('Headers:', entry.headers);
    if (entry.body) {
      console.log('Body:', entry.body);
    }
    console.groupEnd();
  }
}

