// Копирует браузерную сборку supabase-js из node_modules в web/vendor.
// Запускается на Vercel перед публикацией (npm run build).
import { copyFileSync, mkdirSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";

const require = createRequire(import.meta.url);
const pkgDir = dirname(require.resolve("@supabase/supabase-js/package.json"));
mkdirSync("web/vendor", { recursive: true });
copyFileSync(join(pkgDir, "dist/umd/supabase.js"), "web/vendor/supabase.js");
console.log("web/vendor/supabase.js готов");
