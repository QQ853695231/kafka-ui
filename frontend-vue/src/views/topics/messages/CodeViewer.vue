<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch } from 'vue';

const props = defineProps<{
  content: string;
  language: 'json' | 'xml' | 'yaml' | 'text';
  wrap?: boolean;
}>();

const host = ref<HTMLDivElement | null>(null);
const fontSize = ref(13);
const wrapOn = ref(props.wrap ?? true);
let view: { destroy: () => void } | null = null;
let modules: any = null;

async function loadModules() {
  if (!modules) {
    const [viewMod, stateMod, langPkg, json, yaml, xml] = await Promise.all([
      import('@codemirror/view'),
      import('@codemirror/state'),
      import('@codemirror/language'),
      import('@codemirror/lang-json'),
      import('@codemirror/lang-yaml'),
      import('@codemirror/lang-xml'),
    ]);
    const { EditorView, keymap, lineNumbers, highlightActiveLine } = viewMod;
    const { EditorState } = stateMod;
    const { indentOnInput, bracketMatching, foldGutter, syntaxHighlighting, defaultHighlightStyle } = langPkg;
    modules = {
      EditorView,
      EditorState,
      lineNumbers,
      foldGutter,
      bracketMatching,
      indentOnInput,
      highlightActiveLine,
      syntaxHighlighting,
      defaultHighlightStyle,
      json: json.json,
      yaml: yaml.yaml,
      xml: xml.xml,
    };
  }
  return modules;
}

function languageExtension(lang: string) {
  const m = modules;
  switch (lang) {
    case 'json':
      return m.json();
    case 'yaml':
      return m.yaml();
    case 'xml':
      return m.xml();
    default:
      return m.EditorState.readOnly.of(true);
  }
}

async function rebuild() {
  if (!host.value) return;
  const m = await loadModules();
  if (view) {
    view.destroy();
    view = null;
  }
  const extensions = [
    m.lineNumbers(),
    m.foldGutter(),
    m.bracketMatching(),
    m.syntaxHighlighting(m.defaultHighlightStyle, { fallback: true }),
    m.EditorView.theme({
      '&': { fontSize: `${fontSize.value}px`, backgroundColor: 'transparent', height: '100%' },
      '.cm-scroller': {
        fontFamily: 'var(--ui-mono)',
        fontVariantNumeric: 'tabular-nums',
        lineHeight: '1.5',
      },
      '.cm-gutters': { backgroundColor: 'transparent', borderRight: '1px solid var(--ui-hairline)', color: 'var(--el-text-color-secondary)' },
      '.cm-activeLine': { backgroundColor: 'var(--el-fill-color-lighter)' },
    }),
    languageExtension(props.language),
    m.EditorState.readOnly.of(true),
  ];
  if (wrapOn.value) extensions.push(m.EditorView.lineWrapping);
  const state = m.EditorState.create({
    doc: props.content || '',
    extensions,
  });
  view = new m.EditorView({
    state,
    parent: host.value,
  });
}

onMounted(() => {
  void rebuild();
});

watch(
  () => [props.content, props.language, wrapOn.value],
  () => {
    void rebuild();
  }
);

watch(fontSize, () => {
  void rebuild();
});

onBeforeUnmount(() => {
  if (view) {
    view.destroy();
    view = null;
  }
});
</script>

<template>
  <div class="code-viewer">
    <div class="code-viewer__toolbar">
      <el-button text size="small" @click="fontSize = Math.max(11, fontSize - 1)">A−</el-button>
      <span class="code-viewer__fontsize">{{ fontSize }}px</span>
      <el-button text size="small" @click="fontSize = Math.min(20, fontSize + 1)">A+</el-button>
      <el-button text size="small" :type="wrapOn ? 'primary' : ''" @click="wrapOn = !wrapOn">
        {{ wrapOn ? '⏎ 自动换行' : '⏎ 不换行' }}
      </el-button>
    </div>
    <div ref="host" class="code-viewer__host" />
  </div>
</template>

<style scoped>
.code-viewer {
  display: flex;
  flex-direction: column;
  gap: 8px;
  min-width: 0;
}
.code-viewer__toolbar {
  display: flex;
  gap: 8px;
  align-items: center;
}
.code-viewer__fontsize {
  font-family: var(--ui-mono);
  font-size: 12px;
  color: var(--el-text-color-secondary);
  min-width: 42px;
  text-align: center;
}
.code-viewer__host {
  border: 1px solid var(--ui-hairline);
  border-radius: 8px;
  background: var(--el-fill-color-lighter);
  max-height: 380px;
  overflow: auto;
  min-width: 0;
}
.code-viewer__host :deep(.cm-editor) {
  min-width: 0;
}
.code-viewer__host :deep(.cm-scroller) {
  overflow: auto;
}
</style>
