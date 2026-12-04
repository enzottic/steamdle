<script lang="ts">
    import { Canvas, T, useLoader, useTask } from '@threlte/core';
    import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
    import { OrbitControls } from '@threlte/extras'

    const gltf = useLoader(GLTFLoader).load('/steamhappy3d.gltf');

    let rotation = $state(0)
    useTask((delta) => {
      rotation += delta*2
    })
</script>

<T.PerspectiveCamera makeDefault position={[0, 0, 10]} fov={35}>
    <OrbitControls />
</T.PerspectiveCamera>

<T.AmbientLight intensity={2} />

<T.DirectionalLight position={[0, 10, 10]} />

{#if $gltf}
    <T
        rotation.y={rotation}
        is={$gltf.scene}
    />
{/if}
