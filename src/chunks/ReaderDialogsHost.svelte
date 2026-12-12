<script lang="ts">
    import type { FlashcardSource } from "../domain/flashcard";
    import type { FoldLevel, FoldNode } from "../domain/folded-reader";
    import type { OutlineItem } from "../domain/outline";
    import type { I18nBundle } from "../libs/i18n";
    import type { ReadingClipContext } from "../services/clip-store";
    import type { GleanFacade } from "../types";
    import AuthorEditor from "../ui/AuthorEditor.svelte";
    import DocSlicingDialog from "../ui/DocSlicingDialog.svelte";
    import FlashcardDialog from "../ui/FlashcardDialog.svelte";
    import FoldedReaderView from "../ui/FoldedReaderView.svelte";
    import FormattingDialog from "../ui/FormattingDialog.svelte";
    import WeReadGuideDialog from "../ui/WeReadGuideDialog.svelte";
    import type { WeReadGuideArticleInfo } from "../ui/weread-guide-dialog";

    export type ReaderDialogsKind = "flashcard" | "formatting" | "doc-slicing" | "weread" | "author" | "folded";

    export interface ReaderDialogsHostProps {
        kind: ReaderDialogsKind;
        facade: GleanFacade;
        /** flashcard */
        source?: FlashcardSource;
        /** 弹窗类 */
        docId?: string;
        context?: ReadingClipContext;
        outline?: readonly OutlineItem[];
        article?: WeReadGuideArticleInfo;
        onJumpToBlock?: (blockId: string) => void;
        onClose?: () => void;
        registerCloseGuard?: (guard: () => boolean) => () => void;
        /** author */
        onSaved?: () => void | Promise<void>;
        /** folded */
        nodes?: FoldNode[];
        globalLevel?: FoldLevel;
        i18n?: I18nBundle;
        loading?: boolean;
        aiBusy?: boolean;
        aiEnriched?: boolean;
        aiSignal?: AbortSignal;
        onLevelChange?: (level: FoldLevel) => void;
        onToggleNode?: (nodeId: string) => void;
        onRunAiEnrich?: () => Promise<void>;
        onCancelAiEnrich?: () => void;
    }

    let { initialProps }: { initialProps: ReaderDialogsHostProps } = $props();
    // 宿主 props 可能包含数组/AbortSignal/回调，禁止深度代理：整对象替换即可触发更新。
    // svelte-ignore state_referenced_locally
    let currentProps = $state.raw<ReaderDialogsHostProps>({ ...initialProps });

    export function updateProps(nextProps: ReaderDialogsHostProps): void {
        currentProps = { ...nextProps };
    }
</script>

{#if currentProps.kind === "flashcard"}
    {#if currentProps.source}
        <FlashcardDialog
            facade={currentProps.facade}
            source={currentProps.source}
            onClose={() => currentProps.onClose?.()}
            registerCloseGuard={currentProps.registerCloseGuard}
        />
    {/if}
{:else if currentProps.kind === "formatting"}
    {#if currentProps.docId}
        <FormattingDialog
            facade={currentProps.facade}
            docId={currentProps.docId}
            onClose={() => currentProps.onClose?.()}
            registerCloseGuard={currentProps.registerCloseGuard}
        />
    {/if}
{:else if currentProps.kind === "doc-slicing"}
    {#if currentProps.context && currentProps.outline}
        <DocSlicingDialog
            facade={currentProps.facade}
            context={currentProps.context}
            outline={currentProps.outline}
            onJumpToBlock={currentProps.onJumpToBlock}
            onClose={() => currentProps.onClose?.()}
            registerCloseGuard={currentProps.registerCloseGuard}
        />
    {/if}
{:else if currentProps.kind === "weread"}
    {#if currentProps.article}
        <WeReadGuideDialog
            facade={currentProps.facade}
            article={currentProps.article}
            onClose={() => currentProps.onClose?.()}
        />
    {/if}
{:else if currentProps.kind === "author"}
    {#if currentProps.docId}
        <AuthorEditor
            facade={currentProps.facade}
            docId={currentProps.docId}
            onSaved={currentProps.onSaved}
        />
    {/if}
{:else if currentProps.kind === "folded"}
    {#if currentProps.nodes && currentProps.i18n}
        <FoldedReaderView
            nodes={currentProps.nodes}
            globalLevel={currentProps.globalLevel}
            i18n={currentProps.i18n}
            loading={currentProps.loading}
            aiBusy={currentProps.aiBusy}
            aiEnriched={currentProps.aiEnriched}
            aiSignal={currentProps.aiSignal}
            onLevelChange={currentProps.onLevelChange}
            onJumpToBlock={currentProps.onJumpToBlock}
            onToggleNode={currentProps.onToggleNode}
            onRunAiEnrich={currentProps.onRunAiEnrich}
            onCancelAiEnrich={currentProps.onCancelAiEnrich}
        />
    {/if}
{/if}
