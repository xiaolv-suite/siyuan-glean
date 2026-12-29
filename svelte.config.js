import { vitePreprocess } from "@sveltejs/vite-plugin-svelte"

const NoWarns = new Set([
    "a11y_click_events_have_key_events",
    "a11y_no_static_element_interactions",
    "a11y_no_noninteractive_element_interactions",
    // Svelte 5.63 deprecates legacy template syntax; existing templates migrate incrementally.
    "action_deprecated",
    "class_directive_deprecated",
    "const_tag_deprecated"
]);

export default {
    // Consult https://svelte.dev/docs#compile-time-svelte-preprocess
    // for more information about preprocessors
    preprocess: vitePreprocess(),
    compilerOptions: {
        warningFilter: (warning) => !NoWarns.has(warning.code),
    },
    onwarn: (warning, handler) => {
        if (NoWarns.has(warning.code)) return;
        handler(warning);
    }
}
