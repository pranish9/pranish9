// Draws the last year of GitHub contributions as a mountain range: one peak per week, taller for busier weeks.
// Run by .github/workflows/profile-art.yml; writes art/himalaya-day.svg and art/himalaya-night.svg.
// To preview without a token: node scripts/himalaya.mjs weeks.json, with [{ "start": "2026-01-04", "count": 3 }, ...]
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'

const W = 1200
const H = 460
const GROUND = 372 // where the mountains meet the hills
const LEFT = 50
const RIGHT = 1150

async function loadWeeks() {
  if (process.argv[2]) return JSON.parse(readFileSync(process.argv[2], 'utf8'))
  const res = await fetch('https://api.github.com/graphql', {
    method: 'POST',
    headers: { authorization: `bearer ${process.env.GITHUB_TOKEN}` },
    body: JSON.stringify({
      query: `query($login: String!) { user(login: $login) { contributionsCollection { contributionCalendar {
        weeks { contributionDays { date contributionCount } } } } } }`,
      variables: { login: process.env.USERNAME }
    })
  })
  const body = await res.json()
  // Stop here rather than overwrite yesterday's drawing with an empty one
  if (!body.data?.user) throw new Error(`GitHub API ${res.status}: ${JSON.stringify(body)}`)
  return body.data.user.contributionsCollection.contributionCalendar.weeks.map(week => ({
    start: week.contributionDays[0].date,
    count: week.contributionDays.reduce((sum, day) => sum + day.contributionCount, 0)
  }))
}

const THEMES = {
  day: {
    sky: ['#BFD6FF', '#EAF1FF', '#FFE9DC'], orb: '#FF9F6B', far: '#BCD0F2', lit: '#5E93EE', shade: '#1455D9',
    snow: '#FFFFFF', snowShade: '#D5E3FC', hills: ['#2B4F86', '#19345C'], window: '#FFC48A', text: '#19345C', cloud: '#FFFFFF'
  },
  night: {
    sky: ['#081226', '#0F2347', '#27457F'], orb: '#F4F7FF', far: '#1B3666', lit: '#3F78DC', shade: '#1C479C',
    snow: '#EAF1FF', snowShade: '#A9C4F2', hills: ['#0F2344', '#081226'], window: '#FFC24D', text: '#F4F7FF', cloud: '#5476B5'
  }
}
const FLAGS = ['#2F7BFF', '#FFFFFF', '#E5484D', '#2FA66A', '#F6C945'] // prayer-flag order: sky, air, fire, water, earth

const n = value => Math.round(value * 10) / 10
// Repeatable "randomness", so the picture changes only when the data does
const noise = seed => { const x = Math.sin(seed * 127.1) * 43758.5453; return x - Math.floor(x) }
const date = iso => new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' })

