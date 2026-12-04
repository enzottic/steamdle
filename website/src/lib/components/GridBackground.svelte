<div class="grid-background" aria-hidden="true">
    <div class="glow"></div>
    <div class="grid"></div>
    <div class="vignette"></div>
</div>

<style>
    .grid-background {
        position: fixed;
        inset: 0;
        z-index: -1;
        overflow: hidden;
        pointer-events: none;
        background: radial-gradient(
                ellipse 120% 80% at 50% 0%,
                #2f3a4a 0%,
                transparent 60%
            ),
            var(--background-color);
    }

    .grid {
        --cell: 48px;
        --line: rgba(102, 192, 244, 0.06);
        position: absolute;
        inset: 0;
        background-image:
            linear-gradient(to right, var(--line) 1px, transparent 1px),
            linear-gradient(to bottom, var(--line) 1px, transparent 1px);
        background-size: var(--cell) var(--cell);
        background-position: center;
        /* Fade the grid out toward the edges so it frames the content. */
        mask-image: radial-gradient(
            ellipse 75% 65% at 50% 40%,
            #000 30%,
            transparent 100%
        );
    }

    .glow {
        position: absolute;
        left: 50%;
        top: -20vh;
        width: 90vw;
        height: 70vh;
        transform: translateX(-50%);
        background: radial-gradient(
            closest-side,
            rgba(102, 192, 244, 0.12),
            transparent
        );
        filter: blur(40px);
    }

    .vignette {
        position: absolute;
        inset: 0;
        background: radial-gradient(
            ellipse at 50% 40%,
            transparent 50%,
            rgba(0, 0, 0, 0.35) 100%
        );
    }
</style>
