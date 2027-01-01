const COLLAPSED_RE = /\s*\{collapsed\}\s*$/i;
const COMMENT_RE = /^\s*<!--([\s\S]*?)-->\s*$/;
const COMMENT_COLLAPSED_RE = /(?:^|\s)\{?collapsed\}?(?=\s|$)/i;
const CODE_COLLAPSED_RE = /(?:^|\s)(?:\{collapsed\}|collapsed)(?=\s|$)/i;

interface MdastNode {
  type: string;
  depth?: number;
  lang?: string | null;
  meta?: string | null;
  value?: string;
  children?: MdastNode[];
  data?: {
    hProperties?: Record<string, unknown>;
    [key: string]: unknown;
  };
}

function visitHeadings(node: MdastNode) {
  if (node.type === "heading" && node.depth && node.depth >= 1 && node.depth <= 3 && node.children?.length) {
    const last = node.children[node.children.length - 1];
    const isTextFlag = last?.type === "text" && typeof last.value === "string" && COLLAPSED_RE.test(last.value);
    const commentMatch = last?.type === "html" && typeof last.value === "string" ? last.value.match(COMMENT_RE) : null;
    const isCommentFlag = Boolean(commentMatch && COMMENT_COLLAPSED_RE.test(commentMatch[1]!));
    if (isTextFlag || isCommentFlag) {
      if (isTextFlag && last?.value) {
        last.value = last.value.replace(COLLAPSED_RE, "");
        if (last.value === "") node.children.pop();
      } else if (commentMatch && last) {
        const rest = commentMatch[1]!.replace(COMMENT_COLLAPSED_RE, "").trim();
        if (rest) {
          last.value = `<!-- ${rest} -->`;
        } else {
          node.children.pop();
          const prev = node.children[node.children.length - 1];
          if (prev?.type === "text" && typeof prev.value === "string") {
            prev.value = prev.value.trimEnd();
            if (prev.value === "") node.children.pop();
          }
        }
      }
      node.data ??= {};
      node.data.hProperties = {
        ...(node.data.hProperties ?? {}),
        "data-default-collapsed": "true",
      };
    }
  }
  if (node.children) {
    for (let i = 0; i < node.children.length; i++) {
      const child = node.children[i]!;
      if (child.type === "code") {
        let isCollapsedCode = false;
        if (typeof child.lang === "string" && CODE_COLLAPSED_RE.test(child.lang)) {
          child.lang = null;
          isCollapsedCode = true;
        }
        if (typeof child.meta === "string" && CODE_COLLAPSED_RE.test(child.meta)) {
          child.meta = child.meta.replace(CODE_COLLAPSED_RE, "").trim() || null;
          isCollapsedCode = true;
        }
        if (isCollapsedCode) {
          node.children.splice(
            i,
            1,
            { type: "html", value: '<details class="code-collapse"><summary>Show</summary>' },
            child,
            { type: "html", value: "</details>" }
          );
          i += 2;
          continue;
        }
      }
      visitHeadings(child);
    }
  }
}

export function remarkCollapsedHeadings() {
  // @ts-expect-error: mdast Root type is structurally wider than our minimal visitor node
  return (tree) => {
    visitHeadings(tree);
  };
}

