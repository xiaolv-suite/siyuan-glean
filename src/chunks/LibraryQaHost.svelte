<script lang="ts">
    import type { ComponentProps } from "svelte";
    import LibraryQaPanel from "../ui/LibraryQaPanel.svelte";

    type QaProps = ComponentProps<typeof LibraryQaPanel>;
    let { initialProps }: { initialProps: QaProps } = $props();
    // svelte-ignore state_referenced_locally
    let currentProps = $state.raw<QaProps>({ ...initialProps });

    export function updateProps(nextProps: QaProps): void {
        currentProps = { ...nextProps };
    }
</script>

<LibraryQaPanel {...currentProps} />
