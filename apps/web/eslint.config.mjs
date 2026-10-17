import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

// Code of the public store: it shares an origin with the business panel, so it
// must stay free of panel code and of HTML written by businesses
// (docs/paneles/README.md §7, PAN-S1 and PAN-S5).
const storeFiles = ["src/app/(tienda)/**", "src/features/**", "src/shared/**"];

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    files: storeFiles,
    rules: {
      "react/no-danger": "error",
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              group: ["@/panel", "@/panel/*", "@/app/panel/*"],
              message: "Store pages must not import the business panel (PAN-S5).",
            },
            {
              group: [
                "@tanstack/*",
                "firebase",
                "firebase/*",
                "socket.io-client",
                "recharts",
                "jsbarcode",
                "qrcode-generator",
                "@cumavi-pos/api-client/server",
              ],
              message: "Panel-only library: keep it out of store pages (PAN-S5).",
            },
          ],
        },
      ],
    },
  },
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
  ]),
]);

export default eslintConfig;
