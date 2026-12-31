import { ChevronDown, Check } from "lucide-react";

export function Choice({label, value, options, onChange, disabled}){
  return (
    <label className="pf-field">
      {label}
      <span className="pf-choice">
        <select aria-label={label} value={value} onChange={e=>onChange(e.target.value)} disabled={disabled}>
          {Object.entries(options).map(([key, title])=><option key={key} value={key}>{title}</option>)}
        </select>
        <ChevronDown/>
      </span>
    </label>
  );
}

export function Toggle({label, checked, onChange, disabled, description}){
  return (
    <label className="pf-toggle">
      <span>{label}{description && <small>{description}</small>}</span>
      <input type="checkbox" role="switch" aria-label={label} checked={checked} disabled={disabled}
        onChange={event=>onChange(event.target.checked)}/>
    </label>
  );
}

export function Slider({label, value, onChange, min, max, step=1, unit="px", disabled}){
  return (
    <label className="pf-field">
      <span>{label}<span className="pf-value">
        {unit === "%" ? Math.round(value * 100) : unit === "×" ? Number(value).toFixed(2) : value}{unit}
      </span></span>
      <input type="range" aria-label={label} min={min} max={max} step={step} value={value} disabled={disabled}
        onChange={e=>onChange(Number(e.target.value))}/>
    </label>
  );
}

export function Options({label, value, options, onChange, disabled, previews=false}){
  return (
    <div className="pf-field">
      <span className="pf-heading">{label}{previews && <span>Live preview</span>}</span>
      <div className={previews ? "pf-themes" : "pf-options"} role="group" aria-label={label}>
        {options.map(({id, title, icon:Icon, background})=>(
          <button type="button" key={id} disabled={disabled} aria-pressed={value === id}
            onClick={()=>onChange(id)} data-kind={id}>
            {previews && <span style={{background}}>{value === id && <Check/>}</span>}
            {Icon && <Icon/>}{title}
          </button>
        ))}
      </div>
    </div>
  );
}
