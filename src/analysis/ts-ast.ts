import ts from "typescript";

export interface AstFacts {
  imports: string[];
  exports: string[];
  publishesEvent: boolean;
  asyncEventDispatch: boolean;
  mutatesState: boolean;
  hasBlockingOps: boolean;
  usesNetwork: boolean;
  networkUsages: string[];
}

const EVENT_CALLS = new Set(["publish", "dispatchDomainEvent", "emit"]);
const MUTATION_CALL_RE = /^(set|mark|update|save|delete|insert|mutate)/i;
const BLOCKING_CALLS = new Set(["readFileSync", "execSync"]);
const NETWORK_MODULES = new Set([
  "axios",
  "node-fetch",
  "undici",
  "http",
  "https",
  "node:http",
  "node:https",
  "http2",
  "net",
  "tls"
]);
const NETWORK_GLOBALS = new Set(["fetch", "xmlhttprequest"]);
const NETWORK_OBJECTS = new Set(["http", "https"]);

function callName(expr: ts.LeftHandSideExpression): string | null {
  if (ts.isIdentifier(expr)) return expr.text;
  if (ts.isPropertyAccessExpression(expr)) return expr.name.text;
  return null;
}

function isAwaited(node: ts.CallExpression): boolean {
  return ts.isAwaitExpression(node.parent);
}

function hasExportModifier(node: ts.Node): boolean {
  return (ts.getCombinedModifierFlags(node as ts.Declaration) & ts.ModifierFlags.Export) !== 0;
}

function collectBindingNames(name: ts.BindingName): string[] {
  if (ts.isIdentifier(name)) return [name.text];
  const names: string[] = [];
  for (const el of name.elements) {
    if (ts.isOmittedExpression(el)) continue;
    names.push(...collectBindingNames(el.name));
  }
  return names;
}

function isModuleExportsExpression(expr: ts.Expression): boolean {
  return (
    ts.isPropertyAccessExpression(expr) &&
    ts.isIdentifier(expr.expression) &&
    expr.expression.text === "module" &&
    expr.name.text === "exports"
  );
}

function isExportsProperty(expr: ts.Expression): expr is ts.PropertyAccessExpression {
  return (
    ts.isPropertyAccessExpression(expr) &&
    ((ts.isIdentifier(expr.expression) && expr.expression.text === "exports") ||
      isModuleExportsExpression(expr.expression))
  );
}

function collectObjectLiteralKeys(expr: ts.Expression): string[] {
  if (!ts.isObjectLiteralExpression(expr)) return [];
  const names: string[] = [];
  for (const prop of expr.properties) {
    if (
      (ts.isPropertyAssignment(prop) || ts.isShorthandPropertyAssignment(prop) || ts.isMethodDeclaration(prop)) &&
      prop.name
    ) {
      if (ts.isIdentifier(prop.name) || ts.isStringLiteral(prop.name)) {
        names.push(prop.name.text);
      }
    }
  }
  return names;
}

function isStatefulAssignment(left: ts.Expression): boolean {
  if (ts.isPropertyAccessExpression(left)) {
    if (left.expression.kind === ts.SyntaxKind.ThisKeyword) return true;
    if (ts.isPropertyAccessExpression(left.expression)) return true;
    if (ts.isElementAccessExpression(left.expression)) return true;
  }
  if (ts.isElementAccessExpression(left)) {
    if (left.expression.kind === ts.SyntaxKind.ThisKeyword) return true;
    if (ts.isPropertyAccessExpression(left.expression)) return true;
    if (ts.isElementAccessExpression(left.expression)) return true;
  }
  return false;
}

