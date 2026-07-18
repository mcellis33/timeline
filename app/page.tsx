"use client";

import { useState, useRef, useCallback, useEffect } from "react";
import Timeline from "@/components/Timeline";
import type { Category, LifeEvent, TimelineTrack, TimelineData } from "@/lib/types";

const DEFAULT_BIRTH = "1990-01-01";
const DEFAULT_DEATH = "2070-01-01";

const DEFAULT_CATEGORIES: Category[] = [
  { id: "cat-career", name: "Career" },
  { id: "cat-family", name: "Family" },
  { id: "cat-hobbies", name: "Hobbies" },
];

const DEFAULT_TRACKS: TimelineTrack[] = [
  { id: "track-1", name: "All Events", categoryIds: [] },
];

let nextEventId = 1;
let nextCatId = 1;
let nextTrackId = 2; // track-1 already used

const genEventId = () => String(nextEventId++);
const genCatId = () => `cat-${nextCatId++}`;
const genTrackId = () => `track-${nextTrackId++}`;

// ---- Track editor (inline component) ----
function TrackEditor({
  track,
  categories,
  canDelete,
  onUpdate,
  onDelete,
}: {
  track: TimelineTrack;
  categories: Category[];
  canDelete: boolean;
  onUpdate: (t: TimelineTrack) => void;
  onDelete: () => void;
}) {
  const [open, setOpen] = useState(false);

  const toggleCategory = (catId: string, checked: boolean) => {
    let newIds: string[];
    if (checked) {
      if (track.categoryIds.length === 0) return; // already showing all
      newIds = [...track.categoryIds, catId];
      if (categories.every((c) => newIds.includes(c.id))) newIds = [];
    } else {
      if (track.categoryIds.length === 0) {
        newIds = categories.filter((c) => c.id !== catId).map((c) => c.id);
      } else {
        newIds = track.categoryIds.filter((id) => id !== catId);
      }
    }
    onUpdate({ ...track, categoryIds: newIds });
  };

  const filterLabel =
    track.categoryIds.length === 0
      ? "All categories"
      : categories
          .filter((c) => track.categoryIds.includes(c.id))
          .map((c) => c.name)
          .join(", ") || "None";

  return (
    <div className="rounded border border-gray-200 bg-gray-50">
      <div
        className="flex items-center gap-2 px-2.5 py-2 cursor-pointer select-none"
        onClick={() => setOpen((o) => !o)}
      >
        <span className="flex-1 text-sm font-medium text-gray-800 truncate">{track.name}</span>
        <span className="text-xs text-gray-400 shrink-0 truncate max-w-[90px]">{filterLabel}</span>
        <span className="text-gray-400 text-xs">{open ? "▲" : "▼"}</span>
      </div>

      {open && (
        <div className="px-2.5 pb-3 pt-1 space-y-2 border-t border-gray-200">
          <label className="block">
            <span className="text-xs text-gray-500">Name</span>
            <input
              type="text"
              value={track.name}
              onChange={(e) => onUpdate({ ...track, name: e.target.value })}
              onClick={(e) => e.stopPropagation()}
              className="mt-1 block w-full rounded border border-gray-300 px-2 py-1 text-sm focus:border-gray-500 focus:outline-none"
            />
          </label>

          <div>
            <p className="text-xs text-gray-500 mb-1">Categories shown</p>
            <div className="space-y-1">
              {categories.map((cat) => (
                <label key={cat.id} className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={track.categoryIds.length === 0 || track.categoryIds.includes(cat.id)}
                    onChange={(e) => toggleCategory(cat.id, e.target.checked)}
                  />
                  <span className="text-sm text-gray-700">{cat.name}</span>
                </label>
              ))}
            </div>
            {track.categoryIds.length > 0 && (
              <button
                onClick={() => onUpdate({ ...track, categoryIds: [] })}
                className="mt-1.5 text-xs text-gray-500 hover:text-gray-800 underline"
              >
                Show all
              </button>
            )}
          </div>

          {canDelete && (
            <button
              onClick={onDelete}
              className="w-full rounded border border-red-200 px-2 py-1 text-xs font-medium text-red-600 hover:bg-red-50 transition-colors"
            >
              Remove timeline
            </button>
          )}
        </div>
      )}
    </div>
  );
}

