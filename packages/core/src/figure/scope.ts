/**
 * Scopes a stylesheet under one element id so an inlined figure cannot restyle its host page:
 * every style rule's selectors get `#id ` in front (a leading `.iso-svg` is the root itself and
 * becomes `#id`). `@media` blocks are scoped inside; `@font-face` and `@keyframes` stay as they are.
 */
export function scopeCss(css: string, scope: string): string {
  const root = `#${scope}`;
  const selector = (sel: string): string => {
    const s = sel.trim();
    if (s.startsWith(root)) return s;
    if (s === ".iso-svg") return root;
    if (s.startsWith(".iso-svg ")) return `${root}${s.slice(".iso-svg".length)}`;
    return `${root} ${s}`;
  };
  const out: string[] = [];
  let i = 0;
  while (i < css.length) {
    const open = css.indexOf("{", i);
    if (open < 0) break;
    let depth = 1;
    let j = open + 1;
    while (j < css.length && depth > 0) {
      if (css[j] === "{") depth++;
      else if (css[j] === "}") depth--;
      j++;
    }
    const head = css.slice(i, open).trim();
    const body = css.slice(open + 1, j - 1);
    if (head.startsWith("@media")) out.push(`${head}{${scopeCss(body, scope)}}`);
    else if (head.startsWith("@")) out.push(`${head}{${body}}`);
    else out.push(`${head.split(",").map(selector).join(",")}{${body}}`);
    i = j;
  }
  return out.join("\n");
}
