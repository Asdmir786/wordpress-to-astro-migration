import { Check } from "lucide-react";
import { defaultContent, type Theme } from "./content";

const presets = [
  { name: "Sage", accent: defaultContent.theme.accent, paper: defaultContent.theme.paper, font: defaultContent.theme.font },
  { name: "Clay", accent: "#833e2a", paper: "#faf0e4", font: "literary" },
  { name: "Slate", accent: "#29435f", paper: "#f4f5f8", font: "modern" },
] as const;

const fontNames = { classic: "Classic serif", modern: "Modern sans", literary: "Literary serif" };
const logos = { house: "House", monogram: "Initials", wordmark: "Name only" };

interface Props {
  theme: Theme;
  onChange: (patch: Partial<Theme>) => void;
}

export default function Appearance({ theme, onChange }: Props) {
  return (
    <>
      <fieldset className="control-grouping">
        <legend>Style presets</legend>
        <div className="three-options">
          {presets.map(({ name, accent, paper, font }) => {
            const active = theme.accent === accent && theme.paper === paper && theme.font === font;
            return (
              <button key={name} type="button" className="style-choice" aria-pressed={active}
                onClick={() => onChange({ accent, paper, font })}>
                <span className="type-sample" data-font={font} style={{ color: accent, background: paper }} aria-hidden="true">
                  Aa
                  {active && <Check size={14} strokeWidth={2.5} />}
                </span>
                {name}
              </button>
            );
          })}
        </div>
      </fieldset>
      <fieldset className="control-grouping">
        <legend>Light theme colors</legend>
        {(["accent", "paper"] as const).map((key) => (
          <label key={key} className="color-line">
            {key === "accent" ? "Buttons and links" : "Page background"}
            <span className="color-value">
              <input type="color" value={theme[key]} onChange={(e) => onChange({ [key]: e.currentTarget.value })} />
              <span aria-hidden="true">{theme[key].toUpperCase()}</span>
            </span>
          </label>
        ))}
      </fieldset>
      <div className="field">
        <label htmlFor="heading-style">Heading style</label>
        <select id="heading-style" data-font={theme.font} value={theme.font}
          onChange={(e) => onChange({ font: e.currentTarget.value as Theme["font"] })}>
          {Object.entries(fontNames).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
        </select>
      </div>
      <fieldset className="control-grouping">
        <legend>Logo</legend>
        <div className="three-options">
          {(Object.keys(logos) as Theme["logo"][]).map((key) => (
            <button key={key} className="style-choice" aria-pressed={theme.logo === key}
              onClick={() => onChange({ logo: key })} type="button">
              <span className="logo-sample" data-mark={key} aria-hidden="true">
                {key === "house" && <span className="house-mark"><span /></span>}
                {key === "monogram" && "SH"}
                {key === "wordmark" && "Sablefern"}
              </span>
              {logos[key]}
            </button>
          ))}
        </div>
      </fieldset>
    </>
  );
}
