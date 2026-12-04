"use client"

import * as React from "react"

/**
 * Shutter Wordmark — the brand set across the full width in a hand-drawn,
 * geometric display alphabet, drawn here as SVG. One letter is swapped for a
 * "shutter": three blades that meet at a pivot, and the pivot turns to follow
 * the pointer.
 *
 * Every letter is built from rectangles, slanted strokes and elliptical bands,
 * so it looks the same on any page and no font is loaded. Hover a letter and it
 * slices along its waist; click one and it flips; click the shutter and its
 * blades rotate a quarter turn. The word is announced once to assistive tech;
 * only the shutter is a focusable control.
 *
 * No dependencies and nothing fetched: React is the only import.
 */

// #region glyphs
export const clamp = (v: number, lo: number, hi: number): number => (v < lo ? lo : v > hi ? hi : v)

/** Cap height of every glyph, in SVG units. The wordmark's viewBox is this tall. */
export const CAP = 100
const S = 19 // stem
const B = 17 // bar

const f = (n: number): string => String(Math.round(n * 100) / 100)

export const rect = (x: number, y: number, w: number, h: number): string =>
  "M" + f(x) + " " + f(y) + "H" + f(x + w) + "V" + f(y + h) + "H" + f(x) + "Z"

export const slant = (x1: number, y1: number, x2: number, y2: number, t: number): string =>
  "M" + f(x1) + " " + f(y1) + "H" + f(x1 + t) + "L" + f(x2 + t) + " " + f(y2) + "H" + f(x2) + "Z"

export const poly = (pts: number[]): string => {
  let d = ""
  for (let i = 0; i + 1 < pts.length; i += 2) d += (i ? "L" : "M") + f(pts[i]) + " " + f(pts[i + 1])
  return d + "Z"
}

const at = (cx: number, cy: number, rx: number, ry: number, deg: number): string => {
  const a = (deg * Math.PI) / 180
  return f(cx + rx * Math.cos(a)) + " " + f(cy + ry * Math.sin(a))
}

export const band = (cx: number, cy: number, rx: number, ry: number, tx: number, ty: number, a0: number, a1: number): string => {
  const large = Math.abs(a1 - a0) > 180 ? 1 : 0
  const cw = a1 > a0 ? 1 : 0
  const irx = rx - tx
  const iry = ry - ty
  return (
    "M" + at(cx, cy, rx, ry, a0) +
    "A" + f(rx) + " " + f(ry) + " 0 " + large + " " + cw + " " + at(cx, cy, rx, ry, a1) +
    "L" + at(cx, cy, irx, iry, a1) +
    "A" + f(irx) + " " + f(iry) + " 0 " + large + " " + (1 - cw) + " " + at(cx, cy, irx, iry, a0) +
    "Z"
  )
}

export const ring = (cx: number, cy: number, rx: number, ry: number, tx: number, ty: number): string => {
  const e = (r1: number, r2: number) =>
    "M" + f(cx - r1) + " " + f(cy) +
    "A" + f(r1) + " " + f(r2) + " 0 1 1 " + f(cx + r1) + " " + f(cy) +
    "A" + f(r1) + " " + f(r2) + " 0 1 1 " + f(cx - r1) + " " + f(cy) + "Z"
  return e(rx, ry) + e(rx - tx, ry - ty)
}

export const bowl = (x: number, y: number, w: number, h: number, t: number, tb: number): string => {
  const ry = h / 2
  const rx = Math.min(w - t, ry * 0.95)
  const sx = x + w - rx
  return (
    "M" + f(x) + " " + f(y) + "H" + f(sx) +
    "A" + f(rx) + " " + f(ry) + " 0 0 1 " + f(sx) + " " + f(y + h) + "H" + f(x) + "Z" +
    "M" + f(x + t) + " " + f(y + tb) + "H" + f(sx) +
    "A" + f(rx - t) + " " + f(ry - tb) + " 0 0 1 " + f(sx) + " " + f(y + h - tb) + "H" + f(x + t) + "Z"
  )
}

export type Glyph = { w: number; d: string[] }

const SPACE: Glyph = { w: 42, d: [] }

