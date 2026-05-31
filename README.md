# Similarity Annotation App

## Run

```powershell
cd d:\phd\code\ai4debunk_org_offic\similarity-annotation-app-v2
pip install -r requirements.txt
python app.py
```

Open: **http://127.0.0.1:5000**

Optional — set data folder before start:

```powershell
$env:DATA_DIR = "D:\path\to\json\folder"
python app.py
```

Or set the folder in the startup dialog.

Stop: `Ctrl+C` in the terminal.

## Use

1. On startup: choose **title**, **text**, or **summary** (what to compare).
2. Set **data folder** (folder with `.json` task files).
3. Click **Start annotating**.
4. Left = reference. Right = 3 candidates. Metadata and IDs always shown.
5. Set similarity slider for each candidate (`0.0`–`1.0`, step `0.1`).
6. Click **Save** — writes `annotation` into the same JSON file.
7. **Previous** / **Next** to move between tasks. **Next** auto-saves if there are unsaved changes.
8. Sidebar / dropdown: jump to any task. **done** = file has `annotation` key.

Change display mode anytime via **Settings**.

## Input format

One task per `.json` file in the data folder:

```json
{
  "id": "task-001",
  "reference": {
    "id": "ref-001",
    "title": "...",
    "text": "...",
    "summary": "..."
  },
  "candidates": [
    { "id": "cand-001-a", "title": "...", "text": "...", "summary": "..." },
    { "id": "cand-001-b", "title": "...", "text": "...", "summary": "..." },
    { "id": "cand-001-c", "title": "...", "text": "...", "summary": "..." }
  ],
  "metadata": {
    "source": "any-key-value-pairs"
  }
}
```

- Exactly **3** candidates required.
- Each `id` must be unique within the file.
- `metadata` is optional; any keys are shown as-is.

## Output format

After save, the app adds:

```json
"annotation": {
  "display_mode": "title",
  "scores": {
    "cand-001-a": 0.8,
    "cand-001-b": 0.2,
    "cand-001-c": 0.7
  },
  "annotator": "optional-name",
  "created_at": "2026-05-31T11:14:40Z",
  "updated_at": "2026-05-31T11:14:40Z"
}
```

- `scores` keys must match candidate `id` values.
- Presence of `annotation` marks the task as done.

See `sample_data/` for examples.
