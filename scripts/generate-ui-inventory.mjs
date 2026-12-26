import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import ts from 'typescript';

/**
 * Generate the UI component inventory (plan §6.1, Phase 2).
 *
 * Scans src/components/** (production files only) and writes
 * docs/ui-spec/04-component-catalogue.md with:
 * - file, exports, props type, importer count, owning feature(s),
 * - classification (shared >= 3 production importers, feature-local, private),
 * - has-spec (referenced by a doc under docs/ui-spec) and has-test columns.
 *
 * Usage:
 *   node scripts/generate-ui-inventory.mjs          write the catalogue
 *   node scripts/generate-ui-inventory.mjs --check  fail when the file is stale
 */

const root = process.cwd();
const componentsRoot = resolve(root, 'src/components');
const docsRoot = resolve(root, 'docs/ui-spec');
const outputPath = resolve(docsRoot, '04-component-catalogue.md');

const registry = JSON.parse(readFileSync(resolve(root, 'docs/features.json'), 'utf8'));

function rel(path) {
  return relative(root, path).split(sep).join('/');
}

function walk(directory, predicate, out = [], options = {}) {
  const { includeTests = false } = options;
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const absolute = join(directory, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === 'node_modules') continue;
      if (entry.name === '__tests__' && !includeTests) continue;
      walk(absolute, predicate, out, options);
    } else if (entry.isFile() && predicate(absolute)) {
      out.push(rel(absolute));
    }
  }
  return out;
}

function isSource(file) {
  return /\.(tsx?|jsx?)$/.test(file);
}

function isTest(file) {
  return /\.(test|spec)\.(tsx?|jsx?)$/.test(file);
}

const componentFiles = walk(componentsRoot, (file) => /\.(tsx?|jsx?)$/.test(file) && !isTest(file)).sort();
const allSrcFiles = walk(resolve(root, 'src'), isSource, [], { includeTests: true });
const testDir = resolve(root, 'tests');
for (const file of existsSync(testDir) ? walk(testDir, isSource, [], { includeTests: true }) : []) {
  allSrcFiles.push(file);
}
const docFiles = walk(docsRoot, (file) => file.endsWith('.md')).filter((file) => file !== rel(outputPath));

function resolveImport(fromFile, specifier) {
  if (!specifier.startsWith('.')) {
    if (specifier.startsWith('@/')) {
      specifier = `./${specifier.slice(2)}`;
    } else {
      return null;
    }
  }
  const base = resolve(root, dirname(fromFile), specifier);
  const candidates = [
    base,
    `${base}.ts`,
    `${base}.tsx`,
    `${base}.js`,
    `${base}.jsx`,
    join(base, 'index.ts'),
    join(base, 'index.tsx'),
  ];
  for (const candidate of candidates) {
    if (existsSync(candidate) && statSync(candidate).isFile()) return rel(candidate);
  }
  return null;
}

/** Map target file -> Set of importer files (production only, and tests separately). */
const productionImporters = new Map();
const testImporters = new Map();

