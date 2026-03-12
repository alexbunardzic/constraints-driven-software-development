import { readFileSync } from "node:fs";
import path from "node:path";
import fg from "fast-glob";
import { minimatch } from "minimatch";
import type { AclModel } from "../acl/types.js";
import type { CodeModel, ComponentInfo } from "./types.js";
import { analyzeSource } from "../analysis/ts-ast.js";

function layerForPath(file: string, acl: AclModel): string {
  const componentDecls = acl.statements.filter((s) => s.kind === "component");
  const normalized = file.replaceAll("\\", "/").toLowerCase();

  for (const decl of componentDecls) {
    const pattern = decl.pattern
      .replaceAll(".", "")
      .replaceAll("*", "**")
      .toLowerCase();
    if (normalized.includes(pattern) || minimatch(path.basename(normalized), decl.pattern.toLowerCase())) {
      return decl.layer;
    }
  }

  const segments = normalized.split("/");
  for (const seg of segments) {
    const layerDecl = acl.statements.find((s) => s.kind === "layer" && s.layer === seg);
    if (layerDecl && layerDecl.kind === "layer") return layerDecl.layer;
  }

  return "unassigned";
}

export async function buildCodeModel(projectRoot: string, acl: AclModel): Promise<CodeModel> {
  const files = await fg(["**/*.{ts,tsx,js,jsx,mjs,cjs}"], {
    cwd: projectRoot,
    ignore: ["**/node_modules/**", "**/dist/**", "**/coverage/**", "generated/**"]
  });

  const components: ComponentInfo[] = files.map((rel) => {
    const full = path.join(projectRoot, rel);
    const code = readFileSync(full, "utf8");
    const layer = layerForPath(rel, acl);
    const facts = analyzeSource(code, full);
    return {
      id: rel,
      path: rel,
      layer,
      code,
      imports: facts.imports,
      exports: facts.exports,
      publishesEvent: facts.publishesEvent,
      asyncEventDispatch: facts.asyncEventDispatch,
      mutatesState: facts.mutatesState,
      hasBlockingOps: facts.hasBlockingOps,
      usesNetwork: facts.usesNetwork,
      networkUsages: facts.networkUsages
    };
  });

  const layers = [...new Set(components.map((c) => c.layer))];
  return { components, layers };
}
