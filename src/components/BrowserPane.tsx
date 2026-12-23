import React, { useEffect, useImperativeHandle, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  ExternalLink,
  Globe,
  Loader2,
  RotateCw,
} from 'lucide-react';
import type { WebviewElement } from '../webview';
import type { BrowserCommandRequest, BrowserCommandResult } from '../types';

export interface BrowserPaneHandle {
  executeCommand: (req: BrowserCommandRequest) => Promise<BrowserCommandResult>;
}

interface BrowserPaneProps {
  visible: boolean;
  onStatusChange?: (status: string | null) => void;
}

export const BrowserPane = React.forwardRef<BrowserPaneHandle, BrowserPaneProps>(
  ({ visible, onStatusChange }, ref) => {
    const webviewRef = useRef<WebviewElement | null>(null);
    const [urlInput, setUrlInput] = useState('https://example.com');
    const [currentUrl, setCurrentUrl] = useState('https://example.com');
    const [loading, setLoading] = useState(false);
    const [agentActive, setAgentActive] = useState(false);

    useEffect(() => {
      const wv = webviewRef.current;
      if (!wv) return;

      const onStart = () => setLoading(true);
      const onStop = () => {
        setLoading(false);
        try {
          const u = wv.getURL();
          if (u) {
            setCurrentUrl(u);
            setUrlInput(u);
          }
        } catch {
          // ignore
        }
      };
      const onNav = (e: Event) => {
        const navUrl = (e as Event & { url?: string }).url;
        if (navUrl) {
          setCurrentUrl(navUrl);
          setUrlInput(navUrl);
        }
      };

      wv.addEventListener('did-start-loading', onStart);
      wv.addEventListener('did-stop-loading', onStop);
      wv.addEventListener('did-navigate', onNav);
      wv.addEventListener('did-navigate-in-page', onNav);
      return () => {
        wv.removeEventListener('did-start-loading', onStart);
        wv.removeEventListener('did-stop-loading', onStop);
        wv.removeEventListener('did-navigate', onNav);
        wv.removeEventListener('did-navigate-in-page', onNav);
      };
    }, []);

    const waitForLoad = (wv: WebviewElement, timeoutMs = 15_000) =>
      new Promise<void>((resolve) => {
        let done = false;
        const finish = () => {
          if (done) return;
          done = true;
          clearTimeout(timer);
          wv.removeEventListener('did-stop-loading', finish);
          wv.removeEventListener('did-fail-load', finish);
          resolve();
        };
        const timer = setTimeout(finish, timeoutMs);
        wv.addEventListener('did-stop-loading', finish, { once: true });
        wv.addEventListener('did-fail-load', finish, { once: true });
      });

    useImperativeHandle(ref, () => ({
      async executeCommand(req: BrowserCommandRequest): Promise<BrowserCommandResult> {
        const wv = webviewRef.current;
        if (!wv) {
          return { requestId: req.requestId, ok: false, error: 'Built-in browser view not ready.' };
        }

        setAgentActive(true);
        try {
          if (req.action === 'open' && req.url) {
            onStatusChange?.(`Opening ${req.url}`);
            setUrlInput(req.url);
            setCurrentUrl(req.url);
            const loaded = waitForLoad(wv);
            try {
              await wv.loadURL(req.url);
            } catch {
              wv.src = req.url;
            }
            await loaded;
            await new Promise((r) => setTimeout(r, 250));
            const title = await wv.executeJavaScript<string>('document.title').catch(() => '');
            return {
              requestId: req.requestId,
              ok: true,
              data: { url: wv.getURL() || req.url, title },
            };
          }

          if (req.action === 'read') {
            const data = await wv.executeJavaScript<Record<string, unknown>>(`(() => {
              const text = (document.body?.innerText || '').replace(/\\s+/g, ' ').trim().slice(0, 5000);
              const controls = Array.from(document.querySelectorAll('a, button, input, textarea, select'))
                .slice(0, 40)
                .map((el, i) => {
                  const tag = el.tagName.toLowerCase();
                  const id = el.id ? '#' + el.id : '';
                  const name = el.getAttribute('name') ? '[name="' + el.getAttribute('name') + '"]' : '';
                  const selector = id || (tag + name) || (tag + ':nth-of-type(' + (i + 1) + ')');
                  const label = (el.innerText || el.getAttribute('placeholder') || el.getAttribute('aria-label') || '').trim().slice(0, 60);
                  return { tag, selector, label };
                });
              return { url: location.href, title: document.title, text, controls };
            })()`);
            return { requestId: req.requestId, ok: true, data };
          }

          if (req.action === 'click' && req.selector) {
            const selJson = JSON.stringify(req.selector);
            const clicked = await wv.executeJavaScript<{ ok: boolean; error?: string }>(`(() => {
              const el = document.querySelector(${selJson});
              if (!el) return { ok: false, error: 'Element not found for selector: ' + ${selJson} };
              el.click();
              return { ok: true, text: (el.innerText || '').trim().slice(0, 80) };
            })()`);
            if (!clicked.ok) return { requestId: req.requestId, ok: false, error: clicked.error };
            await new Promise((r) => setTimeout(r, 350));
            return { requestId: req.requestId, ok: true, data: clicked };
          }

          if (req.action === 'type' && req.selector) {
            const selJson = JSON.stringify(req.selector);
            const textJson = JSON.stringify(req.text ?? '');
            const typed = await wv.executeJavaScript<{ ok: boolean; error?: string }>(`(() => {
              const el = document.querySelector(${selJson});
              if (!el) return { ok: false, error: 'Input not found for selector: ' + ${selJson} };
              el.focus();
              el.value = ${textJson};
              el.dispatchEvent(new Event('input', { bubbles: true }));
              el.dispatchEvent(new Event('change', { bubbles: true }));
              return { ok: true };
            })()`);
            if (!typed.ok) return { requestId: req.requestId, ok: false, error: typed.error };
            return { requestId: req.requestId, ok: true, data: typed };
          }

          if (req.action === 'screenshot') {
            const image = await wv.capturePage();
            const dataUrl = image.toDataURL();
            return {
              requestId: req.requestId,
              ok: true,
              data: { url: wv.getURL(), title: wv.getTitle(), dataUrl },
            };
          }

          return { requestId: req.requestId, ok: false, error: `Unknown browser action: ${req.action}` };
        } catch (err) {
          return {
            requestId: req.requestId,
            ok: false,
            error: err instanceof Error ? err.message : String(err),
          };
        } finally {
          setAgentActive(false);
          onStatusChange?.(null);
        }
      },
    }));

    const navigate = (raw: string) => {
      const trimmed = raw.trim();
      if (!trimmed) return;
      const target = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
      setUrlInput(target);
      setCurrentUrl(target);
      webviewRef.current?.loadURL(target).catch(() => {});
    };

    return (
      <div className={`flex min-h-0 flex-1 flex-col ${visible ? '' : 'hidden'}`}>
        {/* Compact Glass URL bar */}
        <div className="flex items-center gap-1 border-b border-white/[0.08] px-2 py-1.5">
          <button
            onClick={() => webviewRef.current?.goBack()}
            title="Back"
            className="flex h-6 w-6 items-center justify-center rounded-md text-zinc-400 hover:bg-white/[0.08] hover:text-white"
          >
            <ArrowLeft size={12.5} />
          </button>
          <button
            onClick={() => webviewRef.current?.goForward()}
            title="Forward"
            className="flex h-6 w-6 items-center justify-center rounded-md text-zinc-400 hover:bg-white/[0.08] hover:text-white"
          >
            <ArrowRight size={12.5} />
          </button>
          <button
            onClick={() => webviewRef.current?.reload()}
            title="Reload"
            className="flex h-6 w-6 items-center justify-center rounded-md text-zinc-400 hover:bg-white/[0.08] hover:text-white"
          >
            {loading || agentActive ? (
              <Loader2 size={12} className="animate-spin text-white" />
            ) : (
              <RotateCw size={12} />
            )}
          </button>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              navigate(urlInput);
            }}
            className="flex min-w-0 flex-1 items-center gap-1.5 rounded-lg border border-white/[0.1] bg-black/35 px-2 py-1"
          >
            <Globe size={11} className="shrink-0 text-zinc-500" />
            <input
              value={urlInput}
              onChange={(e) => setUrlInput(e.target.value)}
              className="min-w-0 flex-1 bg-transparent font-mono text-[11px] text-zinc-200 focus:outline-none"
              placeholder="https://..."
            />
          </form>

          <button
            onClick={() => window.aetherity.shell.openExternal(currentUrl)}
            title="Open in external browser"
            className="flex h-6 w-6 items-center justify-center rounded-md text-zinc-400 hover:bg-white/[0.08] hover:text-white"
          >
            <ExternalLink size={12} />
          </button>
        </div>

        {agentActive && (
          <div className="flex items-center gap-1.5 border-b border-white/[0.08] bg-white/[0.06] px-2.5 py-1 text-[10.5px] text-zinc-200">
            <Loader2 size={10.5} className="animate-spin" />
            Agent is interacting with this page
          </div>
        )}

        <webview
          ref={webviewRef as React.RefObject<WebviewElement>}
          src="https://example.com"
          partition="persist:aetherity-browser"
          className="min-h-0 w-full flex-1 bg-white"
        />
      </div>
    );
  }
);
BrowserPane.displayName = 'BrowserPane';
