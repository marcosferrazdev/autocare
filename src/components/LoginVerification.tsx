"use client";

import Script from "next/script";
import { useEffect, useRef, useState } from "react";

type Options = {
  sitekey: string;
  action: string;
  size: "flexible" | "compact";
  "response-field": false;
  callback: (token: string) => void;
  "expired-callback": () => void;
  "error-callback": () => boolean;
};

type Turnstile = {
  render: (container: HTMLElement, options: Options) => string;
  remove: (widget: string) => void;
};

export default function LoginVerification({ onToken }: { onToken: (token: string) => void }) {
  const container = useRef<HTMLDivElement>(null);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const turnstile = (window as Window & { turnstile?: Turnstile }).turnstile;
    if (!ready || !turnstile || !container.current) return;
    const widget = turnstile.render(container.current, {
      sitekey: "0x4AAAAAAGVIQkctpbkmPGMS",
      action: "auth",
      size: container.current.clientWidth < 300 ? "compact" : "flexible",
      "response-field": false,
      callback(token) { setFailed(false); onToken(token); },
      "expired-callback"() { onToken(""); },
      "error-callback"() { onToken(""); setFailed(true); return true; },
    });
    return () => turnstile.remove(widget);
  }, [ready, onToken]);

  return (
    <div data-turnstile="rodanexo" style={{ marginBlock: 12, minHeight: 65 }}>
      <Script src="https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit"
        onReady={() => setReady(true)} onError={() => setFailed(true)} />
      <div ref={container} />
      {failed && <p role="status">A verificação falhou. Se o problema continuar, recarregue a página.</p>}
    </div>
  );
}
