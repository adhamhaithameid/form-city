/** Architecture tests. Each rule is a line of CLAUDE.md or an ADR. Run: pnpm check:arch */
module.exports = {
  forbidden: [
    { name: 'no-cycles', comment: 'A cycle makes two files one file.', severity: 'error', from: {}, to: { circular: true } },
    { name: 'core-is-the-base', comment: 'packages/core has no dependency at all.', severity: 'error', from: { path: '^packages/core/src', pathNot: '\\.test\\.ts$' }, to: { pathNot: '^packages/core/src' } },
    { name: 'city-uses-core-only', comment: 'City generation is pure: core, and nothing else.', severity: 'error', from: { path: '^packages/city/src', pathNot: '\\.test\\.ts$' }, to: { pathNot: '^packages/(city|core)/src' } },
    { name: 'ai-uses-core-only', comment: 'Themes are pure: core, and the one file that talks to the service.', severity: 'error', from: { path: '^packages/ai/src', pathNot: '\\.test\\.ts$|/anthropic\\.ts$' }, to: { pathNot: '^packages/(ai|core)/src' } },
    { name: 'one-door-to-the-ai-service', comment: 'ADR-0011: the SDK is in one file, and only the consent dialog loads it.', severity: 'error', from: { path: '^(apps|packages)/', pathNot: '^packages/ai/(src/anthropic(\\.test)?\\.ts|eval/)|^apps/web/src/lib/themes/ThemesDialog\\.svelte$' }, to: { path: 'node_modules/@anthropic-ai|^packages/ai/src/anthropic\\.ts$' } },
    { name: 'landing-stands-alone', comment: 'ADR-0008: the home page and the app do not share 3D code.', severity: 'error', from: { path: '^apps/web/src/lib/landing' }, to: { path: '^apps/web/src/lib/(world|city|hud|explorer|studio|timeline)/' } },
    { name: 'app-does-not-use-landing', comment: 'ADR-0008: the home page and the app do not share 3D code.', severity: 'error', from: { path: '^apps/web/src/(lib|routes/(app|studio))/', pathNot: '^apps/web/src/lib/landing' }, to: { path: '^apps/web/src/lib/landing' } },
    { name: 'library-below-city', comment: 'The 3D library knows nothing about surveys or screens.', severity: 'error', from: { path: '^apps/web/src/lib/world' }, to: { path: '^apps/web/src/lib/(city|hud|explorer|studio|timeline|ui)/' } },
    { name: 'studio-is-a-leaf', comment: 'The studio is a tool. The product must not need it.', severity: 'error', from: { path: '^apps/web/src/', pathNot: '^apps/web/src/(lib|routes)/studio/' }, to: { path: '^apps/web/src/lib/studio' } },
    { name: 'lib-does-not-use-routes', severity: 'error', from: { path: '^apps/web/src/lib' }, to: { path: '^apps/web/src/routes' } },
    { name: 'xlsx-in-the-worker-only', comment: 'ADR-0002: SheetJS runs in the import Worker, so the page never loads it.', severity: 'error', from: { path: '^(apps|packages)/', pathNot: '^apps/web/src/lib/wizard/(xlsx|pipeline\\.worker|wizard\\.test)\\.ts$' }, to: { path: 'node_modules/xlsx|^apps/web/src/lib/wizard/(xlsx|pipeline\\.worker)\\.ts$', dependencyTypesNot: ['type-only'] } },
    { name: 'no-test-code-in-the-app', severity: 'error', from: { path: '/src/', pathNot: '\\.test\\.ts$' }, to: { path: '\\.test\\.ts$|^fixtures/.*\\.ts$' } },
    { name: 'no-dev-dependencies-in-the-app', severity: 'error', from: { path: '^(packages|apps/web)/.*src/', pathNot: '\\.test\\.ts$|\\.svelte$' }, to: { dependencyTypes: ['npm-dev'], dependencyTypesNot: ['type-only'], pathNot: 'node_modules/(svelte|@sveltejs)/' } },
    { name: 'every-import-resolves', severity: 'error', from: {}, to: { couldNotResolve: true, pathNot: '^\\$(app|env)|^#lib|\\?(worker|raw|url)$' } }
  ],
  options: { doNotFollow: { path: 'node_modules' }, exclude: { path: '\\.svelte-kit|/build/' }, tsPreCompilationDeps: true, tsConfig: { fileName: 'tsconfig.base.json' }, enhancedResolveOptions: { exportsFields: ['exports'], conditionNames: ['svelte', 'import', 'types', 'default'] } }
};
