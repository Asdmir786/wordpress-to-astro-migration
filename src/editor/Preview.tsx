import { useEffect, useRef, useState } from "react";
import { ExternalLink, Monitor, Smartphone } from "lucide-react";
import { pageLabels, type Page } from "./content";

interface Props {
  page: Page;
  onPageChange: (page: Page) => void;
  version: number;
  focus: string;
  pending: boolean;
}

function showSection(frame: HTMLIFrameElement, focus: string) {
  const document = frame.contentDocument;
  if (!document || !focus) return;
  if (focus === "header" || focus === "hero") {
    frame.contentWindow?.scrollTo({ top: 0, behavior: "instant" });
    return;
  }
  const selector = focus === "footer" ? ".site-footer"
    : focus === "photo" ? ".editorial-image, .reservation-aside" : `[data-section="${focus}"]`;
  const target = document.querySelector(selector);
  if (target && frame.contentWindow) {
    const top = frame.contentWindow.scrollY + target.getBoundingClientRect().top;
    frame.contentWindow.scrollTo({ top: top - 16, behavior: "instant" });
  }
}

export default function Preview({ page, onPageChange, version, focus, pending }: Props) {
  const [mobile, setMobile] = useState(() => typeof window !== "undefined" && window.matchMedia("(max-width: 860px)").matches);
  const [dimensions, setDimensions] = useState({ width: 0, height: 0 });
  const [failed, setFailed] = useState(false);
  const frame = useRef<HTMLIFrameElement>(null);
  const viewport = useRef<HTMLDivElement>(null);
  const href = `/preview/?page=${page}&revision=${version}`;

  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => {
      if (entry) setDimensions({ width: entry.contentRect.width, height: entry.contentRect.height });
    });
    if (viewport.current) observer.observe(viewport.current);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (frame.current) showSection(frame.current, focus);
  }, [focus, mobile]);

  function frameLoaded() {
    const current = frame.current;
    if (!current?.contentWindow) return;
    const url = new URL(current.contentWindow.location.href);
    if (url.protocol === "about:") return;
    const nextPage = url.searchParams.get("page");
    setFailed(!url.pathname.startsWith("/preview") || !current.contentDocument?.getElementById("main-content"));
    if (nextPage && nextPage !== page && Object.hasOwn(pageLabels, nextPage)) onPageChange(nextPage as Page);
    else showSection(current, focus);
  }

  const width = mobile ? 390 : Math.max(1280, Math.floor(dimensions.width));
  const scale = Math.min(dimensions.width / width, 1);
  const height = Math.floor(dimensions.height / (scale || 1));

  return (
    <section className="preview-panel" aria-label="Site preview">
      <div className="preview-actions">
        <div className="device-switch" role="group" aria-label="Preview size">
          <button type="button" title="Desktop preview" className="icon-btn" aria-pressed={!mobile}
            aria-label="Desktop preview" onClick={() => setMobile(false)}><Monitor size={18} /></button>
          <button type="button" title="Mobile preview" className="icon-btn" aria-pressed={mobile}
            aria-label="Mobile preview" onClick={() => setMobile(true)}><Smartphone size={18} /></button>
        </div>
        <span className="viewport-size">{width} px</span>
        {pending && <span className="preview-pending">Last saved preview</span>}
        <a href={href} target="_blank" rel="noopener" className="icon-btn full-preview"
          aria-label="Open saved preview in a new tab" title="Open saved preview in a new tab">
          <ExternalLink size={17} />
        </a>
      </div>
      <div ref={viewport} className="preview-viewport">
        {failed && (
          <div className="frame-error" role="alert">
            <p>Preview unavailable.</p>
            <button type="button" onClick={() => frame.current?.contentWindow?.location.reload()}>Reload preview</button>
          </div>
        )}
        <div className="preview-frame" style={{ width: width * scale, height: height * scale }}>
          <iframe ref={frame} title="Sablefern House draft" src={href} onLoad={frameLoaded}
            style={{ width, height, transform: `scale(${scale})` }} />
        </div>
      </div>
    </section>
  );
}
