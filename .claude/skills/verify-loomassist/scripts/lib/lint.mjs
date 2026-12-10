import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { ACTIONS, EXPECTS, LOCATOR_KEYS, expandPlan, parseKey, parseVariant } from './driver.mjs';

export const ITEM_ID = /^(SH|SE|SR|ON|SI|CA|MO|HO|TA|FO|CO|JO|IN|X)\d+$/;
export const FEATURE_H2 = ['Sub-features', 'How to get to it (user POV)', 'Driving it with verify-loomassist', 'Gotchas'];
const VARS = new Set(['TODAY', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN']);
const STEP_KEYS = new Set([...ACTIONS, 'expect', 'target', 'into', 'clear', 'repeat', 'to', 'offset', 'steps', 'hold', 'dx', 'dy', 'through',
  'json', 'body', 'status', 'fail', 'delay', 'method', 'timeout', 'settle', 'after', 'only', 'ids', 'label', 'stop',
  'equals', 'notEquals', 'matches', 'contains', 'notContains', 'count', 'min', 'max', 'expr', 'url', 'prop', 'all', 'minWidth', 'maxWidth', 'minHeight', 'maxHeight',
  'allowEllipsis', 'boundary']);
const LOCATOR_EXTRA = new Set(['name', 'level', 'within', 'nth']);

function checkLocator(loc, where, problems) {
  if (!loc || typeof loc !== 'object') { problems.push(`${where}: locator must be an object`); return; }
  const keys = LOCATOR_KEYS.filter((k) => k in loc);
  if (keys.length !== 1) problems.push(`${where}: locator needs exactly one of ${LOCATOR_KEYS.join(', ')}`);
  for (const k of Object.keys(loc)) if (!LOCATOR_KEYS.includes(k) && !LOCATOR_EXTRA.has(k)) problems.push(`${where}: unknown locator key "${k}"`);
  if (loc.within) checkLocator(loc.within, `${where} within`, problems);
}

function checkVars(value, where, problems) {
  const text = JSON.stringify(value);
  for (const m of text.matchAll(/\{\{(\w+)\}\}/g)) if (!VARS.has(m[1])) problems.push(`${where}: unknown variable {{${m[1]}}}`);
}

export function lintPlan(name, plan) {
  const problems = [];
  const ids = new Map();
  const cases = new Set();
  if (!Array.isArray(plan.cases)) return { problems: [`${name}: no cases array`], ids, cases };
  for (const [set, list] of Object.entries(plan.variants ?? {})) {
    for (const v of list) { try { parseVariant(v); } catch (e) { problems.push(`${name} variants.${set}: ${e.message}`); } }
  }
  for (const c of plan.cases) {
    const where = `${name}/${c.name ?? '?'}`;
    if (!c.name || !/^[a-z0-9-]+$/.test(c.name)) problems.push(`${where}: case name must be lowercase words joined by "-"`);
    if (cases.has(c.name)) problems.push(`${where}: duplicate case name`);
    cases.add(c.name);
    if (typeof c.variants === 'string' && !(plan.variants ?? {})[c.variants]) problems.push(`${where}: unknown variant set "${c.variants}"`);
    if (Array.isArray(c.variants)) for (const v of c.variants) { try { parseVariant(v); } catch (e) { problems.push(`${where}: ${e.message}`); } }
    for (const i of c.items ?? []) if (!ITEM_ID.test(i)) problems.push(`${where}: "${i}" is not a punch-list id`);
    let opened = null;
    (c.steps ?? []).forEach((s, n) => {
      const at = `${where} step ${n}`;
      if (s.expect === 'visible' && ['dialog', 'alertdialog'].includes(s.target?.role)) opened = n;
      else if ('screenshot' in s) opened = null;
      else if (s.press === 'Escape' && opened !== null) {
        problems.push(`${at}: Escape closes the ${c.steps[opened].target.role} shown at step ${opened} before a screenshot step photographs it`);
        opened = null;
      }
      const actions = ACTIONS.filter((a) => a in s);
      if (s.expect) {
        if (!EXPECTS.includes(s.expect)) problems.push(`${at}: unknown expect "${s.expect}"`);
        if (actions.length) problems.push(`${at}: a step is an action or an expect, not both`);
        if (s.target) checkLocator(s.target, at, problems);
        else if (!['url', 'js', 'request'].includes(s.expect)) problems.push(`${at}: expect ${s.expect} needs a target`);
        if (!s.label) problems.push(`${at}: expect needs a label`);
        if (s.expect !== 'notClipped') for (const k of ['allowEllipsis', 'boundary']) if (k in s) problems.push(`${at}: "${k}" belongs to expect notClipped`);
        if ('allowEllipsis' in s && typeof s.allowEllipsis !== 'boolean') problems.push(`${at}: allowEllipsis must be true or false`);
        if ('boundary' in s && (typeof s.boundary !== 'string' || !s.boundary)) problems.push(`${at}: boundary must be a CSS selector`);
        for (const id of s.ids ?? []) {
          if (!ITEM_ID.test(id)) problems.push(`${at}: "${id}" is not a punch-list id`);
          else ids.set(id, [...(ids.get(id) ?? []), `${name}/${c.name}`]);
        }
      } else if (actions.length !== 1) problems.push(`${at}: needs exactly one action of ${ACTIONS.join(', ')}`);
      for (const k of Object.keys(s)) if (!STEP_KEYS.has(k)) problems.push(`${at}: unknown key "${k}"`);
      for (const k of ['click', 'dblclick', 'rightclick', 'hover', 'drag', 'into']) if (s[k] && typeof s[k] === 'object') checkLocator(s[k], `${at} ${k}`, problems);
      if (s.to && LOCATOR_KEYS.some((k) => k in s.to)) checkLocator(s.to, `${at} to`, problems);
      if (s.press) { try { parseKey(s.press); } catch (e) { problems.push(`${at}: ${e.message}`); } }
    });
    checkVars(c, where, problems);
  }
  try { expandPlan(plan); } catch (e) { problems.push(`${name}: ${e.message}`); }
  return { problems, ids, cases };
}

function sections(md) {
  return [...md.matchAll(/^## (.+)$/gm)].map((m) => m[1].trim());
}

export function lintFeatures(featuresDir, planIds, planCases) {
  const problems = [];
  const featureIds = new Map();
  if (!existsSync(featuresDir)) return { problems: [`missing ${featuresDir}`], featureIds };
  const files = readdirSync(featuresDir).filter((f) => f.endsWith('.md') && f !== 'README.md');
  const read = (p) => readFileSync(p, 'utf8').replace(/\r\n/g, '\n');
  const readme = existsSync(path.join(featuresDir, 'README.md')) ? read(path.join(featuresDir, 'README.md')) : '';
  if (!readme) problems.push('features/README.md is missing');
  for (const f of files) {
    const md = read(path.join(featuresDir, f));
    if (!/^# .+\n\n[^#\n].+/.test(md)) problems.push(`features/${f}: must open with an H1 and one paragraph`);
    const h2 = sections(md);
    if (JSON.stringify(h2) !== JSON.stringify(FEATURE_H2)) problems.push(`features/${f}: H2s must be exactly ${FEATURE_H2.join(' | ')}, got ${h2.join(' | ')}`);
    if (!readme.includes(`(./${f})`)) problems.push(`features/README.md does not link ./${f}`);
    for (const m of md.matchAll(/`((?:SH|SE|SR|ON|SI|CA|MO|HO|TA|FO|CO|JO|IN|X)\d+)`/g)) {
      featureIds.set(m[1], [...(featureIds.get(m[1]) ?? []), f]);
    }
    for (const m of md.matchAll(/case `([a-z0-9-]+)`/g)) {
      if (!planCases.has(m[1])) problems.push(`features/${f}: names case \`${m[1]}\`, which no plan has`);
    }
  }
  for (const id of planIds.keys()) if (!featureIds.has(id)) problems.push(`${id} is checked in ${planIds.get(id)[0]} but no feature file lists it`);
  for (const id of featureIds.keys()) if (!planIds.has(id)) problems.push(`${id} is listed in features/${featureIds.get(id)[0]} but no plan check carries it`);
  return { problems, featureIds };
}

export function lintSkill(skillDir) {
  const planDir = path.join(skillDir, 'plans');
  const problems = [];
  const planIds = new Map();
  const planCases = new Set();
  let caseCount = 0, variantRuns = 0;
  for (const f of readdirSync(planDir).filter((x) => x.endsWith('.json')).sort()) {
    let plan;
    try { plan = JSON.parse(readFileSync(path.join(planDir, f), 'utf8')); } catch (e) { problems.push(`plans/${f}: ${e.message}`); continue; }
    const r = lintPlan(`plans/${f}`, plan);
    problems.push(...r.problems);
    for (const [id, where] of r.ids) planIds.set(id, [...(planIds.get(id) ?? []), ...where]);
    for (const c of r.cases) { if (planCases.has(c)) problems.push(`case name "${c}" is used in two plans`); planCases.add(c); }
    caseCount += plan.cases?.length ?? 0;
    try { variantRuns += expandPlan(plan).length; } catch {}
  }
  const f = lintFeatures(path.join(skillDir, 'features'), planIds, planCases);
  problems.push(...f.problems);
  return { problems, planIds, summary: `${caseCount} cases, ${variantRuns} case runs across variants, ${planIds.size} punch-list ids checked` };
}
