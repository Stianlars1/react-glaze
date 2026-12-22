import type {
  GlassGroupOptions,
  GlassOwnProps,
  LiquidGlassActionsProps,
  LiquidGlassGroupProps,
  LiquidGlassMenuProps,
  LiquidGlassSurfaceProps,
  RimLightSettings,
} from "react-glaze";

/**
 * What each prop does and when to change it. Types, defaults and ranges are
 * not written here: `pnpm llms:generate` reads them from the package. A new
 * prop without an entry fails the type check and the generator.
 */
export interface Note {
  effect: string;
  when: string;
}
type Notes<K extends PropertyKey> = Record<K, Note>;
type Added<T, Base> = Exclude<keyof T, keyof Base>;

const contour = "Contour only.";
const physical = "Physical renderer only.";

export const LIQUID_GLASS: Notes<keyof GlassOwnProps | "as"> = {
  as: {
    effect: "The native element that becomes the glass surface.",
    when: "Always choose the real one: button for an action, a for navigation. For nav, form or input, wrap or layer the glass instead.",
  },
  preset: {
    effect: "Starting values for all the material props below.",
    when: "Choose this first. Any prop you set yourself overrides it.",
  },
  shape: {
    effect: "The outline. circle and square also set a 1:1 aspect ratio.",
    when: "pill for controls, rounded for panels. Your own CSS border-radius also works.",
  },
  radius: {
    effect: "Corner radius in pixels. Only for shape=\"rounded\".",
    when: "To match your cards. For percentages or unequal corners, use CSS border-radius.",
  },
  width: {
    effect: "Sets the CSS width.",
    when: "Rarely. Ordinary CSS and padding do the same.",
  },
  height: {
    effect: "Sets the CSS height. Not together with width on circle and square.",
    when: "Rarely. Ordinary CSS and padding do the same.",
  },
  enabled: {
    effect: "Shows or hides the glass. The element and its content stay.",
    when: "To offer a setting without glass, or to test the fallback. It does not disable a button.",
  },
  getBackdrop: {
    effect: `Supplies the picture behind the glass as { image, bounds, revision }, or null to hide the glass. Called on every visible frame. ${contour} Needs contentMode="sharp".`,
    when: "When the background moves or changes while the glass is visible, such as a slider track. Paint every pixel, since transparent pixels become black. Raise revision when the pixels change. Keep the callback stable with useCallback.",
  },
  pressLift: {
    effect: `How much the glass grows while pressed, with a spring. At 1 it grows by 55%. ${contour} Needs as="button". The label and the click area keep their size. Off with reduced motion.`,
    when: "About 0.14 on a button with text, 1 on a button that is a slider thumb. Leave at 0 elsewhere.",
  },
  jelly: {
    effect: `Stretches the glass while it moves across the page. ${contour} Off with reduced motion.`,
    when: "About 0.2 on a surface people drag. It does not add the dragging.",
  },
  edgeLight: {
    effect: `Strength of the colored light along the side and the lower edge. ${contour}`,
    when: "Lower it when the edge distracts from small text. Raise it on large, decorative surfaces.",
  },
  rimLight: {
    effect: "Adds a thin white highlight that follows the mouse. true uses the defaults in the next table.",
    when: "For one or two important controls on desktop. Touch and reduced motion get a fixed light.",
  },
  roughness: {
    effect: "Blurs what is behind the glass.",
    when: "0.015 is clear, 0.1 to 0.25 is frosted. Raise it when a busy picture makes text hard to read.",
  },
  transmission: {
    effect: "How much of the background comes through. The rest is filled with color.",
    when: "For dark text on a light color. White at 0.45 with black text is safe over any picture.",
  },
  color: {
    effect: "Multiplies the background, and fills the part that transmission leaves out. Six-digit hex only.",
    when: "The glass never gets lighter than this color, so #707070 or darker is safe for white text.",
  },
  thickness: {
    effect: "How far the edge bends the background.",
    when: "Lower it to about 0.45 on small controls. With the default ior and depth, Contour bends no more above about 0.9.",
  },
  ior: {
    effect: "Refraction index. Bends the edge more, together with thickness.",
    when: "Rarely. Change thickness first. 1 gives no bending in Contour.",
  },
  depth: {
    effect: "Height of the curved edge. A higher value bends more.",
    when: "Rarely. Change thickness first.",
  },
  dispersion: {
    effect: "Splits colors at the edge, like a prism.",
    when: "0.005 to 0.02. Use 0 when color fringes disturb text or a brand color.",
  },
  shadowOpacity: {
    effect: "Strength of the shadow under the glass.",
    when: "Use 0 for a thumb, or when your own CSS makes the shadow. Raise it over a light background.",
  },
  exposure: {
    effect: "Brightness of the background seen through the glass.",
    when: "Slightly below 1 to calm a bright photo. For contrast, use color or transmission.",
  },
  envMapIntensity: {
    effect: "Strength of the white reflections along the rim.",
    when: "Lower it when the rim is too bright on a dark page.",
  },
  clearcoat: {
    effect: "Strength of the glossy top layer in the reflections.",
    when: "Lower it for a more matte edge.",
  },
  clearcoatRoughness: {
    effect: "Softens the glossy layer. In Contour it only makes the reflection weaker.",
    when: "Rarely.",
  },
  attenuationColor: {
    effect: "Color the light takes on inside the glass. Six-digit hex only.",
    when: "For a faint tint. In Contour it is only visible when attenuationDistance is close to 0.1. Use color for a clear tint.",
  },
  attenuationDistance: {
    effect: "How far light travels before it takes on attenuationColor. Lower is stronger.",
    when: "Only together with attenuationColor.",
  },
  lighting: {
    effect: "responsive moves the reflections with the position on the page. studio keeps them fixed.",
    when: "studio when several surfaces must look identical.",
  },
  optics: {
    effect: `smooth follows the CSS shape. reference uses the lens from the original study. ${physical}`,
    when: "Leave it to the optical presets.",
  },
  engine: {
    effect: "contour uses WebGPU, or WebGL2 when WebGPU is missing. physical is the older renderer.",
    when: "Only to keep a design from before 0.4.0.",
  },
  contentMode: {
    effect: "sharp keeps your content above the glass. refracted bends it too, and is experimental.",
    when: "Keep sharp for text and controls.",
  },
  maxDpr: {
    effect: "Upper limit for the pixel density of the glass.",
    when: "Lower it to about 1.5 on a very large surface that is slow. Below 1 looks pixelated.",
  },
  onReady: {
    effect: "Called when the glass is first drawn, and again after recovery.",
    when: "To fade something in. Never hide content while you wait for it.",
  },
  onError: {
    effect: "Called when the copy or the drawing fails. The glass is hidden and the element stays.",
    when: "For logging. Your CSS background is the fallback. This replaces the native onError of the element, so leave the native type out when you pass props on.",
  },
  onMetrics: {
    effect: "Reports counters about twice per second, including which backend is used.",
    when: "While measuring. Leave it out in production.",
  },
};

