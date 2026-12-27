// Custom Oxlint (ESLint v9 compatible) rules derived from the NSH docs.
// Each rule maps to a normative NSH Coding/Design/Accessibility guide rule.

const COLOR_RE = /(?:#[0-9a-fA-F]{3,8}\b|\brgba?\s*\(|\bhsla?\s*\()/;
const PALETTE_RE =
  /(?:^|[\s"'`])(?:bg|text|border|fill|stroke|ring|outline|shadow|accent|caret|divide|from|via|to)-(?:slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose|black|white)(?:-\d{2,3})?(?=$|[\s"'`/])/;
const ARBITRARY_CLASS_RE =
  /(?:^|[\s"'`])(?:bg|text|border|fill|stroke|ring|outline|shadow|accent|caret|divide|from|via|to|p|px|py|pt|pr|pb|pl|m|mx|my|mt|mr|mb|ml|gap|gap-x|gap-y|w|h|size|min-w|min-h|max-w|max-h|rounded|rounded-t|rounded-b|rounded-l|rounded-r|rounded-tl|rounded-tr|rounded-bl|rounded-br|text|leading|tracking)-\[[^\]]+\]/;
const ICON_CHARS = new Set(["▾", "▼", "›", "‹", "✕", "☰", "✓", "…", "⋯", "▶", "◀"]);
const EMOJI_RE = /^\p{Extended_Pictographic}+$/u;
const HOST_PRESSABLE = new Set(["View", "Canvas", "Image"]);

function filenameOf(context) {
  return context.filename ?? context.getFilename?.() ?? "";
}

function inAllowList(context, patterns) {
  const file = filenameOf(context);
  return (patterns ?? []).some((pattern) => new RegExp(pattern).test(file));
}

function jsxAttr(opening, name) {
  return (opening.attributes ?? []).find((a) => a.type === "JSXAttribute" && a.name?.name === name);
}

function jsxStringValue(attr) {
  if (!attr?.value) return null;
  if (attr.value.type === "Literal") return attr.value.value;
  if (attr.value.type === "JSXExpressionContainer" && attr.value.expression?.type === "Literal") {
    return attr.value.expression.value;
  }
  return null;
}

function walk(node, visit) {
  if (!node || typeof node !== "object") return;
  visit(node);
  for (const key of Object.keys(node)) {
    if (key === "parent") continue;
    const value = node[key];
    if (Array.isArray(value)) {
      for (const child of value) walk(child, visit);
    } else if (value && typeof value.type === "string") {
      walk(value, visit);
    }
  }
}

const noRawColor = {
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
  create(context) {
    const options = context.options[0] ?? {};
    const allow = options.allow ?? ["(^|/)(theme|tokens|palette)\\.(ts|tsx)$"];
    if (inAllowList(context, allow)) return {};
    const check = (node, value) => {
      if (typeof value === "string" && COLOR_RE.test(value)) {
        context.report({
          node,
          message:
            "Use a semantic theme token instead of a raw color value (NSH Coding Guides: Theme and styling).",
        });
      }
    };
    return {
      Literal(node) {
        if (typeof node.value === "string") check(node, node.value);
      },
      TemplateElement(node) {
        check(node, node.value?.cooked ?? node.value?.raw);
      },
      JSXAttribute(node) {
        const value = jsxStringValue(node);
        if (value !== null) check(node, value);
      },
    };
  },
};

const noPaletteClass = {
  meta: {
    type: "problem",
    docs: { description: "Disallow Tailwind palette color classes (NSH Design/Coding Guides)." },
    schema: [],
  },
  create(context) {
    const check = (node, value) => {
      if (typeof value === "string" && PALETTE_RE.test(value)) {
        context.report({
          node,
          message:
            "Use semantic theme token classes instead of a palette color class (NSH Design Guides: Color and surfaces).",
        });
      }
    };
    return {
      Literal(node) {
        if (typeof node.value === "string") check(node, node.value);
      },
      TemplateElement(node) {
        check(node, node.value?.cooked ?? node.value?.raw);
      },
      JSXAttribute(node) {
        const value = jsxStringValue(node);
        if (value !== null) check(node, value);
      },
    };
  },
};

const noArbitraryClass = {
  meta: {
    type: "problem",
    docs: {
      description: "Disallow arbitrary Tailwind values (NSH Coding Guides: spacing/type scales).",
    },
    schema: [],
  },
  create(context) {
    const check = (node, value) => {
      if (typeof value === "string" && ARBITRARY_CLASS_RE.test(value)) {
        context.report({
          node,
          message:
            "Use the app's spacing/type/radius scale instead of an arbitrary value class (NSH Coding Guides: Theme and styling).",
        });
      }
    };
    return {
      Literal(node) {
        if (typeof node.value === "string") check(node, node.value);
      },
      TemplateElement(node) {
        check(node, node.value?.cooked ?? node.value?.raw);
      },
      JSXAttribute(node) {
        const value = jsxStringValue(node);
        if (value !== null) check(node, value);
      },
    };
  },
};

const noNshBaseImport = {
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
  create(context) {
    const options = context.options[0] ?? {};
    const allow = options.allow ?? ["(^|/)src/ui/", "(^|/)src/components/", "(^|/)App\\.tsx$"];
    if (inAllowList(context, allow)) return {};
    return {
      ImportDeclaration(node) {
        const source = node.source?.value;
        if (
          typeof source === "string" &&
          (source === "nsh/base" || source.startsWith("nsh/base/"))
        ) {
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

const noTextIcon = {
  meta: {
    type: "problem",
    docs: {
      description: "Disallow text characters or emoji used as icons (NSH Design Guides: icons).",
    },
    schema: [],
  },
  create(context) {
    const check = (node, value) => {
      if (typeof value !== "string") return;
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
        check(node, node.value);
      },
      JSXExpressionContainer(node) {
        const expr = node.expression;
        if (expr?.type === "Literal" && typeof expr.value === "string") check(node, expr.value);
      },
    };
  },
};

const noSignalWriteInEffect = {
  meta: {
    type: "problem",
    docs: {
      description:
        "Disallow writing signals inside effect callbacks (NSH Reactivity: effects are for side effects, use computed).",
    },
    schema: [],
  },
  create(context) {
    const checkEffect = (call) => {
      const callee = call.callee;
      if (callee?.type !== "Identifier" || callee.name !== "effect") return;
      const callback = call.arguments?.[0];
      if (
        !callback ||
        (callback.type !== "ArrowFunctionExpression" && callback.type !== "FunctionExpression")
      )
        return;
      walk(callback.body, (node) => {
        if (node.type !== "CallExpression") return;
        const member = node.callee;
        if (member?.type !== "MemberExpression" || member.computed) return;
        const prop = member.property?.name;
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

const requirePressableLabel = {
  meta: {
    type: "problem",
    docs: {
      description:
        "Require accessible labels on icon-only pressables and images (NSH Accessibility: Labels, hints and roles).",
    },
    schema: [],
  },
  create(context) {
    return {
      JSXOpeningElement(node) {
        const name = node.name?.type === "JSXIdentifier" ? node.name.name : null;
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

const noIndexKey = {
  meta: {
    type: "problem",
    docs: { description: "Disallow index-based keys in JSX (NSH Coding Guides: Stable identity)." },
    schema: [],
  },
  create(context) {
    const INDEX_NAMES = new Set(["i", "idx", "index"]);
    return {
      JSXAttribute(node) {
        if (node.name?.name !== "key") return;
        const value = node.value;
        if (!value) return;
        if (value.type === "JSXExpressionContainer") {
          const expr = value.expression;
          if (expr?.type === "Identifier" && INDEX_NAMES.has(expr.name)) {
            context.report({
              node,
              message:
                "Use a stable domain id for key, not a list index (NSH Coding Guides: Stable identity).",
            });
          }
          if (
            expr?.type === "TemplateLiteral" &&
            (expr.expressions ?? []).some((e) => e.type === "Identifier" && INDEX_NAMES.has(e.name))
          ) {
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

const noBroadDisable = {
  meta: {
    type: "problem",
    docs: {
      description:
        "Disallow broad lint/type suppressions without a rule name (NSH Coding Guides: File and naming conventions).",
    },
    schema: [],
  },
  create(context) {
    const source = context.sourceCode ?? context.getSourceCode?.();
    const comments = source?.getAllComments?.() ?? [];
    for (const comment of comments) {
      const value = comment.value.trim();
      if (
        /^(eslint-disable|oxlint-disable)$/.test(value) ||
        /^@ts-(ignore|nocheck)\b/.test(value)
      ) {
        context.report({
          node: comment,
          message:
            "Avoid broad suppressions; name the specific rule or use @ts-expect-error with a reason (NSH Coding Guides).",
        });
      }
    }
    return {};
  },
};

export default {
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
  },
};