// ---- Main page ----
export default function Home() {
  const [birthDate, setBirthDate] = useState(DEFAULT_BIRTH);
  const [deathDate, setDeathDate] = useState(DEFAULT_DEATH);
  const [events, setEvents] = useState<LifeEvent[]>([]);
  const [categories, setCategories] = useState<Category[]>(DEFAULT_CATEGORIES);
  const [tracks, setTracks] = useState<TimelineTrack[]>(DEFAULT_TRACKS);

  // Add event form
  const [newDate, setNewDate] = useState("");
  const [newLabel, setNewLabel] = useState("");
  const [newPriority, setNewPriority] = useState(1);
  const [newCategoryId, setNewCategoryId] = useState(DEFAULT_CATEGORIES[0].id);

  // New category form
  const [newCatName, setNewCatName] = useState("");

  // Edit modal
  const [editingEvent, setEditingEvent] = useState<LifeEvent | null>(null);
  const [editDate, setEditDate] = useState("");
  const [editLabel, setEditLabel] = useState("");
  const [editPriority, setEditPriority] = useState(1);
  const [editCategoryId, setEditCategoryId] = useState("");

  const importRef = useRef<HTMLInputElement>(null);

  // Keep newCategoryId valid when categories change
  useEffect(() => {
    if (categories.length > 0 && !categories.find((c) => c.id === newCategoryId)) {
      setNewCategoryId(categories[0].id);
    }
  }, [categories, newCategoryId]);

  // Load from localStorage on mount
  useEffect(() => {
    try {
      const saved = localStorage.getItem("timeline-data");
      if (saved) {
        const data: TimelineData & { categories?: Category[]; tracks?: TimelineTrack[] } =
          JSON.parse(saved);
        if (data.birthDate) setBirthDate(data.birthDate);
        if (data.deathDate) setDeathDate(data.deathDate);
        if (Array.isArray(data.categories) && data.categories.length > 0)
          setCategories(data.categories);
        if (Array.isArray(data.tracks) && data.tracks.length > 0) setTracks(data.tracks);
        if (Array.isArray(data.events)) {
          const firstCatId = (data.categories ?? DEFAULT_CATEGORIES)[0]?.id ?? DEFAULT_CATEGORIES[0].id;
          setEvents(data.events.map((e) => ({ ...e, categoryId: e.categoryId || firstCatId })));
          const maxId = Math.max(0, ...data.events.map((e) => parseInt(e.id) || 0));
          nextEventId = maxId + 1;
        }
      }
    } catch {
      /* ignore */
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Save to localStorage
  useEffect(() => {
    localStorage.setItem(
      "timeline-data",
      JSON.stringify({ birthDate, deathDate, events, categories, tracks })
    );
  }, [birthDate, deathDate, events, categories, tracks]);

  // Category handlers
  const addCategory = useCallback(() => {
    if (!newCatName.trim()) return;
    setCategories((prev) => [...prev, { id: genCatId(), name: newCatName.trim() }]);
    setNewCatName("");
  }, [newCatName]);

  const deleteCategory = useCallback((id: string) => {
    setCategories((prev) => prev.filter((c) => c.id !== id));
    setTracks((prev) =>
      prev.map((t) => ({ ...t, categoryIds: t.categoryIds.filter((cid) => cid !== id) }))
    );
  }, []);

  // Track handlers
  const addTrack = useCallback(() => {
    setTracks((prev) => [
      ...prev,
      { id: genTrackId(), name: `Timeline ${prev.length + 1}`, categoryIds: [] },
    ]);
  }, []);

  const updateTrack = useCallback((track: TimelineTrack) => {
    setTracks((prev) => prev.map((t) => (t.id === track.id ? track : t)));
  }, []);

  const deleteTrack = useCallback((id: string) => {
    setTracks((prev) => prev.filter((t) => t.id !== id));
  }, []);

  // Event handlers
  const addEvent = useCallback(() => {
    if (!newDate || !newLabel.trim()) return;
    setEvents((prev) =>
      [
        ...prev,
        {
          id: genEventId(),
          date: newDate,
          label: newLabel.trim(),
          priority: newPriority,
          categoryId: newCategoryId,
        },
      ].sort((a, b) => a.date.localeCompare(b.date))
    );
    setNewLabel("");
    setNewDate("");
    setNewPriority(1);
  }, [newDate, newLabel, newPriority, newCategoryId]);

  const deleteEvent = useCallback((id: string) => {
    setEvents((prev) => prev.filter((e) => e.id !== id));
  }, []);

  const openEdit = useCallback(
    (id: string) => {
      const ev = events.find((e) => e.id === id);
      if (!ev) return;
      setEditingEvent(ev);
      setEditDate(ev.date);
      setEditLabel(ev.label);
      setEditPriority(ev.priority);
      setEditCategoryId(ev.categoryId || categories[0]?.id || "");
    },
    [events, categories]
  );

  const saveEdit = useCallback(() => {
    if (!editingEvent || !editDate || !editLabel.trim()) return;
    setEvents((prev) =>
      prev.map((e) =>
        e.id === editingEvent.id
          ? { ...e, date: editDate, label: editLabel.trim(), priority: editPriority, categoryId: editCategoryId }
          : e
      )
    );
    setEditingEvent(null);
  }, [editingEvent, editDate, editLabel, editPriority, editCategoryId]);

  const deleteFromEdit = useCallback(() => {
    if (!editingEvent) return;
    setEvents((prev) => prev.filter((e) => e.id !== editingEvent.id));
    setEditingEvent(null);
  }, [editingEvent]);

  useEffect(() => {
    if (!editingEvent) return;
    const handler = (e: KeyboardEvent) => {
      if (e.key === "Escape") setEditingEvent(null);
      if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) saveEdit();
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [editingEvent, saveEdit]);

  // Import / Export
  const exportJSON = useCallback(() => {
    const data: TimelineData = { birthDate, deathDate, events, categories, tracks };
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "timeline.json";
    a.click();
    URL.revokeObjectURL(url);
  }, [birthDate, deathDate, events, categories, tracks]);

  const importJSON = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      try {
        const data: TimelineData = JSON.parse(ev.target?.result as string);
        if (data.birthDate) setBirthDate(data.birthDate);
        if (data.deathDate) setDeathDate(data.deathDate);
        if (Array.isArray(data.categories) && data.categories.length > 0)
          setCategories(data.categories);
        if (Array.isArray(data.tracks) && data.tracks.length > 0) setTracks(data.tracks);
        if (Array.isArray(data.events)) setEvents(data.events);
      } catch {
        alert("Invalid JSON file.");
      }
    };
    reader.readAsText(file);
    e.target.value = "";
  }, []);

  const inputCls =
    "mt-1 block w-full rounded border border-gray-300 px-2 py-1.5 text-sm focus:border-gray-500 focus:outline-none";

  return (
    <div className="flex h-screen w-screen overflow-hidden">
      {/* Sidebar */}
      <aside className="w-72 shrink-0 bg-white border-r border-gray-200 flex flex-col overflow-hidden">
        <div className="p-4 border-b border-gray-200">
          <h1 className="text-lg font-semibold text-gray-900">Life Timeline</h1>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-5">

          {/* Date range */}
          <section className="space-y-3">
            <h2 className="text-xs font-semibold uppercase tracking-wide text-gray-500">
              Date Range
            </h2>
            <label className="block">
              <span className="text-sm text-gray-700">Birth date</span>
              <input type="date" value={birthDate} onChange={(e) => setBirthDate(e.target.value)} className={inputCls} />
            </label>
            <label className="block">
              <span className="text-sm text-gray-700">Estimated death date</span>
              <input type="date" value={deathDate} onChange={(e) => setDeathDate(e.target.value)} className={inputCls} />
            </label>
          </section>

          {/* Categories */}
          <section className="space-y-2">
            <h2 className="text-xs font-semibold uppercase tracking-wide text-gray-500">
              Categories
            </h2>
            <ul className="space-y-1">
              {categories.map((cat) => (
                <li key={cat.id} className="flex items-center gap-2 rounded border border-gray-100 bg-gray-50 px-2.5 py-1.5">
                  <span className="flex-1 text-sm text-gray-800">{cat.name}</span>
                  <button
                    onClick={() => deleteCategory(cat.id)}
                    className="text-gray-400 hover:text-red-500 transition-colors text-xs"
                    aria-label={`Delete ${cat.name}`}
                  >
                    ✕
                  </button>
                </li>
              ))}
            </ul>
            <div className="flex gap-2">
              <input
                type="text"
                value={newCatName}
                onChange={(e) => setNewCatName(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && addCategory()}
                placeholder="New category"
                className="flex-1 rounded border border-gray-300 px-2 py-1 text-sm focus:border-gray-500 focus:outline-none"
              />
              <button
                onClick={addCategory}
                disabled={!newCatName.trim()}
                className="rounded bg-gray-900 px-3 py-1 text-sm font-medium text-white hover:bg-gray-700 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
              >
                Add
              </button>
            </div>
          </section>

          {/* Timelines (tracks) */}
          <section className="space-y-2">
            <h2 className="text-xs font-semibold uppercase tracking-wide text-gray-500">
              Timelines
            </h2>
            <div className="space-y-1.5">
              {tracks.map((track) => (
                <TrackEditor
                  key={track.id}
                  track={track}
                  categories={categories}
                  canDelete={tracks.length > 1}
                  onUpdate={updateTrack}
                  onDelete={() => deleteTrack(track.id)}
                />
              ))}
            </div>
            <button
              onClick={addTrack}
              className="w-full rounded border border-dashed border-gray-300 px-3 py-1.5 text-sm text-gray-500 hover:border-gray-400 hover:text-gray-700 transition-colors"
            >
              + Add Timeline
            </button>
          </section>

          {/* Add event */}
          <section className="space-y-3">
            <h2 className="text-xs font-semibold uppercase tracking-wide text-gray-500">
              Add Event
            </h2>
            <label className="block">
              <span className="text-sm text-gray-700">Date</span>
              <input type="date" value={newDate} onChange={(e) => setNewDate(e.target.value)} className={inputCls} />
            </label>
            <label className="block">
              <span className="text-sm text-gray-700">Label</span>
              <input
                type="text"
                value={newLabel}
                onChange={(e) => setNewLabel(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && addEvent()}
                placeholder="e.g. Got married"
                className={inputCls}
              />
            </label>
            <label className="block">
              <span className="text-sm text-gray-700">Category</span>
              <select value={newCategoryId} onChange={(e) => setNewCategoryId(e.target.value)} className={inputCls}>
                {categories.map((cat) => (
                  <option key={cat.id} value={cat.id}>{cat.name}</option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="text-sm text-gray-700">Priority</span>
              <input
                type="number"
                min={1}
                value={newPriority}
                onChange={(e) => setNewPriority(Math.max(1, parseInt(e.target.value) || 1))}
                className={inputCls}
              />
              <p className="mt-0.5 text-xs text-gray-400">Higher = shown first when crowded</p>
            </label>
            <button
              onClick={addEvent}
              disabled={!newDate || !newLabel.trim()}
              className="w-full rounded bg-gray-900 px-3 py-2 text-sm font-medium text-white hover:bg-gray-700 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
            >
              Add Event
            </button>
          </section>

          {/* Events list */}
          {events.length > 0 && (
            <section className="space-y-2">
              <h2 className="text-xs font-semibold uppercase tracking-wide text-gray-500">
                Events ({events.length})
              </h2>
              <ul className="space-y-1.5">
                {[...events]
                  .sort((a, b) => b.priority - a.priority || a.date.localeCompare(b.date))
                  .map((ev) => {
                    const cat = categories.find((c) => c.id === ev.categoryId);
                    return (
                      <li
                        key={ev.id}
                        className="flex items-start gap-2 rounded border border-gray-100 bg-gray-50 px-2.5 py-2"
                      >
                        <div className="flex-1 min-w-0 cursor-pointer" onClick={() => openEdit(ev.id)}>
                          <p className="truncate text-sm font-medium text-gray-900 hover:text-gray-600">
                            {ev.label}
                          </p>
                          <p className="text-xs text-gray-500">
                            {ev.date} &middot; {cat?.name ?? "—"} &middot; priority {ev.priority}
                          </p>
                        </div>
                        <button
                          onClick={() => deleteEvent(ev.id)}
                          className="mt-0.5 shrink-0 text-gray-400 hover:text-red-500 transition-colors"
                          aria-label="Delete event"
                        >
                          ✕
                        </button>
                      </li>
                    );
                  })}
              </ul>
            </section>
          )}
        </div>

        {/* Import / Export */}
        <div className="p-4 border-t border-gray-200 space-y-2">
          <button onClick={exportJSON} className="w-full rounded border border-gray-300 px-3 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 transition-colors">
            Export JSON
          </button>
          <button onClick={() => importRef.current?.click()} className="w-full rounded border border-gray-300 px-3 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 transition-colors">
            Import JSON
          </button>
          <input ref={importRef} type="file" accept="application/json,.json" onChange={importJSON} className="hidden" />
        </div>
      </aside>

      {/* Timeline canvas area */}
      <main className="flex-1 overflow-hidden bg-white">
        <Timeline
          events={events}
          tracks={tracks}
          startDate={birthDate}
          endDate={deathDate}
          onEditEvent={openEdit}
        />
      </main>

      {/* Edit modal */}
      {editingEvent && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40"
          onClick={(e) => e.target === e.currentTarget && setEditingEvent(null)}
        >
          <div className="bg-white rounded-lg shadow-2xl w-80 p-6 space-y-4">
            <h2 className="text-base font-semibold text-gray-900">Edit Event</h2>

            <label className="block">
              <span className="text-sm text-gray-700">Date</span>
              <input type="date" value={editDate} onChange={(e) => setEditDate(e.target.value)} autoFocus className={inputCls} />
            </label>

            <label className="block">
              <span className="text-sm text-gray-700">Label</span>
              <input
                type="text"
                value={editLabel}
                onChange={(e) => setEditLabel(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && saveEdit()}
                className={inputCls}
              />
            </label>

            <label className="block">
              <span className="text-sm text-gray-700">Category</span>
              <select value={editCategoryId} onChange={(e) => setEditCategoryId(e.target.value)} className={inputCls}>
                {categories.map((cat) => (
                  <option key={cat.id} value={cat.id}>{cat.name}</option>
                ))}
              </select>
            </label>

            <label className="block">
              <span className="text-sm text-gray-700">Priority</span>
              <input
                type="number"
                min={1}
                value={editPriority}
                onChange={(e) => setEditPriority(Math.max(1, parseInt(e.target.value) || 1))}
                className={inputCls}
              />
            </label>

            <div className="flex gap-2 pt-1">
              <button
                onClick={saveEdit}
                disabled={!editDate || !editLabel.trim()}
                className="flex-1 rounded bg-gray-900 px-3 py-2 text-sm font-medium text-white hover:bg-gray-700 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
              >
                Save
              </button>
              <button
                onClick={() => setEditingEvent(null)}
                className="flex-1 rounded border border-gray-300 px-3 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 transition-colors"
              >
                Cancel
              </button>
            </div>

            <button
              onClick={deleteFromEdit}
              className="w-full rounded border border-red-200 px-3 py-2 text-sm font-medium text-red-600 hover:bg-red-50 transition-colors"
            >
              Delete Event
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
