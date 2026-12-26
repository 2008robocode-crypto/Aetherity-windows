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
    const domReadyRef = useRef(false);
    const [urlInput, setUrlInput] = useState('about:blank');
    const [currentUrl, setCurrentUrl] = useState('about:blank');
    const [loading, setLoading] = useState(false);
    const [agentActive, setAgentActive] = useState(false);
    const [loadError, setLoadError] = useState<string | null>(null);

    useEffect(() => {
      const wv = webviewRef.current;
      if (!wv) return;

      const onDomReady = () => {
        domReadyRef.current = true;
      };
      const onStart = () => {
        setLoading(true);
        setLoadError(null);
      };
      const onStop = () => {
        setLoading(false);
        try {
          const u = wv.getURL();
          if (u && u !== 'about:blank') {
            setCurrentUrl(u);
            setUrlInput(u);
          }
        } catch {
          // ignore
        }
      };
      const onFail = (e: Event) => {
        const ev = e as Event & { errorCode?: number; errorDescription?: string; isMainFrame?: boolean; validatedURL?: string };
        // Ignore -3 (ERR_ABORTED, triggered during normal redirects)
        if (ev.errorCode === -3 || ev.isMainFrame === false) return;
        setLoading(false);
        setLoadError(`${ev.errorDescription || 'Failed to load page'} (code ${ev.errorCode ?? '?'})`);
      };
      const onNav = (e: Event) => {
        const navUrl = (e as Event & { url?: string }).url;
        if (navUrl && navUrl !== 'about:blank') {
          setCurrentUrl(navUrl);
          setUrlInput(navUrl);
        }
      };

      wv.addEventListener('dom-ready', onDomReady);
      wv.addEventListener('did-start-loading', onStart);
      wv.addEventListener('did-stop-loading', onStop);
      wv.addEventListener('did-fail-load', onFail);
      wv.addEventListener('did-navigate', onNav);
      wv.addEventListener('did-navigate-in-page', onNav);
      return () => {
        wv.removeEventListener('dom-ready', onDomReady);
        wv.removeEventListener('did-start-loading', onStart);
        wv.removeEventListener('did-stop-loading', onStop);
        wv.removeEventListener('did-fail-load', onFail);
        wv.removeEventListener('did-navigate', onNav);
        wv.removeEventListener('did-navigate-in-page', onNav);
      };
    }, []);

    const ensureDomReady = (wv: WebviewElement, timeoutMs = 8_000) =>
      new Promise<void>((resolve) => {
        if (domReadyRef.current) {
          resolve();
          return;
        }
        let done = false;
        const finish = () => {
          if (done) return;
          done = true;
          clearTimeout(timer);
          wv.removeEventListener('dom-ready', finish);
          domReadyRef.current = true;
          resolve();
        };
        const timer = setTimeout(finish, timeoutMs);
        wv.addEventListener('dom-ready', finish, { once: true });
      });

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
        setLoadError(null);
        try {
          await ensureDomReady(wv);

          if (req.action === 'open' && req.url) {
            onStatusChange?.(`Opening ${req.url}`);
            setUrlInput(req.url);
            setCurrentUrl(req.url);
            await Promise.race([
              wv.loadURL(req.url).catch(() => {
                wv.src = req.url!;
              }),
              new Promise((r) => setTimeout(r, 10_000)),
            ]);
            await new Promise((r) => setTimeout(r, 200));
            const title = await wv.executeJavaScript<string>('document.title').catch(() => '');
            const finalUrl = (() => {
              try {
                return wv.getURL() || req.url!;
              } catch {
                return req.url!;
              }
            })();
            setCurrentUrl(finalUrl);
            setUrlInput(finalUrl);
            return {
              requestId: req.requestId,
              ok: true,
              data: { url: finalUrl, title },
            };
          }

          if (req.action === 'read') {
            const data = await wv.executeJavaScript<Record<string, unknown>>(`(() => {
              const isVisible = (el) => {
                const r = el.getBoundingClientRect();
                if (r.width < 2 || r.height < 2) return false;
                const st = getComputedStyle(el);
                return st.visibility !== 'hidden' && st.display !== 'none' && st.opacity !== '0';
              };
              // Clear old refs
              document.querySelectorAll('[data-aether-ref]').forEach((el) => el.removeAttribute('data-aether-ref'));
              const nodes = Array.from(document.querySelectorAll('input, textarea, select, button, a[href], [role="button"], [role="link"]'));
              const controls = [];
              let refId = 1;
              for (const el of nodes) {
                if (controls.length >= 80) break;
                if (!isVisible(el)) continue;
                const tag = el.tagName.toLowerCase();
                const rawLabel = (el.innerText || el.getAttribute('aria-label') || el.getAttribute('title') || el.getAttribute('placeholder') || '').replace(/\\s+/g, ' ').trim().slice(0, 72);
                const href = tag === 'a' ? (el.getAttribute('href') || '').slice(0, 90) : '';
                if (!rawLabel && tag !== 'input' && tag !== 'textarea' && tag !== 'select') continue;
                const ref = String(refId++);
                el.setAttribute('data-aether-ref', ref);
                const info = { ref, tag, label: rawLabel };
                if (el.getAttribute('name')) info.name = el.getAttribute('name');
                if (el.getAttribute('type')) info.type = el.getAttribute('type');
                if (href) info.href = href;
                controls.push(info);
              }
              const text = (document.body?.innerText || '').replace(/\\s+/g, ' ').trim().slice(0, 3500);
              return { url: location.href, title: document.title, text, controls };
            })()`);
            return { requestId: req.requestId, ok: true, data };
          }

          if (req.action === 'click' && req.selector) {
            const targetJson = JSON.stringify(req.selector);
            const clicked = await wv.executeJavaScript<{ ok: boolean; error?: string; text?: string; url?: string }>(`(() => {
              const raw = ${targetJson}.trim();
              const findTarget = () => {
                // 1. Numeric ref from browser_read (e.g. "12" or "ref=12" or "[12]")
                const refMatch = raw.match(/^(?:\\[?(?:ref[=:\\s]*)?)(\\d+)\\]?$/i);
                if (refMatch) {
                  const byRef = document.querySelector('[data-aether-ref="' + refMatch[1] + '"]');
                  if (byRef) return byRef;
                }
                // 2. Direct CSS selector
                try {
                  const byCss = document.querySelector(raw);
                  if (byCss) return byCss;
                } catch {}
                // 3. Fallback: match visible element text / aria-label / title
                const needle = raw.toLowerCase();
                const all = Array.from(document.querySelectorAll('a[href], button, [role="button"], [role="link"], input[type="submit"]'));
                return all.find((el) => {
                  const r = el.getBoundingClientRect();
                  if (r.width < 2 || r.height < 2) return false;
                  const hay = (el.innerText || el.getAttribute('aria-label') || el.getAttribute('title') || '').toLowerCase();
                  return hay.includes(needle);
                }) || null;
              };
              const el = findTarget();
              if (!el) return { ok: false, error: 'Element not found for "' + raw + '". Call browser_read first and use a numeric ref id.' };
              el.scrollIntoView({ behavior: 'instant', block: 'center' });
              el.click();
              return { ok: true, text: (el.innerText || el.getAttribute('aria-label') || '').trim().slice(0, 80) };
            })()`);
            if (!clicked.ok) return { requestId: req.requestId, ok: false, error: clicked.error };
            await new Promise((r) => setTimeout(r, 700));
            return { requestId: req.requestId, ok: true, data: { ...clicked, url: wv.getURL() } };
          }

          if (req.action === 'type' && req.selector) {
            const selJson = JSON.stringify(req.selector);
            const textJson = JSON.stringify(req.text ?? '');
            const submitJson = JSON.stringify(Boolean(req.submit));
            const typed = await wv.executeJavaScript<{ ok: boolean; error?: string; submitted?: boolean }>(`(() => {
              const raw = ${selJson}.trim();
              const findInput = () => {
                const refMatch = raw.match(/^(?:\\[?(?:ref[=:\\s]*)?)(\\d+)\\]?$/i);
                if (refMatch) {
                  const byRef = document.querySelector('[data-aether-ref="' + refMatch[1] + '"]');
                  if (byRef) return byRef;
                }
                try {
                  const byCss = document.querySelector(raw);
                  if (byCss) return byCss;
                } catch {}
                return document.querySelector('input[type="search"], input[name*="search" i], input[name*="query" i], input[placeholder*="search" i]') || null;
              };
              const el = findInput();
              if (!el) return { ok: false, error: 'Input not found for "' + raw + '". Call browser_read first and use its numeric ref id.' };
              el.focus();
              const proto = el.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
              const setter = Object.getOwnPropertyDescriptor(proto, 'value')?.set;
              if (setter) setter.call(el, ${textJson});
              else el.value = ${textJson};
              el.dispatchEvent(new Event('input', { bubbles: true }));
              el.dispatchEvent(new Event('change', { bubbles: true }));
              let submitted = false;
              if (${submitJson}) {
                const form = el.closest('form');
                if (form) {
                  if (typeof form.requestSubmit === 'function') form.requestSubmit();
                  else form.submit();
                  submitted = true;
                } else {
                  el.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', keyCode: 13, which: 13, bubbles: true }));
                  el.dispatchEvent(new KeyboardEvent('keyup', { key: 'Enter', code: 'Enter', keyCode: 13, which: 13, bubbles: true }));
                  submitted = true;
                }
              }
              return { ok: true, submitted };
            })()`);
            if (!typed.ok) return { requestId: req.requestId, ok: false, error: typed.error };
            if (req.submit) await new Promise((r) => setTimeout(r, 1200));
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
      let target = trimmed;
      if (/^[a-zA-Z]:[\\/]/.test(trimmed)) {
        target = `file:///${trimmed.replace(/\\/g, '/')}`;
      } else if (!/^(https?|file):\/\//i.test(trimmed)) {
        target = `https://${trimmed}`;
      }
      setUrlInput(target);
      setCurrentUrl(target);
      webviewRef.current?.loadURL(target).catch(() => {});
    };

    return (
      <div
        className={`flex min-h-0 flex-1 flex-col ${
          visible ? 'relative' : 'pointer-events-none absolute inset-0 opacity-0'
        }`}
        aria-hidden={!visible}
      >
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

        {loadError && (
          <div className="flex items-center justify-between gap-2 border-b border-rose-500/25 bg-rose-500/10 px-2.5 py-1.5 text-[11px] text-rose-200">
            <span className="truncate">{loadError}</span>
            <div className="flex shrink-0 items-center gap-1.5">
              <button
                onClick={() => navigate(currentUrl)}
                className="rounded bg-white/10 px-2 py-0.5 text-[10.5px] text-white hover:bg-white/20"
              >
                Retry
              </button>
              <button
                onClick={() => window.aetherity.shell.openExternal(currentUrl)}
                className="rounded bg-white px-2 py-0.5 text-[10.5px] font-medium text-zinc-950 hover:bg-zinc-200"
              >
                Open Externally
              </button>
            </div>
          </div>
        )}

        <div className="relative min-h-0 w-full flex-1 bg-[#0d0e11]">
          <webview
            ref={webviewRef as React.RefObject<WebviewElement>}
            src="about:blank"
            partition="persist:aetherity-browser"
            allowpopups={true}
            useragent="Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"
            webpreferences="contextIsolation=yes, sandbox=yes"
            style={{ display: 'inline-flex', width: '100%', height: '100%' }}
          />
        </div>
      </div>
    );
  }
);
BrowserPane.displayName = 'BrowserPane';
