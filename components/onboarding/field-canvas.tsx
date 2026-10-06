'use client'

import { useEffect, useRef } from 'react'

type FieldCanvasProps = {
  energy?: number
  focused?: boolean
  busy?: boolean
  className?: string
}

type Particle = {
  /** 0 at screen edge → 1 swallowed behind the card */
  t: number
  angle: number
  speed: number
  r: number
  hue: number
  wobble: number
  spin: number
}

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined') return true
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

function makeParticle(partial?: Partial<Particle>): Particle {
  return {
    t: Math.random(),
    angle: Math.random() * Math.PI * 2,
    speed: 0.0022 + Math.random() * 0.0045,
    r: 0.9 + Math.random() * 2.6,
    hue: Math.random() > 0.55 ? 42 : Math.random() > 0.4 ? 198 : 18,
    wobble: Math.random() * Math.PI * 2,
    spin: (Math.random() - 0.5) * 0.35,
    ...partial,
  }
}

/**
 * Particles pour from every screen edge and vanish into a sink
 * behind the glass card — forever.
 */
export function FieldCanvas({
  energy = 0,
  focused = false,
  busy = false,
  className,
}: FieldCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const pointer = useRef({ x: 0.5, y: 0.5, active: false })
  const state = useRef({ energy, focused, busy })

  useEffect(() => {
    state.current = { energy, focused, busy }
  }, [energy, focused, busy])

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d', { alpha: true })
    if (!ctx) return

    let frame = 0
    let running = true
    let width = 0
    let height = 0
    let dpr = 1
    const particles: Particle[] = []
    const reduced = prefersReducedMotion()

    function resize() {
      const node = canvasRef.current
      const context = node?.getContext('2d', { alpha: true })
      if (!node || !context) return
      dpr = Math.min(window.devicePixelRatio || 1, 2)
      width = node.clientWidth
      height = node.clientHeight
      node.width = Math.floor(width * dpr)
      node.height = Math.floor(height * dpr)
      context.setTransform(dpr, 0, 0, dpr, 0, 0)
    }

    function seed() {
      particles.length = 0
      const count = reduced ? 36 : Math.min(160, Math.floor((width * height) / 8_500))
      for (let i = 0; i < count; i += 1) {
        particles.push(makeParticle({ t: Math.random() }))
      }
    }

    function onPointerMove(event: PointerEvent) {
      const node = canvasRef.current
      if (!node) return
      const rect = node.getBoundingClientRect()
      pointer.current.x = (event.clientX - rect.left) / Math.max(rect.width, 1)
      pointer.current.y = (event.clientY - rect.top) / Math.max(rect.height, 1)
      pointer.current.active = true
    }

    function onPointerLeave() {
      pointer.current.active = false
    }

    /** Edge of the viewport for a given inbound angle. */
    function rimPoint(angle: number): { x: number; y: number } {
      const cx = width * 0.5
      const cy = height * 0.5
      const dx = Math.cos(angle)
      const dy = Math.sin(angle)
      const tx = dx === 0 ? Number.POSITIVE_INFINITY : (dx > 0 ? width - cx : -cx) / dx
      const ty = dy === 0 ? Number.POSITIVE_INFINITY : (dy > 0 ? height - cy : -cy) / dy
      const t = Math.min(Math.abs(tx), Math.abs(ty)) * 1.08
      return { x: cx + dx * t, y: cy + dy * t }
    }

    function sample(
      p: Particle,
      sinkX: number,
      sinkY: number,
      t: number,
    ): { x: number; y: number } {
      const rim = rimPoint(p.angle + p.spin * t)
      // Ease-in so they crawl from the rim, then rush into the hole
      const ease = t * t * (3 - 2 * t)
      const pull = ease * ease
      const swirl = (1 - pull) * 18 * Math.sin(p.wobble + t * 6)
      const nx = -Math.sin(p.angle)
      const ny = Math.cos(p.angle)
      return {
        x: rim.x + (sinkX - rim.x) * pull + nx * swirl,
        y: rim.y + (sinkY - rim.y) * pull + ny * swirl,
      }
    }

    resize()
    seed()
    const onResize = () => {
      resize()
      seed()
    }
    window.addEventListener('resize', onResize)
    window.addEventListener('pointermove', onPointerMove, { passive: true })
    window.addEventListener('pointerleave', onPointerLeave)

    function tick() {
      if (!running || !ctx) return
      const { energy: liveEnergy, focused: liveFocused, busy: liveBusy } = state.current

      // Sink sits behind the card (viewport center), nudged by pointer
      const bend = pointer.current.active || liveFocused ? 0.1 : 0.03
      const sinkX = width * (0.5 + (pointer.current.x - 0.5) * bend)
      const sinkY = height * (0.5 + (pointer.current.y - 0.5) * bend)
      const charge = (liveBusy ? 0.7 : 0) + liveEnergy * 0.9 + (liveFocused ? 0.25 : 0)
      const flow = 1 + charge * 1.15 + (liveBusy ? 0.4 : 0)

      ctx.clearRect(0, 0, width, height)

      // Soft hole glow under the card
      const aperture = 8 + charge * 16
      const well = ctx.createRadialGradient(sinkX, sinkY, 1, sinkX, sinkY, Math.max(width, height) * 0.62)
      well.addColorStop(0, `rgba(255, 201, 60, ${0.14 + charge * 0.2})`)
      well.addColorStop(0.07, `rgba(91, 192, 235, ${0.1 + charge * 0.1})`)
      well.addColorStop(0.22, `rgba(255, 138, 91, ${0.04 + charge * 0.04})`)
      well.addColorStop(1, 'rgba(0,0,0,0)')
      ctx.fillStyle = well
      ctx.fillRect(0, 0, width, height)

      // Event horizon ring (vanishing point)
      ctx.beginPath()
      ctx.strokeStyle = `rgba(255, 201, 60, ${0.2 + charge * 0.35})`
      ctx.lineWidth = 1.2
      ctx.ellipse(sinkX, sinkY, aperture, aperture * 0.62, 0, 0, Math.PI * 2)
      ctx.stroke()
      ctx.beginPath()
      ctx.strokeStyle = `rgba(91, 192, 235, ${0.1 + charge * 0.22})`
      ctx.ellipse(sinkX, sinkY, aperture * 2.1, aperture * 1.2, 0, 0, Math.PI * 2)
      ctx.stroke()

      // Dark core — particles “disappear” into this
      const core = ctx.createRadialGradient(sinkX, sinkY, 0, sinkX, sinkY, aperture * 1.4)
      core.addColorStop(0, `rgba(8, 8, 12, ${0.55 + charge * 0.25})`)
      core.addColorStop(0.65, `rgba(8, 8, 12, ${0.18 + charge * 0.1})`)
      core.addColorStop(1, 'rgba(8, 8, 12, 0)')
      ctx.fillStyle = core
      ctx.beginPath()
      ctx.ellipse(sinkX, sinkY, aperture * 1.4, aperture * 0.85, 0, 0, Math.PI * 2)
      ctx.fill()

      for (let i = 0; i < particles.length; i += 1) {
        const p = particles[i]
        if (!p) continue

        // Accelerate hard near the sink
        const rush = 0.45 + p.t * p.t * 2.8
        p.t += p.speed * rush * flow
        p.wobble += 0.02

        if (p.t >= 1) {
          // Respawn on a fresh edge angle — infinite pour
          particles[i] = makeParticle({ t: 0 })
          continue
        }

        const here = sample(p, sinkX, sinkY, p.t)
        const prev = sample(p, sinkX, sinkY, Math.max(0, p.t - 0.04))
        const depth = p.t
        const alpha = 0.15 + depth * 0.55 + charge * 0.12
        // Shrink to nothing as they fall in
        const size = p.r * (1.15 - depth * 1.05) * (1 + charge * 0.15)

        if (size < 0.15) continue

        const color =
          p.hue === 42
            ? '255, 201, 60'
            : p.hue === 198
              ? '91, 192, 235'
              : '255, 138, 91'

        const streak = ctx.createLinearGradient(prev.x, prev.y, here.x, here.y)
        streak.addColorStop(0, `rgba(${color}, 0)`)
        streak.addColorStop(1, `rgba(${color}, ${alpha})`)
        ctx.strokeStyle = streak
        ctx.lineWidth = Math.max(0.5, size * 0.7)
        ctx.beginPath()
        ctx.moveTo(prev.x, prev.y)
        ctx.lineTo(here.x, here.y)
        ctx.stroke()

        ctx.beginPath()
        ctx.fillStyle = `rgba(${color}, ${Math.min(0.95, alpha + 0.1)})`
        ctx.arc(here.x, here.y, Math.max(0.3, size), 0, Math.PI * 2)
        ctx.fill()

        if (depth > 0.82) {
          ctx.beginPath()
          ctx.fillStyle = `rgba(255,255,255,${0.15 + (depth - 0.82) * 2})`
          ctx.arc(here.x, here.y, Math.max(0.2, size * 0.4), 0, Math.PI * 2)
          ctx.fill()
        }
      }

      frame = window.requestAnimationFrame(tick)
    }

    frame = window.requestAnimationFrame(tick)

    return () => {
      running = false
      window.cancelAnimationFrame(frame)
      window.removeEventListener('resize', onResize)
      window.removeEventListener('pointermove', onPointerMove)
      window.removeEventListener('pointerleave', onPointerLeave)
    }
  }, [])

  return (
    <canvas
      ref={canvasRef}
      aria-hidden
      className={className ?? 'pointer-events-none absolute inset-0 h-full w-full'}
    />
  )
}
