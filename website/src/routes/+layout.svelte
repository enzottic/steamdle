<script lang="ts">
    import favicon from "$lib/assets/favicon.ico";
    import "../app.css";
    import GridBackground from "$lib/components/GridBackground.svelte";

    let { children } = $props();

    const SITE_URL = "https://steamdle.xyz";
    const SITE_NAME = "Steamdle";
    const TITLE = "Steamdle – Daily Steam Higher or Lower Game";
    const DESCRIPTION =
        "A game where you guess which Steam game has more concurrent players!";

    const structuredData = {
        "@context": "https://schema.org",
        "@type": "VideoGame",
        name: SITE_NAME,
        url: SITE_URL,
        description: DESCRIPTION,
        applicationCategory: "Game",
        genre: "Puzzle",
        playMode: "SinglePlayer",
        gamePlatform: "Web Browser",
        operatingSystem: "Any",
        inLanguage: "en",
        offers: {
            "@type": "Offer",
            price: "0",
            priceCurrency: "USD",
        },
        author: {
            "@type": "Person",
            name: "Enzo",
            url: "https://enzottic.me",
        },
    };
</script>

<svelte:head>
    <title>{TITLE}</title>
    <meta name="description" content={DESCRIPTION} />
    <link rel="canonical" href={SITE_URL} />
    <link rel="icon" href={favicon} sizes="any" />

    <meta
        name="keywords"
        content="Steamdle, Steam game, higher or lower, daily game, guessing game, concurrent players, Steam charts, browser game, puzzle"
    />

    <!-- Open Graph -->
    <meta property="og:type" content="website" />
    <meta property="og:site_name" content={SITE_NAME} />
    <meta property="og:title" content={TITLE} />
    <meta property="og:description" content={DESCRIPTION} />
    <meta property="og:url" content={SITE_URL} />
    <meta property="og:locale" content="en_US" />

    <!-- Twitter -->
    <meta name="twitter:card" content="summary" />
    <meta name="twitter:title" content={TITLE} />
    <meta name="twitter:description" content={DESCRIPTION} />

    {@html `<script type="application/ld+json">${JSON.stringify(structuredData)}<\/script>`}
</svelte:head>

<GridBackground />

{@render children()}