for (const file of allSrcFiles) {
  const content = readFileSync(resolve(root, file), 'utf8');
  const specifierPattern = /(?:from\s+|import\s*\(\s*|import\s+)['"]([^'"]+)['"]/g;
  let match;
  const testFile = isTest(file);
  while ((match = specifierPattern.exec(content)) !== null) {
    const target = resolveImport(file, match[1]);
    if (!target) continue;
    const map = testFile ? testImporters : productionImporters;
    if (!map.has(target)) map.set(target, new Set());
    map.get(target).add(file);
  }
}

function parseFile(filePath) {
  const absolute = resolve(root, filePath);
  const content = readFileSync(absolute, 'utf8');
  const kind = filePath.endsWith('.tsx') ? ts.ScriptKind.TSX : ts.ScriptKind.TS;
  const source = ts.createSourceFile(filePath, content, ts.ScriptTarget.Latest, true, kind);

  const exports = [];
  const propsByExport = new Map();

  const hasExport = (node) =>
    node.modifiers?.some((modifier) => modifier.kind === ts.SyntaxKind.ExportKeyword) ?? false;

  const typeText = (typeNode) => {
    if (!typeNode) return null;
    const text = typeNode.getText(source).replace(/\s+/g, ' ').trim();
    return text.length > 80 ? `${text.slice(0, 77)}...` : text;
  };

  const parameterProps = (fn) => {
    const first = fn.parameters[0];
    if (!first) return null;
    if (first.type) return typeText(first.type);
    if (ts.isObjectBindingPattern(first.name)) return 'inline';
    return null;
  };

  for (const statement of source.statements) {
    if (ts.isFunctionDeclaration(statement) && statement.name) {
      if (hasExport(statement)) {
        exports.push(statement.name.text);
        propsByExport.set(statement.name.text, parameterProps(statement));
      }
    } else if (ts.isVariableStatement(statement) && hasExport(statement)) {
      for (const declaration of statement.declarationList.declarations) {
        if (!ts.isIdentifier(declaration.name)) continue;
        const name = declaration.name.text;
        exports.push(name);
        let props = null;
        if (declaration.type) {
          const match = /<(.+)>$/.exec(declaration.type.getText(source).replace(/\s+/g, ' ').trim());
          if (match && /(?:FC|FunctionComponent|ForwardRefExoticComponent)\b/.test(declaration.type.getText(source))) {
            props = match[1].trim();
          }
        }
        if (!props && declaration.initializer) {
          if ((ts.isArrowFunction(declaration.initializer) || ts.isFunctionExpression(declaration.initializer))) {
            props = parameterProps(declaration.initializer);
          } else if (ts.isCallExpression(declaration.initializer)) {
            const text = declaration.initializer.getText(source);
            const match = /\b(?:memo|forwardRef)\s*<([^>]+)>/.exec(text);
            if (match) props = match[1].trim();
          }
        }
        propsByExport.set(name, props);
      }
    } else if (ts.isExportDeclaration(statement) && statement.exportClause && ts.isNamedExports(statement.exportClause)) {
      for (const element of statement.exportClause.elements) exports.push(element.name.text);
    } else if (ts.isExportAssignment(statement) && !statement.isExportEquals) {
      exports.push('default');
    }
  }

  return { exports, propsByExport };
}

function owningFeatures(filePath) {
  return registry.features
    .filter((feature) => Array.isArray(feature.entryPoints) && feature.entryPoints.includes(filePath))
    .map((feature) => feature.id);
}

const docContents = docFiles.map((file) => readFileSync(resolve(root, file), 'utf8'));

function hasSpec(filePath) {
  const baseName = filePath.split('/').pop().replace(/\.(tsx?|jsx?)$/, '');
  return docContents.some((content) => content.includes(filePath) || content.includes(baseName));
}

function escapeCell(value) {
  return value.replace(/\|/g, '\\|');
}

const rows = [];
const counts = { shared: 0, featureLocal: 0, private: 0 };

for (const filePath of componentFiles) {
  const { exports, propsByExport } = parseFile(filePath);
  const importerCount = productionImporters.get(filePath)?.size ?? 0;
  const hasTest = (testImporters.get(filePath)?.size ?? 0) > 0;
  const features = owningFeatures(filePath);

  let classification;
  if (importerCount >= 3) classification = 'shared';
  else if (importerCount === 0) classification = 'private';
  else classification = 'feature-local';
  if (classification === 'shared') counts.shared += 1;
  if (classification === 'feature-local') counts.featureLocal += 1;
  if (classification === 'private') counts.private += 1;

  const exportText = exports.length > 0 ? exports.join(', ') : '—';
  const propsValues = [...propsByExport.values()].filter(Boolean);
  const propsText = propsValues.length > 0 ? [...new Set(propsValues)].join('; ') : '—';

  rows.push([
    `\`${filePath}\``,
    escapeCell(exportText),
    escapeCell(propsText),
    String(importerCount),
    features.length > 0 ? features.join(', ') : '—',
    classification,
    hasSpec(filePath) ? 'yes' : 'no',
    hasTest ? 'yes' : 'no',
  ]);
}

const total = rows.length;

/** Plan §6.5: document what App.tsx owns (overlays, cards, effects) without refactoring it. */
function appOwnershipSection() {
  const appPath = resolve(root, 'src/App.tsx');
  if (!existsSync(appPath)) return ['## App.tsx ownership (plan §6.5)', '', '`src/App.tsx` is not present.', ''];
  const content = readFileSync(appPath, 'utf8');
  const source = ts.createSourceFile('src/App.tsx', content, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);

  const lineOf = (node) => source.getLineAndCharacterOfPosition(node.getStart(source)).line + 1;
  const importedComponents = new Map();
  for (const statement of source.statements) {
    if (!ts.isImportDeclaration(statement) || !ts.isStringLiteral(statement.moduleSpecifier)) continue;
    const specifier = statement.moduleSpecifier.text;
    if (!specifier.startsWith('.')) continue;
    const target = resolveImport('src/App.tsx', specifier);
    if (!target || !target.startsWith('src/components/')) continue;
    const clause = statement.importClause;
    if (!clause) continue;
    if (clause.name) importedComponents.set(clause.name.text, target);
    if (clause.namedBindings && ts.isNamedImports(clause.namedBindings)) {
      for (const element of clause.namedBindings.elements) {
        importedComponents.set(element.name.text, target);
      }
    }
  }

  const jsxUses = new Map();
  const visitJsx = (node) => {
    if (ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node)) {
      const tag = node.tagName;
      if (ts.isIdentifier(tag) && importedComponents.has(tag.text)) {
        jsxUses.set(tag.text, (jsxUses.get(tag.text) ?? 0) + 1);
      }
    }
    ts.forEachChild(node, visitJsx);
  };
  visitJsx(source);

  const categoryFor = (symbol, file) => {
    if (/(Modal|Overlay)$/.test(symbol) || symbol === 'NotificationsPanel' || symbol === 'AccountSettingsPage') return 'overlay';
    if (file.startsWith('src/components/cards/')) return 'card';
    if (['LeftPanel', 'RightPanel', 'CenterPanel'].includes(symbol)) return 'panel';
    if (file.startsWith('src/components/panels/')) return 'panel primitive';
    if (['Header', 'Footer', 'AuthPage', 'AccountDeletedPage'].includes(symbol)) return 'shell';
    if (symbol === 'InterviewPausedNotice' || symbol === 'ActivityExitDialog') return 'activity';
    if (file.startsWith('src/components/reports/')) return 'report';
    return 'other';
  };

  const categoryOrder = ['overlay', 'card', 'panel', 'panel primitive', 'activity', 'report', 'shell', 'other'];
  const owned = [...jsxUses.keys()]
    .map((symbol) => ({
      symbol,
      file: importedComponents.get(symbol),
      category: categoryFor(symbol, importedComponents.get(symbol)),
      uses: jsxUses.get(symbol),
    }))
    .sort((a, b) => categoryOrder.indexOf(a.category) - categoryOrder.indexOf(b.category) || a.symbol.localeCompare(b.symbol));

  const hookCalls = { useEffect: [], useState: 0, useRef: 0, useCallback: 0, useMemo: 0 };
  const enclosingFunction = (node) => {
    let current = node.parent;
    while (current) {
      if (ts.isFunctionDeclaration(current) && current.name) return current.name.text;
      current = current.parent;
    }
    return 'module';
  };
  const collapse = (text) => text.replace(/\s+/g, ' ').trim();
  const visitHooks = (node) => {
    if (ts.isCallExpression(node) && ts.isIdentifier(node.expression)) {
      const name = node.expression.text;
      if (name === 'useEffect') {
        const deps = node.arguments[1] ? collapse(node.arguments[1].getText(source)) : 'none';
        hookCalls.useEffect.push({ line: lineOf(node), owner: enclosingFunction(node), deps });
      } else if (name in hookCalls) {
        hookCalls[name] += 1;
      }
    }
    ts.forEachChild(node, visitHooks);
  };
  visitHooks(source);

  const lines = [
    '## App.tsx ownership (plan §6.5)',
    '',
    'Generated from `src/App.tsx` by this script. The UI plan does not refactor `App.tsx`; extraction is out of scope. Before any extraction, add a characterization test (existing: `src/__tests__/App.cardCharacterization.test.tsx` covers the card stage only).',
    '',
    '### Rendered UI owned by App.tsx',
    '',
    '| Category | Component | Imported from | JSX uses |',
    '| --- | --- | --- | --- |',
    ...(owned.length > 0
      ? owned.map((item) => `| ${item.category} | ${item.symbol} | \`${item.file}\` | ${item.uses} |`)
      : ['| — | — | — | — |']),
    '',
    '### Effects owned by App.tsx',
    '',
    `Total \`useEffect\` calls: ${hookCalls.useEffect.length}. Other hooks: useState ${hookCalls.useState}, useRef ${hookCalls.useRef}, useCallback ${hookCalls.useCallback}, useMemo ${hookCalls.useMemo}.`,
    '',
    '| Line | Enclosing component | Dependencies |',
    '| --- | --- | --- |',
    ...hookCalls.useEffect
      .sort((a, b) => a.line - b.line)
      .map((effect) => `| ${effect.line} | ${effect.owner} | \`${effect.deps.replace(/\|/g, '\\|')}\` |`),
    '',
  ];
  return lines;
}

