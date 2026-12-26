import { mkdir, writeFile } from 'node:fs/promises';

const user = 'ridamranjan';
const api = 'https://api.github.com';
async function get(url) {
  const response = await fetch(url, {signal: AbortSignal.timeout(20000)});
  if (!response.ok) throw new Error(url + ' returned ' + response.status);
  return response;
}

// Only anonymous public data. Exclude forks from both repository and language totals.
const repos = [];
for (let page = 1; ; page++) {
  const batch = await (await get(api+'/users/'+user+'/repos?type=owner&per_page=100&page='+page)).json();
  repos.push(...batch.filter(r => !r.private && !r.fork));
  if (batch.length < 100) break;
}
const bytes = new Map();
for (const repo of repos) {
  const data = await (await get(api+'/repos/'+repo.full_name+'/languages')).json();
  for (const [name, size] of Object.entries(data)) bytes.set(name, (bytes.get(name)||0)+size);
}
const total = [...bytes.values()].reduce((a,b)=>a+b,0);
if (!total) throw new Error('Missing language data');
const languages = [...bytes].sort((a,b)=>b[1]-a[1]);
if (languages.length > 6) languages.splice(5, Infinity, ['Other',languages.slice(5).reduce((a,b)=>a+b[1],0)]);

let stats = [[repos.length,'Public repos'],[bytes.size,'Languages'],[repos.reduce((a,b)=>a+b.stargazers_count,0),'Stars']];
let arcade = 'GITHUB  /  CONTRIBUTION HISTORY';
let caption = 'Public repositories excluding forks';
try {
  const html = await (await get('https://github.com/users/'+user+'/contributions')).text();
  const days = [...html.matchAll(/>(No|[0-9,]+) contributions? on /g)].map(m=>Number(m[1].replaceAll(',',''))||0);
  if (days.length < 365 || days.length > 371) throw new Error('Calendar format changed');
  const levels = [...html.matchAll(/<td[^>]+data-date="([0-9-]+)"[^>]+data-level="([0-4])"/g)]
    .map(m=>[m[1],Number(m[2])]).sort();
  if (levels.length === days.length) {
    let streak = 0, best = 0;
    for (const [,level] of levels) {
      streak = level ? streak+1 : 0;
      best = Math.max(streak,best);
    }
    arcade = 'BEST STREAK  '+best+' DAYS     /     PEAK DAY  '+Math.max(...days)+' CONTRIBUTIONS';
  }
  stats = [[days.reduce((a,b)=>a+b,0),'Contributions'],[days.filter(Boolean).length,'Active days'],[repos.length,'Public repos']];
  caption = 'Activity from the past year · Public repos exclude forks';
} catch (error) { console.warn(error.message); }
const colors = ['#f7d96c','#b59aff','#5de2ce','#ff9777','#77baff','#c2cddb'];
const esc = s => String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
const label = (x,y,value,size=16,color='#f3f6ff',weight=500) =>
  `<text x="${x}" y="${y}" font-size="${size}" fill="${color}" font-weight="${weight}">${esc(value)}</text>`;
const muted = '#b9c9e2';
let svg = '<svg xmlns="http://www.w3.org/2000/svg" width="560" height="344" viewBox="0 0 560 344" font-family="Arial,sans-serif">';
svg += '<title>GitHub stats and most used languages by bytes</title><rect width="560" height="344" rx="20" fill="#10192f"/>';
svg += label(28,37,'GitHub stats',22,'#ffffff',700)+label(405,36,new Date().toISOString().slice(0,10),16,muted);
stats.forEach(([value,name],i)=>{
  const x = 28+i*174;
  svg += label(x,83,value,33,'#65ead4',700)+label(x,107,name,17);
});
svg += label(28,135,caption,15,muted)+'<path d="M28 155H532" stroke="#32435e"/>';
svg += label(28,192,'Most used languages',22,'#ffffff',700)+label(373,191,'by code bytes',16,muted);
let x=28;
languages.forEach(([name,size],i)=>{
  const pct = 100*size/total, w = 504*size/total;
  const col=28+(i%2)*262, row=257+Math.floor(i/2)*31;
  svg += `<rect x="${x}" y="209" width="${w}" height="12" fill="${colors[i]}"/><circle cx="${col+6}" cy="${row-6}" r="6" fill="${colors[i]}"/>`;
  svg += label(col+22,row,name,17)+label(col+151,row,pct<0.1?'<0.1%':pct.toFixed(1)+'%',17,muted);
  x+=w;
});
await mkdir('dist',{recursive:true});
await writeFile('dist/stats.svg',svg+'</svg>');
console.log(stats,languages);

const strip = `<svg xmlns="http://www.w3.org/2000/svg" width="760" height="50" viewBox="0 0 760 50">
<title>${arcade}</title>
<rect width="760" height="50" rx="12" fill="#10192f"/>
<path fill="#f7d96c" d="M20 21h8v8h-8zm14 0h8v8h-8zm14 0h8v8h-8z"/>
<text x="380" y="31" text-anchor="middle" font-family="monospace" font-weight="bold" font-size="17" fill="#e5edff">${arcade}</text>
<path fill="#65ead4" d="M704 21h8v8h-8zm14 0h8v8h-8zm14 0h8v8h-8z"/>
</svg>`;
await writeFile('dist/arcade.svg',strip);