export function analyzeSource(code: string, filePath: string): AstFacts {
  const sf = ts.createSourceFile(filePath, code, ts.ScriptTarget.Latest, true);
  const imports: string[] = [];
  const exports: string[] = [];
  let publishesEvent = false;
  let asyncEventDispatch = false;
  let mutatesState = false;
  let hasBlockingOps = false;
  let usesNetwork = false;
  const networkUsages: string[] = [];

  const pushUnique = (list: string[], value: string) => {
    if (!list.includes(value)) list.push(value);
  };

  const trackNetworkUsage = (token: string) => {
    usesNetwork = true;
    pushUnique(networkUsages, token);
  };

  const walk = (node: ts.Node) => {
    if (ts.isImportDeclaration(node) && ts.isStringLiteral(node.moduleSpecifier)) {
      const specifier = node.moduleSpecifier.text;
      pushUnique(imports, specifier);
      if (NETWORK_MODULES.has(specifier)) {
        trackNetworkUsage(specifier);
      }
    }

    if (
      ts.isVariableStatement(node) &&
      hasExportModifier(node)
    ) {
      for (const decl of node.declarationList.declarations) {
        for (const name of collectBindingNames(decl.name)) {
          pushUnique(exports, name);
        }
      }
    }

    if ((ts.isFunctionDeclaration(node) || ts.isClassDeclaration(node)) && hasExportModifier(node) && node.name) {
      pushUnique(exports, node.name.text);
    }

    if (ts.isExportDeclaration(node) && node.exportClause && ts.isNamedExports(node.exportClause)) {
      for (const element of node.exportClause.elements) {
        pushUnique(exports, element.name.text);
      }
    }

    if (
      ts.isCallExpression(node) &&
      ts.isIdentifier(node.expression) &&
      node.expression.text === "require" &&
      node.arguments[0] &&
      ts.isStringLiteral(node.arguments[0])
    ) {
      const specifier = node.arguments[0].text;
      pushUnique(imports, specifier);
      if (NETWORK_MODULES.has(specifier)) {
        trackNetworkUsage(specifier);
      }
    }

    if (ts.isCallExpression(node)) {
      const name = callName(node.expression);
      if (name && EVENT_CALLS.has(name)) {
        publishesEvent = true;
        if (isAwaited(node)) asyncEventDispatch = true;
      }

      if (name && MUTATION_CALL_RE.test(name)) {
        mutatesState = true;
      }

      if (name && BLOCKING_CALLS.has(name)) {
        hasBlockingOps = true;
      }

      if (name && NETWORK_GLOBALS.has(name.toLowerCase())) {
        trackNetworkUsage(name);
      }
    }

    if (ts.isNewExpression(node) && ts.isIdentifier(node.expression)) {
      const name = node.expression.text;
      if (NETWORK_GLOBALS.has(name.toLowerCase())) {
        trackNetworkUsage(name);
      }
    }

    if (ts.isPropertyAccessExpression(node) && ts.isIdentifier(node.expression)) {
      const base = node.expression.text.toLowerCase();
      if (NETWORK_OBJECTS.has(base)) {
        trackNetworkUsage(`${base}.${node.name.text}`);
      }
    }

    if (
      ts.isBinaryExpression(node) &&
      node.operatorToken.kind === ts.SyntaxKind.EqualsToken
    ) {
      if (isModuleExportsExpression(node.left)) {
        for (const name of collectObjectLiteralKeys(node.right)) {
          pushUnique(exports, name);
        }
      }

      if (isExportsProperty(node.left)) {
        pushUnique(exports, node.left.name.text);
      }
    }

    if (ts.isBinaryExpression(node)) {
      const assignmentOps = new Set([
        ts.SyntaxKind.EqualsToken,
        ts.SyntaxKind.PlusEqualsToken,
        ts.SyntaxKind.MinusEqualsToken,
        ts.SyntaxKind.AsteriskEqualsToken,
        ts.SyntaxKind.SlashEqualsToken
      ]);
      if (assignmentOps.has(node.operatorToken.kind) && isStatefulAssignment(node.left)) {
        mutatesState = true;
      }
    }

    if (ts.isPrefixUnaryExpression(node) || ts.isPostfixUnaryExpression(node)) {
      if (
        node.operator === ts.SyntaxKind.PlusPlusToken ||
        node.operator === ts.SyntaxKind.MinusMinusToken
      ) {
        const operand = node.operand;
        if (ts.isPropertyAccessExpression(operand) || ts.isElementAccessExpression(operand)) {
          mutatesState = true;
        }
      }
    }

    if (ts.isWhileStatement(node) && node.expression.kind === ts.SyntaxKind.TrueKeyword) {
      hasBlockingOps = true;
    }

    ts.forEachChild(node, walk);
  };

  walk(sf);

  return {
    imports,
    exports,
    publishesEvent,
    asyncEventDispatch,
    mutatesState,
    hasBlockingOps,
    usesNetwork,
    networkUsages
  };
}
