'use client'

import Image from 'next/image'
import { useEffect, useRef, useState } from 'react'

/**
 * A "living painting": renders a still image through a WebGL2 shader that slowly
 * zooms/pans (Ken Burns), lets the dark Drift undulate like a fluid, rolls mist
 * through it, and makes the bright structures (Anchors, Pattern, Fray) shimmer.
 * Bright regions are masked from the distortion so the painted labels stay legible.
 * Falls back to the static image without WebGL2 or with prefers-reduced-motion.
 */

const VERTEX_SHADER = `#version 300 es
in vec2 aPos;
void main() { gl_Position = vec4(aPos, 0.0, 1.0); }`

const FRAGMENT_SHADER = `#version 300 es
precision highp float;
uniform sampler2D uTex;
uniform float uTime;
uniform vec2 uRes;
uniform float uImgAspect;
out vec4 outColor;

float hash(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), u.x),
             mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), u.x), u.y);
}
float fbm(vec2 p) {
  float v = 0.0, a = 0.5;
  mat2 r = mat2(0.8, -0.6, 0.6, 0.8);
  for (int i = 0; i < 4; i++) { v += a * noise(p); p = r * p * 2.03 + 11.7; a *= 0.5; }
  return v;
}
float luma(vec3 c) { return dot(c, vec3(0.2126, 0.7152, 0.0722)); }

void main() {
  vec2 frag = vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y) / uRes;
  float t = uTime;

  // object-fit: cover
  float canvasAspect = uRes.x / uRes.y;
  vec2 uv = frag;
  if (canvasAspect > uImgAspect) uv.y = 0.5 + (uv.y - 0.5) * uImgAspect / canvasAspect;
  else uv.x = 0.5 + (uv.x - 0.5) * canvasAspect / uImgAspect;

  // Slow breathing camera: zoom in and out while the focus wanders.
  float breathe = 0.5 - 0.5 * cos(t * 6.2831853 / 56.0);
  float zoom = 1.03 + 0.13 * breathe;
  vec2 focus = vec2(0.5 + 0.05 * sin(t * 0.071), 0.47 + 0.035 * sin(t * 0.053 + 1.7));
  float h = 0.5 / zoom;
  focus = clamp(focus, vec2(h + 0.01), vec2(1.0 - h - 0.01));
  uv = focus + (uv - 0.5) / zoom;

  // Where the Drift lives: dark (blurred) areas, strongest along the bottom and rim.
  float blurL = luma(textureLod(uTex, uv, 5.5).rgb);
  float dark = 1.0 - smoothstep(0.10, 0.38, blurL);
  float low = smoothstep(0.62, 0.98, uv.y);
  float rim = smoothstep(0.30, 0.62, length((uv - vec2(0.5, 0.45)) * vec2(1.0, 1.3)));
  float w = clamp(dark * (0.45 + 0.35 * low + 0.3 * rim) + 0.12 * low, 0.0, 1.0);

  // Domain-warped flow field.
  vec2 q = vec2(fbm(uv * 2.2 + vec2(0.0, t * 0.035)),
                fbm(uv * 2.2 + vec2(5.2, 1.3) - vec2(t * 0.03, 0.0)));
  vec2 flow = vec2(fbm(uv * 3.0 + 2.0 * q + vec2(1.7, 9.2) + t * 0.02),
                   fbm(uv * 3.0 + 2.0 * q + vec2(8.3, 2.8) - t * 0.025)) - 0.5;
  vec2 wave = vec2(sin(uv.y * 9.0 + t * 0.35), cos(uv.x * 7.0 - t * 0.28)) * 0.0025;
  vec2 suv = clamp(uv + (flow * 0.028 + wave) * w, vec2(0.001), vec2(0.999));
  vec3 col = texture(uTex, suv).rgb;

  // Drift mist (screen blend).
  float fog = fbm(uv * vec2(2.6, 3.4) + q * 1.6 + vec2(t * 0.018, -t * 0.012));
  vec3 fogCol = mix(vec3(0.32, 0.18, 0.55), vec3(0.10, 0.38, 0.42), smoothstep(0.3, 0.7, q.x));
  float fogAmt = smoothstep(0.35, 0.85, fog) * (0.10 + 0.28 * low) * (0.35 + 0.65 * dark);
  col = 1.0 - (1.0 - col) * (1.0 - fogCol * fogAmt);

  // Anchors, Pattern nodes and stars shimmer.
  float L = luma(col);
  float hi = smoothstep(0.55, 0.92, L);
  float sparkle = pow(noise(uv * 60.0 + t * 0.6), 6.0);
  float pulse = 0.5 + 0.5 * sin(t * 0.7 + uv.x * 5.0 + uv.y * 3.0);
  col += col * hi * (0.10 * pulse + 0.18 * sparkle);

  // The Fray (violet) flickers.
  float fray = smoothstep(0.05, 0.18, min(col.r, col.b) - col.g);
  float flick = 0.6 + 0.4 * sin(t * 1.9 + uv.y * 14.0) * noise(vec2(uv.y * 20.0, t * 2.0));
  col += vec3(0.55, 0.3, 0.9) * fray * flick * 0.22;

  // Vignette
  col *= 1.0 - 0.35 * smoothstep(0.35, 0.85, length((frag - 0.5) * vec2(1.0, 0.9)));
  outColor = vec4(col, 1.0);
}`

