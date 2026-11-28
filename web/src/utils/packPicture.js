import { signal } from '@preact/signals';

// The theme picture as it loaded (a retry adds &r=N to its address), for the V2 panel's carved
// words: they are cut from the picture's own pixels and take this one instead of loading it again.
// Set by Holiday.jsx; here so brewArt.js can wait for it without importing a component (2026-11-23).
export const packPictureUrl = signal(null);
// a theme picture is on its way or shown (Holiday.jsx): brewArt.js starts the BREW video after it
export const packPictureDue = signal(false);
