const $ = id => document.getElementById(id);
const LEVELS = ['Easy', 'Medium', 'Hard'];
const SOLVED_KEY = 'solved';
const { base, company: companyId } = document.body.dataset;
const companyUrl = c => `${base}${c.id}/`;

let problems = [];
let companies = [];
let current = null; // selected company, or null for all

function loadSolved() {
  try { return new Set(JSON.parse(localStorage.getItem(SOLVED_KEY)) || []); }
  catch { return new Set(); }
}
let solved = loadSolved();

function save(key, value) {
  try { localStorage.setItem(key, value); } catch { /* storage blocked: keep working in memory */ }
}

function el(tag, props = {}, ...children) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
}

const plural = (n, one, many) => `${n.toLocaleString()} ${n === 1 ? one : many}`;
const pool = () => (current ? current.problems.map(i => problems[i]) : problems);

function renderCompanies() {
  const query = $('company-search').value.trim().toLowerCase();
  const link = (name, href, count, active) => {
    const a = el('a', { href }, name, el('span', { textContent: count }));
    if (active) a.setAttribute('aria-current', 'page');
    return el('li', {}, a);
  };
  const items = companies
    .filter(c => c.name.toLowerCase().includes(query))
    .map(c => link(c.name, companyUrl(c), c.problems.length, c === current));
  if (!query) items.unshift(link('All companies', base, problems.length, !current));
  if (!items.length) items.push(el('li', { textContent: 'No company matches.' }));
  $('company-list').replaceChildren(...items);
}

function renderProgress() {
  const list = pool();
  const done = list.filter(p => solved.has(p.slug)).length;
  $('progress-text').textContent = `${done.toLocaleString()} of ${plural(list.length, 'problem', 'problems')} solved`;
  $('progress').max = list.length;
  $('progress').value = done;
}

function problemRow(p) {
  const row = el('li', { className: solved.has(p.slug) ? 'solved' : '' });
  const box = el('input', { type: 'checkbox', checked: solved.has(p.slug) });
  box.setAttribute('aria-label', `Solved: ${p.title}`);
  box.onchange = () => {
    solved = loadSolved(); // pick up changes from other tabs
    box.checked ? solved.add(p.slug) : solved.delete(p.slug);
    save(SOLVED_KEY, JSON.stringify([...solved]));
    row.classList.toggle('solved', box.checked);
    renderProgress();
  };

  const asked = el('button', {
    type: 'button', className: 'asked',
    textContent: plural(p.companies.length, 'company', 'companies'),
  });
  asked.setAttribute('aria-expanded', 'false');
  asked.onclick = () => {
    const open = row.querySelector('.askers');
    asked.setAttribute('aria-expanded', String(!open));
    if (open) return open.remove();
    const links = p.companies.flatMap((c, i) => [i ? ', ' : '', el('a', { href: companyUrl(c), textContent: c.name })]);
    row.append(el('div', { className: 'askers' }, ...links));
  };

  row.append(
    box,
    el('a', { href: `https://leetcode.com/problems/${p.slug}`, target: '_blank', rel: 'noopener', textContent: p.title }),
    el('span', { className: p.level, textContent: p.level }),
    asked,
  );
  return row;
}

function renderProblems() {
  const query = $('search').value.trim().toLowerCase();
  const level = $('level').value;
  const status = $('status').value;
  const byTitle = (a, b) => a.title.localeCompare(b.title);
  const sorts = {
    title: byTitle,
    asked: (a, b) => b.companies.length - a.companies.length || byTitle(a, b),
    level: (a, b) => LEVELS.indexOf(a.level) - LEVELS.indexOf(b.level) || byTitle(a, b),
  };
  const list = pool()
    .filter(p => p.title.toLowerCase().includes(query)
      && (!level || p.level === level)
      && (!status || solved.has(p.slug) === (status === 'solved')))
    .sort(sorts[$('sort').value]);

  $('count').textContent = list.length
    ? `Showing ${plural(list.length, 'problem', 'problems')}`
    : 'No problems match. Try a different search or filter.';
  $('problems').replaceChildren(...list.map(problemRow));
}

const isDark = () => (document.documentElement.dataset.theme
  || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light')) === 'dark';
const labelTheme = () => { $('theme').textContent = isDark() ? 'Light mode' : 'Dark mode'; };
$('theme').onclick = () => {
  const next = isDark() ? 'light' : 'dark';
  document.documentElement.dataset.theme = next;
  save('theme', next);
  labelTheme();
};
labelTheme();

async function start() {
  const response = await fetch(`${base}static/ui/questions.json`);
  if (!response.ok) throw new Error(`questions.json: HTTP ${response.status}`);
  const data = await response.json();

  problems = data.problems.map(([slug, title, level]) => ({ slug, title, level, companies: [] }));
  companies = data.companies;
  for (const c of companies) for (const i of c.problems) problems[i].companies.push(c);
  current = companies.find(c => String(c.id) === companyId) || null;

  $('company-select').append(
    new Option(`All companies (${problems.length})`, base),
    ...companies.map(c => new Option(`${c.name} (${c.problems.length})`, companyUrl(c))),
  );
  const here = current ? companyUrl(current) : base;
  $('company-select').value = here;
  $('company-select').onchange = e => { location.href = e.target.value; };
  addEventListener('pageshow', () => { $('company-select').value = here; }); // Back button restores the old choice

  $('company-search').oninput = renderCompanies;
  $('search').oninput = renderProblems;
  for (const id of ['level', 'status', 'sort']) $(id).onchange = renderProblems;
  addEventListener('storage', e => {
    if (e.key !== SOLVED_KEY) return;
    solved = loadSolved();
    renderProgress();
    renderProblems();
  });

  renderCompanies();
  // Scroll only the list, not the page, so the selected company is visible.
  const list = $('company-list');
  const selected = list.querySelector('[aria-current]');
  list.scrollTop += selected.getBoundingClientRect().top - list.getBoundingClientRect().top - list.clientHeight / 2;
  renderProgress();
  renderProblems();
}

start().catch(error => {
  console.error(error);
  $('count').textContent = 'Search and filters could not load. Reload the page to try again.';
});
