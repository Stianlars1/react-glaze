import type { GlassPreset } from "react-glaze";
import type { LookName } from "../recipes/looks";

/**
 * The words shared by /guides, llms-full.txt and the tests. The code comes
 * from src/recipes. Run `pnpm llms:generate` after a change.
 */

export const INTRODUCTION =
  "Copy a control, change the text and keep the native element. Every example on this page runs from the code shown under it.";

export const RULES = [
  "Give the glass something to bend. It copies the nearest ancestor with an opaque background color, so put the control over a photo, gradient or colored content inside a bounded, opaque element. One such element can hold several controls.",
  "Use glass for the few controls that float above the content: a bar, a button, a slider thumb. Keep the content itself solid.",
  "Do not put glass on glass. One surface does not see another, so the lower one disappears inside the upper one. A sticky bar that passes over other glass while the page scrolls is fine.",
  "Give each surface its own readable CSS background. It shows before the glass is drawn and when WebGPU and WebGL2 are missing. The glass covers it when it is ready.",
  "Use the real element: button, a, input, nav. The glass is decoration on it.",
];

export const AVOID = [
  "Long text, tables and forms. Use a solid surface.",
  "A plain, single-color background. There is nothing to bend, and a CSS background looks the same for free.",
  "Many surfaces at once, such as every row in a list. Each one is drawn separately.",
  "Over an iframe or a cross-origin image without CORS, because the browser does not let the glass read those pixels. Over video the glass only shows a still picture.",
  "On a surface with rotation, skew or perspective. The picture in the glass is then misaligned.",
  "A page-wide sticky bar over a very long page, such as an endless feed, unless you have tested it on a phone. The glass has to copy the whole page. A page of a few screens is fine.",
];

/** What each look in recipes/looks.ts is for. */
export const LOOK_NOTES = {
  daylight: {
    title: "Daylight",
    use: "White frosted glass with dark text. The usual choice in a light interface.",
  },
  midnight: {
    title: "Midnight",
    use: "Smoked glass with white text. The same controls in a dark interface.",
  },
  cobalt: {
    title: "Cobalt",
    use: "Blue glass. For the one action that matters most.",
  },
  ember: {
    title: "Ember",
    use: "Burnt orange glass. Shows how to use a dark brand color with white text.",
  },
  mint: {
    title: "Mint",
    use: "Pale green glass. Shows how to use a light brand color with dark text.",
  },
  crystal: {
    title: "Crystal",
    use: "Clear glass that keeps the photo sharp. For symbols and short, bold labels.",
  },
} satisfies Record<LookName, { title: string; use: string }>;

