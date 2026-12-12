<script lang="ts">
    import type { ComponentProps } from "svelte";
    import OnboardingDialog from "../ui/OnboardingDialog.svelte";

    type DialogProps = ComponentProps<typeof OnboardingDialog>;
    let { initialProps }: { initialProps: DialogProps } = $props();
    // svelte-ignore state_referenced_locally
    let currentProps = $state.raw<DialogProps>({ ...initialProps });

    export function updateProps(nextProps: DialogProps): void {
        currentProps = { ...nextProps };
    }
</script>

<OnboardingDialog {...currentProps} />
