// Task m3-report 4.1: one card markup, rendered by satori + @resvg/resvg-js and by @takumi-rs/core.
import { readFile } from "node:fs/promises";

type Style = Record<string, string | number>;
type El = { type: "div" | "span"; props: { style: Style; children: (El | string)[] } };

// Lengths are strings ("40px"): numbers are only used for unitless values (fontWeight, flexGrow).
const h = (type: El["type"], style: Style, ...children: (El | string)[]): El => ({
  type,
  props: { style: { display: "flex", boxSizing: "border-box", ...style }, children },
});

export const CARD_SIZE = { width: 1200, height: 630 } as const;

const FONT_FILE = new URL("./fonts/Inter-SemiBold-subset.ttf", import.meta.url);
const FONT_NAME = "Inter";
const FONT_WEIGHT = 600;

const kinds = [
  { label: "People", percent: 58, color: "#6ea8fe" },
  { label: "Bots", percent: 27, color: "#f0b429" },
  { label: "Coding agents", percent: 15, color: "#d6409f" },
];
const counts = [
  { value: "212", label: "failed or canceled" },
  { value: "64", label: "superseded" },
  { value: "3", label: "machine switches" },
];

const stat = (value: string, label: string): El =>
  h(
    "div",
    {
      flexDirection: "column",
      flexGrow: 1,
      padding: "16px 20px",
      border: "1px solid #2a2f36",
      borderRadius: "12px",
    },
    h("div", { fontSize: "44px", color: "#ffffff" }, value),
    h("div", { fontSize: "20px", color: "#8b949e", marginTop: "4px" }, label),
  );

const card: El = h(
  "div",
  {
    flexDirection: "column",
    width: "1200px",
    height: "630px",
    padding: "40px",
    background: "#0b0d10",
    fontFamily: FONT_NAME,
    fontWeight: FONT_WEIGHT,
  },
  h(
    "div",
    {
      flexDirection: "column",
      flexGrow: 1,
      background: "#12161b",
      border: "1px solid #2a2f36",
      borderRadius: "16px",
      overflow: "hidden",
    },
    h(
      "div",
      {
        alignItems: "center",
        height: "52px",
        padding: "0px 20px",
        borderBottom: "1px solid #2a2f36",
        background: "#171c22",
      },
      ...["#ff5f57", "#febc2e", "#28c840"].map((c) =>
        h("div", {
          width: "14px",
          height: "14px",
          borderRadius: "7px",
          background: c,
          marginRight: "8px",
        }),
      ),
      h(
        "div",
        { marginLeft: "12px", fontSize: "20px", color: "#8b949e" },
        "buildbill  -  2026-11-15 to 2026-12-14",
      ),
    ),
    h(
      "div",
      { flexDirection: "column", flexGrow: 1, padding: "28px 36px" },
      h("div", { fontSize: "18px", color: "#8b949e", letterSpacing: "2px" }, "BUILD CPU"),
      h(
        "div",
        { alignItems: "flex-end", marginTop: "4px" },
        h("div", { fontSize: "92px", lineHeight: 1.1, color: "#ffffff" }, "12,480"),
        h(
          "div",
          { fontSize: "32px", color: "#8b949e", marginLeft: "14px", marginBottom: "14px" },
          "CPU minutes",
        ),
        h(
          "div",
          { fontSize: "32px", color: "#3fb950", marginLeft: "40px", marginBottom: "14px" },
          "est. $12.48 (estimate)",
        ),
      ),
      h(
        "div",
        { fontSize: "22px", color: "#8b949e", marginTop: "4px" },
        "Coverage: 1,204 of 1,230 builds had billing data (98%)",
      ),
      h(
        "div",
        { height: "26px", marginTop: "26px", borderRadius: "13px", overflow: "hidden" },
        ...kinds.map((k) =>
          h("div", { width: `${k.percent}%`, height: "26px", background: k.color }),
        ),
      ),
      h(
        "div",
        { marginTop: "12px", fontSize: "20px", color: "#c9d1d9" },
        ...kinds.map((k) =>
          h(
            "div",
            { alignItems: "center", marginRight: "32px" },
            h("div", {
              width: "12px",
              height: "12px",
              borderRadius: "6px",
              background: k.color,
              marginRight: "8px",
            }),
            `${k.label} ${k.percent}%`,
          ),
        ),
      ),
      h(
        "div",
        { marginTop: "26px" },
        ...counts.map((c, i) =>
          h("div", { flexGrow: 1, marginLeft: i === 0 ? "0px" : "16px" }, stat(c.value, c.label)),
        ),
      ),
    ),
  ),
  h(
    "div",
    { justifyContent: "space-between", marginTop: "16px", fontSize: "20px", color: "#8b949e" },
    h("div", {}, "npx buildbill"),
    h("div", { color: "#f0b429" }, "buildbill beta"),
  ),
);

const kebab = (s: string) => s.replace(/[A-Z]/g, (m) => `-${m.toLowerCase()}`);
const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const toHtml = (n: El | string): string =>
  typeof n === "string"
    ? esc(n)
    : `<${n.type} style="${Object.entries(n.props.style)
        .map(([k, v]) => `${kebab(k)}:${v}`)
        .join(";")}">${n.props.children.map(toHtml).join("")}</${n.type}>`;

const font = await readFile(FONT_FILE);

export async function renderSatori(): Promise<Buffer> {
  const [{ default: satori }, { Resvg }] = await Promise.all([
    import("satori"),
    import("@resvg/resvg-js"),
  ]);
  const svg = await satori(card, {
    ...CARD_SIZE,
    fonts: [{ name: FONT_NAME, data: font, weight: FONT_WEIGHT, style: "normal" }],
  });
  return new Resvg(svg, {
    fitTo: { mode: "width", value: CARD_SIZE.width },
    font: { loadSystemFonts: false },
  })
    .render()
    .asPng();
}

let takumi: import("@takumi-rs/core").Renderer | undefined;
export async function renderTakumi(): Promise<Buffer> {
  if (!takumi) {
    const { Renderer } = await import("@takumi-rs/core");
    takumi = new Renderer();
    await takumi.registerFont({
      name: FONT_NAME,
      data: font,
      weight: FONT_WEIGHT,
      style: "normal",
    });
  }
  return takumi.render(toHtml(card), CARD_SIZE);
}
