import { toString as mdastToString } from "mdast-util-to-string";
import getReadingTime from "reading-time";

const NO_READ_TIME_RE = /\s*\{no-read-time\}/gi;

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

        const last = node.children?.[node.children.length - 1];
        if (last?.type === "text" && typeof last.value === "string" && NO_READ_TIME_RE.test(last.value)) {
          last.value = last.value.replace(NO_READ_TIME_RE, "").trimEnd();
          if (last.value === "") node.children.pop();
          if (skipDepth === null) skipDepth = node.depth;
          continue;
        }
      }

      if (skipDepth !== null) continue;
      included.push(node);
    }

    const textOnPage = mdastToString({ ...tree, children: included });
    const readingTime = getReadingTime(textOnPage);
    data.astro.frontmatter.minutesRead = readingTime.text;
  };
}
