<script lang="ts">
    import favicon from "$lib/assets/favicon.ico";
    import "../app.css";

    let { children } = $props();
</script>

<svelte:head>
    <title>Steamdle</title>
    <link rel="icon" href={favicon} sizes="any" />
</svelte:head>

{@render children()}