export const GLYPHS: Record<string, Glyph> = {
  A: { w: 96, d: [slant(37, 0, 0, 100, 23), slant(37, 0, 73, 100, 23), rect(18, 60, 60, 16)] },
  B: { w: 84, d: [rect(0, 0, S, 100), bowl(0, 0, 78, 52, S, B), bowl(0, 52 - B, 84, 100 - 52 + B, S, B)] },
  C: { w: 90, d: [band(45, 50, 45, 50, S + 2, B, -40, -320)] },
  D: { w: 90, d: [rect(0, 0, S + 1, 100), bowl(0, 0, 90, 100, S + 2, B)] },
  E: { w: 72, d: [rect(0, 0, S, 100), rect(0, 0, 72, B), rect(0, 41.5, 64, B), rect(0, 100 - B, 72, B)] },
  F: { w: 70, d: [rect(0, 0, S, 100), rect(0, 0, 70, B), rect(0, 43, 62, B)] },
  G: { w: 94, d: [band(47, 50, 47, 50, S + 2, B, -38, -360), rect(48, 46, 46, B)] },
  H: { w: 86, d: [rect(0, 0, S, 100), rect(86 - S, 0, S, 100), rect(0, 42, 86, B)] },
  I: { w: S + 2, d: [rect(0, 0, S + 2, 100)] },
  J: { w: 72, d: [rect(72 - S, 0, S, 64), band(36, 62, 36, 38, S, B, 0, 180)] },
  K: { w: 86, d: [rect(0, 0, S, 100), slant(62, 0, 10, 62, 24), slant(30, 42, 62, 100, 24)] },
  L: { w: 68, d: [rect(0, 0, S, 100), rect(0, 100 - B, 68, B)] },
  M: { w: 112, d: [rect(0, 0, S + 3, 100), slant(0, 0, 46, 100, 9), slant(68, 0, 40, 100, 22), rect(112 - S - 3, 0, S + 3, 100)] },
  N: { w: 88, d: [rect(0, 0, S, 100), rect(88 - S, 0, S, 100), slant(0, 0, 63, 100, 25)] },
  O: { w: 100, d: [ring(50, 50, 50, 50, S + 2, B)] },
  P: { w: 80, d: [rect(0, 0, S, 100), bowl(0, 0, 80, 60, S, B)] },
  Q: { w: 100, d: [ring(50, 50, 50, 50, S + 2, B), slant(50, 62, 78, 100, 22)] },
  R: { w: 84, d: [rect(0, 0, S, 100), bowl(0, 0, 82, 58, S, B), slant(34, 50, 62, 100, 22)] },
  S: { w: 80, d: [band(40, 29.25, 40, 29.25, S, B, -22, -273), band(40, 70.75, 40, 29.25, S, B, -93, 158)] },
  T: { w: 82, d: [rect(0, 0, 82, B), rect(41 - S / 2 - 1, 0, S + 2, 100)] },
  U: { w: 86, d: [rect(0, 0, S, 60), rect(86 - S, 0, S, 60), band(43, 58, 43, 42, S, B, 0, 180)] },
  V: { w: 94, d: [slant(0, 0, 36, 100, 22), slant(72, 0, 36, 100, 22)] },
  W: { w: 132, d: [slant(0, 0, 26, 100, 20), slant(56, 0, 26, 100, 20), slant(56, 0, 86, 100, 20), slant(112, 0, 86, 100, 20)] },
  X: { w: 92, d: [slant(0, 0, 68, 100, 24), slant(68, 0, 0, 100, 24)] },
  Y: { w: 92, d: [slant(0, 0, 35, 56, 22), slant(70, 0, 35, 56, 22), rect(35, 50, 22, 50)] },
  Z: { w: 80, d: [rect(0, 0, 80, B), rect(0, 100 - B, 80, B), slant(56, B - 1, 0, 100 - B + 1, 24)] },
}

export const glyphOf = (ch: string): Glyph => GLYPHS[ch.toUpperCase()] ?? SPACE

export const SHUTTER = 100
const K = 21
export const REST = 77

export const turn = (x: number, y: number, turns: number): [number, number] => {
  const n = ((turns % 4) + 4) % 4
  let a = x
  let b = y
  for (let i = 0; i < n; i++) {
    const t = a
    a = SHUTTER - b
    b = t
  }
  return [a, b]
}

export const restPivot = (turns: number): [number, number] => turn(REST, REST, turns)

