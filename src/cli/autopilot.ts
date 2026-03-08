#!/usr/bin/env node
import { Command } from "commander";
import path from "node:path";
import { writeFileSync } from "node:fs";
import { parseAclFile } from "../acl/parser.js";
import { compileConstraints, writeCompilerArtifacts } from "../compiler/constraint-compiler.js";
import { computeRadarReport, renderRadarConsole } from "../radar/engine.js";
import { runFullPipeline } from "./pipeline.js";
import { loadRuntimeMetrics } from "../runtime/metrics.js";

const program = new Command();

program.name("autopilot").description("Constraint-Driven Software Development CLI").version("0.1.0");

program
  .command("parse")
  .option("-a, --acl <path>", "ACL file", "architecture.acl")
  .option("-p, --project-root <path>", "Project root", ".")
  .action((options) => {
    const root = path.resolve(process.cwd(), options.projectRoot);
    const aclPath = path.resolve(root, options.acl);
    const parsed = parseAclFile(aclPath);
    console.log(JSON.stringify(parsed, null, 2));
    if (parsed.errors.length > 0) process.exitCode = 1;
  });

program
  .command("scan")
  .option("-a, --acl <path>", "ACL file", "architecture.acl")
  .option("-p, --project-root <path>", "Project root", ".")
  .action(async (options) => {
    const cwd = path.resolve(process.cwd(), options.projectRoot);
    const aclPath = path.resolve(cwd, options.acl);
    const parsed = parseAclFile(aclPath);
    if (parsed.errors.length > 0) {
      console.error(parsed.errors);
      process.exit(1);
    }

    const result = await compileConstraints(cwd, parsed.model, loadRuntimeMetrics(cwd));
    writeCompilerArtifacts(cwd, result);
    console.log(JSON.stringify(result.violations, null, 2));
    if (result.violations.length > 0) process.exitCode = 1;
  });

program
  .command("radar")
  .option("-a, --acl <path>", "ACL file", "architecture.acl")
  .option("-p, --project-root <path>", "Project root", ".")
  .action(async (options) => {
    const cwd = path.resolve(process.cwd(), options.projectRoot);
    const aclPath = path.resolve(cwd, options.acl);
    const parsed = parseAclFile(aclPath);
    if (parsed.errors.length > 0) {
      console.error(parsed.errors);
      process.exit(1);
    }

    const result = await compileConstraints(cwd, parsed.model, loadRuntimeMetrics(cwd));
    const report = computeRadarReport(result.violations);
    console.log(renderRadarConsole(report));
    writeFileSync(path.join(cwd, "reports", "radar.json"), JSON.stringify(report, null, 2), "utf8");
  });

program
  .command("generate-tests")
  .option("-a, --acl <path>", "ACL file", "architecture.acl")
  .option("-p, --project-root <path>", "Project root", ".")
  .action(async (options) => {
    const cwd = path.resolve(process.cwd(), options.projectRoot);
    const aclPath = path.resolve(cwd, options.acl);
    const parsed = parseAclFile(aclPath);
    if (parsed.errors.length > 0) {
      console.error(parsed.errors);
      process.exit(1);
    }

    const result = await compileConstraints(cwd, parsed.model, loadRuntimeMetrics(cwd));
    writeCompilerArtifacts(cwd, result);
    console.log(path.join(cwd, "generated", "architecture.tests.ts"));
  });

program
  .command("run")
  .option("-a, --acl <path>", "ACL file", "architecture.acl")
  .option("-p, --project-root <path>", "Project root", ".")
  .option("--dry-run", "Generate prompts only", true)
  .action(async (options) => {
    const cwd = path.resolve(process.cwd(), options.projectRoot);
    const aclPath = path.resolve(cwd, options.acl);
    const result = await runFullPipeline({
      projectRoot: cwd,
      aclPath,
      dryRun: Boolean(options.dryRun)
    });

    console.log(result.radarText);
    if (result.tasks.length > 0) {
      console.log("\nDrift detected. Generating repair tasks...");
      console.log(`${result.tasks.length} tasks created.`);
      console.log(`Prompts: ${result.promptFiles.join(", ")}`);
      process.exitCode = 1;
    } else {
      console.log("\nNo drift detected.");
    }
  });

program.parse();
