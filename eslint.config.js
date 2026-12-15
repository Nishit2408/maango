// https://docs.expo.dev/guides/using-eslint/
const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');

module.exports = defineConfig([
  expoConfig,
  {
    ignores: ['dist/*', 'supabase/functions/*'],
  },
  {
    rules: {
      // Screens load data from Supabase inside effects and set state when the
      // request finishes. That's the standard pattern, so this rule is off.
      'react-hooks/set-state-in-effect': 'off',
    },
  },
]);
