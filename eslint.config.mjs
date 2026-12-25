import { createConfigForNuxt } from '@nuxt/eslint-config/flat'

export default createConfigForNuxt({
  features: { stylistic: { braceStyle: 'stroustrup' } },
  dirs: { src: ['apps/mobile/app', 'apps/web/app', 'apps/site/app', 'packages/ui/app'] },
}).append(
  { ignores: ['**/android/**', '**/ios/**', '**/dist/**'] },
  // Le risposte HTTP nei test si controllano a runtime.
  { files: ['**/test/**', '**/e2e/**'], rules: { '@typescript-eslint/no-explicit-any': 'off' } },
  { rules: { 'vue/max-attributes-per-line': 'off', 'vue/singleline-html-element-content-newline': 'off', 'vue/multi-word-component-names': 'off', '@stylistic/max-statements-per-line': ['error', { max: 4 }], '@stylistic/quotes': ['error', 'single', { avoidEscape: false, allowTemplateLiterals: 'always' }] } },
)
