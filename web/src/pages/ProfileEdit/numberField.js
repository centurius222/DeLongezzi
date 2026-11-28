// The profile editor's number fields (REVIEW_980.md R5-15): an emptied or half-typed field stored
// NaN, which went to the machine as null and was read there as 0 (a pump step that pumps nothing,
// a 0 s phase, a 0 target). Now a field only stores a real number, and a field left empty shows
// its value again.
export function onNumber(set) {
  return e => {
    const v = parseFloat(e.target.value);
    if (!Number.isNaN(v)) set(v);
  };
}

export function restoreNumber(value) {
  return e => {
    if (Number.isNaN(parseFloat(e.target.value))) e.target.value = String(value ?? 0);
  };
}
