import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { renderGuruMarkdown } from "../miniMarkdown";

function html(content: string): string {
  return renderToStaticMarkup(renderGuruMarkdown(content) as any);
}

describe("renderGuruMarkdown", () => {
  it("renders a plain line as a paragraph", () => {
    const out = html("Hello there");
    expect(out).toContain("<p");
    expect(out).toContain("Hello there");
  });

  it("renders **bold** text as a <strong> element", () => {
    const out = html("This is **important** text");
    expect(out).toContain("<strong>important</strong>");
  });

  it("does not treat an empty ** pair as bold", () => {
    // "****" has length 4, which the "> 4" length check should reject
    const out = html("a **** b");
    expect(out).not.toContain("<strong>");
  });

  it("renders a '- ' bulleted line as a list item", () => {
    const out = html("- first item\n- second item");
    expect(out).toContain("<ul");
    expect(out).toContain("<li><span>first item</span></li>");
    expect(out).toContain("<li><span>second item</span></li>");
  });

  it("renders a '* ' bulleted line the same as a '- ' one", () => {
    const out = html("* starred item");
    expect(out).toContain("<li><span>starred item</span></li>");
  });

  it("supports bold text inside a bullet item", () => {
    const out = html("- an **important** item");
    expect(out).toContain("<strong>important</strong>");
  });

  it("closes a list when a non-bullet line follows it", () => {
    const out = html("- item one\nnot a bullet");
    const listEnd = out.indexOf("</ul>");
    const paraStart = out.indexOf("not a bullet");
    expect(listEnd).toBeGreaterThan(-1);
    expect(paraStart).toBeGreaterThan(listEnd);
  });

  it("starts a fresh list for a second bulleted block separated by prose", () => {
    const out = html("- item one\nsome prose\n- item two");
    expect(out.match(/<ul/g)).toHaveLength(2);
  });

  it("renders a blank line as a spacing gap, not a paragraph", () => {
    const out = html("line one\n\nline two");
    expect(out).toContain("line one");
    expect(out).toContain("line two");
    // the blank line becomes an empty spacing div, not a <p> with no content
    expect(out).toMatch(/<div class="h-2"><\/div>/);
  });

  it("flushes a trailing list even with no following line", () => {
    const out = html("- only item");
    expect(out).toContain("<li><span>only item</span></li>");
  });

  it("renders multiple paragraphs for several non-bulleted lines", () => {
    const out = html("first\nsecond\nthird");
    expect(out.match(/<p/g)).toHaveLength(3);
  });
});
