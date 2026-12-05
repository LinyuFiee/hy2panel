<template>
  <span class="window-lights" aria-hidden="true">
    <i></i><i></i><i></i>
  </span>
</template>

<style scoped>
.window-lights { display: inline-flex; align-items: center; gap: 8px; flex: 0 0 auto; }
.window-lights i { display: block; width: 12px; height: 12px; border-radius: 50%; box-shadow: inset 0 0 0 1px rgb(0 0 0 / 12%), 0 1px 3px rgb(0 0 0 / 12%); }
.window-lights i:nth-child(1) { background: #ff6059; }
.window-lights i:nth-child(2) { background: #ffbd2e; }
.window-lights i:nth-child(3) { background: #28c840; }
@media (max-width: 420px) { .window-lights { gap: 6px; } .window-lights i { width: 10px; height: 10px; } }
</style>
