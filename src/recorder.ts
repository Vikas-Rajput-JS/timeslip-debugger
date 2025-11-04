import {
  RecordingSession,
  RecordingEntry,
  ConsoleLogEntry,
  VariableSnapshot,
  APIRequest,
  APIResponse,
} from './types';

export class TimeTravelRecorder {
  private session: RecordingSession;
  private originalConsole: Console;
  private originalFetch: typeof fetch | null;
  private originalXHROpen?: typeof XMLHttpRequest.prototype.open;
  private originalXHRSend?: typeof XMLHttpRequest.prototype.send;
  private requestIdCounter = 0;
  private requestMap = new Map<string, { startTime: number; request: APIRequest }>();
  private isRecording = false;

  constructor() {
    this.session = {
      id: this.generateId(),
      startTime: Date.now(),
      entries: [],
      metadata: {
        userAgent: typeof navigator !== 'undefined' ? navigator.userAgent : undefined,
        url: typeof window !== 'undefined' ? window.location.href : undefined,
      },
    };

    this.originalConsole = console;
    this.originalFetch = typeof fetch !== 'undefined' ? fetch : null as any;
  }

  /**
   * Start recording console logs, API calls, and variable snapshots
   */
  start(): void {
    if (this.isRecording) {
      console.warn('Recording already in progress');
      return;
    }

    this.isRecording = true;
    this.interceptConsole();
    this.interceptFetch();
    this.interceptXHR();
  }

  /**
   * Stop recording
   */
  stop(): void {
    if (!this.isRecording) {
      console.warn('No recording in progress');
      return;
    }

    this.isRecording = false;
    this.restoreConsole();
    this.restoreFetch();
    this.restoreXHR();
    this.session.endTime = Date.now();
  }

  /**
   * Capture a snapshot of a variable
   */
  snapshot(name: string, value: any, scope?: string): void {
    if (!this.isRecording) return;

    const snapshot: VariableSnapshot = {
      timestamp: Date.now(),
      name,
      value: this.deepClone(value),
      scope,
    };

    this.addEntry('variable', snapshot);
  }

  /**
   * Get the current recording session
   */
  getSession(): RecordingSession {
    return this.deepClone(this.session);
  }

  /**
   * Export recording as JSON
   */
  export(): string {
    return JSON.stringify(this.session, null, 2);
  }

