import { readFileSync, writeFileSync } from "node:fs";

export interface AssembleAclOptions {
  globalPath: string;
  localPath: string;
  outputPath: string;
}

function normalizeSection(content: string): string {
  return content.trim().replace(/\r\n/g, "\n");
}

export function renderAssembledAcl(globalContent: string, localContent: string): string {
  const sections = [
    "# GENERATED FILE. Do not edit directly.",
    "# Source: architecture.global.acl + architecture.local.acl",
    "",
    normalizeSection(globalContent),
    "",
    normalizeSection(localContent),
    ""
  ];

  return sections.join("\n");
}

export function assembleAclFiles(options: AssembleAclOptions): string {
  const globalContent = readFileSync(options.globalPath, "utf8");
  const localContent = readFileSync(options.localPath, "utf8");
  const output = renderAssembledAcl(globalContent, localContent);
  writeFileSync(options.outputPath, output, "utf8");
  return output;
}
