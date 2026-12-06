const COLLAPSED_RE = /\s*\{collapsed\}\s*$/i;
const COMMENT_RE = /^\s*<!--([\s\S]*?)-->\s*$/;
const COMMENT_COLLAPSED_RE = /(?:^|\s)\{?collapsed\}?(?=\s|$)/i;

interface MdastNode {
  type: string;
  depth?: number;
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
    for (const child of node.children) {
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

