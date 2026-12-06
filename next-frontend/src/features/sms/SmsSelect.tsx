"use client";

import { useEffect, useId, useLayoutEffect, useRef, useState, type CSSProperties, type KeyboardEvent } from "react";
import { createPortal } from "react-dom";
import { FiCheck, FiChevronDown, FiGlobe } from "react-icons/fi";
import ObserverIcon from "@/features/observer-reports/ObserverIcon";

type Option = { value: string; label: string; icon?: string };
type Props = { label: string; ariaLabel?: string; icon: string; value: string; options: Option[]; onChange: (value: string) => void; className?: string };
const SelectIcon = ({ name }: { name: string }) => name === "languages" ? <FiGlobe aria-hidden="true" /> : <ObserverIcon name={name} />;

export default function SmsSelect({ label, ariaLabel = label, icon, value, options, onChange, className = "" }: Props) {
  const id = useId(), root = useRef<HTMLDivElement>(null), trigger = useRef<HTMLButtonElement>(null), menu = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false), [active, setActive] = useState(0), [placement, setPlacement] = useState<CSSProperties>({});
  const search = useRef({ text: "", time: 0 });
  const selected = Math.max(0, options.findIndex(option => option.value === value));
  const show = (index = selected) => { setActive(index); setOpen(true); };
  const choose = (index: number) => { onChange(options[index].value); setOpen(false); trigger.current?.focus(); };

  useLayoutEffect(() => {
    if (!open) return;
    const position = () => {
      const bounds = trigger.current?.getBoundingClientRect();
      if (!bounds) return;
      const below = window.innerHeight - bounds.bottom - 16, above = bounds.top - 16;
      const up = below < Math.min(280, options.length * 48 + 16) && above > below;
      const width = Math.min(Math.max(bounds.width, 220), window.innerWidth - 24);
      setPlacement({ position: "fixed", width, left: Math.max(12, Math.min(bounds.left, window.innerWidth - width - 12)), ...(up ? { bottom: window.innerHeight - bounds.top + 8 } : { top: bounds.bottom + 8 }), maxHeight: Math.max(48, Math.min(280, up ? above : below)) });
    };
    position();
    window.addEventListener("resize", position);
    window.addEventListener("scroll", position, true);
    return () => { window.removeEventListener("resize", position); window.removeEventListener("scroll", position, true); };
  }, [open, options.length]);
  useEffect(() => {
    if (!open) return;
    const outside = (event: PointerEvent) => { if (event.target instanceof Node && !root.current?.contains(event.target) && !menu.current?.contains(event.target)) setOpen(false); };
    document.addEventListener("pointerdown", outside);
    return () => document.removeEventListener("pointerdown", outside);
  }, [open]);
  const keydown = (event: KeyboardEvent<HTMLButtonElement>) => {
    const key = event.key;
    if (key === "Tab" || key === "Escape") { setOpen(false); if (key === "Escape") event.preventDefault(); return; }
    if (["ArrowDown", "ArrowUp", "Home", "End", "Enter", " "].includes(key)) {
      event.preventDefault();
      if (key === "Enter" || key === " ") { if (open) choose(active); else show(); }
      else if (key === "Home" || key === "End") show(key === "Home" ? 0 : options.length - 1);
      else if (!open) show();
      else setActive(index => (index + (key === "ArrowDown" ? 1 : -1) + options.length) % options.length);
      return;
    }
    if (key.length === 1 && !event.ctrlKey && !event.altKey && !event.metaKey) {
      const now = Date.now(); search.current = { text: (now - search.current.time < 700 ? search.current.text : "") + key.toLowerCase(), time: now };
      const index = options.findIndex(option => option.label.toLowerCase().startsWith(search.current.text));
      if (index >= 0) show(index);
    }
  };
  return <div ref={root} className={`sms-select-field ${className}`}>
    <label id={`${id}-label`} htmlFor={`${id}-trigger`}>{label}</label>
    <button ref={trigger} id={`${id}-trigger`} type="button" className="sms-select-trigger" role="combobox" aria-label={ariaLabel} aria-haspopup="listbox" aria-expanded={open} aria-controls={open ? `${id}-list` : undefined} aria-activedescendant={open ? `${id}-option-${active}` : undefined} onClick={() => open ? setOpen(false) : show()} onKeyDown={keydown} onBlur={event => { if (!menu.current?.contains(event.relatedTarget)) setOpen(false); }}>
      <span className="sms-select-symbol"><SelectIcon name={icon} /></span><span className="sms-select-value" dir="auto">{options[selected].label}</span><FiChevronDown className="sms-select-chevron" aria-hidden="true" />
    </button>
    {open ? createPortal(<div ref={menu} id={`${id}-list`} className="sms-select-popup" style={placement} role="listbox" aria-labelledby={`${id}-label`} onMouseDown={event => event.preventDefault()}>
      {options.map((option, index) => <button key={option.value} id={`${id}-option-${index}`} type="button" role="option" aria-selected={option.value === value} data-value={option.value} data-active={index === active} tabIndex={-1} onPointerMove={() => setActive(index)} onClick={() => choose(index)}><span className="sms-select-option-icon"><SelectIcon name={option.icon ?? icon} /></span><span dir="auto">{option.label}</span>{option.value === value ? <FiCheck className="sms-select-check" aria-hidden="true" /> : null}</button>)}
    </div>, document.body) : null}
  </div>;
}
