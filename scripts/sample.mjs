// Optional. Render the bundled offline playback test with Chromium canvas and FFmpeg.
import { chromium } from 'playwright-core'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { writeFile } from 'node:fs/promises'
const browser = await chromium.launch({ channel: 'chrome' })
const page = await browser.newPage()
await page.setContent('<canvas width="1280" height="720"></canvas>')
const encoder = spawn(
  'ffmpeg',
  [
    '-loglevel',
    'error',
    '-y',
    '-framerate',
    '24',
    '-f',
    'image2pipe',
    '-i',
    '-',
    '-f',
    'lavfi',
    '-i',
    'sine=frequency=330:duration=16',
    '-af',
    'volume=0.25,afade=t=in:d=0.4,afade=t=out:st=1:d=1,adelay=200:all=1',
    '-shortest',
    '-c:a',
    'aac',
    '-c:v',
    'libx264',
    '-crf',
    '19',
    '-pix_fmt',
    'yuv420p',
    '-movflags',
    '+faststart',
    'public/dusk.mp4',
  ],
  { stdio: ['pipe', 'inherit', 'inherit'] },
)
for (let i = 0; i < 384; i++) {
  const data = await page.evaluate((t) => {
    const c = document.querySelector('canvas').getContext('2d')
    const { sin, cos, pow, exp, abs } = Math
    let seed = 98324
    const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647
    function gradient(a, b, colors) {
      const g = c.createLinearGradient(0, a, 0, b)
      colors.forEach((color, i) => g.addColorStop(i / (colors.length - 1), color))
      return g
    }
    c.fillStyle = gradient(0, 437, ['#081b3e', '#275e87', '#a691b0', '#ffa783', '#ffd289'])
    c.fillRect(0, 0, 1280, 720)
    const ySun = 323 + t * 2
    const glow = c.createRadialGradient(895, ySun, 58, 895, ySun, 310)
    glow.addColorStop(0, '#ffda8aaa')
    glow.addColorStop(1, '#fe7a6a00')
    c.fillStyle = glow
    c.fillRect(0, 0, 1280, 480)
    c.fillStyle = '#fff3c6'
    c.beginPath()
    c.arc(895, ySun, 75, 0, Math.PI * 2)
    c.fill()
    for (let i = 0; i < 70; i++) {
      const x = random() * 1500 - 120 + t * 2,
        y = 80 + random() * 280
      c.fillStyle = 'rgba(255,214,193,' + random() * 0.21 + ')'
      c.beginPath()
      c.ellipse(x, y, 30 + random() * 130, random() * 3, 0, 0, Math.PI * 2)
      c.fill()
    }
    function ridge(n, base, color, amplitude) {
      c.fillStyle = color
      c.beginPath()
      c.moveTo(-10, 720)
      for (let x = -10; x <= 1290; x++) {
        let h = 0
        for (let k = 1; k < 150; k *= 1.94)
          h += (sin(k * (x * 0.011 + n * 6) + n * k * 3) * amplitude) / pow(k, 0.96)
        c.lineTo(x, base + h - abs(x - 870) * 0.13 + random() * 2)
      }
      c.lineTo(1290, 720)
      c.fill()
    }
    ridge(1, 413, '#b7717c', 24)
    ridge(2, 445, '#835476', 42)
    ridge(3, 455, '#3b4369', 55)
    c.fillStyle = gradient(431, 720, ['#e89086', '#675881', '#183356', '#06162e'])
    c.fillRect(0, 431, 1280, 300)
    for (let i = 0; i < 3300; i++) {
      const y = random(),
        x = random() * 1280,
        light = exp(-pow((x - 895 + 24 * sin(i + t * 1.3)) / (55 + y * 90), 2))
      c.fillStyle =
        'rgba(255,222,149,' + (random() * 0.13 + light * (0.55 + 0.29 * sin(i + t * 2))) + ')'
      c.fillRect(x + sin(i + t) * 6, 431 + y * y * 290, 3 + 25 * y * random(), 0.4 + y * 1.4)
    }
    ridge(4, 614, '#192f50', 48)
    ridge(5, 690, '#0b1931', 57)
    for (let i = 0; i < 8; i++) {
      const x = 470 + i * 34 + t * 14,
        y = 235 + sin(i * 2) * 16 - i * 3 - 2 * t
      const w = 6 + (i % 3) * 2,
        f = sin(t * 3 + i) * 4
      c.strokeStyle = '#24243e'
      c.lineWidth = 1.6
      c.beginPath()
      c.moveTo(x - w, y - f)
      c.quadraticCurveTo(x - 4, y - 4, x, y)
      c.quadraticCurveTo(x + 4, y - 4, x + w, y - f)
      c.stroke()
    }
    return c.canvas.toDataURL('image/jpeg', 0.95).split(',')[1]
  }, i / 24)
  const frame = Buffer.from(data, 'base64')
  if (!i) await writeFile('public/dusk.jpg', frame)
  if (!encoder.stdin.write(frame)) await once(encoder.stdin, 'drain')
}
encoder.stdin.end()
const [code] = await once(encoder, 'exit')
await browser.close()
if (code) process.exit(code)
