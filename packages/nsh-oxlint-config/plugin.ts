// Custom Oxlint (ESLint v9 compatible) rules derived from the NSH docs.
// Each rule maps to a normative NSH Coding/Design/Accessibility guide rule.

type AstNode = { type?: string; [key: string]: unknown };

interface RuleContext {
  options?: unknown[];
  filename?: string;
  getFilename?: () => string;
  report: (descriptor: { node: unknown; message: string }) => void;
  sourceCode?: { getAllComments?: () => { value: string }[] };
  getSourceCode?: () => { getAllComments?: () => { value: string }[] };
}

type Visitor = Record<string, (node: AstNode) => void>;

interface Rule {
  meta: {
    type: "problem";
    docs: { description: string };
    schema?: unknown[];
  };
  create: (context: RuleContext) => Visitor;
}

const COLOR_RE = /(?:#[0-9a-fA-F]{3,8}\b|\brgba?\s*\(|\bhsla?\s*\()/;
const PALETTE_RE =
  /(?:^|[\s"'`])(?:bg|text|border|fill|stroke|ring|outline|shadow|accent|caret|divide|from|via|to)-(?:slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose|black|white)(?:-\d{2,3})?(?=$|[\s"'`/])/;
const ARBITRARY_CLASS_RE =
  /(?:^|[\s"'`])(?:bg|text|border|fill|stroke|ring|outline|shadow|accent|caret|divide|from|via|to|p|px|py|pt|pr|pb|pl|m|mx|my|mt|mr|mb|ml|gap|gap-x|gap-y|w|h|size|min-w|min-h|max-w|max-h|rounded|rounded-t|rounded-b|rounded-l|rounded-r|rounded-tl|rounded-tr|rounded-bl|rounded-br|text|leading|tracking)-\[[^\]]+\]/;
const ICON_CHARS = new Set(["▾", "▼", "›", "‹", "✕", "☰", "✓", "…", "⋯", "▶", "◀"]);
const EMOJI_RE = /^\p{Extended_Pictographic}+$/u;
const HOST_PRESSABLE = new Set(["View", "Canvas", "Image"]);

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null;

const asNode = (value: unknown): AstNode | undefined =>
  isObject(value) ? (value as AstNode) : undefined;

const asNodes = (value: unknown): AstNode[] => {
  if (!Array.isArray(value)) return [];
  const out: AstNode[] = [];
  for (const item of value) {
    const node = asNode(item);
    if (node) out.push(node);
  }
  return out;
};

const asString = (value: unknown): string | undefined =>
  typeof value === "string" ? value : undefined;

const filenameOf = (context: RuleContext): string =>
  context.filename ?? context.getFilename?.() ?? "";

const inAllowList = (context: RuleContext, patterns: string[]): boolean => {
  const file = filenameOf(context);
  return patterns.some((pattern) => new RegExp(pattern).test(file));
};

const stringOptions = (context: RuleContext, key: string, fallback: string[]): string[] => {
  const options = asNode(context.options?.[0]);
  const raw = options?.[key];
  if (!Array.isArray(raw)) return fallback;
  const strings: string[] = [];
  for (const item of raw) {
    const value = asString(item);
    if (value !== undefined) strings.push(value);
  }
  return strings.length > 0 ? strings : fallback;
};

const jsxAttr = (opening: AstNode, name: string): AstNode | undefined =>
  asNodes(opening.attributes).find((attr) => {
    if (attr.type !== "JSXAttribute") return false;
    return asString(asNode(attr.name)?.name) === name;
  });

const jsxStringValue = (attr: AstNode | undefined): string | undefined => {
  const value = asNode(attr?.value);
  if (!value) return undefined;
  if (value.type === "Literal") return asString(value.value);
  if (value.type === "JSXExpressionContainer") {
    const expression = asNode(value.expression);
    if (expression?.type === "Literal") return asString(expression.value);
  }
  return undefined;
};

const walk = (node: unknown, visit: (node: AstNode) => void): void => {
  if (!isObject(node)) return;
  const ast = node as AstNode;
  visit(ast);
  for (const key of Object.keys(ast)) {
    if (key === "parent") continue;
    const value = ast[key];
    if (Array.isArray(value)) {
      for (const child of value) walk(child, visit);
    } else if (isObject(value) && typeof value.type === "string") {
      walk(value, visit);
    }
  }
};

const noRawColor: Rule = {
  meta: {
    type: "problem",
    docs: {
      description:
        "Disallow raw color literals outside the theme source (NSH Coding/Design Guides).",
    },
    schema: [
      {
        type: "object",
        properties: { allow: { type: "array", items: { type: "string" } } },
        additionalProperties: false,
      },
    ],
  },
  create(context): Visitor {
    const allow = stringOptions(context, "allow", ["(^|/)(theme|tokens|palette)\\.(ts|tsx)$"]);
    if (inAllowList(context, allow)) return {};
    const check = (node: AstNode, value: string | undefined) => {
      if (value !== undefined && COLOR_RE.test(value)) {
        context.report({
          node,
          message:
            "Use a semantic theme token instead of a raw color value (NSH Coding Guides: Theme and styling).",
        });
      }
    };
    return {
      Literal(node) {
        check(node, asString(node.value));
      },
      TemplateElement(node) {
        const value = asNode(node.value);
        check(node, asString(value?.cooked) ?? asString(value?.raw));
      },
      JSXAttribute(node) {
        check(node, jsxStringValue(node));
      },
    };
  },
};

const noPaletteClass: Rule = {
  meta: {
    type: "problem",
    docs: {
      description: "Disallow Tailwind palette color classes (NSH Design/Coding Guides).",
    },
    schema: [],
  },
  create(context): Visitor {
    const check = (node: AstNode, value: string | undefined) => {
      if (value !== undefined && PALETTE_RE.test(value)) {
        context.report({
          node,
          message:
            "Use semantic theme token classes instead of a palette color class (NSH Design Guides: Color and surfaces).",
        });
      }
    };
    return {
      Literal(node) {
        check(node, asString(node.value));
      },
      TemplateElement(node) {
        const value = asNode(node.value);
        check(node, asString(value?.cooked) ?? asString(value?.raw));
      },
      JSXAttribute(node) {
        check(node, jsxStringValue(node));
      },
    };
  },
};

const noArbitraryClass: Rule = {
  meta: {
    type: "problem",
    docs: {
      description: "Disallow arbitrary Tailwind values (NSH Coding Guides: spacing/type scales).",
    },
    schema: [],
  },
  create(context): Visitor {
    const check = (node: AstNode, value: string | undefined) => {
      if (value !== undefined && ARBITRARY_CLASS_RE.test(value)) {
        context.report({
          node,
          message:
            "Use the app's spacing/type/radius scale instead of an arbitrary value class (NSH Coding Guides: Theme and styling).",
        });
      }
    };
    return {
      Literal(node) {
        check(node, asString(node.value));
      },
      TemplateElement(node) {
        const value = asNode(node.value);
        check(node, asString(value?.cooked) ?? asString(value?.raw));
      },
      JSXAttribute(node) {
        check(node, jsxStringValue(node));
      },
    };
  },
};

const noNshBaseImport: Rule = {
  meta: {
    type: "problem",
    docs: {
      description:
        "Disallow direct nsh/base imports in feature code; wrap them in src/ui (NSH Design Guides: ui layer).",
    },
    schema: [
      {
        type: "object",
        properties: { allow: { type: "array", items: { type: "string" } } },
        additionalProperties: false,
      },
    ],
  },
  create(context): Visitor {
    const allow = stringOptions(context, "allow", [
      "(^|/)src/ui/",
      "(^|/)src/components/",
      "(^|/)App\\.tsx$",
    ]);
    if (inAllowList(context, allow)) return {};
    return {
      ImportDeclaration(node) {
        const source = asString(asNode(node.source)?.value);
        if (source === "nsh/base" || source?.startsWith("nsh/base/")) {
          context.report({
            node,
            message:
              "Feature code composes src/ui controls, not nsh/base directly (NSH Design Guides: Features compose ui).",
          });
        }
      },
    };
  },
};

const noTextIcon: Rule = {
  meta: {
    type: "problem",
    docs: {
      description: "Disallow text characters or emoji used as icons (NSH Design Guides: icons).",
    },
    schema: [],
  },
  create(context): Visitor {
    const check = (node: AstNode, value: string | undefined) => {
      if (value === undefined) return;
      const trimmed = value.trim();
      if (!trimmed) return;
      if (ICON_CHARS.has(trimmed) || EMOJI_RE.test(trimmed)) {
        context.report({
          node,
          message:
            "Use the app's Icon component (SVG) instead of a text character or emoji as an icon (NSH Design Guides: icons).",
        });
      }
    };
    return {
      JSXText(node) {
        check(node, asString(node.value));
      },
      JSXExpressionContainer(node) {
        const expression = asNode(node.expression);
        if (expression?.type === "Literal") check(node, asString(expression.value));
      },
    };
  },
};

const noSignalWriteInEffect: Rule = {
  meta: {
    type: "problem",
    docs: {
      description:
        "Disallow writing signals inside effect callbacks (NSH Reactivity: effects are for side effects, use computed).",
    },
    schema: [],
  },
  create(context): Visitor {
    const checkEffect = (call: AstNode) => {
      const callee = asNode(call.callee);
      if (callee?.type !== "Identifier" || asString(callee.name) !== "effect") return;
      const callback = asNodes(call.arguments)[0];
      if (
        !callback ||
        (callback.type !== "ArrowFunctionExpression" && callback.type !== "FunctionExpression")
      ) {
        return;
      }
      walk(callback.body, (node) => {
        if (node.type !== "CallExpression") return;
        const member = asNode(node.callee);
        if (member?.type !== "MemberExpression" || member.computed === true) return;
        const prop = asString(asNode(member.property)?.name);
        if (prop === "set" || prop === "update") {
          context.report({
            node,
            message:
              "Do not write a signal inside an effect; derive state with computed or write it in the event handler (NSH Reactivity: Avoid state feedback loops).",
          });
        }
      });
    };
    return {
      CallExpression: checkEffect,
    };
  },
};

const requirePressableLabel: Rule = {
  meta: {
    type: "problem",
    docs: {
      description:
        "Require accessible labels on icon-only pressables and images (NSH Accessibility: Labels, hints and roles).",
    },
    schema: [],
  },
  create(context): Visitor {
    return {
      JSXOpeningElement(node) {
        const name = asString(asNode(node.name)?.name);
        if (!name) return;
        if (name === "Image") {
          if (
            !jsxAttr(node, "accessibilityElementsHidden") &&
            !jsxAttr(node, "accessibilityLabel")
          ) {
            context.report({
              node,
              message:
                "Mark decorative images with accessibilityElementsHidden or give them an accessibilityLabel (NSH Accessibility).",
            });
          }
          return;
        }
        if (!HOST_PRESSABLE.has(name)) return;
        if (!jsxAttr(node, "onPress") && !jsxAttr(node, "onLongPress")) return;
        if (!jsxAttr(node, "accessibilityLabel")) {
          context.report({
            node,
            message: `A pressable <${name}> needs an accessibilityLabel (NSH Accessibility: icon-only controls).`,
          });
        }
      },
    };
  },
};

const noIndexKey: Rule = {
  meta: {
    type: "problem",
    docs: {
      description: "Disallow index-based keys in JSX (NSH Coding Guides: Stable identity).",
    },
    schema: [],
  },
  create(context): Visitor {
    const INDEX_NAMES = new Set(["i", "idx", "index"]);
    return {
      JSXAttribute(node) {
        if (asString(asNode(node.name)?.name) !== "key") return;
        const value = asNode(node.value);
        if (!value || value.type !== "JSXExpressionContainer") return;
        const expression = asNode(value.expression);
        if (expression?.type === "Identifier" && INDEX_NAMES.has(asString(expression.name) ?? "")) {
          context.report({
            node,
            message:
              "Use a stable domain id for key, not a list index (NSH Coding Guides: Stable identity).",
          });
          return;
        }
        if (expression?.type === "TemplateLiteral") {
          const hasIndex = asNodes(expression.expressions).some(
            (item) => item.type === "Identifier" && INDEX_NAMES.has(asString(item.name) ?? ""),
          );
          if (hasIndex) {
            context.report({
              node,
              message:
                "Use a stable domain id for key, not a list index (NSH Coding Guides: Stable identity).",
            });
          }
        }
      },
    };
  },
};

const noBroadDisable: Rule = {
  meta: {
    type: "problem",
    docs: {
      description:
        "Disallow broad lint/type suppressions without a rule name (NSH Coding Guides: File and naming conventions).",
    },
    schema: [],
  },
  create(context): Visitor {
    const source = context.sourceCode ?? context.getSourceCode?.();
    const comments = source?.getAllComments?.() ?? [];
    for (const comment of comments) {
      const value = comment.value.trim();
      if (
        /^(eslint-disable|oxlint-disable)$/.test(value) ||
        /^@ts-(ignore|nocheck)\b/.test(value)
      ) {
        context.report({
          node: comment as unknown as AstNode,
          message:
            "Avoid broad suppressions; name the specific rule or use @ts-expect-error with a reason (NSH Coding Guides).",
        });
      }
    }
    return {};
  },
};

const FUNCTIONS = ["ArrowFunctionExpression", "FunctionDeclaration", "FunctionExpression"];
const LOOPS = [
  "DoWhileStatement",
  "ForInStatement",
  "ForOfStatement",
  "ForStatement",
  "WhileStatement",
];
/** What runs the function it is given once for each of many. */
const EACH = new Set(["filter", "flatMap", "forEach", "map", "reduce"]);

/**
 * State changes one way: TSX asks Rust once, Rust does all of it and answers with what is another
 * now, and that goes in its place. Asking twice, or again and again, is Rust's work done in TSX.
 */
const nativeRoundTrip: Rule = {
  meta: {
    type: "problem",
    docs: {
      description:
        "Rust is asked in the store alone, once for each thing to do, and its answer is used.",
    },
    schema: [
      {
        type: "object",
        properties: {
          modules: { type: "array", items: { type: "string" } },
          store: { type: "array", items: { type: "string" } },
        },
        additionalProperties: false,
      },
    ],
  },
  create(context): Visitor {
    const modules = stringOptions(context, "modules", []);
    const inStore = inAllowList(context, stringOptions(context, "store", ["(^|/)src/store/"]));
    const native = new Set<string>();
    /** How many times the function around everything here has asked. */
    let asked = 0;
    let depth = 0;
    let loops = 0;

    const isNative = (node: AstNode | undefined): boolean => {
      const callee = asNode(node?.type === "CallExpression" ? node.callee : undefined);
      const object = asNode(callee?.type === "MemberExpression" ? callee.object : undefined);
      return object?.type === "Identifier" && native.has(asString(object.name) ?? "");
    };
    const runsForEach = (node: AstNode): boolean => {
      const callee = asNode(node.callee);
      const name = asNode(callee?.type === "MemberExpression" ? callee.property : undefined);
      return EACH.has(asString(name?.name) ?? "");
    };

    const visitor: Visitor = {
      ImportDeclaration(node) {
        if (!modules.includes(asString(asNode(node.source)?.value) ?? "")) return;
        for (const specifier of asNodes(node.specifiers)) {
          native.add(asString(asNode(specifier.local)?.name) ?? "");
        }
      },
      CallExpression(node) {
        if (runsForEach(node)) loops += 1;
        if (!isNative(node)) return;
        if (!inStore) {
          context.report({ node, message: "Only src/store asks Rust; call what it offers." });
          return;
        }
        asked += 1;
        if (loops > 0) {
          context.report({
            node,
            message: "Rust is asked again and again: let it go through all.",
          });
        } else if (asked > 1 && depth > 0) {
          context.report({
            node,
            message: "Rust is asked twice for one thing: let the first call do it all and answer.",
          });
        }
      },
      "CallExpression:exit"(node) {
        if (runsForEach(node)) loops -= 1;
      },
      ExpressionStatement(node) {
        const expression = asNode(node.expression);
        const inner =
          expression?.type === "AwaitExpression" || expression?.type === "UnaryExpression"
            ? asNode(expression.argument)
            : expression;
        if (isNative(inner)) {
          context.report({
            node,
            message: "What Rust answers is dropped: have it answer with what is another now.",
          });
        }
      },
    };
    for (const type of FUNCTIONS) {
      visitor[type] = () => {
        if (depth === 0) asked = 0;
        depth += 1;
      };
      visitor[`${type}:exit`] = () => {
        depth -= 1;
      };
    }
    for (const type of LOOPS) {
      visitor[type] = () => {
        loops += 1;
      };
      visitor[`${type}:exit`] = () => {
        loops -= 1;
      };
    }
    return visitor;
  },
};

const SIZE_KEY_RE =
  /^(?:(?:padding|margin)[A-Z]?\w*|gap|rowGap|columnGap|\w*[rR]adius|(?:min|max)?(?:[wW]idth|[hH]eight)|inset|top|right|bottom|left)$/;

/** A size of the screens' own is on no scale: nothing else will ever line up with it. */
const noRawSize: Rule = {
  meta: {
    type: "problem",
    docs: { description: "Sizes in a style are those of the design system's scale." },
    schema: [],
  },
  create(context): Visitor {
    return {
      Property(node) {
        const key = asNode(node.key);
        if (!SIZE_KEY_RE.test(asString(key?.name) ?? asString(key?.value) ?? "")) return;
        const value = asNode(node.value);
        const number = value?.type === "UnaryExpression" ? asNode(value.argument) : value;
        // Nothing at all, and the width of a line.
        if (typeof number?.value === "number" && number.value > 1) {
          context.report({ node, message: "Use a size of the scale (`space`, `ROW`)." });
        }
      },
    };
  },
};

const plugin = {
  meta: { name: "nsh" },
  rules: {
    "no-raw-color": noRawColor,
    "no-palette-class": noPaletteClass,
    "no-arbitrary-class": noArbitraryClass,
    "no-nsh-base-import": noNshBaseImport,
    "no-text-icon": noTextIcon,
    "no-signal-write-in-effect": noSignalWriteInEffect,
    "require-pressable-label": requirePressableLabel,
    "no-index-key": noIndexKey,
    "no-broad-disable": noBroadDisable,
    "native-round-trip": nativeRoundTrip,
    "no-raw-size": noRawSize,
  },
};

export default plugin;