export const RIM_LIGHT: Notes<keyof RimLightSettings> = {
  mode: {
    effect: "pointer follows the mouse. static stays at the upper left.",
    when: "static for a calm edge.",
  },
  onLeave: {
    effect: "return goes back to the upper left. hold keeps the last direction.",
    when: "hold when the pointer often moves between nearby controls.",
  },
  strength: {
    effect: "Opacity of the highlight.",
    when: "Lower it over light pictures.",
  },
  width: {
    effect: "Width of the highlight in pixels.",
    when: "About 1 on small controls.",
  },
  reach: {
    effect: "How far from the surface the mouse still affects it, in pixels.",
    when: "Lower it when several lit surfaces are close together.",
  },
  response: {
    effect: "How slowly the light follows the mouse, in seconds.",
    when: "Rarely.",
  },
};

export const GROUP_OPTIONS: Notes<keyof GlassGroupOptions> = {
  material: {
    effect: "Material props for all surfaces in the group, including preset and enabled. These components always use the physical renderer.",
    when: "To match the rest of the page. Contour props such as edgeLight are not available here.",
  },
  motion: {
    effect: "{ duration, bounce }. Duration in milliseconds from 100 to 3000, default 500. Bounce from 0 to 1, default 0.5.",
    when: "Shorter and with less bounce for tools people use often.",
  },
  connection: {
    effect: "Distance in pixels at which nearby surfaces melt together.",
    when: "0 keeps them separate.",
  },
  refraction: {
    effect: "Multiplies the material's thickness.",
    when: "0 removes the bending and keeps the light.",
  },
  reducedMotion: {
    effect: "Forces reduced motion. The system setting is always respected.",
    when: "When your app has its own motion setting.",
  },
  backdrop: {
    effect: "Ref to the element behind the group. Without it, the nearest opaque ancestor is used.",
    when: "When the wrong background shows in the glass.",
  },
  onReady: { effect: "Called when the glass is drawn.", when: "For testing or a fade." },
  onError: {
    effect: "Called when drawing fails. The native buttons stay usable.",
    when: "For logging.",
  },
  onPlaybackUpdate: {
    effect: "Reports time and state of the animation, up to once per frame.",
    when: "Only for animation tools.",
  },
};

