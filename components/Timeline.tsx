"use client";

import { useRef, useEffect, useCallback, useState } from "react";
import type { LifeEvent, TimelineTrack } from "@/lib/types";

interface Props {
  events: LifeEvent[];
  tracks: TimelineTrack[];
  startDate: string;
  endDate: string;
  onEditEvent?: (id: string) => void;
}

const MARGIN = 80;
const FONT = "12px sans-serif";
const FONT_SIZE = 12;
const TICK_H = 16;
const LABEL_GAP = 3;
const COS30 = Math.cos(Math.PI / 6);
const SIN30 = Math.sin(Math.PI / 6);
const LABEL_ANGLE = -Math.PI / 6;
const TOP_PAD = 24;
const BOTTOM_PAD = 42;
const MIN_TRACK_H = 120;
const LINE_Y_RATIO = 0.68;

function getTickInterval(pixelsPerYear: number): { years?: number; months?: number } {
  if (pixelsPerYear < 3) return { years: 100 };
  if (pixelsPerYear < 6) return { years: 50 };
  if (pixelsPerYear < 12) return { years: 25 };
  if (pixelsPerYear < 25) return { years: 10 };
  if (pixelsPerYear < 50) return { years: 5 };
  if (pixelsPerYear < 100) return { years: 2 };
  if (pixelsPerYear < 250) return { years: 1 };
  if (pixelsPerYear < 700) return { months: 6 };
  if (pixelsPerYear < 1500) return { months: 3 };
  return { months: 1 };
}

function addMonths(date: Date, n: number): Date {
  const d = new Date(date);
  d.setMonth(d.getMonth() + n);
  return d;
}

function formatTickLabel(date: Date, interval: { years?: number; months?: number }): string {
  if (interval.years) return String(date.getFullYear());
  return date.toLocaleDateString("en-US", { month: "short", year: "numeric" });
}

function hitTestLabel(cx: number, cy: number, anchorX: number, anchorY: number, labelW: number): boolean {
  const dx = cx - anchorX;
  const dy = cy - anchorY;
  const u = dx * COS30 - dy * SIN30;
  const v = dx * SIN30 + dy * COS30;
  const PAD = 4;
  return u >= -PAD && u <= labelW + PAD && v >= -FONT_SIZE - PAD && v <= PAD;
}

interface RenderedEvent {
  id: string;
  x: number;
  anchorY: number;
  labelW: number;
  timelineY: number;
}

