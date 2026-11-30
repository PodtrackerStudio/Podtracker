"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import styles from "./editList.module.css";

const MAX_TITLE = 200;
const MAX_DESCRIPTION = 2000;

/**
 * Lets the owner fix a list's title or write its description, in place.
 *
 * **Why the description earns a form of its own.** A list page is a grid of
 * cover art: the item names sit in `alt` text and the `media-thumb` hover
 * popup, which is the design, but it leaves a page with almost nothing to
 * read. The description is the only prose the owner controls, and until now it
 * could only be set at creation — so improving it meant rebuilding the list at
 * a new URL.
 *
 * **The URL does not move when the title changes.** The slug was minted once
 * and is permanent (src/lib/listSlug.ts), so a title can be rewritten as often
 * as it likes — in the heading, the `<title>` tag and the structured data —
 * without breaking a single link that points here. That is the whole reason
 * the slug is fixed rather than re-derived on every read.
 *
 * Not from a Figma frame; there is none for this. The fields are the create
 * form's, copied so the two look like one feature.
 */
export function EditListForm({
  listId,
  initialTitle,
  initialDescription,
}: {
  listId: string;
  initialTitle: string;
  initialDescription: string | null;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState(initialTitle);
  const [description, setDescription] = useState(initialDescription ?? "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function cancel() {
    // Back to what is actually saved, so cancelling cannot leave edits
    // sitting in a closed form waiting to confuse the next open.
    setTitle(initialTitle);
    setDescription(initialDescription ?? "");
    setError(null);
    setOpen(false);
  }

  async function save() {
    const trimmed = title.trim();
    if (!trimmed) {
      setError("A list needs a title.");
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const res = await fetch("/api/lists", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ listId, title: trimmed, description: description.trim() }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => null);
        setError(data?.error ?? "Could not save those changes.");
        return;
      }
      setOpen(false);
      // The page is a server component; this is what re-reads it.
      router.refresh();
    } catch {
      setError("Could not reach the server.");
    } finally {
      setSaving(false);
    }
  }

  if (!open) {
    return (
      <button type="button" className={styles.editBtn} onClick={() => setOpen(true)}>
        Edit details
      </button>
    );
  }

  return (
    <div className={styles.form}>
      <div className={styles.field}>
        <label htmlFor="edit-list-title">Title</label>
        <input
          id="edit-list-title"
          type="text"
          value={title}
          maxLength={MAX_TITLE}
          onChange={(e) => setTitle(e.target.value)}
        />
      </div>

      <div className={styles.field}>
        <label htmlFor="edit-list-description">Description</label>
        <textarea
          id="edit-list-description"
          value={description}
          maxLength={MAX_DESCRIPTION}
          placeholder="What is this list, who is it for, and why these picks?"
          onChange={(e) => setDescription(e.target.value)}
        />
        {/* The count is here because this field has a real reason to be long:
            it is the only text on the page a search engine can read. */}
        <div className={styles.counter}>
          {description.trim() ? `${description.trim().split(/\s+/).length} words` : "No description yet"}
          {description.length > MAX_DESCRIPTION - 200 && ` · ${MAX_DESCRIPTION - description.length} characters left`}
        </div>
      </div>

      {error && <div className={styles.error}>{error}</div>}

      <div className={styles.actions}>
        <button type="button" className={styles.saveBtn} onClick={save} disabled={saving}>
          {saving ? "Saving…" : "Save"}
        </button>
        <button type="button" className={styles.cancelBtn} onClick={cancel} disabled={saving}>
          Cancel
        </button>
      </div>
    </div>
  );
}
