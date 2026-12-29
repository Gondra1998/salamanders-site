<script setup>
import { isLink as https } from '../../lib/docket/links'

// A link field that also opens the link it holds, typed here or kept in the record. Only an https link
// becomes a link: the field takes pasted text, so anything else (a javascript: address, a half-pasted line) stays text.
// Other attributes (aria-label, placeholder) go to the input.
defineOptions({ inheritAttrs: false })
defineProps({ value: { type: String, default: '' } })
defineEmits(['change'])
</script>

<template>
  <span class="dk-url">
    <input class="field-forge" inputmode="url" :value="value" v-bind="$attrs" @change="$emit('change', $event.target.value)" />
    <a v-if="https(value)" class="dk-url-open" :href="value.trim()" target="_blank" rel="noopener noreferrer">Open ↗</a>
  </span>
</template>

<style scoped>
.dk-url {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  min-width: 0;
}
.dk-url input {
  flex: 1 1 auto;
  width: 100%;
  min-width: 0;
  font-size: max(16px, var(--text-sm));
}
.dk-url-open {
  flex: none;
  display: inline-flex;
  align-items: center;
  min-height: var(--tap);
  color: var(--color-cobalt);
  font-size: var(--text-sm);
  white-space: nowrap;
}
</style>
