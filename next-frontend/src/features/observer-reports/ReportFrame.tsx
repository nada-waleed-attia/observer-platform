"use client";

// EDIT BY NADA: A React portal preserves Preview's independent content viewport and exact CSS cascade.
// This same-origin, script-free document contains only trusted local styles and React-owned markup.
// It is a presentation frame, not an authentication or network isolation boundary.
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";

const documentSource = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Observer Reports</title>
<link rel="stylesheet" href="/observer-assets/frame.css"><link rel="stylesheet" href="/observer-assets/green-pages-theme.css"><link rel="stylesheet" href="/observer-assets/report-structure.css"><link rel="stylesheet" href="/observer-assets/observer-reports-theme.css">
<!-- EDIT BY NADA: Error/loading/access styles also belong to this independent presentation document. -->
<link rel="stylesheet" href="/observer-assets/report-runtime.css">
</head><body id="observer-reports-view" data-preview-page="observer-reports.html"><div id="observer-react-report-root"></div></body></html>`;

export default function ReportFrame({ children }: { children: ReactNode }) {
  const frame = useRef<HTMLIFrameElement>(null);
  const [container, setContainer] = useState<HTMLElement | null>(null);
  // EDIT BY NADA: Hydration can attach after srcDoc's initial load; handle both an already-ready frame and later load events.
  const connectFrame = useCallback((element: HTMLIFrameElement | null) => {
    frame.current = element;
    const root = element?.contentDocument?.getElementById("observer-react-report-root");
    if (root) setContainer(root);
  }, []);

  useEffect(() => {
    if (!container || !frame.current?.contentWindow) return;
    const element = frame.current;
    const document = container.ownerDocument;
    // EDIT BY NADA: Match Preview's mobile frame resizing without postMessage, timers, or demo adapters.
    const resize = () => {
      if (window.matchMedia("(max-width: 900px)").matches) {
        const height = Math.ceil(Math.max(document.documentElement.scrollHeight, document.body.scrollHeight));
        element.style.height = `${Math.max(520, Math.min(height, 50000))}px`;
      } else element.style.removeProperty("height");
    };
    const observer = new ResizeObserver(resize);
    observer.observe(document.documentElement);
    window.addEventListener("resize", resize);
    void document.fonts.ready.then(resize);
    resize();
    return () => { observer.disconnect(); window.removeEventListener("resize", resize); };
  }, [container]);

  return (
    <>
      <iframe ref={connectFrame} id="page-frame" title="Observer Reports" srcDoc={documentSource}
        onLoad={() => setContainer(frame.current?.contentDocument?.getElementById("observer-react-report-root") ?? null)} />
      {container && createPortal(children, container)}
    </>
  );
}