export const MENU_PROPS: Notes<
  Exclude<Added<LiquidGlassMenuProps, GlassGroupOptions>, "ref">
> = {
  label: { effect: "Accessible name of the trigger. Required.", when: "Always." },
  items: {
    effect: "Up to six actions: { id, label, icon?, content?, disabled?, onSelect? }. Required.",
    when: "Always. Icons and content must not contain links or buttons.",
  },
  trigger: { effect: "Content of the trigger, not a button.", when: "To replace the default symbol." },
  open: { effect: "Open state controlled by you.", when: "Together with onOpenChange." },
  defaultOpen: { effect: "Open state at first render.", when: "When the component keeps its own state." },
  onOpenChange: { effect: "Called when the menu wants to open or close.", when: "With open, or to react to changes." },
  triggerSize: { effect: "Diameter of the trigger in pixels.", when: "To match nearby controls." },
  appearance: { effect: "Shows icons, or icons with labels.", when: "labels when an icon can be misunderstood." },
  direction: { effect: "The side the actions open toward. It adapts when there is no room.", when: "To keep important content visible." },
  className: { effect: "Class on the root.", when: "For placement." },
  style: { effect: "Style on the root.", when: "For placement." },
  triggerClassName: { effect: "Class on the trigger.", when: "For text and color." },
  itemClassName: { effect: "Class on each action.", when: "For text and color." },
  disabled: { effect: "Disables the trigger.", when: "When no action is available." },
  externalControls: {
    effect: "Ref to one element whose controls do not close the menu.",
    when: "For a toolbar that operates the menu.",
  },
  boundary: {
    effect: "Ref to an element the menu must fit inside. Default is the visible page.",
    when: "Inside a preview or a map.",
  },
};

export const ACTIONS_PROPS: Notes<
  Added<LiquidGlassActionsProps, LiquidGlassMenuProps>
> = {
  layout: { effect: "Arrangement of the actions.", when: "row in toolbars, fan in a corner." },
  distance: { effect: "Moves all actions away from the trigger, in pixels. Negative is closer.", when: "To fine-tune the spacing." },
  actionSize: { effect: "Size of each action in pixels. Labels can make it wider.", when: "Keep at least 44 for touch." },
};

export const GROUP_PROPS: Notes<
  "width" | "height" | "surfaces" | "initialSurfaces" | "onFrame" | "onMotionComplete"
> = {
  width: { effect: "Width of the group in pixels. Required.", when: "Always." },
  height: { effect: "Height of the group in pixels. Required.", when: "Always." },
  surfaces: {
    effect: "Up to eight { id, x, y, width, height, radius? }. x and y are the center in pixels. Required.",
    when: "Change the values to animate. Width and height 0 hide a surface.",
  },
  initialSurfaces: { effect: "Where the first animation starts.", when: "For an entrance." },
  onFrame: { effect: "Called with the geometry of each frame.", when: "To move something along with the glass." },
  onMotionComplete: { effect: "Called when the animation ends.", when: "To continue a sequence." },
} satisfies Partial<Record<keyof LiquidGlassGroupProps, Note>>;

export const SURFACE_PROPS: Notes<"as" | "surfaceId" | "contentScale"> = {
  as: { effect: "The native element of the surface.", when: "button for actions." },
  surfaceId: { effect: "The id of the geometry in surfaces. Required.", when: "Always." },
  contentScale: {
    effect: "follow scales the content with the glass. fixed keeps its final size.",
    when: "fixed for text.",
  },
} satisfies Partial<Record<keyof LiquidGlassSurfaceProps, Note>>;
