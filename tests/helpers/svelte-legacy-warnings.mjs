/**
 * Svelte 5.63 deprecates legacy template syntax (`class:`, `use:`, `{@const}`) used across
 * existing components. Compile-warning guards ignore only those migration warnings; every
 * other Svelte warning still fails the tests.
 */
export const SVELTE_LEGACY_SYNTAX_DEPRECATIONS = new Set([
    "action_deprecated",
    "class_directive_deprecated",
    "const_tag_deprecated",
]);

export function keepNonLegacyWarnings(warning) {
    return !SVELTE_LEGACY_SYNTAX_DEPRECATIONS.has(warning?.code);
}
