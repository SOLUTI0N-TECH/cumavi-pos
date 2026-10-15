import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    rules: {
      // Nothing in the superadmin renders HTML written by others.
      "react/no-danger": "error",
    },
  },
  globalIgnores([".next/**", "build/**", "next-env.d.ts"]),
]);

export default eslintConfig;
