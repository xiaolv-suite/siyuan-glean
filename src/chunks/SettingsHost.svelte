<script lang="ts">
    import type { ComponentProps } from "svelte";
    import SettingsView from "../ui/SettingsView.svelte";

    type DialogProps = ComponentProps<typeof SettingsView>;
    let { initialProps }: { initialProps: DialogProps } = $props();
    // svelte-ignore state_referenced_locally
    let currentProps = $state.raw<DialogProps>({ ...initialProps });

    export function updateProps(nextProps: DialogProps): void {
        currentProps = { ...nextProps };
    }
</script>

<SettingsView {...currentProps} />
