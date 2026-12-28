import { useRef, useState } from "react";
import { ArrowLeft, Check, ExternalLink, Eye, History, LoaderCircle, Pencil, RotateCw } from "lucide-react";
import Appearance from "./Appearance";
import Builder from "./Builder";
import Preview from "./Preview";
import { pageLabels, type Page } from "./content";
import { useDraft } from "./useDraft";

export default function SiteEditor() {
  const { saved, draft, setDraft, dirty, operation, error, validation, retry, submit } = useDraft();
  const [builder, setBuilder] = useState(false);
  const [preview, setPreview] = useState(false);
  const [focus, focusSection] = useState("");
  const [page, setPage] = useState<Page>("home");
  const [confirm, setConfirm] = useState<"restore" | "publish">("publish");
  const dialog = useRef<HTMLDialogElement>(null);

  function choosePage(next: Page) {
    setPage(next);
    focusSection("");
  }

  function ask(action: "restore" | "publish") {
    setConfirm(action);
    dialog.current?.showModal();
  }

  const errorAction = error?.status === 401 || error?.status === 403
    ? <a href="/login/?next=/staff/editor/">Sign in again</a>
    : <button type="button" onClick={retry}><RotateCw size={15} />{error?.status === 409 ? "Load latest and discard my edits" : "Try again"}</button>;

  if (!draft || !saved) {
    return (
      <main className="editor-shell editor-start" id="main-content">
        <a href="/staff/"><ArrowLeft size={17} /> Reservations desk</a>
        {error ? <div role="alert">{error.message} {errorAction}</div> : <p role="status">Opening site editor…</p>}
      </main>
    );
  }

  const demo = saved.role === "demo";
  const publishing = operation === "publish" || saved.status === "publishing";
  const locked = publishing || operation === "restore" || operation === "load";
  const published = saved.status === "published" && !dirty;
  const busy = locked || operation === "save";
  const restoreEnabled = !busy && !dirty && !error;
  let status = "Draft saved";
  if (published) status = demo ? "Published privately" : "Published";
  if (dirty) status = "Unsaved changes";
  if (operation === "save") status = "Saving…";
  if (operation === "restore") status = "Restoring…";
  if (publishing) status = "Publishing…";
  if (saved.status === "failed" && !dirty && !busy) status = "Publish failed";

  return (
    <main id="main-content" className="editor-shell" data-view={preview ? "preview" : "edit"}>
      <header className="editor-bar">
        <a href="/staff/" className="icon-btn" aria-label="Back to reservations desk" title="Back to reservations desk">
          <ArrowLeft size={19} />
        </a>
        <div className="editor-name">
          <h1>Site editor</h1>
          <span>Sablefern House</span>
        </div>
        <div className="save-state" role="status">
          {busy ? <LoaderCircle className="saving" size={15} /> : !dirty && !error && saved.status !== "failed" && <Check size={15} />}
          {status}
        </div>
        {saved.canRestore && (
          <button type="button" disabled={!restoreEnabled} className="icon-btn"
            title="Restore previous version" aria-label="Restore previous version" onClick={() => ask("restore")}>
            <History size={18} />
          </button>
        )}
        <button type="button" className="mobile-preview icon-btn" aria-label={preview ? "Edit site" : "Preview site"}
          onClick={() => setPreview(!preview)}>
          {preview ? <Pencil size={17} /> : <Eye size={18} />}
        </button>
        <button type="button" className="button publish-action"
          disabled={busy || dirty || published || !!error}
          onClick={() => demo ? submit("publish") : ask("publish")}>
          {demo ? "Publish privately" : "Publish"}
        </button>
      </header>

      {(error || validation || saved.status === "failed") && (
        <div className="editor-alert" role="alert">
          <span>{error?.message || validation || saved.message || "Publishing failed. Your draft is saved. Try publishing again."}</span>
          {error && errorAction}
        </div>
      )}
      <div className="studio">
        <aside className="editor-tools" aria-label="Editing controls">
          <div className="panel-heading">
            <div className="field page-picker">
              <label htmlFor="editor-page">Page</label>
              <select id="editor-page" value={page} onChange={(event) => choosePage(event.currentTarget.value as Page)}>
                {Object.entries(pageLabels).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
              </select>
            </div>
            <div role="group" aria-label="Editor mode" className="editor-modes">
              <button type="button" aria-pressed={!builder} onClick={() => setBuilder(false)}>Quick appearance</button>
              <button type="button" aria-pressed={builder} onClick={() => setBuilder(true)}>Theme builder</button>
            </div>
          </div>
          <div className="panel-scroll" key={builder ? page : "theme"}>
            <fieldset className="editor-fields" disabled={locked}>
              {builder
                ? <Builder content={draft} onChange={setDraft} page={page} focusSection={focusSection} />
                : <Appearance theme={draft.theme} onChange={(patch) => {
                  focusSection("header");
                  setDraft({ ...draft, theme: { ...draft.theme, ...patch } });
                }} />}
            </fieldset>
          </div>
          <div className="panel-foot">
            {published
              ? <a href={demo ? `/preview/?published=1&page=${page}` : page === "home" ? "/" : `/${page}/`} target="_blank" rel="noopener">
                  {demo ? "View private site" : "View published site"} <ExternalLink size={14} />
                </a>
              : <span>{demo ? "Only you can see the changes in this session." : "Publishing updates the public venue website."}</span>}
          </div>
        </aside>
        <Preview page={page} onPageChange={choosePage} version={saved.version} focus={focus} pending={dirty} />
      </div>
      <dialog ref={dialog} className="editor-confirm" aria-labelledby="confirm-title">
        <h2 id="confirm-title">{confirm === "restore" ? "Restore the previous version?" : "Publish this version?"}</h2>
        <p>{confirm === "restore"
          ? "This replaces your current draft. You can review the restored version before publishing it."
          : "The public website will update once the new version passes its checks."}</p>
        <div>
          <button type="button" className="button button-quiet" onClick={() => dialog.current?.close()}>Cancel</button>
          <button type="button" className="button" onClick={() => {
            dialog.current?.close();
            void submit(confirm);
          }}>{confirm === "restore" ? "Restore to draft" : "Publish site"}</button>
        </div>
      </dialog>
    </main>
  );
}