  /**
   * Save recording to a file (Node.js) or download (Browser)
   */
  save(filename?: string): void {
    const data = this.export();
    const name = filename || `recording-${this.session.id}.json`;

    if (typeof window !== 'undefined') {
      // Browser: Download file
      const blob = new Blob([data], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = name;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } else {
      // Node.js: Write to file
      try {
        // Dynamic require for Node.js environment
        const fs = eval('require')('fs');
        const path = eval('require')('path');
        const process = eval('require')('process');
        fs.writeFileSync(path.join(process.cwd(), name), data);
      } catch (e) {
        console.warn('Could not save file:', e);
      }
    }
  }

  /**
   * Load a recording from JSON string
   */
  load(json: string): RecordingSession {
    this.session = JSON.parse(json);
    return this.session;
  }

  /**
   * Clear current recording
   */
  clear(): void {
    this.session = {
      id: this.generateId(),
      startTime: Date.now(),
      entries: [],
      metadata: this.session.metadata,
    };
    this.requestIdCounter = 0;
    this.requestMap.clear();
  }

  private interceptConsole(): void {
    const types: Array<'log' | 'warn' | 'error' | 'info' | 'debug'> = [
      'log',
      'warn',
      'error',
      'info',
      'debug',
    ];

    types.forEach((type) => {
      const original = this.originalConsole[type].bind(this.originalConsole);
      (console as any)[type] = (...args: any[]) => {
        // Call original console method
        original(...args);

        // Record the log
        if (this.isRecording) {
          const entry: ConsoleLogEntry = {
            timestamp: Date.now(),
            type,
            args: this.deepClone(args),
            stack: type === 'error' ? new Error().stack : undefined,
          };

          this.addEntry('console', entry);
        }
      };
    });
  }

  private restoreConsole(): void {
    const types: Array<'log' | 'warn' | 'error' | 'info' | 'debug'> = [
      'log',
      'warn',
      'error',
      'info',
      'debug',
    ];

    types.forEach((type) => {
      (console as any)[type] = this.originalConsole[type].bind(this.originalConsole);
    });
  }

  private interceptFetch(): void {
    if (!this.originalFetch || typeof fetch === 'undefined') return;

    const originalFetch = this.originalFetch;
    (globalThis as any).fetch = async (
      input: RequestInfo | URL,
      init?: RequestInit
    ): Promise<Response> => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
      const method = init?.method || 'GET';
      const headers = this.extractHeaders(init?.headers);
      const body = init?.body;

      const requestId = this.generateRequestId();
      const startTime = Date.now();

      // Record request
      if (this.isRecording) {
        const request: APIRequest = {
          timestamp: startTime,
          url,
          method,
          headers,
          body: body ? this.parseBody(body) : undefined,
        };

        this.addEntry('api_request', request);
        this.requestMap.set(requestId, { startTime, request });
      }

      try {
        // Make actual request
        const response = await originalFetch(input, init);
        const endTime = Date.now();
        const duration = endTime - startTime;

        // Clone response to read body
        const clonedResponse = response.clone();

        // Record response
        if (this.isRecording) {
          const responseHeaders: Record<string, string> = {};
          response.headers.forEach((value, key) => {
            responseHeaders[key] = value;
          });

          let responseBody: any;
          try {
            const contentType = response.headers.get('content-type') || '';
            if (contentType.includes('application/json')) {
              responseBody = await clonedResponse.json();
            } else if (contentType.includes('text/')) {
              responseBody = await clonedResponse.text();
            }
          } catch (e) {
            // Ignore body parsing errors
          }

          const apiResponse: APIResponse = {
            timestamp: endTime,
            requestId,
            status: response.status,
            statusText: response.statusText,
            headers: responseHeaders,
            body: responseBody,
            duration,
          };

          this.addEntry('api_response', apiResponse);
          this.requestMap.delete(requestId);
        }

        return response;
      } catch (error) {
        // Record error response
        if (this.isRecording) {
          const apiResponse: APIResponse = {
            timestamp: Date.now(),
            requestId,
            status: 0,
            statusText: 'Network Error',
            headers: {},
            body: error instanceof Error ? error.message : String(error),
            duration: Date.now() - startTime,
          };

          this.addEntry('api_response', apiResponse);
          this.requestMap.delete(requestId);
        }

        throw error;
      }
    };
  }

  private restoreFetch(): void {
    if (this.originalFetch) {
      (globalThis as any).fetch = this.originalFetch;
    }
  }

