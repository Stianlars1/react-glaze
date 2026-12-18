import { StudioSelect } from "../components/StudioSelect";
import { StudioDetails } from "./StudioDetails";
import { ShapeControls } from "./ShapeControls";
import { RimLightControls } from "./RimLightControls";
import { Slider } from "./Slider";
import type { GlassSettings, GlassPreset } from "react-glaze";
import type { StudioState } from "./config";

interface Props {
  state: StudioState;
  onPreset: (preset: GlassPreset) => void;
  onReset: () => void;
  setState: React.Dispatch<React.SetStateAction<StudioState>>;
}
export function Controls({ state, setState, onPreset, onReset }: Props) {
  const set = <K extends keyof GlassSettings>(
    key: K,
    value: GlassSettings[K],
  ) => setState((s) => ({ ...s, settings: { ...s.settings, [key]: value } }));
  const slider = (
    label: string,
    key: keyof GlassSettings,
    min: number,
    max: number,
    step: number,
    unit = "",
  ) => (
    <Slider
      key={key}
      label={label}
      value={state.settings[key] as number}
      min={min}
      max={max}
      step={step}
      unit={unit}
      onChange={(value) => set(key, value)}
    />
  );
  return (
    <aside className="inspector" aria-label="Settings">
      <div className="inspector-title">
        <h2>Material</h2>
        <button type="button" className="text-button" onClick={onReset}>
          Reset
        </button>
      </div>
      <div className="preset-control">
        <label htmlFor="preset">Preset</label>
        <div>
          <StudioSelect
            id="preset"
            value={state.preset}
            onValueChange={(next) => onPreset(next as GlassPreset)}
            options={[
              ["liquid", "Liquid"],
              ["slider-study", "Slider Study"],
              ["prism", "Prism"],
              ["reference", "Studio glass"],
              ["optical-type", "Optical Type"],
              ["optical-flow", "Optical Flow"],
              ["quiet", "Quiet"],
              ["frosted", "Frosted"],
            ]}
          />
        </div>
      </div>
      <div className="control-section">
        <div className="select-row">
          <label htmlFor="engine">Renderer</label>
          <StudioSelect
            id="engine"
            value={state.settings.engine}
            onValueChange={(next) =>
              set("engine", next as GlassSettings["engine"])
            }
            options={[
              ["contour", "Contour"],
              ["physical", "Physical (classic)"],
            ]}
          />
        </div>
        {state.settings.engine === "contour" && (
          <>
            {slider("Edge light", "edgeLight", 0, 2, 0.05)}
            {slider("Jelly", "jelly", 0, 1, 0.01)}
            {(state.example === "button" || state.example === "landing-pill") &&
              slider("Press lift", "pressLift", 0, 1, 0.01)}
            <p className="control-note">
              Drag to see the trailing edge. Press lift works on buttons.
            </p>
          </>
        )}
        <div className="select-row">
          <label htmlFor="lighting">Reflections</label>
          <StudioSelect
            id="lighting"
            value={state.settings.lighting}
            onValueChange={(next) =>
              set("lighting", next as GlassSettings["lighting"])
            }
            options={[
              ["studio", "Original studio"],
              ["responsive", "Responsive"],
            ]}
          />
        </div>

        {slider("Thickness", "thickness", 0, 3, 0.01)}
        {slider("Refraction (IOR)", "ior", 1, 2.2, 0.01)}
        <label className="color-row" htmlFor="tint">
          <span>Tint</span>
          <span>
            <input
              id="tint"
              type="color"
              value={state.settings.attenuationColor}
              onChange={(e) => set("attenuationColor", e.target.value)}
            />
            <output aria-hidden="true">
              {state.settings.attenuationColor.toUpperCase()}
            </output>
          </span>
        </label>
      </div>
      <StudioDetails className="control-details" title="Shape and size">
        <div className="control-section">
          <ShapeControls state={state} setState={setState} />
        </div>
      </StudioDetails>
      <StudioDetails className="control-details" title="Rim light">
        <RimLightControls state={state} setState={setState} />
      </StudioDetails>
      <StudioDetails
        className="control-details"
        title="Content and interaction"
      >
        <div className="control-section">
          <div className="select-row">
            <label htmlFor="example">Example</label>
            <StudioSelect
              id="example"
              value={state.example}
              onValueChange={(next) =>
                setState((s) => ({
                  ...s,
                  example: next as StudioState["example"],
                }))
              }
              options={[
                ["landing-pill", "Landing pill"],
                ["button", "Simple button"],
                ["card", "Mixed HTML"],
                ["type", "Typography"],
                ["empty", "Empty surface"],
              ]}
            />
          </div>
          <div className="select-row">
            <label htmlFor="content-mode">Content mode</label>
            <StudioSelect
              id="content-mode"
              value={state.settings.contentMode}
              onValueChange={(next) =>
                set("contentMode", next as GlassSettings["contentMode"])
              }
              options={[
                ["sharp", "Sharp foreground"],
                ["refracted", "Refracted content"],
              ]}
            />
          </div>
          <p className="control-note">
            All examples use the same component. Refracted content is
            experimental; hit areas still follow the original DOM layout.
          </p>
        </div>
      </StudioDetails>
      <StudioDetails className="control-details" title="Advanced material">
        <div className="control-section">
          {state.settings.engine === "physical" && (
            <div className="select-row">
              <label htmlFor="optics">Refraction model</label>
              <StudioSelect
                id="optics"
                value={state.settings.optics}
                onValueChange={(next) =>
                  set("optics", next as GlassSettings["optics"])
                }
                options={[
                  ["smooth", "Smooth"],
                  ["reference", "Optical Type"],
                ]}
              />
            </div>
          )}
          {slider("Roughness", "roughness", 0, 0.6, 0.005)}
          {slider("Transmission", "transmission", 0, 1, 0.01)}
          {slider("Dispersion", "dispersion", 0, 0.2, 0.001)}
          {slider("Geometry depth", "depth", 0.04, 1, 0.01)}
          {slider("Clearcoat", "clearcoat", 0, 1, 0.01)}
          {slider("Clearcoat roughness", "clearcoatRoughness", 0, 1, 0.01)}
          {slider("Attenuation distance", "attenuationDistance", 0.1, 50, 0.1)}
          {slider("Environment intensity", "envMapIntensity", 0, 3, 0.05)}
          {slider("Exposure", "exposure", 0.25, 2, 0.05)}
          {slider("Shadow opacity", "shadowOpacity", 0, 0.5, 0.01)}
          {slider("Max DPR", "maxDpr", 0.5, 2, 0.25)}
          <label className="color-row" htmlFor="glass-color">
            <span>Glass color</span>
            <input
              id="glass-color"
              type="color"
              value={state.settings.color}
              onChange={(e) => set("color", e.target.value)}
            />
          </label>
          <p className="control-note">
            Optical Type includes the original lens, material and volume-ray
            model. Shape, proportions and background also affect the appearance.
          </p>
        </div>
      </StudioDetails>
    </aside>
  );
}
