<script setup>
// A note field, drawn again only when its own value changes (a component whose props stay the same is not): a record coming
// in meanwhile (another device's save, a 409) leaves what is typed and not yet left. Other attributes go to the input.
defineProps({ value: { type: String, default: '' } })
defineEmits(['change'])
</script>

<template>
  <input class="field-forge" :value="value" @change="$emit('change', $event.target.value)" />
</template>
