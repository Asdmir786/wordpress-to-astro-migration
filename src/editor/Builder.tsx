import { useId, useState } from "react";
import { ArrowDown, ArrowUp, Check, ChevronDown, Eye, EyeOff } from "lucide-react";
import {
  photos, sectionLabels, type Page, type Photo, type Section, type SiteContent, type Theme,
} from "./content";

interface FieldsProps {
  title: string;
  text: string;
  photo: Photo | null;
  homepage?: boolean;
  onChange: (patch: Partial<Pick<Section, "title" | "text" | "photo">>) => void;
}

function Fields({ title, text, photo, homepage, onChange }: FieldsProps) {
  const fieldId = useId();
  return (
    <div className="text-fields">
      <div className="field">
        <label htmlFor={fieldId + "-heading"}>Heading</label>
        <textarea id={fieldId + "-heading"} value={title} rows={2} maxLength={100} required aria-invalid={!title.trim()}
          onChange={(event) => onChange({ title: event.currentTarget.value })} />
      </div>
      <div className="field">
        <label htmlFor={fieldId + "-text"}>{homepage ? "Description" : "Introduction"}</label>
        <textarea id={fieldId + "-text"} value={text} rows={3} maxLength={homepage ? 1200 : 500} required aria-invalid={!text.trim()}
          onChange={(event) => onChange({ text: event.currentTarget.value })} />
      </div>
      {photo && (
        <fieldset>
          <legend>Photo</legend>
          <div className="photo-grid">
            {(Object.keys(photos) as Photo[]).map((key) => (
              <button key={key} type="button" aria-pressed={photo === key}
                aria-label={photos[key].label} title={photos[key].label} onClick={() => onChange({ photo: key })}>
                <img src={`/assets/${key}.webp`} alt="" width={90} height={72} />
                {photo === key && <Check size={16} aria-hidden="true" />}
              </button>
            ))}
          </div>
        </fieldset>
      )}
    </div>
  );
}

interface Props {
  content: SiteContent;
  onChange: (content: SiteContent) => void;
  page: Page;
  focusSection: (id: string) => void;
}

export default function Builder({ content, onChange, page, focusSection }: Props) {
  const [open, setOpen] = useState<string | null>("hero");
  const [announcement, announce] = useState("");
  const { sections, theme, pages } = content;

  function updateSection(id: string, patch: Partial<Section>) {
    onChange({ ...content, sections: sections.map((section) => section.id === id ? { ...section, ...patch } : section) });
    focusSection(id);
  }

  function move(index: number, delta: number) {
    const position = index + delta;
    const item = sections[index];
    if (!item || index === 0 || position < 1 || position >= sections.length) return;
    const next = sections.slice();
    next.splice(index, 1);
    next.splice(position, 0, item);
    onChange({ ...content, sections: next });
    focusSection(item.id);
    announce(`${sectionLabels[item.id]} moved to position ${position + 1} of ${next.length}.`);
  }

  function updateLayout(patch: Partial<Theme>) {
    onChange({ ...content, theme: { ...theme, ...patch } });
    focusSection(patch.footer ? "footer" : "header");
  }

  return (
    <>
      <div className="layout-options">
        <div className="field">
          <label htmlFor="header-layout">Header</label>
          <select id="header-layout" value={theme.header} onChange={(e) => updateLayout({ header: e.currentTarget.value as Theme["header"] })}>
            <option value="standard">Inline</option>
            <option value="centered">Centered</option>
          </select>
        </div>
        <div className="field">
          <label htmlFor="footer-layout">Footer</label>
          <select id="footer-layout" value={theme.footer} onChange={(e) => updateLayout({ footer: e.currentTarget.value as Theme["footer"] })}>
            <option value="standard">Full</option>
            <option value="compact">Compact</option>
          </select>
        </div>
      </div>
      {page === "home" ? (
        <div className="home-sections">
          <h2>Homepage sections</h2>
          <p className="visually-hidden" role="status">{announcement}</p>
          {sections.map((section, index) => {
            const { id, hidden } = section;
            const label = sectionLabels[id];
            const expanded = open === id;
            return (
              <section key={id} className="section-row" aria-label={label}>
                <div className="section-toolbar">
                  <button type="button" className="section-toggle" aria-expanded={expanded} aria-controls={`fields-${id}`}
                    onClick={() => {
                      setOpen(expanded ? null : id);
                      if (!expanded) focusSection(id);
                    }}>
                    <ChevronDown size={16} aria-hidden="true" />
                    <span>{label}{hidden && <small>Hidden</small>}</span>
                  </button>
                  {id !== "hero" && (
                    <>
                      <button type="button" className="icon-btn" aria-label={`Move ${label} up`} title="Move up"
                        aria-disabled={index === 1} onClick={() => move(index, -1)}>
                        <ArrowUp size={16} />
                      </button>
                      <button type="button" className="icon-btn" aria-label={`Move ${label} down`} title="Move down"
                        aria-disabled={index === sections.length - 1} onClick={() => move(index, 1)}>
                        <ArrowDown size={16} />
                      </button>
                      <button type="button" className="icon-btn" aria-label={`${hidden ? "Show" : "Hide"} ${label}`}
                        title={hidden ? "Show section" : "Hide section"} onClick={() => updateSection(id, { hidden: !hidden })}>
                        {hidden ? <EyeOff size={16} /> : <Eye size={16} />}
                      </button>
                    </>
                  )}
                </div>
                <div id={`fields-${id}`} hidden={!expanded}>
                  <Fields {...section} homepage onChange={(patch) => updateSection(id, patch)} />
                </div>
              </section>
            );
          })}
        </div>
      ) : (
        <Fields title={pages[page].title} text={pages[page].excerpt} photo={pages[page].photo}
          onChange={({ text, ...patch }) => {
            const updated = { ...pages[page], ...patch, excerpt: text ?? pages[page].excerpt };
            onChange({ ...content, pages: { ...pages, [page]: updated } });
            focusSection(patch.photo ? "photo" : "header");
          }} />
      )}
    </>
  );
}