export const blades = (px: number, py: number, turns: number): number[][] => {
  const [qx, qy] = turn(clamp(px, 8, 92), clamp(py, 8, 92), -turns)
  const shapes = [
    [0, 0, K, 0, qx, qy, 0, K],
    [qx, 0, SHUTTER, 0, SHUTTER, K, qx, qy],
    [0, qy, qx, qy, K, SHUTTER, 0, SHUTTER],
  ]
  return shapes.map((s) => {
    const out: number[] = []
    for (let i = 0; i < s.length; i += 2) out.push(...turn(s[i], s[i + 1], turns))
    return out
  })
}

export type Placed = { ch: string; x: number; w: number; shutter: boolean }

export const layout = (word: string, shutterAt: number, gap: number = 12): { items: Placed[]; width: number } => {
  const items: Placed[] = []
  let x = 0
  Array.from(word).forEach((ch, i) => {
    const shutter = i === shutterAt && ch.trim() !== ""
    const w = shutter ? SHUTTER : glyphOf(ch).w
    items.push({ ch, x, w, shutter })
    x += w + gap
  })
  return { items, width: Math.max(1, x - (items.length ? gap : 0)) }
}

export const approach = (from: number, to: number, k: number, dt: number): number =>
  to + (from - to) * Math.pow(1 - clamp(k, 0, 1), clamp(dt, 0, 0.1) * 60)

const NOISE = "ABCDEFGHJKLMNPQRSTUVWXYZ0123456789#%&*+=/<>"

export const scramble = (text: string, progress: number, seed: number): string => {
  const chars = Array.from(text)
  const settled = Math.floor(clamp(Number.isFinite(progress) ? progress : 1, 0, 1) * chars.length)
  return chars
    .map((ch, i) => {
      if (i < settled || !/[a-z0-9]/i.test(ch)) return ch
      const r = Math.abs(Math.sin((i + 1) * 12.9898 + seed * 78.233) * 43758.5453) % 1
      return NOISE[Math.floor(r * NOISE.length)]
    })
    .join("")
}

export const isEmail = (v: string): boolean => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test((v || "").trim())