const MAX_PIXELS = 2_400_000

function compile(gl: WebGL2RenderingContext, type: number, source: string): WebGLShader | null {
  const shader = gl.createShader(type)
  if (!shader) return null
  gl.shaderSource(shader, source)
  gl.compileShader(shader)
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    console.error('[DriftVista] shader compile failed:', gl.getShaderInfoLog(shader))
    gl.deleteShader(shader)
    return null
  }
  return shader
}

function createProgram(gl: WebGL2RenderingContext): WebGLProgram | null {
  const vs = compile(gl, gl.VERTEX_SHADER, VERTEX_SHADER)
  const fs = compile(gl, gl.FRAGMENT_SHADER, FRAGMENT_SHADER)
  if (!vs || !fs) return null
  const program = gl.createProgram()
  gl.attachShader(program, vs)
  gl.attachShader(program, fs)
  gl.linkProgram(program)
  gl.deleteShader(vs)
  gl.deleteShader(fs)
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    console.error('[DriftVista] program link failed:', gl.getProgramInfoLog(program))
    gl.deleteProgram(program)
    return null
  }
  return program
}

interface DriftVistaProps {
  src: string
  alt: string
  width: number
  height: number
  className?: string
}

export function DriftVista({ src, alt, width, height, className = '' }: DriftVistaProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [live, setLive] = useState(false)

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return

    const gl = canvas.getContext('webgl2', {
      alpha: false,
      antialias: false,
      powerPreference: 'low-power',
    })
    if (!gl) return
    const program = createProgram(gl)
    if (!program) return

    let disposed = false
    let raf = 0
    let visible = true
    let loaded = false
    let shown = false
    const start = performance.now()

    const buffer = gl.createBuffer()
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW)
    const aPos = gl.getAttribLocation(program, 'aPos')
    gl.enableVertexAttribArray(aPos)
    gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0)
    gl.useProgram(program)
    const uTime = gl.getUniformLocation(program, 'uTime')
    const uRes = gl.getUniformLocation(program, 'uRes')
    gl.uniform1i(gl.getUniformLocation(program, 'uTex'), 0)
    gl.uniform1f(gl.getUniformLocation(program, 'uImgAspect'), width / height)
    const texture = gl.createTexture()

    const resize = () => {
      const rect = canvas.getBoundingClientRect()
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5)
      let w = rect.width * dpr
      let h = rect.height * dpr
      if (w * h > MAX_PIXELS) {
        const s = Math.sqrt(MAX_PIXELS / (w * h))
        w *= s
        h *= s
      }
      canvas.width = Math.max(1, Math.round(w))
      canvas.height = Math.max(1, Math.round(h))
      gl.viewport(0, 0, canvas.width, canvas.height)
      gl.uniform2f(uRes, canvas.width, canvas.height)
    }

    const frame = (now: number) => {
      raf = 0
      if (disposed || !visible || !loaded) return
      gl.uniform1f(uTime, (now - start) / 1000)
      gl.drawArrays(gl.TRIANGLES, 0, 3)
      if (!shown) {
        shown = true
        setLive(true)
      }
      raf = requestAnimationFrame(frame)
    }
    const play = () => {
      if (!raf) raf = requestAnimationFrame(frame)
    }

    // Same-origin optimized WebP (2048 is a default deviceSize, 75 the default quality)
    // keeps the texture light and avoids cross-origin canvas tainting.
    const img = new window.Image()
    img.decoding = 'async'
    img.src = `/_next/image?url=${encodeURIComponent(src)}&w=2048&q=75`
    img.onload = () => {
      if (disposed) return
      gl.activeTexture(gl.TEXTURE0)
      gl.bindTexture(gl.TEXTURE_2D, texture)
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img)
      gl.generateMipmap(gl.TEXTURE_2D)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
      loaded = true
      resize()
      play()
    }

    const resizeObserver = new ResizeObserver(resize)
    resizeObserver.observe(canvas)
    const intersectionObserver = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting
      if (visible) play()
    })
    intersectionObserver.observe(canvas)

    const onContextLost = (event: Event) => {
      event.preventDefault()
      disposed = true
      cancelAnimationFrame(raf)
      setLive(false)
    }
    canvas.addEventListener('webglcontextlost', onContextLost)

    return () => {
      disposed = true
      cancelAnimationFrame(raf)
      img.onload = null
      resizeObserver.disconnect()
      intersectionObserver.disconnect()
      canvas.removeEventListener('webglcontextlost', onContextLost)
      gl.deleteTexture(texture)
      gl.deleteBuffer(buffer)
      gl.deleteProgram(program)
    }
  }, [src, width, height])

  return (
    <div className={`relative w-full overflow-hidden ${className}`} style={{ aspectRatio: `${width} / ${height}` }}>
      <Image
        src={src}
        alt={alt}
        fill
        sizes="(min-width: 1600px) 1600px, 100vw"
        className="object-cover scale-[1.03]"
        priority
      />
      <canvas
        ref={canvasRef}
        aria-hidden="true"
        className={`absolute inset-0 h-full w-full transition-opacity duration-2000 ease-out ${live ? 'opacity-100' : 'opacity-0'}`}
      />
    </div>
  )
}
