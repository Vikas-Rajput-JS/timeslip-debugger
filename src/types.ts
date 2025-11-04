export interface ConsoleLogEntry {
  timestamp: number;
  type: 'log' | 'warn' | 'error' | 'info' | 'debug';
  args: any[];
  stack?: string;
}

export interface VariableSnapshot {
  timestamp: number;
  name: string;
  value: any;
  scope?: string;
}

export interface APIRequest {
  timestamp: number;
  url: string;
  method: string;
  headers: Record<string, string>;
  body?: any;
}

export interface APIResponse {
  timestamp: number;
  requestId: string;
  status: number;
  statusText: string;
  headers: Record<string, string>;
  body?: any;
  duration?: number;
}

export interface RecordingEntry {
  id: string;
  timestamp: number;
  type: 'console' | 'variable' | 'api_request' | 'api_response';
  data: ConsoleLogEntry | VariableSnapshot | APIRequest | APIResponse;
}

export interface RecordingSession {
  id: string;
  startTime: number;
  endTime?: number;
  entries: RecordingEntry[];
  metadata?: {
    userAgent?: string;
    url?: string;
    [key: string]: any;
  };
}

export interface PlaybackOptions {
  speed?: number; // 1 = real-time, 2 = 2x speed, 0.5 = half speed
  onEntry?: (entry: RecordingEntry) => void;
  onComplete?: () => void;
  filter?: (entry: RecordingEntry) => boolean;
}

