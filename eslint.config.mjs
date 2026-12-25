import { createConfigForNuxt } from '@nuxt/eslint-config/flat'

export default createConfigForNuxt({
  features: { stylistic: { braceStyle: 'stroustrup' } },
  dirs: { src: ['apps/mobile/app', 'packages/ui/app'] },
}).append(
  { ignores: ['**/android/**', '**/ios/**', '**/dist/**'] },
  { rules: { 'vue/max-attributes-per-line': 'off', 'vue/singleline-html-element-content-newline': 'off', 'vue/multi-word-component-names': 'off', '@stylistic/max-statements-per-line': ['error', { max: 2 }], '@stylistic/quotes': ['error', 'single', { avoidEscape: false, allowTemplateLiterals: 'always' }] } },
)
