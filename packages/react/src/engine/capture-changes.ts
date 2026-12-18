export function selectorNeedsFullCapture(selector: string) {
  return /:has\s*\(|\[\s*(?:src|srcset|sizes|alt|style)\b/i.test(selector);
}

// Image resource/style changes and nonempty text do not alter ordinary selector
// matching. Relational or attribute-dependent rules invalidate that assumption.
export function permitsRegionalCapture(document: Document): boolean {
  function inspect(rules: CSSRuleList): boolean {
    return Array.from(rules).every((rule) => {
      if (
        rule instanceof CSSStyleRule &&
        selectorNeedsFullCapture(rule.selectorText)
      )
        return false;
      if (
        "conditionText" in rule &&
        /style\s*\(/i.test(String(rule.conditionText))
      )
        return false;
      if (rule instanceof CSSImportRule)
        return rule.styleSheet ? inspect(rule.styleSheet.cssRules) : false;
      if ("cssRules" in rule) return inspect(rule.cssRules as CSSRuleList);
      return true;
    });
  }
  try {
    return [
      ...Array.from(document.styleSheets),
      ...document.adoptedStyleSheets,
    ].every((sheet) => inspect(sheet.cssRules));
  } catch {
    // A stylesheet whose rules cannot be inspected can contain dependencies on
    // the changed attributes. Preserve the full-source route in that case.
    return false;
  }
}

function onlyPropertiesChanged(
  oldValue: string | null,
  element: HTMLElement,
  properties: string[],
) {
  const style = document.createElement("span").style;
  function remaining(value: string | null) {
    style.cssText = value ?? "";
    for (const property of properties) style.removeProperty(property);
    return style.cssText;
  }
  return remaining(oldValue) === remaining(element.getAttribute("style"));
}

export function placementChange(record: MutationRecord) {
  return (
    record.attributeName === "style" &&
    record.target instanceof HTMLElement &&
    onlyPropertiesChanged(record.oldValue, record.target, [
      "transform",
      "transform-origin",
      "translate",
      "scale",
      "rotate",
      "opacity",
    ])
  );
}

export function regionalChange(record: MutationRecord): Element | undefined {
  if (
    record.type === "characterData" &&
    record.oldValue?.trim() &&
    record.target.textContent?.trim()
  )
    return record.target.parentElement ?? undefined;
  if (
    record.type !== "attributes" ||
    !(record.target instanceof HTMLImageElement)
  )
    return;
  const name = record.attributeName ?? "";
  if (["src", "srcset", "sizes", "alt"].includes(name)) return record.target;
  if (
    name === "style" &&
    onlyPropertiesChanged(record.oldValue, record.target, ["object-position"])
  )
    return record.target;
}