export const parseHex = (hex: string): [number, number, number] | null => {
  const m = /^#?([\da-f]{3}|[\da-f]{6})$/i.exec((hex || "").trim())
  if (!m) return null
  const h = m[1].length === 3 ? m[1].replace(/./g, (c) => c + c) : m[1]
  const n = parseInt(h, 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}

export const mixHex = (a: string, b: string, t: number): string => {
  const x = parseHex(a)
  const y = parseHex(b)
  if (!x || !y) return a
  const k = clamp(Number.isFinite(t) ? t : 0, 0, 1)
  return "#" + x.map((v, i) => Math.round(v + (y[i] - v) * k).toString(16).padStart(2, "0")).join("")
}
// #endregion

const BLEED_X = 5
const BLEED_Y = 2

const WORDMARK_CSS = `
.sgf{--sgf-ink:currentColor}
.sgf-svg{display:block;width:100%;height:auto;overflow:hidden;fill:var(--sgf-ink);stroke:none}
.sgf-rise{transition:transform 1.15s cubic-bezier(.16,.84,.2,1) var(--sgf-d,0ms)}
.sgf[data-in='false']:not(:focus-within) .sgf-rise{transform:translateY(112px)}
.sgf-g{cursor:pointer}
.sgf-g:focus-visible{outline:none}
.sgf-g:focus-visible>rect{stroke:var(--sgf-ink);stroke-width:1.5;vector-effect:non-scaling-stroke}
.sgf-flip{transform-box:fill-box;transform-origin:50% 50%}
.sgf-flip.is-flip{animation:sgf-flip .7s cubic-bezier(.2,.8,.2,1)}
@keyframes sgf-flip{0%{transform:scaleY(1)}45%{transform:scaleY(-1)}100%{transform:scaleY(1)}}
.sgf-half{transition:transform .45s cubic-bezier(.2,.9,.25,1.15)}
@media (hover:hover){
  .sgf:not([data-still]) .sgf-g:hover .sgf-up{transform:translate(5px,-1.5px)}
  .sgf:not([data-still]) .sgf-g:hover .sgf-dn{transform:translate(-5px,1.5px)}
}
.sgf-sh polygon{transition:none}
.sgf svg{max-width:none}
.sgf[data-still] .sgf-rise,.sgf[data-still] .sgf-half{transition:none}
.sgf[data-still] .sgf-flip.is-flip{animation:none}
@media (prefers-reduced-motion:reduce){
  .sgf .sgf-rise,.sgf .sgf-half{transition:none}
  .sgf .sgf-flip.is-flip{animation:none}
  .sgf[data-in='false']:not(:focus-within) .sgf-rise,.sgf:not([data-still]) .sgf-g:hover .sgf-half{transform:none}
}
`

function activateOnKey(e: React.KeyboardEvent<SVGGElement>, activate: (event: React.KeyboardEvent<SVGGElement>) => void) {
  if (e.key !== "Enter" && e.key !== " ") return
  e.preventDefault()
  if (!e.repeat) activate(e)
}

export interface ShutterWordmarkProps {
  /** Word rendered in geometric SVG glyphs. */
  word?: string
  /** Zero-based index of the character replaced by the interactive 3-blade shutter. */
  shutterAt?: number
  /** CSS color value applied to the SVG glyph fill. */
  ink?: string
  /** Enables scroll rise-in, pointer shutter tracking, and click flip animations. */
  animate?: boolean
  className?: string
}

/**
 * Interactive geometric SVG wordmark with a pointer-tracking 3-blade shutter glyph,
 * hover waist-slice, click vertical flip, and IntersectionObserver rise-in reveal.
 */
export function ShutterWordmark({
  word = "JURISCOPE",
  shutterAt = 2,
  ink = "currentColor",
  animate = true,
  className,
}: ShutterWordmarkProps) {
  const displayWord = word.trim() || "Juriscope"
  const { items, width } = React.useMemo(() => layout(displayWord.toUpperCase(), shutterAt), [displayWord, shutterAt])
  const shutter = items.find((it) => it.shutter)
  const viewWidth = width + 2 * BLEED_X
  const viewHeight = CAP + 2 * BLEED_Y

  const uid = React.useId().replace(/[^a-zA-Z0-9_-]/g, "")
  const upId = "sgf-up-" + uid
  const dnId = "sgf-dn-" + uid

  const rootRef = React.useRef<HTMLDivElement | null>(null)
  const svgRef = React.useRef<SVGSVGElement | null>(null)
  const bladeRefs = React.useRef<(SVGPolygonElement | null)[]>([])
  const ptrRef = React.useRef<{ x: number; y: number; inside: boolean }>({ x: REST, y: REST, inside: false })
  const pivotRef = React.useRef<[number, number]>(restPivot(0))

  const [turns, setTurns] = React.useState(0)
  const [reduced, setReduced] = React.useState(false)
  const [visible, setVisible] = React.useState(false)
  const [seen, setSeen] = React.useState(false)

  const still = reduced || !animate

  React.useEffect(() => {
    if (typeof window === "undefined" || !window.matchMedia) return
    const mql = window.matchMedia("(prefers-reduced-motion: reduce)")
    const sync = () => setReduced(mql.matches)
    sync()
    mql.addEventListener("change", sync)
    return () => mql.removeEventListener("change", sync)
  }, [])

  React.useEffect(() => {
    const el = rootRef.current
    if (!el) return
    if (typeof IntersectionObserver === "undefined") {
      setVisible(true)
      setSeen(true)
      return
    }
    const obs = new IntersectionObserver(
      (entries) => {
        const entry = entries[0]
        if (!entry) return
        setVisible(entry.isIntersecting)
        if (entry.isIntersecting) setSeen(true)
      },
      { threshold: 0.1 },
    )
    obs.observe(el)
    return () => obs.disconnect()
  }, [])

  React.useEffect(() => {
    if (!shutter) return
    const paint = (x: number, y: number) => {
      const ptsList = blades(x, y, turns)
      ptsList.forEach((pts, idx) => {
        const polyEl = bladeRefs.current[idx]
        if (polyEl) polyEl.setAttribute("points", pts.map(f).join(" "))
      })
    }

    const rest = restPivot(turns)
    if (still || !visible) {
      pivotRef.current = rest
      paint(rest[0], rest[1])
      return
    }

    let rafId = 0
    let last = performance.now()
    const frame = (now: number) => {
      const dt = (now - last) / 1000
      last = now
      const target = ptrRef.current.inside
        ? [clamp(ptrRef.current.x, 8, 92), clamp(ptrRef.current.y, 8, 92)]
        : restPivot(turns)
      const nx = approach(pivotRef.current[0], target[0], 0.12, dt)
      const ny = approach(pivotRef.current[1], target[1], 0.12, dt)
      pivotRef.current = [nx, ny]
      paint(nx, ny)
      rafId = requestAnimationFrame(frame)
    }
    rafId = requestAnimationFrame(frame)
    return () => cancelAnimationFrame(rafId)
  }, [shutter, still, visible, turns])

  const onPointer = (e: React.PointerEvent<HTMLDivElement>) => {
    if (still || e.pointerType === "touch" || !shutter || !svgRef.current) return
    const inside = e.type !== "pointerleave"
    ptrRef.current.inside = inside
    if (!inside) return
    const r = svgRef.current.getBoundingClientRect()
    const scale = r.width / viewWidth || 1
    ptrRef.current.x = (e.clientX - r.left) / scale - BLEED_X - shutter.x
    ptrRef.current.y = (e.clientY - r.top) / scale - BLEED_Y
  }

  const rotate = () => setTurns((t) => (t + 1) % 4)
  const flip = (e: React.SyntheticEvent<SVGGElement>) => {
    if (still) return
    const el = e.currentTarget
    el.classList.remove("is-flip")
    void el.getBoundingClientRect()
    el.classList.add("is-flip")
  }

  return (
    <div
      ref={rootRef}
      className={"sgf" + (className ? " " + className : "")}
      data-in={seen || still ? "true" : "false"}
      data-still={still ? "" : undefined}
      style={{ "--sgf-ink": ink } as React.CSSProperties}
      onPointerMove={onPointer}
      onPointerEnter={onPointer}
      onPointerLeave={onPointer}
    >
      <style>{WORDMARK_CSS}</style>
      <svg
        ref={svgRef}
        className="sgf-svg"
        viewBox={`${-BLEED_X} ${-BLEED_Y} ${viewWidth} ${viewHeight}`}
        style={{ aspectRatio: `${viewWidth} / ${viewHeight}` }}
        role="group"
        aria-label={displayWord}
      >
        <defs>
          <clipPath id={upId} clipPathUnits="userSpaceOnUse">
            <rect x={-40} y={-200} width={400} height={252.6} />
          </clipPath>
          <clipPath id={dnId} clipPathUnits="userSpaceOnUse">
            <rect x={-40} y={51.4} width={400} height={250} />
          </clipPath>
        </defs>
        {items.map((it, i) => {
          if (it.ch.trim() === "") return null
          const rise = { "--sgf-d": 200 + i * 90 + "ms" } as React.CSSProperties
          if (it.shutter) {
            const rest = restPivot(turns)
            return (
              <g key={i} transform={"translate(" + f(it.x) + " 0)"}>
                <g className="sgf-rise" style={rise}>
                  <g
                    className="sgf-g sgf-sh"
                    role="button"
                    tabIndex={0}
                    aria-label={`Putar bilah huruf ${it.ch}`}
                    onClick={rotate}
                    onKeyDown={(e) => activateOnKey(e, rotate)}
                  >
                    <rect width={SHUTTER} height={CAP} fill="transparent" />
                    {blades(rest[0], rest[1], turns).map((pts, b) => (
                      <polygon
                        key={b}
                        ref={(el) => {
                          bladeRefs.current[b] = el
                        }}
                        points={pts.map(f).join(" ")}
                      />
                    ))}
                  </g>
                </g>
              </g>
            )
          }
          const g = glyphOf(it.ch)
          const paths = g.d.map((p, k) => <path key={k} d={p} fillRule="evenodd" />)
          return (
            <g key={i} transform={"translate(" + f(it.x) + " 0)"}>
              <g className="sgf-rise" style={rise}>
                <g
                  className="sgf-g sgf-flip"
                  onClick={flip}
                  onAnimationEnd={(e) => e.currentTarget.classList.remove("is-flip")}
                >
                  <rect width={g.w} height={CAP} fill="transparent" />
                  <g clipPath={"url(#" + upId + ")"}>
                    <g className="sgf-half sgf-up">{paths}</g>
                  </g>
                  <g clipPath={"url(#" + dnId + ")"}>
                    <g className="sgf-half sgf-dn">{paths}</g>
                  </g>
                </g>
              </g>
            </g>
          )
        })}
      </svg>
    </div>
  )
}

export default ShutterWordmark
