/**
 * The network seal. Offsuit has no feature that uses the network, so every Chromium session cancels
 * every request that is not local, and Chromium's own background traffic is switched off.
 *
 * Placement matters more than the cancelling:
 * - `defaultSession` plus `session-created` covers the browser process, not one window.
 * - `onBeforeRequest` is the earliest interception point, so a request is cancelled before it is sent.
 * - The switches stop Chromium attempting its background traffic at all; the seal is the second net.
 */

import { app, session, type Session } from 'electron';

/** Schemes that never leave the machine. DevTools is local UI, not egress. */
const LOCAL_SCHEMES = ['file:', 'data:', 'blob:', 'devtools:', 'chrome:', 'chrome-extension:'];

export function isLocalUrl(url: string): boolean {
  return LOCAL_SCHEMES.some((scheme) => url.startsWith(scheme));
}

/** Cancel every non-local request on one session. */
export function sealSession(target: Session): void {
  target.webRequest.onBeforeRequest((details, callback) => {
    callback({ cancel: !isLocalUrl(details.url) });
  });
}

/** The strictest WebRTC IP-handling policy Chromium has: no UDP unless a proxy carries it. */
export const WEBRTC_POLICY = 'disable_non_proxied_udp';

/**
 * Switches, applied before `app.whenReady()` or they are ignored. Appending a switch after the app is
 * ready is a silent no-op, so calling this late throws rather than degrading quietly.
 */
export function silenceChromium(): void {
  if (app.isReady()) {
    throw new Error('silenceChromium() called after app ready. Call it at module scope in main.ts.');
  }
  app.commandLine.appendSwitch('disable-background-networking');
  app.commandLine.appendSwitch('disable-component-update');
  app.commandLine.appendSwitch('disable-domain-reliability');
  app.commandLine.appendSwitch('safebrowsing-disable-auto-update');
  app.commandLine.appendSwitch('disable-breakpad');
  app.commandLine.appendSwitch('disable-crash-reporter');
  app.commandLine.appendSwitch(
    'disable-features',
    'SafeBrowsing,OptimizationHints,MediaRouter,SpellcheckService,Translate',
  );
  // ICE/STUN is UDP that neither `webRequest` nor CSP governs.
  app.commandLine.appendSwitch('force-webrtc-ip-handling-policy', WEBRTC_POLICY);
}

/** Seal the default session and every session created afterwards. Call from `app.whenReady()`. */
export function sealNetwork(): void {
  sealSession(session.defaultSession);
  app.on('session-created', (created) => {
    sealSession(created);
  });
  app.on('web-contents-created', (_event, contents) => {
    contents.setWebRTCIPHandlingPolicy(WEBRTC_POLICY);
  });
}