export default function Timeline({ events, tracks, startDate, endDate, onEditEvent }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const renderedEventsRef = useRef<RenderedEvent[]>([]);

  const state = useRef({
    zoom: 1,
    panOffset: 0,
    isDragging: false,
    lastMouseX: 0,
    mouseDownX: 0,
    mouseDownY: 0,
    width: 800,
    height: 400,
  });

  const [renderTick, setRenderTick] = useState(0);
  const triggerRender = useCallback(() => setRenderTick((n) => n + 1), []);
  const [cursorStyle, setCursorStyle] = useState("grab");

  // Resize observer
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    const observer = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const { width, height } = entry.contentRect;
        const canvas = canvasRef.current;
        if (canvas) {
          const dpr = window.devicePixelRatio || 1;
          canvas.width = Math.round(width * dpr);
          canvas.height = Math.round(height * dpr);
          canvas.style.width = `${width}px`;
          canvas.style.height = `${height}px`;
        }
        state.current.width = width;
        state.current.height = height;
        triggerRender();
      }
    });
    observer.observe(container);
    return () => observer.disconnect();
  }, [triggerRender]);

  // Draw
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const { zoom, panOffset, width, height } = state.current;
    const dpr = window.devicePixelRatio || 1;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, height);

    const startMs = startDate ? new Date(startDate).getTime() : new Date("1990-01-01").getTime();
    const endMs = endDate ? new Date(endDate).getTime() : new Date("2070-01-01").getTime();
    const totalMs = endMs - startMs;
    if (totalMs <= 0) return;

    const baseWidth = width - 2 * MARGIN;
    const getX = (ms: number) => MARGIN + ((ms - startMs) / totalMs) * baseWidth * zoom + panOffset;
    const startX = getX(startMs);
    const endX = getX(endMs);

    const numTracks = tracks.length || 1;
    const availH = height - TOP_PAD - BOTTOM_PAD;
    const trackH = Math.max(MIN_TRACK_H, availH / numTracks);

    // --- Today marker (spans all tracks) ---
    const todayX = getX(Date.now());
    if (todayX >= 0 && todayX <= width) {
      ctx.save();
      ctx.strokeStyle = "rgba(200, 60, 60, 0.6)";
      ctx.lineWidth = 1;
      ctx.setLineDash([4, 3]);
      ctx.beginPath();
      ctx.moveTo(todayX, TOP_PAD);
      ctx.lineTo(todayX, TOP_PAD + numTracks * trackH);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = "rgba(200, 60, 60, 0.8)";
      ctx.font = "10px sans-serif";
      ctx.textAlign = "center";
      ctx.fillText("Today", todayX, 13);
      ctx.restore();
    }

    // --- Track separators ---
    for (let i = 1; i < numTracks; i++) {
      const y = Math.round(TOP_PAD + i * trackH);
      ctx.strokeStyle = "#e5e7eb";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(width, y);
      ctx.stroke();
    }

    const rendered: RenderedEvent[] = [];

    for (let ti = 0; ti < numTracks; ti++) {
      const track = tracks[ti];
      if (!track) continue;
      const isLast = ti === numTracks - 1;
      const lineY = Math.round(TOP_PAD + ti * trackH + LINE_Y_RATIO * trackH);
      const anchorY = lineY - TICK_H - 4;

      // Filter events for this track
      const trackEvents =
        track.categoryIds.length === 0
          ? events
          : events.filter((ev) => track.categoryIds.includes(ev.categoryId ?? ""));

      // Timeline line
      const lineX1 = Math.max(0, startX);
      const lineX2 = Math.min(width, endX);
      if (lineX1 < lineX2) {
        ctx.strokeStyle = "#000";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(lineX1, lineY);
        ctx.lineTo(lineX2, lineY);
        ctx.stroke();
      }

      // Endpoint dots
      for (const x of [startX, endX]) {
        if (x >= -2 && x <= width + 2) {
          ctx.fillStyle = "#000";
          ctx.beginPath();
          ctx.arc(x, lineY, 5, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // Track name in left margin
      if (track.name) {
        ctx.font = "bold 11px sans-serif";
        ctx.fillStyle = "#555";
        ctx.textAlign = "right";
        ctx.fillText(track.name, MARGIN - 10, lineY - 4);
      }

      // Year ticks + Birth/Death labels — bottom track only
      if (isLast) {
        const totalYears = totalMs / (365.25 * 24 * 3600 * 1000);
        const pixelsPerYear = (baseWidth * zoom) / totalYears;
        const interval = getTickInterval(pixelsPerYear);
        const ENDPOINT_CLEARANCE = 36;

        ctx.strokeStyle = "#888";
        ctx.lineWidth = 1;
        ctx.fillStyle = "#666";
        ctx.font = "11px sans-serif";
        ctx.textAlign = "center";

        const drawTick = (x: number, label: string) => {
          if (x < -60 || x > width + 60) return;
          if (
            Math.abs(x - startX) < ENDPOINT_CLEARANCE ||
            Math.abs(x - endX) < ENDPOINT_CLEARANCE
          )
            return;
          ctx.beginPath();
          ctx.moveTo(x, lineY);
          ctx.lineTo(x, lineY + 7);
          ctx.stroke();
          ctx.fillText(label, x, lineY + 20);
        };

        const startDateObj = new Date(startMs);
        const endDateObj = new Date(endMs);

        if (interval.years) {
          const yr = interval.years;
          const firstYear = Math.ceil(startDateObj.getFullYear() / yr) * yr;
          for (let y = firstYear; y <= endDateObj.getFullYear() + yr; y += yr) {
            const tickDate = new Date(y, 0, 1);
            drawTick(getX(tickDate.getTime()), formatTickLabel(tickDate, interval));
          }
        } else if (interval.months) {
          const mo = interval.months;
          const firstTick = new Date(
            startDateObj.getFullYear(),
            Math.ceil(startDateObj.getMonth() / mo) * mo,
            1
          );
          let cursor = firstTick;
          while (cursor.getTime() <= endMs + 1e10) {
            const x = getX(cursor.getTime());
            if (x > width + 100) break;
            drawTick(x, formatTickLabel(cursor, interval));
            cursor = addMonths(cursor, mo);
          }
        }

        // Birth / Death labels
        for (const [x, title, date] of [
          [startX, "Birth", startDate],
          [endX, "Death", endDate],
        ] as [number, string, string][]) {
          if (x >= -2 && x <= width + 2) {
            ctx.textAlign = "center";
            ctx.fillStyle = "#444";
            ctx.font = "bold 11px sans-serif";
            ctx.fillText(title, x, lineY + 20);
            ctx.font = "11px sans-serif";
            ctx.fillText(date, x, lineY + 33);
          }
        }
      }

      // --- Events ---
      ctx.font = FONT;

      // SAT overlap detection for same-rotation OBBs.
      // Two axes for a label rotated at -30°:
      //   p = projection along text direction  (cos30, -sin30): p = x·cos30 - ay·sin30
      //   q = projection along perpendicular   (sin30,  cos30): q = x·sin30 + ay·cos30
      // A label occupies p ∈ [p, p+labelW] and q ∈ [q-FONT_SIZE, q].
      type LabelBox = { p: number; pw: number; q: number };
      const occupied: LabelBox[] = [];

      // Minimum vertical step to guarantee q-separation for same-x labels:
      //   Δq = floatStep · cos30 ≥ FONT_SIZE + LABEL_GAP  →  floatStep ≥ (FONT+GAP)/cos30
      const FLOAT_STEP = Math.ceil((FONT_SIZE + LABEL_GAP + 1) / COS30); // ≈ 19 px
      const bandTop = TOP_PAD + ti * trackH;
      const maxFloat = Math.max(0, anchorY - bandTop - FONT_SIZE - 4);

      const sorted = [...trackEvents].sort(
        (a, b) => b.date.localeCompare(a.date) || b.priority - a.priority
      );

      // First pass: determine float positions
      type PlannedLabel = { ev: LifeEvent; x: number; floatUp: number; labelW: number; elided: boolean };
      const planned: PlannedLabel[] = [];

      for (const ev of sorted) {
        const evMs = new Date(ev.date).getTime();
        const x = getX(evMs);
        if (x < -400 || x > width + 400) continue;

        const labelW = ctx.measureText(ev.label).width;

        let placedFloat = -1;
        for (let floatUp = 0; floatUp <= maxFloat; floatUp += FLOAT_STEP) {
          const ay = anchorY - floatUp;
          const p = x * COS30 - ay * SIN30;
          const q = x * SIN30 + ay * COS30;

          if (
            !occupied.some(
              (r) =>
                p < r.p + r.pw + LABEL_GAP &&
                p + labelW > r.p - LABEL_GAP &&
                Math.abs(q - r.q) < FONT_SIZE + LABEL_GAP
            )
          ) {
            occupied.push({ p, pw: labelW, q });
            placedFloat = floatUp;
            break;
          }
        }

        planned.push({ ev, x, floatUp: placedFloat, labelW, elided: placedFloat < 0 });
      }

      // Second pass: elide any label whose area would be crossed by another event's stem
      for (const label of planned) {
        if (label.elided) continue;
        const labelAnchorY = anchorY - label.floatUp;

        for (const other of planned) {
          if (other === label || other.elided) continue;
          const stemX = other.x;
          const stemTop = lineY - TICK_H - other.floatUp;

          // Parameter along label text where stem x-coordinate intersects the label's center line
          const t = (stemX - label.x) / COS30;
          if (t < -LABEL_GAP || t > label.labelW + LABEL_GAP) continue;

          // Y on the label center line at that x
          const crossY = labelAnchorY - t * SIN30;
          const VERT_PAD = FONT_SIZE / 2;
          if (crossY + VERT_PAD >= stemTop && crossY - VERT_PAD <= lineY) {
            label.elided = true;
            break;
          }
        }
      }

      // Render
      for (const { ev, x, floatUp, labelW, elided } of planned) {
        if (elided) {
          ctx.fillStyle = "#aaa";
          ctx.beginPath();
          ctx.arc(x, lineY, 3, 0, Math.PI * 2);
          ctx.fill();
        } else {
          const ay = anchorY - floatUp;
          const tickTop = lineY - TICK_H - floatUp;

          rendered.push({ id: ev.id, x, anchorY: ay, labelW, timelineY: lineY });

          ctx.strokeStyle = "#000";
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.moveTo(x, lineY);
          ctx.lineTo(x, tickTop);
          ctx.stroke();

          ctx.fillStyle = "#000";
          ctx.beginPath();
          ctx.arc(x, tickTop, 2.5, 0, Math.PI * 2);
          ctx.fill();

          ctx.save();
          ctx.translate(x, ay);
          ctx.rotate(LABEL_ANGLE);
          ctx.font = FONT;
          ctx.fillStyle = "#000";
          ctx.textAlign = "left";
          ctx.fillText(ev.label, 0, 0);
          ctx.restore();
        }
      }
    }

    renderedEventsRef.current = rendered;
  }, [renderTick, events, tracks, startDate, endDate]);

  // Wheel zoom
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const handleWheel = (e: WheelEvent) => {
      e.preventDefault();
      const rect = canvas.getBoundingClientRect();
      const cursorX = e.clientX - rect.left;
      const { zoom: z, panOffset: pan } = state.current;
      const factor = e.deltaY > 0 ? 0.92 : 1 / 0.92;
      const newZoom = Math.max(0.5, Math.min(200, z * factor));
      const newPan = cursorX - MARGIN - ((cursorX - MARGIN - pan) * newZoom) / z;
      state.current.zoom = newZoom;
      state.current.panOffset = newPan;
      triggerRender();
    };
    canvas.addEventListener("wheel", handleWheel, { passive: false });
    return () => canvas.removeEventListener("wheel", handleWheel);
  }, [triggerRender]);

  const getHitEvent = useCallback((cx: number, cy: number): RenderedEvent | undefined => {
    for (const ev of renderedEventsRef.current) {
      if (hitTestLabel(cx, cy, ev.x, ev.anchorY, ev.labelW)) return ev;
      if (
        Math.abs(cx - ev.x) <= 6 &&
        cy >= ev.timelineY - TICK_H - 2 &&
        cy <= ev.timelineY + 4
      )
        return ev;
    }
    return undefined;
  }, []);

  const handleMouseDown = useCallback((e: React.MouseEvent) => {
    state.current.isDragging = true;
    state.current.lastMouseX = e.clientX;
    state.current.mouseDownX = e.clientX;
    state.current.mouseDownY = e.clientY;
    setCursorStyle("grabbing");
  }, []);

  const handleMouseMove = useCallback(
    (e: React.MouseEvent) => {
      if (state.current.isDragging) {
        const dx = e.clientX - state.current.lastMouseX;
        state.current.lastMouseX = e.clientX;
        state.current.panOffset += dx;
        triggerRender();
      } else if (onEditEvent) {
        const rect = canvasRef.current?.getBoundingClientRect();
        if (rect) {
          const hit = getHitEvent(e.clientX - rect.left, e.clientY - rect.top);
          setCursorStyle(hit ? "pointer" : "grab");
        }
      }
    },
    [triggerRender, onEditEvent, getHitEvent]
  );

  const handleMouseUp = useCallback(
    (e: React.MouseEvent) => {
      const wasDragging = state.current.isDragging;
      state.current.isDragging = false;

      if (wasDragging && onEditEvent) {
        const dx = e.clientX - state.current.mouseDownX;
        const dy = e.clientY - state.current.mouseDownY;
        if (Math.sqrt(dx * dx + dy * dy) < 5) {
          const rect = canvasRef.current?.getBoundingClientRect();
          if (rect) {
            const hit = getHitEvent(e.clientX - rect.left, e.clientY - rect.top);
            if (hit) {
              onEditEvent(hit.id);
              setCursorStyle("pointer");
              return;
            }
          }
        }
      }

      setCursorStyle("grab");
    },
    [onEditEvent, getHitEvent]
  );

  const handleMouseLeave = useCallback(() => {
    state.current.isDragging = false;
    setCursorStyle("grab");
  }, []);

  return (
    <div ref={containerRef} className="w-full h-full">
      <canvas
        ref={canvasRef}
        style={{ cursor: cursorStyle, display: "block" }}
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUp}
        onMouseLeave={handleMouseLeave}
      />
    </div>
  );
}
