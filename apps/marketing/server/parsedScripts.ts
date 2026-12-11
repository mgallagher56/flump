import { parse } from "parse5";
import type { DefaultTreeAdapterTypes } from "parse5";

type ParentNode = DefaultTreeAdapterTypes.ParentNode;
type ChildNode = DefaultTreeAdapterTypes.ChildNode;

const isElement = (node: ChildNode): node is DefaultTreeAdapterTypes.Element => "tagName" in node;

const isText = (node: ChildNode): node is DefaultTreeAdapterTypes.TextNode =>
  node.nodeName === "#text";

/**
 * The text of each inline script (a `<script>` with no `src`) in a document, in order, as an HTML
 * parser reads it: the cross-check for the pattern staticSite.ts inlineScriptHashes uses. Script
 * text is raw text, so it is the exact source the browser hashes. Pure: no file access.
 */
export function parsedInlineScripts(html: string): Array<string> {
  const scripts: Array<string> = [];
  const visit = (parent: ParentNode) => {
    for (const node of parent.childNodes) {
      if (!isElement(node)) {
        continue;
      }
      if (node.tagName === "script" && !node.attrs.some((attr) => attr.name === "src")) {
        scripts.push(node.childNodes.map((child) => (isText(child) ? child.value : "")).join(""));
      }
      visit(node);
      if ("content" in node) {
        visit(node.content);
      }
    }
  };
  visit(parse(html));
  return scripts;
}
