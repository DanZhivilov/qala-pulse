import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";

// Clean clones build against local bindings, without a real Site identity.
// An owner's private hosting configuration takes precedence when present.
export function hostingConfigPath(root = process.cwd()) {
  const privateConfig = resolve(root, ".openai", "hosting.json");
  return existsSync(privateConfig)
    ? privateConfig
    : resolve(root, "config", "hosting.example.json");
}

export function readHostingConfig(root = process.cwd()) {
  return JSON.parse(readFileSync(hostingConfigPath(root), "utf8"));
}
