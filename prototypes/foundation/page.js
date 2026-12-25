const root = document.documentElement
const knobs = document.getElementById('knobs')
const points = {
  celadon: { light: '#457b6b', dark: '#8abdab' },
  indigo: { light: '#4f6f9b', dark: '#9bb5dc' },
  clay: { light: '#97663f', dark: '#d4a884' },
}
const pairs = [
  ['주요 단추의 글자', '--color-on-accent', '--color-accent', 4.5],
  ['마우스를 올린 단추의 글자', '--color-on-accent', '--color-accent-hover', 4.5],
  ['고른 메뉴의 글자', '--color-text', '--color-selected', 4.5],
  ['공개 표시의 글자', '--color-accent-text', '--color-accent-soft', 4.5],
  ['본문', '--color-text', '--color-page', 4.5],
  ['옅은 글자', '--color-text-soft', '--color-page', 4.5],
  ['옅은 바탕 위의 옅은 글자', '--color-text-soft', '--color-hover', 4.5],
  ['위험 단추의 글자', '--color-danger', '--color-danger-soft', 4.5],
  ['입력칸 선', '--color-line-strong', '--color-page', 3],
]
const canvas = document.createElement('canvas').getContext('2d', { willReadFrequently: true })
const probe = document.body.appendChild(document.createElement('i'))
probe.hidden = true

function rgb(token) {
  probe.style.color = `var(${token})`
  canvas.fillStyle = getComputedStyle(probe).color
  canvas.fillRect(0, 0, 1, 1)
  return [...canvas.getImageData(0, 0, 1, 1).data].slice(0, 3)
}

function luminance(color) {
  const [r, g, b] = color.map((part) => {
    const value = part / 255
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

function contrast(front, back) {
  const [dark, light] = [luminance(rgb(front)), luminance(rgb(back))].sort((a, b) => a - b)
  return (light + 0.05) / (dark + 0.05)
}

function show() {
  const chosen = Object.fromEntries(new FormData(knobs))
  root.dataset.theme = chosen.theme
  root.style.setProperty('--point', points[chosen.point][chosen.theme])
  root.style.setProperty('--radius', `${chosen.radius}px`)
  root.style.setProperty('--type-body', `420 ${chosen.body}px/1.8 var(--font-sans)`)
  document.getElementById('body-size').textContent = `${chosen.body}px`
  for (const cell of document.querySelectorAll('[data-value]')) {
    cell.textContent = `#${rgb(cell.dataset.value).map((part) => part.toString(16).padStart(2, '0')).join('')}`
  }
  document.getElementById('contrast').innerHTML = pairs
    .map(([name, front, back, least]) => {
      const ratio = contrast(front, back)
      const line = least === 3
      const look = line ? `border:2px solid var(${front})` : `color:var(${front});background:var(${back})`
      const result = ratio >= least ? ratio.toFixed(1) : `${ratio.toFixed(1)} 부족`
      return `<tr><td>${name}</td><td><span class="sample" style="${look}">${line ? '선' : '가나다 Aa'}</span></td><td class="${ratio >= least ? '' : 'fail'}">${result}</td></tr>`
    })
    .join('')
  history.replaceState(null, '', `?${new URLSearchParams(chosen)}${location.hash}`)
}

for (const [name, value] of new URLSearchParams(location.search)) {
  const choice = [...knobs.elements].find((input) => input.name === name && input.value === value)
  if (choice) choice.checked = true
}
knobs.addEventListener('change', show)
show()

const toast = document.getElementById('toast')
document.getElementById('copy').addEventListener('click', async () => {
  const text = [...knobs.querySelectorAll('.knob')]
    .map((knob) => `${knob.querySelector('legend').textContent}: ${knob.querySelector('label:has(:checked)').textContent.trim()}`)
    .join(', ')
  const copied = await navigator.clipboard.writeText(text).then(() => true, () => false)
  toast.textContent = copied ? '복사했습니다. 대화창에 붙여 넣어 주세요.' : text
  toast.classList.add('on')
  setTimeout(() => toast.classList.remove('on'), 3500)
})

for (const button of document.querySelectorAll('[data-reveal]')) {
  button.addEventListener('click', () => {
    const input = document.getElementById(button.dataset.reveal)
    const reveal = input.type === 'password'
    input.type = reveal ? 'text' : 'password'
    button.setAttribute('aria-pressed', String(reveal))
    button.setAttribute('aria-label', reveal ? '비밀번호 숨기기' : '비밀번호 보기')
  })
}

const links = [...document.querySelectorAll('.rail nav a')]
const visible = new IntersectionObserver(
  (entries) => {
    const entered = entries.find((entry) => entry.isIntersecting)
    if (!entered) return
    for (const link of links) {
      if (link.hash === `#${entered.target.id}`) link.setAttribute('aria-current', 'true')
      else link.removeAttribute('aria-current')
    }
  },
  { rootMargin: '-20% 0px -70% 0px' },
)
for (const chapter of document.querySelectorAll('.chapter')) visible.observe(chapter)
