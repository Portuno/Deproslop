import { spawn } from 'node:child_process'
import { mkdirSync, writeFileSync } from 'node:fs'

const PORT = 9222
const BASE = 'http://127.0.0.1:43127'
const OUT = 'docs/screenshots'
mkdirSync(OUT, { recursive: true })

const chrome = spawn(
  'google-chrome',
  [
    '--headless=new',
    '--no-sandbox',
    '--disable-dev-shm-usage',
    '--disable-gpu',
    '--hide-scrollbars',
    '--no-first-run',
    `--remote-debugging-port=${PORT}`,
    '--user-data-dir=/tmp/mesa-chrome',
    '--window-size=412,900',
    'about:blank',
  ],
  { stdio: 'ignore' },
)

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

async function waitForChrome() {
  for (let i = 0; i < 40; i += 1) {
    try {
      const res = await fetch(`http://127.0.0.1:${PORT}/json/version`)
      if (res.ok) return
    } catch {
      /* todavía no */
    }
    await sleep(200)
  }
  throw new Error('Chrome no abrió el puerto de depuración')
}

class Page {
  constructor(ws) {
    this.ws = ws
    this.next = 1
    this.pending = new Map()
    ws.addEventListener('message', (event) => {
      const data = JSON.parse(event.data)
      if (data.id && this.pending.has(data.id)) {
        const { resolve, reject } = this.pending.get(data.id)
        this.pending.delete(data.id)
        if (data.error) reject(new Error(JSON.stringify(data.error)))
        else resolve(data.result)
      }
    })
  }
  send(method, params = {}) {
    const id = this.next++
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject })
      this.ws.send(JSON.stringify({ id, method, params }))
    })
  }
  async eval(expression) {
    const result = await this.send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true })
    if (result.exceptionDetails) throw new Error(result.exceptionDetails.text || 'eval falló')
    return result.result?.value
  }
  async shot(name) {
    const { data } = await this.send('Page.captureScreenshot', { format: 'png' })
    const path = `${OUT}/${name}.png`
    writeFileSync(path, Buffer.from(data, 'base64'))
    console.log('shot', path)
  }
  async goto(url) {
    await this.send('Page.navigate', { url })
    await this.waitFor(`document.readyState === 'complete' && document.querySelector('h1')`)
  }
  async waitFor(expression, timeout = 15000) {
    const start = Date.now()
    while (Date.now() - start < timeout) {
      const ok = await this.eval(`Boolean(${expression})`)
      if (ok) return
      await sleep(200)
    }
    const text = await this.eval('document.body.innerText.slice(0, 400)')
    throw new Error(`timeout esperando ${expression}\n${text}`)
  }
}

await waitForChrome()
const list = await fetch(`http://127.0.0.1:${PORT}/json/list`).then((res) => res.json())
const target = list.find((item) => item.type === 'page')
const ws = new WebSocket(target.webSocketDebuggerUrl)
await new Promise((resolve, reject) => {
  ws.addEventListener('open', resolve)
  ws.addEventListener('error', reject)
})
const page = new Page(ws)
await page.send('Page.enable')
await page.send('Emulation.setDeviceMetricsOverride', {
  width: 412,
  height: 892,
  deviceScaleFactor: 2,
  mobile: true,
})

async function hideInstall() {
  await page.eval(`
    const btn = [...document.querySelectorAll('button')].find((b) => b.textContent.trim() === 'Ocultar')
    if (btn) btn.click()
    true
  `)
  await sleep(200)
}

await page.goto(`${BASE}/?panel=modulos`)
await page.waitFor(`document.body.innerText.includes('Zona franca')`)
await hideInstall()
await page.shot('deprocast-modulos')

await page.goto(`${BASE}/?panel=falta`)
await page.waitFor(`document.body.innerText.includes('El Cofre en Chrome')`)
await hideInstall()
await page.shot('deprocast-falta')

await page.goto(`${BASE}/?panel=linea`)
await page.waitFor(`document.body.innerText.includes('Sin mensaje de commit') || document.body.innerText.includes('first commit')`)
await hideInstall()
await page.shot('deprocast-linea')

await page.goto(`${BASE}/?vista=slop`)
await page.waitFor(`document.querySelector('.card-title')`)
await hideInstall()
await page.waitFor(`document.querySelector('.card-title')`)
const before = await page.eval(`document.querySelector('.card-title')?.textContent || ''`)
await page.shot('slop-votar')

await page.eval(`
  [...document.querySelectorAll('button')].find((b) => b.textContent.trim() === 'No').click()
`)
await sleep(500)
await page.send('Page.reload', { ignoreCache: false })
await page.waitFor(`document.querySelector('.card-title')`)
const after = await page.eval(`document.querySelector('.card-title')?.textContent || ''`)
const votes = await page.eval(`new Promise((resolve) => {
  const req = indexedDB.open('mesa')
  req.onsuccess = () => {
    const db = req.result
    const tx = db.transaction('votes', 'readonly').objectStore('votes').getAll()
    tx.onsuccess = () => resolve(tx.result.length)
  }
  req.onerror = () => resolve(-1)
})`)
console.log('vote-persist', { before: before.slice(0, 60), after: after.slice(0, 60), votes, changed: before !== after })
if (votes !== 1 || before === after) {
  throw new Error('el voto no persistió')
}

await page.eval(`[...document.querySelectorAll('button')].find((b) => b.textContent.trim().startsWith('Cifras')).click()`)
await page.waitFor(`document.body.innerText.includes('Slop') && document.body.innerText.includes('1')`)
await page.shot('slop-cifras')

const regs = await page.eval(`navigator.serviceWorker.getRegistration().then((reg) => !reg ? 'none' : reg.active ? 'active' : 'waiting')`)
console.log('service-worker', regs)

ws.close()
chrome.kill()