  private interceptXHR(): void {
    if (typeof XMLHttpRequest === 'undefined') return;

    const self = this;
    const OriginalXHR = XMLHttpRequest;

    (globalThis as any).XMLHttpRequest = function (this: XMLHttpRequest) {
      const xhr = new OriginalXHR();
      const requestId = self.generateRequestId();
      let startTime: number;

      // Intercept open
      const originalOpen = xhr.open.bind(xhr);
      xhr.open = function (method: string, url: string | URL, async?: boolean, username?: string | null, password?: string | null) {
        const urlString = typeof url === 'string' ? url : url.href;
        startTime = Date.now();

        if (self.isRecording) {
          const request: APIRequest = {
            timestamp: startTime,
            url: urlString,
            method,
            headers: {},
          };

          self.addEntry('api_request', request);
          self.requestMap.set(requestId, { startTime, request });
        }

        return originalOpen(method, urlString, async !== false, username || null, password || null);
      };

      // Intercept send
      const originalSend = xhr.send;
      xhr.send = function (body?: any) {
        // Update request with body if recording
        if (self.isRecording && body) {
          const stored = self.requestMap.get(requestId);
          if (stored) {
            stored.request.body = self.parseBody(body);
          }
        }

        // Intercept response
        xhr.addEventListener('loadend', () => {
          if (self.isRecording) {
            const endTime = Date.now();
            const duration = endTime - startTime;

            const responseHeaders: Record<string, string> = {};
            const headerString = xhr.getAllResponseHeaders();
            if (headerString) {
              headerString.split('\r\n').forEach((line) => {
                const parts = line.split(': ');
                if (parts.length === 2) {
                  responseHeaders[parts[0].toLowerCase()] = parts[1];
                }
              });
            }

            let responseBody: any;
            try {
              const contentType = xhr.getResponseHeader('content-type') || '';
              if (contentType.includes('application/json')) {
                responseBody = JSON.parse(xhr.responseText);
              } else if (contentType.includes('text/')) {
                responseBody = xhr.responseText;
              }
            } catch (e) {
              // Ignore parsing errors
            }

            const apiResponse: APIResponse = {
              timestamp: endTime,
              requestId,
              status: xhr.status,
              statusText: xhr.statusText,
              headers: responseHeaders,
              body: responseBody,
              duration,
            };

            self.addEntry('api_response', apiResponse);
            self.requestMap.delete(requestId);
          }
        });

        return originalSend.apply(this, [body]);
      };

      return xhr;
    };
  }

  private restoreXHR(): void {
    // XHR restoration is complex, so we'll just note that it's been intercepted
    // In a production version, we'd store the original constructor
  }

  private addEntry(
    type: RecordingEntry['type'],
    data: ConsoleLogEntry | VariableSnapshot | APIRequest | APIResponse
  ): void {
    const entry: RecordingEntry = {
      id: this.generateId(),
      timestamp: Date.now(),
      type,
      data,
    };

    this.session.entries.push(entry);
  }

  private extractHeaders(headers?: HeadersInit): Record<string, string> {
    const result: Record<string, string> = {};

    if (!headers) return result;

    if (headers instanceof Headers) {
      headers.forEach((value, key) => {
        result[key] = value;
      });
    } else if (Array.isArray(headers)) {
      headers.forEach(([key, value]) => {
        result[key] = value;
      });
    } else {
      Object.assign(result, headers);
    }

    return result;
  }

  private parseBody(body: any): any {
    if (typeof body === 'string') {
      try {
        return JSON.parse(body);
      } catch {
        return body;
      }
    }
    if (body instanceof FormData) {
      const result: Record<string, any> = {};
      body.forEach((value, key) => {
        result[key] = value;
      });
      return result;
    }
    return body;
  }

  private generateId(): string {
    return `${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
  }

  private generateRequestId(): string {
    return `req-${++this.requestIdCounter}`;
  }

  private deepClone<T>(obj: T): T {
    if (obj === null || typeof obj !== 'object') {
      return obj;
    }

    // Handle circular references with a WeakMap
    const seen = new WeakMap();

    const clone = (val: any): any => {
      if (val === null || typeof val !== 'object') {
        return val;
      }

      if (seen.has(val)) {
        return '[Circular]';
      }

      if (val instanceof Date) {
        return new Date(val.getTime());
      }

      if (val instanceof Array) {
        seen.set(val, true);
        return val.map(clone);
      }

      if (val instanceof Error) {
        return {
          name: val.name,
          message: val.message,
          stack: val.stack,
        };
      }

      if (val instanceof Map) {
        seen.set(val, true);
        const map = new Map();
        val.forEach((v, k) => {
          map.set(k, clone(v));
        });
        return map;
      }

      if (val instanceof Set) {
        seen.set(val, true);
        const set = new Set();
        val.forEach((v) => {
          set.add(clone(v));
        });
        return set;
      }

      seen.set(val, true);
      const objClone: any = {};
      for (const key in val) {
        if (Object.prototype.hasOwnProperty.call(val, key)) {
          try {
            objClone[key] = clone(val[key]);
          } catch (e) {
            objClone[key] = '[Error cloning]';
          }
        }
      }
      return objClone;
    };

    return clone(obj);
  }
}

