<script lang="ts">
    import type { ComponentProps } from "svelte";
    import AnnotationEditorDialog from "../ui/AnnotationEditorDialog.svelte";

    type DialogProps = ComponentProps<typeof AnnotationEditorDialog>;
    let { initialProps }: { initialProps: DialogProps } = $props();
    // svelte-ignore state_referenced_locally
    let currentProps = $state.raw<DialogProps>({ ...initialProps });

    export function updateProps(nextProps: DialogProps): void {
        currentProps = { ...nextProps };
    }
</script>

<AnnotationEditorDialog {...currentProps} />
