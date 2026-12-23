import React, { useCallback, useEffect, useId, useRef, useState } from "react";

export interface KnobProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  defaultValue?: number;
  onChange: (value: number) => void;
  format?: (value: number) => string;
  parse?: (raw: string) => number | null;
  logarithmic?: boolean;
  bipolar?: boolean;
  size?: number;
  disabled?: boolean;
  accentColor?: string;
}

const START_ANGLE = -135;
const END_ANGLE = 135;
const SWEEP = END_ANGLE - START_ANGLE;

function clamp(v: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, v));
}

function quantize(v: number, min: number, max: number, step?: number): number {
  const clamped = clamp(v, min, max);
  if (!step || step <= 0) return clamped;
  const snapped = Math.round((clamped - min) / step) * step + min;
  return clamp(Number(snapped.toFixed(6)), min, max);
}

function valueToNorm(v: number, min: number, max: number, logarithmic?: boolean): number {
  if (max === min) return 0;
  const clamped = clamp(v, min, max);
  if (logarithmic && min > 0 && max > min) {
    return Math.log(clamped / min) / Math.log(max / min);
  }
  return (clamped - min) / (max - min);
}

function normToValue(norm: number, min: number, max: number, logarithmic?: boolean): number {
  const n = clamp(norm, 0, 1);
  if (logarithmic && min > 0 && max > min) {
    return min * Math.pow(max / min, n);
  }
  return min + n * (max - min);
}

function polarToCartesian(
  cx: number,
  cy: number,
  r: number,
  angleDeg: number
): { x: number; y: number } {
  const rad = ((angleDeg - 90) * Math.PI) / 180;
  return {
    x: cx + r * Math.cos(rad),
    y: cy + r * Math.sin(rad),
  };
}

function describeArc(
  cx: number,
  cy: number,
  r: number,
  startAngle: number,
  endAngle: number
): string {
  if (Math.abs(endAngle - startAngle) < 0.01) return "";
  const a1 = Math.min(startAngle, endAngle);
  const a2 = Math.max(startAngle, endAngle);
  const start = polarToCartesian(cx, cy, r, a1);
  const end = polarToCartesian(cx, cy, r, a2);
  const largeArc = a2 - a1 > 180 ? 1 : 0;
  return `M ${start.x.toFixed(2)} ${start.y.toFixed(2)} A ${r.toFixed(2)} ${r.toFixed(2)} 0 ${largeArc} 1 ${end.x.toFixed(2)} ${end.y.toFixed(2)}`;
}

