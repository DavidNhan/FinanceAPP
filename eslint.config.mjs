import tseslint from 'typescript-eslint'
import reactHooks from 'eslint-plugin-react-hooks'

export default tseslint.config(...tseslint.configs.recommended, {
  files: ['src/**/*.tsx'],
  ...reactHooks.configs.flat.recommended,
})
