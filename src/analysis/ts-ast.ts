import ts from "typescript";

export interface AstFacts {
  imports: string[];
  publishesEvent: boolean;
  asyncEventDispatch: boolean;
  mutatesState: boolean;
  hasBlockingOps: boolean;
}

const EVENT_CALLS = new Set(["publish", "dispatchDomainEvent", "emit"]);
const MUTATION_CALL_RE = /^(set|mark|update|save|delete|insert|mutate)/i;
const BLOCKING_CALLS = new Set(["readFileSync", "execSync"]);

function callName(expr: ts.LeftHandSideExpression): string | null {
  if (ts.isIdentifier(expr)) return expr.text;
  if (ts.isPropertyAccessExpression(expr)) return expr.name.text;
  return null;
}

function isAwaited(node: ts.CallExpression): boolean {
  return ts.isAwaitExpression(node.parent);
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
  let publishesEvent = false;
  let asyncEventDispatch = false;
  let mutatesState = false;
  let hasBlockingOps = false;

  const walk = (node: ts.Node) => {
    if (ts.isImportDeclaration(node) && ts.isStringLiteral(node.moduleSpecifier)) {
      imports.push(node.moduleSpecifier.text);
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
    publishesEvent,
    asyncEventDispatch,
    mutatesState,
    hasBlockingOps
  };
}