export const Knob: React.FC<KnobProps> = ({
  label,
  value,
  min,
  max,
  step,
  defaultValue,
  onChange,
  format,
  parse,
  logarithmic = false,
  bipolar = false,
  size = 42,
  disabled = false,
  accentColor,
}) => {
  const rawUid = useId();
  const uid = rawUid.replace(/[^a-zA-Z0-9_-]/g, "");
  const gradId = `knob-body-${uid}`;
  const rimId = `knob-rim-${uid}`;

  const [dragging, setDragging] = useState(false);
  const [hovered, setHovered] = useState(false);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState("");
  const inputRef = useRef<HTMLInputElement | null>(null);
  const dragStateRef = useRef<{ startY: number; startNorm: number } | null>(null);

  const activeColor = accentColor ?? "var(--accent, #a18aff)";
  const norm = valueToNorm(value, min, max, logarithmic);
  const angle = START_ANGLE + norm * SWEEP;

  const cx = size / 2;
  const cy = size / 2;
  const radius = size / 2 - 3.5;
  const capRadius = Math.max(8, radius - 4.8);
  const trackPath = describeArc(cx, cy, radius, START_ANGLE, END_ANGLE);

  const centerNorm = bipolar ? valueToNorm(0, min, max, false) : 0;
  const centerAngle = START_ANGLE + centerNorm * SWEEP;
  const activePath = bipolar
    ? describeArc(cx, cy, radius, centerAngle, angle)
    : describeArc(cx, cy, radius, START_ANGLE, angle);

  const pointerOuter = polarToCartesian(cx, cy, capRadius - 1.6, angle);
  const pointerInner = polarToCartesian(cx, cy, Math.max(2, capRadius - 7.5), angle);
  const centerDot = bipolar ? polarToCartesian(cx, cy, radius + 0.3, centerAngle) : null;

  useEffect(() => {
    if (editing && inputRef.current) {
      inputRef.current.focus();
      inputRef.current.select();
    }
  }, [editing]);

  const openEditor = useCallback(() => {
    setDraft(String(Number(value.toFixed(4))));
    setEditing(true);
  }, [value]);

  const commitDraft = useCallback(() => {
    const trimmed = draft.trim();
    if (trimmed === "" && defaultValue !== undefined) {
      onChange(quantize(defaultValue, min, max, step));
      setEditing(false);
      return;
    }
    const parsed = parse ? parse(trimmed) : Number(trimmed.replace(/[^0-9eE.+\-]/g, ""));
    if (parsed !== null && Number.isFinite(parsed)) {
      onChange(quantize(parsed, min, max, step));
    }
    setEditing(false);
  }, [draft, defaultValue, parse, onChange, min, max, step]);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (disabled || editing || e.button !== 0) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    dragStateRef.current = { startY: e.clientY, startNorm: norm };
    setDragging(true);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragStateRef.current || disabled) return;
    const dy = dragStateRef.current.startY - e.clientY;
    const sensitivity = e.shiftKey ? 0.0012 : 0.0055;
    const nextNorm = clamp(dragStateRef.current.startNorm + dy * sensitivity, 0, 1);
    const nextVal = quantize(normToValue(nextNorm, min, max, logarithmic), min, max, step);
    if (nextVal !== value) {
      onChange(nextVal);
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (dragStateRef.current) {
      dragStateRef.current = null;
      setDragging(false);
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    }
  };

  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    if (disabled || editing) return;
    e.preventDefault();
    const dir = e.deltaY < 0 ? 1 : -1;
    const deltaNorm = (e.shiftKey ? 0.006 : 0.025) * dir;
    const nextNorm = clamp(norm + deltaNorm, 0, 1);
    const nextVal = quantize(normToValue(nextNorm, min, max, logarithmic), min, max, step);
    if (nextVal !== value) {
      onChange(nextVal);
    }
  };

  const handleDialDoubleClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (disabled) return;
    e.preventDefault();
    if (!e.shiftKey && defaultValue !== undefined) {
      onChange(quantize(defaultValue, min, max, step));
      return;
    }
    openEditor();
  };

  const handleValueDoubleClick = (e: React.MouseEvent<HTMLSpanElement>) => {
    if (disabled) return;
    e.preventDefault();
    openEditor();
  };

  const displayValue = format ? format(value) : String(Number(value.toFixed(2)));
  const emphasized = dragging || hovered;

  return (
    <div className="flex flex-col items-center select-none min-w-0">
      <div
        role="slider"
        tabIndex={disabled ? -1 : 0}
        aria-label={label}
        aria-valuemin={min}
        aria-valuemax={max}
        aria-valuenow={value}
        aria-valuetext={displayValue}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onPointerEnter={() => setHovered(true)}
        onPointerLeave={() => setHovered(false)}
        onWheel={handleWheel}
        onDoubleClick={handleDialDoubleClick}
        onKeyDown={(e) => {
          if (disabled || editing) return;
          if (e.key === "ArrowUp" || e.key === "ArrowRight") {
            e.preventDefault();
            const delta = e.shiftKey ? 0.01 : 0.05;
            onChange(quantize(normToValue(norm + delta, min, max, logarithmic), min, max, step));
          } else if (e.key === "ArrowDown" || e.key === "ArrowLeft") {
            e.preventDefault();
            const delta = e.shiftKey ? 0.01 : 0.05;
            onChange(quantize(normToValue(norm - delta, min, max, logarithmic), min, max, step));
          } else if (e.key === "Home") {
            e.preventDefault();
            onChange(quantize(min, min, max, step));
          } else if (e.key === "End") {
            e.preventDefault();
            onChange(quantize(max, min, max, step));
          } else if ((e.key === "Backspace" || e.key === "Delete") && defaultValue !== undefined) {
            e.preventDefault();
            onChange(quantize(defaultValue, min, max, step));
          } else if (e.key === "Enter") {
            e.preventDefault();
            openEditor();
          }
        }}
        title={`${label}: ${displayValue} — Drag vertically (Shift = fine), scroll, double-click dial to reset, double-click value to type`}
        className={`relative flex items-center justify-center rounded-full outline-none transition-transform ${
          disabled ? "opacity-40 cursor-not-allowed" : "cursor-ns-resize"
        }`}
        style={{
          width: size,
          height: size,
          touchAction: "none",
          boxShadow: dragging
            ? `0 0 0 1px ${activeColor}, 0 0 12px color-mix(in srgb, ${activeColor} 35%, transparent)`
            : undefined,
        }}
      >
        <svg
          width={size}
          height={size}
          viewBox={`0 0 ${size} ${size}`}
          className="overflow-visible block"
        >
          <defs>
            <radialGradient id={gradId} cx="34%" cy="28%" r="72%">
              <stop offset="0%" stopColor="#353946" />
              <stop offset="52%" stopColor="#21242e" />
              <stop offset="100%" stopColor="#13151c" />
            </radialGradient>
            <linearGradient id={rimId} x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor="#464b5c" />
              <stop offset="100%" stopColor="#181a22" />
            </linearGradient>
          </defs>

          {/* Recessed track groove */}
          <path
            d={trackPath}
            fill="none"
            stroke="#12141a"
            strokeWidth={4.2}
            strokeLinecap="round"
          />
          <path
            d={trackPath}
            fill="none"
            stroke="#2a2d38"
            strokeWidth={2.6}
            strokeLinecap="round"
          />

          {/* Bipolar 12 o'clock notch */}
          {centerDot && (
            <circle
              cx={centerDot.x}
              cy={centerDot.y}
              r={1.15}
              fill="#62687c"
            />
          )}

          {/* Active arc */}
          {activePath && (
            <path
              d={activePath}
              fill="none"
              stroke={activeColor}
              strokeWidth={2.8}
              strokeLinecap="round"
              style={
                dragging
                  ? { filter: `drop-shadow(0 0 3px ${activeColor})` }
                  : undefined
              }
            />
          )}

          {/* Machined knob cap */}
          <circle
            cx={cx}
            cy={cy}
            r={capRadius + 0.6}
            fill="#0d0e13"
          />
          <circle
            cx={cx}
            cy={cy}
            r={capRadius}
            fill={`url(#${gradId})`}
            stroke={dragging ? activeColor : emphasized ? "#4a4f61" : `url(#${rimId})`}
            strokeWidth={dragging ? 1.25 : 1}
          />

          {/* Tactile indicator line */}
          <line
            x1={pointerInner.x}
            y1={pointerInner.y}
            x2={pointerOuter.x}
            y2={pointerOuter.y}
            stroke={dragging ? "#ffffff" : activeColor}
            strokeWidth={2}
            strokeLinecap="round"
          />
        </svg>
      </div>

      <span
        className="mt-1 text-[9.5px] font-medium uppercase tracking-[0.06em] leading-none truncate max-w-full"
        style={{ color: emphasized ? "#c8cddb" : "#9196a6" }}
      >
        {label}
      </span>

      {editing ? (
        <input
          ref={inputRef}
          type="text"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={commitDraft}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              commitDraft();
            } else if (e.key === "Escape") {
              e.preventDefault();
              setEditing(false);
            }
          }}
          style={{
            marginTop: 2,
            width: 52,
            height: 17,
            borderRadius: 4,
            backgroundColor: "#121419",
            border: `1px solid ${activeColor}`,
            padding: "0 3px",
            textAlign: "center",
            fontSize: 10,
            fontFamily: 'ui-monospace, "Liberation Mono", monospace',
            color: "#f3f2ff",
            outline: "none",
          }}
        />
      ) : (
        <span
          onDoubleClick={handleValueDoubleClick}
          title="Double-click to type an exact value"
          className="mt-0.5 text-[10px] font-mono leading-tight tabular-nums truncate max-w-full cursor-text"
          style={{
            color: dragging ? activeColor : emphasized ? "#f3f2ff" : "#dce0ea",
            fontFamily: 'ui-monospace, "Liberation Mono", monospace',
          }}
        >
          {displayValue}
        </span>
      )}
    </div>
  );
};

export default Knob;
