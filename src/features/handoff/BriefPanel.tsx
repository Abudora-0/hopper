import { useEffect, useId, useRef, useState } from "react";
import { api } from "../../api";
import { addWorkspace, BRIEF_TEMPLATE, newWorkspace, removeWorkspace } from "../../core/handoff";
import type { HopperData } from "../../core/model";
import { ConfirmDialog } from "../../components/ConfirmDialog";
import { Select } from "../../components/controls";
import { PlusIcon } from "../../components/icons";
import { useApp } from "../../state/store";
import styles from "./HandoffDialog.module.css";

const SAVE_DELAY_MS = 500;

type SaveState = "idle" | "saving" | "saved" | "error";

/**
 * The selected project's brief, saved to its markdown file as you type.
 * Reports the current text so the handoff pack always starts from it.
 */
export function BriefPanel({ data, onBrief }: { data: HopperData; onBrief(text: string): void }) {
  const headingId = useId();
  const update = useApp((s) => s.update);
  const showToast = useApp((s) => s.showToast);
  const selected = data.workspaces.find((w) => w.id === data.ui.workspaceId) ?? null;
  const id = selected?.id ?? null;

  const [text, setText] = useState("");
  const [saveState, setSaveState] = useState<SaveState>("idle");
  const [newName, setNewName] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const pending = useRef<{ id: string; text: string } | null>(null);
  const timer = useRef<number | undefined>(undefined);

  const flush = () => {
    window.clearTimeout(timer.current);
    const write = pending.current;
    if (!write) return;
    pending.current = null;
    api.writeBrief(write.id, write.text).then(
      () => setSaveState(pending.current ? "saving" : "saved"),
      (e) => {
        setSaveState("error");
        showToast(`Could not save the brief: ${String(e)}`, "error");
      },
    );
  };

  // Save whatever is left when the dialog closes.
  useEffect(() => () => flush(), []);

  useEffect(() => {
    setText("");
    setSaveState("idle");
    if (!id) return;
    let live = true;
    const load = () =>
      api.readBrief(id).then(
        (t) => live && !pending.current && setText(t),
        (e) => showToast(`Could not read the brief: ${String(e)}`, "error"),
      );
    void load();
    // Edits from another window or a text editor, unless we are mid-edit.
    const off = api.onBriefChanged((changed) => changed === id && !pending.current && void load());
    return () => {
      live = false;
      void off.then((fn) => fn());
    };
  }, [id, showToast]);

  useEffect(() => onBrief(text), [text, onBrief]);

  const edit = (value: string) => {
    setText(value);
    if (!id) return;
    pending.current = { id, text: value };
    setSaveState("saving");
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(flush, SAVE_DELAY_MS);
  };

  const select = (next: string) => {
    flush();
    void update((d) => ({ ...d, ui: { ...d.ui, workspaceId: next || null } }));
  };

  const create = async () => {
    const name = newName?.trim();
    if (!name) return;
    flush();
    const workspace = newWorkspace(name, data, Date.now());
    try {
      // Write the file first so the panel finds it when the project is selected.
      await api.writeBrief(workspace.id, BRIEF_TEMPLATE);
    } catch (e) {
      showToast(`Could not create the brief: ${String(e)}`, "error");
      return;
    }
    await update((d) => addWorkspace(d, workspace));
    setNewName(null);
  };

  const remove = async () => {
    setConfirmDelete(false);
    if (!id) return;
    pending.current = null;
    window.clearTimeout(timer.current);
    await update((d) => removeWorkspace(d, id));
    api.deleteBrief(id).catch((e) => showToast(`Could not delete the brief file: ${String(e)}`, "error"));
  };

  const status = { idle: "", saving: "Saving", saved: "Saved", error: "Not saved" }[saveState];

  return (
    <section className={styles.brief} aria-labelledby={headingId}>
      <div className={styles.briefHead}>
        <h3 id={headingId}>Project brief</h3>
        <span className={styles.saveState} aria-live="polite" data-state={saveState}>
          {status}
        </span>
      </div>

      {newName !== null ? (
        <form
          className={styles.projectRow}
          onSubmit={(e) => {
            e.preventDefault();
            void create();
          }}
        >
          <input
            className="input"
            aria-label="Project name"
            placeholder="Project name"
            maxLength={60}
            autoFocus
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            onKeyDown={(e) => e.key === "Escape" && (e.preventDefault(), setNewName(null))}
          />
          <button type="submit" className="btn btn-primary" disabled={!newName.trim()}>
            Create
          </button>
        </form>
      ) : (
        <div className={styles.projectRow}>
          <Select aria-label="Project" value={id ?? ""} onChange={(e) => select(e.target.value)}>
            <option value="">No project</option>
            {data.workspaces.map((w) => (
              <option key={w.id} value={w.id}>
                {w.name}
              </option>
            ))}
          </Select>
          <button type="button" className="btn btn-outline" onClick={() => setNewName("")}>
            <PlusIcon size={18} /> New
          </button>
        </div>
      )}

      {selected ? (
        <>
          <textarea
            className={`input ${styles.textarea} ${styles.briefText}`}
            aria-label={`Brief for ${selected.name}`}
            value={text}
            onChange={(e) => edit(e.target.value)}
          />
          <div className={styles.briefFoot}>
            {api.host !== "browser" && (
              <button
                type="button"
                className="btn btn-ghost"
                onClick={() => api.showBriefsFolder().catch((e) => showToast(String(e), "error"))}
              >
                Show files
              </button>
            )}
            <button type="button" className="btn btn-danger" onClick={() => setConfirmDelete(true)}>
              Delete project
            </button>
          </div>
        </>
      ) : (
        <p className={styles.briefEmpty}>
          Pick a project or start a new one. Its brief, with goals, decisions and open questions, goes at the top of
          every handoff. Briefs are markdown files you can also edit in any text editor.
        </p>
      )}

      <ConfirmDialog
        open={confirmDelete}
        title={`Delete ${selected?.name ?? "project"}?`}
        body="Its brief file is deleted too. Accounts are not affected."
        confirmLabel="Delete project"
        onCancel={() => setConfirmDelete(false)}
        onConfirm={() => void remove()}
      />
    </section>
  );
}