export const LOOK_RULES = [
  "A look is one object: glass holds the props for LiquidGlass, colors holds CSS variables for the text, the fallback and the parts beside the glass. Every recipe takes it as look.",
  "White text: choose a glass color that already gives white 4.5:1, such as #707070 or darker. The glass multiplies the picture with its color, so it never gets lighter than that color. This works over any photo. Leave transmission at 1 or lower it for a stronger color.",
  "Dark text: choose a light glass color and lower transmission, because the part it leaves out is filled with the color. White at 0.45 keeps black text above 4.5:1 even over black.",
  "frosted has transmission 1 until you set it.",
  "A selection fill changes the contrast too. The looks have one that is checked with the text on it.",
  "The edge of the glass has bright reflections that no color controls. Keep text at least 10 pixels away from it.",
  "To follow a light and dark theme, choose the look in your own code: look={dark ? LOOKS.midnight : LOOKS.daylight}. The glass does not read prefers-color-scheme. Every recipe is daylight until you pass a look.",
  "enabled: false in glass turns the glass off in every control that has the look. Use it to test the fallback, or for a setting in your app.",
  "The solid colors come from one brand color through the npm package tintful. To make looks from your own color, enter it on https://react-glaze.app/guides, or run brandLooks from the file brand-looks.ts in https://react-glaze.app/llms-full.txt in a build script. Choose AA (4.5:1) or AAA (7:1).",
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
  /** One line with the control, to paste after the files are in place. */
  line: string;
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
    line: `<GlassButton look={LOOKS.daylight}>Save place</GlassButton>`,
    scene: "photo",
    summary: "A floating action over a photo or map. It lifts when pressed.",
    notes: [
      "pressLift needs as=\"button\". Use about 0.14 for a button with text. The glass grows, the label and the click area do not.",
      "Reduced motion turns the lift off by itself.",
      "round makes a circle for one icon. It needs an aria-label, because the icon has no text.",
      "For a toggle, either keep the label and set aria-pressed, or change the label. Not both, or a screen reader says it twice.",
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
    line: `<GlassLink look={LOOKS.daylight} href="/places">All places</GlassLink>`,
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
    line: `<GlassSlider look={LOOKS.daylight} label="Volume" value={volume} onValueChange={setVolume} />`,
    scene: "surface",
    summary:
      "White at rest and clear glass while you hold it, like the slider in iOS 26. An invisible native range input does the work.",
    notes: [
      "Arrow keys, Home, End, touch, forms and screen readers come from the input.",
      "The thumb is 37 by 24 pixels and grows by 55% while held. CSS does the lift, because pressLift only listens to a button.",
      "getBackdrop draws the track for the glass. The automatic copy of the page is always a few frames late, and the blue part would trail behind the thumb.",
      "The glass must know the solid color behind the slider. It uses --card from the look. If your card has another color, pass it as surface.",
      "label is only for screen readers. Put your own text beside the slider, as in the example.",
      "Pass valueText when the number alone says too little. From 0 to 100: `${value}%`. From 0 to 1: `${Math.round(value * 100)}%`.",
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
    line: `<GlassSwitch look={LOOKS.daylight} label="Wi-Fi" checked={wifi} onCheckedChange={setWifi} />`,
    scene: "surface",
    summary:
      "The same thumb on a native checkbox. The label is part of the click area.",
    notes: [
      "Space, forms and screen readers come from the checkbox. role=\"switch\" makes it read as on or off.",
      "The track does not change while the thumb is held, so the automatic copy is fast enough and getBackdrop is not needed.",
      "Give the switch a solid parent, such as a card or a settings row. --card and --text in the look are made for it.",
      "It turns on a tap or a click. Dragging the thumb does not move it, unlike the switch in iOS.",
    ],
    avoid:
      "In long settings lists with dozens of switches. Use the CSS without the glass thumb, since it looks the same at rest.",
  },
  {
    id: "navbar",
    title: "Navbar pill",
    component: "GlassNavbar",
    example: "NavbarExample",
    line: `<GlassNavbar look={LOOKS.daylight} label="Main" items={items} current="/" />`,
    scene: "photo",
    summary:
      "One glass surface that holds ordinary links. The current page has a plain fill.",
    notes: [
      "nav is not a value for as, so wrap the glass in a nav element.",
      "aria-current marks the page for screen readers and for the style.",
      "The pill is sticky while its parent is on screen, so the parent must be taller than the pill. No element between it and the page may have overflow: hidden, auto or scroll. GlassScene uses overflow: clip for this reason.",
      "To keep the pill on screen after the photo has scrolled away, put it before the scene instead of inside it. Give both one parent with an opaque background, and pull the scene up under the pill with margin-top: -52px, which is the height of the pill.",
      "Set scroll-padding-top: 88px on html, so that a focused element does not end up under the pill.",
      "It follows the scroll of the page. A scrolling box inside the page is not supported.",
      "With a client router, replace the a element with the router's link.",
    ],
    avoid:
      "With more than about five items, or when the labels do not fit on a phone. Use a solid menu button that opens a list of links.",
  },
  {
    id: "panel",
    title: "Card or panel",
    component: "GlassPanel",
    example: "PanelExample",
    line: `<GlassPanel look={LOOKS.daylight} title="Funningur">A village between green hills.</GlassPanel>`,
    scene: "photo",
    summary: "A short card over a photo or map, with a solid button in it.",
    notes: [
      "The title is an h3. Change it to the level that fits your page.",
      "Leave jelly and pressLift at 0. A panel should not move when you touch it.",
      "The corner of the button is the panel radius minus the padding: 28 - 20 = 8. The curves then follow each other.",
      "For more body text, lower transmission in the look. The panel gets closer to a solid color.",
    ],
    avoid:
      "For cards in a feed, dialogs with forms, or more than a few lines of text. Use a solid surface.",
  },
];