function draw(weeks, t, night) {
  const max = Math.max(1, ...weeks.map(week => week.count))
  const step = (RIGHT - LEFT) / Math.max(1, weeks.length - 1)
  // The square root keeps quiet weeks visible beside one very busy week
  const peaks = weeks.map((week, i) => ({ ...week, x: LEFT + i * step, h: week.count ? 38 + 212 * Math.sqrt(week.count / max) : 0, i }))
  const summit = peaks.reduce((top, peak) => (peak.h > top.h ? peak : top))
  const total = weeks.reduce((sum, week) => sum + week.count, 0)

  const mountain = ({ x, h, i }) => {
    const y = GROUND - h
    const l = h * (0.62 + noise(i + 1) * 0.2)
    const r = h * (0.62 + noise(i + 9) * 0.2)
    const ridge = x + (noise(i + 5) - 0.5) * h * 0.22
    const s = Math.min(0.36, h / 640) // how far down the snow reaches
    const on = (side, d) => `${n(x + side * d)},${n(y + h * d / (side < 0 ? l : r))}`
    const mid = `${n(x + (ridge - x) * s * 1.5)},${n(y + h * s * 1.5)}`
    return `<path fill="${t.lit}" d="M${n(x)},${n(y)}L${n(x - l)},${GROUND}H${n(ridge)}Z"/>` +
      `<path fill="${t.shade}" d="M${n(x)},${n(y)}L${n(ridge)},${GROUND}H${n(x + r)}Z"/>` +
      `<path fill="${t.snow}" d="M${n(x)},${n(y)}L${on(-1, l * s)}L${n(x - l * s * 0.55)},${n(y + h * s * 0.85)}L${n(x - l * s * 0.3)},${n(y + h * s * 1.3)}L${mid}Z"/>` +
      `<path fill="${t.snowShade}" d="M${n(x)},${n(y)}L${mid}L${n(x + r * s * 0.4)},${n(y + h * s * 0.9)}L${n(x + r * s * 0.65)},${n(y + h * s * 1.2)}L${on(1, r * s)}Z"/>`
  }

  const farRange = `M0,${GROUND}` + Array.from({ length: 25 }, (_, i) => `L${i * 50},${n(GROUND - 70 - noise(i + 40) * (i % 2 ? 40 : 110))}`).join('') + `V${GROUND}Z`

  // Prayer flags hang in a curve between two points
  const flags = (x1, y1, x2, y2, sag, count) => {
    const at = k => [(1 - k) ** 2 * x1 + 2 * k * (1 - k) * (x1 + x2) / 2 + k * k * x2, (1 - k) ** 2 * y1 + 2 * k * (1 - k) * ((y1 + y2) / 2 + sag) + k * k * y2]
    return `<path d="M${n(x1)},${n(y1)}Q${n((x1 + x2) / 2)},${n((y1 + y2) / 2 + sag)} ${n(x2)},${n(y2)}" fill="none" stroke="${t.text}" stroke-width="1.2" opacity=".7"/>` +
      Array.from({ length: count }, (_, i) => {
        const [x, y] = at((i + 0.7) / (count + 0.4))
        return `<g transform="translate(${n(x)} ${n(y)})"><path class="flag" style="animation-delay:-${n(i * 0.23)}s" fill="${FLAGS[i % 5]}" d="M-5,0H5V13L0,11L-5,13Z"/></g>`
      }).join('')
  }

  const pagoda = (x, y, s) => `<g transform="translate(${x} ${y}) scale(${s})" fill="${t.hills[1]}"><path d="M-34,0H34V-6H-34ZM-20,-6H20V-26H-20ZM-40,-24Q-24,-30 -17,-42H17Q24,-30 40,-24ZM-13,-42H13V-56H-13ZM-28,-54Q-16,-60 -11,-70H11Q16,-60 28,-54ZM-8,-70H8V-80H-8ZM-18,-78Q-9,-84 0,-98Q9,-84 18,-78ZM-1.5,-96H1.5V-110H-1.5Z"/><path fill="${t.window}" d="M-4,-6V-19H4V-6ZM-14,-11V-19H-9V-11ZM9,-11V-19H14V-11ZM-3,-45V-52H3V-45Z"/></g>`
  const stupa = (x, y, s) => `<g transform="translate(${x} ${y}) scale(${s})"><path fill="${t.hills[1]}" d="M-58,0H58V-8H-58ZM-48,-8H48V-15H-48Z"/><path fill="${night ? '#C9D8F2' : '#FFFFFF'}" d="M-40,-15A40,36 0 0 1 40,-15Z"/><path fill="${t.window}" d="M-11,-49H11V-65H-11ZM-9,-67H9L2,-96H-2Z"/><path fill="none" stroke="#19345C" stroke-width="1.6" d="M-8,-58Q-5,-61 -2,-58M2,-58Q5,-61 8,-58M0,-56Q2,-54 0,-52"/><path fill="${t.window}" d="M-6,-97H6V-99H-6ZM-1,-99H1V-108H-1Z"/></g>`

  const months = peaks.filter((peak, i) => i > 0 && peak.start.slice(5, 7) !== peaks[i - 1].start.slice(5, 7) && peak.x < RIGHT - 20)
    .map(peak => `<text x="${n(peak.x)}" y="${H - 14}" class="month">${new Date(peak.start).toLocaleDateString('en', { month: 'short', timeZone: 'UTC' })}</text>`).join('')

  const sy = GROUND - summit.h
  const labelLeft = summit.x > W / 2
  const lx = summit.x + (labelLeft ? -26 : 34)
  const anchor = labelLeft ? 'end' : 'start'
  const stupaX = 250
  const orbX = labelLeft ? 190 : 1010

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="${total} contributions in the last year drawn as a mountain range. The highest peak is the week of ${date(summit.start)} with ${summit.count}.">
<style>
text{font-family:'Segoe UI',-apple-system,BlinkMacSystemFont,Ubuntu,Helvetica,Arial,sans-serif;fill:${t.text}}
.month{font-size:17px;fill:#C9DCFF;text-anchor:middle}
.flag{animation:flutter 2.4s ease-in-out infinite;transform-origin:0 0}
.cloud{animation:drift 46s ease-in-out infinite alternate}
.star{animation:twinkle 3.6s ease-in-out infinite}
.pennant{animation:wave 1.8s ease-in-out infinite;transform-origin:0 0}
@keyframes flutter{50%{transform:skewX(14deg) scaleY(.88)}}
@keyframes wave{50%{transform:skewY(9deg) scaleX(.86)}}
@keyframes drift{to{transform:translateX(150px)}}
@keyframes twinkle{50%{opacity:.25}}
@media(prefers-reduced-motion:reduce){*{animation:none!important}}
</style>
<defs><linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">${t.sky.map((c, i) => `<stop offset="${[0, 0.5, 0.85][i]}" stop-color="${c}"/>`).join('')}</linearGradient>
<radialGradient id="glow"><stop offset="0" stop-color="${t.orb}" stop-opacity=".5"/><stop offset="1" stop-color="${t.orb}" stop-opacity="0"/></radialGradient>
<clipPath id="card"><rect width="${W}" height="${H}" rx="18"/></clipPath></defs>
<g clip-path="url(#card)">
<rect width="${W}" height="${H}" fill="url(#sky)"/>
${night ? Array.from({ length: 60 }, (_, i) => `<circle class="star" style="animation-delay:-${n(noise(i + 3) * 3.6)}s" cx="${n(noise(i + 100) * W)}" cy="${n(noise(i + 200) * 210)}" r="${n(0.8 + noise(i + 300) * 1.3)}" fill="#fff"/>`).join('') : ''}
<circle cx="${orbX}" cy="150" r="130" fill="url(#glow)"/>${night ? `<path fill="${t.orb}" d="M${orbX + 14},110A42,42 0 1 0 ${orbX + 40},164A36,36 0 1 1 ${orbX + 14},110Z"/>` : `<circle cx="${orbX}" cy="150" r="42" fill="${t.orb}"/>`}
<path fill="${t.far}" d="${farRange}"/>
<g class="cloud" fill="${t.cloud}" opacity="${night ? 0.28 : 0.85}"><path d="M330,206a20,20 0 0 1 34,-12a27,27 0 0 1 50,5a17,17 0 0 1 22,7Z"/><path d="M430,128a15,15 0 0 1 26,-9a21,21 0 0 1 39,4a13,13 0 0 1 17,5Z"/></g>
${[...peaks].filter(peak => peak.h).sort((a, b) => b.h - a.h).map(mountain).join('\n')}
<g transform="translate(${n(summit.x)} ${n(sy)})"><path d="M0,2V-30" stroke="${t.text}" stroke-width="2.4"/><path class="pennant" fill="#E5484D" d="M1,-30L24,-23L1,-15Z"/></g>
<text x="${n(lx)}" y="${n(sy - 12)}" text-anchor="${anchor}" font-size="23" font-weight="700">Summit: ${summit.count} contributions</text>
<text x="${n(lx)}" y="${n(sy + 14)}" text-anchor="${anchor}" font-size="19">week of ${date(summit.start)}</text>
<path fill="${t.hills[0]}" d="M0,362Q130,322 290,352T620,350T930,356T1200,340V${H}H0Z"/>
<path fill="${t.hills[1]}" d="M0,398Q170,366 370,392T760,388T1200,392V${H}H0Z"/>
${flags(stupaX, 286, 40, 392, 26, 13)}${flags(stupaX, 286, 470, 396, 26, 14)}
${stupa(stupaX, 385, 0.95)}
${pagoda(560, 394, 0.86)}${pagoda(642, 393, 0.6)}
${months}
</g>
<text x="36" y="50" font-size="30" font-weight="800">My year in code</text>
<text x="36" y="80" font-size="20">${total.toLocaleString('en')} contributions</text>
</svg>
`
}

const weeks = await loadWeeks()
mkdirSync('art', { recursive: true })
for (const [name, theme] of Object.entries(THEMES)) writeFileSync(`art/himalaya-${name}.svg`, draw(weeks, theme, name === 'night'))
