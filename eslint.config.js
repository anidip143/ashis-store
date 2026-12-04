import globals from "globals";
import react from "eslint-plugin-react";
export default [
  {
    files: ["**/*.{js,jsx}"],
    plugins: { react },
    languageOptions: {
      ecmaVersion: "latest",
      sourceType: "module",
      parserOptions: { ecmaFeatures: { jsx: true } },
      globals: { ...globals.browser, ...globals.node },
    },
    rules: {
      "no-undef": "error",
      "no-unused-vars": ["error", { argsIgnorePattern: "^(next|_)" }],
      "react/jsx-uses-vars": "error",
      "no-unreachable": "error",
    },
  },
];