const catalogue = [
  '---',
  'id: UI-CATALOGUE-01',
  'title: Component catalogue',
  'status: Draft',
  'owner: Product owner',
  'reviewed: 2026-12-25',
  'features: []',
  'adrs: []',
  'sources:',
  '  - src/components/**',
  '  - src/App.tsx',
  '  - docs/features.json',
  '  - scripts/generate-ui-inventory.mjs',
  'scenarios: []',
  'snapshots: []',
  'supersedes: []',
  'open_questions: []',
  '---',
  '',
  '# Component catalogue',
  '',
  'Generated from `src/components/**` and `docs/features.json` by `scripts/generate-ui-inventory.mjs`. Do not edit this file by hand; run `npm run ui:inventory`.',
  '',
  '**Reuse before create:** check this table before adding a component.',
  '',
  '## Classification rules (plan §6.1)',
  '',
  '- `shared`: imported by 3 or more production files outside its own file.',
  '- `feature-local`: imported by 1 or 2 production files.',
  '- `private`: not imported by any production file (it may still be used through a feature entry point or a test).',
  '- `owning feature`: features in `docs/features.json` that list the file as an entry point.',
  '- `has-spec`: the file path or base name appears in a doc under `docs/ui-spec/`.',
  '- `has-test`: a test file imports the file.',
  '',
  `Totals: ${total} files — ${counts.shared} shared, ${counts.featureLocal} feature-local, ${counts.private} private.`,
  '',
  '| File | Exports | Props type | Importers | Owning feature | Classification | Has spec | Has test |',
  '| --- | --- | --- | --- | --- | --- | --- | --- |',
  ...rows.map((row) => `| ${row.join(' | ')} |`),
  '',
  ...appOwnershipSection(),
].join('\n');

const check = process.argv.includes('--check');
const current = existsSync(outputPath) ? readFileSync(outputPath, 'utf8') : '';

if (check) {
  if (current !== catalogue) {
    console.error('Component catalogue is stale. Run: npm run ui:inventory');
    process.exit(1);
  }
  console.log('Component catalogue is up to date.');
} else if (current !== catalogue) {
  mkdirSync(dirname(outputPath), { recursive: true });
  writeFileSync(outputPath, catalogue, 'utf8');
  console.log(`wrote ${rel(outputPath)} (${total} files)`);
} else {
  console.log('Component catalogue is already up to date.');
}
