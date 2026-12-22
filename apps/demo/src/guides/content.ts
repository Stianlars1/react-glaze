import type { GlassPreset } from "react-glaze";

/**
 * The words shared by /guides, llms-full.txt and the tests. The code comes
 * from src/recipes. Run `pnpm llms:generate` after a change.
 */

export const INTRODUCTION =
  "Copy a control, change the text and keep the native element. Every example on this page runs from the code shown under it.";

export const RULES = [
  "Give the glass something to bend. It copies the nearest ancestor with an opaque background color, so put the control over a photo, gradient or colored content inside a bounded, opaque element.",
  "Use glass for the few controls that float above the content: a bar, a button, a slider thumb. Keep the content itself solid.",
  "Do not put glass on glass. One surface does not see another, so the lower one disappears inside the upper one.",
  "Give each surface its own readable CSS background. It shows before the glass is drawn and when WebGPU and WebGL2 are missing. The glass covers it when it is ready.",
  "Use the real element: button, a, input, nav. The glass is decoration on it.",
];

export const AVOID = [
  "Long text, tables and forms. Use a solid surface.",
  "A plain, single-color background. There is nothing to bend, and a CSS background looks the same for free.",
  "Many surfaces at once, such as every row in a list. Each one is drawn separately.",
  "Behind video, an iframe or a cross-origin image without CORS. The browser does not let the glass read those pixels.",
  "On a surface with rotation, skew or perspective. The picture in the glass is then misaligned.",
  "A page-wide sticky bar over a very long page, unless you have tested it on a phone. The glass then has to copy the whole page.",
];

/** Three looks that cover most Apple-style interfaces. */
export const LOOKS = [
  {
    name: "Regular, light",
    props: 'preset="frosted" transmission={0.5}',
    text: "#111",
    use: "Buttons, links and bars. Half of what you see is white, so #111 text keeps a contrast of at least 4.5:1 over any picture. Use 0.4 when the surface also carries a selection fill or small text.",
  },
  {
    name: "Regular, dark",
    props: 'preset="frosted" color="#737373"',
    text: "#fff",
    use: "The same controls in a dark interface. The gray darkens the picture enough for white text. Keep the text away from the bright rim.",
  },
  {
    name: "Clear",
    props: 'preset="liquid"',
    text: "large and bold, or none",
    use: "Over photos, for a symbol or a short, large label. Clear glass does not protect contrast. Check it against your lightest and darkest picture.",
  },
];

export const PRESET_NOTES = {
  liquid: "The default. Clear glass with light that follows its position.",
  "slider-study": "The thumb of a slider or switch. liquid as a pill, without a shadow.",
  prism: "liquid with stronger color separation and edge light. Best on large, decorative surfaces.",
  quiet: "liquid with less bending and a softer shadow. For small, secondary controls.",
  frosted: "Blurred glass. The starting point for anything with text on it.",
  reference: "The look from before 0.4.0, drawn by the physical renderer. Only for keeping an old design.",
  "optical-type": "A physical lens with studio light. For large type and artwork.",
  "optical-flow": "The same lens with light that follows its position.",
} satisfies Record<GlassPreset, string>;

export interface Recipe {
  id: string;
  title: string;
  component: string;
  example: string;
  scene: "photo" | "surface";
  summary: string;
  notes: readonly string[];
  avoid: string;
}

export const RECIPES: readonly Recipe[] = [
  {
    id: "button",
    title: "Button",
    component: "GlassButton",
    example: "ButtonExample",
    scene: "photo",
    summary: "A floating action over a photo or map. It lifts when pressed.",
    notes: [
      "pressLift needs as=\"button\". Use about 0.14 for a button with text. The glass grows, the label and the click area do not.",
      "Reduced motion turns the lift off by itself.",
      "For a submit button, pass type=\"submit\".",
    ],
    avoid:
      "On a plain page, for the main action of a form, or for a destructive action. Use a solid button there.",
  },
  {
    id: "link",
    title: "Link",
    component: "GlassLink",
    example: "LinkExample",
    scene: "photo",
    summary: "The same pill for navigation. It is a real link with an address.",
    notes: [
      "Do not set pressLift on a link. It has no effect outside a button.",
      "With a router link such as next/link, put the glass inside it: <Link href=\"/places\"><LiquidGlass as=\"span\">Places</LiquidGlass></Link>. Move the class name to the span, and use .link:hover and a:focus-visible > .link for the states.",
    ],
    avoid: "Inside a paragraph. Use an ordinary text link.",
  },
  {
    id: "slider",
    title: "Slider",
    component: "GlassSlider",
    example: "SliderExample",
    scene: "surface",
    summary:
      "White at rest and clear glass while you hold it, like the slider in iOS 26. An invisible native range input does the work.",
    notes: [
      "Arrow keys, Home, End, touch, forms and screen readers come from the input.",
      "The thumb is 37 by 24 pixels and grows by 55% while held. CSS does the lift, because pressLift only listens to a button.",
      "getBackdrop draws the track for the glass. The automatic copy of the page is always a few frames late, and the blue part would trail behind the thumb.",
      "Set surface to the solid color behind the slider. Transparent pixels become black in the glass.",
      "For glass at rest too, remove the cover element.",
    ],
    avoid:
      "Directly on a photo. This recipe needs a solid color behind it. Put the slider on a solid card.",
  },
  {
    id: "switch",
    title: "Switch",
    component: "GlassSwitch",
    example: "SwitchExample",
    scene: "surface",
    summary:
      "The same thumb on a native checkbox. The label is part of the click area.",
    notes: [
      "Space, forms and screen readers come from the checkbox. role=\"switch\" makes it read as on or off.",
      "The track does not change while the thumb is held, so the automatic copy is fast enough and getBackdrop is not needed.",
      "Give the switch a solid parent, such as a card or a settings row.",
    ],
    avoid:
      "In long settings lists with dozens of switches. Use the CSS without the glass thumb, since it looks the same at rest.",
  },
  {
    id: "navbar",
    title: "Navbar pill",
    component: "GlassNavbar",
    example: "NavbarExample",
    scene: "photo",
    summary:
      "One glass surface that holds ordinary links. The current page has a plain fill.",
    notes: [
      "nav is not a value for as, so wrap the glass in a nav element.",
      "aria-current marks the page for screen readers and for the style.",
      "The pill is sticky and stays inside its parent. Place it as a direct child of the section it should follow.",
      "With a client router, replace the a element with the router's link.",
    ],
    avoid:
      "With more than about five items, or when the labels do not fit on a phone. Use LiquidGlassMenu instead.",
  },
  {
    id: "panel",
    title: "Card or panel",
    component: "GlassPanel",
    example: "PanelExample",
    scene: "photo",
    summary: "A short card over a photo or map, with a solid button in it.",
    notes: [
      "Leave jelly and pressLift at 0. A panel should not move when you touch it.",
      "The corner of the button is the panel radius minus the padding: 28 - 20 = 8. The curves then follow each other.",
      "A lower transmission makes the panel whiter. 0.4 suits body text.",
    ],
    avoid:
      "For cards in a feed, dialogs with forms, or more than a few lines of text. Use a solid surface.",
  },
];
