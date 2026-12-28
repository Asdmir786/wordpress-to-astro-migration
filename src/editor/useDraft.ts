import { useEffect, useState } from "react";
import { isSiteContent, paletteError, type SiteContent } from "./content";
import type { Draft as Snapshot } from "../server/editor";

class EditorError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
  }
}

type Operation = "load" | "save" | "publish" | "restore" | "refresh";

async function request(operation: Operation, body?: object, signal?: AbortSignal): Promise<Snapshot> {
  const publishing = operation === "publish" || operation === "restore";
  const response = await fetch(publishing ? "/api/editor/publish" : "/api/editor/draft", {
    method: publishing ? "POST" : body ? "PUT" : "GET",
    headers: body ? { "Content-Type": "application/json" } : undefined,
    body: body ? JSON.stringify(body) : undefined,
    signal,
    cache: "no-store",
  });
  const data = await response.json().catch(() => null);
  if (!response.ok || !data || !isSiteContent(data.content)) {
    throw new EditorError(data?.message ?? "The editor could not load this revision.", response.status);
  }
  return data;
}

function errorDetails(error: unknown) {
  return error instanceof EditorError
    ? error
    : new EditorError("Connection interrupted. Check your connection and try again.", 0);
}

export function useDraft() {
  const [saved, setSaved] = useState<Snapshot>();
  const [draft, setDraft] = useState<SiteContent>();
  const [operation, setOperation] = useState<Operation | null>("load");
  const [error, setError] = useState<EditorError>();
  const [attempt, setAttempt] = useState(0);

  const dirty = !!draft && draft !== saved?.content;
  const validation = draft && !isSiteContent(draft as unknown)
    ? paletteError(draft.theme) ?? "Enter a heading and description for each section before saving."
    : null;

  useEffect(() => {
    const controller = new AbortController();
    request("load", undefined, controller.signal).then((initial) => {
      setSaved(initial);
      setDraft(initial.content);
      setOperation(null);
    }).catch((problem) => {
      if (!controller.signal.aborted) {
        setError(errorDetails(problem));
        setOperation(null);
      }
    });
    return () => controller.abort();
  }, [attempt]);

  // Keep one write in flight. Edits made during a save use its returned version on the next pass.
  useEffect(() => {
    if (!saved || !dirty || !draft || operation || validation || error || saved.status === "publishing") return;
    const timer = window.setTimeout(() => {
      setOperation("save");
      request("save", { content: draft, version: saved.version })
        .then((updated) => {
          setSaved(updated);
          setDraft((current) => current === draft ? updated.content : current);
        })
        .catch((problem) => setError(errorDetails(problem)))
        .finally(() => setOperation(null));
    }, 450);
    return () => window.clearTimeout(timer);
  }, [draft, dirty, saved, operation, validation, error]);

  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  useEffect(() => {
    if (saved?.status !== "publishing" || operation || error) return;
    const controller = new AbortController();
    const poll = window.setTimeout(() => {
      request("refresh", undefined, controller.signal).then((updated) => {
        setSaved(updated);
        setDraft(updated.content);
      }).catch((problem) => {
        if (!controller.signal.aborted) setError(errorDetails(problem));
      });
    }, 3000);
    return () => {
      window.clearTimeout(poll);
      controller.abort();
    };
  }, [saved, operation, error]);

  async function submit(action: "publish" | "restore") {
    if (dirty || operation || !saved || saved.status === "publishing") return;
    setError(undefined);
    setOperation(action);
    try {
      const updated = await request(action, { version: saved.version, restore: action === "restore" });
      setSaved(updated);
      setDraft(updated.content);
    } catch (problem) {
      setError(errorDetails(problem));
    } finally {
      setOperation(null);
    }
  }

  function retry() {
    if (!saved || error?.status === 409) {
      setOperation("load");
      setAttempt((previous) => previous + 1);
    }
    setError(undefined);
  }

  return { saved, draft, setDraft, dirty, operation, error, validation, retry, submit };
}
