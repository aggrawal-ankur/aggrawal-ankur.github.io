import { toString as mdastToString } from "mdast-util-to-string";
import getReadingTime from "reading-time";

const NO_READ_TIME_RE = /\s*\{no-read-time\}/i;
const COMMENT_RE = /^\s*<!--([\s\S]*?)-->\s*$/;
const COMMENT_NO_READ_TIME_RE = /(?:^|\s)\{?no-read-time\}?(?=\s|$)/i;
const CODE_NO_READ_TIME_RE = /(?:^|\s)(?:\{no-read-time\}|no-read-time)(?=\s|$)/i;

function stripHeadingNoReadTime(children: { type: string; value?: string }[] = []): boolean {
  let matched = false;
  for (let i = children.length - 1; i >= 0; i--) {
    const child = children[i];
    if (child?.type === "html" && typeof child.value === "string") {
      const m = child.value.match(COMMENT_RE);
      if (m && COMMENT_NO_READ_TIME_RE.test(m[1]!)) {
        const rest = m[1]!.replace(COMMENT_NO_READ_TIME_RE, "").trim();
        if (rest) {
          child.value = `<!-- ${rest} -->`;
        } else {
          children.splice(i, 1);
        }
        matched = true;
        continue;
      }
    }
    if (child?.type === "text" && typeof child.value === "string" && NO_READ_TIME_RE.test(child.value)) {
      child.value = child.value.replace(NO_READ_TIME_RE, "").trimEnd();
      if (child.value === "") children.splice(i, 1);
      matched = true;
    } else {
      break;
    }
  }
  if (matched) {
    const last = children[children.length - 1];
    if (last?.type === "text" && typeof last.value === "string") {
      last.value = last.value.trimEnd();
      if (last.value === "") children.pop();
    }
  }
  return matched;
}

export function remarkReadingTime() {
  // @ts-expect-error:next-line
  return (tree, { data }) => {
    const included = [];
    let skipDepth: number | null = null;

    for (const node of tree.children ?? []) {
      if (node.type === "heading") {
        if (skipDepth !== null && node.depth <= skipDepth) {
          skipDepth = null;
        }

        if (stripHeadingNoReadTime(node.children)) {
          if (skipDepth === null) skipDepth = node.depth;
          continue;
        }
      }

      if (skipDepth !== null) continue;

      if (node.type === "code") {
        if (typeof node.lang === "string" && CODE_NO_READ_TIME_RE.test(node.lang)) {
          node.lang = null;
          continue;
        }
        if (typeof node.meta === "string" && CODE_NO_READ_TIME_RE.test(node.meta)) {
          node.meta = node.meta.replace(CODE_NO_READ_TIME_RE, "").trim() || null;
          continue;
        }
      }

      included.push(node);
    }

    const textOnPage = mdastToString({ ...tree, children: included });
    const readingTime = getReadingTime(textOnPage);
    data.astro.frontmatter.minutesRead = readingTime.text;
  };
}
